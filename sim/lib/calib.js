/* 생성기 맞추기 — 난이도 × 손잡이 묶음마다 「던전 g개 × 3인 조합 t개 × n판」을 돌려 승률(전멸 안 함)을 잰다.
   결과는 records/private/calib_<id>.json (조합 · 던전마다 값 포함). 명령: node bin/sim.js calib --tier easy --grid lv=-10,-5,0;battles=1,2 --g 8 --t 12 --n 10 */
'use strict';
const D = require('./dungeon.js'),
  G = require('./gen.js'),
  BT = require('./battle.js');
function trios(pool, k, seed, size) {
  size = +size || 3;
  const all = [];
  const rec = (s, c) => {
    if (c.length === size) {
      all.push(c.slice());
      return;
    }
    for (let i = s; i < pool.length; i++) {
      c.push(pool[i]);
      rec(i + 1, c);
      c.pop();
    }
  };
  rec(0, []);
  if (!k || k >= all.length) return all;
  const rng = BT.mkRng(seed || 7);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, k);
}
async function evalCfg(W, built, wf, tier, knobs, o) {
  const g = o.g || 8,
    n = o.n || 10;
  const TR = o.trios;
  let runs = 0,
    wins = 0;
  const perD = [],
    perT = {};
  const ck = { n: 0, ok: 0, cost: 0, fail: 0, cover: 0, inj: 0, alone: 0 };
  const byDebt = {},
    byAl = {};
  let lock = 0,
    alSum = 0;
  let bossReach = 0,
    bossWin = 0,
    bossTurns = 0,
    phases = 0,
    endHp = 0;
  for (let s = 1; s <= g; s++) {
    /* 10-28: 지금 던전 생성기(autogen — 공통 Lv +5 · 체크 3~5 · 야생 DB · 휴식 · 경계도 규칙)로 만든다. 옛 gen.js 그대로 재려면 --raw 1 */ const dg =
      o.raw ? G.make(tier, knobs, (o.seed0 || 100) + s) : require('./autogen.js').generate({ tier, seed: (o.seed0 || 100) + s, knobs });
    let dw = 0,
      dn = 0;
    for (const c of TR) {
      const parties = c.map(x => built[x]);
      let tw = 0;
      for (let i = 0; i < n; i++) {
        const r = await D.run(W, dg, parties, { seed: s * 1000 + i + 1, wildFrom: wf, adjust: o.adjust });
        runs++;
        dn++;
        if (!r.wipe) {
          wins++;
          dw++;
          tw++;
        }
        const ak = r.alert >= 100 ? '100' : r.alert >= 70 ? '70+' : r.alert >= 30 ? '30+' : '0+';
        const ba = (byAl[ak] = byAl[ak] || { n: 0, w: 0 });
        ba.n++;
        if (!r.wipe) ba.w++;
        if (r.lockdown) lock++;
        alSum += r.alert || 0;
        const dk = r.bossLvDebt || 0;
        const bd = (byDebt[dk] = byDebt[dk] || { n: 0, w: 0 });
        bd.n++;
        if (!r.wipe) bd.w++;
        ck.n += r.checks.n;
        ck.ok += r.checks.ok;
        ck.cost += r.checks.cost;
        ck.fail += r.checks.fail;
        ck.cover += r.checks.covers;
        ck.alone += r.checks.alone;
        ck.inj += r.injuryEvents;
        endHp += r.endHpAvg;
        if (r.bossBattle) {
          bossReach++;
          if (r.bossBattle.win) bossWin++;
          bossTurns += r.bossBattle.turns;
          phases += r.bossBattle.phases;
        }
      }
      const key = c.join(',');
      perT[key] = (perT[key] || 0) + tw;
    }
    perD.push({ seed: (o.seed0 || 100) + s, boss: dg.gen.boss, win: dw / dn });
  }
  const tw = Object.values(perT)
    .map(v => v / (g * n))
    .sort((a, b) => a - b);
  const q = p => tw[Math.min(tw.length - 1, Math.floor(p * tw.length))];
  return {
    tier,
    knobs,
    runs,
    win: wins / runs,
    trioWin: { min: tw[0], q25: q(0.25), med: q(0.5), q75: q(0.75), max: tw[tw.length - 1] },
    perD,
    checks: {
      per: ck.n / runs,
      ok: ck.ok / Math.max(1, ck.n),
      cost: ck.cost / Math.max(1, ck.n),
      fail: ck.fail / Math.max(1, ck.n),
      alone: ck.alone / Math.max(1, ck.n),
      cover: ck.cover / runs,
      inj: ck.inj / runs
    },
    byDebt,
    byAl,
    lockdown: lock / runs,
    alertAvg: alSum / runs,
    boss: {
      reach: bossReach / runs,
      win: bossWin / Math.max(1, bossReach),
      turns: bossTurns / Math.max(1, bossReach),
      phases: phases / Math.max(1, bossReach)
    },
    endHp: endHp / runs
  };
}
function grid(spec) {
  /* "lv=-10,-5,0;battles=1,2" → [{lv:-10,battles:1},…] */ const ks = [];
  for (const part of String(spec || '').split(';')) {
    if (!part.trim()) continue;
    const [k, v] = part.split('=');
    ks.push([k.trim(), v.split(',').map(x => (isNaN(+x) ? x.trim() : +x))]);
  }
  let out = [{}];
  for (const [k, vs] of ks) {
    const nx = [];
    for (const o of out) for (const v of vs) nx.push(Object.assign({}, o, { [k]: v }));
    out = nx;
  }
  return out;
}
/* 11-02 망령 「은열쇠(덱) 넣어서 테스트」: o.cards = 덱 이름(dungeon.js CARD_DECKS, 기본 base) — 검증도 카드를 켜고 잰다.
   10-28 망령 「시뮬 방식 점검 · 개선」: 만든 던전을 바로 몇십 판 돌려 보고, 목표 승률 ±band 밖이면 씨앗을 바꿔 다시 만든다 (검증 루프).
   평균만 맞추던 때는 쉬움 던전 12개가 40~100% 로 갈렸다. o = {seed, knobs, theme, grades, trios(검증용 3인 조합), n(조합당 판), target, band, tries}
   조합마다 승률 차이가 커서(6~100%) 검증도 조합을 넓게(20조합 × 3판) — 6조합 × 8판이면 어려움에서 10% 던전이 통과했다 */
