/* 배틀 v3 (10-27 밤) — 웹툴 배틀 코드를 그대로 돌리는 시뮬 배틀. 망령 「특성 · 소지품 · 포텐셜 / 날씨 · 필드 / 변화기 셋 다 넣어야지」.
   · 배틀 상태 = 웹툴과 같은 꼴(battle.mons · field · trainers · cmds · order …). 등장 · 행동 순서 · 턴 개시/종료 · 4식 6령 효과 · 피격 반응 · 레이드 페이즈 = 웹툴 함수(lib/webtool.js).
   · 공격 = lib/fight.js (웹툴 공격 창 + HP 창을 버튼 없이).
   · 지시 = 배틀 진행 지침(docs/배틀_진행_지침.md) 2절 — 대조표 docs/지시_로직.md. 공격 + 변화기 고르기(2-9 · 2-11).
   runBattle(W, opt) — opt = {left:{parties:[{trainer,mons}]}, right:{trainer,mons}|{parties}, rng, format(2|3), maxTurns, log}
   돌려줌(예전 battle.js 와 같은 꼴) {winner, turns, kos, raid, left:[…], right:[…], trainers, log} */
'use strict';
const WT = require('./webtool.js'),
  FG = require('./fight.js'),
  { sumOf } = require('./ordpool.js');
const LAD = { E: 0, D: 0, C: 1, B: 2, A: 3, AA: 4, AAA: 4, S: 4 };
const strip = s =>
  String(s || '')
    .replace(/[+\-]/g, '')
    .trim();
const POL = r => {
  const l = LAD[strip(r)] ?? 1;
  return l <= 0 ? 'D' : l === 1 ? 'C' : l === 2 ? 'B' : 'A';
};
function mkRng(seed) {
  let s = ((seed >>> 0) * 2654435761 + 0x9e3779b9) >>> 0;
  if (!s) s = 123456789;
  const nx = () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return (s >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) nx();
  return nx;
}
const clone = o => JSON.parse(JSON.stringify(o));
const flush = async n => {
  for (let i = 0; i < (n || 2); i++) await new Promise(r => setImmediate(r));
};
const STATK = { attack: '공격', defense: '방어', specialattack: '특공', specialdefense: '특방', speed: '스피드', accuracy: '명중', evasion: '회피' };

