/* 웹툴 방에 등록된 던전(방 상태 dg.list) → 시뮬 던전. 방 상태는 읽기만 한다 (om_get_state).
   12-22 망령 「현재 등록된 던전 두개 테스팅」: 방에 적힌 그대로 — 야생 시트 · 미궁 포텐셜(mq) · 필드 효과(fe) · 레이드 · 휴식 · 경계도 규칙
   · 길 = 입구 → 보스 최단 길. 길에 붙은 곁방은 side(조정 「곁방도 들르기」), 메모 「성공 시 ○○로 이어지는 통로가 열림」은 opens(그 체크를 성공하면 다녀온다)
   · 체크 메모 「실패시 대미지」 = 최대 HP 1/4, 「실패시 … 미래예지」 = 다음 배틀에 예고 공격 (웹툴에서는 GM 이 손으로 건다)
   내보내기: roomIdOf · fetchState · convertAll · wildOf · stageOf · pendFuture */
'use strict';
const { RULES } = require('./autogen.js');
const { config } = require('./fetch.js');
/* 경계도 규칙은 웹툴 것을 그대로 읽는다 (js/dg_alrule.js — 단계 · 수치를 방 · 던전마다 고칠 수 있다) */
const AR = (() => {
  const box = { window: {} };
  require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname, '../../js/dg_alrule.js'), 'utf8'), box);
  return box.window.OM_ALRULE;
})();
const clone = o => JSON.parse(JSON.stringify(o));
const HIT_MEMO = '1/4';
const FUTURE_MOVE = { name: '미래예지', pow: 120, typeEn: 'Psychic' };

