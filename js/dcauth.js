/* ---------- 디스코드 로그인 · 로그인 표 붙이기 (여러 도구가 같이 쓰는 한 벌) ----------
   2026-12-29 망령 「디코 인증으로 바꿔서 관리하지?」 「이것도 처리해 오히려 DB가 관리 더 중요해」
   웹툴 · 세션 노트 · 로그 정리기 · 제작기 둘 · 망캄호러 · AA 열람기가 /oremas/js/dcauth.js 로 이 파일을 그대로 불러 쓴다(고치면 저마다 ?v= 를 올린다).
   · 계정은 전과 같이 om_acct(로그인 표) 하나. 주소가 같아 한 도구에서 로그인하면 다른 도구도 들어가 있다.
   · 디스코드로 다녀오는 일은 login/ 페이지(js/dclogin_page.js)가 하고, 여기서는 그리로 보내기만 한다.
   · fetch: 저장 · 삭제 요청에 로그인 표를 붙인다. 제작기 자료(docs)가 잠겨 있으면 DB 가 이것으로 누구인지 본다.
   · 켜고 끄는 것은 DB 의 om_dc_conf 한 줄. 앱 번호(client)가 비어 있으면 단추가 모두 숨는다.
   · 새 가입 알림(관리자만) · 승인 전 계정의 「기다리는 중」 띠도 여기 한 벌.
   DB 쪽 짝: supabase/patch_2026-12-29_디스코드로그인.sql · patch_2026-12-29_제작기자료잠금.sql · patch_2026-12-29_가입승인.sql · patch_2026-12-30_4판조우권한.sql */
