/* 화면에서 시키는 오래 걸리는 일들 (jobs.js 의 WORK) — 던전 여러 판 · 배틀 여러 판 · 총당 · 던전 생성 검증.
   ctx = 화면 서버가 쥔 것 {W, snap(), snapFile(), pickParties(고른 것)} */
'use strict';
const fs = require('fs'),
  path = require('path');
const P = require('./party.js'),
  D = require('./dungeon.js'),
  WD = require('./wild.js'),
  R = require('./report.js'),
  KO = require('./ko.js'),
  SK = require('./skill.js'),
  CALIB = require('./calib.js'),
  { sumStats } = require('./battle_stats.js');
const clampN = (n, max, base) => Math.max(1, Math.min(max, Math.floor(+n) || base));
const average = (rows, f) => (rows.length ? rows.reduce((sum, r) => sum + f(r), 0) / rows.length : 0);

/* ---- 던전 ---- */
function dungeonTasks(dungeon, party, n, seed, opt) {
  return Array.from({ length: n }, (_, i) => ({ kind: 'dungeon', dungeon, party, opt, seed: seed + i, events: i === 0 }));
}
/* 첫 판만 사건 기록을 들고 온다 → 결과 줄에서 떼어 따로 */
function dungeonView(rows) {
  if (!rows.length) return null;
  const { events, ...first } = rows[0];
  return { agg: R.aggregate([first, ...rows.slice(1)]), sample: events || [] };
}
function alertView(rows) {
  const share = f => average(rows, r => (f(r) ? 1 : 0));
  return {
    avg: average(rows, r => r.alert || 0),
    over30: share(r => r.alert >= 30),
    over70: share(r => r.alert >= 70),
    lock: share(r => r.lockdown)
  };
}
/* 같은 이름의 기록이 있으면 _2 · _3 … (전엔 앞 기록을 말없이 덮어썼다) */
function freeRecordId(id) {
  let out = id;
  for (let k = 2; R.findRec(out); k++) out = id + '_' + k;
  return out;
}
function saveRecord(ctx, b, rows, agg, priv) {
  const desc = KO.describe(b.adjust, b.policy, false, b.cards);
  const typed = String(b.id || '').trim();
  const id = freeRecordId((typed || `${KO.dungeonName(b.dungeon)}_${KO.stamp()}`).replace(/[^\w가-힣=._-]/g, '_'));
  const dir = R.recDir(priv);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, id + '.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  const summary = {
    id,
    name: typed || `${KO.dungeonName(b.dungeon)} · ${desc}`,
    private: priv || undefined,
    dungeon: b.dungeon,
    party: b.party,
    n: rows.length,
    seed: b.seed,
    wn: b.wn,
    cards: b.cards || undefined,
    adjust: b.adjust || {},
    policy: b.policy || {},
    at: new Date().toISOString(),
    snapshot: path.basename(ctx.snapFile()),
    agg
  };
  fs.writeFileSync(path.join(dir, id + '.summary.json'), JSON.stringify(summary, null, 1));
  R.build();
  return id;
}

/* ---- 배틀 ---- */
function battleView(rows) {
  if (!rows.length) return null;
  const share = side => average(rows, r => (r.winner === side ? 1 : 0));
  return {
    n: rows.length,
    win: share('left'),
    lose: share('right'),
    draw: share('draw'),
    turns: average(rows, r => r.turns),
    hp: average(rows, r => r.hp),
    mons: sumStats(rows),
    games: rows.map(r => ({ winner: r.winner, turns: r.turns })),
    log: rows[0].log || []
  };
}
/* 총당 순위: 씨앗마다 좌우를 바꿔 치우침을 지운다 */
function leagueView(tasks, names) {
  return rows => {
    const score = names.map(name => ({ name, win: 0, lose: 0, draw: 0 }));
    const grid = names.map(() => names.map(() => ({ win: 0, n: 0 })));
    rows.forEach((r, k) => {
      const [i, j] = tasks[k].pair;
      grid[i][j].n++;
      grid[j][i].n++;
      if (r.winner === 'draw') {
        score[i].draw++;
        score[j].draw++;
        return;
      }
      const [won, lost] = r.winner === 'left' ? [i, j] : [j, i];
      score[won].win++;
      score[lost].lose++;
      grid[won][lost].win++;
    });
    return { n: rows.length, turns: average(rows, r => r.turns), score, grid };
  };
}

