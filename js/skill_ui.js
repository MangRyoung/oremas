/* ---------- 스킬 체크 v4 (10-29 망령 「다 뜯어 고치자」 · 룰북 「스킬 체크」 장) ----------
   판정: 2d6 + 트레이너 자질(D 0 · C 1 · B 2 · A 3 · AA 4) + 포켓몬 종족값 랭크(59 이하 0 · 60 1 · 90 2 · 110 3 · 140 4) + 적합(최대 +3) ± 상황 ≥ 목표치.
   목표치 쉬움 8 · 보통 10 · 어려움 12 · 매우 어려움 15. 결과 실패 · 성공 · 대성공(6·6 또는 목표 + cfg.crit). 1·1 은 언제나 실패.
   보정은 ± 숫자와 두 번 굴리기(2d6 을 두 번, 합이 높은/낮은 쪽)만. 대결 판정: 상대도 2d6 + 보정, 동점은 막는 쪽.
   포켓몬: RP 장면 = 동행(트레이너마다 1체, 통솔 A 이상 2체) · 던전 · 배틀 = 필드(배틀 중이면 에리어에 나온 포켓몬, 아니면 지정한 cfg.fieldMax 체). 없으면 혼자.
   적합: GM 이 제시한 타입 +1 · 기술 또는 특성 +1 · 기타(GM 인정) +1.
   실패: 판정한 트레이너 상태 한 단계 (건강 → 부상(될 때 6령 1 소실 · 판정 −1) → 중상(될 때 4식 1 소실 · 판정 불리) → 빈사(장면 참가 불가, 장면 끝에 중상)).
         포켓몬과 굴렸으면 그 포켓몬이 GM 의 패널티 묶음도 받는다.
   커버: 판정하지 않은 동행 · 필드 포켓몬(cfg.coverBall 이면 볼 안도)이 최대 HP cfg.coverHp 대미지를 받고 그 한 단계를 없던 일로. 패널티 묶음은 못 막는다.
   특화(자질 A 이상): 지시 묘수(실패 뒤 다시 굴리기, 세션 A 1 · AA 2) · 육성 강인함(부상 −1 무시) · 통솔 동행 2체 · 능력 초상 능력(혼자 2d6 + 자질×2, 휴식 사이 A 1 · AA 2).
   휴식: 긴 · 중간 · 숨돌리기 (11-12 짧은 휴식 없앰). 상태 단계 회복 긴 2 · 중간 1 · 숨돌리기 0. 덱 연동: 설정의 「상태 카드」를 그 트레이너 손패에 붙인다 (GM 화면이 sync).
   장면(offer.scene): rp = 동행 포켓몬 · field = 필드 포켓몬 · solo = 트레이너만 (11-01) — 포켓몬 없이 2d6 + 자질(± 상황 · GM 이 인정한 「기타」 적합 +1). 종족값 · 타입 · 기술 · 특성 적합 없음, 커버 없음. 초상 능력은 그대로.
   누가 굴리나(offer.who, 11-01): all = 전원 각자 (기본 · 예전 제시) · rep = 대표 1명 — 대상 중 누구든 한 명(또는 GM 이 그 사람 대신)이 먼저 굴리면 그 결과가 모두의 결과.
         다른 사람은 굴리지 못하고 「대표 ○○ 가 굴렸다」를 본다. 실패 단계 · 패널티 · 경계도는 굴린 대표에게만 한 번. 던전 방 체크(대표 고르기 · 일행 전원에게 대표 1명)는 rep.
   상태: state.skill = {cfg, rest:{long,mid,short,breath}, presets:[], penPresets:[], offer, trainers:{tid:{myosu,sup,inj 0~3,comp:[mid]}}, res:{tid:{...}}, hist:[]} */
