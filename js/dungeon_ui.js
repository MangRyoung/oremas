/* ---------- 던전 탭 (2026-10-26 망령: 「페르소나 플레이 툴(VELVET PLAY)에 던전 기능이 있으면 추출해서 넣고 싶다」) ----------
   VELVET PLAY 의 「VELVET DUNGEON」(타운맵 탭의 던전 모드)을 오레마스 구조로 옮겼다 — 방 연결 지도 · 안개 · 경계도 · 진입/귀환 컷인 · 편집기.
   달라진 점: Firebase → 방 상태(state.dg) · 페르소나 규칙 문구(섀도 · 아르카나 · +1d) → 망켓몬에 맞춘 중립 문구 · 조우 버튼은 배틀 무대로 넘긴다.
   데이터 (GM 만 쓴다 — 좌석은 dg 를 쓸 수 없다)
     state.dg.field = {mode:'dungeon'|'', did, t}          지금 들어가 있는 던전
     state.dg.list[did] = {n 이름, o 주인, a 테마, d 기한, al 경계도 0~100, at 일행 위치, st 시작 방,
                           r:{rid:{n 이름, t 종류, x, y, s 공개(1), c 클리어(1), b 배경 그림 주소, m GM 메모}}, l:{'a~b':1} 통로}
   화면: 던전이 열리면 모두의 RP 무대가 방 화면이 된다(컷인). 「던전」 탭은 GM 전용(큰 지도 · 조작).
   10-26 오후 망켓몬식 개수 (망령 「페르소나 룰이니 우리 쪽에 맞춰」):
     · 일행 · 동행: 일행 = 좌석 트레이너(또는 GM 이 고른 d.pt). 트레이너마다 동행 포켓몬 wn(기본 2)체 — roster.trainers.<id>.walk (본인 · GM 이 고른다).
       무대 왼쪽 위에 PT 현황(볼 · HP · 상태). 시트(로스터)의 HP 를 그대로 보여 준다.
     · 야생 배치: 방 r.e = 야생 무리(시트에서 GM 이 만든 트레이너), r.eh = 플레이어에게 표시 안 함(기습).
       「⚔ 야생 조우」 → OM_APP.encounter: 일행(좌) VS 야생(우)로 배틀 칸을 차리고 동행을 먼저 내밀기 예약. 끝나면 「⛩ 던전으로 돌아가기」(클리어 표시).
     · 경계도는 던전마다 끌 수 있다 (d.noal). */