function createWork(ctx) {
  const keys = sel => sel || [];
  const sideOf = s => {
    if (s.pack) {
      const pack = typeof s.pack === 'string' ? WD.packs()[s.pack] : s.pack;
      if (!pack || !(pack.mons || []).length) throw new Error('야생 무리가 비었거나 없어요');
      return { pack };
    }
    const party = keys(s.party);
    if (!party.length) throw new Error('양쪽에 트레이너나 무리를 넣어 주세요');
    return { party, wn: +s.wn || 0, two: s.two };
  };
  const headCount = side => side.party.reduce((sum, key) => sum + Math.min(side.wn || 6, ctx.pickParties([key])[0].mons.length), 0);
  const formatFor = (b, left) => +b.format || (left.party.length > 1 && headCount(left) >= 3 ? 3 : 2);

  const work = {
    run: async (b, job) => {
      const dg = D.dungeons()[b.dungeon];
      if (!dg) throw new Error('던전 없음');
      const parties = ctx.pickParties(b.party || []);
      if (!parties.length) throw new Error('일행을 고르세요');
      b.seed = +b.seed || 1;
      const dungeon = Object.assign({}, dg, { wn: +b.wn || dg.wn || 2 });
      const opt = { adjust: b.adjust || {}, policy: b.policy || {}, cards: b.cards || null };
      const rows = await job.play(dungeonTasks(dungeon, keys(b.party), clampN(b.n, 5000, 100), b.seed, opt), dungeonView);
      const view = dungeonView(rows);
      if (!view) return null;
      if (rows[0]) delete rows[0].events;
      if (b.save && !job.stopped) view.saved = saveRecord(ctx, b, rows, view.agg, P.isPrivate(parties, dg));
      return view;
    },
    /* 던전 생성 탭 「일행으로 시험」 — 아직 저장하지 않은 던전 */
    autoTest: async (b, job) => {
      if (!b.dungeon || !b.dungeon.rooms) throw new Error('던전 없음');
      if (!(b.party || []).length) throw new Error('일행을 고르세요');
      const view = rows => rows.length && Object.assign(dungeonView(rows), { alert: alertView(rows) });
      const opt = { policy: b.policy || {}, cards: b.cards || null };
      return view(await job.play(dungeonTasks(b.dungeon, keys(b.party), clampN(b.n, 2000, 60), +b.seed || 1, opt), view));
    },
    /* 모의전: left · right = {party:[…], wn, two} 또는 {pack: 무리 id | 무리} */
    battle: async (b, job) => {
      const left = sideOf(b.left),
        right = sideOf(b.right);
      const seed = +b.seed || 1;
      const format = formatFor(b, left);
      const tasks = Array.from({ length: clampN(b.n, 2000, 30) }, (_, i) => ({
        kind: 'battle',
        left,
        right,
        format,
        maxTurns: +b.maxTurns || 30,
        seed: seed + i,
        keepLog: i === 0
      }));
      return battleView(await job.play(tasks, battleView));
    },
    league: async (b, job) => {
      const party = keys(b.party);
      if (party.length < 2) throw new Error('총당은 둘 이상 골라 주세요');
      const names = party.map(key => ctx.pickParties([key])[0].trainer.name);
      const side = i => ({ party: [party[i]], wn: +b.wn || 0, two: b.two });
      const tasks = [];
      for (let k = 0; k < clampN(b.n, 50, 2); k++)
        for (let i = 0; i < party.length; i++)
          for (let j = i + 1; j < party.length; j++) {
            const pair = k % 2 ? [j, i] : [i, j];
            tasks.push({
              kind: 'battle',
              pair,
              left: side(pair[0]),
              right: side(pair[1]),
              format: +b.format || 2,
              seed: (+b.seed || 1) + (k >> 1) * 7919 + i * 131 + j * 17
            });
          }
      const view = leagueView(tasks, names);
      return view(await job.play(tasks, view));
    },
    genDungeon: async (b, job) => {
      const o = {
        tier: b.tier || 'normal',
        seed: +b.seed || Math.floor(Math.random() * 1e6),
        theme: b.theme || undefined,
        knobs: Object.assign({}, b.knobs || {}),
        shape: b.shape || undefined,
        sideRooms: b.sideRooms === '' || b.sideRooms == null ? undefined : +b.sideRooms,
        branches: b.branches === '' || b.branches == null ? undefined : +b.branches
      };
      const dungeon = b.verify ? await verifiedDungeon(b, o, job) : require('./autogen.js').generate(o);
      const fit = b.fitParty && (b.party || []).length ? fitChecks(dungeon, ctx.pickParties(b.party), b, o) : null;
      return { dungeon, webtool: require('./autogen.js').toWebtool(dungeon), fit };
    }
  };

  /* 검증 루프: 시험 일행 조합으로 돌려 목표 승률에 드는 씨앗까지. 지도 모양 · 곁방 · 갈림길도 그대로 넣어 만든 던전을 잰다(전엔 잰 뒤에 지도를 다시 만들어 다른 던전의 승률이 적혔다) */
  async function verifiedDungeon(b, o, job) {
    const pool = keys(b.pool ? String(b.pool).split(',') : P.testPool(ctx.snap())).filter(key => P.pick(ctx.W, ctx.snap(), key).length);
    if (pool.length < 3) throw new Error('검증용 시험 일행이 스냅샷에 없어요');
    let round = 0;
    const measure = CALIB.quickWinBy(tasks => {
      job.note = `${++round}번째 던전 재는 중`;
      return job.play(tasks);
    });
    const trios = CALIB.trios(pool, +b.vt || 10, 11);
    return CALIB.verified(ctx.W, null, null, o.tier, {
      seed: o.seed,
      theme: o.theme,
      knobs: o.knobs,
      extra: { shape: o.shape, sideRooms: o.sideRooms, branches: o.branches },
      trios,
      n: +b.vn || CALIB.runsPerTrio(trios, 30),
      tries: +b.tries || 6,
      cards: b.cards === undefined ? 'base' : b.cards || null,
      quickWin: measure,
      stopped: () => job.stopped
    });
  }
  return work;
}
/* 체크 목표를 고른 일행에 맞춤 (lib/checkgen.js) */
function fitChecks(dungeon, parties, b, o) {
  const CG = require('./checkgen.js');
  const info = CG.partyInfo(parties, +b.wn || 2, +b.fieldMax || 1);
  const rng = require('./battle.js').mkRng(o.seed + 5);
  const fit = [];
  for (const r of dungeon.rooms) {
    if (!r.check || r.check.optional) continue;
    const roll = CG.roller(info, r.check.stat, r.check.hint);
    const pick = CG.pickTarget(rng, roll, CG.BAND[o.tier]);
    const check = SK.up(r.check);
    fit.push({ room: r.name, stat: r.check.stat, from: check.target, to: pick.t, who: roll.P.name, okPlus: pick.o.okPlus });
    Object.assign(r.check, check, { target: pick.t });
  }
  return fit;
}
module.exports = { createWork };
