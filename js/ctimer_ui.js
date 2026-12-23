/* ---------- 11-11 망령 「커뮤 장면 타이머 — 체스 시계처럼 · 일시 정지 · 자기 씬이 끝나면 남은 시간이 멈춤」 (감우) ----------
   state.rp.ctimer = {on, base(분), bank:{좌석: 남은 ms}, run:지금 씬 주인 좌석|'', since:흐르기 시작한 시각(0 = 멈춤), runAt:이 씬을 연 시각, at}
   - 서버에는 버튼을 누를 때만 한 번 쓴다(시작 · 멈춤 · 이어서 · 씬 종료 · ±1분 · 채우기). 1초마다 줄어드는 숫자는 각자 브라우저가 계산한다.
   - 시간 통 = 좌석(PL)마다 하나. 0 이 지나면 알림만 하고 넘친 시간(+m:ss)을 빨갛게 센다(끝내는 건 GM).
   - 조작은 GM. 좌석은 rp 를 못 쓰니 「내 씬 종료」는 pub.<좌석>.ctEnd 에 적고, GM 화면이 보고 대신 끝낸다. */
'use strict';
window.OM_CTIMER = (() => {
  const A = () => window.OM_APP;
  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const gm = () => A() && A().ST.role === 'gm';
  /* 12-12 망령 「이거 두번씩 뜨는데」: 좌석 요청(씬 오픈 · 씬 종료)을 대신 처리하는 일은 GM 창 하나만 — 두 창이 같이 처리해 공지 · 로그가 두 번 찍혔다 */
  const gmAuto = () => gm() && (!A().gmLead || A().gmLead());
  const T0 = () => (A().ST.state.rp || {}).ctimer || null;
  /* 자리에 앉은 좌석 — 아무도 안 앉았으면(GM 혼자 미리 볼 때) 로스터 트레이너 · 시간 통이 이미 있는 사람도 */
  /* 12-12 망령 「이것도 그 숨김 설정에 연동되게」: 스킬 체크 상태 탭에서 숨긴 트레이너(skill.trainers[id].hide)는 장면 타이머 목록에서도 뺀다 — 지금 씬 주인은 남긴다 */
  const skHidden = (st, s) => !!(((st.skill || {}).trainers || {})[s] || {}).hide;
  const seatsAll = () => {
    const st = A().ST.state;
    const L = Object.keys(st.seats || {});
    const base = L.length ? L : Object.keys((st.roster || {}).trainers || {});
    const bk = Object.keys(((st.rp || {}).ctimer || {}).bank || {});
    return [...new Set([...base, ...bk.filter(k => base.includes(k) || L.length === 0)])];
  };
  const seats = () => {
    const st = A().ST.state;
    const run = ((st.rp || {}).ctimer || {}).run;
    return seatsAll().filter(s => s === run || !skHidden(st, s));
  };
  const setHidden = (s, on) => A().set(['skill', 'trainers', s, 'hide'], on ? 1 : 0);
  function hiddenRowHtml() {
    const st = A().ST.state;
    const H = seatsAll().filter(s => skHidden(st, s));
    if (!H.length) return '';
    return `<div class="small dim" style="margin-top:8px">숨긴 자리 (스킬 체크와 같이) — ${H.map(s => `<button class="btn xs ghost" data-m="unhide" data-s="${esc(s)}">${esc(nameOf(s))} 보이기</button>`).join(' ')}</div>`;
  }
  const nameOf = s => {
    const ST = A().ST;
    return (((ST.state.roster || {}).trainers || {})[s] || {}).name || ((ST.state.seats || {})[s] || {}).name || s;
  };
  const baseMs = T => Math.max(1, +(T && T.base) || 30) * 60000;
  /* 12-13 망령 「씬 개시할 때 타이머 소모 안하는 옵션도 — 개인플 같은거」: T.free = 지금 씬은 시간 통을 안 쓴다(씬은 열리지만 남은 시간이 그대로) */
  const flows = (T, s) => T.run === s && T.since && !T.free;
  function rem(T, s, now) {
    const b = T.bank && T.bank[s] != null ? +T.bank[s] : baseMs(T);
    return b - (flows(T, s) ? (now || Date.now()) - T.since : 0);
  }
  function fmt(ms) {
    const neg = ms < 0;
    let s = Math.ceil(Math.abs(ms) / 1000);
    if (neg) s = Math.floor(Math.abs(ms) / 1000);
    const m = Math.floor(s / 60);
    return (neg ? '+' : '') + m + ':' + String(s % 60).padStart(2, '0');
  }
  const clone = T => JSON.parse(JSON.stringify(T || {}));
  function commit(T, now) {
    if (T.run && T.since) {
      T.bank = T.bank || {};
      T.bank[T.run] = rem(T, T.run, now);
      T.since = 0;
    }
    return T;
  }
  async function save(T, log, sec) {
    T.at = Date.now();
    const ok = await A().set(['rp', 'ctimer'], T);
    if (ok !== false && log) A().sysLog('⏱ ' + log, 'sys', sec ? { sec } : undefined);
    return ok;
  } /* 11-13 sec: 로그 구역(씬) 표시 — 로그 저장 「씬 · 배틀 구역」 */
  /* ---------- 동작 (GM) ---------- */
  async function start(s, o) {
    o = o || {};
    const now = Date.now();
    const T = commit(clone(T0() || { on: true, base: 30, bank: {} }), now);
    const prev = T.run && T.run !== s ? T.run : '';
    T.on = true;
    if (T.fresh && T.run !== s) {
      T.bank = T.bank || {};
      T.bank[s] = baseMs(T);
    }
    T.run = s;
    T.since = now;
    T.runAt = now; /* 11-13 fresh: 씬마다 기본 시간으로 새로 */
    T.free = !!o.free;
    return save(
      T,
      `${prev ? `${nameOf(prev)} 씬 멈춤(남은 ${fmt(rem(T, prev, now))}) → ` : ''}${nameOf(s)} 씬 시작 — ${T.free ? `개인플 · 시간 안 씀 (남은 ${fmt(rem(T, s, now))} 그대로)` : `남은 ${fmt(rem(T, s, now))}`}`,
      o.noSec ? null : { k: 'scene', op: 'open', n: nameOf(s) }
    );
  }
  async function pause() {
    const T = clone(T0());
    if (!T.run || !T.since) return;
    commit(T, Date.now());
    return save(T, `일시 정지 — ${nameOf(T.run)} 남은 ${fmt(rem(T, T.run))}`);
  }
  async function resume() {
    const T = clone(T0());
    if (!T.run || T.since) return;
    T.since = Date.now();
    return save(T, `다시 흐름 — ${nameOf(T.run)}`);
  }
  async function end(byPl) {
    const T = clone(T0());
    if (!T.run) return;
    const s = T.run;
    commit(T, Date.now());
    const wasFree = !!T.free;
    T.run = '';
    T.since = 0;
    T.free = false;
    return save(
      T,
      `${nameOf(s)} 씬 종료${wasFree ? ' (개인플)' : ''}${byPl ? ' (본인)' : ''} — 남은 ${fmt(rem(T, s))}`,
      byPl && T.pl !== false ? null : { k: 'scene', op: 'close' }
    );
  }
  async function adj(s, d) {
    const now = Date.now();
    const T = commit(clone(T0() || { on: true, base: 30, bank: {} }), now);
    T.bank = T.bank || {};
    T.bank[s] = rem(T, s, now) + d;
    if (T.run === s && T0() && T0().since) T.since = now;
    return save(T, `${nameOf(s)} ${d > 0 ? '+' : '−'}${Math.abs(d / 60000)}분 → ${fmt(T.bank[s])}`);
  }
  async function fill(min) {
    min = Math.max(1, Math.min(600, +min || 30));
    const T = clone(T0() || {});
    T.on = true;
    T.base = min;
    T.bank = {};
    for (const s of seats()) T.bank[s] = min * 60000;
    T.run = '';
    T.since = 0;
    return save(T, `장면 타이머 — 모두 ${min}분으로 채움`);
  }
  async function setOn(on) {
    const T = clone(T0() || { base: 30, bank: {} });
    if (!on) commit(T, Date.now());
    T.on = !!on;
    if (!on) {
      T.run = '';
      T.since = 0;
    }
    return save(T, on ? '장면 타이머 켬' : '장면 타이머 끔');
  }
  /* ---------- 좌석: 내 씬 종료 요청 ---------- */
  /* 11-13 21:39 망령 「씬 오픈 · 씬 종료는 PL 도」: 좌석은 rp 를 못 쓰니 pub.<좌석>.ctOpen 에 적고 GM 화면이 대신 연다 — 공지 [씬 오픈] + 자기 시계. 끝낼 때도 공지 [씬 종료] */
  const plOk = T => !!(T && T.on && T.pl !== false);
  /* 12-16 미사그 캠퍼스 제보 「개인플 버튼을 눌러도 여는 중으로 바뀌기만 할 뿐」: 좌석의 씬 오픈 요청은 GM 화면이 처리하는데, GM 이 없었다.
    접속 중인 GM 창(나 말고)이 있는지 — 없으면 개인플은 GM 없이 열고(시간을 안 쓰니 시계가 필요 없다), 시간이 흐르는 씬 오픈은 안내만 */
  const gmOnline = () => {
    const app = A();
    if (!app.presList) return true;
    return app.presList().some(p => p.role === 'gm' && !p.me);
  };
  async function plOpen(free) {
    const ST = A().ST,
      T = T0();
    if (ST.role !== 'seat' || !plOk(T)) return;
    if (T.run && T.run !== ST.seat) return A().toast(`지금은 ${nameOf(T.run)} 씬 — 끝난 뒤에 열 수 있다`);
    if (T.run === ST.seat) return;
    if (!gmOnline()) {
      if (free) return plScene('open', { free: true });
      return A().toast('GM 화면이 없어 시간이 흐르는 씬은 열 수 없다 — 「∞ 개인플」로 열거나 GM 이 들어온 뒤에 눌러 줘');
    }
    const req = free ? { at: Date.now(), free: 1 } : { at: Date.now() };
    if (await A().set(['pub', ST.seat, 'ctOpen'], req))
      A().toast(free ? '개인플 씬 오픈을 알렸다 — 시간은 안 쓴다' : '씬 오픈을 알렸다 — GM 화면에서 열린다');
  }
  /* ---------- 11-15 망령 「웹툴 RP 에서 PL 들도 씬을 열고 닫게 — 자기들끼리 개인플 할 때도 있으니까」 ----------
    장면 타이머가 꺼져 있을 때(켜져 있으면 위의 시계 버튼 그대로) 좌석 줄에 「▶ 씬 오픈」 · 「■ 씬 종료」. GM 화면이 없어도 된다:
    공지 배너 = pub.<좌석>.banner (rp_ui tickBanner 가 rp.banner 와 함께 보고 가장 새것) · 로그 = 채팅 줄(bat:'sys') + data.sec → 로그 구역(씬).
    방 설정 「플레이어도 씬 오픈 · 씬 종료」(rp.ctimer.pl)를 끄면 안 보인다. 남이 연 씬도 닫을 수 있다(신뢰 기반 · 개인플용) */
  const plFree = () => {
    const ST = A().ST;
    const T = T0();
    return ST.role === 'seat' && !!ST.seat && !(T && T.on) && !(T && T.pl === false);
  };
  const SM = { k: '', v: null };
  function lastScene() {
    const L = A().ST.log || [];
    const k = [L.length, L.length ? L[L.length - 1].id : 0, (A().ST.sceneMark || {}).id].join(':');
    if (SM.k !== k) {
      SM.k = k;
      const S = (A().logSecs ? A().logSecs() : []).filter(x => x.k === 'scene');
      SM.v = S[S.length - 1] || null;
    }
    return SM.v;
  }
  function curScene() {
    const s = lastScene();
    return s && !s.z ? s : null;
  }
  /* 11-15 14:12 망령 「타이머 없어도 배경 / BGM 바꿀 수 있게 · 씬 종료 누르면 꺼지게」: 좌석은 rp 를 못 쓰니 pub.<좌석>.rpOv = {a: 씬 구역 첫 줄 id, at, v:{bg · bgm · map · recentBg · recentBgm}}.
    모두의 화면이 rp 위에 덮어 본다(rp_ui R()) — 가장 새 덮개 하나, 그 씬(마지막 씬 구역)이 그대로이고 GM 이 그 뒤로 rp.bg · bgm · map 을 안 바꿨을 때만(rp.ovAt).
    PL 이 씬 종료를 누르면 그 씬 덮개의 bgm 을 끈다(배경은 남김). 새 씬이 열리거나 GM 이 배경 · BGM 을 고르면 덮개는 저절로 물러난다. */
  const OVK = ['bg', 'bgm', 'map', 'recentBg', 'recentBgm'];
  /* 12-24 망령 「미사그 2 브금이 눌러도 채팅창에만 뜨고 재생이 안 돼요」: 닫힌 씬의 덮개(bgm: null)가 남아, 그 뒤 좌석이 방(rp)에 건 곡까지 가렸다.
    덮개보다 나중에 방에 건 배경 · BGM 이 있으면 그 칸은(최근 목록도) 덮지 않는다 */
  const OV_RECENT = { bg: 'recentBg', bgm: 'recentBgm' };
  function ovLive(o, rp) {
    const v = Object.assign({}, o.v);
    for (const k in OV_RECENT) {
      if (!rp[k] || !(+rp[k].at > +o.at)) continue;
      delete v[k];
      delete v[OV_RECENT[k]];
    }
    return Object.assign({}, o, { v });
  }
  function ovCur() {
    const st = A().ST.state;
    const rp = st.rp || {},
      pub = st.pub || {};
    const sc = lastScene();
    if (!sc) return null; /* 상태는 제자리에서 바뀌므로(applyLocal) 기억해 두지 않고 매번 본다 — 좌석 수만큼만 돈다 */
    let best = null;
    for (const k in pub) {
      const o = pub[k] && pub[k].rpOv;
      if (o && o.v && +o.a === +sc.a && +o.at > +(rp.ovAt || 0) && (!best || +o.at > +best.at)) best = o;
    }
    return best && ovLive(best, rp);
  }
  function ovRp(rp) {
    try {
      const o = ovCur();
      if (!o) return rp;
      const r = Object.assign({}, rp);
      for (const k of OVK) if (Object.prototype.hasOwnProperty.call(o.v, k)) r[k] = o.v[k];
      return r;
    } catch (e) {
      return rp;
    }
  }
  /* 장면 타이머가 켜진 방에서 GM 없이 연 개인플 씬 — 로그 구역만 있고 T.run 은 없음 · 이름 끝 「(개인플)」 */
  const FREE_SCENE_RE = /\(개인플\)$/;
  function freeSceneOf(T) {
    const cur = plOk(T) && !T.run ? curScene() : null;
    return cur && FREE_SCENE_RE.test(cur.n || '') ? cur : null;
  }
  /* 12-22 제보 「캠퍼스 1에서 PL 이 씬을 열어도 배경 버튼이 안 나온다」: 타이머가 켜진 방의 개인플 씬도 앉은 PL 이 배경 · BGM · 지도를 바꾼다 */
  const plOwn = () => {
    const ST = A().ST;
    if (plFree()) return !!curScene();
    return ST.role === 'seat' && !!ST.seat && !!freeSceneOf(T0());
  };
  function setIn(o, p, v) {
    if (!p.length) return v;
    const r = o && typeof o === 'object' ? (Array.isArray(o) ? o.slice() : Object.assign({}, o)) : {};
    r[p[0]] = setIn(r[p[0]], p.slice(1), v);
    if (v === null && p.length === 1) delete r[p[0]];
    return r;
  }
  async function ovWrite(orig, path, value) {
    const ST = A().ST;
    const sc = curScene() || lastScene();
    if (!sc) return false;
    const cur = ovCur();
    const eff = ovRp(ST.state.rp || {});
    const k = path[1];
    const nv = path.length === 2 ? (value === undefined ? null : value) : setIn(eff[k], path.slice(2), value === undefined ? null : value);
    const v = Object.assign({}, cur && +cur.a === +sc.a ? cur.v : {}, { [k]: nv });
    return orig.call(A(), ['pub', ST.seat, 'rpOv'], { a: sc.a, at: ovNow(), v });
  }
  const ovNow = () => {
    const st = A().ST.state;
    let t = Math.max(Date.now(), +((st.rp || {}).ovAt || 0) + 1);
    const c = ovCur();
    if (c) t = Math.max(t, +c.at + 1);
    return t;
  }; /* 기기마다 시계가 어긋나도 차례가 맞게 */
  let PLBUSY = 0;
  /* 12-16: 장면 타이머가 켜져 있어도 GM 이 없을 때의 개인플(o.free)과 그 씬 닫기는 이 길(GM 없이)로 — 타이머 씬이 흐르는 중이면 안 된다 */
  const plSceneOk = o => plFree() || (o && o.free && A().ST.role === 'seat' && plOk(T0()) && !T0().run);
  async function plScene(op, o) {
    const ST = A().ST;
    if (!plSceneOk(o) || PLBUSY) return;
    let n = '';
    if (op === 'open') {
      const cur = curScene();
      const v = prompt(cur ? `지금 「${cur.n || '씬'}」이 열려 있다 — 닫고 새 씬을 연다.\n씬 이름 (비우면 내 이름)` : '씬 이름 (비우면 내 이름)', '');
      if (v === null) return;
      n = v.trim().replace(/\s+/g, ' ').slice(0, 40) || nameOf(ST.seat);
      if (o && o.free) n += ' (개인플)';
    } else {
      const cur = curScene();
      if (!cur) return A().toast('열린 씬이 없다');
      n = cur.n || '';
    }
    PLBUSY = 1;
    try {
      const R = window.OM_RP_UI;
      const N = op === 'open' ? NT('n_open', '씬 오픈') : NT('n_end', '씬 종료');
      const se = R && R.noticeSe ? R.noticeSe(N) : 'Ping2';
      await A().set(['pub', ST.seat, 'banner'], {
        title: N.title || N.name,
        text: n,
        color: N.color || (op === 'open' ? '#5fd38d' : '#ff6b6b'),
        se,
        at: Date.now()
      });
      const sc0 = curScene();
      await A().sysLog(`[${op === 'open' ? '씬 오픈' : '씬 종료'}]${n ? ' ' + n : ''}`, 'chat', { bat: 'sys', sec: { k: 'scene', op, n } });
      if (op === 'close' && sc0) {
        const app = A();
        const orig = (app.set && app.set._orig) || app.set;
        const cur = ovCur();
        await orig.call(app, ['pub', ST.seat, 'rpOv'], {
          a: sc0.a,
          at: ovNow(),
          v: Object.assign({}, cur && +cur.a === +sc0.a ? cur.v : { bg: (ST.state.rp || {}).bg || null }, { bgm: null })
        });
        const rp = ST.state.rp || {};
        if (rp.bgm && rp.plBattle !== false && rp.seatOwn !== true) await orig.call(app, ['rp', 'bgm'], null);
      } /* 씬 종료 = BGM 끔 (GM 공지 「씬 종료」와 같게) — 좌석이 rp.bgm 을 쓸 수 있는 방이면 방 BGM 도 끈다(다음 씬에서 옛 곡이 되살아나지 않게) */
      A().toast(op === 'open' ? `씬 오픈 — ${n}` : '씬을 닫았다');
    } finally {
      PLBUSY = 0;
    }
  }
  function plFreeHtml() {
    const cur = curScene();
    return `<div class="ctr1"><span class="ctl">${cur ? '▶ ' + esc(cur.n || '씬') : '씬 없음'}</span></div><div class="ctr2"><button class="ctb" data-ct="psopen" title="씬을 연다 — [씬 오픈] 공지 · 로그 구역 (GM 이 없어도 된다)">▶ 씬 오픈</button>${cur ? `<button class="ctb endb" data-ct="psend" title="지금 씬을 닫는다 — [씬 종료] 공지 · 로그 구역 끝">■ 씬 종료</button>` : ''}</div>`;
  }
  const NT = (id, nm) => {
    const L = (A().ST.state.rp || {}).notices || [];
    return (
      L.find(n => n && n.id === id) ||
      L.find(n => n && (n.name === nm || n.title === nm)) || { id, name: nm, title: nm, ment: '', color: id === 'n_open' ? '#5fd38d' : '#ff6b6b' }
    );
  };
  async function notice(id, nm, sub) {
    const R = window.OM_RP_UI;
    if (R && R.fireNotice) return R.fireNotice(NT(id, nm), sub);
    await A().sysLog(`[${nm}] ${sub || ''}`.trim());
  }
  async function plEnd() {
    const ST = A().ST,
      T = T0();
    if (ST.role !== 'seat' || !T || T.run !== ST.seat) return;
    if (await A().set(['pub', ST.seat, 'ctEnd'], { run: T.runAt || 0, at: Date.now() })) A().toast('씬 종료를 알렸다 — 내 시계가 멈춘다');
  }
  /* ---------- 11-13 21:47 망령 「씬의 주인인 PL 은 배경 · BGM · RP 맵도 바꿀 수 있게」 ----------
    좌석은 rp 를 못 쓴다 → 씬 주인 좌석이 rp.bg · bgm · map(· recentBg/Bgm)에 쓰려 하면 OM_APP.set 을 가로채 pub.<좌석>.rpReq 줄에 적고,
    GM 화면이 지금 씬 주인의 요청만(이 화면을 연 뒤 것만) 차례로 대신 쓴다. 씬이 끝나면 더는 안 받는다. */
  const RPK = ['bg', 'bgm', 'map', 'recentBg', 'recentBgm'];
  const LOADAT = Date.now();
  const RDONE = new Set();
  let RBUSY = 0;
  function hookSet() {
    const app = A();
    if (!app || !app.set || app.set._ctw) return;
    const orig = app.set;
    const w = function (path, value) {
      try {
        const ST = app.ST,
          T = T0();
        if (ST && ST.role === 'seat' && ST.seat && Array.isArray(path) && path[0] === 'rp' && RPK.includes(path[1]) && plOk(T) && T.run === ST.seat) {
          const cur = ((ST.state.pub || {})[ST.seat] || {}).rpReq || [];
          const now = Date.now();
          const L = [
            ...cur.filter(x => x && now - (+x.at || 0) < 120000),
            { id: now.toString(36) + Math.random().toString(36).slice(2, 6), p: path, v: value === undefined ? null : value, at: now }
          ].slice(-12);
          return orig.call(this, ['pub', ST.seat, 'rpReq'], L);
        }
        if (ST && ST.role === 'seat' && ST.seat && Array.isArray(path) && path[0] === 'rp' && OVK.includes(path[1]) && plOwn())
          return ovWrite(orig, path, value); /* 11-15 개인플 씬: 덮개로 */
        if (ST && ST.role === 'gm' && Array.isArray(path) && path[0] === 'rp' && ['bg', 'bgm', 'map'].includes(path[1]) && ovCur()) {
          const r = orig.apply(this, arguments);
          const c = ovCur();
          Promise.resolve(r).then(ok => {
            if (ok !== false) orig.call(app, ['rp', 'ovAt'], Math.max(Date.now(), c ? +c.at + 1 : 0));
          });
          return r;
        } /* GM 이 고르면 PL 덮개는 물러난다 */
      } catch (e) {
        console.warn('ctimer hook', e);
      }
      return orig.apply(this, arguments);
    };
    w._ctw = 1;
    w._orig = orig;
    app.set = w;
  }
  async function rpApply(T) {
    if (RBUSY || !T.run) return;
    const app = A();
    const q = ((app.ST.state.pub || {})[T.run] || {}).rpReq || [];
    const todo = q.filter(
      x =>
        x &&
        x.id &&
        !RDONE.has(x.id) &&
        +x.at >= LOADAT - 3000 &&
        +x.at >= +(T.runAt || 0) &&
        Array.isArray(x.p) &&
        x.p[0] === 'rp' &&
        RPK.includes(x.p[1])
    );
    if (!todo.length) return;
    RBUSY = 1;
    try {
      for (const x of todo) {
        RDONE.add(x.id);
        await app.set(x.p, x.v);
      }
    } catch (e) {
      console.warn('ctimer rpApply', e);
    } finally {
      RBUSY = 0;
    }
  }
  /* ---------- 그리기 ---------- */
  /* 11-11 07:52 망령 「내 줄에 다 넣으면 한 줄 늘어난다 — 모두의 남은 시간은 오른쪽 채팅창 위(게시판 아래) 여백에, 내 줄엔 지금 씬 주인 · GM 에게 본인 시간과 조작만」
    → 두 칸: ① 채팅창 머리(.side .phone .pbar 바로 아래) .ctside = 모두의 칩 한 줄(넘치면 옆으로 밀기) ② 내 줄(.mebar) .ctim = GM: 지금 씬 주인 칩 + ⏸/▶ · ■ · ⚙ / PL: 내 칩 (+ 내 씬이면 ■) */
  const CSS = `.ctz,.ctz *{color:#eee!important}.ctz .ctl{color:#aaa!important}.ctz .ctc.run i{color:#ffd12e!important}.ctz .ctc.pz i{color:#9ad!important}.ctz .ctc.low i{color:#ffa94d!important}.ctz .ctc.over i{color:#ff5a74!important}
.ctz{display:flex;align-items:center;gap:4px;font:12px/1.2 var(--font,'IBM Plex Sans KR'),sans-serif}
.ctim{order:1;flex:none;display:inline-flex;flex-direction:column;align-items:stretch;gap:3px;padding:3px 5px;border-radius:8px;background:rgba(12,12,14,.88);border:1px solid rgba(255,255,255,.12);max-width:12em}
.ctim .ctr1{display:flex;min-width:0}.ctim .ctr1 .ctc{flex:1;justify-content:space-between;min-width:0}.ctim .ctr1 .ctc b{max-width:none;flex:1;min-width:0}.ctim .ctr1 .ctl{margin:0 auto}
.ctim .ctr2{display:flex;gap:3px;justify-content:center;flex-wrap:nowrap}.ctim .ctr2 .ctb{flex:1;text-align:center}
.ctside{flex:none;flex-wrap:wrap;gap:3px;padding:3px 6px;background:rgba(10,10,12,.82);border-bottom:1px solid rgba(255,255,255,.1);font-size:11px}.ctside .ctc{padding:1px 6px}.ctside .ctc i{font-size:11px}
.ctz .ctc{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.05);white-space:nowrap;flex:none}
.ctz .ctc b{font-weight:600;max-width:6.5em;overflow:hidden;text-overflow:ellipsis}
.ctside .ctc b{max-width:5em}
.ctz .ctc i{font-style:normal;font-variant-numeric:tabular-nums;font-size:12px}
.ctz .ctc.run{border-color:#ffd12e;background:rgba(255,209,46,.16)}.ctz .ctc.free{border-color:#7fd3a8;background:rgba(127,211,168,.16)}.ctz .ctc.free i{color:#7fd3a8!important}
.ctz .ctc.over{border-color:#ff5a74}
.ctz .ctc.gmk{cursor:pointer}.ctz .ctc.gmk:hover{border-color:rgba(255,255,255,.45)}
.ctz .ctb{padding:1px 6px;border-radius:7px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);font:inherit;cursor:pointer;flex:none}
.ctz .ctb:hover{background:rgba(255,255,255,.18)}.ctz .ctb.endb{border-color:#ff5a74}
.ctz .ctl{font-size:11px;flex:none}
.ctmrow{display:flex;align-items:center;gap:6px;padding:6px 0;border-bottom:1px solid var(--line,#333)}.ctmrow b{flex:1}.ctmrow i{font-style:normal;font-variant-numeric:tabular-nums;min-width:4.5em;text-align:right}
@media (max-width:760px){#rpu_me .mebar{position:relative}#rpu_me .mebar>.ctim{position:absolute;top:8px;right:8px;z-index:2}.ctz{font-size:11px;gap:3px}.ctz .ctc{padding:2px 6px;gap:3px}.ctz .ctc b{max-width:4.5em}.ctz .ctb{padding:1px 5px}}`;
  /* 12-19 포켓몬 방 제보 「PL들 씬 시작/멈춤이 고장」: 시계 칸을 0.5초(내 줄 · 채팅창 위) · 1초(설정 창)마다 innerHTML 로 통째로 바꿔,
     누르는 사이(mousedown → mouseup)에 단추가 새것으로 갈려 click 이 단추에 닿지 않았다 — 남은 시간 글자(.ctt)만 바뀐 것이면 그 글자만 고친다 */
  const TIME_RE = /<i class="ctt">([^<]*)<\/i>/g;
  function paint(box, h) {
    if (box._h === h) return;
    const shape = h.replace(TIME_RE, '<i class="ctt"></i>');
    const cells = box._shape === shape ? box.querySelectorAll('i.ctt') : null;
    const texts = [...h.matchAll(TIME_RE)].map(m => m[1]);
    if (cells && cells.length === texts.length) cells.forEach((cell, i) => (cell.textContent = texts[i]));
    else box.innerHTML = h;
    box._h = h;
    box._shape = shape;
  }
  function css() {
    if (document.getElementById('ctimcss')) return;
    const s = document.createElement('style');
    s.id = 'ctimcss';
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  function chip(T, s, now, G) {
    const r = rem(T, s, now);
    const run = T.run === s;
    const cls = ['ctc', run && T.since ? 'run' : '', run && !T.since ? 'pz' : '', r < 0 ? 'over' : r < 60000 ? 'low' : '', G ? 'gmk' : '']
      .filter(Boolean)
      .join(' ');
    const free = run && T.free;
    return `<span class="${cls}${free ? ' free' : ''}" ${G ? `data-ct="start" data-s="${esc(s)}" title="${run ? (free ? '개인플 — 시간을 안 쓰는 씬' : T.since ? '지금 씬 주인 — 누르면 일시 정지' : '일시 정지 중 — 누르면 이어서') : '눌러서 이 사람 씬 시작'}"` : ''}>${run ? (free ? '∞' : T.since ? '▶' : '⏸') : ''}<b>${esc(nameOf(s))}</b><i class="ctt">${free ? '개인플' : fmt(r)}</i></span>`;
  }
  /* ① 채팅창 머리: 모두의 남은 시간 */
  function sideHtml(T, now) {
    const L = seats();
    if (!L.length) return '';
    const G = gm();
    return `<span class="ctl">⏱</span>${L.map(s => chip(T, s, now, G)).join('')}`;
  }
  /* ② 내 줄: GM = 지금 씬 주인 + 조작 / PL = 내 시간 (+ 내 씬이면 종료) */
  /* GM 없이 연 개인플 씬을 닫는 단추 — 열려 있는 동안은 이것만 */
  function freeSceneEndBtn(T) {
    const cur = freeSceneOf(T);
    if (!cur) return '';
    return `<button class="ctb endb" data-ct="psendfree" title="「${esc(cur.n || '씬')}」을 닫는다 — [씬 종료] 공지 · 로그 구역 끝">■ 씬 종료</button>`;
  }
  function barHtml(T, now) {
    const ST = A().ST;
    const G = gm();
    if (G) {
      if (!T.run)
        return `<div class="ctr1"><span class="ctl">⏱ 대기</span></div><div class="ctr2"><button class="ctb" data-ct="open" title="장면 타이머 설정 · 씬 시작">⚙</button></div>`;
      return (
        `<div class="ctr1">${chip(T, T.run, now, true)}</div><div class="ctr2">` +
        (T.free
          ? ''
          : T.since
            ? `<button class="ctb" data-ct="pause" title="일시 정지">⏸</button>`
            : `<button class="ctb" data-ct="resume" title="이어서">▶</button>`) +
        `<button class="ctb endb" data-ct="end" title="이 씬 종료 — 남은 시간이 멈춘다">■</button><button class="ctb" data-ct="open" title="장면 타이머 설정">⚙</button></div>`
      );
    }
    /* 12-16 제보 「씬 오픈이 여기서는 안 뜨는 듯」: 스킬 체크에서 숨긴 자리(GM 목록용)라도 그 PL 자신의 줄은 보인다 */
    if (ST.role === 'seat' && ST.seat && seatsAll().includes(ST.seat)) {
      const mine = T.run === ST.seat;
      const pend = ((ST.state.pub || {})[ST.seat] || {}).ctOpen;
      const waiting = !T.run && pend && +pend.at > +(T.runAt || 0) && Date.now() - pend.at < 60000;
      const bt = mine
        ? `<button class="ctb endb" data-ct="plend" title="내 씬을 끝내고 시계를 멈춘다${T.pl !== false ? ' · [씬 종료] 공지' : ''}">■ 씬 종료</button>`
        : plOk(T) && !T.run
          ? waiting
            ? `<button class="ctb" disabled>… 여는 중</button>`
            : freeSceneEndBtn(T) ||
              `<button class="ctb" data-ct="plopen" title="내 씬을 연다 — [씬 오픈] 공지 + 내 시계가 흐른다 (GM 화면이 처리)">▶ 씬 오픈</button><button class="ctb" data-ct="plopenfree" title="개인플 — 씬은 열지만 내 시간은 안 쓴다">∞ 개인플</button>`
          : '';
      return `<div class="ctr1">${chip(T, ST.seat, now, false)}</div>${bt ? `<div class="ctr2">${bt}</div>` : ''}`;
    }
    return '';
  }
  let WARN = {},
    OPENING = 0;
  /* 12-16: 좌석의 씬 오픈 요청은 2분 안에만 — GM 이 나중에 들어와 옛 요청(아무도 없을 때 누른 것)으로 씬을 갑자기 열지 않게 */
  const OPEN_TTL_MS = 120000;
  function beep(f) {
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      const c = new C();
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = 'triangle';
      o.frequency.value = f || 880;
      g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.15, c.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.5);
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + 0.55);
      setTimeout(() => c.close(), 900);
    } catch (e) {}
  }
  function tick() {
    try {
      const app = A();
      if (!app || !app.ST || !app.ST.room) return;
      hookSet();
      const stage = document.getElementById('rpstage');
      const T = T0();
      /* GM 처리(좌석 요청)는 GM 이 배틀 화면에 있어도 돈다 */
      if (T && T.on) {
        /* GM: 좌석의 「내 씬 종료」 요청을 대신 처리 */
        if (gmAuto() && T.run) {
          const p = ((app.ST.state.pub || {})[T.run] || {}).ctEnd;
          if (p && +p.run === +(T.runAt || 0) && !WARN['e' + T.runAt]) {
            WARN['e' + T.runAt] = 1;
            const who = T.run;
            end(true).then(() => {
              if (T.pl !== false) notice('n_end', '씬 종료', `${nameOf(who)}`);
            });
          }
        }
        if (gmAuto() && plOk(T) && T.run) rpApply(T);
        /* 11-13: 좌석의 「씬 오픈」 요청 — 아무 씬도 안 흐를 때만, 요청마다 한 번 */
        if (gmAuto() && plOk(T) && !T.run && !OPENING) {
          const P = app.ST.state.pub || {};
          for (const s of seatsAll()) {
            const q = (P[s] || {}).ctOpen;
            if (!q || !q.at || +q.at <= +(T.runAt || 0) || +q.at <= +(T.at || 0) - 1000 || WARN['o' + q.at]) continue;
            if (Date.now() - +q.at > OPEN_TTL_MS) continue;
            WARN['o' + q.at] = 1;
            OPENING = 1;
            (async () => {
              try {
                await notice('n_open', '씬 오픈', `${nameOf(s)}${q.free ? ' (개인플)' : ''}`);
                await start(s, { noSec: 1, free: !!q.free });
              } finally {
                OPENING = 0;
              }
            })();
            break;
          }
        }
      }

      {
        const old = stage && stage.querySelector(':scope>#ctim');
        if (old) old.remove();
        const old2 = document.querySelector('#rpunder>#ctim');
        if (old2) old2.remove();
      }
      const bar = stage && document.querySelector('#rpu_me .mebar');
      let box = bar && bar.querySelector('.ctim');
      const phone = document.querySelector('.side .phone');
      let sbox = phone && phone.querySelector(':scope>.ctside');
      if (stage && bar && plFree()) {
        if (sbox) sbox.remove();
        css();
        const h = plFreeHtml();
        if (!box) {
          box = document.createElement('div');
          box.className = 'ctz ctim';
          const id = bar.querySelector('.meid');
          if (id && id.nextSibling) bar.insertBefore(box, id.nextSibling);
          else bar.appendChild(box);
        }
        paint(box, h);
        return;
      } /* 11-15 개인플: 타이머가 꺼져 있으면 좌석이 바로 여닫는다 */
      if (!stage || !T || !T.on) {
        if (box) box.remove();
        if (sbox) sbox.remove();
        return;
      }
      css();
      const now = Date.now();
      if (bar) {
        const h = barHtml(T, now);
        if (!h) {
          if (box) box.remove();
        } else {
          if (!box) {
            box = document.createElement('div');
            box.className = 'ctz ctim';
            const id = bar.querySelector('.meid');
            if (id && id.nextSibling) bar.insertBefore(box, id.nextSibling);
            else bar.appendChild(box);
          }
          paint(box, h);
        }
      }
      if (phone) {
        const h = sideHtml(T, now);
        if (!h) {
          if (sbox) sbox.remove();
        } else {
          if (!sbox) {
            sbox = document.createElement('div');
            sbox.className = 'ctz ctside';
            const pb = phone.querySelector(':scope>.pbar');
            if (pb && pb.nextSibling) phone.insertBefore(sbox, pb.nextSibling);
            else phone.prepend(sbox);
          }
          paint(sbox, h);
        }
      }
      /* 알림: 1분 남음 · 시간 종료 — 각자 화면에서 한 번씩 (씬마다) */
      if (T.run && T.since) {
        const r = rem(T, T.run, now);
        const k = T.run + ':' + (T.runAt || 0);
        const me = gm() || app.ST.seat === T.run;
        if (r <= 60000 && r > 0 && !WARN[k + 'w']) {
          WARN[k + 'w'] = 1;
          if (me) {
            app.toast(`⏱ ${nameOf(T.run)} — 1분 남음`);
            beep(660);
          }
        }
        if (r <= 0 && !WARN[k + 'o']) {
          WARN[k + 'o'] = 1;
          if (me) {
            app.toast(`⏱ ${nameOf(T.run)} — 시간 종료 (넘친 시간을 센다)`);
            beep(880);
            setTimeout(() => beep(880), 350);
          }
        }
      }
    } catch (e) {
      console.warn('ctimer', e);
    }
  }
  function onClick(e) {
    const b = e.target.closest('[data-ct]');
    if (!b) return;
    e.stopPropagation();
    const k = b.dataset.ct;
    if (k === 'plend') return plEnd();
    if (k === 'plopen') return plOpen();
    if (k === 'plopenfree') return plOpen(true);
    if (k === 'psopen') return plScene('open');
    if (k === 'psend') return plScene('close');
    if (k === 'psendfree') return plScene('close', { free: true });
    if (!gm()) return;
    if (k === 'start') {
      const T = T0() || {};
      if (T.run === b.dataset.s) return T.free ? null : T.since ? pause() : resume();
      return start(b.dataset.s);
    }
    if (k === 'pause') return pause();
    if (k === 'resume') return resume();
    if (k === 'end') return end();
    if (k === 'open') return open();
  }
  /* 12-19 포켓몬 방 제보 「1분 단위 말고 5분 10분, 혹은 지정해서 추가할 수 있도록」: 더하고 빼는 단추 표 + 「분…」(직접 적기 — 빼려면 음수) */
  const ADJ_STEPS = [-5, -1, 1, 5, 10];
  const adjButtonsHtml = s =>
    ADJ_STEPS.map(
      m => `<button class="btn xs" data-m="adj" data-s="${esc(s)}" data-d="${m * 60000}">${m > 0 ? '+' : '−'}${Math.abs(m)}분</button>`
    ).join('') + `<button class="btn xs" data-m="adjask" data-s="${esc(s)}" title="몇 분을 더할지 직접 적는다 (빼려면 -3 처럼)">분…</button>`;
  async function adjAsk(s) {
    const v = prompt(`${nameOf(s)} — 몇 분을 더할까? (빼려면 -3 처럼)`, '');
    if (v === null) return;
    const min = parseFloat(String(v).replace(',', '.'));
    if (!isFinite(min) || !min) return A().toast('분을 숫자로 적어 줘');
    return adj(s, Math.round(min * 60000));
  }
  /* ---------- 설정 창 (GM) ---------- */
  function open() {
    if (!gm()) return A().toast('장면 타이머는 GM 이 다룬다');
    const T = T0() || { base: 30, bank: {} };
    const md = A()
      .openModal(`<div class="mhead"><h2>⏱ 커뮤 장면 타이머</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="small dim" style="margin:4px 0 10px">체스 시계처럼 자리마다 시간 통이 하나 — 지금 씬 주인 시계만 흐르고, 씬이 끝나면 남은 시간이 멈춰 다음 씬에 이어 쓴다. 0 이 지나면 알림 + 넘친 시간(+m:ss)을 센다. 오른쪽 채팅창 위 줄에 모두의 남은 시간, 제일 아래 내 줄에 지금 씬 주인과 조작 단추가 뜬다. 채팅창 위 이름을 누르면 그 사람 씬 시작 · 다시 누르면 일시 정지. 「∞ 개인플」로 열면 씬은 열리지만 그 사람 시간은 줄지 않는다(플레이어도 내 줄에서 고를 수 있다).</div>
  <div class="row" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><label>한 사람당</label><input type="number" id="ctBase" min="1" max="600" value="${+T.base || 30}" style="width:5em"><span>분</span><button class="btn sm pri" data-m="fill">모두 이 시간으로 채우기</button><span class="sp" style="flex:1"></span><button class="btn sm ${T.on ? '' : 'pri'}" data-m="onoff">${T.on ? '화면에서 숨기기' : '화면에 띄우기'}</button></div>
  <div id="ctRows" style="margin-top:10px"></div>`);
    const rows = () => {
      const T = T0() || { base: 30, bank: {} };
      const now = Date.now();
      const L = seats();
      const el = md.querySelector('#ctRows');
      if (!el) return;
      const ob = md.querySelector('[data-m="onoff"]');
      if (ob) {
        ob.textContent = T.on ? '화면에서 숨기기' : '화면에 띄우기';
        ob.classList.toggle('pri', !T.on);
      }
      const html = L.length
        ? L.map(
            s =>
              `<div class="ctmrow"><b>${T.run === s ? (T.since ? '▶ ' : '⏸ ') : ''}${esc(nameOf(s))}</b><i class="ctt">${fmt(rem(T, s, now))}</i>${adjButtonsHtml(s)}<button class="btn xs ${T.run === s ? '' : 'pri'}" data-m="start" data-s="${esc(s)}">${T.run === s ? (T.free ? '∞ 개인플 중' : T.since ? '⏸ 멈춤' : '▶ 이어서') : '▶ 씬 시작'}</button>${T.run === s ? '' : `<button class="btn xs" data-m="startfree" data-s="${esc(s)}" title="씬은 열지만 이 사람 시간은 안 쓴다">∞ 개인플</button>`}${T.run === s ? `<button class="btn xs" data-m="end">■ 씬 종료</button>` : ''}<button class="btn xs ghost" data-m="hide" data-s="${esc(s)}" title="이 목록 · 스킬 체크 「누가」에서 뺀다">숨기기</button></div>`
          ).join('')
        : '<div class="small dim">아직 자리에 앉은 플레이어가 없다</div>';
      paint(el, html + hiddenRowHtml());
    };
    rows();
    const iv = setInterval(() => {
      if (!md.isConnected) return clearInterval(iv);
      rows();
    }, 1000);
    md.addEventListener('click', async e => {
      if (e.target.closest('[data-x]')) return A().closeModal();
      const b = e.target.closest('[data-m]');
      if (!b) return;
      const k = b.dataset.m;
      if (k === 'fill') {
        const cur = T0();
        if (cur && cur.run && !confirm('지금 흐르는 씬이 있다. 모두 새로 채우고 멈출까?')) return;
        await fill(md.querySelector('#ctBase').value);
      } else if (k === 'onoff') await setOn(!(T0() || {}).on);
      else if (k === 'adj') await adj(b.dataset.s, +b.dataset.d);
      else if (k === 'adjask') await adjAsk(b.dataset.s);
      else if (k === 'hide' || k === 'unhide') await setHidden(b.dataset.s, k === 'hide');
      else if (k === 'start') {
        const t = T0() || {};
        if (t.run === b.dataset.s) {
          if (!t.free) await (t.since ? pause() : resume());
        } else await start(b.dataset.s);
      } else if (k === 'startfree') await start(b.dataset.s, { free: true });
      else if (k === 'end') await end();
      rows();
    });
  }
  document.addEventListener('click', e => {
    if (e.target.closest('.ctz [data-ct]')) onClick(e);
  });
  /* rp_ui meBarHtml 이 부르는 칸 — 다시 그려져도 숫자가 바로 보이게 */
  function slotHtml() {
    try {
      const T = T0();
      if (!T || !T.on || !document.getElementById('rpstage')) return '';
      css();
      const h = barHtml(T, Date.now());
      return h ? `<div class="ctz ctim">${h}</div>` : '';
    } catch (e) {
      return '';
    }
  }
  setInterval(tick, 500);
  return { open, start, pause, resume, end, adj, fill, setOn, plEnd, plOpen, rem, fmt, tick, slotHtml, ovRp, plOwn, hookSet };
})();
