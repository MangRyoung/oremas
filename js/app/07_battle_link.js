  /* ── 조각 07_battle_link.js — 배틀 씬 잇기 · 함께 지시하기 ── */
  /* ---------- 배틀 씬 → battle_ui.js ---------- */
  function B() {
    return ST.state.battle || {};
  }
  function renderBattle(el) {
    window.OM_BATTLE_UI.render(el);
  }
  async function unloadTrainer(tid) {
    const b = B();
    const name = ((b.trainers || {})[tid] || {}).name || '이 트레이너';
    if (!confirm(`「${name}」와(과) 그 파티를 배틀에서 뺄까?\n\n시트는 그대로 남고, 다시 불러올 수 있다.`)) return;
    const b0 = JSON.parse(JSON.stringify(b)),
      nb = JSON.parse(JSON.stringify(b0));
    for (const s of ['left', 'right']) {
      if (nb.sides && nb.sides[s]) nb.sides[s].trainers = (nb.sides[s].trainers || []).filter(x => x !== tid);
    }
    delete (nb.trainers || {})[tid];
    for (const k in nb.mons || {}) if (nb.mons[k].tid === tid) delete nb.mons[k];
    if (nb.cmds) delete nb.cmds[tid];
    await setDiff(['battle'], b0, nb, 3);
  }

  /* ---------- 파티 불러오기: 로스터(시트) → 배틀 ---------- */
  let MK = null;
  /* 제작기 문서는 30초만 담아 둔다 — 제작기에서 폼 · 소지품을 고친 뒤 다시 불러와도 예전 것을 쓰지 않게 (10-24 망령) */
  async function loadMaker(force) {
    if (MK && !force && Date.now() - (MK.at || 0) < 600000) return MK;
    toast('제작기 시트를 읽는 중…');
    const [trs, pks, fos] = await Promise.all([DBS().makerDocs('trainers'), DBS().makerDocs('pokemon'), DBS().makerDocs('folders')]);
    MK = { trainers: trs, pokemon: pks, folders: fos, at: Date.now() };
    return MK;
  }
  /* 10-23 망령 (이그레스): 트레이너 하나만 새로 읽어 MK 에 끼운다 — 가져오기 · 제작기에서 갱신. 함수가 없거나 실패하면 전체를 다시 읽는다 */
  async function loadMakerParty(tid) {
    if (!tid || !DBS().makerParty) return loadMaker(true);
    let r;
    try {
      r = await DBS().makerParty(tid);
    } catch (e) {
      console.warn('makerParty', e);
      return loadMaker(true);
    }
    if (!r.trainer) return MK || { trainers: [], pokemon: [], folders: [] };
    const base = MK || { trainers: [], pokemon: [], folders: [], at: 0 };
    const ids = new Set(r.pokemon.map(x => x.id));
    const out = {
      trainers: [...base.trainers.filter(x => x.id !== r.trainer.id), r.trainer],
      pokemon: [...base.pokemon.filter(x => !ids.has(x.id)), ...r.pokemon],
      folders: base.folders,
      at: base.at
    };
    if (MK) MK = out;
    return out;
  }
  function roster() {
    return ST.state.roster || { trainers: {}, mons: {} };
  }
  async function openLoadParty(side) {
    if (window.OM_LP_UI) return window.OM_LP_UI.open(side); /* 11-09 망령: 새 불러오기 창 (js/lp_ui.js) — 아래는 못 읽었을 때 */
    const r = roster();
    const ids = Object.keys(r.trainers)
      .filter(seatCanLoad)
      .sort((a, b) => (r.trainers[a].ord || 0) - (r.trainers[b].ord || 0));
    const inB = B().trainers || {};
    const m =
      openModal(`<div class="mhead"><h2>${side === 'left' ? '좌측' : '우측'} 진영에 파티 불러오기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  ${
    ids.length
      ? `<ul class="pick">${ids
          .map(id => {
            const t = r.trainers[id];
            const n = twoPids(t).length;
            const tw = twoAble(t) && (ST.role === 'gm' || id === ST.seat);
            return `<li><b>${esc(t.name)}</b><span class="small muted">${esc(['지시', '육성', '통솔', '능력'].map(k => k + ' ' + ((t.ranks || {})[k] || '-')).join(' · '))} · ${n}체</span><span class="sp"></span>${inB[id] || Object.values(inB).some(x => x && x.srcTid === id) ? '<span class="tag">배틀에 있음</span>' : ''}${ST.role !== 'gm' && id !== ST.seat ? '<span class="tag" title="불러온 사람이 지시한다 (내 몫으로 올림)">빌려 쓰기</span>' : ''}${tw ? `<button class="btn sm ${t.two ? 'on' : 'ghost'}" data-two="${id}" title="${TWO_TITLE}">${esc(twoLabel(t))}</button>` : ''}<button class="btn sm pri" data-pick="${id}">불러오기</button></li>`;
          })
          .join('')}</ul>`
      : '<div class="empty">로스터가 비어 있다.</div>'
  }
  <div class="row" style="margin-top:10px"><span class="small muted">트레이너는 「시트」 탭에서 제작기에서 가져오거나 새로 만든다.</span><span class="sp"></span><button class="btn sm" id="goSheet">시트 탭으로</button></div>`);
    $('#goSheet', m).onclick = () => {
      closeModal();
      VIEW = 'sheet';
      renderScene();
    };
    m.querySelectorAll('[data-pick]').forEach(
      btn =>
        (btn.onclick = async () => {
          closeModal();
          await loadFromRoster(btn.dataset.pick, side);
        })
    );
    m.querySelectorAll('[data-two]').forEach(
      btn =>
        (btn.onclick = async () => {
          const t = roster().trainers[btn.dataset.two];
          if (!t) return;
          if (await cycleTwo(t.id)) {
            closeModal();
            openLoadParty(side);
          }
        })
    );
  }
  /* 버튼 하나를 고르는 작은 창 — 누른 버튼의 data-<attr> 값, 그냥 닫으면 null */
  function modalAnswer(html, attr) {
    return new Promise(res => {
      const md = openModal(html);
      let done = false;
      md.querySelectorAll(`[data-${attr}]`).forEach(
        x =>
          (x.onclick = () => {
            done = true;
            closeModal();
            res(x.dataset[attr]);
          })
      );
      const bg = md.closest('.modalbg');
      new MutationObserver((_, o) => {
        if (!bg.isConnected) {
          o.disconnect();
          if (!done) res(null);
        }
      }).observe(document.body, { childList: true });
    });
  }
  /* ---------- 지원 포켓몬 (11-05 23:52 망령 「PT 추가가 아니라 포켓몬만 따로 도중에 부르는」 · 「캠페인마다 지원용 폴더를 따로 만들어서 거기에 연동」) ----------
   이 방과 이어진 세션 노트 캠페인의 지원 폴더(camp.data.mk.support · 아래 폴더 포함) 트레이너의 포켓몬을 골라 진영에 부른다 (GM).
   부른 포켓몬은 이 진영의 기존 PT(고른 트레이너)에 더해진다 — id = 트레이너id~원래id, rid = 제작기 id, sup.from = 지원 폴더 트레이너 이름 (11-06 망령). 내미는 건 평소처럼 */
  /* 11-28 망령 「망령 방 포켓몬 추가 제작기의 포켓 아일랜드 폴더랑 연동」: 세션 노트 캠페인과 안 이어진 방도 쓰게 —
    방 설정 rp.mkSupport(제작기 폴더 id)가 있으면 그 폴더, 없으면 이어진 캠페인의 지원 폴더, 둘 다 없으면 이 방에 쓸 폴더를 고른다 */
  const makerFd = x => (x.data && x.data.data) || x.data || {};
  async function supportFolder() {
    const own = (ST.state.rp || {}).mkSupport;
    if (own) return own;
    const NL = window.OM_NOTES;
    const L = NL && NL.linked ? await NL.linked(true) : null;
    const sup = L && ((L.data || {}).mk || {}).support;
    if (sup) return sup;
    return pickSupportFolder();
  }
  async function pickSupportFolder() {
    const MKD = await loadMaker(true);
    const cur = (ST.state.rp || {}).mkSupport || '';
    const fs = MKD.folders
      .map(f => ({ id: f.id, name: makerFd(f).name || f.id }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
    const id = await modalAnswer(
      `<div class="mhead"><h2>이 방의 지원 폴더 <small class="dim">「+ 포켓몬」이 읽는 제작기 폴더</small></h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="row" style="gap:6px;flex-wrap:wrap">${fs.map(f => `<button class="btn${f.id === cur ? ' pri' : ''}" data-sf="${esc(f.id)}">${esc(f.name)}</button>`).join('')}</div>`,
      'sf'
    );
    if (!id) return '';
    set(['rp', 'mkSupport'], id);
    return id;
  }
  async function openAddMon(side) {
    if (ST.role !== 'gm') return toast('GM 만 부를 수 있다');
    const sup = await supportFolder();
    if (!sup) return;
    const MKD = await loadMaker(true);
    const fd = makerFd;
    const under = new Set([sup]);
    for (let g = 1; g; ) {
      g = 0;
      for (const f of MKD.folders) {
        const p = fd(f).parent;
        if (p && under.has(p) && !under.has(f.id)) {
          under.add(f.id);
          g = 1;
        }
      }
    }
    const fname = (MKD.folders.find(f => f.id === sup) ? fd(MKD.folders.find(f => f.id === sup)).name : '') || sup;
    const trs = MKD.trainers.filter(t => under.has(fd(t).folder)).sort((a, b) => ((a.data || {}).ord || 0) - ((b.data || {}).ord || 0));
    const groups = [];
    for (const t of trs) {
      let P;
      try {
        P = I().party(
          t,
          MKD.pokemon.filter(p => ((p.data || {}).tid || fd(p).tid) === t.id)
        );
      } catch (e) {
        console.warn(e);
        continue;
      }
      if (P.mons.length) groups.push(P);
    }
    if (!groups.length) {
      toast(`지원 폴더 「${fname}」에 포켓몬이 없다 — 다른 폴더를 고른다`);
      if (await pickSupportFolder()) openAddMon(side);
      return;
    }
    const inB = B().mons || {};
    const sel = new Set();
    const md =
      openModal(`<div class="mhead"><h2>${side === 'left' ? '좌측' : '우측'} 진영에 포켓몬 부르기 <small class="dim">🛟 ${esc(fname)}</small></h2><span class="sp"></span><button class="btn ghost xs" id="amSf" title="이 방에서 「+ 포켓몬」이 읽는 제작기 폴더를 바꾼다">폴더 바꾸기</button><button class="btn ghost" data-x>닫기</button></div>
  <p class="small dim" style="margin-top:0">고른 포켓몬이 이 진영의 PT(트레이너)에 더해진다 — PT 가 여럿이면 다음에 고른다. 그 PT 주인이 지시하고, 내미는 건 평소처럼 등장 · 교대로.</p>
  ${groups
    .map(
      G =>
        `<div class="sec">${esc(G.trainer.name || G.trainer.id)}</div><div class="addmon">${G.mons
          .map(m => {
            const had = !!inB[m.id];
            return `<button type="button" class="amc${had ? ' had' : ''}" data-am="${esc(m.id)}" ${had ? 'disabled title="이미 배틀에 있다"' : ''}><span class="por" style="${m.image ? `background-image:url('${esc(m.image)}')` : ''}"></span><span><b>${esc(m.name)}</b><small class="dim">Lv ${m.lv || '-'} · ${(m.typesKo || m.types || []).filter(x => x && x !== '-').join('/')}${had ? ' · 배틀에 있음' : ''}</small></span></button>`;
          })
          .join('')}</div>`
    )
    .join('')}
  <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn pri" id="amGo" disabled>고른 <b id="amN">0</b>체 부르기</button></div>`);
    $('#amSf', md).onclick = async () => {
      closeModal();
      if (await pickSupportFolder()) openAddMon(side);
    };
    md.querySelectorAll('[data-am]').forEach(
      x =>
        (x.onclick = () => {
          const id = x.dataset.am;
          if (sel.has(id)) sel.delete(id);
          else sel.add(id);
          x.classList.toggle('on', sel.has(id));
          $('#amN', md).textContent = sel.size;
          $('#amGo', md).disabled = !sel.size;
        })
    );
    $('#amGo', md).onclick = async () => {
      closeModal();
      /* 11-06 00:18 망령 「새 트레이너가 아니라 기존 PT 에 추가되어야지」: 이 진영 트레이너(PT) 하나를 골라 그 PT 에 더한다 — 하나뿐이면 바로 */
      const b = B();
      const tids = ((b.sides || {})[side] || {}).trainers || [];
      const T = tids.map(id => (b.trainers || {})[id]).filter(Boolean);
      if (!T.length) return toast('이 진영에 PT 가 없다 — 먼저 「+ 파티」로 불러온다');
      const tid =
        T.length === 1
          ? T[0].id
          : await modalAnswer(
              `<div class="mhead"><h2>어느 PT 에 더할까</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="row" style="gap:6px;flex-wrap:wrap">${T.map(t => `<button class="btn" data-tt="${esc(t.id)}">${esc(t.name || t.id)} <small class="dim">${Object.values(b.mons || {}).filter(x => x.tid === t.id).length}체</small></button>`).join('')}</div>`,
              'tt'
            );
      if (!tid) return;
      for (const G of groups) {
        const ms = G.mons.filter(m => sel.has(m.id));
        if (ms.length) await addMons(side, tid, ms, G.trainer.name || '');
      }
    };
  }
  async function addMons(side, tid, mons0, from) {
    const mons = mons0.map(x => JSON.parse(JSON.stringify(x)));
    {
      const DU = window.OM_DB_UI;
      if (DU && DU.fillEff && mons.some(m => (m.ability && !m.abilityEff) || (m.pots || []).some(p => !p.eff))) {
        if (DU.ensureMaker) await DU.ensureMaker();
        for (const m of mons) DU.fillEff(m);
      }
    }
    const b0 = JSON.parse(JSON.stringify(B())),
      nb = JSON.parse(JSON.stringify(b0));
    const tr = (nb.trainers || {})[tid];
    if (!tr) {
      toast('그 트레이너가 배틀에 없다');
      return false;
    }
    tr.pids = Array.isArray(tr.pids) ? tr.pids : [];
    const add = [];
    for (const mon of mons) {
      const mid = tid + '~' + mon.id;
      if (nb.mons[mid] || nb.mons[mon.id]) continue;
      mon.rid = mon.id;
      mon.id = mid;
      mon.tid = tid;
      mon.sup = { from: from || '' };
      prepMon(mon, side, Object.values(nb.mons).filter(x => x.tid === tid).length);
      nb.mons[mid] = mon;
      tr.pids.push(mid);
      add.push(mon);
    }
    if (!add.length) {
      toast('부를 포켓몬이 없다 (이미 배틀에 있다)');
      return false;
    }
    const rk = { trainers: 0, sides: 1, mons: 2 };
    const ops = diffOps(['battle'], b0, nb, 3);
    ops.sort((x, y) => (rk[x[0][1]] ?? 3) - (rk[y[0][1]] ?? 3));
    if (!(await setMany(ops))) return false;
    toast(`${add.map(m => m.name).join(' · ')} — ${tr.name} PT 에 합류`);
    sysLog(
      `【지원】 ${add.map(m => '「' + m.name + '」').join(' · ')}${from ? ` (${from})` : ''} — ${tr.name}의 PT 에 합류 (${side === 'left' ? '좌측' : '우측'} 벤치)`,
      'battle'
    );
    VIEW = 'battle';
    renderScene();
    return true;
  }
  /* 배틀에 올릴 포켓몬 초기화: 시트의 남은 HP·상태 이상·빈사(결과 정리로 돌려받은 것)로 시작 */
  /* 11-04 망령 「레이드 배틀 자동화가 안되있어?」: 「레이드 배틀 : X」 포텐셜이 있는 야생은 조우 때 배리어를 바로 건다 (상세 창 「레이드」 칸과 같은 기본값). 예전엔 포텐셜 글만 실리고 m.raid 가 비어 GM 이 손으로 넣어야 했다 — 봉인 서고 보스가 배리어 없이 한 방에 쓰러진 것 */
  /* 11-28 망령 「『레이드 배틀』의 대미지 컷도 적용이 안 되고 있는데」(3재앙): 야생 조우만 걸던 것을 배틀에 올리는 모든 포켓몬(prepMon)으로 — 제작기 트레이너 파티로 부른 보스도 */
  function raidInit(mon) {
    const p = (mon.pots || []).find(p => p && /레이드 배틀\s*:\s*\d+/.test(String(p.name || '')));
    if (!p || (mon.raid && +mon.raid.segments > 0)) return;
    const X = +String(p.name).match(/레이드 배틀\s*:\s*(\d+)/)[1];
    if (X > 0) mon.raid = { cure: 1, cstat: 1, rup: 1, rmod: 0, cond: 'cap', segments: X, broken: 0, phase: 1, brk: 0 };
  }
  function prepMon(mon, side, i) {
    mon.side = side;
    mon.slot = i;
    mon.entry = '';
    mon.started = false;
    /* 10-26 던전 시험: 스킬 체크 패널티(「발이 묶임 — 스피드 −1」 등)가 시트 포켓몬의 랭크에 남는데 배틀을 차릴 때 0 으로 지워졌다 — 시트의 랭크를 들고 들어간다 (「결과 정리」가 시트 랭크를 다시 0 으로) */ const rk0 =
      mon.rank || {};
    mon.rank = { attack: 0, defense: 0, specialattack: 0, specialdefense: 0, speed: 0, accuracy: 0, evasion: 0, critical: 0 };
    for (const k in mon.rank) if (+rk0[k]) mon.rank[k] = Math.max(-6, Math.min(6, +rk0[k]));
    mon.mod = {};
    mon.states = Object.assign({}, mon.sheetStates || {});
    mon.teraActive = false;
    delete mon.teraUsed;
    delete mon.itemUsed;
    delete mon.form0;
    delete mon.formIdx;
    mon.hp = { max: mon.stats[0], cur: mon.states.Dead ? 0 : mon.sheetHp == null ? mon.stats[0] : Math.min(mon.sheetHp, mon.stats[0]) };
    raidInit(mon);
  }
  /* ---------- 함께 지시하기 · 합치기 (10-23 망령): 같은 진영에 트레이너가 있으면 「+ 파티」로 부른 파티를 그 트레이너에 합친다.
   포켓몬 목록 · 고유 · 전용(포켓몬에 붙어 옴) · 4식 6령이 한 트레이너로 모이고 지시 창 하나를 같이 쓴다. 손님 좌석은 시트의 co(함께 지시)에 적는다 ---------- */
  function mergeHosts(side, tid) {
    const b = B();
    const own = h => ST.role === 'gm' || h.id === ST.seat || (((roster().trainers || {})[h.id] || {}).co || []).includes(ST.seat);
    return (((b.sides || {})[side] || {}).trainers || [])
      .map(id => (b.trainers || {})[id])
      .filter(h => h && h.id !== tid && h.srcTid !== tid && !(h.mates || []).some(x => x.id === tid) && own(h));
  }
  /* 12-21 망령 「카렌 꺼 지령하고 4식만 … 파티 합산으로 나와야지」: 4식 · 6령 고르기의 기본을 「주인 것으로 통일」에서 「모두 합치기」로 (맨 앞) */
  function askMerge(hosts, g, mons, side) {
    return new Promise(res => {
      const OD = window.OM_ORDERS;
      const gT = Object.assign({}, g);
      if (!gT.orderCount || !Object.keys(gT.orderCount).length) Object.assign(gT, OD.auto(gT, gT.orderPreset || 'assoc', gT.orderBase || 1));
      const sep =
        ST.role === 'gm' || g.id === ST.seat
          ? '<b>따로 세우기 (개인전)</b> — 같은 진영에 서지만 지시 · 벤치 · 도감 정보를 나누지 않고 서로 적으로 싸운다'
          : '내 자리 파티를 이 파티로 바꾸기';
      const m =
        openModal(`<div class="mhead"><h2>${side === 'left' ? '좌측' : '우측'}에 이미 트레이너가 있다</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="mgopt"><label><input type="radio" name="mgm" value="merge" checked> <b>함께 지시하기</b> — ${hosts.length > 1 ? `<select id="mgHost">${hosts.map(h => `<option value="${esc(h.id)}">${esc(h.name)}</option>`).join('')}</select>` : `<b>${esc(hosts[0].name)}</b>`} 와(과) 「${esc(g.name)}」 를 한 트레이너로 합친다</label>
   <label><input type="radio" name="mgm" value="sep"> ${sep}</label>
   <label><input type="radio" name="mgm" value="swap"> <b>교체하기</b> — ${hosts.length > 1 ? `<select id="mgSwap">${hosts.map(h => `<option value="${esc(h.id)}">${esc(h.name)}</option>`).join('')}</select>` : `<b>${esc(hosts[0].name)}</b>`} 를(을) 빼고 「${esc(g.name)}」 를 그 자리에 넣는다 <small class="dim">빠진 트레이너 · 포켓몬은 배틀에서 내려간다</small></label></div>
  <div id="mgBody"><div class="sec">4식 · 6령</div><div class="mgord"><label><input type="radio" name="mgo" value="both" checked> 모두 합치기 (파티 합산) <small class="dim">같은 이름은 횟수를 더한다 · 2개까지</small></label><label><input type="radio" name="mgo" value="host"> <span id="mgHn"></span> 것으로 통일</label><label><input type="radio" name="mgo" value="guest"> ${esc(g.name)} 것으로 통일</label></div>
   <div class="sec">합친 결과 미리 보기</div><div class="mgprev" id="mgPrev"></div></div>
  <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" id="mgGo">불러오기</button></div>`);
      const hostOf = () => {
        const s = m.querySelector('#mgHost');
        return s ? hosts.find(h => h.id === s.value) : hosts[0];
      };
      const draw = () => {
        const merge = m.querySelector('[name=mgm]:checked').value === 'merge';
        m.querySelector('#mgBody').style.display = merge ? '' : 'none';
        if (!merge) return;
        const h = hostOf();
        const mode = m.querySelector('[name=mgo]:checked').value;
        m.querySelector('#mgHn').textContent = h.name0 || h.name;
        const r = Object.assign({}, h, OD.merge(h, gT, mode));
        const hm = Object.values(B().mons || {})
          .filter(x => x.tid === h.id)
          .sort((x, y) => (x.slot || 0) - (y.slot || 0));
        const U = [...(h.unique || []), ...(g.unique || [])].filter(u => u && u.name);
        m.querySelector('#mgPrev').innerHTML =
          `<div class="mghead"><b>${esc([h.name0 || h.name, ...(h.mates || []).map(x => x.name), g.name].join(' & '))}</b><span class="small dim">자질 ${esc(
            Object.entries(bestRanks(h.ranks, gT.ranks))
              .map(([k, v]) => k + ' ' + v)
              .join(' · ')
          )} (높은 쪽) · </span><span class="small dim">포켓몬 ${hm.length} + ${mons.length} = ${hm.length + mons.length}체 · 고유 ${U.length}개</span></div>
   <div class="mgmons">${[...hm, ...mons].map(x => `<span class="mgm ${hm.includes(x) ? '' : 'g'}" title="${esc(hm.includes(x) ? h.name0 || h.name : g.name)}">${esc(x.name)}</span>`).join('')}</div>
   ${U.length ? `<div class="mgmons">${U.map(u => `<span class="mgm u">고유 · ${esc(u.name)}</span>`).join('')}</div>` : ''}${OD.chips(r)}${mergeWarnHtml(h, gT, mode)}`;
      };
      m.querySelectorAll('input[type=radio],select').forEach(x => (x.onchange = draw));
      draw();
      m.querySelector('#mgGo').onclick = () => {
        const merge = m.querySelector('[name=mgm]:checked').value === 'merge';
        const mm = m.querySelector('[name=mgm]:checked').value;
        const sw = m.querySelector('#mgSwap');
        const v = merge
          ? { mode: 'merge', host: hostOf().id, ord: m.querySelector('[name=mgo]:checked').value, gT }
          : mm === 'swap'
            ? { mode: 'swap', host: sw ? sw.value : hosts[0].id }
            : { mode: 'sep' };
        closeModal();
        res(v);
      };
      m.querySelectorAll('[data-x]').forEach(x => x.addEventListener('click', () => res(null)));
    });
  }
  /* 11-28 망령 「4식 6령은 파티 단위로 묶여 있을 땐 같이 회복을 공유」: 합친 트레이너의 가득 값 = 남은 횟수와 같은 방식(OD.merge)으로 양쪽 가득 값을 합친 것.
     휴식(skill_ui applyRest)이 이 값까지 채운다 — 없으면 주인 혼자 몫으로 채워서 합친 횟수가 줄었다.
     12-31: 각자의 가득 값은 PPOOL.maxOf 로 본다 — 2체 기준에서 안 고른 것 · 각성체 대가로 뺀 것까지 넣어, 시합 개시 때 셋의 합보다 많이 채워지던 것 */
  function mergedOrdFull(H, g, ord) {
    const maxOf = t => window.OM_PPOOL.maxOf(t.srcTid || t.id, t);
    const hFull = maxOf(H);
    const gFull = maxOf(g);
    return window.OM_ORDERS.merge(Object.assign({}, H, { orderCount: hFull }), Object.assign({}, g, { orderCount: gFull }), ord).orderCount;
  }
  /* 12-21 망령 「여러명 합체하면 자질은 참여자 중 제일 높은 것으로 — 지금 가장 먼저 등록된 사람걸로 하네」:
     자질 등급의 높낮이 = 등급표(E D C B A AA AAA S) 자리 × 3 + 꼬리표(+ 는 1 · − 는 −1). 모르는 글자는 가장 낮게 */
  const RANK_ORDER = ['E', 'D', 'C', 'B', 'A', 'AA', 'AAA', 'S'];
  function rankScore(rank) {
    const m = String(rank || '')
      .trim()
      .toUpperCase()
      .match(/^([A-Z]+)([+-])?$/);
    const at = m ? RANK_ORDER.indexOf(m[1]) : -1;
    return at < 0 ? -9 : at * 3 + (m[2] === '+' ? 1 : m[2] === '-' ? -1 : 0);
  }
  function bestRanks(a, b) {
    const out = Object.assign({}, a || {});
    for (const k of Object.keys(b || {})) if (rankScore(b[k]) > rankScore(out[k])) out[k] = b[k];
    return out;
  }
  /* 12-21 망령 「등록 때 경고도 해둬」: 같은 4식 · 지령이 2개를 넘어 잘리면 고르기 창에 알린다 */
  function mergeWarnHtml(h, g, mode) {
    const OD = window.OM_ORDERS;
    const cuts = OD.mergeCuts(h, g, mode);
    return cuts.length ? `<div class="mgwarn">⚠ 같은 4식 · 지령은 합쳐서 2개까지 — ${esc(OD.cutsText(cuts))}</div>` : '';
  }
  /* 배틀 트레이너 H 에 g 를 합친다 (사본 H 만 고친다 — 포켓몬은 부르는 쪽에서). gT = 4식 6령을 채운 g · ord = host | guest | both. 돌려줌: 상한 2개에 걸려 잘린 4식 6령 */
  function joinTrainer(H, g, gT, ord) {
    const gSeat = (ST.state.seats || {})[g.id] ? g.id : '';
    H.mates = (H.mates || []).concat([{ id: g.id, name: g.name, image: g.image || '', seat: gSeat, misag: gT.misag || null }]);
    H.name0 = H.name0 || H.name;
    H.name = [H.name0, ...H.mates.map(x => x.name)].join(' & ');
    H.ranks0 = H.ranks0 || Object.assign({}, H.ranks || {});
    H.ranks = bestRanks(H.ranks, gT.ranks);
    const have = new Set((H.unique || []).map(u => u && u.name));
    H.unique = (H.unique || []).concat(
      (g.unique || [])
        .filter(u => u && u.name)
        .map(u => {
          const o = JSON.parse(JSON.stringify(u));
          if (have.has(o.name)) o.name = o.name + ' (' + g.name + ')';
          o.from = g.name;
          return o;
        })
    );
    if (g.uUses) H.uUses = Object.assign({}, g.uUses, H.uUses || {});
    const teamPor = String(((roster().trainers || {})[H.id] || {}).teamPor || '');
    if (teamPor) {
      H.image0 = H.image0 || H.image || '';
      H.image = teamPor;
      H.teamPor = teamPor;
    }
    const ordCuts = window.OM_ORDERS.mergeCuts(H, gT, ord);
    const ordFull = mergedOrdFull(H, gT, ord);
    Object.assign(H, window.OM_ORDERS.merge(H, gT, ord));
    H.ordFull = ordFull;
    return ordCuts;
  }
  /* 01-02 망령 「던전 배틀에서 불려왔을 때 함께 지시하기 설정 안되있어? 왜 안묶여 있어」: 배틀 b(사본)에 이미 선 트레이너 여럿을 맨 앞 사람에게 모은다.
     포켓몬은 나와 있는 자리 · HP · 상태 그대로 주인(otid)만 적는다 */
  function joinInBattle(b, ids) {
    const H = b.trainers[ids[0]];
    const ownMons = tid =>
      Object.values(b.mons)
        .filter(m => m.tid === tid)
        .sort((x, y) => (x.slot || 0) - (y.slot || 0));
    const fired = Object.assign({}, ((b.cmds || {})[H.id] || {}).fired);
    for (const id of ids.slice(1)) {
      const g = b.trainers[id];
      const base = ownMons(H.id).length;
      ownMons(id).forEach((m, i) => Object.assign(m, { otid: m.otid || id, oname: m.oname || g.name, tid: H.id, slot: base + i }));
      H.pids = [...new Set([...(H.pids || []), ...(g.pids || [])])];
      joinTrainer(H, g, g, 'both');
      for (const [mid, x] of Object.entries(((b.cmds || {})[id] || {}).fired || {})) fired[mid] = Object.assign({}, fired[mid], x);
      delete b.trainers[id];
      if (b.cmds) delete b.cmds[id];
      for (const s of Object.values(b.sides)) s.trainers = s.trainers.filter(x => x !== id);
    }
    if (Object.keys(fired).length) b.cmds[H.id] = Object.assign({}, b.cmds[H.id], { fired });
    return H;
  }
  /* 합친 뒤: 손님 좌석에게 지시 권한(시트의 co)을 주고 그림을 한 장으로. coAdd = 이 배틀 때문에 준 좌석 — 던전으로 돌아갈 때 거둔다(unjoinOps) */
  async function joinAfter(hostId, was) {
    const H = (B().trainers || {})[hostId];
    const co = ((roster().trainers || {})[hostId] || {}).co || [];
    const seats = H.mates.map(x => x.seat).filter(Boolean);
    const coAdd = seats.filter(s => !co.includes(s) || (was || []).includes(s));
    await setMany([
      [['battle', 'trainers', hostId, 'coAdd'], coAdd],
      [['roster', 'trainers', hostId, 'co'], [...new Set([...co, ...seats])]]
    ]);
    if (!H.teamPor) mergePor(hostId, [H.image0 || H.image || '', ...H.mates.map(x => x.image || '')]);
  }
  /* 함께 지시하기 창의 「한 팀으로 묶기」 (GM): 이미 차린 배틀에서 따로 선 같은 진영 트레이너를 합친다. 지시를 적는 단계에서만 — 턴이 돌아가는 중에 주인이 바뀌면 순서표와 어긋난다 */
  async function bindSide(side) {
    if (ST.role !== 'gm') return;
    if (+B().phase) return toast('턴이 진행 중이다 — 다음 지시 입력 때 묶을 수 있다');
    const ids = ((B().sides || {})[side] || {}).trainers.filter(id => B().trainers[id]);
    if (ids.length < 2) return;
    const b0 = B();
    const nb = JSON.parse(JSON.stringify(b0));
    const H = joinInBattle(nb, ids);
    await setMany([...diffOps(['battle'], b0, nb, 3), [['ready'], {}]]);
    await joinAfter(H.id);
    sysLog(`【함께 지시하기】 ${H.name} — 한 팀으로 묶었다. 이번 턴 지시는 같이 쓰는 지시 창에 다시 적는다`, 'battle');
    renderScene();
  }
  /* 던전으로 돌아갈 때 쓸 쓰기 묶음: 합친 배틀 트레이너 t 의 4식 6령 남은 횟수를 시트의 제 주인에게, 이 배틀 때문에 준 지시 권한은 거둔다 */
  function unjoinOps(t) {
    const RT = roster().trainers || {};
    const ops = Object.entries(window.OM_ORDERS.unmerge(t))
      .filter(([id]) => RT[id])
      .map(([id, left]) => [['roster', 'trainers', id, 'orderCount'], Object.assign({}, RT[id].orderCount || {}, left)]);
    const co = (RT[t.id] || {}).co || [];
    if ((t.coAdd || []).length) ops.push([['roster', 'trainers', t.id, 'co'], co.filter(s => !t.coAdd.includes(s))]);
    return ops;
  }
  async function mergeInto(hostId, g, mons, ord, gT) {
    const b0 = JSON.parse(JSON.stringify(B())),
      nb = JSON.parse(JSON.stringify(b0));
    const H = nb.trainers[hostId];
    if (!H) return toast('합칠 트레이너가 배틀에 없다');
    nb.mons = nb.mons || {};
    nb.sides = nb.sides || { left: { trainers: [] }, right: { trainers: [] } };
    if (nb.trainers[g.id] && g.id !== hostId) {
      for (const s of ['left', 'right']) if (nb.sides[s]) nb.sides[s].trainers = (nb.sides[s].trainers || []).filter(x => x !== g.id);
      delete nb.trainers[g.id];
      for (const k in nb.mons) if (nb.mons[k].tid === g.id) delete nb.mons[k];
    }
    for (const mon of mons) delete nb.mons[mon.id];
    const base = Object.values(nb.mons).filter(x => x.tid === hostId).length;
    mons.forEach((mon, i) => {
      prepMon(mon, H.side, base + i);
      mon.otid = g.id;
      mon.oname = g.name;
      mon.tid = hostId;
      nb.mons[mon.id] = mon;
    });
    H.pids = (H.pids || []).concat(mons.map(x => x.id));
    const gSeat = (ST.state.seats || {})[g.id] ? g.id : '';
    const ordCuts = joinTrainer(H, g, gT || g, ord);
    let ops = diffOps(['battle'], b0, nb, 3);
    const rk = { trainers: 0, sides: 1, mons: 2 };
    if (ST.role !== 'gm') ops = ops.filter(o => o[0][1] in rk);
    ops.sort((x, y) => (rk[x[0][1]] ?? 3) - (rk[y[0][1]] ?? 3));
    if (!(await setMany(ops))) return;
    const rt = (roster().trainers || {})[hostId];
    let coNote = '';
    if (gSeat && rt && (ST.role === 'gm' || hostId === ST.seat)) {
      const co = Array.isArray(rt.co) ? rt.co.slice() : [];
      if (!co.includes(gSeat)) {
        co.push(gSeat);
        if (await set(['roster', 'trainers', hostId, 'co'], co)) coNote = ` · ${(seats[gSeat] || {}).name || gSeat} 도 지시 창을 함께 쓴다`;
      }
    } else if (gSeat && !rt) coNote = ' · (시트에 없는 트레이너라 손님 좌석 권한은 GM 이 「함께 지시」로 준다)';
    const OL = { host: (H.name0 || '') + ' 것으로 통일', guest: g.name + ' 것으로 통일', both: '모두 합침' };
    if (!H.teamPor)
      mergePor(hostId, [H.image0 || H.image || '', ...H.mates.map(x => x.image || '')]); /* 10-25 망령: 초상도 합친다 (뒤에서 · 실패하면 그대로) */
    toast(`${H.name} — ${mons.length}체 합류`);
    sysLog(
      `【함께 지시하기】 ${H.name} (${H.side === 'left' ? '좌측' : '우측'}) — ${g.name} 의 파티 ${mons.length}체 합류 · 4식 6령: ${OL[ord] || ord}${ordCuts.length ? ` (같은 것은 2개까지: ${window.OM_ORDERS.cutsText(ordCuts)})` : ''}${coNote}`,
      'battle'
    );
    VIEW = 'battle';
    renderScene();
  }
  /* 10-25 망령: 함께 지시하기 — 정사각 초상 여럿을 비스듬히 잘라 한 장으로. 원래 그림은 image0 에 남긴다 */
  async function mergePor(hostId, urls) {
    try {
      urls = urls.filter(Boolean);
      if (urls.length < 2) return;
      const load = u =>
        new Promise(res => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = () => res(im);
          im.onerror = () => res(null);
          im.src = u;
        });
      const ims = (await Promise.all(urls.map(load))).filter(Boolean);
      if (ims.length < 2) return;
      const S = 512,
        n = ims.length,
        cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const x = cv.getContext('2d');
      x.fillStyle = '#111';
      x.fillRect(0, 0, S, S);
      const sk = S * 0.16;
      ims.forEach((im, i) => {
        const x0 = (S * i) / n,
          x1 = (S * (i + 1)) / n;
        x.save();
        x.beginPath();
        x.moveTo(i ? x0 + sk / 2 : 0, 0);
        x.lineTo(i < n - 1 ? x1 + sk / 2 : S, 0);
        x.lineTo(i < n - 1 ? x1 - sk / 2 : S, S);
        x.lineTo(i ? x0 - sk / 2 : 0, S);
        x.closePath();
        x.clip();
        const w = S / n + sk,
          cx = (x0 + x1) / 2,
          sc = Math.max(w / im.width, S / im.height),
          dw = im.width * sc,
          dh = im.height * sc;
        x.drawImage(im, cx - dw / 2, 0, dw, dh);
        x.restore();
      });
      x.strokeStyle = '#fff';
      x.lineWidth = 6;
      for (let i = 1; i < n; i++) {
        const xx = (S * i) / n;
        x.beginPath();
        x.moveTo(xx + sk / 2, 0);
        x.lineTo(xx - sk / 2, S);
        x.stroke();
      }
      const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9));
      if (!blob) return;
      const u = await DBS().uploadImage(`rooms/${ST.room}/merge_${hostId}_${Date.now().toString(36)}`, blob);
      if (!u) return;
      const H = (B().trainers || {})[hostId];
      if (!H) return;
      if (!H.image0) await set(['battle', 'trainers', hostId, 'image0'], H.image || '');
      await set(['battle', 'trainers', hostId, 'image'], u);
    } catch (e) {
      console.warn('mergePor', e);
    }
  }
  /* 12-21 슬라임 「3인 합성 이미지를 메인 트레이너 포트로 올릴 수 있는 기능 · 배틀 시작 전 컷씬도 — 지금은 맨 처음 사람 것만」:
     배틀 트레이너의 그림을 직접 고른 팀 그림(teamPor)으로. 원래 그림은 image0 에 남기고, 시트 트레이너에도 적어 다음 함께 지시하기 때 그대로 쓴다.
     VS 컷인(battle_ui teamImgOf)은 teamPor 가 있으면 스탠딩 대신 이 그림 하나를 띄운다 */
  function canTeamPor(tid) {
    const t = (B().trainers || {})[tid];
    if (!t) return false;
    if (ST.role === 'gm' || tid === ST.seat) return true;
    const rt = (roster().trainers || {})[tid] || {};
    return (rt.co || []).includes(ST.seat) || (t.mates || []).some(x => x && x.seat === ST.seat);
  }
  async function saveTeamPor(tid, url) {
    const t = (B().trainers || {})[tid];
    if (!t) return;
    const orig = t.image0 != null ? t.image0 : t.image || '';
    const ops = [
      [['battle', 'trainers', tid, 'image0'], orig],
      [['battle', 'trainers', tid, 'image'], url || orig],
      [['battle', 'trainers', tid, 'teamPor'], url || null]
    ];
    if (!(await setMany(ops))) return;
    const rt = (roster().trainers || {})[tid];
    if (rt && (ST.role === 'gm' || tid === ST.seat)) await set(['roster', 'trainers', tid, 'teamPor'], url || null);
    sysLog(`【팀 그림】 ${t.name} — ${url ? '메인 트레이너 그림을 팀 그림으로 바꿨다' : '원래 그림으로 되돌렸다'}`, 'battle');
    renderScene();
  }
  function teamPorHtml(t) {
    const cur = t.teamPor || '';
    const names = [t.name0 || t.name, ...(t.mates || []).map(x => x && x.name)].filter(Boolean);
    return `<div class="mhead"><h2>팀 그림 — ${esc(t.name)}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="small dim" style="margin-bottom:8px">여럿이 함께 지시할 때 진영 머리(트레이너 칸)와 시합 개시 VS 컷인에 이 그림 한 장이 나온다. ${names.length > 1 ? esc(names.join(' · ')) + ' 이 함께 든 그림을 올려 두면 좋다.' : ''} 시트 트레이너에도 적어 두어 다음 배틀에서 함께 지시하기로 합칠 때 그대로 쓴다.</div>
  <div class="tpor-wrap"><div class="tpor-prev" id="tp_prev" style="${t.image ? `background-image:url('${esc(t.image)}')` : ''}"></div>
  <div class="tpor-form"><label class="btn sm">파일 올리기<input type="file" accept="image/*" id="tp_f" hidden></label>
  <input type="text" id="tp_u" value="${esc(cur)}" placeholder="또는 그림 주소 https://…">
  <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm ghost" id="tp_orig" ${cur ? '' : 'disabled'}>원래 그림으로</button><span class="sp"></span><button class="btn pri" id="tp_ok">적용</button></div></div></div>`;
  }
  function openTeamPor(tid) {
    const t = (B().trainers || {})[tid];
    if (!t || !canTeamPor(tid)) return;
    const m = openModal(teamPorHtml(t));
    m.classList.add('pkmodal');
    const inp = m.querySelector('#tp_u');
    const prev = () =>
      (m.querySelector('#tp_prev').style.backgroundImage = inp.value.trim() ? `url('${inp.value.trim().replace(/'/g, '%27')}')` : '');
    inp.oninput = prev;
    m.querySelector('#tp_f').onchange = async ev => {
      const f = ev.target.files[0];
      if (!f) return;
      toast('올리는 중…');
      try {
        inp.value = await DBS().uploadImage(`rooms/${ST.room}/teampor_${tid}_${Date.now().toString(36)}`, f);
        prev();
        toast('올렸다 — 「적용」을 누르면 바뀐다');
      } catch (e) {
        toast(e.message);
      }
    };
    m.querySelector('#tp_orig').onclick = () => {
      closeModal();
      saveTeamPor(tid, '');
    };
    m.querySelector('#tp_ok').onclick = () => {
      const u = inp.value.trim();
      if (u && !/^https?:\/\//.test(u)) return toast('https:// 로 시작하는 주소나 파일을 골라 줘');
      closeModal();
      if (u !== (t.teamPor || '')) saveTeamPor(tid, u);
    };
  }
  /* ---------- 2체 기준 (10-30 망령: 「웹툴에서 파티 추가, 불러오기, 던전 참여할 때 2체 기준으로도 들어갈 수 있게」) ----------
   미사그 대학 트레이너(각성체가 있는 로스터 트레이너)는 roster.trainers.<id>.two 를 켜면 각성체 2체만 배틀 · 던전에 들어간다.
   지시는 제작기 지시 체계 「2체 기준」에서 고른 것(twoPick)만 남기고 나머지 횟수는 0 — 0 으로 만든 값은 twoSave 에 두었다가 끄면 돌려준다.
   시트(로스터)의 포켓몬 목록은 그대로 6체. */
  /* 11-28 망령 「파티 불러오기 할 때 GM 파티들도 대여 가능으로 뜬다 — 그러면 안 되지」: 좌석(PL)이 불러올 수 있는 파티 =
     내 자리(추가 파티 X~n 포함) · 함께 지시(co)에 든 파티 · 다른 PL 이 앉은 자리의 파티(빌려 쓰기 — 제작기 종류가 NPC 여도). 아무도 앉지 않은 GM 파티 · 야생은 안 된다 */
  function seatCanLoad(tid) {
    if (ST.role === 'gm') return true;
    const t = (roster().trainers || {})[tid];
    if (!t) return false;
    const seat = ST.seat || '';
    const base = String(tid).split('~')[0];
    const mine = new Set([seat, ...(ST.mySeats || [])].filter(Boolean));
    if (mine.has(tid) || mine.has(base) || (t.co || []).includes(seat)) return true;
    return !t.wild && !!(ST.state.seats || {})[base];
  }
  function twoAble(t) {
    return hasAwaken(t) || !!teamOf(t);
  }
  function hasAwaken(t) {
    const ms = roster().mons || {};
    return !!t && (t.pids || []).some(id => ms[id] && ms[id].awaken);
  }
  /* 12-31 망령 「폰의 파티 기능에서 능동적으로 파티원의 멤버 구성(2체, 3체, 6체, 또는 0체로 미참여 설정)」:
     휴대폰 「파티 → 내 편성」에서 고른 포켓몬 목록 = roster.trainers.<id>.team ([] = 미참여 · 없으면 예전대로 전부 또는 2체 기준).
     적은 편성(teamPicks)이면 two 도 같이 켜져 고른 4식 · 6령만 들고 간다 */
  const TEAM_SMALL = 3;
  function teamOf(t) {
    if (!t || !Array.isArray(t.team)) return null;
    const ms = roster().mons || {};
    return (t.pids || []).filter(id => ms[id] && t.team.includes(id));
  }
  /* 고른 4식 · 6령만 들고 가는 편성인가: 1인 기준 시트는 늘, 미사그(각성체가 있는 시트)는 3체까지. 그 밖의 시트는 몇 체든 전부 들고 간다 */
  function teamPicks(t, n) {
    return n > 0 && (!!t.solo || (n <= TEAM_SMALL && (!!t.misag || hasAwaken(t))));
  }
  function sitsOut(t) {
    return !!t && Array.isArray(t.team) && !t.team.length;
  }
  /* 12-21 슬라임 「각성체 말고 다른 서브 가져오는 기능은 없는 거 같은디 · 2:2 할 때 서브 기능이 안 먹힌다」: 서브를 데려가는 2체 기준 (처음엔 3체 = 각성체 2 + 서브 1 로 만들었다가 같은 날 교체로 바꿈 — twoPids).
     서브 후보 = 제작기에서 「서브」로 체크한 PL 포켓몬(mon.sub), 데려갈 한 체 = roster.trainers.<id>.twoSub (2체 기준이 켜져 있을 때만 뜻이 있다) */
  function twoSubs(t) {
    const ms = roster().mons || {};
    return ((t && t.pids) || []).filter(id => ms[id] && ms[id].sub && !ms[id].awaken);
  }
  /* 12-21 망령 「서브는 기존 룰에 따라 서브 각성체랑 체인지 할 수 있는 개념」(카드에서 「서브 각성체와 교체 (2체 유지)」):
     서브를 데려가면 서브 각성체(각성 (보조) = awaken 'c' · 없으면 뒤쪽 각성체) 자리에 서브가 들어간다 — 늘 2체. 예전 3체(각성체 2 + 서브)는 걷었다 */
  function twoPids(t) {
    const ms = roster().mons || {};
    const L = (t && t.pids) || [];
    const team = teamOf(t);
    if (team) return team;
    if (!t || !t.two) return L;
    const aw = L.filter(id => ms[id] && ms[id].awaken);
    if (!t.twoSub || !ms[t.twoSub]) return aw;
    const out = aw.length > 1 ? aw.find(id => ms[id].awaken === 'c') || aw[aw.length - 1] : '';
    return L.filter(id => (aw.includes(id) && id !== out) || id === t.twoSub);
  }
  /* 12-31 망령 「4식 6령은 2체 배틀 3체 배틀일 때의 세팅도 가능한거지?」: 휴대폰에서 고른 것은 2체용 · 3체용을 따로 둔다 — roster.trainers.<id>.pickN = {2: {o, c}, 3: {o, c}} */
  function pickSlot(t, n) {
    return n === 3 || t.solo === 3 ? 3 : 2;
  }
  /* 지금 들고 가는 4식 · 6령 종류: 휴대폰에서 고른 것(pickN) → 제작기 「2체 기준」에서 고른 것(서브로 바꿔 나가도 2체라 같다). 안 골랐으면 null */
  function twoPickOf(t) {
    const base = (t.pickN || {})[pickSlot(t, twoPids(t).length)] || t.twoPick0 || t.twoPick;
    return base ? { o: [...(base.o || [])], c: [...(base.c || [])] } : null;
  }
  /* 01-02 파편 「메인 빠지는 예외적인 경우라 전위 안 빠짐」 · 망령 「경고만 울리고 할 수 있겐 해둬」: 메인 각성체(각성 (대가) = awaken 'free')도 뺄 수 있고, 막지 않고 알리기만 한다.
     mainOut = 그 편성에서 빠진 메인의 id (미참여거나 메인이 들어 있으면 빈 글) */
  function mainOut(t, ids) {
    const ms = roster().mons || {};
    if (!ids.length) return '';
    return ((t && t.pids) || []).find(id => ms[id] && ms[id].awaken === 'free' && !ids.includes(id)) || '';
  }
  /* 메인을 안 데려가도 대가 A-2 는 걸린다(battle_ui misagMain) — 짤 때 미리 알린다 */
  function mainOutText(id) {
    const m = roster().mons[id];
    const M = ((roster().trainers || {})[m.tid] || {}).misag || {};
    const a2 = (M.items || []).some(x => x.key === 'A-2') ? ' · 대가 A-2 로 아군의 역할이 전부 무효가 된다' : '';
    return josa(`메인 각성체 ${m.name}이(가) 빠진 편성이다. 예외로 허락된 경우만 쓴다${a2}`);
  }
  /* 메인 대신 서브를 데려가는 2체. 휴대폰에서 직접 짠 편성과 같은 꼴(team)로 적힌다 */
  function noMainPids(t, sub) {
    const ms = roster().mons || {};
    return (t.pids || []).filter(id => ms[id] && (id === sub || (ms[id].awaken && ms[id].awaken !== 'free')));
  }
  function noMainSubs(t) {
    return twoSubs(t).filter(id => noMainPids(t, id).length === 2 && mainOut(t, noMainPids(t, id)));
  }
  /* 단추 한 번에 한 칸씩: 6체 → 2체(각성체만) → 2체(보조 각성체를 서브 ① · ② 로 교체) → 2체(메인을 서브 ① · ② 로 교체) → 6체 */
  function twoNext(t) {
    const off = { on: false, sub: '' };
    const team = teamOf(t);
    const swaps = noMainSubs(t).map(sub => ({ on: true, sub, noMain: true }));
    if (team) {
      const now = swaps.findIndex(x => noMainPids(t, x.sub).join() === team.join());
      return (now >= 0 && swaps[now + 1]) || off;
    }
    if (!t.two) return { on: true, sub: '' };
    const S = twoSubs(t);
    const k = S.indexOf(t.twoSub);
    return k + 1 < S.length ? { on: true, sub: S[k + 1] } : swaps[0] || off;
  }
  function twoLabel(t) {
    const team = teamOf(t);
    if (team) return team.length ? `${team.length}체${mainOut(t, team) ? ' · 메인 없이' : ''}` : '미참여';
    if (!t.two) return t.pids && t.pids.length > 6 ? `${t.pids.length}체` : '6체';
    const m = t.twoSub && (roster().mons || {})[t.twoSub];
    return m ? `2체 · 서브 ${m.name}` : '2체';
  }
  const TWO_TITLE =
    '미사그 대학: 누를 때마다 6체 → 2체(각성체만) → 2체(서브 각성체 대신 서브) → 2체(메인 대신 서브) 차례로. 4식 · 6령은 제작기 「2체 기준」에서 고른 것. 휴대폰 「파티」에서 직접 짠 편성이면 누를 때 전부로 돌아간다';
  /* 12-21 슬라임 「2체 뽑기는 여전히 각성체만 됨」: 「서브」 표시가 생기기 전에 불러온 방 시트에는 서브가 없다 —
     서브가 하나도 없으면 제작기에서 서브 표시만 받아 와 방 시트에 적는다(시트의 다른 값은 그대로) */
  async function pullSubs(tid) {
    const t = roster().trainers[tid];
    if (!t || !t.misag || twoSubs(t).length || !DBS().makerParty) return;
    let party = null;
    try {
      party = await DBS().makerParty(t.mkId || tid);
    } catch (e) {
      console.warn('pullSubs', e);
    }
    if (!party || !party.trainer) return;
    const ms = roster().mons || {};
    const ops = party.pokemon
      .filter(doc => ((doc.data && doc.data.data) || doc.data || {}).sub && ms[doc.id] && !ms[doc.id].awaken && (t.pids || []).includes(doc.id))
      .map(doc => [['roster', 'mons', doc.id, 'sub'], true]);
    if (!ops.length) return;
    await setMany(ops);
  }
  async function cycleTwo(tid) {
    if (!roster().trainers[tid]) return false;
    const noSub = !twoSubs(roster().trainers[tid]).length;
    if (noSub && (ST.role === 'gm' || tid === ST.seat)) await pullSubs(tid);
    const t = roster().trainers[tid];
    const n = twoNext(t);
    const ok = n.noMain ? await setNoMain(tid, n.sub) : await setTwo(tid, n.on, n.sub);
    if (ok && t.two && !teamOf(t) && !n.on && !twoSubs(t).length)
      toast(`${t.name} — 6체 기준 · 제작기에서 「서브」로 체크한 포켓몬이 없어 서브 교체는 건너뛰었다`);
    return ok;
  }
  function twoApply(t, on) {
    const oc = Object.assign({}, t.orderCount || {});
    const pk = twoPickOf(t);
    let sv = Object.assign({}, t.twoSave || {});
    for (const k in sv) if (k in oc) oc[k] = sv[k];
    sv = {}; /* 먼저 되돌린다 */
    if (on && pk)
      for (const k of Object.keys(oc)) {
        const m = k.match(/^(order|command)_([a-z]+)$/);
        if (!m) continue;
        const L = (m[1] === 'order' ? pk.o : pk.c) || [];
        if (!L.includes(m[2]) && +oc[k]) {
          sv[k] = oc[k];
          oc[k] = 0;
        }
      }
    return { two: !!on, orderCount: oc, twoSave: Object.keys(sv).length ? sv : null, twoPick: pk };
  }
  async function setTwo(tid, on, sub) {
    const t = roster().trainers[tid];
    if (!t) return false;
    if (!ownTrainer(tid)) return false;
    if (on && !hasAwaken(t)) {
      toast('각성체가 없는 트레이너다');
      return false;
    }
    const twoSub = on && twoSubs(t).includes(sub) ? sub : '';
    const next = Object.assign({}, t, { two: !!on, twoSub, team: null });
    const v = await saveTeam(tid, next);
    if (v) {
      toast(
        `${t.name} — ${on ? twoLabel(next) + ' 기준 (' + twoPids(next).length + '체)' : twoLabel(next) + ' 기준'}` +
          (on && !v.twoPick ? ' · 제작기에서 2체 기준 4식 · 6령을 아직 안 골라 지시 횟수는 그대로' : '')
      );
      renderScene();
    }
    return !!v;
  }
  async function setNoMain(tid, sub) {
    const t = roster().trainers[tid];
    if (!ownTrainer(tid)) return false;
    const team = noMainPids(t, sub);
    if (!(await saveTeam(tid, Object.assign({}, t, { two: true, twoSub: '', team })))) return false;
    toast(`⚠ ${t.name} — ${mainOutText(mainOut(t, team))}`);
    renderScene();
    return true;
  }
  function ownTrainer(tid) {
    if (ST.role === 'gm' || tid === ST.seat) return true;
    toast('내 트레이너만 바꿀 수 있다');
    return false;
  }
  /* 편성 칸을 한 번에 쓴다(extra = 같이 쓸 다른 칸) — 고른 4식 · 6령에 맞춰 횟수도 다시 셈. 못 쓰면 null */
  async function saveTeam(tid, next, extra) {
    const v = twoApply(next, next.two);
    const put = {
      two: v.two || null,
      twoSub: next.twoSub || null,
      team: next.team || null,
      pickN: next.pickN || null,
      twoPick: v.twoPick,
      orderCount: v.orderCount,
      twoSave: v.twoSave
    };
    for (const k of extra || []) put[k] = next[k];
    const ok = await setMany(Object.keys(put).map(k => [['roster', 'trainers', tid, k], put[k]]));
    return ok === false ? null : v;
  }
  /* 휴대폰 「내 편성」 저장: ids = 데려갈 포켓몬(빈 목록 = 미참여), picks = 2체용 · 3체용 4식 · 6령(pickN 꼴).
     전부 고르면 목록을 남기지 않아 나중에 늘어난 포켓몬도 저절로 든다 */
  async function setTeam(tid, ids, picks) {
    const t = roster().trainers[tid];
    if (!t || !ownTrainer(tid)) return false;
    const all = (t.pids || []).filter(id => (roster().mons || {})[id]);
    const team = all.filter(id => ids.includes(id));
    const two = teamPicks(t, team.length);
    const next = Object.assign({}, t, { two, twoSub: '', team: team.length === all.length && !two ? null : team, pickN: picks || t.pickN });
    if (two && !t.two && t.solo) next.orderCount = soloRefill(t);
    if (!(await saveTeam(tid, next))) return false;
    const what = team.length ? `${team.length}체 편성 (${team.map(id => roster().mons[id].name).join(' · ')})` : '미참여';
    sysLog(`${t.name} — ${what}`, 'battle');
    const out = mainOut(t, team);
    toast(out ? `⚠ ${t.name} — ${mainOutText(out)}` : `${t.name} — ${team.length ? team.length + '체로 정했다' : '이번엔 미참여'}`);
    renderScene();
    return true;
  }
  /* 편성은 그대로 두고 2체용 · 3체용 4식 · 6령만 정한다 */
  async function setPicks(tid, picks) {
    const t = roster().trainers[tid];
    if (!t || !ownTrainer(tid)) return false;
    if (!(await saveTeam(tid, Object.assign({}, t, { pickN: picks })))) return false;
    sysLog(`${t.name} — 들고 갈 4식 · 6령을 다시 골랐다`, 'battle');
    toast(`${t.name} — 4식 · 6령을 정했다`);
    renderScene();
    return true;
  }
  /* 1인 기준 시트는 제작기에서 안 고른 항목이 처음부터 0회라, 휴대폰에서 새로 고를 수 있게 가득 값으로 돌려 둔다(고른 것의 남은 횟수는 그대로) */
  function soloRefill(t) {
    const full = window.OM_PPOOL.fullOf(t);
    const oc = Object.assign({}, t.orderCount || {});
    const had = t.twoPick0 || t.twoPick;
    for (const k of Object.keys(full)) {
      const [kind, key] = k.split('_');
      const was = had ? ((kind === 'order' ? had.o : had.c) || []).includes(key) : +oc[k] > 0;
      if (!was) oc[k] = full[k];
    }
    return oc;
  }
  /* 휴대폰에서 지령 종류(협회식 · 십계 …) 바꾸기: 지시 랭크에 맞는 계열로 다시 채우되, 전에도 있던 항목은 남은 횟수를 잇고 각성체 대가로 뺀 항목은 0회.
     picks = 새 계열에 맞춰 다시 고른 2체용 · 3체용 */
  async function setOrderKind(tid, preset, picks) {
    const t = roster().trainers[tid];
    if (!t || !ownTrainer(tid)) return false;
    const PP = window.OM_PPOOL;
    const was = PP.fullOf(t);
    const left = Object.assign({}, t.orderCount || {}, t.twoSave || {});
    const next = Object.assign({}, t, window.OM_ORDERS.auto(t, preset), { twoSave: null });
    const full = PP.fullOf(next);
    next.orderCount = {};
    for (const k of Object.keys(full)) next.orderCount[k] = was[k] && full[k] ? Math.min(full[k], +left[k] || 0) : full[k];
    next.pickN = picks || null;
    const ks = ['commandStyle', 'orderStyle', 'orderBase', 'orderPreset', 'orderType'];
    if (!(await saveTeam(tid, next, ks))) return false;
    sysLog(`${t.name} — 지령 종류를 「${window.OM_ORDERS.presetName(preset)}」(으)로 바꿨다`, 'battle');
    renderScene();
    return true;
  }
  async function loadFromRoster(tid, side) {
    const r = roster();
    const t = r.trainers[tid];
    if (!t) return toast('로스터에 없는 트레이너다');
    if (!seatCanLoad(tid)) return toast('GM 파티는 불러올 수 없다');
    if (sitsOut(t)) return toast(`${t.name} — 이번엔 미참여 (휴대폰 「파티 → 내 편성」이나 불러오기 창의 「미참여」 단추로 바꾼다)`);
    const trainer = JSON.parse(JSON.stringify(t));
    const mons = twoPids(t)
      .map(id => r.mons[id])
      .filter(Boolean)
      .map(x => JSON.parse(JSON.stringify(x)));
    trainer.pids = mons.map(m => m.id);
    /* 비어 있는 특성·포텐셜 효과 글 채우기 (제작기 DB 에 새로 넣은 것) */
    {
      const DU = window.OM_DB_UI;
      if (DU && DU.fillEff && mons.some(m => (m.ability && !m.abilityEff) || (m.pots || []).some(p => !p.eff))) {
        if (DU.ensureMaker) await DU.ensureMaker();
        for (const m of mons) DU.fillEff(m);
      }
    }
    if (!mons.length && !confirm('이 트레이너는 포켓몬이 없다. 그래도 불러올까?')) return;
    let swapOut = null;
    {
      const hs = mergeHosts(side, tid);
      if (hs.length) {
        const pk = await askMerge(hs, trainer, mons, side);
        if (!pk) return;
        if (pk.mode === 'merge') return mergeInto(pk.host, trainer, mons, pk.ord, pk.gT);
        if (pk.mode === 'swap') swapOut = pk.host;
      }
    } /* 10-27 망령: 교체하기 — 고른 트레이너를 빼고 그 자리에 */ /* 10-23 망령: 함께 지시하기 */
    /* 지시 권한 = 배틀에 불러온 사람 (망령 2026-10-22: 덱 빌려 쓰기). 좌석이 남의 파티를 불러오면 내 자리 id 로 올린다 —
    트레이너 id = 내 좌석, 포켓몬 id = 좌석~원래id (rid 에 시트 id). 서버 권한·비밀 지시가 좌석 id 기준이라 그대로 맞는다. 결과 정리는 rid 로 시트에 돌려준다 */
    const borrowAs = nid => {
      trainer.srcTid = tid;
      trainer.id = nid;
      const map = {};
      for (const mon of mons) {
        mon.rid = mon.id;
        mon.id = nid + '~' + mon.id;
        mon.tid = nid;
        map[mon.rid] = mon.id;
      }
      trainer.pids = (trainer.pids || []).map(id => map[id] || id);
    };
    if (ST.role !== 'gm' && tid !== ST.seat) {
      const mine = (B().trainers || {})[ST.seat];
      /* 11-04 23:17 망령 「PL 이 파티 여러 개 쓰기」: 내 자리 트레이너가 이미 있으면 「추가 파티」(id = 내 좌석~2 · ~3 …, 내 것으로 지시 · 조작) 또는 바꾸기 */
      if (mine) {
        const pick = await modalAnswer(
          `<div class="mhead"><h2>파티 하나 더?</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
    <p class="small">내 자리로 「${esc(mine.name)}」가 이미 배틀에 있다.</p>
    <div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap"><span class="sp"></span><button class="btn" data-pk="swap">「${esc(t.name)}」 로 바꾸기</button><button class="btn pri" data-pk="add">추가 파티로 함께 불러오기</button></div>
    <p class="small dim" style="margin-top:8px">추가 파티는 내가 같이 지시한다 (지시 창 · 준비 · 포켓몬 조작). 「자기 것만」 방은 서버 패치(여러 파티)가 들어가 있어야 한다.</p>`,
          'pk'
        );
        if (!pick) return;
        if (pick === 'add') {
          const trs = B().trainers || {};
          let n = 2;
          while (trs[ST.seat + '~' + n]) n++;
          borrowAs(ST.seat + '~' + n);
        } else borrowAs(ST.seat);
      } else borrowAs(ST.seat);
    }
    /* 불러온 사람 = 지시하는 사람 (by). GM 이 불러온 파티는 PL 권한(GM 불간섭) 중에도 GM 이 지시·진행한다 */
    trainer.by = ST.role === 'gm' ? 'gm' : ST.seat;
    /* 10-27 망령: GM 이 여럿(다른 계정 · 다른 닉)이면 PL 권한 중엔 자기가 불러온 트레이너만 다룬다 — 불러온 GM 을 적어 둔다 */
    if (ST.role === 'gm') {
      trainer.byAcct = acctKey() || 'gm';
    } else delete trainer.byAcct; /* 11-14: 키가 없는 GM 도 'gm' 으로 적는다 (PL 권한 비공개 줄 주인 판단) */
    const b0 = JSON.parse(JSON.stringify(B())),
      nb = JSON.parse(JSON.stringify(b0));
    nb.sides = nb.sides || { left: { trainers: [] }, right: { trainers: [] } };
    nb.sides.left = nb.sides.left || { trainers: [] };
    nb.sides.right = nb.sides.right || { trainers: [] };
    nb.trainers = nb.trainers || {};
    nb.mons = nb.mons || {};
    nb.turn = nb.turn || 0;
    nb.phase = nb.phase || 0;
    nb.mode = nb.mode || 2;
    nb.field = nb.field || {};
    nb.cmds = nb.cmds || {};
    nb.order = nb.order || [];
    for (const s of ['left', 'right']) nb.sides[s].trainers = nb.sides[s].trainers.filter(x => x !== trainer.id);
    let swapName = '';
    if (swapOut && swapOut !== trainer.id && nb.trainers[swapOut]) {
      swapName = nb.trainers[swapOut].name || swapOut;
      const at = nb.sides[side].trainers.indexOf(swapOut);
      for (const s of ['left', 'right']) nb.sides[s].trainers = nb.sides[s].trainers.filter(x => x !== swapOut);
      delete nb.trainers[swapOut];
      for (const k in nb.mons) if (nb.mons[k].tid === swapOut) delete nb.mons[k];
      if (nb.cmds) delete nb.cmds[swapOut];
      if (at >= 0) nb.sides[side].trainers.splice(at, 0, '__swap__');
    }
    /* 10-24 망령: 함께 지시하기로 합치지 않고 같은 진영에 따로 세우면 개인전 — 정보를 나누지 않고 서로 적 (벤치의 「⚔ 개인전」을 눌러 같은 팀으로) */
    if (nb.sides[side].trainers.some(x => x !== trainer.id && x !== '__swap__')) trainer.solo = true;
    else delete trainer.solo;
    {
      const ix = nb.sides[side].trainers.indexOf('__swap__');
      if (ix >= 0) nb.sides[side].trainers.splice(ix, 1, trainer.id);
      else nb.sides[side].trainers.push(trainer.id);
    }
    trainer.side = side;
    nb.trainers[trainer.id] = trainer;
    for (const k in nb.mons) if (nb.mons[k].tid === trainer.id) delete nb.mons[k];
    mons.forEach((mon, i) => {
      prepMon(mon, side, i);
      nb.mons[mon.id] = mon;
    });
    /* 바뀐 칸만 쓴다 (점검 3-18) — 트레이너 → 진영 → 포켓몬 순. 좌석은 자기 트레이너·포켓몬·진영 칸만 (턴·필드 같은 기본값은 GM 만) */
    const rk = { trainers: 0, sides: 1, mons: 2 };
    let ops = diffOps(['battle'], b0, nb, 3);
    if (ST.role !== 'gm') ops = ops.filter(o => o[0][1] in rk);
    ops.sort((x, y) => (rk[x[0][1]] ?? 3) - (rk[y[0][1]] ?? 3));
    /* 11-07 망령 「준비 완료 안 눌렀는데 준비 해제가 뜬다(지시 창이 뿌옇게 잠김)」: 지난 배틀 마지막 턴(턴이 먼저 열린 뒤 누른 준비)이 그대로 남아 새 배틀에서 잠겨 있었다 — 시합 개시 전에 파티를 등록하면 그 트레이너의 준비 표시를 비운다 */
    {
      const RD = ST.state.ready || {};
      if (!(+nb.turn > 0)) {
        if (RD[trainer.id]) ops.push([['ready', trainer.id], null]);
        if (swapName && swapOut && RD[swapOut]) ops.push([['ready', swapOut], null]);
      }
    }
    const ok = await setMany(ops);
    if (ok) {
      {
        const d = dupItems(mons);
        if (d.length && B().started) {
          /* 시합 개시 전이면 배틀 화면의 준비 점검(dupWatch)이 한 번 알린다 */ const tx = dupItemText(trainer.name, d);
          selfLog(tx);
          setTimeout(() => toast(tx), 400);
        }
      }
      toast(`${trainer.name} 파티 ${mons.length}체를 불러왔다`);
      sysLog(
        swapName
          ? `${swapName} → ${trainer.name} 교체 (${side === 'left' ? '좌측' : '우측'}) · ${mons.length}체`
          : `${trainer.name} (${side === 'left' ? '좌측' : '우측'}${trainer.solo ? ' · 개인전' : ''}${t.two || teamOf(t) ? ' · ' + twoLabel(t) + ' 기준' : ''}) 파티 등록 · ${mons.length}체`,
        'battle'
      );
      VIEW = 'battle';
      renderScene();
    }
  }

