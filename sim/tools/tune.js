/* 12-15 망령 「학생들끼리도 대전을 붙여서 배틀 알고리즘 학습/강화」
   지시 로직의 손잡이(battle3.js KNOBS)를 한쪽만 바꿔 학생끼리 대전시켜 견준다.
   짝(학생 i · j)마다 같은 씨앗으로 두 판 — ① i 가 바꾼 값 · j 가 기본값 ② i 가 기본값 · j 가 바꾼 값. 덱이 센 쪽의 덕은 두 판에서 서로 지워지고 손잡이 차이만 남는다.
   점수 = 바꾼 쪽의 승(무승부 0.5) 비율 · 남은 HP 비율 차. 50% 를 넘으면 바꾼 값이 낫다.

   node tools/tune.js --set koGain=0.9,taken=0.6 [--pairs 40] [--n 1] [--seed 1] [--team 6|4|2] [--skip 이름,이름] [--snap 파일] [--out 파일]
     --set   바꿀 손잡이=값 (쉼표로 여럿)
     --pairs 뽑을 짝 수(순서 있는 짝에서 씨앗으로 고르게 뽑는다 · 0 이면 전부)   --n 짝마다 씨앗 수
     --team  한쪽 포켓몬 수: 6(기본) · 4(앞의 넷 — 빨리 훑을 때) · 2(각성체 2체)
     --base  기본값 쪽에도 줄 손잡이(이미 고른 값을 바닥에 깔고 그 위에서 견줄 때) */
'use strict';
const fs = require('fs'),
  path = require('path');
const SIM = path.resolve(__dirname, '..');
const { load } = require('../lib/env.js');
const P = require('../lib/party.js');
const BT = require('../lib/battle.js');
const DUEL = require('../lib/duel.js');

function readArgs(argv) {
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const next = argv[i + 1];
    opt[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : '1';
  }
  return opt;
}
const knobsOf = text =>
  Object.fromEntries(
    String(text || '')
      .split(',')
      .filter(Boolean)
      .map(kv => {
        const [k, v] = kv.split('=');
        return [k.trim(), +v];
      })
  );
/* 씨앗으로 고르게 섞기 (같은 씨앗 = 같은 짝) */
function shuffled(list, seed) {
  const rng = BT.mkRng(seed);
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const hpShare = mons => mons.reduce((a, m) => a + Math.max(0, m.hp) / Math.max(1, m.max), 0) / Math.max(1, mons.length);

async function main() {
  const opt = readArgs(process.argv.slice(2));
  const W = load().win;
  const snap = P.readSnap(opt.snap ? path.resolve(opt.snap) : path.join(SIM, 'data', 'snapshot.json'));
  const team = +opt.team || 6;
  const two = team === 2;
  const skip = DUEL.UNFINISHED.concat(opt.skip ? opt.skip.split(',') : []).filter(Boolean);
  const S = DUEL.students(W, snap, { two }).filter(s => !skip.some(n => s.name.includes(n)));
  const tried = knobsOf(opt.set);
  const base = knobsOf(opt.base);
  if (!Object.keys(tried).length) throw new Error('--set 손잡이=값 을 줘 (손잡이 이름은 lib/battle3.js KNOBS)');
  const all = [];
  for (let i = 0; i < S.length; i++) for (let j = 0; j < S.length; j++) if (i !== j) all.push([i, j]);
  const seed0 = +opt.seed || 1;
  const want = +opt.pairs || 40;
  const pairs = opt.pairs === '0' ? all : shuffled(all, seed0).slice(0, want);
  const N = +opt.n || 1;
  const mk = id => {
    const p = DUEL.party(W, snap, id, { two });
    return team === 4 ? { trainer: p.trainer, mons: p.mons.slice(0, 4) } : p;
  };
  const fight = async (i, j, seed, knobs) => {
    const a = mk(S[i].id),
      b = mk(S[j].id);
    if (b.trainer.id === a.trainer.id) b.trainer.id += '_r';
    return BT.runBattle(W, { left: a, right: b, seed, format: 2, ai: { left: 'new', right: 'new' }, knobs, maxTurns: +opt.maxT || 30 });
  };
  const started = Date.now();
  let games = 0,
    score = 0,
    margin = 0,
    sumSq = 0,
    rounds = 0,
    turns = 0;
  for (const [i, j] of pairs)
    for (let k = 0; k < N; k++) {
      const seed = seed0 * 100003 + k * 7919 + i * 131 + j * 17;
      const sides = [
        ['left', { left: Object.assign({}, base, tried), right: base }],
        ['right', { left: base, right: Object.assign({}, base, tried) }]
      ];
      let pairScore = 0;
      for (const [mySide, knobs] of sides) {
        const r = await fight(i, j, seed, knobs);
        const other = mySide === 'left' ? 'right' : 'left';
        const won = r.winner === mySide ? 1 : r.winner === other ? 0 : 0.5;
        pairScore += won;
        score += won;
        margin += hpShare(r[mySide]) - hpShare(r[other]);
        turns += r.turns;
        games++;
      }
      /* 두 판을 한 묶음으로: 2 = 둘 다 이김 · 1 = 덱대로 갈림 · 0 = 둘 다 짐 */
      sumSq += (pairScore - 1) * (pairScore - 1);
      rounds++;
    }
  const share = score / Math.max(1, games);
  /* 묶음마다 (점수 − 1)/2 의 흩어짐으로 어림한 표준오차 */
  const se = Math.sqrt(sumSq / Math.max(1, rounds)) / 2 / Math.sqrt(Math.max(1, rounds));
  const line =
    `${Object.entries(tried)
      .map(([k, v]) => k + '=' + v)
      .join(' ')} | 학생 ${S.length}명 · ${games}판(${team}체) · 평균 ${(turns / Math.max(1, games)).toFixed(1)}턴 · ${((Date.now() - started) / 1000).toFixed(0)}초` +
    ` | 바꾼 쪽 승률 ${(share * 100).toFixed(1)}% (±${(se * 100).toFixed(1)}) · HP 차 ${((margin / Math.max(1, games)) * 100).toFixed(1)}%p`;
  console.log(line);
  if (opt.out) fs.appendFileSync(path.resolve(opt.out), JSON.stringify({ tried, base, team, games, share, se, margin: margin / Math.max(1, games) }) + '\n');
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
