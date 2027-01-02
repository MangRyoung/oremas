  /* ── 조각 081_wild_uses.js — 야생의 『주인의 칙령』 · 『주인의 호령』 횟수 ── */
  /* 01-03 망령 「2회로 맞추되 3~4회로 조정도 쉽게 해둬야하고」: 지시 창 · 던전 야생 탭에 같이 쓰는 단추 줄. 고른 값은 시트의 wildN (없으면 기본 2회) */
  const WILD_USES_PICK = [1, 2, 3, 4];
  function wildUsesHTML(t) {
    const OD = window.OM_ORDERS;
    if (ST.role !== 'gm' || !OD.wildOrders(t)) return '';
    const now = OD.wildUses(t);
    const btn = n =>
      `<button type="button" class="${n === now ? 'on' : ''}" aria-pressed="${n === now}" data-wilduse="${n}" data-tid="${esc(t.id)}">${n}회</button>`;
    return `<div class="wilduse" title="이 야생 무리가 한 배틀에 쓰는 횟수 (능력 · 회복은 같이 센다)"><span>칙령 · 호령</span>${WILD_USES_PICK.map(btn).join('')}</div>`;
  }
  /* 배틀 중이면 이미 쓴 만큼은 쓴 대로 두고 남은 횟수만 늘리고 줄인다 */
  function wildShift(t, n) {
    const OD = window.OM_ORDERS;
    const next = OD.wildOrders(Object.assign({}, t, { wildN: n }));
    const was = OD.fill(t, t.orderBase || 1);
    for (const k in next.orderCount) {
      const used = Math.max(0, (was[k] || 0) - (+(t.orderCount || {})[k] || 0));
      next.orderCount[k] = Math.max(0, next.orderCount[k] - used);
    }
    return next;
  }
  async function setWildUses(tid, n) {
    const ops = [];
    const put = (base, kit) => Object.entries(Object.assign({ wildN: n }, kit)).forEach(([k, v]) => ops.push([[...base, tid, k], v]));
    const sheet = (roster().trainers || {})[tid];
    const fighter = (B().trainers || {})[tid];
    if (sheet) put(['roster', 'trainers'], window.OM_ORDERS.wildOrders(Object.assign({}, sheet, { wildN: n })));
    if (fighter) put(['battle', 'trainers'], wildShift(fighter, n));
    if (await setMany(ops)) toast(`칙령 · 호령 ${n}회`);
  }
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-wilduse]');
    if (!btn) return;
    e.preventDefault();
    for (const x of btn.parentElement.children) x.classList.toggle('on', x === btn);
    setWildUses(btn.dataset.tid, +btn.dataset.wilduse);
  });
