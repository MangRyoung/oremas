  /* ── 조각 072_battle_kind.js — 이 배틀의 기록이 모험 것인지 PVP 것인지 ── */
  /* 01-04 망령 「지금 데이터 기록 시트에 넣어둔다고 했는데, 그런식이면 사실 PVP에 못 쓰게 되어버리잖아? PVP와 PVE용 시트 기록을 분리」:
     시트(로스터)에 남는 HP · 상태 · 횟수 · 다 쓴 소지품은 모험 기록이다. PVP 는 늘 가득 찬 사본으로 겨루고 시트 · 제작기에는 아무것도 적지 않는다.
     battle.match = 'pvp' | 'pve' (진행자가 고른 것 · 시합 개시 때 굳는다). 없으면 던전 조우 = 모험, 도감 공개(b.pvp) = PVP, 나머지는 나온 사람으로 본다 */
  const PLAYER_CLS = ['pc', 'guest', 'pvp'];
  function looksPvp(b) {
    const c = { r: roster(), ST, gm: ST.role === 'gm' };
    const isPlayer = id => PLAYER_CLS.includes(window.OM_SHEET_UI.trCls(c, sheetTidOf((b.trainers || {})[id] || { id })));
    return ['left', 'right'].every(side => {
      const ids = ((b.sides || {})[side] || {}).trainers || [];
      return ids.length > 0 && ids.every(isPlayer);
    });
  }
  function matchOf(b) {
    if (b.dg) return 'pve';
    return b.match || (b.pvp || looksPvp(b) ? 'pvp' : 'pve');
  }
  /* 가득 찬 상태로 바꾸기 전 값은 fresh 에 남긴다 — 개시 전에 모험으로 바꾸면 그대로 돌아온다 */
  const FRESH_KEYS = ['hp', 'states', 'rank', 'potUses', 'abUses', 'item', 'itemEff'];
  function freshMon(m) {
    const spent = m.item ? null : m.itemSpent;
    return {
      hp: { max: m.hp.max, cur: m.hp.max },
      states: {},
      rank: Object.fromEntries(Object.keys(m.rank || {}).map(k => [k, 0])),
      potUses: null,
      abUses: null,
      item: spent ? spent.item : m.item || '',
      itemEff: spent ? spent.itemEff : m.itemEff || '',
      fresh: Object.fromEntries(FRESH_KEYS.map(k => [k, m[k] === undefined ? null : m[k]]))
    };
  }
  /* 배틀 b 의 포켓몬 · 고유 횟수를 그 기록 종류에 맞추는 쓰기 묶음 (이미 맞으면 빈 묶음). 4식 · 6령은 시합 개시 때 fillOrdersAtStart 가 채운다 */
  function matchOps(b) {
    const pvp = matchOf(b) === 'pvp';
    const put = (kind, id, vals) => Object.entries(vals).map(([k, v]) => [['battle', kind, id, k], v]);
    const back = x => Object.assign({}, x.fresh, { fresh: null });
    const mons = Object.values(b.mons || {}).filter(m => m && m.hp && !!m.fresh !== pvp);
    const trainers = Object.values(b.trainers || {}).filter(t => t && !!t.fresh !== pvp);
    return [
      ...mons.flatMap(m => put('mons', m.id, pvp ? freshMon(m) : back(m))),
      ...trainers.flatMap(t => put('trainers', t.id, pvp ? { uUses: null, fresh: { uUses: t.uUses || null } } : back(t)))
    ];
  }