/* 방 링크(…#r=방&gm=…)에서도, 방 id 만 적어도 */
function roomIdOf(text) {
  const t = String(text || '').trim();
  const m = t.match(/[#&?]r=([\w-]+)/) || t.match(/^([\w-]{4,40})$/);
  if (!m) throw new Error('방 링크나 방 id 를 넣어 주세요');
  return m[1];
}
async function fetchState(room) {
  const c = config();
  const r = await fetch(`${c.url}/rest/v1/rpc/om_get_state`, {
    method: 'POST',
    headers: { 'apikey': c.key, 'Authorization': 'Bearer ' + c.key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_room: room })
  });
  if (!r.ok) throw new Error(`방을 못 읽었어요 (${r.status}) — 잠시 뒤 다시 해 주세요`);
  const out = await r.json();
  const row = Array.isArray(out) ? out[0] : out;
  if (!row || !row.data) throw new Error('그 방이 없거나 비어 있어요');
  return row.data;
}

/* ---- 길 ---- */
function neighbors(d) {
  const N = Object.fromEntries(Object.keys(d.r).map(id => [id, []]));
  for (const key of Object.keys(d.l || {})) {
    const [a, b] = key.split('~');
    if (!N[a] || !N[b]) continue;
    N[a].push(b);
    N[b].push(a);
  }
  return N;
}
/* start 에서 가까운 순서로 닿는 방들. walls 는 지나지 않는다 → Map(방 → 앞 방) */
function reach(N, start, walls) {
  const from = new Map([[start, '']]);
  for (const id of from.keys()) for (const to of N[id]) if (!from.has(to) && !walls.has(to)) from.set(to, id);
  return from;
}
function mainPath(d, N) {
  const boss = Object.keys(d.r).find(id => d.r[id].t === 'boss');
  if (!boss) throw new Error(`「${d.n}」에 보스방이 없어요`);
  const from = reach(N, d.st || 'entry', new Set());
  if (!from.has(boss)) throw new Error(`「${d.n}」 입구에서 보스방까지 길이 이어져 있지 않아요`);
  const path = [];
  for (let id = boss; id; id = from.get(id)) path.unshift(id);
  return path;
}
/* 메모 「(판정) 성공 시 수장고로 이어지는 통로가 열림」 → 그 방부터 닿는 방들 */
function opensOf(d, N, id, path) {
  const m = String(d.r[id].m || '').match(/성공\s*시\s*(.+?)(?:으로|로)\s*이어지는/);
  const to = m && Object.keys(d.r).find(x => d.r[x].n === m[1].trim());
  return to && !path.includes(to) ? [...reach(N, to, new Set(path)).keys()] : [];
}
/* 지도: 웹툴 자리(점) → 시뮬 지도 칸. 겹치면 아래 칸으로 민다 */
function mapOf(d) {
  const ids = Object.keys(d.r);
  const x0 = Math.min(...ids.map(id => +d.r[id].x || 0)),
    y0 = Math.min(...ids.map(id => +d.r[id].y || 0));
  const taken = new Set(),
    cells = {};
  for (const id of ids) {
    const col = Math.round(((+d.r[id].x || 0) - x0) / 140);
    let row = Math.round(((+d.r[id].y || 0) - y0) / 130);
    while (taken.has(col + ',' + row)) row++;
    taken.add(col + ',' + row);
    cells[id] = [col, row];
  }
  return { cells, links: Object.assign({}, d.l) };
}

/* ---- 방 하나 ---- */
function failOf(memo) {
  const m = String(memo || '').match(/실패\s*시\s*(.+)/);
  if (!m) return null;
  if (/미래예지/.test(m[1])) return { fut: 1, memo: m[1] };
  if (/대미지|피해/.test(m[1])) return { dmg: HIT_MEMO, memo: m[1] };
  return { memo: m[1] };
}
function checkOf(r, cfg) {
  if (!r.sk) return undefined;
  const { stat, target, base, pm, twice, fit, pen, gain, gainCrit } = r.sk;
  const label = r.sk.label || r.sk.name || `${r.n} — ${stat}`;
  const ck = { v: 4, label, stat, target, base: +base || 0, pm, twice, fit, pen, gain, gainCrit };
  const fail = failOf(r.m);
  if (fail) ck.pen = Object.assign({ fail }, pen);
  if (+r.sk.noStep || cfg.stepFail === 0) ck.noStep = 1;
  return ck;
}
function encOf(r, state, mq) {
  const src = r.e && state.roster.trainers[r.e];
  if (!src) return undefined;
  const trainer = Object.assign(clone(src), { wild: true, orderCount: {} });
  trainer.unique = (trainer.unique || []).filter(u => u && !u.mq).concat(mq.map(p => Object.assign({ mq: 1 }, clone(p))));
  const mons = (src.pids || [])
    .map(id => state.roster.mons[id])
    .filter(Boolean)
    .map(m => Object.assign(clone(m), { states: {}, hp: { cur: m.stats[0], max: m.stats[0] } }));
  return { room: { trainer, mons }, boss: r.t === 'boss' || undefined, alWin: r.aw, alLose: r.alo };
}
/* 웹툴 awOf · aloOf 와 같게: 규칙에 적은 승패 값 → 던전 값 → 자동 생성 던전 기본값(손으로 만든 던전은 0) */
function alRules(state, d) {
  const rule = AR.of(state.dg.alr, d.alr);
  return {
    alRoom: rule.room,
    alRest: -rule.rest,
    alBattle: +(rule.win ?? d.aw ?? (d.src ? 5 : 0)),
    alLose: +(rule.lose ?? d.alo ?? (d.src ? 10 : 0)),
    alRule: rule
  };
}
function convert(state, did) {
  const d = state.dg.list[did];
  const cfg = (state.skill || {}).cfg || {};
  const N = neighbors(d);
  const path = mainPath(d, N);
  const opens = Object.fromEntries(path.map(id => [id, opensOf(d, N, id, path)]));
  const opened = new Set(Object.values(opens).flat());
  const rooms = Object.keys(d.r).map(id => {
    const r = d.r[id];
    const room = { id, t: r.t, name: r.n || id, check: checkOf(r, cfg), enc: encOf(r, state, d.mq || []) };
    if (r.rk || r.t === 'safe') room.rest = r.rk || 'mid';
    if ((opens[id] || []).length) room.opens = opens[id];
    if (opened.has(id)) room.alt = 1;
    else if (!path.includes(id)) Object.assign(room, { side: 1, from: N[id].find(x => path.includes(x) && d.r[x].t !== 'boss') });
    return room;
  });
  const rules = Object.assign({}, RULES, { al0: +d.al || 0 });
  if (d.noal) Object.assign(rules, { al0: 0, alRoom: 0, alRest: 0, alBattle: 0, alLose: 0, alLowRest: 0 });
  else Object.assign(rules, alRules(state, d));
  return {
    id: 'room_' + did,
    name: `${d.n} (방)`,
    wn: 2,
    path,
    rooms,
    rules,
    policy: { cover: +cfg.coverOn ? 'fail' : 'never' },
    field: d.fe && d.fe.name ? clone(d.fe) : undefined,
    map: mapOf(d),
    note: `웹툴 방에서 가져온 던전 · ${new Date().toLocaleString('sv').slice(0, 16)}`
  };
}
function convertAll(state) {
  const ids = Object.keys((state.dg || {}).list || {});
  if (!ids.length) throw new Error('그 방에는 등록된 던전이 없어요');
  return ids.map(did => convert(state, did));
}

/* ---- 배틀을 차릴 때 (dungeon.js · battle3.js) ---- */
/* 경계도로 오른 레벨: 웹툴 08_encounter.js put() 과 같게 레벨을 올리고 실수치를 다시 센다 */
function levelUp(W, m, up) {
  m.lv = (+m.lv || 0) + up;
  const raw = W.OM_STATS.statsOf(m.base, m.iv, m.ev, m.lv);
  m.stats = raw.slice();
  (m.statCp || []).forEach((from, i) => {
    if (from != null && from !== '' && i > 0) m.stats[i] = raw[+from];
  });
  (m.statAdd || []).forEach((v, i) => {
    if (+v) m.stats[i] = Math.max(1, m.stats[i] + +v);
  });
  m.hp = { cur: m.stats[0], max: m.stats[0] };
}
/* 웹툴 07_battle_link.js raidInit 과 같은 꼴 */
function raidOf(m) {
  const p = (m.pots || []).find(x => x && /레이드 배틀\s*:\s*\d+/.test(String(x.name || '')));
  const X = p ? +String(p.name).match(/:\s*(\d+)/)[1] : 0;
  return X > 0 ? { cure: 1, cstat: 1, rup: 1, rmod: 0, cond: 'cap', segments: X, broken: 0, phase: 1, brk: 0 } : null;
}
function wildOf(W, src, lvAdd) {
  const mons = src.mons.map(m0 => {
    const m = clone(m0);
    if (lvAdd) levelUp(W, m, lvAdd);
    const raid = raidOf(m);
    if (raid) Object.assign(m, { raid, boss: true });
    return m;
  });
  return { trainer: clone(src.trainer), mons };
}
/* 웹툴 dungeon_ui.js feField 와 같은 꼴 (tid = 야생 트레이너) */
function stageOf(fe, tid, owner) {
  const stage = { type: +fe.type || 0, name: fe.name, loc: fe.loc || '', img: '', eff: fe.eff || '', color: fe.color || '', owner };
  Object.assign(stage, { count: +fe.count > 0 ? +fe.count : 1000, src: 'dungeon', tid, at: 0 });
  if (fe.auto) stage.auto = clone(fe.auto);
  if (fe.h) Object.assign(stage, { h: fe.h, hTid: tid });
  return stage;
}
/* 「다음 배틀에 나왔을 때 미래예지 상태」: 예고 공격을 미리 건다. 건 쪽은 그 배틀 야생의 첫째로 본다 */
function pendFuture(m, foe) {
  const { name, pow, typeEn } = FUTURE_MOVE;
  m.states = Object.assign({}, m.states, { FutureSight: 2 });
  m.futRsv = { st: 'FutureSight', mv: name, by: foe.name, byId: foe.id, area: '', A: +foe.stats[3] || 0, akey: 'specialattack' };
  Object.assign(m.futRsv, { lv: +foe.lv || 50, pw: pow, cat: '특수', typeEn, atkTypes: (foe.types || []).slice(), turn: 0 });
}
module.exports = { AR, roomIdOf, fetchState, convertAll, wildOf, stageOf, pendFuture };