async function runBattle(W, opt) {
  const H = WT.load(W);
  const FN = H.fn,
    B = W.OM_BATTLE,
    FX = W.OM_FX;
  const rng = opt.rng || mkRng(opt.seed || 1);
  H.setRng(rng);
  H.logOn = !!opt.log;
  if (opt.onH) opt.onH(H);
  /* 11-15 시험용: 하네스 받기 */ H.cards = opt.cards || null; /* 11-01 은열쇠: 보험형 배틀 카드 (fight.js cardTake) */
  const fmt = Math.max(1, Math.min(3, opt.format || 2)),
    maxT = opt.maxTurns || 30;
  /* ---- 배틀 차리기 (웹툴 encounter · prepMon 과 같은 꼴) ---- */
  const b = {
    turn: 0,
    phase: 0,
    mode: fmt,
    sides: { left: { trainers: [] }, right: { trainers: [] } },
    trainers: {},
    mons: {},
    field: {},
    cmds: {},
    order: [],
    ordPool: opt.pool ? 1 : 0
  }; /* 11-04: 던전 공용 풀이면 웹툴 battle_ui 의 일행 몫 이름(pName)이 다른 지시 체계 종류도 빌려 준 사람 이름으로 건다 */
  const POLS = {};
  let wildN = 0;
  const addParty = (side, pt, k) => {
    const t = clone(pt.trainer || { name: side + k, ranks: {} });
    const wild = !!t.wild;
    const tid = wild ? 'wild_' + side + '_' + wildN++ : t.id || side + k;
    t.id = tid;
    t.side = side;
    delete t.solo;
    if (!t.orderCount) t.orderCount = {};
    b.sides[side].trainers.push(tid);
    b.trainers[tid] = t;
    POLS[tid] =
      pt.policy ||
      (wild ? 'wild' : process.env.FORCEPOL || POL((t.ranks || {})['지시'])); /* 11-15 FORCEPOL=B : 모두 같은 지시 랭크로 — 덱 힘만 견주기 */
    (pt.mons || []).forEach((m0, i) => {
      const m = clone(m0);
      m.tid = tid;
      m.side = side;
      m.slot = Object.keys(b.mons).length;
      if (wild || b.mons[m.id]) {
        m._oid = m.id;
        m.id = (side === 'left' ? 'L' : 'R') + m.slot + '_' + (m.id || '');
      }
      const rk0 = m.rank || {};
      m.rank = { attack: 0, defense: 0, specialattack: 0, specialdefense: 0, speed: 0, accuracy: 0, evasion: 0, critical: 0 };
      for (const q in m.rank) if (+rk0[q]) m.rank[q] = Math.max(-6, Math.min(6, +rk0[q]));
      m.mod = Object.assign({}, m.mod || {});
      m.states = Object.assign({}, m.states || {});
      m.entry = '';
      m.started = false;
      m.hp = m.hp || {};
      m.hp.max = +m.hp.max || +m.stats[0];
      if (m.hp.cur == null) m.hp.cur = m.hp.max;
      b.mons[m.id] = m;
    });
  };
  for (const sd of ['left', 'right']) {
    const src = opt[sd];
    const parties = src.parties || [src];
    parties.forEach((pt, k) => addParty(sd, pt, k));
  }
  H.reset(b);
  const C = () => FN.ctx().b;
  const polOf = m => {
    const p = POLS[m.tid];
    return p === 'wild' && m.boss ? 'C' : p;
  }; /* 2-11: 야생 = 본능, 『와일드 보스』 = C */
  const T = tid => C().trainers[tid];
  const isWildT = tid => !!(T(tid) || {}).wild;
  const alive = m => m && m.hp && m.hp.cur > 0 && !(m.states || {}).Dead;
  const active = sd => Object.values(C().mons).filter(m => m.side === sd && m.entry && alive(m));
  const bench = sd => Object.values(C().mons).filter(m => m.side === sd && !m.entry && alive(m));
  const other = sd => (sd === 'left' ? 'right' : 'left');
  const foes = sd => active(other(sd));
  const AREAS = ['a', 'b', 'c'].slice(0, fmt);
  /* ---- 지시용 계산: 기대 대미지 (공격 창과 같은 보정 · 주사위 중간값 · 명중 곱) ---- */
  const seen = new Map();
  const markSeen = (m, mvName) => {
    let s = seen.get(m.id);
    if (!s) {
      s = new Set();
      seen.set(m.id, s);
    }
    s.add(mvName);
  };
  /* 11-14 망령 「학생들끼리 포텐셜 잘 활용하면서 배틀 · 로그 분석 · 지시 로직 다듬기」: opt.ai = {left:'new'|'', right:…} — 'new' 쪽만 새 지시 로직 (옛 로직과 견주려고) */
  const AI = sd => {
    const v = opt.ai && opt.ai[sd];
    return v ? v === 'new' : !process.env.OLDAI;
  };
  /* 12-15 망령 「학생들끼리도 대전을 붙여서 배틀 알고리즘 학습/강화」: 두 마리 함께 고르기(chooseJoint2)가 한 턴을 저울질할 때 쓰는 값들을 손잡이로 모았다.
     opt.knobs = { left: {이름: 값}, right: {…} } 로 한쪽만 바꿔 학생 대전으로 견준다(tools/tune.js). 옛 환경 값(PROTB · SWSAFE · SWLT)은 양쪽에 그대로 먹는다.
     taken 받은 피해 · koGain 쓰러뜨린 덤 · koLoss 쓰러진 손해 · threatBase / threatCap 상대의 위협 무게 · protBlock 방어로 막은 덤 · shoutHeal 쓰러뜨려 회복 · friendlyFire 아군을 맞히는 손해 ·
     switchSafe 교대해 들어올 아이가 맞아도 되는 몫 · switchGain 맞대결이 나아지는 덤 */
  const KNOBS = {
    taken: 0.8,
    koGain: 0.6,
    koLoss: 0.5,
    threatBase: 0.6,
    threatCap: 1.6,
    protBlock: 0.25,
    shoutHeal: 0.8,
    friendlyFire: 1.2,
    switchSafe: 0.7,
    switchGain: 0.4
  };
  const KNOB_ENV = { protBlock: 'PROTB', switchSafe: 'SWSAFE', switchGain: 'SWLT' };
  const knob = (sd, name) => {
    const mine = opt.knobs && opt.knobs[sd];
    if (mine && mine[name] != null) return +mine[name];
    const env = KNOB_ENV[name] && process.env[KNOB_ENV[name]];
    return env ? +env : KNOBS[name];
  };
  /* 11-14 밤 망령 「지침도 바꿔」: 새 로직이 기본 — 옛 로직은 ai 'old' 또는 OLDAI=1 */ const sideOfTid = tid =>
    (C().trainers[tid] || {}).side || 'left';
  /* 새 로직 ①: 「기능 확장」 기술도 공격 후보 (행동으로 쓰는 것만 · 횟수 남은 것). 트레이너 기능 확장은 웹툴 extUse, 포텐셜 쪽은 그 포텐셜의 【N/시】 · 【탈진】 · 【소진】을 시뮬이 센다 */
  const PX = {};
  const extSrcEff = (tid, src) => {
    const t = C().trainers[tid] || {};
    const nm = x => String(x || '').replace(/[『』\s]/g, '');
    for (const u of t.unique || []) if (u && nm(u.name) === nm(src)) return String(u.eff || '');
    for (const m of Object.values(C().mons)) if (m.tid === tid) for (const q of FN.potSrc(m)) if (nm(q.name) === nm(src)) return String(q.eff || '');
    return '';
  };
  const extOk = (m, mv) => {
    const X = mv.ext;
    if (!X || X.kind === 'extra') return false;
    if (X.tid != null && X.i != null) return !(X.lim && X.left <= 0);
    const e = extSrcEff(m.tid, X.src || X.pot);
    const k = m.tid + '|' + (X.src || X.pot);
    const u = PX[k] || { n: 0, t: -9 };
    const T = +C().turn || 0;
    const mm = e.match(/【\s*(\d+)\s*\/\s*시\s*】/);
    if (mm && u.n >= +mm[1]) return false;
    if (/【\s*탈진\s*】/.test(e) && T - u.t <= 1) return false;
    if (/【\s*소진\s*】/.test(e) && u.t === T) return false;
    return true;
  };
  const extUsed = async (m, mv) => {
    const X = mv && mv.ext;
    if (!X) return;
    if (X.tid != null && X.i != null) return; /* 12-15 트레이너의 기능 확장 횟수(extUse)는 웹툴 공격 창 「적용」이 센다 */
    const k = m.tid + '|' + (X.src || X.pot);
    const u = PX[k] || { n: 0, t: -9 };
    PX[k] = { n: u.n + 1, t: +C().turn || 0 };
  };
  /* 12-22 망령 「모의전 진행에서 처리 이상한거 없는지 전체적으로 재검토해」: 「반동 : 행동불능」 — 상태가 남아 있는 동안은 다음 행동이 없다(공격 · 교대 · 위협 없음) */
  const resting = m => !!(m.states || {}).Recharge;
  /* 12-22 재검토: 각성체 대가 A-1 · 「타임」이 멈춘 턴의 행동 불능(웹툴 misagA1) — 교대는 되지만 기술은 못 쓴다. 웹툴 공격 창은 알려만 주고 굴려 주므로 지시에서 거른다 */
  const locked = m => !!H.get('misagA1')(C(), m);
  const idle = m => resting(m) || locked(m);
  const dmgMoves = m =>
    idle(m) ? [] : FN.numberedMoves(m).filter(mv => mv.cat !== '변화' && +mv.pow > 0 && !mv.virt && (!mv.ext || (AI(m.side) && extOk(m, mv))));
  const allMoves = m => FN.numberedMoves(m).filter(mv => !mv.virt && !mv.ext);
  /* 「반동 : 행동불능」 기술의 값에서 뺄 몫 — 다음 턴을 통째로 쉰다 */
  const restCost = mv => (/「반동\s*:\s*행동불능」/.test(String(mv.eff || '')) ? 0.25 : 0);
  /* 12-22 재검토: 「특성 : 미라」인 상대를 접촉기로 때리면 내 특성도 「미라」가 된다 — 선녀가 제가 만든 미라를 때리고 「스카이스킨」을 잃는 일이 잦았다. 특성 하나 몫을 값에서 뺀다 */
  const MUMMY_COST = 0.2;
  const mummyCost = (m, mv, foe) => (mv.contact === 'O' && FN.abNm(foe) === '미라' && FN.abNm(m) !== '미라' ? MUMMY_COST : 0);
  /* 11-14 「차지」 기술: 모으는 턴이 있어 한 턴 값은 반 (날씨로 생략 · 파워풀허브 · 이미 모았으면 그대로) */
  const CHG_RE = /「차지」/;
  const chargeSkip = (m, mv) => {
    const e = String(mv.eff || '');
    const W0 = FN.wxNow ? FN.wxNow(C()) : '';
    const sk = e.match(/「날씨\s*:\s*([^」]+)」일 때 「차지」를 생략/);
    return (
      !!(
        sk &&
        W0 &&
        sk[1]
          .split(/[,，]\s*/)
          .map(q => q.trim())
          .includes(W0)
      ) ||
      (FN.HAS && FN.HAS(m, '파워풀허브'))
    );
  };
  const charged = (m, mv) => !!(m.charge && m.charge.mv === mv.name && +m.charge.turn < (+C().turn || 0));
  /* 12-15 모의전에서 배운 것: 「이번 턴 공격을 받으면 실패」(힘껏펀치 꼴 — 기술 자동화 failHit)를 값 그대로 쳐서 탈로스가 16번 헛쳤다.
     자기보다 먼저 움직일 상대마다 「우리 편 필드 수 가운데 나를 고를」 만큼 깎는다(상대가 하나도 안 빠르면 그대로 · 바닥 0.15) */
  const hitFailOdds = (atk, mv) => {
    const au = (FN.moveAuto && FN.moveAuto(mv)) || {};
    if (!au.failHit) return 1;
    const faster = foes(atk.side).filter(f => spd(f) > spd(atk)).length;
    const mates = Math.max(1, active(atk.side).length);
    return Math.max(0.15, Math.pow(1 - 1 / mates, faster));
  };
  /* 12-15 모의전에서 배운 것: 지시 때 이미 반무적(하늘 위 · 어둠 안 …)인 대상은 기술을 내며 나온 뒤에만 맞는다 — 내가 그보다 먼저 움직이면(우선도 · 스피드, 트릭룸이면 거꾸로) 헛친다 */
  const actsBefore = (atk, mv, def) => {
    const prio = FX && FX.prioOf ? +FX.prioOf(atk, mv) || 0 : +(mv.prio || 0);
    if (prio !== 0) return prio > 0;
    const trick = +((FN.fieldOf(C()).rooms || {})['트릭룸'] || 0) > 0;
    return trick ? spd(atk) < spd(def) : spd(atk) > spd(def);
  };
  /* 12-22 망령 「파멸의 소원은 지연 공격일텐데?」: 예고 공격(미래예지 · 파멸의소원 …)은 거는 턴에 대미지가 없다 — 이번 턴 위협으로 세지 않고, 이미 예고가 걸린 상대에게는 실패 */
  const isDelayed = mv => !!(FX && FX.FUTURE && FX.stEn && FX.FUTURE.includes(FX.stEn(mv.name)));
  /* 12-22 망령 「파멸의 소원은 지연 공격일텐데?」: 걸린 예고가 이번 턴 끝에 떨어질 때의 대미지 어림(웹툴 futureFire 와 같은 셈) — 교대하면 사라지므로 수읽기가 교대와 견준다 */
  const delayedDue = m => {
    const r = m.futRsv;
    if (!r || +(m.states || {})[r.st] !== 1) return 0;
    const defKey = r.akey === 'attack' ? 'defense' : 'specialdefense';
    const def = Math.max(1, B.statValue(m, defKey).value);
    const lvK = Math.floor(((+r.lv || 50) * 2) / 5) + 2;
    const base = Math.floor(Math.floor((lvK * (+r.pw || 0) * (+r.A || 1)) / 50) / def) + 2;
    const eff = r.typeEn ? B.effectiveness([r.typeEn], m, { atkTypes: r.atkTypes || [] }) : { value: 1, stab: false };
    return B.hpDamage(m, Math.floor(base * 0.92), eff.value, { stab: eff.stab }).final;
  };
  /* 12-22 배리어(웹툴 raidFloor): 이번 턴 이 아래로는 못 깎는다. 배리어 바로 위라도 깨는 것 자체가 진도라 한 구간의 절반은 쳐 준다 · 이미 깨진 턴이면 0 */
  const raidFloorOf = def => (FN.raidFloor ? +FN.raidFloor(def) || 0 : 0);
  const raidRoom = def => {
    const floorHp = raidFloorOf(def);
    if (!(floorHp > 0)) return Infinity;
    if (def.raid.brk) return 0;
    return Math.max(def.hp.cur - floorHp, def.hp.max / +def.raid.segments / 2);
  };
  /* 12-22 『주인의 칙령』이 아직 남은 상대 — 필중기가 아닌 첫 공격은 헛친다 */
  const edictUp = def => !!((def.flags || {}).dodgeOnce && !(def.flags || {}).dodgeUsed);
  const edictStops = (atk, mv, def) => def.side !== atk.side && edictUp(def) && !isSure(mv);
  const goesFirst = (x, y) => {
    const prio = a => (FX && FX.prioOf ? +FX.prioOf(a.m, a.mv) || 0 : +(a.mv.prio || 0));
    if (prio(x) !== prio(y)) return prio(x) > prio(y);
    const trick = +((FN.fieldOf(C()).rooms || {})['트릭룸'] || 0) > 0;
    return trick ? spd(x.m) < spd(y.m) : spd(x.m) > spd(y.m);
  };
  /* 이번 턴 아군의 다른 공격이 먼저 닿아 『주인의 칙령』을 벗겨 주지 않으면 헛친다 — 지령 · 강화 포텐셜을 여기에 쓰지 않게 */
  const edictEats = (a, acts) =>
    !!a.tg &&
    edictStops(a.m, a.mv, a.tg) &&
    !acts.some(
      o => o !== a && o.mv && o.mv.cat !== '변화' && o.m.side === a.m.side && (o.tg === a.tg || SPREAD.test(o.mv.range || '')) && goesFirst(o, a)
    );
  /* 한 번만 보는 값: 칙령이 남았으면 반만(둘 중 하나는 헛친다) · 배리어 너머는 뺀다. 짝 수읽기(chooseJoint2)는 rawExpect 로 받아 한 턴을 돌리며 둘을 직접 따진다 */
  const expect = (atk, mv, def, multi) => {
    const v = rawExpect(atk, mv, def, multi) * (edictStops(atk, mv, def) ? 0.5 : 1);
    return isDelayed(mv) ? v : Math.min(v, raidRoom(def));
  };
  const rawExpect = (atk, mv, def, multi) => {
    if (FG.semiBlocked(H, atk, def, mv) && actsBefore(atk, mv, def)) return 0;
    if (isDelayed(mv) && def.futRsv) return 0;
    let v = 0;
    try {
      v = FG.estimate(H, W, atk, def, mv, { multi });
    } catch (e) {
      return 0;
    }
    {
      /* 11-15 연속 제한 — 바로 전 턴에 같은 기술이면 성공 확률만큼 */ const cm = String(mv.eff || '').match(
        /「연속\s*제한\s*:\s*(실패\s*확률\s*증가|확정\s*실패)」/
      );
      if (cm && atk.lastMove && atk.lastMove.name === mv.name && +atk.lastMove.turn === (+C().turn || 0) - 1) {
        const k = Math.max(1, +(atk.consec && atk.consec.name === mv.name ? atk.consec.n : 1));
        v *= /확정/.test(cm[1]) ? 0 : Math.pow(1 / 3, k);
      }
    }
    if (CHG_RE.test(String(mv.eff || '')) && !charged(atk, mv) && !chargeSkip(atk, mv)) v *= 0.5;
    return v * hitFailOdds(atk, mv);
  };
  const reach = (atk, mv, def) => {
    const fx = fixTg(atk, mv, [def]);
    return !fx || fx.includes(def);
  };
  const bestVs = (atk, def) => {
    let best = null,
      bv = 0;
    for (const mv of dmgMoves(atk)) {
      if (!reach(atk, mv, def)) continue;
      const v = expect(atk, mv, def);
      if (v > bv) {
        bv = v;
        best = mv;
      }
    }
    return { mv: best, v: bv };
  };
  /* 2-1 정보 차단: 상대 기술은 이 배틀에서 본 것 · C 는 본 것(없으면 자속기 짐작) · B 이상은 본 것 + 자속기 짐작 */
  const knownMoves = (pol, f) => {
    const all = dmgMoves(f);
    const s = seen.get(f.id);
    const sn = s ? all.filter(x => s.has(x.name)) : [];
    const stab = all.filter(x => (FN.tysOf(f) || []).includes(x.typeEn));
    if (pol === 'C') return sn.length ? sn : stab;
    return Array.from(new Set(sn.concat(stab)));
  };
  const threatVs = (pol, f, m) => {
    let best = null,
      bv = 0;
    for (const mv of knownMoves(pol, f)) {
      if (!reach(f, mv, m) || isDelayed(mv)) continue;
      const v = expect(f, mv, m);
      if (v > bv) {
        bv = v;
        best = mv;
      }
    }
    return { mv: best, v: bv, f };
  };
  const topThreat = (pol, m) =>
    foes(m.side)
      .map(f => threatVs(pol, f, m))
      .sort((a, c) => c.v - a.v)[0] || { mv: null, v: 0 };
  const matchup = (m, f) => bestVs(m, f).v / Math.max(1, f.hp.cur) - threatVs(polOf(m), f, m).v / Math.max(1, m.hp.cur);
  const dangerOf = m => foes(m.side).reduce((s, f) => s + threatVs(polOf(m), f, m).v, 0);
  const front = (m, fs) => fs.find(f => f.entry === m.entry) || fs[0];
  /* 11-15 망령 「정면기 제약은 계산되고 있어?」: 범위 「정면」 · 「대각」 기술은 웹툴 defaultTargets 가 정한 그 자리 상대만 (전엔 아무 상대나 골랐음) */
  const FIXR = /^(정면|대각)$/;
  const fixTg = (m, mv, opp) => {
    if (!FIXR.test(String(mv.range || ''))) return null;
    let sl = [];
    try {
      sl = FN.defaultTargets(C(), m.id, String(mv._i)) || [];
    } catch (e) {}
    const L = sl
      .map(x => {
        const [sd, ar] = String(x).split('_');
        return opp.find(f => f.side === sd && f.entry === ar);
      })
      .filter(Boolean);
    return L;
  };
  const isOld = m => {
    {
      const x = (((C().cmds || {})[m.tid] || {}).mons || {})[m.id];
      if (x && x.move === 'switch') return true;
    }
    /* 11-15 14:16 망령: 교대하는 포켓몬에게는 4식 · 6령 X */ /* 11-15 망령 「올드 타입에게 4식 6령 못 넣는 건 적용 중이지?」: 웹툴 noOrdWhy 그대로 — 분류 칸 『올드 타입』(시트 체크 noOrd 가 먼저 · 메가 폼이면 풀림) · 난동 · 반무적 · 반동. 전엔 포텐셜 글에 「올드 타입」 글자만 있어도(리전 폼 · 프렌들리 몬스터 …) 막았다 */ try {
      return !!FN.noOrdWhy((C().mons || {})[m.id] || m);
    } catch (e) {
      return /올드\s*타입/.test(JSON.stringify(m.pots || []));
    }
  };
  const isSure = mv => !!mv && (!+mv.acc || /필중/.test(String(mv.eff || '')));
  const mastery = tid => {
    const p = POLS[tid];
    return p === 'B' || p === 'A';
  };
  const spd = m => {
    try {
      return B.statValue(m, 'speed').value * (FN.spMulOf(m, FN.fieldOf(C())).v || 1);
    } catch (e) {
      return +m.stats[5] || 0;
    }
  };
  /* ---- 선발 · 교대 고르기 ---- */
  /* 11-15 망령 「카렌 전위 A-1 — 바위 아군이 없으면 다음 턴 행동 불능인데 짝을 고를 때 안 본다」: 각성 (대가) A-1 의 지정 타입(트레이너 misag.type) 을 선발 · 내밀기 점수에 — 그 타입 짝이 있으면 +1.5 · 없으면 −1.5, 짝 잃은 A-1 아이 옆에 그 타입이면 +1.5 */
  const a1Type = m => {
    const t = C().trainers[m.tid];
    const M = t && t.misag;
    if (!M || m.awaken !== 'free' || !M.type || t.two || !(M.items || []).some(x => x.key === 'A-1')) return '';
    return String(M.type);
  };
  const hasTyKo = (x, ko) => {
    const en = W.OM_STATS && W.OM_STATS.typeEn ? W.OM_STATS.typeEn(ko) : ko;
    return (x.types || []).includes(en) || (x.typesKo || []).includes(ko);
  };
  const a1Score = (m, mates, later) => {
    let v = 0;
    const ta = a1Type(m);
    if (ta) {
      if (mates.some(p => hasTyKo(p, ta))) v += 1.5;
      else if (later && later.some(p => hasTyKo(p, ta))) v += 0.5;
      else v -= 1.5;
    }
    for (const p of mates) {
      const tp = a1Type(p);
      if (tp && !mates.some(q => q !== p && hasTyKo(q, tp)) && hasTyKo(m, tp)) v += 1.5;
    }
    return v;
  };
  /* 11-15 09시 망령 「순풍 · 벽 · 날씨 · 트릭룸은 기초 택틱」: 판을 까는 아이는 판이 이득일 때 먼저 낸다 — 트릭룸(우리 편이 느림) · 순풍(순풍으로 앞지르게 될 아이가 많음) · 벽 · 날씨 기술 · 등장 날씨 특성. 깔린 판이 이미 있으면 덤 없음 */
  const setupBonus = (m, sd) => {
    const f = FN.fieldOf(C());
    const mine = Object.values(C().mons).filter(x => x.side === sd && x.hp.cur > 0);
    const th = Object.values(C().mons).filter(x => x.side !== sd && x.hp.cur > 0);
    if (!th.length) return 0;
    const sp = x => +x.stats[5] || 0;
    const fAvg = th.reduce((a, x) => a + sp(x), 0) / th.length,
      mAvg = mine.reduce((a, x) => a + sp(x), 0) / Math.max(1, mine.length);
    const fMax = Math.max(...th.map(sp));
    const mv = n => FN.MVS(m).some(q => q && q.name === n);
    let v = 0;
    if (mv('트릭룸') && !(+((f.rooms || {})['트릭룸'] || 0) > 0)) {
      const slow = mine.filter(x => sp(x) < fAvg).length;
      if (mAvg < fAvg * 0.9 && slow >= 3) v += 0.4 + 0.15 * slow;
    }
    if (mv('순풍') && !(+((f.objects || {})[sd] || {})['순풍'] > 0)) {
      const flip = mine.filter(x => sp(x) < fMax && sp(x) * 2 > fMax).length;
      v += 0.15 * flip;
    }
    if ((mv('리플렉터') || mv('빛의장막') || mv('오로라베일')) && mine.length >= 3) v += 0.3;
    const WX = { 쾌청: '맑음', 비바라기: '비', 모래바람: '모래바람', 설경: '눈', 싸라기눈: '싸라기눈' };
    /* 등장하면 날씨를 까는 특성(눈퍼뜨리기 · 가뭄 · 잔비 · 모래날림) — 덕을 볼 우리 편(그 날씨에 세지는 자속 기술 · 눈의 얼음 · 모래의 바위)만큼 */
    {
      const AW = { 눈퍼뜨리기: '눈', 가뭄: '맑음', 잔비: '비', 모래날림: '모래바람' }[String(m.ability || '').trim()];
      const cw0 = String((f.weather || {}).type || '');
      if (AW && cw0 !== AW) {
        const n = mine.filter(
          x =>
            x !== m &&
            (FN.MVS(x).some(q => q && q.cat !== '변화' && ((FN.WEATHER_MUL || {})[AW] || {})[q.typeEn] > 1 && FN.tysOf(x).includes(q.typeEn)) ||
              (AW === '눈' && FN.tysOf(x).includes('Ice')) ||
              (AW === '모래바람' && FN.tysOf(x).includes('Rock')))
        ).length;
        v += 0.1 * n;
        if (AW === '눈' && FN.MVS(m).some(q => q && q.name === '오로라베일')) v += 0.3;
      }
    }
    const WM = FN.WEATHER_MUL || {};
    const cw = String((f.weather || {}).type || '');
    for (const [k, w] of Object.entries(WX))
      if (mv(k) && cw !== w) {
        const n = mine.filter(x =>
          FN.MVS(x).some(q => q && q.cat !== '변화' && (WM[w] || {})[q.typeEn] > 1 && FN.tysOf(x).includes(q.typeEn))
        ).length;
        v += 0.12 * n;
      }
    return Math.min(1.5, v);
  };
  const pickIn = (sd, n, tidPref) => {
    const L = bench(sd);
    const fs = foes(sd);
    const byT = {};
    for (const m of L) (byT[m.tid] = byT[m.tid] || []).push(m);
    const out = [];
    const tids = Object.keys(byT);
    if (tidPref && byT[tidPref]) tids.sort((x, y) => (y === tidPref) - (x === tidPref));
    let k = 0;
    while (out.length < n && tids.some(t => byT[t].length)) {
      const t = tids[k % tids.length];
      k++;
      const arr = byT[t];
      if (!arr.length) continue;
      const pol = POLS[t];
      let pick;
      const aiP = AI(sd) && pol !== 'wild' && !process.env.NOPICK;
      if (!aiP && (pol === 'D' || pol === 'C' || pol === 'wild' || !fs.length)) pick = arr[0];
      else {
        const mates = [...active(sd), ...out];
        const more = n - out.length >= 2 && !mates.length;
        pick = arr
          .map((m, i) => ({
            m,
            i,
            s:
              (fs.length ? fs.reduce((a, f) => a + matchup(m, f), 0) : 0) +
              (aiP ? a1Score(m, mates, more ? arr.filter(x => x !== m) : null) + (process.env.NOSETUP ? 0 : setupBonus(m, sd)) : 0)
          }))
          .sort((a, c) => c.s - a.s || a.i - c.i)[0].m;
      }
      arr.splice(arr.indexOf(pick), 1);
      out.push(pick);
    }
    return out;
  };
  /* 12-22 모의전에서 찾음: 「임의 교대 할 수 있다」 포텐셜(『질풍을 타고 나는 뱀신』 · 『계약 윤회』 …)이 글만 남고 안 일어났다 —
     벤치에 맞대결이 확실히 나은 아이가 있을 때만 바꾼다. 「『X』를 가진 아군과」 가 적혔으면 그 아이들만. 야생은 하지 않는다 */
  const FREE_SWITCH_GAIN = 0.3;
  let freeSwitchAim = '';
  const freeSwitchTo = (m, name) => {
    if (isWildT(m.tid)) return null;
    const src = FN.potSrc(m).find(p => p && p.name === name);
    const need = (String((src && src.eff) || '').match(/『\s*([^』]+?)\s*』\s*[을를]\s*가진\s*아군과/) || [])[1];
    const score = x => foes(m.side).reduce((sum, f) => sum + matchup(x, f), 0);
    const best = bench(m.side)
      .filter(x => x.tid === m.tid && (!need || FN.potSrc(x).some(p => p && p.name === need)))
      .map(x => ({ x, s: score(x) }))
      .sort((a, c) => c.s - a.s)[0];
    return best && best.s > score(m) + FREE_SWITCH_GAIN ? best.x : null;
  };
  H.freeSwitchOk = (m, name) => {
    const to = freeSwitchTo(m, name);
    freeSwitchAim = to ? to.id : '';
    return !!to;
  };
  /* 12-15 자기 교대(유턴 · 배턴터치 …)로 들어올 포켓몬: 웹툴 공격 창 「적용」이 묻는 것에 지시 로직(pickIn)이 답한다 — 같은 트레이너 것부터 */
  H.switchPick = (list, self) => {
    const aimed = freeSwitchAim && list.find(x => x.id === freeSwitchAim);
    freeSwitchAim = '';
    if (aimed) return aimed;
    const own = pickIn(self.side, 1, self.tid).filter(x => x.tid === self.tid)[0] || pickIn(self.side, 1)[0];
    return (own && list.find(x => x.id === own.id)) || null;
  };
  /* 12-22 특성 『멀티태스킹』(히에다노 아큐)이 「기술머신의 기술」을 물을 때: 지금 상대에게 기대 대미지가 가장 큰 것 — 전에는 고르다 멈춰 추가 행동이 통째로 빠졌다 */
  H.movePick = (list, self) => {
    const known = FN.MVS(self);
    const worth = name => {
      const mv = known.find(x => x && x.name === name);
      if (!mv || mv.cat === '변화' || !(+mv.pow > 0)) return 0;
      return Math.max(0, ...foes(self.side).map(f => expect(self, mv, f) / Math.max(1, f.hp.cur)));
    };
    return list.slice().sort((x, y) => worth(y.name) - worth(x.name))[0];
  };
  /* ---- 행동 고르기 (2-9 · 2-11) ---- */
  const statusPlan = (sd, m, pol, fs, best, J) =>
    FG.statusPick(H, W, {
      J,
      ai: AI(sd),
      bench: bench(sd),
      matchup,
      m,
      pol,
      fs,
      best,
      allies: active(sd).filter(x => x !== m),
      threatVs,
      topThreat,
      dangerOf,
      turn: C().turn,
      expect,
      spd,
      isOld
    });
  /* 12-07 「시뮬레이터 업데이트」: 잠든 포켓몬이 「잠꼬대」를 가졌으면 그것을 낸다 (웹툴 sleepTalkAfter 가 다른 기술 하나를 무작위로 골라 잠든 채 내보낸다 — 이번에 시뮬에 이어짐).
     앙코르 · 난동 · 차지 중이면 그대로 둔다 */
  const sleepTalkPick = m => {
    const st = m.states || {};
    if (!st.Sleep || st.Thrash || st.Encore || m.charge) return null;
    const mv = allMoves(m).find(x => String(x.name || '').replace(/\s/g, '') === '잠꼬대');
    return mv ? { mv, tg: m, v: 0 } : null;
  };
  const choose = (sd, m, plan) => {
    const pol = polOf(m);
    const fs = foes(sd);
    if (!fs.length) return null;
    const dm = dmgMoves(m);
    const st = m.states || {};
    /* 11-14 모은 다음 턴: 그 기술 · 대상으로 */
    if (m.charge && +m.charge.turn < (+C().turn || 0)) {
      const mv = allMoves(m).find(x => x.name === m.charge.mv);
      if (mv) {
        const tg =
          m.charge.tg && C().mons[m.charge.tg] && alive(C().mons[m.charge.tg]) && C().mons[m.charge.tg].entry ? C().mons[m.charge.tg] : fs[0];
        return { mv, tg, v: 0 };
      }
    }
    /* 앙코르 · 난동: 그 기술만 */
    if (st.Thrash || st.Encore) {
      const last = m.lastMove ? allMoves(m).find(x => x.name === m.lastMove.name) : null;
      if (last) return { mv: last, tg: fs[Math.floor(rng() * fs.length)], v: 0 };
    }
    const taunt = !!st.Taunt;
    if (pol === 'wild' || pol === 'D') {
      const tg = front(m, fs);
      let best = null,
        bv = -1;
      /* 12-22 망령 「처리 이상한거 없는지 전체적으로 재검토해」: 야생이 이미 예고가 걸린 상대에게 『파멸의소원』을 되풀이해 턴을 버렸다 — 반드시 실패하는 예고는 후보에서 뺀다 */
      for (const mv of dm) {
        if (isDelayed(mv) && tg && tg.futRsv) continue;
        const e = B.effectiveness([mv.typeEn], tg, { atkTypes: m.types }).value;
        const bucket = e >= 2 ? 2 : e === 0 ? 0 : e < 1 ? 0.5 : 1;
        const v = +mv.pow * bucket * (/전체|자신 이외/.test(mv.range || '') ? 0.75 : 1);
        if (v > bv) {
          bv = v;
          best = mv;
        }
      }
      if (!best || bv <= 0) best = dm[0] || allMoves(m).find(x => !taunt || x.cat !== '변화') || null;
      return best ? { mv: best, tg, v: 0 } : null;
    }
    let cands = [];
    const allies = active(sd).filter(x => x !== m);
    for (const tg of fs)
      for (const mv of dm) {
        const multi = /전체|자신 이외|상대 2체/.test(mv.range || '');
        let v = expect(m, mv, tg, multi);
        if (mv.range === '자신 이외') v -= allies.reduce((a, x) => a + expect(m, mv, x, true), 0) * 1.5;
        cands.push({ mv, tg, v });
      }
    const left = tg => tg.hp.cur - (plan.get(tg.id) || 0);
    const done = tg => left(tg) <= 0;
    const keep = c => {
      if (c && c.mv && c.mv.cat !== '변화' && !/전체|자신 이외|상대 2체/.test(c.mv.range || '')) plan.set(c.tg.id, (plan.get(c.tg.id) || 0) + c.v);
      return c;
    };
    let pick = null;
    if (pol === 'C') {
      const ord = fs.slice().sort((a, c) => a.hp.cur / a.hp.max - c.hp.cur / c.hp.max);
      const low = ord.find(t => !done(t)) || ord[0];
      pick = cands.filter(x => x.tg === low).sort((a, c) => c.v - a.v)[0] || cands.sort((a, c) => c.v - a.v)[0] || null;
    } else {
      const kos = cands.filter(x => !done(x.tg) && x.v >= left(x.tg)).sort((a, c) => threatVs(pol, c.tg, m).v - threatVs(pol, a.tg, m).v);
      if (kos.length) return keep(kos[0]);
      const pool = cands.filter(x => !done(x.tg));
      const P0 = pool.length ? pool : cands;
      pick = P0.slice().sort((a, c) => c.v / Math.max(1, left(c.tg)) - a.v / Math.max(1, left(a.tg)))[0] || null;
      const Tt = T(m.tid);
      if (pol === 'A' && Tt._focus && C().mons[Tt._focus] && alive(C().mons[Tt._focus])) {
        const fo = C().mons[Tt._focus];
        const c2 = P0.filter(x => x.tg.id === fo.id).sort((a, c) => c.v - a.v)[0];
        if (c2 && pick && c2.v >= pick.v * 0.6) pick = c2;
      }
      if (pol === 'A' && pick) Tt._focus = pick.tg.id;
    }
    /* 변화기 (C 이상): 공격보다 나을 때 */
    if (!taunt) {
      const sp = statusPlan(sd, m, pol, fs, pick);
      if (sp && (!pick || sp.score > pick.v / Math.max(1, left(pick.tg)))) return { mv: sp.mv, tg: sp.tg, v: 0, status: sp.why };
    }
    if (!pick) {
      const any = allMoves(m).find(x => !taunt || x.cat !== '변화');
      return any ? { mv: any, tg: fs[0], v: 0 } : null;
    }
    return keep(pick);
  };
  /* 새 로직 ④: 두 마리 공격을 함께 고른다 (11-14) — 상대마다 「얼마나 위협적인가」 × 깎는 비율(쓰러뜨리면 덤), 같은 편을 맞히는 전체기는 뺀다.
    한 마리를 확실히 쓰러뜨리는 쪽(상대 공격 수가 줄어든다)이 두 마리를 반씩 깎는 것보다 낫게 */
  const SPREAD = /전체|자신 이외|상대 2체/;
  const EDICT_SURVIVE = 0.3; /* 12-22 칙령 턴에 「우리 둘 다 움직인다」로 보는 몫 */
  const BARRIER_GAIN = 1.5; /* 12-22 배리어를 깨는 값 (수읽기 점수 — 한 마리 HP 몫 1 = 1) */
  /* 11-15 망령 「포켓몬 할 줄 몰라? 상성으로 교대해서 받거나 · 방어로 막거나 · 4식 6령으로 흘리고, 거기서부터 상대의 대응을 읽는 수읽기」:
    두 수 읽기(chooseJoint2) — ① 상대 쪽 후보(공격 · 방어 · 안전한 교대)를 「우리가 평범하게 칠 때」 기준으로 저울질해 상대가 둘 만한 수 몇 개를 뽑고(상대가 아는 것 = 우리가 공개한 기술만)
    ② 우리 후보(공격 · 방어 · 안전한 교대) 마다 그 상대 수들에 대해 한 턴을 돌려 가중 평균이 가장 큰 것을 고른다. C 는 상대 수 1개(지금 그대로 · 읽기 없음) · B 3개 · A · AA 4개. 교대는 그 자리로 오는 공격을 들어온 아이가 받는다 · 상대가 교대하면 우리 공격은 들어온 아이에게. */
  function chooseJoint2(sd) {
    const me = active(sd).filter(m => {
      const st = m.states || {};
      return !(st.Thrash || st.Encore) && !(m.charge && +m.charge.turn < (+C().turn || 0));
    });
    const fs = foes(sd).filter(f => {
      return !(f.charge && +f.charge.turn < (+C().turn || 0));
    });
    if (me.length !== 2 || !fs.length)
      return null; /* 11-26: 짝 수읽기는 우리 필드가 딱 2체일 때만 — 3체 이상(트레이너 둘 이상이 같은 편)이면 한 마리씩 고르는 길로 (전엔 셋째부터 수가 없어 'sw' 오류로 멈췄다) */
    const T0 = +C().turn || 0;
    const pol0 = polOf(me[0]);
    const P0 = pol0 === 'D' ? 'C' : pol0;
    const EX = new Map();
    const ex = (a, mv, d, multi) => {
      const k = a.id + '|' + (mv._i != null ? mv._i : mv.name) + '|' + d.id + '|' + (multi ? 1 : 0);
      if (!EX.has(k)) EX.set(k, rawExpect(a, mv, d, multi));
      return EX.get(k);
    };
    const ms = (x, opp) => opp.reduce((a, f) => a + (bestVs(x, f).v / Math.max(1, f.hp.cur) - threatVs(P0, f, x).v / Math.max(1, x.hp.cur)), 0);
    const moves = (m, mine) => (mine ? dmgMoves(m) : knownMoves(P0, m));
    const dueOf = new Map([...me, ...fs].map(x => [x.id, delayedDue(x)]));
    const due = x => dueOf.get(x.id) || 0;
    /* 후보: 공격(상위 6) · 방어 · 안전한 교대(상위 2) */
    const cands = (m, mine, opp, side) => {
      const stay = { rest: 1, tg: m, d: {}, pen: 0 };
      if (resting(m)) return [stay];
      const stuck = locked(m);
      const L = [];
      const st = m.states || {};
      for (const mv of moves(m, mine)) {
        if (st.Taunt && mv.cat === '변화') continue;
        {
          const fx = fixTg(m, mv, opp);
          if (fx) {
            for (const f of fx) L.push({ mv, tg: f, d: { [f.id]: ex(m, mv, f, false) }, pen: restCost(mv) + mummyCost(m, mv, f) });
            continue;
          }
        }
        if (SPREAD.test(mv.range || '')) {
          const d = {};
          for (const f of opp) d[f.id] = ex(m, mv, f, true);
          let pen = restCost(mv);
          if (mv.range === '자신 이외') for (const x of active(side)) if (x !== m) pen += ex(m, mv, x, true) / Math.max(1, x.hp.cur);
          L.push({ mv, d, pen });
        } else for (const f of opp) L.push({ mv, tg: f, d: { [f.id]: ex(m, mv, f, false) }, pen: restCost(mv) + mummyCost(m, mv, f) });
      }
      const L2 = L.sort((a, c) => Object.values(c.d).reduce((x, y) => x + y, 0) - Object.values(a.d).reduce((x, y) => x + y, 0)).slice(0, 6);
      if (stuck) L2.push(stay);
      if (!stuck && !process.env.NOPROT && !st.Taunt && m.protectLast !== T0 - 1) {
        const pm = FN.numberedMoves(m).find(mv => FN.protMove(mv) && !mv.virt);
        if (pm && (mine || (seen.get(m.id) || new Set()).has(pm.name) || P0 !== 'C')) L2.push({ mv: pm, tg: m, d: {}, pen: 0, prot: 1 });
      }
      const dodges = due(m) >= m.hp.cur * 0.3;
      if (!ENVS('NOJSW', side) && !(st.Bind || st.MeanLook || st.Block || m.charge) && (dodges || stuck || !(T0 > 1 && +m.inT >= T0 - 1))) {
        const m0 = ms(m, opp);
        const mates = active(side).filter(y => y !== m);
        bench(side)
          .filter(x => x.tid === m.tid)
          .map(x => ({ x, s: ms(x, opp) }))
          .sort((a, c) => c.s - a.s)
          .slice(0, 3)
          .forEach(o => {
            const worst = opp.reduce((acc, f) => {
              const t = threatVs(P0, f, m);
              return acc + (t.mv ? ex(f, t.mv, o.x, false) : 0);
            }, 0);
            if ((o.s > m0 || dodges) && worst < o.x.hp.cur * knob(sd, 'switchSafe'))
              L2.push({ sw: o.x, tg: m, d: {}, pen: 0, lt: knob(sd, 'switchGain') * (o.s - m0) + 0.15 * a1Score(o.x, mates, null) });
          });
      }
      return L2;
    };
    const twOf = (att, def) => {
      const t = {};
      for (const f of def) {
        let w = 0;
        for (const m of att) {
          const th = threatVs(P0, f, m);
          w = Math.max(w, th.v / Math.max(1, m.hp.cur));
        }
        t[f.id] = knob(sd, 'threatBase') + Math.min(knob(sd, 'threatCap'), w);
      }
      return t;
    };
    const PB0 = (() => {
      const F0 = FN.fieldOf(C());
      const twF = +(((F0.objects || {})[fs[0].side] || {})['순풍'] || 0);
      const trR = +((F0.rooms || {})['트릭룸'] || 0);
      const avg = L => L.reduce((a, x) => a + (+x.stats[5] || 0), 0) / Math.max(1, L.length);
      return knob(sd, 'protBlock') + (twF > 0 || (trR > 0 && avg(fs) < avg(me)) ? 0.3 : 0);
    })();
    /* 한 턴 돌리기 — A 쪽에서 본 값 (pa · pb = 포켓몬 id → 후보) */
    /* 11-15 망령 「아니스는 킬링 에이스로 쓰러뜨려서 회복하거나 살아나가는 움직임」: 【함성】 회복 포텐셜이 있는 아이가 쓰러뜨리면 그만큼 덤 (『폭식의 대죄』 1/4 → 1/2) */
    const SH = new Map();
    const shoutHeal = x => {
      if (SH.has(x.id)) return SH.get(x.id);
      let h = 0;
      const ps = [...(x.pots || []), ...(x.excl ? [x.excl] : []), ...(x.exclX || [])];
      for (const p of ps) {
        const m = String((p && p.eff) || '')
          .replace(/<br\s*\/?>/g, '\n')
          .match(/【함성[^】]*】[^\n]*?「HP」를\s*(\d+)\/(\d+)만큼\s*회복/);
        if (m) h = Math.max(h, +m[1] / +m[2]);
      }
      if (h && ps.some(p => /회복량을\s*강화\s*\(\s*1\/4\s*→\s*1\/2\s*\)/.test(String((p && p.eff) || '')))) h = 0.5;
      SH.set(x.id, h);
      return h;
    };
    const evalP = (A, B, pa, pb, twB, foeMiss) => {
      const hp = {};
      const all = [...A, ...B];
      for (const x of all) hp[x.id] = x.hp.cur;
      const swOf = id => {
        const p = pa[id] || pb[id];
        return p && p.sw ? p.sw : null;
      };
      for (const x of all) {
        const y = swOf(x.id);
        if (y) hp[y.id] = y.hp.cur;
      }
      const isA = new Set(A.map(x => x.id));
      const sp = x => spd(x);
      /* 11-15: 순서 = 우선도(교대 먼저) → 스피드 (트릭룸이면 느린 쪽 먼저) — 전엔 스피드만 봐서 트릭룸 · 우선도 기술이 읽기에 안 들어갔다 */ const TRn =
        +((FN.fieldOf(C()).rooms || {})['트릭룸'] || 0) > 0;
      const prA = x => {
        const p = pa[x.id] || pb[x.id];
        if (!p) return 0;
        if (p.sw) return 7;
        if (p.prot) return 4;
        try {
          return p.mv ? (FX.prioOf ? FX.prioOf(x, p.mv) : +(p.mv.prio || 0)) : 0;
        } catch (e) {
          return +((p.mv || {}).prio || 0);
        }
      };
      const actors = all.slice().sort((x, y) => prA(y) - prA(x) || (TRn ? sp(x) - sp(y) : sp(y) - sp(x)));
      const dodging = new Set(all.filter(edictUp).map(x => x.id)); /* 12-22 『주인의 칙령』: 첫 공격이 벗긴다 */
      let v = 0;
      for (const x of actors) {
        if (hp[x.id] <= 0) continue;
        const p = isA.has(x.id) ? pa[x.id] : pb[x.id];
        if (!p || p.sw || p.prot || (foeMiss && !isA.has(x.id))) continue;
        for (const tid of Object.keys(p.d)) {
          const T = all.find(z => z.id === tid);
          if (!T) continue;
          const tp = isA.has(tid) ? pa[tid] : pb[tid];
          let R = T,
            dv = p.d[tid];
          if (tp && tp.sw) {
            R = tp.sw;
            dv = ex(x, p.mv, R, Object.keys(p.d).length > 1);
          }
          if (hp[R.id] <= 0 || dv <= 0) continue;
          if (tp && tp.prot && R === T) {
            if (!isA.has(x.id)) v += PB0;
            continue;
          }
          if (dodging.has(R.id) && edictStops(x, p.mv, R)) {
            dodging.delete(R.id);
            continue;
          }
          const b0 = hp[R.id];
          const floorHp = R === T ? raidFloorOf(R) : 0;
          hp[R.id] = Math.max(floorHp, b0 - dv);
          const fr = (b0 - hp[R.id]) / Math.max(1, R.hp.cur);
          if (isA.has(x.id)) {
            v += (twB[R.id] || twB[tid] || 1) * fr;
            if (floorHp > 0 && b0 > floorHp && hp[R.id] === floorHp) v += BARRIER_GAIN;
            if (b0 > 0 && hp[R.id] <= 0) {
              const h = shoutHeal(x);
              if (h) {
                const gain = Math.min(h * x.hp.max, x.hp.max - hp[x.id]);
                hp[x.id] += gain;
                v += (knob(sd, 'shoutHeal') * gain) / Math.max(1, x.hp.max);
              }
            }
          } else v -= knob(sd, 'taken') * fr;
        }
      }
      for (const x of all) {
        if (!due(x) || hp[x.id] <= 0 || swOf(x.id)) continue;
        const b0 = hp[x.id];
        hp[x.id] = Math.max(0, b0 - due(x));
        if (isA.has(x.id)) v -= (knob(sd, 'taken') * (b0 - hp[x.id])) / Math.max(1, x.hp.cur);
      }
      for (const f of B) {
        const y = pb[f.id] && pb[f.id].sw;
        const R = y || f;
        if (hp[R.id] <= 0) v += knob(sd, 'koGain') * (twB[f.id] || 1);
      }
      for (const m of A) {
        const p = pa[m.id];
        if (p && p.sw) {
          if (hp[p.sw.id] <= 0) v -= knob(sd, 'koLoss');
          v += p.lt || 0;
        } else if (hp[m.id] <= 0) v -= knob(sd, 'koLoss');
        if (p) v -= knob(sd, 'friendlyFire') * (p.pen || 0);
      }
      return v;
    };
    const plansOf = (L1, L2, mons) => {
      const out = [];
      for (const a of L1)
        for (const c of L2) {
          if (a.prot && c.prot) continue;
          if (a.sw && c.sw && a.sw === c.sw) continue;
          out.push({ [mons[0].id]: a, [mons[1].id]: c });
        }
      return out;
    };
    const CA = me.map(m => cands(m, true, fs, sd));
    if (CA.some(L => !L.length)) return null;
    const twF = twOf(me, fs);
    /* 상대 수 */ const fsd = fs[0].side;
    const CB = fs.map(f => cands(f, false, me, fsd));
    let foeP = [];
    const defB = {};
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i];
      let bt = null,
        br = -1;
      for (const m of me) {
        const t = threatVs(P0, f, m);
        const r = t.v / Math.max(1, m.hp.cur);
        if (r > br) {
          br = r;
          bt = { m, t };
        }
      }
      const c0 =
        CB[i]
          .filter(c => !c.prot && !c.sw && (c.tg === bt.m || (c.d && c.d[bt.m.id] > 0)))
          .sort((a, c) => (c.d[bt.m.id] || 0) - (a.d[bt.m.id] || 0))[0] || CB[i][0];
      if (c0) defB[f.id] = c0;
    }
    const K = ENVS('NOREAD', sd)
      ? 1
      : P0 === 'C'
        ? +process.env.CREAD || 1
        : P0 === 'B'
          ? 3
          : 4; /* 11-15 02:43 C 2수 → 04:50 망령 「지시 C 를 조금 더 단순하게」 · 수읽기 줄이기: C 는 상대가 가장 셀 법한 한 수만 가정(저울질 없음 · 교대 · 짝은 그대로). CREAD=2 면 옛 C */
    if (K === 1 || fs.length < 2) foeP = [{ p: defB, w: 1 }];
    else {
      const defA = {};
      me.forEach((m, i) => {
        defA[m.id] =
          CA[i]
            .filter(c => !c.prot && !c.sw)
            .sort(
              (a, c) =>
                Math.max(0, ...Object.entries(c.d).map(([k, v]) => v / Math.max(1, (fs.find(f => f.id === k) || { hp: { cur: 1 } }).hp.cur))) -
                Math.max(0, ...Object.entries(a.d).map(([k, v]) => v / Math.max(1, (fs.find(f => f.id === k) || { hp: { cur: 1 } }).hp.cur)))
            )[0] || CA[i][0];
      });
      const twM = twOf(fs, me);
      const sc = plansOf(CB[0], CB[1], fs)
        .map(p => ({ p, v: evalP(fs, me, p, defA, twM) }))
        .sort((a, c) => c.v - a.v)
        .slice(0, K);
      const tau = P0 === 'C' ? 0.4 : P0 === 'B' ? 0.3 : 0.2;
      const mx = sc[0] ? sc[0].v : 0;
      let sw = 0;
      for (const o of sc) {
        o.w = Math.exp((o.v - mx) / tau);
        sw += o.w;
      }
      foeP = sc.map(o => ({ p: o.p, w: o.w / sw }));
    }
    /* 12-22 망령 「주인의 칙령은 사전으로 공개되는데 왜 빗나가는 공격을 때린거임?」: 느린 아이가 먼저 쓰러질 어림이면 어느 수나 점수가 같아져 둘이 따로 때리고 둘 다 헛쳤다 —
       칙령이 보이는 턴에는 상대 공격이 빗나가거나 4식으로 넘긴 경우도 섞어, 앞이 벗기고 뒤가 맞히는 수를 고르게 한다 */
    const edictTurn = fs.some(edictUp);
    let best = null,
      bv = -1e9;
    for (const pa of plansOf(CA[0], CA[1], me)) {
      let v = 0;
      for (const o of foeP) v += o.w * evalP(me, fs, pa, o.p, twF);
      if (edictTurn) v = v * (1 - EDICT_SURVIVE) + EDICT_SURVIVE * evalP(me, fs, pa, foeP[0].p, twF, true);
      if (v > bv) {
        bv = v;
        best = pa;
      }
    }
    if (!best) return null;
    const out = new Map();
    for (const m of me) {
      const x = best[m.id];
      out.set(
        m.id,
        x.sw || x.rest
          ? { sw: x.sw, rest: x.rest }
          : {
              mv: x.mv,
              tg:
                x.tg ||
                Object.keys(x.d)
                  .map(k => fs.find(f => f.id === k))
                  .filter(Boolean)
                  .sort((a, c) => (x.d[c.id] || 0) - (x.d[a.id] || 0))[0] ||
                fs[0],
              v: x.tg ? x.d[x.tg.id] || 0 : 0,
              prot: x.prot
            }
      );
    }
    return out;
  }
  function chooseJoint(sd) {
    const me = active(sd).filter(m => {
      const st = m.states || {};
      return !(st.Thrash || st.Encore) && !(m.charge && +m.charge.turn < (+C().turn || 0));
    });
    const fs = foes(sd);
    if (me.length !== 2 || !fs.length) return null;
    const pol0 = polOf(me[0]);
    const tw = {};
    for (const f of fs) {
      let w = 0;
      for (const m of active(sd)) {
        const th = threatVs(pol0 === 'D' ? 'C' : pol0, f, m);
        w = Math.max(w, th.v / Math.max(1, m.hp.cur));
      }
      tw[f.id] = 0.6 + Math.min(1.6, w);
    }
    const cands = m => {
      const L = [];
      for (const mv of dmgMoves(m)) {
        if ((m.states || {}).Taunt && mv.cat === '변화') continue;
        {
          const fx = fixTg(m, mv, fs);
          if (fx) {
            for (const f of fx) L.push({ mv, tg: f, d: { [f.id]: expect(m, mv, f, false) }, pen: 0 });
            continue;
          }
        }
        if (SPREAD.test(mv.range || '')) {
          const d = {};
          for (const f of fs) d[f.id] = expect(m, mv, f, true);
          let pen = 0;
          if (mv.range === '자신 이외') for (const x of active(sd)) if (x !== m) pen += expect(m, mv, x, true) / Math.max(1, x.hp.cur);
          L.push({ mv, tg: fs.slice().sort((a, c) => d[c.id] - d[a.id])[0], d, pen });
        } else for (const f of fs) L.push({ mv, tg: f, d: { [f.id]: expect(m, mv, f, false) }, pen: 0 });
      }
      const L2 = L.sort((a, c) => Object.values(c.d).reduce((x, y) => x + y, 0) - Object.values(a.d).reduce((x, y) => x + y, 0)).slice(0, 8);
      /* 11-14 기술 방어도 후보 — 연속이면 1/3 확률이라 지난 턴에 썼으면 뺀다 */
      if (!process.env.NOPROT && !(m.states || {}).Taunt && m.protectLast !== (+C().turn || 0) - 1) {
        const pm = FN.numberedMoves(m).find(mv => FN.protMove(mv) && !mv.virt);
        if (pm) L2.push({ mv: pm, tg: m, d: {}, pen: 0, prot: 1 });
      }
      /* 11-15 망령 「타입 상성으로 교대해서 받거나 · 방어로 막거나 · 4식 6령으로 흘리고 거기서 수읽기」: 교대도 같은 저울에 — 들어오는 아이가 그 자리로 오는 공격을 대신 받고, 앞으로의 맞대결 차이를 덤으로 (막 나온 아이는 빼고) */
      {
        const T0 = +C().turn || 0;
        const st = m.states || {};
        if (AI(sd) && !ENVS('NOJSW', sd) && !(st.Bind || st.MeanLook || st.Block || m.charge) && !(T0 > 1 && +m.inT >= T0 - 1)) {
          const P9 = polOf(m) === 'D' ? 'C' : polOf(m);
          const inc = fs.reduce((acc, f) => {
            let bt = null,
              br = -1;
            for (const x of me) {
              const t = threatVs(P9, f, x);
              const r = t.v / Math.max(1, x.hp.cur);
              if (r > br) {
                br = r;
                bt = x;
              }
            }
            return bt === m ? acc + threatVs(P9, f, m).v : acc;
          }, 0);
          const need = inc >= m.hp.cur * (+process.env.SWNEED || 0);
          const ms = msum(m);
          if (need)
            bench(sd)
              .filter(x => x.tid === m.tid)
              .map(x => ({ x, s: msum(x) }))
              .sort((a, c) => c.s - a.s)
              .slice(0, 3)
              .forEach(o => {
                /* 안전한 교대만: 두 상대가 다 그 자리(이 아이를 노린 기술)로 쳐도 70% 넘게 남는 아이 */ const worst = fs.reduce((acc, f) => {
                  const t = threatVs(P9, f, m);
                  return acc + (t.mv ? expect(f, t.mv, o.x) : 0);
                }, 0);
                if (o.s > ms && worst < o.x.hp.cur * knob(sd, 'switchSafe'))
                  L2.push({
                    sw: o.x,
                    tg: m,
                    d: {},
                    pen: 0,
                    lt:
                      knob(sd, 'switchGain') * (o.s - ms) +
                      0.15 *
                        a1Score(
                          o.x,
                          me.filter(y => y !== m),
                          null
                        )
                  });
              });
        }
      }
      return L2;
    };
    const msum = x => fs.reduce((a, f) => a + matchup(x, f), 0);
    const C1 = cands(me[0]),
      C2 = cands(me[1]);
    if (!C1.length || !C2.length) return null;
    let best = null,
      bv = -1e9;
    /* 행동 순서까지: 스피드 순으로 한 턴을 짧게 돌려 본다 — 빠른 상대가 먼저 우리 한 마리를 쓰러뜨리면 그 아이의 공격은 없다 · 우리가 먼저 쓰러뜨린 상대는 못 때린다 */
    const P0 = pol0 === 'D' ? 'C' : pol0;
    const FA = {};
    for (const f of fs) {
      let bt = null,
        br = -1;
      for (const m of active(sd)) {
        const th = threatVs(P0, f, m);
        const r = th.v / Math.max(1, m.hp.cur);
        if (r > br) {
          br = r;
          bt = { m, v: th.v };
        }
      }
      FA[f.id] = bt && Object.assign(bt, { mv: (threatVs(P0, f, bt.m) || {}).mv });
    }
    /* 11-15 망령 「방어나 4식으로 턴을 흘린다」: 상대 순풍 · 상대에게 유리한 트릭룸이 남아 있으면 막는 값이 커진다 (그 턴을 흘려 보냄) */ const F0 =
      FN.fieldOf(C());
    const fsd = fs[0].side;
    const twF = +(((F0.objects || {})[fsd] || {})['순풍'] || 0);
    const trR = +((F0.rooms || {})['트릭룸'] || 0);
    const avg = L => L.reduce((a, x) => a + (+x.stats[5] || 0), 0) / Math.max(1, L.length);
    const trF = trR > 0 && avg(fs) < avg(me);
    const PB = knob(sd, 'protBlock') + (twF > 0 || trF ? 0.3 : 0);
    /* 수읽기(B 이상): 우리가 쓰러뜨릴 수 있는 상대는 방어로 막을 수 있다 — 그 확률만큼 우리 공격 · 그 상대의 공격을 깎아 본다 */ const pP = {};
    if (['B', 'A', 'AA'].includes(P0) && !ENVS('NOREAD', sd)) {
      const T1 = +C().turn || 0;
      for (const f of fs) {
        const can = me.reduce((a, m) => a + bestVs(m, f).v, 0) >= f.hp.cur;
        const hasP = f.protectLast !== T1 - 1 && FN.MVS(f).some(q => q && FN.protMove(q) && !q.virt) && !(f.states || {}).Taunt;
        pP[f.id] = can && hasP ? (P0 === 'B' ? 0.35 : 0.45) : 0;
      }
    }
    const SP = {};
    for (const x of [...me, ...fs]) SP[x.id] = spd(x);
    const actors = [...me, ...fs].sort((x, y) => SP[y.id] - SP[x.id]);
    for (const a of C1)
      for (const c of C2) {
        if (a.prot && c.prot) continue;
        if (a.sw && c.sw && a.sw === c.sw) continue;
        const plan = { [me[0].id]: a, [me[1].id]: c };
        const PROT = {};
        if (a.prot) PROT[me[0].id] = 1;
        if (c.prot) PROT[me[1].id] = 1;
        const hp = {};
        for (const x of [...active(sd), ...fs]) hp[x.id] = x.hp.cur;
        for (const q of [a, c]) if (q.sw) hp[q.sw.id] = q.sw.hp.cur;
        let v = 0;
        for (const x of actors) {
          if (hp[x.id] <= 0) continue;
          if (plan[x.id]) {
            if (plan[x.id].sw) continue;
            for (const f of fs) {
              const d = (plan[x.id].d[f.id] || 0) * (1 - (pP[f.id] || 0));
              if (d <= 0 || hp[f.id] <= 0) continue;
              const before = hp[f.id];
              hp[f.id] = Math.max(0, before - d);
              v += tw[f.id] * ((before - hp[f.id]) / Math.max(1, f.hp.cur));
            }
          } else {
            const t = FA[x.id];
            if (t && t.m && hp[t.m.id] > 0) {
              if (PROT[t.m.id]) {
                v += PB;
                continue;
              }
              const k = 1 - (pP[x.id] || 0);
              const swp = plan[t.m.id] && plan[t.m.id].sw;
              if (swp) {
                /* 교대해 들어온 아이가 대신 맞는다 */ const y = swp;
                const dv = t.mv ? expect(x, t.mv, y) * k : 0;
                const b0 = hp[y.id];
                hp[y.id] = Math.max(0, b0 - dv);
                v -= 0.8 * ((b0 - hp[y.id]) / Math.max(1, y.hp.cur));
                if (hp[y.id] <= 0) v -= 0.5;
                continue;
              }
              const before = hp[t.m.id];
              hp[t.m.id] = Math.max(0, before - t.v * k);
              v -= 0.8 * ((before - hp[t.m.id]) / Math.max(1, t.m.hp.cur));
            }
          }
        }
        for (const f of fs) if (hp[f.id] <= 0) v += 0.6 * tw[f.id];
        for (const m of me) if (hp[m.id] <= 0 && !plan[m.id].sw) v -= 0.5;
        v -= 1.2 * (a.pen + c.pen);
        v += (a.lt || 0) + (c.lt || 0);
        if (v > bv) {
          bv = v;
          best = [a, c];
        }
      }
    if (!best) return null;
    const out = new Map();
    me.forEach((m, i) => {
      const x = best[i];
      out.set(m.id, x.sw ? { sw: x.sw } : { mv: x.mv, tg: x.tg, v: x.d[x.tg.id] || 0, prot: x.prot });
    });
    return out;
  }
  /* 교대 (2-10 · 2-11) */
  /* 11-14 새 로직 교대: 지시 랭크와 상관없이 — 지금 상대들에게 크게 밀리고(받을 위협 ≥ 남은 HP 의 70%) 벤치에 확실히 나은 아이(맞대결 점수 +0.6)가 있을 때. 교대해 들어오는 아이가 이번 턴 받을 피해도 셈 */
  const wantSwitchNew = (sd, m) => {
    if (m.charge) return null;
    const st = m.states || {};
    if (st.Bind || st.MeanLook || st.Block) return null;
    const fs = foes(sd);
    if (!fs.length) return null;
    const pol = polOf(m);
    const P2 = pol === 'D' ? 'C' : pol;
    const thr = fs.reduce((a, f) => Math.max(a, threatVs(P2, f, m).v), 0);
    if (thr < m.hp.cur * (+process.env.SWT || 0.7)) return null;
    const cur = fs.reduce((a, f) => a + matchup(m, f), 0);
    const L = bench(sd)
      .filter(x => x.tid === m.tid)
      .map(x => {
        const inThr = fs.reduce((a, f) => Math.max(a, threatVs(P2, f, x).v), 0);
        return { x, s: fs.reduce((a, f) => a + matchup(x, f), 0) - (inThr / Math.max(1, x.hp.cur)) * 0.5 };
      })
      .sort((a, c) => c.s - a.s);
    return L.length && L[0].s > cur + (+process.env.SWM || 0.6) ? L[0].x : null;
  };
  /* 11-15 망령 「느려서 공격 받고 당할 것 같으면 교대로 받거나 해야지」: 나보다 먼저 움직이는 상대들의 공격으로 행동 전에 쓰러질 판이면, 그 공격을 반 넘게 남기고 받아낼 벤치로 바꾼다.
    방어를 쓸 수 있으면(지난 턴에 안 썼으면) 그쪽은 두 마리 함께 고르기에 맡긴다 (SWP=1 이면 방어가 있어도 바꿈). 막 나온 아이(지난 턴 · 이번 턴)는 안 바꾼다 — 핑퐁 방지. SWKO=left|right|both|off 로 견주기 */
  const swTaken = new Set();
  const SWKO = sd => {
    const v = process.env.SWKO;
    if (v === 'left' || v === 'right') return v === sd;
    return v === 'both';
  };
  /* 기본 끔 — 교대는 두 마리 함께 고르기의 저울로 (11-15 시험: 따로 교대 47.8%) */ const ENVS = (k, sd) => {
    const v = process.env[k];
    return v === '1' || v === 'both' || v === sd;
  };
  const wantSwitchKO = (sd, m) => {
    const st = m.states || {};
    if (m.charge || st.Bind || st.MeanLook || st.Block || st.Substitute) return null;
    const fs = foes(sd);
    if (!fs.length) return null;
    const pol = polOf(m);
    const P2 = pol === 'D' ? 'C' : pol;
    const T0 = +C().turn || 0;
    if (T0 > 1 && +m.inT >= T0 - 1) return null;
    const my = active(sd);
    const atks = fs
      .map(f => {
        let bt = null,
          br = -1;
        for (const x of my) {
          const t = threatVs(P2, f, x);
          const r = t.v / Math.max(1, x.hp.cur);
          if (r > br) {
            br = r;
            bt = { x, t };
          }
        }
        return { f, bt };
      })
      .filter(o => o.bt && o.bt.x === m && o.bt.t.mv);
    if (!atks.length) return null;
    const sm = spd(m);
    const first = atks.filter(o => spd(o.f) > sm || (+o.bt.t.mv.prio || 0) > 0);
    if (first.reduce((a, o) => a + o.bt.t.v, 0) < m.hp.cur) return null;
    const prot = !st.Taunt && m.protectLast !== T0 - 1 && FN.MVS(m).some(mv => mv && FN.protMove(mv) && !mv.virt);
    if (prot && !process.env.SWP) return null;
    const mates = my.filter(x => x !== m);
    const inc = x => atks.reduce((a, o) => a + expect(o.f, o.bt.t.mv, x), 0);
    const L = bench(sd)
      .filter(x => x.tid === m.tid && !swTaken.has(x.id))
      .map(x => {
        const fr = inc(x) / Math.max(1, x.hp.cur);
        return { x, fr, s: fs.reduce((a, f) => a + matchup(x, f), 0) - fr + a1Score(x, mates, null) };
      })
      .filter(o => o.fr < (+process.env.SWF || 0.55))
      .sort((a, c) => c.s - a.s);
    if (L.length) swTaken.add(L[0].x.id);
    return L.length ? L[0].x : null;
  };
  const wantSwitch = (sd, m) => {
    if (m.charge) return null;
    if (AI(sd) && process.env.NEWSW) return wantSwitchNew(sd, m);
    if (AI(sd) && SWKO(sd) && polOf(m) !== 'wild' && !isWildT(m.tid)) {
      const k = wantSwitchKO(sd, m);
      if (k) return k;
    }
    const pol = polOf(m);
    if (pol === 'D' || pol === 'wild' || isWildT(m.tid)) return null;
    if ((m.states || {}).Bind || (m.states || {}).MeanLook || (m.states || {}).Block) return null;
    const fs = foes(sd);
    if (!fs.length) return null;
    const L = bench(sd)
      .filter(x => x.tid === m.tid)
      .map(x => ({ x, s: fs.reduce((a, f) => a + matchup(x, f), 0) }))
      .sort((a, c) => c.s - a.s);
    if (!L.length) return null;
    const cur = fs.reduce((a, f) => a + matchup(m, f), 0);
    if (pol === 'C') {
      const crit = fs.some(f => {
        const t = threatVs('C', f, m);
        return t.mv && B.effectiveness([t.mv.typeEn], m, { atkTypes: f.types }).value >= 4 && t.v >= m.hp.cur;
      });
      return crit && L[0].s > cur ? L[0].x : null;
    }
    const bad = fs.every(f => threatVs(pol, f, m).v >= m.hp.cur * 0.6);
    if (!bad) return null;
    return L[0].s > cur + 0.5 ? L[0].x : null;
  };
  /* 4식 · 6령 (지시 단계 선행): 웹툴 fireOrder — 받을 수 없는 포켓몬 · 한 턴 하나는 웹툴이 막는다 */
  /* 던전(opt.pool)이면 일행 몫까지 — 웹툴 pMates · pN 이 센다 (종류마다 고른 횟수만큼) */
  const ordKeys = t =>
    [...new Set([t, ...FN.pMates(C(), t.id).map(T)].flatMap(x => Object.keys(x.orderCount || {})))]
      .filter(k => /^order_/.test(k) && FN.pN(C(), t.id, k) > 0)
      .map(k => k.slice(6));
  const cmdLeft = (t, k) => FN.pN(C(), t.id, 'command_' + k) > 0;
  const fired = tid => ((C().cmds || {})[tid] || {}).fired || {};
  const cmdUsed = tid => Object.values(fired(tid)).some(x => x && x.command);
  /* 10-28 망령: 4식 · 6령은 던전 단위 공용(opt.pool = 가득 값 {order, command}, 던전이 넘긴다). 보스방 아닌 배틀에서는 풀의 절반(올림)을 보스방 몫으로 남긴다 — 시뮬 판단(지침에 없음) */
  const keep = kind => (opt.pool && !opt.poolBoss ? Math.ceil(opt.pool[kind] / 2) : 0);
  const poolLeft = (tid, kind) => [tid, ...FN.pMates(C(), tid)].reduce((sum, id) => sum + sumOf(T(id).orderCount, kind), 0);
  /* 10-28 망령: 「대체로 절반을 남기려 하되 위험해질 것 같으면 써」 — 위험하면 보스방 몫도 꺼낸다.
    위험 = 우리 편 살아 있는 수가 처음의 절반 이하 · 남은 HP 합이 40% 이하 · 또는 지키는 지시(방어 · 회피 · 회복 · 4식)로 쓰러질 아이를 살리는데 우리 편 수가 상대보다 많지 않을 때 */
  const N0 = {};
  const SAVE = new Set(['defense', 'specialdefense', 'evasion', 'heal', 'retreat', 'dodge', 'endure']);
  const danger = (tid, mid, key) => {
    const sd = (T(tid) || {}).side || 'left';
    const all = Object.values(C().mons).filter(m => m.side === sd);
    if (N0[sd] == null) N0[sd] = all.length;
    const al = all.filter(alive);
    if (al.length * 2 <= N0[sd]) return true;
    const mx = all.reduce((a, m) => a + m.hp.max, 0);
    if (mx && al.reduce((a, m) => a + m.hp.cur, 0) <= mx * 0.4) return true;
    const m = C().mons[mid];
    if (m && SAVE.has(key) && alive(m) && dangerOf(m) >= m.hp.cur) {
      const fo = Object.values(C().mons).filter(x => x.side !== sd && alive(x)).length;
      if (al.length <= fo) return true;
    }
    return false;
  };
  const fire = async (tid, mid, kind, key) => {
    if (kind === 'command' && FN.standingChg(T(tid)) && !witching) return false;
    const ck = (kind === 'order' ? 'order_' : 'command_') + key;
    const before = FN.pN(C(), tid, ck);
    if (before <= 0) return false;
    if (opt.pool && !isWildT(tid) && poolLeft(tid, kind) <= keep(kind) && !danger(tid, mid, key)) return false;
    await FN.fireOrder(tid, mid, kind, key, 'free');
    await flush(1);
    return FN.pN(C(), tid, ck) < before;
  };
  /* ---- GM 손 처리 (웹툴에서 사람이 「발동」을 누르던 일 중 늘 하는 것) — 10-27 밤 ----
    G1 「HP : a/b 이하」일 때 상시 효과(맹화 꼴): 그 HP 가 되면 효과 엔진 구문을 한 번 건다(퇴장하면 웹툴이 fxDone 을 지워 다시 걸 수 있다)
    G2 「S」 상태일 때 턴 종료 시 「HP」를 a/b 회복(포이즌힐 꼴): 턴 종료 전에 그 상태면 회복
    G3 아군 빈사 상시 · 【자동】 포텐셜 = 웹툴 faintWatch */
  const srcOf = m => {
    const L = [];
    if (m.ability) L.push(['trait', m.ability, m.abilityEff || '']);
    if (m.item && !m.itemUsed) L.push(['item', m.item, m.itemEff || '']);
    for (const p of FN.potSrc(m)) L.push(['pot', p.name, p.eff || '']);
    return L;
  };
  const gmHp = async () => {
    for (const m0 of Object.values(C().mons)) {
      if (!m0.entry || !alive(m0)) continue;
      for (const [kind, name] of srcOf(m0)) {
        const m = C().mons[m0.id];
        if (!m || !m.entry) break;
        const au = FX.autoOf(m, kind, name);
        if (!au || !au.ops || !au.ops.length || au.ops[0].k !== 'cond' || au.ops[0].c !== 'hp_le') continue;
        if ((m.fxDone || {})[name]) continue;
        const fr = String(au.ops[0].frac || '1/3').split('/');
        if (m.hp.cur > Math.floor((m.hp.max * (+fr[0] || 1)) / (+fr[1] || 3))) continue;
        if (await FN.fireAuto(m.id, kind, name, { quiet: true, noRoll: true })) {
          const d = Object.assign({}, (C().mons[m.id] || {}).fxDone || {});
          d[name] = 1;
          await W.OM_APP.set(['battle', 'mons', m.id, 'fxDone'], d);
        }
      }
    }
  };
  const gmEndHeal = async () => {
    for (const m0 of Object.values(C().mons)) {
      if (!m0.entry || !alive(m0)) continue;
      for (const [kind, name, eff] of srcOf(m0)) {
        const mm = String(eff).match(/「([^」]+)」\s*상태일 때 턴 종료 시 「HP」를 (\d+)\s*\/\s*(\d+)만큼 회복/);
        if (!mm) continue;
        const en = FX.stEn ? FX.stEn(mm[1]) : '';
        const m = C().mons[m0.id];
        if (!en || !(m.states || {})[en] || (m.states || {}).HealBlock || m.hp.cur >= m.hp.max) continue;
        const v = Math.max(1, Math.floor((m.hp.max * +mm[2]) / +mm[3]));
        const x = clone(m);
        x.hp.cur = Math.min(x.hp.max, x.hp.cur + v);
        await W.OM_APP.setDiff(['battle', 'mons', m.id], m, x, 1);
        W.OM_APP.sysLog(`【GM】 ${m.name} 「${name}」 — 「${mm[1]}」 상태라 턴 종료 시 HP +${x.hp.cur - m.hp.cur}`, 'battle');
      }
    }
  };
  /* 12-22 재검토: 웹툴은 화면을 그릴 때마다 watch() 가 「상태가 되었을 때 · HP 가 회복했을 때 · 날씨 · 특성이 바뀌었을 때 · N턴째」 계기를 본다 —
     시뮬엔 화면이 없어 빈사 말고는 한 번도 안 봤다(디케 『공정한 천칭』이 조용히 빠졌다). 배틀이 바뀐 만큼 다시 보되 세 바퀴까지만 */
  const WATCHES = [
    'stateWatch',
    'healWatch',
    'leaveWatch',
    'weatherWatch',
    'objGoneWatch',
    'typeWatch',
    'trWatch',
    'symWatch',
    'whileWatch',
    'roleNullWatch',
    'itdaWatch',
    'hpFormWatch'
  ];
  const lookAround = async () => {
    for (let lap = 0; lap < 3; lap++) {
      const before = H.writes;
      await H.get('delayWatch')(FN.ctx(), C());
      for (const name of WATCHES) await H.get(name)();
      await flush(1);
      if (H.writes === before) return;
    }
  };
  /* 12-22 재검토: 배소림 고유 둘은 글에 계기만 있고 웹툴에선 사람이 누르는 것이라 시뮬이 한 번도 안 썼다 —
     아군이 나무열매를 쓰면 비축 +1(『열매 한 알에서 가득차는 만복』), 지시 단계에 비축 1 을 써서 쓴 열매를 다시 든다(『씨앗 한 알에서 피어나는 기적』 · 【보급】이라 나와 있는 동안 한 번) */
  const BERRY_GAIN = /아군이\s*「소지품\s*:\s*나무열매」를\s*사용했을\s*때\s*「비축카운터\s*:\s*\+1」/;
  const BERRY_BACK = /아군의\s*「비축카운터\s*:\s*-1」\s*해서\s*「소지품\s*:\s*나무열매」를\s*착용/;
  const berrySeen = new Set();
  const uniqWith = (tid, re) =>
    (isWildT(tid) ? [] : H.get('uniqList')(T(tid))).find(q => re.test(String(q.p.eff || '')) && (q.left === null || q.left > 0));
  const fireUniqAt = async (tid, m, name) => {
    H.pickHint = m.id;
    await H.get('fireSpecial')(tid, m.id, 'uq', name, 'free');
    await flush(1);
    H.pickHint = null;
  };
  const ateBerry = m => !!m.itemUsed && /열매$/.test(String(m.itemUsed.name || '').trim());
  /* 12-22 망령 「배소림 1고유는 지원 (상위) 붙어서 자기 포켓몬 없어도 발동 가능」: 배소림의 포켓몬이 벤치에 있어도 아군이 열매를 쓰면 비축한다 */
  const stockBerries = async () => {
    for (const tid of Object.keys(C().trainers)) {
      const gain = uniqWith(tid, BERRY_GAIN);
      if (!gain) continue;
      for (const m of active(T(tid).side)) {
        const key = [tid, m.id, (m.itemUsed || {}).turn, (m.itemUsed || {}).name].join('|');
        if (!ateBerry(m) || berrySeen.has(key)) continue;
        berrySeen.add(key);
        await fireUniqAt(tid, m, gain.p.name);
      }
    }
  };
  const regrown = new Set();
  const regrowBerry = async tid => {
    const back = uniqWith(tid, BERRY_BACK);
    if (!back) return;
    const m = active(T(tid).side).find(
      x => +(x.states || {}).Stockpile > 0 && ateBerry(x) && !String(x.item || '').trim() && !regrown.has(x.id + '|' + x.inT)
    );
    if (!m) return;
    regrown.add(m.id + '|' + m.inT);
    await fireUniqAt(tid, m, back.p.name);
    await FN.itemConsume(m.id, true);
    await flush(1);
  };
  /* 12-22 재검토: 특성 『네크로맨서』 꼴(「공격이 명중했을 때 대상을 「특성 : X」로 만든다」)은 구문에 계기가 없어 웹툴도 사람이 「발동」을 누른다 — 맞힌 상대마다 누른다 */
  const HIT_TRAIT = /공격이\s*명중했을\s*때\s*대상을\s*「특성\s*:\s*([^」]+?)\s*」로\s*만든다/;
  const traitOnHit = async (m0, hp0) => {
    const m = C().mons[m0.id];
    if (!m || !m.entry || !alive(m)) return;
    const word = (String(FN.slotEff(m, 'trait', m.ability) || '').match(HIT_TRAIT) || [])[1];
    if (!word) return;
    for (const foe of foes(m.side)) {
      if (!(foe.hp.cur < hp0[foe.id]) || FN.abNm(foe) === word) continue;
      H.pickHint = foe.id;
      await FN.fireAuto(m.id, 'trait', m.ability, { manual: 1, quiet: true });
      await flush(1);
      H.pickHint = null;
    }
  };
  const gmChores = async () => {
    await gmHp();
    if (FN.faintWatch) await FN.faintWatch();
    await flush(1);
    await lookAround();
    await stockBerries();
  };
  /* 새 로직 ②: 4식을 이름으로 (지시 체계마다 같은 칸에 다른 4식이 들어간다 — 십계면 「버텨라」 칸이 『정화의 법계』). 11-14 */
  const NEG = ['Burn', 'Poison', 'Toxic', 'Paralysis', 'Sleep', 'Freeze', 'Confusion'];
  const ordNames = tid => {
    const t = T(tid);
    return ordKeys(t).map(k => ({ k, n: String(FN.pName(C(), tid, 'order', k) || '').trim() }));
  };
  const foeCat = (sd, tid) => {
    let ph = 0,
      sp = 0;
    for (const f of foes(sd))
      for (const m of active(sd).filter(x => x.tid === tid)) {
        const th = threatVs(POLS[tid] === 'D' ? 'C' : POLS[tid], f, m);
        if (th.mv) {
          if (th.mv.cat === '물리') ph += th.v;
          else if (th.mv.cat === '특수') sp += th.v;
        }
      }
    return { ph, sp };
  };
  const wallOn = (sd, nm) => {
    const o = (FN.fieldOf(C()).objects || {})[sd] || {};
    return +o[nm] > 0;
  };
  /* 12-22 모의전에서 찾음: 「회복봉인」(HP +0) · 「회복반전」 상태인 아이에게 회복 지령 · 치유의 법계를 쓰지 않는다 */
  /* 이번 턴 스스로 막는 아이 — 수읽기의 방어(prot)와 변화기로 고른 방어(『팬텀가드』 꼴) 둘 다 */
  const guards = a => !!a.prot || !!(a.mv && FN.protMove(a.mv));
  const canHeal = m => !(m.states || {}).HealBlock && !(m.states || {})[FX.stEn('회복반전')];
  async function ordersNew(tid, pol, mine, acts) {
    const t = T(tid);
    const sd = t.side;
    const L = ordNames(tid);
    if (!L.length) return;
    const has = re => L.find(x => re.test(x.n));
    const P2 = pol === 'D' ? 'C' : pol;
    /* 결계: 상대 위협이 물리 · 특수 한쪽으로 기울면 첫 기회에 (이미 깔렸으면 안 함) */
    {
      const fc = foeCat(sd, tid);
      const tot = fc.ph + fc.sp;
      const ph = has(/^물리결계/),
        sp = has(/^특수결계/);
      if (tot > 0) {
        if (ph && fc.ph >= tot * 0.55 && !wallOn(sd, '리플렉터') && (await fire(tid, mine[0].id, 'order', ph.k))) return;
        if (sp && fc.sp >= tot * 0.55 && !wallOn(sd, '빛의장막') && (await fire(tid, mine[0].id, 'order', sp.k))) return;
      }
    }
    /* 법계: 정화 = 아군 상태 이상 · 치유 = 아군이 많이 다쳤을 때 */
    {
      const pu = has(/정화의 법계/);
      if (pu) {
        const bad = active(sd).filter(m => !isOld(m) && NEG.some(k => (m.states || {})[k]));
        if (bad.length && (await fire(tid, bad[0].id, 'order', pu.k))) return;
      }
      const he = has(/치유의 법계/);
      if (he) {
        const al = active(sd).filter(m => !isOld(m) && canHeal(m));
        const miss = al.reduce((a, m) => a + (m.hp.max - m.hp.cur) / m.hp.max, 0);
        if ((miss >= 0.7 || al.some(m => m.hp.cur < m.hp.max * 0.35)) && (await fire(tid, al[0].id, 'order', he.k))) return;
      }
    }
    /* 지키는 4식: 이번 턴 쓰러질 아이 (위협 ≥ 남은 HP) — 필중이면 버텨라 · 물리면 물러나 · 특수면 피해라 */
    /* 12-22 재검토: 위협은 명중률을 곱한 어림이라, 전위가 4배 약점(어림 288 / HP 331)에 첫 턴마다 쓰러져도 4식을 안 냈다 — 어림이 남은 HP 의 7할이면 낸다 */
    const GUARD_AT = 0.7;
    for (const m of mine.slice().sort((a, c) => a.hp.cur / a.hp.max - c.hp.cur / c.hp.max)) {
      if (acts.some(a => a.m === m && (a.sw || guards(a)))) continue;
      const th = topThreat(P2, m);
      const stall = (() => {
        const F0 = FN.fieldOf(C());
        const fs0 = foes(sd);
        if (!fs0.length) return 0;
        const tw = +(((F0.objects || {})[fs0[0].side] || {})['순풍'] || 0);
        const tr = +((F0.rooms || {})['트릭룸'] || 0);
        const av = L => L.reduce((a, x) => a + (+x.stats[5] || 0), 0) / Math.max(1, L.length);
        return tw > 0 || (tr > 0 && av(fs0) < av(mine)) ? 1 : 0;
      })();
      /* 11-15 상대 순풍 · 유리한 트릭룸 중이면 4식으로 턴을 흘린다 */ const need =
        pol === 'D' ? m.hp.cur < m.hp.max * 0.35 : th.mv && th.v >= m.hp.cur * ((pol === 'C' ? 0.85 : GUARD_AT) * (stall ? 0.65 : 1));
      if (!need) continue;
      const sure = isSure(th.mv);
      const cat = th.mv ? th.mv.cat : '';
      const pick = (!sure && cat === '물리' && has(/^물러나/)) || (!sure && cat === '특수' && has(/^피해라/)) || has(/^버텨라/) || has(/주인의 칙령/);
      if (pick && (await fire(tid, m.id, 'order', pick.k))) return;
    }
    /* 맞춰라: 결정타가 빗나갈 수 있을 때 */
    {
      const mt = has(/^맞춰라/);
      if (mt)
        for (const a of acts.filter(x => x.m.tid === tid && x.mv && x.mv.cat !== '변화' && x.tg)) {
          const acc = +a.mv.acc || 0;
          if (acc && acc < 100 && a.v >= a.tg.hp.cur && (await fire(tid, a.m.id, 'order', mt.k))) return;
        }
    }
  }
  /* 새 로직 ③: 손으로 쓰는 포텐셜(고유 · 전용 · 포켓몬 포텐셜의 【사전】 · 【선행】 · 【N/시】) — 자동 구문이 있는 것만, 구문 종류로 때를 고른다. 11-14
    판 깔기(이계 · 필드 · 날씨 · 설치) · 상대에게 상태 → 첫 기회 / 자기 · 아군 강화 → 이번 턴 공격하는 아이가 있을 때 / 완화 · 회피 · 방어 → 위협이 셀 때 / 회복 → HP 반 아래 */
  const TRIG = /했을\s*때|받았을\s*때|받을\s*때|【\s*(자동|등장|퇴장|준비|함성|지원|동조|방호|공세|수세)|턴\s*종료|가장\s*마지막|쓰러/;
  const splitTag = e => {
    const t = String(e || '');
    const m = t.match(/^\s*[①-⑳]?\s*((?:【[^】]*】\s*)*)\/?/);
    const head = m ? m[1] : '';
    return { head, body: t.slice(m ? m[0].length : 0) };
  };
  const manualTag = e => {
    const { head, body } = splitTag(e);
    if (!/【\s*(사전|선행)\s*】|【\s*\d+\s*\/\s*시\s*】|【\s*(탈진|소진)\s*】/.test(head)) return false;
    /* 11-15: 【탈진】 · 【소진】만 붙은 손 발동(그 턴만 — 망령)도 */ if (/【\s*(자동|등장|퇴장|준비|함성|지원|동조|방호|공세|수세)/.test(head))
      return false;
    /* 12-22 재검토: 【보급】은 「필드에 나와 1번까지」라는 횟수 제한이지 계기가 아니다(11-11 망령) — 『백골야행』 · 『풍신뱀의 질주』를 한 번도 못 썼다 */
    /* 12-22: 「턴 종료 시까지 …」는 지속이지 계기가 아니다 — 디케 『정의의 법정』을 한 번도 못 쓰고 있었다 */
    return !/했을\s*때|받았을\s*때|받을\s*때|턴\s*종료(?!\s*시\s*까지)|가장\s*마지막/.test(body.slice(0, 60));
  };
  /* 12-22 모의전에서 찾음: 계기가 글에 박힌 손 발동 고유를 첫 턴부터 아무에게나 걸었다(세레나 『철저한 통제』 · 아게하 『각골난망』) — 계기가 온 그 상대에게만 건다 */
  const UNIQ_WHEN = [
    ['state', /「\s*([^」:]+?)\s*」\s*상태가\s*된\s*상대/],
    ['hit', /아군의\s*「\s*([^」:]+?)\s*」\s*기술이\s*명중한\s*상대/],
    ['end', /턴\s*종료\s*시\s*「\s*([^」:]+?)\s*」\s*상태인\s*상대/]
  ];
  const uniqWhen = eff => {
    for (const [when, re] of UNIQ_WHEN) {
      const found = String(eff || '').match(re);
      if (found) return { when, word: found[1] };
    }
    return null;
  };
  /* 12-22 모의전에서 찾음: 「타임」으로 확인한 상대에게 거는 고유(아야메 『옳지 않아, 이 모든 것이.』)를 「타임」 없이 썼다 — 남은 「타임」이 있을 때만, 하나 쓰고 건다 */
  const needsTime = eff => /「\s*타임\s*」\s*(?:으로|을\s*사용해)\s*확인한/.test(String(eff || ''));
  const timeUse = tid => H.get('timeOf')(T(tid), +C().turn || 0).used;
  const timeLeft = tid => H.get('timeLimit')(FN.ctx(), tid) - timeUse(tid);
  const spendTime = async tid => {
    const time = Object.assign({}, T(tid).time, { turn: +C().turn || 0, used: timeUse(tid) + 1, sw: 1 });
    await W.OM_APP.set(['battle', 'trainers', tid, 'time'], time);
    W.OM_APP.sysLog(`(지시) ${T(tid).name} 「타임」 — 이번 배틀 ${time.used}번째`, 'battle');
  };
  const uniqKey = (tid, name) => 'u|' + tid + '|' + name;
  const uniqTired = (tid, p) => {
    const last = PU[uniqKey(tid, p.name)];
    const now = +C().turn || 0;
    return last === now || (last === now - 1 && /【\s*탈진\s*】/.test(String(p.eff || '')));
  };
  /* side 쪽 트레이너의 when 계기 고유를 상대 foe 에게 — fits(낱말) 이 맞을 때 */
  async function uniqReact(side, when, foe, fits) {
    if (!foe || !foe.entry || !alive(foe)) return;
    for (const tid of C().sides[side].trainers) {
      if (isWildT(tid)) continue;
      const self = active(side).find(m => m.tid === tid);
      if (!self) continue;
      for (const q of (H.fn.uniqList || H.get('uniqList'))(T(tid))) {
        const cue = uniqWhen(q.p.eff);
        if (!cue || cue.when !== when || !fits(cue.word) || (q.left !== null && q.left <= 0) || uniqTired(tid, q.p)) continue;
        PU[uniqKey(tid, q.p.name)] = +C().turn || 0;
        H.pickHint = foe.id;
        await (H.fn.fireSpecial || H.get('fireSpecial'))(tid, self.id, 'uq', q.p.name, 'free');
        await flush(1);
        H.pickHint = null;
      }
    }
  }
  const statesMap = () => Object.fromEntries(Object.values(C().mons).map(m => [m.id, Object.keys(m.states || {})]));
  /* 공격 하나가 끝난 뒤: 맞은 상대(명중 계기) · 새로 상태가 된 상대(상태 계기) */
  async function uniqAfter(m, mv, hp0, states0) {
    const tagged = word => [].concat(mv.tags || []).some(x => String(x).includes(word));
    for (const foe of foes(m.side)) if (foe.hp.cur < hp0[foe.id]) await uniqReact(m.side, 'hit', foe, tagged);
    for (const x of Object.values(C().mons)) {
      const fresh = Object.keys(x.states || {}).filter(s => !(states0[x.id] || []).includes(s));
      if (fresh.length) await uniqReact(other(x.side), 'state', x, word => fresh.includes(FX.stEn(word)));
    }
  }
  /* 손해가 섞인 구문(우선도를 내리거나 · 급소를 맞기 쉽게 · 대상 · 기술을 고르는 두 단계)은 시뮬이 판단하지 못해 쓰지 않는다 — 카렌 『죽음을 각오한 저항』 ① 처럼 ② 와 짝인 것 */
  const opsRisky = ops =>
    (ops || []).some(
      o =>
        o &&
        ((o.k === 'prio' && +o.v < 0) ||
          o.k === 'tsel' ||
          o.k === 'msel' ||
          o.k === 'cond' ||
          /급소방호\s*-|급소방호-/.test(JSON.stringify(o)) ||
          (o.k === 'guard' && +o.cr < 0))
    );
  const opsClass = ops => {
    if (opsRisky(ops)) return '';
    const K = new Set((ops || []).map(o => o && o.k));
    const tg = (ops || []).map(o => String((o && o.tgt) || ''));
    if (K.has('dex')) return 'dex';
    if (['stage', 'terrain', 'weather', 'object'].some(k => K.has(k))) return 'open';
    if (K.has('state') && tg.some(x => /enemy|상대|front|정면|all/.test(x))) return 'foe';
    if (K.has('heal')) return 'heal';
    if (['guard', 'eva', 'protect', 'nodrop'].some(k => K.has(k))) return 'def';
    if (['rank', 'mult', 'boost', 'prio', 'sp', 'state'].some(k => K.has(k))) return 'buff';
    if (K.has('dmg')) return 'foe';
    return '';
  };
  const PU = {};
  async function potsNew(tid, acts) {
    const t = T(tid);
    if (!t || isWildT(tid)) return;
    const sd = t.side;
    const P2 = POLS[tid] === 'D' ? 'C' : POLS[tid];
    const mine = active(sd).filter(m => m.tid === tid);
    if (!mine.length) return;
    await regrowBerry(tid);
    const T0 = +C().turn || 0;
    const attacking = m => acts.some(a => a.m.id === m.id && a.mv && a.mv.cat !== '변화' && !edictEats(a, acts));
    const danger = m => {
      const th = topThreat(P2, m);
      return th.mv && th.v >= m.hp.cur * 0.6;
    };
    /* 11-15: 기술 · 태그 · 비자속 한정 강화는 이번 턴 그 기술을 낼 때만 (불굴귀의 투창 = 타입 비일치 「가시창」) */
    /* 12-22: 상대 특성(『백골야행』 미라) · 우선도(『풍신뱀의 질주』) 조건, 다른 능력치로 바꿔 셈하는 것(as · das)은 지금보다 셀 때만 */
    const RANK_IX = { attack: 1, defense: 2, specialattack: 3, specialdefense: 4, speed: 5 };
    const stateFits = (foe, word) => {
      const name = word.replace(/^!/, '');
      const has = name === '이상' ? NEG.some(st => (foe.states || {})[st]) : !!(foe.states || {})[name];
      return word === name ? has : !has;
    };
    const foeFits = (o, m, a) => {
      const foe = a.tg && a.tg.side !== m.side ? a.tg : foes(sd)[0];
      if (!foe) return false;
      if (o.os && !stateFits(foe, String(o.os))) return false;
      if (Array.isArray(o.oab) && o.oab.length && !o.oab.includes(FN.abNm(foe))) return false;
      const prio = FX.prioOf ? +FX.prioOf(m, a.mv) || 0 : +(a.mv.prio || 0);
      if (Array.isArray(o.pr) && o.pr.some(q => q.c === 'ge' && prio < +q.s * +q.n)) return false;
      if (!o.as && !o.das) return true;
      const phys = a.mv.cat === '물리';
      const now = m.stats[phys ? 1 : 3] / Math.max(1, foe.stats[phys ? 2 : 4]);
      return (o.as ? m.stats[RANK_IX[o.as]] : m.stats[phys ? 1 : 3]) / Math.max(1, foe.stats[o.das ? RANK_IX[o.das] : phys ? 2 : 4]) > now;
    };
    const mvOk = (ops, m) => {
      const a = acts.find(x => x.m.id === m.id && x.mv && x.mv.cat !== '변화');
      if (!a) return false;
      for (const o of ops || []) {
        if (!o || !['boost', 'mult'].includes(o.k)) continue;
        if (Array.isArray(o.mv) && o.mv.length && !o.mv.includes(a.mv.name)) return false;
        if (
          Array.isArray(o.tg) &&
          o.tg.length &&
          !o.tg.some(t => String(a.mv.name).includes(t) || [].concat(a.mv.tags || []).some(x => String(x).includes(t)))
        )
          return false;
        if (!foeFits(o, m, a)) return false;
        if (o.sb === 'nonstab' && (m.types || []).some(t => t === a.mv.typeEn || t === a.mv.type)) return false;
        if (o.sb === 'stab' && !(m.types || []).some(t => t === a.mv.typeEn || t === a.mv.type)) return false;
      }
      return true;
    };
    /* 11-15 망령 「에리어 이동 해야지!!!」: 자리 바꾸기의 값 — 상대 지시는 자리(left_a …)로 잠기므로, 우리 둘이 자리를 바꾸면 상대 단일기가 옆 아이에게 간다.
     상대마다 우리 중 가장 아프게 칠 수 있는 아이를 노린다고 보고(threatVs), 바꾼 뒤 그 자리에 올 아이가 받을 몫과 견준다 (쓰러짐 덤 0.6 · 전체기는 그대로) */
    const vfr = r => Math.min(r, 1) + (r >= 1 ? 0.6 : 0);
    const swapGain = () => {
      const my = active(sd);
      if (my.length < 2) return 0;
      const [x, y] = my;
      let g = 0;
      for (const f of foes(sd)) {
        let best = null;
        for (const m of [x, y]) {
          const th = threatVs(P2, f, m);
          if (!th.mv || SPREAD.test(th.mv.range || '')) continue;
          const r = th.v / Math.max(1, m.hp.cur);
          if (!best || r > best.r) best = { m, mv: th.mv, r };
        }
        if (!best) continue;
        const o = best.m === x ? y : x;
        const r2 = reach(f, best.mv, o) ? expect(f, best.mv, o) / Math.max(1, o.hp.cur) : 0;
        g += vfr(best.r) - vfr(r2);
      }
      return g;
    };
    /* 「에리어를 이동했을 때 아군 전체의 『X』를 발동」(질투의 아카이브)이 남아 있으면 덤 */
    const archiveBonus = () => {
      let v = 0;
      for (const m of active(sd)) {
        if (m.tid !== tid) continue;
        for (const p of FN.potSrc(m)) {
          const mm = String(p.eff || '').match(/에리어를\s*이동했을\s*때\s*아군\s*전체의\s*『\s*([^』]+?)\s*』/);
          if (!mm) continue;
          const L = FN.limOf(p, m.potUses || {}, m.potTurn || {});
          if (L.left !== null && L.left <= 0) continue;
          v += 0.15 * active(sd).filter(x => FN.potSrc(x).some(q => q && q.name === mm[1].trim())).length;
        }
      }
      return v;
    };
    if (!process.env.NOAREA) {
      const G = swapGain(),
        AB = archiveBonus();
      /* ① 고유 「턴 개시 시 『X』인 아군이 에리어를 이동한다 (② 방/특방 저하)」 — 이득이 저하 몫보다 크면 */
      for (const q of (H.fn.uniqList || H.get('uniqList'))(t)) {
        const e = String(q.p.eff || '');
        const rm = e.match(/턴\s*개시\s*시\s*『\s*([^』]+?)\s*』\s*인\s*아군이\s*에리어를\s*이동한다/);
        if (!rm || (q.left !== null && q.left <= 0)) continue;
        const k = 'u|' + tid + '|' + q.p.name;
        if (PU[k] === T0 || (PU[k] === T0 - 1 && /【\s*탈진\s*】/.test(e))) continue;
        const al = mine.filter(x => (FN.rolesOf ? FN.rolesOf(x).includes(rm[1]) : false) || FN.potSrc(x).some(z => z && z.name === rm[1]));
        if (!al.length || active(sd).length < 2) continue;
        const dm = e.match(/「\s*방\s*\/\s*특방\s*」\s*을\s*저하\s*\(\s*([\d.]+)\s*배\s*\)/);
        const cost = dm ? al.reduce((a, x) => a + Math.min(1, topThreat(P2, x).v / Math.max(1, x.hp.cur)) * (1 / +dm[1] - 1) * 0.6, 0) : 0;
        if (G + AB - cost < 0.15) continue;
        PU[k] = T0;
        try {
          await (H.fn.fireSpecial || H.get('fireSpecial'))(tid, al[0].id, 'uq', q.p.name, 'free');
          await flush(2);
        } catch (err) {}
      }
      /* ② 우선도 있는 자리 바꾸기 변화기(사이드체인지): 이득이 크고, 그 아이의 이번 공격이 크게 아깝지 않으면 바꿔 낸다 */
      if (G >= 0.45)
        for (const m of mine) {
          const a = acts.find(x => x.m.id === m.id);
          if (!a || a.sw || !a.mv) continue;
          const sc = FN.numberedMoves(C().mons[m.id] || m).find(
            x => x.cat === '변화' && /^「우선도」\+\d+\.\s*에리어를 이동한다/.test(String(x.eff || ''))
          );
          if (!sc) continue;
          if (m.lastMove && m.lastMove.name === sc.name && +m.lastMove.turn === T0 - 1) continue;
          const own = a.mv.cat === '변화' ? 0 : Math.max(0, ...foes(sd).map(f => vfr(expect(m, a.mv, f) / Math.max(1, f.hp.cur))));
          if (own >= G) continue;
          a.mv = sc;
          a.tg = null;
          a.targets = [];
          a.prot = 0;
          const ct = C().cmds || {};
          if (ct[tid] && ct[tid].mons) ct[tid].mons[m.id] = { move: sc._i, targets: [] };
          if (H.logOn) W.OM_APP.sysLog(`(지시) ${m.name} 『${sc.name}』 — 자리를 바꿔 상대 공격을 옆 아이에게 (이득 ${G.toFixed(2)})`, 'battle');
          break;
        }
    }
    const dexLeft = () => {
      const L = ((W.OM_APP.ST.state.dex || {})[tid] || {}).list || [];
      return foes(sd).some(f => !L.includes(f.id));
    };
    const drawsFire = ops => (ops || []).some(o => o && o.k === 'state' && o.state === '날따름');
    const want = (cls, m, ops) =>
      cls === 'dex'
        ? dexLeft()
        : cls === 'open' || cls === 'foe'
          ? true
          : cls === 'buff'
            ? attacking(m) && (!ops || mvOk(ops, m)) && !(drawsFire(ops) && danger(m))
            : cls === 'def'
              ? danger(m)
              : cls === 'heal'
                ? m.hp.cur < m.hp.max * 0.5
                : false;
    /* 11-15 「데이터 해석」: 우리 편 포텐셜 · 고유가 해석을 조건으로 쓰면(「해석된 상대」 · 「해석했을 때」) 『포켓몬 도감』(지시 랭크 횟수 · 【사전】)으로 필드의 아직 안 본 상대 중 가장 위협적인 아이를 본다 · 해석하는 포텐셜(구문 「해석」)도 그때 */
    {
      const DX = W.OM_DEX_UI;
      const st = W.OM_APP.ST.state;
      const D = (st.dex || {})[tid] || { used: 0, list: [] };
      const teamTxt = [
        ...Object.values(C().mons)
          .filter(x => x.tid === tid)
          .flatMap(x => FN.potSrc(x).map(q => String((q && q.eff) || ''))),
        ...(t.unique || []).map(u => String(u.eff || ''))
      ].join('\n');
      const needDex = /해석된\s*상대|데이터\s*해석했을\s*때|해석했을\s*때에만/.test(teamTxt);
      const L0 = ((W.OM_DB.const || {}).lists || {}).list_pokedex_count || { E: 0, D: 0, C: 0, B: 1, A: 2, AA: 2, AAA: 2, S: 2 };
      const dmax = +(
        L0[
          String((t.ranks || {})['지시'] || '')
            .replace(/[+\-]/g, '')
            .trim()
        ] || 0
      );
      if (DX && needDex && (+D.used || 0) < dmax) {
        const fo = foes(sd)
          .filter(f => !(D.list || []).includes(f.id))
          .sort((a, c) => Math.max(c.stats[1], c.stats[3]) - Math.max(a.stats[1], a.stats[3]))[0];
        if (fo)
          try {
            await DX.analyze(tid, fo.id, {});
            await flush(1);
          } catch (err) {}
      }
    }
    /* 11-15: 그때그때 타입 — 고유 「턴 종료 시까지 아군을 대상의 「타입 1」로」(찰나의 모작): 크게 위협받는 아이가 그 상대의 타입1 이 되면 그 공격이 덜 들어갈 때 */
    const effV = (mt, tys) => {
      try {
        return +W.OM_BATTLE.effectiveness([mt], { types: tys }).value;
      } catch (e) {
        return 1;
      }
    };
    for (const q of (H.fn.uniqList || H.get('uniqList'))(t)) {
      const e = String(q.p.eff || '');
      if (!/아군을\s*대상의\s*「\s*타입\s*1\s*」\s*로\s*만든다/.test(e) || (q.left !== null && q.left <= 0)) continue;
      const k = 'u|' + tid + '|' + q.p.name;
      if (PU[k] === T0 || (PU[k] === T0 - 1 && /【\s*탈진\s*】/.test(e))) continue;
      let bt = null;
      for (const x of mine) {
        if (FN.syncLock && FN.syncLock(C(), x, e)) continue;
        /* 11-15 【동조】 — 같은 역할 대치가 있는 아이만 */ const th = topThreat(P2, x);
        if (!th.mv || !th.f || th.v < x.hp.cur * 0.5) continue;
        const mt = th.mv.typeEn || th.mv.type;
        const t1 = (th.f.types || [])[0];
        if (!t1 || t1 === '-') continue;
        const now = effV(
            mt,
            (x.types || []).filter(z => z && z !== '-')
          ),
          nw = effV(mt, [t1]);
        if (nw < now) {
          const g = ((now - nw) * th.v) / Math.max(1, x.hp.cur);
          if (!bt || g > bt.g) bt = { x, f: th.f, g };
        }
      }
      if (!bt) continue;
      PU[k] = T0;
      H.pickHint = bt.f.id;
      try {
        await (H.fn.fireSpecial || H.get('fireSpecial'))(tid, bt.x.id, 'uq', q.p.name, 'free');
        await flush(1);
      } catch (err) {}
      H.pickHint = null;
    }
    /* 고유 */
    /* 11-15 10:50 로르 『무시할 수 없는 독창성』 「【자동】【탈진】/아군이 내보내는 타입 비일치 「혼돈의물감」의 대미지가 2배」: 계기 말 없이 기술 · 비자속으로만 묶인 강화는 웹툴에 「낼 때」 걸이가 없다 — 이번 턴 그 기술을 내는 아군이 있을 때 고른다 (탈진은 연달아 안 씀) */
    const atkTied = (e, a) =>
      /【\s*자동\s*】/.test(splitTag(e).head) &&
      /【\s*(탈진|소진)\s*】/.test(splitTag(e).head) &&
      !TRIG.test(
        splitTag(e)
          .body.slice(0, 60)
          .replace(/【[^】]*】/g, '')
      ) &&
      a &&
      (a.ops || []).length &&
      (a.ops || []).every(
        o => o && ['boost', 'mult'].includes(o.k) && ((Array.isArray(o.mv) && o.mv.length) || o.sb || (Array.isArray(o.tg) && o.tg.length))
      );
    for (const q of (H.fn.uniqList || H.get('uniqList'))(t)) {
      const e = String(q.p.eff || '');
      const a0 = FX.autoOf({ tid }, 'pot', q.p.name);
      const AT = atkTied(e, a0);
      if (uniqWhen(e)) continue;
      if (!(manualTag(e) || AT) || (q.left !== null && q.left <= 0)) continue;
      const k = 'u|' + tid + '|' + q.p.name;
      if (PU[k] === T0 || (PU[k] === T0 - 1 && /【\s*탈진\s*】/.test(e))) continue;
      const a = a0;
      if (!a || !a.ops || !a.ops.length || a.manual) continue;
      const cls = opsClass(a.ops);
      if (!cls) continue;
      if (AT) {
        const ms = mine.filter(x => attacking(x) && mvOk(a.ops, x));
        if (!ms.length) continue;
        PU[k] = T0;
        try {
          await (H.fn.fireSpecial || H.get('fireSpecial'))(tid, ms[0].id, 'uq', q.p.name, 'free');
          await flush(1);
        } catch (err) {}
        continue;
      }
      const m = cls === 'heal' ? mine.slice().sort((x, y) => x.hp.cur / x.hp.max - y.hp.cur / y.hp.max)[0] : mine.find(x => attacking(x)) || mine[0];
      if (!want(cls, m)) continue;
      if (needsTime(e)) {
        if (timeLeft(tid) <= 0) continue;
        await spendTime(tid);
      }
      PU[k] = T0;
      try {
        await (H.fn.fireSpecial || H.get('fireSpecial'))(tid, m.id, 'uq', q.p.name, 'free');
        await flush(1);
      } catch (err) {}
    }
    /* 전용 · 포켓몬 포텐셜 */
    for (const m0 of mine) {
      const m = C().mons[m0.id];
      if (!m || !m.entry || !alive(m)) continue;
      for (const p of FN.potSrc(m)) {
        const e = String(p.eff || '');
        if (!manualTag(e) && !/아군의\s*「\s*타입\s*2\s*」\s*와\s*같은/.test(e)) continue;
        const k = 'p|' + m.id + '|' + p.name;
        if (PU[k] === T0) continue;
        const L = FN.limOf(p, m.potUses || {}, m.potTurn || {});
        if (L.left !== null && L.left <= 0) continue;
        if ((H.fn.potOffWhy || H.get('potOffWhy'))(m, p.name)) continue;
        /* 11-15: 「이번 턴 「X」가 아군의 「타입2」와 같은 타입이 된다」(당신도 모르는 당신) — 이번 턴 X 를 내고, 그 타입이 대상에게 잘 들 때 */
        const mA = e.match(/이번\s*턴\s*「([^」]+)」\s*(?:이|가)\s*아군의\s*「\s*타입\s*2\s*」/);
        if (mA) {
          const act = acts.find(z => z.m.id === m.id && z.mv && z.mv.name === mA[1].trim());
          const al = active(sd).find(z => z.id !== m.id && ((z.types || [])[1] || '-') !== '-');
          if (!act || !al || !act.tg) continue;
          let ev = 1;
          try {
            ev = +W.OM_BATTLE.effectiveness([al.types[1]], act.tg).value;
          } catch (err) {}
          if (ev <= 1) continue;
          PU[k] = T0;
          try {
            await (H.fn.potMark || H.get('potMark'))(m.id, p.name);
            await FN.fireAuto(m.id, 'pot', p.name, { manual: 1, quiet: true });
          } catch (err) {}
          await flush(1);
          continue;
        }
        const a = FX.autoOf(m, 'pot', p.name);
        if (!a || !a.ops || !a.ops.length || a.manual) continue;
        const cls = opsClass(a.ops);
        if (!cls || !want(cls, m, a.ops)) continue;
        PU[k] = T0;
        try {
          if (FN.isExcl(m, p)) await (H.fn.fireSpecial || H.get('fireSpecial'))(tid, m.id, 'ex', p.name, 'free');
          else {
            await (H.fn.potMark || H.get('potMark'))(m.id, p.name);
            if (L.mmax != null) {
              const u = Object.assign({}, (C().mons[m.id] || {}).potUses || {});
              u[p.name] = Math.max(0, (u[p.name] == null ? L.mmax : +u[p.name]) - 1);
              await W.OM_APP.set(['battle', 'mons', m.id, 'potUses'], u);
            }
            await FN.fireAuto(m.id, 'pot', p.name, { manual: 1, quiet: true });
          }
          await flush(1);
        } catch (err) {}
      }
    }
  }
  /* 11-14: 턴 종료 · 이후 포텐셜 — 【N/시】 · 【탈진】 · 【소진】 횟수를 지킨다 (예전엔 『탈착술』 【1/시】이 매 턴 돌았다). 랭크 초기화(reset)는 내 랭크 합이 마이너스일 때만 */
  async function endPot(x) {
    const m = C().mons[x.m.id];
    if (!m || !m.entry || !alive(m)) return;
    const au = FX.autoOf(m, 'pot', x.name);
    if (!au || !au.ops || !au.ops.length || au.manual) return;
    if (au.ops.some(o => o && o.k === 'freeswitch') && !freeSwitchTo(m, x.name)) return;
    const p = FN.potSrc(m).find(q => q && q.name === x.name);
    if (p) {
      const L = FN.limOf(p, m.potUses || {}, m.potTurn || {});
      if (L.left !== null && L.left <= 0) return;
      if (au.ops.some(o => o && o.k === 'reset')) {
        const rs = Object.values(m.rank || {}).reduce((a, v) => a + (+v || 0), 0);
        if (rs >= 0) return;
      }
      if (L.max != null) {
        await (H.fn.potMark || H.get('potMark'))(m.id, p.name);
        if (L.mmax != null) {
          const u = Object.assign({}, (C().mons[m.id] || {}).potUses || {});
          u[p.name] = Math.max(0, (u[p.name] == null ? L.mmax : +u[p.name]) - 1);
          await W.OM_APP.set(['battle', 'mons', m.id, 'potUses'], u);
        }
      }
    }
    await FN.fireAuto(m.id, 'pot', x.name, { quiet: true });
  }
  /* 12-22 망령 「야생, 미궁, 칙령 호령 등은?」: 턴 종료 후보에서 포텐셜만 돌리고 특성(『공주님』 ② 회복) · 트레이너 고유(미궁 『일렁이는 마력』 「3」 배수 턴)를 건너뛰었다.
     특성은 웹툴 endAutoTrait(묻지 않고 거는 것) 그대로, 고유는 야생이거나 【자동】인 것만 */
  async function endCand(x, step) {
    if (x.kind === 'pot') return endPot(x);
    if (x.kind === 'trait') {
      const m = C().mons[x.m.id];
      if (m && m.entry && alive(m)) await H.get('endAutoTrait')(Object.assign({}, x, { m }), step, ['sim', C().turn, step, x.m.id, x.name].join('|'));
    } else if (x.kind === 'uq' && (isWildT(x.m.tid) || /【\s*자동\s*】/.test(String(x.eff || '')))) {
      await H.get('fireSpecial')(x.m.tid, x.m.id, 'uq', x.name, 'free');
    } else if (x.kind === 'uq' && (uniqWhen(x.eff) || {}).when === 'end') {
      for (const foe of foes(T(x.m.tid).side)) await uniqReact(T(x.m.tid).side, 'end', foe, word => !!(foe.states || {})[FX.stEn(word)]);
    }
    await flush(1);
  }
  /* ---- 야생의 『주인의 칙령』 · 『주인의 호령』 · 【사전】 포텐셜 (12-22 망령 「야생, 미궁, 칙령 호령 등은?」) ----
    야생은 본능으로 움직이지만 이 둘은 GM 이 쥔 지시라 상황을 보고 쓴다. 횟수는 웹툴 fillWildAtStart 가 채운다(【1/시】). 언제 쓰는지는 시뮬 판단 */
  const WILD_BOSS_RE = /^(와일드 보스|디멘션 보스)$/;
  const isBossMon = m => FN.potSrc(m).some(p => p && WILD_BOSS_RE.test(String(p.name || '').trim()));
  const wildCan = (tid, kind, key) => FN.pN(C(), tid, kind + '_' + key) > 0;
  /* 턴 앞: 『주인의 칙령』【사전】 — 누군가 이번 턴 HP 의 절반(보스는 0.3) 넘게 잃을 것 같을 때 */
  async function wildBefore(tid) {
    const mine = active(T(tid).side).filter(m => m.tid === tid);
    const taker = mine.find(m => !isOld(m));
    for (const m of mine) await wildPrePot(m);
    if (!taker) return;
    if (!wildCan(tid, 'order', 'retreat')) return;
    const hurt = mine.some(m => dangerOf(m) >= m.hp.cur * (isBossMon(m) ? 0.3 : 0.5));
    if (hurt) await fire(tid, taker.id, 'order', 'retreat');
  }
  /* 【사전】 「소지품을 파괴하고 「특성 : X」를 발동」(샹델라 『책은 마법의 양식』) — 부술 소지품이 있을 때 한 번 */
  async function wildPrePot(m) {
    for (const p of FN.potSrc(m)) {
      if (!/【\s*사전\s*】/.test(String(p.eff || ''))) continue;
      const auto = FX.autoOf(m, 'pot', p.name);
      const ops = (auto && auto.ops) || [];
      if (!ops.some(o => o && o.k === 'traitfire')) continue;
      const left = FN.limOf(p, m.potUses || {}, m.potTurn || {});
      const need = (String(p.eff).match(/「소지품\s*:\s*([^」]+)」\s*을?\s*파괴/) || [])[1] || '';
      const held = [m.item, ...(m.items2 || []).map(x => x && x.item)].some(n => n && String(n).includes(need));
      if ((left.left !== null && left.left <= 0) || !held) continue;
      await (H.fn.potMark || H.get('potMark'))(m.id, p.name);
      if (left.mmax != null) {
        const uses = Object.assign({}, (C().mons[m.id] || {}).potUses || {});
        uses[p.name] = Math.max(0, (uses[p.name] == null ? left.mmax : +uses[p.name]) - 1);
        await W.OM_APP.set(['battle', 'mons', m.id, 'potUses'], uses);
      }
      await FN.fireAuto(m.id, 'pot', p.name, { manual: 1, quiet: true });
      await flush(1);
    }
  }
  /* 『주인의 호령』 회복의 값: 한 마리가 되찾는 HP 몫(최대 1/3) 의 합 — 「아군 전체」로 바꿔 주는 포켓몬(풍요의 약사 · 웹툴 horyeongRule)이 있으면 모두 */
  const healGain = m => Math.min(1 / 3, 1 - m.hp.cur / m.hp.max);
  function wildHealPick(mine, wide) {
    if (wide) {
      const worth = mine.reduce((sum, m) => sum + healGain(m), 0) >= 0.5 || mine.some(m => isBossMon(m) && m.hp.cur <= m.hp.max * 0.5);
      return worth ? mine.find(m => !isOld(m)) : null;
    }
    return (
      mine.filter(m => !isBossMon(m) && !isOld(m) && m.hp.cur < m.hp.max * 0.45).sort((x, y) => x.hp.cur / x.hp.max - y.hp.cur / y.hp.max)[0] || null
    );
  }
  /* 『주인의 호령』 능력(1.5배): 『보스』 아닌 아군이 이번 턴 1.5배면 쓰러뜨리거나, 1.5배면 버틸 때 */
  function wildPowerPick(mine, acts) {
    const minions = mine.filter(m => !isBossMon(m) && !isOld(m));
    const kills = acts.find(a => minions.some(m => m.id === a.m.id) && a.mv && a.tg && alive(a.tg) && a.v < a.tg.hp.cur && a.v * 1.5 >= a.tg.hp.cur);
    if (kills) return kills.m;
    return minions.find(m => {
      const threat = topThreat('C', m).v;
      return threat >= m.hp.cur && threat / 1.5 < m.hp.cur;
    });
  }
  /* 능력 · 회복은 한 횟수를 같이 쓴다 */
  /* ---- 『지령』의 효과를 늘 바꾸는 고유 (12-22 모의전 — 아야메 『마녀를 지목하다.』: 지령 = 「정면」을 이번 턴 「타입 : 악」으로) ----
     능력 지령으로는 못 쓰므로, 바뀐 타입에 우리 공격이 더 잘 드는 상대가 정면일 때만 쓴다 */
  let witching = false;
  const typedAs = (m, ko) => Object.assign({}, m, { types: [W.OM_STATS.typeEn(ko)], typesKo: [ko], type3: '' });
  async function standingCommand(tid, mine, acts) {
    const p = FN.standingChg(T(tid));
    const ty = (String(p.eff).match(/「\s*타입\s*[:：]\s*([^」]+?)\s*」(?:으로|로)\s*만든다/) || [])[1];
    if (!ty || cmdUsed(tid)) return;
    const key = Object.keys(T(tid).orderCount || {}).find(k => /^command_/.test(k) && +T(tid).orderCount[k] > 0);
    if (!key) return;
    const side = T(tid).side;
    const worth = m => {
      const foe = foes(side).find(x => x.entry === m.entry);
      if (!foe || (T(tid).chgHit || []).includes(foe.id)) return 0;
      const turned = typedAs(foe, ty);
      return acts
        .filter(a => a.m.side === side && a.mv && a.mv.cat !== '변화' && a.tg && a.tg.id === foe.id)
        .reduce(
          (sum, a) => sum + (Math.min(foe.hp.cur, rawExpect(a.m, a.mv, turned)) - Math.min(foe.hp.cur, rawExpect(a.m, a.mv, foe))) / foe.hp.max,
          0
        );
    };
    const best = mine.map(m => ({ m, v: worth(m) })).sort((a, c) => c.v - a.v)[0];
    if (!best || best.v <= 0.05) return;
    witching = true;
    await fire(tid, best.m.id, 'command', key.slice(8));
    witching = false;
  }
  async function wildCommand(tid, acts) {
    if (!wildCan(tid, 'command', 'attack') || cmdUsed(tid)) return;
    const mine = active(T(tid).side).filter(m => m.tid === tid);
    const rule = FN.horyeongRule(C().mons, T(tid));
    const healed = wildHealPick(mine, rule.wide);
    if (healed && (await fire(tid, healed.id, 'command', 'defense'))) return;
    if (rule.noPower) return;
    const buffed = wildPowerPick(mine, acts);
    if (buffed) await fire(tid, buffed.id, 'command', 'attack');
  }
  /* 새 로직 ⑤: 단순 6령(C) — 이번 턴 효과가 확실한 쪽부터: 공격 +1 로 쓰러뜨림이 되는 아이 > 방어 +1 로 버티게 되는 아이 > HP 40% 아래 회복 > 가장 센 공격수 (11-14) */
  async function cmdNewC(tid, mine, myActs, guarded) {
    const t = T(tid);
    const ck = k => cmdLeft(t, k);
    const open = mine.filter(m => !guarded.has(m.id));
    for (const a of myActs.slice().sort((x, y) => y.v - x.v)) {
      if (!a.tg || !alive(a.tg)) continue;
      const k = a.mv.cat === '특수' ? 'specialattack' : 'attack';
      if (ck(k) && a.v < a.tg.hp.cur && a.v * 1.5 >= a.tg.hp.cur && (await fire(tid, a.m.id, 'command', k))) return;
    }
    for (const m of open) {
      const th = topThreat('C', m);
      if (!th.mv) continue;
      const k = th.mv.cat === '특수' ? 'specialdefense' : 'defense';
      if (ck(k) && th.v >= m.hp.cur && th.v / 1.5 < m.hp.cur && (await fire(tid, m.id, 'command', k))) return;
    }
    {
      const w = mine.filter(m => canHeal(m) && m.hp.cur < m.hp.max * 0.4).sort((a, c) => a.hp.cur / a.hp.max - c.hp.cur / c.hp.max)[0];
      if (w && ck('heal') && (await fire(tid, w.id, 'command', 'heal'))) return;
    }
    if (process.env.HOLDCMD) return;
    for (const a of myActs.slice().sort((x, y) => y.v - x.v)) {
      const k = a.mv.cat === '특수' ? 'specialattack' : 'attack';
      if (ck(k) && (await fire(tid, a.m.id, 'command', k))) return;
    }
    await cmdGuard(tid, open, ck);
  }
  /* 12-22 모의전에서 찾음: 올릴 공격 지령이 다 떨어지면 남은 방어 지령을 쥔 채 졌다 — 이번 턴 HP 의 3할 넘게 맞을 아이에게 쓴다 */
  async function cmdGuard(tid, mine, ck) {
    const hits = mine
      .map(m => ({ m, th: topThreat('C', m) }))
      .filter(x => x.th.mv && x.th.v >= x.m.hp.cur * 0.3)
      .sort((x, y) => y.th.v / y.m.hp.cur - x.th.v / x.m.hp.cur);
    for (const x of hits) {
      const k = x.th.mv.cat === '특수' ? 'specialdefense' : 'defense';
      if (ck(k) && (await fire(tid, x.m.id, 'command', k))) return;
    }
  }
  /* ---- 결과 기록 ---- */
  const kos = [];
  const turnsLog = [];
  const used = {};
  const markKo = before => {
    for (const m of Object.values(C().mons)) {
      const was = before[m.id];
      if (was > 0 && !alive(m)) kos.push({ name: m.name, side: m.side, turn: C().turn, by: m._by || '' });
    }
  };
  const hpMap = () => {
    const o = {};
    for (const m of Object.values(C().mons)) o[m.id] = m.hp.cur;
    return o;
  };
  /* 12-22 【동조】: 웹툴은 화면을 그릴 때마다 대치를 보고 발동할지 묻는다(syncWatch) — 시뮬은 화면이 없으니 자리가 바뀔 만한 때에 부르고 「예」로 답한다.
     방에서 가져온 던전(opt.sync)만 켠다 — 다른 시험의 예전 결과가 흔들리지 않게 */
  const syncLook = async () => {
    if (!opt.sync) return;
    await FN.syncWatch(FN.ctx(), C());
    await flush();
  };
  /* ---- 선발 → 시합 개시 ---- */
  /* 11-15 05시: 선발은 양쪽이 동시에 · 서로 모르고 고른다 — 예전엔 오른쪽이 왼쪽 선발을 보고 맞춤 선발을 골라 같은 팀끼리도 오른쪽이 65% 이겼다 */
  const fought = new Set();
  const LS = { left: pickIn('left', fmt), right: pickIn('right', fmt) };
  for (const sd of ['left', 'right']) {
    const L = LS[sd];
    /* 11-15 05시: 「【준비】/「에리어 : A」에 등장 예약 한다」(흐림게르드 『선봉 거인』) — 그 에리어에 선발로 */
    for (const m of bench(sd).concat(L)) {
      const p = FN.potSrc(m).find(q => q && /【\s*준비\s*】[^「]*「에리어\s*:\s*([AB])」에\s*등장\s*예약/.test(String(q.eff || '')));
      if (!p) continue;
      const ix = String(p.eff).match(/「에리어\s*:\s*([AB])」에\s*등장\s*예약/)[1] === 'A' ? 0 : 1;
      if (ix >= L.length) continue;
      const j = L.indexOf(m);
      if (j === ix) continue;
      if (j >= 0) {
        L[j] = L[ix];
        L[ix] = m;
      } else {
        /* 11-15: 그 자리에 있던 아이는 밀어내지 않고 다른 자리로 — 가장 덜 원하던(뒤) 아이가 빠진다 (흐림게르드가 A 로 오면서 나인테일이 빠지던 것) */ L.splice(
          ix,
          0,
          m
        );
        L.length = Math.min(L.length, fmt);
      }
    }
    for (let i = 0; i < L.length; i++) await FN.enterMon(L[i].id, AREAS[i], { sys: true, noAuto: true });
  }
  if (opt.stage) {
    /* 12-22 던전 필드 효과(방에서 가져온 던전): 웹툴 encounter 처럼 야생 쪽 필드로 깔고 전개 구문을 돌린다 */
    const foe = C().trainers[C().sides.right.trainers[0]];
    await W.OM_APP.set(['battle', 'field', 'stage'], require('./room_dungeon.js').stageOf(opt.stage, foe.id, foe.name));
    await FN.fieldAuto('deploy');
  }
  await FN.startBattle();
  await flush();
  await syncLook();
  await lookAround();
  if (!process.env.NOPVP && !Object.keys(C().trainers || {}).some(isWildT)) await W.OM_APP.set(['battle', 'pvp'], true);
  /* 11-15 05시: 학생끼리 = PVP (유대 버티기 시합 중 한 번 — 웹툴 bondBand) */ if (FN.faintWatch) await FN.faintWatch();
  let turn = 0;
  while (turn < maxT) {
    if (!active('left').length || !active('right').length) break;
    await FN.setPhase(1);
    await flush();
    turn = +C().turn || turn + 1;
    const hp0 = hpMap();
    await syncLook();
    await lookAround();
    for (const m of active('left').concat(active('right'))) fought.add(m.id);
    /* 11-02 「상비약」: 턴 개시 때 아군 1체의 상태 이상 하나를 치유 (주된 상태 이상이 있는 가장 앞 포켓몬) */
    if (H.cards) {
      const MJ = ['Sleep', 'Paralysis', 'Freeze', 'Burn', 'Toxic', 'Poison'];
      const m = active('left').find(x => MJ.some(k => (x.states || {})[k]));
      if (m && FG.cardTake(H, 'cure', turn, m.tid)) {
        const nb0 = FN.snap(),
          nb = FN.snap(nb0);
        const x = nb.mons[m.id];
        if (x) {
          x.states = Object.assign({}, x.states);
          for (const k of MJ) delete x.states[k];
          await FN.saveBattle(nb0, nb);
        }
      }
    }
    for (const tid of Object.keys(C().trainers)) if (isWildT(tid)) await wildBefore(tid);
    /* 1. 지시 */
    const acts = [];
    const plans = { left: new Map(), right: new Map() };
    const cmds = {};
    swTaken.clear();
    /* 11-14 망령 「D 도 완전 저능아는 아니야 — C 랑 비슷한데 종종 실수」: 새 로직에서 D 는 C 처럼 두되, 트레이너마다 턴마다 DERR(기본 1/4) 확률로 「실수 턴」 — 그 턴은 필드의 한 마리가 옛 D 로직(눈앞 상대에게 세 보이는 공격)으로 고름. DSLIPALL=1 이면 트레이너 전체가 옛 D 로직(4식 포함) */
    const DERR = process.env.DERR != null ? +process.env.DERR : 0.1;
    /* 11-15 03:37 망령 「D 실수는 매 턴 10% 정도로」 */ const SLIP = {};
    const SLIPM = {};
    for (const tid of Object.keys(C().trainers))
      if (POLS[tid] === 'D' && rng() < DERR) {
        SLIP[tid] = 1;
        if (process.env.DSLIPALL) continue;
        const mm = Object.values(C().mons).filter(x => x.tid === tid && x.hp.cur > 0 && x.entry != null && active(T(tid).side).includes(x));
        if (mm.length) SLIPM[mm[Math.floor(rng() * mm.length)].id] = 1;
      }
    for (const sd of ['left', 'right']) {
      const p0 = active(sd)[0] || { tid: '' };
      const J =
        AI(sd) && polOf(p0) !== 'wild' && !(polOf(p0) === 'D' && SLIP[p0.tid] && process.env.DSLIPALL)
          ? ENVS('JOLD', sd)
            ? chooseJoint(sd)
            : chooseJoint2(sd)
          : null;
      for (const m of active(sd)) {
        if (resting(m)) continue;
        if (J && J.has(m.id) && J.get(m.id).sw) {
          acts.push({ sd, m, sw: J.get(m.id).sw });
          continue;
        }
        const sw = J && J.has(m.id) && !process.env.NEWSW && process.env.SWKO !== 'both' ? null : wantSwitch(sd, m);
        if (sw) {
          acts.push({ sd, m, sw });
          continue;
        }
        if (locked(m)) continue;
        const stk = sleepTalkPick(m);
        if (stk) {
          acts.push(Object.assign({ sd, m }, stk));
          continue;
        }
        let a = null;
        if (J && J.has(m.id) && !SLIPM[m.id]) {
          const j = J.get(m.id);
          a = j;
          if (!j.prot && !(m.states || {}).Taunt && !process.env.NOSTAT) {
            const sp = statusPlan(sd, m, polOf(m), foes(sd), j, J);
            if (process.env.SPDBG && new RegExp(process.env.SPDBG).test(m.name))
              console.error(
                'SP',
                C().turn,
                m.name,
                j.prot ? 'prot' : j.sw ? 'sw' : j.mv && j.mv.name,
                j.v | 0,
                j.tg && j.tg.hp.cur,
                sp && sp.why,
                sp && sp.score
              );
            if (sp && sp.score > j.v / Math.max(1, j.tg.hp.cur)) a = { mv: sp.mv, tg: sp.tg, v: 0, status: sp.why };
          }
        } else a = choose(sd, m, plans[sd]);
        if (a) acts.push(Object.assign({ sd, m }, a));
      }
    }
    for (const a of acts) {
      const tid = a.m.tid;
      cmds[tid] = cmds[tid] || { mons: {} };
      if (a.sw) cmds[tid].mons[a.m.id] = { move: 'switch', switch: a.sw.id, targets: [] };
      else {
        const tg = a.tg ? [a.tg.side + '_' + a.tg.entry] : [];
        const r = String(a.mv.range || '');
        const dt = FN.defaultTargets(C(), a.m.id, String(a.mv._i));
        const targets = r === '1체' || r === '' ? tg : dt.length ? dt : tg;
        cmds[tid].mons[a.m.id] = { move: a.mv._i, targets };
        a.targets = targets;
      }
    }
    {
      const nb = C();
      nb.cmds = cmds;
    }
    /* 새 로직: 손으로 쓰는 포텐셜 (【사전】 · 【선행】 — 지시 단계 · 턴 개시) */
    /* 11-15 05시: 지령 · 포텐셜 · 4식 6령을 늘 왼쪽 먼저 처리하면 오른쪽이 왼쪽 것을 보고 고르게 되어 거울전에서 오른쪽이 65% — 턴마다 순서를 굴린다 */
    const TORD = Object.keys(C().trainers);
    if (!process.env.NOFLIP && rng() < 0.5) TORD.reverse();
    for (const tid of TORD) if (AI(sideOfTid(tid))) await potsNew(tid, acts);
    await lookAround();
    /* 6령 · 4식 선행 (트레이너마다) */
    for (const tid of TORD) {
      if (isWildT(tid)) {
        await wildCommand(tid, acts);
        continue;
      }
      const pol = POLS[tid];
      const t = T(tid);
      const mine = active(t.side).filter(m => m.tid === tid && !isOld(m));
      if (!mine.length) continue;
      const myActs = acts.filter(a => a.m.tid === tid && a.mv && a.mv.cat !== '변화' && !isOld(a.m));
      if (FN.standingChg(t)) await standingCommand(tid, mine, acts);
      else if (AI(t.side) && (pol === 'C' || !mastery(tid)) && !cmdUsed(tid)) {
        await cmdNewC(
          tid,
          mine,
          myActs.filter(a => !edictEats(a, acts)),
          new Set(acts.filter(guards).map(a => a.m.id))
        );
      } else if (pol === 'C') {
        const th = mine
          .map(m => Object.assign(topThreat('C', m), { m }))
          .filter(x => x.mv && x.v >= x.m.hp.cur * 0.6)
          .sort((a, c) => c.v / c.m.hp.cur - a.v / a.m.hp.cur)[0];
        const tired = mine.filter(m => m.hp.cur < m.hp.max * 0.4)[0];
        let done = false;
        if (th) done = await fire(tid, th.m.id, 'command', th.mv.cat === '특수' ? 'specialdefense' : 'defense');
        if (!done && tired) done = await fire(tid, tired.id, 'command', 'heal');
        if (!done && myActs.length) {
          const a = myActs.sort((x, y) => y.v - x.v)[0];
          await fire(tid, a.m.id, 'command', a.mv.cat === '특수' ? 'specialattack' : 'attack');
        }
      }
      /* 4식: 위험한 아이 하나 (D 35% · C 45% · B 본 위협 ≥ HP · A 그리고 60%) — 위협이 필중기면 버텨라 */
      if (AI(t.side)) {
        await ordersNew(tid, pol === 'D' && !(SLIP[tid] && process.env.DSLIPALL) ? 'C' : pol, mine, acts);
        continue;
      }
      for (const m of mine) {
        if (acts.some(a => a.m === m && a.sw)) continue;
        const threat = topThreat(pol === 'D' ? 'C' : pol, m);
        const ratio = m.hp.cur / m.hp.max;
        const need =
          pol === 'D'
            ? ratio < 0.35
            : pol === 'C'
              ? ratio < 0.45
              : pol === 'B'
                ? threat.mv && threat.v >= m.hp.cur
                : threat.mv && threat.v >= m.hp.cur && ratio < 0.6;
        if (!need) continue;
        const ks = ordKeys(T(tid));
        const cat = threat.mv ? threat.mv.cat : '';
        const sure = isSure(threat.mv);
        const k =
          !sure && cat === '물리' && ks.includes('retreat')
            ? 'retreat'
            : !sure && cat === '특수' && ks.includes('dodge')
              ? 'dodge'
              : ks.includes('endure')
                ? 'endure'
                : null;
        if (!k) continue;
        if (await fire(tid, m.id, 'order', k)) break;
      }
    }
    await lookAround();
    /* 2. 순서 (웹툴 computeOrder) + 숙달민첩 ② */
    await FN.computeOrder();
    await flush(1);
    {
      let flip = false;
      for (const tid of TORD) {
        if (flip || isWildT(tid) || !mastery(tid) || cmdUsed(tid) || !cmdLeft(T(tid), 'speed')) continue;
        const ord = C().order || [];
        for (const a of acts.filter(x => x.m.tid === tid && x.mv && x.mv.cat !== '변화' && x.tg && !isOld(x.m))) {
          const me = ord.findIndex(o => o.mid === a.m.id),
            it = ord.findIndex(o => o.mid === a.tg.id);
          if (it < 0 || me < 0 || it > me) continue;
          if (ord[it].prio !== ord[me].prio || ord[it].change || ord[me].change) continue;
          if (a.v >= a.tg.hp.cur && ord[me].speed * 1.5 > ord[it].speed && threatVs(POLS[tid], a.tg, a.m).v >= a.m.hp.cur * 0.5) {
            if (await fire(tid, a.m.id, 'command', 'speed')) {
              flip = true;
              break;
            }
          }
        }
      }
      if (flip) {
        await FN.computeOrder();
        await flush(1);
      }
    }
    /* 3. 행동 (순서대로) */
    /* 11-26 망령 「턴 중 스피드/우선도가 변동되면 즉시 행동 순서 갱신」(웹툴 orderWatch · resortOrder): 차례마다 스피드 · 우선도 지문(orderSig)을 다시 보고,
     바뀌었으면 아직 안 한 차례만 웹툴 resortOrder 로 다시 줄 세운다. 턴 도중 순서 길이가 바뀐 때(붙은 추가 행동)는 예전처럼 처음 순서 그대로 */
    let ORD = (C().order || []).slice();
    const ordSig = () => {
      try {
        return FN.orderSig ? FN.orderSig(C()) : '';
      } catch (e) {
        return '';
      }
    };
    let OSIG = ordSig();
    const ordResort = async oi => {
      if (!FN.resortOrder || !FN.orderSig) return;
      const s2 = ordSig();
      if (s2 === OSIG) return;
      OSIG = s2;
      const b = C();
      const live = b.order || [];
      if (live.length !== ORD.length || live.some((x, i) => x.mid !== ORD[i].mid)) return;
      const p0 = b.phase,
        i0 = b.orderIdx;
      b.phase = 3;
      b.orderIdx = oi - 1;
      try {
        await FN.resortOrder({ auto: true });
        await flush(1);
      } catch (e) {
      } finally {
        const b2 = C();
        b2.phase = p0;
        b2.orderIdx = i0;
      }
      const nl = C().order || [];
      if (nl.length === ORD.length) ORD = nl.slice();
    };
    /* 12-07 망령 「시뮬레이터 업데이트」: 턴 도중 웹툴 addXact 가 행동 순서 끝에 붙인 추가 행동(구문 「추가행동」 계기 · 등장 · 손 발동)도 그 턴에 한다 — 전엔 처음 순서만 돌아 빠졌다 */
    /* 「바로 다음 차례」로 끼운 것(웹툴 comboXact — 무희 · 뒤이어 내는 포텐셜)은 다음 차례 자리에, 나머지는 끝에 */
    const ordXact = next => {
      const has = new Set(ORD.filter(x => x.xact).map(x => x.mid + '|' + x.xact));
      let ins = 0;
      for (const x of C().order || []) {
        if (!x || !x.xact || has.has(x.mid + '|' + x.xact)) continue;
        has.add(x.mid + '|' + x.xact);
        if (x.combo) ORD.splice(next + ins++, 0, x);
        else ORD.push(x);
      }
    };
    /* 12-07 웹툴처럼 행동 처리 동안은 phase 3 · orderIdx = 지금 차례 — 웹툴 함수(바로 다음 칸에 끼우는 추가 행동 · 차례 확인)가 지금 차례를 바로 본다. 끝나면 되돌린다 */
    const ordAt = o => {
      const b = C();
      const li = (b.order || []).findIndex(x => x && x.mid === o.mid && (x.xact || '') === (o.xact || ''));
      b.phase = 3;
      if (li >= 0) b.orderIdx = li;
    };
    const PH0 = C().phase;
    for (let oi = 0; ordXact(oi), oi < ORD.length; oi++) {
      if (oi > 0) await ordResort(oi);
      const o = ORD[oi];
      ordAt(o);
      const m = C().mons[o.mid];
      if (!m || !m.entry || !alive(m)) continue;
      if (+(m.states || {}).Recharge === 1 || locked(m)) {
        const planned = acts.find(x => x.m.id === o.mid);
        if (o.xact || !(planned && planned.sw)) {
          W.OM_APP.sysLog(`(차례) ${m.name} — ${resting(m) ? '반동으로 쉰다' : H.get('misagA1')(C(), m)}`, 'battle');
          continue;
        }
      }
      /* 11-15 11시 「추가 행동」(행동 순서 xact — 『네 마리의 용』 4배수 턴 가장 마지막 「드래곤옐」 · 「가장 마지막에 「X」에 의한 추가 행동」): 지금까지 그 자리의 원래 지시(공격)를 한 번 더 했다 → 적힌 기술로 (웹툴 openAttack xact 와 같다) */
      if (o.xact) {
        const own = FN.numberedMoves(m).find(x => (FN.mvNameEq ? FN.mvNameEq(x.name, o.move) : x.name === o.move));
        const mvO = !own && W.OM_IMPORT ? W.OM_IMPORT.move(o.move, false) : null;
        if (!own && !(mvO && mvO.cat)) continue;
        const mv = own || mvO;
        let tg = (o.targets || []).filter(s => {
          const [sd, ar] = s.split('_');
          return !!FN.entered(C(), sd)[ar];
        });
        if (!tg.length) {
          const r = String(mv.range || '');
          const dt = own ? FN.defaultTargets(C(), m.id, String(own._i)) : [];
          if (dt.length && !(r === '1체' || r === '')) tg = dt;
          else if (mv.cat !== '변화' || /^1체$|^$/.test(r)) {
            const fs = foes(m.side);
            const f =
              mv.cat === '변화' ? null : fs.sort((x, y) => expect(m, mv, y) / Math.max(1, y.hp.cur) - expect(m, mv, x) / Math.max(1, x.hp.cur))[0];
            if (f) tg = [f.side + '_' + f.entry];
          }
        }
        W.OM_APP.sysLog(`【추가 행동】 ${m.name} 『${mv.name}』 — ${o.xact}`, 'battle');
        /* 12-15: 웹툴이 행동 순서에 끼운 추가 행동(반사 공격 refl · 잠든 채 skipSt)의 인자 그대로 공격 창을 연다 */
        await FG.attack(H, W, m.id, -1, tg, {
          open: Object.assign({ mvName: mv.name, by: o.xact, rangeDone: 1, skipSt: o.skipSt || '' }, o.refl ? { refl: o.refl } : {})
        });
        await flush();
        await gmChores();
        markSeen(m, mv.name);
        if (!active('left').length || !active('right').length) break;
        continue;
      }
      const a = acts.find(x => x.m.id === o.mid);
      if (!a) continue;
      if (a.sw) {
        if (!alive(a.sw) || a.sw.entry) continue;
        const area = m.entry;
        await FN.exitMon(m.id, { sys: true, noAsk: true });
        await FN.enterMon(a.sw.id, area, { sys: true, how: '통상 교대' });
        await flush();
        await syncLook();
        await lookAround();
        continue;
      }
      /* 대상이 쓰러졌으면 남은 상대 (3-3) */
      let targets = (a.targets || []).filter(s => {
        const [sd, ar] = s.split('_');
        const d = FN.entered(C(), sd)[ar];
        return !!d;
      });
      if (!targets.length && a.mv.cat !== '변화') {
        const fs = foes(m.side);
        if (fs.length) targets = [fs[0].side + '_' + fs[0].entry];
      }
      /* 숙달 ② 명중굴림 전 (2-4): 아군 공격 · 상대 방어 */
      if (a.mv.cat !== '변화') {
        const tg0 = targets
          .map(s => {
            const [sd, ar] = s.split('_');
            return FN.entered(C(), sd)[ar];
          })
          .filter(Boolean)
          .find(d => d.side !== m.side);
        if (tg0) {
          const DF = tg0.flags || {};
          const dodged = ((DF.dodgePhys && a.mv.cat === '물리') || (DF.dodgeSpec && a.mv.cat === '특수')) && !isSure(a.mv);
          const wasted = dodged || !!(tg0.states || {}).Protect;
          const tidA = m.tid;
          if (!wasted && !isWildT(tidA) && mastery(tidA) && !cmdUsed(tidA) && !isOld(m) && !edictStops(m, a.mv, tg0)) {
            const v = expect(C().mons[m.id], a.mv, tg0);
            if (v < tg0.hp.cur && v * 1.5 >= tg0.hp.cur) await fire(tidA, m.id, 'command', a.mv.cat === '특수' ? 'specialattack' : 'attack');
            else if (POLS[tidA] === 'A' && v >= tg0.hp.cur && +a.mv.acc && +a.mv.acc < 100 && cmdLeft(T(tidA), 'accuracy'))
              await fire(tidA, m.id, 'command', 'accuracy');
          }
          const tidD = tg0.tid;
          if (!wasted && !isWildT(tidD) && mastery(tidD) && !cmdUsed(tidD) && !isOld(tg0)) {
            const v = expect(C().mons[m.id], a.mv, C().mons[tg0.id]);
            if (v >= tg0.hp.cur && v / 1.5 < tg0.hp.cur) await fire(tidD, tg0.id, 'command', a.mv.cat === '특수' ? 'specialdefense' : 'defense');
            else if (POLS[tidD] === 'A' && v >= tg0.hp.cur && !isSure(a.mv) && cmdLeft(T(tidD), 'evasion'))
              await fire(tidD, tg0.id, 'command', 'evasion');
          }
        }
      }
      /* 11-14 「차지」: 아직 안 모았으면 이번 턴은 모으기 — 반무적 상태 · 「차지할 때」 랭크 (웹툴 openAttackPre ① 과 같다) */
      {
        const mm = C().mons[m.id];
        if (CHG_RE.test(String(a.mv.eff || '')) && !charged(mm, a.mv)) {
          if (chargeSkip(mm, a.mv)) {
            if (FN.HAS && FN.HAS(mm, '파워풀허브') && !(FN.wxNow && String(a.mv.eff).includes(FN.wxNow(C()) || '@@')))
              await FN.itemConsume(mm.id, false, '파워풀허브');
          } else {
            const vk = FN.chargeVanish ? FN.chargeVanish(a.mv) : '';
            const x = clone(mm);
            x.states = Object.assign({}, x.states || {});
            if (vk) x.states[vk] = 2;
            const tg0 = targets
              .map(s => {
                const [sd, ar] = s.split('_');
                return FN.entered(C(), sd)[ar];
              })
              .find(d => d && d.side !== mm.side);
            x.charge = { mv: a.mv.name, turn: +C().turn || 0, tg: tg0 ? tg0.id : '' };
            const cr = String(a.mv.eff).match(/「차지」할 때 「([^」]+?)\s*:\s*\+(\d)」/);
            if (cr) {
              const K = { 공격: 'attack', 방어: 'defense', 특공: 'specialattack', 특방: 'specialdefense', 스피드: 'speed' };
              for (const nm of cr[1].split('/')) {
                const k = K[nm.trim()];
                if (k) x.rank[k] = Math.min(6, (+x.rank[k] || 0) + +cr[2]);
              }
            }
            await W.OM_APP.setDiff(['battle', 'mons', mm.id], mm, x, 1);
            W.OM_APP.sysLog(`【차지】 ${mm.name} 『${a.mv.name}』 — 모으기${vk ? ' · 「' + (FN.stKoU ? FN.stKoU(vk) : vk) + '」' : ''}`, 'battle');
            markSeen(m, a.mv.name);
            continue;
          }
        }
      }
      const before = hpMap();
      const statesBefore = statesMap();
      /* 12-15: 모은 기술의 차지 해제 · 마지막 기술(lastMove · consec) · 자기 교대(유턴)는 웹툴 공격 창 「적용」이 한다 — 교대해 들어올 포켓몬은 H.switchPick 이 고른다 */
      await FG.attack(H, W, m.id, a.mv._i, targets, {});
      await flush();
      await gmChores();
      markSeen(m, a.mv.name);
      if (a.mv.ext) await extUsed(m, a.mv);
      await uniqAfter(m, a.mv, before, statesBefore);
      await traitOnHit(m, before);
      for (const id in before) if (before[id] > 0 && C().mons[id] && !alive(C().mons[id])) C().mons[id]._by = m.name;
      if (Object.keys(before).some(id => before[id] > 0 && !alive(C().mons[id]))) await syncLook();
      if (!active('left').length || !active('right').length) break;
    }
    C().phase = PH0;
    /* 4. 턴 종료: 「가장 마지막」 · 「턴 종료 시」 포텐셜 → 웹툴 turnEnd → 「턴 종료 이후」 · 숙달회복 ② */
    for (const step of ['last', 'end']) {
      for (const x of FN.endCands(C(), step)) await endCand(x, step);
    }
    for (const tid of TORD) {
      if (isWildT(tid) || !mastery(tid) || cmdUsed(tid) || !cmdLeft(T(tid), 'heal')) continue;
      const w = active(T(tid).side)
        .filter(m => m.tid === tid && !isOld(m) && canHeal(m) && m.hp.cur <= m.hp.max * 0.5)
        .sort((a, c) => a.hp.cur / a.hp.max - c.hp.cur / c.hp.max)[0];
      if (w) await fire(tid, w.id, 'command', 'heal');
    }
    {
      const ub = C();
      for (const tid in ub.cmds || {}) {
        const x = (ub.cmds[tid] || {}).fired || {};
        for (const mid in x) {
          const f = x[mid] || {};
          used[tid] = used[tid] || { order: 0, command: 0 };
          if (f.order) used[tid].order++;
          if (f.command) used[tid].command++;
        }
      }
    }
    await gmEndHeal();
    await FN.turnEnd();
    await flush();
    await gmChores();
    for (const x of FN.endCands(C(), 'after')) await endCand(x, 'after');
    markKo(hp0);
    /* 5. 빈자리 채우기 (죽어내밀기) */
    for (const sd of ['left', 'right']) {
      const ent = FN.entered(C(), sd);
      for (const ar of AREAS) {
        if (ent[ar]) continue;
        const nx = pickIn(sd, 1)[0];
        if (!nx) continue;
        await FN.enterMon(nx.id, ar, { sys: true, how: '죽어내밀기' });
        await flush();
        await lookAround();
      }
    }
    turnsLog.push({ turn, hp: hpMap() });
    if (!Object.values(C().mons).some(m => m.side === 'left' && alive(m)) || !Object.values(C().mons).some(m => m.side === 'right' && alive(m)))
      break;
  }
  const fb = C();
  const winner = !Object.values(fb.mons).some(m => m.side === 'right' && alive(m))
    ? 'left'
    : !Object.values(fb.mons).some(m => m.side === 'left' && alive(m))
      ? 'right'
      : 'draw';
  const mo = m => ({
    id: m._oid || m.id,
    tid: m.tid,
    name: m.name,
    hp: Math.max(0, m.hp.cur),
    max: m.hp.max,
    states: Object.keys(m.states || {}).filter(k => m.states[k]),
    item: m.item || '',
    itemUsed: m.itemUsed || null,
    potUses: m.potUses || null,
    fought: fought.has(m.id),
    dealt: 0,
    taken: 0
  });
  const to = sd =>
    Object.fromEntries(
      Object.values(fb.trainers)
        .filter(t => t.side === sd)
        .map(t => [t.id, { name: t.name, pol: POLS[t.id], used: used[t.id] || { order: 0, command: 0 }, oc: t.orderCount || {} }])
    );
  const raid = Object.values(fb.mons)
    .filter(m => m.raid && +m.raid.phase > 0)
    .flatMap(m => Array.from({ length: +m.raid.phase }, (_, i) => ({ name: m.name, phase: i + 1 })));
  /* 왼쪽 결과는 원래 id 로 (던전이 시트에 되돌려 쓴다) */
  const left = Object.values(fb.mons)
    .filter(m => m.side === 'left')
    .map(mo);
  return {
    winner,
    turns: turn,
    kos,
    raid,
    left,
    right: Object.values(fb.mons)
      .filter(m => m.side === 'right')
      .map(mo),
    trainers: { left: to('left'), right: to('right') },
    log: opt.log ? H.logs.slice() : [],
    asked: H.asked
  };
}
module.exports = { runBattle, mkRng, POL };