'use strict';
window.OM_SKILL_UI = (() => {
  const A = () => window.OM_APP,
    S = () => window.OM_STATS,
    DB = () => window.OM_DB || {};
  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const $ = (s, r) => (r || document).querySelector(s);
  const SK = ['지시', '육성', '통솔', '능력'];
  const SK_HINT = { 지시: '머리를 쓰는 일', 육성: '신체를 쓰는 일', 통솔: '대화 · 교섭 · 위압', 능력: '기술과 이능' };
  const BASE = ['HP', '공격', '방어', '특공', '특방', '스피드'];
  const BASE_HINT = ['꾸준히 하는 지구력', '물리적인 파괴력', '물리적인 방어력', '계산력 · 지능', '정신력 · 멘탈리티', '순간의 민첩성'];
  const BASE_OF = { 지시: 3, 육성: 1, 통솔: 4, 능력: 3 }; /* 예전 제시(종족값 없음)를 열 때 기본 짝 */
  const DIFF = [
    [8, '쉬움'],
    [10, '보통'],
    [12, '어려움'],
    [15, '매우 어려움']
  ];
  const TIER = { easy: 8, normal: 10, hard: 12, vhard: 15 };
  const NPC = [
    [0, '없음'],
    [1, '일반인', 0],
    [2, '일반 트레이너', 2],
    [3, '숙련 트레이너', 4],
    [4, '『두목』', 6],
    [9, '직접', null]
  ];
  const LAD = { E: 0, D: 0, C: 1, B: 2, A: 3, AA: 4, AAA: 4, S: 4 };
  const RKN = ['D', 'C', 'B', 'A', 'AA'];
  const TYPES = [
    '노말',
    '불꽃',
    '물',
    '전기',
    '풀',
    '얼음',
    '격투',
    '독',
    '땅',
    '비행',
    '에스퍼',
    '벌레',
    '바위',
    '고스트',
    '드래곤',
    '악',
    '강철',
    '페어리'
  ];
  /* 결과 칸: 예전 다섯 칸 번호를 그대로 쓴다 (mecard · rp_ui 가 ri 로 색을 고른다) — 1 실패 · 3 성공 · 4 대성공 */
  const RES = ['실패', '실패', '성공', '성공', '대성공'];
  const COL = ['#7a1020', '#8a1c2b', '#1f7a4a', '#1f7a4a', '#1a6ad8'];
  const STEP = ['건강', '부상', '중상', '빈사'];
  const STEPC = ['#1f7a4a', '#8a6a12', '#8a1c2b', '#3a0a12'];
  const RK = [
    ['attack', '공격'],
    ['defense', '방어'],
    ['specialattack', '특공'],
    ['specialdefense', '특방'],
    ['speed', '스피드'],
    ['accuracy', '명중'],
    ['evasion', '회피'],
    ['critical', '급소']
  ];
  const CFG0 = {
    crit: 4,
    injPen: 1,
    injOc: 1,
    injOo: 1,
    coverOn: 0,
    coverHp: '1/4',
    coverN: 1,
    coverBall: 0,
    fieldMax: 1,
    myosuA: 1,
    myosuAA: 2,
    supA: 1,
    supAA: 2,
    penAuto: 1,
    stepFail: 1,
    cards: { deck: '', c1: '', c2: '', c3: '' }
  };
  const KINDS = [
    ['long', '긴 휴식', '대대적'],
    ['mid', '중간 휴식', '반쯤'],
    ['breath', '숨돌리기', '가벼움']
  ]; /* 11-12 03:31 망령: 짧은 휴식 없앰 (옛 short 는 applyRest 가 mid 로) */ /* 10-28 망령: 중간 휴식 추가 */
  /* inou = 초상 능력 횟수 회복 · inj_n = 상태 단계 회복 (10-29 망령: 긴 2 · 중간 · 짧은 1 · 숨돌리기 0 → 11-12 03:28 짧은 0) · 숨돌리기는 11-12 부터 빈사를 일으키지 않는다 (revive 0) */
  const REST0 = {
    long: {
      hp: 'full',
      revive: 1,
      revive_hp: 'full',
      cure_ab: 1,
      cure_sp: 1,
      pot_pk_n: 'all',
      ord_n: 'all',
      pot_tr_n: 'all',
      inou: 1,
      inj_n: 2,
      key_n: '0',
      card_n: 'reset'
    },
    /* 10-28 망령 「짧은 휴식이 저 정도고 긴 휴식이 전부면 중간 휴식은 적절하게」 — 전원 HP 1/2 · 빈사는 HP 1/4 · 상태 회복 · 파티 4식 2 · 6령 3 · 포텐셜 1씩 */
    mid: {
      hp: '1/2',
      hp_one: 0,
      revive: 1,
      revive_hp: '1/4',
      cure_ab: 1,
      cure_sp: 1,
      pot_pk_n: '1',
      ord_n: '0',
      ord_po: 2,
      ord_pc: 3,
      pot_tr_n: '1',
      inou: 1,
      inj_n: 1,
      key_n: '0',
      card_n: '2'
    },
    /* 10-28 망령(시뮬 맞춤): 짧은 휴식 = 전원 HP 1/4 · 빈사는 HP 1 · 상태 회복 · 파티 전체 4식 1 · 6령 1 / 11-05 03:11 망령 「짧은 휴식에 상태 이상을 빼자」: 상태 이상(독 · 화상 · 마비 · 잠듦 · 얼음)은 고치지 않는다 — 은열쇠 「정화」 몫. 상태 변화는 그대로 고침 */
    short: {
      hp: '1/4',
      hp_one: 1,
      revive: 1,
      revive_hp: '1',
      cure_ab: 0,
      cure_sp: 1,
      pot_pk_n: '0',
      ord_n: '0',
      ord_po: 1,
      ord_pc: 1,
      pot_tr_n: '0',
      inou: 1,
      inj_n: 0,
      key_n: '0',
      card_n: '0'
    } /* 11-12 03:28 망령: 짧은 휴식 = 트레이너마다 가장 다친 1체 HP 1/4 · 상태 단계 회복 없음 (「붕대와 진통제」 · 「기운 북돋우기」 몫을 뺏지 않게) */,
    /* 10-28 22시 망령: 숨돌리기 = 가장 다친 1체 HP 1/4 + 파티 6령 1 / 11-05 03:30 트레이너마다 가장 다친 1체 · 던전 배틀이 끝나면 숨돌리기 (dungeon_ui 돌아가기 창) / 11-05 03:16 망령 「숨돌리기에 6령을 주지 말고, 대신 부활 HP 1」: 6령 없음 · 빈사는 HP 1 로 */
    breath: {
      hp: '1/4',
      hp_one: 1,
      revive: 1,
      revive_hp: '1',
      cure_ab: 0,
      cure_sp: 0,
      pot_pk_n: '0',
      ord_n: '0',
      ord_po: 0,
      ord_pc: 0,
      pot_tr_n: '0',
      inou: 0,
      inj_n: 0,
      key_n: '0',
      card_n: '0'
    }
  }; /* 11-01 은열쇠: card_n = 휴식 박자 드로우 (긴 = 손패 · 버린 카드를 섞고 다시 · 중간 2 · 짧은 1 · 숨돌리기 0). key_n(예전 은열쇠 자원)은 끔 */
  /* 체크 제시 예시 (자주 쓰는 모양). 「저장」으로 내 것을 더할 수 있다 */
  const EX = [
    {
      name: '고대 문자 해독 (지시 + 특공 · 어려움 12)',
      o: { v: 4, label: '고대 문자를 해독한다', stat: '지시', base: 3, target: 12, fit: { types: ['에스퍼'], moves: ['사이코키네시스'], abil: [] } }
    },
    {
      name: '설득 · 교섭 (통솔 + 특방 · 보통 10)',
      o: { v: 4, label: '설득 · 교섭', stat: '통솔', base: 4, target: 10, fit: { types: ['페어리'], moves: [], abil: [] } }
    },
    {
      name: '기로 누르기 (통솔 + 공격 · 대결)',
      o: { v: 4, label: '깡패 트레이너를 기로 누른다', stat: '통솔', base: 1, target: 10, npc: 2, fit: { types: ['악'], moves: [], abil: ['위협'] } }
    },
    {
      name: '추격대 따돌리기 (육성 + 스피드 · 보통 10)',
      o: { v: 4, label: '추격대를 따돌린다', stat: '육성', base: 5, target: 10, fit: { types: ['비행'], moves: ['고속이동'], abil: [] } }
    },
    {
      name: '무너지는 바위 받치기 (육성 + 방어 · 어려움 12)',
      o: {
        v: 4,
        label: '무너지는 바위를 받친다',
        stat: '육성',
        base: 2,
        target: 12,
        fit: { types: ['바위'], moves: ['철벽'], abil: [] },
        pen: { fail: { dmg: '1/4', memo: '바위에 깔린다' } }
      }
    },
    {
      name: '밤새 입구 지키기 (육성 + HP · 보통 10)',
      o: { v: 4, label: '밤새 입구를 지킨다', stat: '육성', base: 0, target: 10, fit: { types: ['노말'], moves: ['잠자기'], abil: [] } }
    },
    {
      name: '잠입 (지시 + 스피드 · 어려움 12 · 불리)',
      o: {
        v: 4,
        label: '들키지 않고 잠입',
        stat: '지시',
        base: 5,
        target: 12,
        pm: -1,
        fit: { types: ['고스트', '악'], moves: [], abil: [] },
        pen: { fail: { al: 10, memo: '경계 강화' } }
      }
    },
    {
      name: '철문 비틀기 (능력 + 공격 · 어려움 12)',
      o: { v: 4, label: '잠긴 철문을 비튼다', stat: '능력', base: 1, target: 12, fit: { types: ['격투'], moves: ['바위깨기'], abil: [] } }
    },
    {
      name: '기억 더듬기 (지시 · 트레이너만 · 대표 1명 · 보통 10)',
      o: {
        v: 4,
        label: '예전에 본 문양을 떠올린다',
        stat: '지시',
        base: 3,
        scene: 'solo',
        who: 'rep',
        target: 10,
        fit: { types: [], moves: [], abil: [], etc: '이 지방 출신' }
      }
    }
  ]; /* 11-01 망령 「스킬 체크 — 트레이너만 · 대표 1명 / 전원」 예시 */
  /* 10-24 망령: 패널티 예시 (자주 쓰는 묶음) */
  const PEN_EX = [
    { name: '반동 — 대미지 1/4', p: { dmg: '1/4', memo: '반동으로 휘말린다' } },
    { name: '가벼운 반동 — 대미지 1/8', p: { dmg: '1/8' } },
    { name: '큰 부상 — 대미지 1/2', p: { dmg: '1/2', memo: '크게 다쳤다' } },
    { name: '독에 노출', p: { st: 'Poison', memo: '독 안개를 들이마셨다' } },
    { name: '화상', p: { st: 'Burn' } },
    { name: '혼란', p: { st: 'Confusion', cnt: 3, memo: '정신이 아득해진다' } },
    { name: '잠듦 (지쳐 쓰러짐)', p: { st: 'Sleep' } },
    { name: '기세가 꺾임 — 공격 · 특공 −1', p: { rk: { attack: -1, specialattack: -1 } } },
    { name: '발이 묶임 — 스피드 −1', p: { rk: { speed: -1 } } },
    { name: '고유 포텐셜 1회 소모', p: { pot: { who: 'tr', name: '', n: 1 } } },
    { name: '경계 강화 (경계도 +10)', p: { al: 10, memo: '경계 강화' } },
    { name: '흔적을 남김 (서술)', p: { memo: '흔적을 남겼다 — 추적당할 수 있다' } },
    { name: '시간 지체 (서술)', p: { memo: '시간이 지체된다 — 다음 장면이 한 시간대 늦어진다' } }
  ];
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  const st = () => A().ST.state.skill || {};
  const cfg = () => {
    const c = Object.assign({}, CFG0, st().cfg || {});
    c.cards = Object.assign({}, CFG0.cards, c.cards || {});
    return c;
  };
  const restCfg = k => Object.assign({}, REST0[k] || REST0.long, (st().rest || {})[k] || {});
  const trs = () => Object.assign({}, (A().ST.state.roster || {}).trainers || {});
  const mons = () => (A().ST.state.roster || {}).mons || {};
  const bmons = () => {
    const b = A().ST.state.battle || {};
    return b.done ? {} : b.mons || {};
  }; /* 10-31: 던전으로 돌아온 배틀(done)은 끝난 것 */
  /* 11-28 배틀에서 바로 휴식: 빌려 쓴 파티의 배틀 포켓몬은 id 가 「자리~시트 id」(rid = 시트 id) — 시트 id 로 배틀 쪽 칸을 찾는다 */
  const bmKey = mid => {
    const B = bmons();
    return B[mid] ? mid : Object.keys(B).find(k => B[k] && B[k].rid === mid) || '';
  };
  const bmOf = mid => bmons()[bmKey(mid)];
  /* 11-28 망령 「4식 6령은 파티 단위로 묶여 있을 땐 같이 회복을 공유」: 시트 트레이너 → 배틀에서 그 4식 6령을 쥔 트레이너 (빌려 쓴 파티 srcTid · 함께 지시 mates) */
  const bTrOf = tid => {
    const T2 = (liveB() || {}).trainers || {};
    if (T2[tid]) return tid;
    const h = Object.values(T2).find(x => x && (x.srcTid === tid || (x.mates || []).some(m => m && m.id === tid)));
    return h ? h.id : '';
  };
  /* 파티 4식 · 6령(ord_po · ord_pc)을 나눠 쓰는 묶음 — 배틀이면 그 배틀 트레이너, 아니면 휴대폰 파티(방 코드), 둘 다 없으면 쉬는 일행 전체 */
  const poolKey = tid => {
    const bid = bTrOf(tid);
    if (bid) return 'b:' + bid;
    const PP = window.OM_PPOOL;
    const code = PP && PP.codeOf ? PP.codeOf(tid) : '';
    return code ? 'p:' + code : '*';
  };
  const liveB = () => {
    const b = A().ST.state.battle || {};
    return b.started && !b.done ? b : null;
  };
  /* 10-31 망령 「2체 3파티가 디폴트」: 4식 · 6령의 가득 값 — 2체 기준이면 고른 것(twoPick)만 (OM_PPOOL.maxOf) */
  const ordMax = (tid, src) => {
    const PP = window.OM_PPOOL;
    if (PP && PP.maxOf) return PP.maxOf(tid, src);
    try {
      return window.OM_ORDERS.fill(src, src.orderBase || 1);
    } catch (e) {
      return {};
    }
  };
  /* 10-31: 2체 기준이면 각성체만 판정 · 동행에 쓴다 (12-21: 서브로 바꿔 나갔으면 서브 각성체 대신 그 서브 — app twoPids) */
  const twoOk = (tid, mid) => {
    const t = trs()[tid],
      m = mons()[mid];
    if (!t || !m) return !!m;
    if (A().teamOf(t)) return A().twoPids(t).includes(mid);
    if (!t.two) return true;
    if (!Object.values(mons()).some(x => x.tid === tid && x.awaken)) return true;
    return A().twoPids ? A().twoPids(t).includes(mid) : !!m.awaken;
  };
  const tsk = tid => {
    const x = Object.assign({ myosu: 0, sup: 0, inj: 0, comp: [], cov: 0 }, (st().trainers || {})[tid] || {});
    x.inj = Math.max(0, Math.min(3, +x.inj || 0));
    if (!Array.isArray(x.comp)) x.comp = [];
    x.tired = [];
    return x;
  };
  /* 12-12 망령 「여기서 특정 트레이너 숨기기 · 실패한다고 꼭 부상 안 입게 · 부상 회복 쉽게」: 체크 목록에서 숨긴 트레이너(skill.trainers[tid].hide) · 실패 시 상태 단계 기본값(cfg.stepFail) */
  const skHidden = tid => !!tsk(tid).hide;
  const noStepDef = () => (+cfg().stepFail ? 0 : 1);
  const keepOnReset = x => ({ comp: (x && x.comp) || [], ...(x && x.hide ? { hide: 1 } : {}) });
  const rankOf = (t, stat) => String(((t || {}).ranks || {})[stat] || '').trim();
  const qLv = (t, stat) => LAD[S().strip(rankOf(t, stat))] ?? 0;
  const baseLv = v => {
    v = +v || 0;
    return v >= 140 ? 4 : v >= 110 ? 3 : v >= 90 ? 2 : v >= 60 ? 1 : 0;
  };
  const baseVal = (m, i) => +((m && m.base) || [])[i] || 0;
  const gm = () => A().ST.role === 'gm';
  const me = () => A().ST.seat;
  const myosuMax = t => {
    const l = qLv(t, '지시');
    return l >= 4 ? +cfg().myosuAA : l >= 3 ? +cfg().myosuA : 0;
  };
  const supMax = t => {
    const l = qLv(t, '능력');
    return l >= 4 ? +cfg().supAA : l >= 3 ? +cfg().supA : 0;
  };
  const tough = t => qLv(t, '육성') >= 3;
  const sgn = n => (n >= 0 ? '+' : '−') + Math.abs(n);
  const av = (img, txt, cls) =>
    `<i class="skav ${cls || ''}" style="${img ? `background-image:url('${cssu(img)}')` : ''}">${img ? '' : esc([...String(txt || '?')][0] || '?')}</i>`;
  const tyCol = ko => {
    try {
      return S().typeColor(S().typeEn(ko));
    } catch (e) {
      return { bg: '#2d3244', fg: '#e8e4da' };
    }
  };
  const stepTxt = n => STEP[Math.max(0, Math.min(3, +n || 0))];
  const frac = (v, s) => {
    s = String(s == null ? '' : s).trim();
    if (s === 'full') return v;
    const m = s.match(/^(\d+)\s*\/\s*(\d+)$/);
    return m ? Math.max(1, Math.floor((v * +m[1]) / +m[2])) : Math.max(0, Math.floor(+s || 0));
  };
  const sdb = () => (DB().states || {}).st || {};
  const stKo = k => (sdb()[k] || {}).ko || k;
  const stList = () =>
    Object.keys(sdb())
      .filter(k => k !== 'Dead')
      .map(k => [k, sdb()[k].ko || k, !!sdb()[k].abn]);
  /* 바뀐 칸만 쓴다 (점검 3-18) — 통째로 쓰면 그 사이 남이 바꾼 칸이 지워진다. 처음이면 통째로 */
  async function setT(tid, patch) {
    const had = !!(st().trainers || {})[tid];
    const cur = tsk(tid);
    delete cur.tired;
    const before = JSON.parse(JSON.stringify(cur));
    const n = Object.assign(cur, patch);
    if (had) await A().setDiff(['skill', 'trainers', tid], before, n, 1);
    else await A().set(['skill', 'trainers', tid], n);
    return n;
  }
  /* 로스터 포켓몬을 고치고 배틀 쪽도 맞춘다 */
  async function putMon(mid, fn) {
    const m = JSON.parse(JSON.stringify(mons()[mid] || null));
    if (!m) return null;
    const nm = JSON.parse(JSON.stringify(m));
    fn(nm, false);
    await A().setDiff(['roster', 'mons', mid], m, nm, 1);
    const bk = bmKey(mid);
    const bm = JSON.parse(JSON.stringify(bmons()[bk] || null));
    if (bm) {
      const nb = JSON.parse(JSON.stringify(bm));
      fn(nb, true);
      await A().setDiff(['battle', 'mons', bk], bm, nb, 1);
    }
    return nm;
  }
  /* 10-26: 시트(로스터) 포켓몬의 지금 HP · 상태는 sheetHp · sheetStates 다 (hp.cur · states 는 배틀 칸 것) */
  const HP = (x, b) => (b ? +(x.hp || {}).cur || 0 : x.sheetHp == null ? x.hp.max : Math.max(0, Math.min(x.hp.max, +x.sheetHp || 0)));
  const setHP = (x, b, v) => {
    if (b) x.hp.cur = v;
    else x.sheetHp = v;
  };
  const STS = (x, b) => (b ? (x.states = x.states || {}) : (x.sheetStates = x.sheetStates || {}));
  const tidyST = (x, b) => {
    if (!b && x.sheetStates && !Object.keys(x.sheetStates).length) delete x.sheetStates;
  };
  const alive = m => {
    if (!m || !m.hp) return false;
    const b = bmons()[m.id];
    if (b && A().ST.state.battle && A().ST.state.battle.started) return HP(b, true) > 0;
    return HP(m, false) > 0 && !(m.sheetStates || {}).Dead;
  };
  async function hpLoss(mid, fracs) {
    const m = mons()[mid];
    if (!m) return 0;
    const loss = frac(m.hp.max, fracs);
    if (!loss) return 0;
    await putMon(mid, (x, b) => {
      setHP(x, b, Math.max(0, HP(x, b) - loss));
    });
    return loss;
  }

  /* ===== 어떤 포켓몬이 판정하나 ===== */
  const SCN = { rp: '동행', field: '필드', solo: '트레이너만' }; /* 11-01 망령 「스킬 체크 — 트레이너만 · 대표 1명 / 전원」: solo = 포켓몬 없이 */
  const isRep = O =>
    !!O &&
    (O.who === 'rep' ||
      O.who ===
        'rand'); /* 11-12 02:03 망령 「다같이 / 대표 1명 / 랜덤 1명」: rand = 제시할 때 대상 중 무작위 한 명(O.pick)만 굴리고 그 결과가 모두의 결과 — 나머지는 대표 1명과 같다 */
  const whoN = v => (v === 'rep' || v === 'rand' ? v : 'all');
  const WHO_KO = { all: '다같이', rep: '대표 1명', rand: '랜덤 1명' };
  const pickN = O => (O && O.who === 'rand' && O.pick ? (trs()[O.pick] || {}).name || '' : '');
  /* 11-01 망령 「은열쇠」: 바친 카드 — skill.trainers.<바친 사람>.bk = {oid 제시 id, to 받는 트레이너 | 'rep'(대표), n, ic, at}. 한 사람 한 장 · 판정 하나에 최대 2장 · 1장당 +1 */
  const BK_MAX = 1; /* 11-01 22:2x 망령: 판정 하나에 바치기 1장 · 바치면 덱 맨 위 1장도 버린다 (deck_ui commit) */
  /* ===== 11-05 은열쇠 세 칸 카드 (sk3) — 체크 효과 카드 · 바치기 (노트 32 2차) =====
    효과 카드: 일행의 스킬(c) 칸 카드 중 「은열쇠 …」 구문이 있는 것. 판정 하나에 1장(누가 내든) — skill.trainers[낸 사람].ek = {oid, to, n, code, arg, at}
    바치기: 🗝 카드 창 「바치기」 → skill.trainers[낸 사람].bk3 = {oid, to, n, ic, at} · 아이콘이 자질과 같으면(★ 는 어느 자질이나) +1 · 판정 하나에 일행 합쳐 1장 · 결과를 보고 붙여도 된다 */
  const R3 = () => window.OM_SK3R,
    FX3 = () => window.OM_SK3FX;
  const s3on = () => {
    const R = R3();
    return !!(R && R.ruleOn && R.ruleOn());
  };
  const s3h = () => (A().ST.state.sk3 || {}).h || {};
  const s3card = (tid, k) => {
    const x = (s3h()[tid] || {})[k || 'c'];
    return x && x.on && x.n ? x : null;
  };
  const s3of = n => {
    try {
      return FX3() ? FX3().of(n) : null;
    } catch (e) {
      return null;
    }
  };
  const EK_PRE = ['체크+1', '체크+2', '종족값바꾸기', '동료포켓몬', '자동성공'];
  function ekFor(tid, O) {
    if (!O) return null;
    const TT = st().trainers || {};
    for (const [by, x] of Object.entries(TT)) {
      const e = x && x.ek;
      if (e && e.oid === O.id && e.to === tid) return Object.assign({ by }, e);
    }
    return null;
  }
  function bk3For(tid, O) {
    if (!O) return null;
    const TT = st().trainers || {};
    for (const [by, x] of Object.entries(TT)) {
      const e = x && x.bk3;
      if (e && e.oid === O.id && e.to === tid) return Object.assign({ by }, e);
    }
    return null;
  }
  const icOfCard = n => {
    const D = window.OM_SK3 && window.OM_SK3.db && window.OM_SK3.db();
    const r = D && D.get(n);
    return String((r || [])[10] || '')
      .split(/[,·\s]+/)
      .filter(Boolean);
  };
  const bk3Fit = (n, stat) => {
    const ic = icOfCard(n);
    return ic.includes('★') || ic.includes(stat);
  };
  function bkFor(tid, O) {
    if (!O) return [];
    const TT = st().trainers || {};
    const L = [];
    for (const [by, x] of Object.entries(TT)) {
      const b = x && x.bk;
      if (!b || b.oid !== O.id) continue;
      if (O.free && Date.now() - (+b.at || 0) > 3 * 3600e3) continue;
      if (b.to === tid || (b.to === 'rep' && isRep(O) && (O.ids || []).includes(tid))) L.push(Object.assign({ by }, b));
    }
    L.sort((a, b) => (+a.at || 0) - (+b.at || 0));
    return L.slice(0, BK_MAX);
  }
  /* 대표 1명 제시에서 이미 굴린 사람 (먼저 굴린 한 명) — 없으면 '' */
  function repRoller(O, R) {
    if (!isRep(O)) return '';
    R = R || st().res || {};
    let b = '';
    for (const id of O.ids || []) {
      const r = R[id];
      if (r && r.offerId === O.id && (!b || (+r.at || 0) < (+R[b].at || 0))) b = id;
    }
    return b;
  }
  function battleField(tid) {
    const B = A().ST.state.battle || {};
    if (!B.started || B.done) return null;
    const L = Object.values(B.mons || {})
      .filter(m => m.tid === tid && m.entry && (+(m.hp || {}).cur || 0) > 0)
      .map(m => m.id)
      .filter(id => mons()[id]);
    return L.length ? L : null;
  }
  const compCap = (tid, scene) =>
    scene === 'solo' ? 0 : scene === 'field' ? Math.max(1, +cfg().fieldMax || 1) : qLv(trs()[tid], '통솔') >= 3 ? 2 : 1;
  /* → {ids, battle(배틀 에리어에서 자동), cap} */
  function compOf(tid, scene) {
    if (scene === 'solo') return { ids: [], battle: false, cap: 0 };
    const cap = compCap(tid, scene);
    const bf = scene === 'field' ? battleField(tid) : null;
    if (bf) return { ids: bf, battle: true, cap };
    const k = tsk(tid);
    const ok = id => mons()[id] && mons()[id].tid === tid && alive(mons()[id]) && twoOk(tid, id);
    const L = k.comp.filter(ok).slice(0, cap);
    /* 11-04 망령 (관사): 스킬 체크 동행을 따로 안 정했으면 던전 동행(walk) 중에서 고른다 — 대표 고르기에서 메이링 · 루시안이 「혼자 3%」로만 나오던 것 */
    if (!L.length) {
      const W = (((A().ST.state.roster || {}).trainers || {})[tid] || {}).walk;
      if (Array.isArray(W)) {
        const wl = W.filter(ok);
        if (wl.length) return { ids: wl, battle: false, cap, walk: true };
      }
    }
    return { ids: L, battle: false, cap };
  }
  /* 동행 지정 (무대 바의 포켓몬 아이콘에서). 10-29 망령 「판정이 나왔을 때 멋대로 동행을 못 바꾸게」 →
    01-02 망령 「동행 설정 GM 아니어도 평범하게 바꿀 수 있도록」: 플레이어도 자기 트레이너 것은 언제나, 제시된 체크를 아직 안 굴린 동안만 잠금 · GM 은 언제나 */
  const pendingFor = tid => {
    const O = st().offer;
    if (!O || !(O.ids || []).includes(tid)) return false;
    {
      const rr = repRoller(O);
      if (rr && rr !== tid) return false;
    }
    if (O.who === 'rand' && O.pick && O.pick !== tid) return false;
    const r = (st().res || {})[tid];
    return !(r && r.offerId === O.id);
  };
  const canComp = tid => gm() || (!!me() && me() === tid);
  function compLock(tid) {
    if (gm()) return '';
    if (!canComp(tid)) return '동행은 그 트레이너 본인과 GM 이 정한다';
    return pendingFor(tid) ? '제시된 체크를 굴리기 전에는 동행을 바꿀 수 없다' : '';
  }
  async function setComp(tid, mid) {
    const t = trs()[tid];
    const m = mons()[mid];
    if (!t || !m || m.tid !== tid) return;
    const lk = compLock(tid);
    if (lk) return A().toast(lk);
    const k = tsk(tid);
    const cap = compCap(tid, 'rp');
    let L = k.comp.filter(x => mons()[x] && alive(mons()[x]));
    if (L.includes(mid)) {
      L = L.filter(x => x !== mid);
    } else {
      if (!alive(m)) return A().toast('쓰러진 포켓몬은 동행할 수 없다');
      if (!twoOk(tid, mid)) return A().toast(A().teamOf(trs()[tid]) ? '이번 편성에 없는 포켓몬이다' : '2체 기준 — 각성체만 동행할 수 있다');
      L.push(mid);
      if (L.length > cap) L = L.slice(-cap);
    }
    await setT(tid, { comp: L });
    A().sysLog(`${t.name} 동행: ${L.map(x => mons()[x].name).join(', ') || '없음'}`, 'battle', { skComp: { tid, mids: L } });
  }
  /* 적합: 제시한 타입 하나라도 → +1, 기술 또는 특성 → +1 (기타는 굴릴 때 고른다) */
  function fitOf(m, O) {
    const F = (O && O.fit) || {};
    const out = [];
    if (!m) return out;
    if ((F.types || []).length && (m.typesKo || []).some(t => F.types.includes(t))) out.push('타입');
    const pw = +F.pow || 0;
    const mv =
      (m.moves || []).find(x => (F.moves || []).includes(x.name)) ||
      (pw > 0 ? (m.moves || []).find(x => (+x.pow || 0) >= pw && (!F.powType || x.type === F.powType || S().typeKo(x.typeEn) === F.powType)) : null);
    if (mv) out.push('기술 「' + mv.name + '」');
    else if ((F.abil || []).includes(m.ability)) out.push('특성 「' + m.ability + '」');
    return out;
  }
  const fitTxt = O => {
    const F = (O && O.fit) || {};
    const L = [];
    if (O && O.scene === 'solo') return F.etc ? '기타 ' + F.etc : '';
    if ((F.types || []).length) L.push('타입 ' + F.types.join('·'));
    if ((F.moves || []).length) L.push('기술 ' + F.moves.join('·'));
    if (+F.pow) L.push(`${F.powType ? F.powType + ' ' : ''}기술 위력 ${+F.pow} 이상`);
    if ((F.abil || []).length) L.push('특성 ' + F.abil.join('·'));
    if (F.etc) L.push('기타 ' + F.etc);
    return L.join(' / ');
  };

  /* ===== 판정 계산 ===== */
  /* ch = {how:'mon'|'alone'|'super', mid, etc(기타 적합), bonus} → {parts:[[이름,값]], mod, tw(두 번 굴리기 −1 · 0 · 1)} */
  function calcOf(tid, O, ch) {
    const t = trs()[tid];
    const k = tsk(tid);
    const C = cfg();
    const parts = [];
    const q = qLv(t, O.stat);
    if (ch.how === 'super') parts.push([`초상 능력 · 능력 ${RKN[q]} ×2`, q * 2]);
    else {
      parts.push([`${O.stat} ${rankOf(t, O.stat) || 'D'}`, q]);
      if (ch.how === 'mon') {
        const m = mons()[ch.mid];
        if (m) {
          const bv = baseVal(m, O.base);
          parts.push([`${m.name} ${BASE[O.base]} ${bv}`, baseLv(bv)]);
          const f = O.free ? Array.from({ length: Math.min(3, +O.fitN || 0) }, () => '선언') : fitOf(m, O);
          if (ch.etc) f.push('기타');
          const fit = Math.min(3, f.length);
          if (fit) parts.push([O.free ? '적합 (선언)' : `적합 ${f.join(' · ')}`, fit]);
        }
      } else if (ch.how === 'alone' && O.scene === 'solo' && ch.etc) parts.push(['적합 기타', 1]);
    } /* 11-01 망령 「스킬 체크 — 트레이너만 · 대표 1명 / 전원」: 트레이너만은 GM 이 인정한 기타 적합만 */
    if (+O.pm) parts.push([+O.pm > 0 ? '유리' : '불리', +O.pm]);
    const ek = O && !O.free ? ekFor(tid, O) : null;
    const ekIgn = !!(ek && ek.code === '체크+1' && ek.by === tid && k.inj >= 1); /* 11-05 역경: 내가 부상 이상이면 패널티 무시 +2 */
    if (k.inj === 1 && +C.injPen && !ekIgn) parts.push([tough(t) ? '부상 (강인함으로 무시)' : '부상', tough(t) ? 0 : -+C.injPen]);
    if (ek) {
      if (ek.code === '체크+1') parts.push([`카드 「${ek.n}」${ekIgn ? ' · 부상 패널티 무시' : ''}`, ekIgn ? 2 : 1]);
      else if (ek.code === '체크+2') parts.push([`카드 「${ek.n}」`, /목표12/.test(ek.arg || '') && !O.npc && +O.target < 12 ? 0 : 2]);
      else if (ek.code === '종족값바꾸기' && ch.how === 'mon') {
        const m = mons()[ch.mid];
        if (m) {
          let bi = O.base,
            bv = baseVal(m, O.base);
          for (const i of [3, 4, 5]) {
            const v = baseVal(m, i);
            if (baseLv(v) > baseLv(bv)) {
              bi = i;
              bv = v;
            }
          }
          const ix = parts.findIndex(p => String(p[0]).startsWith(m.name + ' '));
          if (ix >= 0 && bi !== O.base) parts[ix] = [`${m.name} ${BASE[bi]} ${bv} (「${ek.n}」)`, baseLv(bv)];
        }
      }
    }
    {
      const b3 = O && !O.free ? bk3For(tid, O) : null;
      if (b3) parts.push([`바침 「${b3.n}」${b3.by !== tid ? ' · ' + ((trs()[b3.by] || {}).name || '') : ''}`, bk3Fit(b3.n, O.stat) ? 1 : 0]);
    }
    if (+ch.bonus) parts.push(['추가 보정', +ch.bonus]);
    for (const b of bkFor(tid, O))
      parts.push([
        `카드 「${b.n}」${b.by !== tid ? ' · ' + ((trs()[b.by] || {}).name || '') : ''}`,
        1
      ]); /* 11-01 은열쇠: 바친 카드 +1 (판정 하나에 1장) */
    let tw = +O.twice || 0;
    if (k.inj === 2 && !ekIgn) tw = Math.max(-1, tw - 1);
    return { parts, mod: parts.reduce((a, p) => a + p[1], 0), tw, ek };
  }
  /* 정확한 확률 (2d6 열거). 1·1 실패 · 6·6 대성공 → {ok, crit} */
  const PAIRS = [];
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) PAIRS.push([a, b]);
  function judge(k, total, target, crit) {
    if (k[0] === 1 && k[1] === 1) return 1;
    if (k[0] === 6 && k[1] === 6) return 4;
    return total >= target + crit ? 4 : total >= target ? 3 : 1;
  }
  function oddsOf(mod, target, tw, crit) {
    crit = crit == null ? +cfg().crit : crit;
    let ok = 0,
      cr = 0,
      n = 0;
    const add = k => {
      const r = judge(k, k[0] + k[1] + mod, target, crit);
      n++;
      if (r >= 3) ok++;
      if (r === 4) cr++;
    };
    if (!tw) PAIRS.forEach(add);
    else
      for (const x of PAIRS)
        for (const y of PAIRS) {
          const sx = x[0] + x[1],
            sy = y[0] + y[1];
          add(tw > 0 ? (sx >= sy ? x : y) : sx <= sy ? x : y);
        }
    return { ok: ok / n, crit: cr / n };
  }
  /* 대결: 상대 2d6 + 보정. 막는 쪽이 상대면 넘어야 이기고, 내가 막는 쪽이면 같아도 이긴다 */
  function oddsVs(mod, tw, O) {
    let ok = 0,
      cr = 0;
    for (const [a, b] of PAIRS) {
      const need = a + b + (+O.npcMod || 0) + (O.npcDef === 'pc' ? 0 : 1);
      const o = oddsOf(mod, need, tw);
      ok += o.ok / 36;
      cr += o.crit / 36;
    }
    return { ok, crit: cr };
  }
  const oddsFor = (c, O) => (O.npc ? oddsVs(c.mod, c.tw, O) : oddsOf(c.mod, +O.target, c.tw));
  function roll2(tw) {
    const x = [d6(), d6()];
    if (!tw) return { k: x, all: [x] };
    const y = [d6(), d6()];
    const sx = x[0] + x[1],
      sy = y[0] + y[1];
    return { k: tw > 0 ? (sx >= sy ? x : y) : sx <= sy ? x : y, all: [x, y] };
  }
  const pct = p => Math.round(p * 100) + '%';
  /* 결과 칸 (실패 · 성공 · 대성공). now = 합계가 있으면 그 칸에 표시 */
  /* nowRi = 나온 결과 칸 (6·6 대성공 · 1·1 실패처럼 합계만으로는 칸이 안 정해질 때) */
  function ladder(target, now, nowRi) {
    if (!(+target > 0)) return '';
    const t = +target,
      c = +cfg().crit;
    const seg = [
      [1, `${t - 1} 이하`, null, t - 1],
      [3, `${t}~${t + c - 1}`, t, t + c - 1],
      [4, `${t + c} 이상 · 6·6`, t + c, null]
    ];
    return `<div class="sklad" style="grid-template-columns:repeat(3,1fr)">${seg
      .map(([ri, rg, lo, hi]) => {
        const on =
          nowRi != null ? (nowRi <= 1 ? 1 : nowRi >= 4 ? 4 : 3) === ri : now != null && (lo == null || now >= lo) && (hi == null || now <= hi);
        return `<span class="${on ? 'on' : ''}" style="--c:${COL[ri]}"><b>${RES[ri]}</b><small>${rg}</small></span>`;
      })
      .join('')}</div>`;
  }
  /* 목표 자동 (던전 · 시뮬이 보내는 난이도 이름) → 고정 목표치 */
  function autoTarget(ids, o, tier) {
    const t = TIER[tier];
    return t ? { target: t, tier, p: null, inb: true, who: '', die: '2d6', how: '' } : null;
  }
  /* 예전(v3) 제시 모양을 v4 로: 목표 5 · 7 · 9 · 11 → 8 · 10 · 12 · 15, 주사위 단계 → ± 1, 종족값은 자질에 맞는 기본 짝 */
  function upOffer(o) {
    o = Object.assign({}, o || {});
    if (+o.v >= 4) return o;
    const T3 = { 5: 8, 7: 10, 9: 12, 11: 15 };
    o.target = T3[+o.target] || (+o.target || 7) + 3;
    if (+o.step) o.pm = (+o.pm || 0) * 0 + (+o.step > 0 ? 1 : -1);
    else o.pm = 0;
    delete o.step;
    if (o.base == null) o.base = BASE_OF[o.stat] ?? 3;
    if (o.pen && o.pen.cost) delete o.pen.cost;
    o.v = 4;
    return o;
  }

  /* ===== 패널티 묶음 ===== */
  /* 10-28 망령 「대가 실패는 게임 수치로」: al = 경계도 +N (던전 탐색 중이면 그 던전 경계도를 올린다) */
  /* 10-31 망령 「체크 실패 패널티 『다음 배틀 4식/6령 −N』(시뮬 oo · oc)이 웹툴에서 안 먹는다」: oo · oc = 일행 공용 4식 · 6령에서 뺀다 */
  const PEN0 = () => ({ al: 0, dmg: '', st: '', cnt: '', rk: {}, pot: { who: 'tr', name: '', n: 0 }, oo: 0, oc: 0, memo: '' });
  function penNorm(x) {
    const b = PEN0();
    x = x || {};
    for (const k in b) if (x[k] != null && x[k] !== '') b[k] = typeof b[k] === 'object' ? Object.assign({}, b[k], x[k]) : x[k];
    if (typeof b.rk !== 'object') b.rk = {};
    return b;
  }
  function penHas(x) {
    x = penNorm(x);
    return !!(+x.al > 0 || +x.oo > 0 || +x.oc > 0 || x.dmg || x.st || x.memo || Object.values(x.rk).some(v => +v) || +x.pot.n > 0);
  }
  function penTxt(x) {
    x = penNorm(x);
    const t = [];
    if (+x.al > 0) t.push('경계도 +' + x.al);
    if (x.dmg) t.push('대미지 ' + x.dmg);
    if (x.st) t.push('「' + stKo(x.st) + '」' + (x.cnt && +x.cnt > 0 ? ' ' + x.cnt + '턴' : ''));
    RK.forEach(([k, n]) => {
      const v = +x.rk[k] || 0;
      if (v) t.push(n + ' ' + (v > 0 ? '+' : '') + v);
    });
    if (+x.pot.n > 0) t.push((x.pot.who === 'pk' ? '전용' : '고유') + ' 포텐셜' + (x.pot.name ? ' 『' + x.pot.name + '』' : '') + ' −' + x.pot.n);
    if (+x.oo > 0) t.push('4식 −' + x.oo);
    if (+x.oc > 0) t.push('6령 −' + x.oc);
    if (x.memo) t.push(x.memo);
    return t.join(' · ');
  }
  /* 실패한 판정에 묶음을 건다: 대미지 · 상태 · 랭크는 판정한 포켓몬(mid), 나머지는 트레이너 · 일행 */
  /* 11-04 망령 「6령 4식 지불할 게 없으면 소지 1체 1/2 대미지로 하자」: 패널티 · 상태 단계로 4식 · 6령을 빼야 하는데 뺄 것이 없으면,
    못 낸 개수만큼 그 트레이너의 소지 포켓몬 1체가 최대 HP 1/2 피해를 받는다 (판정한 포켓몬 → 동행 → 나머지 순, 되도록 다른 포켓몬) */
  async function halfHit(tid, mid, k, lab) {
    k = Math.max(0, +k || 0);
    if (!k) return '';
    const T = trs()[tid] || {};
    const all = Object.values(mons()).filter(m => m.tid === tid && alive(m));
    if (!all.length) return `${lab} ${k}개를 낼 것도, 대신 받을 포켓몬도 없다`;
    const W = T.walk || [],
      C = tsk(tid).comp || [];
    const ord = [
      mid,
      ...C,
      ...W,
      ...all
        .slice()
        .sort((a, b) => (b.hp.cur || 0) - (a.hp.cur || 0))
        .map(m => m.id)
    ].filter((x, i, a) => x && a.indexOf(x) === i && all.some(m => m.id === x));
    const L = [];
    for (let i = 0; i < k; i++) {
      const id = ord[i % ord.length];
      await putMon(id, (x, b) => {
        const loss = frac(x.hp.max, '1/2');
        setHP(x, b, Math.max(0, HP(x, b) - loss));
        if (!b) L.push(`${x.name} HP −${loss}`);
      });
    }
    return `${lab} ${k}개를 낼 것이 없어 대신 소지 포켓몬이 1/2 피해: ${L.join(' · ')}`;
  }
  async function applyPenalty(tid, sub, why, mid) {
    sub = penNorm(sub);
    const t = trs()[tid];
    if (!t || !penHas(sub)) return '';
    const L = [];
    const monPart = !!(sub.dmg || sub.st || Object.values(sub.rk).some(v => +v));
    if (monPart && mid && mons()[mid]) {
      await putMon(mid, (x, b) => {
        const nm = x.name;
        if (sub.dmg) {
          const loss = frac(x.hp.max, sub.dmg);
          setHP(x, b, Math.max(0, HP(x, b) - loss));
          if (!b) L.push(`${nm} HP −${loss}`);
        }
        if (sub.st) {
          const XS = STS(x, b);
          const sd = sdb()[sub.st] || {};
          XS[sub.st] =
            +sub.cnt > 0
              ? +sub.cnt
              : sd.min >= 1000 || !sd.min
                ? 1000
                : +sd.max > +sd.min && +sd.max < 1000
                  ? +sd.min + Math.floor(Math.random() * (+sd.max - +sd.min + 1))
                  : +sd.min;
          if (!b) L.push(`${nm} 「${stKo(sub.st)}」`);
        }
        const rk = Object.entries(sub.rk).filter(([k, v]) => +v);
        if (rk.length) {
          x.rank = x.rank || {};
          for (const [k, v] of rk) {
            x.rank[k] = Math.max(-6, Math.min(6, (+x.rank[k] || 0) + +v));
          }
          if (!b) L.push(`${nm} ` + rk.map(([k, v]) => (RK.find(r => r[0] === k) || [k, k])[1] + (v > 0 ? '+' : '') + v).join(' '));
        }
      });
    } else if (monPart) L.push('혼자 굴려 포켓몬 패널티는 없다');
    const bt = ((A().ST.state.battle || {}).trainers || {})[tid];
    if (+sub.pot.n > 0) {
      let n = +sub.pot.n;
      let done = 0;
      const uniq = (bt && bt.unique) || [];
      for (const m of Object.values(bmons()).filter(m => m.tid === tid)) {
        if (n <= 0) break;
        const all = [...(m.pots || []), m.excl, ...(m.exclX || []), ...uniq].filter(p => p && p.name && /【(\d+)\/시】/.test(p.eff || ''));
        const u = Object.assign({}, m.potUses || {});
        let ch = false;
        for (const p of all) {
          if (n <= 0) break;
          if (sub.pot.name && p.name !== sub.pot.name) continue;
          const max = +(String(p.eff || '').match(/【(\d+)\/시】/) || [0, 0])[1];
          const cur = u[p.name] == null ? max : +u[p.name];
          if (cur > 0) {
            u[p.name] = cur - 1;
            n--;
            done++;
            ch = true;
          }
        }
        if (ch) await A().set(['battle', 'mons', m.id, 'potUses'], u);
      }
      L.push(done ? `포텐셜 횟수 −${done}` : '포텐셜 횟수 차감할 것이 없다');
    }
    if (+sub.oo > 0 || +sub.oc > 0) {
      /* 판정한 트레이너 먼저, 모자라면 같이 던전 · 배틀에 나가 있는 일행에서 (구경하는 사람 것은 안 쓴다) */
      const mem = [bTrOf(tid) || tid, ...window.OM_PPOOL.mixWith(tid)];
      for (const [pre, n0, lab] of [
        ['order_', +sub.oo || 0, '4식'],
        ['command_', +sub.oc || 0, '6령']
      ]) {
        if (n0 <= 0) continue;
        let n = n0;
        const got = [];
        for (const m of mem) {
          if (n <= 0) break;
          const c = await cutOrd(m, pre, n);
          if (c.n) {
            n -= c.n;
            got.push(`${(trs()[m] || {}).name || m} −${c.n}`);
          }
        }
        L.push(got.length ? `${lab} −${n0 - n} (${got.join(' · ')})` : `${lab} −${n0}: 일행에 남은 ${lab}이 없다`);
        if (n > 0) L.push(await halfHit(tid, mid, n, lab));
      }
    }
    if (+sub.al > 0) {
      const DG = window.OM_DG_UI;
      let r = '';
      try {
        r = DG && DG.alAdd ? await DG.alAdd(+sub.al, (why || '').split(' · ')[0]) : '';
      } catch (e) {}
      L.push(r || `경계도 +${+sub.al} (던전 밖 — 적용 안 함)`);
    }
    if (sub.memo) L.push(sub.memo);
    const txt = `【패널티】 ${t.name} 『${why}』\n${L.join('\n') || '(적용할 것 없음)'}`;
    A().sysLog(txt, 'battle', {});
    return txt;
  }

  /* ===== 상태 단계 ===== */
  /* 4식 · 6령을 n 개 뺀다 (배틀 중이면 배틀 쪽 횟수, 아니면 시트 쪽). 돌려줄 수 있게 뺀 칸을 적어 둔다 */
  async function cutOrd(tid, pre, n) {
    const B = A().ST.state.battle || {};
    const bT = (B.trainers || {})[tid];
    const inB = !!(bT && bT.orderCount && B.started && !B.done);
    const src = inB ? bT : trs()[tid];
    const lab = pre === 'order_' ? '4식' : '6령';
    const out = { n: 0, want: n, lab, keys: [], inB, tid };
    if (!src) return out;
    const cnt = Object.assign({}, src.orderCount || {});
    let left = n;
    for (const kk of Object.keys(cnt)
      .filter(k => k.startsWith(pre))
      .sort()) {
      while (left > 0 && (+cnt[kk] || 0) > 0) {
        cnt[kk]--;
        left--;
        out.keys.push(kk);
      }
    }
    out.n = out.keys.length;
    if (out.n) await A().set(inB ? ['battle', 'trainers', tid, 'orderCount'] : ['roster', 'trainers', tid, 'orderCount'], cnt);
    return out;
  }
  async function refundOrd(c) {
    if (!c || !c.n) return;
    const B = A().ST.state.battle || {};
    const src = c.inB ? (B.trainers || {})[c.tid] : trs()[c.tid];
    if (!src) return;
    const cnt = Object.assign({}, src.orderCount || {});
    for (const kk of c.keys) cnt[kk] = (+cnt[kk] || 0) + 1;
    await A().set(c.inB ? ['battle', 'trainers', c.tid, 'orderCount'] : ['roster', 'trainers', c.tid, 'orderCount'], cnt);
  }
  /* 한 단계 나빠진다 → {prev, now, cut, line} */
  async function stepUp(tid, why, mid, opt) {
    opt = opt || {};
    const t = trs()[tid];
    const k = tsk(tid);
    const C = cfg();
    const prev = k.inj;
    if (prev >= 3) return { prev, now: 3, cut: null, line: `${t.name} 이미 「빈사」` };
    const now = prev + 1;
    let cut = null;
    /* 11-04 은열쇠 세 칸 규칙(카드 창에서 켬 · 그 트레이너가 참가 중): 4식 · 6령을 잃지 않고 카드 1장을 버린다 (노트 27) */
    const S3 = window.OM_SK3R;
    const three = !!(S3 && S3.ruleOn() && S3.members().includes(tid));
    if (!three) {
      if (now === 1 && +C.injOc > 0) cut = await cutOrd(tid, 'command_', +C.injOc);
      if (now === 2 && +C.injOo > 0) cut = await cutOrd(tid, 'order_', +C.injOo);
    }
    await setT(tid, { inj: now });
    const pen = three
      ? opt.noOwe
        ? [{ line: `${t.name} — 이 단계 몫 카드는 「${opt.noOwe}」로 이미 버렸다` }]
        : [{ line: await S3.onInjury(tid, 1) }].filter(x => x.line)
      : await penFor(tid, prev, now); /* 11-12 망령 「무리하지 마」: 대신 받은 단계 몫으로 카드를 또 버리지 않는다 (그 카드가 그 몫) */
    let hh = '';
    if (cut && cut.n < cut.want) hh = await halfHit(tid, mid, cut.want - cut.n, cut.lab);
    const cl = (cut && cut.n ? ` · ${cut.lab} −${cut.n}` : '') + (hh ? ` · ${hh}` : '');
    return {
      prev,
      now,
      cut,
      pen,
      three: three ? 1 : 0,
      line: `${t.name} 「${STEP[prev]}」 → 「${STEP[now]}」${cl}${now === 2 ? ' · 모든 판정 불리' : now === 1 ? (tough(t) ? ' · 강인함' : ' · 모든 판정 −' + C.injPen) : ' · 이 장면에서 빠진다'} (${why})${pen.map(x => '\n' + x.line).join('')}`
    };
  }
  /* 11-01 은열쇠 패널티 카드: 중상이 되면 상흔 카드, 빈사가 되면 광기 카드를 그 트레이너 덱에 섞는다 (덱 설정 「패널티 카드」가 켜진 덱만 · GM 화면) */
  async function penFor(tid, prev, now) {
    const DK = window.OM_DECK_UI;
    const out = [];
    if (!DK || !DK.penalty || !gm()) return out;
    try {
      /* 11-01 21:58 망령: 부상 = 덱 맨 위 1장 · 중상 = 2장 버림 · 빈사 = 증상 카드 1장 */
      if (prev < 1 && now >= 1) {
        const r = await DK.penalty(tid, 'mill', '부상', { n: 1 });
        if (r) out.push(r);
      }
      if (prev < 2 && now >= 2) {
        const r = await DK.penalty(tid, 'mill', '중상', { n: 2 });
        if (r) out.push(r);
      }
      if (prev < 3 && now >= 3) {
        const r = await DK.penalty(tid, 'mad', '빈사');
        if (r) out.push(r);
      }
    } catch (e) {}
    return out;
  }
  async function stepUndo(tid, s) {
    if (!s) return;
    await setT(tid, { inj: s.prev });
    /* 11-05 망령 「단계 회복하면 버려야 할 카드 표시 지우게」: 세 칸 규칙으로 붙은 owe 하나 지움 */ if (s.three)
      try {
        const R = R3();
        if (R && R.run) await R.run({ op: 'oweDown', tid, n: 1 });
      } catch (e) {}
    await refundOrd(s.cut);
    const DK = window.OM_DECK_UI;
    if (DK && DK.penalty)
      for (const x of (s.pen || []).slice().reverse())
        try {
          if (x && x.milled && x.milled.length) await DK.penalty(tid, 'unmill', '', { ids: x.milled });
          else if (x && x.cid) await DK.penalty(tid, 'undo', '', { cid: x.cid });
        } catch (e) {}
  }
  /* 실패 확정: 단계 + 패널티 묶음 (자동이면) */
  async function settleFail(tid, r) {
    const O = r.offerId === 'free' ? null : st().offer;
    delete r.pend;
    if (r.offerId === 'free' ? +r.noStep : O && O.id === r.offerId && O.noStep) {
      r.text += '\n상태 단계는 오르지 않는 체크';
    } else {
      const s = await stepUp(tid, (r.label || '스킬 체크') + ' 실패', r.how === 'mon' ? r.mid : '');
      r.step = s;
      r.text += '\n' + s.line;
      A().sysLog(s.line, 'dice');
      /* 11-05 배수진: 실패하면 상태 단계가 한 단계 더 */ if (r.ek && r.ek.code === '체크+2' && /실패/.test(r.ek.arg || '') && s.now < 3) {
        const s2 = await stepUp(tid, `「${r.ek.n}」 실패 — 한 단계 더`, r.how === 'mon' ? r.mid : '');
        r.step2 = s2;
        r.text += '\n' + s2.line;
        A().sysLog(s2.line, 'dice');
      }
    }
    if (O && O.id === r.offerId && O.pen && O.pen.auto && penHas(O.pen.fail)) {
      await applyPenalty(tid, O.pen.fail, (O.label || '스킬 체크') + ' · 실패', r.how === 'mon' ? r.mid : '');
      r.penDone = 1;
    }
    /* 11-04 던전 기믹: 체크 실패 → OM_DG_UI.gimEvent('check') (탐색 중인 던전 · 기믹이 있을 때만) */ try {
      const DG = window.OM_DG_UI;
      if (DG && DG.gimEvent) await DG.gimEvent('checkFail', { fail: true, tid });
    } catch (e) {}
    return r;
  }

  /* ===== 휴식 ===== */
  /* 01-03 망령 「던전 배틀 중에선 휴식하기전엔 포켓몬의 1/시도 회복안되는걸로」: 쓴 【N/시】 — 포켓몬(포텐셜 potUses · 특성 abUses). 배틀 중이면 배틀 쪽 값 */
  function monUses(mid) {
    const m = bmOf(mid) || mons()[mid];
    const maxOf = A().perMatchMax;
    const pots = [...(m.pots || []), m.excl, ...(m.exclX || [])].filter(Boolean);
    const out = [];
    for (const [name, left] of Object.entries(m.potUses || {})) {
      const max = maxOf((pots.find(p => p.name === name) || {}).eff) || +left + 1;
      if (+left < max) out.push({ key: 'potUses', name, left: +left, max });
    }
    for (const [name, left] of Object.entries(m.abUses || {})) {
      const max = maxOf(m.abilityEff) || +left + 1;
      if (+left < max) out.push({ key: 'abUses', name, left: +left, max });
    }
    return out;
  }
  /* 쓴 【N/시】 — 트레이너의 고유. 시합 중이면 배틀 트레이너(함께 지시로 합친 사람) 쪽 칸 */
  function uniqUses(tid) {
    const bid = bTrOf(tid);
    const t = bid ? liveB().trainers[bid] : trs()[tid] || {};
    const P = bid ? ['battle', 'trainers', bid, 'uUses'] : ['roster', 'trainers', tid, 'uUses'];
    return (t.unique || [])
      .filter(u => u && (!bid || A().uniqHome(t, u).tid === tid) && (t.uUses || {})[u.name] != null)
      .map(u => ({ path: [...P, u.name], left: +t.uUses[u.name], max: A().perMatchMax(u.eff) }))
      .filter(x => x.left < x.max);
  }
  /* 가득 차면 칸을 지운다 — 남은 횟수 칸이 없으면 안 쓴 것 */
  function giveUse(x, u, add) {
    const uses = Object.assign({}, x[u.key], { [u.name]: u.left + add });
    if (u.left + add >= u.max) delete uses[u.name];
    if (Object.keys(uses).length) x[u.key] = uses;
    else delete x[u.key];
  }
  async function giveMonUse(mid, key, name) {
    const u = monUses(mid).find(x => x.key === key && x.name === name);
    if (u) await putMon(mid, x => giveUse(x, u, 1));
    return u;
  }
  /* 휴식 R 만큼 되돌린다: 'all' = 전부 · 숫자 = 트레이너당 합쳐서 그만큼 */
  async function refillUses(tid, R, lines) {
    const budget = v => (v === 'all' ? Infinity : Math.max(0, +v || 0));
    let left = budget(R.pot_pk_n);
    let done = 0;
    for (const m of Object.values(mons()).filter(m => m.tid === tid)) {
      const gets = [];
      for (const u of monUses(m.id)) {
        const add = Math.min(left, u.max - u.left);
        if (add > 0) gets.push([u, add]);
        left -= add;
        done += add;
      }
      if (gets.length) await putMon(m.id, x => gets.forEach(([u, add]) => giveUse(x, u, add)));
    }
    if (done) lines.push(`포켓몬 【N/시】 +${done}`);
    left = budget(R.pot_tr_n);
    done = 0;
    for (const u of uniqUses(tid)) {
      const add = Math.min(left, u.max - u.left);
      if (add > 0) await A().set(u.path, add < u.max - u.left ? u.left + add : null);
      left -= add;
      done += add;
    }
    if (done) lines.push(`고유 횟수 +${done}`);
  }
  async function applyRest(kind, tids, opt) {
    opt = opt || {};
    if (kind === 'short') kind = 'mid'; /* 11-12 03:31 망령 「짧은 휴식 없애기」: 옛 「짧은 휴식」(방 · 기믹 · 시뮬 던전)은 중간 휴식으로 */
    const R = Object.assign(restCfg(kind), opt.over || {}); /* opt.over = 이번만 바꿀 칸 (고요: 숨돌리기 HP 전원 — hp_one 0) */
    const RV1 = opt.revOne && +R.revive ? opt.revOne : null;
    let rv1Done = false;
    /* opt.revOne = {f, tid} — 「붕대와 진통제」: 이번 휴식에서 일어나는 포켓몬 1체를 HP f 로 (그 카드를 쓴 트레이너 몫 먼저) */ const T = trs();
    const ids = (tids && tids.length ? tids : Object.keys(T)).filter(id => T[id]);
    const kn = (KINDS.find(k => k[0] === kind) || [])[1] || kind;
    const L = [];
    const SD = sdb();
    const bt = (liveB() || {}).trainers || {};
    /* 10-28: hp_one = 「HP」 회복은 일행 전체에서 가장 다친 1체만 */
    /* 11-05 03:30 망령 「가장 다친 보단 트레이너별 포켓몬 1체로」: hp_one = 트레이너마다 가장 다친 1체 */ const oneIds = new Set();
    if (+R.hp_one && R.hp && R.hp !== '0') {
      for (const tid0 of ids) {
        let best = 2,
          pick = '';
        for (const m0 of Object.values(mons()).filter(m => m.tid === tid0)) {
          const b0 = bmOf(m0.id);
          const x0 = b0 || m0;
          const c0 = HP(x0, !!b0);
          if (c0 <= 0 || c0 >= x0.hp.max) continue;
          const r0 = c0 / x0.hp.max;
          if (r0 < best) {
            best = r0;
            pick = m0.id;
          }
        }
        if (pick) oneIds.add(pick);
      }
    }
    if (RV1) {
      const dead = [];
      for (const tid0 of ids)
        for (const m0 of Object.values(mons()).filter(m => m.tid === tid0)) {
          const b0 = bmOf(m0.id);
          const x0 = b0 || m0;
          if (HP(x0, !!b0) <= 0 || STS(x0, !!b0).Dead) dead.push(m0);
        }
      const pk = dead.find(m => m.tid === RV1.tid) || dead[0];
      RV1.mid = pk ? pk.id : '';
    }
    const ordDone = new Set();
    for (const tid of ids) {
      const t = T[tid];
      const k = tsk(tid);
      const lines = [];
      for (const m of Object.values(mons()).filter(m => m.tid === tid)) {
        let heal = 0,
          rev = false,
          cured = [];
        /* 11-28 배틀에서 바로 휴식: 시트 칸 다음에 배틀 칸을 고치므로 배틀에 있으면 배틀 쪽 회복이 로그에 남는다 (전에는 시트 쪽만 적어 배틀 회복이 안 보였다) */
        await putMon(m.id, (x, b) => {
          const was = HP(x, b);
          let cur = was;
          const XS = STS(x, b);
          if (cur <= 0 || XS.Dead) {
            if (+R.revive) {
              const one = RV1 && !rv1Done && m.id === RV1.mid;
              cur = Math.max(1, frac(x.hp.max, one ? RV1.f : R.revive_hp || '1'));
              if (one) {
                rv1Done = true;
                RV1.used = m.name;
              }
              delete XS.Dead;
              rev = true;
            }
          } else if (R.hp && R.hp !== '0' && (!+R.hp_one || oneIds.has(m.id))) {
            const h = frac(x.hp.max, R.hp);
            cur = Math.min(x.hp.max, cur + h);
            heal = cur - was;
          }
          setHP(x, b, cur);
          for (const st0 in XS) {
            if (!XS[st0] || st0 === 'Dead') continue;
            const abn = !!(SD[st0] || {}).abn;
            if ((abn && +R.cure_ab) || (!abn && +R.cure_sp)) {
              delete XS[st0];
              const ko = SD[st0] ? SD[st0].ko : st0;
              if (!cured.includes(ko)) cured.push(ko);
            }
          }
          tidyST(x, b);
        });
        if (rev) lines.push(`${m.name} 부활`);
        else if (heal > 0) lines.push(`${m.name} HP +${heal}`);
        if (cured.length) lines.push(`${m.name} 「${cured.join('」「')}」 해제`);
      }
      await refillUses(tid, R, lines);
      /* 10-31 망령 「휴식이 2체에서 안 고른 6령까지 채운다」: 가득 값 = ordMax (2체면 고른 것만). 배틀 밖(던전 휴식처)이면 시트 쪽을 채운다 */
      const bid = bTrOf(tid);
      if (R.ord_n && R.ord_n !== '0' && bid && ordDone.has(bid)) lines.push(`4식 6령은 ${bt[bid].name || ''} 와(과) 같이`);
      else if (R.ord_n && R.ord_n !== '0') {
        const inB = !!bid;
        if (inB) ordDone.add(bid);
        const src0 = inB ? bt[bid] : t;
        const nt = JSON.parse(JSON.stringify(src0));
        nt.orderCount = nt.orderCount || {};
        const MX = ordMax(inB ? bid : tid, src0);
        if (R.ord_n === 'all') {
          for (const kk of Object.keys(Object.assign({}, MX, nt.orderCount)))
            if (/^(order|command)_/.test(kk)) nt.orderCount[kk] = Math.max(0, +MX[kk] || 0);
          lines.push('4식 6령 전부 회복');
        } else {
          let n = +R.ord_n;
          for (const kk of Object.keys(MX).sort()) {
            while (n > 0 && (+nt.orderCount[kk] || 0) < (+MX[kk] || 0)) {
              nt.orderCount[kk] = (+nt.orderCount[kk] || 0) + 1;
              n--;
            }
          }
          lines.push(`4식 6령 +${+R.ord_n - n}`);
        }
        if (inB) await A().setDiff(['battle', 'trainers', bid], bt[bid], nt, 2);
        else await A().set(['roster', 'trainers', tid, 'orderCount'], nt.orderCount);
      }
      const patch = {};
      if (+R.inou) patch.sup = 0;
      if (+R.inj_n > 0) patch.inj = Math.max(0, k.inj - +R.inj_n);
      if (kind !== 'breath' && +k.cov) patch.cov = 0; /* 11-01 망령: 커버는 트레이너마다 휴식(짧은 이상) 사이 1회 */
      if (Object.keys(patch).length) await setT(tid, patch);
      const tl = [];
      if (+R.inou && k.sup) tl.push('초상 능력 횟수');
      if (+R.inj_n > 0 && k.inj) tl.push(`${STEP[k.inj]} → ${STEP[patch.inj]}`);
      if (tl.length) lines.push(tl.join(' · '));
      L.push(`${t.name}: ${lines.join(' · ') || '변화 없음'}`);
    }
    /* 10-28: ord_po · ord_pc = 파티 전체에서 4식 · 6령을 n 개 회복 (배틀 중이면 배틀 쪽, 아니면 시트 쪽). 제작한 값(가득)까지만 */
    if (+R.ord_po > 0 || +R.ord_pc > 0) {
      const B = A().ST.state.battle || {};
      const LP = [];
      const groups = new Map();
      for (const tid of ids) {
        const key = poolKey(tid);
        const owner = bTrOf(tid) || tid;
        const G = groups.get(key) || [];
        if (!G.includes(owner)) G.push(owner);
        groups.set(key, G);
      }
      const partyOrd = async (owners, pre, n0, lab) => {
        let n = n0;
        for (const tid of owners) {
          if (n <= 0) break;
          const bT = (B.trainers || {})[tid];
          const inB = !!(bT && bT.orderCount && B.started && !B.done);
          const src = inB ? bT : T[tid];
          if (!src) continue;
          const FL = ordMax(tid, src);
          const cnt = Object.assign({}, src.orderCount || {});
          let ch = 0;
          for (const kk of Object.keys(FL)
            .filter(k => k.startsWith(pre))
            .sort()) {
            while (n > 0 && (+cnt[kk] || 0) < (+FL[kk] || 0)) {
              cnt[kk] = (+cnt[kk] || 0) + 1;
              n--;
              ch++;
            }
          }
          if (ch) {
            await A().set(inB ? ['battle', 'trainers', tid, 'orderCount'] : ['roster', 'trainers', tid, 'orderCount'], cnt);
            LP.push(`${src.name || ''} ${lab} +${ch}`);
          }
        }
      };
      for (const [pre, n0, lab] of [
        ['order_', +R.ord_po || 0, '4식'],
        ['command_', +R.ord_pc || 0, '6령']
      ])
        for (const owners of groups.values()) await partyOrd(owners, pre, n0, lab);
      if (LP.length) L.push('파티: ' + LP.join(' · '));
    }
    /* 10-29 망령: 은열쇠 회복 — 덱 자원 「은열쇠」 (덱은 GM 화면만 쓴다) */
    if (R.key_n && R.key_n !== '0') {
      const D = A().ST.state.deck2;
      const LK = [];
      if (!gm()) LK.push('은열쇠 회복은 GM 화면에서');
      else if (D && D.decks) {
        for (const [did, dk] of Object.entries(D.decks)) {
          const res = (dk.res || []).find(r => r.n === '은열쇠');
          if (!res) continue;
          const rv = JSON.parse(JSON.stringify(dk.rv || {}));
          let ch = false;
          for (const tid of ids) {
            if (!rv[tid]) continue;
            const cur = +rv[tid]['은열쇠'] || 0;
            const mx = +res.m || 0;
            const to = R.key_n === 'all' ? mx || cur : Math.min(mx || 1e9, cur + (+R.key_n || 0));
            if (to > cur) {
              rv[tid]['은열쇠'] = to;
              ch = true;
              LK.push(`${T[tid].name} ${cur} → ${to}`);
            }
          }
          if (ch) await A().setDiff(['deck2', 'decks', did, 'rv'], dk.rv || {}, rv, 2);
        }
      }
      if (LK.length) L.push('은열쇠: ' + LK.join(' · '));
    }
    /* 11-01 은열쇠: 휴식 박자 드로우 — 덱 설정 「시작 손패」 · 「덱이 바닥나 섞으면 +1」을 따른다 */
    if (R.card_n && String(R.card_n) !== '0') {
      const DK = window.OM_DECK_UI;
      if (!gm()) L.push('은열쇠 카드 뽑기는 GM 화면에서');
      else if (DK && DK.beat) {
        const got = await DK.beat('rest', ids, String(R.card_n) === 'reset' ? 'reset' : +R.card_n);
        if (got.length)
          L.push(`은열쇠: ${String(R.card_n) === 'reset' ? '손패 · 버린 카드를 섞고 다시 뽑음' : R.card_n + '장씩 뽑음'} (자세한 건 덱 로그)`);
      }
    }
    if (RV1)
      L.push(
        RV1.used
          ? `🗝 「붕대와 진통제」 — ${RV1.used} 을(를) HP ${RV1.f} 로 일으켰다`
          : `🗝 「붕대와 진통제」 — 일으킬 빈사 포켓몬이 없어 다음 숨돌리기까지 남겨 둔다`
      );
    if (opt.note) L.unshift(opt.note);
    const txt = `【휴식】 ${kn}${opt.by ? ' · ' + opt.by : ''}\n${L.join('\n')}`;
    A().sysLog(txt, 'battle', {});
    try {
      window.OM_RP_UI && window.OM_RP_UI.playSe('Ping');
    } catch (e) {}
    return txt;
  }
  /* 장면 끝: 빈사 → 중상 */
  /* 12-12 망령 「부상 회복할 방법 좀 더 쉽게」: 상태 탭에서 한 사람 · 모두를 한 단계씩 회복 (빈사 → 중상 → 부상 → 건강) */
  async function healStep(tids) {
    const T = trs();
    const lines = [];
    for (const tid of tids) {
      const k = tsk(tid);
      if (!k.inj || !T[tid]) continue;
      await setT(tid, { inj: k.inj - 1 });
      lines.push(`${T[tid].name} 「${STEP[k.inj]}」 → 「${STEP[k.inj - 1]}」`);
    }
    if (!lines.length) return A().toast('회복할 상태 단계가 없다');
    sync();
    A().sysLog(`◆ 상태 단계 회복\n${lines.join('\n')}`, 'battle');
  }
  function statusRowBtns(t, k) {
    const heal = k.inj
      ? `<button class="btn xs pri" data-sk="healone" data-tid="${t.id}" title="한 단계 회복 (${STEP[k.inj]} → ${STEP[k.inj - 1]})">▲ 회복</button>`
      : '';
    const hide = `<button class="btn xs ghost" data-sk="skhide" data-tid="${t.id}" title="체크 제시 「누가」 목록에서 ${k.hide ? '다시 보인다' : '뺀다 (상태 탭에는 남는다)'}">${k.hide ? '보이기' : '숨기기'}</button>`;
    return `${heal}${hide}<button class="btn xs ghost" data-sk="resetone" data-tid="${t.id}">초기화</button>`;
  }
  async function sceneEnd() {
    const L = [];
    for (const tid of Object.keys(trs())) {
      const k = tsk(tid);
      if (k.inj === 3) {
        await setT(tid, { inj: 2 });
        L.push(trs()[tid].name);
      }
    }
    A().sysLog(L.length ? `◆ 장면 끝 — ${L.join(', ')} 「빈사」 → 「중상」` : '◆ 장면 끝', 'battle');
    return L;
  }

  /* ===== 덱 연동: 상태 카드 (GM 화면) =====
    설정의 상태 카드(부상 · 중상 · 빈사)를 그 트레이너 손패에 하나만 둔다 — 단계가 바뀌면 다른 상태 카드는 버린 카드로, 새 카드는 덱 · 버린 카드에서 가져온다 */
  let syncing = false,
    syncT = 0;
  function sync() {
    if (!gm() || syncing) return;
    clearTimeout(syncT);
    syncT = setTimeout(() => {
      doSync().catch(e => console.warn(e));
    }, 500);
  }
  async function doSync() {
    const cd = cfg().cards;
    const D = A().ST.state.deck2;
    if (!cd.deck || !D || !D.decks || !D.decks[cd.deck]) return;
    const dk = D.decks[cd.deck];
    const C3 = [cd.c1, cd.c2, cd.c3];
    if (!C3.some(Boolean)) return;
    syncing = true;
    try {
      const nd = JSON.parse(JSON.stringify(dk));
      nd.hands = nd.hands || {};
      nd.holders = nd.holders || [];
      nd.pile = nd.pile || [];
      nd.disc = nd.disc || [];
      nd.rv = nd.rv || {};
      let ch = false;
      for (const tid of Object.keys(trs())) {
        const s = tsk(tid).inj;
        const w = s ? C3[s - 1] || '' : '';
        const h = (nd.hands[tid] || []).slice();
        for (const c of C3) {
          if (!c || c === w) continue;
          let i;
          while ((i = h.indexOf(c)) >= 0) {
            h.splice(i, 1);
            nd.disc.push(c);
            ch = true;
          }
        }
        if (w && !h.includes(w)) {
          let i = nd.pile.indexOf(w);
          if (i >= 0) nd.pile.splice(i, 1);
          else {
            i = nd.disc.lastIndexOf(w);
            if (i >= 0) nd.disc.splice(i, 1);
          }
          h.push(w);
          ch = true;
          if (!nd.holders.includes(tid)) nd.holders.push(tid);
          if (!nd.rv[tid]) nd.rv[tid] = Object.fromEntries((nd.res || []).map(r => [r.n, +r.s || 0]));
        }
        if (h.length || nd.hands[tid]) nd.hands[tid] = h;
      }
      if (ch) await A().setDiff(['deck2', 'decks', cd.deck], dk, nd, 1);
    } finally {
      syncing = false;
    }
  }

  /* ===== 창 공통 ===== */
  function open() {
    if (gm()) return openGm();
    const tid = me();
    if (!tid) return A().toast('자리에 앉아야 한다');
    openPlayer(tid);
  }
  const seg = (name, opts, cur) =>
    `<span class="seg" data-seg="${name}">${opts.map(([v, n, t]) => `<span class="${String(cur) === String(v) ? 'on' : ''}" data-v="${esc(v)}" ${t ? `title="${esc(t)}"` : ''}>${n}</span>`).join('')}</span>`;
  const segVal = (md, name) => {
    const on = md.querySelector(`[data-seg="${name}"] .on`);
    return on ? on.dataset.v : '';
  };
  function bindSeg(md) {
    md.querySelectorAll('[data-seg]').forEach(sg =>
      sg.querySelectorAll('span[data-v]').forEach(
        sp =>
          (sp.onclick = () => {
            sg.querySelectorAll('span[data-v]').forEach(x => x.classList.toggle('on', x === sp));
            sg.dispatchEvent(new CustomEvent('segchange', { bubbles: true, detail: sp.dataset.v }));
          })
      )
    );
  }
  const F = {
    noStep: null,
    label: '',
    stat: '지시',
    base: 3,
    scene: 'rp',
    target: 10,
    npc: 0,
    npcMod: 2,
    npcDef: 'npc',
    pm: 0,
    twice: 0,
    fit: { types: [], moves: [], abil: [], pow: 0, powType: '', etc: '' },
    pen: { fail: PEN0() },
    ids: null,
    penOpen: false,
    restKind: 'long',
    auto: '',
    who: 'all'
  }; /* 11-01 망령 「스킬 체크 — 트레이너만 · 대표 1명 / 전원」: who = all 전원 각자 · rep 대표 1명, 장면 seg 에 solo(트레이너만) */
  const npcTxt = O => (O.npc ? `대결 · ${esc(O.npc)} 2d6${sgn(+O.npcMod || 0)} · 막는 쪽 ${O.npcDef === 'pc' ? '나' : '상대'}` : '');
  function offerSummary(O) {
    O = upOffer(O);
    return `${O.scene === 'solo' ? esc(O.stat) + ' · 트레이너만 (포켓몬 없이)' : `${esc(O.stat)} + ${BASE[O.base] ?? '?'} · ${O.scene === 'field' ? '필드' : '동행'}`}${isRep(O) ? ' · ' + WHO_KO[O.who] + (pickN(O) ? ' (' + esc(pickN(O)) + ')' : '') : (O.ids || []).length > 1 ? ' · 다같이' : ''} · ${O.npc ? npcTxt(O) : '목표 ' + O.target}${O.auto && TIER[O.auto] ? ' (자동)' : ''}${+O.pm ? ' · ' + (+O.pm > 0 ? '유리 ' : '불리 ') + sgn(+O.pm) : ''}${+O.twice ? ' · 두 번 굴려 ' + (+O.twice > 0 ? '높은' : '낮은') + ' 값' : ''}${fitTxt(O) ? ' · 적합 ' + esc(fitTxt(O)) : ''}${O.noStep ? ' · 실패해도 상태 단계 그대로' : ''}`;
  }
  function penLine(P) {
    if (!P || !penHas(P.fail)) return '';
    return `<div class="skpenline"><span><i class="penf">실패</i> ${esc(penTxt(P.fail))}</span></div>`;
  }
  const DMGS = ['', '1/8', '1/4', '1/3', '1/2'];
  /* 패널티 한 칸 (제시 · 예시 편집 창이 같이 쓴다). t = 칸 이름, X = 패널티 */
  function penFields(t, X) {
    return `   <div class="fr"><span class="lbl">대미지</span>${seg(
      'pen_' + t + '_dmg',
      [
        ['', '없음'],
        ['1/8', '1/8'],
        ['1/4', '1/4'],
        ['1/3', '1/3'],
        ['1/2', '1/2']
      ],
      DMGS.includes(X.dmg) ? X.dmg : 'x'
    )}<input type="text" class="n xs" data-pen="${t}.dmg" value="${DMGS.includes(X.dmg) ? '' : esc(X.dmg)}" placeholder="직접"></div>
   <div class="fr"><span class="lbl">상태</span><select data-pen="${t}.st"><option value="">없음</option>${stList()
     .map(([k, ko, abn]) => `<option value="${k}" ${X.st === k ? 'selected' : ''}>${esc(ko)}${abn ? ' (이상)' : ''}</option>`)
     .join(
       ''
     )}</select><span class="small dim">턴</span><input type="number" class="n xs" data-pen="${t}.cnt" value="${esc(X.cnt)}" placeholder="기본"></div>
   <div class="fr" style="align-items:flex-start"><span class="lbl">랭크</span><div class="prk">${RK.map(([k, n]) => {
     const v = +X.rk[k] || 0;
     return `<div class="prki ${v > 0 ? 'up' : v < 0 ? 'dn' : ''}"><small>${n}</small><span data-rk="${t}.${k}.-1">−</span><b>${v > 0 ? '+' : ''}${v}</b><span data-rk="${t}.${k}.1">＋</span></div>`;
   }).join('')}</div></div>
   <div class="fr"><span class="lbl">경계도</span><span class="small dim">+</span><input type="number" class="n xs" data-pen="${t}.al" value="${+X.al || 0}" step="5"><span class="small dim">던전 탐색 중이면 그 던전 경계도에 더한다</span></div>
   <div class="fr"><span class="lbl">지시</span><span class="small dim">4식 −</span><input type="number" class="n xs" data-pen="${t}.oo" value="${+X.oo || 0}" min="0"><span class="small dim">6령 −</span><input type="number" class="n xs" data-pen="${t}.oc" value="${+X.oc || 0}" min="0"><span class="small dim">일행 공용에서 뺀다 (판정한 트레이너 먼저)</span></div>
   <div class="fr"><span class="lbl">포텐셜</span>${seg(
     'pen_' + t + '_who',
     [
       ['tr', '고유'],
       ['pk', '전용']
     ],
     X.pot.who || 'tr'
   )}<input type="text" class="n" data-pen="${t}.pot.name" value="${esc(X.pot.name || '')}" placeholder="이름 (비우면 아무거나)" style="width:150px"><input type="number" class="n xs" data-pen="${t}.pot.n" value="${+X.pot.n || 0}"><span class="small dim">회 차감</span></div>
   <div class="fr"><span class="lbl">메모</span><input type="text" data-pen="${t}.memo" value="${esc(X.memo)}" placeholder="GM 이 손으로 할 것 · 서술" style="flex:1"></div>`;
  }
  const exHide = k => (st().exHide || {})[k] || [];
  function penExSel(t) {
    const mine = st().penPresets || [];
    const hid = exHide('pen');
    return `<select data-penex="${t}" title="패널티 예시 불러오기"><option value="">예시…</option>${mine.length ? `<optgroup label="내가 저장한 것">${mine.map(p => `<option value="my:${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>` : ''}<optgroup label="기본">${PEN_EX.map((e, i) => (hid.includes(e.name) ? '' : `<option value="ex:${i}">${esc(e.name)}</option>`)).join('')}</optgroup></select>`;
  }
  function penExGet(v) {
    if (!v) return null;
    if (v.startsWith('ex:')) return (PEN_EX[+v.slice(3)] || {}).p || null;
    const p = (st().penPresets || []).find(p => p.id === v.slice(3));
    return p ? p.p : null;
  }
  function grabPen(md, t, X0) {
    const X = penNorm(X0);
    const q = k => md.querySelector(`[data-pen="${t}.${k}"]`);
    if (!q('dmg')) return X;
    const dv = segVal(md, 'pen_' + t + '_dmg');
    const di = q('dmg').value.trim();
    X.dmg = di || (dv === 'x' ? X.dmg : dv);
    X.al = Math.max(0, +(q('al') || {}).value || 0);
    X.oo = Math.max(0, Math.round(+(q('oo') || {}).value || 0));
    X.oc = Math.max(0, Math.round(+(q('oc') || {}).value || 0));
    X.st = q('st').value;
    X.cnt = q('cnt').value;
    X.pot.who = segVal(md, 'pen_' + t + '_who') || 'tr';
    X.pot.name = q('pot.name').value.trim();
    X.pot.n = +q('pot.n').value || 0;
    X.memo = q('memo').value.trim();
    return X;
  }
  function penBox(P) {
    const X = penNorm(P.fail);
    return `<div class="skpen"><div class="fr"><span class="lbl">묶음</span><div class="pensum">${penHas(X) ? `<div><i class="penf">실패</i> ${esc(penTxt(X))}</div>` : '<span class="dim small">없음 — 실패하면 트레이너 상태 한 단계만</span>'}</div><button class="btn xs" data-sk="penopen">${F.penOpen ? '접기' : '설정 ▸'}</button><button class="btn xs ghost" data-sk="exmgr" data-t="pen" title="패널티 예시를 한 번에 보고 관리">패널티 예시</button>${penHas(X) ? '<button class="btn xs ghost" data-sk="penclr">비우기</button>' : ''}</div>
  ${
    F.penOpen
      ? `<div class="skpencols" style="grid-template-columns:1fr"><div class="skpencol penf"><div class="sec">실패했을 때 판정한 포켓몬이 받는 것 <span class="sp"></span>${penExSel('fail')}<button class="btn xs ghost" data-sk="pensave" data-t="fail" title="이 칸을 패널티 예시로 저장">저장</button></div>
${penFields('fail', X)}</div></div>
   <label class="small tg" style="margin-top:6px;display:block"><input type="checkbox" id="pen_auto" ${cfg().penAuto ? 'checked' : ''}> 실패가 확정되면 자동으로 건다 (끄면 GM 이 제시 탭에서 손으로)</label>`
      : ''
  }</div>`;
  }
  const splitL = s =>
    String(s || '')
      .split(/[,，、·\/]/)
      .map(x => x.trim())
      .filter(Boolean)
      .slice(0, 8);
  function grabOffer(md) {
    F.label = $('#so_label', md).value.trim();
    F.stat = segVal(md, 'stat') || '지시';
    F.base = +segVal(md, 'base') || 0;
    F.scene = segVal(md, 'scene') || 'rp';
    F.target = +$('#so_target', md).value || 10;
    F.npc = +segVal(md, 'npc') || 0;
    F.npcMod = +($('#so_npcmod', md) || {}).value || 0;
    F.npcDef = segVal(md, 'npcdef') || 'npc';
    F.pm = +segVal(md, 'pm') || 0;
    F.twice = +segVal(md, 'twice') || 0;
    F.fit = {
      types: [...md.querySelectorAll('[data-fty].on')].map(x => x.dataset.fty),
      moves: splitL($('#so_fmv', md).value),
      abil: splitL($('#so_fab', md).value),
      pow: Math.max(0, +($('#so_fpow', md) || {}).value || 0),
      powType: ($('#so_fpt', md) || {}).value || '',
      etc: $('#so_fetc', md).value.trim().slice(0, 60)
    };
    F.noStep = +segVal(md, 'nostep') || 0;
    F.who = whoN(segVal(md, 'who'));
    F.ids = [...md.querySelectorAll('[data-so-id]:checked')].map(i => i.dataset.soId);
    if (F.penOpen) F.pen.fail = grabPen(md, 'fail', F.pen.fail);
  }
  function presetOf() {
    return {
      v: 4,
      noStep: F.noStep ? 1 : 0,
      label: F.label,
      stat: F.stat,
      base: F.base,
      scene: F.scene,
      who: whoN(F.who),
      target: F.target,
      npc: F.npc,
      npcMod: F.npcMod,
      npcDef: F.npcDef,
      pm: F.pm,
      twice: F.twice,
      fit: JSON.parse(JSON.stringify(F.fit)),
      pen: { fail: F.pen.fail }
    };
  }
  function loadPreset(o) {
    o = upOffer(o);
    F.from = null;
    Object.assign(F, {
      noStep: +o.noStep ? 1 : noStepDef(),
      label: o.label || '',
      stat: o.stat || '지시',
      base: o.base ?? 3,
      scene: SCN[o.scene] ? o.scene : 'rp',
      who: whoN(o.who),
      target: +o.target || 10,
      auto: '',
      npc: +o.npc || 0,
      npcMod: o.npcMod != null ? +o.npcMod : ((NPC.find(x => x[0] === +o.npc) || [])[2] ?? 2),
      npcDef: o.npcDef || 'npc',
      pm: +o.pm || 0,
      twice: +o.twice || 0,
      fit: Object.assign({ types: [], moves: [], abil: [], etc: '' }, o.fit || {}),
      pen: { fail: penNorm((o.pen || {}).fail) }
    });
    F.penOpen = penHas(F.pen.fail);
  }
  /* 제시 만들기 (GM 창 · 던전 공용) */
  function mkOffer(o, ids) {
    const npc = NPC.find(x => x[0] === +o.npc && x[0]);
    return {
      id: 'o' + Date.now().toString(36),
      v: 4,
      label: o.label || '',
      stat: o.stat || '지시',
      base: +o.base || 0,
      scene: SCN[o.scene] ? o.scene : 'rp',
      who: whoN(o.who),
      ...(o.who === 'rand' && ids && ids.length ? { pick: ids[Math.floor(Math.random() * ids.length)] } : {}),
      target: +o.target || 10,
      auto: o.auto || '',
      npc: npc ? (npc[0] === 9 ? '상대' : npc[1]) : '',
      npcMod: npc ? +o.npcMod || 0 : 0,
      npcDef: o.npcDef === 'pc' ? 'pc' : 'npc',
      pm: +o.pm || 0,
      twice: +o.twice || 0,
      fit: Object.assign({ types: [], moves: [], abil: [], etc: '' }, o.fit || {}),
      pen: { fail: penNorm((o.pen || {}).fail), auto: cfg().penAuto ? 1 : 0 },
      ids,
      noStep: o.noStep == null || o.noStep === '' ? noStepDef() : +o.noStep ? 1 : 0,
      at: Date.now(),
      ...gainOf(o)
    };
  }
  /* 11-04 망령 「대성공 이득 고쳐」: 성공 보상(gain) · 대성공 이득(gainCrit) — 시뮬 dungeon.js 와 같은 칸. 지금은 경계도(al) · 메모만. 던전 생성기 기본 = 대성공 경계도 −10 (옛 방은 sk 에 없고 방 메모에만 「대성공: 경계도 −N」 → dgNorm 이 메모에서 읽어 채운다) */
  function gainOf(o) {
    const out = {};
    for (const k of ['gain', 'gainCrit']) {
      const g = o && o[k];
      if (g && typeof g === 'object' && (+g.al || g.memo)) out[k] = { al: Math.round(+g.al || 0), memo: String(g.memo || '').slice(0, 60) };
    }
    return out;
  }
  async function applyGain(O, ri) {
    const L = [];
    for (const [k, need] of [
      ['gain', 3],
      ['gainCrit', 4]
    ]) {
      const g = O && O[k];
      if (!g || ri < need) continue;
      let t = '';
      if (+g.al) {
        const DG = window.OM_DG_UI;
        try {
          t = DG && DG.alAdd ? await DG.alAdd(+g.al, (k === 'gainCrit' ? '대성공' : '성공') + (g.memo ? ' — ' + g.memo : '')) : '';
        } catch (e) {
          console.warn(e);
        }
      }
      L.push(t || (k === 'gainCrit' ? '대성공 이득' : '성공 보상') + (g.memo ? ' — ' + g.memo : ''));
    }
    return L;
  }
  function offerLog(o, by) {
    const T = trs();
    return `【스킬 체크】 ${o.label || '판정'}${by ? ' · ' + by : ''}\n${o.scene === 'solo' ? o.stat + ' · 트레이너만 (포켓몬 없이)' : `${o.stat} + ${BASE[o.base]} · ${o.scene === 'field' ? '필드 포켓몬' : '동행 포켓몬'}`}${isRep(o) ? ' · ' + WHO_KO[o.who] + (pickN(o) ? ' — ' + pickN(o) + ' 이(가) 뽑혔다' : '') : o.ids.length > 1 ? ' · 다같이' : ''} · ${o.npc ? `대결 (${o.npc} 2d6${sgn(o.npcMod)}, 막는 쪽 ${o.npcDef === 'pc' ? '우리' : '상대'})` : '목표 ' + o.target}${o.pm ? ' · ' + (o.pm > 0 ? '유리 ' : '불리 ') + sgn(o.pm) : ''}${o.twice ? ' · 두 번 굴려 ' + (o.twice > 0 ? '높은' : '낮은') + ' 값' : ''}${fitTxt(o) ? '\n적합: ' + fitTxt(o) : ''}\n대상: ${o.ids.map(i => (T[i] || {}).name).join(', ')}${penHas(o.pen.fail) ? '\n실패하면: ' + penTxt(o.pen.fail) : ''}${o.noStep ? '\n이 체크는 실패해도 트레이너 상태 단계가 오르지 않는다' : ''}`;
  }
  /* 한 트레이너가 이 제시를 굴릴 때 고를 수 있는 것과 확률 (미리보기 · 플레이어 창) */
  function optionsOf(tid, O) {
    const t = trs()[tid];
    const k = tsk(tid);
    const out = [];
    if (!t) return out;
    for (const mid of compOf(tid, O.scene).ids) {
      const c = calcOf(tid, O, { how: 'mon', mid });
      out.push({ how: 'mon', mid, name: mons()[mid].name, c, o: oddsFor(c, O) });
    }
    /* 11-05 은열쇠 「협력」: 이번 체크에 일행의 동행 포켓몬 중 하나 (필드에 없어도) */ {
      const ek = O.free ? null : ekFor(tid, O);
      if (ek && ek.code === '동료포켓몬' && O.scene !== 'solo') {
        const R = R3();
        const ids = new Set([...(O.ids || []), ...((R && R.members && R.members()) || [])]);
        const have = new Set(out.map(x => x.mid));
        for (const m of Object.values(mons())) {
          if (!ids.has(m.tid) || have.has(m.id) || !alive(m)) continue;
          const c = calcOf(tid, O, { how: 'mon', mid: m.id });
          out.push({ how: 'mon', mid: m.id, name: `${m.name} (${(trs()[m.tid] || {}).name || ''} · 협력)`, c, o: oddsFor(c, O) });
        }
      }
    }
    {
      const c = calcOf(tid, O, { how: 'alone' });
      out.push({ how: 'alone', name: O.scene === 'solo' ? '트레이너만' : '혼자', c, o: oddsFor(c, O) });
    }
    if (O.stat === '능력' && supMax(t) > 0) {
      const c = calcOf(tid, O, { how: 'super' });
      out.push({ how: 'super', name: '초상 능력', c, o: oddsFor(c, O), left: supMax(t) - k.sup });
    }
    return out;
  }

  /* 던전 방에 둔 체크 → 제시할 값 (장면 기본 = 필드 · 자동 난이도는 목표치로) */
  function roomOffer(o0) {
    const u = upOffer(o0);
    if (!u.scene) u.scene = 'field';
    if (TIER[u.auto] && !+u.npc) u.target = TIER[u.auto];
    return u;
  }
  /* 체크 하나의 대가 · 이득을 글로 (던전 「스킬 체크 제시」 창) */
  function stakesOf(o0) {
    const o = mkOffer(roomOffer(o0), []);
    const pen = penHas(o.pen.fail) ? penTxt(o.pen.fail) : '';
    const win = [o.gain && ['성공', o.gain], o.gainCrit && ['대성공', o.gainCrit]]
      .filter(Boolean)
      .map(([k, g]) => `${k} ${[+g.al ? '경계도 ' + sgn(+g.al) : '', g.memo].filter(Boolean).join(' · ')}`);
    return { fail: [o.noStep ? '상태 단계 그대로' : '상태 단계 +1', pen].filter(Boolean).join(' · '), win: win.join(' / ') };
  }
  /* 01-02 망령 「이미 정해진 체크여도 수정해서 제시할 수 있어야」: 방의 체크를 GM 제시 폼에 채워 연다 — 적합 · 대결 · 실패 대가까지 고친다. from = 폼에 칸이 없는 것(방 이름 · 성공 보상)으로, 한 번 제시하면 비운다 */
  function openWith(o0, ids, by) {
    const o = roomOffer(o0);
    loadPreset(o);
    F.ids = ids.slice();
    F.from = { by, ...gainOf(o) };
    openGm('offer');
  }
  /* 10-31 망령 「던전 체크는 대표 한 명만 굴려 한 번만 오른다」: 대표를 고를 때 보여 줄 각자 가장 좋은 성공률 */
  function bestOdds(tid, o0) {
    try {
      const O = mkOffer(roomOffer(o0), [tid]);
      let b = null;
      for (const x of optionsOf(tid, O)) if (!b || x.o.ok > b.o.ok) b = x;
      return b ? { ok: b.o.ok, crit: b.o.crit, name: b.name, mid: b.mid || '', mod: b.c.mod, parts: b.c.parts } : null;
    } catch (e) {
      return null;
    }
  }
  /* 12-23 망령 「스킬체크 ui나 구조, 조작 더 개선」: 제시 창 아래에 늘 붙어 있는 줄 — 지금 폼을 한 줄로 (내려가지 않고 바로 제시) */
  function offerFoot(md, o, mods) {
    const el = $('#so_sum', md);
    if (!el) return;
    const n = md.querySelectorAll('[data-so-id]:checked').length;
    const what = o.scene === 'solo' ? `${o.stat} · 트레이너만` : `${o.stat} + ${BASE[o.base] ?? '?'}`;
    const goal = o.npc ? `대결 ${o.npc} 2d6${sgn(+o.npcMod || 0)}` : `목표 ${o.target}`;
    const who = n > 1 ? WHO_KO[whoN(segVal(md, 'who'))] || '다같이' : '';
    el.innerHTML = `<b>${esc(what)}</b> · ${esc(goal)} · ${n ? `대상 ${n}명${who ? ' (' + esc(who) + ')' : ''}` : '<span class="warn">대상을 골라 줘</span>'}${mods.length ? ' · ' + esc(mods.join(' · ')) : ''}`;
  }
  /* 12-23 같은 말: 최근 판정은 한 줄씩 — 눌러야 굴림 내역이 펴진다 */
  function histRowHtml(h) {
    const L = String(h.text || '').split('\n');
    return `<details style="border-left-color:${COL[h.ri] || '#555'}"><summary><span class="skres" style="background:${COL[h.ri] || '#555'}">${esc(RES[h.ri] || '?')}</span> ${esc(L[0])}</summary><div>${esc(L.slice(1).join('\n'))}</div></details>`;
  }
  /* 12-23 같은 말: 굴릴 때 가장 성공률 높은 짝을 미리 골라 둔다 (횟수를 쓰는 초상 능력은 빼고 · 하나뿐이면 그것) */
  function preselectBest(sel) {
    if (!sel || sel.querySelector('.skopt.on')) return;
    let best = null;
    sel.querySelectorAll('.skopt:not(.off)').forEach(el => {
      if (el.dataset.how === 'super') return;
      if (!best || +el.dataset.ok > +best.dataset.ok) best = el;
    });
    if (best) best.classList.add('on');
  }
  /* 12-23 같은 말: 상태 탭 — 체크 목록에서 숨긴 트레이너는 아래에 접어 둔다 (보이는 사람이 위에 모인다) */
  function statusSplit(list, rowHtml) {
    const shown = list.filter(t => !skHidden(t.id)).map(rowHtml);
    const hid = list.filter(t => skHidden(t.id)).map(rowHtml);
    return (
      shown.join('') +
      (hid.length ? `<details class="skhidbox"><summary>체크 목록에서 숨긴 트레이너 ${hid.length}명</summary>${hid.join('')}</details>` : '')
    );
  }
  /* 12-23 같은 말: 제시된 체크 머리 — 몇 명이 굴렸는지 (대표 · 랜덤 체크는 한 명이면 끝) */
  function offerProgress(O, R) {
    const ids = O.ids || [];
    const need = isRep(O) ? Math.min(1, ids.length) : ids.length;
    const got = isRep(O) ? (repRoller(O, R) ? 1 : 0) : ids.filter(id => R[id] && R[id].offerId === O.id && !R[id].pend).length;
    return { need, got, done: need > 0 && got >= need };
  }
  /* ----- GM 창 ----- */
  function openGm(tab) {
    tab = tab || 'offer';
    const K = st();
    const T = Object.fromEntries(Object.entries(trs()).filter(([, t]) => t && t.kind !== 'npc'));
    const O = K.offer ? upOffer(K.offer) : null;
    const R = K.res || {};
    const C = cfg();
    const presets = K.presets || [];
    const ids = (F.ids || Object.keys(T)).filter(id => !skHidden(id));
    const resCell = id => {
      const r = R[id];
      const done = r && O && r.offerId === O.id;
      if (!done) return '<span class="small dim">아직 안 굴림</span>';
      return `<span class="skres" style="background:${COL[r.ri]}">${RES[r.ri]}</span><span class="small dim">${esc(r.total)} / ${esc(r.target)} · ${esc(r.how === 'mon' ? r.monName : r.how === 'super' ? '초상 능력' : '혼자')}</span>${r.pend ? '<span class="tag">묘수 고민 중</span>' : ''}${r.step ? `<span class="tag">${STEP[r.step.prev]} → ${STEP[r.step.now]}</span>` : ''}${r.cover ? `<span class="tag">커버 ${esc(r.cover.name)}</span>` : ''}${r.penDone ? '<span class="tag">묶음 적용됨</span>' : ''}`;
    };
    const offerTab = `${
      O
        ? `<div class="skcard hit"><div class="sec">지금 제시된 체크 <span class="note">${esc(O.label || '')}</span><span class="tag ${offerProgress(O, R).done ? 'ok' : ''}">${offerProgress(O, R).got} / ${offerProgress(O, R).need} 굴림</span><span class="sp"></span><button class="btn xs ${offerProgress(O, R).done ? 'pri' : 'ghost'}" data-sk="close">마감 (제시 거두기)</button></div><div class="small">${offerSummary(O)}</div>${penLine(O.pen)}
     ${isRep(O) && (O.ids || []).length > 1 ? `<div class="skwho2 rep"><b>${WHO_KO[O.who]}</b> — ${repRoller(O, R) ? `대표 ${esc((trs()[repRoller(O, R)] || {}).name || '')} 가 굴렸다` : O.who === 'rand' ? `${esc(pickN(O))} 이(가) 뽑혔다 · 그 사람만 굴린다 (GM 은 「대신 굴리기」)` : '아직 아무도 안 굴림 · 먼저 굴린 한 명이 대표 (GM 은 「대신 굴리기」로 골라 굴릴 수 있다)'}</div>` : ''}
     <div class="sklist" style="margin-top:6px">${(O.ids || [])
       .map(id => {
         const r = R[id];
         const done = r && r.offerId === O.id;
         const rr = repRoller(O, R);
         const byRep = rr && rr !== id;
         const t = T[id] || trs()[id] || {};
         const cm = (tsk(id).comp || []).map(x => mons()[x]).filter(Boolean);
         return `<div class="skrow wrap">${av(t.image, t.name)}${cm.length ? `<span class="skprow" title="동행: ${esc(cm.map(m => m.name).join(', '))}">${cm.map(m => av(m.image, m.name, 'sm')).join('')}</span>` : ''}<b>${esc(t.name)}</b>${byRep ? `<span class="small dim">대표 ${esc((trs()[rr] || {}).name || '')} 가 굴렸다 · ${R[rr] && !R[rr].pend ? esc(RES[R[rr].ri]) : '묘수 고민 중'}</span>` : resCell(id)}<span class="sp"></span>${done && r.pend ? `<button class="btn xs" data-sk="settle" data-tid="${id}" title="묘수를 쓰지 않고 실패를 확정한다">실패 확정</button>` : ''}${done && r.ri === 1 && !r.pend && !r.penDone && penHas(O.pen.fail) ? `<button class="btn xs" data-sk="penapply" data-tid="${id}">묶음 걸기</button>` : ''}${byRep ? '' : `<button class="btn xs ghost" data-sk="rollfor" data-tid="${id}">${done ? '열기' : '대신 굴리기'}</button>`}${done ? `<button class="btn xs ghost" data-sk="discard" data-tid="${id}" title="이 굴림을 없던 것으로 — 다시 굴릴 수 있다">판정 버리기</button>` : ''}</div>`;
       })
       .join('')}</div></div>`
        : ''
    }
    <div class="skcard sknew"><div class="sec">새 체크 제시 <span class="sp"></span><select id="so_ex" title="예시·저장한 제시 불러오기"><option value="">예시 불러오기…</option>${presets.length ? `<optgroup label="내가 저장한 것">${presets.map(p => `<option value="my:${p.id}">${esc(p.name)}</option>`).join('')}</optgroup>` : ''}<optgroup label="기본">${EX.map((e, i) => (exHide('check').includes(e.name) ? '' : `<option value="ex:${i}">${esc(e.name)}</option>`)).join('')}</optgroup></select><button class="btn xs ghost" data-sk="exsave" title="지금 폼을 예시로 저장">저장</button><button class="btn xs" data-sk="exmgr" data-t="check" title="체크 · 패널티 예시를 한 번에 보고 관리">예시 관리</button></div>
     <div class="skstep"><div class="skh"><i>1</i>무엇을 <small>트레이너 자질 + 포켓몬 종족값</small></div>
      <div class="fr"><span class="lbl">상황</span><input type="text" id="so_label" placeholder="예) 고대 문자를 해독한다" value="${esc(F.label)}" style="flex:1;min-width:0"></div>
      <div class="fr"><span class="lbl">자질</span>${seg(
        'stat',
        SK.map(s => [s, s, SK_HINT[s]]),
        F.stat
      )}</div>
      <div class="fr skmonly"><span class="lbl">종족값</span>${seg(
        'base',
        BASE.map((b, i) => [i, b, BASE_HINT[i]]),
        F.base
      )}</div>
      <div class="fr"><span class="lbl">장면</span>${seg(
        'scene',
        [
          ['rp', 'RP · 동행 포켓몬'],
          ['field', '던전 · 배틀 · 필드 포켓몬'],
          ['solo', '트레이너만 (포켓몬 없이)', '2d6 + 자질 · 종족값 · 포켓몬 적합 · 커버 없음']
        ],
        F.scene
      )}</div>
      <div class="fr"><span class="lbl">누가 굴리나</span>${seg(
        'who',
        [
          ['all', '다같이', '대상 모두가 한 번씩 굴린다'],
          ['rep', '대표 1명', '대상 중 먼저 굴린 한 명의 결과가 모두의 결과 · 실패 대가도 그 사람에게 한 번'],
          ['rand', '랜덤 1명', '제시할 때 대상 중 무작위로 한 명을 뽑아 그 사람만 굴린다 · 결과가 모두의 결과 · 실패 대가도 그 사람에게 한 번']
        ],
        whoN(F.who)
      )}</div></div>
     <div class="skstep"><div class="skh"><i>2</i>누가 <small>눌러서 넣고 빼기 · 목록에서 빼 두려면 「상태」 탭의 「숨기기」</small></div>
      <span class="chips">${
        Object.values(T)
          .filter(t => !skHidden(t.id))
          .map(t => {
            const cp = compOf(t.id, F.scene);
            return `<label class="chip skwhochip ${ids.includes(t.id) ? 'on' : ''}"><input type="checkbox" data-so-id="${t.id}" ${ids.includes(t.id) ? 'checked' : ''} hidden>${av(t.image, t.name)}<span class="skmonly">${cp.ids.map(id => av(mons()[id].image, mons()[id].name, 'sm')).join('')}</span> ${esc(t.name)}${tsk(t.id).inj ? ' · ' + STEP[tsk(t.id).inj] : ''}</label>`;
          })
          .join('') || '<span class="dim small">로스터에 트레이너가 없다</span>'
      }</span></div>
     <div class="skstep"><div class="skh"><i>3</i>목표 <small>난이도를 고르거나 · 상대와 겨룬다</small></div>
      <div class="fr"><span class="lbl">난이도</span><span class="chips">${DIFF.map(([v, n]) => `<span class="chip ${F.target === v ? 'on' : ''}" data-diff="${v}">${n} ${v}</span>`).join('')}</span><label class="sktg">목표 <input type="number" class="n xs" id="so_target" value="${F.target}"></label></div>
      <div class="fr"><span class="lbl">대결 판정</span>${seg(
        'npc',
        NPC.map(([v, n, m]) => [v, v && m != null ? `${n} ${sgn(m)}` : n]),
        F.npc
      )}</div>
      <div class="fr" id="so_npcrow" style="${F.npc ? '' : 'display:none'}"><span class="lbl">상대</span><span class="small dim">2d6</span><input type="number" class="n xs" id="so_npcmod" value="${F.npcMod}" title="상대 자질 + 종족값 + 적합"><span class="small dim">막는 쪽 (동점이면 이긴다)</span>${seg(
        'npcdef',
        [
          ['npc', '상대'],
          ['pc', '우리']
        ],
        F.npcDef
      )}</div>
      <div id="so_lad"></div></div>
     <details class="skstep skmod" ${fitTxt(F) ? 'open' : ''}><summary class="skh"><i>4</i>적합 <small id="so_fitsum"></small></summary>
      <div class="fr skmonly" style="align-items:flex-start"><span class="lbl">타입</span><span class="chips sktys">${TYPES.map(ty => {
        const c = tyCol(ty);
        return `<span class="chip skty ${F.fit.types.includes(ty) ? 'on' : ''}" data-fty="${ty}" style="--tb:${c.bg};--tf:${c.fg}">${ty}</span>`;
      }).join('')}</span></div>
      <div class="fr skmonly"><span class="lbl">기술</span><input type="text" id="so_fmv" value="${esc(F.fit.moves.join(', '))}" placeholder="예) 사이코키네시스, 고속이동 (쉼표로)" style="flex:1;min-width:0"></div>
      <div class="fr skmonly"><span class="lbl">기술 위력</span><input type="number" class="n xs" id="so_fpow" min="0" step="10" value="${+F.fit.pow || ''}" placeholder="0"><span class="small dim">이상</span><select id="so_fpt"><option value="">아무 타입 기술</option>${TYPES.map(ty => `<option ${F.fit.powType === ty ? 'selected' : ''}>${ty}</option>`).join('')}</select><span class="small dim">기술 이름 · 위력 · 특성 중 하나만 맞아도 +1</span></div>
      <div class="fr skmonly"><span class="lbl">특성</span><input type="text" id="so_fab" value="${esc(F.fit.abil.join(', '))}" placeholder="예) 위협" style="flex:1;min-width:0"></div>
      <div class="fr"><span class="lbl">기타</span><input type="text" id="so_fetc" value="${esc(F.fit.etc)}" placeholder="예) 물에 뜰 수 있는 포켓몬 — 굴릴 때 고르면 +1" style="flex:1;min-width:0"></div></details>
     <details class="skstep skmod" ${F.pm || F.twice ? 'open' : ''}><summary class="skh"><i>5</i>상황 보정 <small id="so_modsum"></small></summary>
      <div class="fr"><span class="lbl">± 보정</span>${seg(
        'pm',
        [
          [-2, '−2'],
          [-1, '−1'],
          [0, '없음'],
          [1, '+1'],
          [2, '+2']
        ],
        F.pm
      )}<span class="small dim">도구 · 환경 · 준비 · 서두름</span></div>
      <div class="fr"><span class="lbl">두 번 굴리기</span>${seg(
        'twice',
        [
          [-1, '낮은 값'],
          [0, '없음'],
          [1, '높은 값']
        ],
        F.twice
      )}<span class="small dim">굉장히 유리 / 불리</span></div></details>
     <div class="skstep"><div class="skh"><i>6</i>실패하면 <small>트레이너 상태 단계 + 판정한 포켓몬의 패널티 묶음</small></div><div class="fr"><span class="lbl">상태 단계</span>${seg(
       'nostep',
       [
         [0, '한 단계 오른다 (기본)'],
         [1, '오르지 않는다']
       ],
       (F.noStep == null ? noStepDef() : F.noStep) ? 1 : 0
     )}</div>${penBox(F.pen)}</div>
     <div class="skprev"><div class="skh">미리보기 <small>이대로 제시하면</small></div><div id="so_prev"></div></div>
     <div class="row skgo"><span class="small" id="so_sum"></span><span class="sp"></span><button class="btn pri big" data-sk="offer" title="제시하면 로그에 카드가 나가고, 대상은 상단 「스킬 체크」에서 굴린다">제시 (모두에게)</button></div></div>
    <div class="skcard"><div class="sec">최근 판정 <span class="note">${(K.hist || []).length}</span></div><div class="skhist">${
      (K.hist || []).slice(-12).reverse().map(histRowHtml).join('') || '<span class="dim small">없음</span>'
    }</div></div>`;
    const statusTab = `<div class="skcard"><div class="sec">트레이너 상태 <span class="note">상태 단계 · 묘수 · 초상 능력 · 동행</span></div>
     <div class="sklist">${
       statusSplit(Object.values(T), t => {
         const k = tsk(t.id);
         const mm = myosuMax(t),
           sm = supMax(t);
         return `<div class="skrow wrap ${k.hide ? 'skhid' : ''}">${av(t.image, t.name, 'big')}<div class="skwho"><b>${esc(t.name)}</b>${k.hide ? ' <span class="tag">체크 목록에서 숨김</span>' : ''}<small>${SK.map(s => s + ' ' + esc(rankOf(t, s) || '-')).join(' · ')}</small></div>
       <span class="skstat"><small>상태</small>${seg(
         'inj_' + t.id,
         STEP.map((n, i) => [i, n]),
         k.inj
       )}</span>
       <span class="skstat"><small>묘수</small><b>${mm ? k.myosu + '/' + mm : '—'}</b></span><span class="skstat"><small>초상 능력</small><b>${sm ? k.sup + '/' + sm : '—'}</b></span><span class="skstat"><small>강인함</small><b>${tough(t) ? '○' : '—'}</b></span>
       <span class="skstat"><small>동행 (${compCap(t.id, 'rp')})</small><span class="skprow">${
         k.comp
           .filter(id => mons()[id])
           .map(id => `${av(mons()[id].image, mons()[id].name)}<b style="font-size:12px">${esc(mons()[id].name)}</b>`)
           .join('') || '<b>—</b>'
       }</span></span><span class="sp"></span>${statusRowBtns(t, k)}</div>`;
       }) || '<div class="dim small">로스터에 트레이너가 없다</div>'
     }</div>
     <div class="row" style="margin-top:10px;gap:6px"><button class="btn pri" data-sk="healall" title="상태 단계가 있는 트레이너 모두 한 단계씩 회복 (빈사 → 중상 → 부상 → 건강)">모두 한 단계 회복</button><button class="btn" data-sk="keybase" title="은열쇠 덱 손패를 각자 저장한 「기본 손패」로 · 코스트를 처음 값으로 (기본 손패가 없는 사람은 손패 그대로)">은열쇠 시작 상태로</button><button class="btn" data-sk="scene" title="빈사인 트레이너를 중상으로 되돌린다">장면 끝 (빈사 → 중상)</button><button class="btn ghost" data-sk="session" title="묘수 · 초상 능력 · 상태 단계 모두 초기화">세션 시작 (전부 초기화)</button><span class="sp"></span><span class="small dim">휴식은 「휴식」 탭에서 단계별로</span></div></div>`;
    const restTab = (() => {
      const kind = F.restKind || 'long';
      const R = restCfg(kind);
      const kn = KINDS.find(k => k[0] === kind);
      const tg = (k, lab, sub) =>
        `<label class="skrow tog ${+R[k] ? 'on' : ''}"><input type="checkbox" data-rest="${k}" ${+R[k] ? 'checked' : ''} hidden><i class="sw"></i><div><b>${lab}</b>${sub ? `<small>${sub}</small>` : ''}</div></label>`;
      const amt = (k, lab, list) =>
        `<div class="fr"><span class="lbl">${lab}</span>${seg('rest_' + k, list, list.some(o => String(o[0]) === String(R[k])) ? String(R[k]) : 'x')}<input type="text" class="n xs" data-restv="${k}" value="${list.some(o => String(o[0]) === String(R[k])) ? '' : esc(R[k])}" placeholder="직접"></div>`;
      const nsel = (k, lab, sub) => {
        const v = String(R[k] == null ? 'all' : R[k]);
        const isN = v !== 'all' && v !== '0';
        return `<div class="skrow on"><div style="flex:1"><b>${lab}</b>${sub ? `<small>${sub}</small>` : ''}</div>${seg(
          'rest_' + k,
          [
            ['0', '안 함'],
            ['all', '전부'],
            ['n', '개수']
          ],
          isN ? 'n' : v
        )}<input type="number" class="n xs" data-restn="${k}" value="${isN ? esc(v) : ''}" placeholder="개" style="${isN ? '' : 'visibility:hidden'}"></div>`;
      };
      return `<div class="skcard"><div class="sec">휴식 단계 <span class="note">종류마다 따로 저장 · 선언하면 로스터 트레이너 전원과 소지 포켓몬에 적용 · 휴대폰 캘린더의 「회복」은 자기만</span></div>
    <div class="fr">${seg(
      'restkind',
      KINDS.map(k => [k[0], k[1] + ' · ' + k[2]]),
      kind
    )}<span class="sp"></span><button class="btn pri" data-sk="restgo">「${kn[1]}」 선언 (전원)</button></div>
    <div class="skcols"><div><div class="sec">포켓몬</div>${amt('hp', '「HP」 회복', [
      ['0', '회복 안 함'],
      ['1/4', '1/4'],
      ['1/2', '1/2'],
      ['full', '전부']
    ])}${tg('hp_one', '트레이너마다 1체만', '트레이너마다 가장 다친 포켓몬 하나만 (숨돌리기 기본)')}
      ${tg('revive', '빈사 포켓몬 부활', '「HP」 0 인 포켓몬을 일으킨다')}${
        +R.revive
          ? amt('revive_hp', '부활 시 「HP」', [
              ['1', '1'],
              ['1/4', '1/4'],
              ['1/2', '1/2'],
              ['full', '전부']
            ])
          : ''
      }
      ${tg('cure_ab', '상태 이상 치유', '독 · 화상 · 마비 · 잠듦 · 얼음 등')}${tg('cure_sp', '상태 변화 치유', '혼란 · 랭크 외 일시 효과 등')}
      ${nsel('pot_pk_n', '포켓몬 【N/시】 회복', '포텐셜 · 전용 · 특성 (개수면 트레이너당 합계)')}</div>
     <div><div class="sec">트레이너</div>${nsel('ord_n', '4식 6령 회복', '전부 = 제작한 값으로 (트레이너마다)')}<div class="skrow on"><div style="flex:1"><b>파티 4식 · 6령 회복</b><small>일행 전체에서 합쳐 n 개</small></div>4식 <input type="number" class="n xs" data-restp="ord_po" value="${+R.ord_po || 0}" min="0" max="9"> 6령 <input type="number" class="n xs" data-restp="ord_pc" value="${+R.ord_pc || 0}" min="0" max="9"></div>${nsel('pot_tr_n', '고유 포텐셜 횟수 회복', '횟수 제한이 있는 고유 포텐셜')}
      ${tg('inou', '초상 능력 횟수 회복', '능력 A 이상의 특화')}
      ${amt('card_n', '은열쇠 카드 뽑기', [
        ['0', '안 함'],
        ['1', '1장'],
        ['2', '2장'],
        ['reset', '전부 섞고 다시']
      ])}
      <div class="skrow on"><div style="flex:1"><b>상태 단계 회복</b><small>빈사 → 중상 → 부상 → 건강</small></div>${seg(
        'rest_inj_n',
        [
          [0, '안 함'],
          [1, '1단계'],
          [2, '2단계'],
          [3, '전부']
        ],
        +R.inj_n || 0
      )}</div></div></div>
    <div class="row" style="margin-top:10px"><button class="btn ghost" data-sk="restdef">「${kn[1]}」 기본값</button><span class="sp"></span><button class="btn" data-sk="restsave">「${kn[1]}」 설정 저장</button></div></div>`;
    })();
    const cfgTab = (() => {
      const D = A().ST.state.deck2 || {};
      const decks = Object.entries(D.decks || {});
      const dk = (D.decks || {})[C.cards.deck];
      const cards = dk ? Object.entries(dk.cards || {}) : [];
      const csel = (k, lab) =>
        `<label>${lab} <select id="sc_${k}" ${dk ? '' : 'disabled'}><option value="">없음</option>${cards.map(([cid, c]) => `<option value="${esc(cid)}" ${C.cards[k] === cid ? 'selected' : ''}>${esc(c.n || cid)}</option>`).join('')}</select></label>`;
      return `<div class="skcard"><div class="sec">판정</div><div class="skcfg">
     <label>대성공: 목표 + <input type="number" class="n xs" id="sc_crit" value="${C.crit}" min="1" max="12"> 이상 (6·6 은 언제나)</label></div>
    <div class="sec" style="margin-top:10px">상태 단계</div><div class="skcfg">
     <label>부상: 모든 판정 − <input type="number" class="n xs" id="sc_injPen" value="${C.injPen}" min="0" max="5"></label><label>부상 될 때 6령 <input type="number" class="n xs" id="sc_injOc" value="${C.injOc}" min="0" max="5"> 개 소실</label><label>중상 될 때 4식 <input type="number" class="n xs" id="sc_injOo" value="${C.injOo}" min="0" max="5"> 개 소실</label><label class="tg" title="체크를 제시할 때 6번 「실패하면 — 상태 단계」의 기본값. 체크마다 바꿀 수 있다"><input type="checkbox" id="sc_stepFail" ${+C.stepFail ? 'checked' : ''}> 실패하면 상태 단계 한 단계 오름 (기본값)</label></div>
    <div class="sec" style="margin-top:10px">커버</div><div class="skcfg">
     <label class="tg" title="선택 규칙 · 은열쇠 덱을 쓰는 캠페인은 끈다 (덱이 실패의 대가를 받는다)"><input type="checkbox" id="sc_coverOn" ${+C.coverOn ? 'checked' : ''}> 커버 쓰기</label><label>커버한 포켓몬 대미지 (최대 HP) <input type="text" class="n xs" id="sc_coverHp" value="${esc(C.coverHp)}" placeholder="1/4"></label><label title="트레이너 한 명이 휴식(짧은 이상) 사이에 받을 수 있는 커버 · 0 = 제한 없음">받는 커버 휴식 사이 <input type="number" class="n xs" id="sc_coverN" value="${+C.coverN || 0}" min="0" max="9">회</label><label class="tg"><input type="checkbox" id="sc_coverBall" ${+C.coverBall ? 'checked' : ''}> 볼 안의 포켓몬도 커버할 수 있다</label></div>
    <div class="sec" style="margin-top:10px">포켓몬 · 특화 횟수</div><div class="skcfg">
     <label>필드 포켓몬 수 (배틀 밖 던전) <input type="number" class="n xs" id="sc_fieldMax" value="${C.fieldMax}" min="1" max="6"></label>
     <label>묘수 A <input type="number" class="n xs" id="sc_myosuA" value="${C.myosuA}"></label><label>묘수 AA <input type="number" class="n xs" id="sc_myosuAA" value="${C.myosuAA}"></label>
     <label>초상 능력 A <input type="number" class="n xs" id="sc_supA" value="${C.supA}"></label><label>초상 능력 AA <input type="number" class="n xs" id="sc_supAA" value="${C.supAA}"></label>
     <label class="tg"><input type="checkbox" id="sc_penAuto" ${C.penAuto ? 'checked' : ''}> 패널티 묶음 자동 적용 (기본)</label></div>
    <div class="sec" style="margin-top:10px">덱 연동 · 상태 카드 <span class="note">단계가 바뀌면 그 트레이너 손패에 이 카드 하나만 둔다 (GM 화면이 켜져 있을 때)</span></div><div class="skcfg">
     <label>덱 <select id="sc_deck"><option value="">쓰지 않음</option>${decks.map(([id, x]) => `<option value="${esc(id)}" ${C.cards.deck === id ? 'selected' : ''}>${esc(x.name || id)}</option>`).join('')}</select></label>${csel('c1', '부상')}${csel('c2', '중상')}${csel('c3', '빈사')}</div>
    <div class="row" style="margin-top:10px"><span class="small dim">휴식 단계의 내용은 「휴식」 탭, 제시 예시는 「제시」 탭의 저장 버튼</span><span class="sp"></span><button class="btn pri" data-sk="cfgsave">저장</button></div></div>`;
    })();
    const md = A().openModal(
      `<div class="mhead"><h2>스킬 체크 <span class="small dim">GM</span></h2><span class="tabs2" style="margin-left:14px;flex:0 1 420px">${[
        ['offer', '제시'],
        ['status', '상태'],
        ['rest', '휴식'],
        ['cfg', '설정']
      ]
        .map(([k, n]) => `<button class="tab2 ${tab === k ? 'on' : ''}" data-skt="${k}">${n}</button>`)
        .join(
          ''
        )}</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="skwrap">${tab === 'offer' ? offerTab : tab === 'status' ? statusTab : tab === 'rest' ? restTab : cfgTab}</div>`
    );
    md.classList.add('wide');
    bindSeg(md);
    const re = t => {
      A().closeModal();
      openGm(t || tab);
    };
    md.querySelectorAll('[data-skt]').forEach(
      b =>
        (b.onclick = () => {
          if (tab === 'offer') grabOffer(md);
          re(b.dataset.skt);
        })
    );
    if (tab === 'offer') {
      md.querySelectorAll('[data-diff]').forEach(
        c =>
          (c.onclick = () => {
            $('#so_target', md).value = c.dataset.diff;
            md.querySelectorAll('[data-diff]').forEach(x => x.classList.toggle('on', x === c));
            prev();
          })
      );
      md.querySelectorAll('[data-fty]').forEach(
        c =>
          (c.onclick = () => {
            c.classList.toggle('on');
            prev();
          })
      );
      md.querySelectorAll('[data-so-id]').forEach(
        cb =>
          (cb.onchange = () => {
            cb.closest('.chip').classList.toggle('on', cb.checked);
            prev();
          })
      );
      /* 미리보기: 결과 칸 + 대상마다 고를 수 있는 포켓몬 · 혼자 · 초상 능력의 확률 */
      const prev = () => {
        const o = {
          stat: segVal(md, 'stat') || '지시',
          base: +segVal(md, 'base') || 0,
          scene: segVal(md, 'scene') || 'rp',
          who: segVal(md, 'who') === 'rep' ? 'rep' : 'all',
          target: +($('#so_target', md) || {}).value || 0,
          pm: +segVal(md, 'pm') || 0,
          twice: +segVal(md, 'twice') || 0,
          fit: {
            types: [...md.querySelectorAll('[data-fty].on')].map(x => x.dataset.fty),
            moves: splitL($('#so_fmv', md).value),
            abil: splitL($('#so_fab', md).value),
            pow: +($('#so_fpow', md) || {}).value || 0,
            powType: ($('#so_fpt', md) || {}).value || ''
          }
        };
        const nv = +segVal(md, 'npc') || 0;
        const npc = NPC.find(x => x[0] === nv && nv);
        const nr = $('#so_npcrow', md);
        if (nr) nr.style.display = npc ? '' : 'none';
        if (npc) {
          const mi = $('#so_npcmod', md);
          if (npc[2] != null && mi && mi.dataset.npc !== String(nv)) {
            mi.value = npc[2];
          }
          if (mi) mi.dataset.npc = String(nv);
          o.npc = npc[1];
          o.npcMod = +mi.value || 0;
          o.npcDef = segVal(md, 'npcdef') || 'npc';
        }
        const ms = [
          o.pm ? (o.pm > 0 ? '유리 ' : '불리 ') + sgn(o.pm) : '',
          o.twice ? '두 번 굴려 ' + (o.twice > 0 ? '높은' : '낮은') + ' 값' : ''
        ].filter(Boolean);
        const sm = $('#so_modsum', md);
        if (sm) sm.textContent = ms.length ? ms.join(' · ') : '없음 — 눌러서 열기';
        offerFoot(md, o, ms);
        const L = $('#so_lad', md);
        if (L)
          L.innerHTML = npc
            ? `<div class="small dim skinfo">목표 = 굴릴 때 상대가 2d6${sgn(o.npcMod)} 를 굴린 값${o.npcDef === 'pc' ? ' (같으면 우리가 이긴다)' : ' 보다 높아야 이긴다'}</div>`
            : ladder(o.target);
        o.fit.etc = (($('#so_fetc', md) || {}).value || '').trim();
        const fs = $('#so_fitsum', md);
        if (fs) fs.textContent = fitTxt(o) || '없음 — 눌러서 열기 (맞으면 하나마다 +1 · 최대 +3)';
        md.querySelectorAll('.skmonly').forEach(
          el => (el.style.display = o.scene === 'solo' ? 'none' : '')
        ); /* 트레이너만: 종족값 · 포켓몬 적합 칸을 숨긴다 */
        const ids = [...md.querySelectorAll('[data-so-id]:checked')].map(x => x.dataset.soId);
        const P = $('#so_prev', md);
        if (!P) return;
        o.ids = ids;
        if (!ids.length) {
          P.innerHTML = '<span class="small dim">대상을 고르면 각자 무엇을 굴리는지 보인다</span>';
          return;
        }
        P.innerHTML = `${ids.length > 1 ? `<div class="skwho2 ${o.who !== 'all' ? 'rep' : ''}">${o.who === 'rep' ? '<b>대표 1명</b> — 대상 중 먼저 굴린 한 명의 결과가 모두의 결과 (실패 대가도 그 사람에게 한 번)' : o.who === 'rand' ? '<b>랜덤 1명</b> — 제시할 때 대상 중 무작위 한 명을 뽑아 그 사람만 굴린다 (결과는 모두의 결과 · 실패 대가도 그 사람에게 한 번)' : '<b>다같이</b> — 대상 모두가 한 번씩 굴린다'}</div>` : ''}<div class="sklist">${ids
          .map(id => {
            const t = trs()[id];
            if (!t) return '';
            const k = tsk(id);
            if (k.inj >= 3)
              return `<div class="skrow"><b>${esc(t.name)}</b><span class="sp"></span><span class="small warn">빈사 — 이 장면에 참가할 수 없다</span></div>`;
            const op = optionsOf(id, o);
            const cp = compOf(id, o.scene);
            return `<div class="skrow wrap">${av(t.image, t.name)}<b>${esc(t.name)}</b><span class="small dim">${esc(o.stat)} ${esc(rankOf(t, o.stat) || 'D')}${k.inj ? ' · ' + STEP[k.inj] : ''}${cp.battle ? ' · 배틀 에리어' : ''}${o.scene === 'solo' ? ' · 트레이너만' : !cp.ids.length ? ` · ${SCN[o.scene]} 포켓몬 없음` : ''}</span><span class="sp"></span><span class="skprow">${op
              .map(x => {
                const m = x.mid ? mons()[x.mid] : null;
                return `<span class="skpp skpo" title="${esc(x.c.parts.map(p => p[0] + ' ' + sgn(p[1])).join(' · '))}">${m ? av(m.image, m.name) : x.how === 'alone' && o.scene === 'solo' ? av(t.image, t.name) : `<i class="skav">${x.how === 'super' ? '超' : '—'}</i>`}${esc(x.name)} 2d6${sgn(x.c.mod)} <b>${pct(x.o.ok)}</b></span>`;
              })
              .join('')}</span></div>`;
          })
          .join('')}</div>`;
      };
      md.addEventListener('segchange', prev);
      ['#so_target', '#so_fmv', '#so_fab', '#so_npcmod', '#so_fpow', '#so_fetc'].forEach(s => {
        const i = $(s, md);
        if (i) i.addEventListener('input', prev);
      });
      {
        const fp = $('#so_fpt', md);
        if (fp) fp.addEventListener('change', prev);
      }
      prev();
      md.querySelectorAll('[data-rk]').forEach(
        b =>
          (b.onclick = () => {
            grabOffer(md);
            const [t, k, dv] = b.dataset.rk.split('.');
            const X = penNorm(F.pen[t]);
            X.rk[k] = Math.max(-6, Math.min(6, (+X.rk[k] || 0) + +dv));
            F.pen[t] = X;
            re('offer');
          })
      );
      const ex = $('#so_ex', md);
      if (ex)
        ex.onchange = () => {
          const v = ex.value;
          if (!v) return;
          grabOffer(md);
          if (v.startsWith('ex:')) loadPreset(EX[+v.slice(3)].o);
          else {
            const p = presets.find(p => p.id === v.slice(3));
            if (p) loadPreset(p.o);
          }
          re('offer');
        };
      md.querySelectorAll('[data-penex]').forEach(
        sl =>
          (sl.onchange = () => {
            const p = penExGet(sl.value);
            if (!p) return;
            grabOffer(md);
            F.pen.fail = penNorm(JSON.parse(JSON.stringify(p)));
            F.penOpen = true;
            re('offer');
          })
      );
      const pa = $('#pen_auto', md);
      if (pa)
        pa.onchange = async () => {
          await A().set(['skill', 'cfg'], Object.assign({}, st().cfg || {}, { penAuto: pa.checked ? 1 : 0 }));
        };
    }
    if (tab === 'cfg') {
      const dsel = $('#sc_deck', md);
      if (dsel)
        dsel.onchange = async () => {
          await A().set(['skill', 'cfg'], Object.assign({}, st().cfg || {}, { cards: { deck: dsel.value, c1: '', c2: '', c3: '' } }));
          re('cfg');
        };
    }
    function grabRest() {
      const kind = F.restKind || 'long';
      const R = restCfg(kind);
      md.querySelectorAll('[data-rest]').forEach(cb => (R[cb.dataset.rest] = cb.checked ? 1 : 0));
      for (const k of ['hp', 'revive_hp', 'card_n']) {
        if (!md.querySelector(`[data-seg="rest_${k}"]`)) continue;
        const v = segVal(md, 'rest_' + k);
        const inp = md.querySelector(`[data-restv="${k}"]`);
        R[k] = (inp && inp.value.trim()) || (v === 'x' ? R[k] : v);
      }
      for (const k of ['pot_pk_n', 'ord_n', 'pot_tr_n', 'key_n']) {
        const v = segVal(md, 'rest_' + k);
        const inp = md.querySelector(`[data-restn="${k}"]`);
        R[k] = v === 'n' ? String(Math.max(1, +inp.value || 1)) : v;
      }
      R.inj_n = +segVal(md, 'rest_inj_n') || 0;
      md.querySelectorAll('[data-restp]').forEach(i => (R[i.dataset.restp] = Math.max(0, Math.min(9, +i.value || 0))));
      return R;
    }
    if (tab === 'rest') {
      md.addEventListener('segchange', e => {
        const sg = e.target.closest('[data-seg]');
        if (!sg) return;
        const n = sg.dataset.seg;
        if (n === 'restkind') {
          F.restKind = e.detail;
          re('rest');
        } else if (/^rest_(pot_pk_n|ord_n|pot_tr_n|key_n)$/.test(n)) {
          const inp = md.querySelector(`[data-restn="${n.slice(5)}"]`);
          inp.style.visibility = e.detail === 'n' ? 'visible' : 'hidden';
          if (e.detail === 'n' && !inp.value) inp.value = '1';
        }
      });
      md.querySelectorAll('[data-rest]').forEach(
        cb =>
          (cb.onchange = async () => {
            cb.closest('.skrow').classList.toggle('on', cb.checked);
            if (cb.dataset.rest === 'revive') {
              const R = grabRest();
              await A().set(['skill', 'rest', F.restKind || 'long'], R);
              re('rest');
            }
          })
      );
    }
    md.querySelectorAll('[data-sk]').forEach(el => {
      el.onclick = async () => {
        const k = el.dataset.sk;
        if (k === 'penopen') {
          grabOffer(md);
          F.penOpen = !F.penOpen;
          return re('offer');
        }
        if (k === 'penclr') {
          F.pen = { fail: PEN0() };
          return re('offer');
        }
        if (k === 'exmgr') {
          grabOffer(md);
          return openExMgr(el.dataset.t || 'check');
        }
        if (k === 'pensave') {
          grabOffer(md);
          const X = penNorm(F.pen.fail);
          if (!penHas(X)) return A().toast('이 칸이 비어 있다');
          const name = prompt('패널티 예시 이름', penTxt(X).slice(0, 40));
          if (name == null || !name.trim()) return;
          const list = (st().penPresets || []).slice();
          list.push({ id: 'q' + Date.now().toString(36), name: name.trim(), p: X });
          await A().set(['skill', 'penPresets'], list);
          A().toast('패널티 예시로 저장했다');
          return re('offer');
        }
        if (k === 'exsave') {
          grabOffer(md);
          const name = prompt('예시 이름', F.label || '새 예시');
          if (name == null || !name.trim()) return;
          const list = (st().presets || []).slice();
          list.push({ id: 'p' + Date.now().toString(36), name: name.trim(), o: presetOf() });
          await A().set(['skill', 'presets'], list);
          A().toast('저장했다');
          return re('offer');
        }
        if (k === 'offer') {
          grabOffer(md);
          const ids = F.ids;
          if (!ids.length) return A().toast('대상을 골라 줘');
          const from = F.from || {};
          const o = mkOffer({ ...presetOf(), ...gainOf(from) }, ids);
          F.from = null;
          A().closeModal();
          const old = (st().offer || {}).id;
          await A().set(['skill', 'offer'], o);
          markClosed(old);
          await A().set(['skill', 'res'], {});
          A().sysLog(offerLog(o, from.by), 'battle', { skIds: o.ids, skOid: o.id });
          try {
            window.OM_RP_UI && window.OM_RP_UI.playSe('Ping2');
          } catch (e) {}
          return openGm('offer');
        }
        if (k === 'close') {
          A().closeModal();
          const oid = (st().offer || {}).id;
          await A().set(['skill', 'offer'], null);
          markClosed(oid);
          return A().sysLog('스킬 체크 제시를 거뒀다', 'battle');
        }
        if (k === 'rollfor') {
          A().closeModal();
          return openPlayer(el.dataset.tid);
        }
        if (k === 'settle') {
          const r = JSON.parse(JSON.stringify((st().res || {})[el.dataset.tid] || null));
          if (!r || !r.pend) return;
          A().closeModal();
          await settleFail(el.dataset.tid, r);
          await A().set(['skill', 'res', el.dataset.tid], r);
          return openGm('offer');
        }
        if (k === 'penapply') {
          const r = (st().res || {})[el.dataset.tid];
          if (!r || !O) return;
          A().closeModal();
          await applyPenalty(el.dataset.tid, O.pen.fail, (O.label || '스킬 체크') + ' · 실패', r.how === 'mon' ? r.mid : '');
          await A().set(['skill', 'res', el.dataset.tid, 'penDone'], 1);
          return openGm('offer');
        }
        if (k === 'resetone') {
          await A().set(['skill', 'trainers', el.dataset.tid], Object.assign({ myosu: 0, sup: 0, inj: 0 }, keepOnReset(tsk(el.dataset.tid))));
          return re('status');
        }
        if (k === 'discard') {
          if (!(await discardRoll(el.dataset.tid, false))) return;
          return re('offer');
        }
        if (k === 'skhide') {
          await setT(el.dataset.tid, { hide: skHidden(el.dataset.tid) ? 0 : 1 });
          F.ids = null;
          return re('status');
        }
        if (k === 'healone') {
          await healStep([el.dataset.tid]);
          return re('status');
        }
        if (k === 'keybase') {
          const DK = window.OM_DECK_UI;
          if (!DK || !DK.beat) return A().toast('덱 기능이 없다');
          if (!confirm('은열쇠 손패를 각자의 「기본 손패」로 되돌리고 코스트를 처음 값으로 할까?')) return;
          const L = await DK.beat('base', Object.keys(T));
          A().toast(L.length ? '은열쇠를 시작 상태로 되돌렸다' : '되돌릴 덱이 없다');
          return re('status');
        }
        if (k === 'healall') {
          await healStep(Object.keys(T));
          return re('status');
        }
        if (k === 'scene') {
          await sceneEnd();
          return re('status');
        }
        if (k === 'session') {
          if (!confirm('묘수 · 초상 능력 · 상태 단계를 모두 초기화할까? (동행 지정은 남긴다)')) return;
          A().closeModal();
          const N = {};
          for (const [tid, x] of Object.entries(st().trainers || {})) N[tid] = Object.assign({ myosu: 0, sup: 0, inj: 0 }, keepOnReset(x));
          await A().set(['skill', 'trainers'], N);
          await A().set(['skill', 'hist'], []);
          return A().sysLog('◆ 세션 시작 — 스킬 체크 자원 · 상태 단계 모두 초기화', 'battle');
        }
        if (k === 'restsave') {
          const R = grabRest();
          await A().set(['skill', 'rest', F.restKind || 'long'], R);
          A().toast('저장했다');
          return re('rest');
        }
        if (k === 'restdef') {
          await A().set(['skill', 'rest', F.restKind || 'long'], null);
          return re('rest');
        }
        if (k === 'restgo') {
          const R = grabRest();
          const kind = F.restKind || 'long';
          const kn = KINDS.find(x => x[0] === kind)[1];
          if (!confirm(`「${kn}」 을 선언할까? (로스터 트레이너 전원 · 지금 설정도 저장)`)) return;
          await A().set(['skill', 'rest', kind], R);
          A().closeModal();
          await applyRest(kind, null, {});
          return;
        }
        if (k === 'cfgsave') {
          const g = id => $('#' + id, md);
          const nv = (id, lo, hi, dv) => {
            const v = +g(id).value;
            return isFinite(v) && g(id).value !== '' ? Math.max(lo, Math.min(hi, Math.round(v))) : dv;
          };
          const n = Object.assign({}, st().cfg || {}, {
            crit: nv('sc_crit', 1, 12, 4),
            injPen: nv('sc_injPen', 0, 5, 1),
            injOc: nv('sc_injOc', 0, 5, 1),
            injOo: nv('sc_injOo', 0, 5, 1),
            coverOn: g('sc_coverOn').checked ? 1 : 0,
            coverHp: g('sc_coverHp').value.trim() || '1/4',
            coverN: nv('sc_coverN', 0, 9, 1),
            coverBall: g('sc_coverBall').checked ? 1 : 0,
            fieldMax: nv('sc_fieldMax', 1, 6, 1),
            myosuA: nv('sc_myosuA', 0, 9, 1),
            myosuAA: nv('sc_myosuAA', 0, 9, 2),
            supA: nv('sc_supA', 0, 9, 1),
            supAA: nv('sc_supAA', 0, 9, 2),
            penAuto: g('sc_penAuto').checked ? 1 : 0,
            stepFail: g('sc_stepFail').checked ? 1 : 0,
            cards: {
              deck: g('sc_deck').value,
              c1: (g('sc_c1') || {}).value || '',
              c2: (g('sc_c2') || {}).value || '',
              c3: (g('sc_c3') || {}).value || ''
            }
          });
          A().closeModal();
          await A().set(['skill', 'cfg'], n);
          F.noStep = null;
          sync();
          return A().toast('저장했다');
        }
      };
    });
    md.addEventListener('segchange', async e => {
      const sg = e.target.closest('[data-seg]');
      if (!sg) return;
      const n = sg.dataset.seg;
      if (n.startsWith('inj_')) {
        const tid = n.slice(4);
        const prev = tsk(tid).inj;
        const now = +e.detail || 0;
        await setT(tid, { inj: now });
        await penFor(tid, prev, now);
        sync();
      }
    });
  }

  /* ----- 10-24 망령: 예시 관리 창 — 체크 제시 예시 · 패널티 예시를 한 번에 보고 고친다 ----- */
  function exSum(o) {
    return offerSummary(Object.assign({ stat: '지시', target: 10 }, upOffer(o || {}), { npc: '' }));
  }
  function openExMgr(tab) {
    tab = tab === 'pen' ? 'pen' : 'check';
    const K = st();
    const isP = tab === 'pen';
    const mine = (isP ? K.penPresets : K.presets) || [];
    const base = isP ? PEN_EX : EX;
    const hid = exHide(tab);
    const key = isP ? 'penPresets' : 'presets';
    const sum = x =>
      isP
        ? `<span class="exs">${esc(penTxt(x.p)) || '<span class="dim">비어 있음</span>'}</span>`
        : `<span class="exs">${exSum(x.o)}${x.o && x.o.label ? ' · 「' + esc(x.o.label) + '」' : ''}</span>${penLine((x.o || {}).pen)}`;
    const load = (src, i) =>
      isP
        ? `<button class="btn xs" data-em="lf" data-src="${src}" data-i="${i}" title="제시의 패널티 묶음 칸에 넣는다">→ 묶음</button>`
        : `<button class="btn xs pri" data-em="load" data-src="${src}" data-i="${i}">불러오기</button>`;
    const rowM = (x, i) =>
      `<div class="exrow"><div class="exn"><b>${esc(x.name)}</b>${sum(x)}</div><span class="exb">${load('m', i)}${isP ? `<button class="btn xs ghost" data-em="edit" data-i="${i}">편집</button>` : `<button class="btn xs ghost" data-em="over" data-i="${i}" title="스킬 체크 창에 지금 적혀 있는 폼으로 바꾼다">덮어쓰기</button>`}<button class="btn xs ghost" data-em="ren" data-i="${i}">이름</button><button class="btn xs ghost" data-em="up" data-i="${i}" ${i ? '' : 'disabled'} title="위로">▲</button><button class="btn xs ghost" data-em="dn" data-i="${i}" ${i < mine.length - 1 ? '' : 'disabled'} title="아래로">▼</button><button class="btn xs ghost danger" data-em="del" data-i="${i}">삭제</button></span></div>`;
    const rowB = (x, i) => {
      const h = hid.includes(x.name);
      return `<div class="exrow ${h ? 'off' : ''}"><div class="exn"><b>${esc(x.name)}</b>${h ? ' <span class="tag">숨김</span>' : ''}${sum(isP ? x : { o: x.o })}</div><span class="exb">${h ? '' : load('b', i)}<button class="btn xs ghost" data-em="copy" data-i="${i}" title="내 예시로 복사해서 고친다">복사</button><button class="btn xs ghost" data-em="hide" data-i="${i}">${h ? '보이기' : '숨기기'}</button></span></div>`;
    };
    const md = A()
      .openModal(`<div class="mhead"><h2>예시 관리 <span class="small dim">스킬 체크</span></h2><span class="tabs2" style="margin-left:14px;flex:0 1 300px">${[
      ['check', '체크 제시 예시'],
      ['pen', '패널티 예시']
    ]
      .map(([k, n]) => `<button class="tab2 ${tab === k ? 'on' : ''}" data-emt="${k}">${n}</button>`)
      .join('')}</span><span class="sp"></span><button class="btn ghost" data-em="back">← 스킬 체크</button></div>
   <div class="skwrap exmgr"><div class="skcard"><div class="sec">내가 저장한 것 <span class="note">${mine.length}</span><span class="sp"></span>${isP ? '<button class="btn xs pri" data-em="new">＋ 새 패널티 예시</button>' : '<button class="btn xs pri" data-em="newf" title="스킬 체크 창에 적혀 있는 폼을 새 예시로">＋ 지금 폼을 새 예시로</button>'}<button class="btn xs ghost" data-em="exp" title="내 예시를 JSON 파일로 내려받는다">내보내기</button><button class="btn xs ghost" data-em="imp" title="JSON 파일에서 예시를 더한다">가져오기</button></div>
    <div class="exlist">${mine.map(rowM).join('') || `<div class="empty small">아직 없다 — ${isP ? '「＋ 새 패널티 예시」나 제시 창 패널티 칸의 「저장」' : '스킬 체크 창의 「저장」이나 위 「＋ 지금 폼을 새 예시로」'}로 더한다</div>`}</div></div>
    <div class="skcard"><div class="sec">기본 예시 <span class="note">${base.length} · 숨긴 것은 고르기 목록에 안 나온다</span></div><div class="exlist">${base.map(rowB).join('')}</div></div>
    <input type="file" id="em_file" accept="application/json,.json" hidden></div>`);
    md.classList.add('wide');
    const re = () => openExMgr(tab);
    const save = async L => {
      await A().set(['skill', key], L);
      re();
    };
    const back = () => openGm('offer');
    md.querySelectorAll('[data-emt]').forEach(b => (b.onclick = () => openExMgr(b.dataset.emt)));
    const fi = $('#em_file', md);
    fi.onchange = async () => {
      const f = fi.files[0];
      if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        const arr = Array.isArray(j) ? j : j[key] || [];
        const ok = arr
          .filter(x => x && x.name && (isP ? x.p : x.o))
          .map(x => ({
            id: (isP ? 'q' : 'p') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
            name: String(x.name).slice(0, 80),
            [isP ? 'p' : 'o']: isP ? penNorm(x.p) : x.o
          }));
        if (!ok.length) return A().toast('가져올 예시가 없다');
        await save([...(st()[key] || []), ...ok]);
        A().toast(`${ok.length}개를 더했다`);
      } catch (e) {
        A().toast('읽지 못했다: ' + e.message);
      }
    };
    md.querySelectorAll('[data-em]').forEach(
      b =>
        (b.onclick = async () => {
          const k = b.dataset.em;
          const i = +b.dataset.i;
          const L = (st()[key] || []).slice();
          const src = b.dataset.src === 'b' ? base : L;
          if (k === 'back') return back();
          if (k === 'load') {
            loadPreset(src[i].o);
            return back();
          }
          if (k === 'lf') {
            F.pen.fail = penNorm(JSON.parse(JSON.stringify(src[i].p)));
            F.penOpen = true;
            return back();
          }
          if (k === 'newf') {
            const name = prompt('예시 이름', F.label || '새 예시');
            if (name == null || !name.trim()) return;
            L.push({ id: 'p' + Date.now().toString(36), name: name.trim(), o: presetOf() });
            return save(L);
          }
          if (k === 'over') {
            if (
              !confirm(
                `「${L[i].name}」 를 스킬 체크 창의 지금 폼으로 바꿀까?\n${F.label || '(상황 없음)'} · ${F.stat} + ${BASE[F.base]} · 목표 ${F.target}`
              )
            )
              return;
            L[i] = Object.assign({}, L[i], { o: presetOf() });
            return save(L);
          }
          if (k === 'ren') {
            const n = prompt('새 이름', L[i].name);
            if (n == null || !n.trim()) return;
            L[i] = Object.assign({}, L[i], { name: n.trim() });
            return save(L);
          }
          if (k === 'up' || k === 'dn') {
            const j = k === 'up' ? i - 1 : i + 1;
            if (j < 0 || j >= L.length) return;
            [L[i], L[j]] = [L[j], L[i]];
            return save(L);
          }
          if (k === 'del') {
            if (!confirm(`「${L[i].name}」 를 지울까?`)) return;
            L.splice(i, 1);
            return save(L);
          }
          if (k === 'copy') {
            const x = JSON.parse(JSON.stringify(base[i]));
            L.push({ id: (isP ? 'q' : 'p') + Date.now().toString(36), name: x.name + ' (내 것)', [isP ? 'p' : 'o']: isP ? penNorm(x.p) : x.o });
            await A().set(['skill', key], L);
            if (isP) return openPenEd(L.length - 1);
            return re();
          }
          if (k === 'hide') {
            const H = Object.assign({ check: [], pen: [] }, st().exHide || {});
            const nm = base[i].name;
            H[tab] = H[tab].includes(nm) ? H[tab].filter(x => x !== nm) : [...H[tab], nm];
            await A().set(['skill', 'exHide'], H);
            return re();
          }
          if (k === 'edit') return openPenEd(i);
          if (k === 'new') return openPenEd(-1);
          if (k === 'exp') {
            const blob = new Blob([JSON.stringify({ [key]: L }, null, 1)], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = (isP ? '패널티_예시' : '체크_예시') + '.json';
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
              URL.revokeObjectURL(a.href);
              a.remove();
            }, 500);
            return;
          }
          if (k === 'imp') return fi.click();
        })
    );
  }
  /* 패널티 예시 편집 (i = 내 예시 번호, -1 = 새로) */
  function openPenEd(i, X, name) {
    const L = st().penPresets || [];
    const cur = i >= 0 ? L[i] : null;
    X = penNorm(X || (cur && cur.p));
    name = name != null ? name : cur ? cur.name : '';
    const md = A()
      .openModal(`<div class="mhead"><h2>${cur ? '패널티 예시 편집' : '새 패널티 예시'}</h2><span class="sp"></span><button class="btn ghost" data-pe="back">← 예시 관리</button></div>
   <div class="skwrap"><div class="skcard"><div class="fr"><span class="lbl">이름</span><input type="text" id="pe_name" value="${esc(name)}" placeholder="예) 반동 — 대미지 1/4" style="flex:1"></div>
    <div class="skpencol pene">${penFields('ed', X)}</div>
    <div class="fr"><span class="lbl">미리 보기</span><span class="small" id="pe_sum">${esc(penTxt(X)) || '<span class="dim">비어 있음</span>'}</span></div>
    <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn" data-pe="back">취소</button><button class="btn pri" data-pe="save">저장</button></div></div></div>`);
    bindSeg(md);
    const grab = () => grabPen(md, 'ed', X);
    md.querySelectorAll('[data-rk]').forEach(
      b =>
        (b.onclick = () => {
          const Y = grab();
          const [, k, dv] = b.dataset.rk.split('.');
          Y.rk[k] = Math.max(-6, Math.min(6, (+Y.rk[k] || 0) + +dv));
          openPenEd(i, Y, $('#pe_name', md).value);
        })
    );
    md.addEventListener('input', () => {
      const s = $('#pe_sum', md);
      if (s) s.textContent = penTxt(grab()) || '비어 있음';
    });
    md.addEventListener('segchange', () => {
      const s = $('#pe_sum', md);
      if (s) s.textContent = penTxt(grab()) || '비어 있음';
    });
    md.querySelectorAll('[data-pe]').forEach(
      b =>
        (b.onclick = async () => {
          if (b.dataset.pe === 'back') return openExMgr('pen');
          const Y = grab();
          if (!penHas(Y)) return A().toast('패널티가 비어 있다');
          const nm = $('#pe_name', md).value.trim() || penTxt(Y).slice(0, 40);
          const L2 = (st().penPresets || []).slice();
          if (i >= 0 && L2[i]) L2[i] = Object.assign({}, L2[i], { name: nm, p: Y });
          else L2.push({ id: 'q' + Date.now().toString(36), name: nm, p: Y });
          await A().set(['skill', 'penPresets'], L2);
          A().toast('저장했다');
          openExMgr('pen');
        })
    );
  }

  /* ----- 플레이어 창 ----- */
  const picOf = m => `<div class="pic" style="${m && m.image ? `background-image:url('${cssu(m.image)}')` : ''}"></div>`;
  /* 10-29 망령 「제시된 체크가 없어도 트레이너가 굴릴 수 있게」: 자유 판정 — 짝 · 목표치를 직접 골라 굴린다. 결과는 skill.free[tid] (제시 결과 res 와 따로) */
  const FREE = {};
  function freeOffer(tid) {
    return Object.assign(
      { id: 'free', free: 1, v: 4, label: '자유 판정', scene: 'rp', fit: {}, pen: {}, ids: [tid], npc: '' },
      { stat: '지시', base: 3, target: 10, pm: 0, twice: 0, fitN: 0, noStep: 0 },
      FREE[tid] || {}
    );
  }
  const resPath = (tid, free) => ['skill', free ? 'free' : 'res', tid];
  const resOf = (tid, free) => (st()[free ? 'free' : 'res'] || {})[tid];
  function freeHead(tid, O, O0, mine) {
    const sel = (k, L) =>
      `<select data-fr="${k}">${L.map(([v, n]) => `<option value="${v}" ${String(O[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    return `<div class="skot">자유 판정 <span class="small dim">${O0 ? '이번 제시는 내 대상이 아니다' : '제시된 체크 없음'} · 짝과 목표치를 직접 골라 굴린다</span></div>
   ${
     mine
       ? ''
       : `<div class="skfree"><label>자질 ${sel(
           'stat',
           SK.map(x => [x, x])
         )}</label><label>종족값 ${sel(
           'base',
           BASE.map((x, i) => [i, x])
         )}</label><label>목표 ${sel('target', [
           [8, '쉬움 8'],
           [10, '보통 10'],
           [12, '어려움 12'],
           [15, '매우 어려움 15']
         ])}</label><label>두 번 굴리기 ${sel('twice', [
           [0, '없음'],
           [1, '유리 (높은 값)'],
           [-1, '불리 (낮은 값)']
         ])}</label><label>적합 ${sel('fitN', [
           [0, '+0'],
           [1, '+1'],
           [2, '+2'],
           [3, '+3']
         ])}</label><label class="tg"><input type="checkbox" data-fr="noStep" ${+O.noStep ? 'checked' : ''}> 실패해도 상태 단계 안 오름</label></div>`
   }`;
  }
  /* 10-29 망령 「굴림 창에 손패 · 카드 쓰기 · 무덤 확인 · 가져오기」 — 덱의 손패 화면(battleHand)을 그대로 연다 */
  /* 01-02 망령 「원래 이 아래로 해서 덱이 보여야 하는데 없어졌군요우」: 네 칸을 쓰는 사람은 예전 덱 손패 자리에 지금 든 네 칸을 카드 그림으로 본다.
     PL 「굴림에 바치기가 안 뜬다 · 효과 카드 칸에 텍스트로만 뜬다」: 제시된 체크면 카드 밑에서 바로 효과로 쓰거나(스킬 칸, 굴리기 전) 바친다(배틀 칸 말고, 아이콘이 맞는 것, 결과를 보고도). O = 제시(자유 판정이면 없음) */
  const SLOT_KO = { c: '체크', d: '던전', b: '배틀', r: '예비' };
  const slotBox = body =>
    `<div class="skcard"><div class="row"><div class="sec" style="margin:0">🗝 은열쇠</div><span class="sp"></span><button type="button" class="btn xs" data-s3open>카드 창 열기</button></div>${body}</div>`;
  function slotHandHtml(tid, O) {
    const by = gm() ? tid : me();
    const held = Object.keys(SLOT_KO)
      .map(k => [k, s3card(by, k)])
      .filter(([, x]) => x);
    if (!held.length) return slotBox('<div class="small dim">든 카드가 없다</div>');
    if (!window.OM_SK3.db()) return slotBox('<div class="small dim">카드를 읽는 중…</div>');
    const T = trs();
    const res = id => (O && ((st().res || {})[id] || {}).offerId === O.id ? st().res[id] : null);
    const roller = O && repRoller(O);
    const targets = O ? (roller ? [roller] : O.ids || []).filter(id => T[id]) : [];
    const canBk = targets.some(id => bk3Open(id, O));
    const canEk = targets.some(id => !res(id) && !ekFor(id, O));
    const used = targets
      .flatMap(id => [
        [id, ekFor(id, O), '효과'],
        [id, bk3For(id, O) || (res(id) || {}).bk3, '바침']
      ])
      .filter(([, g]) => g)
      .map(([id, g, how]) => `<span class="skbk">${esc(T[id].name)} ← ${how} 『${esc(g.n)}』</span>`)
      .join('');
    const note =
      canBk || canEk ? `판정 하나에 효과 1장 · 바치기 1장 · 낸 카드는 버린다 · 바치기(${esc(O.stat)} · ★ 아이콘, +1)는 굴린 뒤에도 된다` : '';
    const pick =
      targets.length > 1
        ? `<label class="small">누구의 판정에 <select id="sk_slotto">${targets.map(id => `<option value="${esc(id)}" ${id === tid ? 'selected' : ''}>${esc(T[id].name)}</option>`).join('')}</select></label>`
        : `<input type="hidden" id="sk_slotto" value="${esc(targets[0] || '')}">`;
    const acts = (k, n) => {
      const e = k === 'c' && canEk ? s3of(n) : null;
      const L = [
        e && ekOk(e, O) ? `<button type="button" class="btn sm" data-ek="${esc(by)}" title="${esc(e.raw)}">효과 쓰기</button>` : '',
        canBk && k !== 'b' && bk3Fit(n, O.stat)
          ? `<button type="button" class="btn sm pri" data-bk3="${k}" data-by="${esc(by)}">바치기 +1</button>`
          : ''
      ].join('');
      if (L || !(canBk || canEk)) return L;
      return `<span class="small dim">${k === 'b' ? '배틀에서만' : '아이콘이 다름'}</span>`;
    };
    const cards = held
      .map(
        ([k, x]) =>
          `<div class="skslot"><small>${SLOT_KO[k]}</small><button type="button" class="skhc2" data-slotbig="${esc(x.n)}" title="${esc(x.n)} — 크게 보기">${window.OM_SK3.cardHtml(x.n, { cls: 'skc-mini' })}</button>${acts(k, x.n)}</div>`
      )
      .join('');
    return slotBox(
      `${note ? `<div class="small dim" style="margin-top:4px">${note}</div>` : ''}${used ? `<div class="skbkl">${used}</div>` : ''}${note ? pick : ''}<div class="skslots">${cards}</div>`
    );
  }
  /* 그 판정에 아직 바칠 수 있나 (굴리기 전 bk3 · 굴린 뒤 결과의 bk3) */
  function bk3Open(id, O) {
    const r = (st().res || {})[id] || {};
    return !bk3For(id, O) && !(r.offerId === O.id && r.bk3);
  }
  function handHtml(tid) {
    const D = window.OM_DECK_UI;
    const h = D && D.handInfo ? D.handInfo(tid) : null;
    if (!h) return '';
    return `<div class="skcard"><div class="row"><div class="sec" style="margin:0">손패 <span class="note">${esc(h.name)} · ${h.cards.length}장${h.res ? ' · ' + esc(h.res) : ''} · 누르면 크게 보고 쓴다</span></div><span class="sp"></span><button class="btn xs" data-hand="grave">🪦 무덤 ${h.disc}</button></div>
   <div class="skhand">${h.cards.map((c, i) => (window.SKCARD ? `<button class="skhc2" data-hand="${i}" title="${esc(c.x || '')}">${window.SKCARD.html(c, { cls: 'skc-mini' })}</button>` : `<button class="skhc" data-hand="${i}" style="--hc:${c.col}" title="${esc(c.x || '')}">${c.img ? `<i style="background-image:url('${cssu(c.img)}')"></i>` : ''}<b>${esc(c.n)}</b>${c.c !== '' && c.c != null ? `<em>${esc(c.c)}</em>` : ''}</button>`)).join('') || '<span class="small dim">손패가 비었다</span>'}</div></div>`;
  }
  function openPlayer(tid) {
    const T = trs();
    const t = T[tid];
    if (!t) return;
    const K = st();
    const O0 = K.offer ? upOffer(K.offer) : null;
    const free = !(O0 && ((O0.ids || []).includes(tid) || gm()));
    const O = free ? freeOffer(tid) : O0;
    const k = tsk(tid);
    const C = cfg();
    const R = resOf(tid, free);
    const mine = R && R.offerId === O.id ? R : null;
    const rr = free ? '' : repRoller(O, K.res);
    const repR = rr && rr !== tid ? (K.res || {})[rr] : null;
    const rn = rr
      ? (T[rr] || {}).name || ''
      : ''; /* 11-01 망령 「스킬 체크 — 트레이너만 · 대표 1명 / 전원」: 대표가 이미 굴렸으면 결과만 보여 준다 */
    const scene = O.scene;
    const cp = compOf(tid, scene);
    const own = Object.values(mons()).filter(m => m.tid === tid && alive(m) && twoOk(tid, m.id));
    const lock = compLock(tid);
    const mm = myosuMax(t),
      sm = supMax(t);
    const compCard =
      scene === 'solo'
        ? `<div class="skcard"><div class="sec">트레이너만 <span class="note">이 체크는 포켓몬 없이 굴린다 — 2d6 + 자질 (종족값 · 포켓몬 적합 · 커버 없음)</span></div></div>`
        : `<div class="skcard"><div class="sec">${SCN[scene]} 포켓몬 <span class="note">${cp.battle ? '배틀 에리어에 나온 포켓몬 (자동)' : scene === 'field' ? `던전 · 배틀 밖 필드 — ${cp.cap}체까지` : `RP 장면 — ${cp.cap}체까지${qLv(t, '통솔') >= 3 ? ' (통솔 특화)' : ''}`} · 판정과 커버에 쓴다</span></div>
    <span class="skprow">${cp.ids.map(id => `${av(mons()[id].image, mons()[id].name, 'big')}<b>${esc(mons()[id].name)}</b>`).join('') || '<span class="small dim">없음</span>'}</span>
    ${cp.battle ? '' : `<div class="small dim" style="margin-top:4px">${lock ? esc(lock) : '무대 바의 포켓몬 아이콘 아래 「동행」을 누르거나 아래에서 고른다'}</div>${lock ? '' : `<span class="chips">${own.map(m => `<span class="chip ${cp.ids.includes(m.id) ? 'on' : ''}" data-comp="${m.id}">${esc(m.name)}</span>`).join('')}</span>`}`}</div>`;
    const md = A()
      .openModal(`<div class="mhead"><h2>스킬 체크 <span class="small dim">${esc(t.name)}</span></h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="skwrap">
   <div class="skme">${av(t.image, t.name, 'big')}<div class="skranks">${SK.map(s => `<span><small>${s}</small><b>${esc(rankOf(t, s) || '-')}</b><em>${sgn(qLv(t, s))}</em></span>`).join('')}</div>
    <div class="skres2"><span class="skstat" style="border-bottom-color:${STEPC[k.inj]}"><small>상태</small><b>${STEP[k.inj]}</b></span><span class="skstat"><small>묘수</small><b>${mm ? mm - k.myosu + '/' + mm : '—'}</b></span><span class="skstat"><small>초상 능력</small><b>${sm ? sm - k.sup + '/' + sm : '—'}</b></span>${tough(t) ? '<span class="skstat"><small>강인함</small><b>○</b></span>' : ''}</div></div>
   ${k.inj === 1 ? `<div class="small ${tough(t) ? 'dim' : 'warn'}" style="margin:4px 0">부상 — ${tough(t) ? '강인함으로 판정 패널티 없음' : '모든 판정 −' + C.injPen}</div>` : k.inj === 2 ? '<div class="small warn" style="margin:4px 0">중상 — 모든 판정 불리 (두 번 굴려 낮은 값)</div>' : ''}
   ${compCard}
   ${s3on() ? '' : R3() && R3().usesSlots(tid) ? s3OffHtml(t) : bkHtml(tid, O, free, mine, repR)}
   ${`
   <div class="skcard ${free ? '' : 'hit'}"><div class="skoffer">${free ? freeHead(tid, O, O0, mine) : `<div class="skot">${esc(O.label || '스킬 체크')}</div><div class="skos">${offerSummary(O)}</div>${penLine(O.pen)}${isRep(O) && (O.ids || []).length > 1 ? `<div class="skwho2 rep"><b>${WHO_KO[O.who]}</b> ${rr ? `— 대표 ${esc(rn)} 가 굴렸다` : O.who === 'rand' ? `— ${esc(pickN(O))} 이(가) 뽑혔다 · 그 사람만 굴리고 결과가 모두의 결과` : '— 대상 중 먼저 굴린 한 명의 결과가 모두의 결과 · 실패 대가도 그 사람에게 한 번'}</div>` : (O.ids || []).length > 1 ? '<div class="skwho2"><b>다같이</b> — 대상 모두가 한 번씩 굴린다</div>' : ''}`}${O.npc ? '' : ladder(free && mine ? mine.target : O.target, mine ? mine.total : repR && !repR.pend ? repR.total : null, mine ? mine.ri : repR && !repR.pend ? repR.ri : null)}</div>
    ${
      mine
        ? resultHtml(mine, t, k) +
          (s3on() && !free ? s3PostHtml(tid, O, mine) : '') +
          (free && !mine.pend
            ? '<div class="row" style="margin-top:8px"><span class="sp"></span><button class="btn sm pri" data-freenew="1">새로 굴리기</button></div>'
            : '')
        : repR
          ? `<div class="skrepdone">${repR.pend ? `<div class="small">대표 <b>${esc(rn)}</b> 가 굴렸다 — 묘수를 고민하는 중</div>` : `<div class="skbig" style="background:${COL[repR.ri]}"><div class="skbigt">${RES[repR.ri]}</div><div class="skbigs">대표 ${esc(rn)} 가 굴렸다 · 합계 ${repR.total} / 목표 ${repR.target}</div></div>`}<div class="small dim" style="margin-top:6px">${WHO_KO[O.who]} 체크 — 이 결과가 모두의 결과다. 따로 굴리지 않는다.</div></div>`
          : !free && O.who === 'rand' && O.pick && O.pick !== tid
            ? `<div class="skrepdone"><div class="small">랜덤 1명 — <b>${esc(pickN(O))}</b> 이(가) 뽑혔다. 그 사람이 굴린 결과가 모두의 결과다 (카드로 거들 수 있다).</div></div>`
            : k.inj >= 3
              ? '<div class="small warn" style="margin-top:8px">빈사 — 이 장면에는 참가할 수 없다. 장면이 끝나면 중상으로 돌아온다.</div>'
              : (() => {
                  const op = optionsOf(tid, O);
                  return `<div class="sec">누구와 굴릴까 <span class="note">${scene === 'solo' ? esc(O.stat) + ' · 트레이너만' : esc(O.stat) + ' + ' + BASE[O.base]}</span></div>
    <div class="skopts" id="monpick">${op
      .map(x => {
        const off = x.how === 'super' && x.left <= 0;
        const m = x.how === 'mon' ? mons()[x.mid] : null;
        const sub =
          x.how === 'mon'
            ? `${BASE[O.base]} ${baseVal(m, O.base)} (${RKN[baseLv(baseVal(m, O.base))]})${fitOf(m, O).length ? ' · 적합 ' + fitOf(m, O).length : ''}`
            : x.how === 'super'
              ? `혼자 · 자질 ×2 · 『고유』 범위만 · 남은 ${x.left}회`
              : scene === 'solo'
                ? '2d6 + 자질'
                : '포켓몬 없이 · 종족값 · 적합 없음';
        return `<div class="skopt ${x.how === 'alone' ? 'alone' : x.how === 'super' ? 'inou' : ''} ${off ? 'off' : ''}" data-how="${x.how}" data-ok="${x.o.ok}" ${x.mid ? `data-mid="${x.mid}"` : ''}>${x.how === 'mon' ? picOf(m) : x.how === 'alone' && scene === 'solo' ? picOf(t) : `<div class="pic">${x.how === 'super' ? '超' : '—'}</div>`}<div><b>${esc(x.name)}</b><small>${esc(sub)}</small></div><em>${sgn(x.c.mod)}</em></div>`;
      })
      .join('')}</div>
    ${!cp.ids.length && scene !== 'solo' ? `<div class="small dim">${SCN[scene]} 포켓몬을 위에서 지정하면 함께 굴릴 수 있다</div>` : ''}
    ${O.fit && O.fit.etc ? `<label class="small tg" style="display:block;margin-top:4px"><input type="checkbox" id="sk_etc"> 기타 적합 +1 — ${esc(O.fit.etc)} (GM 이 인정한 경우)</label>` : gm() ? '<label class="small tg" style="display:block;margin-top:4px"><input type="checkbox" id="sk_etc"> 기타 적합 +1 (GM 인정)</label>' : ''}
    <div class="skformula" id="sk_formula"></div>
    <div class="row" style="margin-top:10px"><label class="small" title="GM 이 따로 말한 ± 보정">추가 보정 <input type="number" class="n xs" id="sk_bonus" value="0"></label><span class="sp"></span><button class="btn pri big" id="sk_roll">굴리기</button></div>`;
                })()
    }
   </div>`}
   <div id="sk_hand">${R3() && R3().usesSlots(tid) ? (s3on() ? slotHandHtml(tid, free ? null : O) : '') : handHtml(tid)}</div>
   ${free ? '' : coverHtml(tid, O, K)}${free || !s3on() ? '' : muriHtml(tid, O, K)}</div>`);
    md.classList.add('wide');
    const sel = md.querySelector('#monpick');
    const choice = () => {
      const on = sel && sel.querySelector('.skopt.on');
      if (!on) return null;
      return {
        how: on.dataset.how,
        mid: on.dataset.mid || '',
        etc: (on.dataset.how === 'mon' || (on.dataset.how === 'alone' && scene === 'solo')) && !!($('#sk_etc', md) || {}).checked,
        bonus: +($('#sk_bonus', md) || {}).value || 0
      };
    };
    const formula = () => {
      const F_ = $('#sk_formula', md),
        rb = $('#sk_roll', md);
      if (!F_ || !O) return;
      const ch = choice();
      if (!ch) {
        F_.innerHTML = '<span class="dim">위에서 함께 굴릴 포켓몬 · 혼자 · 초상 능력 중 하나를 고른다</span>';
        if (rb) rb.textContent = '굴리기';
        return;
      }
      const c = calcOf(tid, O, ch);
      const o = oddsFor(c, O);
      F_.innerHTML = `<span class="skdie"><small>2d6${c.tw ? (c.tw > 0 ? ' 두 번 높은' : ' 두 번 낮은') : ''}</small>🎲</span>${c.parts.map(p => `<em>${p[1] < 0 ? '−' : '+'}</em><span class="skdie"><small>${esc(p[0])}</small>${Math.abs(p[1])}</span>`).join('')}<em>vs</em><span class="skdie tg"><small>목표</small>${O.npc ? esc(O.npc) + ' 2d6' + sgn(+O.npcMod || 0) : O.target}</span><span class="sp"></span><span class="skpp">성공 <b>${pct(o.ok)}</b> · 대성공 <b>${pct(o.crit)}</b></span>`;
      if (rb) rb.textContent = `굴리기 · 2d6${sgn(c.mod)}`;
    };
    if (sel)
      sel.querySelectorAll('.skopt').forEach(
        el =>
          (el.onclick = () => {
            if (el.classList.contains('off')) return;
            sel.querySelectorAll('.skopt').forEach(x => x.classList.toggle('on', x === el));
            formula();
          })
      );
    {
      const bi = $('#sk_bonus', md);
      if (bi) bi.addEventListener('input', formula);
      const ei = $('#sk_etc', md);
      if (ei) ei.addEventListener('change', formula);
    }
    preselectBest(sel);
    formula();
    const rb = $('#sk_roll', md);
    if (rb)
      rb.onclick = () => {
        const ch = choice();
        if (!ch) return A().toast('누구와 굴릴지 먼저 골라 줘');
        roll(tid, O, ch);
      };
    md.querySelectorAll('[data-comp]').forEach(
      b =>
        (b.onclick = async () => {
          await setComp(tid, b.dataset.comp);
          A().closeModal();
          openPlayer(tid);
        })
    );
    md.querySelectorAll('[data-myosu]').forEach(b => (b.onclick = () => myosu(tid, free)));
    md.querySelectorAll('[data-discard]').forEach(
      b =>
        (b.onclick = async () => {
          if (!(await discardRoll(tid, free))) return;
          A().closeModal();
          setTimeout(() => openPlayer(tid), 200);
        })
    );
    md.querySelectorAll('[data-accept]').forEach(
      b =>
        (b.onclick = async () => {
          const r = JSON.parse(JSON.stringify(resOf(tid, free) || null));
          if (!r || !r.pend) return;
          A().closeModal();
          await settleFail(tid, r);
          await A().set(resPath(tid, free), r);
          setTimeout(() => openPlayer(tid), 200);
        })
    );
    md.querySelectorAll('[data-fr]').forEach(
      el =>
        (el.onchange = () => {
          const f = (FREE[tid] = Object.assign({}, FREE[tid] || {}));
          f[el.dataset.fr] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.dataset.fr === 'stat' ? el.value : +el.value;
          if (el.dataset.fr === 'stat' && !(FREE[tid] || {}).baseSet) f.base = BASE_OF[el.value] ?? 3;
          if (el.dataset.fr === 'base') f.baseSet = 1;
          A().closeModal();
          openPlayer(tid);
        })
    );
    md.querySelectorAll('[data-freenew]').forEach(
      b =>
        (b.onclick = async () => {
          A().closeModal();
          await A().set(resPath(tid, true), null);
          setTimeout(() => openPlayer(tid), 150);
        })
    );
    const bindHand = () => {
      const box = $('#sk_hand', md);
      if (!box) return;
      box.querySelectorAll('[data-hand]').forEach(
        b =>
          (b.onclick = () => {
            const D = window.OM_DECK_UI;
            if (!D) return;
            const v = b.dataset.hand;
            D.battleHand(tid, {
              where: 'rp',
              grave: v === 'grave',
              focus: v === 'grave' ? -1 : +v,
              onClose: () =>
                [400, 1500, 3500].forEach(ms =>
                  setTimeout(() => {
                    if (document.body.contains(box)) {
                      box.innerHTML = handHtml(tid);
                      bindHand();
                    }
                  }, ms)
                )
            });
          })
      );
    };
    bindHand();
    md.querySelectorAll('[data-cover]').forEach(b => (b.onclick = () => cover(b.dataset.cover, b.dataset.mid)));
    const slots = $('#sk_hand', md);
    slots.addEventListener('click', e => {
      const b = e.target.closest('[data-bk3],[data-ek],[data-slotbig],[data-s3open]');
      if (!b) return;
      if (b.dataset.slotbig) return window.OM_SK3.big(b.dataset.slotbig, () => openPlayer(tid));
      if (b.hasAttribute('data-s3open')) return R3().open();
      const to = $('#sk_slotto', md).value;
      if (b.dataset.ek) return ekGive(tid, O, b.dataset.ek, to);
      if (!bk3Open(to, O)) return A().toast('그 판정에는 이미 1장을 바쳤다');
      slots.querySelectorAll('[data-bk3]').forEach(x => (x.disabled = true));
      bk3Commit(tid, b.dataset.by, b.dataset.bk3, to);
    });
    if (s3on() && !window.OM_SK3.db())
      window.OM_SK3.ready().then(() => {
        if (md.isConnected && window.OM_SK3.db()) slots.innerHTML = slotHandHtml(tid, free ? null : O);
      });
    md.querySelectorAll('.skbkbox [data-s3open]').forEach(b => (b.onclick = () => R3().open()));
    md.querySelectorAll('[data-calm]').forEach(b => (b.onclick = () => calmReroll(tid, b.dataset.calm)));
    md.querySelectorAll('[data-muri]').forEach(b => (b.onclick = () => muriTake(b.dataset.muri, b.dataset.by)));
    md.querySelectorAll('[data-bk]').forEach(b => (b.onclick = () => bkGive(tid, O, b.dataset.bk, ($('#sk_bkto', md) || {}).value || '')));
  }
  /* 커버 칸: 이 제시에서 실패해 단계가 오른 사람 · 그 단계를 막아 줄 수 있는 내 포켓몬 (판정하지 않은 동행 · 필드, 설정이면 볼 안도) */
  /* 11-01 망령 「은열쇠」 카드 바치기 칸: 굴리기 전에 손패에서 체크 자질과 아이콘이 맞는 카드(★ 포함)를 낸다. 동료는 대표(또는 고른 사람)에게 「거들기」 */
  function bkHtml(tid, O, free, mine, repR) {
    const DK = window.OM_DECK_UI;
    if (!DK || !DK.handInfo || !O) return '';
    const h = DK.handInfo(tid);
    if (!h) return '';
    const T = trs();
    const rep = isRep(O) && !free;
    const myBk = tsk(tid).bk && tsk(tid).bk.oid === O.id ? tsk(tid).bk : null;
    const targets = free ? [tid] : rep ? ['rep'] : (O.ids || []).filter(id => T[id] && !(((st().res || {})[id] || {}).offerId === O.id));
    const got = to => (to === 'rep' ? bkFor((O.ids || []).find(id => T[id]) || tid, O) : bkFor(to, O));
    const nm = to => (to === 'rep' ? '대표' : to === tid ? '나' : (T[to] || {}).name || '?');
    const list = targets
      .map(to => {
        const g = got(to);
        return g.length
          ? `<span class="skbk">${esc(nm(to))} ← ${g.map(b => `『${esc(b.n)}』${b.by !== to ? '<small>(' + esc((T[b.by] || {}).name || '') + ')</small>' : ''}`).join(' ')} <b>+${g.length}</b></span>`
          : '';
      })
      .join('');
    const done = !!(mine || repR);
    const fit = h ? h.cards.filter(c => !c.ex && c.ic && c.ic.length && (c.ic.includes('★') || c.ic.includes(O.stat))) : [];
    let act = '';
    if (myBk) act = `<span class="small">바침: 『${esc(myBk.n)}』 → ${esc(nm(myBk.to))} (이 체크에 한 장만)</span>`;
    else if (done) act = '<span class="small dim">이미 굴렸다</span>';
    else if (!fit.length) act = `<span class="small dim">손패에 ${esc(O.stat)} · ★ 아이콘 카드가 없다</span>`;
    else {
      const sel =
        targets.length > 1
          ? `<select id="sk_bkto">${targets.map(to => `<option value="${esc(to)}" ${to === tid ? 'selected' : ''} ${got(to).length >= BK_MAX ? 'disabled' : ''}>${esc(nm(to))}${got(to).length >= BK_MAX ? ' (가득)' : ''}</option>`).join('')}</select>`
          : `<input type="hidden" id="sk_bkto" value="${esc(targets[0] || tid)}"><span class="small">→ ${esc(nm(targets[0] || tid))}</span>`;
      const full = targets.length === 1 && got(targets[0]).length >= BK_MAX;
      act = full
        ? '<span class="small dim">이 판정에는 이미 2장이 들어갔다</span>'
        : `${sel}<span class="skbkc">${fit
            .map(
              c =>
                `<button type="button" class="skhc" data-bk="${esc(c.cid)}" style="--hc:${c.col}" title="${esc(c.x || '')}"><b>${esc(c.n)}</b>${
                  window.SKCARD
                    ? `<span class="dcp">${c.ic
                        .map(x => {
                          const I = window.SKCARD.ICN[x];
                          return I ? `<i style="--ic:${I[1]}" title="${esc(x)}">${I[0]}</i>` : '';
                        })
                        .join('')}</span>`
                    : `<em>${esc(c.ic.join('·'))}</em>`
                }</button>`
            )
            .join('')}</span>`;
    }
    return `<div class="skcard skbkbox"><div class="sec" style="margin:0">카드 바치기 <span class="note">은열쇠 · 굴리기 전에 · ${esc(O.stat)} 또는 ★ 아이콘 · +1 · 판정 하나에 ${BK_MAX}장 · 바치면 덱 맨 위 1장도 버림${rep ? ' · 대표 1명 체크는 「대표」에게 거든다' : ''}</span></div>${list ? `<div class="skbkl">${list}</div>` : ''}<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px">${act}</div></div>`;
  }
  async function bkGive(tid, O, cid, to) {
    const DK = window.OM_DECK_UI;
    if (!DK || !DK.commitCard) return;
    const T = trs();
    to = to || tid;
    const cur = tsk(tid).bk;
    if (cur && cur.oid === O.id) return A().toast('이 체크에는 이미 한 장 바쳤다');
    const got = to === 'rep' ? bkFor((O.ids || []).find(id => T[id]) || tid, O) : bkFor(to, O);
    if (got.length >= BK_MAX) return A().toast(`그 판정에는 이미 ${BK_MAX}장이 들어갔다`);
    const r = await DK.commitCard(tid, cid, O.stat);
    if (!r || r.err) return A().toast((r && r.err) || '바치지 못했다');
    await setT(tid, { bk: { oid: O.id, to, n: r.n, ic: r.ic, at: Date.now() } });
    A().sysLog(
      `【카드 바침】 ${T[tid].name} 『${r.n}』 → ${to === 'rep' ? '대표' : to === tid ? '자기' : (T[to] || {}).name || ''} 판정 +1${O.label ? ' · ' + O.label : ''}`,
      'dice',
      {}
    );
    A().closeModal();
    setTimeout(() => openPlayer(tid), 250);
  }
  /* 시트에 네 칸은 있는데 방에서 아직 세 칸 규칙을 안 켰을 때 (sk3_run usesSlots) */
  function s3OffHtml(t) {
    const names = Object.values(t.sk3).filter(Boolean);
    return `<div class="skcard skbkbox"><div class="sec" style="margin:0">🗝 은열쇠 <span class="note">시트: ${names.map(n => `『${esc(n)}』`).join(' ')}</span></div><div class="row" style="gap:8px;flex-wrap:wrap;margin-top:6px"><span class="small dim">아직 나눠 받지 않았다 — 은열쇠 카드 창에서 「시트대로 채우기」를 누르고, GM 이 「세 칸 규칙」을 켜면 쓸 수 있다</span><button type="button" class="btn xs pri" data-s3open>🗝 카드 창 열기</button></div></div>`;
  }
  /* 11-05 은열쇠 스킬 칸 효과 카드: 이 체크에서 굴리기 전에 쓸 수 있는가 */
  function ekOk(e, O) {
    if (!e) return false;
    if (e.code === '체크+2' && /목표12/.test(e.arg || '')) return !O.npc && +O.target >= 12;
    if ((e.code === '종족값바꾸기' || e.code === '동료포켓몬') && O.scene === 'solo') return false;
    return EK_PRE.includes(e.code);
  }
  /* 좌석의 바치기는 GM 화면이 처리한다(sk3_run run) — 카드가 버려질 때까지 잠깐 기다렸다가 창을 다시 그린다 */
  const BK3_WAIT = { step: 250, tries: 20 };
  async function bk3Commit(viewer, by, k, to) {
    if (!gm() && by !== me()) return A().toast('자기 카드만');
    await R3().run({ op: 'commit', tid: by, k, who: to });
    for (let i = 0; i < BK3_WAIT.tries && s3card(by, k); i++) await new Promise(r => setTimeout(r, BK3_WAIT.step));
    A().closeModal();
    setTimeout(() => openPlayer(viewer), 200);
  }
  async function ekGive(viewer, O, by, to) {
    const T = trs();
    const x = s3card(by, 'c');
    if (!x) return A().toast('그 카드는 이미 없다');
    const e = s3of(x.n);
    if (!e || !EK_PRE.includes(e.code)) return A().toast('굴리기 전에 쓰는 카드가 아니다');
    if (ekFor(to, O)) return A().toast('그 판정에는 이미 효과 카드가 들어갔다');
    if (((st().res || {})[to] || {}).offerId === O.id) return A().toast('이미 굴렸다');
    if (!gm() && by !== me()) return A().toast('자기 카드만');
    await setT(by, { ek: { oid: O.id, to, n: x.n, code: e.code, arg: e.arg || '', at: Date.now() } });
    try {
      await R3().run({ op: 'use', tid: by, k: 'c', quiet: 1, why: `${(T[to] || {}).name || ''} 의 체크` });
    } catch (err) {}
    A().sysLog(`【은열쇠】 ${(T[by] || {}).name || ''} 『${x.n}』 → ${(T[to] || {}).name || ''} 체크${O.label ? ' · ' + O.label : ''}`, 'dice', {});
    A().closeModal();
    setTimeout(() => openPlayer(viewer), 200);
  }
  /* 굴린 뒤: 침착한 대처(1 이 나온 주사위 다시) — 실패 · 이 판정에 효과 카드를 안 썼을 때 */
  function s3PostHtml(tid, O, r) {
    if (!r || r.ri !== 1 || r.ek || r.calm || !Array.isArray(r.dice) || !r.dice.includes(1)) return '';
    const R = R3();
    const mem = (R && R.members && R.members()) || [];
    const T = trs();
    const hs = (gm() ? mem : [me()].filter(Boolean)).filter(id => {
      const x = s3card(id, 'c');
      const e = x && s3of(x.n);
      return e && e.code === '1눈다시';
    });
    if (!hs.length) return '';
    return `<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><span class="small">🗝 1 이 나왔다 —</span>${hs.map(id => `<button class="btn sm" data-calm="${esc(id)}">「${esc(s3card(id, 'c').n)}」${id !== tid ? ' (' + esc((T[id] || {}).name || '') + ')' : ''} · 1 이 나온 주사위 다시</button>`).join('')}</div>`;
  }
  async function calmReroll(tid, by) {
    const r = JSON.parse(JSON.stringify((st().res || {})[tid] || null));
    const O = st().offer;
    if (!r || r.ri !== 1 || r.ek || r.calm) return;
    const x = s3card(by, 'c');
    if (!x) return A().toast('그 카드는 이미 없다');
    const T = trs();
    const d = r.dice.map(v => (v === 1 ? d6() : v));
    const was = r.dice.join('+');
    r.dice = d;
    r.total = d[0] + d[1] + r.mod;
    r.ri = judge(d, r.total, r.target, +cfg().crit);
    r.calm = { by, n: x.n };
    r.ek = { by, n: x.n, code: '1눈다시' };
    r.text += `\n「${x.n}」 — ${was} → ${d.join('+')} · 합계 ${r.total} / ${r.target} → ${RES[r.ri]}`;
    try {
      await R3().run({ op: 'use', tid: by, k: 'c', quiet: 1, why: '1 다시' });
    } catch (e) {}
    if (r.ri >= 3) {
      if (r.step) {
        if (r.step2) await stepUndo(tid, r.step2);
        await stepUndo(tid, r.step);
        r.text += `\n상태 단계는 없던 일로`;
        delete r.step;
        delete r.step2;
      }
      delete r.pend;
      if (O && O.id === r.offerId) {
        const gl = await applyGain(O, r.ri);
        if (gl.length) {
          r.text += '\n' + gl.join(' · ');
          r.gain = gl;
        }
      }
    }
    await A().set(['skill', 'res', tid], r);
    A().closeModal();
    A().sysLog(
      `【은열쇠】 ${(T[by] || {}).name || ''} 『${x.n}』 — ${(T[tid] || {}).name || ''} ${was} → ${d.join('+')} · ${r.total}/${r.target} ${RES[r.ri]}`,
      'dice'
    );
    sync();
    setTimeout(() => openPlayer(gm() ? tid : me() || tid), 200);
  }
  /* 실패 뒤: 무리하지 마(동료의 실패로 오는 상태 단계를 이 카드로 대신) */
  function muriHtml(tid, O, K) {
    if (!O) return '';
    const T = trs();
    const R = K.res || {};
    const Rm = R3();
    const mem = (Rm && Rm.members && Rm.members()) || [];
    const fails = Object.keys(R).filter(id => {
      const r = R[id];
      return r && r.offerId === O.id && r.ri === 1 && r.step && r.step.now > r.step.prev && !r.cover && !r.muri && !r.ek;
    });
    if (!fails.length) return '';
    const hs = (gm() ? mem : [me()].filter(Boolean)).filter(id => {
      const x = s3card(id, 'c');
      const e = x && s3of(x.n);
      return e && e.code === '대신받기';
    });
    if (!hs.length) return '';
    return `<div class="skcard"><div class="sec">🗝 무리하지 마 <span class="note">동료의 체크 실패로 오는 상태 단계를 내가 대신 받는다 · 그 단계로 버릴 카드는 이 카드 · 판정 하나에 효과 카드 1장</span></div><div class="sklist">${fails
      .map(
        id =>
          `<div class="skrow wrap"><b>${esc((T[id] || {}).name)}</b><span class="tag">${STEP[R[id].step.prev]} → ${STEP[R[id].step.now]}</span><span class="sp"></span>${
            hs
              .filter(h => h !== id)
              .map(
                h =>
                  `<button class="btn xs" data-muri="${esc(id)}" data-by="${esc(h)}">「${esc(s3card(h, 'c').n)}」${h !== me() || gm() ? ' (' + esc((T[h] || {}).name || '') + ')' : ''}로 대신</button>`
              )
              .join('') || '<span class="small dim">동료만 쓸 수 있다</span>'
          }</div>`
      )
      .join('')}</div></div>`;
  }
  async function muriTake(forTid, by) {
    const r = JSON.parse(JSON.stringify((st().res || {})[forTid] || null));
    const T = trs();
    if (!r || !r.step || r.muri || r.ek || by === forTid) return;
    const x = s3card(by, 'c');
    if (!x) return A().toast('그 카드는 이미 없다');
    /* 11-12 02:27 망령 「동료는 카드를 버리지 않고, 자신도 피해 입으면서 버리는 카드를 무리하지 마로 대체」: 동료의 단계(와 버려야 할 카드 표시)는 되돌리고, 쓴 사람이 그 단계를 대신 받는다 — 그 단계로 버릴 카드는 이 카드 */
    if (r.step2) {
      await stepUndo(forTid, r.step2);
      delete r.step2;
    }
    await stepUndo(forTid, r.step);
    try {
      await R3().run({ op: 'use', tid: by, k: 'c', quiet: 1, why: '무리하지 마' });
    } catch (e) {}
    const hs = await stepUp(by, `「${x.n}」 — ${(T[forTid] || {}).name || ''} 대신`, null, { noOwe: x.n });
    r.muri = { by, n: x.n, step: hs };
    r.ek = { by, n: x.n, code: '대신받기' };
    r.text += `\n「${x.n}」 — ${(T[by] || {}).name || ''} 가 대신 받는다: ${(T[forTid] || {}).name || ''} 「${STEP[r.step.prev]}」 그대로 · ${hs.line.split('\n')[0]} (버릴 카드는 이 카드로 대신)`;
    const pv0 = r.step.prev;
    r.stepWas = r.step;
    delete r.step;
    await A().set(['skill', 'res', forTid], r);
    A().closeModal();
    A().sysLog(
      `【은열쇠】 ${(T[by] || {}).name || ''} 『${x.n}』 — ${(T[forTid] || {}).name || ''} 의 상태 단계를 대신 받는다 (${(T[forTid] || {}).name || ''} 「${STEP[pv0]}」 그대로 · ${hs.line.split('\n')[0]} · 이 단계로 버릴 카드는 이 카드로 대신)`,
      'dice'
    );
    sync();
    setTimeout(() => openPlayer(gm() ? forTid : me() || forTid), 200);
  }
  /* 바치기(🗝 카드 창 「바치기」 — sk3_run 이 부른다): 지금 제시된 체크의 to 판정에 +1. 이미 굴렸으면 결과에 바로 더한다 (결과를 보고 붙이기) */
  async function bk3Give(by, n, to) {
    const O = st().offer;
    const T = trs();
    if (!O) return '지금 제시된 체크가 없다 — 바친 카드는 버림만';
    to = to || by;
    if (!(O.ids || []).includes(to) && !isRep(O)) return `${(T[to] || {}).name || ''} 은(는) 이번 체크 대상이 아니다`;
    window.OM_SK3.db();
    await window.OM_SK3.ready(); /* 카드 DB 를 아직 안 읽은 GM 화면에서는 아이콘을 몰라 +0 이 됐다 */
    const r = JSON.parse(JSON.stringify((st().res || {})[to] || null));
    const fit = bk3Fit(n, O.stat);
    if (r && r.offerId === O.id) {
      if (r.bk3) return '그 판정에는 이미 1장을 바쳤다';
      r.bk3 = { by, n };
      if (!fit) {
        r.text += `\n바침 「${n}」 — 아이콘이 ${O.stat} 와 안 맞아 +0`;
        await A().set(['skill', 'res', to], r);
        return `바침 「${n}」 — 아이콘이 안 맞아 +0`;
      }
      const was = r.ri;
      r.total += 1;
      r.mod += 1;
      (r.parts = r.parts || []).push([`바침 「${n}」`, 1]);
      if (Array.isArray(r.dice) && typeof r.dice[0] === 'number') r.ri = judge(r.dice, r.total, r.target, +cfg().crit);
      r.text += `\n바침 「${n}」 +1 → 합계 ${r.total} / ${r.target} · ${RES[r.ri]}`;
      if (was === 1 && r.ri >= 3) {
        if (r.step) {
          if (r.step2) await stepUndo(to, r.step2);
          await stepUndo(to, r.step);
          delete r.step;
          delete r.step2;
          r.text += '\n상태 단계는 없던 일로';
        }
        delete r.pend;
        const gl = await applyGain(O, r.ri);
        if (gl.length) {
          r.text += '\n' + gl.join(' · ');
          r.gain = gl;
        }
      } else if (was === 3 && r.ri === 4 && O.pen && O.pen.gainCrit) {
        /* 대성공 보상은 GM 이 */
      }
      await A().set(['skill', 'res', to], r);
      sync();
      return `바침 「${n}」 +1 → ${(T[to] || {}).name || ''} 합계 ${r.total} / ${r.target} · ${RES[r.ri]}`;
    }
    if (bk3For(to, O)) return '그 판정에는 이미 1장을 바쳤다';
    await setT(by, { bk3: { oid: O.id, to, n, at: Date.now() } });
    sync();
    return `바침 「${n}」 → ${(T[to] || {}).name || ''} 의 이번 체크 ${fit ? '+1' : '+0 (아이콘이 안 맞음)'}`;
  }
  function coverCands(byTid, r, scene) {
    if (scene === 'solo') return [];
    const C = cfg();
    const pool = +C.coverBall
      ? Object.values(mons())
          .filter(m => m.tid === byTid && alive(m))
          .map(m => m.id)
      : compOf(byTid, scene).ids;
    return pool.filter(id => id !== r.mid);
  }
  function coverHtml(tid, O, K) {
    if (!O || O.scene === 'solo') return '';
    /* 트레이너만: 포켓몬이 없어 커버도 없다 */ const T = trs();
    const R = K.res || {};
    const C = cfg();
    const can = gm() || tid === me();
    if (!+C.coverOn) return ''; /* 11-01 23:56 망령: 커버는 선택 규칙 · 기본 끔 (은열쇠 덱이 있으면 쓰지 않는다) */
    const list = Object.keys(R).filter(id => {
      const r = R[id];
      return r && r.offerId === O.id && r.ri === 1 && r.step && r.step.now > r.step.prev && !r.cover;
    });
    if (!list.length) return '';
    const covN = +C.coverN || 0;
    const covOut = id => covN > 0 && (+tsk(id).cov || 0) >= covN;
    const mineIds = gm() ? O.ids || [] : [tid];
    return `<div class="skcard"><div class="sec">커버 <span class="note">판정하지 않은 포켓몬이 최대 HP ${esc(C.coverHp)} 대미지를 받고 그 단계를 막는다 · 패널티 묶음은 그대로</span></div><div class="sklist">${list
      .map(id => {
        const r = R[id];
        const btns = covOut(id)
          ? [`<span class="small dim">커버를 이미 받았다 (휴식 사이 ${covN}회)</span>`]
          : can
            ? mineIds.flatMap(by =>
                coverCands(by, r, O.scene).map(mid => {
                  const m = mons()[mid];
                  return `<button class="btn xs" data-cover="${id}" data-mid="${mid}">${esc(m.name)}${by !== tid || gm() ? ' (' + esc((T[by] || {}).name) + ')' : ''}로 막기 · HP −${frac(m.hp.max, C.coverHp)}</button>`;
                })
              )
            : [];
        return `<div class="skrow wrap"><b>${esc((T[id] || {}).name)}</b><span class="tag">${STEP[r.step.prev]} → ${STEP[r.step.now]}</span><span class="sp"></span>${btns.join('') || '<span class="small dim">막아 줄 포켓몬이 없다</span>'}</div>`;
      })
      .join('')}</div></div>`;
  }
  function resultHtml(r, t, k) {
    const mm = myosuMax(t);
    const canMyosu = r.pend && mm > k.myosu;
    const dice = `<div class="skformula"><span class="skdie tot" style="--c:${COL[r.ri]}"><small>2d6${r.rolls && r.rolls.length > 1 ? ' (' + r.rolls.map(x => x.join('+')).join(' / ') + ')' : ''}</small>${r.dice.join(' + ')}</span>${(r.parts || []).map(p => `<em>${p[1] < 0 ? '−' : '+'}</em><span class="skdie"><small>${esc(p[0])}</small>${Math.abs(p[1])}</span>`).join('')}<em>=</em><span class="skdie tot" style="--c:${COL[r.ri]}"><small>합계</small>${r.total}</span><em>vs</em><span class="skdie tg"><small>목표</small>${r.target}</span></div>`;
    return `<div class="skbig" style="background:${COL[r.ri]}"><div class="skbigt">${RES[r.ri]}</div><div class="skbigs">합계 ${r.total} / 목표 ${r.target}${r.npcTxt ? ' · ' + esc(r.npcTxt) : ''}</div></div>${dice}
   ${r.pend ? `<div class="row" style="margin-top:8px;gap:6px"><span class="small">실패 — 묘수로 다시 굴릴 수 있다 (${mm - k.myosu}/${mm})</span><span class="sp"></span>${canMyosu ? '<button class="btn sm pri" data-myosu="1">묘수 · 다시 굴리기</button>' : ''}<button class="btn sm" data-accept="1">실패 받아들이기</button></div>` : ''}
   <div class="row" style="margin-top:6px"><span class="sp"></span><button class="btn xs ghost" data-discard="1" title="잘못 굴렸을 때 — 이 굴림을 없던 것으로 하고 다시 굴린다 (로그에 남는다)">판정 버리기</button></div>
   ${r.step ? `<div class="small" style="margin-top:4px">상태: ${STEP[r.step.prev]} → <b>${STEP[r.step.now]}</b>${r.cover ? ` — ${esc(r.cover.name)} 이(가) 막아 「${STEP[r.step.prev]}」 그대로` : ''}</div>` : ''}
   <details class="skdet"><summary>굴림 자세히</summary><div class="pre small" style="white-space:pre-wrap">${esc(r.text.split('\n').slice(1).join('\n'))}</div></details>`;
  }
  /* 굴리기 */
  async function roll(tid, O, ch) {
    const t = trs()[tid];
    const k = tsk(tid);
    const C = cfg();
    if (k.inj >= 3) return A().toast('빈사 — 이 장면에 참가할 수 없다');
    if (!O.free && O.who === 'rand' && O.pick && O.pick !== tid) {
      A().closeModal();
      A().toast(`랜덤 1명 — ${pickN(O)} 이(가) 뽑혔다 · 그 사람만 굴린다`);
      return setTimeout(() => openPlayer(tid), 150);
    }
    if (!O.free && isRep(O)) {
      const cur = st().offer;
      const rr = cur && cur.id === O.id ? repRoller(cur) : '';
      if (rr && rr !== tid) {
        A().closeModal();
        A().toast(`대표 ${(trs()[rr] || {}).name || ''} 가 이미 굴렸다`);
        return setTimeout(() => openPlayer(tid), 150);
      }
    } /* 11-01 망령 「스킬 체크 — 트레이너만 · 대표 1명 / 전원」: 대표 1명은 먼저 굴린 한 명만 */
    if (ch.how === 'super' && supMax(t) - k.sup <= 0) return A().toast('초상 능력 횟수가 없다');
    const c = calcOf(tid, O, ch);
    let target = +O.target,
      npcTxt = '';
    if (O.npc) {
      const n1 = d6(),
        n2 = d6();
      const nt = n1 + n2 + (+O.npcMod || 0);
      target = nt + (O.npcDef === 'pc' ? 0 : 1);
      npcTxt = `${O.npc} ${n1}+${n2}${sgn(+O.npcMod || 0)} = ${nt}${O.npcDef === 'pc' ? ' (같으면 우리)' : ' (넘어야 이김)'}`;
    }
    const auto = !!(
      c.ek &&
      c.ek.code === '자동성공' &&
      !O.npc &&
      target - c.mod <= (+String(c.ek.arg || '7').replace(/[^\d]/g, '') || 7)
    ); /* 11-05 숙련된 기초: 굴려야 하는 눈이 7 이하면 굴리지 않고 성공 */
    const R2 = auto ? { k: ['자동', '성공'], all: [['자동', '성공']] } : roll2(c.tw);
    const total = auto ? target : R2.k[0] + R2.k[1] + c.mod;
    const ri = auto ? 3 : judge(R2.k, total, target, +C.crit);
    const m = ch.how === 'mon' ? mons()[ch.mid] : null;
    if (ch.how === 'super') await setT(tid, { sup: k.sup + 1 });
    const lines = [
      `${ch.how === 'mon' ? `포켓몬 「${m.name}」` : ch.how === 'super' ? '초상 능력 (혼자 · 자질 ×2)' : O.scene === 'solo' ? '트레이너만 (포켓몬 없이)' : '혼자'}`,
      `2d6 → ${R2.k.join('+')}${R2.all.length > 1 ? ` (두 번 ${R2.all.map(x => x.join('+')).join(', ')} 중 ${c.tw > 0 ? '높은' : '낮은'} 값)` : ''}${R2.k[0] === 1 && R2.k[1] === 1 ? ' — 1·1' : R2.k[0] === 6 && R2.k[1] === 6 ? ' — 6·6' : ''}`,
      '보정 ' + c.parts.map(p => `${p[0]} ${sgn(p[1])}`).join(' · ')
    ];
    const text = `${O.free ? '자유 판정' : '스킬 체크'} · ${t.name} · ${O.scene === 'solo' ? O.stat + ' (트레이너만)' : O.stat + ' + ' + BASE[O.base]}${O.label || isRep(O) ? ' · ' + (O.label || '') + (isRep(O) ? (O.label ? ' ' : '') + (O.who === 'rand' ? '(랜덤 1명)' : '(대표)') : '') : ''}\n${lines.join('\n')}\n합계 ${total} / 목표 ${target}${npcTxt ? ' (' + npcTxt + ')' : ''}\n→ ${RES[ri]}`;
    let res = {
      offerId: O.id,
      tid,
      label: O.label || '',
      how: ch.how,
      mid: ch.mid || '',
      monName: m ? m.name : '',
      etc: !!ch.etc,
      bonus: +ch.bonus || 0,
      stat: O.stat,
      target,
      npcTxt,
      parts: c.parts,
      mod: c.mod,
      tw: c.tw,
      dice: R2.k,
      rolls: R2.all,
      ri,
      total,
      text: auto ? text.replace(/\n2d6 → [^\n]*/, `\n「${c.ek.n}」 — 굴려야 하는 눈 ${target - c.mod} · 굴리지 않고 성공`) : text,
      at: Date.now()
    };
    if (c.ek) res.ek = { by: c.ek.by, n: c.ek.n, code: c.ek.code, arg: c.ek.arg || '' };
    {
      const b3 = O.free ? null : bk3For(tid, O);
      if (b3) res.bk3 = { by: b3.by, n: b3.n };
    }
    if (O.free) {
      res.base = O.base;
      res.noStep = +O.noStep || 0;
    }
    if (ri === 1) {
      if (myosuMax(t) > k.myosu) res.pend = 1;
      else res = await settleFail(tid, res);
    }
    if (ri >= 3 && !O.free) {
      const gl = await applyGain(O, ri);
      if (gl.length) {
        res.text += '\n' + gl.join(' · ');
        res.gain = gl;
      }
    }
    /* 11-04 던전 기믹 「체크 성공」 */ if (ri >= 3 && !O.free)
      try {
        const DG = window.OM_DG_UI;
        if (DG && DG.gimEvent) await DG.gimEvent('checkOk', { tid });
      } catch (e) {}
    await A().set(resPath(tid, O.free), res);
    for (const b of bkFor(tid, O)) await setT(b.by, { bk: null });
    if (c.ek) await setT(c.ek.by, { ek: null });
    if (res.bk3) await setT(res.bk3.by, { bk3: null }); /* 11-01 은열쇠: 쓴 카드는 판정 한 번으로 끝 */
    const hist = (st().hist || []).slice(-40);
    hist.push({ ri, text: res.text, at: res.at });
    await A().set(['skill', 'hist'], hist);
    A().closeModal();
    A().sysLog(text, 'dice', { sk: { tid, mid: ch.how === 'mon' ? ch.mid || '' : '', ri } });
    try {
      if (window.OM_CUTIN) window.OM_CUTIN.phase(RES[ri], `${t.name} · ${O.stat} ${total}/${target}`);
    } catch (e) {}
    sync();
    setTimeout(() => openPlayer(tid), 300);
  }
  /* 12-12 파편 「한번 굴리면 실패를 받아들이는 것 말고는 상호작용할 방법이 없다 — 판정 버리기가 필요하다」:
    굴림을 없던 것으로 — 결과를 지우고, 이 굴림으로 오른 상태 단계 · 쓴 묘수는 되돌린다. 이미 건 패널티 묶음 · 덱 패널티는 되돌리지 않는다(로그에 적음) */
  async function discardRoll(tid, free) {
    const r = resOf(tid, free);
    const t = trs()[tid] || {};
    if (!r) return false;
    if (
      !confirm(
        `${t.name || ''} 의 이번 판정(${RES[r.ri]} · 합계 ${r.total} / ${r.target})을 버릴까?\n오른 상태 단계와 쓴 묘수는 되돌린다 (이미 건 패널티는 그대로).`
      )
    )
      return false;
    const k = tsk(tid);
    const patch = {};
    const back = [];
    const last = r.step2 || r.step;
    if (r.step && !r.cover && k.inj === last.now && last.now !== r.step.prev) {
      patch.inj = r.step.prev;
      back.push(`상태 「${STEP[last.now]}」 → 「${STEP[r.step.prev]}」`);
    }
    if (r.myosu && k.myosu > 0) {
      patch.myosu = k.myosu - 1;
      back.push('묘수 1 되돌림');
    }
    if (Object.keys(patch).length) await setT(tid, patch);
    await A().set(resPath(tid, free), null);
    const kept = r.penDone || (r.step && !r.cover) ? ' · 이미 건 패널티(묶음 · 잃은 4식 6령 · 덱 카드)는 그대로' : '';
    A().sysLog(
      `${t.name || ''} 판정을 버렸다 (${RES[r.ri]} · 합계 ${r.total} / ${r.target})${back.length ? ' — ' + back.join(' · ') : ''}${kept}`,
      'dice'
    );
    sync();
    return true;
  }
  /* 묘수: 실패한 굴림을 같은 보정으로 다시 */
  async function myosu(tid, free) {
    const t = trs()[tid];
    const k = tsk(tid);
    const r = JSON.parse(JSON.stringify(resOf(tid, free) || null));
    if (!r || !r.pend || myosuMax(t) <= k.myosu) return;
    const R2 = roll2(r.tw);
    r.dice = R2.k;
    r.rolls = R2.all;
    r.total = R2.k[0] + R2.k[1] + r.mod;
    r.ri = judge(R2.k, r.total, r.target, +cfg().crit);
    r.myosu = 1;
    delete r.pend;
    r.text += `\n묘수! 다시 2d6 → ${R2.k.join('+')} · 합계 ${r.total} / ${r.target} → ${RES[r.ri]}`;
    await setT(tid, { myosu: k.myosu + 1 });
    A().closeModal();
    A().sysLog(`${t.name} 묘수! 다시 굴려 합계 ${r.total} / ${r.target} → ${RES[r.ri]}`, 'dice');
    if (r.ri === 1) await settleFail(tid, r);
    else if (!free) {
      const O = st().offer;
      if (O && O.id === r.offerId) {
        const gl = await applyGain(O, r.ri);
        if (gl.length) {
          r.text += '\n' + gl.join(' · ');
          r.gain = gl;
        }
      }
    }
    await A().set(resPath(tid, free), r);
    sync();
    setTimeout(() => openPlayer(tid), 200);
  }
  /* 커버: 판정하지 않은 포켓몬이 대미지를 받고 단계 진행을 없던 일로 */
  async function cover(forTid, mid) {
    const T = trs();
    const m = mons()[mid];
    const r = JSON.parse(JSON.stringify((st().res || {})[forTid] || null));
    if (!m || !r || r.cover || !r.step) return;
    const C = cfg();
    if (!confirm(`「${m.name}」 이(가) 최대 HP ${C.coverHp} 대미지를 받고 ${T[forTid].name}의 「${STEP[r.step.now]}」을(를) 막을까?`)) return;
    if (!+C.coverOn) return A().toast('커버가 꺼져 있다 (스킬 체크 설정)');
    if (+C.coverN > 0 && (+tsk(forTid).cov || 0) >= +C.coverN) return A().toast(`${T[forTid].name}은(는) 이번 휴식 사이에 커버를 이미 받았다`);
    const loss = await hpLoss(mid, C.coverHp);
    await stepUndo(forTid, r.step);
    await setT(forTid, { cov: (+tsk(forTid).cov || 0) + 1 });
    r.cover = { by: m.tid, mid, name: m.name, loss };
    r.text += `\n커버: ${m.name} HP −${loss} → ${T[forTid].name} 「${STEP[r.step.prev]}」 그대로`;
    await A().set(['skill', 'res', forTid], r);
    A().closeModal();
    A().sysLog(
      `${(T[m.tid] || {}).name || ''}의 ${m.name} 커버! HP −${loss} · ${T[forTid].name} 「${STEP[r.step.now]}」 → 「${STEP[r.step.prev]}」`,
      'dice'
    );
    sync();
    setTimeout(() => openPlayer(gm() ? forTid : me() || forTid), 200);
  }
  /* 상단 버튼에 제시 표시 */
  function pending() {
    const O = st().offer;
    if (!O) return false;
    const tid = me();
    if (gm()) return true;
    if (!tid || !(O.ids || []).includes(tid)) return false;
    {
      const rr = repRoller(O);
      if (rr && rr !== tid) return false;
    }
    if (O.who === 'rand' && O.pick && O.pick !== tid) return false;
    const r = (st().res || {})[tid];
    return !(r && r.offerId === O.id) || !!r.pend;
  }
  /* 10-26 던전 연계: 방에 넣어 둔 체크를 그대로 제시 (dungeon_ui). 던전은 필드 장면 */
  function presetList() {
    return [...EX.map((e, i) => ({ id: 'ex' + i, name: e.name, o: e.o })), ...(st().presets || []).map(p => ({ id: p.id, name: p.name, o: p.o }))];
  }
  async function present(o0, ids, by) {
    if (!gm()) return false;
    const T = trs();
    ids = (ids || []).filter(i => T[i]);
    if (!ids.length) {
      A().toast('체크를 받을 트레이너가 없다');
      return false;
    }
    const o = mkOffer(roomOffer(o0), ids);
    const old = (st().offer || {}).id;
    await A().set(['skill', 'offer'], o);
    markClosed(old);
    await A().set(['skill', 'res'], {});
    A().sysLog(offerLog(o, by), 'battle', { skIds: o.ids, skOid: o.id });
    try {
      window.OM_RP_UI && window.OM_RP_UI.playSe('Ping2');
    } catch (e) {}
    return true;
  }
  const sumOf = o => offerSummary(Object.assign({ stat: '지시', target: 10 }, upOffer(o || {}), { npc: '' }));
  const BAND = Object.fromEntries(
    Object.entries(TIER).map(([k, v]) => [k, [v, v, ['쉬움', '보통', '어려움', '매우 어려움'][['easy', 'normal', 'hard', 'vhard'].indexOf(k)]]])
  );
  /* 10-29 망령 「채팅의 스킬 체크 카드 가시성이 엉망」: 【스킬 체크】 로그 글을 읽어 카드로 — 자질 · 장면 칩, 큰 목표치, 실패하면 줄, 대상은 얼굴 칩.
    글만 읽으니 예전 로그도 같은 모양. 대상 id 는 새 로그의 skIds(같은 이름 둘 대비), 없으면 이름으로 찾는다 */
  function logCard(d) {
    const cp = compCard(d);
    if (cp) return cp;
    const m = String(d.t || '').match(/^【스킬 체크】\s*([^\n]*)\n?([\s\S]*)$/);
    if (!m) return '';
    const T = trs();
    const tt = m[1].split(' · '),
      label = tt[0] || '판정',
      by = tt.slice(1).join(' · ');
    let head = '',
      who = [];
    const ex = [];
    for (const l of m[2].split('\n').filter(Boolean)) {
      if (/^대상: /.test(l)) who = l.slice(4).split(', ').filter(Boolean);
      else if (!head) head = l;
      else ex.push(l);
    }
    let tgt = '';
    const ch = [];
    for (const p of head.split(' · ')) {
      const x = p.match(/^목표 (\d+)$/);
      if (x && !tgt) tgt = x[1];
      else if (p) ch.push(p);
    }
    const ids = Array.isArray(d.skIds) && d.skIds.length === who.length ? d.skIds : null;
    const byName = n => Object.keys(T).find(id => T[id].name === n);
    const wc = who
      .map((n, i) => {
        const t = T[ids ? ids[i] : byName(n)] || {};
        return `<span class="skq-w">${av(t.image, n, 'sm')}<b>${esc(n)}</b></span>`;
      })
      .join('');
    const xr = ex
      .map(l => {
        const x = l.match(/^(적합|실패하면):\s*(.*)$/);
        return x
          ? `<div class="skq-x ${x[1] === '실패하면' ? 'fail' : ''}"><i>${esc(x[1])}</i><span>${esc(x[2])}</span></div>`
          : `<div class="skq-x"><span>${esc(l)}</span></div>`;
      })
      .join('');
    /* 10-31 망령 「마감한 체크 카드가 아직 열린 것처럼 보인다」: 제시 id(skOid)가 지금 제시와 다르면 「마감」 (예전 로그는 지금 제시가 없으면 마감) */ const O0 =
      st().offer;
    const closed = d.skOid ? !(O0 && O0.id === d.skOid) : true; /* skOid 가 없는 로그는 이 표시가 생기기 전 것 — 모두 지난 체크 */
    return `<div class="bcard skq ${closed ? 'skq-closed' : ''}" ${d.skOid ? `data-skoid="${esc(d.skOid)}"` : ''} style="--tc:#2b8fa8"><div class="bch"><span class="bctag">스킬 체크</span><b>${esc(label)}</b>${by ? `<small class="skq-by">${esc(by)}</small>` : ''}<span class="skq-end">마감</span></div><div class="skq-b"><div class="skq-q"><span class="skq-ch">${ch.map((p, i) => `<em class="${i ? '' : 'st'}">${esc(p)}</em>`).join('')}</span>${tgt ? `<span class="skq-tg"><small>목표</small><b>${esc(tgt)}</b></span>` : ''}</div>${xr}${who.length ? `<div class="skq-who"><small>대상 ${who.length}명</small><div class="skq-wl">${wc}</div></div>` : ''}</div></div>`;
  }
  /* 10-29 망령 「굴린 로그도」: 굴림 결과 · 묘수 · 커버 (kind dice) 와 동행 줄을 카드로. 글을 읽어 그리니 예전 로그도 같은 모양 · 새 로그는 data.sk / data.skComp 로 그림을 정확히 */
  const trByName = n => {
    const T = trs();
    const id = Object.keys(T).find(i => T[i].name === n);
    return id ? T[id] : null;
  };
  const monOf = (tid, name, mid) => {
    const M = mons();
    if (mid && M[mid]) return M[mid];
    return Object.values(M).find(x => (!tid || x.tid === tid) && x.name === name) || null;
  };
  const resBadge = ri => `<span class="skr-res" style="--rc:${COL[ri] || '#555'}">${esc(RES[ri] || '')}</span>`;
  function markClosed(oid) {
    if (!oid) return;
    document.querySelectorAll(`.bcard.skq[data-skoid="${String(oid).replace(/"/g, '')}"]`).forEach(el => el.classList.add('skq-closed'));
  }
  function compCard(d) {
    const t = String(d.t || '');
    if (/\n/.test(t)) return '';
    const x = t.match(/^(.+) 동행: (.*)$/);
    if (!x) return '';
    const T = trs();
    const tr = (d.skComp && T[d.skComp.tid]) || trByName(x[1]);
    if (!tr) return '';
    const ns = x[2] === '없음' ? [] : x[2].split(', ');
    const ids = d.skComp && Array.isArray(d.skComp.mids) && d.skComp.mids.length === ns.length ? d.skComp.mids : null;
    return `<div class="skcp">${av(tr.image, tr.name, '')}<b>${esc(tr.name)}</b><span class="skcp-l">동행</span>${
      ns.length
        ? ns
            .map((n, i) => {
              const m = monOf(tr.id, n, ids && ids[i]);
              return `<span class="skc-w">${av(m && m.image, n, 'sm')}<b>${esc(n)}</b></span>`;
            })
            .join('')
        : '<span class="dim">없음</span>'
    }</div>`;
  }
  function rollCard(r) {
    const d = r.data || {};
    const t = String(d.t || '');
    const L = t.split('\n');
    let x;
    if ((x = t.match(/^(.+) 묘수! 다시 굴려 합계 (\d+) \/ (\d+) → (\S+)$/))) {
      const tr = trByName(x[1]);
      const ri = RES.indexOf(x[4]);
      return `<div class="bcard skr mini" style="--tc:${COL[ri] || '#2b8fa8'}"><div class="bch"><span class="bctag">묘수</span>${tr ? av(tr.image, tr.name, '') : ''}<b>${esc(x[1])}</b><span class="skr-sub">다시 굴림</span><span class="sp"></span><span class="skr-tot"><b>${x[2]}</b><small>/ ${x[3]}</small></span>${resBadge(ri)}</div></div>`;
    }
    if ((x = t.match(/^(.*)의 (.+) 커버! HP −(\d+) · (.+) 「(.+)」 → 「(.+)」$/))) {
      const tr = trByName(x[1]);
      const m = monOf(tr && tr.id, x[2]);
      const tg = trByName(x[4]);
      return `<div class="bcard skr mini" style="--tc:#2b8fa8"><div class="bch"><span class="bctag">커버</span>${av(m && m.image, x[2], '')}<b>${esc(x[2])}</b><span class="skr-hp">HP −${x[3]}</span></div><div class="skr-b"><div class="skr-with">${tg ? av(tg.image, tg.name, '') : ''}<span><small>대신 막아 줌</small><b>${esc(x[4])} 「${esc(x[5])}」 막음 · 「${esc(x[6])}」 유지</b></span></div></div></div>`;
    }
    if (!(x = L[0].match(/^(스킬 체크|자유 판정) · (.+?) · (.+? \+ .+?|\S+ \(트레이너만\))(?: · (.+))?$/))) return '';
    const tag = x[1],
      tn = x[2],
      stat = x[3],
      label = x[4] || '';
    const T = trs();
    const tr = (d.sk && T[d.sk.tid]) || trByName(tn) || {};
    const how = L[1] || '',
      dl = L[2] || '',
      bl = L[3] || '',
      sl = L.find(l => /^합계 /.test(l)) || '',
      rl = L.find(l => /^→ /.test(l)) || '';
    const ri = d.sk && d.sk.ri != null ? +d.sk.ri : RES.indexOf(rl.slice(2).trim());
    const dk = (dl.match(/^2d6 → (\d)\+(\d)/) || []).slice(1);
    const dnote = dl
      .replace(/^2d6 → \d\+\d\s*/, '')
      .replace(/^—\s*/, '')
      .trim();
    const bon = bl
      .replace(/^보정\s*/, '')
      .split(' · ')
      .filter(Boolean)
      .map(p => {
        const y = p.match(/^(.*?)\s*([+−-]\d+)$/);
        return `<span class="skr-b">${esc(y ? y[1] : p)}${y ? ` <b class="${/^[−-]/.test(y[2]) ? 'neg' : ''}">${esc(y[2])}</b>` : ''}</span>`;
      })
      .join('');
    const sx = sl.match(/^합계 (\d+) \/ 목표 (\d+)(.*)$/) || [];
    const pm = how.match(/^포켓몬 「(.+)」$/);
    const mon = pm ? monOf(tr.id, pm[1], d.sk && d.sk.mid) : null;
    const withH = pm
      ? `${av(mon && mon.image, pm[1], '')}<span><small>함께</small><b>${esc(pm[1])}</b></span>`
      : `<span><small>판정</small><b>${esc(how || '혼자')}</b></span>`;
    return `<div class="bcard skr" style="--tc:${COL[ri] || '#2b8fa8'}"><div class="bch"><span class="bctag">${esc(tag)}</span>${av(tr.image, tn, '')}<b>${esc(tn)}</b><span class="skr-sub">${esc(stat)}${label ? ' · ' + esc(label) : ''}</span><span class="sp"></span>${resBadge(ri)}</div><div class="skr-b"><div class="skr-with">${withH}</div><div class="skr-calc">${dk.length ? `<span class="skr-dice">${dk.map(v => `<i>${esc(v)}</i>`).join('')}</span>` : `<span class="skr-b">${esc(dl)}</span>`}${bon ? `<span class="skr-op">+</span>${bon}` : ''}<span class="skr-tot"><span class="skr-op">=</span><b>${esc(sx[1] || '?')}</b><small>/ 목표 ${esc(sx[2] || '?')}</small></span></div>${dnote || (sx[3] || '').trim() ? `<div class="skr-note">${esc([dnote, (sx[3] || '').trim()].filter(Boolean).join(' · '))}</div>` : ''}</div></div>`;
  }
  return {
    SK,
    SK_HINT,
    BASE,
    BASE_HINT,
    DIFF,
    bk3Give,
    stepUp,
    applyPenalty,
    putMon,
    bestOdds,
    roomOffer,
    stakesOf,
    openWith,
    setComp,
    logCard,
    rollCard,
    canComp,
    up: upOffer,
    open,
    openGm,
    openPlayer,
    pending,
    applyRest,
    restCfg,
    monUses,
    giveMonUse,
    KINDS,
    tsk,
    cfg,
    presetList,
    present,
    sumOf,
    autoTarget,
    oddsOf,
    BAND,
    TIER,
    STEP,
    stepTxt,
    sceneEnd,
    healStep,
    sync
  };
})();
