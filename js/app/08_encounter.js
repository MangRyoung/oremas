  /* ── 조각 08_encounter.js — 던전 조우 · 야생 배치 ── */
  /* ---------- 던전 조우 (10-26 망령: 「위치에 야생 포켓몬을 배치해서 곧바로 배틀 진입」) ----------
   일행 트레이너(좌)와 방에 둔 야생 무리(우, 시트의 GM 트레이너)로 배틀 칸을 새로 차린다. 같은 진영 일행은 한 팀(개인전 아님).
   동행 포켓몬(roster.trainers.<id>.walk)은 에리어 A·B·C 순으로 내밀기 예약 — 「시합 개시」를 누르면 바로 나온다. 야생도 같은 수만큼 예약.
   o = {left:[트레이너 id], right:[트레이너 id], walk:{tid:[mid]}, wn:동행 수, dg:{did,rid}}
   11-04 망령 「3:2 가 아니야. 2:2지」 · 「던전 배틀에는 동행만」: 일행은 동행 포켓몬만 배틀 칸에 넣는다(동행을 안 골랐으면 살아 있는 앞 wn 체).
   에리어는 2칸(야생이 1체면 1칸) — 일행 동행 수가 아니라 야생 수로 정한다. 보스방(야생 5체)도 2:2.
   불러온 GM 계정(byAcct)을 일행 · 야생 트레이너에 적는다 — PL 권한 중인 다른 GM 화면에 야생 지시 창이 뜨던 것.
   배틀 칸이 차 있을 때 묻는 것은 브라우저 confirm 대신 웹툴 창(자동 진행이 멈추지 않게). */
  function askOk(q, yes, no) {
    return new Promise(res => {
      const md = openModal(
        `<div class="mhead"><h2>확인</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="small" style="white-space:pre-wrap;margin-bottom:10px">${esc(String(q || ''))}</div><div class="row"><span class="sp"></span><button class="btn" data-ok="0">${esc(no || '아니요')}</button><button class="btn pri" data-ok="1">${esc(yes || '예')}</button></div>`
      );
      let done = false;
      const fin = v => {
        if (done) return;
        done = true;
        closeModal();
        res(v);
      };
      md.querySelectorAll('[data-ok]').forEach(b => (b.onclick = () => fin(b.dataset.ok === '1')));
      const x = md.querySelector('[data-x]');
      if (x)
        x.addEventListener('click', () => {
          if (!done) {
            done = true;
            res(false);
          }
        });
    });
  }
  async function encounter(o) {
    if (ST.role !== 'gm') return false;
    const r = roster();
    const L = (o.left || []).filter(id => r.trainers[id] && !sitsOut(r.trainers[id])),
      R = (o.right || []).filter(id => r.trainers[id] && !L.includes(id));
    if (!R.length) {
      toast('야생 무리 트레이너가 시트에 없다');
      return false;
    }
    const b0 = B();
    if (Object.keys(b0.trainers || {}).length && !(await askOk('지금 배틀 칸을 비우고 조우 배틀을 차릴까? (좌석은 남는다)', '차린다', '그만둔다')))
      return false;
    const WN = Math.max(1, Math.min(3, +o.wn || 2));
    const gk = acctKey();
    const ALF = o.dg && window.OM_DG_UI && window.OM_DG_UI.alFoe ? +window.OM_DG_UI.alFoe(o.dg.did, o.dg.rid) || 0 : 0;
    let MQN = 0;
    let FE = null; /* 11-16 던전 필드 효과 = 야생 쪽 필드 전개 (아래 R 을 만든 뒤) */
    const nb = {
      turn: 0,
      phase: 0,
      mode: 2,
      sides: { left: { trainers: [] }, right: { trainers: [] } },
      trainers: {},
      mons: {},
      field: {},
      cmds: {},
      order: [],
      dg: o.dg || null
    };
    const seats = ST.state.seats || {};
    const all = [];
    const put = (tid, side) => {
      const t = JSON.parse(JSON.stringify(r.trainers[tid]));
      t.pids = twoPids(t);
      Object.assign(t, window.OM_ORDERS.wildOrders(t));
      if (side === 'left') {
        const w = ((o.walk || {})[tid] || []).filter(id => (t.pids || []).includes(id) && r.mons[id]);
        t.pids = w.length ? w : (t.pids || []).filter(id => r.mons[id] && ((r.mons[id].hp || {}).cur ?? 1) > 0).slice(0, WN);
      }
      const ms = (t.pids || [])
        .map(id => r.mons[id])
        .filter(Boolean)
        .map(x => JSON.parse(JSON.stringify(x)));
      /* 10-31 망령 「『와일드』 ×1.25 가 웹툴에서 사라진다」: prepMon 이 mod 를 비우니 배율은 포텐셜로만 건다 — 야생 시트에 『와일드』 · 『와일드 보스』 포텐셜이 없으면 붙인다 */
      /* 11-04 망령 경계도 단계(노트 27): 던전 조우면 경계도 70 이상 야생 Lv +5 · 50 이상 보스방 Lv +5 — 레벨을 올리고 실수치를 다시 셈 */
      if (side === 'right' && ALF > 0)
        ms.forEach(m => {
          const S = window.OM_STATS;
          if (!S || !Array.isArray(m.base)) return;
          m.lv = (+m.lv || 0) + ALF;
          const full = !m.hp || m.hp.cur >= m.hp.max;
          m.stats = S.statsOf(m.base, m.iv, m.ev, m.lv);
          {
            const raw = m.stats.slice();
            (m.statCp || []).forEach((j, i) => {
              if (j != null && j !== '' && i > 0) m.stats[i] = raw[+j];
            });
            (m.statAdd || []).forEach((v, i) => {
              if (+v) m.stats[i] = Math.max(1, m.stats[i] + +v);
            });
          }
          m.hp = m.hp || {};
          m.hp.max = m.stats[0];
          m.hp.cur = full ? m.hp.max : Math.min(+m.hp.cur || 0, m.hp.max);
          if (m.sheetHp != null) m.sheetHp = m.hp.max;
        });
      /* 11-04 망령 「미궁 포텐셜 자체는 던전 배틀 내에 적용되는 고유 같은 거야」: 던전의 『미궁 포텐셜』(d.mq)을 그 방 야생 트레이너의 고유로 붙인다 — 배틀 「포텐셜 발동」 · 자동화가 고유와 같이 돈다 */
      if (side === 'right' && o.dg && window.OM_DG_GIM) {
        try {
          const n = window.OM_DG_GIM.mqInject(t, o.dg.did);
          if (n) MQN = n;
        } catch (e) {
          console.warn('미궁', e);
        }
      }
      if (side === 'right' && t.wild)
        ms.forEach(m => {
          m.pots = Array.isArray(m.pots) ? m.pots : [];
          if (!m.pots.some(p => p && /^와일드( 보스)?$/.test(p.name))) {
            const nm = m.boss ? '와일드 보스' : '와일드';
            m.pots.push({ slot: m.pots.length, name: nm, kind: '', eff: m.boss ? '모든 능력치 ×1.5' : '모든 능력치 ×1.25', ph: false });
            if (!m.role) m.role = nm;
          }
        });
      delete t.walk;
      delete t.solo;
      t.side = side;
      t.by = seats[tid] && side === 'left' ? tid : 'gm';
      if (t.by === 'gm' && gk) t.byAcct = gk;
      else delete t.byAcct;
      nb.sides[side].trainers.push(tid);
      nb.trainers[tid] = t;
      ms.forEach((m, i) => {
        prepMon(m, side, i);
        nb.mons[m.id] = m;
        all.push(m);
      });
      return ms;
    };
    /* 10-26 던전 시험: 일행이 셋이고 에리어가 3칸인데 앞 사람의 동행 둘이 먼저 다 차지해 레온은 한 마리도 못 나갔다 — 트레이너마다 1번 동행부터 번갈아 (1번들 → 2번들 …) */ const per =
      [];
    L.forEach(tid => {
      const ms = put(tid, 'left');
      per.push(ms.filter(m => m && m.hp.cur > 0));
    });
    /* 11-04: put 이 동행(없으면 앞 wn 체)만 남기므로 그 순서 그대로 */ const lw = [];
    for (let i = 0; per.some(x => x[i]); i++)
      per.forEach(x => {
        if (x[i]) lw.push(x[i]);
      });
    /* 01-02 망령 「던전 배틀에서 불려왔을 때 함께 지시하기 설정 안되있어? 왜 안묶여 있어」: 일행이 둘 이상이면 처음부터 한 팀 */
    if (L.length > 1) joinInBattle(nb, L);
    const rw = [];
    R.forEach(tid =>
      put(tid, 'right').forEach(m => {
        if (m.hp.cur > 0) rw.push(m);
      })
    );
    {
      try {
        if (o.dg && window.OM_DG_UI && window.OM_DG_UI.feField) {
          const wt = R[0],
            T = nb.trainers[wt] || {};
          FE = window.OM_DG_UI.feField(o.dg.did, wt, T.name);
          if (FE) nb.field.stage = FE.stage;
        }
      } catch (e) {
        console.warn('필드 효과', e);
        FE = null;
      }
    }
    {
      const DU = window.OM_DB_UI;
      if (DU && DU.fillEff && all.some(m => (m.ability && !m.abilityEff) || (m.pots || []).some(p => !p.eff))) {
        try {
          if (DU.ensureMaker) await DU.ensureMaker();
          all.forEach(m => DU.fillEff(m));
        } catch (e) {}
      }
    }
    const AR = ['a', 'b', 'c'];
    const n = Math.max(1, Math.min(2, rw.length || 2));
    nb.mode = n;
    lw.slice(0, n).forEach((m, i) => (m.pend = AR[i]));
    rw.slice(0, n).forEach((m, i) => (m.pend = AR[i]));
    if (
      !(await setMany([
        [['battle'], nb],
        [['ready'], {}]
      ]))
    )
      return false;
    if (L.length > 1) await joinAfter(L[0], ((b0.trainers || {})[L[0]] || {}).coAdd);
    await set(['scene'], 'battle'); /* 11-07: 지난 배틀의 준비 표시가 남아 지시 창이 잠기던 것 */
    if (ALF > 0) sysLog(`⚠ 경계도 · 던전 기믹 — 야생 Lv +${ALF} (조우 때 자동)`, 'battle');
    if (FE) {
      sysLog(FE.lines.join('\n'), 'battle');
      if (FE.stage.auto && window.OM_BATTLE_UI && window.OM_BATTLE_UI.fieldAuto) {
        try {
          await window.OM_BATTLE_UI.fieldAuto('deploy');
        } catch (e) {
          console.warn('필드 전개 구문', e);
        }
      }
    }
    if (MQN)
      sysLog(
        `♛ 『미궁 포텐셜』 ${window.OM_DG_GIM.mqFor(o.dg.did)
          .map(p => '『' + p.name + '』')
          .join(' ')} — 야생 쪽 고유로 붙었다`,
        'battle'
      );
    {
      const rd = rw.filter(m => m.raid && +m.raid.segments > 0);
      if (rd.length)
        sysLog(
          rd.map(m => `♛ ${m.name} 「레이드 배틀 : ${m.raid.segments}」 — 최대 HP 1/${m.raid.segments} 마다 배리어 (조우 때 자동)`).join('\n'),
          'battle'
        );
    }
    sysLog(
      `⚔ 야생 조우${o.title ? ' — ' + o.title : ''}\n${L.map(t => r.trainers[t].name).join(' · ') || '일행'} VS ${rw.map(m => '야생의 ' + m.name).join(' · ') || R.map(t => r.trainers[t].name).join(' · ')}${
        lw.length
          ? `\n먼저 나갈 포켓몬(예약): ${lw
              .slice(0, n)
              .map(m => m.name)
              .join(' · ')}`
          : ''
      }${
        lw.length > n
          ? ` — 에리어가 ${n}칸이라 ${lw
              .slice(n)
              .map(m => m.name)
              .join(' · ')} 은(는) 벤치에`
          : ''
      }\n「시합 개시」를 누르면 시작`,
      'battle'
    );
    VIEW = 'battle';
    renderScene();
    return true;
  }

  /* ---------- 알까기 (개체값) ---------- */
  /* 10-24 망령: 배틀에서 굴린 후보도 시트 포켓몬(roster, 빌려 쓰기면 rid)의 ivRolls 에 남긴다 — 시트 알까기 · 제작기와 같은 칸 */
  const ivRm = mon => ((ST.state.roster || {}).mons || {})[mon.rid || mon.id] || null;
  function ivKeep(mon, rolls) {
    const rm = ivRm(mon);
    if (!rm) return;
    const R = rm.ivRolls || {};
    set(['roster', 'mons', rm.id, 'ivRolls'], { rolls: rolls.map(r => r.slice()), x: +R.x || 0, r: (+R.r || 0) + (R.rolls ? rolls.length : 0) });
  }
  function openHatch(tid) {
    const b = B();
    const tr = (b.trainers || {})[tid];
    const list = Object.values(b.mons || {})
      .filter(m => m.tid === tid)
      .sort((a, b) => a.slot - b.slot);
    if (!list.length) return toast('포켓몬이 없다');
    const count = S().hatchCount(tr);
    const m =
      openModal(`<div class="mhead"><h2>알까기 — ${esc(tr.name)}</h2><span class="small muted">육성 ${esc(tr.ranks.육성 || '-')} → ${count}회 굴림. 포켓몬마다 하나를 고른다 (맵툴 reroll_iv 와 같음)</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  ${list
    .map(mon => {
      const cur = mon.iv && S().ivSum(mon.iv) ? mon.iv : null;
      const rm = ivRm(mon);
      const sv = (((rm || mon).ivRolls || {}).rolls || [])
        .filter(r => Array.isArray(r) && r.length === 6)
        .map(r => S().ivNorm(r, mon)); /* 11-26 분류 고정(천부 · 금관) */
      const rolls = sv.length ? sv.map(r => r.slice()) : cur ? [] : S().hatch(count, mon);
      mon._rolls = rolls;
      if (!sv.length && rolls.length)
        ivKeep(
          mon,
          rolls
        ); /* 처음 굴린 후보도 시트에 남긴다 */ /* 10-24 망령: 시트에 남은 후보(ivRolls)가 있으면 그대로, 이미 깐 포켓몬은 새로 굴리지 않는다 — 「🎲 재굴림」을 눌러야 새 후보 */
      return `<div class="card" data-mid="${mon.id}"><div class="row"><b>${esc(mon.name)}</b><span class="small muted">지금: ${cur ? cur.join('/') + ' (합 ' + S().ivSum(cur) + ')' : '없음 (전부 0)'}</span><span class="sp"></span><button class="btn sm ${cur ? 'pri' : ''}" data-re="${mon.id}">${cur ? '🎲 재굴림' : '다시 굴림'}</button></div>
    <div class="ivs" style="margin-top:6px">${rolls.length ? rolls.map((r, i) => `<button class="btn" data-iv="${i}">${r.join('/')} <span class="muted">합 ${S().ivSum(r)}</span></button>`).join('') : '<span class="small muted">남아 있는 후보가 없어 지금 값을 그대로 둔다 — 새로 깔려면 「🎲 재굴림」</span>'}</div></div>`;
    })
    .join('')}
  <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn pri" id="ivApply">고른 것 적용</button></div>`);
    const chosen = {};
    m.querySelectorAll('.card').forEach(c => {
      c.querySelectorAll('[data-iv]').forEach(
        bt =>
          (bt.onclick = () => {
            c.querySelectorAll('[data-iv]').forEach(x => x.classList.remove('on'));
            bt.classList.add('on');
            chosen[c.dataset.mid] = +bt.dataset.iv;
          })
      );
      $('[data-re]', c).onclick = () => {
        const mon = list.find(x => x.id === c.dataset.mid);
        mon._rolls = S().hatch(count, mon);
        ivKeep(mon, mon._rolls);
        delete chosen[mon.id];
        const box = $('.ivs', c);
        box.innerHTML = mon._rolls
          .map((r, i) => `<button class="btn" data-iv="${i}">${r.join('/')} <span class="muted">합 ${S().ivSum(r)}</span></button>`)
          .join('');
        box.querySelectorAll('[data-iv]').forEach(
          bt =>
            (bt.onclick = () => {
              box.querySelectorAll('[data-iv]').forEach(x => x.classList.remove('on'));
              bt.classList.add('on');
              chosen[mon.id] = +bt.dataset.iv;
            })
        );
      };
    });
    $('#ivApply', m).onclick = async () => {
      const b0 = JSON.parse(JSON.stringify(B())),
        nb = JSON.parse(JSON.stringify(b0));
      let n = 0;
      for (const mon of list) {
        if (chosen[mon.id] == null) continue;
        const iv = mon._rolls[chosen[mon.id]];
        const t = nb.mons[mon.id];
        const full = t.hp.cur >= t.hp.max;
        t.iv = iv;
        t.stats = S().statsOf(t.base, iv, t.ev, t.lv);
        const oldMax = t.hp.max;
        t.hp.max = t.stats[0];
        t.hp.cur = full ? t.hp.max : Math.max(1, Math.min(t.hp.max, t.hp.cur + t.hp.max - oldMax));
        n++;
      }
      closeModal();
      if (n && (await setDiff(['battle', 'mons'], b0.mons, nb.mons, 2))) toast(n + '체의 개체값을 적용했다');
    };
  }