'use strict';
window.OM_DG_UI = (() => {
  const A = () => window.OM_APP,
    DBS = () => window.OM_STORE;
  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const H = esc;
  const $ = (s, r) => (r || document).querySelector(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* 10-31 망령 「던전 로그의 (으)로」: 이름 끝 글자 받침에 맞춰 「으로 / 로」 (한글 · 숫자가 아니면 그대로) */
  const ro = w => {
    w = String(w == null ? '' : w);
    const c = w.replace(/[\s」』)\]]+$/, '').slice(-1);
    if (/\d/.test(c)) return w + ('0136'.includes(c) ? '으로' : '로');
    const k = c.charCodeAt(0) - 0xac00;
    if (!(k >= 0 && k < 11172)) return w + '(으)로';
    const j = k % 28;
    return w + (j === 0 || j === 8 ? '로' : '으로');
  };
  const TY = {
    entry: { k: '입구', en: 'ENTRANCE', ic: '⛩', c: '#59b6ff', h: 16, r: '던전으로 들어오고 나가는 곳. 여기서 돌아가면 이번 탐색이 끝난다.' },
    room: { k: '통로', en: 'PASSAGE', ic: '◇', c: '#8fa3bf', h: 10, r: '특별한 것은 보이지 않는다. 스킬 체크로 살피면 숨은 것을 찾을 수도 있다.' },
    battle: {
      k: '조우 구역',
      en: 'ENCOUNTER',
      ic: '☠',
      c: '#ff4d5e',
      h: 18,
      r: '적이 배회한다. 몰래 지나가거나 맞서 싸운다. 들키면 경계도가 오른다.'
    },
    trap: {
      k: '함정·기믹',
      en: 'GIMMICK',
      ic: '⚙',
      c: '#ffa53a',
      h: 14,
      r: '장치가 길을 막는다. 스킬 체크나 포켓몬의 기술로 돌파한다. 실패하면 피해나 경계도 상승.'
    },
    puzzle: { k: '수수께끼', en: 'PUZZLE', ic: '✦', c: '#c58bff', h: 14, r: '머리를 쓰는 시험. 단서를 모아 풀어 낸다.' },
    treasure: { k: '보물', en: 'TREASURE', ic: '◆', c: '#ffd84a', h: 12, r: '보물이나 단서가 있다. 무엇이 들었는지는 GM 이 알려 준다.' },
    safe: {
      k: '세이프룸',
      en: 'SAFE ROOM',
      ic: '☗',
      c: '#3ee0a1',
      h: 16,
      r: '경계도가 오르지 않는 안전한 곳. 숨을 고를 수 있고, 다음 진입 때 여기서 시작할 수 있다.'
    },
    boss: { k: '심층부', en: 'DEPTHS', ic: '♛', c: '#ff2a6d', h: 30, r: '던전의 주인이 기다리는 곳. 결전이 벌어진다.' }
  };
  const TORDER = Object.keys(TY);
  /* 01-03 망령 「단계마다 달라지는 것이랑 오르내리는 때, 수치는 편집 좀 쉽게」: 경계도 숫자 · 단계는 dg_alrule.js 한 벌.
     모든 던전에 거는 것(dg.alr) 위에 그 던전의 것(d.alr)을 겹친다 */
  const AR = window.OM_ALRULE;
  const alRule = d => AR.of(D0().alr, d && d.alr);
  const LVC = AR.COLORS;
  const DG = {
    prev: null,
    sel: '',
    frame: '',
    ed: '',
    edSel: '',
    edMode: 'move',
    edTab: 'map',
    goArm: null,
    edFrom: '',
    drag: null,
    mapSig: '',
    tiltRaf: 0,
    edOpen: false
  };
  const ST = () => A().ST;
  const gm = () => ST().role === 'gm';
  const ty = t => TY[t] || TY.room;
  const D0 = () => ST().state.dg || {};
  const field = () => D0().field || {};
  const all = () => D0().list || {};
  const cur = () => {
    const f = field(),
      d = f.mode === 'dungeon' && all()[f.did];
    return d ? Object.assign({}, d, { id: f.did }) : null;
  };
  const on = () => !!cur();
  const R = d => (d && d.r) || {};
  const lk = (a, b) => (a < b ? a + '~' + b : b + '~' + a);
  const links = d =>
    Object.keys((d && d.l) || {})
      .map(k => k.split('~'))
      .filter(([a, b]) => R(d)[a] && R(d)[b]);
  const nbrs = (d, id) => links(d).flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
  const rid = d => {
    let k;
    do k = Math.random().toString(36).slice(2, 7);
    while (R(d)[k]);
    return k;
  };
  const shade = (hex, f) => {
    const n = parseInt(String(hex).slice(1), 16),
      m = x => Math.round(f < 0 ? x * (1 + f) : x + (255 - x) * f);
    return `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})`;
  };
  const rng = s => {
    let h = 2166136261;
    for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  };
  const mapLoc = id => {
    const L = ((ST().state.rp || {}).map || {}).locs || [];
    const l = L.find(x => x && x.dg === id);
    return l ? `<span class="dg-chip" title="지도의 이 장소에서 진입한다">📍 지도 ${H(l.n)}. ${H(l.name || '')}</span>` : '';
  };
  const setH = (el, h) => {
    if (el && el._h !== h) {
      el.innerHTML = h;
      el._h = h;
    }
  };
  const cssu = s => String(s ?? '').replace(/[\s"'()\\<>]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase());
  /* ---------- 일행 · 동행 포켓몬 · 야생 (10-26 오후) ---------- */
  const RO = () => ST().state.roster || { trainers: {}, mons: {} };
  const SEATS = () => ST().state.seats || {};
  const WN = d => Math.max(1, Math.min(3, +(d || {}).wn || 2));
  const alOn = d => !(d && d.noal);
  /* 10-28 망령: 파티 현황 (js/ppool.js) — 휴대폰 방 코드가 같은 파티원들의 4식 · 6령을 합친 목록 + 포켓몬 현황.
    PT 패널 맨 위에 파티마다 요약 한 줄, 누르면 전체 목록 창. 횟수는 각 주인의 것 그대로 (배틀 · 휴식이 고친다) */
  const PP = () => window.OM_PPOOL;
  function poolHTML(d) {
    if (!PP()) return '';
    const cs = PP().codesOf(party(d));
    return cs
      .map(
        code =>
          `<button type="button" class="dgpt-pp" data-dgpool="${H(code)}" title="파티 「${H(code)}」 — 4식 · 6령 합친 목록과 포켓몬 현황 보기"><i>👥 ${H(code)}</i>${PP().chip(code)}<em>›</em></button>`
      )
      .join('');
  }
  function poolMgr(code) {
    if (!PP() || !code) return;
    const md = openWin('dgw-wide', '<div id="dgPl" class="dgw"></div>');
    const draw = () => {
      const el = md.querySelector('#dgPl');
      if (!el) return;
      el.innerHTML = winHead(`파티 · ${code}`, '파티 현황') + PP().html(code, { here: 1 });
    };
    DG.ppDraw = draw;
    draw();
  }
  /* ---------- 던전 창 한 벌 (01-02 망령 「던전 쪽에서 쓰는 창들 전체적으로 다 개선해」) ----------
    머리(작은 글 + 제목 + ✕) · 안 · 아래 띠를 모든 창이 같이 쓴다. 생김새는 css/dg_win.css, 일행 편성 창(dg_party)과 같은 결 */
  const winHead = (kicker, title) =>
    `<header class="dgw-top"><div><small>${H(kicker)}</small><h2>${title}</h2></div><button type="button" class="dgw-x" data-x aria-label="닫기">✕</button></header>`;
  function openWin(cls, html) {
    const md = A().openModal(html);
    md.classList.add('dgw-modal', ...cls.split(' '));
    md.addEventListener('click', e => {
      if (e.target.closest('[data-x]')) A().closeModal();
    });
    return md;
  }
  const hpBar = h => {
    const p = h.c / h.mx;
    return `<span class="dgpt-hp ${p <= 0.25 ? 'low' : p <= 0.5 ? 'mid' : ''}"><i style="width:${Math.round(p * 100)}%"></i></span>`;
  };
  const statesOf = m => Object.keys(m.sheetStates || {}).filter(k => k !== 'Dead' && m.sheetStates[k]);
  const stKo = k => ((((window.OM_DB || {}).states || {}).st || {})[k] || {}).ko || k;
  function party(d) {
    const tr = RO().trainers || {};
    const ids = d && d.pt ? Object.keys(d.pt) : Object.keys(SEATS()).filter(id => tr[id] && !A().sitsOut(tr[id]));
    return ids.filter(id => tr[id]).sort((a, b) => (tr[a].ord || 0) - (tr[b].ord || 0));
  }
  function monHp(m) {
    const mx = Math.max(1, (m.hp && m.hp.max) || (m.stats || [])[0] || 1);
    const dead = !!(m.sheetStates || {}).Dead;
    const c = dead ? 0 : m.sheetHp == null ? mx : Math.max(0, Math.min(mx, +m.sheetHp || 0));
    return { c, mx, dead: dead || c <= 0 };
  }
  const canWalk = tid => gm() || (!!ST().seat && ST().seat === tid);
  const tPids = t => (A().twoPids ? A().twoPids(t) : (t && t.pids) || []); /* 10-30: 2체 기준이면 각성체 2체만 */
  function walkOf(tid) {
    const t = (RO().trainers || {})[tid] || {},
      ms = RO().mons || {};
    const P = tPids(t);
    return (Array.isArray(t.walk) ? t.walk : []).filter(id => ms[id] && P.includes(id));
  }
  /* 01-02 망령 「캐릭터도 안나오고 카드는 제멋대로고 동행 이미지도 안뜨고 소지도 안뜨고」: 던전 동행(walk)을 안 골랐으면 스킬 체크 동행(comp)을 보인다 —
     스킬 체크 쪽 compOf 가 거꾸로 walk 를 빌려 쓰는 것과 짝. 조우 때 나가는 순서는 walkOf 그대로 */
  function companyOf(tid) {
    const w = walkOf(tid);
    if (w.length || !SKU()) return w;
    const ms = RO().mons || {};
    const P = tPids((RO().trainers || {})[tid]);
    return SKU()
      .tsk(tid)
      .comp.filter(id => ms[id] && P.includes(id));
  }
  const itemsOf = m => [m, ...(m.items2 || [])].map(x => x.item).filter(n => n && n !== '-');
  const bgOf = src => (src ? `background-image:url('${cssu(src)}')` : '');
  const PT_FULL = 3; /* 이보다 많이 데려왔으면 동행만 큰 칸, 나머지는 작은 그림 */
  function ptMonHTML(id, on) {
    const m = RO().mons[id],
      h = monHp(m),
      p = h.c / h.mx,
      st = Object.keys(m.sheetStates || {}).filter(k => k !== 'Dead' && m.sheetStates[k]);
    const rkt = rkTxt(m);
    const items = itemsOf(m);
    const sub = `${h.dead ? '빈사' : h.c + '/' + h.mx}${st.length ? ' · ' + st.map(stKo).join(' ') : ''}${rkt ? ' · ' + rkt : ''}`;
    const tip = `${m.name}${on ? ' (동행)' : ''}\n${sub}${items.length ? '\n소지품: ' + items.join(' · ') : ''}`;
    const it = items.length ? `<span class="dgpt-it">${items.map(n => MK_ITEMICON.html(n)).join('')}<em>${H(items.join(' · '))}</em></span>` : '';
    return `<div class="dgpt-mon${h.dead ? ' ko' : ''}${on ? ' w' : ''}" data-pm="${H(id)}" title="${H(tip)}"><span class="dgpt-img" style="${bgOf(m.image)}"></span><span class="dgpt-mi"><b>${H(m.name)}</b><span class="dgpt-hp ${p <= 0.25 ? 'low' : p <= 0.5 ? 'mid' : ''}"><i style="width:${Math.round(p * 100)}%"></i></span><small>${H(sub)}</small></span>${it}</div>`;
  }
  function ptMiniHTML(id) {
    const m = RO().mons[id],
      h = monHp(m);
    return `<span class="dgpt-img${h.dead ? ' ko' : h.c < h.mx ? ' hurt' : ''}" data-pm="${H(id)}" style="${bgOf(m.image)}" title="${H(`${m.name}\n${h.dead ? '빈사' : h.c + '/' + h.mx}`)}"></span>`;
  }
  function ptRowHTML(tid, n) {
    const t = RO().trainers[tid],
      ms = RO().mons || {},
      pids = tPids(t).filter(id => ms[id]),
      w = companyOf(tid),
      me = canWalk(tid);
    const two =
      A().twoAble && A().twoAble(t)
        ? `<button type="button" class="dgpt-two${t.two || A().teamOf(t) ? ' on' : ''}" ${me ? `data-dgtwo="${H(tid)}"` : 'disabled'} title="${H(A().TWO_TITLE)}">${t.two && t.twoSub ? '2체·서브' : H(A().twoLabel(t))}</button>`
        : '';
    const src = A().portraitOf(t.name, t.image);
    const face = `<span class="dgpt-face" style="${bgOf(src)}">${src ? '' : H((t.name || '?').slice(0, 1))}</span>`;
    const pick =
      me && !A().sitsOut(t)
        ? `<button type="button" class="dgpt-add${w.length ? ' has' : ''}" data-walk="${H(tid)}" title="눌러서 동행 포켓몬 고르기 (최대 ${n}체)">${w.length ? `동행 ${w.length}` : '＋ 동행'}</button>`
        : '';
    const big = pids.length > PT_FULL ? w : [...w, ...pids.filter(id => !w.includes(id))];
    const small = pids.filter(id => !big.includes(id));
    return `<div class="dgpt-row${me ? ' mine' : ''}" ${me ? `data-walk="${H(tid)}"` : ''}><div class="dgpt-h">${face}<div class="dgpt-who"><b title="${H(t.name || '')}">${H(t.name || '')}</b>${cardChip(tid, me)}</div><div class="dgpt-tags">${two}${pick}</div></div>${ordHTML(tid)}${big.length ? `<div class="dgpt-walk">${big.map(id => ptMonHTML(id, w.includes(id))).join('')}</div>` : ''}${small.length ? `<div class="dgpt-rest">${small.map(ptMiniHTML).join('')}</div>` : ''}</div>`;
  }
  function ptHTML(d) {
    const ids = party(d);
    if (!ids.length) return gm() ? '<div class="dgpt-empty">일행이 없다 — 던전 탭 「일행 편성」에서 고른다</div>' : '';
    return poolHTML(d) + ids.map(tid => ptRowHTML(tid, WN(d))).join('');
  }
  /* 10-26 망령: 던전에서도 손패 카드 · 4식 6령 남은 횟수.
    횟수는 배틀에 올라가 있으면 배틀 쪽(쓴 만큼 줄어든 것), 아니면 시트 쪽. 0 인 칸은 흐리게. */
  function ordSrc(tid) {
    const B = ST().state.battle || {};
    const bt = (B.trainers || {})[tid];
    return bt && bt.orderCount && B.started && !B.done ? bt : (RO().trainers || {})[tid] || {};
  } /* 10-31: 던전으로 돌아온(done) 배틀은 시트 값 */
  /* 10-31 망령 「2체 3파티가 디폴트」: 2체 기준이면 제작기에서 고른 4식 · 6령(twoPick)만 보여 준다 */
  const twoKeys = (tid, kind, ks) => {
    const t = (RO().trainers || {})[tid] || {};
    if (!t.two || !t.twoPick) return ks;
    const L = (kind === 'order' ? t.twoPick.o : t.twoPick.c) || [];
    return ks.filter(k => L.includes(String(k)));
  };
  const fullOf = (tid, t) => {
    const PP = window.OM_PPOOL;
    if (PP && PP.maxOf) return PP.maxOf(tid, t);
    try {
      return window.OM_ORDERS.fill(t, t.orderBase || 1);
    } catch (e) {
      return {};
    }
  };
  function ordHTML(tid) {
    const OD = window.OM_ORDERS;
    if (!OD) return '';
    const t = ordSrc(tid);
    const cnt = t.orderCount || {};
    /* 10-26 망령: 합계 한 줄 + 남은 목록은 작은 칩으로. 칩을 누르면 발동(−1) · 회복(+1) 창 */
    const one = kind => {
      let ks = [];
      try {
        ks = (kind === 'order' ? OD.orderKeys : OD.commandKeys)(t);
      } catch (e) {}
      ks = twoKeys(tid, kind, ks);
      let n = 0;
      const h = ks
        .map(k => {
          const nm = kind === 'order' ? OD.orderName(t, k) : OD.commandName(t, k);
          if (!nm) return '';
          const v = +cnt[(kind === 'order' ? 'order_' : 'command_') + k] || 0;
          n += v;
          return `<span class="${v ? '' : 'z'}" title="${H(nm)} 남은 ${v}">${H(OD.shortName(t, kind, k))}${String(k).includes('@') ? '<sup>+</sup>' : ''}<b>${v}</b></span>`;
        })
        .join('');
      return { h, n };
    };
    const o = one('order'),
      c = one('command');
    if (!o.h && !c.h) return '';
    return `<div class="dgpt-ord mini" data-ordm="${H(tid)}" title="눌러서 ${OD.kindName(t, 'order')} · ${OD.kindName(t, 'command')} 관리 (발동 · 회복)">${o.h ? `<div><i>${OD.kindName(t, 'order')} <b>${o.n}</b></i>${o.h}</div>` : ''}${c.h ? `<div><i class="c">${OD.kindName(t, 'command')} <b>${c.n}</b></i>${c.h}</div>` : ''}</div>`;
  }
  /* 4식 · 6령 관리창 (10-26 망령): PT 의 4식/6령 줄을 누르면 그 트레이너의 전체 목록 — 줄마다 발동(−1) · 회복(+1), 위에 전부 가득.
    배틀에 올라가 있으면 배틀 쪽 횟수, 아니면 시트 쪽. 발동은 횟수만 줄이고 로그 — 효과는 손으로 */
  function ordMgr(tid) {
    const OD = window.OM_ORDERS;
    if (!OD || !(gm() || canWalk(tid))) return;
    const md = openWin('dgw-wide', '<div id="dgOe" class="dgw"></div>');
    const fx = window.OM_FX;
    const effOf = nm => (fx && fx.rm && (fx.rm(nm) || {}).text) || '';
    const src = () => {
      const B = ST().state.battle || {};
      const bt = (B.trainers || {})[tid];
      return bt && bt.orderCount && B.started && !B.done
        ? { t: bt, P: ['battle', 'trainers', tid, 'orderCount'] }
        : { t: (RO().trainers || {})[tid] || {}, P: ['roster', 'trainers', tid, 'orderCount'] };
    };
    const full = t => fullOf(tid, t);
    const rows = (t, kind) => {
      let ks = [];
      try {
        ks = (kind === 'order' ? OD.orderKeys : OD.commandKeys)(t);
      } catch (e) {}
      ks = twoKeys(tid, kind, ks);
      const F = full(t),
        cnt = t.orderCount || {};
      return ks
        .map(k => {
          const nm = kind === 'order' ? OD.orderName(t, k) : OD.commandName(t, k);
          if (!nm) return null;
          const key = (kind === 'order' ? 'order_' : 'command_') + k;
          return { key, nm, v: +cnt[key] || 0, mx: +F[key] || 0 };
        })
        .filter(Boolean);
    };
    const rowHTML = x => {
      const eff = effOf(x.nm);
      const pips = Array.from({ length: Math.max(x.mx, x.v) }, (_, i) => `<i class="${i < x.v ? 'on' : ''}"></i>`).join('');
      return `<div class="dgoe-row${x.v ? '' : ' z'}"><div class="dgoe-t"><b>『${H(x.nm)}』</b><span class="dgoe-pip">${pips}</span><em>${x.v} / ${x.mx}</em></div>${eff ? `<p title="${H(eff)}">${H(eff)}</p>` : ''}<div class="dgoe-b"><button type="button" class="dgw-b sm go" data-oe="use" data-key="${H(x.key)}" ${x.v > 0 ? '' : 'disabled'}>발동</button><button type="button" class="dgw-b sm" data-oe="add" data-key="${H(x.key)}" ${x.v >= x.mx ? 'disabled' : ''}>회복 +1</button></div></div>`;
    };
    const draw = () => {
      const { t, P } = src();
      const names = [OD.kindName(t, 'order'), OD.kindName(t, 'command')];
      const sec = (kind, lab) => {
        const L = rows(t, kind);
        if (!L.length) return '';
        const sv = L.reduce((a, x) => a + x.v, 0),
          sm = L.reduce((a, x) => a + x.mx, 0);
        return `<section class="dgw-sec dgoe-${kind}"><div class="dgw-h"><b>${lab}</b><span class="dgoe-n">${sv}<small> / ${sm}</small></span><button type="button" class="dgw-b sm" data-oe="all" data-k="${kind}" ${sv < sm ? '' : 'disabled'}>전부 채우기</button></div>${L.map(rowHTML).join('')}</section>`;
      };
      md.querySelector('#dgOe').innerHTML =
        `${winHead(`${t.name || ''} · ${P[0] === 'roster' ? '탐사 중' : '배틀 중'}`, names.join(' · '))}<div class="dgoe">${sec('order', names[0])}${sec('command', names[1])}</div><p class="dgw-note">발동은 횟수만 줄이고 채팅에 남긴다. 효과는 직접 적용한다.</p>`;
    };
    draw();
    md.addEventListener('click', async e => {
      const b = e.target.closest('[data-oe]');
      if (!b || b.disabled) return;
      const { t, P } = src();
      const cnt = Object.assign({}, t.orderCount || {});
      const F = full(t);
      let line = '',
        tag = OD.kindName(t, b.dataset.k || 'order');
      if (b.dataset.oe === 'all') {
        const pre = b.dataset.k === 'order' ? 'order_' : 'command_';
        for (const x in F) if (x.startsWith(pre)) cnt[x] = F[x];
        line = '전부 가득';
      } else {
        const key = b.dataset.key,
          v = +cnt[key] || 0,
          mx = +F[key] || 0;
        const kind = key.startsWith('order_') ? 'order' : 'command',
          k = key.replace(/^(order|command)_/, '');
        const nm = (kind === 'order' ? OD.orderName(t, k) : OD.commandName(t, k)) || k;
        if (b.dataset.oe === 'use') {
          cnt[key] = Math.max(0, v - 1);
          line = `『${nm}』 발동 · 남은 ${cnt[key]}`;
        } else {
          /* 최대치가 0 인 칸(아직 못 쓰는 명령)은 회복해도 0 */ cnt[key] = Math.min(mx, v + 1);
          line = `『${nm}』 회복 +1 · 남은 ${cnt[key]}`;
        }
        tag = OD.kindName(t, kind);
      }
      await A().set(P, cnt);
      A().sysLog(`【${tag}】 ${t.name || ''} ${line}${P[0] === 'roster' ? ' (탐사 중)' : ''}`, 'battle');
      draw();
    });
  }
  function cardChip(tid, me) {
    const R3 = window.OM_SK3R;
    if (R3 && R3.usesSlots(tid)) {
      const n = R3.heldOf(tid);
      const tip = `은열쇠 카드 (체크 · 던전 · 배틀 · 예비)\n${n == null ? '아직 채우지 않았다 — 은열쇠 카드 창에서 「시트대로 채우기」' : `들고 있는 것 ${n} / 4장`}`;
      const body = `🗝<b>${n == null ? '-' : n}</b>`;
      return me
        ? `<button type="button" class="dgpt-card-b${n ? '' : ' none'}" data-dgcard="${H(tid)}" title="${H(tip)}">${body}</button>`
        : `<span class="dgpt-card-b ro${n ? '' : ' none'}" title="${H(tip)}">${body}</span>`;
    }
    const D = window.OM_DECK_UI;
    if (!D || !D.handCount) return '';
    const n = D.handCount(tid);
    return me
      ? `<button type="button" class="dgpt-card-b${n ? '' : ' none'}" data-dgcard="${H(tid)}" title="손패에서 카드를 쓴다 (던전 · 배틀 밖)">🃏<b>${n}</b></button>`
      : n
        ? `<span class="dgpt-card-b ro" title="손패 ${n}장">🃏<b>${n}</b></span>`
        : '';
  }
  /* 카드 쓰기: 구문이 있는 카드는 동행 포켓몬 중 하나를 기준으로 (배틀 밖이라 구문은 효과 글로만 남는다) */
  function useCard(tid) {
    const R3 = window.OM_SK3R;
    if (R3 && R3.usesSlots(tid)) return R3.openOne(tid);
    const D = window.OM_DECK_UI;
    if (!D) return;
    D.battleHand(tid, { where: 'dungeon' });
  }
  /* 방에 둔 야생: r.e = 시트 트레이너 id */
  const encOf = r => {
    if (!r || !r.e) return null;
    const t = (RO().trainers || {})[r.e];
    if (!t) return { t: null, ms: [] };
    const ms = RO().mons || {};
    return { t, ms: (t.pids || []).map(id => ms[id]).filter(Boolean) };
  };
  const encLive = (r, isGm) => !!(r && r.e && !r.c && (isGm || (r.s && !r.eh)));
  /* 10-26 망령 「야생이 아닐 땐 스킬 체크나 단서(그림 · 설명)를 넣고, 휴식처는 우리 휴식 룰과」:
    r.sk = 스킬 체크(예시 모양 {label,stat,mode,target,npc,step,twice,pm,pen,name}) → OM_SKILL_UI.present(일행)
    r.cl = 단서 {t 제목, d 설명, img 그림} · r.cs = 공개함 · dg.clue = {did,rid,at} 지금 모두에게 띄운 단서
    세이프룸: r.rk = 휴식 단계(long · mid · breath, 기본 mid · 옛 short = mid) · r.rmany = 여러 번 · r.ru = 이미 쉼 → OM_SKILL_UI.applyRest(단계, 일행) */
  const SKU = () => window.OM_SKILL_UI;
  const RKO = [
    ['long', '긴 휴식', '대대적'],
    ['mid', '중간 휴식', '반쯤'],
    ['breath', '숨돌리기', '가벼움']
  ]; /* 10-28 중간 휴식 · 11-12 03:31 망령 「짧은 휴식 없앰」 (옛 short 방은 중간 휴식) */
  const rkOf = r => RKO.find(x => x[0] === ((r && r.rk) === 'short' ? 'mid' : r && r.rk)) || RKO[1];
  const skSum = sk => {
    try {
      return SKU() && SKU().sumOf
        ? SKU()
            .sumOf(sk)
            .replace(/<[^>]+>/g, '')
        : sk.stat + ' · 목표 ' + sk.target;
    } catch (e) {
      return '';
    }
  };
  const isSafe = r => !!r && r.t === 'safe';

  /* ---------- 쓰기 (GM 만) — {'list/<id>/at': v} 꼴을 경로 배열로 바꿔 한꺼번에 ---------- */
  async function upd(o) {
    if (!gm()) {
      A().toast('던전은 GM 만 바꿀 수 있어');
      return false;
    }
    const ops = Object.entries(o).map(([k, v]) => [['dg', ...k.split('/')], v === undefined ? null : v]);
    try {
      const ok = await A().setMany(ops);
      return ok !== false;
    } catch (e) {
      A().toast('던전 저장 실패: ' + e.message);
      return false;
    }
  }
  const P0 = id => 'list/' + id + '/';
  const notice = t => {
    try {
      A().sysLog(t);
    } catch (e) {}
  };
  const whoosh = () => {
    try {
      if (window.OM_CUTIN && window.OM_CUTIN.synth) window.OM_CUTIN.synth('slam');
    } catch (e) {}
  };

  /* ---------- 아이소메트릭 지도 (VELVET 그대로) ---------- */
  const K = 0.866,
    RW = 54;
  const P = (u, v, z = 0) => [(u - v) * K, (u + v) * 0.5 - z];
  const pts = a => a.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const hOf = r => ty(r.t).h * 1.5;
  function prism(u, v, h) {
    const q = [
        [u - RW, v - RW],
        [u + RW, v - RW],
        [u + RW, v + RW],
        [u - RW, v + RW]
      ],
      f = (p, z) => P(p[0], p[1], z);
    return {
      top: q.map(p => f(p, h)),
      inset: [
        [u - RW + 9, v - RW + 9],
        [u + RW - 9, v - RW + 9],
        [u + RW - 9, v + RW - 9],
        [u - RW + 9, v + RW - 9]
      ].map(p => f(p, h)),
      left: [f(q[3], 0), f(q[2], 0), f(q[2], h), f(q[3], h)],
      right: [f(q[2], 0), f(q[1], 0), f(q[1], h), f(q[2], h)],
      base: q.map(p => f(p, 0)),
      c: f([u, v], h),
      f0: f([u, v], 0)
    };
  }
  function strip(a, b, w, z) {
    const du = b[0] - a[0],
      dv = b[1] - a[1],
      L = Math.hypot(du, dv) || 1,
      nu = (-dv / L) * w,
      nv = (du / L) * w;
    return [P(a[0] + nu, a[1] + nv, z), P(b[0] + nu, b[1] + nv, z), P(b[0] - nu, b[1] - nv, z), P(a[0] - nu, a[1] - nv, z)];
  }
  /* 12-23 망령 「던전 진행 ui」: 지도의 방 이름이 서로 덮여 못 읽던 것 — 「(안개)」 머리말을 떼고(흐린 글씨가 곧 안개) 긴 이름은 두 줄로 */
  const LABEL_LINE = 7;
  function labelSVG(name, x, y, fog) {
    const n = String(name || '');
    let L = [n];
    if (n.length > LABEL_LINE) {
      const mid = Math.ceil(n.length / 2);
      const sp = [...n].map((c, i) => (c === ' ' ? i : -1)).filter(i => i > 0);
      const cut = sp.length ? sp.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a)) : mid;
      L = [n.slice(0, cut).trim(), n.slice(cut).trim()];
    }
    return `<text class="nm${fog ? ' fogged' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}">${L.map((t, i) => `<tspan x="${x.toFixed(1)}" dy="${i ? '1.15em' : 0}">${H(t)}</tspan>`).join('')}</text>`;
  }
  /* 01-02 망령 「미니맵 길이 더 선명하게 · 안개 컬러랑 거의 같아서」: 푸른 안개와 갈리게 따뜻한 밝은 색 + 어두운 테두리 */
  const ROAD = { fill: '#f0cf7a', line: '#1a1208' };
  function mapBuild(d, isGm) {
    const rs = R(d),
      at = d.at,
      vis = id => isGm || (rs[id] && rs[id].s) || id === at,
      ids = Object.keys(rs).filter(vis),
      xs = [],
      ys = [],
      add = p => {
        xs.push(p[0]);
        ys.push(p[1]);
      };
    const uv = id => [+rs[id].x || 0, +rs[id].y || 0];
    let defs = '',
      floor = '',
      cor = '',
      body = '',
      lab = '',
      party = '';
    const used = new Set(),
      holes = [],
      asks = [];
    links(d).forEach(([a, b], i) => {
      const va = vis(a),
        vb = vis(b);
      if (!va && !vb) return;
      let A1 = uv(a),
        B1 = uv(b),
        stub = false;
      if (!va || !vb) {
        if (!va) [A1, B1] = [B1, A1];
        B1 = [A1[0] + (B1[0] - A1[0]) * 0.8, A1[1] + (B1[1] - A1[1]) * 0.8];
        stub = true;
        asks.push(P(B1[0], B1[1], 10));
      }
      const sh = strip([A1[0] + 6, A1[1] + 6], [B1[0] + 6, B1[1] + 6], 15, 0),
        tp = strip(A1, B1, 14, 4);
      sh.concat(tp).forEach(add);
      let fill = ROAD.fill;
      if (stub) {
        const p1 = P(A1[0], A1[1]),
          p2 = P(B1[0], B1[1]);
        defs += `<linearGradient id="dgS${i}" gradientUnits="userSpaceOnUse" x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}"><stop offset="0" stop-color="${ROAD.fill}"/><stop offset=".55" stop-color="${ROAD.fill}"/><stop offset="1" stop-color="${ROAD.fill}" stop-opacity="0"/></linearGradient>`;
        fill = `url(#dgS${i})`;
      }
      cor += `<polygon points="${pts(sh)}" fill="#000" opacity=".45"/><polygon points="${pts(tp)}" fill="${fill}" stroke="${stub ? 'none' : ROAD.line}" stroke-width="3"/>`;
    });
    ids
      .sort((a, b) => uv(a)[0] + uv(a)[1] - (uv(b)[0] + uv(b)[1]))
      .forEach(id => {
        const r = rs[id],
          t = ty(r.t),
          [u, v] = uv(id),
          h = hOf(r),
          pr = prism(u, v, h),
          here = id === at,
          fog = isGm && !r.s && !here;
        const tk = r.t in TY ? r.t : 'room';
        used.add(tk);
        [...pr.base, ...pr.top].forEach(add);
        holes.push([pr.f0[0], pr.f0[1] - h / 2, here ? 150 : 120]);
        const sh = prism(u + 10, v + 8, 0).base;
        lab += labelSVG(r.n || t.k, pr.c[0], pr.f0[1] + RW * 0.9, fog);
        body += `${here ? `<ellipse class="dg-pulse" cx="${pr.f0[0].toFixed(1)}" cy="${pr.f0[1].toFixed(1)}" rx="${RW * 1.9}" ry="${RW * 1.1}"/>` : ''}<g class="dg-node${id === DG.sel ? ' sel' : ''}${fog ? ' fogged' : ''}" data-a="pick" data-v="${H(id)}"><polygon points="${pts(sh)}" fill="#000" opacity=".4"/><polygon points="${pts(pr.left)}" fill="${shade(t.c, -0.48)}"/><polygon points="${pts(pr.right)}" fill="${shade(t.c, -0.68)}"/><polygon class="tp" points="${pts(pr.top)}" fill="url(#dgT_${tk})"/><polygon points="${pts(pr.inset)}" fill="none" stroke="rgba(255,255,255,.38)" stroke-width="1.2"/>${r.c ? `<polygon points="${pts(pr.top)}" fill="#000" opacity=".38"/>` : ''}<text class="ic" x="${pr.c[0].toFixed(1)}" y="${pr.c[1].toFixed(1)}">${r.c ? '✓' : t.ic}</text></g>`;
        if (encLive(r, isGm))
          body += `<text class="dg-enc${r.eh ? ' hid' : ''}" x="${pr.c[0].toFixed(1)}" y="${(pr.c[1] - RW * 0.62).toFixed(1)}">!</text>`;
        if (here)
          party = `<g class="dg-party" transform="translate(${pr.c[0].toFixed(1)} ${(pr.c[1] - 34).toFixed(1)})"><g class="bob"><ellipse cx="0" cy="30" rx="12" ry="5" fill="#000" opacity=".35"/><polygon points="0,-24 12,-2 0,20 -12,-2" fill="var(--dg-acc)" stroke="#fff" stroke-width="2"/><polygon points="0,-24 12,-2 0,0" fill="#fff" opacity=".45"/></g></g>`;
      });
    used.forEach(k => {
      const c = TY[k].c;
      defs += `<linearGradient id="dgT_${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(c, 0.35)}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
    });
    if (!xs.length) {
      xs.push(-300, 300);
      ys.push(-150, 250);
    }
    let x0 = Math.min(...xs) - 70,
      x1 = Math.max(...xs) + 70,
      y0 = Math.min(...ys) - 80,
      y1 = Math.max(...ys) + 60;
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2,
      w = Math.max(x1 - x0, 620, (y1 - y0) * 1.6),
      hh = Math.max(y1 - y0, w / 1.6);
    x0 = cx - w / 2;
    y0 = cy - hh / 2;
    const grid = [];
    for (let k = -2000; k <= 3000; k += 100) {
      grid.push(`M${pts([P(k, -2000)])}L${pts([P(k, 3000)])}M${pts([P(-2000, k)])}L${pts([P(3000, k)])}`);
    }
    floor = `<path d="${grid.join('')}" stroke="rgba(120,150,220,.09)" stroke-width="1.5" fill="none"/>`;
    return {
      vb: `${x0.toFixed(0)} ${y0.toFixed(0)} ${w.toFixed(0)} ${hh.toFixed(0)}`,
      box: [x0, y0, w, hh],
      svg: `<defs>${defs}</defs>${floor}${cor}${body}${party}`,
      lab,
      holes,
      asks: isGm ? [] : asks
    };
  }
  function fogBuild(box, holes, seed, isGm, asks, lab) {
    asks = asks || [];
    const [x, y, w, h] = box,
      r = rng(seed),
      cl = [];
    for (let i = 0; i < 26; i++) {
      const cr = w * (0.08 + r() * 0.14);
      cl.push(
        `<circle cx="${(x + r() * w).toFixed(0)}" cy="${(y + r() * h).toFixed(0)}" r="${cr.toFixed(0)}" fill="url(#dgCl)" opacity="${(0.25 + r() * 0.4).toFixed(2)}"/>`
      );
    }
    return `<defs><radialGradient id="dgHo"><stop offset="0" stop-color="#000"/><stop offset=".5" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient><radialGradient id="dgCl"><stop offset="0" stop-color="#9aa8c8"/><stop offset="1" stop-color="#9aa8c8" stop-opacity="0"/></radialGradient><mask id="dgFm" maskUnits="userSpaceOnUse" x="${x - 50}" y="${y - 50}" width="${w + 100}" height="${h + 100}"><rect x="${x - 50}" y="${y - 50}" width="${w + 100}" height="${h + 100}" fill="#fff"/>${holes.map(([hx, hy, hr]) => `<circle cx="${hx.toFixed(0)}" cy="${hy.toFixed(0)}" r="${hr}" fill="url(#dgHo)"/>`).join('')}</mask></defs><g mask="url(#dgFm)" opacity="${isGm ? 0.32 : 1}"><rect x="${x - 50}" y="${y - 50}" width="${w + 100}" height="${h + 100}" fill="#06080f" opacity=".9"/>${cl.join('')}</g>${asks.map(([ax, ay]) => `<text class="dg-ask" x="${ax.toFixed(0)}" y="${ay.toFixed(0)}">?</text>`).join('')}<g class="dg-labels">${lab}</g>`;
  }

  /* ---------- 화면 ----------
   10-26 망령: 던전 칸이 아래 여백만 남기고 미니맵이 배경을 가렸다 + 던전 안에서도 화자 바꾸기 · 스탠딩 대사가 돼야 한다
   → 탐색 중에는 RP 무대가 곧 던전이다: 방 화면을 무대 배경으로 깔고(스탠딩 · 대사 · 입력은 RP 그대로), 왼쪽 위에 장소 · 경계도, 오른쪽에 작은 지도(접기 가능).
   → 「던전」 탭은 큰 지도 + 방 미리보기 + GM 조작 칸 (지도가 화면 높이를 꽉 채운다). */
  const mapMode = () => {
    try {
      return localStorage.getItem('om_dg_rpmap') || '';
    } catch (e) {
      return '';
    }
  };
  const isNarrow = () => {
    try {
      return matchMedia('(max-width:760px)').matches;
    } catch (e) {
      return false;
    }
  };
  function shell() {
    return `<div class="dg" id="dgRoot"><div class="dg-layout">
  <div class="dg-main"><div class="dg-map3d dg-bigmap" id="dgMap"><div class="dg-tilt"><svg id="dgIso" preserveAspectRatio="xMidYMid meet"></svg><svg class="dg-fog" id="dgFog" preserveAspectRatio="xMidYMid meet"></svg></div><div class="dg-haze"></div><div class="dg-hud" id="dgHud"></div><div class="dg-map-cap" id="dgCap"></div></div><div class="dg-legend" id="dgLegend"></div></div>
  <div class="dg-sidewrap"><div class="dg-roomprev" id="dgStage"><div class="dg-planes"></div><div class="dg-rpcap" id="dgRpCap"></div><button type="button" class="btn sm pri dg-torp" data-a="torp" title="방 화면을 배경으로 스탠딩 · 대사">🎭 RP 무대로</button></div><div class="dg-side" id="dgSide"></div></div></div></div>`;
  }
  function frameHTML(d) {
    const r = R(d)[d.at],
      t = ty(r && r.t),
      src = r && r.b ? String(r.b) : '';
    if (src) return [`img:${d.at}|${src}`, `<img src="${H(src)}" alt="${H((r && r.n) || t.k)}" decoding="async">`];
    return [
      `fb:${d.at}|${r && r.t}`,
      `<div class="dg-fb-room"><i class="dg-fb-ceil"></i><i class="dg-fb-wall l"></i><i class="dg-fb-wall r"></i><i class="dg-fb-back"></i><i class="dg-fb-floor"></i></div><b class="dg-fb-ic">${t.ic}</b><span class="dg-fb-en">${t.en}</span>`
    ];
  }
  /* 던전이 꺼져 있을 때 (GM 만 보는 화면): 준비한 던전 목록 · 진입 · 관리 */
  /* 12-01 망령 「여기서 각 던전 클릭하면 상세를 볼 수 있게 해줘야지」: 목록의 던전 칸을 누르면 상세 창 — 지도 한 장 + 방 목록.
    GM 은 전부(메모 · 조우 · 스킬 체크 · 단서 · 보상), 그 밖의 사람은 이미 공개된 방의 이름 · 종류만 (안개 속 방은 수만 센다) */
  function detailMapSVG(d, rooms) {
    const rs = R(d);
    const shown = new Set(rooms.map(([id]) => id));
    const lines = links(d)
      .filter(([a, b]) => shown.has(a) && shown.has(b))
      .map(([a, b]) => `<line x1="${+rs[a].x || 0}" y1="${+rs[a].y || 0}" x2="${+rs[b].x || 0}" y2="${+rs[b].y || 0}"/>`)
      .join('');
    const nodes = rooms
      .map(([id, r]) => {
        const t = ty(r.t);
        return `<g transform="translate(${+r.x || 0} ${+r.y || 0})"><circle r="26" fill="${t.c}"${id === d.st ? ' class="st"' : ''}/><text class="ic">${t.ic}</text><text class="nm" y="46">${H(String(r.n || '').slice(0, 10))}</text></g>`;
      })
      .join('');
    /* 방이 모인 자리만 잘라 크게 (아래쪽 방 이름이 잘리지 않게) */
    const at = k => rooms.map(([, r]) => +r[k] || 0);
    const [x0, x1, y0, y1] = [Math.min(...at('x')) - 90, Math.max(...at('x')) + 90, Math.min(...at('y')) - 50, Math.max(...at('y')) + 76];
    return `<svg class="dg-dt-map" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}">${lines}${nodes}</svg>`;
  }
  function detailMarks(r) {
    const out = [];
    if (r.e || r.w || r.mk)
      out.push(`조우${r.e ? ' · ' + H(((RO().trainers || {})[r.e] || {}).name || '') : ''}${r.eh ? ' (숨김)' : ''}${r.c ? ' — 끝남' : ''}`);
    if (r.sk) out.push(`스킬 체크 · ${H(r.sk.label || r.sk.name || r.sk.stat || '')} 목표 ${+r.sk.target || '?'}`);
    if (r.cl) out.push(`단서 · ${H(r.cl.t || '')}`);
    if (r.rw) out.push(`보상 · ${H(r.rw.memo || r.rw.flag || '')}`);
    if (r.rk) out.push('휴식');
    return out;
  }
  function detailRowHTML(id, r, d, isGm) {
    const t = ty(r.t);
    const marks = isGm ? detailMarks(r) : [];
    return `<div class="dg-dt-row${isGm && !r.s ? ' fog' : ''}"><span class="dg-dt-ic" style="background:${t.c}">${t.ic}</span><div class="dg-dt-body"><b>${H(r.n || '')}</b> <small>${t.k}${id === d.st ? ' · 시작' : ''}${isGm && !r.s ? ' · 안개' : ''}</small>${marks.map(x => `<span class="dg-chip">${x}</span>`).join('')}${isGm && r.m ? `<p>${H(r.m)}</p>` : ''}</div></div>`;
  }
  /* 12-05 망령 「던전 칸에서 미궁(고유)랑 필드 효과 못 보는 거 불편해」: 던전 전체에 걸리는 『미궁 포텐셜』(야생 쪽 고유) · 필드 효과 — GM 만 (상세 창 · 던전 안 옆 칸) */
  /* 01-02 망령 「필드 효과와 야생 고유는 공개 어떻게 함?」: 둘을 따로 공개한다 — d.mqs · d.fes = 공개함. 공개 전에는 플레이어 화면 어디에도 안 나온다 */
  const ALL_KIND = { mqs: '미궁 포텐셜', fes: '필드 효과' };
  const mqOf = d => ((d && d.mq) || []).filter(q => q && q.name);
  const feTitle = fe => `《${FE_K[fe.type || 0]}/${fe.name}》`;
  const allHas = d => ({ mqs: mqOf(d).length > 0, fes: !!(d && feNorm(d.fe)) });
  /* 이 화면의 사람이 볼 수 있는 것: GM 은 전부, 플레이어는 공개한 것만 */
  function allSeen(d) {
    const has = allHas(d);
    return Object.keys(ALL_KIND).filter(k => has[k] && (gm() || d[k]));
  }
  const openBtn = (d, k) =>
    gm()
      ? `<button type="button" class="dgw-b sm${d[k] ? '' : ' go'}" data-dgopen="${k}" data-did="${H(d.id)}" title="${d[k] ? '플레이어 화면에서 다시 숨긴다' : `${ALL_KIND[k]}의 이름과 효과를 플레이어에게 보이고 채팅에도 알린다`}">${d[k] ? '숨기기' : '공개하기'}</button>`
      : '';
  function allHTML(d) {
    const seen = allSeen(d);
    if (!seen.length) return '';
    const box = (k, kind, L) =>
      `<section class="dg-all-box${d[k] ? ' on' : ''}"><div class="dg-all-h"><b>${kind}</b>${gm() ? `<em>${d[k] ? '공개함' : '플레이어에게 안 보임'}</em>` : ''}${openBtn(d, k)}</div>${L.map(([n, sub, eff]) => `<div class="dg-all-it"><b>${H(n)}</b>${sub ? `<small>${H(sub)}</small>` : ''}<p>${H(String(eff || '').trim())}</p></div>`).join('')}</section>`;
    const mqH = seen.includes('mqs')
      ? box(
          'mqs',
          '미궁 포텐셜',
          mqOf(d).map(q => [`『${q.name}』`, '야생 쪽 고유', q.eff])
        )
      : '';
    const fe = seen.includes('fes') && feNorm(d.fe);
    const feH = fe
      ? box('fes', '필드 효과', [
          [feTitle(fe), `${fe.count > 0 ? fe.count + '턴' : '무한'}${fe.loc ? ' · ' + fe.loc : ''} · 조우 배틀이 시작되면 야생 쪽이 편다`, fe.eff]
        ])
      : '';
    return `<div class="dg-all" data-dgall="${H(d.id)}">${mqH}${feH}</div>`;
  }
  const allById = id => Object.assign({}, all()[id], { id });
  async function allOpen(did, k) {
    const d = allById(did);
    const on = !d[k];
    if (!gm() || !(await upd({ [P0(did) + k]: on ? 1 : null }))) return;
    if (!on) return A().toast(`플레이어에게 숨겼다 — ${ALL_KIND[k]}`);
    const L = k === 'mqs' ? mqOf(d).map(q => `『${q.name}』 ${q.eff || ''}`) : [`${feTitle(feNorm(d.fe))} ${feNorm(d.fe).eff || ''}`];
    notice(`[${d.n || '던전'}] 👁 ${ALL_KIND[k]} 공개\n${L.join('\n')}`);
  }
  function openAll(d) {
    openWin('dgw-mid', `<div class="dgw">${winHead(d.n || '던전', '던전 효과')}${allHTML(d)}</div>`);
  }
  /* 공개 단추는 던전 탭 · 상세 창 · 무대의 「던전 효과」 창에 같이 나온다 */
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-dgopen]');
    if (!b) return;
    const did = b.dataset.did;
    await allOpen(did, b.dataset.dgopen);
    document.querySelectorAll('.modalbg [data-dgall]').forEach(x => (x.outerHTML = allHTML(allById(did))));
  });
  function openDetail(id) {
    const d = all()[id];
    if (!d) return;
    const isGm = gm();
    const every = Object.entries(R(d));
    const rooms = isGm ? every : every.filter(([, r]) => r.s);
    const hidden = every.length - rooms.length;
    const chips = [
      d.o ? '주인 · ' + H(d.o) : '',
      d.a ? H(d.a) : '',
      d.d ? '기한 · ' + H(d.d) : '',
      `방 ${every.length}개`,
      alOn(d) ? '경계도 있음' : '경계도 없음'
    ]
      .filter(Boolean)
      .map(x => `<span class="dg-chip">${x}</span>`)
      .join('');
    openWin(
      'dgw-wide',
      `<div class="dgw dg dg-dt">${winHead('던전 상세', H(d.n || '이름 없는 던전'))}<div>${chips}</div>${allHTML(allById(id))}${rooms.length ? detailMapSVG(d, rooms) : ''}<div class="dg-dt-list">${rooms.map(([rid, r]) => detailRowHTML(rid, r, d, isGm)).join('') || '<p class="small dim">아직 공개된 방이 없다.</p>'}</div>${hidden ? `<p class="dgw-note">안개 속 방 ${hidden}개. 들어가거나 GM 이 공개하면 보인다.</p>` : ''}</div>`
    );
  }
  function idleHTML() {
    const ds = Object.entries(all());
    return `<div class="dg dg-idle"><div class="dg-idle-head"><div><small>DUNGEON</small><h2>던전</h2><p>방을 이어 붙인 지도 위를 일행이 한 칸씩 나아간다. 안개 속 방은 GM 이 공개하거나 일행이 들어가야 보인다. 진입하면 모두의 RP 무대가 던전 방 화면으로 바뀌고(스탠딩 · 대사는 그대로), 이 탭에서 큰 지도와 GM 조작을 한다. 지도 핀에 던전을 걸어 두면 핀에서 바로 진입할 수 있다.</p></div><div class="dg-acts"><button class="btn sm pri" data-a="manage">🛠 던전 관리</button></div></div>
   ${
     ds.length
       ? `<div class="dg-idle-list">${ds
           .map(([id, d]) => {
             const o = startOptions(d);
             const n = Object.keys(R(d)).length;
             return `<div class="dg-card dg-card-open" data-a="detail" data-v="${H(id)}" title="누르면 상세"><h4>${H(d.n || '이름 없는 던전')} <small>방 ${n}개</small></h4>${d.o ? `<span class="dg-chip">주인 · ${H(d.o)}</span>` : ''}${d.a ? `<span class="dg-chip">${H(d.a)}</span>` : ''}${d.d ? `<span class="dg-chip on">기한 · ${H(d.d)}</span>` : ''}${mapLoc(id)}<div class="dg-acts">${o.map(([r, l]) => `<button class="btn sm pri" data-a="enter" data-v="${H(id)}" data-s="${H(r)}">⚔ ${H(l)}</button>`).join('') || '<span class="small dim">방이 없다 — 던전 관리에서 만든다</span>'}</div></div>`;
           })
           .join('')}</div>`
       : `<div class="dg-card"><p>아직 던전이 없다. <b>던전 관리</b>에서 새로 만들거나 <b>샘플 던전</b>으로 시작해 봐.</p></div>`
   }</div>`;
  }
  function render(el) {
    if (!el) return;
    const d = cur();
    if (!d) {
      DG.frame = '';
      DG.mapSig = '';
      if (!gm()) {
        el.innerHTML = '<div class="empty">지금은 던전에 들어가 있지 않다.</div>';
        return;
      }
      const h = idleHTML();
      if (el._dgIdle !== h || !$('.dg-idle', el)) {
        el.innerHTML = h;
        el._dgIdle = h;
      }
      el._dgRoot = null;
      bindRoot(el);
      return;
    }
    el._dgIdle = null;
    if (!$('#dgRoot', el)) {
      el.innerHTML = shell();
      DG.frame = '';
      DG.mapSig = '';
    }
    bindRoot(el);
    paint(el, d);
  }
  /* 방 화면 바꾸기 (던전 탭 미리보기 · RP 무대 배경 공용). hold = {frame:키} */
  function paintFrame(planes, d, hold) {
    const room = R(d)[d.at],
      t = ty(room && room.t);
    const [key, inner] = room
      ? frameHTML(d)
      : ['none', '<div class="dg-empty"><strong>DUNGEON</strong><small>GM 이 던전 관리에서 방을 만들면 여기에 보인다.</small></div>'];
    if (!planes || hold.frame === key) return;
    const old = planes.lastElementChild,
      next = document.createElement('div');
    next.className = 'dg-frame' + (key.startsWith('fb:') ? ' dg-fb' : '');
    next.style.setProperty('--c', t.c);
    next.innerHTML = inner;
    const anim = !!old && !matchMedia('(prefers-reduced-motion:reduce)').matches;
    planes.replaceChildren();
    if (anim) {
      old.className = old.className.replace(/\b(in|out)\b/g, '') + ' out';
      planes.append(old);
      setTimeout(() => old.remove(), 620);
    }
    if (anim) next.classList.add('in');
    planes.append(next);
    hold.frame = key;
  }
  function hudHTML(d, lockBig) {
    const room = R(d)[d.at],
      t = ty(room && room.t),
      al = clamp(+d.al || 0, 0, 100),
      rule = alRule(d),
      lv = AR.lvOf(rule, al);
    return `${room ? `<div class="dg-loc"><span>${H(t.en)}</span><b>${H(room.n || t.k)}</b></div><div class="dg-type" style="--c:${t.c}">${t.ic} ${H(t.k)} · ${H(d.n || '이름 없는 던전')}</div>` : ''}${alOn(d) ? `<div class="dg-meter lv${lv}" style="--p:${al / 100}" role="button" tabindex="0" data-rpdg="act" data-a="alwin" ${say('경계도', gm() ? '눌러서 경계도를 올리고 내리거나 규칙을 본다.' : '눌러서 단계마다 달라지는 것과 규칙을 본다.')}><small>SECURITY</small><b>${al}<em>%</em></b><i></i><span>${H(rule.lv[lv].name)} · ${rule.lv[lv].en}</span></div>${lv === 3 && lockBig ? '<div class="dg-lock"><strong>LOCKDOWN</strong><span>강제 퇴출</span></div>' : ''}` : ''}`;
  }
  /* RP 무대 왼쪽 위: 장소 · 경계도 + 야생 기척 + PT 현황 (접기) */
  const ptMin = () => {
    try {
      const v = localStorage.getItem('om_dg_pt');
      return v ? v === 'min' : isNarrow();
    } catch (e) {
      return false;
    }
  };
  /* 커서를 올리면 뜨는 설명 (js/tip.js OM_TIP — data-th 가 제목) */
  const say = (name, text) => `data-th="${H(name)}" title="${H(text)}"`;
  /* → {top: 장소 · 경계도 · 기척 · 방 이벤트(01-02 망령 「체크랑 경계도랑 왜 띄워놨어」), cmd: 이어진 길 · GM 줄} */
  function rpHudHTML(d) {
    const r = R(d)[d.at],
      isGm = gm();
    const e = encLive(r, isGm) ? encOf(r) : null;
    const foes = e && e.t ? e.ms.map(m => m.name).join(' · ') || e.t.name : '';
    const enc = e
      ? `<div class="dgrp-enc${r.eh ? ' hid' : ''}"><b>⚠ 야생 포켓몬의 기척</b>${isGm ? `<small>${H(foes || '(시트에 없는 무리)')}${r.eh ? ' · 플레이어에게 숨김' : ''}</small>${isNarrow() ? '<button type="button" data-rpdg="enc">⚔ 배틀</button>' : ''}` : ''}</div>`
      : '';
    const ev = [];
    if (r && r.cl && (r.cs || isGm))
      ev.push(
        `<button type="button" data-rpdg="clue" class="${r.cs ? '' : 'gmo'}" ${say(r.cs ? '단서 보기' : '단서 공개', r.cs ? '공개한 단서 카드를 다시 띄운다.' : '이 방의 단서 카드를 모두의 화면에 띄운다. 누르기 전에는 GM 만 안다.')}>🔍 ${r.cs ? '단서 보기' : '단서 공개'}${r.cl.t ? ' · ' + H(r.cl.t) : ''}</button>`
      );
    if (r && r.sk && isGm)
      ev.push(
        `<button type="button" data-rpdg="sk" class="gmo" ${say('스킬 체크 제시', `이 방에 넣어 둔 체크를 일행에게 내민다.\n${skSum(r.sk)}`)}>🎲 체크 · ${H(r.sk.label || r.sk.name || r.sk.stat)}</button>`
      );
    if (isSafe(r)) {
      const k = rkOf(r);
      ev.push(
        isGm
          ? `<button type="button" data-rpdg="rest" ${say('휴식', '휴식 단계를 고르는 창을 연다. 일행의 HP · 상태 · 횟수가 회복된다.')} ${r.ru && !r.rmany ? 'disabled' : ''}>☗ ${k[1]}${r.ru && !r.rmany ? ' (쉼)' : ''}</button>`
          : `<span class="dgev-t">☗ 휴식처 · ${k[1]}${r.ru && !r.rmany ? ' (이미 쉼)' : ''}</span>`
      );
    }
    if (!isGm && allSeen(d).length)
      ev.push(`<button type="button" data-rpdg="all" ${say('던전 효과', '공개된 미궁 포텐셜 · 필드 효과를 본다.')}>⛰ 던전 효과</button>`);
    const evH = ev.length ? `<div class="dgrp-ev">${ev.join('')}</div>` : '';
    return { top: hudHTML(d, false) + enc + evH, cmd: exitsHTML(d, isGm) + (isGm && r ? gmRowHTML(d, r, foes) : '') };
  }
  /* 12-23 망령 「진행 좀 편해진거야? — 그것도 보고 개선할거 해둬」: GM 이 방을 처리하려고 던전 탭을 오가지 않게 —
     무대 HUD 맨 아래에 GM 줄(방 메모 · 클리어 · 주변 밝히기 · 배틀 무대로). PL 화면에는 없다. 경계도는 SECURITY 칸을 눌러서(dg_alert.js) */
  const MEMO_CUT = 34;
  /* 01-02 망령 「GM 명령어도 좀 아래로 배치해서 스탠딩 안가리게 · 뭐가 무슨 기능인지 커서 올리면 설명」: 무대 왼쪽 아래에 세로로, 단추마다 설명 */
  function gmRowHTML(d, r, foes) {
    const memo = String(r.m || '').trim();
    const B = (a, v, w, txt, tip, cls) =>
      `<button type="button" data-rpdg="act" data-a="${a}" data-v="${H(v)}" data-w="${H(w)}" class="${cls || ''}" ${say(txt, tip)}>${txt}</button>`;
    const has = allHas(d);
    const shut = Object.keys(ALL_KIND).filter(k => has[k] && !d[k]).length;
    const L = [
      memo
        ? `<span class="dgev-m" ${say('방 메모 (GM 만 보인다)', memo)}>✎ ${H(memo.length > MEMO_CUT ? memo.slice(0, MEMO_CUT) + '…' : memo)}</span>`
        : '',
      r.c
        ? B('clear', d.at, '', '✓ 클리어함', '이 방을 처리한 것으로 표시해 뒀다. 다시 누르면 취소.', 'on')
        : B('clear', d.at, '', '✓ 클리어', '이 방을 처리한 것으로 표시한다. 지도에 ✓ 가 붙고 야생의 기척이 사라진다.'),
      nbrs(d, d.at).some(id => !R(d)[id].s)
        ? B('nav', '', '', '📡 주변 밝히기', '이 방과 이어진 안개 속 방을 플레이어 지도에 드러낸다. 일행은 움직이지 않는다.')
        : '',
      /* 01-02 망령 「배틀 무대로는 몬스터 배치해둔 방이면 곧바로 세팅되게」: 야생을 둔 방에서는 이 단추가 조우 배틀을 차린다 (act 의 enc · battle) */
      foes
        ? B('enc', 'battle', '', '⚔ 배틀 무대로', `이 방에 둔 야생과 일행을 배틀에 올리고 모두의 화면을 배틀로 넘긴다.\n상대: ${foes}`)
        : B('enc', 'battle', '', '⚔ 배틀 무대로', '이 방에는 둔 야생이 없다(또는 이미 처리했다). 화면만 배틀 탭으로 넘기니 상대는 직접 올린다.'),
      has.mqs || has.fes
        ? `<button type="button" data-rpdg="all" ${say('던전 효과', '미궁 포텐셜(야생 쪽 고유)과 필드 효과를 보고, 플레이어에게 공개하거나 숨긴다.')}>⛰ 던전 효과${shut ? ' · 비공개 ' + shut : ''}</button>`
        : ''
    ];
    /* 휴대폰은 단추 줄이 무대를 다 덮어 파티 칸이 눌리니 접어 둔다 */
    if (!isNarrow()) return `<div class="dgrp-ev dgrp-gm"><small>GM</small>${L.join('')}</div>`;
    return `<div class="dgrp-ev dgrp-gm"><button type="button" data-rpdg="gmfold" class="${DG.gmOpen ? 'on' : ''}">GM 단추 ${DG.gmOpen ? '▾' : '▸'}</button>${DG.gmOpen ? L.join('') : ''}</div>`;
  }
  /* 12-23 망령 「던전 진행 ui · 조작」: 무대에서 바로 이동 — 지금 방에서 이어진 길을 줄로 보여 준다.
     GM 은 눌러서 일행을 옮긴다(잘못 누르지 않게 두 번: 한 번 누르면 「한 번 더」, 3초 안에 다시 누르면 이동). PL 에게는 어디로 이어지는지만, 안개 속 방은 「？」 */
  const GO_ARM_MS = 3000;
  const goArmed = id => DG.goArm && DG.goArm.id === id && Date.now() - DG.goArm.t < GO_ARM_MS;
  function exitsHTML(d, isGm) {
    const rs = R(d);
    const L = nbrs(d, d.at).map(id => {
      const r = rs[id],
        t = ty(r.t),
        known = isGm || !!r.s;
      const txt = `${known ? t.ic : '？'} ${H(known ? r.n || t.k : '아직 모르는 곳')}${r.c ? ' ✓' : ''}`;
      if (!isGm) return `<span class="dgex-t${known ? '' : ' fog'}" style="--c:${known ? t.c : '#7d8698'}">${txt}</span>`;
      return `<button type="button" data-rpdg="go" data-v="${H(id)}" class="${r.s ? '' : 'fog'}${goArmed(id) ? ' arm' : ''}" style="--c:${t.c}" ${say(`${r.n || t.k}(으)로 이동`, `${t.k}${r.s ? '' : ' · 안개 속 (처음 가는 방)'}\n두 번 누르면 일행이 옮겨 간다.`)}>${goArmed(id) ? '▶ 한 번 더 누르면 이동' : txt}</button>`;
    });
    return L.length ? `<div class="dgrp-ev dgrp-ex"><small>이어진 길</small>${L.join('')}</div>` : '';
  }
  async function exitGo(b, stage) {
    const id = b.dataset.v;
    if (!goArmed(id)) {
      DG.goArm = { id, t: Date.now() };
      rpSync(stage);
      setTimeout(() => {
        if (DG.goArm && DG.goArm.id === id && !goArmed(id)) {
          DG.goArm = null;
          rpSync(stage);
        }
      }, GO_ARM_MS + 50);
      return;
    }
    DG.goArm = null;
    await act('move', b);
  }
  /* 10-26 망령: PT 칸이 왼쪽 위에서 왼쪽 스탠딩 · 대사창과 겹쳤다 — 오른쪽 지도 아래로 옮긴다 (지도를 접으면 위로 올라간다) */
  function rpPtHTML(d) {
    const pt = ptHTML(d);
    const mn = ptMin();
    return pt
      ? `<div class="dgrp-pt${mn ? ' min' : ''}"><button type="button" class="dgpt-tog" data-rpdg="pt">PT ${mn ? '▸' : '▾'}</button><div class="dgpt-body">${pt}</div></div>`
      : '';
  }
  function paintMap(root, d, isGm, hold, mini) {
    const rs = R(d);
    const sig = JSON.stringify([d.id, isGm, d.at, DG.sel, rs, d.l, !!mini]);
    if (hold.mapSig === sig) return;
    hold.mapSig = sig;
    const m = mapBuild(d, isGm),
      iso = root.querySelector('.dg-iso'),
      fog = root.querySelector('.dg-fog');
    if (iso && fog) {
      const w = m.box[2],
        tl = iso.parentElement;
      const k = mini ? 1.5 : 1;
      tl.style.setProperty('--nm', (Math.max(13, w * 0.02) * k).toFixed(0) + 'px');
      tl.style.setProperty('--ic', (Math.max(24, w * 0.034) * k).toFixed(0) + 'px');
      iso.setAttribute('viewBox', m.vb);
      fog.setAttribute('viewBox', m.vb);
      iso.innerHTML = m.svg;
      fog.innerHTML = fogBuild(m.box, m.holes, d.id, isGm, m.asks, m.lab);
    }
    const seen = Object.values(rs).filter(r => r.s).length;
    const cap = root.querySelector('.dg-map-cap');
    if (cap) setH(cap, `<b>MAP</b>${isGm ? `방 ${Object.keys(rs).length}개 · 공개 ${seen}개` : `탐색한 방 ${seen}개`}`);
    return true;
  }
  function paint(el, d) {
    const isGm = gm(),
      rs = R(d);
    if (!rs[d.at]) {
      const s = d.st && rs[d.st] ? d.st : Object.keys(rs)[0];
      d.at = s || '';
    }
    const al = clamp(+d.al || 0, 0, 100),
      lv = AR.lvOf(alRule(d), al);
    if (!DG.sel || !rs[DG.sel] || (!isGm && !rs[DG.sel].s && DG.sel !== d.at)) DG.sel = d.at;
    paintFrame($('#dgStage .dg-planes', el), d, DG);
    {
      const room = rs[d.at],
        t = ty(room && room.t);
      setH($('#dgRpCap', el), room ? `<span>${H(t.en)}</span><b>${H(room.n || t.k)}</b>` : '');
    }
    setH($('#dgHud', el), hudHTML(d, true));
    const mp = $('#dgMap', el);
    if (mp) {
      $('#dgIso', el).classList.add('dg-iso');
      if (paintMap(mp, d, isGm, DG, false)) {
        const types = [
          ...new Set(
            Object.entries(rs)
              .filter(([id, r]) => isGm || r.s || id === d.at)
              .map(([, r]) => (r.t in TY ? r.t : 'room'))
          )
        ];
        setH(
          $('#dgLegend', el),
          types.map(k => `<span style="--c:${TY[k].c}"><i>${TY[k].ic}</i> ${TY[k].k}</span>`).join('') + '<span>◆ 일행 위치</span>'
        );
      }
    }
    tiltBind(el);
    setH($('#dgSide', el), side(d, isGm, al, lv));
  }
  /* ---------- RP 무대 위 던전 (rp_ui render 가 부른다) ---------- */
  const RPH = { frame: '', mapSig: '' };
  function rpSync(stage) {
    if (!stage) return;
    const d = cur();
    if (!d) {
      if (stage.classList.contains('dgmode')) {
        stage.classList.remove('dgmode');
        stage.querySelectorAll(':scope>.dgrp').forEach(x => x.remove());
        RPH.frame = '';
        RPH.mapSig = '';
      }
      return;
    }
    const rs = R(d);
    if (!rs[d.at]) {
      const s = d.st && rs[d.st] ? d.st : Object.keys(rs)[0];
      d.at = s || '';
    }
    stage.classList.add('dgmode');
    let bg = stage.querySelector(':scope>.dgrp-bg');
    if (!bg) {
      bg = document.createElement('div');
      bg.className = 'dgrp dgrp-bg';
      bg.innerHTML = '<div class="dg-planes"></div>';
      stage.prepend(bg);
      RPH.frame = '';
    }
    const hudClick = e => {
      const cb = e.target.closest('[data-dgcard]');
      if (cb) {
        e.stopPropagation();
        return useCard(cb.dataset.dgcard);
      }
      const pm = e.target.closest('[data-pm]');
      if (pm) {
        e.stopPropagation();
        return monEdit(pm.dataset.pm);
      }
      const pl = e.target.closest('[data-dgpool]');
      if (pl) {
        e.stopPropagation();
        return poolMgr(pl.dataset.dgpool);
      }
      const od = e.target.closest('[data-ordm]');
      if (od) {
        e.stopPropagation();
        return ordMgr(od.dataset.ordm);
      }
      const w = e.target.closest('[data-walk]');
      if (w) {
        e.stopPropagation();
        return walkPick(w.dataset.walk);
      }
      const b = e.target.closest('[data-rpdg]');
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.rpdg === 'pt') {
        const mn = !ptMin();
        try {
          localStorage.setItem('om_dg_pt', mn ? 'min' : 'open');
        } catch (err) {}
        const pw = stage.querySelector('.dgrp-ptw');
        if (pw) pw._h = '';
        rpSync(stage);
        return;
      }
      if (b.dataset.rpdg === 'go') return exitGo(b, stage);
      if (b.dataset.rpdg === 'act') return act(b.dataset.a, b);
      if (b.dataset.rpdg === 'gmfold') {
        DG.gmOpen = !DG.gmOpen;
        return rpSync(stage);
      }
      if (b.dataset.rpdg === 'enc') {
        const dd = cur();
        if (dd) startEnc(dd);
      }
      if (b.dataset.rpdg === 'all') {
        const dd = cur();
        if (dd) openAll(dd);
      }
      if (b.dataset.rpdg === 'clue') {
        const dd = cur();
        if (!dd) return;
        const rr = R(dd)[dd.at];
        if (rr && rr.cs) {
          DG.clueLocal = dd.at;
          DG.clueHide = 0;
          RPH.clueSig = '';
          rpSync(stage);
        } else if (gm()) showClue(dd, dd.at);
      }
      if (b.dataset.rpdg === 'sk') {
        const dd = cur();
        if (dd) skOffer(dd, dd.at);
      }
      if (b.dataset.rpdg === 'rest') {
        const dd = cur();
        if (dd) restHere(dd, dd.at);
      }
    };
    let hud = stage.querySelector(':scope>.dgrp-hud');
    if (!hud) {
      hud = document.createElement('div');
      hud.className = 'dgrp dgrp-hud';
      stage.append(hud);
      hud.addEventListener('click', hudClick);
      hud.addEventListener('keydown', e => e.key === 'Enter' && e.target.matches('.dg-meter') && hudClick(e));
    }
    let cmd = stage.querySelector(':scope>.dgrp-cmd');
    if (!cmd) {
      cmd = document.createElement('div');
      cmd.className = 'dgrp dgrp-cmd';
      stage.append(cmd);
      cmd.addEventListener('click', hudClick);
    }
    let dock = stage.querySelector(':scope>.dgrp-dock');
    if (!dock) {
      dock = document.createElement('div');
      const mm = mapMode() || (isNarrow() ? 'min' : '');
      dock.className = 'dgrp dgrp-dock ' + mm;
      dock.innerHTML = `<div class="dg-dock-tools"><button type="button" data-rpdg="min" title="지도 접기 / 펴기">▾</button><button type="button" data-rpdg="big" title="지도 크게 / 작게">⤢</button>${gm() ? '<button type="button" data-rpdg="tab" title="던전 탭 (GM 조작)">🛠</button>' : ''}</div><button type="button" class="dgrp-mapbtn" data-rpdg="min" title="지도 펴기">MAP</button><div class="dg-map3d dgrp-map"><div class="dg-tilt"><svg class="dg-iso" preserveAspectRatio="xMidYMid meet"></svg><svg class="dg-fog" preserveAspectRatio="xMidYMid meet"></svg></div><div class="dg-map-cap"></div></div>`;
      stage.append(dock);
      RPH.mapSig = '';
      /* ▾ 접기 · ⤢ 무대 위에서 크게 (플레이어는 던전 탭이 없으니 여기서 본다) · 🛠 던전 탭 (GM) · 방을 누르면 그 방 정보 */
      dock.addEventListener('click', e => {
        const nd = e.target.closest('.dg-node');
        if (nd) {
          e.stopPropagation();
          const dd = cur();
          const r = dd && R(dd)[nd.dataset.v];
          if (r) {
            const t = ty(r.t);
            A().toast(`${t.ic} ${r.n || t.k} · ${t.k}${nd.dataset.v === dd.at ? ' · ◆ 일행 위치' : ''} — ${t.r}`);
          }
          return;
        }
        const b = e.target.closest('[data-rpdg]');
        if (!b) {
          if (!dock.classList.contains('big') && e.target.closest('.dgrp-map')) {
            dock.classList.add('big');
            RPH.mapSig = '';
          }
          return;
        }
        e.stopPropagation();
        const k = b.dataset.rpdg;
        if (k === 'min') {
          const m = dock.classList.contains('min') ? 'open' : 'min';
          dock.classList.toggle('min', m === 'min');
          dock.classList.remove('big');
          try {
            localStorage.setItem('om_dg_rpmap', m);
          } catch (err) {}
          if (m === 'open') {
            RPH.mapSig = '';
            rpSync(stage);
          }
          return;
        }
        if (k === 'big') {
          dock.classList.toggle('big');
          RPH.mapSig = '';
          return;
        }
        try {
          A().goView('dungeon');
        } catch (err) {}
      });
    }
    paintFrame(bg.querySelector('.dg-planes'), d, RPH);
    /* 휴대폰은 HUD 가 이미 왼쪽 아래에 있으니 그 안에 이어 붙인다 */
    const hh = rpHudHTML(d);
    setH(hud, isNarrow() ? hh.top + hh.cmd : hh.top);
    setH(cmd, isNarrow() ? '' : hh.cmd);
    /* 10-26 망령: 폰에선 PT 칸을 지도 밑이 아니라 무대 왼쪽 위로 (지도는 오른쪽 위, 위치 · 안정도 · 체크는 왼쪽 아래) */
    {
      const host = isNarrow() ? stage : dock;
      let pw = stage.querySelector('.dgrp-ptw');
      if (!pw) {
        pw = document.createElement('div');
        pw.className = 'dgrp-ptw';
        pw.addEventListener('click', hudClick);
      }
      if (pw.parentNode !== host) host.append(pw);
      setH(pw, rpPtHTML(d));
    }
    if (isNarrow()) {
      let T = 1e9,
        B = -1e9;
      for (const x of [hud, ...hud.children]) {
        if (!x.offsetHeight) continue;
        const q = x.getBoundingClientRect();
        T = Math.min(T, q.top);
        B = Math.max(B, q.bottom);
      }
      const v = B > T ? Math.round(B - T) + 'px' : '0px';
      if (stage.style.getPropertyValue('--hudh') !== v) stage.style.setProperty('--hudh', v);
    }
    {
      const dl = stage.querySelector('#dlg');
      let h = 18;
      if (dl && dl.style.display !== 'none' && dl.offsetHeight) {
        const sr = stage.getBoundingClientRect(),
          dr = dl.getBoundingClientRect();
        h = Math.max(18, Math.round(sr.bottom - dr.top));
      }
      stage.style.setProperty('--dlgh', h + 'px');
    }
    rpFit(stage);
    if (!dock.classList.contains('min')) paintMap(dock, d, gm(), RPH, true);
    clueSync(stage, d);
  }
  /* 대사창이 옆 칸에 조금 걸쳐 있으면 두 칸 사이로 밀어 넣는다 (많이 밀면 얼굴을 가리니 그만큼은 두고 칸이 위로 비킨다) */
  const LANE_MAX = 90;
  function laneIn(dl, D, left, right) {
    const dx = D.left < left + 8 ? left + 8 - D.left : D.right > right - 8 ? right - 8 - D.right : 0;
    if (!dx || Math.abs(dx) > LANE_MAX) return;
    dl.style.left = Math.round(dl.offsetLeft + dx) + 'px';
    dl.style.right = 'auto';
  }
  /* 01-02 망령 「아래 도구도 좀 따라 올라오라고」: 왼쪽 단추(길 · GM)는 장소 · 경계도 바로 밑에 이어 붙인다 — 대사창이나 바닥에 걸리면 단추를 가로로 늘어놓는다(tight).
     오른쪽 지도/파티 칸은 대사창과 옆으로 안 겹치면 무대 바닥까지 쓰고, 겹치면 대사창 위에서 멈춘다.
     low = 대사창 자리를 잡기 전 — 셋이 나란히 들어갈 폭이면 먼저 바닥으로 내려 말풍선이 그 사이로 들어오게 한다 (rp_ui 02_stage) */
  function rpFit(stage, low) {
    const cmd = stage.querySelector(':scope>.dgrp-cmd'),
      dock = stage.querySelector(':scope>.dgrp-dock'),
      dl = stage.querySelector('#dlg');
    if (!cmd || !dock) return;
    const S = stage.getBoundingClientRect(),
      spot = () => (dl && dl.style.display !== 'none' && dl.offsetWidth ? dl.getBoundingClientRect() : null);
    let D = spot();
    const roomy = !D || cmd.offsetWidth + dock.offsetWidth + D.width + 56 <= S.width;
    /* 낮은 무대에서는 지도를 줄여 파티 칸에 자리를 내준다 */
    stage.style.setProperty('--maph', Math.round(Math.max(110, Math.min(200, S.height * 0.3))) + 'px');
    const floorOf = el => {
      const q = el.getBoundingClientRect();
      D = spot();
      const clear = low ? roomy : !D || D.right + 6 <= q.left || D.left - 6 >= q.right;
      return clear ? 12 : Math.round(S.bottom - D.top) + 12;
    };
    const hud = stage.querySelector(':scope>.dgrp-hud');
    cmd.classList.remove('tight');
    const put = (top, left) => {
      stage.style.setProperty('--cmdt', top + 'px');
      stage.style.setProperty('--cmdl', left + 'px');
    };
    if (hud) put(hud.offsetTop + hud.offsetHeight + 12, 12);
    if (!low && roomy && D && !isNarrow()) laneIn(dl, D, cmd.getBoundingClientRect().right, dock.getBoundingClientRect().left);
    const over = () => cmd.offsetTop + cmd.offsetHeight + floorOf(cmd) > stage.clientHeight;
    cmd.classList.toggle('tight', over());
    /* 무대가 아주 낮으면 경계도 옆으로 */
    if (hud && over()) put(12, hud.offsetLeft + hud.offsetWidth + 12);
    stage.style.setProperty('--dockb', floorOf(dock) + 'px');
  }
  /* 단서 카드: GM 이 공개하면 모두에게(dg.clue), 플레이어는 「단서 보기」로 다시 연다(내 화면만). GM 의 ✕ 는 모두의 화면에서 내린다 */
  function clueSync(stage, d) {
    const cf = D0().clue;
    let rid = '',
      mine = false;
    if (cf && cf.did === d.id && R(d)[cf.rid] && R(d)[cf.rid].cl && DG.clueHide !== cf.at) rid = cf.rid;
    if (!rid && DG.clueLocal && R(d)[DG.clueLocal] && R(d)[DG.clueLocal].cl) {
      rid = DG.clueLocal;
      mine = true;
    }
    let box = stage.querySelector(':scope>.dgrp-clue');
    const r = rid ? R(d)[rid] : null;
    const sig = r ? JSON.stringify([rid, r.cl, mine]) : '';
    if (!r) {
      if (box) box.remove();
      RPH.clueSig = '';
      return;
    }
    if (box && RPH.clueSig === sig) return;
    RPH.clueSig = sig;
    if (!box) {
      box = document.createElement('div');
      box.className = 'dgrp dgrp-clue';
      stage.append(box);
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-clx]');
        if (!b) return;
        e.stopPropagation();
        const dd = cur();
        const c = D0().clue;
        if (b.dataset.clx === 'all' && gm()) {
          upd({ clue: null });
          DG.clueLocal = '';
          return;
        }
        if (c && DG.clueLocal !== c.rid) DG.clueHide = c.at;
        DG.clueLocal = '';
        RPH.clueSig = '';
        if (dd) clueSync(stage, dd);
      });
    }
    const c = r.cl;
    box.innerHTML = `<div class="dgcl-card"><div class="dgcl-h"><small>CLUE · ${H(r.n || ty(r.t).k)}</small><b>🔍 ${H(c.t || '단서')}</b><span class="sp"></span>${gm() && !mine ? '<button type="button" data-clx="all" title="모두의 화면에서 내리기">모두 닫기</button>' : ''}<button type="button" data-clx="me" title="닫기">✕</button></div>${c.img ? `<img src="${H(c.img)}" alt="${H(c.t || '단서')}">` : ''}${c.d ? `<p>${H(c.d).replace(/\n/g, '<br>')}</p>` : ''}</div>`;
  }
  async function showClue(d, rid) {
    const r = R(d)[rid];
    if (!r || !r.cl || !gm()) return;
    const at = Date.now();
    if (await upd({ clue: { did: d.id, rid, at }, [P0(d.id) + 'r/' + rid + '/cs']: 1 })) {
      DG.clueHide = 0;
      notice(`🔍 단서 — ${r.cl.t || '단서'}${r.cl.d ? '\n' + r.cl.d : ''}`);
      try {
        window.OM_RP_UI && window.OM_RP_UI.playSe('Draw', true);
      } catch (e) {}
    }
  }
  /* 10-31 망령 「5. 대표 한 명만 체크해서 한 번만 오르는 거야」: 던전 방 체크는 일행 중 대표 한 명이 한 번 굴리는 것이 기본 (실패해도 단계 · 경계도 · 패널티는 한 번).
    01-02 망령 「ui도 개선 · 대표가 아니라 전원으로 치환하는 버튼 · 이미지나 정보도 더 · 이미 정해진 체크여도 수정해서 제시」: 방 그림 · 얼굴 · 짝 포켓몬 · 계산을 보여 주고, 그 자리에서 내용을 고친다 (방에 저장된 체크는 그대로) */
  const sgn = n => (n < 0 ? '−' + -n : '+' + n);
  /* 01-03 망령 「이거 칩도 좀 꾸며주고」: 자질 · 종족값 · 목표 · 보정은 펼침 목록 대신 눌러 고르는 칩 */
  function skFieldsHTML(o) {
    const K = SKU();
    const chip = (f, v, name, hint, cls) =>
      `<button type="button" class="dgof-p${cls ? ' ' + cls : ''}" data-pk="${f}" data-v="${H(v)}" aria-pressed="${String(o[f]) === String(v)}">${hint ? `<b>${H(name)}</b><small>${H(hint)}</small>` : H(name)}</button>`;
    const row = (name, body) => `<div class="dgof-row"><span>${name}</span><div>${body}</div></div>`;
    const pms = [-2, -1, 0, 1, 2].map(x => chip('pm', x, x ? sgn(x) : '없음', '', x < 0 ? 'dn' : x > 0 ? 'up' : ''));
    const diffs = K.DIFF.map(([v, name]) => chip('target', v, `${name} ${v}`));
    const step = `<span class="dgof-step"><button type="button" data-tg="-1" aria-label="목표 1 내리기">−</button><input type="number" data-f="target" min="2" max="30" value="${+o.target}" aria-label="목표"><button type="button" data-tg="1" aria-label="목표 1 올리기">＋</button></span>`;
    return [
      `<label class="dgof-row"><span>내용</span><input type="text" data-f="label" value="${H(o.label)}"></label>`,
      row('자질', K.SK.map(x => chip('stat', x, x, K.SK_HINT[x])).join('')),
      o.scene === 'solo' ? '' : row('종족값', K.BASE.map((x, i) => chip('base', i, x, K.BASE_HINT[i], 'b' + i)).join('')),
      +o.npc ? '' : row('목표', diffs.join('') + step),
      row('보정', pms.join(''))
    ].join('');
  }
  /* 고른 칩과 목표 숫자를 o 에 맞춘다 */
  function skFieldsSync(el, o) {
    el.querySelectorAll('[data-pk]').forEach(b => b.setAttribute('aria-pressed', String(o[b.dataset.pk]) === b.dataset.v));
    const num = el.querySelector('[data-f=target]');
    if (num && num !== document.activeElement) num.value = +o.target;
  }
  function skOffer(d, rid) {
    const r = R(d)[rid];
    if (!r || !r.sk || !gm()) return;
    const K = SKU();
    if (!K || !K.present) return A().toast('스킬 체크 기능을 불러오지 못했다');
    const T = RO().trainers || {};
    const L = party(d).filter(t => T[t]);
    if (!L.length) return A().toast('체크를 받을 일행이 없다');
    const by = `${d.n || '던전'} · ${r.n || ty(r.t).k}`;
    const o = K.roomOffer(r.sk);
    o.label = o.label || o.name || '스킬 체크';
    o.pm = +o.pm || 0;
    const m = openWin(
      'dgw-wide',
      `<div class="dgw">${winHead(by, '스킬 체크 제시')}
   <div class="dgof"><div class="dgof-top">${r.b ? `<span class="dgof-bg" style="${bgOf(r.b)}"></span>` : ''}<div><b data-of="label"></b><span data-of="sum"></span>${r.m ? `<span class="dgof-memo">✎ ${H(r.m)}</span>` : ''}</div></div>
   <div class="dgof-ed">${skFieldsHTML(o)}<button type="button" class="dgw-b sm" data-of="more" title="적합 · 대결 판정 · 두 번 굴리기 · 실패 대가까지 고치는 큰 창을 이 체크로 채워 연다">자세히 고치기</button></div>
   <div class="sec" style="margin:0">대표 한 명을 골라 제시 <span class="note">누르면 바로 나간다 · 실패 대가는 그 사람에게 한 번</span></div>
   <div class="dgof-list"></div>
   <div class="sec" style="margin:0">일행 ${L.length}명에게 제시</div>
   <div class="dgof-go"><button type="button" class="btn" data-of="first"><b>대표 1명</b><small>먼저 굴린 한 명의 결과가 모두의 결과</small></button><button type="button" class="btn" data-of="all"><b>전원 굴림</b><small>모두 각자 굴리고, 실패한 사람마다 대가를 받는다</small></button></div></div></div>`
    );
    const pc = v => (v == null ? '—' : Math.round(v * 100) + '%');
    const cardHTML = ({ t, b }, i) => {
      const x = T[t];
      const mon = b && b.mid ? RO().mons[b.mid] : null;
      const inj = K.tsk(t).inj;
      const parts = b ? b.parts.map(([n, v]) => `${n} ${sgn(v)}`).join(' · ') : '';
      return `<button type="button" class="dgof-c${i ? '' : ' best'}" data-rep="${H(t)}"><span class="dgof-face" style="${bgOf(x.image)}"></span><span class="dgof-who"><b>${H(x.name || t)}</b><small class="${inj ? 'warn' : ''}">${H(K.STEP[inj])}${i ? '' : ' · 추천'}</small></span>
      <span class="dgof-odds"><b>${pc(b && b.ok)}</b><small>대성공 ${pc(b && b.crit)}</small></span>
      <span class="dgof-mon">${mon ? `<i style="${bgOf(mon.image)}"></i>` : ''}<span><b>${H(b ? b.name : '굴릴 수 없다')}</b><small>2d6${b ? sgn(b.mod) : ''}${parts ? ' = ' + H(parts) : ''}</small></span></span></button>`;
    };
    const paint = () => {
      const S = K.stakesOf(o);
      skFieldsSync(m, o);
      setH(m.querySelector('[data-of=label]'), H(o.label || '스킬 체크'));
      setH(
        m.querySelector('[data-of=sum]'),
        `${H(K.sumOf(Object.assign({}, o, { who: 'all' })))}<br>실패하면 ${H(S.fail)}${S.win ? ' · ' + H(S.win) : ''}`
      );
      const rows = L.map(t => ({ t, b: K.bestOdds(t, o) })).sort((x, y) => ((y.b || {}).ok ?? -1) - ((x.b || {}).ok ?? -1));
      setH(m.querySelector('.dgof-list'), rows.map(cardHTML).join(''));
    };
    const send = async (who, ids, tail) => {
      A().closeModal();
      if (await K.present(Object.assign({}, o, { who }), ids, `${by} · ${tail}`)) A().toast(`스킬 체크를 제시했다 — ${tail}`);
    };
    const setField = (f, v) => {
      o[f] = f === 'label' || f === 'stat' ? v : +v || 0;
      if (f === 'target') o.auto = '';
      paint();
    };
    m.addEventListener('input', e => e.target.dataset.f && setField(e.target.dataset.f, e.target.value));
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-pk],[data-tg]');
      if (!b) return;
      if (b.dataset.tg) setField('target', clamp(+o.target + +b.dataset.tg, 2, 30));
      else setField(b.dataset.pk, b.dataset.v);
    });
    m.addEventListener('click', e => {
      const c = e.target.closest('[data-rep],button[data-of]');
      if (!c) return;
      if (c.dataset.rep) return send('rep', [c.dataset.rep], `대표 ${T[c.dataset.rep].name || ''}`);
      if (c.dataset.of === 'first') return send('rep', L, '대표 1명');
      if (c.dataset.of === 'all') return send('all', L, '전원 굴림');
      A().closeModal();
      K.openWith(Object.assign({}, o, { who: 'rep' }), L, by);
    });
    paint();
  }
  /* 11-12 03:31 망령 휴식 개편 — 휴식 방 · 배틀 뒤 숨돌리기가 같이 쓴다:
    · 고요(경계도 30 미만): 숨돌리기의 HP 회복이 트레이너마다 1체 → 전원 1/4 (예전 「한 단계 위」 대신)
    · 「붕대와 진통제」(d.revHalf = {tid, f}): 숨돌리기에서 일어나는 빈사 포켓몬 1체를 HP f 로 — 빈사가 없으면 다음 숨돌리기까지 남김
    · 옛 「비상식량」 restUp 표시는 지운다 (비상식량은 이제 트레이너 부상 → 건강) */
  /* 지금 단계가 「숨돌리기 HP 회복을 일행 전원에게」면 그 단계 이름, 아니면 '' */
  const calmAt = (d, al) => {
    const rule = alRule(d);
    const level = rule.lv[AR.lvOf(rule, al)];
    return level.calm ? level.name : '';
  };
  async function restGo(d, rk, ids, by) {
    const K = SKU();
    if (!K || !K.applyRest) return;
    if (rk === 'short') rk = 'mid';
    const dd = cur() || d;
    const opt = { by, did: d.id };
    const a0 = clamp(+dd.al || 0, 0, 100);
    const calm = alOn(d) && calmAt(dd, a0);
    if (rk === 'breath' && calm) {
      opt.over = { hp_one: 0 };
      opt.note = `경계도 ${a0}% — ${calm}: 숨돌리기 HP 회복이 일행 전원 1/4`;
    }
    const RH = dd.revHalf;
    if (RH && rk === 'breath') opt.revOne = { tid: RH.tid || '', f: RH.f || '3/4' };
    if (dd.restUp) await upd({ [P0(d.id) + 'restUp']: null });
    await K.applyRest(rk, ids, opt);
    if (opt.revOne && opt.revOne.used) await upd({ [P0(d.id) + 'revHalf']: null });
  }
  /* 휴식 한 단계가 무엇을 얼마나 되돌리는지 (스킬 체크 창 「휴식」 탭 설정 그대로 읽는다) */
  function restLines(c) {
    const amt = v => (v === 'full' ? '가득' : v);
    const n = v => (v === 'all' ? '전부' : +v > 0 ? '+' + v : '');
    const out = [];
    if (c.hp && c.hp !== '0') out.push(`${+c.hp_one ? '트레이너마다 가장 다친 1체' : '모두'} HP ${amt(c.hp)}`);
    if (+c.revive) out.push(c.revive_hp === 'full' ? '빈사도 HP 가득 일어남' : `빈사는 HP ${c.revive_hp}로 일어남`);
    const cure = [+c.cure_ab && '상태 이상', +c.cure_sp && '상태 변화'].filter(Boolean);
    if (cure.length) out.push(`${cure.join(' · ')} 치유`);
    if (+c.inj_n) out.push(`트레이너 부상 ${c.inj_n}단계 회복`);
    if (n(c.ord_n)) out.push(`4식 · 6령 ${n(c.ord_n)}`);
    else if (+c.ord_po || +c.ord_pc) out.push(`파티 4식 +${+c.ord_po || 0} · 6령 +${+c.ord_pc || 0}`);
    if (n(c.pot_pk_n) || n(c.pot_tr_n)) out.push(`포텐셜 횟수 ${n(c.pot_pk_n) || n(c.pot_tr_n)}`);
    if (+c.inou) out.push('초상 능력 횟수');
    if (c.card_n === 'reset') out.push('카드를 섞고 다시 뽑기');
    else if (+c.card_n > 0) out.push(`카드 ${c.card_n}장`);
    return out;
  }
  function restWhoHTML(tid) {
    const t = RO().trainers[tid] || {};
    const ms = RO().mons || {};
    const mons = tPids(t).filter(id => ms[id]);
    return `<div class="dgrs-who"><span class="dgw-face" style="${bgOf(A().portraitOf(t.name, t.image))}"></span><div><b>${H(t.name || '')}</b>${mons
      .slice(0, 6)
      .map(id => {
        const h = monHp(ms[id]);
        return `<span class="dgrs-m${h.dead ? ' ko' : ''}"><small>${H(ms[id].name)}</small>${hpBar(h)}<small>${h.dead ? '빈사' : Math.round((h.c / h.mx) * 100) + '%'}</small></span>`;
      })
      .join('')}</div></div>`;
  }
  async function restHere(d, rid) {
    const r = R(d)[rid];
    if (!r || !gm()) return;
    const K = SKU();
    if (!K || !K.applyRest) return A().toast('휴식 기능을 불러오지 못했다');
    if (r.ru && !r.rmany) return A().toast('이 휴식처에서는 이미 쉬었다');
    const k = rkOf(r),
      L = party(d);
    if (!L.length) return A().toast('쉴 일행이 없다');
    const al = alOn(d);
    const calm = al && calmAt(d, clamp(+d.al || 0, 0, 100));
    const alRest = alRule(d).rest;
    const card = ([kind, name, sub]) => {
      const own = kind === k[0];
      const c = Object.assign(K.restCfg(kind), kind === 'breath' && calm ? { hp_one: 0 } : null);
      const tail = al && kind !== 'long' && alRest ? `경계도 ${AR.sgn(alRest)}` : '';
      return `<button type="button" class="dgrs-c${own ? ' on' : ''}" data-rk="${kind}"><b>${name}</b><small>${own ? '이 휴식처의 단계' : sub}</small><ul>${restLines(
        c
      )
        .map(x => `<li>${H(x)}</li>`)
        .join('')}</ul>${tail ? `<em>${tail}</em>` : ''}</button>`;
    };
    const m = openWin(
      'dgw-wide',
      `<div class="dgw">${winHead(`${d.n || '던전'} · ${r.n || '세이프룸'}`, '휴식')}
   <div class="dgrs-pt">${L.map(restWhoHTML).join('')}</div>
   <div class="dgrs">${RKO.map(card).join('')}</div>
   <p class="dgw-note">단계를 누르면 일행 ${L.length}명이 바로 쉰다.${r.rmany ? '' : ' 이 휴식처는 한 번만 쓸 수 있다.'} 회복하는 양은 스킬 체크 창 「휴식」 탭에서 바꾼다.</p></div>`
    );
    m.querySelectorAll('[data-rk]').forEach(
      b =>
        (b.onclick = async () => {
          A().closeModal();
          let rk = b.dataset.rk;
          /* 11-04 망령 「30 이하일 때 보너스는 회복 단계를 올려 주자」 · 휴식 경계도 −10 */ {
            const gx = await gimEvent('rest', { rid });
            if (gx.restDown) {
              const OR = ['breath', 'mid', 'long'];
              const i = OR.indexOf(rk === 'short' ? 'mid' : rk);
              if (i >= 0) rk = OR[clamp(i - gx.restDown, 0, OR.length - 1)];
            }
          }
          await restGo(d, rk, L, `${d.n || '던전'} · ${r.n || '세이프룸'}`);
          if (alOn(d) && rk !== 'long') await alAdd(alRest, '휴식');
          if (!r.rmany) await upd({ [P0(d.id) + 'r/' + rid + '/ru']: 1 });
        })
    );
  }
  function side(d, isGm, al, lv) {
    const rs = R(d),
      id = DG.sel,
      r = rs[id],
      t = ty(r && r.t),
      here = id === d.at;
    /* 01-02 망령 「던전 탭도 이런거 좀 다듬 어놓고」: 고른 방 칸을 맨 위에, 할 일은 그 내용 바로 옆 단추로, 자주 안 쓰는 것은 조용한 줄로 */
    const act = (a, v, txt, cls, more) =>
      `<button type="button" class="dgw-b sm${cls ? ' ' + cls : ''}" data-a="${a}" data-v="${H(v)}"${more || ''}>${txt}</button>`;
    const rule = alRule(d);
    const alH = alOn(d)
      ? `<div class="dgs-al" style="--p:${al / 100};--lc:${LVC[lv]}"><div><span>경계도</span><b>${al}%</b><em>${H(rule.lv[lv].name)}</em></div><div class="dg-mini-meter"></div><p>${H(AR.levelText(rule, lv))}</p>${
          isGm
            ? `<div class="dgs-alb">${AR.steps(rule)
                .map(
                  ([n, x, w]) =>
                    `<button type="button" data-a="al" data-v="${n}" data-w="${w}"><b>${sgn(n)}</b>${x ? `<small>${x}</small>` : ''}</button>`
                )
                .join('')}</div>${lv === 3 ? act('kick', '', '강제 퇴출 처리 (던전에서 나가기)', 'bad') : ''}`
            : ''
        }</div>`
      : '';
    const about = [d.o ? '주인 ' + H(d.o) : '', H(d.a || ''), d.d ? '기한 ' + H(d.d) : ''].filter(Boolean).join(' · ');
    const meta = `<div class="dg-card dgs"><div class="dgs-h"><div><h4>${H(d.n || '이름 없는 던전')}</h4>${about ? `<small>${about}</small>` : ''}</div></div>${mapLoc(d.id)}${alH}${allHTML(d)}</div>`;
    const ptc = `<div class="dg-card dgs dgpt-card"><div class="dgs-h"><div><h4>일행</h4><small>동행 ${WN(d)}체까지</small></div>${isGm ? act('ptset', '', '편성') : ''}</div><div class="dgpt-list">${ptHTML(d) || '<p class="small dim">일행이 없다</p>'}</div></div>`;
    const e = r && isGm ? encOf(r) : null;
    const box = (kind, title, sub, btns, more) =>
      `<section class="dgs-box"><small>${kind}</small><b>${title}</b>${sub ? `<p>${sub}</p>` : ''}${more || ''}${btns ? `<div class="dgs-b">${btns}</div>` : ''}</section>`;
    const go = isGm && here;
    const wildH = e
      ? box(
          '야생 배치' + (r.eh ? ' · 플레이어에게 숨김' : '') + (r.c ? ' · 처리함' : ''),
          e.t ? H(e.t.name) : '시트에 없는 무리',
          '',
          go ? `${e.t ? act('enc', 'wild', '배틀 시작', 'go') : ''}${act('enc', 'battle', '배틀 무대만')}` : '',
          `<div class="dg-enc-ms">${e.ms.map(m => `<span>${m.image ? `<i style="${bgOf(m.image)}"></i>` : ''}${H(m.name)}</span>`).join('') || '<span>포켓몬이 없다. 시트 탭에서 넣는다</span>'}</div>`
        )
      : '';
    const skH = r && r.sk ? box('스킬 체크', H(r.sk.label || r.sk.name || ''), H(skSum(r.sk)), go ? act('ev', 'sk', '체크 제시', 'go') : '') : '';
    const clueH =
      r && r.cl && (isGm || r.cs)
        ? box(
            '단서' + (isGm ? (r.cs ? ' · 공개함' : ' · 플레이어에게 안 보임') : ''),
            H(r.cl.t || ''),
            H(r.cl.d || ''),
            go ? act('ev', 'clue', r.cs ? '다시 띄우기' : '공개하기', r.cs ? '' : 'go') : '',
            r.cl.img ? `<img src="${H(r.cl.img)}" alt="">` : ''
          )
        : '';
    const safeH =
      r && isSafe(r)
        ? box(
            '휴식처',
            rkOf(r)[1],
            r.rmany ? '여러 번 쉴 수 있다' : r.ru ? '이미 쉬었다' : '한 번 쉴 수 있다',
            go ? `${act('ev', 'rest', '휴식', 'go', r.ru && !r.rmany ? ' disabled' : '')}${r.ru ? act('ev', 'restreset', '다시 쓰게 하기') : ''}` : ''
          )
        : '';
    const marks = r
      ? [t.k, here ? '일행이 있는 방' : '', r.c ? '클리어' : '', isGm && !r.s && !here ? '플레이어에게 안 보임' : ''].filter(Boolean)
      : [];
    const undo = go && window.OM_DG_GIM ? OM_DG_GIM.logOf(d.id).slice(-1)[0] : null;
    const tools =
      r && isGm
        ? [
            act('clear', id, r.c ? '클리어 취소' : '클리어'),
            act('seen', id, r.s ? '안개로 숨기기' : '플레이어에게 공개'),
            here ? act('nav', '', '주변 방 밝히기') : '',
            here && !e ? act('enc', 'battle', '배틀 무대로') : '',
            here && alOn(d) ? act('enc', 'spot', '들켰다 (경계도 +10)') : '',
            undo
              ? act('gundo', '', `기믹 되돌리기 · ${H((undo.names || []).join(', '))}`, '', ' title="가장 최근 던전 기믹이 바꾼 것을 전 값으로"')
              : ''
          ].join('')
        : '';
    const card = r
      ? `<div class="dg-card dgs" style="--c:${t.c}"><div class="dgs-h"><span class="dg-ico">${t.ic}</span><div><h4>${H(r.n || t.k)}</h4><small>${marks.map(H).join(' · ')}</small></div></div>
   <p>${t.r}</p>${isGm && r.m ? `<div class="dgs-memo"><small>GM 메모</small>${H(r.m)}</div>` : ''}
   ${isGm && !here ? act('move', id, '일행을 이 방으로', 'go wide') : ''}${skH}${wildH}${clueH}${safeH}${go ? sideExitsHTML(d) : ''}${tools ? `<div class="dgs-t">${tools}</div>` : ''}</div>`
      : '';
    const foot = isGm
      ? `<div class="dgs-t">${act('manage', '', '던전 관리')}${act('exit', '', '던전에서 나가기')}</div>`
      : '<p class="dg-help">지도에서 방을 누르면 정보를 볼 수 있다. 안개 너머는 아직 아무도 모른다.</p>';
    return card + meta + ptc + foot;
  }
  /* 12-23: 던전 탭에서도 지금 방 카드에 이어진 길 — 지도에서 방을 고르지 않고 바로 이동 */
  function sideExitsHTML(d) {
    const rs = R(d);
    const L = nbrs(d, d.at).map(id => {
      const x = rs[id],
        k = ty(x.t);
      return `<button type="button" data-a="move" data-v="${H(id)}" style="--c:${k.c}"><i>${k.ic}</i><span><b>${H(x.n || k.k)}</b><small>${[k.k, x.s ? '' : '안개 속', x.c ? '클리어' : ''].filter(Boolean).join(' · ')}</small></span></button>`;
    });
    return L.length ? `<div class="dgs-exits"><small>이어진 길로 이동</small>${L.join('')}</div>` : '';
  }
  function tiltBind(el) {
    const m = $('#dgMap', el);
    if (!m || m._tilt) return;
    m._tilt = 1;
    const tilt = m.querySelector('.dg-tilt');
    m.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const b = m.getBoundingClientRect(),
        dx = (e.clientX - b.left) / b.width - 0.5,
        dy = (e.clientY - b.top) / b.height - 0.5;
      cancelAnimationFrame(DG.tiltRaf);
      DG.tiltRaf = requestAnimationFrame(() => {
        tilt.style.setProperty('--rx', (9 - dy * 8).toFixed(2) + 'deg');
        tilt.style.setProperty('--ry', (dx * 10).toFixed(2) + 'deg');
      });
    });
    m.addEventListener('pointerleave', () => {
      cancelAnimationFrame(DG.tiltRaf);
      tilt.style.removeProperty('--rx');
      tilt.style.removeProperty('--ry');
    });
  }
  function cut(en, ko, sub, cls) {
    const el = document.createElement('div');
    el.className = 'dg-cut ' + (cls || '');
    el.setAttribute('role', 'status');
    el.innerHTML = `<div class="dg-cut-band"><small>${H(en)}</small><strong>${H(ko)}</strong>${sub ? `<span>${H(sub)}</span>` : ''}</div>`;
    document.body.append(el);
    whoosh();
    setTimeout(() => el.remove(), 2400);
  }

  /* ---------- 상태가 바뀔 때 (모든 탭에서 불린다): 진입 · 귀환 · 경계 단계 컷인, 화면 넘기기 ---------- */
  function onState() {
    try {
      retSync();
    } catch (e) {}
    try {
      if (DG.ppDraw && document.querySelector('#dgPl')) DG.ppDraw();
      else DG.ppDraw = null;
    } catch (e) {}
    window.OM_DGAL.draw();
    const d = cur(),
      s = { room: ST().room, mode: d ? 'dungeon' : '', did: d ? d.id : '', al: d ? clamp(+d.al || 0, 0, 100) : 0 },
      p = DG.prev;
    DG.prev = s;
    {
      const sg = JSON.stringify(D0());
      if (DG.edOpen && sg !== DG.edSig && !DG.drag && !typingInModal()) edDraw();
      DG.edSig = sg;
    }
    if (!p || p.room !== s.room) return; /* 방에 막 들어온 첫 상태: 컷인 없음 */
    if (p.mode !== s.mode || p.did !== s.did) {
      DG.sel = '';
      if (s.mode === 'dungeon') {
        cut('INFILTRATION', '던전 진입', d.n || '', '');
        try {
          A().goView('rp');
        } catch (e) {}
      } /* 탐색은 RP 무대에서 (방 화면이 배경) — 큰 지도는 던전 탭 */ else {
        cut('ESCAPE', '던전 귀환', '무대로 돌아왔다', 'out');
        try {
          if (A().view === 'dungeon' && !gm()) A().goView('');
        } catch (e) {}
      }
      return;
    }
    if (s.mode === 'dungeon' && alOn(d)) {
      const rule = alRule(d),
        a = AR.lvOf(rule, p.al),
        b = AR.lvOf(rule, s.al);
      if (b > a)
        cut('SECURITY', b === 4 ? '강제 퇴출' : '경계도 ' + rule.lv[b].name, `${s.al}% · ${AR.levelText(rule, b)}`, b === 4 ? 'lock' : 'warn');
    }
  }
  const typingInModal = () => {
    const a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('.dg-ed'));
  };

  /* ---------- 클릭 (탭 화면) ---------- */
  function startOptions(d) {
    const rs = R(d),
      o = [];
    if (d.st && rs[d.st]) o.push([d.st, '입구에서 시작']);
    Object.entries(rs).forEach(([id, r]) => {
      if (r.t === 'safe' && r.s && id !== d.st) o.push([id, '세이프룸 · ' + (r.n || '')]);
    });
    if (d.at && rs[d.at] && !o.some(x => x[0] === d.at)) o.push([d.at, '지난 위치에서 이어서']);
    if (!o.length) {
      const f = Object.keys(rs)[0];
      if (f) o.push([f, '첫 방에서 시작']);
    }
    return o;
  }
  function bindRoot(el) {
    if (el._dgBound) return;
    el._dgBound = 1;
    el.addEventListener('click', e => {
      const cb = e.target.closest('[data-dgcard]');
      if (cb && el.contains(cb)) {
        e.stopPropagation();
        return useCard(cb.dataset.dgcard);
      }
      const pm = e.target.closest('[data-pm]');
      if (pm && el.contains(pm) && pm.closest('#dgRoot')) {
        e.stopPropagation();
        return monEdit(pm.dataset.pm);
      }
      const pl = e.target.closest('[data-dgpool]');
      if (pl && el.contains(pl) && pl.closest('#dgRoot')) {
        e.stopPropagation();
        return poolMgr(pl.dataset.dgpool);
      }
      const od = e.target.closest('[data-ordm]');
      if (od && el.contains(od) && od.closest('#dgRoot')) {
        e.stopPropagation();
        return ordMgr(od.dataset.ordm);
      }
      const w = e.target.closest('[data-walk]');
      if (w && el.contains(w) && w.closest('#dgRoot')) {
        return walkPick(w.dataset.walk);
      }
      const b = e.target.closest('[data-a]');
      if (!b || !el.contains(b) || !b.closest('#dgRoot,.dg-idle')) return;
      act(b.dataset.a, b);
    });
  }
  async function act(k, b) {
    const d = cur();
    const v = b.dataset.v;
    if (k === 'pick') {
      DG.sel = v;
      return A().renderScene();
    }
    if (k === 'torp') {
      try {
        A().goView('rp');
      } catch (e) {}
      return;
    }
    if (k === 'walk') return walkPick(v);
    if (k === 'detail') return openDetail(v);
    if (k === 'alwin') return alOpen();
    if (!gm()) return;
    if (k === 'ptset' && d) return ptSet(d);
    if (k === 'manage') {
      if (d) DG.ed = d.id;
      return openEd();
    }
    if (k === 'enter') {
      const id = v,
        s = b.dataset.s,
        dd = all()[id];
      if (!dd || !R(dd)[s]) return;
      return enter(id, s, '', true);
    }
    if (!d) return;
    if (k === 'exit') {
      if (confirm('던전에서 나와 모두를 무대로 돌려보낼까?') && (await upd({ 'field/mode': '', 'field/t': Date.now() })))
        notice(`🏠 던전에서 나왔다 — ${d.n || '던전'}`);
      return;
    }
    if (k === 'gundo') {
      const G = window.OM_DG_GIM;
      if (G && confirm('가장 최근 던전 기믹이 바꾼 것(상태 단계 · 4식 6령 · 동행 HP · 경계도 · 표식)을 전 값으로 되돌릴까?')) await G.undoLast(d.id);
      return;
    }
    if (k === 'kick') {
      if (await upd({ 'field/mode': '', 'field/t': Date.now() })) notice(`[${d.n || '던전'}] 경계도 100% — 강제 퇴출. 이번 탐색은 여기까지.`);
      return;
    }
    if (k === 'move') {
      if (!R(d)[v]) return;
      const p = P0(d.id);
      const first = !R(d)[v].s && R(d)[v].t !== 'entry';
      const from = d.at;
      if (from && from !== v) await gimLeave(d, from);
      if (await upd({ [p + 'at']: v, [p + 'r/' + v + '/s']: 1 })) {
        DG.sel = v;
        notice(`[${d.n || '던전'}] ▶ ${ro(R(d)[v].n || ty(R(d)[v].t).k)} 이동`);
        /* 11-04: 처음 들어가는 방마다 경계도 +5 · 11-05 은열쇠 「길잡이 표식」(d.guide) 이면 이번 한 번은 안 오름 */ if (first && alOn(d)) {
          if (d.guide) {
            await upd({ [p + 'guide']: null });
            notice(`[${d.n || '던전'}] 🗝 길잡이 표식 — 경계도가 오르지 않았다`);
          } else await alAdd(alRule(d).room, '새 방');
        }
        if (first) await gimEvent('room', { rid: v });
        await gimEvent('move', { rid: v });
      }
      return;
    }
    if (k === 'seen') {
      const r = R(d)[v];
      if (r) upd({ [P0(d.id) + 'r/' + v + '/s']: r.s ? null : 1 });
      return;
    }
    if (k === 'clear') {
      const r = R(d)[v];
      if (r) upd({ [P0(d.id) + 'r/' + v + '/c']: r.c ? null : 1 });
      return;
    }
    if (k === 'nav') {
      const n = nbrs(d, d.at).filter(id => !R(d)[id].s);
      if (!n.length) return A().toast('주변에 새로 밝힐 방이 없다');
      const o = {};
      n.forEach(id => (o[P0(d.id) + 'r/' + id + '/s'] = 1));
      if (await upd(o)) notice(`[${d.n || '던전'}] 📡 주변 방 ${n.length}곳이 지도에 드러났다`);
      return;
    }
    if (k === 'al') {
      const delta = +v || 0,
        why = b.dataset.w || '';
      const before = clamp(+d.al || 0, 0, 100),
        after = clamp(before + delta, 0, 100);
      if (after === before) return;
      if (await upd({ [P0(d.id) + 'al']: after }))
        notice(`[${d.n || '던전'}] 경계도 ${after > before ? '+' : ''}${after - before}${why ? ' (' + why + ')' : ''} → ${after}%`);
      return;
    }
    if (k === 'ev') {
      const id = DG.sel || d.at;
      if (v === 'sk') return skOffer(d, id);
      if (v === 'clue') return showClue(d, id);
      if (v === 'rest') return restHere(d, id);
      if (v === 'restreset') return upd({ [P0(d.id) + 'r/' + id + '/ru']: null });
      return;
    }
    if (k === 'enc') {
      const r = R(d)[d.at] || {},
        head = `[${d.n || '던전'} · ${r.n || ty(r.t).k}] `;
      if (v === 'spot') {
        const spot = alRule(d).spot;
        const after = clamp((+d.al || 0) + spot, 0, 100);
        if (await upd({ [P0(d.id) + 'al']: after })) notice(head + `⚠ 들켰다! 경계도 ${AR.sgn(spot)} → ${after}%`);
        return;
      }
      if (v === 'wild') return startEnc(d);
      if (v === 'battle') {
        const e = encLive(r, true) && encOf(r);
        if (e && e.t) return startEnc(d);
        notice(head + '⚔ 조우! 배틀을 시작한다.');
        await A().set(['scene'], 'battle');
        try {
          A().goView('battle');
        } catch (e) {}
        return;
      }
    }
  }

  /* ---------- 편집기 (위에서 본 배치 · 플레이 화면에서는 입체로) ---------- */
  const edD = () => {
    const d = all()[DG.ed];
    return d ? Object.assign({}, d, { id: DG.ed }) : null;
  };
  /* 12-23: 휴대폰 폭에서는 편집 지도의 방 이름이 서로 덮인다 — 고른 방은 옆 칸에 온 이름이 나오니 지도에서는 줄여 쓴다 */
  const edLabel = n => (isNarrow() && n.length > 6 ? n.slice(0, 5) + '…' : n);
  function edSVG(d) {
    const rs = R(d);
    const ln = links(d)
      .map(
        ([a, b]) =>
          `<line class="dg-ed-ln" data-a1="${H(a)}" data-b1="${H(b)}" x1="${+rs[a].x || 0}" y1="${+rs[a].y || 0}" x2="${+rs[b].x || 0}" y2="${+rs[b].y || 0}"/>`
      )
      .join('');
    const nd = Object.entries(rs)
      .map(([id, r]) => {
        const t = ty(r.t);
        return `<g class="dg-ed-node${id === DG.edSel ? ' on' : ''}${id === DG.edFrom ? ' lf' : ''}${r.s ? '' : ' hid'}" data-r="${H(id)}" transform="translate(${+r.x || 0} ${+r.y || 0})"><circle r="28" fill="${t.c}"/><text>${t.ic}</text><text class="nm" y="46">${H(edLabel(r.n || t.k))}</text>${id === d.st ? '<text class="st" y="-40">START</text>' : ''}</g>`;
      })
      .join('');
    let grid = '';
    for (let x = 50; x < 1000; x += 50) grid += `M${x} 0V640`;
    for (let y = 50; y < 640; y += 50) grid += `M0 ${y}H1000`;
    return `<svg class="dg-ed-svg${DG.edMode === 'link' ? ' link' : ''}" id="dgEdSvg" viewBox="0 0 1000 640"><path d="${grid}" stroke="rgba(120,150,220,.08)"/>${ln}${nd}</svg>`;
  }
  /* ---------- JSON 가져오기 · 내보내기 (10-28) ---------- */
  const DG_ROOM_MAX = 60,
    DG_LINK_MAX = 240;
  const sKey = k =>
    String(k == null ? '' : k)
      .replace(/[^A-Za-z0-9_]/g, '')
      .slice(0, 12);
  const sTxt = (v, n) => (v == null ? '' : String(v).slice(0, n));
  /* ---------- 10-31 망령 「1. 야생 시트도 같이」: 시뮬 toWebtool 의 방 w (야생 시트 설계: 종 · 타입 · 종족값 · 특성 · 기술 · 포텐셜) ----------
    가져올 때 방 시트에 야생 트레이너 · 포켓몬을 만들어 r.e 로 잇는다. 내보낼 때는 r.e 의 시트를 w 로 다시 적어 다른 방에서도 그대로 만든다.
    『와일드』(×1.25) · 『와일드 보스』(×1.5) · 「레이드 배틀 : N」 은 포텐셜로 실려 배틀이 그대로 건다 */
  function wNorm(w) {
    if (!w || typeof w !== 'object' || !Array.isArray(w.mons)) return null;
    const mons = w.mons
      .slice(0, 6)
      .filter(m => m && m.name)
      .map(m => {
        const b = (Array.isArray(m.base) ? m.base : []).slice(0, 6).map(v => clamp(Math.round(+v || 0), 1, 255));
        while (b.length < 6) b.push(60);
        const o = {
          name: sTxt(m.name, 30),
          t1: sTxt(m.t1 || '-', 8),
          t2: sTxt(m.t2 || '-', 8),
          base: b,
          ability: sTxt(m.ability || '', 30),
          abilityEff: sTxt(m.abilityEff || '', 600),
          item: sTxt(m.item || '', 30),
          moves: (Array.isArray(m.moves) ? m.moves : [])
            .slice(0, 8)
            .map(x => sTxt(typeof x === 'string' ? x : x && x.name, 30))
            .filter(Boolean),
          pride: sTxt(m.pride || 'C', 4),
          dist: clamp(Math.round(+m.dist || 0), -30, 60),
          boss: !!m.boss,
          pots: (Array.isArray(m.pots) ? m.pots : [])
            .slice(0, 6)
            .map(x => sTxt(typeof x === 'string' ? x : x && x.name, 30).replace(/『|』/g, ''))
            .filter(Boolean)
        };
        if (m.auto && typeof m.auto === 'object' && JSON.stringify(m.auto).length < 4000) o.auto = JSON.parse(JSON.stringify(m.auto));
        if (m.image && /^https?:\/\//.test(String(m.image))) o.image = sTxt(m.image, 600);
        /* 11-04 『야생 포텐셜』 = 야생 포켓몬의 전용 (excl · exclX) — 던전 JSON 가져오기 · 내보내기에 싣는다 */ {
          const ex = [m.excl, ...(Array.isArray(m.exclX) ? m.exclX : []), m.wp, ...(Array.isArray(m.gye) ? m.gye : [])]
            .filter(x => x && x.name)
            .slice(0, 8)
            .map(x => {
              const q = { name: sTxt(x.name, 30).replace(/『|』/g, ''), eff: String(x.eff || '').slice(0, 1200) };
              return q;
            });
          if (ex.length) {
            o.excl = ex[0];
            if (ex.length > 1) o.exclX = ex.slice(1);
          }
        }
        if (!o.pots.some(x => /^와일드( 보스)?$/.test(x))) o.pots.unshift(o.boss ? '와일드 보스' : '와일드');
        return o;
      });
    return mons.length ? { name: sTxt(w.name, 40) || '야생', rank: ['D', 'C', 'B', 'A'].includes(w.rank) ? w.rank : 'C', mons } : null;
  }
  function wBuild(w, tid) {
    const I = window.OM_IMPORT;
    if (!I || !I.trainer || !I.pokemon) throw new Error('가져오기 엔진(OM_IMPORT)이 없다');
    const tr = I.trainer({ id: tid, data: { name: w.name, kind: 'npc', ranks: { 육성: w.rank || 'C', 지시: 'D', 통솔: 'D', 능력: 'D' }, pids: [] } });
    tr.id = tid;
    tr.name = w.name;
    tr.kind = 'npc';
    tr.wild = true;
    tr.src = 'sim';
    Object.assign(tr, window.OM_ORDERS.wildOrders(tr));
    tr.pids = [];
    const mons = {};
    w.mons.forEach((s0, i) => {
      const id = tid + 'm' + i;
      const x = I.pokemon(
        {
          id,
          data: {
            name: s0.name,
            t1: s0.t1,
            t2: s0.t2,
            base: s0.base.slice(),
            ability: s0.ability,
            item: s0.item,
            moves: s0.moves.map(n => ({ name: n })),
            pride: s0.pride,
            dist: s0.dist,
            pots: s0.pots.slice()
          }
        },
        tr
      );
      x.id = id;
      x.tid = tid;
      if (s0.abilityEff) x.abilityEff = s0.abilityEff;
      if (s0.excl) x.excl = Object.assign({}, s0.excl);
      if (s0.exclX) x.exclX = s0.exclX.map(e => Object.assign({}, e));
      if (s0.auto) x.auto = Object.assign({}, x.auto || {}, s0.auto);
      if (s0.image) x.image = s0.image;
      x.boss = !!s0.boss;
      x.role = s0.pots.find(p => /^와일드( 보스)?$/.test(p)) || x.role || '';
      if (x.hp) x.hp.cur = x.hp.max;
      mons[id] = JSON.parse(JSON.stringify(x));
      tr.pids.push(id);
    });
    return { tr: JSON.parse(JSON.stringify(tr)), mons };
  }
  function wOut(tid) {
    const T = RO().trainers || {},
      M = RO().mons || {};
    const t = T[tid];
    if (!t) return null;
    const ms = (t.pids || []).map(id => M[id]).filter(Boolean);
    if (!ms.length) return null;
    return {
      name: t.name || '야생',
      rank: (t.ranks || {}).육성 || 'C',
      mons: ms.slice(0, 6).map(m => {
        const tk = m.typesKo || [];
        const o = {
          name: m.species || m.name,
          t1: tk[0] || '-',
          t2: tk[1] || '-',
          base: (m.base0 || m.base || []).slice(0, 6),
          ability: m.ability || '',
          abilityEff: m.abilityEff || '',
          item: m.item || '',
          moves: (m.moves || []).map(v => v && v.name).filter(n => n && n !== '발버둥'),
          pride: m.pride || 'C',
          dist: +(m.mkDist ?? m.dist) || 0,
          boss: !!m.boss,
          pots: (m.pots || []).map(p => p && p.name).filter(Boolean)
        };
        if (m.auto && Object.keys(m.auto).length) o.auto = m.auto;
        if (m.image) o.image = m.image;
        if (m.excl && m.excl.name) o.excl = { name: m.excl.name, eff: m.excl.eff || '' };
        const xx = (m.exclX || []).filter(e => e && e.name);
        if (xx.length) o.exclX = xx.map(e => ({ name: e.name, eff: e.eff || '' }));
        return o;
      })
    };
  }
  /* 11-16 제작기 「던전 생성」의 야생 시트 = 제작기 트레이너 → 방 시트의 야생 트레이너 (제작기 포켓몬 시트를 그대로 — 전용 · 포텐셜 효과 · 소켓까지). 보스 = 포텐셜 「와일드 보스」 */
  /* 12-05 망령 「수로 시트 정리 — 1(뒤틀림 하나로)」: 야생 트레이너 하나(뒤틀림 8체)를 여러 방에 나눠 잇는다 — 세션 노트 roomMons 와 같은 뜻 (방의 mkp 포켓몬만, 그 순서대로) */
  function mkpNorm(L) {
    return (Array.isArray(L) ? L : []).filter(s => typeof s === 'string' && /^[\w-]{3,40}$/.test(s)).slice(0, 6);
  }
  function mkpPick(mons, mkp) {
    const L = mkpNorm(mkp);
    return L.length ? L.map(id => mons.find(m => m && m.id === id)).filter(Boolean) : mons;
  }
  async function wFromMaker(mk, rid, ops, did, mkp) {
    const I = window.OM_IMPORT,
      DB = window.OM_STORE;
    if (!I || !I.party) throw new Error('가져오기 엔진(OM_IMPORT)이 없다');
    if (!DB || !DB.makerParty) throw new Error('제작기 읽기(makerParty)가 없다');
    const P = await DB.makerParty(mk);
    if (!P || !P.trainer) return '';
    const { trainer: t0, mons: all } = I.party(P.trainer, P.pokemon || []);
    const mons = mkpPick(all, mkp);
    if (!mons.length) return '';
    const T = RO().trainers || {};
    let tid;
    do
      tid =
        'wd' +
        String(rid || '')
          .replace(/[^\w]/g, '')
          .slice(0, 5) +
        Math.random().toString(36).slice(2, 5);
    while (T[tid] || ops.some(o => o[0][2] === tid));
    const tr = JSON.parse(JSON.stringify(t0));
    tr.id = tid;
    tr.kind = 'npc';
    tr.wild = true;
    tr.src = 'maker';
    tr.mkId = mk;
    if (mkpNorm(mkp).length) tr.mkp = mkpNorm(mkp);
    Object.assign(tr, window.OM_ORDERS.wildOrders(tr));
    tr.pids = [];
    if (did) tr.wdg = did;
    mons.slice(0, 6).forEach((x0, i) => {
      const x = JSON.parse(JSON.stringify(x0));
      const id = tid + 'm' + i;
      x.id = id;
      x.tid = tid;
      const pn = (x.pots || []).map(p => p && p.name).filter(Boolean);
      x.boss = pn.includes('와일드 보스');
      x.role = pn.find(n => /^와일드( 보스)?$/.test(n)) || x.role || '';
      if (x.hp) x.hp.cur = x.hp.max;
      ops.push([['roster', 'mons', id], x]);
      tr.pids.push(id);
    });
    ops.push([['roster', 'trainers', tid], tr]);
    return tid;
  }
  /* 방 시트에 야생을 만든다 → 만든 트레이너 id (ops 에 쓰기 목록을 더한다) */
  /* 11-04 망령 「가」: 야생 시트는 「던전 소속」 — tr.wdg = 던전 id. 던전을 지우면 같이 지운다 · 관계도 · 화자 줄 · 휴대폰 · 노트는 t.wild 로 거른다 */
  function wMake(w, rid, ops, did) {
    const T = RO().trainers || {};
    let tid;
    do
      tid =
        'wd' +
        String(rid || '')
          .replace(/[^\w]/g, '')
          .slice(0, 5) +
        Math.random().toString(36).slice(2, 5);
    while (T[tid] || ops.some(o => o[0][2] === tid));
    const b = wBuild(w, tid);
    if (did) b.tr.wdg = did;
    ops.push([['roster', 'trainers', tid], b.tr]);
    for (const [id, m] of Object.entries(b.mons)) ops.push([['roster', 'mons', id], m]);
    return tid;
  }
  /* 던전의 야생 시트: 그 던전 방이 가리키는 t.wild 시트 + wdg 가 그 던전인 것 (다른 던전이 쓰는 것은 뺀다) */
  function wildOf(did) {
    const T = RO().trainers || {};
    const L = all();
    const used = new Set();
    for (const [id, d] of Object.entries(L)) if (id !== did) for (const r of Object.values(R(d))) if (r && r.e) used.add(r.e);
    const mine = new Set();
    const d = L[did];
    if (d) for (const r of Object.values(R(d))) if (r && r.e && T[r.e] && T[r.e].wild) mine.add(r.e);
    for (const t of Object.values(T)) if (t && t.wild && t.wdg === did) mine.add(t.id);
    return [...mine].filter(id => !used.has(id));
  }
  /* 어느 던전도 가리키지 않는 야생 시트 */
  function wildOrphans() {
    const T = RO().trainers || {};
    const used = new Set();
    for (const d of Object.values(all())) for (const r of Object.values(R(d))) if (r && r.e) used.add(r.e);
    return Object.values(T)
      .filter(t => t && t.wild && !used.has(t.id))
      .map(t => t.id);
  }
  /* 야생 시트 지우기 — 시트 · 그 포켓몬 · 화자 칩/폴더 · 관계도 노드 · 은열쇠 칸. 배틀에 나가 있는 것은 남긴다. 돌려줌: 지운 수 */
  async function wildDrop(ids) {
    const S = A().ST.state;
    const T = RO().trainers || {},
      M = RO().mons || {};
    const inB = new Set(Object.keys((S.battle || {}).trainers || {}));
    const go = ids.filter(id => T[id] && !inB.has(id));
    if (!go.length) return 0;
    const ops = [];
    const names = new Set();
    const pms = new Set();
    for (const id of go) {
      names.add('as:' + T[id].name);
      ops.push([['roster', 'trainers', id], null]);
      for (const [mid, m] of Object.entries(M))
        if (m && m.tid === id) {
          ops.push([['roster', 'mons', mid], null]);
          pms.add('pm:' + mid);
        }
      if (((S.graph || {}).nodes || {})['t_' + id]) ops.push([['graph', 'nodes', 't_' + id], null]);
      if (((S.sk3 || {}).h || {})[id]) ops.push([['sk3', 'h', id], null]);
    }
    const sp = (S.rp || {}).spk;
    if (sp && sp.folders) {
      const gone = k => names.has(k) || pms.has(k);
      const C = { order: (sp.order || []).filter(k => !gone(k)), folders: {}, hidden: Object.assign({}, sp.hidden || {}) };
      for (const [fid, f] of Object.entries(sp.folders)) {
        if (!f) continue;
        const keys = (f.keys || []).filter(k => !gone(k));
        if ((f.wd || go.includes(f.tid)) && !keys.length) {
          C.order = C.order.filter(x => x !== 'f:' + fid);
          continue;
        }
        C.folders[fid] = Object.assign({}, f, { keys });
      }
      for (const k of Object.keys(C.hidden)) if (gone(k)) delete C.hidden[k];
      ops.push([['rp', 'spk'], C]);
    }
    if (!(await A().setMany(ops))) return 0;
    return go.length;
  }
  function dgNorm(src, warn) {
    if (!src || typeof src !== 'object' || Array.isArray(src)) throw new Error('던전 하나는 { } 객체여야 한다');
    const r0 = src.r && typeof src.r === 'object' ? src.r : null;
    if (!r0 || !Object.keys(r0).length) throw new Error('방(r)이 없다');
    const ks = Object.keys(r0);
    if (ks.length > DG_ROOM_MAX) throw new Error(`방이 너무 많다 (${ks.length} > ${DG_ROOM_MAX})`);
    const map = {},
      used = new Set(),
      r = {};
    const rk = new Set(RKO.map(x => x[0]));
    const tr = RO().trainers || {};
    ks.forEach((k, i) => {
      let id = sKey(k);
      if (!id || used.has(id)) {
        do id = 'r' + Math.random().toString(36).slice(2, 6);
        while (used.has(id));
      }
      used.add(id);
      map[k] = id;
      const x = r0[k] || {};
      const o = { n: sTxt(x.n, 40) || '방 ' + (i + 1), t: TY[x.t] ? x.t : 'room' };
      if (!TY[x.t] && x.t) warn.push(`「${o.n}」 종류 ${x.t} → 통로`);
      const cx = +x.x,
        cy = +x.y;
      o.x = Number.isFinite(cx) ? clamp(Math.round(cx), 30, 970) : clamp(110 + (i % 6) * 160, 30, 970);
      o.y = Number.isFinite(cy) ? clamp(Math.round(cy), 30, 600) : clamp(80 + Math.floor(i / 6) * 170, 30, 600);
      if (x.m) o.m = sTxt(x.m, 1200);
      if (x.b && /^https?:\/\//.test(String(x.b))) o.b = sTxt(x.b, 600);
      if (+x.s) o.s = 1;
      if (x.sk && typeof x.sk === 'object') {
        const k2 = x.sk;
        const sk = {
          label: sTxt(k2.label || k2.name, 60),
          stat: ['지시', '육성', '통솔', '능력'].includes(k2.stat) ? k2.stat : '지시',
          mode: k2.mode === 'inou' ? 'inou' : 'skill',
          target: clamp(Math.round(+k2.target || 7), 2, 20)
        };
        if (k2.name) sk.name = sTxt(k2.name, 60);
        for (const f of ['step', 'twice', 'pm']) if (+k2[f]) sk[f] = +k2[f];
        if (['easy', 'normal', 'hard', 'vhard'].includes(k2.auto)) sk.auto = k2.auto;
        if (+k2.v >= 4) {
          sk.v = 4;
          sk.base = clamp(Math.round(+k2.base || 0), 0, 5);
          if (+k2.noStep) sk.noStep = 1;
          if (k2.scene === 'rp' || k2.scene === 'solo') sk.scene = k2.scene;
          if (k2.who === 'rep' || k2.who === 'all') sk.who = k2.who;
          if (k2.fit && typeof k2.fit === 'object')
            sk.fit = {
              types: (k2.fit.types || []).slice(0, 8).map(x => sTxt(x, 10)),
              moves: (k2.fit.moves || []).slice(0, 8).map(x => sTxt(x, 30)),
              abil: (k2.fit.abil || []).slice(0, 8).map(x => sTxt(x, 30)),
              etc: sTxt(k2.fit.etc || '', 60)
            };
          if (+k2.npcMod) sk.npcMod = Math.round(+k2.npcMod);
          if (k2.npcDef === 'pc') sk.npcDef = 'pc';
        }
        if (k2.npc) sk.npc = sTxt(k2.npc, 40);
        if (k2.pen && typeof k2.pen === 'object') sk.pen = JSON.parse(JSON.stringify(k2.pen));
        /* 11-04: 성공 보상 · 대성공 이득도 싣는다 (옛 방은 메모의 「대성공: 경계도 −N」에서) */ for (const g of ['gain', 'gainCrit'])
          if (k2[g] && typeof k2[g] === 'object') sk[g] = { al: Math.round(+k2[g].al || 0), memo: sTxt(k2[g].memo || '', 60) };
        if (!sk.gainCrit) {
          const mm = String(x.m || '').match(/대성공\s*:?\s*경계도\s*[−-]\s*(\d+)/);
          if (mm) sk.gainCrit = { al: -+mm[1], memo: '대성공 — 기척을 지웠다' };
        }
        o.sk = sk;
      }
      if (x.rk && rk.has(x.rk)) o.rk = x.rk;
      if (+x.rmany) o.rmany = 1;
      if (x.cl && typeof x.cl === 'object') {
        const c = { t: sTxt(x.cl.t, 60), d: sTxt(x.cl.d, 1200) };
        if (x.cl.img && /^https?:\/\//.test(String(x.cl.img))) c.img = sTxt(x.cl.img, 600);
        if (c.t || c.d) o.cl = c;
      }
      if (x.e) {
        if (tr[x.e]) {
          o.e = String(x.e);
          if (+x.eh) o.eh = 1;
        } else if (!x.w) warn.push(`「${o.n}」 야생 무리 ${x.e} 는 이 방 시트에 없어서 뺐다 (GM 메모를 보고 배치)`);
      }
      if (!o.e && typeof x.mk === 'string' && /^[\w-]{3,40}$/.test(x.mk)) {
        o.mk = x.mk;
        if (+x.eh) o.eh = 1;
        const mkp = mkpNorm(x.mkp);
        if (mkp.length) o.mkp = mkp;
      } /* 11-16 제작기 던전 생성: 야생 시트 = 제작기 트레이너 (가져오기가 읽어 만든다) · 12-05 mkp = 그 트레이너의 포켓몬 중 이 방 몫 */
      if (!o.e && x.w) {
        const w = wNorm(x.w);
        if (w) {
          o.w = w;
          if (+x.eh) o.eh = 1;
        }
      } /* 10-31: 야생 시트 설계 — 가져오기(dgImport)가 시트를 만들고 e 로 바꾼다 */
      for (const f of ['aw', 'alo'])
        if (x[f] != null && x[f] !== '' && Number.isFinite(+x[f]))
          o[f] = clamp(Math.round(+x[f]), -100, 100); /* 10-31 망령 「배틀 승/패 경계도를 전투마다」 */
      {
        const w = x.rw || x.reward;
        if (w && typeof w === 'object') {
          const q = {};
          if (w.flag) q.flag = sKey(String(w.flag)) || sTxt(w.flag, 20);
          if (w.memo || w.scenario) q.memo = sTxt(w.memo || w.scenario, 200);
          if (q.flag || q.memo) o.rw = q;
        }
      } /* 11-04 곁방 보상 표식 (던전 기믹을 끈다) */
      r[id] = o;
    });
    const l = {};
    let nl = 0;
    for (const k of Object.keys(src.l || {})) {
      const [a, b] = String(k).split('~');
      const A1 = map[a],
        B1 = map[b];
      if (!A1 || !B1 || A1 === B1) continue;
      l[lk(A1, B1)] = 1;
      if (++nl > DG_LINK_MAX) throw new Error('통로가 너무 많다');
    }
    let st = map[src.st];
    if (!st) {
      st = Object.keys(r).find(id => r[id].t === 'entry') || Object.keys(r)[0];
      if (src.st) warn.push('시작 방(st)이 없어서 ' + r[st].n + ' 으로');
    }
    const d = { n: sTxt(src.n, 60) || '가져온 던전', al: 0, st, r, l };
    if (src.o) d.o = sTxt(src.o, 60);
    if (src.a) d.a = sTxt(src.a, 60);
    if (src.d) d.d = sTxt(src.d, 60);
    /* 11-04 던전 기믹 d.gim (노트 27 · 시뮬 dungeon.js gimRun 과 같은 틀) */ {
      const GG = window.OM_DG_GIM;
      if (Array.isArray(src.gim)) {
        const G = GG ? GG.norm(src.gim) : gimNorm(src.gim);
        if (G.length) d.gim = G;
      }
      if (GG && Array.isArray(src.mq)) {
        const M = GG.mqNorm(src.mq);
        if (M.length) d.mq = M;
      }
      if (+src.depth === 3 || +src.depth === 4) d.depth = +src.depth;
    }
    {
      const fe = feNorm(src.fe);
      if (fe) d.fe = fe;
    }
    const wn = Math.round(+src.wn);
    if (wn >= 1 && wn <= 3 && wn !== 2) d.wn = wn;
    if (+src.noal) d.noal = 1;
    {
      const alr = AR.clean(src.alr);
      if (alr) d.alr = alr;
    }
    for (const f of ['aw', 'alo']) if (src[f] != null && src[f] !== '' && Number.isFinite(+src[f])) d[f] = clamp(Math.round(+src[f]), -100, 100);
    {
      const RU = (src.gen && src.gen.rules) || {};
      if (d.aw == null && Number.isFinite(+RU.alBattle) && RU.alBattle != null) d.aw = clamp(Math.round(+RU.alBattle), -100, 100);
      if (d.alo == null && Number.isFinite(+RU.alLose) && RU.alLose != null) d.alo = clamp(Math.round(+RU.alLose), -100, 100);
    } /* 10-31: 시뮬 규칙의 승패 경계도를 던전 기본값으로 */
    if (src.gen && typeof src.gen === 'object')
      d.src = JSON.parse(JSON.stringify({ tier: src.gen.tier || '', seed: src.gen.seed || '', theme: src.gen.theme || '' }));
    /* 통로로 안 이어진 방 알림 */ const seen = new Set([st]),
      q = [st];
    const adj = {};
    Object.keys(l).forEach(k => {
      const [a, b] = k.split('~');
      (adj[a] = adj[a] || []).push(b);
      (adj[b] = adj[b] || []).push(a);
    });
    while (q.length) {
      const c = q.shift();
      for (const n of adj[c] || [])
        if (!seen.has(n)) {
          seen.add(n);
          q.push(n);
        }
    }
    const lone = Object.keys(r).filter(id => !seen.has(id));
    if (lone.length) warn.push(`시작 방에서 못 가는 방 ${lone.length}개: ${lone.map(id => r[id].n).join(', ')}`);
    return d;
  }
  /* 11-16 망령 「필드 효과 칸 따로 — 필드 효과는 필드 효과지」 → 08:51 「트레이너가 전개하는 필드랑 비슷한 것」: d.fe = 필드 전개 칸 하나
    {type 0 필드|1 스타디움|2 이계, name, loc, img, eff(한 줄에 하나), count(지속 턴 · 0/−1 = 무한), color(타입 en), h 0|1|2, auto(필드 구문 — 있으면 그대로)}
    미궁 포텐셜과 따로(템플릿 개수에 안 셈). 이 던전의 조우마다 배틀 시작 때 야생 쪽이 전개한 것처럼 state.battle.field.stage 로 깔린다(stage_ui put 과 같은 꼴) */
  const FE_K = ['필드', '스타디움', '이계'],
    FE_TY = [
      ['', '—'],
      ['Normal', '노말'],
      ['Fire', '불꽃'],
      ['Water', '물'],
      ['Electric', '전기'],
      ['Grass', '풀'],
      ['Ice', '얼음'],
      ['Fighting', '격투'],
      ['Poison', '독'],
      ['Ground', '땅'],
      ['Flying', '비행'],
      ['Psychic', '에스퍼'],
      ['Bug', '벌레'],
      ['Rock', '바위'],
      ['Ghost', '고스트'],
      ['Dragon', '드래곤'],
      ['Dark', '악'],
      ['Steel', '강철'],
      ['Fairy', '페어리']
    ];
  function feNorm(x) {
    if (!x || typeof x !== 'object') return null;
    const nm = sTxt(x.name || '', 30)
      .replace(/[《》『』]/g, '')
      .replace(/^(이계|필드|스타디움)\//, '');
    if (!nm) return null;
    const o = { type: [0, 1, 2].includes(+x.type) ? +x.type : 0, name: nm };
    const loc = sTxt(x.loc || '', 40),
      img = sTxt(x.img || '', 600),
      eff = String(x.eff || '')
        .slice(0, 1500)
        .trim();
    if (loc) o.loc = loc;
    if (img) o.img = img;
    if (eff) o.eff = eff;
    const c = Math.round(+x.count);
    if (c > 0) o.count = Math.min(c, 99);
    if (FE_TY.some(t => t[0] && t[0] === x.color)) o.color = x.color;
    if ([1, 2].includes(+x.h)) o.h = +x.h;
    if (x.auto && typeof x.auto === 'object' && JSON.stringify(x.auto).length < 6000) o.auto = JSON.parse(JSON.stringify(x.auto));
    return o;
  }
  const feKey = fe => FE_K[fe.type || 0] + '/' + fe.name;
  /* 조우 배틀의 처음 필드 전개 (app.js encounter) — tid = 야생 트레이너 */
  function feField(did, tid, tname) {
    const d = all()[did];
    const fe = d && feNorm(d.fe);
    if (!fe) return null;
    const owner = tname || d.o || d.n || '던전';
    const s = {
      type: fe.type,
      name: fe.name,
      loc: fe.loc || '',
      img: fe.img || '',
      eff: fe.eff || '',
      color: fe.color || '',
      owner,
      count: fe.count > 0 ? fe.count : 1000,
      src: 'd:' + did,
      tid: tid || '',
      at: Date.now()
    };
    if (fe.auto) s.auto = fe.auto;
    if (fe.h && tid) {
      s.h = fe.h;
      s.hTid = tid;
    }
    const lines = [
      `◆ ${owner}의 《${feKey(fe)}》 전개 (던전 필드 효과)${fe.loc ? ' — ' + fe.loc : ''}${s.count >= 1000 ? ' · 무한' : ' · ' + s.count + '턴'}`,
      ...String(fe.eff || '')
        .split('\n')
        .map(x => x.trim())
        .filter(Boolean)
        .map(l => '· ' + l)
    ];
    if (s.h)
      lines.push(
        `◆ H — ${owner} · ${s.h === 1 ? '받지 않음 (그 파티는 이 필드의 효과를 받지 않는다)' : '상대 무효 (그 상대가 받는 효과는 무효 — H 편만 받는다)'}`
      );
    return { stage: s, fe, lines };
  }
  function feEdHTML(d) {
    const fe = feNorm(d.fe) || { type: 0 };
    const opt = (L, v) => L.map(([k, n]) => `<option value="${H(k)}" ${String(v ?? '') === String(k) ? 'selected' : ''}>${H(n)}</option>`).join('');
    return `<div class="dg-febox"><b>⛰ 필드 효과 <small class="dim">트레이너의 필드 전개와 같은 꼴 · 이 던전의 조우마다 배틀 시작 때 야생 쪽이 전개 · 미궁 포텐셜과 따로 · 이름을 비우면 없음</small></b>
   <div class="dg-fer"><label>종류<select data-dgfe="type">${opt(
     FE_K.map((k, i) => [i, k]),
     fe.type || 0
   )}</select></label><label style="flex:2">이름<input data-dgfe="name" value="${H(fe.name || '')}" placeholder="예: 젖은 지하 수로"></label><label>지역<input data-dgfe="loc" value="${H(fe.loc || '')}" placeholder="예: 론디니움"></label></div>
   <div class="dg-fer"><label>지속 턴<input type="number" min="0" max="99" data-dgfe="count" value="${H(fe.count || '')}" placeholder="비우면 무한"></label><label>타입 색<select data-dgfe="color">${opt(FE_TY, fe.color || '')}</select></label><label>H<select data-dgfe="h">${opt(
     [
       [0, '없음'],
       [1, '야생은 효과를 받지 않음'],
       [2, '야생의 상대가 받는 효과는 무효']
     ],
     fe.h || 0
   )}</select></label><label style="flex:2">배경 (주소 · 배경 이름)<input data-dgfe="img" value="${H(fe.img || '')}"></label></div>
   <label>효과 (한 줄에 하나)<textarea data-dgfe="eff" rows="3">${H(fe.eff || '')}</textarea></label>${fe.auto ? '<small class="dim">⚙ 필드 구문 있음 (JSON 으로 들어온 것 — 그대로 씀)</small>' : ''}</div>`;
  }
  function dgOut(d) {
    const r = {};
    for (const [id, x] of Object.entries(R(d))) {
      const o = Object.assign({}, x);
      delete o.c;
      delete o.cs;
      delete o.ru;
      if (o.e && !o.w) {
        try {
          const w = wOut(o.e);
          if (w) o.w = w;
        } catch (e) {}
      }
      r[id] = o;
    }
    const o = { n: d.n || '', st: d.st, r, l: Object.assign({}, d.l || {}) };
    for (const f of ['o', 'a', 'd', 'wn', 'noal', 'alr', 'src', 'aw', 'alo', 'gim', 'mq', 'depth', 'fe'])
      if (d[f] != null && d[f] !== '') o[f] = d[f];
    return o;
  } /* 10-31: 야생 시트도 w 로 같이 내보낸다 */
  async function dgImport(txt) {
    let j;
    try {
      j = JSON.parse(String(txt || '').trim());
    } catch (e) {
      throw new Error('JSON 을 읽지 못했다 — ' + e.message);
    }
    const list = Array.isArray(j) ? j : j && Array.isArray(j.dungeons) ? j.dungeons : [j];
    if (!list.length) throw new Error('비어 있다');
    if (list.length > 20) throw new Error('한 번에 20개까지');
    const warn = [],
      o = {};
    let last = '';
    list.forEach((x, i) => {
      const w = [];
      const d = dgNorm(x, w);
      const id = Math.random().toString(36).slice(2, 8);
      o['list/' + id] = d;
      last = id;
      w.forEach(t => warn.push((list.length > 1 ? `[${i + 1}] ` : '') + t));
    });
    /* 10-31 망령 「1. 야생 시트도 같이」: w 가 있는 방은 방 시트에 야생 트레이너를 만들어 잇는다 */
    {
      const ops = [];
      let nw = 0;
      for (const [lk, d] of Object.entries(o))
        for (const [rid, r] of Object.entries(d.r || {})) {
          if (!r.mk || r.e) continue;
          try {
            const tid = await wFromMaker(r.mk, rid, ops, lk.slice(5), r.mkp);
            delete r.mkp;
            if (tid) {
              r.e = tid;
              delete r.mk;
              delete r.w;
              nw++;
            } else {
              warn.push(`「${r.n}」 제작기 야생 시트(${r.mk})를 찾지 못했다`);
              delete r.mk;
            }
          } catch (e) {
            warn.push(`「${r.n}」 제작기 야생 시트를 못 읽었다 — ${e.message}`);
            delete r.mk;
          }
        }
      for (const [lk, d] of Object.entries(o))
        for (const [rid, r] of Object.entries(d.r || {})) {
          if (!r.w || r.e) continue;
          try {
            r.e = wMake(r.w, rid, ops, lk.slice(5));
            delete r.w;
            nw++;
          } catch (e) {
            warn.push(`「${r.n}」 야생 시트를 못 만들었다 — ${e.message}`);
          }
        }
      if (ops.length) {
        if (!(await A().setMany(ops))) throw new Error('야생 시트를 시트에 쓰지 못했다');
        warn.push(`야생 시트 ${nw}개를 시트 탭에 만들어 방에 배치했다`);
      }
    }
    if (!(await upd(o))) return null;
    return { n: list.length, last, warn };
  }

  /* 11-15 망령 「제작기에서 PL 들도 던전 생성」: 제작기 「던전」 탭에서 만든 던전(공유 DB kind 'dungeon', data.d = 이 가져오기 형식)을 목록으로 불러온다 */
  function mkListHTML() {
    const L = DG.mk;
    if (!L) return '<div class="dg-ed-ev" style="margin:0"><b>제작기에서 만든 던전</b> <span class="small dim">불러오는 중…</span></div>';
    if (L.err)
      return `<div class="dg-ed-ev" style="margin:0"><b>제작기에서 만든 던전</b> <span class="small dim">못 읽었다 — ${H(L.err)}</span> <button class="btn xs ghost" data-e="mkre">다시</button></div>`;
    const TN = { s1: '사건 1', s2: '사건 2', s3: '사건 3' };
    return `<div class="dg-ed-ev" style="margin:0"><b>제작기에서 만든 던전</b> <span class="small dim">${L.rows.length}개 · 제작기 「던전」 탭에서 만들고 고친다</span> <button class="btn xs ghost" data-e="mkre">새로 읽기</button>
   ${
     L.rows.length
       ? `<div style="display:flex;flex-direction:column;gap:4px;margin-top:6px">${L.rows
           .map(x => {
             const d = x.data.d || {};
             const nr = Object.keys(d.r || {}).length;
             return `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${H(d.n || '이름 없는 던전')}</b><span class="small dim">${H(TN[x.data.tier] || '')} · 방 ${nr} · ${H(x.data.ownerName || '이름 없음')}</span><span class="sp"></span><button class="btn xs pri" data-e="mkimp" data-id="${H(x.id)}">가져오기</button></div>`;
           })
           .join('')}</div>`
       : '<p class="small dim" style="margin:4px 0 0">아직 없다.</p>'
   }</div>`;
  }
  async function mkLoad() {
    DG.mk = null;
    edDraw();
    try {
      const rows = await window.OM_STORE.makerDocs('dungeon');
      DG.mk = { rows: rows.filter(x => x && x.data && x.data.d && !x.data.del).sort((a, b) => (b.data.at || 0) - (a.data.at || 0)) };
    } catch (e) {
      DG.mk = { err: (e && e.message) || String(e), rows: [] };
    }
    edDraw();
  }
  function edHTML() {
    const ds = all(),
      ids = Object.keys(ds);
    if (!ds[DG.ed]) DG.ed = ids[0] || '';
    const d = edD();
    if (d && !R(d)[DG.edSel]) DG.edSel = '';
    const r = d && R(d)[DG.edSel],
      t = ty(r && r.t);
    const head = `<header class="dgw-top"><div><small>GM</small><h2>던전 관리</h2></div><button type="button" class="dgw-x" data-e="close" aria-label="닫기">✕</button></header>`;
    const top = `<div class="dg-ed-top"><select data-dgsel>${ids.map(id => `<option value="${H(id)}" ${id === DG.ed ? 'selected' : ''}>${H(ds[id].n || '이름 없는 던전')}</option>`).join('') || '<option>던전 없음</option>'}</select><button class="btn sm pri" data-e="new">＋ 새 던전</button><button class="btn sm" data-e="sample">샘플 던전</button><button class="btn sm ${DG.imp ? 'pri' : ''}" data-e="imp">JSON 가져오기</button>${d ? `<button class="btn sm ${DG.exp ? 'pri' : ''}" data-e="exp">JSON 내보내기</button><button class="btn sm danger" data-e="del">던전 삭제</button>` : ''}${(() => {
      const n = wildOrphans().length;
      return n
        ? `<button class="btn sm warn" data-e="wclean" title="어느 던전 방에도 놓이지 않은 야생 시트 — 시트 · 포켓몬 · 화자 칩을 지운다">🧹 남은 야생 시트 ${n}</button>`
        : '';
    })()}${window.OM_NOTES ? '<button class="btn sm" data-ntdg title="세션 노트의 던전(지도 장소에 붙은 것)과 주고받는다 — 바뀐 것만">📓 노트와 주고받기</button>' : ''}</div>`;
    /* 10-28 망령 「웹툴 던전탭에 JSON 가져오기」: 시뮬 자동 생성(toWebtool) · 다른 방에서 내보낸 던전을 붙여 넣거나 파일로 */
    if (DG.imp)
      return (
        head +
        top +
        `<div class="dg-ed-ev" style="margin-top:8px"><b>JSON 가져오기</b><p class="dg-help" style="margin:0">던전 시뮬 「자동 생성 → 웹툴로」 파일이나 「JSON 내보내기」로 받은 글을 붙여 넣는다. 여러 개면 배열 <code>[…]</code> 로. 새 던전으로 들어가고, 있던 던전은 그대로다.</p>
   <textarea id="dgImpTxt" rows="12" spellcheck="false" placeholder='{"n":"던전 이름","st":"entry","r":{"entry":{"n":"입구","t":"entry","x":95,"y":595}, …},"l":{"entry~b1":1, …}}' style="width:100%;font-family:ui-monospace,monospace;font-size:12px"></textarea>
   <div class="dg-acts"><label class="btn sm">파일 고르기 (.json)<input type="file" accept=".json,application/json,text/plain" data-e="impfile" hidden></label><span class="sp"></span><button class="btn sm ghost" data-e="impx">취소</button><button class="btn sm pri" data-e="impgo">가져오기</button></div>
   ${mkListHTML()}
   <p class="dg-help" style="margin:0">받는 칸: 이름 n · 주인 o · 테마 a · 기한 d · 동행 수 wn · 경계도 끄기 noal · 시작 방 st · 방 r(이름 n · 종류 t · 좌표 x · y · GM 메모 m · 배경 b · 스킬 체크 sk · 휴식 rk · 단서 cl · 야생 e · 기습 eh · 공개 s) · 통로 l. 모르는 칸은 버리고, 좌표는 편집 판(1000×640) 안으로 맞춘다. 야생 무리(e)는 이 방 시트에 그 트레이너가 있을 때만 남긴다.</p></div>`
      );
    if (!d) return head + top + '<p class="small dim">새 던전을 만들거나 샘플 던전으로 시작해 봐.</p>';
    if (DG.exp)
      return (
        head +
        top +
        `<div class="dg-ed-ev" style="margin-top:8px"><b>JSON 내보내기 · ${H(d.n || '')}</b><p class="dg-help" style="margin:0">다른 방의 「JSON 가져오기」에 붙여 넣으면 같은 던전이 생긴다. 플레이 기록(일행 위치 · 클리어 · 공개 · 경계도)은 빼고 내보낸다.</p>
   <textarea id="dgExpTxt" rows="12" readonly spellcheck="false" style="width:100%;font-family:ui-monospace,monospace;font-size:12px">${H(JSON.stringify(dgOut(d), null, 1))}</textarea>
   <div class="dg-acts"><span class="sp"></span><button class="btn sm ghost" data-e="exp">닫기</button><button class="btn sm pri" data-e="expcopy">복사</button></div></div>`
      );
    const info = `<div class="dg-ed-meta"><label>이름<input data-dgm="n" value="${H(d.n || '')}"></label><label>주인 (던전을 만든 인물 · 보스)<input data-dgm="o" value="${H(d.o || '')}"></label><label>테마<input data-dgm="a" value="${H(d.a || '')}" placeholder="예: 안개 · 폐허"></label><label>기한<input data-dgm="d" value="${H(d.d || '')}" placeholder="예: 7세션까지"></label><label>동행 포켓몬 수 (트레이너마다)<select data-dgx="wn">${[1, 2, 3].map(n => `<option value="${n}" ${WN(d) === n ? 'selected' : ''}>${n}체</option>`).join('')}</select></label><label class="dg-chk"><input type="checkbox" data-dgx="al" ${alOn(d) ? 'checked' : ''}> 경계도 쓰기 <small>(들어설 때 ${alRule(d).start} · 새 방 ${AR.whenText(alRule(d), 'room')} · 휴식 ${AR.whenText(alRule(d), 'rest')} · 끄면 숨김)</small></label>${alOn(d) ? `<button type="button" class="btn sm" data-dgalr>경계도 수치${AR.count(d.alr) ? ` · 이 던전만 ${AR.count(d.alr)}칸` : ''}</button>` : ''}</div>`;
    const tool = `<div class="dg-acts" style="margin:0 0 8px"><button class="btn sm ${DG.edMode === 'move' ? 'pri' : ''}" data-e="mode" data-v="move">✥ 배치 · 이동</button><button class="btn sm ${DG.edMode === 'link' ? 'pri' : ''}" data-e="mode" data-v="link">⟷ 통로 연결</button></div>`;
    const sideHTML = r
      ? `<div class="dg-ed-side"><b style="font-size:15px">${t.ic} 방 편집</b><label>이름<input data-dgr="n" value="${H(r.n || '')}"></label><label>종류<select data-dgr="t">${TORDER.map(k => `<option value="${k}" ${k === (r.t in TY ? r.t : 'room') ? 'selected' : ''}>${TY[k].ic} ${TY[k].k}</option>`).join('')}</select></label><p class="dg-help" style="margin:0">${t.r}</p><label>GM 메모 (GM 화면에만)<textarea data-dgr="m" rows="3">${H(r.m || '')}</textarea></label>
   ${(() => {
     const tr = RO().trainers || {},
       ms = RO().mons || {},
       pt = new Set(party(d));
     const ids = Object.keys(tr)
       .filter(id => !pt.has(id) || id === r.e)
       .sort((a, b) => (tr[a].ord || 0) - (tr[b].ord || 0));
     return `<label>야생 포켓몬 배치 <small class="dim">(시트의 GM 트레이너 = 야생 무리)</small><select data-dge="e"><option value="">— 없음 —</option>${ids
       .map(id => {
         const t = tr[id],
           n = (t.pids || []).filter(x => ms[x]);
         return `<option value="${H(id)}" ${id === r.e ? 'selected' : ''}>${H(t.name || id)} · ${n.length}체${
           n.length
             ? ' (' +
               H(
                 n
                   .slice(0, 3)
                   .map(x => ms[x].name)
                   .join(', ')
               ) +
               (n.length > 3 ? ' …' : '') +
               ')'
             : ''
         }</option>`;
       })
       .join(
         ''
       )}</select></label>${r.e ? window.OM_DGWILD.roomHTML(r.e) : ''}${r.e ? `<label class="dg-chk"><input type="checkbox" data-dge="eh" ${r.eh ? 'checked' : ''}> 플레이어 지도에 「!」 숨기기 (기습)</label>` : ''}${r.w && !r.e ? `<div class="dg-acts"><button class="btn sm pri" data-e="wmake" title="시뮬레이터가 보낸 야생 설계로 시트 탭에 야생 트레이너를 만들어 이 방에 배치">야생 시트 만들기 · ${r.w.mons.length}체 (${H(r.w.mons.map(m => m.name).join(', '))})</button></div>` : ''}${r.e || r.w || r.t === 'battle' || r.t === 'boss' ? `<div class="dg-ed-row" title="10-31: 이 방 전투가 끝나고 던전으로 돌아갈 때 오르는 경계도 (비우면 던전 기본값)"><label>이기면 경계도 +<input type="number" data-dga="aw" value="${r.aw ?? ''}" placeholder="${awOf(d, r)}" style="width:64px"></label><label>지면 +<input type="number" data-dga="alo" value="${r.alo ?? ''}" placeholder="${aloOf(d, r)}" style="width:64px"></label></div>` : ''}<p class="dg-help" style="margin:0">야생 무리는 <b>시트</b> 탭 「+ 새 트레이너」(이름 예: 야생 · 터빈실)에 포켓몬을 넣거나 제작기에서 가져와 만든다. 플레이 중 이 방에서 「⚔ 야생 조우」를 누르면 일행 VS 이 무리로 배틀이 차려진다.</p>`;
   })()}
   ${(() => {
     const K = SKU();
     const L = K && K.presetList ? K.presetList() : [];
     const sk = r.sk && K && K.up ? K.up(r.sk) : r.sk;
     return `<div class="dg-ed-ev"><b>🎲 스킬 체크</b><select data-dgk="pick"><option value="">${sk ? '— 다른 예시로 바꾸기 —' : '— 없음 —'}</option>${L.map(p => `<option value="${H(p.id)}">${H(p.name)}</option>`).join('')}<option value="new">+ 직접 만들기</option></select>${
       sk
         ? `<div class="dg-ed-row"><label>내용<input data-dgk="label" value="${H(sk.label || '')}" placeholder="예: 잠긴 문을 연다"></label><label>능력<select data-dgk="stat">${['지시', '육성', '통솔', '능력'].map(x => `<option ${x === sk.stat ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>종족값<select data-dgk="base">${['HP', '공격', '방어', '특공', '특방', '스피드'].map((x, i) => `<option value="${i}" ${i === +(sk.base ?? 3) ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>목표<input type="number" min="2" max="20" data-dgk="target" value="${+sk.target || 10}"></label><label title="난이도 이름으로 목표를 정한다 (쉬움 8 · 보통 10 · 어려움 12 · 매우 어려움 15)">난이도<select data-dgk="auto">${[
             ['', '직접 (목표 칸)'],
             ['easy', '쉬움 8'],
             ['normal', '보통 10'],
             ['hard', '어려움 12'],
             ['vhard', '매우 어려움 15']
           ]
             .map(([v, n]) => `<option value="${v}" ${(sk.auto || '') === v ? 'selected' : ''}>${n}</option>`)
             .join(
               ''
             )}</select></label></div><p class="dg-help" style="margin:0">${H(skSum(sk))}${sk.pen ? ' · 패널티는 예시에 붙은 것' : ''} <button type="button" class="btn xs ghost" data-e="skdel">체크 빼기</button></p>`
         : '<p class="dg-help" style="margin:0">플레이 중 이 방에서 「🎲 스킬 체크 제시」를 누르면 일행에게 바로 제시된다. 예시는 스킬 체크 창에서 저장한 것까지 나온다.</p>'
     }</div>`;
   })()}
   <div class="dg-ed-ev"><b>🔍 단서</b><label>제목<input data-dgc="t" value="${H((r.cl || {}).t || '')}" placeholder="예: 찢어진 작업 일지"></label><label>설명<textarea data-dgc="d" rows="3" placeholder="공개하면 모두의 무대에 그림과 함께 뜬다">${H((r.cl || {}).d || '')}</textarea></label><label>그림 주소<input data-dgc="img" value="${H((r.cl || {}).img || '')}" placeholder="https://… (비워도 된다)"></label><div class="dg-acts"><label class="btn sm">단서 그림 올리기<input type="file" accept="image/*" data-e="climg" hidden></label>${r.cl ? '<button class="btn sm ghost" data-e="cldel">단서 빼기</button>' : ''}</div></div>
   <div class="dg-ed-ev"><b>✦ 보상 표식</b> <small class="dim">(이 방을 떠날 때 얻는다 — 던전 기믹의 「이 표식이면 꺼짐」 · 「표식이 있을 때」에 쓴다)</small><div class="dg-ed-row"><label>표식<input data-dgw="flag" value="${H((r.rw || {}).flag || '')}" placeholder="예: 냉각 장치" maxlength="20"></label><label>보상 글<input data-dgw="memo" value="${H((r.rw || {}).memo || '')}" placeholder="예: 고장 난 냉각기를 고쳤다 · 인질을 구했다" maxlength="200"></label></div></div>
   ${r.t === 'safe' ? `<div class="dg-ed-ev"><b>☗ 휴식처</b><label>휴식 단계<select data-dgs="rk">${RKO.map(x => `<option value="${x[0]}" ${x[0] === rkOf(r)[0] ? 'selected' : ''}>${x[1]} (${x[2]})</option>`).join('')}</select></label><label class="dg-chk"><input type="checkbox" data-dgs="rmany" ${r.rmany ? 'checked' : ''}> 여러 번 쉴 수 있다 (끄면 한 번만)</label><p class="dg-help" style="margin:0">단계마다 회복하는 것은 스킬 체크 창 「휴식」 탭 설정 그대로(HP · 부활 · 상태 · 지침 · 돌봄 · 이능 · 부상). 플레이 중 고를 때 다른 단계로 바꿀 수도 있다.</p></div>` : ''}
   <label>배경 그림 주소<input data-dgr="b" value="${H(r.b || '')}" placeholder="https://… (비우면 종류에 맞는 입체 공간)"></label>
   <div class="dg-acts"><label class="btn sm">그림 올리기<input type="file" accept="image/*" data-e="img" hidden></label>${r.b ? '<button class="btn sm" data-e="imgdel">배경 빼기</button>' : ''}<button class="btn sm" data-e="start" ${d.st === DG.edSel ? 'disabled' : ''}>시작 방으로</button><button class="btn sm" data-e="seen">${r.s ? '안개로 숨기기' : '미리 공개'}</button><button class="btn sm" data-e="rdup" title="이 방과 같은 방을 옆에 하나 더 (야생 배치 · 단서는 빼고)">방 복제</button><button class="btn sm danger" data-e="rdel">방 삭제</button></div></div>`
      : `<div class="dg-ed-side"><b>사용법</b><p class="dg-help" style="margin:0">• <b>배치 · 이동</b>: 빈 곳을 누르면 방 추가(고른 방에 통로로 이어 붙는다), 방을 끌어 옮기기, 누르면 편집.<br>• <b>통로 연결</b>: 방 두 개를 차례로 누르면 통로가 생기고, 다시 누르면 끊긴다.<br>• START 표시가 있는 방이 입구.<br>• 흐린 방은 안개 속(플레이어에게 안 보임). 일행이 들어가면 저절로 공개된다.<br>• 플레이 화면에서는 이 배치가 입체 지도로 보인다.</p></div>`;
    if (DG.edTab === 'wild') return head + top + edTabsHTML(d) + window.OM_DGWILD.dungeonHTML(d);
    if (DG.edTab === 'info') return head + top + edTabsHTML(d) + info;
    if (DG.edTab === 'fe') return head + top + edTabsHTML(d) + feEdHTML(d);
    return head + top + edTabsHTML(d) + edCheckHTML(d) + tool + `<div class="dg-ed-grid"><div>${edSVG(d)}</div>${sideHTML}</div>`;
  }
  /* 12-23 망령 「던전도 지금 제작부터 진행까지 ui나 조작이 좀 별로던데 싹 개선해」: 던전 관리 창을 탭으로 — 지도 · 방이 먼저 보이고(예전엔 정보 · 필드 효과를 지나 내려가야 지도), 기믹 창은 탭 줄에서 연다 */
  const ED_TABS = [
    ['map', '🗺 지도 · 방'],
    ['wild', '🐾 야생'],
    ['info', '📋 던전 정보'],
    ['fe', '⛰ 필드 효과']
  ];
  function edTabsHTML(d) {
    const fe = feNorm(d.fe);
    const mark = { fe: fe && fe.name ? ' ●' : '' };
    const gimSum = `${(d.gim || []).length ? (d.gim || []).map(g => '『' + H(g.n) + '』').join(' ') : '기믹 없음'} · ${(d.mq || []).length ? '미궁 ' + (d.mq || []).map(p => '『' + H(p.name) + '』').join(' ') : '미궁 포텐셜 없음'}${Object.keys(d.fl || {}).length ? ' · 표식 ' + Object.keys(d.fl).map(H).join(', ') : ''}`;
    return `<div class="dg-ed-tabs">${ED_TABS.map(([k, n]) => `<button class="tab2 ${DG.edTab === k ? 'on' : ''}" data-e="tab" data-v="${k}">${n}${mark[k] || ''}</button>`).join('')}<button class="tab2" data-dggo title="${gimSum}">⛰ 기믹 · 미궁 포텐셜 <small>${(d.gim || []).length} · ${(d.mq || []).length}</small></button></div>`;
  }
  /* 12-23 같은 말: 빠진 것 검사 — 시작 방 · 입구에서 못 가는 방 · 야생이 없는 조우 방 · 단계가 없는 휴식처. 칩을 누르면 그 방을 고른다 */
  function edIssues(d) {
    const rs = R(d),
      ids = Object.keys(rs),
      out = [];
    if (!ids.length) return out;
    if (!d.st || !rs[d.st]) out.push({ t: '시작 방이 없다 — 방을 고르고 「시작 방으로」' });
    else {
      const seen = new Set([d.st]),
        q = [d.st];
      while (q.length) for (const n of nbrs(d, q.shift())) if (!seen.has(n)) (seen.add(n), q.push(n));
      ids.filter(id => !seen.has(id)).forEach(id => out.push({ id, t: `「${rs[id].n || ty(rs[id].t).k}」 — 입구에서 갈 길이 없다` }));
    }
    ids.forEach(id => {
      const r = rs[id];
      if ((r.t === 'battle' || r.t === 'boss') && !r.e && !r.w) out.push({ id, t: `「${r.n || ty(r.t).k}」 — 야생 배치가 없다` });
    });
    if (!ids.some(id => rs[id].t === 'boss')) out.push({ t: '심층부(보스) 방이 없다', soft: 1 });
    return out;
  }
  function edCheckHTML(d) {
    const L = edIssues(d),
      rs = R(d),
      n = Object.keys(rs).length;
    const count = k => Object.values(rs).filter(r => r.t === k).length;
    const sum = `방 ${n} · 통로 ${links(d).length} · 조우 ${count('battle') + count('boss')} · 체크 ${Object.values(rs).filter(r => r.sk).length} · 휴식처 ${Object.values(rs).filter(isSafe).length}`;
    return `<div class="dg-ed-chk"><span class="dg-ed-sum">${sum}</span>${L.length ? L.map(x => `<button type="button" class="dg-ed-warn${x.soft ? ' soft' : ''}" ${x.id ? `data-e="selroom" data-v="${H(x.id)}"` : 'disabled'}>⚠ ${H(x.t)}</button>`).join('') : n ? '<span class="dg-ed-ok">✓ 빠진 것 없음</span>' : ''}</div>`;
  }
  function openEd() {
    const m = A().openModal(`<div class="dgw dg-ed" id="dgEd">${edHTML()}</div>`);
    if (m) m.classList.add('dgw-modal', 'dg-ed-dialog');
    DG.edOpen = true;
    edBind();
  }
  function edDraw() {
    const box = $('#dgEd');
    if (!box) {
      DG.edOpen = false;
      return;
    }
    box.innerHTML = edHTML();
    edBind();
  }
  function edBind() {
    const box = $('#dgEd');
    if (!box) return;
    box.querySelectorAll('[data-e]').forEach(b => {
      if (b.type === 'file') {
        b.onchange = () => edAct(b.dataset.e, b);
        return;
      }
      b.onclick = () => edAct(b.dataset.e, b);
    });
    box.querySelectorAll('[data-dgsel]').forEach(
      s =>
        (s.onchange = () => {
          DG.ed = s.value;
          DG.edSel = '';
          DG.edFrom = '';
          edDraw();
        })
    );
    box.querySelectorAll('[data-dgm]').forEach(
      i =>
        (i.onchange = () => {
          const d = edD();
          if (d) upd({ [P0(d.id) + i.dataset.dgm]: i.value.trim().slice(0, 60) || null });
        })
    );
    {
      const fb = box.querySelector('.dg-febox');
      if (fb)
        fb.querySelectorAll('[data-dgfe]').forEach(
          i =>
            (i.onchange = () => {
              const d = edD();
              if (!d) return;
              const q = k => fb.querySelector(`[data-dgfe="${k}"]`).value;
              const old = feNorm(d.fe) || {};
              const fe = feNorm({
                type: q('type'),
                name: q('name'),
                loc: q('loc'),
                count: q('count'),
                color: q('color'),
                h: q('h'),
                img: q('img'),
                eff: q('eff'),
                auto: old.auto
              });
              upd({ [P0(d.id) + 'fe']: fe });
            })
        );
    } /* 11-16 필드 효과 */
    {
      const alr = box.querySelector('[data-dgalr]');
      if (alr) alr.onclick = () => alOpen(DG.ed);
      const gb = box.querySelector('[data-dggo]');
      if (gb)
        gb.onclick = () => {
          const d = edD();
          const G = window.OM_DG_GIM;
          if (d && G) G.open(d.id);
          else A().toast('기믹 편집기를 못 불러왔다');
        };
    }
    box.querySelectorAll('[data-dgx]').forEach(
      i =>
        (i.onchange = () => {
          const d = edD();
          if (!d) return;
          const f = i.dataset.dgx;
          if (f === 'wn') upd({ [P0(d.id) + 'wn']: +i.value === 2 ? null : +i.value });
          if (f === 'al') upd({ [P0(d.id) + 'noal']: i.checked ? null : 1 });
        })
    );
    box.querySelectorAll('[data-dgk]').forEach(
      i =>
        (i.onchange = async () => {
          const d = edD();
          if (!d || !R(d)[DG.edSel]) return;
          const p = P0(d.id) + 'r/' + DG.edSel + '/sk';
          const f = i.dataset.dgk;
          if (f === 'pick') {
            if (!i.value) return;
            let o;
            if (i.value === 'new') o = { v: 4, label: '', stat: '지시', base: 3, target: 10 };
            else {
              const P = (SKU() && SKU().presetList ? SKU().presetList() : []).find(x => x.id === i.value);
              if (!P) return;
              o = Object.assign(JSON.parse(JSON.stringify(SKU().up ? SKU().up(P.o || {}) : P.o || {})), { name: P.name });
            }
            await upd({ [p]: o });
            return edDraw();
          }
          let sk = Object.assign({}, R(d)[DG.edSel].sk || {});
          if (SKU() && SKU().up) sk = SKU().up(sk);
          if (f === 'base') sk.base = Math.max(0, Math.min(5, +i.value || 0));
          else if (f === 'target') sk.target = Math.max(2, Math.min(20, +i.value || 10));
          else if (f === 'auto') {
            if (i.value) sk.auto = i.value;
            else delete sk.auto;
          } else sk[f] = i.value.trim().slice(0, 60);
          await upd({ [p]: sk });
          edDraw();
        })
    );
    box.querySelectorAll('[data-dgc]').forEach(
      i =>
        (i.onchange = async () => {
          const d = edD();
          if (!d || !R(d)[DG.edSel]) return;
          const cl = Object.assign({}, R(d)[DG.edSel].cl || {});
          const f = i.dataset.dgc;
          cl[f] = i.value.trim().slice(0, f === 'd' ? 1200 : f === 'img' ? 600 : 60);
          Object.keys(cl).forEach(k => {
            if (!cl[k]) delete cl[k];
          });
          await upd({ [P0(d.id) + 'r/' + DG.edSel + '/cl']: Object.keys(cl).length ? cl : null });
          edDraw();
        })
    );
    box.querySelectorAll('[data-dgw]').forEach(
      i =>
        (i.onchange = async () => {
          const d = edD();
          if (!d || !R(d)[DG.edSel]) return;
          const r = R(d)[DG.edSel];
          const w = Object.assign({}, r.rw || {});
          const v = i.value.trim();
          if (v) w[i.dataset.dgw] = v.slice(0, i.dataset.dgw === 'flag' ? 20 : 200);
          else delete w[i.dataset.dgw];
          await upd({ [P0(d.id) + 'r/' + DG.edSel + '/rw']: Object.keys(w).length ? w : null });
          edDraw();
        })
    );
    box.querySelectorAll('[data-dgs]').forEach(
      i =>
        (i.onchange = async () => {
          const d = edD();
          if (!d || !R(d)[DG.edSel]) return;
          const f = i.dataset.dgs,
            p = P0(d.id) + 'r/' + DG.edSel + '/';
          if (f === 'rk') await upd({ [p + 'rk']: i.value === 'mid' ? null : i.value });
          else await upd({ [p + 'rmany']: i.checked ? 1 : null });
          edDraw();
        })
    );
    box.querySelectorAll('[data-dga]').forEach(
      i =>
        (i.onchange = async () => {
          const d = edD();
          if (!d || !R(d)[DG.edSel]) return;
          const v = i.value.trim();
          await upd({
            [P0(d.id) + 'r/' + DG.edSel + '/' + i.dataset.dga]: v === '' || !Number.isFinite(+v) ? null : clamp(Math.round(+v), -100, 100)
          });
          edDraw();
        })
    );
    box.querySelectorAll('[data-dge]').forEach(
      i =>
        (i.onchange = async () => {
          const d = edD();
          if (!d || !R(d)[DG.edSel]) return;
          const f = i.dataset.dge,
            p = P0(d.id) + 'r/' + DG.edSel + '/';
          if (f === 'e') {
            const o = { [p + 'e']: i.value || null };
            if (!i.value) o[p + 'eh'] = null;
            await upd(o);
            const t = i.value && (RO().trainers || {})[i.value];
            if (t && t.wild && t.wdg !== d.id) await A().set(['roster', 'trainers', t.id, 'wdg'], d.id);
          } else await upd({ [p + 'eh']: i.checked ? 1 : null });
          edDraw();
        })
    );
    box.querySelectorAll('[data-dgr]').forEach(
      i =>
        (i.onchange = () => {
          const d = edD();
          if (d && R(d)[DG.edSel]) {
            const f = i.dataset.dgr;
            upd({ [P0(d.id) + 'r/' + DG.edSel + '/' + f]: i.value.trim().slice(0, f === 'm' ? 400 : f === 'b' ? 600 : 40) || null });
          }
        })
    );
    const svg = $('#dgEdSvg', box);
    if (svg) svgBind(svg);
    const bg = box.closest('.modalbg');
    if (bg && !bg._dg) {
      bg._dg = 1;
      new MutationObserver((ms, ob) => {
        if (!bg.isConnected) {
          DG.edOpen = false;
          ob.disconnect();
          A().renderScene();
        }
      }).observe(document.body, { childList: true });
    }
  }
  function svgPt(svg, e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.round(clamp(p.x, 30, 970)), y: Math.round(clamp(p.y, 30, 600)) };
  }
  async function edAdd(pt) {
    const d = edD();
    if (!d) return;
    const id = rid(d),
      first = !Object.keys(R(d)).length,
      o = { [P0(d.id) + 'r/' + id]: { n: first ? '입구' : '방 ' + (Object.keys(R(d)).length + 1), t: first ? 'entry' : 'room', x: pt.x, y: pt.y } };
    if (first) o[P0(d.id) + 'st'] = id;
    if (DG.edSel && R(d)[DG.edSel]) o[P0(d.id) + 'l/' + lk(DG.edSel, id)] = 1; /* 새 방은 고른 방에 이어 붙는다 */
    DG.edSel = id;
    await upd(o);
    edDraw();
  }
  /* 12-23 같은 말: 방 복제 — 고른 방의 종류 · 메모 · 체크 · 배경을 그대로 옆에 하나 더 (야생 배치 · 단서 · 플레이 기록은 빼고), 원래 방에 통로로 잇는다 */
  async function edDup() {
    const d = edD(),
      r = d && R(d)[DG.edSel];
    if (!r) return;
    const id = rid(d),
      p = P0(d.id);
    const cp = JSON.parse(JSON.stringify(r));
    ['e', 'eh', 'w', 'cl', 'cs', 's', 'c', 'ru'].forEach(k => delete cp[k]);
    cp.n = (r.n || ty(r.t).k) + ' 2';
    cp.x = clamp((+r.x || 0) + 110, 40, 960);
    cp.y = clamp((+r.y || 0) + 60, 40, 600);
    if (cp.t === 'entry') cp.t = 'room';
    if (await upd({ [p + 'r/' + id]: cp, [p + 'l/' + lk(DG.edSel, id)]: 1 })) {
      DG.edSel = id;
      edDraw();
    }
  }
  async function edLink(id) {
    const d = edD();
    if (!d) return;
    if (!DG.edFrom || DG.edFrom === id) {
      DG.edFrom = DG.edFrom === id ? '' : id;
      edDraw();
      return;
    }
    const k = lk(DG.edFrom, id);
    DG.edFrom = '';
    await upd({ [P0(d.id) + 'l/' + k]: (d.l || {})[k] ? null : 1 });
    edDraw();
  }
  function svgBind(svg) {
    svg.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const node = e.target.closest('.dg-ed-node'),
        pt = svgPt(svg, e);
      DG.drag = { rid: node ? node.dataset.r : '', x: pt.x, y: pt.y, moved: false, svg, node };
      try {
        svg.setPointerCapture(e.pointerId);
      } catch (err) {}
      e.preventDefault();
    });
    svg.addEventListener('pointermove', e => {
      const g = DG.drag;
      if (!g || !g.rid || DG.edMode !== 'move') return;
      const pt = svgPt(g.svg, e);
      if (!g.moved && Math.hypot(pt.x - g.x, pt.y - g.y) < 6) return;
      g.moved = true;
      g.pt = pt;
      g.node.setAttribute('transform', `translate(${pt.x} ${pt.y})`);
      g.svg.querySelectorAll('.dg-ed-ln').forEach(l => {
        if (l.dataset.a1 === g.rid) {
          l.setAttribute('x1', pt.x);
          l.setAttribute('y1', pt.y);
        }
        if (l.dataset.b1 === g.rid) {
          l.setAttribute('x2', pt.x);
          l.setAttribute('y2', pt.y);
        }
      });
    });
    svg.addEventListener('pointerup', async () => {
      const g = DG.drag;
      if (!g) return;
      DG.drag = null;
      const d = edD();
      if (!d) return;
      if (g.moved && g.pt) {
        DG.edSel = g.rid;
        await upd({ [P0(d.id) + 'r/' + g.rid + '/x']: g.pt.x, [P0(d.id) + 'r/' + g.rid + '/y']: g.pt.y });
        return edDraw();
      }
      if (g.rid) {
        if (DG.edMode === 'link') return edLink(g.rid);
        DG.edSel = DG.edSel === g.rid ? '' : g.rid;
        return edDraw();
      }
      if (DG.edMode === 'move') return edAdd({ x: g.x, y: g.y });
      DG.edFrom = '';
      edDraw();
    });
    svg.addEventListener('pointercancel', () => {
      DG.drag = null;
    });
  }
  /* 10-26 용량 점검: 방 배경은 원본(수 MB PNG)을 그대로 올리지 않고 1920×1080 안으로 줄여 webp 로 — 방에 들어올 때마다 모두가 받으니 Supabase 전송량(무료 월 5GB)을 아낀다 */
  async function shrinkImg(f, W, Hh) {
    try {
      if (!/^image\/(png|jpe?g|webp|bmp)$/i.test(f.type || '')) return f;
      const bmp = await createImageBitmap(f);
      const sc = Math.min(1, W / bmp.width, Hh / bmp.height);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(bmp.width * sc));
      cv.height = Math.max(1, Math.round(bmp.height * sc));
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const bl = await new Promise(r => cv.toBlob(r, 'image/webp', 0.85));
      return bl && bl.size < f.size ? bl : f;
    } catch (e) {
      return f;
    }
  }
  async function edAct(k, b) {
    const d = edD();
    if (k === 'close') {
      A().closeModal();
      DG.edOpen = false;
      return A().renderScene();
    }
    if (k === 'tab') {
      DG.edTab = b.dataset.v;
      return edDraw();
    }
    if (k === 'wsheet') return window.OM_DGWILD.openSheet(b.dataset.v);
    if (k === 'selroom') {
      DG.edTab = 'map';
      DG.edSel = b.dataset.v;
      return edDraw();
    }
    if (k === 'rdup') return edDup();
    if (k === 'mode') {
      DG.edMode = b.dataset.v;
      DG.edFrom = '';
      return edDraw();
    }
    if (k === 'wmake') {
      const r = d && R(d)[DG.edSel];
      if (!r || !r.w) return;
      const ops = [];
      let tid;
      try {
        tid = wMake(r.w, DG.edSel, ops);
      } catch (e) {
        return A().toast('야생 시트를 못 만들었다 — ' + e.message);
      }
      if (!(await A().setMany(ops))) return;
      await upd({ [P0(d.id) + 'r/' + DG.edSel + '/e']: tid, [P0(d.id) + 'r/' + DG.edSel + '/w']: null });
      A().toast(`야생 시트를 만들었다 — ${r.w.name}`);
      return edDraw();
    }
    if (k === 'imp') {
      DG.imp = !DG.imp;
      DG.exp = false;
      if (DG.imp && !DG.mk) mkLoad();
      return edDraw();
    }
    if (k === 'mkre') return mkLoad();
    if (k === 'mkimp') {
      const x = ((DG.mk || {}).rows || []).find(q => q.id === b.dataset.id);
      if (!x) return;
      try {
        const res = await dgImport(JSON.stringify(x.data.d));
        if (!res) return;
        DG.imp = false;
        DG.ed = res.last;
        DG.edSel = '';
        edDraw();
        A().toast(`「${x.data.d.n || '던전'}」 을 가져왔다${res.warn.length ? ' · 알림 ' + res.warn.length + '개' : ''}`);
        if (res.warn.length) notice('[던전 가져오기] ' + res.warn.join(' / '));
      } catch (e) {
        A().toast(e.message || String(e));
      }
      return;
    }
    if (k === 'impx') {
      DG.imp = false;
      return edDraw();
    }
    if (k === 'impfile') {
      const f = b.files && b.files[0];
      if (!f) return;
      if (f.size > 2e6) return A().toast('파일이 너무 크다 (2MB 까지)');
      try {
        const t = await f.text();
        const ta = $('#dgImpTxt');
        if (ta) ta.value = t;
      } catch (e) {
        A().toast('파일을 읽지 못했다');
      }
      return;
    }
    if (k === 'impgo') {
      const ta = $('#dgImpTxt');
      try {
        const res = await dgImport(ta ? ta.value : '');
        if (!res) return;
        DG.imp = false;
        DG.ed = res.last;
        DG.edSel = '';
        edDraw();
        A().toast(`던전 ${res.n}개를 가져왔다${res.warn.length ? ' · 알림 ' + res.warn.length + '개' : ''}`);
        if (res.warn.length) notice('[던전 가져오기] ' + res.warn.join(' / '));
      } catch (e) {
        A().toast('가져오기 실패: ' + e.message);
      }
      return;
    }
    if (k === 'exp') {
      DG.exp = !DG.exp;
      DG.imp = false;
      return edDraw();
    }
    if (k === 'expcopy') {
      const ta = $('#dgExpTxt');
      if (!ta) return;
      try {
        await navigator.clipboard.writeText(ta.value);
        A().toast('복사했다');
      } catch (e) {
        ta.select();
        A().toast('글을 골라 두었다 — Ctrl+C');
      }
      return;
    }
    if (k === 'new') {
      const n = prompt('던전 이름', '');
      if (n === null) return;
      const id = Math.random().toString(36).slice(2, 8),
        e = Math.random().toString(36).slice(2, 7);
      if (await upd({ ['list/' + id]: { n: n.trim() || '이름 없는 던전', al: 0, st: e, r: { [e]: { n: '입구', t: 'entry', x: 120, y: 320 } } } })) {
        DG.ed = id;
        DG.edSel = e;
        edDraw();
      }
      return;
    }
    if (k === 'sample') {
      const id = Math.random().toString(36).slice(2, 8);
      const r = {
          e: ['정문', 'entry', 110, 520],
          a: ['녹슨 복도', 'room', 270, 520],
          b: ['터빈실', 'battle', 440, 520],
          s: ['관리실', 'safe', 440, 350],
          c: ['감전 복도', 'trap', 620, 350],
          p: ['배전반 퍼즐', 'puzzle', 440, 170],
          t: ['잠긴 창고', 'treasure', 260, 170],
          f: ['고압 통로', 'battle', 790, 350],
          z: ['제어실', 'boss', 890, 150]
        },
        o = {};
      Object.entries(r).forEach(([k2, [n, t, x, y]]) => (o[k2] = { n, t, x, y }));
      if (
        await upd({
          ['list/' + id]: {
            n: '샘플: 버려진 발전소',
            o: '(예시) 발전소의 주인',
            a: '전기 · 폐허',
            al: 0,
            st: 'e',
            r: o,
            l: Object.fromEntries(['e~a', 'a~b', 'b~s', 's~c', 'p~s', 'p~t', 'c~f', 'f~z'].map(x => [x, 1]))
          }
        })
      ) {
        DG.ed = id;
        DG.edSel = '';
        edDraw();
        A().toast('샘플 던전을 만들었다 — 마음대로 고쳐 써');
      }
      return;
    }
    if (!d) return;
    if (k === 'wclean') {
      const W = wildOrphans();
      if (!W.length) return;
      const T = RO().trainers || {};
      if (
        !confirm(
          `어느 던전에도 놓이지 않은 야생 시트 ${W.length}개를 지울까?\n${W.slice(0, 12)
            .map(id => T[id].name)
            .join(', ')}${W.length > 12 ? ' …' : ''}`
        )
      )
        return;
      const n = await wildDrop(W);
      A().toast(n ? `야생 시트 ${n}개를 지웠다` : '지우지 못했다 (배틀에 나가 있는 것은 남긴다)');
      edDraw();
      return;
    }
    if (k === 'del') {
      const W = wildOf(d.id);
      if (
        !confirm(
          `「${d.n || '이름 없는 던전'}」 던전을 지울까? 방과 통로가 모두 지워진다.${W.length ? `\n이 던전의 야생 시트 ${W.length}개(포켓몬 · 화자 칩 포함)도 같이 지운다.` : ''}`
        )
      )
        return;
      const o = { ['list/' + d.id]: null };
      if (W.length) {
        const n = await wildDrop(W);
        if (n) A().toast(`야생 시트 ${n}개를 같이 지웠다`);
      }
      if (field().did === d.id && field().mode === 'dungeon') {
        o['field/mode'] = '';
        o['field/t'] = Date.now();
      }
      if (await upd(o)) {
        DG.ed = '';
        DG.edSel = '';
        edDraw();
      }
      return;
    }
    const id = DG.edSel,
      r = R(d)[id];
    if (!r) return;
    if (k === 'rdel') {
      if (!confirm(`「${r.n || '방'}」 방을 지울까?`)) return;
      const p = P0(d.id),
        o = { [p + 'r/' + id]: null };
      Object.keys(d.l || {}).forEach(x => {
        if (x.split('~').includes(id)) o[p + 'l/' + x] = null;
      });
      const rest = Object.keys(R(d)).filter(x => x !== id);
      if (d.st === id) o[p + 'st'] = rest[0] || null;
      if (d.at === id) o[p + 'at'] = (d.st !== id && d.st) || rest[0] || null;
      if (await upd(o)) {
        DG.edSel = '';
        edDraw();
      }
      return;
    }
    if (k === 'start') {
      await upd({ [P0(d.id) + 'st']: id });
      return edDraw();
    }
    if (k === 'seen') {
      await upd({ [P0(d.id) + 'r/' + id + '/s']: r.s ? null : 1 });
      return edDraw();
    }
    if (k === 'imgdel') {
      await upd({ [P0(d.id) + 'r/' + id + '/b']: null });
      return edDraw();
    }
    if (k === 'skdel') {
      await upd({ [P0(d.id) + 'r/' + id + '/sk']: null });
      return edDraw();
    }
    if (k === 'cldel') {
      if (!confirm('이 방의 단서를 지울까?')) return;
      await upd({ [P0(d.id) + 'r/' + id + '/cl']: null, [P0(d.id) + 'r/' + id + '/cs']: null });
      return edDraw();
    }
    if (k === 'climg') {
      const f = b.files && b.files[0];
      if (!f) return;
      A().toast('올리는 중…');
      try {
        const u = await DBS().uploadImage(`rooms/${ST().room}/dgcl_${d.id}_${id}_${Date.now().toString(36)}`, await shrinkImg(f, 1600, 1600));
        if (u) await upd({ [P0(d.id) + 'r/' + id + '/cl/img']: u });
        edDraw();
      } catch (e) {
        A().toast('그림을 올리지 못했다: ' + e.message);
      }
      return;
    }
    if (k === 'img') {
      const f = b.files && b.files[0];
      if (!f) return;
      A().toast('올리는 중…');
      try {
        const u = await DBS().uploadImage(`rooms/${ST().room}/dg_${d.id}_${id}_${Date.now().toString(36)}`, await shrinkImg(f, 1920, 1080));
        if (u && (await upd({ [P0(d.id) + 'r/' + id + '/b']: u }))) A().toast('방 배경을 바꿨다');
        edDraw();
      } catch (e) {
        A().toast('그림을 올리지 못했다: ' + e.message);
      }
    }
  }

  /* ---------- 동행 포켓몬 고르기 (본인 · GM) ---------- */

  /* ---------- 탐사 중 포켓몬 손보기 (10-26 망령): PT 칸의 동행 포켓몬을 누르면 HP ± · 상태 이상 · 랭크 · 회복 — 시트(로스터) 값을 바로 고친다.
    랭크는 다음 배틀에 들고 들어가고(「결과 정리」 때 0), HP · 상태는 sheetHp · sheetStates (배틀 결과 정리와 같은 자리) ---------- */
  const ME_RK = [
    ['attack', '공격'],
    ['defense', '방어'],
    ['specialattack', '특공'],
    ['specialdefense', '특방'],
    ['speed', '스피드'],
    ['accuracy', '명중'],
    ['evasion', '회피']
  ];
  const ME_ST = [
    ['Poison', '독'],
    ['Toxic', '맹독'],
    ['Burn', '화상'],
    ['Paralysis', '마비'],
    ['Freeze', '얼음'],
    ['Sleep', '잠듦'],
    ['Confusion', '혼란']
  ];
  const ME_MAJOR = ['Poison', 'Toxic', 'Burn', 'Paralysis', 'Freeze', 'Sleep'];
  function rkTxt(m) {
    const rk = (m && m.rank) || {};
    return ME_RK.filter(([k]) => +rk[k])
      .map(([k, n]) => n + (+rk[k] > 0 ? '+' : '') + +rk[k])
      .join(' ');
  }
  function stCount(k) {
    const d = (((window.OM_DB || {}).states || {}).st || {})[k] || {};
    return d.min >= 1000 || !d.min ? 1000 : +d.max > +d.min && +d.max < 1000 ? +d.min + Math.floor(Math.random() * (+d.max - +d.min + 1)) : +d.min;
  }
  const ST2 = () => window.OM_STATS;
  /* 01-03 망령 「휴식하기전엔 포켓몬의 1/시도 회복안되는걸로」: 쓴 【N/시】 와 남은 횟수. GM 은 눌러서 한 번씩 되돌린다 */
  function usedSec(mid) {
    const used = SKU().monUses(mid);
    if (!used.length) return '';
    const chip = u =>
      `<button type="button" class="dgw-b sm" data-me-use="${H(u.name)}" data-uk="${u.key}" ${gm() ? 'title="한 번 되돌린다"' : 'disabled'}>${H(u.name)} <b>${u.left} / ${u.max}</b></button>`;
    return `<section class="dgw-sec"><div class="dgw-h"><b>쓴 【N/시】</b><small>휴식 전까지 회복되지 않는다</small></div><div class="dgme-use">${used.map(chip).join('')}</div></section>`;
  }
  /* 01-02 망령 「이것도 개선 좀 해 이게 꼬라지가 모야」: 큰 그림 · 실제로 깎이는 HP · 랭크를 얹은 능력치 · 특성과 소지품까지 한 창에서 */
  function monEdit(mid) {
    const m0 = (RO().mons || {})[mid];
    if (!m0 || !(gm() || canWalk(m0.tid))) return;
    const t = (RO().trainers || {})[m0.tid] || {};
    const md = openWin('dgw-mid', '<div id="dgMe" class="dgw"></div>');
    const P = k => ['roster', 'mons', mid, k];
    const draw = () => {
      const m = (RO().mons || {})[mid];
      if (!m) return;
      const h = monHp(m),
        ss = m.sheetStates || {},
        rk = m.rank || {};
      const cut = f => Math.max(1, Math.floor(h.mx / f));
      const hpBtn = (sign, f) =>
        `<button type="button" class="dgme-hpb ${sign === '-' ? 'dn' : 'up'}" data-me-hp="${sign}1/${f}"><b>${sign === '-' ? '−' : '+'}${cut(f)}</b><small>1/${f}</small></button>`;
      const rkBtn = ([k, n], i) => {
        const v = +rk[k] || 0;
        const base = (m.stats || [])[i + 1];
        const now = i < 5 ? (base ? Math.floor(base * ST2().rankMult(v)) : '') : '×' + +ST2().accMult(v).toFixed(2);
        return `<div class="dgme-rk ${v > 0 ? 'up' : v < 0 ? 'dn' : ''}"><small>${n}</small><b>${now}</b><span><button type="button" data-me-rk="${k}" data-d="-1" aria-label="${n} 랭크 내리기" ${v <= -6 ? 'disabled' : ''}>−</button><em>${v > 0 ? '+' + v : v < 0 ? '−' + -v : 0}</em><button type="button" data-me-rk="${k}" data-d="1" aria-label="${n} 랭크 올리기" ${v >= 6 ? 'disabled' : ''}>＋</button></span></div>`;
      };
      const types = (m.types || []).filter(x => x && x !== '-');
      const held = [m, ...(m.items2 || [])].filter(x => x.item && x.item !== '-');
      const info = [
        ...(m.ability && m.ability !== '-' ? [['특성', H(m.ability), m.abilityEff]] : []),
        ...held.map(x => ['소지품', MK_ITEMICON.html(x.item) + H(x.item), x.itemEff])
      ];
      const sick = statesOf(m);
      const anyRk = ME_RK.some(([k]) => +rk[k]);
      md.querySelector('#dgMe').innerHTML = `${winHead(`${t.name || ''} · 탐사 중`, H(m.name))}
   <div class="dgme-top${h.dead ? ' ko' : ''}"><span class="dgme-pic" style="${bgOf(m.image)}"></span>
    <div class="dgme-main"><div class="dgme-tags"><span>Lv.${H(m.lv || '?')}</span>${types.map(A().typeChip).join('')}${m.role ? `<span>${H(m.role)}</span>` : ''}${sick.map(k => `<span class="st-${H(k)}">${H(stKo(k))}</span>`).join('')}</div>
     <div class="dgme-hp"><b>${h.dead ? '빈사' : h.c}</b><small>/ ${h.mx}</small><em>${Math.round((h.c / h.mx) * 100)}%</em></div>${hpBar(h)}
     <div class="dgme-hpr">${[2, 4, 8].map(f => hpBtn('-', f)).join('')}${[8, 4, 2].map(f => hpBtn('+', f)).join('')}</div>
     <div class="dgme-set"><label for="dgMeHp">HP 직접 적기</label><input type="number" id="dgMeHp" value="${h.c}" min="0" max="${h.mx}"><button type="button" class="dgw-b sm" data-me-hp="set">바꾸기</button></div></div></div>
   <section class="dgw-sec"><div class="dgw-h"><b>상태 이상</b><small>누르면 걸리고 다시 누르면 풀린다</small></div><div class="dgme-st">${ME_ST.map(([k, n]) => `<button type="button" class="st-${k}${ss[k] ? ' on' : ''}" data-me-st="${k}" aria-pressed="${!!ss[k]}">${n}</button>`).join('')}</div></section>
   <section class="dgw-sec"><div class="dgw-h"><b>랭크</b><small>다음 배틀까지 이어진다</small><button type="button" class="dgw-b sm" data-me-rk="reset" ${anyRk ? '' : 'disabled'}>모두 0으로</button></div><div class="dgme-rks">${ME_RK.map(rkBtn).join('')}</div></section>
   ${info.length ? `<section class="dgw-sec dgme-info">${info.map(([a, b, eff]) => `<div><small>${a}</small><b>${b}</b>${eff ? `<p>${H(eff)}</p>` : ''}</div>`).join('')}</section>` : ''}
   ${usedSec(mid)}
   <footer class="dgw-foot"><span>HP 가득, 상태와 랭크 풀림</span>${h.dead ? `<button type="button" class="dgw-b" data-me-heal="revive">HP ${cut(4)} 로 일으키기</button>` : ''}<button type="button" class="dgw-b go" data-me-heal="full">전부 회복</button></footer>`;
    };
    const log = line =>
      A().sysLog(`【탐사】 ${(RO().mons[mid] || {}).name || ''} — ${line}`, 'battle', { mid, img: (RO().mons[mid] || {}).image || '' });
    const setHp = async (v, why) => {
      const m = RO().mons[mid];
      const h = monHp(m);
      v = clamp(Math.round(v), 0, h.mx);
      const ss = Object.assign({}, m.sheetStates || {});
      if (v <= 0) ss.Dead = 1;
      else delete ss.Dead;
      await A().set(P('sheetHp'), v);
      await A().set(P('sheetStates'), Object.keys(ss).length ? ss : null);
      log(`HP ${h.dead ? 0 : h.c} → ${v}/${h.mx}${why ? ' · ' + why : ''}${v <= 0 ? ' · 빈사' : ''}`);
    };
    draw();
    md.addEventListener('click', async e => {
      const b = e.target.closest('[data-me-hp],[data-me-st],[data-me-rk],[data-me-heal],[data-me-use]');
      if (!b) return;
      const m = RO().mons[mid];
      if (!m) return;
      const h = monHp(m);
      if (b.dataset.meUse) {
        const u = await SKU().giveMonUse(mid, b.dataset.uk, b.dataset.meUse);
        if (u) log(`『${u.name}』 횟수 +1 (${u.left + 1}/${u.max})`);
      } else if (b.dataset.meHp) {
        const v = b.dataset.meHp;
        if (v === 'set') await setHp(+(md.querySelector('#dgMeHp') || {}).value || 0, '직접');
        else {
          const [n, dd] = v.slice(1).split('/').map(Number);
          const amt = Math.max(1, Math.floor((h.mx * n) / dd));
          await setHp((h.dead ? 0 : h.c) + (v[0] === '-' ? -amt : amt), v);
        }
      } else if (b.dataset.meSt) {
        const k = b.dataset.meSt;
        const ss = Object.assign({}, m.sheetStates || {});
        let line;
        if (ss[k]) {
          delete ss[k];
          line = `「${stKo(k)}」 풀림`;
        } else {
          if (ME_MAJOR.includes(k)) ME_MAJOR.forEach(x => delete ss[x]);
          ss[k] = stCount(k);
          line = `「${stKo(k)}」`;
        }
        await A().set(P('sheetStates'), Object.keys(ss).length ? ss : null);
        log(line);
      } else if (b.dataset.meRk) {
        const rk = Object.assign(
          { attack: 0, defense: 0, specialattack: 0, specialdefense: 0, speed: 0, accuracy: 0, evasion: 0, critical: 0 },
          m.rank || {}
        );
        if (b.dataset.meRk === 'reset') {
          for (const k in rk) rk[k] = 0;
          await A().set(P('rank'), rk);
          log('랭크 모두 0');
        } else {
          const k = b.dataset.meRk,
            dd = +b.dataset.d;
          rk[k] = clamp((+rk[k] || 0) + dd, -6, 6);
          await A().set(P('rank'), rk);
          log(`${(ME_RK.find(x => x[0] === k) || [k, k])[1]} ${dd > 0 ? '+1' : '−1'} (지금 ${rk[k] > 0 ? '+' : ''}${rk[k]})`);
        }
      } else if (b.dataset.meHeal === 'full') {
        await A().set(P('sheetHp'), h.mx);
        await A().set(P('sheetStates'), null);
        await A().set(P('rank'), { attack: 0, defense: 0, specialattack: 0, specialdefense: 0, speed: 0, accuracy: 0, evasion: 0, critical: 0 });
        log(`전부 회복 — HP ${h.mx}/${h.mx} · 상태 풀림 · 랭크 0`);
      } else if (b.dataset.meHeal === 'revive') await setHp(Math.max(1, Math.floor(h.mx / 4)), '빈사에서 일으킴');
      draw();
    });
  }
  function walkPick(tid) {
    const d = cur();
    const t = (RO().trainers || {})[tid];
    if (!t || !canWalk(tid)) return;
    const ms = RO().mons || {},
      n = WN(d);
    let sel = walkOf(tid);
    const pids = tPids(t).filter(id => ms[id]);
    const team = t.two || A().teamOf(t) ? ` · ${A().twoLabel(t)} 편성` : '';
    const m = openWin(
      pids.length > 2 ? 'dgw-mid' : 'dgw-small',
      `<div class="dgw">${winHead((t.name || '') + team, '동행 포켓몬')}<p class="dgw-note">탐색하며 데리고 다닐 포켓몬을 ${n}체까지 고른다. 야생을 만나면 번호 순서대로 나간다.</p><div class="dgwk" id="dgWk"></div><footer class="dgw-foot"><span id="dgWkSum"></span><button type="button" class="dgw-b" id="dgWkClr">모두 빼기</button><button type="button" class="dgw-b go" id="dgWkOk">이대로 정하기</button></footer></div>`
    );
    const cardHTML = id => {
      const x = ms[id],
        h = monHp(x),
        i = sel.indexOf(id);
      const line = h.dead ? '빈사라 데려갈 수 없다' : [`${h.c} / ${h.mx}`, ...statesOf(x).map(stKo)].join(' · ');
      const items = itemsOf(x);
      return `<button type="button" class="dgwk-c${i >= 0 ? ' on' : ''}" data-id="${H(id)}" aria-pressed="${i >= 0}" ${h.dead ? 'disabled' : ''}><span class="dgwk-pic" style="${bgOf(x.image)}"></span>${i >= 0 ? `<i>${i + 1}</i>` : ''}<b>${H(x.name)} <small>Lv.${H(x.lv || '?')}</small></b>${hpBar(h)}<small>${H(line)}</small>${items.length ? `<small class="it">${items.map(n => MK_ITEMICON.html(n)).join('')}${H(items.join(' · '))}</small>` : ''}</button>`;
    };
    const draw = () => {
      m.querySelector('#dgWk').innerHTML = pids.map(cardHTML).join('') || '<p class="dgw-note">포켓몬이 없다</p>';
      m.querySelector('#dgWkSum').textContent = sel.length ? `${sel.length} / ${n}체 · ${sel.map(id => ms[id].name).join(', ')}` : `0 / ${n}체`;
      m.querySelector('#dgWkClr').disabled = !sel.length;
    };
    draw();
    m.querySelector('#dgWk').onclick = e => {
      const li = e.target.closest('[data-id]');
      if (!li) return;
      const id = li.dataset.id;
      const i = sel.indexOf(id);
      if (i >= 0) sel.splice(i, 1);
      else {
        if (sel.length >= n) sel.shift();
        sel.push(id);
      }
      draw();
    };
    m.querySelector('#dgWkClr').onclick = () => {
      sel = [];
      draw();
    };
    m.querySelector('#dgWkOk').onclick = async () => {
      A().closeModal();
      const before = walkOf(tid).join();
      if (!(await A().set(['roster', 'trainers', tid, 'walk'], sel.length ? sel : null))) return;
      const names = sel.map(id => ms[id].name).join(' · ');
      A().toast(names ? `동행: ${names}` : '동행 포켓몬을 모두 뺐다');
      /* 01-02 망령 「전부 다 해」: 스킬 체크 동행(skill_ui setComp)처럼 바뀐 것을 채팅에도 한 줄 */
      if (sel.join() !== before) A().sysLog(`${t.name} 던전 동행: ${names || '없음'}`, 'battle');
    };
  }
  /* 일행 고르는 창 (js/dg_party.js) — 고른 id 목록, 그냥 닫으면 undefined */
  const ptPick = async o => {
    await A().ensure('dgparty');
    return window.OM_DGPARTY.pick(o);
  };
  const ptMap = ids => Object.fromEntries(ids.map(x => [x, 1]));
  /* 일행 편성 (GM) */
  async function ptSet(d) {
    const v = await ptPick({
      kicker: d.n || '던전',
      title: '일행 편성',
      help: '고른 사람끼리 탐사하고, 배틀에 나가고, 4식 · 6령을 나눠 쓴다.',
      on: party(d),
      ok: '정하기',
      count: 'left'
    });
    if (v) await upd({ [P0(d.id) + 'pt']: ptMap(v) });
  }
  /* 12-31 망령 「파티에서 구경하러 참가한 애도 배틀에서 지시 4식 6령이 반입되고 있는거 같네」: 일행을 안 정하면 좌석에 앉은 모두가 일행이 됐다 → 들어갈 때마다 누가 가는지 고른다.
    처음에는 접속 중인 자리(미참여 빼고)를, 한 번 정한 던전은 그 일행을 골라 둔다 */
  function ptEnter(d) {
    const here = party(Object.assign({}, d, { pt: null })).filter(t => A().online(t));
    return ptPick({
      kicker: d.n || '던전',
      title: '누가 들어가나',
      help: '고른 사람끼리만 배틀에 나가고 4식 · 6령을 나눠 쓴다. 구경하는 사람은 빼 둔다.',
      on: d.pt ? party(d) : here,
      ok: '들어간다',
      count: 'max'
    });
  }
  /* ---------- 야생 조우 → 배틀 (app.js encounter) · 돌아오기 ---------- */
  async function startEnc(d, rid0) {
    if (!gm()) return;
    const id = rid0 || d.at,
      r = R(d)[id];
    const e = encOf(r);
    if (!e) return A().toast('이 방에는 야생 포켓몬을 두지 않았다 — 던전 관리에서 배치');
    if (!e.t) return A().toast('이 방의 야생 무리 트레이너가 시트에 없다');
    await gimEvent('battle', { rid: id });
    const L = party(d),
      walk = {};
    L.forEach(t => (walk[t] = walkOf(t)));
    const ok = await A().encounter({
      left: L,
      right: [r.e],
      walk,
      wn: WN(d),
      dg: { did: d.id, rid: id },
      title: `${d.n || '던전'} · ${r.n || ty(r.t).k}`
    });
    if (ok && (+(d.gx || {}).foe || 0)) await upd({ [P0(d.id) + 'gx/foe']: 0 });
  }
  /* 10-30: 일행 줄의 「6체 / 2체」 칩 — 줄을 누르면 열리는 동행 고르기보다 먼저 받는다 */
  document.addEventListener(
    'click',
    async e => {
      const b = e.target && e.target.closest && e.target.closest('[data-dgtwo]');
      if (!b) return;
      e.stopPropagation();
      e.preventDefault();
      const t = (RO().trainers || {})[b.dataset.dgtwo];
      if (t && A().cycleTwo) await A().cycleTwo(t.id);
    },
    true
  );
  document.addEventListener('click', e => {
    if (e.target && e.target.closest && e.target.closest('button[data-s]'))
      setTimeout(() => {
        try {
          retSync();
        } catch (_) {}
      }, 60);
  });
  function retSync() {
    let el = document.getElementById('dgRet');
    const b = ST().state.battle || {},
      d = cur();
    /* 10-26 망령: RP 화면에서도 떠 있어 아래 줄과 겹쳤다 — 배틀 탭을 보고 있을 때만 */ const want =
      gm() && !!d && ST().state.scene === 'battle' && !!b.dg && b.dg.did === d.id && !!document.querySelector('button[data-s="battle"].on');
    if (!want) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('button');
      el.id = 'dgRet';
      el.type = 'button';
      el.className = 'dg-ret';
      el.textContent = '⛩ 던전으로 돌아가기';
      el.title = '배틀을 마치고 던전 방으로 (결과 정리 · 클리어 표시)';
      el.onclick = retOpen;
      document.body.append(el);
    }
  }
  /* 10-31 망령 개수: 「9. 결과 정리를 했는데도 『결과 정리 먼저』」 — battle.resultAt(battle_ui 결과 정리)로 이미 했는지 본다.
    「4. 배틀 승/패 경계도를 전투마다」 — 방 r.aw(이김) · r.alo(짐), 없으면 던전 d.aw · d.alo. 이김/짐/올리지 않음을 고르고 수치를 고칠 수 있다.
    「4식 · 6령」 · 【N/시】 — 배틀에서 쓴 횟수(배틀 쪽 사본)를 시트에 돌려 적고(app carryOps) 배틀을 done 으로 (파티 현황 · 체크 · 휴식이 시트 쪽을 본다) */
  /* 10-31 망령 「예전 던전도 지면 +10」: 방 값 → 던전 값 → 시뮬 자동 생성 던전(d.src)이면 시뮬 규칙 기본값(이기면 +5 · 보스방 0 · 지면 +10) → 0. 01-03: 경계도 규칙에 적은 값이 있으면 던전 값보다 먼저 */
  const isAuto = d => !!(d && d.src && (d.src.tier || d.src.seed));
  const awOf = (d, r) => r.aw ?? (r.t === 'boss' ? 0 : (alRule(d).win ?? d.aw ?? (isAuto(d) ? 5 : 0))),
    aloOf = (d, r) => r.alo ?? alRule(d).lose ?? d.alo ?? (isAuto(d) ? 10 : 0);
  /* 경계도 규칙 저장: 이 던전만(d.alr) 또는 모든 던전(dg.alr — 이어 둔 세션 노트 캠페인 설정에도 같이 적는다) */
  async function alSave(where, own, did) {
    if (where === 'one') return upd({ [P0(did) + 'alr']: own });
    const N = window.OM_NOTES;
    const sent = N && N.putAlr ? await N.putAlr(own) : null;
    return upd(sent == null ? { alr: own } : { alr: own, alrNt: sent });
  }
  /* 세션 노트 설정에서 「모든 던전」 규칙을 고쳤으면 받아 온다 — 지난번에 본 글(alrNt)과 달라졌을 때만 쓴다 */
  async function alPull() {
    const N = window.OM_NOTES;
    if (!gm() || !N || !N.getAlr) return;
    const text = await N.getAlr();
    if (text == null || text === (D0().alrNt || '')) return;
    await upd({ alr: AR.clean(text), alrNt: text });
  }
  /* 경계도 창 (dg_alert.js) 에 넘기는 것 — 배틀 승패로 바뀌는 값은 방마다 달라 GM 만 본다 */
  function alOpen(did) {
    const battle = d => {
      const r = R(d)[d.at] || {};
      const num = n => (n ? sgn(n) : '변화 없음');
      return gm()
        ? [
            ['이 방 배틀에서 이기면', num(awOf(d, r))],
            ['이 방 배틀에서 지면', num(aloOf(d, r))]
          ]
        : [];
    };
    const one = () => (all()[did] ? Object.assign({}, all()[did], { id: did }) : null);
    window.OM_DGAL.open({
      openWin,
      winHead,
      act,
      cur: did ? one : cur,
      edit: !!did,
      gm,
      battle,
      rule: alRule,
      common: () => D0().alr,
      save: alSave
    });
    alPull();
  }
  function retOpen() {
    const d = cur(),
      b = ST().state.battle || {};
    if (!d || !b.dg) return;
    const rid0 = b.dg.rid,
      r = R(d)[rid0] || {};
    const MS = Object.values(b.mons || {});
    const foes = MS.filter(m => m.side === 'right'),
      mine = MS.filter(m => m.side === 'left');
    const dead = m => ((m.hp || {}).cur || 0) <= 0;
    const win = foes.length > 0 && foes.every(dead),
      lose = !win && mine.length > 0 && mine.every(dead);
    const res = !!b.resultAt;
    const al = alOn(d);
    const aw = awOf(d, r),
      alo = aloOf(d, r);
    const pick = win ? 'w' : lose ? 'l' : 'n';
    const name = r.n || ty(r.t).k;
    const monChip = x => {
      const h = { c: Math.max(0, +(x.hp || {}).cur || 0), mx: Math.max(1, +(x.hp || {}).max || 1) };
      return `<span class="dgrt-m${h.c ? '' : ' ko'}"><i style="${bgOf(x.image)}"></i><span><b>${H(x.name || '')}</b>${hpBar(h)}<small>${h.c ? `${h.c} / ${h.mx}` : '쓰러짐'}</small></span></span>`;
    };
    const check = (id, on, off, title, sub) =>
      `<label class="dgw-ck${off ? ' off' : ''}"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''}><span><b>${title}</b><small>${sub}</small></span></label>`;
    const AL_OPT = [
      ['w', '이겼다', aw],
      ['l', '졌다', alo],
      ['n', '그대로', 0]
    ];
    const head = win ? '야생을 모두 쓰러뜨렸다' : lose ? '일행이 모두 쓰러졌다' : '아직 서 있는 포켓몬이 있다';
    const m = openWin(
      'dgw-mid',
      `<div class="dgw">${winHead(`${d.n || '던전'} · ${name}`, '던전으로 돌아가기')}
   <div class="dgrt ${pick}"><b>${head}</b><small>${win || lose ? '' : '도망 · 포획 · 중단이면 이대로 돌아가도 된다. '}${res ? '결과 정리를 마쳐서 HP 와 상태가 시트에 남았다.' : 'HP 와 상태를 시트에 남기려면 결과 정리를 먼저 한다.'}</small>
    <div class="dgrt-ms"><div>${mine.map(monChip).join('')}</div><div>${foes.map(monChip).join('')}</div></div></div>
   ${check('dgRetClr', win, false, `「${H(name)}」 클리어 표시`, '이 방의 야생 기척을 없앤다')}
   ${check('dgRetBr', (win || lose) && r.t !== 'boss', !res, '배틀 뒤 숨돌리기', res ? restLines(SKU().restCfg('breath')).join(' · ') : '결과 정리를 한 뒤에 쓸 수 있다')}
   ${al ? `<section class="dgw-sec"><div class="dgw-h"><b>경계도</b><small>지금 ${clamp(+d.al || 0, 0, 100)}%</small></div><div class="dgrt-al">${AL_OPT.map(([v, x, a]) => `<button type="button" data-ral="${v}"><b>${x}</b><small>${a ? sgn(a) : '변화 없음'}</small></button>`).join('')}<label>올릴 값<input type="number" id="dgRetAlN"></label></div></section>` : ''}
   <footer class="dgw-foot"><span></span><button type="button" class="dgw-b${res ? '' : ' go'}" id="dgRetRes">${res ? '결과 정리 다시' : '결과 정리 먼저'}</button><button type="button" class="dgw-b${res ? ' go' : ''}" id="dgRetGo">던전으로</button></footer></div>`
    );
    const num = m.querySelector('#dgRetAlN');
    let ak = al ? pick : 'n';
    const alPick = v => {
      ak = v;
      num.value = AL_OPT.find(x => x[0] === v)[2];
      num.disabled = v === 'n';
      m.querySelectorAll('[data-ral]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ral === v));
    };
    if (al) {
      alPick(ak);
      m.querySelectorAll('[data-ral]').forEach(b => (b.onclick = () => alPick(b.dataset.ral)));
    }
    m.querySelector('#dgRetRes').onclick = () => {
      A().closeModal();
      try {
        window.OM_BATTLE_UI.action({ act: 'result' });
      } catch (e) {}
    };
    m.querySelector('#dgRetGo').onclick = async () => {
      const clr = m.querySelector('#dgRetClr').checked;
      const an = num ? Math.round(+num.value || 0) : 0;
      A().closeModal();
      const now = ST().state.battle || b;
      await A().setMany([...A().carryOps(now), ...A().coBackOps(now), [['battle', 'done'], 1]]);
      if (clr && R(d)[rid0]) await upd({ [P0(d.id) + 'r/' + rid0 + '/c']: 1 });
      /* 11-05 망령 「배틀이 끝나면 숨돌리기 하나 줘」: 결과 정리 뒤(시트 HP 기준) · 휴식 경계도 −10 은 없음 · 경계도 30 미만이면 한 단계 위(세이프룸과 같음) */
      {
        const br = m.querySelector('#dgRetBr');
        if (br && br.checked && res) {
          const K = SKU();
          if (K && K.applyRest) {
            try {
              await restGo(d, 'breath', party(d), `${d.n || '던전'} · 배틀 뒤`);
            } catch (e) {
              console.warn('배틀 뒤 숨돌리기', e);
            }
          }
        }
      }
      if (al && ak !== 'n' && an) await alAdd(an, ak === 'w' ? '배틀 승리' : '배틀 패배');
      if (ak === 'w' || ak === 'l')
        try {
          await gimEvent(ak === 'w' ? 'win' : 'lose', {});
        } catch (e) {}
      await A().set(['battle', 'dg'], null);
      await A().set(['scene'], 'rp');
      notice(`⛩ ${ro(d.n || '던전')} 돌아왔다${clr ? ` — 「${r.n || ty(r.t).k}」 클리어` : ''}`);
      try {
        A().goView('rp');
      } catch (e) {}
    };
  }

  /* 지도 연계 (10-26 망령): 지도 장소에 던전을 걸어 두고 그 핀에서 바로 진입 — rp_ui 의 지도 메뉴가 부른다 */
  function list() {
    return Object.entries(all()).map(([id, d]) => ({ id, n: d.n || '이름 없는 던전', rooms: Object.keys(R(d)).length, opts: startOptions(d) }));
  }
  /* keep = 던전 탭의 단추 — 휴식 올림 · 보스 내림 · 길잡이 값을 남긴 채 이어 들어간다 */
  async function enter(id, s, from, keep) {
    const d = all()[id];
    if (!d || !gm()) return false;
    const o = startOptions(d);
    s = s && R(d)[s] ? s : (o[0] || [])[0];
    if (!s) return (A().toast('던전에 방이 없다 — 던전 관리에서 만든다'), false);
    const who = await ptEnter(d);
    if (!who) return false;
    const pt = ptMap(who);
    const p = P0(id);
    await alPull();
    const start = alRule(d).start;
    if (
      await upd({
        field: { mode: 'dungeon', did: id, t: Date.now() },
        [p + 'pt']: pt,
        [p + 'at']: s,
        [p + 'r/' + s + '/s']: 1,
        [p + 'al']: alOn(d) ? start : 0,
        ...(keep ? {} : { [p + 'restUp']: null, [p + 'bossDn']: null, [p + 'guide']: null })
      })
    ) {
      const T = RO().trainers || {};
      notice(
        `⚔ 던전 진입 — ${d.n || '던전'}${from ? ' (' + from + ')' : ''}${alOn(d) ? ` · 경계도 ${start}%` : ''}\n일행: ${who.map(t => (T[t] || {}).name || t).join(' · ')}`
      );
      skStart(Object.assign({}, d, { pt }));
      return true;
    }
    return false;
  }
  /* 11-01 은열쇠: 던전 시작 — 손패가 빈 일행은 덱 설정 「시작 손패」만큼 뽑는다 */
  /* 11-04 05:12 망령 「응 가득 채워. 물론 대가로 빼 둔 걸 제외하고」: 던전에 들어갈 때 일행의 4식 · 6령을 가득으로(fullOf = 2체 기준 고른 것 · 각성체 대가 0) */
  async function ordFill(d) {
    const RT = RO().trainers || {};
    const ops = [],
      L = [];
    for (const tid of party(d)) {
      const t = RT[tid];
      if (!t) continue;
      const F = fullOf(tid, t);
      if (!F || !Object.keys(F).length) continue;
      const cur = t.orderCount || {};
      const nx = Object.assign({}, cur, F);
      let up = 0;
      for (const k in F) if ((+cur[k] || 0) !== (+F[k] || 0)) up++;
      if (!up) continue;
      ops.push([['roster', 'trainers', tid, 'orderCount'], nx]);
      L.push(t.name || tid);
    }
    if (!ops.length) return;
    try {
      if (await A().setMany(ops)) notice(`【4식 · 6령】 던전 진입 — 가득 채움 (각성체 대가 칸 제외): ${L.join(' · ')}`);
    } catch (e) {
      console.warn('ordFill', e);
    }
  }
  function skStart(d) {
    ordFill(d).catch(e => console.warn(e));
    setTimeout(() => gimEvent('enter', {}).catch(e => console.warn(e)), 300);
    try {
      const DK = window.OM_DECK_UI;
      if (DK && DK.beat) DK.beat('start', party(d)).catch(e => console.warn(e));
    } catch (e) {}
  }
  function nameOf(id) {
    const d = all()[id];
    return d ? d.n || '이름 없는 던전' : '';
  }
  /* ---------- 11-04 던전 기믹 (망령 「던전 기믹도 로직화 시키고 시스템에 넣을 방법」 · 노트 27) ----------
    d.gim = [{id, n 이름, on 'room'(처음 들어가는 방) | 'rest'(세이프룸 휴식) | 'check'(던전 체크 실패) | 'battle'(조우 직전), every N번째마다, where [방 종류 · 방 id], to 'all' | 'healthiest' | 'lead' | 'random',
              do {step 상태 단계 · al 경계도 · hp 동행 HP 비율 · foeLv 다음 조우 Lv · bossLv 보스방 Lv · rest 휴식 단계 −}, unless {type 동행 타입 · flag 표식}, memo}]
    방 r.rw = {flag, memo}: 그 방을 떠날 때 표식을 얻는다(d.fl) → unless.flag 가 그 표식이면 기믹이 꺼진다. 『미궁 포텐셜』(던전 배틀 안의 고유)은 이것과 다르다 — 야생 트레이너 시트의 고유 · 효과 엔진 */
  const GIM_ON = ['room', 'rest', 'check', 'battle'],
    GIM_TO = ['all', 'healthiest', 'lead', 'random'];
  function gimNorm(L) {
    return (L || [])
      .slice(0, 12)
      .map((g, i) => {
        if (!g || typeof g !== 'object') return null;
        const o = {
          id: sKey(String(g.id || 'g' + (i + 1))) || 'g' + (i + 1),
          n: sTxt(g.n || g.name || g.id || '기믹', 30),
          on: GIM_ON.includes(g.on) ? g.on : 'room'
        };
        if (+g.every > 1) o.every = clamp(Math.round(+g.every), 2, 9);
        if (Array.isArray(g.where) && g.where.length) o.where = g.where.slice(0, 12).map(x => sTxt(x, 20));
        if (GIM_TO.includes(g.to)) o.to = g.to;
        const d = g.do || {},
          q = {};
        for (const f of ['step', 'al', 'foeLv', 'bossLv', 'rest']) if (+d[f]) q[f] = clamp(Math.round(+d[f]), -50, 50);
        if (d.hp && /^\d+\/\d+$/.test(String(d.hp))) q.hp = String(d.hp);
        o.do = q;
        const u = g.unless || {},
          uu = {};
        if (u.type) uu.type = sTxt(u.type, 10);
        if (u.flag) uu.flag = sTxt(u.flag, 20);
        if (Object.keys(uu).length) o.unless = uu;
        if (g.cond && g.cond.fail) o.cond = { fail: 1 };
        if (g.memo) o.memo = sTxt(g.memo, 120);
        return o;
      })
      .filter(Boolean);
  }
  async function gimEvent(on, ctx) {
    ctx = ctx || {};
    const G = window.OM_DG_GIM;
    const d = cur();
    if (!G || !d || !gm()) return ctx;
    return G.run(on, ctx, { d, R, party, walkOf, alAdd, upd, P0, notice });
  }
  /* 방을 떠날 때 그 방의 곁방 보상 표식을 얻는다 */
  async function gimLeave(d, rid) {
    const r = R(d)[rid];
    if (!r || !r.rw || !r.rw.flag || (d.fl || {})[r.rw.flag]) return;
    if (await upd({ [P0(d.id) + 'fl/' + r.rw.flag]: 1 }))
      notice(`[${d.n || '던전'}] ✦ 표식 「${r.rw.flag}」 을 얻었다${r.rw.memo ? ' — ' + r.rw.memo : ''}`);
  }
  /* 10-28: 스킬 체크 패널티의 경계도(skill_ui pen.al) — 탐색 중인 던전의 경계도를 올린다. 경계도를 끈 던전 · 던전 밖이면 아무 일도 안 한다 */
  async function alAdd(delta, why, opt) {
    opt = opt || {};
    const d = cur();
    if (!d || !alOn(d) || !+delta) return '';
    const before = clamp(+d.al || 0, 0, 100),
      after = clamp(before + +delta, 0, 100);
    if (after === before) return '';
    if (!(await upd({ [P0(d.id) + 'al']: after }))) return '';
    if (!opt.quiet) notice(`[${d.n || '던전'}] 경계도 ${after > before ? '+' : ''}${after - before}${why ? ' (' + why + ')' : ''} → ${after}%`);
    /* 11-04 기믹 「경계도가 기준을 넘을 때」 — 기믹 자신이 올린 경계도(quiet)는 다시 걸지 않는다 */ if (!opt.quiet && after > before)
      try {
        await gimEvent('alert', { from: before, to: after });
      } catch (e) {}
    return `경계도 ${after > before ? '+' : ''}${after - before} → ${after}%`;
  }
  /* 01-03 야생 기본 기술 『경계』 (battle_ui 044_wary.js): 턴 종료까지 버틴 마리마다 따로 굴려 올린다 */
  async function waryUp(names) {
    for (const name of names) if (cur()) await alAdd(AR.waryRoll(alRule(cur())), `${name} 『경계』`);
  }
  /* 11-04: 조우 때 야생 Lv — 경계도 50 이상 보스방 +5 · 70 이상 +5 (app.js encounter 가 쓴다) */
  function alFoe(did, rid) {
    const d = all()[did];
    if (!d) return 0;
    const a = clamp(+d.al || 0, 0, 100);
    const boss = (R(d)[rid] || {}).t === 'boss';
    const gx = d.gx || {};
    return (alOn(d) ? AR.foeLv(alRule(d), a, boss, d.bossDn) : 0) + (+gx.foe || 0) + (boss ? +gx.boss || 0 : 0);
  }
  /* 예전에 가져온 야생 시트에 던전 표시(wdg)를 단다 — GM 화면에서 한 번씩 */
  async function wildTag() {
    if (!gm()) return 0;
    const T = RO().trainers || {};
    const ops = [];
    for (const [did, d] of Object.entries(all()))
      for (const r of Object.values(R(d))) {
        const t = r && r.e && T[r.e];
        if (t && t.wild && !t.wdg && !ops.some(o => o[0][2] === t.id)) ops.push([['roster', 'trainers', t.id, 'wdg'], did]);
      }
    if (ops.length) await A().setMany(ops);
    return ops.length;
  }
  return {
    feField,
    feNorm,
    wildTag,
    wildOf,
    wildOrphans,
    wildDrop,
    alFoe,
    gimEvent,
    gimNorm,
    render,
    rpSync,
    rpFit,
    onState,
    on,
    cur,
    TY,
    list,
    enter,
    nameOf,
    party,
    walkOf,
    companyOf,
    startEnc,
    alAdd,
    waryUp,
    dgNorm,
    dgOut,
    wMake,
    dgAll: all,
    dgUpd: upd,
    edOpen: id => {
      DG.ed = id;
    }
  }; /* 10-29 dgNorm · dgOut · dgAll · dgUpd: 세션 노트와 던전 주고받기(notes_link.js) */
})();