const TGT = { easy: 0.8, normal: 0.6, hard: 0.3 };
async function quickWin(W, built, wf, dg, trios, n, seed0, cards) {
  let w = 0,
    k = 0;
  for (const c of trios)
    for (let i = 0; i < n; i++) {
      const r = await D.run(
        W,
        dg,
        c.map(x => built[x]),
        { seed: seed0 + k + 1, wildFrom: wf, cards: cards || null }
      );
      k++;
      if (!r.wipe) w++;
    }
  return k ? w / k : 0;
}
/* 조합 하나에 몇 판 — 시험 일행이 적어 조합이 모자라면 조합마다 더 돌려 모두 total 판쯤 되게(그래도 조합마다 3판은) */
const runsPerTrio = (trios, total) => Math.max(3, Math.ceil(total / Math.max(1, trios.length)));
/* 12-22 같은 판들(같은 씨앗)을 여러 줄로 나눠 — play(tasks) = runner.map 이나 jobs 의 job.play. 결과는 quickWin 과 같다 */
const quickWinBy = play => async (dungeon, trios, n, seed0, cards) => {
  const tasks = trios.flatMap((party, k) =>
    Array.from({ length: n }, (_, i) => ({ kind: 'dungeon', dungeon, party, opt: { cards: cards || null }, seed: seed0 + k * n + i + 1 }))
  );
  const rows = await play(tasks);
  return rows.length ? rows.filter(r => !r.wipe).length / rows.length : 0;
};
async function verified(W, built, wf, tier, o) {
  const AG = require('./autogen.js');
  const tg = o.target != null ? +o.target : TGT[tier];
  const band = o.band != null ? +o.band : 0.15;
  let best = null;
  for (let t = 0; t < (o.tries || 8); t++) {
    const seed = (+o.seed || 1) + t * 7919;
    const dg = AG.generate(
      Object.assign({ tier, seed, knobs: o.knobs, theme: o.theme, grades: o.grades }, o.extra || {})
    ); /* 11-01: o.extra = {name, id, avoidNames} (명령 auto --name · --id) */
    /* 12-22: o.quickWin = 여러 줄로 나눠 재는 길(work.js · 명령줄) · o.stopped = 사람이 멈췄나 */
    const wr = o.quickWin
      ? await o.quickWin(dg, o.trios, o.n || 8, 777000 + t * 1000, o.cards || null)
      : await quickWin(W, built, wf, dg, o.trios, o.n || 8, 777000 + t * 1000, o.cards);
    if (best && o.stopped && o.stopped()) break;
    const d = Math.abs(wr - tg);
    if (!best || d < best.d) best = { dg, wr, d, tries: t + 1 };
    if (d <= band || (o.stopped && o.stopped())) break;
  }
  best.dg.gen.verify = {
    wr: +best.wr.toFixed(2),
    target: tg,
    band,
    tries: best.tries,
    ok: best.d <= band,
    cards: o.cards || undefined,
    pool: o.poolName || undefined
  };
  return best.dg;
}
/* 자동 생성 검증: generate() 로 뽑은 던전(규칙값 dg.rules 포함)을 그대로 돌린다 */
async function evalAuto(W, built, wf, tier, o) {
  const AG = require('./autogen.js');
  const g = o.g || 12,
    n = o.n || 10;
  let runs = 0,
    wins = 0,
    al30 = 0,
    al70 = 0,
    lock = 0;
  const perT = {},
    perD = [];
  for (let s = 1; s <= g; s++) {
    const dg = o.verify
      ? await verified(W, built, wf, tier, {
          seed: (o.seed0 || 900) + s,
          knobs: o.knobs,
          theme: o.theme,
          grades: o.grades,
          trios: o.vtrios || o.trios,
          n: o.vn || 3,
          band: o.band,
          tries: o.tries,
          cards: o.cards
        })
      : AG.generate({ tier, seed: (o.seed0 || 900) + s, knobs: o.knobs, theme: o.theme, grades: o.grades });
    let dw = 0,
      dn = 0;
    for (const c of o.trios) {
      let tw = 0;
      for (let i = 0; i < n; i++) {
        const r = await D.run(
          W,
          dg,
          c.map(x => built[x]),
          { seed: s * 1000 + i + 1, wildFrom: wf, cards: o.cards || null }
        );
        runs++;
        dn++;
        if (!r.wipe) {
          wins++;
          dw++;
          tw++;
        }
        if (r.alert >= 30) al30++;
        if (r.alert >= 70) al70++;
        if (r.lockdown) lock++;
      }
      perT[c.join(',')] = (perT[c.join(',')] || 0) + tw;
    }
    perD.push({ seed: dg.gen.seed, name: dg.name, battles: dg.gen.knobs.battles, boss: dg.gen.boss, win: dw / dn, verify: dg.gen.verify });
  }
  const tw = Object.values(perT)
    .map(v => v / (g * n))
    .sort((a, b) => a - b);
  return {
    tier,
    runs,
    win: wins / runs,
    al30: al30 / runs,
    al70: al70 / runs,
    lockdown: lock / runs,
    trioWin: { min: tw[0], med: tw[Math.floor(tw.length / 2)], max: tw[tw.length - 1] },
    perD
  };
}
module.exports = { evalCfg, evalAuto, grid, trios, verified, quickWin, quickWinBy, runsPerTrio, TGT };
