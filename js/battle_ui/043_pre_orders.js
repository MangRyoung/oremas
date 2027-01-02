  /* ── 조각 043_pre_orders.js — 【사전】 명령(『주인의 칙령』)을 지시 창에서 바로 발동 ── */
  /* 01-03 망령 「주인의 칙령은 사전이잖아 · 얘는 지시 창에서 발동해서 공개할 수 있게 해」: 선행 입력 칸이 아니라 누르면 그 자리에서 발동하고 채팅에 알린다 */
  const firedNow = (b, tid, kind, key) => Object.values(((b.cmds || {})[tid] || {}).fired || {}).some(x => x && x[kind] === key);
  function preOrderChip(b, tid, kind, x) {
    const done = firedNow(b, tid, kind, x.key);
    return `<button type="button" class="oc ofire ${done ? 'mine' : ''}" data-ofire="${x.key}" data-kind="${kind}" ${done ? 'disabled' : ''}${orderTip(x.name)}><b>${esc(x.name)}</b><small>${done ? '이번 턴 발동함' : '【사전】 눌러서 발동'} · 남은 ${x.left}</small></button>`;
  }
  function orderNote(t, m) {
    const early = OO()
      .orderKeys(t)
      .every(k => preTag(OO().orderName(t, k)));
    return early
      ? '【사전】 — 누르면 아군 전체에 바로 발동하고 채팅에 공개된다'
      : `에리어 ${m.entry.toUpperCase()} ${esc(m.name)} 에 선행 입력 — 턴 중 「포텐셜 발동」에서 발동`;
  }
  /* 아군 전체에 거는 것이라 받는 포켓몬을 고르지 않는다 — 4식 6령을 받을 수 있는 포켓몬을 앞세워 발동한다 */
  function firePreOrder(tid, kind, key) {
    const mine = allEntered(ctx().b)
      .map(s => s.mon)
      .filter(m => m.tid === tid && m.hp.cur > 0);
    const m = mine.find(x => !noOrdWhy(x, kind)) || mine[0];
    return m ? fireOrder(tid, m.id, kind, key, 'free') : A().toast('필드에 나온 포켓몬이 없다');
  }
  function bindPreOrders(box, tid) {
    box.querySelectorAll('[data-ofire]').forEach(btn => (btn.onclick = () => firePreOrder(tid, btn.dataset.kind, btn.dataset.ofire)));
  }
