/* 배틀 로그의 요약 줄(【공격】 A 『기술』 → B −120 ×2 쓰러짐 → C ✗ 빗나감)을 읽어 포켓몬 · 기술 성적을 센다 — 모의전 탭 · 명령줄이 같이 쓴다 */
'use strict';
/* 한 대상에 대한 결과 글 → 성적. 표에 없는 꼴은 세지 않는다 */
const RESULT = [
  [/^(.*?) −(\d+)/, m => ({ target: m[1], dmg: +m[2] })],
  [/^(.*?) ✗ (.+)$/, m => ({ target: m[1], miss: m[2].trim() })],
  [/^(.*?) \(변화\)/, m => ({ target: m[1], status: true })]
];
function readResult(text) {
  for (const [re, read] of RESULT) {
    const m = text.match(re);
    if (m) return Object.assign(read(m), { ko: /쓰러짐/.test(text), crit: /급소/.test(text) });
  }
  return null;
}
function readAttack(line) {
  const m = line.match(/^【공격】 (.+?) 『([^』]+)』([^→\n]*)→ (.+)$/);
  if (!m || line.includes('\n')) return null;
  return { by: m[1], move: m[2], hits: m[4].split(' → ').map(readResult).filter(Boolean) };
}
/* 배틀 한 판 → [{side, id, name, alive, hp, dmg, ko, moves: {기술: {use, dmg, ko, miss}}}]. 양쪽에 같은 이름이 있으면 로그로 가를 수 없어 피해 · 기술은 비운다(unclear).
   names = 배틀 전 이름(id 마다) — 폼이 바뀌면 끝난 뒤 이름이 달라지므로 둘 다로 찾는다 */
function battleStats(r, names) {
  const row = side => m => {
    const name = names[side][m.id] || m.name;
    return { side, id: m.id, name, now: m.name, alive: m.hp > 0 ? 1 : 0, hp: m.hp / m.max, dmg: 0, ko: 0, moves: {} };
  };
  const mons = [...r.left.map(row('left')), ...r.right.map(row('right'))];
  const byName = new Map();
  for (const m of mons) for (const name of new Set([m.name, m.now])) byName.set(name, byName.has(name) ? null : m);
  for (const m of mons) if (!byName.get(m.name)) m.unclear = true;
  for (const line of r.log) {
    const atk = readAttack(line);
    const mon = atk && byName.get(atk.by);
    if (!mon) continue;
    const mv = (mon.moves[atk.move] = mon.moves[atk.move] || { use: 0, dmg: 0, ko: 0, miss: 0 });
    mv.use++;
    for (const hit of atk.hits) {
      const foe = byName.get(hit.target);
      if (hit.miss) mv.miss++;
      if (!hit.dmg || !foe || foe.side === mon.side) continue;
      const kill = hit.ko ? 1 : 0;
      mv.dmg += hit.dmg;
      mv.ko += kill;
      mon.dmg += hit.dmg;
      mon.ko += kill;
    }
  }
  return mons;
}
/* 여러 판의 성적을 포켓몬마다 한 줄로 (판당 평균) */
function sumStats(rows) {
  const out = new Map();
  for (const r of rows)
    for (const m of r.stats) {
      const key = m.side + '|' + m.id;
      const x = out.get(key) || { side: m.side, id: m.id, name: m.name, unclear: m.unclear, n: 0, alive: 0, hp: 0, dmg: 0, ko: 0, moves: {} };
      out.set(key, x);
      x.n++;
      for (const k of ['alive', 'hp', 'dmg', 'ko']) x[k] += m[k];
      for (const [name, mv] of Object.entries(m.moves)) {
        const y = (x.moves[name] = x.moves[name] || { use: 0, dmg: 0, ko: 0, miss: 0 });
        for (const k in y) y[k] += mv[k];
      }
    }
  return [...out.values()].map(x => {
    for (const k of ['alive', 'hp', 'dmg', 'ko']) x[k] /= x.n;
    x.moves = Object.entries(x.moves)
      .map(([name, mv]) => Object.assign({ name }, mv))
      .sort((a, b) => b.dmg - a.dmg || b.use - a.use);
    return x;
  });
}
module.exports = { battleStats, sumStats, readAttack };
