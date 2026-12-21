  /* ── 조각 08_hand.js — 손으로 고치기: 라운드 · 정보 · 봉인 · 아는 오의 · 미뤄 둔 대미지 ── */
  /* 12-21 망령 「웹툴쪽 조작 자유도도 개선해둬」: 판정이나 처리로만 바뀌던 값을 손으로도 맞춘다. 패널에 칸을 더 늘리지 않고 「✎ 손보기」 창 하나에 모은다.
     고칠 수 있는 사람은 전과 같다(본인 · GM). 장면 가짐 · 오의를 아는 닌자 · 라운드 · 미뤄 둔 대미지는 GM 만 */
  const handChip = (on, attr, text, title) =>
    `<button type="button" class="sgb-pick ${on ? 'on' : ''}" aria-pressed="${!!on}" ${attr}${title ? ` title="${esc(title)}"` : ''}>${esc(text)}</button>`;
  const handLine = (name, body) => `<div class="sgb-actline"><b class="small sgb-handname">${esc(name)}</b>${body}</div>`;
  const handStep = (key, now, less, more) =>
    `<button type="button" class="btn xs" data-hstep="${key}|-1" aria-label="${less}">−</button><b class="sgb-handnum">${now}</b><button type="button" class="btn xs" data-hstep="${key}|1" aria-label="${more}">＋</button>`;
  /* 상태이상 가운데 무언가를 막는 것(LOCK_POOL)이 몇 개 걸렸는지 — 봉인을 덜 정했으면 고르게 한다 */
  const lockKinds = c => (c.hencho || []).filter(h => LOCK_POOL[henOf(h).auto]);
  function handLocksHtml(c) {
    const chips = (c.locks || [])
      .map(
        (l, i) =>
          `<span class="sgb-emo">${esc(l.h)} → ${esc(l.what)}<button type="button" data-hlock="${i}" title="다른 것으로 바꾸기">바꾸기</button><button type="button" data-hunlock="${i}" aria-label="봉인 풀기">×</button></span>`
      )
      .join('');
    const add = lockKinds(c).length > (c.locks || []).length ? '<button type="button" class="btn xs" data-hlock="new">봉인할 것 고르기</button>' : '';
    return chips || add ? handLine('봉인', chips + add) : '';
  }
  function handInfoHtml(c, others) {
    return others
      .map(t => {
        const got = (c.info || {})[t.id] || {};
        const chips = INFO_KINDS.map(what => handChip(got[what], `data-hinfo="${esc(t.id)}|${what}"`, what)).join('');
        return `<span class="sgb-handpair">${esc(t.name)} ${chips}</span>`;
      })
      .join('');
  }
  function handOugiHtml(c, others) {
    if (!isGm()) return '';
    return ((sheetOf(c.id) || {}).ougi || [])
      .map(o => {
        const key = c.id + '|' + o.n;
        return handLine(`『${o.n}』을 아는`, others.map(t => handChip(knows(key, t.id), `data-hknow="${esc(o.n)}|${esc(t.id)}"`, t.name)).join(''));
      })
      .join('');
  }
  /* 속도 칸: PL 은 플롯이 공개된 뒤에만(패널의 목록과 같다) */
  function handSpeedHtml(c) {
    if (!isGm() && phase() !== 'open') return '';
    const chips = [null, 0, 1, 2, 3, 4, 5, 6, 7].map(n =>
      handChip(c.pos === n || (n === null && c.pos == null), `data-hpos="${n === null ? '' : n}"`, n === null ? '대기' : String(n))
    );
    return handLine('속도', chips.join(''));
  }
  function handHtml(c) {
    const others = chars().filter(t => t.id !== c.id);
    const used = (c.usedNin || []).map(
      (n, i) => `<span class="sgb-emo">${esc(n)}<button type="button" data-hunuse="${i}" aria-label="${esc(n)} 다시 쓸 수 있게">×</button></span>`
    );
    const marks =
      handChip(c.acted, 'data-hacted', '행동 끝') +
      (isGm() ? handChip(sceneDone(c.id), 'data-hscene', '이번 사이클 장면 가짐', '장면 끝을 누르면 저절로 켜져요') : '');
    return (
      handSpeedHtml(c) +
      handLine('추가 생명력', handStep('ex', +c.ex || 0, '추가 생명력 줄이기', '추가 생명력 늘리기')) +
      handLine('쓴 코스트', handStep('cost', +c.cost || 0, '쓴 코스트 줄이기', '쓴 코스트 늘리기')) +
      handLine('표시', marks) +
      (used.length ? handLine('이번 라운드에 쓴 인법', used.join('')) : '') +
      handLocksHtml(c) +
      (others.length ? handLine('얻은 정보', handInfoHtml(c, others)) : '') +
      handOugiHtml(c, others)
    );
  }
  function openHand(id) {
    const c = charOf(id);
    if (!c || !canEdit(id)) return;
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 손보기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">판정이나 처리 없이 값만 바꿔요. 잘못 눌렀으면 위 띠의 ↶ 로 되돌려요. 얻은 정보는 표시만 켜져요 — 내용은 「인법」 창의 「넘기기」로 전해요.</div><div class="sgb-hand"></div>`
    );
    const box = modal.querySelector('.sgb-hand');
    const paint = () => charOf(id) && (box.innerHTML = handHtml(charOf(id)));
    paint();
    box.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.hlock) return openLock(id, b.dataset.hlock);
      await handSet(charOf(id), b.dataset);
      paint();
    });
  }
  async function handSet(c, D) {
    if (D.hpos != null) return movePlot(c.id, D.hpos === '' ? null : +D.hpos);
    if (D.hstep) return handStepSet(c, ...D.hstep.split('|'));
    if (D.hacted != null) return setActed(c.id, !c.acted);
    if (D.hscene != null) return toggleSceneDone(c);
    if (D.hinfo) {
      const [otherId, what] = D.hinfo.split('|');
      return ((c.info || {})[otherId] || {})[what] ? dropInfo(c.id, otherId, what) : addInfo(c.id, otherId, what);
    }
    if (D.hknow) {
      const cut = D.hknow.lastIndexOf('|');
      return toggleKnow(c, D.hknow.slice(0, cut), D.hknow.slice(cut + 1));
    }
    const drop = (key, index) =>
      A().set(
        path(c.id, key),
        (c[key] || []).filter((unused, i) => i !== +index)
      );
    if (D.hunuse) {
      const name = c.usedNin[+D.hunuse];
      await drop('usedNin', D.hunuse);
      return A().sysLog(`${c.name} — 「${name}」을(를) 이번 라운드에 다시 쓸 수 있게 했어요`, 'battle');
    }
    if (D.hunlock) {
      const lock = c.locks[+D.hunlock];
      await drop('locks', D.hunlock);
      return A().sysLog(`${c.name} — 「${lock.h}」의 ${lock.what} 봉인을 풀었어요`, 'battle');
    }
  }
  async function toggleSceneDone(c) {
    const had = sceneDone(c.id);
    await A().set(['battle', 'sg', 'sceneDone', c.id], had ? null : cycleNow());
    A().sysLog(`${c.name} — 이번 사이클에 장면을 ${had ? '아직 안 가진' : '가진'} 것으로 했어요`, 'battle');
  }
  async function handStepSet(c, key, step) {
    const next = Math.max(0, (+c[key] || 0) + +step);
    if (next === (+c[key] || 0)) return;
    const ops = [[path(c.id, key), next || null]];
    if (key === 'ex' && (+c.exLost || 0) > next) ops.push([path(c.id, 'exLost'), next]);
    await A().setMany(ops);
    A().sysLog(`${c.name} — ${key === 'ex' ? '추가 생명력' : '이번 라운드에 쓴 코스트'} ${+c[key] || 0} → ${next}`, 'battle');
  }
  /* 얻은 정보 표시를 손으로 켠다(dropInfo 의 짝) — 내용은 전하지 않는다 */
  async function addInfo(id, otherId, what) {
    const c = charOf(id);
    const t = charOf(otherId);
    if (!canEdit(id) || !t || !INFO_FIELD[what]) return;
    await A().set(path(id, 'info', otherId, what), true);
    notePerson(id, t.name, { [INFO_FIELD[what]]: true });
    A().sysLog(`${c.name} — ${t.name}의 ${what} 표시를 켰어요`, 'battle');
  }
  async function toggleKnow(c, ougi, otherId) {
    const key = c.id + '|' + ougi;
    const on = !knows(key, otherId);
    await A().set(['battle', 'sg', 'know', key, otherId], on || null);
    A().sysLog(`${charOf(otherId).name} — ${c.name}의 오의 『${ougi}』 정보를 ${on ? '알게 했어요' : '모르는 것으로 했어요'}`, 'battle');
  }
  /* 봉인할 것 고르기: 시트에 있는 것 가운데서 누르거나 글로 적는다. which = 바꿀 봉인의 번호 · 'new' = 아직 안 정한 상태이상의 것 */
  function openLock(id, which) {
    const c = charOf(id);
    const old = (c.locks || [])[+which];
    const open = lockKinds(c);
    (c.locks || []).forEach(l => open.includes(l.h) && open.splice(open.indexOf(l.h), 1));
    const hen = old ? old.h : open[0];
    if (!hen) return;
    const pool = (LOCK_POOL[henOf(hen).auto] || (() => []))(sheetOf(id) || {});
    const taken = (c.locks || []).map(l => l.what);
    const chips = [...new Set(pool)]
      .map(x => handChip(old && old.what === x, `data-lockset="${esc(x)}" ${taken.includes(x) ? 'disabled' : ''}`, x))
      .join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>「${esc(hen)}」 — 봉인할 것</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">${esc(henOf(hen).fx || '')}</div><div class="sgb-actline">${chips || '<span class="small muted">시트에서 고를 것이 없어요 — 글로 적어 주세요.</span>'}</div><div class="sgb-actline"><input type="text" data-locktext maxlength="40" placeholder="직접 적기" aria-label="봉인할 것 직접 적기" style="flex:1"><button type="button" class="btn sm pri" data-lockgo>정하기</button></div>`
    );
    const choose = async what => {
      if (!what) return;
      const cur = charOf(id);
      const next = old ? (cur.locks || []).map((l, i) => (i === +which ? { h: hen, what } : l)) : (cur.locks || []).concat({ h: hen, what });
      await A().set(path(id, 'locks'), next);
      A().sysLog(`${c.name} — 상태이상 「${hen}」: ${old ? `${old.what} 대신 ` : ''}${what} 봉인`, 'battle');
      openHand(id);
    };
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b && b.dataset.lockset) return choose(b.dataset.lockset);
      if (b && b.dataset.lockgo != null) return choose(modal.querySelector('[data-locktext]').value.trim());
    });
  }
  /* 라운드 번호 · 단계를 처리 없이 맞추기 — 라운드 끝 대미지 · 굴림이 돌지 않는다. 숫자를 바꿔도 토큰 자리는 그대로 */
  const PHASE_PICKS = [
    ['plot', '플롯 정하기'],
    ['open', '공개됨'],
    ['end', '라운드 끝']
  ];
  function openRound() {
    if (!isGm()) return;
    const numbers = Array.from({ length: Math.max(10, round() + 3) }, (unused, i) => i + 1)
      .map(n => `<button type="button" class="sgb-num ${n === round() ? 'on' : ''}" data-roundset="${n}">${n}</button>`)
      .join('');
    const phases = PHASE_PICKS.map(([key, text]) => handChip(phase() === key, `data-phaseset="${key}"`, text)).join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>라운드 맞추기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">라운드 끝 처리(미뤄 둔 대미지 · 전장 · 맹독 등) 없이 표시만 바꿔요. 토큰 자리도 그대로예요.</div>${handLine('라운드', numbers)}${handLine('단계', phases)}`
    );
    modal.addEventListener('click', async e => {
      const { roundset, phaseset } = (e.target.closest('button') || { dataset: {} }).dataset;
      if (!roundset && !phaseset) return;
      A().closeModal();
      if (roundset) await A().set(['battle', 'sg', 'round'], +roundset);
      else await A().set(['battle', 'sg', 'phase'], phaseset);
      A().sysLog(`【라운드 맞춤】 라운드 ${round()} · ${PHASE_PICKS.find(([key]) => key === phase())[1]}`, 'battle');
    });
  }
  /* 미뤄 둔 대미지(battle.sg.held)를 한 건씩 — 점수 고치기 · 빼기 */
  function heldRowHtml(h, i) {
    const by = charOf(h.by);
    const parts = (h.list || [])
      .map(
        (d, k) =>
          `<span class="sgb-handpair">${esc(d.kind)} <input type="number" min="0" max="20" value="${+d.n}" data-heldn="${i}|${k}" aria-label="${esc(d.kind)} 점수" style="width:56px">점</span>`
      )
      .join('');
    return `<div class="sgb-actline"><b class="small">${esc((charOf(h.id) || {}).name || '?')}</b>${by ? `<small class="muted">← ${esc(by.name)}</small>` : ''}${parts}<span class="sgb-sp"></span><button type="button" class="btn xs" data-helddrop="${i}">빼기</button></div>`;
  }
  function openHeld() {
    const held = meta().held || [];
    if (!isGm() || !held.length) return;
    const modal = A().openModal(
      `<div class="mhead"><h2>미뤄 둔 대미지</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">같은 속도의 행동이 다 끝나면 한꺼번에 들어가요. 무효가 된 것은 빼고, 점수가 바뀐 것은 고쳐요.</div>${held.map(heldRowHtml).join('')}<div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn pri" data-heldnow>지금 넣기</button></div>`
    );
    const same = JSON.stringify(held);
    const save = async (next, text) => {
      if (JSON.stringify(meta().held || []) !== same) {
        A().toast('그 사이 목록이 바뀌었어요 — 다시 열어 주세요');
        return A().closeModal();
      }
      await A().set(['battle', 'sg', 'held'], next.length ? next : null);
      A().sysLog(text, 'battle');
      if (next.length) openHeld();
      else A().closeModal();
    };
    const nameOf = h => (charOf(h.id) || {}).name || '?';
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.heldnow != null) {
        A().closeModal();
        return releaseHeld();
      }
      if (b.dataset.helddrop == null) return;
      const at = +b.dataset.helddrop;
      save(
        held.filter((unused, i) => i !== at),
        `↩ ${nameOf(held[at])} — 미뤄 둔 대미지를 뺐어요`
      );
    });
    modal.addEventListener('change', e => {
      if (!e.target.dataset.heldn) return;
      const [at, k] = e.target.dataset.heldn.split('|').map(Number);
      const was = held[at].list[k];
      const n = Math.max(0, Math.min(20, +e.target.value || 0));
      const list = held[at].list.map((d, i) => (i === k ? Object.assign({}, d, { n }) : d)).filter(d => +d.n > 0);
      const next = held.map((h, i) => (i === at ? Object.assign({}, h, { list }) : h)).filter(h => h.list.length);
      save(next, `${nameOf(held[at])} — 미뤄 둔 ${was.kind} 대미지 ${was.n}점 → ${n}점`);
    });
  }
  /* 방금 조작 되돌리기(app 04_undo.js) 뒤: 감정 · 얻은 정보는 세션 노트 시트 인물란에도 적혀 있으므로 되돌아간 값으로 맞춘다
     (안 맞추면 다음에 시트를 읽을 때 지운 감정이 되살아난다 — syncFeels) */
  async function afterUndo(ops) {
    for (const [p] of ops) {
      const other = p[3] === 'sg' && charOf(p[5]);
      if (!other || !charOf(p[2])) continue;
      if (p[4] === 'emo') await noteFeel(p[2], other.name, (charOf(p[2]).emo || {})[p[5]]);
      if (p[4] !== 'info') continue;
      const got = (charOf(p[2]).info || {})[p[5]] || {};
      await notePerson(p[2], other.name, { loc: !!got['거처'], secret: !!got['비밀'] });
    }
  }
