/* 판 돌리는 일꾼 — runner.js 가 worker_threads 로 여러 개 띄운다. 일꾼마다 웹툴 엔진과 제작기 스냅샷을 따로 들고, 판 하나(씨앗 하나)씩 받아 돌린다.
   같은 씨앗은 어느 일꾼에서 몇 번째로 돌려도 결과가 같다(webtool.js 가 배틀마다 코드를 새로 실행한다) */
'use strict';
const { parentPort, workerData } = require('worker_threads');
const W = require('./env.js').load().win;
const P = require('./party.js'),
  D = require('./dungeon.js'),
  WD = require('./wild.js'),
  BT = require('./battle.js'),
  AUTOITEM = require('./autoitem.js'),
  { battleStats } = require('./battle_stats.js');
const snap = P.readSnap(workerData.snapFile);
const wildFrom = P.wildFrom(W, snap);
const built = new Map();

function pickOne(key) {
  if (!built.has(key)) {
    let found = P.pick(W, snap, key);
    if (!found.length && !/^id:/.test(key)) found = P.pick(W, snap, 'id:' + key);
    if (!found.length) throw new Error('트레이너 못 찾음: ' + key);
    built.set(key, found);
  }
  return built.get(key);
}
const pickAll = keys => keys.flatMap(pickOne);

async function dungeonRun(task) {
  return D.run(W, task.dungeon, pickAll(task.party), Object.assign({ wildFrom }, task.opt, { seed: task.seed, events: !!task.events }));
}

/* 12-22 망령 「얘넨 3체씩 합쳐서 6체」: 미사그 2체 · 3체 기준 트레이너가 한쪽에 여럿이면 한 파티로 합친다 — 4식 · 6령은 서로 빌려 쓰고, 소지품은 소켓을 더하되 같은 것은 하나만 */
const joined = parties => (parties || []).length > 1 && parties.every(p => p.trainer.two);
/* 배틀 한쪽 — {pack: 야생 무리} 또는 {party: [트레이너], wn: 한 사람이 데려가는 수, two: 미사그 2체 기준 · 3 이면 3체(각성체 2 + 서브 1)} */
function battleSide(side, tag) {
  if (side.pack) return WD.build(W, side.pack);
  const parties = side.party.map(key => {
    const { who, sub } = P.splitKey(key);
    const src = side.two == null ? pickOne(key)[0] : P.build(W, snap, who.replace(/^id:/, ''), { two: +side.two === 3 ? 3 : !!side.two, sub });
    const trainer = Object.assign({}, src.trainer);
    P.orders(W, trainer, { mons: src.mons });
    if (tag) trainer.id += tag;
    return { trainer, mons: structuredClone(side.wn ? src.mons.slice(0, side.wn) : src.mons) };
  });
  if (joined(parties)) AUTOITEM.pool(W, parties);
  return { parties };
}
const monNames = side => Object.fromEntries((side.parties || [side]).flatMap(p => p.mons.map(m => [m.id, m.name])));
async function battleRun(task) {
  const left = battleSide(task.left, ''),
    right = battleSide(task.right, task.right.pack ? '' : '_r');
  const r = await BT.runBattle(W, {
    left,
    right,
    seed: task.seed,
    format: task.format,
    maxTurns: task.maxTurns || 30,
    pool: joined(left.parties) || joined(right.parties) ? { order: 0, command: 0 } : null,
    poolBoss: true /* 한 판뿐이라 아껴 둘 몫이 없다 */,
    log: true
  });
  return {
    winner: r.winner,
    turns: r.turns,
    hp: r.left.reduce((sum, m) => sum + m.hp / m.max, 0) / Math.max(1, r.left.length),
    stats: battleStats(r, { left: monNames(left), right: monNames(right) }),
    log: task.keepLog ? r.log : undefined
  };
}
const RUN = { dungeon: dungeonRun, battle: battleRun };

parentPort.on('message', async ({ no, task }) => {
  try {
    parentPort.postMessage({ no, row: await RUN[task.kind](task) });
  } catch (e) {
    parentPort.postMessage({ no, error: (e && e.message) || String(e) });
  }
});