'use strict';
window.OM_DC = (() => {
  const BASE = 'https://jsnvqcvwspxzfnhdethl.supabase.co';
  /* 공개해도 되는 키(js/config.js 와 같다) */
  const KEY = 'sb_publishable_HDcgWnb1QS1P6GOiBPqdAA_yBJNhU7R';
  const PAGE = '/oremas/login/';
  const OFF = { client: '', signup_pw: true, login_pw: true, docs_lock: false };
  const LOGO =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></svg>';
  const CSS = `
.omdc-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:8px 16px;border:0;border-radius:8px;background:#5865f2;color:#fff;font:inherit;font-weight:600;line-height:1.2;cursor:pointer;text-decoration:none}
.omdc-btn:hover{background:#4752c4;color:#fff}
.omdc-btn:focus-visible{outline:2px solid #5865f2;outline-offset:2px}
.omdc-btn svg{width:20px;height:20px;flex:none}
.omdc-btn.wide{width:100%;box-sizing:border-box}
.omdc-strip{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0 0 10px;padding:10px 12px;border:1px solid rgba(88,101,242,.45);border-radius:10px;background:rgba(88,101,242,.1);font-size:.92em;line-height:1.5}
.omdc-strip p{flex:1 1 200px;margin:0}
.omdc-strip[hidden]{display:none}
.omdc-out{border:0;background:none;color:inherit;font:inherit;text-decoration:underline;cursor:pointer;padding:6px}
.omdc-login{display:grid;gap:12px;margin:4px 0 12px}
.omdc-login summary{cursor:pointer;padding:6px 0;opacity:.85}
.omdc-bar{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;padding:12px 14px;border-radius:12px;background:#1f2130;color:#fff;font-size:14px;line-height:1.5;box-shadow:0 8px 28px rgba(0,0,0,.4)}
.omdc-bar p{flex:1 1 180px;margin:0}
.omdc-bar .omdc-out{color:#c9cdfb}
.omdc-bar.omdc-up{bottom:auto;top:calc(76px + env(safe-area-inset-top))}
@media(max-width:600px){.omdc-bar p{flex-basis:100%}}`;

  /* ----- 계정: 웹툴 ACCT 와 같은 규칙(「로그인 유지」면 localStorage, 아니면 sessionStorage) ----- */
  function acct() {
    try {
      return JSON.parse(localStorage.getItem('om_acct') || sessionStorage.getItem('om_acct') || 'null');
    } catch (e) {
      return null;
    }
  }
  function setAcct(a, keep) {
    localStorage.removeItem('om_acct');
    sessionStorage.removeItem('om_acct');
    if (a) (keep ? localStorage : sessionStorage).setItem('om_acct', JSON.stringify(a));
  }
  const token = () => (acct() || {}).token || '';

  /* ----- DB 함수 부르기 ----- */
  async function rpc(fn, args) {
    const res = await window.fetch(`${BASE}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {})
    });
    const text = await res.text();
    if (res.ok) return text ? JSON.parse(text) : null;
    let msg = '';
    try {
      msg = JSON.parse(text).message;
    } catch (e) {}
    throw new Error(msg || '서버가 답하지 않아요 (' + res.status + ')');
  }
  let confP = null;
  /* 켜져 있는지. DB 를 못 읽으면 꺼진 것으로 보고 다음에 다시 묻는다 */
  function conf() {
    if (!confP) {
      confP = rpc('om_dc_conf').then(
        c => Object.assign({}, OFF, c),
        () => {
          confP = null;
          return OFF;
        }
      );
    }
    return confP;
  }

  /* ----- 로그인 표 붙이기 ----- */
  const isWrite = (url, init) => !/^(GET|HEAD)$/i.test((init && init.method) || 'GET') && /\/(rest|storage)\/v1\//.test(url);
  /* 12-30 망령 「4판 조우 … 거기도 권한 따라 안보이게 해」: 4판 조우 · 폴더 · 맵 · 몬스터 · 보상 전용 아르마(하우스룰 문서)는 DB 가 볼 사람에게만 준다 → 읽을 때도 표를 붙인다 */
  const isGuarded = url => /\/rest\/v1\/docs\?(.*&)?kind=eq\.dnd4e_(enc|mon|house)/.test(url);
  /* DB 는 계정에 붙은 4판 서명으로 가린다 → 이 브라우저에 비밀구만 있고 아직 안 이었으면(세션 노트를 먼저 연 GM) 읽기 전에 잇는다 */
  let d4eLink = null;
  function linkD4e() {
    if (!token() || signNow('d4e') || d4eLink) return d4eLink;
    let o = null;
    try {
      o = JSON.parse(localStorage.getItem('d4e_sign') || 'null');
    } catch (e) {}
    if (o && o.secret) d4eLink = sign('d4e', o.secret, o.name);
    return d4eLink;
  }
  /* supabase.createClient 의 global.fetch 로 넣거나 그대로 부른다. 표는 부를 때마다 읽는다 → 다른 탭에서 로그인해도 바로 통한다 */
  async function fetchAs(input, init) {
    const url = String((input && input.url) || input);
    if (isGuarded(url)) await linkD4e();
    else if (!isWrite(url, init)) return window.fetch(input, init);
    const headers = new Headers((init && init.headers) || {});
    if (token()) headers.set('x-om-token', token());
    const res = await window.fetch(input, Object.assign({}, init, { headers }));
    if ((res.status === 401 || res.status === 403) && /\/rest\/v1\/(docs|rpc\/mk_)/.test(url)) needLogin();
    return res;
  }

  /* ----- 로그인하러 보내기 ----- */
  function loginUrl(o) {
    const q = new URLSearchParams({ go: '1', keep: o && o.keep === false ? '0' : '1' });
    if (o && o.link) q.set('link', '1');
    if (!newTab(o)) q.set('back', location.pathname + location.search + location.hash);
    return PAGE + '?' + q;
  }
  /* 디스코드는 액자(iframe) 안에서 안 열린다 → 세션 노트 안에 띄운 제작기에서는 새 탭으로 다녀온다.
     tab: 고치던 것이 남아 있는 화면(제작기)도 떠나지 않고 새 탭으로. 로그인하면 이 화면이 알아차린다(onChange) */
  const newTab = o => window.top !== window || !!(o && o.tab);
  function start(o) {
    if (newTab(o)) window.open(loginUrl(o), '_blank');
    else location.href = loginUrl(o);
  }

  function addStyle() {
    if (document.getElementById('omdc-css')) return;
    const st = document.createElement('style');
    st.id = 'omdc-css';
    st.textContent = CSS;
    document.head.append(st);
  }
  function button(text, onclick, wide) {
    addStyle();
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'omdc-btn' + (wide ? ' wide' : '');
    b.innerHTML = LOGO + '<span></span>';
    b.lastChild.textContent = text;
    b.onclick = onclick;
    return b;
  }
  function plain(text, onclick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'omdc-out';
    b.textContent = text;
    b.onclick = onclick;
    return b;
  }
  function words(text) {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  }

  const WAITING = '관리자 승인을 기다리는 중이에요. 승인되면 방과 캠페인에 들어가고 저장도 할 수 있어요. 지금은 구경만 돼요.';
  /* 로그인 안 했거나 아직 승인받지 못한 계정이 저장하려다 DB 가 막았을 때: 어느 도구든 화면 아래에 같은 띠 하나 */
  const HUSH_MS = 5 * 60 * 1000;
  let bar = null,
    hushTill = 0;
  async function needLogin() {
    if (Date.now() < hushTill) return;
    showBar(await barParts());
  }
  function showBar(parts) {
    if (bar) return;
    addStyle();
    bar = document.createElement('div');
    bar.className = 'omdc-bar';
    bar.setAttribute('role', 'alert');
    bar.append(
      ...parts,
      plain('닫기', () => {
        hushTill = Date.now() + HUSH_MS;
        closeBar();
      })
    );
    document.body.append(bar);
  }
  /* 12-29 망령 (카드) 「승인한 뒤에만 들어오기」: 방 · 캠페인에 못 들어온 까닭이 승인 전이라서면 띠로 알린다. 승인됐으면 then 으로 다시 들어간다. 승인 전이면 true */
  async function showWait(then) {
    const m = await me(true).catch(() => null);
    const waiting = !!m && !m.ok;
    if (waiting) showBar([words(WAITING), plain('승인됐는지 보기', () => lookAgain(then))]);
    return waiting;
  }
  async function barParts() {
    const m = await me(true).catch(() => null);
    if (m && !m.ok) return [words(WAITING + ' 고친 것은 이 화면에 남아 있어요.'), plain('승인됐는지 보기', () => lookAgain())];
    const c = await conf();
    return [
      words(token() ? '로그인이 끝나서 저장하지 못했어요. 다시 로그인해 주세요.' : '로그인해야 저장돼요. 고친 것은 이 화면에 남아 있어요.'),
      c.client ? button('디스코드로 로그인', () => start({ tab: true })) : plain('웹툴에서 로그인', () => window.open('/oremas/', '_blank'))
    ];
  }
  /* 승인이 났으면 띠를 닫고 도구들에 알려 못 올린 것을 다시 올리게 한다 */
  async function lookAgain(then) {
    const m = await me(true).catch(() => null);
    if (m && m.ok) {
      tell();
      if (then) then();
      return;
    }
    if (bar) bar.firstChild.textContent = '아직 승인 전이에요. 관리자에게 알려 주세요.';
  }
  function closeBar() {
    if (bar) bar.remove();
    bar = null;
  }

  /* ----- 지금 계정과 이은 디스코드 { uid, name, admin, ok(승인), linked, dname } · 로그인 안 했거나 끝났으면 null ----- */
  let meP = null,
    meTok = '';
  function me(force) {
    const t = token();
    if (!t) return Promise.resolve(null);
    if (meP && meTok === t && !force) return meP;
    meTok = t;
    meP = rpc('om_dc_me', { p_token: t }).catch(e => {
      meP = null;
      throw e;
    });
    return meP;
  }
  async function logout() {
    const t = token();
    setAcct(null);
    if (t) await rpc('om_logout', { p_token: t }).catch(() => {});
    tell();
  }

  /* ----- 제작기 서명을 계정에 잇기 -----
     계정에 붙은 서명이 있으면 그것을, 없으면 이 브라우저의 비밀구를 보내 붙이고(해시는 서버가 낸다), 비밀구도 없으면 새로 받는다.
     꺼져 있거나 로그인 안 했으면 null → 도구는 전처럼 이 브라우저의 서명을 쓴다. set 이면 비밀구 · 이름을 바꿔 붙인다 */
  async function sign(tool, secret, name, set) {
    const t = token();
    if (!t || !(await conf()).client) return null;
    try {
      const got = await rpc('om_sign', { p_token: t, p_tool: tool, p_secret: secret || '', p_name: name || '', p_set: !!set });
      if (got) localStorage.setItem('om_sign_' + tool, JSON.stringify(got));
      return got;
    } catch (e) {
      if (set) throw e;
      return signNow(tool);
    }
  }
  /* 지난번에 받아 둔 내 서명 — 화면을 열 때 서버를 기다리지 않고 바로 쓴다. 뒤이어 sign 으로 맞춰 본다 */
  function signNow(tool) {
    try {
      const kept = JSON.parse(localStorage.getItem('om_sign_' + tool) || 'null');
      return kept && kept.uid === (acct() || {}).uid ? kept : null;
    } catch (e) {
      return null;
    }
  }
  /* 포켓몬 제작기의 내 서명 해시(웹툴 · 세션 노트가 비공개 시트 주인을 가릴 때). 계정에 붙은 것이 먼저, 없으면 이 브라우저의 비밀구로 낸다 */
  async function makerSign() {
    let o = {};
    try {
      o = JSON.parse(localStorage.getItem('mkm_me') || 'null') || {};
    } catch (e) {}
    const got = await sign('mkm', o.secret, o.name);
    if (got || !o.secret) return got ? got.hash : '';
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('mkm:' + o.secret)));
    return Array.from(bytes, x => x.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 24);
  }
  /* 저절로 저장하는 일을 해도 되나 — 막힐 줄 알면서 보내 「로그인해 주세요」 띠를 띄우지 않게 */
  async function canWrite() {
    if (!(await conf()).docs_lock) return true;
    const m = await me().catch(() => null);
    return !!(m && m.ok);
  }

  /* ----- 계정 줄 -----
     el 안에 지금 상태에 맞는 한 줄을 그린다. nag 이면 「아직 안 이은 계정」일 때만 보인다. tab 이면 새 탭으로 다녀온다 */
  async function strip(el, o) {
    if (!el) return;
    const nag = !!(o && o.nag);
    el.hidden = true;
    if (!(await conf()).client) return;
    const m = await me(true).catch(() => null);
    if (nag && (!m || (m.linked && m.ok))) return;
    addStyle();
    el.classList.add('omdc-strip');
    el.replaceChildren(...stripParts(m, o || {}));
    el.hidden = false;
  }
  function stripParts(m, o) {
    if (!m) return [words('로그인하면 저장할 수 있고, 다른 기기에서도 내 것이 그대로 보여요.'), button('디스코드로 로그인', () => start(o))];
    const out = o.nag ? [] : [plain('로그아웃', logout)];
    if (!m.ok) return [words(`${m.name} 님 · ${WAITING}`), ...out];
    if (m.linked) return [words(`${m.name} 님 · 디스코드 ${m.dname}`), ...out];
    return [
      words(`${m.name} 님, 다음부터는 디스코드로 들어올 수 있게 이어 주세요. 방 자리와 권한은 그대로예요.`),
      button('디스코드 잇기', () => start({ link: true, tab: o.tab })),
      ...out
    ];
  }

  /* ----- 웹툴 · 세션 노트의 아이디 · 비밀번호 칸 -----
     켜져 있으면 디스코드 단추를 앞에 두고 옛 칸은 접는다. 가입을 닫았으면(signup_pw) 가입 탭도 없앤다.
     o = { form, keep(「로그인 유지」 체크칸), tabs, onKeep(고른 값) } */
  async function loginForm(o) {
    const c = await conf();
    if (!c.client || !o.form.isConnected) return;
    const old = document.createElement('details');
    old.open = c.signup_pw;
    old.innerHTML = '<summary>아이디 · 비밀번호로 들어가기</summary>';
    const box = document.createElement('div');
    box.className = 'omdc-login';
    const go = () => {
      o.onKeep(o.keep.checked);
      start({ keep: o.keep.checked });
    };
    o.form.before(box);
    box.append(button('디스코드로 로그인', go, true), o.keep.closest('label'), old);
    old.append(o.form);
    if (!c.signup_pw) o.tabs.remove();
  }

  /* ----- 새 가입 알림 (관리자만) -----
     12-29 망령 「승인 기록은 나한테는 제대로 새로온거 알림오고 확인할 수 있게 해주고」: 어느 도구를 보고 있든 화면 위에 띠 하나.
     「나중에」 를 누르면 그 사람들은 다시 안 띄운다(관리자 패널에는 그대로 남는다). 관리자가 아니면 DB 가 null 을 주고, 그 뒤로는 묻지 않는다 */
  const ASK_MS = 2 * 60 * 1000;
  let askBar = null,
    askAt = 0,
    askNot = '';
  async function askCheck() {
    const t = token();
    if (!t || t === askNot || (acct() || {}).admin === false || window.top !== window || document.hidden) return;
    if (Date.now() - askAt < ASK_MS / 2) return;
    askAt = Date.now();
    const list = await rpc('om_ok_wait', { p_token: t }).catch(() => []);
    if (!list) askNot = t;
    drawAsk((list || []).filter(x => !askSeen().includes(x.uid)));
  }
  function askSeen() {
    try {
      return JSON.parse(localStorage.getItem('om_ok_seen') || '[]');
    } catch (e) {
      return [];
    }
  }
  function drawAsk(list) {
    if (askBar) askBar.remove();
    askBar = null;
    if (!list.length) return;
    addStyle();
    const who = list[0].name + (list[0].dname ? ` (디스코드 ${list[0].dname})` : '') + (list.length > 1 ? ` 외 ${list.length - 1}명` : '');
    const done = () => {
      localStorage.setItem('om_ok_seen', JSON.stringify([...askSeen(), ...list.map(x => x.uid)].slice(-100)));
      drawAsk([]);
    };
    askBar = document.createElement('div');
    askBar.className = 'omdc-bar omdc-up';
    askBar.setAttribute('role', 'status');
    askBar.append(
      words(`새 가입 요청이 있어요: ${who}`),
      plain('확인하기', () => {
        done();
        goApprove();
      }),
      plain('나중에', done)
    );
    document.body.append(askBar);
  }
  /* 웹툴 로비면 그 자리에서, 방이나 다른 도구면 보던 것을 두고 새 탭으로 관리자 패널 「가입 승인」을 연다 */
  function goApprove() {
    if (location.pathname === '/oremas/' && !/(^#|&)r=/.test(location.hash)) location.hash = 'approve';
    else window.open('/oremas/#approve', '_blank');
  }
  setTimeout(askCheck, 3000);
  setInterval(askCheck, ASK_MS);
  document.addEventListener('visibilitychange', askCheck);

  /* ----- 로그인이 바뀌면 알린다(다른 탭에서 바뀐 것도) ----- */
  const heard = [];
  let lastTok = token();
  function tell() {
    lastTok = token();
    meP = null;
    d4eLink = null;
    if (lastTok) closeBar();
    heard.forEach(f => f(acct()));
  }
  window.addEventListener('storage', e => {
    if ((e.key === 'om_acct' || e.key === null) && token() !== lastTok) tell();
  });

  return {
    acct,
    setAcct,
    token,
    rpc,
    conf,
    fetch: fetchAs,
    start,
    button,
    strip,
    showWait,
    loginForm,
    me,
    sign,
    signNow,
    makerSign,
    canWrite,
    logout,
    onChange: f => heard.push(f),
    KEY,
    BASE
  };
})();
