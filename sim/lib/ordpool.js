/* 던전 단위 4식 · 6령 — 일행 저마다의 몫(고른 종류 · 횟수)을 그대로 들고, 일행 몫은 그 합이다 (웹툴 pN · ppool.js 와 같은 셈).
   12-22 망령 「2+2+2 = 6체에 4식 6령 규칙대로 2체 기준 합쳐서」: 전엔 「한 사람 4식 1 · 6령 2」 로 개수만 세어 지시 A 의 6령 3 이 빠지고, 같은 종류를 고른 횟수보다 많이 쓸 수 있었다.
   누구 몫이든 빌려 쓰는 것은 배틀 안에서 웹툴(pSpend · pBorrow)이 한다. P.ord = 남은 몫, P.ordFull = 가득 값 */
'use strict';
const KINDS = ['order', 'command'];
/* 패널티로 낼 때 먼저 내놓는 차례 — 사람이 고르는 자리라 시뮬이 정한 순서(지키고 때리는 것을 끝까지 남긴다). 휴식으로 돌려받을 때는 거꾸로 */
const GIVE_UP = {
  order: ['snipe', 'special', 'return', 'retreat', 'dodge', 'endure'],
  command: ['accuracy', 'evasion', 'speed', 'specialdefense', 'defense', 'heal', 'specialattack', 'attack']
};
const sumOf = (counts, kind) => Object.entries(counts || {}).reduce((sum, [k, n]) => sum + (k.startsWith(kind + '_') ? Math.max(0, +n || 0) : 0), 0);

/* 던전에 들어갈 때: ordersOf(P) = 그 사람이 고른 4식 · 6령 횟수 */
function open(party, ordersOf) {
  for (const P of party) {
    P.ordFull = Object.assign({}, ordersOf(P));
    P.ord = Object.assign({}, P.ordFull);
  }
}
const left = (party, kind) => party.reduce((sum, P) => sum + sumOf(P.ord, kind), 0);
const full = (party, kind) => party.reduce((sum, P) => sum + sumOf(P.ordFull, kind), 0);
const totals = (party, count) => Object.fromEntries(KINDS.map(kind => [kind, count(party, kind)]));

/* n 개를 낸다(던전 공용이라 누구 몫이든). 돌려주는 값 = 모자란 수 */
function take(party, kind, n) {
  let need = Math.max(0, +n || 0);
  for (const key of GIVE_UP[kind])
    for (const P of party)
      while (need > 0 && P.ord[kind + '_' + key] > 0) {
        P.ord[kind + '_' + key]--;
        need--;
      }
  return need;
}
/* n 개를 돌려받는다(가득 값까지). 돌려주는 값 = 실제로 돌아온 수 */
function give(party, kind, n) {
  let room = Math.max(0, +n || 0);
  const want = room;
  for (const key of GIVE_UP[kind].slice().reverse())
    for (const P of party)
      while (room > 0 && (P.ord[kind + '_' + key] || 0) < (P.ordFull[kind + '_' + key] || 0)) {
        P.ord[kind + '_' + key] = (P.ord[kind + '_' + key] || 0) + 1;
        room--;
      }
  return want - room;
}
module.exports = { KINDS, open, left, full, totals, take, give, sumOf };
