/* 학생 대전(미사그 캠퍼스 학생끼리 PvP)에 쓰는 일행 고르기 — tools/pvp.js(총당) · tools/tune.js(손잡이 견주기)가 같이 쓴다 */
'use strict';
const P = require('./party.js');

const docOf = t => (t.data && t.data.data) || t.data || {};
/* 11-15 망령 「아르프 · 제페토도 빼 — 미완성」: 덱이 덜 된 학생은 기본으로 뺀다(이름 일부) */
const UNFINISHED = ['아르프', '제페토', '렌야', '아마노'];
const isAttack = mv => +mv.pow > 0 || mv.cat === '물리' || mv.cat === '특수';

/* 맨 위 폴더가 미사그 캠퍼스인 학생 중 덱이 다 찬 사람: NPC 폴더 · (보스)는 빼고, 포켓몬 수(two 면 2 · 아니면 6)가 모자라거나 공격기가 하나도 없는 포켓몬이 있으면 뺀다.
   11-15 망령 「로로는 왜 없어?」: 위력이 정해지지 않는 공격기(헤비봄버 …)도 공격기로 센다 */
function students(W, snap, opt) {
  const two = !!(opt && opt.two);
  const folders = Object.fromEntries((snap.folders || []).map(f => [f.id, f.data || {}]));
  const rootOf = id => {
    let at = id,
      last = id;
    for (let depth = 0; at && folders[at] && depth < 8; depth++) {
      last = at;
      at = folders[at].parent;
    }
    return last;
  };
  const out = [];
  for (const t of snap.trainers || []) {
    const d = docOf(t);
    if (rootOf(d.folder) !== 'misag-campus' || ['misag-npc', 'vwnq43tc'].includes(d.folder) || /\(보스\)/.test(d.name || '')) continue;
    let built;
    try {
      built = P.build(W, snap, t.id, { two });
    } catch (e) {
      continue;
    }
    if (built.mons.length < (two ? 2 : 6)) continue;
    if (built.mons.some(m => !(m.moves || []).some(isAttack))) continue;
    out.push({ id: t.id, name: d.name });
  }
  return out;
}
/* 배틀에 넣을 일행 하나(지시 횟수까지) — 판마다 새로 만든다 */
function party(W, snap, id, opt) {
  const built = P.build(W, snap, id, { two: !!(opt && opt.two) });
  P.orders(W, built.trainer, { mons: built.mons });
  return { trainer: built.trainer, mons: built.mons };
}
module.exports = { students, party, UNFINISHED };
