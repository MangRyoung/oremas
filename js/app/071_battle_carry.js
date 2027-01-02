  /* ── 조각 071_battle_carry.js — 던전 배틀에서 쓴 횟수를 시트로 잇기 · 배틀 비우기 ── */
  /* 01-03 망령 「던전 배틀 중에선 휴식하기전엔 포켓몬의 1/시도 회복안되는걸로」: 던전 배틀에서 쓴 4식 6령 · 【N/시】(포텐셜 potUses · 특성 abUses · 고유 uUses)의
     남은 횟수를 시트에 돌려 적는다. 다음 배틀은 시트의 남은 횟수로 시작하고, 되돌리는 것은 휴식(skill_ui refillUses)뿐이다 */
  const perMatchMax = eff => +(String(eff || '').match(/【\s*(\d+)\s*\/\s*시\s*】/) || [0, 0])[1];
  const sheetTidOf = t => ((roster().trainers || {})[t.id] ? t.id : t.srcTid || '');
  /* 배틀 트레이너 t 의 고유 u 가 어느 시트의 무엇인지 — 함께 지시로 합칠 때 이름이 겹치면 「이름 (주인)」으로 바뀌어 있다 */
  function uniqHome(t, u) {
    const mate = (t.mates || []).find(x => x && x.name === u.from);
    if (!mate) return { tid: sheetTidOf(t), name: u.name };
    const tail = ` (${mate.name})`;
    return { tid: mate.id, name: u.name.endsWith(tail) ? u.name.slice(0, -tail.length) : u.name };
  }
  function uniqCarryOps(t) {
    const left = {};
    for (const u of (t.unique || []).filter(u => u && perMatchMax(u.eff))) {
      const home = uniqHome(t, u);
      const mine = (left[home.tid] = left[home.tid] || {});
      const now = (t.uUses || {})[u.name];
      if (now != null && +now < perMatchMax(u.eff)) mine[home.name] = +now;
    }
    const RT = roster().trainers || {};
    return Object.entries(left)
      .filter(([id]) => RT[id])
      .map(([id, uses]) => [['roster', 'trainers', id, 'uUses'], Object.keys(uses).length ? uses : null]);
  }
  function orderCarryOps(t) {
    const RT = roster().trainers || {};
    if (!t.orderCount) return [];
    const put = (id, left) => [['roster', 'trainers', id, 'orderCount'], Object.assign({}, RT[id].orderCount || {}, left)];
    if (t.coFrom)
      return Object.entries(window.OM_ORDERS.unmerge(t))
        .filter(([id]) => RT[id])
        .map(([id, left]) => put(id, left));
    const id = sheetTidOf(t);
    if (!RT[id]) return [];
    const left = {};
    for (const [k, v] of Object.entries(t.orderCount)) if (/^(order|command)_/.test(k) && !/@/.test(k)) left[k] = Math.max(0, +v || 0);
    return [put(id, left)];
  }
  function monCarryOps(m) {
    const id = m.rid || m.id;
    if (!(roster().mons || {})[id]) return [];
    return ['potUses', 'abUses'].map(k => [['roster', 'mons', id, k], Object.keys(m[k] || {}).length ? m[k] : null]);
  }
  /* 던전 배틀 b 의 일행 쪽이 쓴 횟수를 시트에 적는 쓰기 묶음 (던전 배틀이 아니면 빈 묶음) */
  function carryOps(b) {
    if (!b.dg) return [];
    const ids = (((b.sides || {}).left || {}).trainers || []).filter(id => (b.trainers || {})[id]);
    return [
      ...ids.flatMap(id => [...orderCarryOps(b.trainers[id]), ...uniqCarryOps(b.trainers[id])]),
      ...Object.values(b.mons || {})
        .filter(m => ids.includes(m.tid))
        .flatMap(monCarryOps)
    ];
  }
  /* 한 팀으로 묶느라 손님 좌석에게 준 지시 권한(시트의 co)을 거두는 쓰기 묶음 */
  function coBackOps(b) {
    const RT = roster().trainers || {};
    return Object.values(b.trainers || {})
      .filter(t => (t.coAdd || []).length && RT[t.id])
      .map(t => [['roster', 'trainers', t.id, 'co'], (RT[t.id].co || []).filter(s => !t.coAdd.includes(s))]);
  }
  /* 배틀 칸 비우기 (좌석은 남는다). 11-07 망령 「준비 완료 안 눌렀는데 준비 해제가 뜬다」: 비울 때 준비 표시도 같이 */
  function emptyBattleOps(b) {
    const empty = {
      turn: 0,
      phase: 0,
      mode: +b.mode || 2,
      sides: { left: { trainers: [] }, right: { trainers: [] } },
      trainers: {},
      mons: {},
      field: {},
      cmds: {},
      order: []
    };
    return [...coBackOps(b), [['battle'], empty], [['ready'], {}]];
  }
