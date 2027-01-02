/* ⚠ 만들어지는 파일 — js/app/ 의 조각을 고치고 `node tools/parts.js` 로 다시 만든다. 이 파일을 직접 고치면 다음에 만들 때 사라진다. */
/* ── 조각 00_head.js — 머리 · 상태(ST) · 작은 도우미 ── */
/* ---------- 오레마스 웹툴 본체 (0단계: 로비 · 방 · 좌석 · 실시간 상태 · 채팅 · 파티 불러오기) ---------- */
'use strict';
(() => {
  const ST = {
    room: null,
    roomRow: null,
    state: {},
    v: 0,
    role: null,
    secret: '',
    seat: '',
    name: '',
    log: [],
    sceneMark: null,
    lastLogId: 0,
    unsub: null,
    wtimer: null,
    lastWhisper: 0
  };
  const S = () => window.OM_STATS,
    I = () => window.OM_IMPORT,
    DBS = () => window.OM_STORE;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const rnd = n => {
    const a = new Uint8Array(n || 18);
    crypto.getRandomValues(a);
    return Array.from(a, b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  };
  const LS = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {}
    }
  };
  const FOLD = window.OM_ROOMLIST.fold; /* 접어 둔 방 — 규칙은 js/roomlist.js */
  /* 계정 로그인 (2026-10-23): 로그인 표(token)는 「로그인 유지」면 localStorage, 아니면 sessionStorage(창을 닫으면 로그아웃). 방에서는 비밀값 자리에 'u:'+token */
  const ACCT = {
    get() {
      try {
        return JSON.parse(localStorage.getItem('om_acct') || sessionStorage.getItem('om_acct') || 'null');
      } catch (e) {
        return null;
      }
    },
    kept() {
      try {
        return !!localStorage.getItem('om_acct');
      } catch (e) {
        return false;
      }
    },
    set(a, keep) {
      try {
        localStorage.removeItem('om_acct');
        sessionStorage.removeItem('om_acct');
        if (a) (keep ? localStorage : sessionStorage).setItem('om_acct', JSON.stringify(a));
      } catch (e) {}
    },
    tok() {
      const a = ACCT.get();
      return (a && a.token) || '';
    }
  };
  const acctErr = e => {
    const m = String((e && e.message) || e || '');
    return /om_(login|signup|me|admin|room_new|logout)|Could not find the function|PGRST202|schema cache/i.test(m)
      ? '서버에 계정 기능이 아직 없다 — Supabase SQL Editor 에서 supabase/patch_2026-10-23_계정.sql 을 실행해 줘'
      : m;
  };
  /* 알림 (이 브라우저에서만): 채팅 소리 · 문자 소리 · 입력 중 표시 — 방 설정에서 켜고 끈다 */
  const ALARM_KEY = 'om_alarm';
  function alarm() {
    const d = { chat: 1, sms: 1, typing: 1 };
    try {
      return Object.assign(d, JSON.parse(localStorage.getItem(ALARM_KEY) || '{}'));
    } catch (e) {
      return d;
    }
  }
  function setAlarm(k, v) {
    const a = alarm();
    a[k] = v ? 1 : 0;
    try {
      localStorage.setItem(ALARM_KEY, JSON.stringify(a));
    } catch (e) {}
    if (!a.typing && window.OM_RP_UI && window.OM_RP_UI.drawTyping) window.OM_RP_UI.drawTyping();
  }
  const isMineLog = r => {
    const d = (r && r.data) || {};
    return d.from === (ST.role === 'gm' ? 'gm' : ST.seat);
  };
  let titleT = null;
  function flashTitle(msg) {
    if (!document.hidden) return;
    const base = document.title.replace(/^\(.*?\) /, '');
    document.title = `(${msg}) ${base}`;
    clearTimeout(titleT);
    const back = () => {
      document.title = base;
      document.removeEventListener('visibilitychange', back);
    };
    document.addEventListener('visibilitychange', back);
    titleT = setTimeout(back, 60000);
  }
  /* 11-27 망령 「둘 다 지시 완료 상태가 되었을 때에도 알림」: 배틀 로그 「【준비 완료】 양측 모두 …」가 들어오면 모두에게 토스트 + 알림음 + 탭 제목 (막 들어온 줄만 · 알림음은 내 설정의 「화면 볼 땐 조용히」를 따른다) */
  /* 12-19 망령 「전부 다 준비하면 알람 울리게 해」: 시노비 방 플롯도 같은 【준비 완료】 줄로 알린다 — 줄 글에 따라 띄울 토스트 (마지막 줄이 나머지 전부) */
  const READY_TOAST = [
    [/플롯/, '모든 닌자가 플롯을 정했어요 — 공개를 기다려요'],
    [/플레이어 모두/, '플레이어 모두 지시 준비 완료'],
    [/(?:)/, '양측 모두 지시 준비 완료']
  ];
  function notifyReady(r) {
    if (!r || r.kind !== 'battle' || !r.data || !/^【준비 완료】/.test(String(r.data.t || ''))) return false;
    if (r.at && Date.now() - new Date(r.at).getTime() > 15000) return true;
    toast(READY_TOAST.find(([re]) => re.test(String(r.data.t)))[1], 5000);
    try {
      if (window.OM_PREFS) window.OM_PREFS.alert('chat');
      else if (window.OM_RP_UI) window.OM_RP_UI.playSe('Ping', true);
    } catch (e) {}
    flashTitle('양측 준비 완료');
    return true;
  }
  /* 알림음을 울릴 줄인가: 남이 친 채팅 글(문자 · 빈 줄 · 내 줄은 아니다) */
  const isAlarmChat = r => !!(r && r.kind === 'chat' && r.data && !r.data.sms && r.data.t && !isMineLog(r));
  function notifyLog(r, maxAge) {
    if (notifyReady(r)) return;
    if (!isAlarmChat(r)) return;
    if (r.at && Date.now() - new Date(r.at).getTime() > (maxAge || 15000)) return;
    if (!alarm().chat) return;
    try {
      if (window.OM_PREFS) window.OM_PREFS.notify('chat');
      else if (window.OM_RP_UI) window.OM_RP_UI.playSe('Ping', true);
    } catch (e) {}
    flashTitle('새 메시지');
  } /* 부드러운 알림음 · 화면을 보고 있으면 울리지 않는다 (내 설정) */
  /* 12-25 망령 「딴 화면 보고 있어도 안울리고」: 실시간으로 못 받아 다시 읽어 채운 줄(logFill · resync)은 소리 없이 끼워지기만 했다 —
     그 줄도 알린다(여러 줄이어도 마지막 한 줄로 한 번만). 창이 가려진 동안 놓친 줄은 2분 전 것까지, 보고 있을 때는 실시간과 같이 15초 */
  function notifyMissed(rows) {
    if (window.OM_PHONE_UI) window.OM_PHONE_UI.onMissedSms(rows || []);
    const r = (rows || []).findLast(isAlarmChat);
    if (r) notifyLog(r, document.visibilityState === 'visible' ? 15000 : 120000);
  }
  let toastT = null;
  function toast(m, ms) {
    if (window.OM_REPORT_UI) window.OM_REPORT_UI.note('toast', m);
    const t = $('#toast');
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), ms || 2400);
  }
  /* 11-03 망령 「첫 로딩 줄이기」: 창을 열 때만 쓰는 모듈(튜토리얼 · 관계도 · 던전 · 전당 · 휴대폰 · 게시판 · 둘러보기 · 그림 줄이기)은 index.html 의 OM_LAZY 표를 보고 그때 불러온다.
   ensure('guide') 처럼 쓴다 — 이미 있으면 바로, 없으면 <script> 를 붙이고 기다린다. 실패하면 토스트 + 다시 시도할 수 있게 기억을 지운다 */
  const LAZYG = {
    guide: 'OM_GUIDE_UI',
    graph: 'OM_GRAPH_UI',
    dungeon: 'OM_DG_UI',
    dgparty: 'OM_DGPARTY' /* 던전 일행 고르기 창 */,
    hall: 'OM_HALL_UI',
    phone: 'OM_PHONE_UI',
    phteam: 'OM_PHTEAM' /* 휴대폰 「파티 → 내 편성」 */,
    bbs: 'OM_BBS_UI',
    tour: 'OM_TOUR',
    slim: 'OM_SLIM',
    loud: 'OM_LOUD' /* 곡의 크기 · 파형 재기 */,
    bgmcue: 'OM_BGMCUE' /* 곡 앞뒤 자르기 · 반복 구간 칸 */,
    sg: 'OM_SG_UI',
    mkh: 'OM_MKH_UI' /* 연결 줄 js/mkh_link.js — 화면은 망캄호러 저장소의 room/ 을 불러 쓴다 */,
    kg: 'OM_KG_UI' /* 01-03 카미가카리 방 */,
    bookdb: 'NT_BOOKDB' /* 세션 노트 저장소의 룰북 자료 · 규칙 · 그림 조각 */,
    kgdb: 'NT_KG_DB',
    kgart: 'NT_KG_ART',
    sgdb: 'NT_SG_DB' /* 세션 노트 저장소의 js/sg_db.js — 특기표 · 목표값 계산을 그대로 쓴다 */
  };
  const LAZYP = {};
  function loadScript(src) {
    return (
      LAZYP[src] ||
      (LAZYP[src] = new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => ok(true);
        s.onerror = () => {
          delete LAZYP[src];
          no(new Error('파일을 불러오지 못했다: ' + src.split('?')[0]));
        };
        document.head.appendChild(s);
      }))
    );
  }
  function loadCss(href) {
    return (
      LAZYP[href] ||
      (LAZYP[href] = new Promise(ok => {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = href;
        l.onload = l.onerror = () => ok(true);
        document.head.appendChild(l);
      }))
    );
  }
  async function ensure(k) {
    const g = LAZYG[k];
    if (g && window[g]) return window[g];
    const L = window.OM_LAZY || {};
    const src = L[k];
    if (!src) {
      if (g && window[g]) return window[g];
      throw new Error('모르는 모듈: ' + k);
    }
    try {
      if (L[k + '_css']) await loadCss(L[k + '_css']);
      await loadScript(src);
    } catch (e) {
      toast(e.message + ' — 다시 눌러 봐');
      throw e;
    }
    return g ? window[g] : true;
  }
  function fmtTime(s) {
    const d = new Date(s);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function contactOf(mv) {
    const c = mv && mv.contact;
    if (c === 'O' || c === 'X') return c;
    const d = ((window.OM_DB || {}).moves || {})[mv && mv.name];
    return (d && d.contact) || '-';
  }
  function typeChip(en) {
    const c = S().typeColor(en);
    return `<span class="type" style="background:${c.bg};color:${c.fg}">${esc(S().typeKo(en))}</span>`;
  }

  /* ---------- 라우팅 ---------- */
  function params() {
    const h = location.hash.replace(/^#/, '');
    const o = {};
    h.split('&').forEach(kv => {
      const [k, v] = kv.split('=');
      if (k) o[decodeURIComponent(k)] = decodeURIComponent(v || '');
    });
    return o;
  }
  function roomLink(id) {
    return location.origin + location.pathname + '#r=' + id;
  }
  function gmLink(id, sec) {
    return roomLink(id) + '&gm=' + sec;
  }
  window.addEventListener('hashchange', () => route());
  async function route() {
    const p = params();
    if (ST.unsub) {
      ST.unsub();
      ST.unsub = null;
    }
    clearInterval(ST.wtimer);
    if (!p.r) {
      if (p.lobby != null) renderLobby();
      else if (ACCT.tok()) await renderHome();
      else renderLogin();
      if (p.approve != null && ACCT.tok()) openApprove();
      return;
    }
    await openRoom(p.r, p.pl ? '' : p.gm || '', !!p.pl);
  }

  /* ── 조각 01_account.js — 로그인 · 내 계정 홈 · 계정 관리 ── */
  /* ---------- 로그인 · 내 계정 홈 · 계정 관리 ---------- */
  function renderLogin(msg, o) {
    o = o || {};
    const app = $('#app');
    let mode = 'in';
    const draw = () => {
      app.innerHTML = `<div class="lobby">
  <div class="brand">오레마스 <small>망켓몬 배틀 · 세션 툴</small></div>
  <div class="card login"><div class="lgtabs"><button type="button" data-lm="in" class="${mode === 'in' ? 'on' : ''}">로그인</button><button type="button" data-lm="up" class="${mode === 'up' ? 'on' : ''}">가입</button></div>
   ${msg ? `<p class="lgmsg">${esc(msg)}</p>` : ''}
   <form id="lgForm" autocomplete="on">
   <label class="lgf"><span>아이디</span><input type="text" id="lgId" name="username" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="영문 소문자 · 숫자 3~20자"></label>
   ${mode === 'up' ? '<label class="lgf"><span>이름</span><input type="text" id="lgName" placeholder="방에서 보일 이름 (나중에 바꿀 수 있다)"></label>' : ''}
   <label class="lgf"><span>비밀번호</span><input type="password" id="lgPw" name="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" placeholder="4자 이상"></label>
   ${mode === 'up' ? '<label class="lgf"><span>비밀번호 확인</span><input type="password" id="lgPw2" autocomplete="new-password"></label>' : ''}
   <label class="lgkeep"><input type="checkbox" id="lgKeep" ${LS.get('om_keep', true) ? 'checked' : ''}> 이 기기에서 로그인 유지</label>
   <button class="btn pri lgok" id="lgOk" type="submit">${mode === 'up' ? '가입하고 들어가기' : '로그인'}</button></form>
   <p class="small muted">${mode === 'up' ? '처음 가입한 계정이 관리자가 된다. 관리자는 계정 목록을 보고 방마다 GM · PL 권한을 준다.' : '공용 PC 라면 「로그인 유지」를 끄고 들어가자 — 창을 닫으면 로그아웃된다.'}</p></div>
  ${o.room ? (o.noGuest ? '' : `<p class="hint"><a href="#" id="lgGuest">로그인 없이 이 방으로 (예전 방식)</a></p>`) : '<p class="hint"><a href="#lobby">예전 방식(방 링크 · GM 링크)으로 들어가기</a></p>'}
 </div>`;
      app.querySelectorAll('[data-lm]').forEach(
        b =>
          (b.onclick = () => {
            mode = b.dataset.lm;
            draw();
          })
      );
      if (window.OM_DC) OM_DC.loginForm({ form: $('#lgForm'), keep: $('#lgKeep'), tabs: $('.lgtabs', app), onKeep: v => LS.set('om_keep', v) });
      const g = $('#lgGuest');
      if (g)
        g.onclick = e => {
          e.preventDefault();
          try {
            sessionStorage.setItem('om_guest_' + o.room, '1');
          } catch (x) {}
          route();
        };
      $('#lgForm').onsubmit = async e => {
        e.preventDefault();
        const id = $('#lgId').value.trim().toLowerCase(),
          pw = $('#lgPw').value,
          keep = $('#lgKeep').checked;
        LS.set('om_keep', keep);
        if (!id || !pw) return toast('아이디와 비밀번호를 적어 줘');
        const bt = $('#lgOk');
        bt.disabled = true;
        try {
          if (mode === 'up') {
            if (pw !== $('#lgPw2').value) {
              bt.disabled = false;
              return toast('비밀번호 확인이 다르다');
            }
            await DBS().acct.signup(id, pw, $('#lgName').value.trim() || id);
          }
          const dev =
            ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '') +
            ' · ' +
            (/Mobi/i.test(navigator.userAgent) ? '모바일' : 'PC');
          const token = await DBS().acct.login(id, pw, dev);
          if (!token) {
            bt.disabled = false;
            return toast('아이디나 비밀번호가 맞지 않는다');
          }
          let me = null;
          try {
            me = await DBS().acct.me(token);
          } catch (x) {}
          ACCT.set({ token, uid: id, name: (me && me.name) || id, admin: !!(me && me.admin) }, keep);
          toast(`${(me && me.name) || id} 로 로그인했다`);
          route();
        } catch (x) {
          bt.disabled = false;
          toast(acctErr(x));
        }
      };
    };
    draw();
  }
  const isTestRoom = window.OM_ROOMLIST.isTest; /* 「시험방」 탭으로 가는 방 — 규칙은 js/roomlist.js */
  let lobbyTab = 'main';
  function lobbyTabsHtml(nMain, nTest) {
    if (!nTest) return `<h2>내 방 <small>${nMain}</small></h2>`;
    const one = (k, label, n) =>
      `<button type="button" class="lbtab${lobbyTab === k ? ' on' : ''}" data-lbtab="${k}" aria-pressed="${lobbyTab === k}">${label} <small>${n}</small></button>`;
    return `<div class="lbtabs">${one('main', '내 방', nMain)}${one('test', '시험방', nTest)}</div>`;
  }
  async function renderHome() {
    const app = $('#app');
    app.innerHTML = '<div class="lobby muted">내 계정을 불러오는 중…</div>';
    const a = ACCT.get();
    let me;
    try {
      me = await DBS().acct.me(a.token);
    } catch (e) {
      app.innerHTML = `<div class="lobby"><p>계정 정보를 읽지 못했다: ${esc(acctErr(e))}</p><p><a href="#lobby">예전 방식으로 들어가기</a> · <a href="#" id="hmOut">로그아웃</a></p></div>`;
      $('#hmOut').onclick = e => {
        e.preventDefault();
        ACCT.set(null);
        route();
      };
      return;
    }
    if (!me) {
      ACCT.set(null);
      return renderLogin('로그인이 끝났다 (30일 동안 안 들어왔거나 비밀번호가 바뀌었다) — 다시 로그인해 줘');
    }
    ACCT.set(Object.assign(a, { uid: me.uid, name: me.name, admin: !!me.admin }), ACCT.kept());
    const rooms = me.rooms || [],
      mine = LS.get('om_rooms', []).filter(r => !rooms.some(x => x.id === r.id));
    /* 10-22 망령: 로비 개편 — 위 막대(계정 · 관리자 패널) · 왼쪽 「내 방」 카드(그 방 배경 · 첫 화면 · 마지막 변경) · 오른쪽 만들기 · 들어가기 · 이 기기의 최근 방 */
    const peek = {};
    try {
      (await DBS().roomsPeek(rooms.map(r => r.id))).forEach(x => (peek[x.room] = x));
    } catch (e) {}
    const upd = r => String((peek[r.id] || {}).updated_at || '');
    const nTest = rooms.filter(isTestRoom).length;
    if (!nTest) lobbyTab = 'main';
    const shown = rooms.filter(r => isTestRoom(r) === (lobbyTab === 'test'));
    const sorted = shown.slice().sort((a, b) => upd(b).localeCompare(upd(a)));
    const folded = FOLD.list(me.uid);
    const open = sorted.filter(r => !folded.includes(r.id)),
      kept = sorted.filter(r => folded.includes(r.id));
    const tile = r => {
      const pk = peek[r.id] || {};
      const bg = (pk.bg && pk.bg.src) || '';
      const gm = r.role === 'gm';
      const when = pk.updated_at ? ago(new Date(pk.updated_at).getTime()) : '';
      return `<div class="rmt ${gm ? 'gm' : 'pl'}" data-go="${esc(r.id)}" data-q="${esc(String(r.name || r.id).toLowerCase())}" tabindex="0" role="link" aria-label="${esc((r.name || r.id) + ' 들어가기')}"><div class="rmt-bg" style="${bg ? `background-image:url('${cssu(bg)}')` : ''}"></div><div class="rmt-in">
   <div class="rmt-top"><span class="badge ${gm ? 'gm' : 'seat'}">${gm ? 'GM' : 'PL'}</span>${gm ? '' : `<span class="rmt-seat">${r.seat ? '자리 있음' : '자리 아직'}</span>`}<span class="sp"></span><button type="button" class="rmb" data-rmfold="${esc(r.id)}" title="${folded.includes(r.id) ? '내 방 목록으로 다시 올린다' : '내 로비에서 접어 둔다 — 방은 그대로, 남에게도 그대로 보인다'}">${folded.includes(r.id) ? '펼치기' : '접기'}</button>${gm ? `<button type="button" class="rmb" data-rmren="${esc(r.id)}" title="방 이름 바꾸기" aria-label="방 이름 바꾸기">✎</button><button type="button" class="rmb" data-rmkill="${esc(r.id)}" title="방 지우기" aria-label="방 지우기">🗑</button>` : ''}${me.admin ? `<button type="button" class="rmb" data-rmcopy="${esc(r.id)}" title="방 복제 — 설정 · 무대 · 시트 · 권한을 그대로 새 방으로" aria-label="방 복제">⧉</button>` : ''}</div>
   <div class="rmt-nm">${esc(r.name || r.id)}</div>
   <div class="rmt-meta">${pk.scene === 'battle' ? '⚔ 배틀' : '🎬 RP'}${pk.bg && pk.bg.name ? ' · ' + esc(pk.bg.name) : ''}${when ? ' · ' + esc(when) : ''}</div><span class="rmt-go">들어가기 ▶</span></div></div>`;
    };
    app.innerHTML = `<div class="lobby lb2">
  <header class="lbtop"><div class="brand">오레마스 <small>망켓몬 배틀 · 세션 툴</small></div><span class="sp"></span>
   <div class="lbme"><span class="lbav">${esc([...(me.name || me.uid || '?')][0] || '?')}</span><div class="lbmei"><b>${esc(me.name)}</b><small><span class="mono">@${esc(me.uid)}</span>${me.admin ? ' · <span class="lbadm">관리자</span>' : ''}</small></div></div>
   <div class="lbacts">${me.admin ? '<button class="btn sm pri" id="hmAdmin" title="계정 · 권한 · 방 · 방 기본값">⚙ 관리자 패널</button>' : ''}<button class="btn sm" id="hmMe">내 계정</button><button class="btn sm ghost" id="hmOut">로그아웃</button></div></header>
  <div id="hmDc" hidden></div>
  <div class="lbgrid">
   <section class="lbmain"><div class="lbh">${lobbyTabsHtml(rooms.length - nTest, nTest)}<span class="sp"></span>${shown.length > 4 ? '<input type="search" id="rmQ" placeholder="방 찾기" autocomplete="off">' : ''}</div>
    ${shown.length ? `<div class="rmgrid">${open.map(tile).join('')}</div>${kept.length ? `<details class="rmfold"><summary>접어 둔 방 <small>${kept.length}</small></summary><div class="rmgrid">${kept.map(tile).join('')}</div></details>` : ''}` : '<div class="empty lbempty">아직 권한이 있는 방이 없다. 오른쪽에서 방을 만들거나, 방 링크로 들어가 자리에 앉으면 여기 생긴다.</div>'}</section>
   <aside class="lbside">
    ${
      me.admin
        ? `<div class="card"><h2>방 만들기</h2>
     <div class="row"><input type="text" id="newName" placeholder="방 이름 (예: 무진)" style="flex:1;min-width:0"><select id="newSys" title="룰 시스템 — 방 설정에서 나중에 바꿀 수 있다"><option value="">망켓몬</option><option value="sg">시노비가미</option><option value="mkh">아컴호러</option><option value="kg">카미가카리</option></select><button class="btn pri" id="mk">만들기</button></div>
     <p class="small muted">만든 계정이 그 방의 GM 이 된다. 플레이어에게는 방 링크만 주면 된다. 관리자 패널의 「방 기본값」이 처음부터 들어간다. 내 방 카드의 ⧉ 로 방을 통째로 복제할 수도 있다.</p></div>`
        : '<div class="card"><h2>방 만들기</h2><p class="small muted">방은 관리자 계정만 만들 수 있다. 관리자에게 방 링크를 받거나 GM · PL 권한을 달라고 해 줘.</p></div>'
    }
    <div class="card"><h2>방 들어가기</h2>
     <div class="row"><input type="text" id="joinId" placeholder="방 링크 또는 방 id" style="flex:1;min-width:0"><button class="btn" id="join">입장</button></div></div>
    ${mine.length ? recent(mine).replace('<h2>최근 방</h2>', '<h2>이 기기의 최근 방 <small class="muted">(예전 링크)</small></h2>') : ''}
    <p class="small muted lbkeep">${ACCT.kept() ? '이 기기에서 로그인 유지 중 (30일 동안 안 들어오면 끝난다)' : '창을 닫으면 로그아웃된다'}</p>
   </aside></div>
 </div>`;
    app.querySelectorAll('.rmt[data-go]').forEach(el => {
      const go = () => {
        location.hash = 'r=' + el.dataset.go;
      };
      el.onclick = e => {
        if (e.target.closest('button,a')) return;
        go();
      };
      el.onkeydown = e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === el) {
          e.preventDefault();
          go();
        }
      };
    });
    {
      const q = $('#rmQ');
      if (q)
        q.oninput = () => {
          const v = q.value.trim().toLowerCase();
          app.querySelectorAll('.rmt[data-go]').forEach(el => el.classList.toggle('hidden', !!v && !el.dataset.q.includes(v)));
        };
    }
    $('#hmOut').onclick = async e => {
      e.preventDefault();
      if (!confirm('이 기기에서 로그아웃할까?')) return;
      try {
        await DBS().acct.logout(a.token);
      } catch (x) {}
      ACCT.set(null);
      route();
    };
    $('#hmMe').onclick = () => openMe(me);
    if (window.OM_DC) OM_DC.strip($('#hmDc'), { nag: true });
    const ad = $('#hmAdmin');
    if (ad) {
      ad.onclick = () => openAdmin();
      approveBadge(ad);
    }
    app.querySelectorAll('[data-rmdel]').forEach(
      b =>
        (b.onclick = e => {
          e.preventDefault();
          const id = b.dataset.rmdel;
          if (!confirm('이 기기의 최근 방 목록에서 뺄까? (방은 그대로 있다)')) return;
          LS.set(
            'om_rooms',
            LS.get('om_rooms', []).filter(r => r.id !== id)
          );
          renderHome();
        })
    );
    app.querySelectorAll('[data-lbtab]').forEach(
      b =>
        (b.onclick = () => {
          lobbyTab = b.dataset.lbtab;
          renderHome();
        })
    );
    app.querySelectorAll('[data-rmfold]').forEach(
      b =>
        (b.onclick = () => {
          const id = b.dataset.rmfold;
          FOLD.set(me.uid, id, !FOLD.has(me.uid, id));
          renderHome();
        })
    );
    /* 10-24 망령: 내 방 이름 바꾸기 · 지우기 (GM 인 방만) — 이름은 om_room_update, 지우기는 om_room_del */
    const rmOf = id => rooms.find(r => r.id === id) || {};
    app.querySelectorAll('[data-rmcopy]').forEach(b => (b.onclick = () => openRoomCopy(rmOf(b.dataset.rmcopy), a)));
    app.querySelectorAll('[data-rmren]').forEach(
      b =>
        (b.onclick = async () => {
          const r = rmOf(b.dataset.rmren);
          const n = prompt('새 방 이름', r.name || '');
          if (n == null) return;
          const nm = n.trim();
          if (!nm) return toast('이름을 적어 줘');
          if (nm === r.name) return;
          try {
            await DBS().roomUpdate(r.id, 'u:' + a.token, nm, null);
            toast('방 이름을 바꿨다');
            renderHome();
          } catch (e) {
            toast('이름을 못 바꿨다: ' + acctErr(e));
          }
        })
    );
    app.querySelectorAll('[data-rmkill]').forEach(
      b =>
        (b.onclick = async () => {
          const r = rmOf(b.dataset.rmkill);
          const nm = r.name || r.id;
          const typed = prompt(
            `「${nm}」 방을 지운다. 대화 기록 · 배틀 · 시트 · 좌석이 모두 사라지고 되돌릴 수 없다.\n지우려면 방 이름을 그대로 적어 줘.`,
            ''
          );
          if (typed == null) return;
          if (typed.trim() !== nm) return toast('방 이름이 달라서 안 지웠다');
          try {
            await DBS().roomDel(r.id, 'u:' + a.token);
            LS.set(
              'om_rooms',
              LS.get('om_rooms', []).filter(x => x.id !== r.id)
            );
            toast(`「${nm}」 방을 지웠다`);
            renderHome();
          } catch (e) {
            const raw = String((e && e.message) || e || '');
            toast(
              /om_room_del|PGRST202|Could not find the function|schema cache/i.test(raw)
                ? '서버에 방 지우기 함수가 아직 없다 — supabase/patch_2026-10-24_방삭제.sql 을 SQL Editor 에서 실행해 줘'
                : '못 지웠다: ' + acctErr(e)
            );
          }
        })
    );
    {
      const mk = $('#mk');
      if (mk)
        mk.onclick = async () => {
          const name = $('#newName').value.trim() || '새 방';
          try {
            const id = await DBS().acct.roomNew(a.token, name);
            if ($('#newSys').value) sessionStorage.setItem('om_newsys_' + id, $('#newSys').value);
            location.hash = 'r=' + id;
          } catch (e) {
            toast('방을 만들지 못했다: ' + acctErr(e));
          }
        };
    }
    $('#join').onclick = () => {
      const v = $('#joinId').value.trim();
      const m = v.match(/#?r=([a-z0-9]+)(?:&gm=([a-z0-9]+))?/) || [null, v];
      if (!m[1]) return toast('방 id 를 넣어 줘');
      location.hash = 'r=' + m[1] + (m[2] ? '&gm=' + m[2] : '');
    };
  }
  /* 10-23 망령: 방 복제 (관리자) — 설정 · 상태(무대 · 시트 · 로스터)는 늘 복사, 채팅 로그는 복사하지 않는다 */
  function openRoomCopy(r, a) {
    if (!r || !r.id) return;
    const m = openModal(`<div class="mhead"><h2>방 복제</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <p class="small muted">「${esc(r.name || r.id)}」의 방 설정 · RP 무대 · 시트 · 로스터를 그대로 새 방으로 옮긴다. 채팅 로그는 옮기지 않는다. 원래 방은 그대로 남는다.</p>
  <label class="lgf"><span>새 방 이름</span><input type="text" id="rcName" value="${esc((r.name || r.id) + ' (복제)')}"></label>
  <div class="rcopt">
   <label><input type="checkbox" id="rcMem" checked> 멤버(GM · PL 권한)도 같이</label>
   <label><input type="checkbox" id="rcSeat" checked> PL 자리(좌석)도 그대로</label>
   <label><input type="checkbox" id="rcBat" checked> 진행 중인 배틀은 비우기</label>
   <label><input type="checkbox" id="rcSec" checked> GM 메모도 같이</label></div>
  <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn pri" id="rcGo">복제해서 들어가기</button></div>`);
    $('#rcGo', m).onclick = async () => {
      const bt = $('#rcGo', m);
      bt.disabled = true;
      const o = { members: $('#rcMem', m).checked, seats: $('#rcSeat', m).checked, battle: $('#rcBat', m).checked, secret: $('#rcSec', m).checked };
      try {
        const id = await DBS().acct.roomCopy(a.token, r.id, $('#rcName', m).value.trim(), o);
        closeModal();
        toast('방을 복제했다');
        location.hash = 'r=' + id;
      } catch (e) {
        bt.disabled = false;
        const raw = String((e && e.message) || e || '');
        toast(
          /om_room_copy|PGRST202|Could not find the function|schema cache/i.test(raw)
            ? '서버에 방 복제 함수가 아직 없다 — supabase/patch_2026-10-25_방복제.sql 을 SQL Editor 에서 실행해 줘'
            : '복제하지 못했다: ' + acctErr(e)
        );
      }
    };
  }
  function openMe(me) {
    const a = ACCT.get();
    const m = openModal(`<div class="mhead"><h2>내 계정</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div id="meDc" hidden></div>
  <div class="pf"><section class="pf-card"><header><i>👤</i><b>이름</b><small>방에 들어갔을 때 기본 이름</small></header><div class="pf-sel"><input type="text" id="meName" value="${esc(me.name)}"><button class="btn xs pri" id="meNameOk">저장</button></div><div class="pf-note">아이디 <span class="mono">${esc(me.uid)}</span> 는 바꿀 수 없다</div></section>
  <section class="pf-card"><header><i>🔑</i><b>비밀번호 바꾸기</b><small>바꾸면 다른 기기의 로그인은 끊긴다</small></header>
   <label class="lgf"><span>지금 비밀번호</span><input type="password" id="meOld" autocomplete="current-password"></label><label class="lgf"><span>새 비밀번호</span><input type="password" id="meNew" autocomplete="new-password"></label><label class="lgf"><span>새 비밀번호 확인</span><input type="password" id="meNew2" autocomplete="new-password"></label>
   <button class="btn sm pri" id="mePwOk">바꾸기</button></section>
  <section class="pf-card"><header><i>📱</i><b>기기</b><small>모르는 기기는 내보내고 비밀번호를 바꾼다</small></header><div id="meDev" class="pf-note">불러오는 중…</div></section></div>`);
    drawDevices($('#meDev', m), a.token);
    if (window.OM_DC) OM_DC.strip($('#meDc', m), { nag: true });
    $('#meNameOk', m).onclick = async () => {
      const n = $('#meName', m).value.trim();
      if (!n) return toast('이름을 적어 줘');
      try {
        await DBS().acct.meUpdate(a.token, n, null, null);
        closeModal();
        toast('이름을 바꿨다');
        renderHome();
      } catch (e) {
        toast(acctErr(e));
      }
    };
    $('#mePwOk', m).onclick = async () => {
      const o = $('#meOld', m).value,
        n = $('#meNew', m).value;
      if (n !== $('#meNew2', m).value) return toast('새 비밀번호 확인이 다르다');
      if (n.length < 4) return toast('비밀번호는 4자 이상');
      try {
        await DBS().acct.meUpdate(a.token, null, o, n);
        closeModal();
        toast('비밀번호를 바꿨다');
      } catch (e) {
        toast(acctErr(e));
      }
    };
  }
  /* 12-29 망령 「최소한의 보안조치」: 내 계정이 들어가 있는 기기 목록과 내보내기 */
  async function drawDevices(box, token) {
    let list;
    try {
      list = (await DBS().acct.sessList(token)) || [];
    } catch (e) {
      box.textContent = '기기 목록을 읽지 못했다: ' + acctErr(e);
      return;
    }
    const row = s =>
      `<li><b>${esc(s.device || '이름 없는 기기')}</b><span class="sp"></span><span class="when">${s.me ? '지금 이 기기' : esc(ago(new Date(s.last_at).getTime()))}</span>${s.me ? '' : `<button type="button" class="btn xs" data-out="${esc(s.id)}">내보내기</button>`}</li>`;
    box.className = '';
    box.innerHTML = `<ul class="admu">${list.map(row).join('')}</ul>${list.length > 1 ? '<button type="button" class="btn sm" data-out="">다른 기기 모두 내보내기</button>' : '<p class="small muted">다른 기기에는 들어가 있지 않다</p>'}`;
    box.querySelectorAll('[data-out]').forEach(
      b =>
        (b.onclick = async () => {
          b.disabled = true;
          try {
            toast(`${await DBS().acct.sessOut(token, b.dataset.out)}곳에서 로그아웃했다`);
          } catch (e) {
            toast(acctErr(e));
          }
          drawDevices(box, token);
        })
    );
  }
  /* 관리자: 계정 목록 · 방마다 GM/PL 권한 · 관리자 · 비밀번호 초기화 · 지우기 · 방의 「계정 전용」 */
  let ADM = { sel: '', tab: 'users', def: null, defErr: '', defFrom: '', defAt: 0 };
  /* 10-22 망령: 관리자 패널 「방 기본값」 — 새로 만드는 방에 들어갈 입장 · 배틀 권한 · 첫 화면 · 확률 · 배경 · BGM · 공지 프리셋 · 같이 들어갈 계정.
   서버 om_config 'room_defaults' (supabase/patch_2026-10-22_방기본값.sql) 에 두고, 방이 만들어질 때 서버가 덧붙인다. 「기존 방에 적용」은 여기서 방마다 쓴다 */
  const DEF_NEED = '서버에 방 기본값 함수가 아직 없다 — supabase/patch_2026-10-22_방기본값.sql 을 SQL Editor 에서 실행해 줘';
  const defNorm = d => {
    d = d && typeof d === 'object' ? JSON.parse(JSON.stringify(d)) : {};
    d.settings = d.settings || {};
    d.state = d.state || {};
    d.state.rp = d.state.rp || {};
    d.members = Array.isArray(d.members) ? d.members : [];
    return d;
  };
  const defMissing = e => /om_config|PGRST202|Could not find the function|schema cache|does not exist/i.test(String((e && e.message) || e || ''));
  function bgOptions(cur) {
    const G = (window.OM_DB || {}).bg || [];
    return `<option value="">없음 (검은 무대)</option>${G.map(
      g =>
        `<optgroup label="${esc(g.n)}">${(g.i || [])
          .filter(x => x.src)
          .map(x => `<option value="${esc(x.src)}" data-l="${esc(x.l)}" ${cur === x.src ? 'selected' : ''}>${esc(x.l)}</option>`)
          .join('')}</optgroup>`
    ).join('')}`;
  }
  function bgmOptions(cur) {
    const M = (window.OM_DB || {}).bgm || {};
    const base = M.base || '';
    return `<option value="">없음</option>${Object.entries(M.groups || {})
      .map(
        ([g, songs]) =>
          `<optgroup label="${esc(g)}">${Object.entries(songs)
            .map(
              ([s, p]) =>
                `<option value="${esc(base + p)}" data-g="${esc(g)}" data-s="${esc(s)}" ${cur === base + p ? 'selected' : ''}>${esc(s)}</option>`
            )
            .join('')}</optgroup>`
      )
      .join('')}`;
  }
  function defsHtml(users, rooms, me) {
    if (ADM.defErr) return `<div class="adm"><div class="empty">${esc(ADM.defErr)}</div></div>`;
    const d = ADM.def;
    const rp = d.state.rp;
    const bat = rp.seatOwn === true ? 'own' : rp.plBattle === false ? 'gm' : 'mock';
    const card = (ic, ttl, body, sub) =>
      `<section class="pf-card"><header><i>${ic}</i><b>${ttl}</b>${sub ? `<small>${sub}</small>` : ''}</header>${body}</section>`;
    const sw = (id, on, label, sub) =>
      `<label class="pf-sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
    const rad = (v, label, sub) =>
      `<label class="pf-sw dfr"><input type="radio" name="dfBat" value="${v}" ${bat === v ? 'checked' : ''}><i></i><span><b>${label}</b><small>${sub}</small></span></label>`;
    const mem = uid => (d.members.find(x => x.uid === uid) || {}).role || '';
    const others = users.filter(u => u.uid !== me && !u.admin);
    return `<div class="dfwrap"><div class="pf-note" style="margin:0 0 10px">여기서 정한 값이 <b>새로 만드는 방</b>에 처음부터 들어간다. 방을 만든 뒤에는 그 방 「설정 → 방 설정」에서 따로 바꿀 수 있다.${ADM.defAt ? ` · 마지막 저장 ${esc(ago(ADM.defAt))}` : ''}</div>
  <div class="pf">
  ${card('🔐', '입장', sw('dfAcct', !!d.settings.accountOnly, '계정 전용 방', '로그인한 계정만 들어오고, PL 권한을 준 계정만 자리에 앉는다'))}
  ${card(
    '⚔',
    '배틀 권한',
    `${rad('mock', '① 플레이어도 배틀 진행 (모의전)', '플레이어도 파티 불러오기 · 시합 개시 · 턴 진행')}${rad('own', '② 플레이어는 자기 것만 (세션)', '자기 트레이너 · 지시 · 스킬만. 턴 진행 · 필드는 GM')}${rad('gm', '배틀 진행은 GM 만', '플레이어는 자기 지시만 입력')}
   ${sw('dfHands', rp.gmHands === false, 'GM 불간섭', '플레이어가 올린 트레이너의 지시 · HP · 상태는 그 플레이어만')}`
  )}
  ${card(
    '🎬',
    '처음 화면 · 무대',
    `<div class="pf-sel"><span class="pf-lb">첫 화면</span><select id="dfScene"><option value="rp" ${d.state.scene !== 'battle' ? 'selected' : ''}>RP 무대</option><option value="battle" ${d.state.scene === 'battle' ? 'selected' : ''}>배틀</option></select><span></span></div>
   <div class="pf-sel"><span class="pf-lb">배경</span><select id="dfBg">${bgOptions((rp.bg || {}).src || '')}</select><span></span></div>
   <div class="dfbgp" style="${(rp.bg || {}).src ? `background-image:url('${cssu(rp.bg.src)}')` : ''}">${(rp.bg || {}).src ? '' : '<span>배경 없음</span>'}</div>
   <div class="pf-sel"><span class="pf-lb">BGM</span><select id="dfBgm">${bgmOptions((rp.bgm || {}).src || '')}</select><span></span></div><div class="pf-note">BGM 은 방에 들어온 사람이 화면을 한 번 누르면 흐른다</div>`
  )}
  ${card(
    '🎲',
    '확률 표식',
    `<div class="pf-pct">${PCT_LABELS.map(l => {
      const cur = (rp.pct || {})[l];
      return `<label><span>${l}</span><input type="number" min="0" max="100" step="1" data-dfpct="${l}" value="${cur != null && cur !== '' ? esc(String(cur)) : ''}" placeholder="${pctBase(l)}"><em>%</em></label>`;
    }).join('')}</div><div class="pf-note">비운 칸은 흐린 기본값</div>`
  )}
  ${card(
    '📢',
    '공지 프리셋 · 배경 목록',
    `<div class="pf-note" style="margin:0 0 6px">잘 짜 둔 방에서 공지 프리셋(씬 오픈 · 씬 전환 …)과 GM 이 넣은 배경 목록을 가져와 새 방에 그대로 넣는다</div>
   <div class="row"><select id="dfFrom" style="flex:1;min-width:0">${rooms.map(r => `<option value="${esc(r.id)}">${esc(r.name || r.id)}</option>`).join('')}</select><button class="btn sm" id="dfPull" ${rooms.length ? '' : 'disabled'}>이 방에서 가져오기</button></div>
   <div class="dfhave small">${rp.notices ? `<span class="badge">공지 ${rp.notices.length}개</span>` : '<span class="dim">공지: 기본 8개</span>'} ${rp.bgList ? `<span class="badge">배경 목록 ${(rp.bgList || []).reduce((a, g) => a + (g.i || []).length, 0)}장</span>` : '<span class="dim">배경 목록: 기본</span>'}${rp.notices || rp.bgList ? ` <button class="btn xs ghost" id="dfPullX">비우기</button>` : ''}${ADM.defFrom ? ` <span class="dim">· 「${esc(ADM.defFrom)}」에서</span>` : ''}</div>`
  )}
  ${card('👥', '같이 들어갈 계정', others.length ? `<div class="pf-note" style="margin:0 0 6px">계정으로 방을 만들면 이 계정들이 처음부터 그 방의 GM · PL 이 된다 (만든 사람은 언제나 GM)</div><table class="admt"><tbody>${others.map(u => `<tr><td><b>${esc(u.name)}</b> <span class="mono small muted">@${esc(u.uid)}</span></td><td style="width:110px"><select data-dfm="${esc(u.uid)}"><option value="">없음</option><option value="gm" ${mem(u.uid) === 'gm' ? 'selected' : ''}>GM</option><option value="pl" ${mem(u.uid) === 'pl' ? 'selected' : ''}>PL</option></select></td></tr>`).join('')}</tbody></table>` : '<div class="small dim">관리자 말고는 아직 계정이 없다</div>')}
  </div>
  <div class="row dfbar"><button class="btn ghost danger sm" id="dfClear">기본값 지우기</button><span class="sp"></span><button class="btn" id="dfApply" ${rooms.length ? '' : 'disabled'}>기존 방에도 적용…</button><button class="btn pri" id="dfSave">저장</button></div></div>`;
  }
  function readDefs(m) {
    const d = ADM.def;
    const rp = d.state.rp;
    const q = s => $(s, m);
    d.settings.accountOnly = q('#dfAcct').checked;
    if (!d.settings.accountOnly) delete d.settings.accountOnly;
    const bat = (m.querySelector('[name="dfBat"]:checked') || {}).value || 'mock';
    if (bat === 'own') {
      rp.seatOwn = true;
      rp.plBattle = false;
    } else if (bat === 'gm') {
      delete rp.seatOwn;
      rp.plBattle = false;
    } else {
      delete rp.seatOwn;
      delete rp.plBattle;
    }
    if (q('#dfHands').checked) rp.gmHands = false;
    else delete rp.gmHands;
    if (q('#dfScene').value === 'battle') d.state.scene = 'battle';
    else delete d.state.scene;
    const bs = q('#dfBg');
    if (bs.value) {
      const o = bs.selectedOptions[0];
      rp.bg = { src: bs.value, name: o.dataset.l || o.textContent, at: 0 };
    } else delete rp.bg;
    const ms = q('#dfBgm');
    if (ms.value) {
      const o = ms.selectedOptions[0];
      rp.bgm = { src: ms.value, title: o.dataset.s || o.textContent, group: o.dataset.g || '', at: 0 };
    } else delete rp.bgm;
    const pct = {};
    let bad = '';
    m.querySelectorAll('[data-dfpct]').forEach(x => {
      const v = x.value.trim();
      if (v === '') return;
      const n = +v;
      if (!isFinite(n) || n < 0 || n > 100) {
        bad = x.dataset.dfpct;
        return;
      }
      pct[x.dataset.dfpct] = Math.round(n);
    });
    if (Object.keys(pct).length) rp.pct = pct;
    else delete rp.pct;
    d.members = [...m.querySelectorAll('[data-dfm]')].filter(s => s.value).map(s => ({ uid: s.dataset.dfm, role: s.value }));
    if (!Object.keys(d.settings).length) delete d.settings;
    if (!Object.keys(rp).length) delete d.state.rp;
    if (!Object.keys(d.state).length) delete d.state;
    if (!d.members.length) delete d.members;
    const out = JSON.parse(JSON.stringify(d));
    ADM.def = defNorm(d);
    return { out, bad };
  }
  function bindDefs(m, t, users, rooms) {
    if (ADM.defErr) return;
    const keep = () => {
      readDefs(m);
    };
    m.querySelectorAll('.dfwrap input,.dfwrap select').forEach(x => {
      if (x.id !== 'dfFrom') x.addEventListener('change', keep);
    });
    const bs = $('#dfBg', m);
    if (bs)
      bs.addEventListener('change', () => {
        const p = $('.dfbgp', m);
        p.style.backgroundImage = bs.value ? `url('${cssu(bs.value)}')` : '';
        p.innerHTML = bs.value ? '' : '<span>배경 없음</span>';
      });
    const pull = $('#dfPull', m);
    if (pull)
      pull.onclick = async () => {
        const id = $('#dfFrom', m).value;
        const r = rooms.find(x => x.id === id) || {};
        try {
          const s = await DBS().getState(id);
          const rp = ((s && s.data) || {}).rp || {};
          readDefs(m);
          const D = ADM.def.state.rp;
          let n = 0;
          if (Array.isArray(rp.notices) && rp.notices.length) {
            D.notices = rp.notices;
            n++;
          } else delete D.notices;
          if (Array.isArray(rp.bgList) && rp.bgList.length) {
            D.bgList = rp.bgList;
            n++;
          } else delete D.bgList;
          ADM.defFrom = r.name || id;
          toast(
            n
              ? `「${r.name || id}」의 공지 · 배경 목록을 가져왔다 — 「저장」을 눌러야 남는다`
              : `「${r.name || id}」에는 따로 짠 공지 · 배경 목록이 없다 (기본값을 쓴다)`
          );
          openAdmin(true);
        } catch (e) {
          toast('방을 읽지 못했다: ' + e.message);
        }
      };
    const px = $('#dfPullX', m);
    if (px)
      px.onclick = () => {
        readDefs(m);
        delete ADM.def.state.rp.notices;
        delete ADM.def.state.rp.bgList;
        ADM.defFrom = '';
        openAdmin(true);
      };
    $('#dfSave', m).onclick = async () => {
      const { out, bad } = readDefs(m);
      if (bad) return toast(`「${bad}」 은 0~100 사이 숫자로 적어 줘`);
      try {
        await DBS().acct.configSet(t, 'room_defaults', Object.keys(out).length ? out : null);
        ADM.defAt = Date.now();
        toast('방 기본값을 저장했다 — 이제 새로 만드는 방에 들어간다');
      } catch (e) {
        toast(defMissing(e) ? DEF_NEED : acctErr(e));
      }
    };
    $('#dfClear', m).onclick = async () => {
      if (!confirm('방 기본값을 모두 지울까? 새 방은 처음 상태(아무 설정 없음)로 만들어진다. 이미 만든 방은 그대로.')) return;
      try {
        await DBS().acct.configSet(t, 'room_defaults', null);
        ADM.def = defNorm(null);
        ADM.defFrom = '';
        ADM.defAt = Date.now();
        toast('방 기본값을 지웠다');
        openAdmin(true);
      } catch (e) {
        toast(defMissing(e) ? DEF_NEED : acctErr(e));
      }
    };
    $('#dfApply', m).onclick = () => {
      const { out, bad } = readDefs(m);
      if (bad) return toast(`「${bad}」 은 0~100 사이 숫자로 적어 줘`);
      openDefApply(out, t, users, rooms);
    };
  }
  /* 기존 방에 적용: 고른 방마다 입장 설정 · rp 칸 · 같이 들어갈 계정(그 방 권한이 아직 없는 계정만). 첫 화면은 지금 보고 있는 화면이라 건드리지 않는다 */
  function openDefApply(d, t, users, rooms) {
    const rp = (d.state || {}).rp || {};
    const keys = Object.keys(rp);
    const mem = d.members || [];
    const what = [
      d.settings && d.settings.accountOnly != null ? '입장(계정 전용)' : '',
      keys.length ? '방 설정 ' + keys.length + '칸' : '',
      mem.length ? '계정 ' + mem.length + '명' : ''
    ].filter(Boolean);
    if (!what.length) return toast('적용할 기본값이 없다');
    const m = openModal(`<div class="mhead"><h2>기존 방에 적용</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="pf-note" style="margin:0 0 8px">${esc(what.join(' · '))} 을(를) 고른 방에 덮어쓴다. 첫 화면은 바꾸지 않는다. 계정은 그 방 권한이 아직 없을 때만 넣는다.</div>
  <div class="row" style="margin-bottom:6px"><button class="btn xs ghost" id="daAll">모두</button><button class="btn xs ghost" id="daNone">없음</button></div>
  <ul class="daL">${rooms.map(r => `<li><label class="lgkeep"><input type="checkbox" data-da="${esc(r.id)}"> <b>${esc(r.name || r.id)}</b> <span class="mono small muted">${esc(r.id)}</span></label></li>`).join('')}</ul>
  <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn pri" id="daGo">적용</button></div>`);
    m.classList.add('setmodal');
    $('#daAll', m).onclick = () => m.querySelectorAll('[data-da]').forEach(c => (c.checked = true));
    $('#daNone', m).onclick = () => m.querySelectorAll('[data-da]').forEach(c => (c.checked = false));
    $('#daGo', m).onclick = async () => {
      const ids = [...m.querySelectorAll('[data-da]:checked')].map(c => c.dataset.da);
      if (!ids.length) return toast('방을 골라 줘');
      const bt = $('#daGo', m);
      bt.disabled = true;
      let ok = 0,
        bad = '';
      for (const id of ids) {
        bt.textContent = `적용 중… ${ok}/${ids.length}`;
        try {
          const sec = 'u:' + t;
          if (d.settings && Object.keys(d.settings).length) {
            const row = await DBS().getRoom(id);
            await DBS().roomUpdate(id, sec, null, Object.assign({}, (row && row.settings) || {}, d.settings));
          }
          for (const k of keys)
            await DBS().setState(id, sec, ['rp', k], k === 'bg' || k === 'bgm' ? Object.assign({}, rp[k], { at: Date.now() }) : rp[k]);
          for (const x of mem) {
            const u = users.find(y => y.uid === x.uid);
            if (u && !(u.rooms || []).some(r => r.room === id)) await DBS().acct.adminMember(t, x.uid, id, x.role, null);
          }
          ok++;
        } catch (e) {
          bad = e.message;
        }
      }
      closeModal();
      toast(`${ok}개 방에 적용했다${bad ? ' · 실패: ' + bad : ''}`);
      openAdmin();
    };
  }
  const dcBadge = u => (u.dc != null ? `<span class="badge" title="이은 디스코드">디스코드 ${esc(u.dc)}</span>` : '');
  const waitBadge = u => (u.ok === false ? '<span class="badge gm">승인 전</span>' : '');
  /* 12-29 망령 「최소한의 보안조치」: 털린 계정이 고치거나 지운 제작기 자료를 그 앞 판으로. 먼저 세어 보여 주고, 누르면 되돌린다 */
  const UNDO_SPANS = [
    [1, '지난 1시간'],
    [24, '지난 하루'],
    [24 * 7, '지난 7일'],
    [24 * 30, '지난 30일']
  ];
  function openUndo(u, token) {
    const m =
      openModal(`<div class="mhead"><h2>고친 것 되돌리기 <small>${esc(u.name)}</small></h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <p class="small muted">이 계정이 고치거나 지운 제작기 자료(시트 · 팀 · 조우 등)를 손대기 앞 판으로 되돌린다. 그 뒤에 다른 사람이 또 고친 것은 건드리지 않는다.</p>
  <div class="row"><select id="udSpan" aria-label="기간">${UNDO_SPANS.map(([h, label]) => `<option value="${h}"${h === 24 ? ' selected' : ''}>${label}</option>`).join('')}</select><span class="sp"></span><button class="btn pri danger" id="udGo" disabled>되돌리기</button></div>
  <div id="udSay" class="pf-note" style="margin-top:10px" aria-live="polite"></div>`);
    const since = () => new Date(Date.now() - $('#udSpan', m).value * 3600e3).toISOString();
    const count = async () => {
      $('#udGo', m).disabled = true;
      $('#udSay', m).textContent = '세는 중…';
      try {
        const r = await DBS().acct.docsUndo(token, u.uid, since(), false);
        $('#udSay', m).innerHTML = undoWords(r);
        $('#udGo', m).disabled = !r.back;
      } catch (e) {
        $('#udSay', m).textContent = acctErr(e);
      }
    };
    $('#udSpan', m).onchange = count;
    $('#udGo', m).onclick = async () => {
      if (!confirm(`「${u.name}」 계정이 고친 것을 되돌릴까? 되돌린 것도 이력에 남아 하나씩 다시 바꿀 수 있다.`)) return;
      $('#udGo', m).disabled = true;
      try {
        toast(`${(await DBS().acct.docsUndo(token, u.uid, since(), true)).back}개를 되돌렸다`);
      } catch (e) {
        toast(acctErr(e));
      }
      count();
    };
    count();
  }
  function undoWords(r) {
    const more = r.back > r.names.length ? ` 밖에 ${r.back - r.names.length}개` : '';
    return [
      r.back ? `<b>되돌릴 것 ${r.back}개</b> — ${r.names.map(esc).join(', ')}${more}` : '되돌릴 것이 없다',
      r.skip ? `다른 사람이 뒤에 또 고쳐서 그대로 두는 것 ${r.skip}개` : '',
      r.made ? `이 계정이 새로 만든 것 ${r.made}개는 지우지 않는다` : ''
    ]
      .filter(Boolean)
      .join('<br>');
  }
  async function openAdmin(keepDraft) {
    const t = ACCT.tok();
    let d;
    try {
      d = await DBS().acct.adminList(t);
    } catch (e) {
      return toast(acctErr(e));
    }
    if (ADM.tab === 'defs' && (!keepDraft || !ADM.def)) {
      ADM.defErr = '';
      ADM.defFrom = '';
      try {
        ADM.def = defNorm(await DBS().acct.configGet(t, 'room_defaults'));
      } catch (e) {
        ADM.def = defNorm(null);
        ADM.defErr = defMissing(e) ? DEF_NEED : acctErr(e);
      }
    }
    const board = ADM.tab === 'ok' ? await approveBoard(t) : null;
    const users = d.users || [],
      rooms = d.rooms || [],
      me = (ACCT.get() || {}).uid;
    if (!users.some(u => u.uid === ADM.sel)) ADM.sel = (users[0] || {}).uid || '';
    const u = users.find(x => x.uid === ADM.sel);
    const roleOf = rid => ((u && u.rooms) || []).find(x => x.room === rid) || null;
    const when = s => (s ? ago(new Date(s).getTime()) : '—');
    const m =
      openModal(`<div class="mhead"><h2>관리자 패널</h2><span class="small muted">${users.length}명 · 방 ${rooms.length}개 · 디스코드 이은 계정 ${users.filter(x => x.dc != null).length}명</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="pf-tabs admtabs"><button data-atab="ok" class="${ADM.tab === 'ok' ? 'on' : ''}"><span>가입 승인</span></button><button data-atab="users" class="${ADM.tab === 'users' ? 'on' : ''}"><span>계정 · 권한</span></button><button data-atab="rooms" class="${ADM.tab === 'rooms' ? 'on' : ''}"><span>방</span></button><button data-atab="defs" class="${ADM.tab === 'defs' ? 'on' : ''}"><span>방 기본값</span></button></div>
  ${
    ADM.tab === 'ok'
      ? approveHtml(board, users)
      : ADM.tab === 'users'
        ? `<div class="adm"><ul class="admu">${users.map(x => `<li data-u="${esc(x.uid)}" class="${x.uid === ADM.sel ? 'on' : ''}"><b>${esc(x.name)}</b><span class="mono small muted">@${esc(x.uid)}</span>${x.admin ? '<span class="badge gm">관리자</span>' : ''}${waitBadge(x)}${dcBadge(x)}<span class="sp"></span><span class="admr">${(x.rooms || []).map(r => `<span class="badge ${r.role === 'gm' ? 'gm' : 'seat'}">${esc(r.name || r.room)} ${r.role === 'gm' ? 'GM' : 'PL'}</span>`).join('')}</span><span class="when">${esc(when(x.last_at))}</span></li>`).join('')}</ul>
   ${
     u
       ? `<div class="adme"><div class="row"><b>${esc(u.name)}</b><span class="mono small muted">@${esc(u.uid)} · 가입 ${esc(when(u.created_at))}</span><span class="sp"></span>
     <label class="lgkeep"><input type="checkbox" id="admAdm" ${u.admin ? 'checked' : ''} ${u.uid === me ? 'disabled title="자기 관리자 권한은 뺄 수 없다"' : ''}> 관리자</label></div>
    <table class="admt"><thead><tr><th>방</th><th>권한</th><th>자리</th></tr></thead><tbody>${
      rooms
        .map(r => {
          const x = roleOf(r.id);
          return `<tr><td>${esc(r.name || r.id)}${r.accountOnly ? ' <span class="badge">계정 전용</span>' : ''}</td><td><select data-arole="${esc(r.id)}"><option value="">없음${u.admin ? ' (관리자라 GM)' : ''}</option><option value="gm" ${x && x.role === 'gm' ? 'selected' : ''}>GM</option><option value="pl" ${x && x.role === 'pl' ? 'selected' : ''}>PL</option></select></td><td class="small muted">${x && x.role === 'pl' ? (x.seat ? esc(x.seat) : '아직') : ''}</td></tr>`;
        })
        .join('') || '<tr><td colspan="3" class="muted">방이 없다</td></tr>'
    }</tbody></table>
    <div class="pf-note">PL 권한만 주면 그 사람이 방에 들어와 자리를 고른다. 자리를 옮기게 하려면 방의 「자리 관리」에서 비운다.</div>
    <div class="row" style="margin-top:10px"><button class="btn sm" id="admPw">비밀번호 초기화</button>${u.dc != null ? '<button class="btn sm" id="admDc">디스코드 풀기</button>' : ''}<button class="btn sm" id="admUndo">고친 것 되돌리기</button>${u.uid === me ? '' : '<button class="btn sm ghost danger" id="admDel">계정 지우기</button>'}</div></div>`
       : '<div class="empty">아직 계정이 없다</div>'
   }</div>`
        : ADM.tab === 'defs'
          ? defsHtml(users, rooms, me)
          : `<div class="adm"><table class="admt"><thead><tr><th>방</th><th>계정 전용</th><th></th></tr></thead><tbody>${rooms.map(r => `<tr><td><b>${esc(r.name || r.id)}</b> <span class="mono small muted">${esc(r.id)}</span></td><td><label class="lgkeep"><input type="checkbox" data-aonly="${esc(r.id)}" ${r.accountOnly ? 'checked' : ''}> 로그인해야 들어간다</label></td><td><a class="btn xs" href="#r=${esc(r.id)}">들어가기</a></td></tr>`).join('')}</tbody></table>
   <div class="row" style="margin-top:10px"><button class="btn sm" id="admSlim" title="방 · 제작기에 걸린 큰 PNG · JPG 를 webp 로 줄여 다시 올리고 주소를 바꿔 끼운다">🗜 그림 줄이기 (PNG → webp)</button></div>
   <div class="pf-note">「계정 전용」을 켜면 로그인해야 들어오고, 「계정 · 권한」에서 PL 을 준 계정만 자리에 앉는다. 예전 방 링크 · GM 링크 · 이 기기에 기억된 자리로는 권한이 안 생긴다 (관리자는 언제나 GM). 끈 방은 로그인한 누구나 앉을 수 있다.</div></div>`
  }`);
    m.classList.add('setmodal');
    if (ADM.tab === 'defs') {
      m.classList.add('dfmodal');
      bindDefs(m, t, users, rooms);
    }
    m.querySelectorAll('[data-atab]').forEach(
      b =>
        (b.onclick = () => {
          ADM.tab = b.dataset.atab;
          openAdmin();
        })
    );
    m.querySelectorAll('[data-u]').forEach(
      li =>
        (li.onclick = () => {
          ADM.sel = li.dataset.u;
          openAdmin();
        })
    );
    const run = async (f, ok) => {
      try {
        await f();
        if (ok) toast(ok);
      } catch (e) {
        toast(acctErr(e));
      }
      openAdmin();
    };
    if (ADM.tab === 'ok') bindApprove(m, t, users, run);
    m.querySelectorAll('[data-arole]').forEach(
      s =>
        (s.onchange = () =>
          run(() => DBS().acct.adminMember(t, u.uid, s.dataset.arole, s.value || null, null), `${u.name} — ${s.selectedOptions[0].textContent}`))
    );
    const aa = $('#admAdm', m);
    if (aa)
      aa.onchange = () =>
        run(() => DBS().acct.adminUser(t, u.uid, { admin: aa.checked }), aa.checked ? `${u.name} 에게 관리자를 줬다` : `${u.name} 의 관리자를 뺐다`);
    const ap = $('#admPw', m);
    if (ap)
      ap.onclick = () => {
        const pw = prompt(`${u.name} (@${u.uid}) 의 새 비밀번호 (4자 이상) — 그 계정의 모든 기기 로그인이 끊긴다`);
        if (pw == null) return;
        if (pw.length < 4) return toast('비밀번호는 4자 이상');
        run(() => DBS().acct.adminUser(t, u.uid, { pw }), '비밀번호를 바꿨다 — 본인에게 알려 줘');
      };
    const undo = $('#admUndo', m);
    if (undo) undo.onclick = () => openUndo(u, t);
    const dc = $('#admDc', m);
    if (dc)
      dc.onclick = () => {
        if (!confirm(`${u.name} (@${u.uid}) 에 이은 디스코드 「${u.dc}」 를 풀까? 그 계정은 모든 기기에서 로그아웃된다. 계정과 방 권한은 그대로다.`))
          return;
        run(() => DBS().acct.dcUnlink(t, u.uid), '디스코드를 풀었다');
      };
    const ad = $('#admDel', m);
    if (ad)
      ad.onclick = () => {
        if (!confirm(`${u.name} (@${u.uid}) 계정을 지울까? 방 권한도 같이 사라진다 (방에 남은 트레이너 · 로그는 그대로).`)) return;
        ADM.sel = '';
        run(() => DBS().acct.adminUser(t, u.uid, { del: true }), '계정을 지웠다');
      };
    {
      const sl = $('#admSlim', m);
      if (sl)
        sl.onclick = () => {
          ensure('slim')
            .then(() => OM_SLIM.open(rooms))
            .catch(() => {});
        };
    }
    m.querySelectorAll('[data-aonly]').forEach(
      c =>
        (c.onchange = () =>
          run(
            async () => {
              const row = await DBS().getRoom(c.dataset.aonly);
              const s = Object.assign({}, (row && row.settings) || {}, { accountOnly: c.checked });
              await DBS().roomUpdate(c.dataset.aonly, 'u:' + t, null, s);
            },
            c.checked ? '계정 전용으로 바꿨다' : '예전 링크도 다시 된다'
          ))
    );
  }

  /* ── 조각 01_approve.js — 관리자 패널 「가입 승인」 (요청 · 기록 · 현황 · 디스코드 알림) ── */
  /* 12-29 망령 (카드) 「승인한 뒤에만 들어오기」 + 「승인 기록은 나한테는 제대로 새로온거 알림오고 확인할 수 있게 해주고」 「정확한 요청/기록/현황」.
     서버 짝: supabase/patch_2026-12-29_가입승인.sql. 다른 도구를 보고 있을 때 뜨는 띠는 js/dcauth.js 의 「새 가입 알림」 */
  const APPROVE_WHAT = {
    ask: ['가입 요청', ''],
    in: ['승인 없이 가입', ''],
    ok: ['승인', 'seat'],
    no: ['거절', 'gm'],
    del: ['계정 지움', '']
  };
  const APPROVE_STATE = { wait: ['승인 기다림', 'gm'], no: ['거절함', ''], ok: ['승인됨', 'seat'] };
  /* 날짜와 시각을 분까지: 12/29 15:12 */
  const exactTime = s =>
    s
      ? new Date(s)
          .toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
          .replace('. ', '/')
          .replace('.', '')
      : '—';
  const approveBadgeHtml = ([label, look]) => `<span class="badge ${look}">${label}</span>`;
  const approveWho = x => `<b>${esc(x.name || x.uid)}</b><span class="mono small muted">@${esc(x.uid)}</span>`;

  async function approveBoard(t) {
    try {
      return await DBS().acct.okBoard(t);
    } catch (e) {
      return { wait: [], log: [], hook: false, err: acctErr(e) };
    }
  }
  /* 로비의 「관리자 패널」 단추: 기다리는 사람이 있으면 수를 붙이고, 누르면 「가입 승인」부터 연다 */
  async function approveBadge(btn) {
    const wait = await DBS()
      .acct.okWait(ACCT.tok())
      .catch(() => null);
    if (!wait || !wait.length) return;
    btn.insertAdjacentHTML('beforeend', ` <span class="admnew">가입 요청 ${wait.length}</span>`);
    btn.onclick = openApprove;
  }
  /* 알림에서 온 길(#approve): 주소에서 떼어 두어야 다음 알림에서도 다시 열린다 */
  function openApprove() {
    if (/approve/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    ADM.tab = 'ok';
    openAdmin();
  }

  function approveHtml(board, users) {
    return `<div class="adm admok">${board.err ? `<p class="lgmsg">${esc(board.err)}</p>` : ''}
   ${approveAskHtml(board.wait)}${approveLogHtml(board.log)}${approveNowHtml(board.wait, users)}${approveHookHtml(board.hook)}</div>`;
  }
  function approveAskHtml(wait) {
    const row = x =>
      `<li>${approveWho(x)}${x.dname ? `<span class="badge">디스코드 ${esc(x.dname)}</span>` : ''}<span class="when">${exactTime(x.at)} 가입 · ${esc(ago(new Date(x.at).getTime()))}</span><span class="sp"></span><button class="btn sm pri" data-okgo="${esc(x.uid)}">승인</button><button class="btn sm ghost danger" data-okno="${esc(x.uid)}">거절</button></li>`;
    return `<h3>요청 <small>${wait.length}명</small></h3>
   ${wait.length ? `<ul class="admu">${wait.map(row).join('')}</ul>` : '<p class="empty">승인을 기다리는 사람이 없다</p>'}
   <p class="pf-note">승인하기 전에는 방과 캠페인을 구경만 하고, 제작기 자료도 저장하지 못한다. 거절해도 계정은 남아서 「현황」에서 다시 승인할 수 있다.</p>`;
  }
  function approveLogHtml(log) {
    const row = x =>
      `<li><span class="when">${exactTime(x.at)}</span>${approveBadgeHtml(APPROVE_WHAT[x.what])}${approveWho(x)}${x.dname ? `<span class="small muted">디스코드 ${esc(x.dname)}</span>` : ''}<span class="sp"></span>${x.by_name ? `<span class="small muted">처리 ${esc(x.by_name)}</span>` : ''}</li>`;
    return `<h3>기록 <small>최근 200건</small></h3>
   ${log.length ? `<ul class="admu">${log.map(row).join('')}</ul>` : '<p class="empty">아직 기록이 없다 — 12월 29일 뒤의 가입 · 승인 · 거절부터 남는다</p>'}`;
  }
  function approveNowHtml(wait, users) {
    const state = u => (u.ok !== false ? 'ok' : wait.some(x => x.uid === u.uid) ? 'wait' : 'no');
    const order = ['wait', 'no', 'ok'];
    const count = k => users.filter(u => state(u) === k).length;
    const list = users.slice().sort((a, b) => order.indexOf(state(a)) - order.indexOf(state(b)));
    const row = u =>
      `<li>${approveBadgeHtml(APPROVE_STATE[state(u)])}${approveWho(u)}${u.admin ? '<span class="badge gm">관리자</span>' : ''}${dcBadge(u)}<span class="sp"></span><span class="when">가입 ${exactTime(u.created_at)} · 접속 ${esc(u.last_at ? ago(new Date(u.last_at).getTime()) : '—')} · 방 ${(u.rooms || []).length}개</span>${state(u) === 'no' ? `<button class="btn xs" data-okgo="${esc(u.uid)}">승인</button>` : ''}<button class="btn xs ghost" data-okuser="${esc(u.uid)}">권한</button></li>`;
    return `<h3>현황 <small>승인됨 ${count('ok')} · 기다림 ${count('wait')} · 거절함 ${count('no')}</small></h3><ul class="admu">${list.map(row).join('')}</ul>`;
  }
  function approveHookHtml(on) {
    return `<h3>디스코드 알림 <small>${on ? '켜짐' : '꺼짐'}</small></h3>
   ${
     on
       ? '<div class="row"><span class="small muted">새 가입 요청이 오면 이어 둔 채널에도 글이 올라온다.</span><span class="sp"></span><button class="btn sm ghost" id="okHookOff">끄기</button></div>'
       : `<form class="row" id="okHookForm"><input type="password" id="okHookUrl" autocomplete="off" placeholder="https://discord.com/api/webhooks/…" aria-label="디스코드 웹후크 주소"><button class="btn sm pri">잇기</button></form>
   <p class="pf-note">나만 보는 채널의 「채널 편집 → 연동 → 웹후크 → 새 웹후크 → 웹후크 URL 복사」를 붙여 넣는다. 이으면 시험 글이 하나 올라간다. 휴대폰 알림은 그 채널의 디스코드 알림을 따른다.</p>`
   }`;
  }

  function bindApprove(m, t, users, run) {
    const nameOf = uid => (users.find(u => u.uid === uid) || {}).name || uid;
    const each = (key, f) => m.querySelectorAll(`[data-${key}]`).forEach(b => (b.onclick = () => f(b.dataset[key])));
    each('okgo', uid => run(() => DBS().acct.adminOk(t, uid, true), `승인했다 — ${nameOf(uid)}`));
    each('okno', uid => {
      if (confirm(`${nameOf(uid)} (@${uid}) 의 가입을 거절할까? 계정은 남고, 「현황」에서 다시 승인할 수 있다.`))
        run(() => DBS().acct.adminOk(t, uid, false), `거절했다 — ${nameOf(uid)}`);
    });
    each('okuser', uid => {
      ADM.sel = uid;
      ADM.tab = 'users';
      openAdmin();
    });
    const off = $('#okHookOff', m);
    if (off) off.onclick = () => run(() => DBS().acct.okHook(t, ''), '디스코드 알림을 껐다');
    const form = $('#okHookForm', m);
    if (form)
      form.onsubmit = e => {
        e.preventDefault();
        run(() => linkHook(t, $('#okHookUrl', m).value.trim()));
      };
  }
  /* 웹후크를 잇고 시험 글이 정말 갔는지 본다(서버가 보내므로 답이 몇 초 뒤에 온다). 못 갔으면 도로 끈다 */
  async function linkHook(t, url) {
    if (!url) throw new Error('웹후크 주소를 붙여 넣어 줘');
    await DBS().acct.okHook(t, url);
    toast('시험 글을 보내는 중…');
    let code = null;
    for (let i = 0; i < 8 && code == null; i++) {
      await new Promise(r => setTimeout(r, 1200));
      code = await DBS().acct.okHookSent(t);
    }
    if (code >= 200 && code < 300) return toast('이었다 — 디스코드에 시험 글이 올라갔다');
    if (code == null) return toast('이었는데 디스코드의 답이 늦다 — 채널에 시험 글이 올라왔는지 봐 줘');
    await DBS().acct.okHook(t, '');
    throw new Error(`디스코드가 받지 않았다 (${code || '시간 넘김'}) — 주소를 다시 확인해 줘`);
  }
  /* ── 조각 02_lobby.js — 로비 · 방 들어가기 ── */
  /* ---------- 로비 ---------- */
  function renderLobby() {
    const app = $('#app');
    const mine = LS.get('om_rooms', []);
    app.innerHTML = `<div class="lobby">
  <div class="brand">오레마스 <small>망켓몬 배틀 · 세션 툴</small></div>
  <div class="card lbnick"><h2>내 닉네임</h2><div class="row"><input type="text" id="lbNick" value="${esc(LS.get('om_nick', ''))}" placeholder="접속자 칸 · 입력 중 표시에 보일 이름" style="flex:1"><button class="btn" id="lbNickOk">저장</button></div>
   <p class="small muted">GM 으로 들어가면 「GM · 닉」, PL 로 들어가면 이 닉으로 자리에 앉는다. GM 링크를 가진 사람이 여럿이면 다 같이 GM 으로 들어와도 된다 — 닉으로 구분된다.</p></div>
  ${recent(mine)}
  <div class="card"><h2>방 만들기</h2><p class="small muted">방은 관리자 계정만 만들 수 있다. <a href="#">계정으로 로그인</a>해서 로비에서 만든다.</p></div>
  <div class="card"><h2>방 들어가기</h2>
   <div class="row"><input type="text" id="joinId" placeholder="방 링크 또는 방 id" style="flex:1"><button class="btn" id="join">입장</button></div></div>
  ${mine.length ? '' : '<p class="hint">들어간 방은 이 기기에 기억해 두고 맨 위에 「최근 방」으로 보여 준다.</p>'}
  <p class="hint"><a href="#">← 계정으로 로그인</a></p>
 </div>`;
    {
      const ni = $('#lbNick'),
        save = () => {
          LS.set('om_nick', ni.value.trim());
          toast(ni.value.trim() ? `닉네임: ${ni.value.trim()}` : '닉네임을 비웠다');
        };
      $('#lbNickOk').onclick = save;
      ni.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) save();
      };
    }
    app.querySelectorAll('[data-rmdel]').forEach(
      b =>
        (b.onclick = e => {
          e.preventDefault();
          const id = b.dataset.rmdel;
          if (!confirm('이 기기의 최근 방 목록에서 뺄까? (방은 그대로 있다)')) return;
          LS.set(
            'om_rooms',
            LS.get('om_rooms', []).filter(r => r.id !== id)
          );
          renderLobby();
        })
    );
    {
      const mk = $('#mk');
      if (mk)
        mk.onclick = async () => {
          const name = $('#newName').value.trim() || '새 방';
          const sec = rnd(24);
          try {
            const id = await DBS().createRoom(name, sec);
            remember(id, name, sec);
            location.hash = 'r=' + id + '&gm=' + sec;
          } catch (e) {
            toast('방을 만들지 못했다: ' + e.message);
          }
        };
    }
    $('#join').onclick = () => {
      const v = $('#joinId').value.trim();
      const m = v.match(/#?r=([a-z0-9]+)(?:&gm=([a-z0-9]+))?/) || [null, v];
      if (!m[1]) return toast('방 id 를 넣어 줘');
      location.hash = 'r=' + m[1] + (m[2] ? '&gm=' + m[2] : '');
    };
  }
  function remember(id, name, gm) {
    const L = LS.get('om_rooms', []).filter(r => r.id !== id);
    L.unshift({ id, name, gm: gm || (LS.get('om_rooms', []).find(r => r.id === id) || {}).gm || '', at: Date.now() });
    LS.set('om_rooms', L.slice(0, 20));
  }
  /* 로비 맨 위: 최근 들어간 방 (이 기기에만 기억) */
  function ago(t) {
    if (!t) return '';
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return '방금';
    if (m < 60) return m + '분 전';
    const h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    const d = Math.floor(h / 24);
    return d < 7 ? d + '일 전' : new Date(t).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' });
  }
  function recent(mine) {
    if (!mine.length) return '';
    return `<div class="card"><h2>최근 방</h2><ul class="rooms">${mine.map(r => `<li><b>${esc(r.name || r.id)}</b>${r.at ? `<span class="when">${esc(ago(r.at))}</span>` : ''}<span class="sp"></span>${r.gm ? `<a class="btn sm ${r === mine[0] ? 'pri' : ''}" href="${esc(gmLink(r.id, r.gm))}" title="GM 권한으로 들어간다">GM 으로</a><a class="btn sm ghost" href="${esc(roomLink(r.id) + '&pl=1')}" title="GM 링크가 있어도 플레이어로 — 자리에 앉아 PL 닉으로 논다">PL 로</a>` : `<a class="btn sm ${r === mine[0] ? 'pri' : ''}" href="${esc(roomLink(r.id))}">들어가기</a>`}<button class="rmdel" type="button" data-rmdel="${esc(r.id)}" title="목록에서 빼기" aria-label="목록에서 빼기">✕</button></li>`).join('')}</ul></div>`;
  }

  /* ---------- 방 ---------- */
  /* 12-01 망령 「전부 다」(방 만들기 창): 로비에서 방을 만들 때 고른 룰 시스템(시노비가미)을 그 방에 처음 들어가는 순간 rp.sys 에 적는다 */
  async function applyNewRoomSystem(id) {
    const sys = sessionStorage.getItem('om_newsys_' + id);
    if (!sys) return;
    sessionStorage.removeItem('om_newsys_' + id);
    try {
      const v = await DBS().setState(id, ST.secret, ['rp', 'sys'], sys);
      ST.state.rp.sys = sys;
      ST.v = Math.max(ST.v, v || 0);
    } catch (e) {}
  }
  async function openRoom(id, gm, asPl) {
    const app = $('#app');
    app.innerHTML = '<div class="lobby muted">방에 들어가는 중…</div>';
    let row;
    try {
      row = await DBS().getRoom(id);
    } catch (e) {
      app.innerHTML = `<div class="lobby">방을 읽지 못했다: ${esc(e.message)}<br><a href="#">로비로</a></div>`;
      return;
    }
    if (!row) {
      app.innerHTML = '<div class="lobby">그런 방이 없다. <a href="#">로비로</a></div>';
      return;
    }
    if (ST.room !== id) ST.chatAs = ''; /* 10-26: 다른 방의 화자(pm:…)가 따라오지 않게 */
    ST.room = id;
    ST.roomRow = row;
    ST._sub = false;
    ST.canGm = false;
    ST.asPlGm = null;
    if (window.OM_BATTLE_UI) window.OM_BATTLE_UI.resetLocal();
    ST.role = null;
    ST.secret = '';
    ST.seat = '';
    ST.name = '';
    ST.mySeats = null;
    let waiting = false; /* 승인 전 계정이라 구경만 */
    const seatInfo = LS.get('om_seat_' + id, null);
    const tok = ACCT.tok();
    /* 계정으로: 방 권한(GM · PL 자리)을 서버가 정한다. 「PL 로」(asPl) 는 예전 방식으로 */
    if (!gm && tok && !asPl) {
      let w = null;
      try {
        await DBS().acct.join(tok, id);
      } catch (e) {
        waiting = !!window.OM_DC && (await OM_DC.showWait(() => route()));
      }
      /* 10-24 망령: 로그인해서 들어오면 기본 PL 권한 (patch_2026-10-24_PL기본.sql) */ try {
        w = await DBS().whoami(id, 'u:' + tok);
      } catch (e) {}
      if (w === 'gm') {
        ST.role = 'gm';
        ST.secret = 'u:' + tok;
        ST.name = 'GM';
        ST.gmNick = LS.get('om_gmnick_' + id, '') || (ACCT.get() || {}).name || LS.get('om_nick', '') || '';
        remember(id, row.name, '');
      } else if (w) {
        ST.role = 'seat';
        ST.secret = 'u:' + tok;
        ST.seat = w;
        ST.name = LS.get('om_name_' + id, '') || (ACCT.get() || {}).name || w;
      }
      /* 11-08 망령 「웹툴에서도 자리 더 앉기」: 이 계정이 앉은 자리 전부 (서버에 patch_2026-11-08_여러자리.sql 이 없으면 null = 예전처럼 한 자리) */
      if (w !== 'gm') {
        try {
          const r = await DBS().mySeats(id, 'u:' + tok);
          ST.mySeats = r && Array.isArray(r.seats) ? r.seats.filter(Boolean) : null;
        } catch (e) {
          ST.mySeats = null;
        }
      }
    }
    /* 10-22 망령: 「PL 로」 로 들어온 계정 GM 도 「GM 으로」 돌아갈 수 있게 — 계정 권한을 따로 물어 둔다 */
    if (asPl && tok) {
      try {
        ST.canGm = (await DBS().whoami(id, 'u:' + tok)) === 'gm';
      } catch (e) {}
    }
    if (gm) {
      const w = await DBS().whoami(id, gm);
      if (w === 'gm') {
        ST.role = 'gm';
        ST.secret = gm;
        ST.name = 'GM';
        ST.gmNick = LS.get('om_gmnick_' + id, '') || LS.get('om_nick', '') || '';
        remember(id, row.name, gm);
      } else toast('GM 비밀값이 맞지 않는다');
    }
    if (!ST.role && seatInfo && seatInfo.secret) {
      const w = await DBS().whoami(id, seatInfo.secret);
      if (w && w !== 'gm') {
        ST.role = 'seat';
        ST.secret = seatInfo.secret;
        ST.seat = w;
        ST.name = seatInfo.name || w;
      }
    }
    if (!ST.role && !tok && !gm) {
      const only = !!(row.settings || {}).accountOnly;
      let guest = false;
      try {
        guest = !!sessionStorage.getItem('om_guest_' + id);
      } catch (e) {}
      if (only || !guest) {
        renderLogin(only ? `「${row.name || id}」 은 계정 전용 방이다 — 로그인해야 들어갈 수 있다` : `「${row.name || id}」 에 들어가려면 로그인`, {
          room: id,
          noGuest: only
        });
        return;
      }
    }
    if (!ST.role) {
      remember(id, row.name, '');
      ST.name = LS.get('om_name_' + id, '') || (tok && !asPl && (ACCT.get() || {}).name) || LS.get('om_nick', '') || '';
    }
    const st = await loadStateRetry(id, app, row.name);
    if (st === LOAD_FAIL) return;
    ST.state = (st && st.data) || {};
    ST.v = (st && st.v) || 0;
    PATCH.pend.clear();
    /* GM 이 방을 열면 좌석이 쓸 상자(roster · pub · graph · skill · dex)를 먼저 만들어 둔다 — 서버의 jsonb_set 은 부모가 없으면 조용히 실패하니까 */
    if (ST.role === 'gm') {
      const need = {
        roster: { trainers: {}, mons: {} },
        pub: {},
        ready: {},
        graph: { nodes: {}, edges: {} },
        skill: {},
        dex: {},
        rp: {},
        battle: {}
      };
      for (const k in need) {
        if (typeof ST.state[k] !== 'object' || ST.state[k] === null) {
          try {
            const v = await DBS().setState(id, ST.secret, [k], need[k]);
            ST.state[k] = need[k];
            ST.v = Math.max(ST.v, v || 0);
          } catch (e) {}
        } else if (k === 'roster') {
          for (const kk of ['trainers', 'mons'])
            if (typeof ST.state.roster[kk] !== 'object' || ST.state.roster[kk] === null) {
              try {
                const v = await DBS().setState(id, ST.secret, ['roster', kk], {});
                ST.state.roster[kk] = {};
                ST.v = Math.max(ST.v, v || 0);
              } catch (e) {}
            }
        }
      }
    }
    if (ST.role === 'gm') await applyNewRoomSystem(id);
    logOlderReset();
    ST.log = logEditsIn(await DBS().getLogTail(id, 200));
    ST.lastLogId = ST.log.length ? ST.log[ST.log.length - 1].id : 0;
    sceneMarkLoad(id);
    /* 새로고침해도 「PL 로 보기」 유지 (이 탭에서만) */
    /* 11-07 망령 「GM 이어도 PL 로 자리 한번 앉으면 다음부턴 기본적으론 그 자리 PL 로」: 이 탭 기록(sessionStorage)이 없으면 이 브라우저에 남긴 자리(om_aspl_keep_<방>)로 — 그 자리가 아직 방에 있을 때만. 「GM 으로」를 누르면 잊는다 */
    if (ST.role === 'gm') {
      try {
        let a = JSON.parse(sessionStorage.getItem('om_aspl_' + id) || 'null');
        let kept = false;
        if (!a) {
          const k = LS.get('om_aspl_keep_' + id, null);
          const S0 = ST.state || {};
          if (k && k.seat && (((S0.roster || {}).trainers || {})[k.seat] || ((S0.battle || {}).trainers || {})[k.seat] || (S0.seats || {})[k.seat])) {
            a = { seat: k.seat };
            kept = true;
            try {
              sessionStorage.setItem('om_aspl_' + id, JSON.stringify(a));
            } catch (e) {}
          }
        }
        if (a) {
          if (kept)
            setTimeout(() => {
              if (ST.room === id && ST.asPlGm) toast(`지난번처럼 「${ST.name}」 자리 PL 로 들어왔다 — GM 화면은 「GM 으로」`);
            }, 600);
          ST.asPlGm = { secret: ST.secret, gmNick: ST.gmNick };
          ST.role = a.seat ? 'seat' : null;
          ST.seat = a.seat || '';
          {
            const t = a.seat
              ? ((ST.state.roster || {}).trainers || {})[a.seat] ||
                ((ST.state.battle || {}).trainers || {})[a.seat] ||
                (ST.state.seats || {})[a.seat] ||
                {}
              : {};
            ST.name = t.name || a.seat || '구경';
          }
          ST.canGm = true;
        }
      } catch (e) {}
    }
    ST.asPlGm = ST.asPlGm && ST.role !== 'gm' ? ST.asPlGm : null;
    CHAN.cur = 's';
    ST._toBottom = true;
    renderRoom();
    setTimeout(() => {
      if (ST.room !== id) return;
      for (const k of ['phteam', 'bbs', 'tour', 'hall']) ensure(k).catch(() => {});
      ensure('phone')
        .then(P => P.smsEnter())
        .catch(e => console.warn('[오레마스] 휴대폰 문자 읽기', e));
      if (window.OM_REST) window.OM_REST.wakeSeat().catch(e => console.warn('[오레마스] 휴면 깨우기', e));
    }, 2500); /* 11-03: 휴대폰 · 게시판 · 둘러보기 · 전당(배틀 비우기 때 저장 제안)은 방이 뜬 뒤 한숨 돌리고 */
    ST.subH = {
      onPatch,
      onPresence,
      onEvent: p => {
        PATCH.last = Date.now();
        if (p && p.t === 'hello') onHello(p);
        if (window.OM_RP_UI && p && p.t === 'typing') window.OM_RP_UI.onTyping(p);
        if (window.OM_RP_UI && p && p.t === 'typingx') window.OM_RP_UI.onTypingStop(p);
        if (p && p.t === 'wh' && ST.role) pollWhispers();
        if (window.OM_CUTIN && p && p.t === 'cutin') window.OM_CUTIN.onEvent(p);
        if (window.OM_EMO && p && p.t === 'emo' && VIEW === 'rp') window.OM_EMO.onEvent(p);
        if (window.OM_RP_UI && p && p.t === 'emo' && VIEW === 'battle') window.OM_RP_UI.bsayEmote(p);
        if (window.OM_HALL_UI && p && p.t === 'hall') window.OM_HALL_UI.onEvent(p);
        if (window.OM_BBS_UI && p && p.t === 'bbs') window.OM_BBS_UI.onEvent(p);
        if (window.OM_RP_UI && p && p.t === 'clue' && window.OM_RP_UI.onClueEv) window.OM_RP_UI.onClueEv(p);
      },
      onState: (d, v) => {
        if (v >= ST.v) {
          ST.state = d;
          ST.v = v;
          renderScene();
          if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.watch) window.OM_BATTLE_UI.watch().catch(e => console.warn(e));
        }
      },
      onLog: r => {
        PATCH.last = Date.now();
        logFill();
        if (isLogEdit(r)) {
          logEditsIn([r], ST.log);
          ST.lastLogId = Math.max(ST.lastLogId, r.id);
          LOGV++;
          return renderLog(true);
        }
        logEditsIn([r]);
        if (r.id > ST.lastLogId) {
          ST.log.push(r);
          ST.lastLogId = r.id;
          renderLog(true);
          notifyLog(r);
          mobNote(r);
          if (window.OM_RP_UI) window.OM_RP_UI.onChat(r);
        } else if (!ST.log.some(x => x.id === r.id)) {
          ST.log.push(r);
          ST.log.sort((x, y) => x.id - y.id);
          renderLog(true);
        }
      },
      onStatus: s => {
        const el = $('#conn');
        if (el) {
          el.textContent = s === 'SUBSCRIBED' ? '● 실시간' : '○ ' + s;
          el.style.color = s === 'SUBSCRIBED' ? 'var(--acc2)' : 'var(--mute)';
        }
        RT.st = s;
        RT.at = Date.now();
        if (s === 'SUBSCRIBED') {
          startPresence();
          if (ST._sub) resync('재연결');
          else checkState('구독');
          ST._sub = true;
        }
      }
    };
    PRES.who = {};
    ST.unsub = DBS().subscribe(id, ST.subH);
    if (ST.role) {
      pollWhispers();
      ST.wtimer = setInterval(() => {
        if (document.visibilityState === 'visible') pollWhispers();
      }, WHISPER_POLL_MS);
    } /* 10-28 이그레스: 숨겨진 창은 쉰다 (다시 보이면 resync 가 한 번 읽는다) */
    if (!ST.role && !ST.asPlGm && !waiting) openSeatPicker();
    if (window.OM_NOTES && window.OM_NOTES.afterOpen) window.OM_NOTES.afterOpen();
  } /* 10-29: 세션 노트 잇기 확인 · 「⚔ 웹툴로」 트레이너 받기 */

  /* 실시간 로그가 한꺼번에 몰리면(퇴장 · 등장 · 자동 효과가 동시에) 순서가 뒤바뀌거나 몇 줄이 아예 안 오는 일이 있었다 (10-26 FFA 시험: 4줄 누락) —
 늦게 온 줄은 제자리에 끼우고, 로그가 들어오면 2.5초 뒤 그 사이 서버 로그를 한 번 더 읽어 빠진 줄을 채운다 */
  const LOGFILL = { t: null, base: null };
  function logFill() {
    if (!ST.room) return;
    if (LOGFILL.base == null) LOGFILL.base = ST.lastLogId;
    clearTimeout(LOGFILL.t);
    LOGFILL.t = setTimeout(async () => {
      const room = ST.room,
        base = LOGFILL.base;
      LOGFILL.base = null;
      try {
        const rows = await DBS().getLog(room, base, 200);
        if (ST.room !== room || !rows || !rows.length) return;
        const have = new Set(ST.log.map(x => x.id));
        const fresh = rows.filter(r => !have.has(r.id));
        if (!fresh.length) return;
        const add = logEditsIn(fresh, ST.log);
        if (add.length < fresh.length) LOGV++;
        ST.log.push(...add);
        ST.log.sort((x, y) => x.id - y.id);
        ST.lastLogId = Math.max(ST.lastLogId, ...fresh.map(r => r.id));
        renderLog(true);
        notifyMissed(add);
      } catch (e) {}
    }, 2500);
  }
  /* 실시간이 끊겼다 다시 붙거나(노트북 절전 · 폰 백그라운드) 창이 다시 보이면, 그사이 놓친 로그와 상태를 다시 읽는다 (점검 3-9) */
  let RESYNC = null;
  function resync(why) {
    if (!ST.room) return Promise.resolve();
    if (RESYNC) return RESYNC;
    const room = ST.room;
    RESYNC = (async () => {
      try {
        const fresh = [];
        for (let i = 0; i < 20; i++) {
          const rows = await DBS().getLog(room, ST.lastLogId, 500);
          if (ST.room !== room) return;
          for (const r of rows)
            if (r.id > ST.lastLogId) {
              ST.lastLogId = r.id;
              if (isLogEdit(r)) {
                logEditsIn([r], ST.log);
                LOGV++;
                continue;
              }
              logEditsIn([r]);
              ST.log.push(r);
              fresh.push(r);
            }
          if (rows.length < 500) break;
        }
        const got = fresh.length;
        if (got) {
          renderLog(true);
          notifyMissed(fresh);
          /* 놓친 줄은 무대 기록에만 넣고, 무대 자막·효과음은 마지막 한 줄만 (한꺼번에 울리지 않게) */
          const R = window.OM_RP_UI;
          if (R) {
            if (got > 1 && R.feedLog) R.feedLog(fresh.slice(0, -1));
            R.onChat(fresh[got - 1]);
          }
        }
        const newer = await checkState(why);
        if (ST.room !== room) return; /* 10-23 이그레스: 버전만 확인하고, 앞서 있을 때만 전체를 읽는다 */
        if (ST.role) pollWhispers();
        if (got || newer) console.info('[오레마스] 다시 맞춤', why, got + '줄');
      } catch (e) {
        console.warn('[오레마스] 다시 맞추기 실패', e);
      } finally {
        RESYNC = null;
      }
    })();
    return RESYNC;
  }
  /* 10-25 망령 제보: 모바일에서 배틀 · 채팅이 안 올라옴 — 폰이 화면을 끄거나 다른 앱에 갔다 오면 실시간 소켓이 열린 척 죽어 있을 수 있다.
   ① 20초 넘게 가려졌다 돌아오면 소켓을 새로 붙이고 ② 실시간이 끊긴 채(구독 아님)면 10초 뒤 다시 붙이고 ③ 신호가 25초 없으면 로그 · 상태를 함께 다시 읽는다 */
  const RT = { st: '', at: 0, hid: 0 };
  let RJ = null;
  function rtRejoin(why) {
    if (!ST.room || !ST.subH || RJ) return;
    const room = ST.room; /* 소켓을 먼저 끊어야 죽은 소켓에서 떠나기 응답을 기다리지 않는다 */
    RJ = (async () => {
      try {
        if (DBS().rtReset) DBS().rtReset();
        const u = ST.unsub;
        ST.unsub = null;
        if (u) await Promise.race([u(), new Promise(r => setTimeout(r, 3000))]);
        if (ST.room !== room) return;
        ST.unsub = DBS().subscribe(room, ST.subH);
        console.info('[오레마스] 실시간 다시 붙임', why);
      } catch (e) {
        console.warn('[오레마스] 실시간 다시 붙이기 실패', e);
      } finally {
        RJ = null;
      }
    })();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      RT.hid = Date.now();
      return;
    }
    if (!ST.room) return;
    const away = RT.hid ? Date.now() - RT.hid : 0;
    RT.hid = 0;
    if (away > 20000 || RT.st !== 'SUBSCRIBED') rtRejoin('다시 보임');
    resync('다시 보임');
  });
  setInterval(() => {
    if (!ST.room || document.visibilityState !== 'visible') return;
    if (RT.st && RT.st !== 'SUBSCRIBED' && Date.now() - RT.at > 10000) {
      RT.at = Date.now();
      rtRejoin(RT.st);
    }
  }, 5000);
  window.addEventListener('online', () => {
    if (ST.room) resync('온라인');
  });
  /* 10-25 망령: 모바일이 옛 index.html 을 붙들고 있으면(깃허브 페이지 캐시 10분 · 탭 복원) 새 버전을 못 받는다 — 올라온 index 의 ?v= 가 지금 읽은 것과 다르면 알린다.
   cache:'reload' 로 받아 두니 띠를 눌러 새로고침하면 바로 새 index 를 읽는다 */
  const VER_HAVE = () =>
    [...document.scripts, ...document.querySelectorAll('link[rel=stylesheet]')]
      .map(s => s.src || s.href || '')
      .filter(u => /[?&]v=[\w.-]+/.test(u))
      .map(u => u.replace(/^.*\/(?=[^/]+\?)/, '').replace(/\?.*?v=([\w.-]+).*$/, '@$1'));
  let verT = 0,
    verShown = false;
  async function verCheck(force) {
    if (verShown || (!force && Date.now() - verT < 60000)) return;
    verT = Date.now();
    try {
      const r = await fetch('index.html', { cache: 'reload' });
      if (!r.ok) return;
      const t = await r.text();
      const have = new Set(VER_HAVE());
      if (!have.size) return;
      const want = [...t.matchAll(/(?:src|href)="([^"]+\?v=[\w.-]+)"/g)].map(m =>
        m[1].replace(/^.*\/(?=[^/]+\?)/, '').replace(/\?.*?v=([\w.-]+).*$/, '@$1')
      );
      if (want.some(w => !have.has(w))) verBar();
    } catch (e) {}
  }
  function verBar() {
    if (verShown) return;
    verShown = true;
    const d = document.createElement('button');
    d.id = 'verbar';
    d.type = 'button';
    d.textContent = '새 버전이 올라왔어요 · 눌러서 새로고침';
    d.onclick = () => location.reload();
    document.body.appendChild(d);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') verCheck();
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted) verCheck(1);
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') verCheck();
  }, 300000);
  setTimeout(() => verCheck(1), 8000);

  /* 10-23 이그레스: 방 상태는 바뀐 칸만 받는다 — supabase/patch_2026-10-23_이그레스.sql 의 'st' 신호 {v, path, value} (value 가 null 이면 그 칸을 지운다).
   버전 순서대로 고치고, 빈 버전이 1.5초 넘게 안 채워지거나 「전체」 신호가 오면 그때만 상태 전체를 다시 읽는다.
   패치 전 서버에서는 신호 없이 예전처럼 onState 로 상태 전체가 온다. 내가 쓴 것도 신호로 돌아와야 버전이 오른다 (화면은 setRaw 가 먼저 고친다) */
  const PATCH = { pend: new Map(), t: null, last: 0, pull: null };
  /* 경로를 따라 사본을 떠서 고친다 — 남이 들고 있는 옛 상태 조각은 그대로 (예전처럼 신호마다 새 상태) */
  function putPath(o, path, value) {
    const root = Object.assign({}, o || {});
    let x = root;
    for (let i = 0; i < path.length - 1; i++) {
      const c = x[path[i]];
      const n = c && typeof c === 'object' && !Array.isArray(c) ? Object.assign({}, c) : {};
      x[path[i]] = n;
      x = n;
    }
    const k = path[path.length - 1];
    if (value === null || value === undefined) delete x[k];
    else x[k] = value;
    return root;
  }
  /* 11-03 감우: 신호가 잇달아 오면(여러 칸 쓰기 · 턴 종료) 신호마다 전체를 다시 그리던 것 — 한 프레임에 한 번만. 가려진 탭은 rAF 가 멈추니 짧은 타이머로 */
  let SC_P = false;
  function stateChanged() {
    if (SC_P) return;
    SC_P = true;
    const run = () => {
      SC_P = false;
      renderScene();
      if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.watch) window.OM_BATTLE_UI.watch().catch(e => console.warn(e));
    };
    if (document.visibilityState === 'visible') requestAnimationFrame(run);
    else setTimeout(run, 40);
  }
  function onPatch(p) {
    if (!p || !ST.room) return;
    const v = +p.v || 0;
    PATCH.last = Date.now();
    if (!(v > ST.v)) return;
    if (p.full || (!p.same && !(Array.isArray(p.path) && p.path.length))) {
      pullState('전체 신호', true);
      return;
    }
    PATCH.pend.set(v, p);
    if (drainPatch()) stateChanged();
  }
  function drainPatch() {
    let n = 0;
    while (PATCH.pend.has(ST.v + 1)) {
      const p = PATCH.pend.get(ST.v + 1);
      PATCH.pend.delete(ST.v + 1);
      if (!p.same) {
        ST.state = putPath(ST.state, p.path.map(String), p.value);
        n++;
      }
      ST.v++;
    }
    if (n && WQ.ops.length) wqReapply(); /* 11-06: 아직 안 보낸 내 쓰기가 신호에 덮이지 않게 */
    for (const k of [...PATCH.pend.keys()]) if (k <= ST.v) PATCH.pend.delete(k);
    clearTimeout(PATCH.t);
    if (PATCH.pend.size)
      PATCH.t = setTimeout(() => {
        if (PATCH.pend.size) pullState('빈 버전');
      }, 1500);
    return n;
  }
  /* 10-28 이그레스: 방에 들어올 때 — 이 브라우저에 저장해 둔 마지막 상태(방 하나만)가 있으면 그 뒤 신호만 받아 이어 붙인다. 못 하면 전체 */
  const STC = { k: id => 'om_st_' + id, at: 0, v: 0 };
  function stCacheGet(id) {
    try {
      const x = JSON.parse(localStorage.getItem(STC.k(id)) || 'null');
      return x && x.v > 0 && x.data && typeof x.data === 'object' ? x : null;
    } catch (e) {
      return null;
    }
  }
  function stCacheSave() {
    if (!ST.room || !ST.v || ST.v === STC.v || WQ.ops.length || WQ.run) return;
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith('om_st_') && k !== STC.k(ST.room)) localStorage.removeItem(k);
      }
      localStorage.setItem(STC.k(ST.room), JSON.stringify({ v: ST.v, data: ST.state }));
      STC.v = ST.v;
      STC.at = Date.now();
    } catch (e) {
      try {
        localStorage.removeItem(STC.k(ST.room));
      } catch (e2) {}
    }
  }
  /* 12-05 망령 「새로고침하려니 방에 들어가는 중 로딩이 엄청 길게」: 큰 방(1.2MB)은 서버가 바쁠 때 om_get_state 가 시간 초과(57014)로 끊기는데,
    그 오류가 그대로 던져져 「방에 들어가는 중…」에서 멈춰 있었다 — 몇 번 다시 읽고, 끝내 못 읽으면 까닭과 「다시 시도」를 보인다 */
  const LOAD_FAIL = {};
  const LOAD_TRIES = 4;
  async function loadStateRetry(id, app, name) {
    let last = null;
    for (let i = 1; i <= LOAD_TRIES; i++) {
      if (ST.room !== id) return LOAD_FAIL;
      try {
        return await loadState(id);
      } catch (e) {
        last = e;
        console.warn('[오레마스] 방 상태 읽기 실패', i, e);
        if (i < LOAD_TRIES) {
          app.innerHTML = `<div class="lobby muted">방에 들어가는 중… 서버가 바빠 다시 읽는 중 (${i + 1}/${LOAD_TRIES})</div>`;
          await new Promise(r => setTimeout(r, 1500 * i));
        }
      }
    }
    if (ST.room !== id) return LOAD_FAIL;
    app.innerHTML = `<div class="lobby">「${esc(name || id)}」 상태를 읽지 못했다: ${esc((last && last.message) || '')}<br><button class="btn pri" id="loadRetry">다시 시도</button> <a href="#">로비로</a></div>`;
    const b = $('#loadRetry', app);
    if (b) b.onclick = () => route();
    return LOAD_FAIL;
  }
  async function loadState(id) {
    const ca = stCacheGet(id);
    if (ca && DBS().patchesSince) {
      try {
        const L = await DBS().patchesSince(id, ca.v);
        if (L) {
          let s = ca.data,
            v = ca.v,
            ok = true;
          for (const p of L.slice().sort((a, b) => a.v - b.v)) {
            if (+p.v !== v + 1 || p.full || (!p.same && !(Array.isArray(p.path) && p.path.length))) {
              ok = false;
              break;
            }
            if (!p.same) s = putPath(s, p.path.map(String), p.value);
            v++;
          }
          if (ok) {
            console.info('[오레마스] 저장해 둔 상태에 이어받음', ca.v, '→', v);
            STC.v = 0;
            return { data: s, v };
          }
        }
      } catch (e) {
        console.warn('[오레마스] 이어받기 실패', e);
      }
    }
    return DBS().getState(id);
  }
  setInterval(() => {
    if (Date.now() - STC.at > 60000) stCacheSave();
  }, 20000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stCacheSave();
  });
  addEventListener('pagehide', stCacheSave);
  /* 10-28 이그레스: 전체(큰 방은 560KB)를 읽기 전에 놓친 신호만 이어받아 본다 — 휴대폰을 껐다 켤 때 · 빈 버전. 「전체」 신호일 때는 바로 전체 */
  async function catchUp(room) {
    if (!DBS().patchesSince) return false;
    const v0 = ST.v;
    let L;
    try {
      L = await DBS().patchesSince(room, v0);
    } catch (e) {
      console.warn('[오레마스] 이어받기 실패', e);
      return false;
    }
    if (ST.room !== room || !L) return false;
    for (const p of L) {
      const v = +p.v || 0;
      if (v <= ST.v) continue;
      if (p.full || (!p.same && !(Array.isArray(p.path) && p.path.length))) return false;
      PATCH.pend.set(v, p);
    }
    const n = drainPatch();
    if (n) stateChanged();
    if (PATCH.pend.size) return false;
    if (L.length) console.info('[오레마스] 놓친 신호 이어받음', ST.v - v0);
    return true;
  }
  function pullState(why, full) {
    if (PATCH.pull) return PATCH.pull;
    const room = ST.room;
    if (!room) return Promise.resolve(false);
    PATCH.pull = (async () => {
      try {
        if (!full && ST.v && (await catchUp(room))) return true;
        if (ST.room !== room) return false;
        const st = await DBS().getState(room);
        if (ST.room !== room || !st) return false;
        if ((st.v || 0) <= ST.v) {
          if (drainPatch()) stateChanged();
          return false;
        }
        ST.state = st.data || {};
        ST.v = st.v || 0;
        drainPatch();
        wqReapply();
        stateChanged();
        console.info('[오레마스] 상태 다시 읽음', why);
        return true;
      } catch (e) {
        console.warn('[오레마스] 상태 다시 읽기 실패', e);
        return false;
      } finally {
        PATCH.pull = null;
      }
    })();
    return PATCH.pull;
  }
  /* 버전만 가볍게 확인하고, 서버가 앞서 있으면 그때 전체를 읽는다 */
  async function checkState(why) {
    const room = ST.room;
    if (!room) return false;
    try {
      const r = await DBS().getStateV(room);
      if (ST.room !== room || !r) return false;
      return (r.v || 0) > ST.v ? await pullState(why) : false;
    } catch (e) {
      console.warn('[오레마스] 버전 확인 실패', e);
      return false;
    }
  }
  /* 신호를 놓쳤을 때의 안전망: 25초 넘게 신호가 없으면 30초마다 버전만 확인 */
  setInterval(() => {
    if (ST.room && document.visibilityState === 'visible' && Date.now() - PATCH.last > 25000) resync('점검');
  }, 30000); /* 10-25: 상태만이 아니라 놓친 로그(채팅)도 */

  /* 11-07 23:00 망령 「PL 권한인데도 왜 GM 귓속말이 보이지」: 귓속말을 볼 수 있는가 — GM 화면만 전부. 자리(「PL 로」 앉은 GM 포함)는 나에게 온 것 · 내가 보낸 것(저절로 생긴 비공개 줄은 빼고)만.
   「PL 로」 앉은 GM 은 서버가 GM 몫으로 전부 돌려주므로 여기서 거른다 */
  /* 11-08 20:24 망령 「GM 이어도 배틀 탭 PL 권한(GM 불간섭, rp.gmHands=false)일 땐 이거 안 보여야지」: 그동안 GM 화면은 플레이어 자리로 간 비공개 줄(priv · gmPriv — 등장 때 켠 상시류 · 숨은 소지품 · 특성)을 숨긴다. GM 몫(to:'gm')과 사람끼리 귓속말은 그대로.
   raw = 받아 둘 때(pollWhispers) — 불간섭을 끄면 다시 보이게 로그에는 넣어 둔다 */
  /* 11-14 망령 「GM 이어도 닉이 다르면 다른 사람」: PL 권한은 GM 마다(rp.gmFair[계정 키]) · GM 몫 비공개 줄도 불러온 GM(gmAcct = 트레이너 byAcct)이 따로 있으면 그 GM 의 것 —
   PL 권한인 GM 은 다른 GM 이 불러온 파티의 비공개 줄도 안 본다. 예전 줄(gmAcct 없음)은 지금 배틀의 그 포켓몬 트레이너 byAcct 로 판단 */
  function gmKey() {
    return acctKey() || 'gm';
  }
  function gmFairOn() {
    const rp = (ST.state || {}).rp || {};
    return ST.role === 'gm' && (rp.gmHands === false || !!(rp.gmFair || {})[gmKey()]);
  }
  function lineAcct(d) {
    if (d.gmAcct != null) return d.gmAcct;
    try {
      const B0 = (ST.state || {}).battle || {};
      const m = d.mid && (B0.mons || {})[d.mid];
      const t = m && (B0.trainers || {})[m.tid];
      return (t && t.by === 'gm' && t.byAcct) || '';
    } catch (e) {
      return '';
    }
  }
  function otherGm(d) {
    if (d.to !== 'gm') return false;
    const a = lineAcct(d);
    return !!a && a !== gmKey();
  }
  /* 11-14 18:04 망령 「배틀 중 PL 권한은 GM 으로 접속해도 PL 처럼 PVP 하려고 있는 버튼」 · B 「PL 권한은 GM 눈을 가린다」: PL 권한인 GM 은 자기가 불러온 파티(gmAcct = 내 키)의 비공개 줄만 본다 — 플레이어 자리 몫 · 다른 GM 몫 · 주인을 모르는 GM 몫은 숨긴다 */
  function gmFairHide(d) {
    if (!gmFairOn() || !(d.priv || d.gmPriv) || !d.to) return false;
    if (d.to !== 'gm') return true;
    return lineAcct(d) !== gmKey();
  }
  function wVis(d, raw) {
    d = d || {};
    if (ST.role === 'gm') return raw || !gmFairHide(d);
    const me = ST.seat || '';
    if (me && d.to === me) return true;
    if (d.priv || d.gmPriv) return false;
    if (me && d.from === me) return true;
    return !ST.asPlGm;
  }
  /* 12-02 망령 「줄일 방도가 어떻게 없나」(전송량): 귓속말은 4초마다 묻던 것(하루 18,000건)을 「보낸 쪽이 쏘는 신호(ev · t:'wh')가 오면 읽기」로 —
    신호를 놓쳤을 때(옛 판 화면이 보낸 것 · 끊긴 사이)를 위해 45초마다 한 번은 그대로 묻는다 */
  const WHISPER_POLL_MS = 45000;
  async function pollWhispers() {
    try {
      const ws = await DBS().whispers(ST.room, ST.secret, ST.lastWhisper);
      if (!ws || !ws.length) return;
      ws.forEach(w => {
        ST.lastWhisper = Math.max(ST.lastWhisper, w.id);
        if (!wVis(w.data, 1)) return;
        /* 11-07 숨은 소지품 · 특성 줄: 보낸 쪽(상대)에겐 안 보인다 */ if (!ST.log.find(x => x.id === w.id)) ST.log.push(w);
      });
      ST.log.sort((a, b) => a.id - b.id);
      renderLog(true);
    } catch (e) {}
  }

  /* ── 조각 03_view.js — 보기 설정(글씨 · 폰트) · 화면 손질 ── */
  /* ---------- 보기 설정: 글씨 크기·채팅/대사 글씨·폰트 (브라우저마다) ---------- */
  const UI_FONTS = [
    ['pretendard', 'Pretendard (기본)'],
    ['plex', 'IBM Plex Sans KR'],
    ['noto', 'Noto Sans KR'],
    ['nanum', '나눔고딕'],
    ['gothica1', 'Gothic A1'],
    ['gowun', '고운돋움'],
    ['myeongjo', '나눔명조'],
    ['notoserif', 'Noto Serif KR (명조)'],
    ['system', '시스템 기본']
  ];
  const UI_HEADS = [
    ['pt', 'Pretendard 굵게 (기본)'],
    ['bhs', 'Black Han Sans'],
    ['dohyeon', 'Do Hyeon'],
    ['jua', '주아'],
    ['gugi', '구기'],
    ['same', '본문과 같게']
  ];
  const UI_FONT_CSS = {
    plex: "'IBM Plex Sans KR','Noto Sans KR',system-ui,sans-serif",
    noto: "'Noto Sans KR',system-ui,sans-serif",
    nanum: "'Nanum Gothic','나눔고딕',system-ui,sans-serif",
    gothica1: "'Gothic A1',system-ui,sans-serif",
    gowun: "'Gowun Dodum',system-ui,sans-serif",
    pretendard: "Pretendard,'Pretendard Variable',system-ui,sans-serif",
    myeongjo: "'Nanum Myeongjo','나눔명조',serif",
    notoserif: "'Noto Serif KR','Nanum Myeongjo',serif",
    system: "system-ui,'Malgun Gothic','Apple SD Gothic Neo',sans-serif"
  };
  /* 12-23 망령 「웹툴도 폰트가 영 안어울려」: 한 화면에 한글 글꼴이 다섯이던 것을 Pretendard 한 가족 + 굵기로.
   * 제목 = 'OM Head'(Pretendard Black) · 단추 이름표 = 'OM Lab'(Pretendard Bold) — css/omfont.css. 옛 글꼴은 설정에서 고를 수 있다 */
  const UI_HEAD_CSS = { pt: "'OM Head'", bhs: "'Black Han Sans','Do Hyeon'", dohyeon: "'Do Hyeon'", jua: "'Jua'", gugi: "'Gugi'" };
  const UI_LAB_CSS = { pt: "'OM Lab',var(--font)", same: 'var(--font)' };
  const UI_LAB_OLD = "'Do Hyeon',var(--font)";
  const UI_GFONT = {
    noto: 'Noto+Sans+KR:wght@400;500;700',
    nanum: 'Nanum+Gothic:wght@400;700',
    gothica1: 'Gothic+A1:wght@400;500;700',
    gowun: 'Gowun+Dodum',
    myeongjo: 'Nanum+Myeongjo:wght@400;700',
    notoserif: 'Noto+Serif+KR:wght@400;500;600;900',
    jua: 'Jua',
    gugi: 'Gugi'
  };
  const UI_DEF = { scale: 100, chat: 13, dlg: 22, av: 40, font: 'pretendard', head: 'pt' };
  const UI_FONT_VER = 2;
  /* 저장해 둔 보기 설정. 글꼴 기본값이 바뀌기 전(fv 없음)에 저장된 옛 기본값(plex · bhs)은 고른 것이 아니라 그때의 기본값이므로 새 기본값을 따르게 한다 */
  function uiStored() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem('om_ui') || '{}');
    } catch (e) {
      return {};
    }
    if (!saved.fv) {
      if (saved.font === 'plex') delete saved.font;
      if (saved.head === 'bhs') delete saved.head;
    }
    saved.fv = UI_FONT_VER;
    return saved;
  }
  const UI = Object.assign({}, UI_DEF, uiStored());
  function loadFont(key) {
    const g = UI_GFONT[key];
    if (!g) return;
    const id = 'gf_' + key;
    if (document.getElementById(id)) return;
    const l = document.createElement('link');
    l.id = id;
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + g + '&display=swap';
    document.head.appendChild(l);
  }
  /* 글꼴 열쇠 → CSS font-family (필요하면 웹 글꼴을 불러온다). 대사 상자 글꼴(rp.bubble.st.font) 등 */
  function fontCss(k) {
    if (!k) return '';
    if (UI_FONT_CSS[k]) {
      loadFont(k);
      return UI_FONT_CSS[k];
    }
    if (UI_HEAD_CSS[k]) {
      loadFont(k);
      return UI_HEAD_CSS[k] + ',var(--font)';
    }
    return '';
  }
  function applyUi() {
    const r = document.documentElement.style;
    loadFont(UI.font);
    loadFont(UI.head);
    r.setProperty('--font', UI_FONT_CSS[UI.font] || UI_FONT_CSS[UI_DEF.font]);
    const h = UI.head === 'same' ? 'var(--font)' : (UI_HEAD_CSS[UI.head] || UI_HEAD_CSS[UI_DEF.head]) + ',var(--font)';
    r.setProperty('--head', h);
    r.setProperty('--lab', UI_LAB_CSS[UI.head] || UI_LAB_OLD);
    r.setProperty('--chatfs', UI.chat + 'px');
    r.setProperty('--chatav', (UI.av || 40) + 'px');
    r.setProperty('--dlgfs', UI.dlg + 'px');
    document.body.style.zoom = window.matchMedia('(max-width:760px)').matches ? 1 : UI.scale / 100;
  }
  applyUi();
  /* ---------- 모바일 (폭 760px 이하): 무대/채팅을 아래 바로 오가고, 위쪽 버튼들은 ☰ 메뉴에 모은다 ---------- */
  const MOB = { mode: 'scene', unread: 0, prev: 'scene', sTop: 0 };
  const isMobile = () => window.matchMedia('(max-width:760px)').matches;
  function mobMode(m) {
    const sc = $('#scene');
    if (MOB.mode === 'scene' && m !== 'scene' && sc) MOB.sTop = sc.scrollTop;
    if (m === 'chat' && MOB.mode !== 'chat') MOB.prev = MOB.mode;
    const back = m === 'scene' && MOB.mode !== 'scene';
    MOB.mode = m;
    if (back && sc)
      requestAnimationFrame(() => {
        sc.scrollTop = MOB.sTop;
      });
    document.body.classList.toggle('m-chat', m === 'chat');
    if (m === 'chat' && BCH.open) bchOpen(false);
    document.querySelectorAll('#mbar [data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    if (m === 'chat') {
      MOB.unread = 0;
      mobBadge();
      const l = $('#log');
      if (l) l.scrollTop = l.scrollHeight;
    }
  }
  function mobBadge() {
    const e = $('#mUnread');
    if (!e) return;
    e.textContent = MOB.unread > 99 ? '99+' : MOB.unread;
    e.style.display = MOB.unread ? '' : 'none';
  }
  function mobNote(r) {
    if (!isMobile() || MOB.mode === 'chat' || BCH.open) return;
    const d = (r && r.data) || {};
    if (r.kind === 'chat' && (d.sms || (!d.t && !d.img))) return;
    if (isMineLog(r)) return;
    MOB.unread++;
    mobBadge();
    bchTick();
  }
  /* 10-25 망령: 휴대폰 배틀 화면 「채팅」 세로 탭 — RP 잡담 서랍처럼, 채팅 탭으로 넘어가지 않고 배틀을 보면서 옆 채팅창 전체(탭 · 입력 그대로)를 오른쪽 서랍으로 연다. 안 읽은 수는 아래 바 채팅 배지와 같이 센다 */
  const BCH = { open: false };
  function bchOpen(on) {
    BCH.open = !!on;
    document.body.classList.toggle('bchat', BCH.open);
    if (BCH.open) {
      MOB.unread = 0;
      mobBadge();
      const l = $('#log');
      if (l)
        requestAnimationFrame(() => {
          l.scrollTop = l.scrollHeight;
        });
    }
    bchTick();
  }
  function bchTick() {
    const show = !!(ST.room && isMobile() && (VIEW === 'battle' || VIEW === 'rp') && MOB.mode !== 'chat');
    /* 11-04 01:35 망령 「RP 챗 쪽 채팅도 배틀처럼」: RP 무대에서도 잡담 서랍 대신 옆 채팅창 전체(세션 · 잡담 탭 · 도구 · 화자) 서랍 */ let t =
      $('#bchtab');
    if (!show) {
      if (t) t.remove();
      if (BCH.open) {
        BCH.open = false;
        document.body.classList.remove('bchat');
      }
      return;
    }
    if (!t) {
      t = document.createElement('button');
      t.id = 'bchtab';
      t.className = 'ooctab bchtab';
      t.title = '채팅 서랍';
      t.onclick = () => bchOpen(!BCH.open);
      document.body.appendChild(t);
    }
    const n = MOB.unread;
    const h = `<span>${BCH.open ? '닫기' : '채팅'}</span>${!BCH.open && n ? `<em>${n > 9 ? '9+' : n}</em>` : ''}`;
    if (t._h !== h) {
      t.innerHTML = h;
      t._h = h;
    }
    t.classList.toggle('on', BCH.open);
    t.classList.toggle('new', !BCH.open && !!n);
  }
  addEventListener('resize', () => {
    try {
      bchTick();
    } catch (e) {}
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && BCH.open) bchOpen(false);
  });
  function openMobMenu() {
    const items = [
      ['undoMore', '↶ 조작 기록 · 다시 하기'],
      ['skillBtn', '스킬 체크'],
      ['dexBtn', dexName(1, ST.seat)],
      ['ntBtn', '📓 세션 노트'],
      ['dbBtn', 'DB'],
      ['rmBtn', '레디메이드'],
      ['seatBtn', '자리'],
      ['roomSet', '⚙ 설정'],
      ['saveLog', '로그 저장'],
      ['presence', '내 이름'],
      ['asPlBtn', 'PL 로 보기 (권한만)'],
      ['asGmBtn', 'GM 으로 돌아가기'],
      ['toLobby', '← 로비로']
    ].filter(([id]) => $('#' + id) && !sysBtnOff(id));
    const m = openModal(
      `<div class="mhead"><h2>메뉴</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="mmenu">${items.map(([id, l]) => `<button class="btn" data-mm="${id}">${esc(l)}</button>`).join('')}</div><div class="small dim" style="margin-top:10px">접속 중: ${esc(($('#presence') || {}).textContent || '')}</div>`
    );
    m.querySelectorAll('[data-mm]').forEach(
      b =>
        (b.onclick = () => {
          closeModal();
          const t = $('#' + b.dataset.mm);
          if (t) t.click();
        })
    );
  }
  function openPhone() {
    return ensure('phone')
      .then(P => P.open('home'))
      .catch(e => console.warn('[오레마스] 휴대폰 열기', e));
  }
  function bindMobile() {
    const bar = $('#mbar');
    if (!bar) return;
    bar.querySelectorAll('[data-m]').forEach(
      b =>
        (b.onclick = () => {
          const k = b.dataset.m;
          if (k === 'menu') return openMobMenu();
          if (k === 'phone') {
            return openPhone();
          }
          if (k === 'top') {
            const el = MOB.mode === 'chat' ? $('#log') : $('#scene');
            if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          if (k === 'chat' && MOB.mode === 'chat') return mobMode(MOB.prev || 'scene');
          mobMode(k);
        })
    );
    mobMode(MOB.mode);
  }
  function renderRoom() {
    const app = $('#app');
    const r = ST.roomRow;
    app.innerHTML = `<div class="room">
  <div class="top">
   <a href="${ACCT.tok() ? '#' : '#lobby'}" class="btn sm ghost tolobby" id="toLobby" title="로비로 — 내 방 목록">← 로비</a><span class="name">${esc(r.name || r.id)}</span>
   ${ST.role === 'gm' ? '<span class="badge gm">GM</span>' : ST.role === 'seat' ? `<span class="badge seat">${esc(ST.name)}</span>` : '<span class="badge">관전</span>'}
   <span class="tabs" id="sceneTabs"></span>
   <span class="sp"></span><span id="bdlTop" class="bdl"></span><span id="typingTop" class="typingtop"></span><span id="presence" class="presence" title="지금 접속 중인 사람 · 누르면 전체 목록 (내 이름 바꾸기도 여기서)"></span><span id="conn" class="small muted">○ 연결 중</span>
   ${ST.role ? undoBtnsHtml() : ''}${ST.role ? `<button class="btn sm ${window.OM_SKILL_UI && window.OM_SKILL_UI.pending() ? 'pri' : ''}" id="skillBtn">스킬 체크${window.OM_SKILL_UI && window.OM_SKILL_UI.pending() ? ' !' : ''}</button>${ST.role === 'seat' ? `<button class="btn sm" id="dexBtn" title="${esc(dexName(0, ST.seat))} · 해석 관리">${esc(dexName(1, ST.seat))}</button>` : ''}` : ''}<button class="btn sm" id="ntBtn" title="세션 노트">📓 노트</button><button class="btn sm" id="dbBtn">DB</button><button class="btn sm" id="rmBtn" title="레디메이드 (자동화 효과 사전)">레디메이드</button><button class="btn sm" id="seatBtn" title="${ST.role === 'gm' ? '자리 관리 — 자리 비우기 · 옮기기 (플레이어 · GM 링크는 ⚙ 설정 → 방 설정 → 방 칸)' : ST.asPlGm ? 'PL 로 볼 자리 고르기' : '자리 고르기'}">자리</button>
   ${
     ST.role === 'gm'
       ? `<button class="btn sm ghost" id="asPlBtn" title="다시 들어가지 않고 권한만 PL 로 — 고른 트레이너 눈으로 본다 (GM 비밀값은 그대로). 고른 자리는 이 브라우저에 기억돼 다음에도 그 자리로 들어온다 · 「GM 으로」를 누르면 잊는다">PL 로</button>`
       : ST.asPlGm
         ? `<button class="btn sm pri" id="asGmBtn" title="권한만 GM 으로 되돌린다">GM 으로</button>`
         : (() => {
             const sg = (LS.get('om_rooms', []).find(x => x.id === ST.room) || {}).gm;
             return ST.canGm
               ? `<a class="btn sm pri" id="asGmBtn" href="${esc(roomLink(ST.room))}" title="내 계정은 이 방의 GM 이다 — GM 으로 다시 들어간다">GM 으로</a>`
               : sg
                 ? `<a class="btn sm pri" id="asGmBtn" href="${esc(gmLink(ST.room, sg))}" title="이 기기에 GM 링크가 있다 — GM 으로 다시 들어간다">GM 으로</a>`
                 : '';
           })()
   }${ST.role === 'gm' ? '<button class="btn sm" id="roomSet">⚙ 설정</button>' : '<button class="btn sm ghost" id="roomSet" title="내 설정 — 소리·알림·글자·이미지·단축키">⚙ 설정</button>'}
  </div>
  <div class="body"><div class="scene" id="scene"></div><div class="resizer" id="resizer" title="끌어서 채팅 창 너비 조절"></div>
   <div class="side" id="side"><div class="phone"><div class="pbar"><span>●●●</span><span class="ptime" id="pclock"></span></div><div class="ptitle"><span class="plogs">${ST.role === 'gm' ? '<button class="btn xs ghost plog" id="clearLog" title="로그 비우기">🧹<span class="plt"> 비우기</span></button>' : ''}<button class="btn xs ghost plog ${LOGPIN ? 'on' : ''}" id="pinLog" title="채팅 고정 — 켜 두면 새 글이 올라와도 맨 아래로 내려가지 않는다 (지난 글 읽을 때)">📌<span class="plt"> 고정</span></button><button class="btn xs ghost plog" id="saveLog" title="채팅 로그를 파일로 저장">💾<span class="plt"> 로그</span></button><button class="btn xs ghost plog ${alarm().sms ? '' : 'off'}" id="quickAlarm" title="알림 설정 — 채팅 · 문자(휴대폰) 알림 켜고 끄기 · 알림음">${alarm().sms ? '🔔' : '🔕'}<span class="plt"> 알림</span></button><button class="btn xs ghost plog" id="quickPhone" title="휴대폰 — 빨간 숫자는 안 읽은 문자">📱<span class="plt"> 휴대폰</span></button><button class="btn xs ghost plog" id="quickStand" title="스탠딩 설정 — 무대 스탠딩 · 컷인 크기 · 대사 연출">🧍<span class="plt"> 스탠딩</span></button><button class="btn xs ghost plog" id="chatPrefs" title="채팅 설정 — 글자 크기 · 내 글자색 · 닉네임 색">⚙<span class="plt"> 채팅 설정</span></button></span><span class="pname">${esc(r.name || r.id)}<small>${ST.role === 'gm' ? 'GM' : ST.role === 'seat' ? esc(ST.name) : '관전'} · 오레마스</small></span></div><div class="ctabs" id="ctabs"><button type="button" data-ch="s">세션</button><button type="button" data-ch="o">잡담<i class="cdot"></i></button></div><div class="log" id="log"></div>
    <div class="inbox">${ST.role ? '<button type="button" class="spkpbtn" id="chatAs" title="누구로 말할지 (세션 탭) — 배틀 화면에서 말하면 그 사람 진영 쪽에 말풍선이 뜬다"></button><button type="button" class="turnspk" id="chatTurn" hidden></button>' : ''}<input type="text" id="chatIn" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="${ST.role ? '메시지 · /r 1d100 · /w 이름 메시지' : '자리에 앉으면 말할 수 있다'}" ${ST.role ? '' : 'disabled'}><button class="btn" id="chatSend" ${ST.role ? '' : 'disabled'}>➤</button></div></div></div>
  </div>
  <div class="mbar" id="mbar"><button data-m="scene" class="on"><i>🎭</i><span>무대</span></button><button data-m="chat"><i>💬</i><span>채팅</span><em id="mUnread" class="mbadge" style="display:none"></em></button><button data-m="phone"><i>📱</i><span>휴대폰</span></button><button data-m="top" title="맨 위로"><i>▲</i><span>맨 위</span></button><button data-m="menu"><i>☰</i><span>메뉴</span></button></div></div>`;
    /* 11-07 23:18 망령 「플레이어 링크 빼고 그 자리에 자리 칸 — 길어서 한 줄 밀린다」: 플레이어 링크는 자리 창(GM) · 방 설정의 자리 칸으로 */
    bindMobile();
    const pn = $('#pinLog');
    if (pn)
      pn.onclick = () => {
        LOGPIN = !LOGPIN;
        try {
          localStorage.setItem('om_logpin', LOGPIN ? '1' : '0');
        } catch (e) {}
        pn.classList.toggle('on', LOGPIN);
        pn.classList.remove('new');
        if (!LOGPIN) {
          const lg = $('#log');
          if (lg) lg.scrollTop = lg.scrollHeight;
        }
        toast(LOGPIN ? '채팅 고정 — 새 글이 와도 그 자리에 머문다' : '고정 풀림 — 새 글을 따라 내려간다');
      };
    const sl = $('#saveLog');
    if (sl) sl.onclick = openSaveLog;
    const cpf = $('#chatPrefs');
    if (cpf) cpf.onclick = openChatPrefs;
    bindQuickPrefs();
    const cl = $('#clearLog');
    if (cl) cl.onclick = openClearLog;
    const pr = $('#presence');
    if (pr)
      pr.onclick = () => {
        openWho();
      };
    bindUndoBtns();
    const sk = $('#skillBtn');
    if (sk) sk.onclick = () => window.OM_SKILL_UI.open();
    const dxb = $('#dexBtn');
    if (dxb) dxb.onclick = () => window.OM_DEX_UI.openMgr(ST.seat);
    const dk = $('#deckBtn');
    if (dk) dk.onclick = () => window.OM_DECK_UI.open();
    $('#dbBtn').onclick = () => window.OM_DB_UI.open({ kind: 'trait' });
    {
      const nb = $('#ntBtn');
      if (nb) {
        nb.onclick = () => window.OM_NOTES && window.OM_NOTES.menu();
        if (window.OM_NOTES) window.OM_NOTES.topBtn();
      }
    }
    if ($('#rmBtn')) $('#rmBtn').onclick = () => window.OM_FX_UI.openRm('');
    const clock = () => {
      const el = $('#pclock');
      if (el) {
        const d = new Date();
        el.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      }
    };
    clock();
    clearInterval(ST.clockT);
    ST.clockT = setInterval(clock, 15000);
    if ($('#seatBtn')) $('#seatBtn').onclick = ST.role === 'gm' ? openSeatPicker : ST.asPlGm ? asPlPick : openSeatPicker;
    if (ST.role === 'gm') {
      if ($('#copyGm')) $('#copyGm').onclick = () => copy(gmLink(ST.room, ST.secret), 'GM 링크를 복사했다 (아무에게도 주지 말 것)');
      $('#roomSet').onclick = () => openRoomSettings();
    } else {
      $('#roomSet').onclick = () => openRoomSettings();
    }
    if ($('#asPlBtn')) $('#asPlBtn').onclick = asPlPick;
    if (ST.asPlGm && $('#asGmBtn')) $('#asGmBtn').onclick = asGmBack;
    $('#chatSend').onclick = sendChat;
    bindChatAs();
    $('#ctabs')
      .querySelectorAll('[data-ch]')
      .forEach(b => (b.onclick = () => setChan(b.dataset.ch)));
    setChan(CHAN.cur, true);
    $('#chatIn').onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) sendChat();
    };
    if (window.OM_RP_UI && window.OM_RP_UI.acBind)
      window.OM_RP_UI.acBind($('#chatIn'), () => {
        if (CHAN.cur === 'o' || !ST.role || (window.OM_TALK && window.OM_TALK.cur())) return false;
        const kk = ST.role === 'gm' ? ST.chatAs || 'gm' : ST.chatAs && ST.chatAs.startsWith('pm:') ? ST.chatAs : ST.seat;
        return window.OM_RP_UI.acCharOf(kk) || null;
      });
    /* 11-09 @표정 · !감정 자동완성 (세션 탭만) */ $('#chatIn').oninput = () => {
      if (window.OM_TALK && window.OM_TALK.cur()) return;
      if (window.OM_RP_UI && window.OM_RP_UI.typingPing) window.OM_RP_UI.typingPing(CHAN.cur === 'o');
    };
    /* 채팅 창 너비: 끌어서 조절, 브라우저에 기억 */
    try {
      const w = +localStorage.getItem('om_sidew');
      if (w >= 260) $('#side').style.width = w + 'px';
    } catch (e) {}
    $('#resizer').onpointerdown = e => {
      const side = $('#side');
      const sx = e.clientX,
        sw = side.getBoundingClientRect().width;
      e.preventDefault();
      document.body.classList.add('resizing');
      const mv = ev => {
        const w = Math.max(260, Math.min(window.innerWidth * 0.7, sw + (sx - ev.clientX)));
        side.style.width = w + 'px';
      };
      const up = () => {
        document.removeEventListener('pointermove', mv);
        document.removeEventListener('pointerup', up);
        document.body.classList.remove('resizing');
        try {
          localStorage.setItem('om_sidew', Math.round(side.getBoundingClientRect().width));
        } catch (e) {}
      };
      document.addEventListener('pointermove', mv);
      document.addEventListener('pointerup', up);
    };
    renderScene();
    /* 방에 막 들어왔을 때: 세션 탭 · 로그 맨 아래 (그림이 늦게 불려 와 길어져도 따라 내려간다) */
    if (ST._toBottom) {
      ST._toBottom = false;
      renderLog('force');
      const lg = $('#log');
      if (lg && !LOGPIN)
        [150, 600, 1500, 3000].forEach(t =>
          setTimeout(() => {
            if (lg.isConnected) lg.scrollTop = lg.scrollHeight;
          }, t)
        );
    } else renderLog(false);
  }
  function copy(t, msg) {
    navigator.clipboard.writeText(t).then(
      () => toast(msg),
      () => prompt('복사해서 쓰기', t)
    );
  }

  /* ── 조각 04_state.js — 상태 쓰기 · 실시간 받기 ── */
  /* ---------- 상태 쓰기 ---------- */
  /* 11-04 망령 (관사 보스방): 「저장 실패: canceling statement due to statement timeout」 한 번에 피격 적용이 날아갔다 — 잠깐 막힌 쓰기(시간 초과 · 연결)는 두 번까지 다시 쓴다 */
  const TRANSIENT = /timeout|statement|fetch|network|load failed|50[234]|gateway|ECONN|socket/i;
  async function retryT(fn) {
    let last;
    for (let i = 0; i < 3; i++) {
      try {
        return await fn();
      } catch (e) {
        last = e;
        if (!TRANSIENT.test(String((e && e.message) || e)) || i === 2) throw e;
        await new Promise(r => setTimeout(r, 500 * (i + 1)));
      }
    }
    throw last;
  }
  async function setRaw(path, value) {
    /* 2026-11-03: GM 이 중간 칸을 {} 로 먼저 쓰던 선행 쓰기를 뺐다 — 서버 om_jset 이 중간 칸을 만들어 주고, 좌석이 막 만든 칸(지시 · 준비)을 GM 화면의 옛 사본 기준 {} 로 덮을 수 있었다.
     좌석 · GM 모두 경로 그대로 쓴다. (2026-10-20: 예전엔 부모까지 올라가 통째로 썼는데, 서버에 이미 있던 칸을 덮을 수 있고 권한 검사의 NULL 구멍에 기대고 있어서 뺐다) */
    const v = await retryT(() => DBS().setState(ST.room, ST.secret, path, value));
    applyLocal(path, value);
    /* 10-23 이그레스: 버전은 여기서 올리지 않는다 — 그 사이 남이 쓴 칸의 신호를 버리지 않게. 내 쓰기도 'st' 신호(또는 패치 전 서버의 onState)로 돌아와 버전이 오른다 */
    return v;
  }
  /* 낙관적 반영: 실시간이 오기 전에 화면부터 */
  function applyLocal(path, value) {
    if (path && path.length) {
      let o = ST.state;
      for (let i = 0; i < path.length - 1; i++) {
        if (typeof o[path[i]] !== 'object' || o[path[i]] == null) o[path[i]] = {};
        o = o[path[i]];
      }
      if (value === null || value === undefined) delete o[path[path.length - 1]];
      else o[path[path.length - 1]] = value;
    } else ST.state = value || {};
  }
  /* 11-06 감우 「배틀 딜레이 ①」: 줄줄이 저장 묶기.
   예전엔 set 하나가 서버를 한 번 오간 뒤에야 다음 set 이 나갔다 — 등장 · 공개 · 턴 넘김처럼 await set 이 5~7개 이어지는 흐름은 왕복(한 번 0.3~1초)이 그 수만큼 쌓였다.
   이제 set · setMany 는 화면(ST.state)에 먼저 반영하고 쓰기를 줄에 세운 뒤 바로 돌아온다. 같은 순간(다음 타이머 전)까지 쌓인 쓰기는 om_jset_many 한 번으로 보낸다.
   · 보내는 건 한 번에 한 묶음씩, 들어온 순서대로 (앞 묶음이 서버에 닿은 뒤 다음 묶음).
   · 묶음이 막히면(권한 등 일시 오류가 아닌 것) 칸마다 다시 써서 되는 칸은 쓴다 — 예전 칸마다 쓰기와 같은 결과. 하나라도 실패하면 알리고 서버 상태를 다시 읽는다.
   · 아직 안 보낸 쓰기는 서버 상태를 다시 읽거나 신호가 와도 화면에 다시 얹는다 (곧 서버에도 그렇게 써지므로).
   · 서버에 닿은 것까지 기다려야 하면 await flush() 또는 setNow */
  const WQ = { ops: [], wait: [], t: 0, run: null, room: null, sec: null };
  function wqUnder(p, q) {
    if (p.length < q.length) return false;
    for (let i = 0; i < q.length; i++) if (String(p[i]) !== String(q[i])) return false;
    return true;
  } /* p 가 q 와 같거나 q 아래 */
  /* 뒤에 같은 칸이나 그 위 칸을 통째로 쓰는 쓰기가 있으면 앞의 것은 보낼 필요가 없다 */
  function wqSqueeze(ops) {
    const out = [];
    for (let i = 0; i < ops.length; i++) {
      const p = ops[i][0];
      let dead = false;
      for (let j = i + 1; j < ops.length; j++)
        if (wqUnder(p, ops[j][0])) {
          dead = true;
          break;
        }
      if (!dead) out.push(ops[i]);
    }
    return out;
  }
  /* 12-05 망령 「만들어」 (하시히메 『영혼의 장작』 「필드 위의 포켓몬이 「빈사」가 된 턴」): 포켓몬의 HP 를 0 으로 만드는 쓰기에 battle.koTurn = 그 턴을 덧붙인다.
     쓰러지는 길(공격 · 턴 종료 · 미룬 대미지 · 손 고침 …)이 여럿이라 쓰기 줄 한곳에서 본다 — 효과 엔진이 b.koTurn === b.turn 으로 읽는다 */
  function koCurs(p, v) {
    const at = (mons, out) => Object.keys(mons || {}).forEach(mid => out.push([mid, (((mons || {})[mid] || {}).hp || {}).cur]));
    const out = [];
    if (p[0] !== 'battle' || p.length > 5) return out;
    if (p.length === 1) at((v || {}).mons, out);
    else if (p[1] !== 'mons') return out;
    else if (p.length === 2) at(v, out);
    else if (p.length === 3) at({ [p[2]]: v }, out);
    else if (p[3] === 'hp') out.push([p[2], p.length === 4 ? (v || {}).cur : p[4] === 'cur' ? v : undefined]);
    return out;
  }
  function koStamp(ops) {
    const b = (ST.state && ST.state.battle) || {};
    const turn = +b.turn || 0;
    if (!turn || +b.koTurn === turn) return [];
    const hit = ops.some(([p, v]) =>
      koCurs(p.map(String), v).some(([mid, cur]) => cur != null && +cur <= 0 && +((((b.mons || {})[mid] || {}).hp || {}).cur || 0) > 0)
    );
    return hit ? [[['battle', 'koTurn'], turn]] : [];
  }
  function wqPush(ops) {
    ops = ops.concat(koStamp(ops));
    if (WQ.room !== ST.room) {
      WQ.ops = [];
      WQ.wait.splice(0).forEach(f => f(false));
      WQ.room = ST.room;
      WQ.sec = ST.secret;
    }
    WQ.sec = ST.secret;
    for (const [p, v] of ops) {
      undoRecord(p.map(String), v);
      applyLocal(p, v);
      WQ.ops.push([p.map(String), v === undefined ? null : v]);
    }
    const pr = new Promise(res => WQ.wait.push(res));
    wqKick();
    return pr;
  }
  function wqKick() {
    if (WQ.t || WQ.run || !WQ.ops.length) return;
    WQ.t = setTimeout(wqFlush, 0);
  }
  /* 아직 안 보낸 쓰기를 화면 상태에 다시 얹는다 (서버 상태를 통째로 다시 읽었거나 신호가 덮었을 때) */
  function wqReapply() {
    for (const [p, v] of WQ.ops) applyLocal(p, v);
  }
  async function wqSend(ops, room, sec) {
    if (ops.length === 1) {
      await retryT(() => DBS().setState(room, sec, ops[0][0], ops[0][1]));
      return '';
    }
    let r = null,
      err = null;
    if (DBS().setStateMany) {
      try {
        r = await retryT(() =>
          DBS().setStateMany(
            room,
            sec,
            ops.map(([p, v]) => ({ path: p, value: v }))
          )
        );
      } catch (e) {
        err = e;
      }
    }
    if (!err && r !== null) return '';
    let msg = '';
    for (const [p, v] of ops) {
      try {
        await retryT(() => DBS().setState(room, sec, p, v));
      } catch (e) {
        if (!msg) msg = e.message || String(e);
      }
    } /* 함수가 없는 DB · 묶음이 막혔을 때: 칸마다 */
    if (msg) throw new Error(msg);
    return '';
  }
  async function wqFlush() {
    WQ.t = 0;
    if (WQ.run || !WQ.ops.length) return;
    const room = WQ.room,
      sec = WQ.sec;
    const ops = wqSqueeze(WQ.ops),
      wait = WQ.wait;
    WQ.ops = [];
    WQ.wait = [];
    renderScene();
    let ok = true,
      msg = '';
    WQ.run = wqSend(ops, room, sec).catch(e => {
      ok = false;
      msg = e.message || String(e);
    });
    try {
      await WQ.run;
    } finally {
      WQ.run = null;
    }
    if (!ok && ST.room === room) {
      toast('저장 실패: ' + msg);
      pullState('저장 실패', true);
    }
    wait.forEach(f => f(ok));
    wqKick();
  }
  /* 줄에 선 쓰기가 모두 서버에 닿을 때까지 (실패가 있었으면 false) */
  async function flush() {
    let ok = true;
    for (let i = 0; i < 50 && (WQ.ops.length || WQ.run || WQ.t); i++) {
      if (WQ.ops.length) {
        const pr = new Promise(res => WQ.wait.push(res));
        if (!WQ.run) {
          clearTimeout(WQ.t);
          WQ.t = 0;
          wqFlush();
        }
        if (!(await pr)) ok = false;
      } else if (WQ.run) await WQ.run;
      else {
        clearTimeout(WQ.t);
        WQ.t = 0;
      }
    }
    return ok;
  }
  function set(path, value) {
    if (!Array.isArray(path) || !path.length) {
      return (async () => {
        await flush();
        try {
          await setRaw(path, value);
          renderScene();
          return true;
        } catch (e) {
          toast('저장 실패: ' + e.message);
          return false;
        }
      })();
    } /* 전체 쓰기(드묾)는 예전처럼 바로 */
    wqPush([[path, value]]);
    return Promise.resolve(true);
  }
  function setNow(path, value) {
    wqPush([[path, value]]);
    return flush();
  }
  /* 바뀐 칸만 쓴다 (점검 2-4 · 3-18) — 읽어서 고친 사본을 통째로 쓰면, 그 사이 남이 바꾼 칸이 지워진다.
   before = 사본을 뜰 때의 모습, after = 고친 사본. depth 단계까지 내려가 바뀐 칸만 쓰고, 그 아래(배열 포함)는 통째로 */
  const sameJ = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  function diffOps(path, before, after, depth, out) {
    out = out || [];
    if (sameJ(before, after)) return out;
    if (!(depth > 0) || !isObj(before) || !isObj(after)) {
      out.push([path, after === undefined ? null : after]);
      return out;
    }
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) diffOps(path.concat(k), before[k], after[k], depth - 1, out);
    return out;
  }
  /* 여러 칸을 쓰고 화면은 한 번만.
   11-03 감우: 두 칸 이상이면 서버 om_jset_many 로 한 번에(한 트랜잭션 — 하나라도 막히면 전부 되돌아온다). 그 함수가 없는 DB 면(null) 예전처럼 칸마다 — 하나가 막혀도 나머지는 쓴다 (실패 알림은 첫 번째 것만) */
  function setMany(ops) {
    ops = (ops || []).filter(x => Array.isArray(x) && Array.isArray(x[0]) && x[0].length);
    if (!ops.length) return Promise.resolve(true);
    wqPush(ops);
    return Promise.resolve(true);
  } /* 11-06: 줄에 세우고 바로 (위 「딜레이 ①」) — 예전엔 om_jset_many 한 번을 기다렸다 */
  function setDiff(path, before, after, depth) {
    return setMany(diffOps(path, before, after, depth == null ? 1 : depth));
  }
  /* 좌석은 서버가 'battle' 로그를 막을 수 있다(옛 schema) — 그러면 'chat' + bat 표시로 다시 써서 채팅 창에는 배틀 카드로 보이게 한다 */
  /* 10-24 망령: 「은(는) · 이(가) · 을(를) · 과(와) · (으)로」를 앞 글자 받침에 맞춰 하나로 (영문 · 기호 뒤는 그대로) */
  const JOSA = { '은(는)': ['은', '는'], '이(가)': ['이', '가'], '을(를)': ['을', '를'], '과(와)': ['과', '와'], '(으)로': ['으로', '로'] };
  function josa(s) {
    return String(s == null ? '' : s).replace(/([가-힣0-9])([」』]?)(은\(는\)|이\(가\)|을\(를\)|과\(와\)|\(으\)로)/g, (all, c, q, j) => {
      let jong, rieul;
      if (/\d/.test(c)) {
        jong = '013678'.includes(c);
        rieul = '178'.includes(c);
      } else {
        const k = (c.charCodeAt(0) - 0xac00) % 28;
        jong = k > 0;
        rieul = k === 8;
      }
      const w = j === '(으)로' ? (jong && !rieul ? '으로' : '로') : JOSA[j][jong ? 0 : 1];
      return c + q + w;
    });
  }
  const LASTLOG = { t: '', at: 0 };
  /* 11-07 망령 「클리어참 · 은밀망토는 본인이 출력 안 시키면 자동으로 뜨는 로그는 본인만 보이게」 → 11-07 18:36 바로잡기 「상시로 띄우지 말란 거지, 무시해서 효과가 발동했을 땐 전체 로그로」:
   · 등장 · 상시로 저절로 걸린 그 소지품 · 특성 로그(extra.privAll — fireAuto quiet)만 주인(플레이어 자리, NPC 면 GM)에게 귓속말(priv)로.
   · 줄 안에 이름이 나와도 막았다 · 받지 않음 · 무시 같은 「발동」 줄은 그대로 공개. 그 밖에 이름만 나오는 줄도 귓속말 */
  const PRIV_NM = ['은밀망토', '클리어참'];
  const PRIV_ACT = /받지\s*않|무시|막았|막는다|되지\s*않|않았다|없음/;
  function privTo(n, x) {
    const mons = Object.values((ST.state.battle || {}).mons || {});
    const holds = (m, n) =>
      [m.ability, m.item, ...(m.items2 || []).map(q => q && q.item)].some(v => String(v || '').replace(/[『』「」]/g, '') === n);
    const hs = mons.filter(m => holds(m, n));
    const h = hs.find(m => m.name && String(x).includes(m.name)) || hs[0];
    const tid = h && h.tid;
    const to = tid && (ST.state.seats || {})[tid] ? tid : 'gm';
    const tr = ((ST.state.battle || {}).trainers || {})[tid] || {};
    return Object.assign(
      { to, toName: to === 'gm' ? 'GM' : tr.name || tid },
      to === 'gm' && tr.by === 'gm' && tr.byAcct ? { gmAcct: tr.byAcct } : {}
    );
  }
  function privSplit(t, extra) {
    const s = String(t || '');
    const n0 = PRIV_NM.find(q => s.includes(q));
    if (!n0) return null;
    if (extra && extra.privAll) return { pub: '', priv: [Object.assign({ x: s.replace(/\n/g, ' · ') }, privTo(n0, s))] };
    const L = s.split('\n');
    if (/^【(?:소지품|특성|포텐셜|전용|고유)】/.test(L[0])) return null;
    const pub = [],
      priv = [];
    L.forEach((x, i) => {
      const n = PRIV_NM.find(q => x.includes(q));
      if (!n || (i === 0 && L.length > 1) || PRIV_ACT.test(x)) {
        pub.push(x);
        return;
      }
      priv.push(Object.assign({ x }, privTo(n, x)));
    });
    if (!priv.length) return null;
    return { pub: pub.join('\n'), priv };
  }
  const GMPUB = new Set();
  function gmPubDone(id) {
    id = +id;
    return GMPUB.has(id) || ST.log.some(x => x && x.data && +x.data.fromPriv === id);
  } /* 11-07: 본인 전용 줄을 이미 「출력」 했나 */
  function privOwner(mid) {
    const m = mid && ((ST.state.battle || {}).mons || {})[mid];
    const tid = m && m.tid;
    const to = tid && (ST.state.seats || {})[tid] ? tid : 'gm';
    const tr = ((ST.state.battle || {}).trainers || {})[tid] || {};
    return Object.assign(
      { to, toName: to === 'gm' ? 'GM' : tr.name || tid },
      to === 'gm' && tr.by === 'gm' && tr.byAcct ? { gmAcct: tr.byAcct } : {}
    );
  } /* 11-14: GM 몫이면 불러온 GM 계정(gmAcct)도 */ /* 11-07: 포켓몬 주인 자리 (없으면 GM) */
  async function sysLog(t, kind, extra) {
    const k = kind || 'sys';
    const hand = undoHand();
    /* 11-22 망령 「【은폐】: 사용자가 따로 공개하지 않는 이상 시스템 로그에 공개하지 않을 수 있는 키워드」 — 【은폐】 효과가 발동한 줄은 주인 귓속말(gmPriv)로. 주인은 「출력」으로 공개할 수 있다 */
    if ((k === 'battle' || k === 'sys') && !(extra && (extra.privDone || extra.gmPriv))) {
      try {
        const CL = window.OM_BATTLE_UI && window.OM_BATTLE_UI.concealLog;
        if (CL && CL(String(t || ''), extra || null)) extra = Object.assign({}, extra || {}, { gmPriv: 1, conceal: 1 });
      } catch (e) {}
    }
    if ((k === 'battle' || k === 'sys') && !(extra && extra.privDone)) {
      const sp = privSplit(t, extra);
      if (sp) {
        for (const p of sp.priv) {
          try {
            await DBS().addLog(
              ST.room,
              ST.secret,
              'whisper',
              ST.name,
              Object.assign({ t: '【나만 보기】 ' + p.x, to: p.to, toName: p.toName, priv: 1 }, p.gmAcct ? { gmAcct: p.gmAcct } : {})
            );
          } catch (e) {
            selfLog('【나만 보기】 ' + p.x);
          }
        }
        try {
          pollWhispers();
        } catch (e) {}
        if (!sp.pub.trim()) return;
        t = sp.pub;
      }
    }
    /* 11-07 망령 「등장 때 저절로 뜨는 상시류는 본인만 · 「출력」 버튼으로 공개」 → 「GM 이 아니라 본인이 봐야지」: extra.gmPriv 줄은 그 포켓몬 주인에게 귓속말(whisper) — 트레이너 자리(seats)에 사람이 있으면 그 자리, NPC · 야생 · 못 찾으면 GM. 서버 om_whispers 는 GM · 받는 사람 · 보낸 사람에게만 돌려준다 */
    if ((k === 'battle' || k === 'sys') && extra && extra.gmPriv && !extra.privDone) {
      t = josa(t);
      const ow = privOwner(extra.mid);
      const d0 = Object.assign({}, extra, { t, to: ow.to, toName: ow.toName, priv: 1, gmPriv: 1, bat: k }, ow.gmAcct ? { gmAcct: ow.gmAcct } : {});
      try {
        await DBS().addLog(ST.room, ST.secret, 'whisper', ST.name, d0);
      } catch (e) {
        console.warn('GM 전용 로그를 남기지 못했다', e);
      }
      try {
        pollWhispers();
      } catch (e) {}
      return;
    }
    /* 12-02 망령 「내보내는 기술을 은폐 혹은 다른 기술처럼」: 은폐 · 위장한 기술 이름이 든 배틀 로그는 진짜를 주인 귓속말로, 공개 로그엔 가린 이름으로 */
    if (k === 'battle' && !(extra && extra.veilDone)) {
      const VM = window.OM_BATTLE_UI && window.OM_BATTLE_UI.veilMask;
      const v = VM ? VM(t, extra) : null;
      if (v) {
        await sysLog(t, k, Object.assign({}, extra || {}, { gmPriv: 1, mid: v.mid, veilDone: 1 }));
        t = v.t;
        extra = Object.assign({}, extra || {}, { veilDone: 1 });
      }
    }
    {
      const IM = window.OM_BATTLE_UI && window.OM_BATTLE_UI.illuMask;
      if (IM && k !== 'chat' && !/【일루젼】/.test(String(t || ''))) {
        try {
          const o = IM({ t: String(t || ''), e: extra || null });
          t = o.t;
          extra = o.e || extra;
        } catch (e) {}
      }
    }
    /* 11-05 일루젼: 변장 중인 포켓몬의 진짜 이름 · 그림을 공개 로그에서 가짜로 */ t = josa(t);
    if (k === 'battle' || k === 'sys') undoName(hand, t);
    /* 10-26 망령: 같은 배틀 로그가 여러 길로 겹쳐 두 번 찍히던 것 — 6초 안에 똑같은 글이면 한 번만 */ if (k === 'battle') {
      const now = Date.now();
      if (LASTLOG.t === t && now - LASTLOG.at < 6000) return;
      LASTLOG.t = t;
      LASTLOG.at = now;
    }
    const data = Object.assign({ t }, extra || {});
    try {
      await DBS().addLog(ST.room, ST.secret, k, ST.name, data);
    } catch (e) {
      if (ST.role === 'seat' && k !== 'chat') {
        try {
          await DBS().addLog(ST.room, ST.secret, 'chat', ST.name, Object.assign({}, data, { bat: k }));
          return;
        } catch (e2) {}
      }
      console.warn('로그를 남기지 못했다', e);
      toast('로그를 남기지 못했다: ' + e.message);
    }
  }
  /* 12-02 망령 「장착칸이나 출력할 때 이미지도 볼 수 있게」: 【소지품】 로그 머리띠의 『이름』 · 「이름」 가운데 그림이 있는 첫 소지품의 아이콘 */
  function logItemIco(title) {
    const names = [...String(title).matchAll(/『([^』]+)』|「([^」]+)」/g)].map(found => found[1] || found[2]);
    return names.map(name => MK_ITEMICON.html(name)).find(Boolean) || '';
  }
  /* 배틀 로그 카드: 「【포텐셜】 이름 『효과』」 꼴의 글은 머리띠 + 본문 카드로 */
  const TAGCOL = {
    '고유': '#7b4fd6',
    '전용': '#1f6fd1',
    '포텐셜': '#7b4fd6',
    '특성': '#2f8f5b',
    '소지품': '#c7651a',
    '지령': '#e3101f',
    '명령': '#1f6fd1',
    '공개': '#d6a23b',
    '스킬 체크': '#2b8fa8',
    '해석': '#1b8f8a',
    '소지품 해석': '#c7651a',
    '모두 공개': '#d6a23b',
    '공격': '#c8362b',
    '전달': '#8a4b2a',
    '효과': '#555',
    '따라가때리기': '#b3261e',
    '피해': '#d23a3a',
    '회복': '#2f9a5b',
    '휴식': '#2f9a5b',
    '휴식 논의': '#2f8f5b',
    '휴식 확정': '#2f8f5b',
    'HP': '#777',
    '무효': '#777',
    '교대 알림': '#d6a23b',
    '『지령』 & 『포텐셜』 발동': '#7b4fd6',
    '함께 지시하기': '#d6a23b',
    '날씨': '#3b8fe0',
    '필드': '#3fae5a',
    '룸': '#c75fd0',
    '필드의 상태': '#7a6fd0',
    '설치물': '#8d877c',
    '상태 이상': '#c8362b',
    '상태 변화': '#6f8fa8',
    '상태 회복': '#6f8fa8'
  };
  /* 【공격】 카드 본문: 「→ 대상: 명중 34/80 · 급소 3/24 · 대미지 120 · 상성 ×2」 줄을 대상마다 배지로, 들여쓴 줄(판정·부가효과)은 아래 작은 글씨로 */
  function atkLines(body) {
    const out = [];
    for (const raw of body.split('\n')) {
      if (!raw.trim()) continue;
      if (/^\s{2,}/.test(raw)) {
        const t = raw.trim();
        out.push(`<div class="atsub ${/발동!|확정/.test(t) ? 'ok' : /불발|받지 않음/.test(t) ? 'no' : ''}">${esc(t)}</div>`);
        continue;
      }
      const m = raw.match(/^→\s*([^:]+):\s*(.*)$/);
      if (!m) {
        out.push(`<div class="bl">${esc(raw)}</div>`);
        continue;
      }
      const tm = Object.values((ST.state.battle || {}).mons || {}).find(q => q.name === m[1].trim());
      let rest = m[2];
      let note = '';
      rest = rest.replace(/\s*—\s*받는 쪽이 「HP」에서 적용\s*$/, () => {
        note = '<span class="atnote">HP 창에서 적용</span>';
        return '';
      });
      const parts = [];
      for (let p of rest.split(' · ')) {
        p = p.trim();
        let x;
        while ((x = p.match(/^(필중|급소!|\d+번 맞았다!|명중\(\d+\/\d+\)|빗나감\(\d+\/\d+\))\s+(.+)$/))) {
          parts.push(x[1] === '급소!' ? '급소 급소!' : x[1].replace(/^(명중|빗나감)\((.+)\)$/, '$1 $2'));
          p = x[2];
        }
        if (p) parts.push(p);
      }
      const chips = [];
      let dmg = '';
      for (const p of parts) {
        let x;
        if ((x = p.match(/^대미지\s+(\d+)\s*×([\d.]+)(?:\s*완화\s*×([\d.]+))?\s*≈\s*(\d+)(?:\s*\(남은 HP (\d+)뿐\))?/))) {
          const v = +x[2];
          chips.push(`<span class="atc ${v > 1 ? 'sup' : v === 0 ? 'imm' : v < 1 ? 'weak' : ''}">상성 ×${x[2]}</span>`);
          if (x[3]) chips.push(`<span class="atc">완화 ×${x[3]}</span>`);
          if (x[5] != null) chips.push('<span class="atc">남은 HP 전부</span>');
          dmg =
            x[5] != null
              ? `<span class="atdmg">${x[5]}<small>≈${x[4]}</small></span>`
              : `<span class="atdmg">${x[4]}<small>기본 ${x[1]}</small></span>`;
          continue;
        }
        if (/^\d+번 맞았다!$/.test(p)) {
          chips.push(`<span class="atc">${esc(p.replace('!', ''))}</span>`);
          continue;
        }
        if ((x = p.match(/^명중\s+(\d+)\/(\d+)/))) chips.push(`<span class="atc hit">명중 <small>${x[1]}/${x[2]}</small></span>`);
        else if ((x = p.match(/^빗나감\s+(\d+)\/(\d+)/))) chips.push(`<span class="atc miss">빗나감 <small>${x[1]}/${x[2]}</small></span>`);
        else if (p === '필중') chips.push(`<span class="atc hit">필중</span>`);
        else if (/^급소!\(/.test(p)) chips.push(`<span class="atc crit">급소! <small>${esc(p.slice(4, -1))}</small></span>`);
        else if (/^급소 /.test(p)) {
          const isC = /급소!/.test(p.slice(3));
          chips.push(
            `<span class="atc ${isC ? 'crit' : 'nocrit'}">${isC ? '급소!' : '급소 X'} <small>${esc(p.slice(3).replace(/급소!/g, '').replace(/[()]/g, ''))}</small></span>`
          );
        } else if ((x = p.match(/^대미지\s+(\d+)(.*)$/))) dmg = `<span class="atdmg">${x[1]}<small>${esc(x[2].trim())}</small></span>`;
        else if ((x = p.match(/^상성\s+×([\d.]+)/))) {
          const v = +x[1];
          chips.push(`<span class="atc ${v > 1 ? 'sup' : v === 0 ? 'imm' : v < 1 ? 'weak' : ''}">상성 ×${x[1]}</span>`);
        } else chips.push(`<span class="atc">${esc(p)}</span>`);
      }
      out.push(
        `<div class="atrow">${tm && tm.image ? `<span class="atav" style="background-image:url('${cssu(tm.image)}')"></span>` : ''}<b class="attg">${esc(m[1].trim())}</b><span class="atchips">${chips.join('')}${note}</span>${dmg}</div>`
      );
    }
    return out.join('');
  }
  /* 10-21 망령: HP 가 바뀐 줄 (data.hp = {prev,cur,max,d,why,faint}) — 큰 숫자 · 깎인 만큼 빗금 친 HP 바 */
  function hpCard(d) {
    const h = d.hp;
    const P = v => (v > 0 ? Math.max(1, Math.round((v / h.max) * 100)) : 0);
    const a = P(h.prev),
      b = P(h.cur);
    const dmg = h.cur < h.prev;
    const col = dmg ? '#d23a3a' : '#2f9a5b';
    const lo = Math.min(a, b),
      hi = Math.max(a, b);
    const cls = b <= 25 ? 'low' : b <= 50 ? 'mid' : '';
    return `<div class="bcard hpc ${dmg ? 'dmg' : 'heal'} ${h.faint ? 'faint' : ''}" style="--tc:${col}"><div class="hpcr">${d.img ? `<span class="hpcav" style="background-image:url('${cssu(d.img)}')"></span>` : ''}<div class="hpcm"><div class="hpct"><b>${esc(h.name || '')}</b><span class="hpcn">${dmg ? '−' : '+'}${Math.abs(h.cur - h.prev)}</span></div><div class="hpcbar ${cls}"><i style="width:${lo}%"></i><em class="${dmg ? 'cut' : 'gain'}" style="left:${lo}%;width:${hi - lo}%"></em></div><div class="hpcs"><span>HP ${h.prev} → <b>${h.cur}</b> / ${h.max}</span><span class="hpcp">${b}%</span></div>${h.why ? `<div class="hpcw">${esc(h.why)}</div>` : ''}${String(
      d.t || ''
    )
      .split('\n')
      .slice(2)
      .filter(
        l =>
          l &&
          !/쓰러졌다!$/.test(l) &&
          !String(h.why || '')
            .split('\n')
            .includes(l)
      )
      .map(l => `<div class="hpcw x">${esc(l)}</div>`)
      .join('')}</div></div>${h.faint ? `<div class="hpcf">${esc(h.name || '')}은(는) 쓰러졌다!</div>` : ''}</div>`;
  }
  /* 10-21 망령: 【…】 꼴이 아닌 배틀 알림도 모양을 갖춘다 — 페이즈 띠 · 행동 순서 표 · 차례 표시 · 한 줄 알림 */
  const PH_RE = [
    [/^시합 개시!\s*—\s*(TURN \d+)\s*\n?([\s\S]*)$/, '시합 개시'],
    [/^턴 개시\s*—\s*(TURN \d+)\s*\n?([\s\S]*)$/, '턴 개시'],
    [/^턴 개시\s*—\s*()([\s\S]*)$/, '턴 개시'],
    [/^페이즈: 지시 준비\s*—\s*()([\s\S]*)$/, '지시 준비'],
    [/^행동 처리\s*—\s*()([\s\S]*)$/, '행동 처리'],
    [/^행동 순서 끝\s*—\s*()([\s\S]*)$/, '행동 순서 끝'],
    [/^동시 내밀기!\s*()([\s\S]*)$/, '동시 내밀기!']
  ];
  function sysCard(d) {
    const t = josa(d.t || '');
    if (!t) return '';
    for (const [re, lab] of PH_RE) {
      const m = t.match(re);
      if (m)
        return `<div class="sysph"><span class="sphl">${esc(lab)}</span>${m[1] ? `<b class="spht">${esc(m[1])}</b>` : ''}${m[2].trim() ? `<small>${esc(m[2].trim()).replace(/\n/g, '<br>')}</small>` : ''}</div>`;
    }
    if (/^행동 순서\n/.test(t)) {
      const rows =
        d.ord && d.ord.length
          ? d.ord
          : t
              .split('\n')
              .slice(1)
              .map(l => {
                const m = l.match(/^(\d+)\.\s*(.+?)\s*\((.*)\)\s*$/);
                if (!m) return null;
                const sp = (m[3].match(/스피드\s*(\d+)/) || [])[1];
                return {
                  n: m[2],
                  cap: m[3]
                    .replace(/\s*·?\s*스피드\s*\d+/, '')
                    .replace(/\s*·?\s*d\d+/, '')
                    .replace(/·\s*$/, '')
                    .trim(),
                  s: sp
                };
              })
              .filter(Boolean);
      return `<div class="sysord"><div class="sysoh">행동 순서</div>${rows.map((r, i) => `<div class="sysor ${r.side || ''}"><i>${i + 1}</i>${r.img ? `<span class="soav" style="background-image:url('${cssu(r.img)}')"></span>` : ''}<b>${esc(r.n)}</b>${r.cap ? `<span class="socap">${esc(r.cap)}</span>` : ''}<span class="sp"></span>${r.s != null && r.s !== '' ? `<span class="sosp">S ${esc(r.s)}</span>` : ''}</div>`).join('')}</div>`;
    }
    const mt = t.match(/^▶\s*(.+?)의 행동\s*$/);
    if (mt) return `<div class="systurn">▶ <b>${esc(mt[1])}</b>의 차례</div>`;
    if (!/\n/.test(t)) return `<div class="syspill">${esc(t)}</div>`;
    const L = t.split('\n');
    return `<div class="bcard"><div class="bch"><b>${esc(L[0])}</b></div><div class="bcb">${L.slice(1)
      .filter(Boolean)
      .map(l => `<div class="bl">${esc(l)}</div>`)
      .join('')}</div></div>`;
  }
  /* 10-24 망령: 【공개】 · 【모두 공개】 — 쓰는 포켓몬 그림 · 기술 · 대상 그림 칩 */
  function rvCard(d, tag) {
    const av = (img, cls) => `<span class="rvav ${cls || ''}" style="${img ? `background-image:url('${cssu(img)}')` : ''}"></span>`;
    const SK = { left: '좌측', right: '우측' };
    const row = r => {
      const who = `<div class="rvw">${av(r.img)}<div class="rvwn"><b>${esc(r.name)}</b><small>${esc(r.tr)}${r.area ? ` · ${SK[r.side] || ''} ${esc(r.area)}` : ''}</small></div></div>`;
      if (r.none) return `<div class="rvr">${who}<span class="rvnone">행동 없음</span></div>`;
      if (r.sw)
        return `<div class="rvr rvsw">${who}<span class="rvar">⇄ 교대</span><div class="rvw">${av(r.sw.img)}<div class="rvwn"><b>${esc(r.sw.name)}</b><small>${r.sw.done ? '나왔다' : '나올 포켓몬'}</small></div></div></div>`; /* 10-27 망령: 누구와 바뀌는지 — 들어오는 쪽도 같은 크기 그림으로 */
      const mv = r.mv || {};
      const meta = [
        mv.cat,
        mv.pow && mv.pow !== '-' ? '위력 ' + mv.pow : '',
        mv.acc && mv.acc !== '-' ? '명중 ' + mv.acc : '',
        mv.range && mv.range !== '-' ? '범위 ' + mv.range : '',
        mv.ct ? '접촉' : '',
        mv.prio ? '우선도 ' + (mv.prio > 0 ? '+' : '') + mv.prio : ''
      ]
        .filter(Boolean)
        .join(' · ');
      return `<div class="rvr">${who}<div class="rvm">${mv.type ? typeChip(mv.type) : ''}<b>「${esc(mv.name)}」</b>${meta ? `<small>${esc(meta)}</small>` : ''}</div>${(r.tg || []).length ? `<span class="rvar">→</span><div class="rvtg">${r.tg.map(x => `<span class="rvt ${x.side === r.side ? 'ally' : 'foe'}">${av(x.img, 's')}<span><b>${esc(x.name || '빈 자리')}</b><small>${SK[x.side] || ''} ${esc(x.area)}</small></span></span>`).join('')}</div>` : ''}</div>`;
    };
    return `<div class="bcard rvc" style="--tc:${TAGCOL[tag] || '#d6a23b'}"><div class="bch"><span class="bctag">${esc(tag)}</span></div><div class="bcb">${d.rv.map(row).join('')}${(Array.isArray(
      d.rvx
    )
      ? d.rvx
      : []
    )
      .filter(Boolean)
      .map(l => `<div class="bl">${esc(josa(String(l)))}</div>`)
      .join('')}</div></div>`;
  }
  /* 12-21 망령 「이런 것도 ui 좀 꾸미시고」(해석 · 소지품 해석 줄이 밋밋한 알약으로 나옴): 도감(dex_ui)이 남기는
     「머리 (꼬리표) 누가 → 누구: 결과」 꼴을 로그 카드 글(【꼬리표】 제목 + 줄)로 바꿔 읽는다 — 이미 남은 옛 줄도 같이 카드가 된다.
     도감 이름(『…』)은 방마다 달라서 뒤에 붙는 횟수 · 강제 꼬리표로 알아본다 */
  const SCAN_RE =
    /^(「소지품 해석」|「데이터 해석」|『[^』\n]+』(?=\s*【(?:강제|\d+\/시)】))\s*((?:\([^)\n]*\)\s*)?(?:【[^】\n]*】\s*)*)([^\n]*?)\s*→\s*([^:\n]+):\s*([\s\S]+)$/;
  function scanAsCard(text) {
    const m = String(text || '').match(SCAN_RE);
    if (!m) return text;
    const head = m[1].replace(/[「」『』]/g, '');
    const tag = head === '소지품 해석' ? head : '해석';
    const note = [head === tag ? '' : head, m[2].trim()].filter(Boolean).join(' ');
    return `【${tag}】 ${m[3].trim()} → ${m[4].trim()}\n${note ? '▸ ' + note + '\n' : ''}${m[5].trim()}`;
  }
  function battleCard(d) {
    if (d.hp && d.hp.max) return josa(hpCard(d));
    if (d.fc && window.OM_BATTLE_UI && window.OM_BATTLE_UI.fieldCard) {
      const c = window.OM_BATTLE_UI.fieldCard(d);
      if (c) return c;
    }
    /* 11-01 망령 「필드 · 날씨 · 설치물 전개 때 효과 UI 를 로그에」 — data.fc 는 전개 카드 (battle_ui fieldCard) */ if (
      d.sc &&
      window.OM_BATTLE_UI &&
      window.OM_BATTLE_UI.statusCard
    ) {
      const c = window.OM_BATTLE_UI.statusCard(d);
      if (c) return c;
    }
    /* 11-01 망령 「상태 변화도 효과 로그」 — data.sc 는 상태 카드 (battle_ui statusCard) */ if (
      (/^【스킬 체크】/.test(String(d.t || '')) || d.skComp || /^[^\n]+ 동행: [^\n]*$/.test(String(d.t || ''))) &&
      window.OM_SKILL_UI &&
      window.OM_SKILL_UI.logCard
    ) {
      const c = window.OM_SKILL_UI.logCard(d);
      if (c) return c;
    }
    if (d.kgj && window.OM_KG_UI) return window.OM_KG_UI.logCard(d);
    if (d.sgj && window.OM_SG_UI && window.OM_SG_UI.logCard) return window.OM_SG_UI.logCard(d);
    /* 12-09 아컴호러 탁자가 남긴 줄(data.mkh): 탁자 조각을 받아 둔 뒤에는 그쪽이 카드로 그린다. 아직이면 아래 보통 글 줄로 */
    if (d.mkh && window.OM_MKH_UI) {
      const c = window.OM_MKH_UI.logCard(d);
      if (c) return c;
    }
    if (Array.isArray(d.rv) && d.rv.length) {
      const tg = (String(d.t || '').match(/^【([^】]+)】/) || [])[1] || '공개';
      return rvCard(d, tg);
    }
    const t = scanAsCard(josa(d.t || ''));
    const m = t.match(/^【([^】]+)】\s*([^\n]*)\n?([\s\S]*)$/);
    if (!m) return '';
    let tag = m[1];
    const title = m[2],
      body = m[3].trim();
    /* 11-11 망령 「고유랑 전용은 UI 를 좀 더 꾸미고 특화해서 강조」: 고유 = bcuq · 전용 = bcex (카드 「포텐셜」로 쓴 전용도 그 포켓몬의 전용이면 전용으로) */ let SPK =
      '';
    if (tag === '고유') SPK = 'uq';
    else if (tag === '전용') SPK = 'ex';
    else if (tag === '포텐셜' && d.mid) {
      const mm = ((ST.state.battle || {}).mons || {})[d.mid];
      const nm = (String(title).match(/『([^』]+)』/) || [])[1];
      const nn = x => String(x || '').replace(/[『』\s]/g, '');
      if (mm && nm && ((mm.excl && nn(mm.excl.name) === nn(nm)) || (mm.exclX || []).some(x => x && nn(x.name) === nn(nm)))) {
        SPK = 'ex';
        tag = '전용';
      }
    }
    const col = TAGCOL[tag] || (/^턴 \d+ 종료$/.test(tag) ? '#3b6fb0' : '#555');
    const lines =
      tag === '공격' || /^→\s*[^:\n]+:/m.test(body)
        ? atkLines(body)
        : body
            .split('\n')
            .filter(Boolean)
            .map(l =>
              /^▸ /.test(l)
                ? `<div class="bsec">${esc(l.slice(2))}</div>`
                : `<div class="bl ${/실패|차단|없|않/.test(l) ? 'neg' : /\+\d|회복|성공|→/.test(l) ? 'pos' : ''}">${esc(l)}</div>`
            )
            .join('');
    return `<div class="bcard${SPK ? ' bcsp bc' + SPK : ''}" style="--tc:${col}"><div class="bch">${d.img ? `<span class="bcav" style="background-image:url('${cssu(d.img)}')"></span>` : ''}<span class="bctag">${SPK === 'uq' ? '<i class="bcsym">♛</i>' : SPK === 'ex' ? '<i class="bcsym">◆</i>' : ''}${esc(tag)}</span>${tag === '소지품' ? logItemIco(title) : ''}<b>${SPK ? String(esc(title)).replace(/『([^』]+)』/, '<span class="bcpn">『$1』</span>') : esc(title)}</b>${d.mid ? `<span class="sp"></span><button class="btn xs ghost bcfx" data-lmid="${esc(d.mid)}" data-lnm="${esc([...String(title).matchAll(/『([^』]+)』|「([^」]+)」/g)].map(x => x[1] || x[2]).join('|'))}" title="이 포켓몬의 포텐셜 창 — 발동 중인 효과를 ✕ 로 해제">효과</button>` : ''}</div>${d.eff ? `<div class="bceff">${esc(d.eff)}</div>` : ''}${lines ? `<div class="bcb">${lines}</div>` : ''}</div>`;
  }

  /* 대사 화자 이름: as 가 있으면 그것, 좌석의 세션 대사(예전 줄)는 그 좌석 캐릭터 이름, 잡담·그 밖은 남긴 이름 그대로 */
  /* 12-21 망령 「잡담에선 GM 나레이션으로 뜨고 있다 · GM 분리 좀 해」: 잡담 탭의 GM 줄은 닉을 앞세운다(「닉 (GM)」) —
     얼굴도 공용 나레이션 그림 대신 그 닉 전용 프로필만(05_chat avatarOf). 세션 탭은 전처럼 「GM · 닉」 */
  function chatName(r) {
    const d = r.data || {};
    if (d.as) return d.as;
    if (d.gmn && d.from === 'gm') return isOoc(r) ? d.gmn + ' (GM)' : 'GM · ' + d.gmn;
    if (r.kind === 'chat' && !isOoc(r) && !d.sms && d.from && d.from !== 'gm') {
      const t = ((ST.state.roster || {}).trainers || {})[d.from];
      if (t && t.name) return t.name;
    }
    return r.who || '';
  }
  /* ── 조각 04_undo.js — 방금 조작 되돌리기 · 다시 하기 · 조작 기록 ── */
  /* 12-21 망령 「웹툴쪽 조작 자유도도 개선해둬」: 잘못 누른 것을 어느 방에서나 되돌린다. 상태 쓰기가 모두 지나가는 줄(wqPush) 한곳에서
     「내가 쓰기 전 값 · 쓴 값」을 바뀐 칸만 적어 두고(undoRecord), 위 띠 ↶ · Ctrl+Z 로 거꾸로 쓴다.
     · 묶음 하나 = 손짓 한 번(누르기 · 글쇠)과 그 뒤에 이어진 쓰기. 손짓 없이 도는 쓰기(남의 조작에 이어진 자동 처리)는 「자동 처리」 묶음으로 따로 둔다
     · 그 사이 남이 바꾼 칸은 건드리지 않는다(내가 쓴 값 그대로인 칸만 되돌린다)
     · 이 화면에서 한 조작만 · 새로고침하면 비워진다. 채팅 · 로그와 비밀 칸(지시 · 플롯)은 되돌리지 않는다
     · 아컴호러 탁자(battle.mkh)는 제 되돌리기가 따로 있어 담지 않는다 */
  const UNDO = { room: null, list: [], redo: [], hand: null, busy: false, mute: false };
  const UNDO_MAX = 60;
  const UNDO_BYTES = 12e6;
  const UNDO_HAND_MS = 8000;
  const UNDO_AUTO_MS = 1500;
  /* 되돌릴 수 있는 칸: 뿌리마다 「담는 아래 칸」(only) 또는 「빼는 아래 칸」(skip). 연출 · 물음 · 읽어 온 표처럼 되돌려도 뜻이 없는 것은 뺀다 */
  const UNDO_ROOTS = {
    battle: { skip: ['mkh', 'dexAsk', 'asks', 'host', 'deadline'] },
    roster: {},
    ready: {},
    rp: { only: ['bg', 'bgm', 'map', 'scenes', 'extras', 'clue', 'clueLib', 'notices', 'stage', 'center', 'caption', 'bgList'] }
  };
  const UNDO_SG_SKIP = ['fx', 'ask', 'redo', 'sceneTables', 'hen', 'gloss'];
  /* 로그 글이 없는 조작의 이름 — 칸 이름만 말하고 내용은 적지 않는다 */
  const UNDO_LABELS = [
    [/^battle\|sg\|cyclog/, '사이클 기록'],
    [/^battle\|sg/, '시노비 전투 진행'],
    [/^battle\|trainers\|[^|]*\|sg\|life/, '생명력 칸'],
    [/^battle\|trainers\|[^|]*\|sg\|items/, '소지품'],
    [/^battle\|trainers\|[^|]*\|sg/, '닌자 상태'],
    [/^battle\|mons/, '포켓몬 상태'],
    [/^battle\|trainers/, '트레이너 상태'],
    [/^battle\|cmds/, '지시'],
    [/^battle\|field/, '필드'],
    [/^battle\|order/, '행동 순서'],
    [/^battle/, '배틀 진행'],
    [/^roster/, '시트'],
    [/^ready/, '준비 표시'],
    [/^rp\|bgm/, 'BGM'],
    [/^rp\|(bg|bgList)/, '배경'],
    [/^rp\|map/, '지도'],
    [/^rp\|clue/, '단서'],
    [/^rp/, 'RP 화면']
  ];
  const copyJ = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
  /* 서버를 한 바퀴 돌면 칸 차례가 바뀌므로 차례를 맞춘 글로 견준다 */
  function steadyJ(v) {
    if (Array.isArray(v)) return '[' + v.map(steadyJ).join() + ']';
    if (!isObj(v)) return JSON.stringify(v === undefined ? null : v);
    return (
      '{' +
      Object.keys(v)
        .filter(k => v[k] !== undefined && v[k] !== null)
        .sort()
        .map(k => JSON.stringify(k) + ':' + steadyJ(v[k]))
        .join() +
      '}'
    );
  }
  function undoable(p) {
    const rule = UNDO_ROOTS[p[0]];
    if (!rule) return false;
    if (rule.only && !rule.only.includes(p[1])) return false;
    if ((rule.skip || []).includes(p[1])) return false;
    if (p[0] === 'battle' && p[1] === 'sg' && UNDO_SG_SKIP.includes(p[2])) return false;
    return !(p[1] === 'trainers' && p[3] === 'sg' && p[4] === 'rr');
  }
  const getAt = (root, p) => p.reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), root);
  function putAt(root, p, v) {
    const box = p.slice(0, -1).reduce((o, k) => (o[k] = o[k] !== null && typeof o[k] === 'object' ? o[k] : {}), root);
    if (v === null || v === undefined) delete box[p[p.length - 1]];
    else box[p[p.length - 1]] = copyJ(v);
  }
  /* 손짓: 진짜 누르기 · 글쇠만 센다(스크립트가 부른 click 은 아니다) */
  function undoTouch(e) {
    if (!e.isTrusted || (e.type === 'keydown' && /^(Control|Shift|Alt|Meta)$/.test(e.key))) return;
    UNDO.hand = { at: Date.now(), auto: false, name: '' };
  }
  addEventListener('pointerdown', undoTouch, true);
  addEventListener('keydown', undoTouch, true);
  /* 지금 쓰기가 딸린 손짓. 마지막 움직임에서 한참 지났으면 손짓이 아니라 자동 처리다 */
  function undoHand() {
    const now = Date.now();
    const h = UNDO.hand;
    if (!h || now - h.at > (h.auto ? UNDO_AUTO_MS : UNDO_HAND_MS)) UNDO.hand = { at: now, auto: true, name: '' };
    else if (h.auto) h.at = now;
    return UNDO.hand;
  }
  /* 공개 로그의 첫 줄을 그 조작의 이름으로 (sysLog 가 공개 줄을 쓰기 직전에 부른다 — 귓속말로 간 줄은 이름이 되지 않는다) */
  function undoName(hand, text) {
    if (!hand.name)
      hand.name = String(text || '')
        .split('\n')[0]
        .slice(0, 70);
  }
  function undoTitle(entry) {
    const key = entry.ops[0].p.join('|');
    const what = entry.hand.name || (UNDO_LABELS.find(([re]) => re.test(key)) || ['', '조작'])[1];
    return entry.hand.auto ? `자동 처리 · ${what}` : what;
  }
  /* wqPush 가 칸 하나를 화면에 얹기 직전에 부른다 */
  function undoRecord(p, value) {
    if (UNDO.mute || !UNDO_ROOTS[p[0]] || (p.length > 1 && !undoable(p))) return;
    if (UNDO.room !== ST.room) Object.assign(UNDO, { room: ST.room, list: [], redo: [] });
    const before = getAt(ST.state, p);
    const rows = diffOps(p, before, value, 3)
      .filter(([q]) => undoable(q))
      .map(([q, after]) => ({ p: q, b: copyJ(getAt(before, q.slice(p.length))), a: copyJ(after) }));
    if (rows.length) undoKeep(undoHand(), rows);
  }
  function undoKeep(hand, rows) {
    let entry = UNDO.list.find(x => x.hand === hand);
    if (!entry) {
      entry = { hand, at: Date.now(), ops: [], size: 0 };
      UNDO.list.push(entry);
      if (!hand.auto) UNDO.redo = [];
    }
    entry.ops.push(...rows);
    entry.size += JSON.stringify(rows).length;
    let total = UNDO.list.reduce((sum, x) => sum + x.size, 0);
    while (UNDO.list.length > 1 && (UNDO.list.length > UNDO_MAX || total > UNDO_BYTES)) total -= UNDO.list.shift().size;
    undoButton();
  }
  /* 되돌릴 쓰기를 셈한다: 뒤에서부터(다시 하기는 앞에서부터) 지금 값이 견줄 값과 같은 칸만. left = 그 사이 남이 바꿔 둔 칸 수 */
  function undoPlan(entries, back) {
    const now = {};
    Object.keys(UNDO_ROOTS).forEach(k => (now[k] = copyJ(ST.state[k])));
    const steps = entries.flatMap(x => (back ? x.ops.slice().reverse() : x.ops));
    const ops = [];
    let left = 0;
    for (const s of steps) {
      const [have, put] = back ? [s.a, s.b] : [s.b, s.a];
      if (steadyJ(getAt(now, s.p)) !== steadyJ(have)) {
        left++;
        continue;
      }
      putAt(now, s.p, put);
      ops.push([s.p, put]);
    }
    return { ops: wqSqueeze(ops), left };
  }
  /* entries = 되돌릴 차례대로. back = 되돌리기 / 아니면 다시 하기 */
  async function undoRun(entries, back) {
    const word = back ? '되돌리기' : '다시 하기';
    if (UNDO.busy || !entries.length) return;
    let plan = undoPlan(entries, back);
    if (!plan.ops.length) toast(`${word} — 그 사이 다른 조작으로 모두 바뀌어 손댈 칸이 없다`);
    if (plan.ops.length && plan.left) {
      const go = await askOk(
        `그 뒤에 다른 사람이나 다른 화면이 바꾼 칸이 ${plan.left}곳 있다.\n그 칸은 지금 값 그대로 두고 나머지만 ${back ? '되돌릴까' : '다시 할까'}?`,
        '나머지만',
        '그만'
      );
      if (!go) return;
      plan = undoPlan(entries, back);
    }
    const [from, to] = back ? [UNDO.list, UNDO.redo] : [UNDO.redo, UNDO.list];
    entries.forEach(x => from.splice(from.indexOf(x), 1));
    if (plan.ops.length) {
      await undoWrite(plan.ops);
      to.push(...entries);
      const mine = entries.filter(x => !x.hand.auto);
      const names = undoTitle(mine[0] || entries[0]) + (mine.length > 1 ? ` 까지 ${mine.length}개` : '');
      toast(`${back ? '↶' : '↷'} ${word} — ${names}`);
      sysLog(`${back ? '↶' : '↷'} ${word} — ${names}`, 'battle', { privDone: 1 });
    }
    undoButton();
  }
  /* 서버는 한 번에 400칸까지 받는다 */
  async function undoWrite(ops) {
    UNDO.busy = true;
    try {
      for (let i = 0; i < ops.length; i += 350) {
        UNDO.mute = true;
        wqPush(ops.slice(i, i + 350));
        UNDO.mute = false;
        await flush();
      }
      /* 턴 · 단계가 되돌아가면 이 화면이 적던 지시도 처음부터 (「턴 처음」 되돌리기와 같다) */
      if (window.OM_BATTLE_UI && ops.some(([p]) => p[0] === 'battle' && /^(turn|phase)$/.test(p[1]))) window.OM_BATTLE_UI.resetLocal();
      if (window.OM_SG_UI && window.OM_SG_UI.afterUndo) await window.OM_SG_UI.afterUndo(ops);
    } finally {
      UNDO.busy = false;
    }
  }
  const undoList = () => (UNDO.room === ST.room ? UNDO.list : []);
  const redoList = () => (UNDO.room === ST.room ? UNDO.redo : []);
  /* ↶ · Ctrl+Z 는 내 마지막 조작과 그 뒤에 이어진 자동 처리까지 — 자동 처리만 따로 되돌리려면 조작 기록 창에서 */
  function undoLast() {
    const list = undoList();
    const at = list.map(x => !x.hand.auto).lastIndexOf(true);
    if (at < 0) return toast('되돌릴 조작이 없다 — 이 화면에서 한 조작만 되돌린다');
    return undoRun(list.slice(at).reverse(), true);
  }
  function redoLast() {
    if (!redoList().length) return toast('다시 할 조작이 없다');
    return undoRun(redoList().slice(-1), false);
  }
  /* 위 띠의 ↶ — 되돌릴 것이 있을 때만 또렷하게, 무엇을 되돌리는지는 말풍선으로 */
  function undoButton() {
    const b = $('#undoBtn');
    if (!b) return;
    const last = undoList()
      .filter(x => !x.hand.auto)
      .slice(-1)[0];
    b.classList.toggle('dim', !last);
    b.title = last ? `되돌리기 (Ctrl+Z) — ${undoTitle(last)}` : '되돌릴 조작이 없다';
  }
  const undoBtnsHtml = () =>
    '<span class="undobtns"><button class="btn sm ghost dim" id="undoBtn" aria-label="방금 조작 되돌리기">↶</button><button class="btn sm ghost" id="undoMore" title="조작 기록 — 여러 개 한꺼번에 되돌리기 · 다시 하기(Ctrl+Shift+Z)" aria-label="조작 기록">▾</button></span>';
  function bindUndoBtns() {
    if (!$('#undoBtn')) return;
    $('#undoBtn').onclick = undoLast;
    $('#undoMore').onclick = openUndoList;
    undoButton();
  }
  const undoClock = at => new Date(at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  function openUndoList() {
    const done = undoList().slice().reverse();
    const undone = redoList();
    const row = (x, i, kind) =>
      `<button type="button" class="undorow ${kind} ${x.hand.auto ? 'auto' : ''}" data-${kind}="${i}"><small>${undoClock(x.at)}</small><b>${esc(undoTitle(x))}</b><i>${kind === 'undo' ? (i ? '여기까지 되돌리기' : '되돌리기') : '다시 하기'}</i></button>`;
    const list = undone.map((x, i) => row(x, i, 'redo')).join('') + done.map((x, i) => row(x, i, 'undo')).join('');
    const md = openModal(
      `<div class="mhead"><h2>조작 기록</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="small muted undonote">이 화면에서 한 조작이다. 줄을 누르면 그 조작까지 한꺼번에 되돌린다. 새로고침하면 비워지고, 채팅과 로그는 그대로 남는다.</div><div class="undolist">${list || '<div class="small dim">아직 한 조작이 없다</div>'}</div>`
    );
    md.querySelectorAll('.undorow').forEach(
      b =>
        (b.onclick = () => {
          closeModal();
          if (b.dataset.undo) undoRun(done.slice(0, +b.dataset.undo + 1), true);
          else undoRun(undone.slice(+b.dataset.redo).reverse(), false);
        })
    );
  }
  /* Ctrl+Z / Ctrl+Shift+Z · Ctrl+Y. 글 적는 칸 · 열린 창 · 시트 탭(시트 기록이 따로 있다) · 아컴호러 탁자(제 되돌리기)에서는 비켜 선다 */
  addEventListener('keydown', e => {
    const key = e.key.toLowerCase();
    if (!(e.ctrlKey || e.metaKey) || e.altKey || (key !== 'z' && key !== 'y') || e.defaultPrevented) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (!ST.room || !ST.role || VIEW === 'sheet' || ((ST.state.rp || {}).sys === 'mkh' && VIEW === 'battle')) return;
    if (document.querySelector('.modalbg')) return;
    e.preventDefault();
    if (key === 'y' || e.shiftKey) redoLast();
    else undoLast();
  });
  /* ── 조각 05_chat.js — 대사 · 지문 판정 · 채팅 · 기록 ── */
  /* ---------- 대사 / 지문 판정 ----------
   새 규칙(nf:1 이 붙은 줄): 그냥 치면 지문, "…" “…” 「…」 『…』 로 감싸면 대사. *…* 도 여전히 지문.
   12-23 망령 「' ' 로 치면 생각 말풍선」: '…' ‘…’ 로 감싸도 대사(생각 말풍선 — 모양은 rp_ui 02_tone). 안에 든 don't 같은 글자 사이 ' 는 괜찮다
   옛 줄(nf 없음): 예전처럼 *…* 만 지문, 나머지는 대사 (따옴표가 없으면 무대에서 붙여 준다) */
  const THOUGHT = /^['‘](?:[^'‘’\n]|(?<=[A-Za-z])['’](?=[A-Za-z]))+['’]$/;
  function lineFmt(d) {
    d = d || {};
    const raw = String(d.t || '');
    const t = raw.trim();
    const m = t.match(/^\*(.+)\*$/s);
    if (m) return { narr: true, text: m[1] };
    if (/^["“「『].*["”」』]$/s.test(t) || THOUGHT.test(t)) return { narr: false, text: t, q: true };
    if (d.nf) return { narr: true, text: raw };
    return { narr: false, text: raw, q: false };
  }
  window.OM_LINE = lineFmt;
  window.OM_THOUGHT = THOUGHT;
  /* 12-23 말풍선 모양(rp_ui 02_tone): 옆 채팅 줄에도 같은 모양 이름표를 붙인다 */
  function toneClassOf(d) {
    const R = window.OM_RP_UI;
    const tone = R && R.toneOf ? R.toneOf(d) : '';
    return tone ? ' tone-' + tone : '';
  }
  /* 12-07 망령(PL 의견) 「지문 중간에 따옴표 넣은 부분만 진하고 똑바로」: 지문으로 보이는 줄 안의 "…" “…” 는 굵게 · 똑바로(.nq).
    새로 보내는 줄은 rp_ui splitMixed 가 지문 · 대사로 나누고, 나뉘지 않은 줄(예전 줄 · 「"…"라고 말했다」)은 여기서 눈에 띄게 */
  const NARR_Q = /("[^"\n]+"|“[^”\n]+”)/;
  function narrQ(text, escFn = esc) {
    return String(text)
      .split(NARR_Q)
      .map((part, i) => (i % 2 ? `<b class="nq">${escFn(part)}</b>` : escFn(part)))
      .join('');
  }
  window.OM_NARRQ = narrQ;
  /* ---------- 채팅 ---------- */
  /* 세션 / 잡담 대화창: 잡담 탭에서 보낸 말은 data.ch='ooc' 로 남고 세션 탭 · 무대 · 로그 정리기의 세션 로그에서 빠진다 (정리기에서는 OOC) */
  const CHAN = {
    cur: (() => {
      try {
        return localStorage.getItem('om_chan') === 'o' ? 'o' : 's';
      } catch (e) {
        return 's';
      }
    })(),
    seen: { s: 0, o: 0 }
  };
  const isOoc = r => !!(r && r.data && r.data.ch === 'ooc');
  /* 12-21 톡 탭(js/talk_tabs.js): 세션 · 잡담 탭을 누르면 톡 탭에서 나가고, 탭 줄을 다시 그릴 때(quiet)는 보던 톡 탭을 지킨다 */
  function setChan(ch, quiet) {
    if (!quiet && window.OM_TALK) window.OM_TALK.leave();
    CHAN.cur = ch === 'o' ? 'o' : 's';
    try {
      localStorage.setItem('om_chan', CHAN.cur);
    } catch (e) {}
    const tb = $('#ctabs');
    if (tb) tb.querySelectorAll('[data-ch]').forEach(b => b.classList.toggle('on', b.dataset.ch === CHAN.cur));
    const inp = $('#chatIn');
    if (inp && ST.role) inp.placeholder = CHAN.cur === 'o' ? '잡담 · 세션 로그에 남지 않는다' : '메시지 · /r 1d100 · /w 이름 메시지';
    const side = $('#side');
    if (side) side.classList.toggle('ooc', CHAN.cur === 'o');
    if (window.OM_TALK) window.OM_TALK.mount();
    if (!quiet) {
      LOGNEW = false;
      renderLog('force');
    }
  } /* 탭을 바꾸면 다른 글이니 맨 아래부터 */
  function chanDots() {
    const tb = $('#ctabs');
    if (!tb) return;
    const last = { s: 0, o: 0 };
    for (const r of ST.log) {
      if (r.kind !== 'chat' && r.kind !== 'dice') continue;
      if (r.data && (r.data.sms || r.data.bat)) continue;
      const c = isOoc(r) ? 'o' : 's';
      last[c] = Math.max(last[c], r.id);
    }
    if (CHAN.room !== ST.room) {
      CHAN.room = ST.room;
      CHAN.seen = { s: last.s, o: last.o };
    } /* 방에 들어올 때까지의 줄은 읽은 것으로 */
    const seenWas = CHAN.seen[CHAN.cur];
    CHAN.seen[CHAN.cur] = Math.max(CHAN.seen[CHAN.cur], last[CHAN.cur]);
    const inTalk = !!(window.OM_TALK && window.OM_TALK.cur());
    if (inTalk) CHAN.seen[CHAN.cur] = seenWas;
    tb.querySelectorAll('[data-ch]').forEach(b =>
      b.classList.toggle('new', (inTalk || b.dataset.ch !== CHAN.cur) && last[b.dataset.ch] > CHAN.seen[b.dataset.ch])
    );
  }
  /* 01-03 망령 「여기에 배틀맵에선 현재턴인 포켓몬으로 바로 전환하는 버튼 추가해줘」: 배틀 탭에서 지금 차례인 포켓몬의 화자 키 (없으면 빈 글) */
  function turnSpkKey() {
    const B = window.OM_BATTLE_UI;
    const m = VIEW === 'battle' && B && B.turnMon ? B.turnMon(ST.state.battle || {}) : null;
    return m ? 'pm:' + (m.rid || m.id) : '';
  }
  function paintTurnSpk(key) {
    const btn = $('#chatTurn');
    btn.hidden = !key;
    if (!key) return;
    const c = window.OM_RP_UI.charOf(key);
    const on = ST.chatAs === key;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on);
    btn.title = on ? `지금 차례 「${c.name}」 — 말하는 중 (누르면 원래 화자로)` : `지금 차례 「${c.name}」 — 눌러서 이 포켓몬으로 말하기`;
    btn.innerHTML = `<i style="${c.img ? `background-image:url('${cssu(c.img)}')` : ''}"></i><span>차례</span>`;
  }
  /* GM 채팅 화자: RP 무대의 화자 목록(GM · NPC · PC · 포켓몬)을 그대로 쓴다. 열 때마다 목록을 새로 채운다 */
  function bindChatAs() {
    const s = $('#chatAs');
    if (!s) return;
    const R = () => window.OM_RP_UI;
    /* 10-25 망령: select 대신 화자 고르기 창 (RP 입력줄과 같은 창). 좌석은 내 트레이너 · 내 포켓몬 */
    const okKey = k => {
      if (!k) return false;
      if (ST.role === 'gm') return k === 'gm' || !!(R() && R().charOf && R().charOf(k));
      if (k === 'me') return true;
      if (k.startsWith('pm:')) {
        const m = ((ST.state.roster || {}).mons || {})[k.slice(3)];
        return !!(m && m.tid === ST.seat);
      }
      return false;
    };
    const def = ST.role === 'gm' ? 'gm' : 'me';
    if (!okKey(ST.chatAs)) ST.chatAs = def;
    const fill = () => {
      if (!okKey(ST.chatAs)) ST.chatAs = def;
      if (R() && R().spkBtnFill) R().spkBtnFill(s, ST.chatAs);
      if (window.OM_TALK && window.OM_TALK.paintWho) window.OM_TALK.paintWho();
      const turn = turnSpkKey();
      paintTurnSpk(okKey(turn) ? turn : '');
    };
    const speak = k => {
      ST.chatAs = k;
      if (R().pushRecent) R().pushRecent(k);
      fill();
      document.querySelectorAll('[data-bspk-k]').forEach(b => b.classList.toggle('on', b.dataset.bspkK === k));
      const i = $('#chatIn');
      if (i) i.focus();
    };
    $('#chatTurn').onclick = () => {
      const turn = turnSpkKey();
      if (okKey(turn)) speak(ST.chatAs === turn ? def : turn);
    };
    fill();
    s._fill = fill;
    s.onclick = () => {
      if (!R() || !R().openSpkPick) return;
      R().openSpkPick(s, {
        cur: ST.chatAs || def,
        onPick: speak
      });
    };
  }
  /* ---------- 채팅 설정 (10-21 망령): 글자 크기 · 프로필 크기는 내 화면만, 내 글자색 · 닉네임 색 · 말풍선 색은 보내는 줄에 실려 모두에게 ---------- */
  const HEX = v => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : '');
  function chatSty() {
    try {
      const o = JSON.parse(localStorage.getItem('om_chatsty') || '{}');
      const x = {};
      for (const k of ['tc', 'nc', 'bc']) if (HEX(o[k])) x[k] = o[k];
      return x;
    } catch (e) {
      return {};
    }
  }
  function styAttr(d) {
    const y = d && d.sty;
    if (!y) return { bub: '', who: '' };
    const tc = HEX(y.tc),
      nc = HEX(y.nc),
      bc = HEX(y.bc);
    return { bub: (tc ? `color:${tc};` : '') + (bc ? `background:${bc};` : ''), who: nc ? `color:${nc};border-left-color:${nc};` : '' };
  }
  /* 12-21 망령 「폰 알림 꺼둘 수도 있긴 해야겠다. 위쪽에다가 알림 관련, 스탠딩설정 관련 ui 띄우는 버튼」:
     채팅창 머리 줄의 🔔 · 🧍 — 환경 설정(OM_PREFS)의 그 구역만 작은 창으로 연다. 문자 알림을 끄면 종이 🔕 로 바뀐다 */
  function bindQuickPrefs() {
    const bell = $('#quickAlarm');
    const paintBell = () => {
      const on = !!alarm().sms;
      bell.classList.toggle('off', !on);
      bell.firstChild.textContent = on ? '🔔' : '🔕';
    };
    if (bell)
      bell.onclick = () => {
        if (!window.OM_PREFS) return toast('설정을 불러오지 못했다');
        window.OM_PREFS.openQuick('alarm');
        const md = $('.pf-quick');
        if (md) md.addEventListener('change', paintBell);
      };
    /* 01-02 망령 「전부 다 해」: 배틀 화면에서도 안 읽은 문자 수가 보이게 — RP 에는 제 휴대폰 단추가 있어 감춘다(renderScene) */
    const phone = $('#quickPhone');
    if (phone) phone.onclick = openPhone;
    const stand = $('#quickStand');
    if (stand) stand.onclick = () => (window.OM_PREFS ? window.OM_PREFS.openQuick('stand') : toast('설정을 불러오지 못했다'));
  }
  function openChatPrefs() {
    const y = chatSty();
    const md = openModal(`<div class="mhead"><h2>채팅 설정</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="cpf"><div class="sec">내 화면</div>
  <label>글자 크기 <input type="range" id="cp_fs" min="11" max="22" step="1" value="${UI.chat}"><b id="cp_fs_v">${UI.chat}px</b></label>
  <label>프로필 크기 <input type="range" id="cp_av" min="24" max="72" step="2" value="${UI.av || 40}"><b id="cp_av_v">${UI.av || 40}px</b></label>
  <div class="sec">내 말 (모두에게 보인다 · 이제부터 보내는 줄에)</div>
  ${[
    ['tc', '글자색', '#111111'],
    ['nc', '닉네임 색', '#ffffff'],
    ['bc', '말풍선 색', '#ffffff']
  ]
    .map(
      ([k, l, dv]) =>
        `<label>${l} <input type="color" id="cp_${k}" value="${y[k] || dv}"><label class="small"><input type="checkbox" id="cp_${k}_on" ${y[k] ? 'checked' : ''}> 쓰기</label></label>`
    )
    .join('')}
  <div class="cpv"><div class="msg chat"><div class="av"></div><div class="bub" id="cp_pv"><span class="who" id="cp_pvw">${esc(ST.name || '나')}</span>미리보기 — 이렇게 보인다</div></div></div>
  <div class="row"><button class="btn sm ghost" id="cp_reset">원래대로</button><span class="sp"></span><button class="btn sm pri" id="cp_ok">저장</button></div></div>`);
    const g = id => $('#' + id, md);
    const rd = () => {
      const o = {};
      for (const k of ['tc', 'nc', 'bc']) if (g('cp_' + k + '_on').checked) o[k] = g('cp_' + k).value;
      return o;
    };
    const pv = () => {
      const a = styAttr({ sty: rd() });
      g('cp_pv').setAttribute('style', a.bub);
      g('cp_pvw').setAttribute('style', a.who);
      g('cp_fs_v').textContent = g('cp_fs').value + 'px';
      g('cp_av_v').textContent = g('cp_av').value + 'px';
      UI.chat = +g('cp_fs').value;
      UI.av = +g('cp_av').value;
      applyUi();
    };
    md.querySelectorAll('input').forEach(i => {
      i.oninput = pv;
      i.onchange = pv;
    });
    ['tc', 'nc', 'bc'].forEach(k =>
      g('cp_' + k).addEventListener('input', () => {
        g('cp_' + k + '_on').checked = true;
        pv();
      })
    );
    pv();
    g('cp_reset').onclick = () => {
      for (const k of ['tc', 'nc', 'bc']) g('cp_' + k + '_on').checked = false;
      g('cp_fs').value = UI_DEF.chat;
      g('cp_av').value = UI_DEF.av;
      pv();
    };
    g('cp_ok').onclick = () => {
      try {
        localStorage.setItem('om_chatsty', JSON.stringify(rd()));
        localStorage.setItem('om_ui', JSON.stringify(UI));
      } catch (e) {}
      closeModal();
      toast('채팅 설정을 저장했다');
      LOGV++;
      renderLog && renderLog();
    };
  }
  /* 11-29 망령 「/령주 로 화면에만 띄워봐」: 지금 말하는 이(플레이어는 제 자리, GM 은 고른 화자)의 이름으로 령주 연출을 모두에게 띄운다. */
  /* 11-29 망령 「메츠, 서서, 아주르에게 어울리는 령주 패턴」: 이름에 이 글이 들어 있으면 그 마스터의 문양 (cutin.js SEAL_SHAPES 의 이름). 없으면 공용 문양 npc (NPC · 표에 없는 마스터) */
  const SEAL_SHAPE_OF = [
    [/메츠|레나페/, 'metz'],
    [/서서/, 'seoseo'],
    [/아주르|이오나/, 'azure']
  ];
  function sealShapeOf(name) {
    const hit = SEAL_SHAPE_OF.find(row => row[0].test(String(name || '')));
    return hit ? hit[1] : 'npc';
  }
  /* 12-27 망령 「3획이었다가 다시 충전하기 전까지는 자동으로 바로바로 사라지게」: 남은 획은 마스터 시트의 sealLeft (없으면 3획).
     세는 것은 마스터만 — 자리에 앉은 트레이너 · SEAL_SHAPE_OF 에 문양이 있는 트레이너. 그 밖(NPC · GM)은 무제한이라 늘 3획으로 뜬다 */
  const SEAL_MAX = 3;
  const sealLeftOf = master => (master.sealLeft == null ? SEAL_MAX : Math.max(0, Math.min(SEAL_MAX, +master.sealLeft || 0)));
  function sealMasterOf(char) {
    const trainers = (ST.state.roster || {}).trainers || {};
    if (!char || char.kind === 'pm') return null;
    const id = trainers[char.id] ? char.id : Object.keys(trainers).find(k => trainers[k].name === char.name);
    if (!id) return null;
    const counted = !!(ST.state.seats || {})[id] || id === ST.seat || sealShapeOf(trainers[id].name) !== 'npc';
    return counted ? Object.assign({}, trainers[id], { id }) : null;
  }
  const sealSave = (master, left) => set(['roster', 'trainers', master.id, 'sealLeft'], left);
  function sealSpeaker() {
    const key = ST.role === 'gm' ? ST.chatAs || 'gm' : ST.seat;
    const R = window.OM_RP_UI;
    return R && R.charOf ? R.charOf(key) : null;
  }
  function commandSeal() {
    if (!ST.role) return toast('/령주 는 자리에 앉은 사람만');
    if (!window.OM_CUTIN || !window.OM_CUTIN.seal) return;
    const char = sealSpeaker();
    const gmSelf = ST.role === 'gm' && (ST.chatAs || 'gm') === 'gm';
    const name = gmSelf ? '' : char ? char.name : ST.name;
    const master = sealMasterOf(char);
    const left = master ? sealLeftOf(master) : SEAL_MAX;
    if (!left) return toast(`${name}: 남은 령주가 없다 — GM 이 「/령주 충전 ${name}」 하면 다시 3획`);
    if (master) sealSave(master, left - 1);
    window.OM_CUTIN.seal({ name, use: 1, left, shape: sealShapeOf(name) });
    if (master) toast(`${name}: 남은 령주 ${left - 1}획`);
  }
  /* 12-29 망령 「GM 이라 PL 령주를 테스트할 수 없는데 테스트용 령주」: 「/령주 시험 [이름]」 은 그 이름의 문양으로 제 화면에만 띄운다.
     획은 이 창에서만 세고(새로고침하면 3획) 마스터의 진짜 획은 건드리지 않는다. 「/령주 시험 충전」 = 다시 3획 */
  let sealTestLeft = SEAL_MAX;
  function commandSealTest(name) {
    if (ST.role !== 'gm') return toast('/령주 시험 은 GM 만');
    if (name === '충전') {
      sealTestLeft = SEAL_MAX;
      return toast(`시험용 령주: 남은 ${SEAL_MAX}획`);
    }
    if (!sealTestLeft) return toast('시험용 령주: 남은 획이 없다 — 「/령주 시험 충전」 하면 다시 3획');
    window.OM_CUTIN.seal({ name: name || '시험', use: 1, left: sealTestLeft, shape: sealShapeOf(name) }, true);
    sealTestLeft -= 1;
    toast(`시험용 령주: 남은 ${sealTestLeft}획 (나만 보임)`);
  }
  /* GM 만: 「/령주 충전 [이름] [획]」 = 더하기(획을 안 쓰면 3획으로 가득) · 「/령주 지정 [이름] 획」 = 남은 획을 그 수로. 이름을 안 쓰면 지금 화자 */
  function commandSealFill(verb, rest) {
    if (ST.role !== 'gm') return toast(`/령주 ${verb} 은 GM 만`);
    const m = rest.trim().match(/^(.*?)\s*(?:(?<!\S)(\d)획?)?$/);
    const count = m[2] == null ? null : +m[2];
    if (verb === '지정' && count == null) return toast('몇 획으로 할지 — /령주 지정 이름 1');
    const named = Object.values((ST.state.roster || {}).trainers || {}).filter(t => m[1] && String(t.name || '').includes(m[1]));
    const found = named.find(t => t.name === m[1]) || named[0];
    const master = sealMasterOf(m[1] ? found : sealSpeaker());
    if (!master) return toast('령주를 세는 마스터가 아니다 — /령주 충전 이름 (NPC 는 무제한)');
    const next = verb === '지정' ? count : count == null ? SEAL_MAX : sealLeftOf(master) + count;
    const left = Math.min(SEAL_MAX, next);
    sealSave(master, left);
    toast(`${master.name}: 남은 령주 ${left}획`);
  }
  async function sendChat() {
    const inp = $('#chatIn');
    let t = inp.value.trim();
    if (!t) return;
    LOGMINE = Date.now();
    /* 12-21 톡 탭에서는 휴대폰 문자로 보낸다 */
    const talked = window.OM_TALK ? window.OM_TALK.send(t) : '';
    if (talked) {
      if (talked === 'sent') inp.value = '';
      return;
    }
    const SY = chatSty();
    const ch = Object.assign(CHAN.cur === 'o' ? { ch: 'ooc' } : {}, Object.keys(SY).length ? { sty: SY } : {});
    const nf = CHAN.cur === 'o' ? {} : { nf: 1 };
    inp.value = '';
    if (window.OM_RP_UI && window.OM_RP_UI.typingStop) window.OM_RP_UI.typingStop();
    try {
      let m;
      /* 11-08 망령 「배틀 때도 스탠딩 표정 · 감정 아이콘」: 세션 탭 줄은 「@표정 "대사"」 · 「!감정 대사」를 읽는다 (rp_ui linePrep) — PX = {sx, em} */
      let PX = {};
      if (!t.startsWith('/') && CHAN.cur !== 'o' && ST.role && window.OM_RP_UI && window.OM_RP_UI.linePrep) {
        const kk = ST.role === 'gm' ? ST.chatAs || 'gm' : ST.chatAs && ST.chatAs.startsWith('pm:') ? ST.chatAs : ST.seat;
        const r = await window.OM_RP_UI.linePrep(t, kk);
        if (!r) return;
        t = r.t;
        PX = r.X || {};
      }
      if ((m = t.match(/^\/r(?:oll)?\s+(.+)$/i))) {
        /* 11-04 망령: 「/r 1d10 활솜씨 판정」처럼 식 뒤에 붙인 글은 메모로 — 앞에서부터 굴릴 수 있는 만큼이 식 */ const W = m[1].trim().split(/\s+/);
        let r = null,
          k = W.length;
        for (; k > 0; k--) {
          r = roll(W.slice(0, k).join(' '));
          if (r) break;
        }
        if (!r) return toast('주사위 식을 모르겠다 (예: 1d100, 2d6+3 · 뒤에 메모를 붙여도 된다)');
        const ex = W.slice(0, k).join(' '),
          memo = W.slice(k).join(' ');
        await DBS().addLog(
          ST.room,
          ST.secret,
          'dice',
          ST.name,
          Object.assign({ t: `${ex} → ${r.text} = ${r.total}${memo ? '  · ' + memo : ''}`, total: r.total }, ch)
        );
      } else if ((m = t.match(/^\/gr(?:oll)?\s+(.+)$/i))) {
        if (ST.role !== 'gm') return toast('/gr 는 GM 의 비밀 굴림 — 플레이어는 /r 로 굴려 줘');
        const r = roll(m[1]);
        if (!r) return toast('주사위 식을 모르겠다 (예: 1d100, 2d6+3)');
        selfLog(`🎲 비밀 굴림 ${m[1]} → ${r.text} = ${r.total}`, { gr: { e: m[1], x: r.text, n: r.total } });
        toast('비밀 굴림 — 나만 보인다. 줄의 「공개」로 모두에게');
      } /* 11-03: GM 비밀 굴림 */ else if ((m = t.match(/^\/w\s+(\S+)\s+(.+)$/))) {
        const to = resolveSeat(m[1]);
        if (!to) return toast('그런 자리가 없다: ' + m[1]);
        await DBS().addLog(ST.room, ST.secret, 'whisper', ST.name, { t: m[2], to, toName: m[1] });
        pollWhispers();
      } else if ((m = t.match(/^\/as\s+(\S+)\s+(.+)$/))) {
        if (ST.role !== 'gm') return toast('/as 는 GM 만');
        await DBS().addLog(ST.room, ST.secret, 'chat', m[1], { t: m[2], as: m[1], nf: 1 });
      } else if ((m = t.match(/^\/s\s+(.+)$/))) {
        await window.OM_RP_UI.setMyStand(m[1].trim());
      } else if ((m = t.match(/^\/img\s+(\S+)$/))) {
        await DBS().addLog(ST.room, ST.secret, 'chat', ST.name, Object.assign({ t: '', img: m[1] }, ch));
      } else if (/^\/clear$/.test(t)) {
        if (ST.role !== 'gm') return toast('/clear 는 GM 만');
        await DBS().addLog(ST.room, ST.secret, 'chat', ST.name, { t: '', clear: 1 });
      } else if (/^\/령주$/.test(t)) {
        commandSeal();
      } else if ((m = t.match(/^\/령주\s+(충전|지정)(.*)$/))) {
        commandSealFill(m[1], m[2]);
      } else if ((m = t.match(/^\/령주\s+시험(?:\s+(.+))?$/))) {
        commandSealTest((m[1] || '').trim());
      } else if ((m = t.match(/^\/보구(?:\s+(.+))?$/))) {
        /* 12-13 망령 「/보구 (서번트 이름) 하면 미리 설정한 보구 일러스트」: 그림은 「✎ 표정」 창의 보구 칸 (rp_ui nobleFire) */
        if (window.OM_RP_UI && window.OM_RP_UI.nobleFire) window.OM_RP_UI.nobleFire((m[1] || '').trim());
      } else if (t.startsWith('/')) return toast('모르는 명령이야: /r /gr(GM) /w /as /s /img /clear /령주 /보구');
      else {
        /* 12-07 망령 「앞에 나레이션 치고 뒤에 말하는 거 — 복합으로 치면 자동으로 분리」: 세션 탭 줄도 지문 + "대사" 를 나눠 보낸다 (rp_ui splitMixed) */
        const R = window.OM_RP_UI;
        const parts = CHAN.cur !== 'o' && R && R.splitMixed ? R.splitMixed(t, 'auto') : [t];
        for (let i = 0; i < parts.length; i++) {
          const PXi = Object.assign({}, PX);
          if (i) delete PXi.em;
          await postChatLine(parts[i], ch, nf, PXi);
        }
      }
    } catch (e) {
      toast('보내지 못했다: ' + e.message);
    }
  }
  /* 세션 · 잡담 탭 한 줄 저장 — 누구 이름으로 남길지(GM 이 고른 인물 · 좌석의 포켓몬 · 좌석 캐릭터 · 닉) */
  async function postChatLine(t, ch, nf, PX) {
    if (ST.role === 'gm' && CHAN.cur !== 'o' && ST.chatAs && ST.chatAs !== 'gm') {
      const R = window.OM_RP_UI;
      const c = R && R.charOf ? R.charOf(ST.chatAs) : null;
      const nm = c ? c.name : ST.chatAs.replace(/^(npc|as|pm):/, '');
      return DBS().addLog(ST.room, ST.secret, 'chat', nm, Object.assign({ t, as: nm, k: ST.chatAs }, ch, nf, PX));
    } /* GM 이 고른 인물로 · 11-09 망령 「채팅 설정 왜 적용 안 돼?」: 여기만 ch(내 말 색 sty)가 빠져 있었다 */ else if (
      ST.role === 'seat' &&
      CHAN.cur !== 'o' &&
      ST.chatAs &&
      ST.chatAs.startsWith('pm:') &&
      (((ST.state.roster || {}).mons || {})[ST.chatAs.slice(3)] || {}).tid === ST.seat
    ) {
      const m = ST.state.roster.mons[ST.chatAs.slice(3)];
      return DBS().addLog(ST.room, ST.secret, 'chat', m.name, Object.assign({ t, as: m.name, k: ST.chatAs }, ch, nf, PX));
    } /* 10-25: 좌석이 내 포켓몬으로 */ else {
      const tr =
        (CHAN.cur !== 'o' || ST.asPlGm) && ST.role === 'seat'
          ? ((ST.state.roster || {}).trainers || {})[ST.seat] || (B().trainers || {})[ST.seat]
          : null;
      /* 11-02 망령: GM 이 PL 권한으로 앉아 있으면 잡담 탭도 그 자리 캐릭터로 */ const nm = tr && tr.name ? tr.name : ST.name;
      return DBS().addLog(
        ST.room,
        ST.secret,
        'chat',
        nm,
        Object.assign({ t }, ch, nf, tr && tr.name ? { as: nm, k: ST.seat } : {}, ST.role === 'gm' && ST.gmNick ? { gmn: ST.gmNick } : {}, PX)
      );
    } /* 세션 탭: 좌석은 캐릭터 이름으로 · 잡담 탭은 플레이어 닉 */
  }
  function resolveSeat(n) {
    if (n === 'GM' || n === 'gm') return 'gm';
    const seats = ST.state.seats || {};
    for (const k in seats) if (seats[k] && (seats[k].name === n || k === n)) return k;
    const trs = (ST.state.battle || {}).trainers || {};
    for (const k in trs) if (trs[k].name === n) return k;
    return null;
  }
  function roll(expr) {
    const m = String(expr)
      .replace(/\s/g, '')
      .match(/^(\d*)d(\d+)([+-]\d+)?$/i);
    if (!m) return null;
    const n = Math.min(+m[1] || 1, 100),
      f = +m[2],
      mod = +(m[3] || 0);
    if (f < 1) return null;
    const rs = [];
    for (let i = 0; i < n; i++) rs.push(1 + Math.floor(Math.random() * f));
    const total = rs.reduce((a, b) => a + b, 0) + mod;
    return { total, text: '[' + rs.join(',') + ']' + (mod ? (mod > 0 ? '+' : '') + mod : '') };
  }
  /* 12-05 망령 「로그에 엑스트라는 이미지가 안 나온다」: 엑스트라 실루엣은 웹툴 안의 상대 주소(img/extra/…)라
    저장한 로그 HTML · 로그 정리기에서 그림을 못 찾았다 — 로그 · 채팅에 싣는 초상은 절대 주소로 바꿔 준다 */
  function absImg(u) {
    if (!u || /^(https?:|data:|blob:)/i.test(u)) return u || '';
    try {
      return new URL(u, location.href).href;
    } catch (e) {
      return u;
    }
  }
  function avatarOf(r) {
    return absImg(avatarSrc(r));
  }
  function avatarSrc(r) {
    const d = r.data || {};
    if (d.k && window.OM_RP_UI && window.OM_RP_UI.imgOfKey) {
      const u = window.OM_RP_UI.imgOfKey(d.k);
      if (u) return u;
    }
    if (d.as) {
      const tr = Object.values((ST.state.roster || {}).trainers || {}).find(x => x.name === d.as);
      if (tr && tr.image) return tr.image;
      const n = Object.values((ST.state.graph || {}).nodes || {}).find(x => x.name === d.as);
      return (n && n.img) || portraitOf(d.as, '');
    }
    const from = d.from;
    if (from === 'gm') {
      const U = window.OM_RP_UI;
      if (U && U.gmKeyOf && U.imgOfKey) {
        const k = U.gmKeyOf(d.gmn);
        if (k !== 'gm') return U.imgOfKey(k);
      }
      if (d.gmn && isOoc(r)) return '';
      return (ST.state.rp || {}).gmImg || '';
    }
    const b = ST.state.battle || {};
    const ro = ST.state.roster || { trainers: {} };
    const t = (b.trainers || {})[from] || (ro.trainers || {})[from];
    if (t && t.image) return t.image;
    return '';
  }
  /* 나만 보는 로그 (10-24 망령): 시트 · 상세 창에서 소지품을 착용 · 교체 · 뗀 줄은 서버에 남기지 않고 이 브라우저에만 (방마다 50줄까지 기억) */
  const SELFK = () => 'om_selflog_' + (ST.room || '');
  let SELFLOG = null;
  function selfRows() {
    if (SELFLOG && SELFLOG.room === ST.room) return SELFLOG.rows;
    let rows = [];
    try {
      rows = JSON.parse(localStorage.getItem(SELFK()) || '[]') || [];
    } catch (e) {}
    SELFLOG = { room: ST.room, rows };
    return rows;
  }
  /* 10-28 망령: 혼자 소지품을 여럿 바꾸면 줄이 너무 많다 — 그 사이 다른 로그가 없고 5분 안이면 소지품 줄은 한 줄로 합친다 (같은 포켓몬은 마지막 것만) */
  const ITEM_RX = /^(?!⚠|【)(.+?) (소지품\d?.*)$/;
  function selfLog(t, extra) {
    const rows = selfRows();
    t = String(t);
    const id = (ST.lastLogId || 0) + 0.5,
      now = Date.now();
    const m = t.match(ITEM_RX),
      last = rows[rows.length - 1];
    if (m && last && last.id === id && last.data && Array.isArray(last.data.it) && now - Date.parse(last.at) < 5 * 60e3) {
      const it = last.data.it.filter(x => x[0] !== m[1]);
      it.push([m[1], m[2]]);
      last.data = {
        it,
        t:
          it.length > 1
            ? '소지품 — ' + it.map(([n, x]) => n + ' ' + x.replace(/^소지품 → /, '').replace(/ \(시트\)$/, '')).join(' · ')
            : it[0][0] + ' ' + it[0][1]
      };
      last.at = new Date().toISOString();
      try {
        localStorage.setItem(SELFK(), JSON.stringify(rows));
      } catch (e) {}
      return renderLog(true);
    }
    rows.push({
      id: extra ? id + Math.random() * 1e-3 : id,
      kind: 'self',
      at: new Date().toISOString(),
      data: Object.assign(m ? { t, it: [[m[1], m[2]]] } : { t }, extra || {})
    });
    while (rows.length > 50) rows.shift();
    try {
      localStorage.setItem(SELFK(), JSON.stringify(rows));
    } catch (e) {}
    renderLog(true);
  }
  /* 10-26 망령: 같은 소지품은 한 파티에 하나만 — 겹치면 [[소지품, [포켓몬 이름…]]] */
  function dupItems(mons) {
    const by = {};
    for (const m of mons || []) {
      const it = String((m && m.item) || '').trim();
      if (!it) continue;
      (by[it] = by[it] || []).push(m.name || m.id);
    }
    return Object.entries(by).filter(([k, v]) => v.length > 1);
  }
  /* 11-06 망령 「블로커 무화열매 · 마제망토, 에이스 마제망토 — 착용할 때 경고 · 같은 계열도」: 룰북 「소지품 제약」 (제작기 pokeChecks 와 같은 표).
   역할 = 역할 포텐셜(m.role) + 같은 계열(fx roleFams — 하이 블로커 · 타이트엔드 = 블로커, 서브 에이스 = 에이스, 어시스트 · 옵저버 … = 서포터). 막지는 않고 묻는다 (포텐셜로 풀린 경우) */
  const ITEM_BAN_ALL = ['생명의구슬', '구애머리띠', '구애안경', '구애스카프', '돌격조끼'];
  const ITEM_BAN_ROLE = {
    에이스: ['생명의구슬', '구애머리띠', '구애안경', '진화의휘석', '마제망토'],
    블로커: ['무화열매', '마제망토', '진화의휘석'],
    서포터: ['돌격조끼']
  };
  function itemBanWhy(m, n) {
    n = String(n || '').trim();
    if (!n || !m) return '';
    const out = [];
    if (ITEM_BAN_ALL.includes(n)) out.push('공통 금지 소지품');
    const r = String(m.role || '')
      .replace(/『|』/g, '')
      .trim();
    if (r) {
      const FX = window.OM_FX;
      const fams = new Set([r, ...(FX && FX.roleFams ? FX.roleFams(r) : [])]);
      for (const f of fams)
        if ((ITEM_BAN_ROLE[f] || []).includes(n)) {
          out.push(`『${f}』 금지 소지품${f !== r ? ` (『${r}』 = ${f} 계열)` : ''}`);
          break;
        }
    }
    return out.length ? `⚠ ${m.name || ''} 「${n}」 — ${out.join(' · ')} (룰북 「소지품 제약」)` : '';
  }
  function itemOk(m, n) {
    const w = itemBanWhy(m, n);
    return !w || confirm(w + '\n포텐셜 등으로 풀린 경우가 아니면 낄 수 없다. 그래도 낄까?');
  }
  function dupItemText(name, d) {
    return `⚠ ${name} — 같은 소지품이 겹친다 (한 파티에 하나만): ${d.map(([it, ns]) => `「${it}」 ${ns.join(' · ')}`).join(' / ')}`;
  }
  /* 이 창의 GM 을 가리는 열쇠: 로그인 계정 id, 없으면 GM 닉네임 (둘 다 없으면 '' — 구분하지 않음) */
  function acctKey() {
    const a = ACCT.get();
    if (a && a.uid) return 'u:' + a.uid;
    return ST.gmNick ? 'n:' + ST.gmNick : '';
  }
  /* 소지품 줄만 나만 보는 로그로, 나머지는 모두에게 */
  function splitLog(name, L, kind) {
    const it = L.filter(x => /^소지품/.test(x)),
      rest = L.filter(x => !/^소지품/.test(x));
    if (rest.length) sysLog(`${name} ${rest.join(' · ')}`, kind || 'battle');
    if (it.length) selfLog(`${name} ${it.join(' · ')}`);
  }
  /* 채팅 고정 (10-24 망령): 켜 두면 새 글이 와도 스크롤을 그대로 둔다 — 고정 단추에 새 글 표시만 */
  /* 10-25 망령: 채팅창은 처음 들어올 때만 맨 아래로. 그 뒤로는 끌어내리지 않는다 — 맨 아래를 보고 있을 때만 새 글을 따라가고, 위를 읽는 중이면 「↓ 새 글」만 띄운다. 내가 보낸 글은 따라간다 */
  var LOGNEW = false,
    LOGMINE = 0;
  const LOGMAX = 400;
  let LOGV = 0; /* LOGV 를 올리면 다음 renderLog 는 전부 다시 그린다 (채팅 설정 · 아바타처럼 지난 줄 모양이 바뀔 때) */
  var LOGPIN = (() => {
    try {
      return localStorage.getItem('om_logpin') === '1';
    } catch (e) {
      return false;
    }
  })();
  /* 같은 GM 이 두 창(또는 두 기기)에서 방을 열고 있으면 자동 공개 같은 배틀 로그가 거의 동시에 두 번 들어온다 (10-26 FFA 시험) — 같은 사람 · 같은 글 · 4초 안이면 한 번만 보인다 */
  /* 12-12 망령 「메세지를 수정, 편집할 수 있는 기능」: 고친 글 · 지움은 새 로그 줄 {edit: 원래 줄 id, t} · {edit, del: 1} 로 남긴다 (서버의 원래 줄은 그대로).
     읽어 들일 때 원래 줄에 덮어쓰고 고침 줄은 버린다 — 채팅 · 무대 · 로그 저장 · 노트 보내기가 모두 고친 글을 본다. 보낸 사람(서버가 적는 from 이 같음) · GM 의 고침만 따른다 */
  const LOG_EDITS = new Map();
  const isLogEdit = r => !!(r && r.kind === 'chat' && r.data && r.data.edit);
  function logEditPut(tgt, e) {
    const d = tgt.data || {};
    if (e.from !== 'gm' && e.from !== d.from) return;
    const orig = d.orig != null ? d.orig : String(d.t || '');
    tgt.data = Object.assign({}, d, e.del ? { t: '', img: '', del: 1 } : { t: String(e.t || '') }, { edited: 1, orig });
  }
  function logEditsIn(rows, base) {
    const out = [];
    for (const r of rows || []) {
      if (!isLogEdit(r)) {
        const p = LOG_EDITS.get(ST.room + '|' + r.id);
        if (p) logEditPut(r, p);
        out.push(r);
        continue;
      }
      const id = +r.data.edit;
      LOG_EDITS.set(ST.room + '|' + id, r.data);
      const tgt = out.find(x => x.id === id) || (base || []).find(x => x.id === id);
      if (tgt) logEditPut(tgt, r.data);
    }
    return out;
  }
  function logEditable(r) {
    const d = r.data || {};
    if (r.kind !== 'chat' || d.bat || d.sms || d.clear || d.del || (!d.t && !d.img)) return false;
    return ST.role === 'gm' || (ST.role === 'seat' && d.from === ST.seat);
  }
  function openLogEdit(id) {
    const row = ST.log.find(x => +x.id === +id);
    if (!row || !logEditable(row)) return;
    const d = row.data || {};
    const m = openModal(`<div class="mhead"><h2>메시지 고치기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <textarea id="ledT" rows="4" style="width:100%;box-sizing:border-box">${esc(d.t || '')}</textarea>
  <div class="small dim" style="margin-top:4px">고친 글은 모두의 채팅 · 무대 · 로그 저장에 보이고 「(수정됨)」이 붙는다. 원래 글은 서버 기록에 남는다.${d.edited ? ' 처음 글: ' + esc(d.orig || '') : ''}</div>
  <div class="row" style="gap:6px;margin-top:8px"><button class="btn pri" id="ledS">저장</button><button class="btn" id="ledD">지우기</button></div>`);
    const send = async extra => {
      try {
        await DBS().addLog(ST.room, ST.secret, 'chat', row.who, Object.assign({ edit: row.id }, isOoc(row) ? { ch: 'ooc' } : {}, extra));
        closeModal();
      } catch (e) {
        toast('고치지 못했다: ' + e.message);
      }
    };
    $('#ledS', m).onclick = () => {
      const t = $('#ledT', m).value.trim();
      if (!t) return toast('빈 글로 두려면 「지우기」');
      if (t === String(d.t || '')) return closeModal();
      send({ t });
    };
    $('#ledD', m).onclick = e => {
      const b = e.currentTarget;
      if (!b.dataset.sure) {
        b.dataset.sure = 1;
        b.textContent = '한 번 더 누르면 지운다';
        return;
      }
      send({ del: 1 });
    };
  }
  function logDup() {
    const seen = [];
    return r => {
      if (r.kind !== 'battle' && !(r.kind === 'chat' && (r.data || {}).bat)) return true;
      const t = String((r.data || {}).t || '');
      if (!t) return true;
      const at = Date.parse(r.at) || 0;
      const hit = seen.find(q => q.t === t && q.w === r.who && Math.abs(at - q.at) < 4000);
      seen.push({ t, w: r.who, at });
      if (seen.length > 6) seen.shift();
      return !hit;
    };
  }
  /* 11-06 망령 「씬 오픈 / 씬 닫기 · 배틀 시작~끝을 구역으로 남기고 구역별로 비우기」
   구역은 로그 줄에서 읽는다: 공지 「[씬 오픈…]」「[씬 전환…]」 → 씬 열기(열려 있으면 앞 씬을 닫고), 「[씬 종료]」 → 씬 닫기,
   「[배틀 개시…]」 · 「시합 개시!」 → 배틀 열기(열려 있으면 그대로), 「[배틀 종료…]」 · 배틀 비우기 줄(data.sec) → 배틀 닫기.
   숨긴 구역: rp.logHide[a]=z (GM) · pub.<좌석>.logHide[a]=z (PL 이 배틀 비우기 때 고른 것) — a~z 사이 줄을 채팅 창에서 숨긴다 (기록은 남는다) */
  function secMark(r) {
    if (!r || !r.data) return null;
    const d = r.data;
    if (d.sec && typeof d.sec === 'object')
      return { k: d.sec.k === 'scene' ? 'scene' : 'battle', op: d.sec.op === 'close' ? 'close' : 'open', n: String(d.sec.n || '') };
    const t = String(d.t || '');
    if (r.kind !== 'sys' && r.kind !== 'battle' && !(r.kind === 'chat' && d.bat)) return null;
    let m;
    if ((m = t.match(/^\[(씬 오픈|씬 시작|씬 전환)\]\s*(.*)$/))) return { k: 'scene', op: 'open', n: m[2].trim(), sw: m[1] === '씬 전환' };
    if (/^\[씬 종료\]/.test(t)) return { k: 'scene', op: 'close' };
    if ((m = t.match(/^\[배틀 개시\]\s*(.*)$/))) return { k: 'battle', op: 'open', n: m[1].trim() };
    if (/^시합 개시!/.test(t)) return { k: 'battle', op: 'open', n: '' };
    if (/^\[배틀 종료\]/.test(t)) return { k: 'battle', op: 'close' };
    return null;
  }
  /* 12-23: 들어올 때 받는 최근 로그에 씬 줄이 없으면(씬을 연 뒤 말이 많이 쌓인 방) 그 앞의 마지막 씬 줄 하나를 ST.sceneMark 로 읽어 둔다 —
     새로고침해도 「씬 종료」 · 배경 단추와 PL 이 바꾼 배경(rpOv)이 남게. 채팅 창에는 그리지 않는다 */
  const isSceneMark = r => (secMark(r) || {}).k === 'scene';
  async function sceneMarkLoad(room) {
    ST.sceneMark = null;
    if (!ST.log.length || ST.log.some(isSceneMark)) return;
    try {
      const mark = (await DBS().getSceneMarks(room, ST.log[0].id)).find(isSceneMark);
      if (!mark || ST.room !== room) return;
      ST.sceneMark = mark;
      renderScene();
    } catch (e) {
      console.warn('[오레마스] 앞의 씬 줄을 읽지 못했다', e);
    }
  }
  /* 로그를 서버에서 지웠을 때(from ~ to) 따로 들고 있던 씬 줄도 버린다 */
  function sceneMarkDrop(from, to) {
    if (ST.sceneMark && ST.sceneMark.id >= from && ST.sceneMark.id <= to) ST.sceneMark = null;
  }
  function logWithMark() {
    const L = ST.log || [];
    const mark = ST.sceneMark;
    return mark && !L.some(r => r.id === mark.id) ? [mark, ...L] : L;
  }
  function logSecs(rows) {
    const L = (rows || logWithMark()).slice().sort((a, b) => a.id - b.id);
    const out = [],
      cur = { scene: null, battle: null };
    for (const r of L) {
      const m = secMark(r);
      if (m) {
        if (m.op === 'open') {
          if (cur[m.k] && m.k === 'battle') {
            if (m.n && !cur[m.k].n) cur[m.k].n = m.n;
            cur[m.k].rows++;
            continue;
          }
          if (cur[m.k]) {
            cur[m.k].z = r.id - 1;
            cur[m.k] = null;
          }
          const s = { k: m.k, a: r.id, z: null, n: m.n || '', at: r.at, zat: null, rows: 0 };
          out.push(s);
          cur[m.k] = s;
        } else if (cur[m.k]) {
          cur[m.k].z = r.id;
          cur[m.k].zat = r.at;
          cur[m.k].rows++;
          cur[m.k] = null;
          continue;
        }
      }
      for (const k of ['scene', 'battle']) if (cur[k]) cur[k].rows++;
    }
    return out;
  }
  function logHides() {
    const o = [];
    const add = (h, who) => {
      if (h && typeof h === 'object')
        for (const a in h) {
          const z = +h[a];
          if (+a > 0) o.push({ a: +a, z: z > 0 ? z : Infinity, who });
        }
    };
    add((ST.state.rp || {}).logHide, 'gm');
    const pub = ST.state.pub || {};
    for (const s in pub) add((pub[s] || {}).logHide, s);
    return o;
  }
  function logHidden(id, H) {
    for (const h of H) if (id >= h.a && id <= h.z) return true;
    return false;
  }
  /* 12-10 08:51 망령 「이런거 ui도 좀 꾸며봐」: 늦게 오는 모듈(아컴호러 탁자의 채팅 카드)이 준비되면 지난 줄도 그 카드로 다시 그린다 */
  function relog() {
    LOGV++;
    renderLog();
  }
  /* 12-14 망령 「로그는 지금처럼 접어서 안 보이되, 그 위를 더 보려면 펴서 볼 수 있게」: 로그 맨 위의 단추 —
     누르면 이 화면에서만 접힌 선(rp.logClearAt) 위를 펴고, 누를 때마다 더 옛 줄을 한 쪽(LOG_OLDER_PAGE)씩 읽어 온다. 읽는 것은 누른 사람뿐 · 「다시 접기」로 되돌린다.
     GM 이 숨긴 구간(logHide)은 펴도 안 보인다 */
  const LOG_OLDER_PAGE = 200;
  const logOlder = { open: false, extra: 0, done: false, busy: false };
  function logOlderReset() {
    Object.assign(logOlder, { open: false, extra: 0, done: false, busy: false });
  }
  function logOlderBar(folded) {
    if (!folded && logOlder.done && !logOlder.open) return '';
    const more = logOlder.done
      ? ''
      : `<button type="button" data-logolder="more">${logOlder.busy ? '읽는 중…' : folded && !logOlder.open ? '▲ 접힌 위쪽 로그 펴 보기' : '▲ 위 로그 더 보기'}</button>`;
    const fold = logOlder.open ? '<button type="button" data-logolder="fold">▼ 다시 접기</button>' : '';
    return more || fold ? `<div class="logolder">${more}${fold}</div>` : '';
  }
  async function logOlderGo(kind) {
    const el = $('#log');
    if (!el || logOlder.busy) return;
    const fromBottom = el.scrollHeight - el.scrollTop;
    if (kind === 'fold') logOlderReset();
    else {
      logOlder.open = true;
      logOlder.busy = true;
      try {
        const oldest = ST.log.reduce((min, r) => (r.kind !== 'self' && +r.id > 0 && +r.id < min ? +r.id : min), Infinity);
        const rows = isFinite(oldest) ? await DBS().getLogBefore(ST.room, oldest, LOG_OLDER_PAGE) : [];
        const have = new Set(ST.log.map(r => r.id));
        const fresh = logEditsIn(
          rows.filter(r => !have.has(r.id)),
          ST.log
        );
        ST.log = fresh.concat(ST.log);
        logOlder.extra += fresh.length;
        if (rows.length < LOG_OLDER_PAGE) logOlder.done = true;
      } catch (e) {
        toast('위 로그를 읽지 못했다: ' + e.message);
      }
      logOlder.busy = false;
    }
    LOGV++;
    renderLog(false);
    el.scrollTop = kind === 'fold' ? el.scrollHeight : Math.max(0, el.scrollHeight - fromBottom);
  }
  function renderLog(scroll) {
    const el = $('#log');
    if (!el) return;
    const top0 = el.scrollTop,
      h0 = el.scrollHeight;
    const near = h0 - top0 - el.clientHeight < 48;
    if (!el._nb) {
      el._nb = 1;
      el.addEventListener(
        'scroll',
        () => {
          if (LOGNEW && el.scrollHeight - el.scrollTop - el.clientHeight < 48) {
            LOGNEW = false;
            const b = el.querySelector('.lognew');
            if (b) b.remove();
          }
        },
        { passive: true }
      );
      el.addEventListener('click', e => {
        const older = e.target.closest('[data-logolder]');
        if (older) return logOlderGo(older.dataset.logolder);
        if (e.target.closest('.lognew')) {
          LOGNEW = false;
          e.target.closest('.lognew').remove();
          el.scrollTop = el.scrollHeight;
        }
      });
    }
    /* 12-21 톡 탭이 켜져 있으면 그 방의 문자를 그린다 */
    if (window.OM_TALK && window.OM_TALK.draw(el, scroll)) return chanDots();
    const foldAt = +(ST.state.rp || {}).logClearAt || 0;
    const cut = logOlder.open ? 0 : foldAt;
    const logMax = LOGMAX + logOlder.extra;
    /* 10-28 망령: 로그를 완전히 지우면(서버가 남기는 「GM 이 로그를 지웠다.」 줄) 이 브라우저에만 있던 「나만 보임」 줄도 그 앞의 것은 버린다 */
    const wipe = ST.log.reduce((a, r) => (r.kind === 'sys' && r.data && r.data.t === 'GM 이 로그를 지웠다.' && r.id > a ? r.id : a), 0);
    if (wipe) {
      const rs = selfRows();
      const k = rs.filter(r => r.id > wipe);
      if (k.length < rs.length) {
        rs.splice(0, rs.length, ...k);
        try {
          localStorage.setItem(SELFK(), JSON.stringify(rs));
        } catch (e) {}
      }
    }
    const SR = CHAN.cur === 'o' ? [] : selfRows().filter(r => r.id > cut);
    /* 11-02 망령 「채팅 렉」: 새 줄이 올 때마다 로그 전체(배틀 카드 포함 수백 줄)를 다시 만들던 것 → 앞부분이 그대로면 새 줄만 뒤에 붙인다.
    화면에는 최근 LOGMAX 줄만 둔다(더 위는 「로그 저장」 · 정리기로). 채널 · 지우기 · 끼워 넣은 줄이 있으면 예전처럼 전부 다시 */
    const HID = logHides();
    const LIST = (SR.length ? ST.log.concat(SR).sort((a, b) => a.id - b.id) : ST.log)
      .filter(logDup())
      .filter(r => r.kind === 'self' || (r.id > cut && !(HID.length && logHidden(r.id, HID)) && (CHAN.cur === 'o' ? isOoc(r) : !isOoc(r))));
    const KEY = [
      CHAN.cur,
      cut,
      ST.role,
      ST.seat,
      ST.gmNick || '',
      LOGV,
      gmFairOn() ? 'fair' : '',
      HID.map(h => h.a + '-' + h.z)
        .sort()
        .join(',')
    ].join('|');
    const LM = el._lm;
    const app =
      LM &&
      LM.key === KEY &&
      LIST.length >= LM.n &&
      LM.n > 0 &&
      LIST[LM.n - 1].id === LM.last &&
      LIST[0] &&
      LIST[0].id === LM.first &&
      el.querySelector('.msg');
    const rows = app ? LIST.slice(LM.n) : LIST.slice(-logMax);
    el._lm = { key: KEY, n: LIST.length, last: LIST.length ? LIST[LIST.length - 1].id : null, first: LIST.length ? LIST[0].id : null };
    const SO = new Map(),
      SC = new Map();
    if (CHAN.cur !== 'o')
      for (const x of logSecs(ST.log)) {
        SO.set(x.a, x);
        if (x.z) SC.set(x.z, x);
      }
    const HTML = rows
      .map(r => {
        const h = logRowHTML(r);
        const so = SO.get(r.id),
          sc = SC.get(r.id);
        if (!so && !sc) return h;
        const lab = x => (x.k === 'scene' ? '씬' : '배틀') + (x.n ? ' · ' + esc(x.n) : '');
        if ((r.data || {}).sec && sc && !so)
          return `<div class="logsec ${sc.k} close"><span>▲ ${lab(sc)} 끝</span><i>${esc(String((r.data || {}).t || ''))}</i></div>`;
        return (
          (so ? `<div class="logsec ${so.k} open"><span>▼ ${lab(so)}</span></div>` : '') +
          h +
          (sc && secMark(r) && secMark(r).op === 'close' ? `<div class="logsec ${sc.k} close"><span>▲ ${lab(sc)} 끝</span></div>` : '')
        );
      })
      .join('');
    /* 12-16 망령 「채팅창에도 보이게」: rp_ui bgmLogLine 이 남긴 「♪ 곡」 줄 — 그룹은 흐리게 */
    function bgmRowHTML(b) {
      const g = String(b.group || '').trim();
      return `<div class="msg sys bgmln"><div class="bub">♪ <b>${esc(b.title || 'BGM')}</b>${g ? ` <small>${esc(g)}</small>` : ''}</div></div>`;
    }
    function logRowHTML(r) {
      const d = r.data || {};
      const k = r.kind === 'chat' && d.bat ? d.bat : r.kind;
      const t = fmtTime(r.at);
      if (k === 'self')
        return `<div class="msg sys self"><div class="bub">${esc(d.t)} <span class="selftag">나만 보임</span>${d.gr ? (d.gr.pub ? ' <span class="selftag">공개함</span>' : ` <button type="button" class="btn xs" data-grpub="${r.id}" title="같은 결과를 모두에게 로그로">공개</button>`) : ''}</div></div>`;
      /* 11-07 망령: 등장 때 저절로 걸린 상시류 줄 (sysLog extra.gmPriv → GM 귓속말) — GM 에게만 흐리게 「GM 전용」 + 「출력」(같은 내용을 공개 배틀 로그로 · 낸 줄은 data.fromPriv 로 이어 「출력함」) */
      if (k === 'whisper' && !wVis(d)) return '';
      if (k === 'whisper' && (d.gmPriv || (d.priv && (d.img || /^【/.test(String(d.t || '')))))) {
        const me = ST.role === 'gm' ? 'gm' : ST.seat;
        if (ST.role !== 'gm' && d.to !== me) return '';
        /* 받는 사람(주인) · GM 만 그린다 — 보낸 쪽이 다른 PL 브라우저여도 */ const card =
          battleCard(d) || sysCard(d) || `<div class="bub">${esc(d.t)}</div>`;
        const done = gmPubDone(r.id);
        return `<div class="msg battle card gmpriv">${card}<div class="gmpbar"><span class="selftag">${d.to === me ? (ST.role === 'gm' && otherGm(d) ? '불러온 GM 만 보임 (다른 GM)' : '나만 보임') : esc(d.toName || d.to) + '만 보임'}</span>${d.conceal ? '<span class="selftag" title="【은폐】 — 「출력」 하기 전에는 다른 사람에게 보이지 않는다">【은폐】</span>' : ''}${done ? '<span class="selftag">출력함</span>' : `<button type="button" class="btn xs" data-gmpub="${r.id}" title="같은 내용을 모두에게 배틀 로그로">출력</button>`}</div><span class="time">${t}</span></div>`;
      }
      if (k === 'sys' && d.bgm && d.bgm.src) return bgmRowHTML(d.bgm);
      const trip = k === 'sys' || k === 'battle' ? window.OM_TRIPLOG.line(d) || window.OM_TRIPLOG.rest(d) : '';
      if (trip) return `<div class="msg sys trip">${trip}<span class="time">${t}</span></div>`;
      if (k === 'sys') return `<div class="msg sys"><div class="bub">${esc(d.t)}</div></div>`;
      if (k === 'chat' && d.clear) return `<div class="msg sys"><div class="bub">무대를 비웠다</div></div>`;
      if (k === 'chat' && d.sms) return '';
      if (k === 'chat' && !d.t && !d.img) return '';
      if (k === 'dice' && !isOoc(r) && window.OM_SKILL_UI && window.OM_SKILL_UI.rollCard) {
        const c = window.OM_SKILL_UI.rollCard(r);
        if (c) return `<div class="msg battle card">${c}<span class="time">${t}</span></div>`;
      } /* 10-29 망령: 스킬 체크 굴림 · 묘수 · 커버 줄은 카드로 */
      if (k === 'battle') {
        const card = battleCard(d);
        if (card) return `<div class="msg battle card">${card}<span class="time">${t}</span></div>`;
        const sc = sysCard(d);
        if (sc) return `<div class="msg battle sysc">${sc}<span class="time">${t}</span></div>`;
      }
      const mine =
        (ST.role === 'gm' && d.from === 'gm' && !d.as && (!d.gmn || d.gmn === ST.gmNick)) ||
        (ST.role === 'seat' && d.from === ST.seat && (!d.as || d.k === ST.seat));
      const who = k === 'whisper' ? `${esc(r.who)} → ${esc(d.toName || d.to)}` : esc(chatName(r));
      const av = avatarOf(r);
      const lf = k === 'chat' && !isOoc(r) ? lineFmt(d) : { narr: false, text: String(d.t || '') };
      const sa = styAttr(d);
      const ed = d.edited ? '<span class="ledited" title="고친 메시지">(수정됨)</span>' : '';
      const eb = logEditable(r) ? `<button type="button" class="ledit" data-ledit="${r.id}" title="고치기 · 지우기">✎</button>` : '';
      return `<div class="msg ${k} ${mine ? 'me' : ''} ${lf.narr ? 'narr' : ''}${k === 'chat' && !isOoc(r) && !lf.narr ? toneClassOf(d) : ''}"><div class="av" style="${av ? `background-image:url('${cssu(av)}')` : ''}"></div><div class="bub" style="${sa.bub}"><span class="who" style="${sa.who}">${who}</span>${d.img ? `<a href="${esc(d.img)}" target="_blank" rel="noopener"><img class="cimg${k === 'whisper' ? ' wsm' : ''}" src="${esc(d.img)}" alt=""></a>` : ''}${lf.narr ? narrQ(lf.text) : esc(lf.text)}${ed}</div><span class="time">${t}</span>${eb}</div>`;
    }
    if (app) {
      if (HTML) {
        const nb = el.querySelector('.lognew');
        if (nb) nb.remove();
        el.insertAdjacentHTML('beforeend', HTML);
        let k = el.querySelectorAll(':scope>.msg').length - logMax;
        while (k-- > 0) {
          const f = el.querySelector(':scope>.msg');
          if (!f) break;
          let q = f.previousElementSibling;
          while (q && q.classList.contains('logsec')) {
            const pq = q.previousElementSibling;
            q.remove();
            q = pq;
          }
          f.remove();
        }
      }
    } else el.innerHTML = logOlderBar(foldAt > 0) + HTML;
    el.querySelectorAll('[data-ledit]').forEach(bt => (bt.onclick = () => openLogEdit(bt.dataset.ledit)));
    el.querySelectorAll('[data-grpub]').forEach(
      bt =>
        (bt.onclick = async () => {
          const rows = selfRows();
          const row = rows.find(x => String(x.id) === bt.dataset.grpub);
          if (!row || !row.data.gr || row.data.gr.pub) return;
          const g = row.data.gr;
          try {
            await DBS().addLog(ST.room, ST.secret, 'dice', ST.name, { t: `${g.e} → ${g.x} = ${g.n} (GM 비밀 굴림 공개)`, total: g.n, gr: 1 });
            g.pub = 1;
            try {
              localStorage.setItem(SELFK(), JSON.stringify(rows));
            } catch (e) {}
            LOGV++;
            renderLog(true);
          } catch (e) {
            toast('공개하지 못했다: ' + e.message);
          }
        })
    ); /* 11-03: 비밀 굴림 공개 */
    el.querySelectorAll('[data-gmpub]').forEach(
      bt =>
        (bt.onclick = async () => {
          const id = +bt.dataset.gmpub;
          const row = ST.log.find(x => +x.id === id);
          if (!row || !row.data || gmPubDone(id)) return;
          bt.disabled = true;
          const d = Object.assign({}, row.data);
          ['t', 'to', 'toName', 'priv', 'gmPriv', 'bat', 'from'].forEach(q => delete d[q]);
          try {
            await sysLog(row.data.t, row.data.bat || 'battle', Object.assign(d, { privDone: 1, fromPriv: id }));
            GMPUB.add(id);
            LOGV++;
            renderLog(true);
          } catch (e) {
            bt.disabled = false;
            toast('출력하지 못했다: ' + e.message);
          }
        })
    ); /* 11-07: GM 전용 상시류 줄 출력 */
    el.querySelectorAll('[data-lmid]').forEach(
      bt =>
        (bt.onclick = () => {
          if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.action)
            window.OM_BATTLE_UI.action({
              act: 'pots',
              mid: bt.dataset.lmid,
              only: String(bt.dataset.lnm || '')
                .split('|')
                .filter(Boolean)
            });
        })
    );
    if (!el.innerHTML && CHAN.cur === 'o')
      el.innerHTML = '<div class="msg sys"><div class="bub">잡담 창 — 여기서 한 말은 세션 로그·무대에 나오지 않는다</div></div>';
    chanDots();
    const follow = scroll === 'force' || (!LOGPIN && scroll !== false && (near || Date.now() - LOGMINE < 5000));
    if (follow) {
      LOGNEW = false;
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTop = top0;
      if (el.scrollHeight > h0 + 2 && scroll !== false) {
        if (LOGPIN) {
          const pn = $('#pinLog');
          if (pn) pn.classList.add('new');
        } else LOGNEW = true;
      }
      if (LOGNEW && !LOGPIN) {
        const ob = el.querySelector('.lognew');
        if (ob) ob.remove();
        el.insertAdjacentHTML('beforeend', '<button type="button" class="lognew">↓ 새 글</button>');
      }
    }
  }

  /* ── 조각 05_drag.js — 끌어 옮기기 (토큰 · 카드 공용) ── */
  /* 12-21 망령 「웹툴쪽 조작 자유도도 개선해둬」: 시노비 토큰 · 포켓몬 카드를 끌어서 옮긴다. 화면이 다시 그려져도 끊기지 않게 문서 전체에서 한 번만 듣는다.
     bindDrag({ from, touch, pick, over, drop })
       from  잡을 수 있는 요소(선택자) · touch 손가락으로도 끄는지(그 요소에 css touch-action:none 이 있어야 한다)
       pick(el) → 끌 것(아무 값) 또는 null(못 끄는 것) · over(x, y, 끌 것) → { mark: 밝힐 요소, to: 놓을 자리 } 또는 null · drop(끌 것, 놓을 자리)
     6px 넘게 움직여야 끌기로 친다 — 그냥 누르면 원래 누르기 그대로 */
  const DRAG = { kinds: [], now: null };
  const DRAG_START = 6;
  const bindDrag = kind => DRAG.kinds.push(kind);
  function dragPress(e) {
    if (e.button !== 0 || !e.isPrimary || DRAG.now) return;
    if (e.target.closest('button,input,select,textarea,a,label')) return;
    const kind = DRAG.kinds.find(k => (e.pointerType !== 'touch' || k.touch) && e.target.closest(k.from));
    if (!kind) return;
    const el = e.target.closest(kind.from);
    const what = kind.pick(el);
    if (what) DRAG.now = { kind, el, what, id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null, spot: null };
  }
  function dragGhost(d) {
    const box = d.el.getBoundingClientRect();
    d.ghost = d.el.cloneNode(true);
    d.ghost.classList.add('dragghost');
    Object.assign(d.ghost.style, { width: box.width + 'px', height: box.height + 'px', left: '0', top: '0', margin: '0' });
    d.dx = d.x - box.left;
    d.dy = d.y - box.top;
    document.body.appendChild(d.ghost);
    document.body.classList.add('dragging');
  }
  function dragMove(e) {
    const d = DRAG.now;
    if (!d || e.pointerId !== d.id) return;
    if (!d.ghost && Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_START) return;
    if (!d.ghost) dragGhost(d);
    d.ghost.style.transform = `translate(${e.clientX - d.dx}px,${e.clientY - d.dy}px)`;
    if (d.spot) d.spot.mark.classList.remove('dragover');
    d.spot = d.kind.over(e.clientX, e.clientY, d.what);
    if (d.spot) d.spot.mark.classList.add('dragover');
  }
  function dragStop() {
    const d = DRAG.now;
    DRAG.now = null;
    if (!d || !d.ghost) return null;
    d.ghost.remove();
    document.body.classList.remove('dragging');
    if (d.spot) d.spot.mark.classList.remove('dragover');
    return d;
  }
  /* 끌고 나서 손을 떼면 따라오는 click 은 삼킨다(토큰 누르기 = 화자 바꾸기, 카드 누르기 = 상세) */
  function dragDrop(e) {
    if (!DRAG.now || e.pointerId !== DRAG.now.id) return;
    const d = dragStop();
    if (!d) return;
    const eat = ev => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', eat, true), 60);
    if (d.spot) d.kind.drop(d.what, d.spot.to);
  }
  document.addEventListener('pointerdown', dragPress);
  document.addEventListener('pointermove', dragMove);
  document.addEventListener('pointerup', dragDrop);
  document.addEventListener('pointercancel', dragStop);
  document.addEventListener('keydown', e => e.key === 'Escape' && dragStop());
  document.addEventListener('dragstart', e => DRAG.now && e.preventDefault());
  /* ── 조각 06_scene.js — 씬 · 탭 ── */
  /* ---------- 씬 ---------- */
  /* 12-01 망령 「웹툴 방을 시노비가미로도」: 방 설정 「시노비가미 방」(rp.sys = 'sg')이면 배틀 탭 자리에 플롯 배틀(js/sg_room.js)이 뜬다 */
  const sgRoom = () => ((ST.state || {}).rp || {}).sys === 'sg';
  /* 12-01 망령 「사이클이나 장면 주인은 RP 쪽에서 보거나 조정할 수 있어야지」: 룰 시스템 방이면 RP 화면 맨 위에 장면 띠(그 모듈의 rpBar)를 얹는다.
     표 = rp.sys → RP 화면에 만드는 칸들. 룰이 바뀌면 남의 칸은 걷는다 (01-03 카미가카리의 씬 띠도 같은 자리) */
  const SYS_RP = { sg: '.sgb-rpbar,.sgb-rpcards', kg: '.kgr-rpbar,.kgr-rpcards' };
  function sysRpBar(el) {
    const { sys } = ST.state.rp || {};
    Object.keys(SYS_RP)
      .filter(key => key !== sys)
      .forEach(key => el.querySelectorAll(SYS_RP[key]).forEach(x => x.remove()));
    if (sys !== 'sg') el.querySelectorAll('.sgb-on').forEach(x => x.classList.remove('sgb-on'));
    if (!SYS_RP[sys]) return;
    const [module, global] = SYS_BATTLE[sys];
    const first = !window[global];
    ensure(module).then(
      () => {
        if (first) renderLog();
        if (VIEW === 'rp' && (ST.state.rp || {}).sys === sys) window[global].rpBar(el);
      },
      () => {}
    );
  }

  /* 12-09 망령 「시노비가미처럼 웹툴에 아캄호러 방 설정」: 배틀 탭 자리를 다른 화면이 차지하는 룰 시스템 표 — rp.sys → [늦게 부르는 모듈, 그 모듈의 전역, 탭 이름, 넓게 쓰는가].
     표에 없는 값(망켓몬)은 원래 배틀 화면.
     12-09 망령 「채팅창을 좀 위로 올리고 보드를 좌우 넓게 쓰는 게 나을 수도」: 「넓게」인 화면은 넓은 창에서 채팅 창을 오른쪽 위에 짧게 띄우고 판이 폭을 다 쓴다(body.v-wide · css/app.css 끝) */
  const SYS_BATTLE = {
    sg: ['sg', 'OM_SG_UI', '플롯', false],
    mkh: ['mkh', 'OM_MKH_UI', '탁자', true],
    kg: ['kg', 'OM_KG_UI', '전투지대', false]
  };
  const sysBattle = () => SYS_BATTLE[((ST.state || {}).rp || {}).sys] || null;
  /* 12-13 (웹툴 피드백) 「시트 탭도 푸키먼의 기능이 그대로 · 전당은 전투 결과 정리용으로」: 룰 시스템마다 바꿔 그리는 탭 — 탭 → [그리는 함수, 탭 이름].
     모듈은 SYS_BATTLE 의 것(시노비 = OM_SG_UI renderSheets · renderHall) */
  /* 12-13 망령 「응. 캘린더는 싸이클 별 선언이랑 결과 기록으로 쓰지?」: 시노비 방의 캘린더 = 사이클 기록(renderCycles) · 던전 탭은 숨긴다(SYS_TABS_OFF) */
  /* 12-14 망령 「시노비는 포켓몬 측에서 남은 기능들의 호환성 문제가 있던데. 아컴호러는 괜찮은지 살펴봐」: 아컴호러 방의 시트 탭 = 조사자(망캄호러 room/web.js),
     던전 · 캘린더 · 전당은 포켓몬 것이라 숨긴다(캠페인 기록지 · 진행 기록은 탁자 메뉴). 위 띠의 포켓몬 단추(스킬 체크 · 도감 · DB · 레디메이드)도 숨긴다(MON_BTNS — body[data-sys]) */
  const SYS_TABS = {
    sg: { sheet: ['renderSheets', '시트'], calendar: ['renderCycles', '사이클 기록'], hall: ['renderHall', '전투 기록'] },
    mkh: { sheet: ['renderSheets', '조사자'] },
    kg: { sheet: ['renderSheets', '시트'] }
  };
  const SYS_TABS_OFF = { sg: ['dungeon'], mkh: ['dungeon', 'calendar', 'hall'], kg: ['dungeon', 'calendar', 'hall'] };
  /* 12-14 망령 「시노비가미도 … 전체적으로 검토하고 개선」: 시노비 방도 위 띠의 포켓몬 단추를 숨긴다 — 판정은 닌자 카드, DB 는 시트 탭의 「시노비 DB」(세션 노트) */
  const MON_BTNS = ['skillBtn', 'dexBtn', 'dbBtn', 'rmBtn'];
  const sysBtnOff = id => !!sysBattle() && MON_BTNS.includes(id);
  const sysTab = k => (SYS_TABS[((ST.state || {}).rp || {}).sys] || {})[k] || null;
  const sysTabOff = k => (SYS_TABS_OFF[((ST.state || {}).rp || {}).sys] || []).includes(k);
  const viewName = (k, n) => (k === 'battle' && sysBattle() ? sysBattle()[2] : sysTab(k) ? sysTab(k)[1] : n);
  function scene() {
    return ST.state.scene || 'rp';
  }
  let VIEW = '';
  let lastScene = '';
  const VIEWS = [
    ['rp', 'RP'],
    ['battle', '배틀'],
    ['dungeon', '던전'],
    ['sheet', '시트'],
    ['graph', '관계도'],
    ['calendar', '캘린더'],
    ['hall', '전당'],
    ['report', '제보'],
    ['guide', '튜토리얼']
  ];
  /* 12-01 15:53 망령 「제보랑 튜토리얼은 일단 지워버려」: 위 띠 탭에서 뺀다 — 화면은 그대로 있어, 다시 넣으려면 이 목록에서 빼면 된다 */
  const VIEWS_OFF = ['report', 'guide'];
  /* ---------- 접속 중인 사람 ---------- */
  /* 12-22 망령 「목표는 무료로 운용하기 · 기능적 하자가 심각해지면 안 돼」(Supabase 실시간 메시지): 25초마다 서로 보내던 인사(창 수의 제곱만큼 메시지)를
    실시간의 접속 표시(presence)로 바꿨다 — 들어올 때 · 나갈 때 · 이름이나 자리가 바뀔 때만 신호가 간다. 12-02 의 「가려 둔 창은 느린 인사」는 필요 없어져 걷음.
    끊긴 사람은 PRES_GRACE_MS 동안 접속으로 본다(소켓이 잠깐 다시 붙는 사이 「접속 아님」으로 보고 배틀이 묻는 자리를 건너뛰지 않게) */
  const PRES = { who: {}, t: null, last: 0, tracked: '', seen: '', twin: false };
  const PRES_GRACE_MS = 30000;
  const HELLO_GAP_MS = 20000;
  const HELLO_TTL_MS = 70000;
  const presAlive = (v, now) => !!v.live || now - v.at < (v.old ? HELLO_TTL_MS : PRES_GRACE_MS);
  function myId() {
    return ST.role === 'gm'
      ? 'gm:' + (ST.vid || (ST.vid = Math.random().toString(36).slice(2, 8)))
      : ST.role === 'seat'
        ? 's:' + ST.seat
        : 'v:' + (ST.vid || (ST.vid = Math.random().toString(36).slice(2, 8)));
  }
  /* 창마다 다른 표 — 같은 자리를 창 둘로 열면 id 가 같아서, 어느 창이 앞인지 이것으로 가른다 */
  const winTag = () => ST.win || (ST.win = Math.random().toString(36).slice(2, 8));
  function presMine() {
    return {
      id: myId(),
      win: winTag(),
      name: ST.role === 'gm' ? ST.gmNick || '' : ST.name || '관전',
      role: ST.role || 'view',
      seat: ST.seat || '',
      ...(ST.role === 'gm' ? { acct: acctKey() } : {})
    };
  }
  function presEntry(p, extra) {
    return Object.assign(
      {
        name: String(p.name || '').slice(0, 30),
        role: ['gm', 'seat', 'view'].includes(p.role) ? p.role : 'view',
        seat: String(p.seat || '').slice(0, 40),
        acct: String(p.acct || '').slice(0, 60),
        at: Date.now()
      },
      extra
    );
  }
  /* 내 접속 표시를 올린다 — 이름 · 자리 · 권한이 바뀌었을 때만 다시(같은 값이면 보내지 않는다). again = 다시 붙은 뒤라 같은 값이어도 */
  function presTrack(again) {
    const mine = presMine();
    const sig = JSON.stringify(mine);
    if (!again && sig === PRES.tracked) return;
    PRES.tracked = sig;
    DBS().presTrack(mine);
  }
  /* 접속 표시 목록이 바뀔 때마다 — 지금 있는 사람은 live, 방금 빠진 사람은 그때부터 PRES_GRACE_MS 만 더 본다.
    같은 창(key)이 이름표만 바꾼 것(관전 → 자리)이면 옛 이름표는 바로 지운다 */
  function onPresence(list) {
    const now = Date.now();
    const here = new Set();
    const keys = new Set(list.map(p => p && p.key));
    PRES.seen = list.map(p => (p && p.id) || '').join('|');
    PRES.twin = list.some(p => p && p.id === myId() && p.win && p.win < winTag());
    for (const p of list) {
      if (!p || !p.id || p.id === myId()) continue;
      const id = String(p.id).slice(0, 40);
      here.add(id);
      PRES.who[id] = presEntry(p, { live: true, key: p.key });
    }
    let left = false;
    for (const [id, v] of Object.entries(PRES.who)) {
      if (!v.live || here.has(id)) continue;
      if (keys.has(v.key)) delete PRES.who[id];
      else PRES.who[id] = Object.assign({}, v, { live: false, at: now });
      left = true;
    }
    drawPresence();
    if (left) setTimeout(drawPresence, PRES_GRACE_MS + 500);
  }
  /* 옛 판 창(12-22 전에 열어 둔 채 새로 고치지 않은 창)은 아직 인사를 보내고 인사로만 남을 본다 — 그 인사가 올 때만 답인사를 해서 서로 보이게 한다(옛 창이 사라지면 저절로 안 보낸다) */
  function onHello(p) {
    if (!p || !p.id || p.id === myId()) return;
    const id = String(p.id).slice(0, 40);
    if (!(PRES.who[id] || {}).live) PRES.who[id] = presEntry(p, { old: true });
    drawPresence();
    const now = Date.now();
    if (now - PRES.last < HELLO_GAP_MS) return;
    PRES.last = now;
    try {
      DBS().broadcast(Object.assign({ t: 'hello', at: now }, presMine()));
    } catch (e) {}
  }
  function presList() {
    const now = Date.now();
    return [
      {
        id: myId(),
        name: ST.role === 'gm' ? ST.gmNick || '' : ST.name || '관전',
        role: ST.role || 'view',
        seat: ST.seat || '',
        acct: acctKey(),
        me: true
      },
      ...Object.entries(PRES.who)
        .filter(([k, v]) => presAlive(v, now))
        .map(([k, v]) => Object.assign({ id: k }, v))
    ];
  }
  /* 12-12 망령 「이거 두번씩 뜨는데」: GM 창이 여럿이면(같은 계정 두 창 · GM 둘) 저절로 도는 GM 처리를 한 창만 — 접속 중인 GM 중 id 가 가장 작은 창 */
  function gmLead() {
    const gms = presList().filter(p => p.role === 'gm');
    if (!gms.length) return true;
    const first = gms.slice().sort((x, y) => (String(x.id) < String(y.id) ? -1 : String(x.id) > String(y.id) ? 1 : 0))[0];
    return !!first.me;
  }
  /* 10-24 망령: 위 띠 접속자는 잘려 보이니, 누르면 전체 목록 창 (내 이름 바꾸기는 그 안에서) */
  function openWho() {
    const list = presList();
    const trs = (ST.state.roster || {}).trainers || {};
    const rk = { gm: 0, seat: 1, view: 2 };
    list.sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || (rk[a.role] ?? 3) - (rk[b.role] ?? 3));
    const m = openModal(
      `<div class="mhead"><h2>접속 중 <span class="small dim" style="font-weight:400">${list.length}명</span></h2><span class="sp"></span><button class="btn sm" data-nick>내 이름 바꾸기</button><button class="btn ghost" data-x>닫기</button></div><div class="wholist">${list.map(x => `<div class="whorow ${x.role} ${x.me ? 'me' : ''}"><span class="whorole">${x.role === 'gm' ? 'GM' : x.role === 'seat' ? 'PL' : '관전'}</span><b>${esc(x.role === 'gm' ? x.name || 'GM' : x.name || '관전')}</b>${x.role === 'seat' && trs[x.seat] ? `<span class="dim small">${esc(trs[x.seat].name)}</span>` : ''}${x.me ? '<span class="whome">나</span>' : ''}</div>`).join('')}</div>`
    );
    const b = m.querySelector('[data-nick]');
    if (b)
      b.onclick = () => {
        closeModal();
        openNick();
      };
  }
  function drawPresence() {
    const el = $('#presence');
    if (!el) return;
    const list = presList();
    const trs = (ST.state.roster || {}).trainers || {};
    const nm = x =>
      x.role === 'gm'
        ? `GM${x.name ? ' <small>' + esc(x.name) + '</small>' : ''}`
        : x.role === 'seat'
          ? `${esc(x.name)}${trs[x.seat] ? ' <small>' + esc(trs[x.seat].name) + '</small>' : ''}`
          : esc(x.name || '관전');
    el.innerHTML = `<span class="pcount" title="${esc(list.map(x => (x.role === 'gm' ? 'GM' + (x.name ? ' ' + x.name : '') : x.name)).join(', '))}">● ${list.length}</span>${list.map(x => `<span class="pwho ${x.role} ${x.me ? 'me' : ''}">${nm(x)}</span>`).join('')}`;
  }
  function startPresence() {
    presTrack(true);
    clearInterval(PRES.t);
    /* 내 이름표가 목록에 안 보이면(보낸 것이 안 닿았으면) 다시 올린다 */
    PRES.t = setInterval(() => {
      presTrack(!PRES.seen.split('|').includes(myId()));
      drawPresence();
    }, 25000);
  }
  /* GM 이 보고 있으면 로스터 트레이너마다 관계도 노드가 있게 맞춘다 (좌석이 제 파티를 가져왔을 때 — 좌석은 graph 를 못 쓰니까) */
  /* 트레이너마다 한 번만 (graph.auto[tid]) — GM 이 지운 노드는 다시 만들지 않는다 */
  /* 10-24 망령: 시트(로스터 트레이너)가 지워지면 따라 생긴 것도 지운다 — 관계도 자동 노드(t_<id> · graph.auto[id]=1)와 그 선, 화자 칸의 트레이너 폴더(폴더 tid).
   폴더 안에 손으로 넣은 다른 칩은 폴더 밖으로 꺼낸다. 좌석이 제 시트를 지우면 GM 화면이 알아채고 대신 지운다 (좌석은 관계도 · 화자 칸을 못 쓰니까) */
  async function cleanupTrainer(tid) {
    if (ST.role !== 'gm' || !tid) return 0;
    let n = 0;
    const g = ST.state.graph || {};
    const nodes = g.nodes || {};
    const nid = 't_' + tid;
    if (nodes[nid]) {
      for (const [eid, e] of Object.entries(g.edges || {})) if (e && (e.a === nid || e.b === nid)) await set(['graph', 'edges', eid], null);
      await set(['graph', 'nodes', nid], null);
      n++;
    }
    if ((g.auto || {})[tid] != null) await set(['graph', 'auto', tid], null);
    if (((ST.state.rp || {}).spkAuto || {})[tid] != null) await set(['rp', 'spkAuto', tid], null);
    const sp = (ST.state.rp || {}).spk;
    if (sp && sp.folders) {
      const C = {
        order: Array.isArray(sp.order) ? sp.order.slice() : [],
        folders: Object.assign({}, sp.folders),
        hidden: Object.assign({}, sp.hidden || {})
      };
      const live = new Set([
        ...Object.values((ST.state.roster || {}).trainers || {}).map(t => 'as:' + t.name),
        ...Object.keys((ST.state.roster || {}).mons || {}).map(id => 'pm:' + id)
      ]);
      let ch = false;
      for (const [fid, f] of Object.entries(C.folders)) {
        if (!f || f.tid !== tid) continue;
        const keep = (f.keys || []).filter(k => !/^(as|pm):/.test(k) || live.has(k));
        C.order = C.order.filter(x => x !== 'f:' + fid);
        C.order.push(...keep.filter(k => !C.order.includes(k)));
        delete C.folders[fid];
        ch = true;
        n++;
      }
      if (ch) {
        C.order = C.order.filter(k => !/^(as|pm):/.test(k) || live.has(k));
        for (const k of Object.keys(C.hidden)) if (/^(as|pm):/.test(k) && !live.has(k)) delete C.hidden[k];
        await set(['rp', 'spk'], C);
      }
    }
    return n;
  }
  let reconT = null;
  function reconcileNodes() {
    if (ST.role !== 'gm') return;
    clearTimeout(reconT);
    reconT = setTimeout(async () => {
      const trs = (ST.state.roster || {}).trainers || {};
      const g = ST.state.graph;
      if (!g) return;
      const nodes = g.nodes || {};
      const auto = g.auto || {};
      {
        const pub = ST.state.pub || {};
        const resting = id => !!(window.OM_REST && window.OM_REST.isResting(id));
        const gone = new Set([
          ...Object.keys(pub).filter(id => pub[id] && pub[id].gone && !trs[id]),
          ...Object.values(((ST.state.rp || {}).spk || {}).folders || {})
            .map(f => f && f.tid)
            .filter(id => id && !trs[id] && !resting(id))
        ]);
        for (const id of gone) {
          await cleanupTrainer(id);
          if ((pub[id] || {}).gone) await set(['pub', id, 'gone'], null);
        }
      } /* 지워진 시트의 노드 · 폴더 — 좌석이 지운 표시(pub.<id>.gone) 또는 주인 잃은 트레이너 폴더. 예전부터 남겨 둔 관계도 노드는 건드리지 않는다 */
      try {
        if (window.OM_SHEET_UI && window.OM_SHEET_UI.fillStands) window.OM_SHEET_UI.fillStands();
      } catch (e) {}
      try {
        if (window.OM_DG_UI && window.OM_DG_UI.wildTag) await window.OM_DG_UI.wildTag();
      } catch (e) {} /* 11-04 「가」: 야생 시트 → 던전 소속 표시 */ /* 제작기에서 나중에 넣은 스탠딩 채우기 (한 번) */
      {
        /* 10-24 망령: 새 시트(어디서 만들었든 — 제작기 가져오기 · 새 트레이너 · 플레이어의 내 파티 불러오기)는 화자 칸에 트레이너 폴더를 한 번 만든다. rp.spkAuto[tid] 로 한 번만 — 처음 켜질 때 이미 있던 트레이너는 건드리지 않는다 */
        const R = ST.state.rp || {};
        const done = R.spkAuto;
        const RP = window.OM_RP_UI;
        if (RP && RP.autoFolder) {
          if (!done) {
            const all = {};
            for (const id of Object.keys(trs)) all[id] = 1;
            await set(['rp', 'spkAuto'], all);
          } else {
            for (const id of Object.keys(trs)) {
              if (done[id]) continue;
              try {
                await RP.autoFolder(id);
              } catch (e) {
                console.warn(e);
              }
              await set(['rp', 'spkAuto', id], 1);
            }
          }
        }
      }
      const have = new Set(Object.values(nodes).map(n => n.name));
      let i = Object.keys(nodes).length;
      /* 11-04 망령 「관계도에 이건 뭐니?」: 던전 야생 시트(t.wild — 「야생 · 방이름」)는 인물이 아니다 — 관계도 노드를 만들지 않고, 예전에 저절로 생긴 것(t_<id>, 이어진 선 · 메모 없음)은 걷는다 */
      for (const t of Object.values(trs)) {
        if (!t || !t.wild) continue;
        const nid = 't_' + t.id,
          n = nodes[nid];
        if (n && !String(n.note || '').trim() && !Object.values(g.edges || {}).some(e => e && (e.a === nid || e.b === nid)))
          await set(['graph', 'nodes', nid], null);
        if (auto[t.id] == null) {
          if (!g.auto) await set(['graph', 'auto'], {});
          await set(['graph', 'auto', t.id], -1);
        }
      }
      for (const t of Object.values(trs)) {
        if (!t || !t.name || t.wild || auto[t.id]) continue;
        if (!have.has(t.name)) {
          have.add(t.name);
          const id = 't_' + t.id;
          await set(['graph', 'nodes', id], {
            id,
            name: t.name,
            kind: t.kind === 'npc' ? 'npc' : 'pc',
            img: '',
            note: '',
            x: 120 + (i % 6) * 140,
            y: 120 + Math.floor(i / 6) * 140,
            stands: [],
            standActive: 0
          });
          i++;
        }
        if (!g.auto) await set(['graph', 'auto'], {});
        await set(['graph', 'auto', t.id], 1);
      }
    }, 800);
  }
  function renderScene() {
    reconcileNodes();
    const phone = $('#quickPhone');
    if (phone) phone.hidden = VIEW === 'rp';
    try {
      if (VIEW !== 'rp' && window.OM_RP_UI && window.OM_RP_UI.psClear) window.OM_RP_UI.psClear();
    } catch (e) {} /* 11-03: 채팅창 머리의 RP BGM · 콘솔 칸은 RP 에서만 */
    try {
      drawPresence();
    } catch (e) {}
    try {
      const skb = $('#skillBtn');
      if (skb && window.OM_SKILL_UI) {
        const p = window.OM_SKILL_UI.pending();
        skb.classList.toggle('pri', p);
        skb.textContent = '스킬 체크' + (p ? ' !' : '');
        if (window.OM_SKILL_UI.sync) window.OM_SKILL_UI.sync();
      }
    } catch (e) {}
    try {
      if (window.OM_RESTUI) window.OM_RESTUI.sync();
    } catch (e) {
      console.warn('rest', e);
    }
    /* 12-13 (웹툴 피드백) 「재굴림 확인 창이 다른 탭으로 이동해야 표시되거나 사라지네요」: 시노비 방의 다시 굴림 카드 · 되돌림 청은 어느 탭에서나 */
    try {
      if (sgRoom() && window.OM_SG_UI && window.OM_SG_UI.watchAsks) window.OM_SG_UI.watchAsks();
    } catch (e) {}
    /* 12-20 남의 화면에서 돈 효과 해석(battle.dexAsk)을 도감 주인 화면(없으면 GM)이 받아 적는다 */
    if (window.OM_DEX_UI && window.OM_DEX_UI.watchAsks) window.OM_DEX_UI.watchAsks().catch(e => console.warn('dexAsk', e));
    if (window.OM_DB_UI) {
      window.OM_DB_UI.applyOverride(ST.state.dbx);
      if (ST.role === 'gm' && window.OM_DB_UI.startAuto) window.OM_DB_UI.startAuto();
    } /* 10-24: 제작기 DB 자동 반영 (GM 화면) */
    /* GM 이 무대(RP/배틀)를 바꾸면 모두 그쪽으로 따라간다. 그 밖의 탭(시트·관계도·캘린더·제보)은 각자 본다 */
    if (scene() !== lastScene) {
      lastScene = scene();
      VIEW = scene();
    }
    if (!VIEW) VIEW = scene();
    if (sysTabOff(VIEW)) VIEW = 'rp';
    if (!window.OM_DG_UI && ST.room && (ST.role === 'gm' || ((ST.state.dg || {}).field || {}).mode === 'dungeon') && !LAZYP._dg) {
      LAZYP._dg = 1;
      ensure('dungeon')
        .then(() => renderScene())
        .catch(() => {
          LAZYP._dg = 0;
        });
    } /* 11-03: 던전은 GM 이거나 탐색 중일 때만 */
    const tabs = $('#sceneTabs');
    if (tabs) {
      const DGU = window.OM_DG_UI,
        dgOn = !!(DGU && DGU.on()); /* 10-26 던전 탭 (dungeon_ui.js): GM 전용 — 플레이어는 RP 무대의 작은 지도(크게 펼치기)로 본다 */
      tabs.innerHTML =
        VIEWS.filter(([k]) => !VIEWS_OFF.includes(k) && !sysTabOff(k) && (k !== 'dungeon' || (DGU && ST.role === 'gm')))
          .map(
            ([k, n]) =>
              `<button data-s="${k}" class="${VIEW === k ? 'on' : ''} ${scene() === k || (k === 'dungeon' && dgOn) ? 'stage' : ''} ${k === 'dungeon' && dgOn && VIEW !== 'dungeon' ? 'dgnew' : ''}" title="${scene() === k ? '지금 무대' : k === 'dungeon' && dgOn ? '던전 탐색 중' : ''}">${viewName(k, n)}</button>`
          )
          .join('') + (ST.role === 'gm' ? `<button class="btn xs ghost" id="stageBtn" title="모두를 이 탭으로 부른다">무대로</button>` : '');
      tabs.querySelectorAll('button[data-s]').forEach(
        b =>
          (b.onclick = () => {
            VIEW = b.dataset.s;
            renderScene();
          })
      );
      const sb = $('#stageBtn');
      if (sb)
        sb.onclick = () => {
          if (VIEW === 'rp' || VIEW === 'battle') set(['scene'], VIEW);
          else toast('무대는 RP 나 배틀만 될 수 있어');
        };
    }
    const el = $('#scene');
    if (!el) return;
    document.body.classList.toggle('v-wide', VIEW === 'battle' && !!sysBattle() && sysBattle()[3]);
    document.body.dataset.sys = ((ST.state || {}).rp || {}).sys || '';
    document.body.classList.toggle('v-guide', VIEW === 'guide'); /* 10-25: 튜토리얼 탭이면 오른쪽에 감우 (guide_ui.js) */
    if (VIEW !== 'report' && VIEW !== 'guide') ST.lastView = VIEW;
    try {
      if (window.OM_MECARD) window.OM_MECARD.draw(VIEW);
    } catch (e) {} /* 내 트레이너 미니 카드 (10-24) — 탭 그리기가 실패해도 숨김/보임은 먼저 맞춘다 */
    /* 10-24 망령: 탭 그리기가 실패하면 탭만 바뀌고 화면은 그대로 남았다 (휴대폰 시트) — 실패를 화면에 보이고 나머지는 계속 돈다 */
    /* 11-03: 나중에 불러오는 탭 — 아직 없으면 「불러오는 중」을 보이고 오면 다시 그린다 */
    const lazyView = k => {
      if (window[LAZYG[k]]) return false;
      el.innerHTML = '<div class="lobby muted">불러오는 중…</div>';
      const v = VIEW;
      ensure(k)
        .then(() => {
          if (VIEW === v) renderScene();
        })
        .catch(() => {
          if (VIEW === v) {
            VIEW = ST.lastView && ST.lastView !== v ? ST.lastView : 'rp';
            renderScene();
          }
        });
      return true;
    };
    try {
      if (sysTab(VIEW) && sysBattle()) {
        if (!lazyView(sysBattle()[0])) window[sysBattle()[1]][sysTab(VIEW)[0]](el);
      } else if (VIEW === 'battle') {
        const other = sysBattle();
        if (!other) renderBattle(el);
        else if (!lazyView(other[0])) window[other[1]].render(el);
      } else if (VIEW === 'sheet') window.OM_SHEET_UI.render(el);
      else if (VIEW === 'graph') {
        if (!lazyView('graph')) window.OM_GRAPH_UI.render(el);
      } else if (VIEW === 'calendar') window.OM_CAL_UI.render(el);
      else if (VIEW === 'dungeon') {
        if (!lazyView('dungeon')) window.OM_DG_UI.render(el);
      } else if (VIEW === 'hall') {
        if (!lazyView('hall')) window.OM_HALL_UI.render(el);
      } else if (VIEW === 'report') window.OM_REPORT_UI.render(el);
      else if (VIEW === 'guide') {
        if (!lazyView('guide')) window.OM_GUIDE_UI.render(el);
      } else {
        window.OM_RP_UI.render(el);
        sysRpBar(el);
      }
    } catch (err) {
      console.error(err);
      const n = (VIEWS.find(x => x[0] === VIEW) || [0, VIEW])[1];
      el.innerHTML = `<div class="empty vfail"><b>「${esc(n)}」 화면을 그리지 못했다.</b><div class="small dim" style="margin:6px 0 10px;word-break:break-all">${esc((err && err.message) || err)}</div><button class="btn sm" id="vfailRe">다시 그리기</button> <button class="btn sm ghost" id="vfailRp">RP 로</button><div class="small dim" style="margin-top:8px">이 글을 캡처해서 보내 주면 고칠 수 있다.</div></div>`;
      const r1 = $('#vfailRe');
      if (r1) r1.onclick = () => renderScene();
      const r2 = $('#vfailRp');
      if (r2)
        r2.onclick = () => {
          VIEW = 'rp';
          renderScene();
        };
    }
    if (window.OM_RP_UI) window.OM_RP_UI.onState();
    try {
      if (window.OM_DG_UI) window.OM_DG_UI.onState();
    } catch (e) {
      console.warn('dungeon', e);
    }
    if (window.OM_SK3R && ST.role === 'gm') window.OM_SK3R.absorb();
    if (window.OM_DECK_UI) {
      if (ST.role === 'gm') window.OM_DECK_UI.absorb();
      else if (window.OM_DECK_UI.onAck) window.OM_DECK_UI.onAck();
    }
    if (window.OM_PHONE_UI && window.OM_PHONE_UI.refresh) window.OM_PHONE_UI.refresh();
    if (window.OM_STAGE_UI) window.OM_STAGE_UI.onState();
    try {
      bchTick();
    } catch (e) {}
    try {
      const R = window.OM_RP_UI;
      if (R && R.bsayClear) {
        R.bsayClear();
        R.bsayPlace();
      }
      const ca = $('#chatAs');
      if (ca && ca._fill) ca._fill();
    } catch (e) {}
  }

  /* ── 조각 071_battle_carry.js — 던전 배틀에서 쓴 횟수를 시트로 잇기 · 배틀 비우기 ── */
  /* 01-03 망령 「던전 배틀 중에선 휴식하기전엔 포켓몬의 1/시도 회복안되는걸로」: 던전 배틀에서 쓴 4식 6령 · 【N/시】(포텐셜 potUses · 특성 abUses · 고유 uUses)의
     남은 횟수를 시트에 돌려 적는다. 다음 배틀은 시트의 남은 횟수로 시작하고, 되돌리는 것은 휴식(skill_ui refillUses)뿐이다 */
  const perMatchMax = eff => +(String(eff || '').match(/【\s*(\d+)\s*\/\s*시\s*】/) || [0, 0])[1];
  const sheetTidOf = t => ((roster().trainers || {})[t.id] ? t.id : t.srcTid || '');
  /* 배틀 트레이너 t 의 고유 u 가 어느 시트의 무엇인지 — 함께 지시로 합칠 때 이름이 겹치면 「이름 (주인)」으로 바뀌어 있다 */
  function uniqHome(t, u) {
    const mate = (t.mates || []).find(x => x && x.name === u.from);
    if (!mate) return { tid: sheetTidOf(t), name: u.name };
    const tail = ` (${mate.name})`;
    return { tid: mate.id, name: u.name.endsWith(tail) ? u.name.slice(0, -tail.length) : u.name };
  }
  function uniqCarryOps(t) {
    const left = {};
    for (const u of (t.unique || []).filter(u => u && perMatchMax(u.eff))) {
      const home = uniqHome(t, u);
      const mine = (left[home.tid] = left[home.tid] || {});
      const now = (t.uUses || {})[u.name];
      if (now != null && +now < perMatchMax(u.eff)) mine[home.name] = +now;
    }
    const RT = roster().trainers || {};
    return Object.entries(left)
      .filter(([id]) => RT[id])
      .map(([id, uses]) => [['roster', 'trainers', id, 'uUses'], Object.keys(uses).length ? uses : null]);
  }
  function orderCarryOps(t) {
    const RT = roster().trainers || {};
    if (!t.orderCount) return [];
    const put = (id, left) => [['roster', 'trainers', id, 'orderCount'], Object.assign({}, RT[id].orderCount || {}, left)];
    if (t.coFrom)
      return Object.entries(window.OM_ORDERS.unmerge(t))
        .filter(([id]) => RT[id])
        .map(([id, left]) => put(id, left));
    const id = sheetTidOf(t);
    if (!RT[id]) return [];
    const left = {};
    for (const [k, v] of Object.entries(t.orderCount)) if (/^(order|command)_/.test(k) && !/@/.test(k)) left[k] = Math.max(0, +v || 0);
    return [put(id, left)];
  }
  function monCarryOps(m) {
    const id = m.rid || m.id;
    if (!(roster().mons || {})[id]) return [];
    return ['potUses', 'abUses'].map(k => [['roster', 'mons', id, k], Object.keys(m[k] || {}).length ? m[k] : null]);
  }
  /* 던전 배틀 b 의 일행 쪽이 쓴 횟수를 시트에 적는 쓰기 묶음 (던전 배틀이 아니면 빈 묶음) */
  function carryOps(b) {
    if (!b.dg) return [];
    const ids = (((b.sides || {}).left || {}).trainers || []).filter(id => (b.trainers || {})[id]);
    return [
      ...ids.flatMap(id => [...orderCarryOps(b.trainers[id]), ...uniqCarryOps(b.trainers[id])]),
      ...Object.values(b.mons || {})
        .filter(m => ids.includes(m.tid))
        .flatMap(monCarryOps)
    ];
  }
  /* 한 팀으로 묶느라 손님 좌석에게 준 지시 권한(시트의 co)을 거두는 쓰기 묶음 */
  function coBackOps(b) {
    const RT = roster().trainers || {};
    return Object.values(b.trainers || {})
      .filter(t => (t.coAdd || []).length && RT[t.id])
      .map(t => [['roster', 'trainers', t.id, 'co'], (RT[t.id].co || []).filter(s => !t.coAdd.includes(s))]);
  }
  /* 배틀 칸 비우기 (좌석은 남는다). 11-07 망령 「준비 완료 안 눌렀는데 준비 해제가 뜬다」: 비울 때 준비 표시도 같이 */
  function emptyBattleOps(b) {
    const empty = {
      turn: 0,
      phase: 0,
      mode: +b.mode || 2,
      sides: { left: { trainers: [] }, right: { trainers: [] } },
      trainers: {},
      mons: {},
      field: {},
      cmds: {},
      order: []
    };
    return [...coBackOps(b), [['battle'], empty], [['ready'], {}]];
  }
  /* ── 조각 072_battle_kind.js — 이 배틀의 기록이 모험 것인지 PVP 것인지 ── */
  /* 01-03 망령 「지금 데이터 기록 시트에 넣어둔다고 했는데, 그런식이면 사실 PVP에 못 쓰게 되어버리잖아? PVP와 PVE용 시트 기록을 분리」:
     시트(로스터)에 남는 HP · 상태 · 횟수 · 다 쓴 소지품은 모험 기록이다. PVP 는 늘 가득 찬 사본으로 겨루고 시트 · 제작기에는 아무것도 적지 않는다.
     battle.match = 'pvp' | 'pve' (진행자가 고른 것 · 시합 개시 때 굳는다). 없으면 던전 조우 = 모험, 도감 공개(b.pvp) = PVP, 나머지는 나온 사람으로 본다 */
  const PLAYER_CLS = ['pc', 'guest', 'pvp'];
  function looksPvp(b) {
    const c = { r: roster(), ST, gm: ST.role === 'gm' };
    const isPlayer = id => PLAYER_CLS.includes(window.OM_SHEET_UI.trCls(c, sheetTidOf((b.trainers || {})[id] || { id })));
    return ['left', 'right'].every(side => {
      const ids = ((b.sides || {})[side] || {}).trainers || [];
      return ids.length > 0 && ids.every(isPlayer);
    });
  }
  function matchOf(b) {
    if (b.dg) return 'pve';
    return b.match || (b.pvp || looksPvp(b) ? 'pvp' : 'pve');
  }
  /* 가득 찬 상태로 바꾸기 전 값은 fresh 에 남긴다 — 개시 전에 모험으로 바꾸면 그대로 돌아온다 */
  const FRESH_KEYS = ['hp', 'states', 'rank', 'potUses', 'abUses', 'item', 'itemEff'];
  function freshMon(m) {
    const spent = m.item ? null : m.itemSpent;
    return {
      hp: { max: m.hp.max, cur: m.hp.max },
      states: {},
      rank: Object.fromEntries(Object.keys(m.rank || {}).map(k => [k, 0])),
      potUses: null,
      abUses: null,
      item: spent ? spent.item : m.item || '',
      itemEff: spent ? spent.itemEff : m.itemEff || '',
      fresh: Object.fromEntries(FRESH_KEYS.map(k => [k, m[k] === undefined ? null : m[k]]))
    };
  }
  /* 배틀 b 의 포켓몬 · 고유 횟수를 그 기록 종류에 맞추는 쓰기 묶음 (이미 맞으면 빈 묶음). 4식 · 6령은 시합 개시 때 fillOrdersAtStart 가 채운다 */
  function matchOps(b) {
    const pvp = matchOf(b) === 'pvp';
    const put = (kind, id, vals) => Object.entries(vals).map(([k, v]) => [['battle', kind, id, k], v]);
    const back = x => Object.assign({}, x.fresh, { fresh: null });
    const mons = Object.values(b.mons || {}).filter(m => m && m.hp && !!m.fresh !== pvp);
    const trainers = Object.values(b.trainers || {}).filter(t => t && !!t.fresh !== pvp);
    return [
      ...mons.flatMap(m => put('mons', m.id, pvp ? freshMon(m) : back(m))),
      ...trainers.flatMap(t => put('trainers', t.id, pvp ? { uUses: null, fresh: { uUses: t.uUses || null } } : back(t)))
    ];
  }
  /* ── 조각 07_battle_link.js — 배틀 씬 잇기 · 함께 지시하기 ── */
  /* ---------- 배틀 씬 → battle_ui.js ---------- */
  function B() {
    return ST.state.battle || {};
  }
  function renderBattle(el) {
    window.OM_BATTLE_UI.render(el);
  }
  async function unloadTrainer(tid) {
    const b = B();
    const name = ((b.trainers || {})[tid] || {}).name || '이 트레이너';
    if (!confirm(`「${name}」와(과) 그 파티를 배틀에서 뺄까?\n\n시트는 그대로 남고, 다시 불러올 수 있다.`)) return;
    const b0 = JSON.parse(JSON.stringify(b)),
      nb = JSON.parse(JSON.stringify(b0));
    for (const s of ['left', 'right']) {
      if (nb.sides && nb.sides[s]) nb.sides[s].trainers = (nb.sides[s].trainers || []).filter(x => x !== tid);
    }
    delete (nb.trainers || {})[tid];
    for (const k in nb.mons || {}) if (nb.mons[k].tid === tid) delete nb.mons[k];
    if (nb.cmds) delete nb.cmds[tid];
    await setDiff(['battle'], b0, nb, 3);
  }

  /* ---------- 파티 불러오기: 로스터(시트) → 배틀 ---------- */
  let MK = null;
  /* 제작기 문서는 30초만 담아 둔다 — 제작기에서 폼 · 소지품을 고친 뒤 다시 불러와도 예전 것을 쓰지 않게 (10-24 망령) */
  async function loadMaker(force) {
    if (MK && !force && Date.now() - (MK.at || 0) < 600000) return MK;
    toast('제작기 시트를 읽는 중…');
    const [trs, pks, fos] = await Promise.all([DBS().makerDocs('trainers'), DBS().makerDocs('pokemon'), DBS().makerDocs('folders')]);
    MK = { trainers: trs, pokemon: pks, folders: fos, at: Date.now() };
    return MK;
  }
  /* 10-23 망령 (이그레스): 트레이너 하나만 새로 읽어 MK 에 끼운다 — 가져오기 · 제작기에서 갱신. 함수가 없거나 실패하면 전체를 다시 읽는다 */
  async function loadMakerParty(tid) {
    if (!tid || !DBS().makerParty) return loadMaker(true);
    let r;
    try {
      r = await DBS().makerParty(tid);
    } catch (e) {
      console.warn('makerParty', e);
      return loadMaker(true);
    }
    if (!r.trainer) return MK || { trainers: [], pokemon: [], folders: [] };
    const base = MK || { trainers: [], pokemon: [], folders: [], at: 0 };
    const ids = new Set(r.pokemon.map(x => x.id));
    const out = {
      trainers: [...base.trainers.filter(x => x.id !== r.trainer.id), r.trainer],
      pokemon: [...base.pokemon.filter(x => !ids.has(x.id)), ...r.pokemon],
      folders: base.folders,
      at: base.at
    };
    if (MK) MK = out;
    return out;
  }
  function roster() {
    return ST.state.roster || { trainers: {}, mons: {} };
  }
  async function openLoadParty(side) {
    if (window.OM_LP_UI) return window.OM_LP_UI.open(side); /* 11-09 망령: 새 불러오기 창 (js/lp_ui.js) — 아래는 못 읽었을 때 */
    const r = roster();
    const ids = Object.keys(r.trainers)
      .filter(seatCanLoad)
      .sort((a, b) => (r.trainers[a].ord || 0) - (r.trainers[b].ord || 0));
    const inB = B().trainers || {};
    const m =
      openModal(`<div class="mhead"><h2>${side === 'left' ? '좌측' : '우측'} 진영에 파티 불러오기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  ${
    ids.length
      ? `<ul class="pick">${ids
          .map(id => {
            const t = r.trainers[id];
            const n = twoPids(t).length;
            const tw = twoAble(t) && (ST.role === 'gm' || id === ST.seat);
            return `<li><b>${esc(t.name)}</b><span class="small muted">${esc(['지시', '육성', '통솔', '능력'].map(k => k + ' ' + ((t.ranks || {})[k] || '-')).join(' · '))} · ${n}체</span><span class="sp"></span>${inB[id] || Object.values(inB).some(x => x && x.srcTid === id) ? '<span class="tag">배틀에 있음</span>' : ''}${ST.role !== 'gm' && id !== ST.seat ? '<span class="tag" title="불러온 사람이 지시한다 (내 몫으로 올림)">빌려 쓰기</span>' : ''}${tw ? `<button class="btn sm ${t.two ? 'on' : 'ghost'}" data-two="${id}" title="${TWO_TITLE}">${esc(twoLabel(t))}</button>` : ''}<button class="btn sm pri" data-pick="${id}">불러오기</button></li>`;
          })
          .join('')}</ul>`
      : '<div class="empty">로스터가 비어 있다.</div>'
  }
  <div class="row" style="margin-top:10px"><span class="small muted">트레이너는 「시트」 탭에서 제작기에서 가져오거나 새로 만든다.</span><span class="sp"></span><button class="btn sm" id="goSheet">시트 탭으로</button></div>`);
    $('#goSheet', m).onclick = () => {
      closeModal();
      VIEW = 'sheet';
      renderScene();
    };
    m.querySelectorAll('[data-pick]').forEach(
      btn =>
        (btn.onclick = async () => {
          closeModal();
          await loadFromRoster(btn.dataset.pick, side);
        })
    );
    m.querySelectorAll('[data-two]').forEach(
      btn =>
        (btn.onclick = async () => {
          const t = roster().trainers[btn.dataset.two];
          if (!t) return;
          if (await cycleTwo(t.id)) {
            closeModal();
            openLoadParty(side);
          }
        })
    );
  }
  /* 버튼 하나를 고르는 작은 창 — 누른 버튼의 data-<attr> 값, 그냥 닫으면 null */
  function modalAnswer(html, attr) {
    return new Promise(res => {
      const md = openModal(html);
      let done = false;
      md.querySelectorAll(`[data-${attr}]`).forEach(
        x =>
          (x.onclick = () => {
            done = true;
            closeModal();
            res(x.dataset[attr]);
          })
      );
      const bg = md.closest('.modalbg');
      new MutationObserver((_, o) => {
        if (!bg.isConnected) {
          o.disconnect();
          if (!done) res(null);
        }
      }).observe(document.body, { childList: true });
    });
  }
  /* ---------- 지원 포켓몬 (11-05 23:52 망령 「PT 추가가 아니라 포켓몬만 따로 도중에 부르는」 · 「캠페인마다 지원용 폴더를 따로 만들어서 거기에 연동」) ----------
   이 방과 이어진 세션 노트 캠페인의 지원 폴더(camp.data.mk.support · 아래 폴더 포함) 트레이너의 포켓몬을 골라 진영에 부른다 (GM).
   부른 포켓몬은 이 진영의 기존 PT(고른 트레이너)에 더해진다 — id = 트레이너id~원래id, rid = 제작기 id, sup.from = 지원 폴더 트레이너 이름 (11-06 망령). 내미는 건 평소처럼 */
  /* 11-28 망령 「망령 방 포켓몬 추가 제작기의 포켓 아일랜드 폴더랑 연동」: 세션 노트 캠페인과 안 이어진 방도 쓰게 —
    방 설정 rp.mkSupport(제작기 폴더 id)가 있으면 그 폴더, 없으면 이어진 캠페인의 지원 폴더, 둘 다 없으면 이 방에 쓸 폴더를 고른다 */
  const makerFd = x => (x.data && x.data.data) || x.data || {};
  async function supportFolder() {
    const own = (ST.state.rp || {}).mkSupport;
    if (own) return own;
    const NL = window.OM_NOTES;
    const L = NL && NL.linked ? await NL.linked(true) : null;
    const sup = L && ((L.data || {}).mk || {}).support;
    if (sup) return sup;
    return pickSupportFolder();
  }
  async function pickSupportFolder() {
    const MKD = await loadMaker(true);
    const cur = (ST.state.rp || {}).mkSupport || '';
    const fs = MKD.folders
      .map(f => ({ id: f.id, name: makerFd(f).name || f.id }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
    const id = await modalAnswer(
      `<div class="mhead"><h2>이 방의 지원 폴더 <small class="dim">「+ 포켓몬」이 읽는 제작기 폴더</small></h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="row" style="gap:6px;flex-wrap:wrap">${fs.map(f => `<button class="btn${f.id === cur ? ' pri' : ''}" data-sf="${esc(f.id)}">${esc(f.name)}</button>`).join('')}</div>`,
      'sf'
    );
    if (!id) return '';
    set(['rp', 'mkSupport'], id);
    return id;
  }
  async function openAddMon(side) {
    if (ST.role !== 'gm') return toast('GM 만 부를 수 있다');
    const sup = await supportFolder();
    if (!sup) return;
    const MKD = await loadMaker(true);
    const fd = makerFd;
    const under = new Set([sup]);
    for (let g = 1; g; ) {
      g = 0;
      for (const f of MKD.folders) {
        const p = fd(f).parent;
        if (p && under.has(p) && !under.has(f.id)) {
          under.add(f.id);
          g = 1;
        }
      }
    }
    const fname = (MKD.folders.find(f => f.id === sup) ? fd(MKD.folders.find(f => f.id === sup)).name : '') || sup;
    const trs = MKD.trainers.filter(t => under.has(fd(t).folder)).sort((a, b) => ((a.data || {}).ord || 0) - ((b.data || {}).ord || 0));
    const groups = [];
    for (const t of trs) {
      let P;
      try {
        P = I().party(
          t,
          MKD.pokemon.filter(p => ((p.data || {}).tid || fd(p).tid) === t.id)
        );
      } catch (e) {
        console.warn(e);
        continue;
      }
      if (P.mons.length) groups.push(P);
    }
    if (!groups.length) {
      toast(`지원 폴더 「${fname}」에 포켓몬이 없다 — 다른 폴더를 고른다`);
      if (await pickSupportFolder()) openAddMon(side);
      return;
    }
    const inB = B().mons || {};
    const sel = new Set();
    const md =
      openModal(`<div class="mhead"><h2>${side === 'left' ? '좌측' : '우측'} 진영에 포켓몬 부르기 <small class="dim">🛟 ${esc(fname)}</small></h2><span class="sp"></span><button class="btn ghost xs" id="amSf" title="이 방에서 「+ 포켓몬」이 읽는 제작기 폴더를 바꾼다">폴더 바꾸기</button><button class="btn ghost" data-x>닫기</button></div>
  <p class="small dim" style="margin-top:0">고른 포켓몬이 이 진영의 PT(트레이너)에 더해진다 — PT 가 여럿이면 다음에 고른다. 그 PT 주인이 지시하고, 내미는 건 평소처럼 등장 · 교대로.</p>
  ${groups
    .map(
      G =>
        `<div class="sec">${esc(G.trainer.name || G.trainer.id)}</div><div class="addmon">${G.mons
          .map(m => {
            const had = !!inB[m.id];
            return `<button type="button" class="amc${had ? ' had' : ''}" data-am="${esc(m.id)}" ${had ? 'disabled title="이미 배틀에 있다"' : ''}><span class="por" style="${m.image ? `background-image:url('${esc(m.image)}')` : ''}"></span><span><b>${esc(m.name)}</b><small class="dim">Lv ${m.lv || '-'} · ${(m.typesKo || m.types || []).filter(x => x && x !== '-').join('/')}${had ? ' · 배틀에 있음' : ''}</small></span></button>`;
          })
          .join('')}</div>`
    )
    .join('')}
  <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn pri" id="amGo" disabled>고른 <b id="amN">0</b>체 부르기</button></div>`);
    $('#amSf', md).onclick = async () => {
      closeModal();
      if (await pickSupportFolder()) openAddMon(side);
    };
    md.querySelectorAll('[data-am]').forEach(
      x =>
        (x.onclick = () => {
          const id = x.dataset.am;
          if (sel.has(id)) sel.delete(id);
          else sel.add(id);
          x.classList.toggle('on', sel.has(id));
          $('#amN', md).textContent = sel.size;
          $('#amGo', md).disabled = !sel.size;
        })
    );
    $('#amGo', md).onclick = async () => {
      closeModal();
      /* 11-06 00:18 망령 「새 트레이너가 아니라 기존 PT 에 추가되어야지」: 이 진영 트레이너(PT) 하나를 골라 그 PT 에 더한다 — 하나뿐이면 바로 */
      const b = B();
      const tids = ((b.sides || {})[side] || {}).trainers || [];
      const T = tids.map(id => (b.trainers || {})[id]).filter(Boolean);
      if (!T.length) return toast('이 진영에 PT 가 없다 — 먼저 「+ 파티」로 불러온다');
      const tid =
        T.length === 1
          ? T[0].id
          : await modalAnswer(
              `<div class="mhead"><h2>어느 PT 에 더할까</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="row" style="gap:6px;flex-wrap:wrap">${T.map(t => `<button class="btn" data-tt="${esc(t.id)}">${esc(t.name || t.id)} <small class="dim">${Object.values(b.mons || {}).filter(x => x.tid === t.id).length}체</small></button>`).join('')}</div>`,
              'tt'
            );
      if (!tid) return;
      for (const G of groups) {
        const ms = G.mons.filter(m => sel.has(m.id));
        if (ms.length) await addMons(side, tid, ms, G.trainer.name || '');
      }
    };
  }
  async function addMons(side, tid, mons0, from) {
    const mons = mons0.map(x => JSON.parse(JSON.stringify(x)));
    {
      const DU = window.OM_DB_UI;
      if (DU && DU.fillEff && mons.some(m => (m.ability && !m.abilityEff) || (m.pots || []).some(p => !p.eff))) {
        if (DU.ensureMaker) await DU.ensureMaker();
        for (const m of mons) DU.fillEff(m);
      }
    }
    const b0 = JSON.parse(JSON.stringify(B())),
      nb = JSON.parse(JSON.stringify(b0));
    const tr = (nb.trainers || {})[tid];
    if (!tr) {
      toast('그 트레이너가 배틀에 없다');
      return false;
    }
    tr.pids = Array.isArray(tr.pids) ? tr.pids : [];
    const add = [];
    for (const mon of mons) {
      const mid = tid + '~' + mon.id;
      if (nb.mons[mid] || nb.mons[mon.id]) continue;
      mon.rid = mon.id;
      mon.id = mid;
      mon.tid = tid;
      mon.sup = { from: from || '' };
      prepMon(mon, side, Object.values(nb.mons).filter(x => x.tid === tid).length);
      nb.mons[mid] = mon;
      tr.pids.push(mid);
      add.push(mon);
    }
    if (!add.length) {
      toast('부를 포켓몬이 없다 (이미 배틀에 있다)');
      return false;
    }
    const rk = { trainers: 0, sides: 1, mons: 2 };
    const ops = diffOps(['battle'], b0, nb, 3);
    ops.sort((x, y) => (rk[x[0][1]] ?? 3) - (rk[y[0][1]] ?? 3));
    if (!(await setMany(ops))) return false;
    toast(`${add.map(m => m.name).join(' · ')} — ${tr.name} PT 에 합류`);
    sysLog(
      `【지원】 ${add.map(m => '「' + m.name + '」').join(' · ')}${from ? ` (${from})` : ''} — ${tr.name}의 PT 에 합류 (${side === 'left' ? '좌측' : '우측'} 벤치)`,
      'battle'
    );
    VIEW = 'battle';
    renderScene();
    return true;
  }
  /* 배틀에 올릴 포켓몬 초기화: 시트의 남은 HP·상태 이상·빈사(결과 정리로 돌려받은 것)로 시작 */
  /* 11-04 망령 「레이드 배틀 자동화가 안되있어?」: 「레이드 배틀 : X」 포텐셜이 있는 야생은 조우 때 배리어를 바로 건다 (상세 창 「레이드」 칸과 같은 기본값). 예전엔 포텐셜 글만 실리고 m.raid 가 비어 GM 이 손으로 넣어야 했다 — 봉인 서고 보스가 배리어 없이 한 방에 쓰러진 것 */
  /* 11-28 망령 「『레이드 배틀』의 대미지 컷도 적용이 안 되고 있는데」(3재앙): 야생 조우만 걸던 것을 배틀에 올리는 모든 포켓몬(prepMon)으로 — 제작기 트레이너 파티로 부른 보스도 */
  function raidInit(mon) {
    const p = (mon.pots || []).find(p => p && /레이드 배틀\s*:\s*\d+/.test(String(p.name || '')));
    if (!p || (mon.raid && +mon.raid.segments > 0)) return;
    const X = +String(p.name).match(/레이드 배틀\s*:\s*(\d+)/)[1];
    if (X > 0) mon.raid = { cure: 1, cstat: 1, rup: 1, rmod: 0, cond: 'cap', segments: X, broken: 0, phase: 1, brk: 0 };
  }
  function prepMon(mon, side, i) {
    mon.side = side;
    mon.slot = i;
    mon.entry = '';
    mon.started = false;
    /* 10-26 던전 시험: 스킬 체크 패널티(「발이 묶임 — 스피드 −1」 등)가 시트 포켓몬의 랭크에 남는데 배틀을 차릴 때 0 으로 지워졌다 — 시트의 랭크를 들고 들어간다 (「결과 정리」가 시트 랭크를 다시 0 으로) */ const rk0 =
      mon.rank || {};
    mon.rank = { attack: 0, defense: 0, specialattack: 0, specialdefense: 0, speed: 0, accuracy: 0, evasion: 0, critical: 0 };
    for (const k in mon.rank) if (+rk0[k]) mon.rank[k] = Math.max(-6, Math.min(6, +rk0[k]));
    mon.mod = {};
    mon.states = Object.assign({}, mon.sheetStates || {});
    mon.teraActive = false;
    delete mon.teraUsed;
    delete mon.itemUsed;
    delete mon.form0;
    delete mon.formIdx;
    mon.hp = { max: mon.stats[0], cur: mon.states.Dead ? 0 : mon.sheetHp == null ? mon.stats[0] : Math.min(mon.sheetHp, mon.stats[0]) };
    raidInit(mon);
    if (B().started && matchOf(B()) === 'pvp') Object.assign(mon, freshMon(mon)); /* 개시 전에 올린 것은 진행자 창이 채운다 (battle_ui matchWatch) */
  }
  /* ---------- 함께 지시하기 · 합치기 (10-23 망령): 같은 진영에 트레이너가 있으면 「+ 파티」로 부른 파티를 그 트레이너에 합친다.
   포켓몬 목록 · 고유 · 전용(포켓몬에 붙어 옴) · 4식 6령이 한 트레이너로 모이고 지시 창 하나를 같이 쓴다. 손님 좌석은 시트의 co(함께 지시)에 적는다 ---------- */
  function mergeHosts(side, tid) {
    const b = B();
    const own = h => ST.role === 'gm' || h.id === ST.seat || (((roster().trainers || {})[h.id] || {}).co || []).includes(ST.seat);
    return (((b.sides || {})[side] || {}).trainers || [])
      .map(id => (b.trainers || {})[id])
      .filter(h => h && h.id !== tid && h.srcTid !== tid && !(h.mates || []).some(x => x.id === tid) && own(h));
  }
  /* 12-21 망령 「카렌 꺼 지령하고 4식만 … 파티 합산으로 나와야지」: 4식 · 6령 고르기의 기본을 「주인 것으로 통일」에서 「모두 합치기」로 (맨 앞) */
  function askMerge(hosts, g, mons, side) {
    return new Promise(res => {
      const OD = window.OM_ORDERS;
      const gT = Object.assign({}, g);
      if (!gT.orderCount || !Object.keys(gT.orderCount).length) Object.assign(gT, OD.auto(gT, gT.orderPreset || 'assoc', gT.orderBase || 1));
      const sep =
        ST.role === 'gm' || g.id === ST.seat
          ? '<b>따로 세우기 (개인전)</b> — 같은 진영에 서지만 지시 · 벤치 · 도감 정보를 나누지 않고 서로 적으로 싸운다'
          : '내 자리 파티를 이 파티로 바꾸기';
      const m =
        openModal(`<div class="mhead"><h2>${side === 'left' ? '좌측' : '우측'}에 이미 트레이너가 있다</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="mgopt"><label><input type="radio" name="mgm" value="merge" checked> <b>함께 지시하기</b> — ${hosts.length > 1 ? `<select id="mgHost">${hosts.map(h => `<option value="${esc(h.id)}">${esc(h.name)}</option>`).join('')}</select>` : `<b>${esc(hosts[0].name)}</b>`} 와(과) 「${esc(g.name)}」 를 한 트레이너로 합친다</label>
   <label><input type="radio" name="mgm" value="sep"> ${sep}</label>
   <label><input type="radio" name="mgm" value="swap"> <b>교체하기</b> — ${hosts.length > 1 ? `<select id="mgSwap">${hosts.map(h => `<option value="${esc(h.id)}">${esc(h.name)}</option>`).join('')}</select>` : `<b>${esc(hosts[0].name)}</b>`} 를(을) 빼고 「${esc(g.name)}」 를 그 자리에 넣는다 <small class="dim">빠진 트레이너 · 포켓몬은 배틀에서 내려간다</small></label></div>
  <div id="mgBody"><div class="sec">4식 · 6령</div><div class="mgord"><label><input type="radio" name="mgo" value="both" checked> 모두 합치기 (파티 합산) <small class="dim">같은 이름은 횟수를 더한다 · 2개까지</small></label><label><input type="radio" name="mgo" value="host"> <span id="mgHn"></span> 것으로 통일</label><label><input type="radio" name="mgo" value="guest"> ${esc(g.name)} 것으로 통일</label></div>
   <div class="sec">합친 결과 미리 보기</div><div class="mgprev" id="mgPrev"></div></div>
  <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" id="mgGo">불러오기</button></div>`);
      const hostOf = () => {
        const s = m.querySelector('#mgHost');
        return s ? hosts.find(h => h.id === s.value) : hosts[0];
      };
      const draw = () => {
        const merge = m.querySelector('[name=mgm]:checked').value === 'merge';
        m.querySelector('#mgBody').style.display = merge ? '' : 'none';
        if (!merge) return;
        const h = hostOf();
        const mode = m.querySelector('[name=mgo]:checked').value;
        m.querySelector('#mgHn').textContent = h.name0 || h.name;
        const r = Object.assign({}, h, OD.merge(h, gT, mode));
        const hm = Object.values(B().mons || {})
          .filter(x => x.tid === h.id)
          .sort((x, y) => (x.slot || 0) - (y.slot || 0));
        const U = [...(h.unique || []), ...(g.unique || [])].filter(u => u && u.name);
        m.querySelector('#mgPrev').innerHTML =
          `<div class="mghead"><b>${esc([h.name0 || h.name, ...(h.mates || []).map(x => x.name), g.name].join(' & '))}</b><span class="small dim">자질 ${esc(
            Object.entries(bestRanks(h.ranks, gT.ranks))
              .map(([k, v]) => k + ' ' + v)
              .join(' · ')
          )} (높은 쪽) · </span><span class="small dim">포켓몬 ${hm.length} + ${mons.length} = ${hm.length + mons.length}체 · 고유 ${U.length}개</span></div>
   <div class="mgmons">${[...hm, ...mons].map(x => `<span class="mgm ${hm.includes(x) ? '' : 'g'}" title="${esc(hm.includes(x) ? h.name0 || h.name : g.name)}">${esc(x.name)}</span>`).join('')}</div>
   ${U.length ? `<div class="mgmons">${U.map(u => `<span class="mgm u">고유 · ${esc(u.name)}</span>`).join('')}</div>` : ''}${OD.chips(r)}${mergeWarnHtml(h, gT, mode)}`;
      };
      m.querySelectorAll('input[type=radio],select').forEach(x => (x.onchange = draw));
      draw();
      m.querySelector('#mgGo').onclick = () => {
        const merge = m.querySelector('[name=mgm]:checked').value === 'merge';
        const mm = m.querySelector('[name=mgm]:checked').value;
        const sw = m.querySelector('#mgSwap');
        const v = merge
          ? { mode: 'merge', host: hostOf().id, ord: m.querySelector('[name=mgo]:checked').value, gT }
          : mm === 'swap'
            ? { mode: 'swap', host: sw ? sw.value : hosts[0].id }
            : { mode: 'sep' };
        closeModal();
        res(v);
      };
      m.querySelectorAll('[data-x]').forEach(x => x.addEventListener('click', () => res(null)));
    });
  }
  /* 11-28 망령 「4식 6령은 파티 단위로 묶여 있을 땐 같이 회복을 공유」: 합친 트레이너의 가득 값 = 남은 횟수와 같은 방식(OD.merge)으로 양쪽 가득 값을 합친 것.
     휴식(skill_ui applyRest)이 이 값까지 채운다 — 없으면 주인 혼자 몫으로 채워서 합친 횟수가 줄었다.
     12-31: 각자의 가득 값은 PPOOL.maxOf 로 본다 — 2체 기준에서 안 고른 것 · 각성체 대가로 뺀 것까지 넣어, 시합 개시 때 셋의 합보다 많이 채워지던 것 */
  function mergedOrdFull(H, g, ord) {
    const maxOf = t => window.OM_PPOOL.maxOf(t.srcTid || t.id, t);
    const hFull = maxOf(H);
    const gFull = maxOf(g);
    return window.OM_ORDERS.merge(Object.assign({}, H, { orderCount: hFull }), Object.assign({}, g, { orderCount: gFull }), ord).orderCount;
  }
  /* 12-21 망령 「여러명 합체하면 자질은 참여자 중 제일 높은 것으로 — 지금 가장 먼저 등록된 사람걸로 하네」:
     자질 등급의 높낮이 = 등급표(E D C B A AA AAA S) 자리 × 3 + 꼬리표(+ 는 1 · − 는 −1). 모르는 글자는 가장 낮게 */
  const RANK_ORDER = ['E', 'D', 'C', 'B', 'A', 'AA', 'AAA', 'S'];
  function rankScore(rank) {
    const m = String(rank || '')
      .trim()
      .toUpperCase()
      .match(/^([A-Z]+)([+-])?$/);
    const at = m ? RANK_ORDER.indexOf(m[1]) : -1;
    return at < 0 ? -9 : at * 3 + (m[2] === '+' ? 1 : m[2] === '-' ? -1 : 0);
  }
  function bestRanks(a, b) {
    const out = Object.assign({}, a || {});
    for (const k of Object.keys(b || {})) if (rankScore(b[k]) > rankScore(out[k])) out[k] = b[k];
    return out;
  }
  /* 12-21 망령 「등록 때 경고도 해둬」: 같은 4식 · 지령이 2개를 넘어 잘리면 고르기 창에 알린다 */
  function mergeWarnHtml(h, g, mode) {
    const OD = window.OM_ORDERS;
    const cuts = OD.mergeCuts(h, g, mode);
    return cuts.length ? `<div class="mgwarn">⚠ 같은 4식 · 지령은 합쳐서 2개까지 — ${esc(OD.cutsText(cuts))}</div>` : '';
  }
  /* 배틀 트레이너 H 에 g 를 합친다 (사본 H 만 고친다 — 포켓몬은 부르는 쪽에서). gT = 4식 6령을 채운 g · ord = host | guest | both. 돌려줌: 상한 2개에 걸려 잘린 4식 6령 */
  function joinTrainer(H, g, gT, ord) {
    const gSeat = (ST.state.seats || {})[g.id] ? g.id : '';
    H.mates = (H.mates || []).concat([{ id: g.id, name: g.name, image: g.image || '', seat: gSeat, misag: gT.misag || null }]);
    H.name0 = H.name0 || H.name;
    H.name = [H.name0, ...H.mates.map(x => x.name)].join(' & ');
    H.ranks0 = H.ranks0 || Object.assign({}, H.ranks || {});
    H.ranks = bestRanks(H.ranks, gT.ranks);
    const have = new Set((H.unique || []).map(u => u && u.name));
    const uses = {};
    H.unique = (H.unique || []).concat(
      (g.unique || [])
        .filter(u => u && u.name)
        .map(u => {
          const o = JSON.parse(JSON.stringify(u));
          if (have.has(o.name)) o.name = o.name + ' (' + g.name + ')';
          if ((g.uUses || {})[u.name] != null) uses[o.name] = g.uUses[u.name];
          o.from = g.name;
          return o;
        })
    );
    if (g.uUses) H.uUses = Object.assign(uses, H.uUses || {});
    const teamPor = String(((roster().trainers || {})[H.id] || {}).teamPor || '');
    if (teamPor) {
      H.image0 = H.image0 || H.image || '';
      H.image = teamPor;
      H.teamPor = teamPor;
    }
    const ordCuts = window.OM_ORDERS.mergeCuts(H, gT, ord);
    const ordFull = mergedOrdFull(H, gT, ord);
    Object.assign(H, window.OM_ORDERS.merge(H, gT, ord));
    H.ordFull = ordFull;
    return ordCuts;
  }
  /* 01-02 망령 「던전 배틀에서 불려왔을 때 함께 지시하기 설정 안되있어? 왜 안묶여 있어」: 배틀 b(사본)에 이미 선 트레이너 여럿을 맨 앞 사람에게 모은다.
     포켓몬은 나와 있는 자리 · HP · 상태 그대로 주인(otid)만 적는다 */
  function joinInBattle(b, ids) {
    const H = b.trainers[ids[0]];
    const ownMons = tid =>
      Object.values(b.mons)
        .filter(m => m.tid === tid)
        .sort((x, y) => (x.slot || 0) - (y.slot || 0));
    const fired = Object.assign({}, ((b.cmds || {})[H.id] || {}).fired);
    for (const id of ids.slice(1)) {
      const g = b.trainers[id];
      const base = ownMons(H.id).length;
      ownMons(id).forEach((m, i) => Object.assign(m, { otid: m.otid || id, oname: m.oname || g.name, tid: H.id, slot: base + i }));
      H.pids = [...new Set([...(H.pids || []), ...(g.pids || [])])];
      joinTrainer(H, g, g, 'both');
      for (const [mid, x] of Object.entries(((b.cmds || {})[id] || {}).fired || {})) fired[mid] = Object.assign({}, fired[mid], x);
      delete b.trainers[id];
      if (b.cmds) delete b.cmds[id];
      for (const s of Object.values(b.sides)) s.trainers = s.trainers.filter(x => x !== id);
    }
    if (Object.keys(fired).length) b.cmds[H.id] = Object.assign({}, b.cmds[H.id], { fired });
    return H;
  }
  /* 합친 뒤: 손님 좌석에게 지시 권한(시트의 co)을 주고 그림을 한 장으로. coAdd = 이 배틀 때문에 준 좌석 — 배틀을 비우거나 던전으로 돌아갈 때 거둔다(coBackOps) */
  async function joinAfter(hostId, was) {
    const H = (B().trainers || {})[hostId];
    const co = ((roster().trainers || {})[hostId] || {}).co || [];
    const seats = H.mates.map(x => x.seat).filter(Boolean);
    const coAdd = seats.filter(s => !co.includes(s) || (was || []).includes(s));
    await setMany([
      [['battle', 'trainers', hostId, 'coAdd'], coAdd],
      [['roster', 'trainers', hostId, 'co'], [...new Set([...co, ...seats])]]
    ]);
    if (!H.teamPor) mergePor(hostId, [H.image0 || H.image || '', ...H.mates.map(x => x.image || '')]);
  }
  /* 함께 지시하기 창의 「한 팀으로 묶기」 (GM): 이미 차린 배틀에서 따로 선 같은 진영 트레이너를 합친다. 지시를 적는 단계에서만 — 턴이 돌아가는 중에 주인이 바뀌면 순서표와 어긋난다 */
  async function bindSide(side) {
    if (ST.role !== 'gm') return;
    if (+B().phase) return toast('턴이 진행 중이다 — 다음 지시 입력 때 묶을 수 있다');
    const ids = ((B().sides || {})[side] || {}).trainers.filter(id => B().trainers[id]);
    if (ids.length < 2) return;
    const b0 = B();
    const nb = JSON.parse(JSON.stringify(b0));
    const H = joinInBattle(nb, ids);
    await setMany([...diffOps(['battle'], b0, nb, 3), [['ready'], {}]]);
    await joinAfter(H.id);
    sysLog(`【함께 지시하기】 ${H.name} — 한 팀으로 묶었다. 이번 턴 지시는 같이 쓰는 지시 창에 다시 적는다`, 'battle');
    renderScene();
  }
  async function mergeInto(hostId, g, mons, ord, gT) {
    const b0 = JSON.parse(JSON.stringify(B())),
      nb = JSON.parse(JSON.stringify(b0));
    const H = nb.trainers[hostId];
    if (!H) return toast('합칠 트레이너가 배틀에 없다');
    nb.mons = nb.mons || {};
    nb.sides = nb.sides || { left: { trainers: [] }, right: { trainers: [] } };
    if (nb.trainers[g.id] && g.id !== hostId) {
      for (const s of ['left', 'right']) if (nb.sides[s]) nb.sides[s].trainers = (nb.sides[s].trainers || []).filter(x => x !== g.id);
      delete nb.trainers[g.id];
      for (const k in nb.mons) if (nb.mons[k].tid === g.id) delete nb.mons[k];
    }
    for (const mon of mons) delete nb.mons[mon.id];
    const base = Object.values(nb.mons).filter(x => x.tid === hostId).length;
    mons.forEach((mon, i) => {
      prepMon(mon, H.side, base + i);
      mon.otid = g.id;
      mon.oname = g.name;
      mon.tid = hostId;
      nb.mons[mon.id] = mon;
    });
    H.pids = (H.pids || []).concat(mons.map(x => x.id));
    const gSeat = (ST.state.seats || {})[g.id] ? g.id : '';
    const ordCuts = joinTrainer(H, g, gT || g, ord);
    let ops = diffOps(['battle'], b0, nb, 3);
    const rk = { trainers: 0, sides: 1, mons: 2 };
    if (ST.role !== 'gm') ops = ops.filter(o => o[0][1] in rk);
    ops.sort((x, y) => (rk[x[0][1]] ?? 3) - (rk[y[0][1]] ?? 3));
    if (!(await setMany(ops))) return;
    const rt = (roster().trainers || {})[hostId];
    let coNote = '';
    if (gSeat && rt && (ST.role === 'gm' || hostId === ST.seat)) {
      const co = Array.isArray(rt.co) ? rt.co.slice() : [];
      if (!co.includes(gSeat)) {
        co.push(gSeat);
        if (await set(['roster', 'trainers', hostId, 'co'], co)) coNote = ` · ${(seats[gSeat] || {}).name || gSeat} 도 지시 창을 함께 쓴다`;
      }
    } else if (gSeat && !rt) coNote = ' · (시트에 없는 트레이너라 손님 좌석 권한은 GM 이 「함께 지시」로 준다)';
    const OL = { host: (H.name0 || '') + ' 것으로 통일', guest: g.name + ' 것으로 통일', both: '모두 합침' };
    if (!H.teamPor)
      mergePor(hostId, [H.image0 || H.image || '', ...H.mates.map(x => x.image || '')]); /* 10-25 망령: 초상도 합친다 (뒤에서 · 실패하면 그대로) */
    toast(`${H.name} — ${mons.length}체 합류`);
    sysLog(
      `【함께 지시하기】 ${H.name} (${H.side === 'left' ? '좌측' : '우측'}) — ${g.name} 의 파티 ${mons.length}체 합류 · 4식 6령: ${OL[ord] || ord}${ordCuts.length ? ` (같은 것은 2개까지: ${window.OM_ORDERS.cutsText(ordCuts)})` : ''}${coNote}`,
      'battle'
    );
    VIEW = 'battle';
    renderScene();
  }
  /* 10-25 망령: 함께 지시하기 — 정사각 초상 여럿을 비스듬히 잘라 한 장으로. 원래 그림은 image0 에 남긴다 */
  async function mergePor(hostId, urls) {
    try {
      urls = urls.filter(Boolean);
      if (urls.length < 2) return;
      const load = u =>
        new Promise(res => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = () => res(im);
          im.onerror = () => res(null);
          im.src = u;
        });
      const ims = (await Promise.all(urls.map(load))).filter(Boolean);
      if (ims.length < 2) return;
      const S = 512,
        n = ims.length,
        cv = document.createElement('canvas');
      cv.width = cv.height = S;
      const x = cv.getContext('2d');
      x.fillStyle = '#111';
      x.fillRect(0, 0, S, S);
      const sk = S * 0.16;
      ims.forEach((im, i) => {
        const x0 = (S * i) / n,
          x1 = (S * (i + 1)) / n;
        x.save();
        x.beginPath();
        x.moveTo(i ? x0 + sk / 2 : 0, 0);
        x.lineTo(i < n - 1 ? x1 + sk / 2 : S, 0);
        x.lineTo(i < n - 1 ? x1 - sk / 2 : S, S);
        x.lineTo(i ? x0 - sk / 2 : 0, S);
        x.closePath();
        x.clip();
        const w = S / n + sk,
          cx = (x0 + x1) / 2,
          sc = Math.max(w / im.width, S / im.height),
          dw = im.width * sc,
          dh = im.height * sc;
        x.drawImage(im, cx - dw / 2, 0, dw, dh);
        x.restore();
      });
      x.strokeStyle = '#fff';
      x.lineWidth = 6;
      for (let i = 1; i < n; i++) {
        const xx = (S * i) / n;
        x.beginPath();
        x.moveTo(xx + sk / 2, 0);
        x.lineTo(xx - sk / 2, S);
        x.stroke();
      }
      const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9));
      if (!blob) return;
      const u = await DBS().uploadImage(`rooms/${ST.room}/merge_${hostId}_${Date.now().toString(36)}`, blob);
      if (!u) return;
      const H = (B().trainers || {})[hostId];
      if (!H) return;
      if (!H.image0) await set(['battle', 'trainers', hostId, 'image0'], H.image || '');
      await set(['battle', 'trainers', hostId, 'image'], u);
    } catch (e) {
      console.warn('mergePor', e);
    }
  }
  /* 12-21 슬라임 「3인 합성 이미지를 메인 트레이너 포트로 올릴 수 있는 기능 · 배틀 시작 전 컷씬도 — 지금은 맨 처음 사람 것만」:
     배틀 트레이너의 그림을 직접 고른 팀 그림(teamPor)으로. 원래 그림은 image0 에 남기고, 시트 트레이너에도 적어 다음 함께 지시하기 때 그대로 쓴다.
     VS 컷인(battle_ui teamImgOf)은 teamPor 가 있으면 스탠딩 대신 이 그림 하나를 띄운다 */
  function canTeamPor(tid) {
    const t = (B().trainers || {})[tid];
    if (!t) return false;
    if (ST.role === 'gm' || tid === ST.seat) return true;
    const rt = (roster().trainers || {})[tid] || {};
    return (rt.co || []).includes(ST.seat) || (t.mates || []).some(x => x && x.seat === ST.seat);
  }
  async function saveTeamPor(tid, url) {
    const t = (B().trainers || {})[tid];
    if (!t) return;
    const orig = t.image0 != null ? t.image0 : t.image || '';
    const ops = [
      [['battle', 'trainers', tid, 'image0'], orig],
      [['battle', 'trainers', tid, 'image'], url || orig],
      [['battle', 'trainers', tid, 'teamPor'], url || null]
    ];
    if (!(await setMany(ops))) return;
    const rt = (roster().trainers || {})[tid];
    if (rt && (ST.role === 'gm' || tid === ST.seat)) await set(['roster', 'trainers', tid, 'teamPor'], url || null);
    sysLog(`【팀 그림】 ${t.name} — ${url ? '메인 트레이너 그림을 팀 그림으로 바꿨다' : '원래 그림으로 되돌렸다'}`, 'battle');
    renderScene();
  }
  function teamPorHtml(t) {
    const cur = t.teamPor || '';
    const names = [t.name0 || t.name, ...(t.mates || []).map(x => x && x.name)].filter(Boolean);
    return `<div class="mhead"><h2>팀 그림 — ${esc(t.name)}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="small dim" style="margin-bottom:8px">여럿이 함께 지시할 때 진영 머리(트레이너 칸)와 시합 개시 VS 컷인에 이 그림 한 장이 나온다. ${names.length > 1 ? esc(names.join(' · ')) + ' 이 함께 든 그림을 올려 두면 좋다.' : ''} 시트 트레이너에도 적어 두어 다음 배틀에서 함께 지시하기로 합칠 때 그대로 쓴다.</div>
  <div class="tpor-wrap"><div class="tpor-prev" id="tp_prev" style="${t.image ? `background-image:url('${esc(t.image)}')` : ''}"></div>
  <div class="tpor-form"><label class="btn sm">파일 올리기<input type="file" accept="image/*" id="tp_f" hidden></label>
  <input type="text" id="tp_u" value="${esc(cur)}" placeholder="또는 그림 주소 https://…">
  <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm ghost" id="tp_orig" ${cur ? '' : 'disabled'}>원래 그림으로</button><span class="sp"></span><button class="btn pri" id="tp_ok">적용</button></div></div></div>`;
  }
  function openTeamPor(tid) {
    const t = (B().trainers || {})[tid];
    if (!t || !canTeamPor(tid)) return;
    const m = openModal(teamPorHtml(t));
    m.classList.add('pkmodal');
    const inp = m.querySelector('#tp_u');
    const prev = () =>
      (m.querySelector('#tp_prev').style.backgroundImage = inp.value.trim() ? `url('${inp.value.trim().replace(/'/g, '%27')}')` : '');
    inp.oninput = prev;
    m.querySelector('#tp_f').onchange = async ev => {
      const f = ev.target.files[0];
      if (!f) return;
      toast('올리는 중…');
      try {
        inp.value = await DBS().uploadImage(`rooms/${ST.room}/teampor_${tid}_${Date.now().toString(36)}`, f);
        prev();
        toast('올렸다 — 「적용」을 누르면 바뀐다');
      } catch (e) {
        toast(e.message);
      }
    };
    m.querySelector('#tp_orig').onclick = () => {
      closeModal();
      saveTeamPor(tid, '');
    };
    m.querySelector('#tp_ok').onclick = () => {
      const u = inp.value.trim();
      if (u && !/^https?:\/\//.test(u)) return toast('https:// 로 시작하는 주소나 파일을 골라 줘');
      closeModal();
      if (u !== (t.teamPor || '')) saveTeamPor(tid, u);
    };
  }
  /* ---------- 2체 기준 (10-30 망령: 「웹툴에서 파티 추가, 불러오기, 던전 참여할 때 2체 기준으로도 들어갈 수 있게」) ----------
   미사그 대학 트레이너(각성체가 있는 로스터 트레이너)는 roster.trainers.<id>.two 를 켜면 각성체 2체만 배틀 · 던전에 들어간다.
   지시는 제작기 지시 체계 「2체 기준」에서 고른 것(twoPick)만 남기고 나머지 횟수는 0 — 0 으로 만든 값은 twoSave 에 두었다가 끄면 돌려준다.
   시트(로스터)의 포켓몬 목록은 그대로 6체. */
  /* 11-28 망령 「파티 불러오기 할 때 GM 파티들도 대여 가능으로 뜬다 — 그러면 안 되지」: 좌석(PL)이 불러올 수 있는 파티 =
     내 자리(추가 파티 X~n 포함) · 함께 지시(co)에 든 파티 · 다른 PL 이 앉은 자리의 파티(빌려 쓰기 — 제작기 종류가 NPC 여도). 아무도 앉지 않은 GM 파티 · 야생은 안 된다 */
  function seatCanLoad(tid) {
    if (ST.role === 'gm') return true;
    const t = (roster().trainers || {})[tid];
    if (!t) return false;
    const seat = ST.seat || '';
    const base = String(tid).split('~')[0];
    const mine = new Set([seat, ...(ST.mySeats || [])].filter(Boolean));
    if (mine.has(tid) || mine.has(base) || (t.co || []).includes(seat)) return true;
    return !t.wild && !!(ST.state.seats || {})[base];
  }
  function twoAble(t) {
    return hasAwaken(t) || !!teamOf(t);
  }
  function hasAwaken(t) {
    const ms = roster().mons || {};
    return !!t && (t.pids || []).some(id => ms[id] && ms[id].awaken);
  }
  /* 12-31 망령 「폰의 파티 기능에서 능동적으로 파티원의 멤버 구성(2체, 3체, 6체, 또는 0체로 미참여 설정)」:
     휴대폰 「파티 → 내 편성」에서 고른 포켓몬 목록 = roster.trainers.<id>.team ([] = 미참여 · 없으면 예전대로 전부 또는 2체 기준).
     적은 편성(teamPicks)이면 two 도 같이 켜져 고른 4식 · 6령만 들고 간다 */
  const TEAM_SMALL = 3;
  function teamOf(t) {
    if (!t || !Array.isArray(t.team)) return null;
    const ms = roster().mons || {};
    return (t.pids || []).filter(id => ms[id] && t.team.includes(id));
  }
  /* 고른 4식 · 6령만 들고 가는 편성인가: 1인 기준 시트는 늘, 미사그(각성체가 있는 시트)는 3체까지. 그 밖의 시트는 몇 체든 전부 들고 간다 */
  function teamPicks(t, n) {
    return n > 0 && (!!t.solo || (n <= TEAM_SMALL && (!!t.misag || hasAwaken(t))));
  }
  function sitsOut(t) {
    return !!t && Array.isArray(t.team) && !t.team.length;
  }
  /* 12-21 슬라임 「각성체 말고 다른 서브 가져오는 기능은 없는 거 같은디 · 2:2 할 때 서브 기능이 안 먹힌다」: 서브를 데려가는 2체 기준 (처음엔 3체 = 각성체 2 + 서브 1 로 만들었다가 같은 날 교체로 바꿈 — twoPids).
     서브 후보 = 제작기에서 「서브」로 체크한 PL 포켓몬(mon.sub), 데려갈 한 체 = roster.trainers.<id>.twoSub (2체 기준이 켜져 있을 때만 뜻이 있다) */
  function twoSubs(t) {
    const ms = roster().mons || {};
    return ((t && t.pids) || []).filter(id => ms[id] && ms[id].sub && !ms[id].awaken);
  }
  /* 12-21 망령 「서브는 기존 룰에 따라 서브 각성체랑 체인지 할 수 있는 개념」(카드에서 「서브 각성체와 교체 (2체 유지)」):
     서브를 데려가면 서브 각성체(각성 (보조) = awaken 'c' · 없으면 뒤쪽 각성체) 자리에 서브가 들어간다 — 늘 2체. 예전 3체(각성체 2 + 서브)는 걷었다 */
  function twoPids(t) {
    const ms = roster().mons || {};
    const L = (t && t.pids) || [];
    const team = teamOf(t);
    if (team) return team;
    if (!t || !t.two) return L;
    const aw = L.filter(id => ms[id] && ms[id].awaken);
    if (!t.twoSub || !ms[t.twoSub]) return aw;
    const out = aw.length > 1 ? aw.find(id => ms[id].awaken === 'c') || aw[aw.length - 1] : '';
    return L.filter(id => (aw.includes(id) && id !== out) || id === t.twoSub);
  }
  /* 12-31 망령 「4식 6령은 2체 배틀 3체 배틀일 때의 세팅도 가능한거지?」: 휴대폰에서 고른 것은 2체용 · 3체용을 따로 둔다 — roster.trainers.<id>.pickN = {2: {o, c}, 3: {o, c}} */
  function pickSlot(t, n) {
    return n === 3 || t.solo === 3 ? 3 : 2;
  }
  /* 지금 들고 가는 4식 · 6령 종류: 휴대폰에서 고른 것(pickN) → 제작기 「2체 기준」에서 고른 것(서브로 바꿔 나가도 2체라 같다). 안 골랐으면 null */
  function twoPickOf(t) {
    const base = (t.pickN || {})[pickSlot(t, twoPids(t).length)] || t.twoPick0 || t.twoPick;
    return base ? { o: [...(base.o || [])], c: [...(base.c || [])] } : null;
  }
  /* 01-02 파편 「메인 빠지는 예외적인 경우라 전위 안 빠짐」 · 망령 「경고만 울리고 할 수 있겐 해둬」: 메인 각성체(각성 (대가) = awaken 'free')도 뺄 수 있고, 막지 않고 알리기만 한다.
     mainOut = 그 편성에서 빠진 메인의 id (미참여거나 메인이 들어 있으면 빈 글) */
  function mainOut(t, ids) {
    const ms = roster().mons || {};
    if (!ids.length) return '';
    return ((t && t.pids) || []).find(id => ms[id] && ms[id].awaken === 'free' && !ids.includes(id)) || '';
  }
  /* 메인을 안 데려가도 대가 A-2 는 걸린다(battle_ui misagMain) — 짤 때 미리 알린다 */
  function mainOutText(id) {
    const m = roster().mons[id];
    const M = ((roster().trainers || {})[m.tid] || {}).misag || {};
    const a2 = (M.items || []).some(x => x.key === 'A-2') ? ' · 대가 A-2 로 아군의 역할이 전부 무효가 된다' : '';
    return josa(`메인 각성체 ${m.name}이(가) 빠진 편성이다. 예외로 허락된 경우만 쓴다${a2}`);
  }
  /* 메인 대신 서브를 데려가는 2체. 휴대폰에서 직접 짠 편성과 같은 꼴(team)로 적힌다 */
  function noMainPids(t, sub) {
    const ms = roster().mons || {};
    return (t.pids || []).filter(id => ms[id] && (id === sub || (ms[id].awaken && ms[id].awaken !== 'free')));
  }
  function noMainSubs(t) {
    return twoSubs(t).filter(id => noMainPids(t, id).length === 2 && mainOut(t, noMainPids(t, id)));
  }
  /* 단추 한 번에 한 칸씩: 6체 → 2체(각성체만) → 2체(보조 각성체를 서브 ① · ② 로 교체) → 2체(메인을 서브 ① · ② 로 교체) → 6체 */
  function twoNext(t) {
    const off = { on: false, sub: '' };
    const team = teamOf(t);
    const swaps = noMainSubs(t).map(sub => ({ on: true, sub, noMain: true }));
    if (team) {
      const now = swaps.findIndex(x => noMainPids(t, x.sub).join() === team.join());
      return (now >= 0 && swaps[now + 1]) || off;
    }
    if (!t.two) return { on: true, sub: '' };
    const S = twoSubs(t);
    const k = S.indexOf(t.twoSub);
    return k + 1 < S.length ? { on: true, sub: S[k + 1] } : swaps[0] || off;
  }
  function twoLabel(t) {
    const team = teamOf(t);
    if (team) return team.length ? `${team.length}체${mainOut(t, team) ? ' · 메인 없이' : ''}` : '미참여';
    if (!t.two) return t.pids && t.pids.length > 6 ? `${t.pids.length}체` : '6체';
    const m = t.twoSub && (roster().mons || {})[t.twoSub];
    return m ? `2체 · 서브 ${m.name}` : '2체';
  }
  const TWO_TITLE =
    '미사그 대학: 누를 때마다 6체 → 2체(각성체만) → 2체(서브 각성체 대신 서브) → 2체(메인 대신 서브) 차례로. 4식 · 6령은 제작기 「2체 기준」에서 고른 것. 휴대폰 「파티」에서 직접 짠 편성이면 누를 때 전부로 돌아간다';
  /* 12-21 슬라임 「2체 뽑기는 여전히 각성체만 됨」: 「서브」 표시가 생기기 전에 불러온 방 시트에는 서브가 없다 —
     서브가 하나도 없으면 제작기에서 서브 표시만 받아 와 방 시트에 적는다(시트의 다른 값은 그대로) */
  async function pullSubs(tid) {
    const t = roster().trainers[tid];
    if (!t || !t.misag || twoSubs(t).length || !DBS().makerParty) return;
    let party = null;
    try {
      party = await DBS().makerParty(t.mkId || tid);
    } catch (e) {
      console.warn('pullSubs', e);
    }
    if (!party || !party.trainer) return;
    const ms = roster().mons || {};
    const ops = party.pokemon
      .filter(doc => ((doc.data && doc.data.data) || doc.data || {}).sub && ms[doc.id] && !ms[doc.id].awaken && (t.pids || []).includes(doc.id))
      .map(doc => [['roster', 'mons', doc.id, 'sub'], true]);
    if (!ops.length) return;
    await setMany(ops);
  }
  async function cycleTwo(tid) {
    if (!roster().trainers[tid]) return false;
    const noSub = !twoSubs(roster().trainers[tid]).length;
    if (noSub && (ST.role === 'gm' || tid === ST.seat)) await pullSubs(tid);
    const t = roster().trainers[tid];
    const n = twoNext(t);
    const ok = n.noMain ? await setNoMain(tid, n.sub) : await setTwo(tid, n.on, n.sub);
    if (ok && t.two && !teamOf(t) && !n.on && !twoSubs(t).length)
      toast(`${t.name} — 6체 기준 · 제작기에서 「서브」로 체크한 포켓몬이 없어 서브 교체는 건너뛰었다`);
    return ok;
  }
  function twoApply(t, on) {
    const oc = Object.assign({}, t.orderCount || {});
    const pk = twoPickOf(t);
    let sv = Object.assign({}, t.twoSave || {});
    for (const k in sv) if (k in oc) oc[k] = sv[k];
    sv = {}; /* 먼저 되돌린다 */
    if (on && pk)
      for (const k of Object.keys(oc)) {
        const m = k.match(/^(order|command)_([a-z]+)$/);
        if (!m) continue;
        const L = (m[1] === 'order' ? pk.o : pk.c) || [];
        if (!L.includes(m[2]) && +oc[k]) {
          sv[k] = oc[k];
          oc[k] = 0;
        }
      }
    return { two: !!on, orderCount: oc, twoSave: Object.keys(sv).length ? sv : null, twoPick: pk };
  }
  async function setTwo(tid, on, sub) {
    const t = roster().trainers[tid];
    if (!t) return false;
    if (!ownTrainer(tid)) return false;
    if (on && !hasAwaken(t)) {
      toast('각성체가 없는 트레이너다');
      return false;
    }
    const twoSub = on && twoSubs(t).includes(sub) ? sub : '';
    const next = Object.assign({}, t, { two: !!on, twoSub, team: null });
    const v = await saveTeam(tid, next);
    if (v) {
      toast(
        `${t.name} — ${on ? twoLabel(next) + ' 기준 (' + twoPids(next).length + '체)' : twoLabel(next) + ' 기준'}` +
          (on && !v.twoPick ? ' · 제작기에서 2체 기준 4식 · 6령을 아직 안 골라 지시 횟수는 그대로' : '')
      );
      renderScene();
    }
    return !!v;
  }
  async function setNoMain(tid, sub) {
    const t = roster().trainers[tid];
    if (!ownTrainer(tid)) return false;
    const team = noMainPids(t, sub);
    if (!(await saveTeam(tid, Object.assign({}, t, { two: true, twoSub: '', team })))) return false;
    toast(`⚠ ${t.name} — ${mainOutText(mainOut(t, team))}`);
    renderScene();
    return true;
  }
  function ownTrainer(tid) {
    if (ST.role === 'gm' || tid === ST.seat) return true;
    toast('내 트레이너만 바꿀 수 있다');
    return false;
  }
  /* 편성 칸을 한 번에 쓴다(extra = 같이 쓸 다른 칸) — 고른 4식 · 6령에 맞춰 횟수도 다시 셈. 못 쓰면 null */
  async function saveTeam(tid, next, extra) {
    const v = twoApply(next, next.two);
    const put = {
      two: v.two || null,
      twoSub: next.twoSub || null,
      team: next.team || null,
      pickN: next.pickN || null,
      twoPick: v.twoPick,
      orderCount: v.orderCount,
      twoSave: v.twoSave
    };
    for (const k of extra || []) put[k] = next[k];
    const ok = await setMany(Object.keys(put).map(k => [['roster', 'trainers', tid, k], put[k]]));
    return ok === false ? null : v;
  }
  /* 휴대폰 「내 편성」 저장: ids = 데려갈 포켓몬(빈 목록 = 미참여), picks = 2체용 · 3체용 4식 · 6령(pickN 꼴).
     전부 고르면 목록을 남기지 않아 나중에 늘어난 포켓몬도 저절로 든다 */
  async function setTeam(tid, ids, picks) {
    const t = roster().trainers[tid];
    if (!t || !ownTrainer(tid)) return false;
    const all = (t.pids || []).filter(id => (roster().mons || {})[id]);
    const team = all.filter(id => ids.includes(id));
    const two = teamPicks(t, team.length);
    const next = Object.assign({}, t, { two, twoSub: '', team: team.length === all.length && !two ? null : team, pickN: picks || t.pickN });
    if (two && !t.two && t.solo) next.orderCount = soloRefill(t);
    if (!(await saveTeam(tid, next))) return false;
    const what = team.length ? `${team.length}체 편성 (${team.map(id => roster().mons[id].name).join(' · ')})` : '미참여';
    sysLog(`${t.name} — ${what}`, 'battle');
    const out = mainOut(t, team);
    toast(out ? `⚠ ${t.name} — ${mainOutText(out)}` : `${t.name} — ${team.length ? team.length + '체로 정했다' : '이번엔 미참여'}`);
    renderScene();
    return true;
  }
  /* 편성은 그대로 두고 2체용 · 3체용 4식 · 6령만 정한다 */
  async function setPicks(tid, picks) {
    const t = roster().trainers[tid];
    if (!t || !ownTrainer(tid)) return false;
    if (!(await saveTeam(tid, Object.assign({}, t, { pickN: picks })))) return false;
    sysLog(`${t.name} — 들고 갈 4식 · 6령을 다시 골랐다`, 'battle');
    toast(`${t.name} — 4식 · 6령을 정했다`);
    renderScene();
    return true;
  }
  /* 1인 기준 시트는 제작기에서 안 고른 항목이 처음부터 0회라, 휴대폰에서 새로 고를 수 있게 가득 값으로 돌려 둔다(고른 것의 남은 횟수는 그대로) */
  function soloRefill(t) {
    const full = window.OM_PPOOL.fullOf(t);
    const oc = Object.assign({}, t.orderCount || {});
    const had = t.twoPick0 || t.twoPick;
    for (const k of Object.keys(full)) {
      const [kind, key] = k.split('_');
      const was = had ? ((kind === 'order' ? had.o : had.c) || []).includes(key) : +oc[k] > 0;
      if (!was) oc[k] = full[k];
    }
    return oc;
  }
  /* 휴대폰에서 지령 종류(협회식 · 십계 …) 바꾸기: 지시 랭크에 맞는 계열로 다시 채우되, 전에도 있던 항목은 남은 횟수를 잇고 각성체 대가로 뺀 항목은 0회.
     picks = 새 계열에 맞춰 다시 고른 2체용 · 3체용 */
  async function setOrderKind(tid, preset, picks) {
    const t = roster().trainers[tid];
    if (!t || !ownTrainer(tid)) return false;
    const PP = window.OM_PPOOL;
    const was = PP.fullOf(t);
    const left = Object.assign({}, t.orderCount || {}, t.twoSave || {});
    const next = Object.assign({}, t, window.OM_ORDERS.auto(t, preset), { twoSave: null });
    const full = PP.fullOf(next);
    next.orderCount = {};
    for (const k of Object.keys(full)) next.orderCount[k] = was[k] && full[k] ? Math.min(full[k], +left[k] || 0) : full[k];
    next.pickN = picks || null;
    const ks = ['commandStyle', 'orderStyle', 'orderBase', 'orderPreset', 'orderType'];
    if (!(await saveTeam(tid, next, ks))) return false;
    sysLog(`${t.name} — 지령 종류를 「${window.OM_ORDERS.presetName(preset)}」(으)로 바꿨다`, 'battle');
    renderScene();
    return true;
  }
  async function loadFromRoster(tid, side) {
    const r = roster();
    const t = r.trainers[tid];
    if (!t) return toast('로스터에 없는 트레이너다');
    if (!seatCanLoad(tid)) return toast('GM 파티는 불러올 수 없다');
    if (sitsOut(t)) return toast(`${t.name} — 이번엔 미참여 (휴대폰 「파티 → 내 편성」이나 불러오기 창의 「미참여」 단추로 바꾼다)`);
    const trainer = JSON.parse(JSON.stringify(t));
    const mons = twoPids(t)
      .map(id => r.mons[id])
      .filter(Boolean)
      .map(x => JSON.parse(JSON.stringify(x)));
    trainer.pids = mons.map(m => m.id);
    /* 비어 있는 특성·포텐셜 효과 글 채우기 (제작기 DB 에 새로 넣은 것) */
    {
      const DU = window.OM_DB_UI;
      if (DU && DU.fillEff && mons.some(m => (m.ability && !m.abilityEff) || (m.pots || []).some(p => !p.eff))) {
        if (DU.ensureMaker) await DU.ensureMaker();
        for (const m of mons) DU.fillEff(m);
      }
    }
    if (!mons.length && !confirm('이 트레이너는 포켓몬이 없다. 그래도 불러올까?')) return;
    let swapOut = null;
    {
      const hs = mergeHosts(side, tid);
      if (hs.length) {
        const pk = await askMerge(hs, trainer, mons, side);
        if (!pk) return;
        if (pk.mode === 'merge') return mergeInto(pk.host, trainer, mons, pk.ord, pk.gT);
        if (pk.mode === 'swap') swapOut = pk.host;
      }
    } /* 10-27 망령: 교체하기 — 고른 트레이너를 빼고 그 자리에 */ /* 10-23 망령: 함께 지시하기 */
    /* 지시 권한 = 배틀에 불러온 사람 (망령 2026-10-22: 덱 빌려 쓰기). 좌석이 남의 파티를 불러오면 내 자리 id 로 올린다 —
    트레이너 id = 내 좌석, 포켓몬 id = 좌석~원래id (rid 에 시트 id). 서버 권한·비밀 지시가 좌석 id 기준이라 그대로 맞는다. 결과 정리는 rid 로 시트에 돌려준다 */
    const borrowAs = nid => {
      trainer.srcTid = tid;
      trainer.id = nid;
      const map = {};
      for (const mon of mons) {
        mon.rid = mon.id;
        mon.id = nid + '~' + mon.id;
        mon.tid = nid;
        map[mon.rid] = mon.id;
      }
      trainer.pids = (trainer.pids || []).map(id => map[id] || id);
    };
    if (ST.role !== 'gm' && tid !== ST.seat) {
      const mine = (B().trainers || {})[ST.seat];
      /* 11-04 23:17 망령 「PL 이 파티 여러 개 쓰기」: 내 자리 트레이너가 이미 있으면 「추가 파티」(id = 내 좌석~2 · ~3 …, 내 것으로 지시 · 조작) 또는 바꾸기 */
      if (mine) {
        const pick = await modalAnswer(
          `<div class="mhead"><h2>파티 하나 더?</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
    <p class="small">내 자리로 「${esc(mine.name)}」가 이미 배틀에 있다.</p>
    <div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap"><span class="sp"></span><button class="btn" data-pk="swap">「${esc(t.name)}」 로 바꾸기</button><button class="btn pri" data-pk="add">추가 파티로 함께 불러오기</button></div>
    <p class="small dim" style="margin-top:8px">추가 파티는 내가 같이 지시한다 (지시 창 · 준비 · 포켓몬 조작). 「자기 것만」 방은 서버 패치(여러 파티)가 들어가 있어야 한다.</p>`,
          'pk'
        );
        if (!pick) return;
        if (pick === 'add') {
          const trs = B().trainers || {};
          let n = 2;
          while (trs[ST.seat + '~' + n]) n++;
          borrowAs(ST.seat + '~' + n);
        } else borrowAs(ST.seat);
      } else borrowAs(ST.seat);
    }
    /* 불러온 사람 = 지시하는 사람 (by). GM 이 불러온 파티는 PL 권한(GM 불간섭) 중에도 GM 이 지시·진행한다 */
    trainer.by = ST.role === 'gm' ? 'gm' : ST.seat;
    /* 10-27 망령: GM 이 여럿(다른 계정 · 다른 닉)이면 PL 권한 중엔 자기가 불러온 트레이너만 다룬다 — 불러온 GM 을 적어 둔다 */
    if (ST.role === 'gm') {
      trainer.byAcct = acctKey() || 'gm';
    } else delete trainer.byAcct; /* 11-14: 키가 없는 GM 도 'gm' 으로 적는다 (PL 권한 비공개 줄 주인 판단) */
    const b0 = JSON.parse(JSON.stringify(B())),
      nb = JSON.parse(JSON.stringify(b0));
    nb.sides = nb.sides || { left: { trainers: [] }, right: { trainers: [] } };
    nb.sides.left = nb.sides.left || { trainers: [] };
    nb.sides.right = nb.sides.right || { trainers: [] };
    nb.trainers = nb.trainers || {};
    nb.mons = nb.mons || {};
    nb.turn = nb.turn || 0;
    nb.phase = nb.phase || 0;
    nb.mode = nb.mode || 2;
    nb.field = nb.field || {};
    nb.cmds = nb.cmds || {};
    nb.order = nb.order || [];
    for (const s of ['left', 'right']) nb.sides[s].trainers = nb.sides[s].trainers.filter(x => x !== trainer.id);
    let swapName = '';
    if (swapOut && swapOut !== trainer.id && nb.trainers[swapOut]) {
      swapName = nb.trainers[swapOut].name || swapOut;
      const at = nb.sides[side].trainers.indexOf(swapOut);
      for (const s of ['left', 'right']) nb.sides[s].trainers = nb.sides[s].trainers.filter(x => x !== swapOut);
      delete nb.trainers[swapOut];
      for (const k in nb.mons) if (nb.mons[k].tid === swapOut) delete nb.mons[k];
      if (nb.cmds) delete nb.cmds[swapOut];
      if (at >= 0) nb.sides[side].trainers.splice(at, 0, '__swap__');
    }
    /* 10-24 망령: 함께 지시하기로 합치지 않고 같은 진영에 따로 세우면 개인전 — 정보를 나누지 않고 서로 적 (벤치의 「⚔ 개인전」을 눌러 같은 팀으로) */
    if (nb.sides[side].trainers.some(x => x !== trainer.id && x !== '__swap__')) trainer.solo = true;
    else delete trainer.solo;
    {
      const ix = nb.sides[side].trainers.indexOf('__swap__');
      if (ix >= 0) nb.sides[side].trainers.splice(ix, 1, trainer.id);
      else nb.sides[side].trainers.push(trainer.id);
    }
    trainer.side = side;
    nb.trainers[trainer.id] = trainer;
    for (const k in nb.mons) if (nb.mons[k].tid === trainer.id) delete nb.mons[k];
    mons.forEach((mon, i) => {
      prepMon(mon, side, i);
      nb.mons[mon.id] = mon;
    });
    /* 바뀐 칸만 쓴다 (점검 3-18) — 트레이너 → 진영 → 포켓몬 순. 좌석은 자기 트레이너·포켓몬·진영 칸만 (턴·필드 같은 기본값은 GM 만) */
    const rk = { trainers: 0, sides: 1, mons: 2 };
    let ops = diffOps(['battle'], b0, nb, 3);
    if (ST.role !== 'gm') ops = ops.filter(o => o[0][1] in rk);
    ops.sort((x, y) => (rk[x[0][1]] ?? 3) - (rk[y[0][1]] ?? 3));
    /* 11-07 망령 「준비 완료 안 눌렀는데 준비 해제가 뜬다(지시 창이 뿌옇게 잠김)」: 지난 배틀 마지막 턴(턴이 먼저 열린 뒤 누른 준비)이 그대로 남아 새 배틀에서 잠겨 있었다 — 시합 개시 전에 파티를 등록하면 그 트레이너의 준비 표시를 비운다 */
    {
      const RD = ST.state.ready || {};
      if (!(+nb.turn > 0)) {
        if (RD[trainer.id]) ops.push([['ready', trainer.id], null]);
        if (swapName && swapOut && RD[swapOut]) ops.push([['ready', swapOut], null]);
      }
    }
    const ok = await setMany(ops);
    if (ok) {
      {
        const d = dupItems(mons);
        if (d.length && B().started) {
          /* 시합 개시 전이면 배틀 화면의 준비 점검(dupWatch)이 한 번 알린다 */ const tx = dupItemText(trainer.name, d);
          selfLog(tx);
          setTimeout(() => toast(tx), 400);
        }
      }
      toast(`${trainer.name} 파티 ${mons.length}체를 불러왔다`);
      sysLog(
        swapName
          ? `${swapName} → ${trainer.name} 교체 (${side === 'left' ? '좌측' : '우측'}) · ${mons.length}체`
          : `${trainer.name} (${side === 'left' ? '좌측' : '우측'}${trainer.solo ? ' · 개인전' : ''}${t.two || teamOf(t) ? ' · ' + twoLabel(t) + ' 기준' : ''}) 파티 등록 · ${mons.length}체`,
        'battle'
      );
      VIEW = 'battle';
      renderScene();
    }
  }

  /* ── 조각 081_wild_uses.js — 야생의 『주인의 칙령』 · 『주인의 호령』 횟수 ── */
  /* 01-03 망령 「2회로 맞추되 3~4회로 조정도 쉽게 해둬야하고」: 지시 창 · 던전 야생 탭에 같이 쓰는 단추 줄. 고른 값은 시트의 wildN (없으면 기본 2회) */
  const WILD_USES_PICK = [1, 2, 3, 4];
  function wildUsesHTML(t) {
    const OD = window.OM_ORDERS;
    if (ST.role !== 'gm' || !OD.wildOrders(t)) return '';
    const now = OD.wildUses(t);
    const btn = n =>
      `<button type="button" class="${n === now ? 'on' : ''}" aria-pressed="${n === now}" data-wilduse="${n}" data-tid="${esc(t.id)}">${n}회</button>`;
    return `<div class="wilduse" title="이 야생 무리가 한 배틀에 쓰는 횟수 (능력 · 회복은 같이 센다)"><span>칙령 · 호령</span>${WILD_USES_PICK.map(btn).join('')}</div>`;
  }
  /* 배틀 중이면 이미 쓴 만큼은 쓴 대로 두고 남은 횟수만 늘리고 줄인다 */
  function wildShift(t, n) {
    const OD = window.OM_ORDERS;
    const next = OD.wildOrders(Object.assign({}, t, { wildN: n }));
    const was = OD.fill(t, t.orderBase || 1);
    for (const k in next.orderCount) {
      const used = Math.max(0, (was[k] || 0) - (+(t.orderCount || {})[k] || 0));
      next.orderCount[k] = Math.max(0, next.orderCount[k] - used);
    }
    return next;
  }
  async function setWildUses(tid, n) {
    const ops = [];
    const put = (base, kit) => Object.entries(Object.assign({ wildN: n }, kit)).forEach(([k, v]) => ops.push([[...base, tid, k], v]));
    const sheet = (roster().trainers || {})[tid];
    const fighter = (B().trainers || {})[tid];
    if (sheet) put(['roster', 'trainers'], window.OM_ORDERS.wildOrders(Object.assign({}, sheet, { wildN: n })));
    if (fighter) put(['battle', 'trainers'], wildShift(fighter, n));
    if (await setMany(ops)) toast(`칙령 · 호령 ${n}회`);
  }
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-wilduse]');
    if (!btn) return;
    e.preventDefault();
    for (const x of btn.parentElement.children) x.classList.toggle('on', x === btn);
    setWildUses(btn.dataset.tid, +btn.dataset.wilduse);
  });
  /* ── 조각 08_encounter.js — 던전 조우 · 야생 배치 ── */
  /* ---------- 던전 조우 (10-26 망령: 「위치에 야생 포켓몬을 배치해서 곧바로 배틀 진입」) ----------
   일행 트레이너(좌)와 방에 둔 야생 무리(우, 시트의 GM 트레이너)로 배틀 칸을 새로 차린다. 같은 진영 일행은 한 팀(개인전 아님).
   동행 포켓몬(roster.trainers.<id>.walk)은 에리어 A·B·C 순으로 내밀기 예약 — 「시합 개시」를 누르면 바로 나온다. 야생도 같은 수만큼 예약.
   o = {left:[트레이너 id], right:[트레이너 id], walk:{tid:[mid]}, wn:동행 수, dg:{did,rid}}
   11-04 망령 「3:2 가 아니야. 2:2지」 · 「던전 배틀에는 동행만」: 일행은 동행 포켓몬만 배틀 칸에 넣는다(동행을 안 골랐으면 살아 있는 앞 wn 체).
   에리어는 2칸(야생이 1체면 1칸) — 일행 동행 수가 아니라 야생 수로 정한다. 보스방(야생 5체)도 2:2.
   불러온 GM 계정(byAcct)을 일행 · 야생 트레이너에 적는다 — PL 권한 중인 다른 GM 화면에 야생 지시 창이 뜨던 것.
   배틀 칸이 차 있을 때 묻는 것은 브라우저 confirm 대신 웹툴 창(자동 진행이 멈추지 않게). */
  function askOk(q, yes, no) {
    return new Promise(res => {
      const md = openModal(
        `<div class="mhead"><h2>확인</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="small" style="white-space:pre-wrap;margin-bottom:10px">${esc(String(q || ''))}</div><div class="row"><span class="sp"></span><button class="btn" data-ok="0">${esc(no || '아니요')}</button><button class="btn pri" data-ok="1">${esc(yes || '예')}</button></div>`
      );
      let done = false;
      const fin = v => {
        if (done) return;
        done = true;
        closeModal();
        res(v);
      };
      md.querySelectorAll('[data-ok]').forEach(b => (b.onclick = () => fin(b.dataset.ok === '1')));
      const x = md.querySelector('[data-x]');
      if (x)
        x.addEventListener('click', () => {
          if (!done) {
            done = true;
            res(false);
          }
        });
    });
  }
  async function encounter(o) {
    if (ST.role !== 'gm') return false;
    const r = roster();
    const L = (o.left || []).filter(id => r.trainers[id] && !sitsOut(r.trainers[id])),
      R = (o.right || []).filter(id => r.trainers[id] && !L.includes(id));
    if (!R.length) {
      toast('야생 무리 트레이너가 시트에 없다');
      return false;
    }
    const b0 = B();
    if (Object.keys(b0.trainers || {}).length && !(await askOk('지금 배틀 칸을 비우고 조우 배틀을 차릴까? (좌석은 남는다)', '차린다', '그만둔다')))
      return false;
    const WN = Math.max(1, Math.min(3, +o.wn || 2));
    const gk = acctKey();
    const ALF = o.dg && window.OM_DG_UI && window.OM_DG_UI.alFoe ? +window.OM_DG_UI.alFoe(o.dg.did, o.dg.rid) || 0 : 0;
    let MQN = 0;
    let FE = null; /* 11-16 던전 필드 효과 = 야생 쪽 필드 전개 (아래 R 을 만든 뒤) */
    const nb = {
      turn: 0,
      phase: 0,
      mode: 2,
      sides: { left: { trainers: [] }, right: { trainers: [] } },
      trainers: {},
      mons: {},
      field: {},
      cmds: {},
      order: [],
      dg: o.dg || null
    };
    const seats = ST.state.seats || {};
    const all = [];
    const put = (tid, side) => {
      const t = JSON.parse(JSON.stringify(r.trainers[tid]));
      t.pids = twoPids(t);
      Object.assign(t, window.OM_ORDERS.wildOrders(t));
      if (side === 'left') {
        const w = ((o.walk || {})[tid] || []).filter(id => (t.pids || []).includes(id) && r.mons[id]);
        t.pids = w.length ? w : (t.pids || []).filter(id => r.mons[id] && ((r.mons[id].hp || {}).cur ?? 1) > 0).slice(0, WN);
      }
      const ms = (t.pids || [])
        .map(id => r.mons[id])
        .filter(Boolean)
        .map(x => JSON.parse(JSON.stringify(x)));
      /* 10-31 망령 「『와일드』 ×1.25 가 웹툴에서 사라진다」: prepMon 이 mod 를 비우니 배율은 포텐셜로만 건다 — 야생 시트에 『와일드』 · 『와일드 보스』 포텐셜이 없으면 붙인다 */
      /* 11-04 망령 경계도 단계(노트 27): 던전 조우면 경계도 단계만큼(dg_alrule.js) — 레벨을 올리고 실수치를 다시 셈 */
      if (side === 'right' && ALF > 0)
        ms.forEach(m => {
          const S = window.OM_STATS;
          if (!S || !Array.isArray(m.base)) return;
          m.lv = (+m.lv || 0) + ALF;
          const full = !m.hp || m.hp.cur >= m.hp.max;
          m.stats = S.statsOf(m.base, m.iv, m.ev, m.lv);
          {
            const raw = m.stats.slice();
            (m.statCp || []).forEach((j, i) => {
              if (j != null && j !== '' && i > 0) m.stats[i] = raw[+j];
            });
            (m.statAdd || []).forEach((v, i) => {
              if (+v) m.stats[i] = Math.max(1, m.stats[i] + +v);
            });
          }
          m.hp = m.hp || {};
          m.hp.max = m.stats[0];
          m.hp.cur = full ? m.hp.max : Math.min(+m.hp.cur || 0, m.hp.max);
          if (m.sheetHp != null) m.sheetHp = m.hp.max;
        });
      /* 11-04 망령 「미궁 포텐셜 자체는 던전 배틀 내에 적용되는 고유 같은 거야」: 던전의 『미궁 포텐셜』(d.mq)을 그 방 야생 트레이너의 고유로 붙인다 — 배틀 「포텐셜 발동」 · 자동화가 고유와 같이 돈다 */
      if (side === 'right' && o.dg && window.OM_DG_GIM) {
        try {
          const n = window.OM_DG_GIM.mqInject(t, o.dg.did);
          if (n) MQN = n;
        } catch (e) {
          console.warn('미궁', e);
        }
      }
      if (side === 'right' && t.wild)
        ms.forEach(m => {
          m.pots = Array.isArray(m.pots) ? m.pots : [];
          if (!m.pots.some(p => p && /^와일드( 보스)?$/.test(p.name))) {
            const nm = m.boss ? '와일드 보스' : '와일드';
            m.pots.push({ slot: m.pots.length, name: nm, kind: '', eff: m.boss ? '모든 능력치 ×1.5' : '모든 능력치 ×1.25', ph: false });
            if (!m.role) m.role = nm;
          }
        });
      delete t.walk;
      delete t.solo;
      t.side = side;
      t.by = seats[tid] && side === 'left' ? tid : 'gm';
      if (t.by === 'gm' && gk) t.byAcct = gk;
      else delete t.byAcct;
      nb.sides[side].trainers.push(tid);
      nb.trainers[tid] = t;
      ms.forEach((m, i) => {
        prepMon(m, side, i);
        nb.mons[m.id] = m;
        all.push(m);
      });
      return ms;
    };
    /* 10-26 던전 시험: 일행이 셋이고 에리어가 3칸인데 앞 사람의 동행 둘이 먼저 다 차지해 레온은 한 마리도 못 나갔다 — 트레이너마다 1번 동행부터 번갈아 (1번들 → 2번들 …) */ const per =
      [];
    L.forEach(tid => {
      const ms = put(tid, 'left');
      per.push(ms.filter(m => m && m.hp.cur > 0));
    });
    /* 11-04: put 이 동행(없으면 앞 wn 체)만 남기므로 그 순서 그대로 */ const lw = [];
    for (let i = 0; per.some(x => x[i]); i++)
      per.forEach(x => {
        if (x[i]) lw.push(x[i]);
      });
    /* 01-02 망령 「던전 배틀에서 불려왔을 때 함께 지시하기 설정 안되있어? 왜 안묶여 있어」: 일행이 둘 이상이면 처음부터 한 팀 */
    if (L.length > 1) joinInBattle(nb, L);
    const rw = [];
    R.forEach(tid =>
      put(tid, 'right').forEach(m => {
        if (m.hp.cur > 0) rw.push(m);
      })
    );
    {
      try {
        if (o.dg && window.OM_DG_UI && window.OM_DG_UI.feField) {
          const wt = R[0],
            T = nb.trainers[wt] || {};
          FE = window.OM_DG_UI.feField(o.dg.did, wt, T.name);
          if (FE) nb.field.stage = FE.stage;
        }
      } catch (e) {
        console.warn('필드 효과', e);
        FE = null;
      }
    }
    {
      const DU = window.OM_DB_UI;
      if (DU && DU.fillEff && all.some(m => (m.ability && !m.abilityEff) || (m.pots || []).some(p => !p.eff))) {
        try {
          if (DU.ensureMaker) await DU.ensureMaker();
          all.forEach(m => DU.fillEff(m));
        } catch (e) {}
      }
    }
    const AR = ['a', 'b', 'c'];
    const n = Math.max(1, Math.min(2, rw.length || 2));
    nb.mode = n;
    lw.slice(0, n).forEach((m, i) => (m.pend = AR[i]));
    rw.slice(0, n).forEach((m, i) => (m.pend = AR[i]));
    if (
      !(await setMany([
        [['battle'], nb],
        [['ready'], {}]
      ]))
    )
      return false;
    if (L.length > 1) await joinAfter(L[0], ((b0.trainers || {})[L[0]] || {}).coAdd);
    await set(['scene'], 'battle'); /* 11-07: 지난 배틀의 준비 표시가 남아 지시 창이 잠기던 것 */
    if (ALF > 0) sysLog(`⚠ 경계도 · 던전 기믹 — 야생 Lv +${ALF} (조우 때 자동)`, 'battle');
    if (FE) {
      sysLog(FE.lines.join('\n'), 'battle');
      if (FE.stage.auto && window.OM_BATTLE_UI && window.OM_BATTLE_UI.fieldAuto) {
        try {
          await window.OM_BATTLE_UI.fieldAuto('deploy');
        } catch (e) {
          console.warn('필드 전개 구문', e);
        }
      }
    }
    if (MQN)
      sysLog(
        `♛ 『미궁 포텐셜』 ${window.OM_DG_GIM.mqFor(o.dg.did)
          .map(p => '『' + p.name + '』')
          .join(' ')} — 야생 쪽 고유로 붙었다`,
        'battle'
      );
    {
      const rd = rw.filter(m => m.raid && +m.raid.segments > 0);
      if (rd.length)
        sysLog(
          rd.map(m => `♛ ${m.name} 「레이드 배틀 : ${m.raid.segments}」 — 최대 HP 1/${m.raid.segments} 마다 배리어 (조우 때 자동)`).join('\n'),
          'battle'
        );
    }
    sysLog(
      `⚔ 야생 조우${o.title ? ' — ' + o.title : ''}\n${L.map(t => r.trainers[t].name).join(' · ') || '일행'} VS ${rw.map(m => '야생의 ' + m.name).join(' · ') || R.map(t => r.trainers[t].name).join(' · ')}${
        lw.length
          ? `\n먼저 나갈 포켓몬(예약): ${lw
              .slice(0, n)
              .map(m => m.name)
              .join(' · ')}`
          : ''
      }${
        lw.length > n
          ? ` — 에리어가 ${n}칸이라 ${lw
              .slice(n)
              .map(m => m.name)
              .join(' · ')} 은(는) 벤치에`
          : ''
      }\n「시합 개시」를 누르면 시작`,
      'battle'
    );
    VIEW = 'battle';
    renderScene();
    return true;
  }

  /* ---------- 알까기 (개체값) ---------- */
  /* 10-24 망령: 배틀에서 굴린 후보도 시트 포켓몬(roster, 빌려 쓰기면 rid)의 ivRolls 에 남긴다 — 시트 알까기 · 제작기와 같은 칸 */
  const ivRm = mon => ((ST.state.roster || {}).mons || {})[mon.rid || mon.id] || null;
  function ivKeep(mon, rolls) {
    const rm = ivRm(mon);
    if (!rm) return;
    const R = rm.ivRolls || {};
    set(['roster', 'mons', rm.id, 'ivRolls'], { rolls: rolls.map(r => r.slice()), x: +R.x || 0, r: (+R.r || 0) + (R.rolls ? rolls.length : 0) });
  }
  function openHatch(tid) {
    const b = B();
    const tr = (b.trainers || {})[tid];
    const list = Object.values(b.mons || {})
      .filter(m => m.tid === tid)
      .sort((a, b) => a.slot - b.slot);
    if (!list.length) return toast('포켓몬이 없다');
    const count = S().hatchCount(tr);
    const m =
      openModal(`<div class="mhead"><h2>알까기 — ${esc(tr.name)}</h2><span class="small muted">육성 ${esc(tr.ranks.육성 || '-')} → ${count}회 굴림. 포켓몬마다 하나를 고른다 (맵툴 reroll_iv 와 같음)</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  ${list
    .map(mon => {
      const cur = mon.iv && S().ivSum(mon.iv) ? mon.iv : null;
      const rm = ivRm(mon);
      const sv = (((rm || mon).ivRolls || {}).rolls || [])
        .filter(r => Array.isArray(r) && r.length === 6)
        .map(r => S().ivNorm(r, mon)); /* 11-26 분류 고정(천부 · 금관) */
      const rolls = sv.length ? sv.map(r => r.slice()) : cur ? [] : S().hatch(count, mon);
      mon._rolls = rolls;
      if (!sv.length && rolls.length)
        ivKeep(
          mon,
          rolls
        ); /* 처음 굴린 후보도 시트에 남긴다 */ /* 10-24 망령: 시트에 남은 후보(ivRolls)가 있으면 그대로, 이미 깐 포켓몬은 새로 굴리지 않는다 — 「🎲 재굴림」을 눌러야 새 후보 */
      return `<div class="card" data-mid="${mon.id}"><div class="row"><b>${esc(mon.name)}</b><span class="small muted">지금: ${cur ? cur.join('/') + ' (합 ' + S().ivSum(cur) + ')' : '없음 (전부 0)'}</span><span class="sp"></span><button class="btn sm ${cur ? 'pri' : ''}" data-re="${mon.id}">${cur ? '🎲 재굴림' : '다시 굴림'}</button></div>
    <div class="ivs" style="margin-top:6px">${rolls.length ? rolls.map((r, i) => `<button class="btn" data-iv="${i}">${r.join('/')} <span class="muted">합 ${S().ivSum(r)}</span></button>`).join('') : '<span class="small muted">남아 있는 후보가 없어 지금 값을 그대로 둔다 — 새로 깔려면 「🎲 재굴림」</span>'}</div></div>`;
    })
    .join('')}
  <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn pri" id="ivApply">고른 것 적용</button></div>`);
    const chosen = {};
    m.querySelectorAll('.card').forEach(c => {
      c.querySelectorAll('[data-iv]').forEach(
        bt =>
          (bt.onclick = () => {
            c.querySelectorAll('[data-iv]').forEach(x => x.classList.remove('on'));
            bt.classList.add('on');
            chosen[c.dataset.mid] = +bt.dataset.iv;
          })
      );
      $('[data-re]', c).onclick = () => {
        const mon = list.find(x => x.id === c.dataset.mid);
        mon._rolls = S().hatch(count, mon);
        ivKeep(mon, mon._rolls);
        delete chosen[mon.id];
        const box = $('.ivs', c);
        box.innerHTML = mon._rolls
          .map((r, i) => `<button class="btn" data-iv="${i}">${r.join('/')} <span class="muted">합 ${S().ivSum(r)}</span></button>`)
          .join('');
        box.querySelectorAll('[data-iv]').forEach(
          bt =>
            (bt.onclick = () => {
              box.querySelectorAll('[data-iv]').forEach(x => x.classList.remove('on'));
              bt.classList.add('on');
              chosen[mon.id] = +bt.dataset.iv;
            })
        );
      };
    });
    $('#ivApply', m).onclick = async () => {
      const b0 = JSON.parse(JSON.stringify(B())),
        nb = JSON.parse(JSON.stringify(b0));
      let n = 0;
      for (const mon of list) {
        if (chosen[mon.id] == null) continue;
        const iv = mon._rolls[chosen[mon.id]];
        const t = nb.mons[mon.id];
        const full = t.hp.cur >= t.hp.max;
        t.iv = iv;
        t.stats = S().statsOf(t.base, iv, t.ev, t.lv);
        const oldMax = t.hp.max;
        t.hp.max = t.stats[0];
        t.hp.cur = full ? t.hp.max : Math.max(1, Math.min(t.hp.max, t.hp.cur + t.hp.max - oldMax));
        n++;
      }
      closeModal();
      if (n && (await setDiff(['battle', 'mons'], b0.mons, nb.mons, 2))) toast(n + '체의 개체값을 적용했다');
    };
  }

  /* ── 조각 09_mon_detail.js — 포켓몬 상세 ── */
  /* ---------- 포켓몬 상세 ---------- */
  /* 상성 칩 묶음 (도감과 같은 꼴) */
  /* 상세 창용 큰 상성판: 약점 · 내성 두 칸, 배율 띠 + 큰 타입 칩 */
  function affHtml(m) {
    const TYPES = [
      'Normal',
      'Fire',
      'Water',
      'Electric',
      'Grass',
      'Ice',
      'Fighting',
      'Poison',
      'Ground',
      'Flying',
      'Psychic',
      'Bug',
      'Rock',
      'Ghost',
      'Dragon',
      'Dark',
      'Steel',
      'Fairy'
    ];
    const Bt = window.OM_BATTLE;
    if (!Bt) return '';
    const rows = TYPES.map(t => {
      const e = Bt.effectiveness([t], m, {});
      return [t, e && typeof e === 'object' ? +e.value : +e];
    }).filter(x => x[1] !== 1);
    const grp = list =>
      list
        .map(([v, l, c]) => {
          const ch = rows
            .filter(x => (x[1] >= 8 ? 8 : x[1] > 0 && x[1] <= 0.125 ? 0.125 : x[1]) === v)
            .map(x => typeChip(x[0]))
            .join('');
          return ch ? `<div class="afr ${c}"><i>${l}</i><div class="afc">${ch}</div></div>` : '';
        })
        .join('');
    const W = grp([
        [8, '×8', 'w8'],
        [4, '×4', 'w4'],
        [2, '×2', 'w2']
      ]),
      R = grp([
        [0.5, '×½', 'r2'],
        [0.25, '×¼', 'r4'],
        [0.125, '×⅛', 'r8'],
        [0, '×0', 'r0']
      ]); /* 11-07 망령 「실로넨 얼음 8배가 4배로」: 3타입 8배 · 1/8 묶음 */
    return `<div class="aff"><div class="afcol wk"><div class="afh">약점</div>${W || '<div class="afnone">없음</div>'}</div><div class="afcol rs"><div class="afh">내성 · 무효</div>${R || '<div class="afnone">없음</div>'}</div></div>`;
  }
  function openMon(mid) {
    const b = B();
    const m = (b.mons || {})[mid];
    if (!m) return;
    const tr = (b.trainers || {})[m.tid] || { name: '' };
    const full =
      ST.role === 'gm' ||
      ST.seat === m.tid ||
      !!(
        window.OM_BATTLE_UI &&
        window.OM_BATTLE_UI.canEditMon &&
        window.OM_BATTLE_UI.canEditMon(mid)
      ); /* 10-25: 함께 지시(co · 합치기) 중이면 같이 쓰는 포켓몬도 상세 창 */
    /* 내 것이 아니면 상세 창 대신 도감 — 해석한 만큼만 보인다 (같은 편은 도감 규칙대로 전부) */
    if (!full && window.OM_DEX_UI) {
      /* 11-26 PL 제보 「클릭하면 일루젼이 아닌 모습으로 나온다」: 변장 중이면 변장한 모습의 도감 (battle_ui illuDexOf) */
      const v = window.OM_BATTLE_UI && window.OM_BATTLE_UI.illuDex ? window.OM_BATTLE_UI.illuDex(mid) : { mid };
      if (!v.mid) return toast(`「${v.name}」 — 공개된 도감 없음`);
      return window.OM_DEX_UI.open(v.mid, ST.seat || '_view', false, { asField: !!v.asField });
    }
    const K = S().STATS_KO;
    const pct = m.hp.cur > 0 ? Math.max(1, Math.round((m.hp.cur / m.hp.max) * 100)) : 0;
    const stat6 = `<div class="dxst wide">${m.ranks.map((r, i) => `<div><small>${K[i]}</small><b>${esc(r)}</b>${full ? `<em title="종족치 · 실수치">${m.base[i]} · ${m.stats[i]}</em>` : ''}</div>`).join('')}</div>`;
    const an = (kind, name) =>
      full && name && name !== '-'
        ? ` <button class="btn xs ghost anb" data-an="${esc(kind)}" data-ann="${esc(name)}" title="로그에 출력">📢 출력</button>`
        : '';
    const hpRow = full
      ? `<div class="hpq"><span class="k">HP 조작</span><input type="text" id="hpd" placeholder="숫자 · 1/8" title="숫자 또는 분수(최대 HP 기준)"><button class="btn sm hpdmg" id="hpDmg">대미지</button><button class="btn sm hpheal" id="hpHeal">회복</button><button class="btn sm ghost hpheal2" id="hpFull">전부 회복</button>${(() => {
          const l = m.hp.latest;
          const ok = l != null && +l !== +m.hp.cur;
          return `<button class="btn sm ghost hpundo" id="hpUndo" ${ok ? '' : 'disabled'} title="${ok ? `가장 최근의 피해·회복을 취소 — HP ${m.hp.cur} → ${l} (한 번 더 누르면 다시 적용)` : '되돌릴 피해·회복이 없다'}">↶ 되돌리기${ok ? ` <small>${+l > +m.hp.cur ? '+' : '−'}${Math.abs(l - m.hp.cur)}</small>` : ''}</button>`;
        })()}
  <span class="qs">${['1/16', '1/8', '1/4', '1/3', '1/2'].map(f => `<button class="btn xs" data-hpf="${f}" title="최대 HP 의 ${f} 대미지">−${f}</button>`).join('')}</span><span class="qs qh">${['1/16', '1/8', '1/4', '1/3', '1/2'].map(f => `<button class="btn xs" data-hph="${f}" title="최대 HP 의 ${f} 회복">+${f}</button>`).join('')}</span><span class="sp"></span><button class="btn xs ghost" id="hpWin" title="완화 배율·반동·드레인 계산 창">「HP」 창</button></div>`
      : '';
    const effHtml = (kind, name, fallback) => window.OM_DB_UI.effectHtml(kind, name) || `<span class="small dim">${esc(fallback || '')}</span>`;
    /* 10-21 망령: 시트와 같은 카드 — 포텐셜은 분류 꼬리표 · 「」【】 강조 · ① ② 줄 나눔, 기술은 타입 색 띠 카드 */
    const SH = window.OM_SHEET_UI || {};
    const pf = SH.potFmt || (t => esc(t || ''));
    const pk = SH.potKind || (k => ({ no: '', lab: k || '' }));
    const HUE = SH.POT_HUE || {};
    const potCard = (p, kind) => {
      const k = pk(kind || p.kind);
      const hue = kind === '전용' ? '#ffd84a' : HUE[k.lab] || '#3fc7c0';
      return `<div class="potc${p.ph ? ' ph' : ''}${kind === '전용' ? ' ex' : ''}" style="--ph:${hue}"><div class="poth"><span class="potk">${k.no ? `<em>${esc(k.no)}</em>` : ''}${k.lab ? `<span>${esc(k.lab)}</span>` : ''}</span><b class="potn">${esc(p.name)}${p.ph ? ' <small>(미정)</small>' : ''}</b><span class="sp"></span>${p.ph ? '' : an('pot', p.name)}</div>${p.ph ? '' : `<div class="pote">${pf(String(p.eff || '').replace(/<br\s*\/?>/gi, '\n'))}</div>`}</div>`;
    };
    const tcol = en => {
      try {
        return S().typeColor(en).bg;
      } catch (e) {
        return '#666';
      }
    };
    const ctSpan = mv => {
      const c = contactOf(mv);
      return c === 'O'
        ? '<span class="mvct" title="접촉 기술">접촉</span>'
        : c === 'X'
          ? '<span class="mvct no" title="비접촉 기술">비접촉</span>'
          : '';
    };
    const mvCard = mv => {
      const pr = +mv.prio || 0;
      return `<div class="mvc" style="--tc:${tcol(mv.typeEn)}"><div class="mvh">${typeChip(mv.typeEn)}<b class="mvn">${esc(mv.name)}</b>${mv.half ? '<span class="small muted">½</span>' : ''}${mv.missing ? '<span class="small" style="color:var(--red)">DB 없음</span>' : ''}${mv.adj ? '<span class="mvadj" title="이 포켓몬만 조정한 기술">조정됨</span>' : ''}<span class="sp"></span><span class="mvcat c-${{ 물리: 'p', 특수: 's', 변화: 'x' }[mv.cat] || 'x'}">${esc(mv.cat || '-')}</span>${ctSpan(mv)}</div><div class="mvs"><span><small>위력</small><b>${mv.pow || '-'}</b></span><span><small>명중</small><b>${mv.acc || '필중'}</b></span><span><small>범위</small><b>${esc(mv.range || '-')}</b></span><span class="${pr ? 'hot' : ''}"><small>우선</small><b>${pr > 0 ? '+' + pr : pr}</b></span></div>${mv.eff ? `<div class="mve">${pf(mv.eff)}</div>` : ''}</div>`;
    };
    const pots = (m.pots || []).filter(p => p && p.name);
    const md =
      openModal(`<div class="mhead"><h2>${esc(m.name)} <span class="small muted">상세</span></h2><span class="sp"></span>${window.OM_SHEET_UI && window.OM_SHEET_UI.openCard ? '<button class="btn sm" id="dxCard" title="이 포켓몬을 한 장으로 요약해서 본다 · PNG 저장">한 장 요약</button>' : ''}<button class="btn ghost" data-x>닫기</button></div>
  <div class="dxhead"><div class="dxpic" style="${m.image ? `background-image:url('${cssu(m.image)}')` : ''}"></div>
   <div class="dxinfo"><div class="dxname">${esc(m.name)}<span class="lv">Lv.${m.lv}</span><span class="small muted">${esc(tr.name)}</span><span class="row ${full ? 'dxed' : ''}" ${full ? 'data-ed="types" title="눌러서 타입 바꾸기"' : ''} style="gap:4px;display:inline-flex">${m.types
     .filter(t => t !== '-')
     .map(typeChip)
     .join(
       ''
     )}</span>${full ? `<button class="btn xs ghost" data-ed="types" title="18 타입 단추로 타입 바꾸기">타입 변경</button>${m.typesOrig ? '<button class="btn xs ghost" data-ed="types0" title="원래 타입으로">원래대로</button>' : ''}` : ''}${m.tera && m.tera !== '-' ? `<span class="badge">테라 ${esc(m.tera)}</span>` : ''}${m.role ? `<span class="badge">${esc(m.role)}</span>` : ''}${m.pride ? `<span class="badge">프라이드 ${esc(m.pride)}</span>` : ''}</div>
    <div class="dxhp"><div class="hpbar ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></div><span class="mono">${full ? m.hp.cur + ' / ' + m.hp.max : pct + '%'}</span></div>
    <div class="dxrow"><span class="k">특성</span><span><b class="${full ? 'dxed' : ''}" ${full ? 'data-ed="ability" title="눌러서 특성 바꾸기"' : ''}>${esc(m.ability || '-')}</b>${m.abilityOrig != null ? `<span class="small dim"> (원래 ${esc(m.abilityOrig || '없음')})</span>` : ''}${full ? `<button class="btn xs ghost" data-ed="ability" title="특성 DB 에서 골라 바꾸기">특성 변경</button>${m.abilityOrig != null ? '<button class="btn xs ghost" data-ed="ability0">원래대로</button>' : ''}` : ''}${an('trait', m.ability)}<div class="dbmini">${effHtml('trait', m.ability, m.abilityEff)}</div></span></div>
    <div class="dxrow"><span class="k">소지품</span><span>${MK_ITEMICON.html(m.item)}<b class="${full ? 'dxed' : ''}" ${full ? 'data-ed="item" title="눌러서 소지품 바꾸기"' : ''}>${esc(m.item || '-')}</b>${full ? `<button class="btn xs ghost" data-ed="item" title="소지품 DB 에서 골라 지니게 하기">착용</button>${m.item ? '<button class="btn xs ghost" data-ed="item0" title="소지품 떼기">떼기</button>' : ''}` : ''}${an('item', m.item)}<div class="dbmini">${effHtml('item', m.item, m.itemEff)}</div></span></div>${(m.items2 || []).map((x, k) => (x && (x.item || full) ? `<div class="dxrow"><span class="k">소지품 ${k + 2}</span><span><b class="${full ? 'dxed' : ''}" ${full ? `data-ed="itemx:${k}" title="눌러서 소지품 ${k + 2} 바꾸기"` : ''}>${esc(x.item || '-')}</b>${full ? `<button class="btn xs ghost" data-ed="itemx:${k}" title="소지품 DB 에서 골라 ${k + 2}번 칸에 지니게 하기">착용</button>${x.item ? `<button class="btn xs ghost" data-ed="itemx0:${k}" title="소지품 ${k + 2} 떼기">떼기</button>` : ''}` : ''}${x.item ? an('item', x.item) : ''}<div class="dbmini">${x.item ? effHtml('item', x.item, x.itemEff) : ''}</div></span></div>` : '')).join('')}${full && (m.items2 || []).length < 2 ? `<div class="dxrow"><span class="k"></span><span><button class="btn xs ghost" data-ed="itemadd" title="소지품 칸을 하나 더 만들고 바로 착용 (지금 배틀의 이 포켓몬만)">+ 소지품 칸</button></span></div>` : ''}
   </div><div class="dxside dxaffs"><div class="k">상성</div>${affHtml(m)}</div></div>
  <div class="dxlow"><div class="dxabil ${full ? 'dxed' : ''}" ${full ? 'data-ed="base" title="눌러서 종족치 바꾸기"' : ''}><div class="k">능력${full ? ' <button class="btn xs ghost" data-ed="base" title="랭크 한 단계씩 ▲▼ 또는 수치 입력">종족치 변경</button>' : ''}</div>${stat6}</div><div class="dxnowc">${(() => {
    const U = window.OM_BATTLE_UI;
    if (U && U.nowEditHtml) return U.nowEditHtml(m, full);
    if (!U || !U.nowParts || !m.entry) return '<div class="k">랭크 · 상태</div><div class="small dim">필드에 나와 있지 않다</div>';
    const P = U.nowParts(m);
    const row = (k, h) => `<div class="dxnow"><div class="k">${k}</div><div class="rks">${h || '<span class="small dim">없음</span>'}</div></div>`;
    return row('랭크 · 배율', P.rank) + row('상태', P.state) + row('효과', P.fx);
  })()}</div></div>
  ${hpRow}
  <div class="sec">기술 <span class="note">${m.moves.length}개</span></div>
  <div class="smvg dxmvg">${m.moves.map(mvCard).join('')}</div>
  ${pots.length ? `<div class="sec">포텐셜 <span class="note">${pots.filter(p => !p.ph).length}</span></div><div class="dxpots dxpc">${pots.map(p => potCard(p)).join('')}</div>` : ''}
  <div class="sec">전용 포텐셜 <span class="note">${esc(m.name)}</span></div>${m.excl || (m.exclX || []).length ? `<div class="dxpots dxpc">${[...(m.excl ? [m.excl] : []), ...(m.exclX || [])].map(p => potCard(p, '전용')).join('')}</div>` : '<div class="small dim" style="padding:4px 2px">전용 포텐셜이 없다</div>'}
  ${full && m.memo ? `<div class="sec">메모</div><div class="pre small muted">${esc(m.memo)}</div>` : ''}`);
    md.classList.add('wide');
    {
      const bc = $('#dxCard', md);
      if (bc) bc.onclick = () => window.OM_SHEET_UI.openCard(m, tr.name);
    }
    if (full && window.OM_BATTLE_UI && window.OM_BATTLE_UI.bindNowEdit) window.OM_BATTLE_UI.bindNowEdit($('.dxnowc', md), mid);
    md.querySelectorAll('[data-ed]').forEach(
      el =>
        (el.onclick = e => {
          e.stopPropagation();
          monChange(mid, el.dataset.ed);
        })
    );
    if (ST.role === 'gm' || full) {
      const amt = v => {
        v = String(v || '').trim();
        const f = v.match(/^(\d+)\s*\/\s*(\d+)$/);
        if (f) return Math.max(1, Math.floor((m.hp.max * +f[1]) / +f[2]));
        return Math.max(0, Math.floor(+v || 0));
      };
      const ap = async (cur, msg) => {
        cur = Math.max(0, Math.min(m.hp.max, cur));
        closeModal();
        const nh = Object.assign({}, m.hp, { cur, latest: m.hp.cur });
        const dl = cur - m.hp.cur;
        if (await set(['battle', 'mons', mid, 'hp'], nh))
          sysLog(
            `【${dl < 0 ? '피해' : '회복'}】 ${m.name} ${dl < 0 ? '−' : '+'}${Math.abs(dl)}  ·  HP ${m.hp.cur} → ${cur}/${m.hp.max}\n${msg}${cur <= 0 ? `\n${m.name}은(는) 쓰러졌다!` : ''}`,
            'battle',
            {
              mid,
              img: m.image || '',
              hp: { name: m.name, prev: m.hp.cur, cur, max: m.hp.max, why: String(msg).replace(/^에게 /, ''), faint: cur <= 0 }
            }
          );
      };
      $('#hpDmg', md).onclick = () => {
        const v = $('#hpd', md).value;
        const d = amt(v);
        if (d) ap(m.hp.cur - d, `에게 ${d} 대미지${/\//.test(v) ? ' (' + v.trim() + ')' : ''}`);
      };
      $('#hpHeal', md).onclick = () => {
        const v = $('#hpd', md).value;
        const d = amt(v);
        if (d) ap(m.hp.cur + d, `${d} 회복${/\//.test(v) ? ' (' + v.trim() + ')' : ''}`);
      };
      $('#hpFull', md).onclick = () => ap(m.hp.max, '전부 회복');
      /* 10-21 망령: 되돌리기 — hp.latest(맵툴 HP_latest)로 가장 최근 피해·회복을 취소. 바꾼 값은 다시 latest 에 두어 한 번 더 누르면 다시 적용 */
      const hu = $('#hpUndo', md);
      if (hu)
        hu.onclick = async () => {
          const cm = ((ST.state.battle || {}).mons || {})[mid] || m;
          const l = cm.hp.latest;
          if (l == null || +l === +cm.hp.cur) return;
          const cur = Math.max(0, Math.min(cm.hp.max, +l)),
            was = +cm.hp.cur,
            mx = cm.hp.max,
            nm = cm.name,
            ent = cm.entry;
          closeModal();
          const nh = Object.assign({}, cm.hp, { cur, latest: was });
          if (await set(['battle', 'mons', mid, 'hp'], nh))
            sysLog(
              `${nm} HP 되돌리기 ${was} → ${cur}/${mx}${was <= 0 && cur > 0 && !ent ? ' · 빈사에서 되돌렸다 (필드에 다시 내려면 「등장」)' : ''}${cur <= 0 ? ' · 빈사!' : ''}`,
              'battle'
            );
        };
      md.querySelectorAll('[data-an]').forEach(
        bt =>
          (bt.onclick = () => {
            if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.action) {
              window.OM_BATTLE_UI.action({ act: 'announce', mid, kind: bt.dataset.an, pot: bt.dataset.ann });
              bt.textContent = '📢 출력됨';
              bt.disabled = true;
            }
          })
      );
      md.querySelectorAll('[data-hpf]').forEach(
        bt =>
          (bt.onclick = () => {
            const f = bt.dataset.hpf;
            ap(m.hp.cur - amt(f), `비례 대미지 ${f} (−${amt(f)})`);
          })
      );
      md.querySelectorAll('[data-hph]').forEach(
        bt =>
          (bt.onclick = () => {
            const f = bt.dataset.hph;
            ap(m.hp.cur + amt(f), `비례 회복 ${f} (+${amt(f)})`);
          })
      );
      const hw = $('#hpWin', md);
      if (hw)
        hw.onclick = () => {
          closeModal();
          if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.openHp) window.OM_BATTLE_UI.openHp(mid);
        };
    }
  }

  /* 배틀 중 포켓몬 바꾸기: 타입 · 종족치 · 특성 · 소지품. 타입·특성은 효과(fx)의 「변경」과 같은 꼴(typesOrig · abilityOrig)로 남겨 효과 칸에서 원래대로 돌릴 수 있다 */
  /* 종족치를 바꾼 뒤 랭크 · 능력치 · HP 를 다시 맞춘다(능력치 복사 · 가감은 그대로 얹고, HP 는 가득이었으면 가득 · 아니면 늘어난 만큼) — 상세 고치기와 「종족치 변경」이 같이 쓴다(12-14 겹친 것 모음) */
  function applyBase(x, nb) {
    const full = x.hp.cur >= x.hp.max,
      oldMax = x.hp.max;
    x.base = nb;
    x.ranks = nb.map(S().gradeOf);
    x.stats = S().statsOf(nb, x.iv, x.ev, x.lv);
    const raw = x.stats.slice();
    (x.statCp || []).forEach((j, i) => {
      if (j != null && j !== '' && i > 0) x.stats[i] = raw[+j];
    });
    (x.statAdd || []).forEach((v, i) => {
      if (+v) x.stats[i] = Math.max(1, x.stats[i] + +v);
    });
    delete x.statsOrig;
    x.hp.max = x.stats[0];
    x.hp.cur = x.hp.cur <= 0 ? 0 : full ? x.hp.max : Math.max(1, Math.min(x.hp.max, x.hp.cur + x.hp.max - oldMax));
  }
  function openMonEdit(mid, focus) {
    const m = (B().mons || {})[mid];
    if (!m) return;
    const D = window.OM_DB || {};
    const kor = ((D.types || {}).kor || []).filter(x => x !== '-');
    const K = S().STATS_KO;
    const ko = t => (t && t !== '-' ? S().typeKo(t) : '-');
    const tk = [0, 1, 2].map(i => ko(m.types[i]));
    const sel = i => `<select data-et="${i}">${['-', ...kor].map(x => `<option ${tk[i] === x ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
    const md =
      openModal(`<div class="mhead"><h2>${esc(m.name)} <span class="small muted">바꾸기</span></h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="small dim" style="margin-bottom:8px">지금 배틀의 이 포켓몬만 바뀐다 (시트는 그대로). 타입·특성은 효과 칸에 「변경」으로 남아 원래대로 돌릴 수 있다.</div>
  <table class="t mved">
   <tr><th>타입</th><td><div class="row">${sel(0)}${sel(1)}${sel(2)}${
     m.typesOrig
       ? `<span class="small dim">원래 ${m.typesOrig
           .filter(t => t !== '-')
           .map(ko)
           .join('/')}</span><button class="btn xs ghost" data-er="types">원래대로</button>`
       : ''
   }</div></td></tr>
   <tr><th>종족치</th><td><div class="row mvbase">${m.base.map((v, i) => `<label class="small">${K[i]}<input type="number" class="n" data-eb="${i}" value="${v}"></label>`).join('')}</div></td></tr>
   <tr><th>특성</th><td><div class="row"><input type="text" id="edAb" list="edAbL" value="${esc(m.ability || '')}" style="flex:1"><button class="btn sm" data-edb="trait">DB</button>${m.abilityOrig != null ? `<span class="small dim">원래 ${esc(m.abilityOrig || '없음')}</span><button class="btn xs ghost" data-er="ability">원래대로</button>` : ''}</div><datalist id="edAbL">${Object.keys(
     D.traits || {}
   )
     .map(n => `<option value="${esc(n)}">`)
     .join('')}</datalist></td></tr>
   <tr><th>소지품</th><td><div class="row"><input type="text" id="edIt" list="edItL" value="${esc(m.item || '')}" style="flex:1"><button class="btn sm" data-edb="item">DB</button><button class="btn xs ghost" id="edItClr">비우기</button></div><datalist id="edItL">${Object.keys(
     D.items || {}
   )
     .map(n => `<option value="${esc(n)}">`)
     .join('')}</datalist></td></tr>
  </table>
  <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn pri" id="edOk">적용</button></div>`);
    const ab = $('#edAb', md),
      it = $('#edIt', md);
    md.querySelectorAll('[data-edb]').forEach(
      bt =>
        (bt.onclick = () => {
          const k = bt.dataset.edb;
          const cur = {
            types: [0, 1, 2].map(i => $(`[data-et="${i}"]`, md).value),
            base: [...md.querySelectorAll('[data-eb]')].map(x => x.value),
            ab: ab.value,
            it: it.value
          };
          /* DB 창이 이 창을 덮으니, 고른 뒤 적던 값 그대로 다시 연다 */
          window.OM_DB_UI.open({
            kind: k,
            sel: k === 'trait' ? ab.value : it.value,
            pick: n => {
              openMonEdit(mid);
              const m2 = $('.modal');
              [0, 1, 2].forEach(i => ($(`[data-et="${i}"]`, m2).value = cur.types[i]));
              m2.querySelectorAll('[data-eb]').forEach((x, i) => (x.value = cur.base[i]));
              $('#edAb', m2).value = k === 'trait' ? n : cur.ab;
              $('#edIt', m2).value = k === 'item' ? n : cur.it;
            }
          });
        })
    );
    $('#edItClr', md).onclick = () => {
      it.value = '';
      it.focus();
    };
    const save = async fn => {
      const m0 = JSON.parse(JSON.stringify(B().mons[mid])),
        x = JSON.parse(JSON.stringify(m0));
      const L = fn(x);
      if (!L.length) {
        closeModal();
        return openMon(mid);
      }
      if (await setDiff(['battle', 'mons', mid], m0, x)) {
        splitLog(m0.name, L, 'battle');
        toast('바꿨다');
      }
      closeModal();
      openMon(mid);
    };
    md.querySelectorAll('[data-er]').forEach(
      bt =>
        (bt.onclick = () =>
          save(x => {
            if (bt.dataset.er === 'types' && x.typesOrig) {
              x.types = x.typesOrig;
              x.typesKo = x.types.map(ko);
              delete x.typesOrig;
              delete x.typesBy;
              delete x.typesTrait;
              return ['타입 원래대로'];
            }
            if (bt.dataset.er === 'ability' && x.abilityOrig != null) {
              if (window.OM_FX && x.ability) window.OM_FX.removeByName(x, x.ability);
              x.ability = x.abilityOrig;
              const a = (D.traits || {})[x.ability] || {};
              x.abilityEff = x.abilityEffOrig != null ? x.abilityEffOrig : String(a.multi || a.single || '').replace(/<br\s*\/?>/gi, '\n');
              delete x.abilityOrig;
              delete x.abilityEffOrig;
              delete x.abilityBy;
              if (window.OM_FX) window.OM_FX.abReturn(x);
              return [`특성 원래대로 「${x.ability || '없음'}」`];
            }
            return [];
          }))
    );
    $('#edOk', md).onclick = () =>
      save(x => {
        const L = [];
        const nt = [0, 1, 2].map(i => {
          const v = $(`[data-et="${i}"]`, md).value;
          return v === '-' ? '-' : S().typeEn(v);
        });
        if (nt.join() !== x.types.slice(0, 3).concat(['-', '-', '-']).slice(0, 3).join()) {
          if (!x.typesOrig) {
            x.typesOrig = x.types.slice();
            x.typesBy = '직접 변경';
          }
          x.types = nt;
          x.typesKo = nt.map(ko);
          if (x.typesOrig.join() === nt.join()) {
            delete x.typesOrig;
            delete x.typesBy;
          }
          L.push(
            '타입 → ' +
              (nt
                .filter(t => t !== '-')
                .map(ko)
                .join('/') || '없음')
          );
        }
        const nb = [...md.querySelectorAll('[data-eb]')].map(e => Math.max(1, +e.value || 0));
        if (nb.join() !== x.base.join()) {
          applyBase(x, nb);
          L.push('종족치 → ' + nb.join('/'));
        }
        const na = ab.value.trim();
        if (na !== (x.ability || '')) {
          const FX = window.OM_FX;
          if (FX && x.ability) {
            FX.abLeave(x);
            FX.removeByName(x, x.ability);
          }
          if (x.abilityOrig == null) {
            x.abilityOrig = x.ability || '';
            x.abilityEffOrig = x.abilityEff || '';
            x.abilityBy = '직접 변경';
          }
          x.ability = na;
          const a = (D.traits || {})[na] || {};
          x.abilityEff = String(a.multi || a.single || '').replace(/<br\s*\/?>/gi, '\n');
          if (x.abilityOrig === na) {
            if (x.abilityEffOrig != null) x.abilityEff = x.abilityEffOrig;
            delete x.abilityOrig;
            delete x.abilityEffOrig;
            delete x.abilityBy;
            if (FX) FX.abReturn(x);
          }
          L.push(`특성 → 「${na || '없음'}」`);
        }
        const ni = it.value.trim();
        if (ni !== (x.item || '')) {
          const FX = window.OM_FX;
          if (FX && x.item) FX.removeByName(x, x.item);
          x.item = ni;
          x.itemEff = String(((D.items || {})[ni] || {}).eff || '');
          L.push(ni ? `소지품 → 「${ni}」` : '소지품 비움');
        }
        return L;
      });
    const f = { types: '[data-et="0"]', base: '[data-eb="0"]', ability: '#edAb', item: '#edIt' }[focus];
    const fe = f && $(f, md);
    if (fe) {
      fe.focus();
      if (fe.select) fe.select();
    }
  }

  /* 배틀 상세의 바꾸기 (망령 10-21): 타입 = 18 타입 단추 창 · 종족치 = 랭크 ▲▼ 창 · 특성 · 소지품 = DB 창. 지금 배틀의 이 포켓몬만 (시트는 그대로).
   타입 · 특성은 효과(fx)의 「변경」과 같은 꼴(typesOrig · abilityOrig)로 남겨 원래대로 돌릴 수 있다 */
  function monChange(mid, kind) {
    const m = (B().mons || {})[mid];
    if (!m) return;
    const D = window.OM_DB || {};
    const P = window.OM_PICK;
    const ko = t => (t && t !== '-' ? S().typeKo(t) : '-');
    const save = async fn => {
      const m0 = JSON.parse(JSON.stringify(B().mons[mid])),
        x = JSON.parse(JSON.stringify(m0));
      const L = fn(x);
      if (L.length && (await setDiff(['battle', 'mons', mid], m0, x))) {
        splitLog(m0.name, L, 'battle');
        toast('바꿨다');
      }
      openMon(mid);
    };
    const setTypes = (x, nt) => {
      if (!x.typesOrig) {
        x.typesOrig = x.types.slice();
        x.typesBy = '직접 변경';
      }
      x.types = nt;
      x.typesKo = nt.map(ko);
      if (x.typesOrig.join() === nt.join()) {
        delete x.typesOrig;
        delete x.typesBy;
      }
      return (
        '타입 → ' +
        (nt
          .filter(t => t !== '-')
          .map(ko)
          .join('/') || '없음')
      );
    };
    const setAb = (x, na) => {
      const FX = window.OM_FX;
      if (FX && x.ability) {
        FX.abLeave(x);
        FX.removeByName(x, x.ability);
      }
      if (x.abilityOrig == null) {
        x.abilityOrig = x.ability || '';
        x.abilityEffOrig = x.abilityEff || '';
        x.abilityBy = '직접 변경';
      }
      x.ability = na;
      const a = (D.traits || {})[na] || {};
      x.abilityEff = String(a.multi || a.single || '').replace(/<br\s*\/?>/gi, '\n');
      if (x.abilityOrig === na) {
        if (x.abilityEffOrig != null) x.abilityEff = x.abilityEffOrig;
        delete x.abilityOrig;
        delete x.abilityEffOrig;
        delete x.abilityBy;
        if (FX) FX.abReturn(x);
      }
      return `특성 → 「${na || '없음'}」`;
    };
    const setIt = (x, ni) => {
      const FX = window.OM_FX;
      if (FX && x.item) FX.removeByName(x, x.item);
      x.item = ni;
      x.itemEff = String(((D.items || {})[ni] || {}).eff || '');
      return ni ? `소지품 → 「${ni}」` : '소지품 뗌';
    };
    /* 11-05 망령 「소지품 2 이상부터 떼기 버튼 없어?」: 2 · 3번 칸도 착용 · 떼기 (칸 자체는 그대로 둔다 · 칸 더하기 · 없애기는 상태 창) */
    /* 11-06 망령 「배틀 중 상세 창에서 소지품 칸 추가」: 2 · 3번 칸을 새로 만들며 바로 착용 (배틀 사본만 · 시트는 그대로) */
    if (kind === 'itemadd') {
      if ((m.items2 || []).length >= 2) return toast('소지품 칸은 3칸까지');
      return window.OM_DB_UI.open({
        kind: 'item',
        sel: '',
        pick: n =>
          !n || !itemOk(m, n)
            ? null
            : save(x => {
                x.items2 = Array.isArray(x.items2) ? x.items2.slice() : [];
                if (x.items2.length >= 2) return [];
                x.items2.push({ item: n, itemEff: String(((D.items || {})[n] || {}).eff || '') });
                return [`소지품 ${x.items2.length + 1} 칸 추가 → 「${n}」`];
              })
      });
    }
    {
      const mx = /^itemx(0?):(\d+)$/.exec(kind);
      if (mx) {
        const k = +mx[2];
        const cur = ((m.items2 || [])[k] || {}).item || '';
        const setX = (x, ni) => {
          const FX = window.OM_FX;
          x.items2 = Array.isArray(x.items2) ? x.items2 : [];
          const o = x.items2[k] || {};
          if (FX && o.item) FX.removeByName(x, o.item);
          x.items2[k] = { item: ni, itemEff: String(((D.items || {})[ni] || {}).eff || '') };
          return ni ? `소지품 ${k + 2} → 「${ni}」` : `소지품 ${k + 2} 「${o.item}」 뗌`;
        };
        if (mx[1]) {
          if (!cur || !confirm(`「${cur}」을(를) 뗄까?`)) return;
          return save(x => (((x.items2 || [])[k] || {}).item ? [setX(x, '')] : []));
        }
        return window.OM_DB_UI.open({
          kind: 'item',
          sel: cur,
          pick: n => (n !== cur && !itemOk(m, n) ? null : save(x => (n === (((x.items2 || [])[k] || {}).item || '') ? [] : [setX(x, n)])))
        });
      }
    }
    if (!P) return openMonEdit(mid, kind);
    switch (kind) {
      case 'types':
        return P.types(
          m.types,
          {
            title: m.name + ' — 타입 변경',
            orig: m.typesOrig,
            note: '지금 배틀의 이 포켓몬만 바뀐다 (시트는 그대로). 효과 칸에 「변경」으로 남는다.'
          },
          nt => save(x => (nt.join() === x.types.slice(0, 3).concat(['-', '-', '-']).slice(0, 3).join() ? [] : [setTypes(x, nt)]))
        );
      case 'types0':
        return save(x => {
          if (!x.typesOrig) return [];
          x.types = x.typesOrig;
          x.typesKo = x.types.map(ko);
          delete x.typesOrig;
          delete x.typesBy;
          delete x.typesTrait;
          return ['타입 원래대로'];
        });
      case 'base':
        return P.base(
          m.base,
          {
            title: m.name + ' — 종족치 변경',
            orig: m.baseOrig,
            lv: m.lv,
            iv: m.iv,
            ev: m.ev,
            note: '지금 배틀의 이 포켓몬만 (시트는 그대로). 최대 HP 가 바뀌면 그 차이만큼 지금 HP 도.'
          },
          nb =>
            save(x => {
              if (nb.join() === x.base.join()) return [];
              if (!x.baseOrig) x.baseOrig = x.base.slice();
              applyBase(x, nb);
              if (x.baseOrig.join() === nb.join()) delete x.baseOrig;
              return ['종족치 → ' + nb.join('/')];
            })
        );
      case 'ability':
        return window.OM_DB_UI.open({ kind: 'trait', sel: m.ability || '', pick: n => save(x => (n === (x.ability || '') ? [] : [setAb(x, n)])) });
      case 'ability0':
        return save(x => {
          if (x.abilityOrig == null) return [];
          const o = x.abilityOrig;
          setAb(x, o);
          delete x.abilityOrig;
          delete x.abilityBy;
          return [`특성 원래대로 「${o || '없음'}」`];
        });
      case 'item':
        return window.OM_DB_UI.open({
          kind: 'item',
          sel: m.item || '',
          pick: n => (n !== (m.item || '') && !itemOk(m, n) ? null : save(x => (n === (x.item || '') ? [] : [setIt(x, n)])))
        });
      case 'item0':
        if (!confirm(`「${m.item}」을(를) 뗄까?`)) return;
        return save(x => (x.item ? [setIt(x, '')] : []));
      default:
        return openMonEdit(mid, kind);
    }
  }

  /* ── 조각 101_log_save.js — 로그 저장(거르기 · HTML · 세션 노트로 보내기) ── */
  /* 로그 저장: 방의 전체 로그를 HTML(아바타 · 그림 · 배틀 카드 · 날짜 구분) 또는 TXT 로. 설정은 om_logsave 에 기억 */
  async function fetchAllLog() {
    const out = [];
    let after = 0;
    for (let i = 0; i < 200; i++) {
      const rows = await DBS().getLog(ST.room, after, 1000);
      if (!rows || !rows.length) break;
      out.push(...rows);
      after = rows[rows.length - 1].id;
      if (rows.length < 1000) break;
    }
    return logEditsIn(out);
  }
  function logKind(r) {
    const d = r.data || {};
    if (r.kind === 'chat' && d.bat) return d.bat === 'battle' ? 'battle' : 'sys';
    if (r.kind === 'chat' && d.sms) return 'sms';
    if (r.kind === 'whisper') return 'whisper';
    if (r.kind === 'dice') return 'dice';
    if (r.kind === 'chat') return 'chat';
    if (r.kind === 'battle') return 'battle';
    return 'sys';
  }
  const LOGSAVE_KEY = 'om_logsave';
  /* 12-05 망령 「디코에 올라오는 로그를 정리기로」 → 2번 「웹툴에서 바로 정리기로」: 저장한 HTML 을 docs 'mtloginbox' 에 올려 두면
   * 정리기의 「웹툴에서 온 로그」 목록에 뜬다 (정리기가 불러올 때 자기 해석기로 읽는다 — 웹툴은 HTML 만 넘김) */
  /* 01-03 망령 「특히 로그쪽에 어디 탭으로 보낼지라던지도」: 세션 노트 「로그」 탭의 폴더 목록 — GM 이 정리한 것(캠페인 설정 logLay), 없으면 정리기의 폴더.
    웹툴에서 새로 만들어 보낸 폴더(로그 meta.box.add)는 GM 이 아직 정리를 저장하지 않았어도 보인다(노트 logs_ui.js lay 와 같은 셈) */
  async function logFoldersOf(camp) {
    const lay = (camp.data || {}).logLay || {};
    let out = Array.isArray(lay.folders) ? lay.folders : null;
    if (!out) {
      const tree = (await DBS().makerOne('mtlogmeta', 'tree:' + camp.id)) || (await DBS().makerOne('mtlogmeta', 'tree'));
      out = ((tree && tree.data) || {}).folders || [];
    }
    out = out.map(f => ({ id: f.id, name: f.name }));
    const gone = new Set(lay.un || []);
    for (const r of await DBS().mtlogBoxes(camp.id)) {
      if (r.box.add && !gone.has(r.id) && !out.some(f => f.id === r.box.id || f.name === r.box.name))
        out.push({ id: r.box.id, name: r.box.name, add: 1 });
    }
    return out;
  }
  /* 12-07 망령 「PL 들은 정리기 따로 가지 말고 로그 저장이나 보내기 할 때 내 쪽으로 와야지」: 받은편지함(mtloginbox)에 둔 뒤 숨은 창으로 정리기를 열어
    (?inbox=…&auto=1) 그 한 건을 바로 GM 보관소(= 세션 노트 「로그」 탭)에 올린다. 안 되면(캠페인을 모름 · 시간 초과) 받은편지함에 남아 GM 이 받는다 */
  function inboxAutoImport(id, nt) {
    return new Promise(res => {
      const base = (window.OM_CONFIG || {}).organizerUrl;
      if (!base || !nt.camp) return res({ ok: false, msg: '방이 세션 노트 캠페인과 이어져 있지 않아서' });
      const f = document.createElement('iframe');
      f.title = '로그 보관소로 보내는 중';
      f.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;border:0;opacity:0;pointer-events:none';
      f.src = `${base}${base.includes('?') ? '&' : '?'}inbox=${encodeURIComponent(id)}&auto=1&camp=${encodeURIComponent(nt.camp)}&cn=${encodeURIComponent(nt.name || '')}`;
      let timer = 0;
      const done = r => {
        clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        f.remove();
        res(r);
      };
      const onMsg = ev => {
        const d = ev.data || {};
        if (ev.origin === new URL(base, location.href).origin && d.mtlInbox === id) done({ ok: !!d.ok, msg: d.msg || '' });
      };
      timer = setTimeout(() => done({ ok: false, msg: '시간 초과' }), 60000);
      window.addEventListener('message', onMsg);
      document.body.appendChild(f);
    });
  }
  /* 12-08 망령 「세션 노트에서 자체적으로 도달하거나 알람은 안 오네」: 자동으로 못 올려 받은편지함에 남으면 그 캠페인 노트(실시간 채널 nt:<캠페인>)에 알린다 —
    노트 app.js onPing 의 t:'mtinbox' (GM 에게 🔔). 보관소에 바로 올라간 것은 정리기가 t:'mtlog' 로 알린다 */
  function pingNotesInbox(camp, payload) {
    const C = window.OM_CONFIG || {};
    if (!camp || !C.supabaseUrl) return;
    fetch(`${C.supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: C.supabaseKey, Authorization: 'Bearer ' + C.supabaseKey },
      body: JSON.stringify({ messages: [{ topic: 'nt:' + camp, event: 'nt', payload }] })
    }).catch(() => {});
  }
  /* 로그 하나를 세션 노트 「로그」 탭으로. to = { camp, name, box, cdate }
    12-09 망령 「할거 해」(타임라인 검토 3): cdate 「캠페인 안 날짜」 는 정리기가 로그 meta.cdate 에 적고 노트 타임라인이 읽는다.
    01-03: box { id, name, add } 는 넣을 폴더 — meta.box 로 실려 가 노트가 그 폴더에 보여 준다(add = 여기서 새로 만든 폴더) */
  async function sendLogToNotes(html, title, to) {
    const id = `${ST.room}-${Date.now().toString(36)}`;
    const data = {
      v: 1,
      title,
      room: (ST.roomRow && ST.roomRow.name) || ST.room,
      roomId: ST.room,
      camp: to.camp,
      by: ST.name || '',
      at: Date.now(),
      size: html.length,
      cdate: to.cdate || '',
      box: to.box || null,
      html
    };
    try {
      await DBS().makerPut('mtloginbox', id, data);
    } catch (e) {
      return { ok: false, lost: true, msg: e.message };
    }
    const r = await inboxAutoImport(id, to);
    if (!r.ok) pingNotesInbox(to.camp, { t: 'mtinbox', id, title, by: ST.name || '' });
    return r;
  }
  function sentWord(results, to) {
    const bad = results.find(r => !r.ok);
    if (bad && bad.lost) return '세션 노트로 보내지 못했다: ' + bad.msg;
    if (bad) return `GM 받은편지함에 남겼다 (${bad.msg}) — GM 이 받으면 노트에 올라간다`;
    const many = results.length > 1 ? ` ${results.length}개를` : '';
    return `「${to.name || '세션 노트'}」 로그 탭${to.box ? `의 「${to.box.name}」 폴더` : ''}에${many} 올렸다`;
  }
  function logSaveCfg() {
    const d = {
      chat: 1,
      dice: 1,
      battle: 1,
      sms: 0,
      whisper: 0,
      ooc: 0,
      av: 1,
      img: 1,
      days: 1,
      theme: 'dark',
      size: 15,
      narr: 1,
      fx: 1,
      bgm: 1,
      pav: 36,
      pshape: 'round',
      pside: 'left',
      fmt: 'html'
    };
    let c = d;
    try {
      c = Object.assign(d, JSON.parse(localStorage.getItem(LOGSAVE_KEY) || '{}'));
    } catch (e) {}
    if (!['off', 'with', 'only'].includes(c.oocm)) c.oocm = c.ooc ? 'with' : 'off';
    if (!['all', 'sec', 'real', 'game'].includes(c.rng)) c.rng = 'all';
    /* 예전 칸 orgup(「저장하면서 GM 보관소로도」) → 보낼 곳. PL 은 처음부터 둘 다 */
    if (!['file', 'note', 'both'].includes(c.dest)) c.dest = (c.orgup == null ? ST.role === 'seat' : c.orgup) ? 'both' : 'file';
    return c;
  }
  /* 12-04 망령 「로그 뽑을 때 표정 변경이랑 감정 연출 눌렀던 정보도 단어로나마」: 줄마다 「표정: 웃음 · 감정: 놀람」 낱말.
     표정은 그 화자의 표정이 바뀐 줄에만(처음 나온 줄은 기본(0번)이 아닐 때만), 감정 연출은 쓸 때마다.
     대사 없이 바꾼 것은 rp_ui markRp 가 남긴 글 없는 줄(data.mk). 표정 이름은 줄의 sx 번호를 지금 인물의 스탠딩 이름으로 읽는다 */
  function standLabelOf(d) {
    const U = window.OM_RP_UI;
    if (!d || d.sx == null || !d.k || !U || !U.charOf) return '';
    if (+d.sx === -1) return '초상'; /* 12-07 rp_ui PORT_IDX: 스탠딩 대신 초상 칸 */
    const c = U.charOf(d.k);
    const st = c && (c.stands || [])[window.OM_STANDS.at(c.stands, d.sx)];
    return st ? (st.label ? window.OM_STANDS.nameOf(st) : `표정 ${+d.sx + 1}`) : '';
  }
  /* 12-10 망령 「로그도 웹툴 대사창 · 스탠딩 느낌으로」: 그 줄을 말할 때 서 있던 스탠딩 그림 주소 — 로그 파일(pack)에 su 로 실어 정리기 「무대 판」이 쓴다.
    표정 번호가 없는 줄(스탠딩 한 장뿐인 인물)은 지금 서 있는 칸. 초상으로 말한 줄(-1)은 없음 */
  function standSrcOf(d) {
    const U = window.OM_RP_UI;
    if (!d || !d.k || !U || !U.charOf || +d.sx === -1) return '';
    const c = U.charOf(d.k);
    const st = c && (c.stands || [])[d.sx != null ? window.OM_STANDS.at(c.stands, d.sx) : +c.active || 0];
    /* 12-13: 아컴호러 적의 카드 그림 스탠딩은 그 화면에서만 만든 blob 주소라 로그에 싣지 않는다(정리기는 초상 · 이름으로) */
    return st && st.src && !String(st.src).startsWith('blob:') ? absImg(st.src) : '';
  }
  function logFx() {
    const last = {};
    const EMO = window.OM_EMO;
    const emName = k => (EMO && EMO.E && EMO.E[k] && EMO.E[k].ko) || k;
    return r => {
      const d = r.data || {};
      if (r.kind !== 'chat' || d.bat || d.sms || isOoc(r)) return [];
      const key = d.k || d.as || r.who;
      const w = [];
      if (d.mk) {
        if (d.mk.lab) {
          w.push('표정: ' + d.mk.lab);
          last[key] = d.mk.lab;
        }
        if (d.mk.em) w.push('감정: ' + emName(d.mk.em));
        return w;
      }
      const lab = standLabelOf(d);
      if (lab) {
        if (last[key] === undefined ? +d.sx !== 0 : last[key] !== lab) w.push('표정: ' + lab);
        last[key] = lab;
      }
      if (d.em) w.push('감정: ' + emName(d.em));
      return w;
    };
  }
  /* 12-06 망령 「로그 추출할 때 연속 묘사는 중간에 캐릭터명 다 빼고 붙여버리는 것도 — 내보낼 때 설정으로도」: 같은 화자가 잇달아 쓴 대화 줄(지문은 지문끼리 · 대사는 대사끼리)을
    한 줄로 합친다. how 'name' = 줄바꿈으로(말풍선 하나 · 이름 한 번), 'join' = 띄어쓰기로 한 문단. 그림 · 표정 연출 · 잡담 경계가 있는 줄은 합치지 않는다 */
  function mergeLogRows(rows, how) {
    if (!how) return rows;
    const FX = logFx();
    const sep = how === 'join' ? ' ' : '\n';
    const canJoin = (a, b) => {
      const da = a.data || {},
        db = b.data || {};
      if (logKind(a) !== 'chat' || logKind(b) !== 'chat') return false;
      if (!da.t || !db.t || da.img || db.img || da.clear || db.clear || da.mk || db.mk) return false;
      if (isOoc(a) !== isOoc(b) || chatName(a) !== chatName(b) || FX(b).length) return false;
      return lineFmt(da).narr === lineFmt(db).narr;
    };
    const out = [];
    for (const r of rows) {
      const last = out[out.length - 1];
      if (!last || !canJoin(last, r)) {
        out.push(r);
        continue;
      }
      const a = lineFmt(last.data),
        b = lineFmt(r.data);
      const t = a.narr ? `*${String(a.text).trim()}${sep}${String(b.text).trim()}*` : `${String(last.data.t).trim()}${sep}${String(r.data.t).trim()}`;
      out[out.length - 1] = Object.assign({}, last, { data: Object.assign({}, last.data, { t }) });
    }
    return out;
  }
  /* 11-29 망령 「로그 내보내기 할 때 로그 제목 지정하는 기능 없어?」: 「로그 제목」 칸(lg_fn)에 적은 글 = 파일 이름이자 HTML 안의 제목(o.title). 비우면 방 이름 */
  function buildLogHtml(rows, o) {
    const esc2 = x =>
      String(x ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const name = String(o.title || '').trim() || (ST.roomRow && ST.roomRow.name) || ST.room;
    const stamp = new Date().toISOString().slice(0, 10);
    const dark = o.theme !== 'light';
    const C = dark
      ? { bg: '#101114', card: '#17181d', line: '#2a2b31', fg: '#ececec', mute: '#8a8f99', me: '#2a1d1f', sys: '#1c1d22' }
      : { bg: '#f6f3ec', card: '#ffffff', line: '#d9d4c8', fg: '#1a1a1f', mute: '#6a7179', me: '#fff1f1', sys: '#efece4' };
    const css = `body{background:${C.bg};color:${C.fg};font-family:"Noto Sans KR","Malgun Gothic",sans-serif;font-size:${+o.size || 15}px;margin:0;padding:24px 16px 60px}
 .wrap{max-width:860px;margin:auto}h1{font-size:22px;margin:0 0 4px;border-bottom:3px solid #d9243f;padding-bottom:8px}h1 small{font-size:12px;color:${C.mute};font-weight:400;margin-left:8px}
 .day{text-align:center;margin:22px 0 10px;color:${C.mute};font-size:12px;letter-spacing:.08em}.day span{background:${C.card};border:1px solid ${C.line};padding:3px 12px;border-radius:999px}
 .m{display:flex;gap:10px;align-items:flex-start;margin:8px 0}.m.me{flex-direction:row-reverse}.av{width:${+o.pav || 36}px;height:${+o.pav || 36}px;border-radius:${o.pshape === 'square' ? '6px' : '50%'};flex:none;background:${C.line} center/cover no-repeat;border:2px solid ${C.line}}.av.none{${o.pav > 0 ? 'visibility:hidden' : 'display:none'}}${o.pside === 'none' ? '.av{display:none}' : ''}
 .bub{background:${C.card};border:1px solid ${C.line};padding:8px 12px;border-radius:4px 14px 14px 14px;max-width:78%;white-space:pre-wrap;line-height:1.55}.me .bub{border-radius:14px 4px 14px 14px;background:${C.me}}
 .who{display:block;font-size:12px;color:#f5d000;font-weight:700;margin-bottom:2px}.tm{font-size:11px;color:${C.mute};align-self:flex-end;white-space:nowrap}
 .bub img{display:block;max-width:360px;max-height:360px;border-radius:8px;margin:4px 0}
 .narr .bub{font-style:italic;color:${C.mute};background:transparent;border-style:dashed}
 .narr .nq{font-style:normal;font-weight:700;color:${C.fg}}
 .sys{justify-content:center}.sys .bub{font-size:12px;color:${C.mute};background:${C.sys};border-radius:999px;padding:3px 12px}.bgm .bub a{color:#4aa3ff;font-weight:600;text-decoration:none}
 .fx{display:block;width:fit-content;font-size:11px;color:${C.mute};border:1px solid ${C.line};border-radius:999px;padding:0 8px;margin:0 0 4px}
 .fxo{margin:2px 0}.fxo .bub{background:transparent;border:0;padding:0 4px;font-size:12px;color:${C.mute};max-width:none}.fxo .who{display:inline;color:${C.mute};margin-right:6px}
 .ooc .bub{opacity:.75;border-style:dashed}.ooc .who::after{content:" · 잡담";font-weight:400;color:${C.mute}}.dice .bub{border-left:4px solid #3b8bd6}.whisper .bub{border-left:4px solid #9b6bd6;opacity:.9}.sms .bub{border-left:4px solid #2f8f5b}.sms .who::before{content:"📱 "}
 .card{border:1px solid ${C.line};border-left:5px solid var(--tc);background:${C.card};padding:8px 12px;border-radius:6px;max-width:78%;line-height:1.5}.card .tag{display:inline-block;font-size:11px;background:var(--tc);color:#fff;padding:1px 7px;border-radius:3px;margin-right:6px}.card b{font-size:14px}.card .eff{color:${C.mute};font-size:12px;margin-top:4px;white-space:pre-wrap}.card .bl{font-size:13px}.card .bl.pos{color:#3aa65d}.card .bl.neg{color:#d9243f}`;
    let lastDay = '';
    const out = [];
    const FX = logFx();
    for (const r of rows) {
      const d = r.data || {};
      const k = logKind(r);
      const at = new Date(r.at);
      const dayKey = isNaN(at) ? '' : `${at.getFullYear()}.${String(at.getMonth() + 1).padStart(2, '0')}.${String(at.getDate()).padStart(2, '0')}`;
      const hm = isNaN(at) ? '' : `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
      if (o.days && dayKey && dayKey !== lastDay) {
        lastDay = dayKey;
        out.push(`<div class="day"><span>${dayKey}</span></div>`);
      }
      if (isBgmRow(r)) {
        out.push(bgmLogHtml(d.bgm, esc2));
        continue;
      }
      if (k === 'sys' || (k === 'chat' && d.clear)) {
        out.push(`<div class="m sys"><div class="bub">${esc2(d.clear ? '무대를 비웠다' : d.t)}</div></div>`);
        continue;
      }
      if (k === 'battle') {
        const t = String(d.t || '');
        const m = t.match(/^【([^】]+)】\s*([^\n]*)\n?([\s\S]*)$/);
        if (m) {
          const fx0 = d.fc || d.sc;
          const col = (fx0 && /^#[0-9a-f]{3,8}$/i.test(String(fx0.col || '')) && fx0.col) || TAGCOL[m[1]] || '#555';
          const lines = m[3]
            .trim()
            .split('\n')
            .filter(Boolean)
            .map(
              l =>
                `<div class="bl ${d.fc || d.sc ? '' : /실패|차단|없|않/.test(l) ? 'neg' : /\+\d|회복|성공|→/.test(l) ? 'pos' : ''}">${esc2(l)}</div>`
            )
            .join('');
          out.push(
            `<div class="m"><div class="av ${+o.pav > 0 && d.img ? '' : 'none'}" style="${+o.pav > 0 && d.img ? `background-image:url('${cssu(d.img)}')` : ''}"></div><div class="card" style="--tc:${col}"><span class="tag">${esc2(m[1])}</span><b>${esc2(m[2])}</b>${d.eff ? `<div class="eff">${esc2(d.eff)}</div>` : ''}${lines}</div><span class="tm">${hm}</span></div>`
          );
          continue;
        }
        out.push(`<div class="m sys"><div class="bub">${esc2(t)}</div></div>`);
        continue;
      }
      const fxw = o.fx && k === 'chat' ? FX(r) : [];
      if (d.mk) {
        if (fxw.length)
          out.push(
            `<div class="m fxo"><div class="bub"><span class="who">${esc2(chatName(r))}</span>${esc2(fxw.join(' · '))}</div><span class="tm">${hm}</span></div>`
          );
        continue;
      }
      if (!d.t && !d.img) continue;
      const lf = k === 'chat' && !isOoc(r) ? lineFmt(d) : { narr: false, text: String(d.t || '') };
      const narr = o.narr && lf.narr;
      const text = lf.narr ? lf.text : String(d.t || '');
      const who = k === 'whisper' ? `${r.who} → ${d.toName || d.to || ''}` : chatName(r);
      const av = +o.pav > 0 ? avatarOf(r) : '';
      out.push(
        `<div class="m ${k} ${narr ? 'narr' : ''} ${isOoc(r) && o.oocm !== 'only' ? 'ooc' : ''}"><div class="av ${av ? '' : 'none'}" style="${av ? `background-image:url('${cssu(av)}')` : ''}"></div><div class="bub"><span class="who">${esc2(who)}</span>${fxw.length ? `<span class="fx">${esc2(fxw.join(' · '))}</span>` : ''}${o.img && d.img ? `<a href="${esc2(d.img)}" target="_blank"><img src="${esc2(d.img)}" alt=""></a>` : ''}${narr ? narrQ(text, esc2) : esc2(text)}</div><span class="tm">${hm}</span></div>`
      );
    }
    /* 다른 도구(맵툴 로그 정리기)가 그대로 읽을 수 있게 원본 줄 · 초상 · 트레이너 이름을 JSON 으로 함께 넣는다 */
    const por = {};
    for (const r of rows) {
      const nm = String(chatName(r)).trim();
      if (nm && por[nm] === undefined) {
        const u = avatarOf(r);
        por[nm] = u || '';
      }
    }
    const tn = {};
    for (const t of Object.values((ST.state.roster || {}).trainers || {})) if (t && t.id) tn[t.id] = t.name;
    const pack = JSON.stringify({
      v: 1,
      room: ST.room,
      name,
      exported: new Date().toISOString(),
      por,
      trainers: tn,
      rows: rows.map(r => {
        let data = r.data;
        if (r.kind === 'chat' && data && !data.as && !isOoc(r)) {
          const cn = chatName(r);
          if (cn && cn !== r.who) data = Object.assign({}, data, { as: cn });
        }
        if (r.kind === 'chat' && data && data.sx != null && !data.lab) {
          const lab = standLabelOf(data);
          if (lab) data = Object.assign({}, data, { lab });
        }
        if (r.kind === 'chat' && data && !data.su && !data.sms && !isOoc(r)) {
          const su = standSrcOf(data);
          if (su) data = Object.assign({}, data, { su });
        }
        if (r.kind === 'chat' && data && data.nf && data.t && !isOoc(r)) {
          const f = lineFmt(data);
          if (f.narr && !/^\*.+\*$/s.test(String(data.t).trim())) data = Object.assign({}, data, { t: '*' + String(data.t).trim() + '*' });
        }
        return { id: r.id, at: r.at, kind: r.kind, who: r.who, data };
      })
    }).replace(/</g, '\\u003c');
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="generator" content="oremas"><title>${esc2(name)} 로그</title><style>${css}</style></head><body><div class="wrap"><h1>${esc2(name)}${o.oocm === 'only' ? ' · 잡담' : ''}<small>${stamp} · ${rows.length}줄${(o.rng === 'real' || o.rng === 'game') && o.rf ? ` · ${o.rng === 'game' ? '게임 속 ' : ''}${esc2(o.rf)}${o.rt && o.rt !== o.rf ? ' ~ ' + esc2(o.rt) : ''}` : ''} · 오레마스</small></h1>${out.join('\n')}</div><script type="application/json" id="oremas-log">${pack}</script></body></html>`;
  }
  /* 10-24 벨벳 참고: 로그 저장 범위 — 보낸 날짜(실제) 또는 게임 속 날짜(캘린더의 「날짜: YYYY-MM-DD」 줄 기준, 4차 활동 점과 같은 셈) */
  const p2 = n => String(n).padStart(2, '0');
  const realDay = r => {
    const d = new Date(r.at);
    return isNaN(d) ? '' : `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  };
  function gameDays(rows) {
    const has = rows.some(r => r.kind === 'sys' && /^날짜: \d{4}-\d{2}-\d{2}/.test((r.data || {}).t || ''));
    let cur = has ? null : (ST.state.calendar || {}).today || null;
    const m = new Map();
    for (const r of rows) {
      if (r.kind === 'sys') {
        const x = String((r.data || {}).t || '').match(/^날짜: (\d{4}-\d{2}-\d{2})/);
        if (x) cur = x[1];
      }
      m.set(r.id, cur);
    }
    return m;
  }
  function logDayFn(rows, mode) {
    if (mode === 'game') {
      const g = gameDays(rows);
      return r => g.get(r.id) || '';
    }
    return realDay;
  }
  function inLogRange(rows, c) {
    if (!c.rng || c.rng === 'all') return rows;
    if (c.rng === 'sec') {
      const R = (c.secs || [])
        .map(k => {
          const [a, z] = String(k).split('-');
          return [+a, z ? +z : Infinity];
        })
        .filter(x => x[0] > 0);
      return rows.filter(r => R.some(([a, z]) => r.id >= a && r.id <= z));
    }
    const f = c.rf || '0000-00-00',
      t = c.rt || '9999-99-99';
    const day = logDayFn(rows, c.rng);
    return rows.filter(r => {
      const k = day(r);
      return !!k && k >= f && k <= t;
    });
  }
  /* 12-16 망령 「로그에 bgm 첨부」: rp_ui bgmLogLine 이 남긴 「♪ 곡」 줄 — 「넣을 것」의 BGM 칸을 따르고, HTML 은 곡 링크 · TXT 는 주소를 붙인다 */
  function isBgmRow(r) {
    const d = r.data || {};
    return logKind(r) === 'sys' && !!(d.bgm && d.bgm.src);
  }
  /* 로그 HTML 의 「♪ 곡」 줄 — data-src · data-title 과 곡 링크(정리기가 BGM 줄로 읽는다). 주소는 http(s) 만 */
  function bgmLogHtml(b, esc2) {
    const src = /^https?:\/\//i.test(String(b.src || '')) ? b.src : '';
    const title = b.title || 'BGM';
    const link = src ? `<a href="${esc2(src)}" target="_blank" rel="noopener">${esc2(title)}</a>` : esc2(title);
    return `<div class="m sys bgm" data-src="${esc2(src)}" data-title="${esc2(title)}"><div class="bub">♪ ${link}</div></div>`;
  }
  function keepLog(rows, c) {
    return inLogRange(rows, c).filter(r => {
      const k = logKind(r);
      if (c.oocm === 'only') return isOoc(r);
      if (isOoc(r)) return c.oocm === 'with';
      if (isBgmRow(r)) return c.bgm;
      if (k === 'chat') return c.chat;
      if (k === 'dice') return c.dice;
      if (k === 'sms') return c.sms;
      if (k === 'whisper') return c.whisper;
      return c.battle;
    });
  }
  /* TXT 로 저장할 글 */
  function buildLogTxt(rows, c) {
    const FX = logFx();
    const at = r => {
      const d = new Date(r.at);
      return isNaN(d) ? '' : `${realDay(r)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
    };
    const line = r => {
      const d = r.data || {};
      const k = logKind(r);
      const who = k === 'whisper' ? `${r.who} → ${d.toName || d.to || ''}` : chatName(r);
      const fx = c.fx && k === 'chat' ? FX(r) : [];
      const fxt = fx.length ? `(${fx.join(' · ')}) ` : '';
      if (d.mk) return fxt ? `[${at(r)}] ${who ? who + ': ' : ''}${fxt.trim()}` : '';
      const t = d.clear ? '무대를 비웠다' : String(d.t || '') + (d.img ? ' [그림] ' + d.img : '') + (isBgmRow(r) ? ' ' + d.bgm.src : '');
      if (!t.trim()) return '';
      const tag = (isOoc(r) && c.oocm !== 'only' ? '[잡담] ' : '') + (k === 'sms' ? '[문자] ' : k === 'whisper' ? '[귓속말] ' : '');
      return `[${at(r)}] ${tag}${who ? who + ': ' : ''}${fxt}${t}`;
    };
    return '\ufeff' + rows.map(line).filter(Boolean).join('\n');
  }
  function saveBlob(text, type, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 2000);
  }
  /* ── 조각 102_log_window.js — 로그 저장 창 ── */
  /* 01-03 망령 「이거 개선 좀 하고. 특히 로그쪽에 어디 탭으로 보낼지라던지도」: 왼쪽 = 무엇을 담을지, 오른쪽 = 어디로 보낼지(파일 · 세션 노트 「로그」 탭의 폴더), 아래 = 단추 하나.
    모양은 css/logsave.css. 고른 것은 LOGSAVE_KEY 에, 마지막으로 보낸 폴더는 캠페인마다 LOGBOX_KEY 에 기억한다 */
  const LOGBOX_KEY = 'om_logbox';
  const LOG_RANGES = [
    ['all', '전체'],
    ['sec', '씬 · 배틀별'],
    ['real', '보낸 날짜'],
    ['game', '게임 속 날짜']
  ];
  const LOG_KINDS = [
    ['chat', '대화'],
    ['dice', '주사위'],
    ['battle', '배틀 · 시스템'],
    ['fx', '표정 · 감정 연출'],
    ['bgm', 'BGM 곡 링크'],
    ['sms', '문자'],
    ['whisper', '내 귓속말']
  ];
  const LOG_OOC = [
    ['off', '빼기'],
    ['with', '함께 넣기'],
    ['only', '잡담만']
  ];
  const LOG_DEST = [
    ['file', '파일로 받기'],
    ['note', '세션 노트로'],
    ['both', '둘 다']
  ];
  const LOG_LOOK = [
    ['img', '올린 그림'],
    ['days', '날짜 구분선'],
    ['narr', '지문은 기울임']
  ];
  const LOG_SELECTS = [
    [
      'pav',
      '얼굴 그림',
      [
        ['0', '없음'],
        ['28', '작게'],
        ['36', '보통'],
        ['52', '크게'],
        ['72', '아주 크게']
      ]
    ],
    [
      'pshape',
      '얼굴 모양',
      [
        ['round', '둥글게'],
        ['square', '네모']
      ]
    ],
    [
      'theme',
      '바탕',
      [
        ['dark', '어둡게'],
        ['light', '밝게']
      ]
    ],
    ['size', '글씨', [13, 14, 15, 16, 17, 18, 20].map(v => [String(v), v + 'px'])],
    [
      'merge',
      '같은 사람이 이어 쓴 줄',
      [
        ['', '그대로'],
        ['name', '이름 한 번만'],
        ['join', '한 문단으로']
      ]
    ]
  ];
  const logSegHtml = (key, list, now, label) =>
    `<div class="lgw-seg" role="radiogroup" aria-label="${label}">${list
      .map(
        ([v, l]) =>
          `<label><input type="radio" name="lgw_${key}" data-lsr="${key}" value="${v}" ${now === v ? 'checked' : ''}><span>${l}</span></label>`
      )
      .join('')}</div>`;
  const logChipHtml = (list, o) =>
    `<div class="lgw-chips">${list.map(([k, l]) => `<label><input type="checkbox" data-ls="${k}" ${o[k] ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  const logSelHtml = ([k, l, opts], o) =>
    `<label><small>${l}</small><select data-lsv="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(o[k] ?? '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const logSecName = x => `${x.k === 'scene' ? '씬' : '배틀'} ${x.n || ''}`.trim();
  const logSecKey = x => x.a + '-' + (x.z || '');
  function logWhatHtml(o) {
    return `<section class="lgw-what">
   <div class="lgw-g"><h3>범위</h3>${logSegHtml('rng', LOG_RANGES, o.rng, '범위')}
    <div class="lgw-days" id="lg_days" hidden><input type="date" id="lg_rf" aria-label="처음 날"><span>~</span><input type="date" id="lg_rt" aria-label="마지막 날"><span class="lgw-quick"><button type="button" data-lq="last">마지막 날</button><button type="button" data-lq="7">최근 7일</button><button type="button" data-lq="min">처음부터</button></span></div>
    <div id="lg_sw" hidden><div class="lgw-quick"><button type="button" data-lsq="last">마지막 하나</button><button type="button" data-lsq="scene">씬만</button><button type="button" data-lsq="battle">배틀만</button><button type="button" data-lsq="all">모두</button><button type="button" data-lsq="none">비우기</button></div><div class="lgw-secs" id="lg_secs"></div><label class="lgw-ck"><input type="checkbox" data-ls="each" ${o.each ? 'checked' : ''}> 고른 구역마다 로그 하나씩 따로</label></div></div>
   <div class="lgw-g"><h3>넣을 것</h3><div id="lg_kinds">${logChipHtml(LOG_KINDS, o)}</div></div>
   <div class="lgw-g"><h3>잡담 탭</h3>${logSegHtml('oocm', LOG_OOC, o.oocm, '잡담 탭')}<p id="lg_oocw"></p></div>
  </section>`;
  }
  const logLookHtml = o =>
    `<section class="lgw-look"><div class="lgw-g"><h3>보이는 모양</h3>${logChipHtml(LOG_LOOK, o)}<div class="lgw-sel">${LOG_SELECTS.map(x => logSelHtml(x, o)).join('')}</div></div></section>`;
  function logWhereHtml(o) {
    const note = !!(window.OM_CONFIG || {}).organizerUrl;
    const fmt = [
      ['html', 'HTML'],
      ['txt', 'TXT']
    ];
    return `<section class="lgw-where">
   <div class="lgw-g"><h3>로그 제목</h3><input type="text" id="lg_fn" placeholder="비우면 방 이름과 날짜로" maxlength="120"></div>
   <div class="lgw-g"><h3>보낼 곳</h3>${note ? logSegHtml('dest', LOG_DEST, o.dest, '보낼 곳') : ''}
    <div class="lgw-row" data-lgto="file"><small>파일 형식</small>${logSegHtml('fmt', fmt, o.fmt === 'txt' ? 'txt' : 'html', '파일 형식')}</div></div>
   <div class="lgw-g" data-lgto="note" id="lg_note"><p>세션 노트를 찾는 중…</p></div>
  </section>`;
  }
  /* 세션 노트로 보낼 때의 칸: 캠페인 · 폴더 · 캠페인 안 날짜 */
  function logNoteHtml(W) {
    if (!W.camps) return '<p>세션 노트를 찾는 중…</p>';
    if (!W.camps.length)
      return `<h3>세션 노트</h3><p>이 방은 세션 노트 캠페인과 이어져 있지 않다. 보내면 GM 받은편지함에 남고, GM 이 받으면 노트에 올라간다.</p>${ST.role === 'gm' ? '<button type="button" class="btn sm" data-lglink>노트 캠페인과 잇기</button>' : ''}`;
    const camp = W.camp;
    const pick =
      W.camps.length > 1
        ? `<select id="lg_camp" aria-label="캠페인">${W.camps.map(c => `<option value="${esc(c.id)}" ${c === camp ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`
        : `<b>${esc(camp.name)}</b>`;
    const org = window.OM_CONFIG.organizerUrl;
    const orgHref = `${org}${org.includes('?') ? '&' : '?'}oremas=${encodeURIComponent(ST.room)}&camp=${encodeURIComponent(camp.id)}&cn=${encodeURIComponent(camp.name || '')}`;
    return `<h3>세션 노트 「로그」 탭</h3><div class="lgw-row"><small>캠페인</small>${pick}</div>
   <div class="lgw-fd"><small>폴더</small>${logFolderHtml(W)}</div>
   <label class="lgw-row"><small>캠페인 안 날짜</small><input type="text" id="lg_cdate" value="${esc(W.cdate || '')}" placeholder="선택 · 예: 1788.09.26" title="적어 두면 세션 노트 타임라인에서 이 날짜로 바로 더할 수 있다"></label>
   <p class="lgw-links"><a href="${esc(window.OM_NOTES.notesLink(camp.id))}" target="mangketmon-notes" rel="noopener">세션 노트 열기 ↗</a><a href="${esc(orgHref)}" target="mtlog" rel="noopener" title="이 방 로그를 로그 정리기에서 바로 연다">로그 정리기 열기 ↗</a></p>`;
  }
  function logFolderHtml(W) {
    if (!W.folders) return '<p>폴더를 읽는 중…</p>';
    const tile = (v, l, cls) =>
      `<label class="${cls || ''}"><input type="radio" name="lgw_box" value="${esc(v)}" ${W.box === v ? 'checked' : ''}><span>${esc(l)}</span></label>`;
    return `<div class="lgw-boxes" role="radiogroup" aria-label="폴더">${tile('', '분류 안 함')}${W.folders.map(f => tile(f.id, f.name, 'fd')).join('')}${tile('+', '새 폴더', 'new')}</div><input type="text" id="lg_newbox" placeholder="새 폴더 이름 — 예: 2장" maxlength="30" value="${esc(W.newBox || '')}" ${W.box === '+' ? '' : 'hidden'}>`;
  }
  function logSecsHtml(W) {
    if (!W.all) return '<p>구역을 읽는 중…</p>';
    W.secs = W.secs || logSecs(W.all).reverse();
    if (!W.secs.length) return '<p>아직 구역이 없다. 씬 오픈 · 씬 종료, 장면 타이머, 배틀 「시합 개시」가 구역을 나눈다.</p>';
    return W.secs
      .map(
        (x, i) =>
          `<label><input type="checkbox" data-lsec="${logSecKey(x)}" data-k="${x.k}" ${i ? '' : 'checked'}><i class="${x.k}">${x.k === 'scene' ? '씬' : '배틀'}</i><b>${esc(x.n || '이름 없음')}</b><small>${esc(fmtTime(x.at))}${x.z ? ' ~ ' + esc(fmtTime(x.zat)) : ' ~ 진행 중'} · ${x.rows}줄</small></label>`
      )
      .join('');
  }
  /* 창의 칸 → 설정. 고른 것은 이 브라우저에 남기고, 날짜 · 구역은 이번에만 쓴다 */
  function logReadForm(W) {
    const c = logSaveCfg();
    W.m.querySelectorAll('[data-ls]').forEach(x => (c[x.dataset.ls] = x.checked ? 1 : 0));
    W.m.querySelectorAll('[data-lsv]').forEach(x => (c[x.dataset.lsv] = x.value));
    W.m.querySelectorAll('[data-lsr]:checked').forEach(x => (c[x.dataset.lsr] = x.value));
    c.ooc = c.oocm === 'off' ? 0 : 1;
    if (!(window.OM_CONFIG || {}).organizerUrl) c.dest = 'file';
    try {
      localStorage.setItem(LOGSAVE_KEY, JSON.stringify(c));
    } catch (e) {}
    [c.rf, c.rt] = [$('#lg_rf', W.m).value, $('#lg_rt', W.m).value];
    if (c.rf && c.rt && c.rf > c.rt) [c.rf, c.rt] = [c.rt, c.rf];
    c.secs = [...W.m.querySelectorAll('[data-lsec]:checked')].map(x => x.dataset.lsec);
    c.each = c.rng === 'sec' && c.each ? 1 : 0;
    return c;
  }
  function logDaysOf(W, mode) {
    return W.all ? [...new Set(W.all.map(logDayFn(W.all, mode)).filter(Boolean))].sort() : [];
  }
  function logFillDates(W, mode) {
    const ds = logDaysOf(W, mode);
    const last = ds[ds.length - 1] || '';
    for (const [id, def] of [
      ['#lg_rf', ds[0] || ''],
      ['#lg_rt', last]
    ]) {
      const x = $(id, W.m);
      x.min = ds[0] || '';
      x.max = last;
      if (!x.value || (ds.length && (x.value < ds[0] || x.value > last))) x.value = def;
    }
  }
  /* 지금 고른 폴더 { id, name, add } — 분류 안 함이면 null, 새 폴더에 이름을 안 적었으면 'empty' */
  function logBoxOf(W) {
    if (!W.folders || !W.box) return null;
    if (W.box !== '+') return W.folders.find(f => f.id === W.box) || null;
    const name = String(W.newBox || '').trim();
    if (!name) return 'empty';
    W.newId = W.newId || 'lf_' + Date.now().toString(36);
    return W.folders.find(f => f.name === name) || { id: W.newId, name, add: 1 };
  }
  function logGoWord(W, c) {
    const box = logBoxOf(W);
    const to = box && box !== 'empty' ? `「${box.name}」 폴더로` : '세션 노트로';
    const file = c.fmt === 'txt' ? 'TXT' : 'HTML';
    return { file: `${file} 파일로 받기`, note: `${to} 보내기`, both: `받고 ${to} 보내기` }[c.dest];
  }
  const LOG_OOC_WORD = {
    off: '세션 탭의 줄만 담는다.',
    with: '잡담 줄은 점선 말풍선으로 구별된다(TXT 는 [잡담] 표시).',
    only: '위의 「넣을 것」과 상관없이 잡담 탭의 줄만 담는다.'
  };
  /* 칸이 바뀔 때마다: 안 쓰는 칸 접기 · 몇 줄인지 · 단추 글 */
  function logPaint(W) {
    const c = logReadForm(W);
    const byDay = c.rng === 'real' || c.rng === 'game';
    if (byDay) logFillDates(W, c.rng);
    $('#lg_days', W.m).hidden = !byDay;
    $('#lg_sw', W.m).hidden = c.rng !== 'sec';
    $('#lg_kinds', W.m).classList.toggle('mute', c.oocm === 'only');
    $('#lg_oocw', W.m).textContent = LOG_OOC_WORD[c.oocm];
    W.m.querySelectorAll('[data-lgto]').forEach(x => (x.hidden = c.dest !== 'both' && c.dest !== x.dataset.lgto));
    $('.lgw-body', W.m).classList.toggle('to-note', c.dest !== 'file');
    const go = $('#lg_go', W.m);
    go.textContent = logGoWord(W, c);
    go.disabled = !W.all || W.busy;
    if (W.all) $('#lg_cnt', W.m).innerHTML = logCountHtml(W, logReadForm(W));
  }
  function logCountHtml(W, c) {
    if (c.rng === 'sec' && !c.secs.length) return '<em>구역을 하나 이상 고른다</em>';
    const rows = keepLog(W.all, c);
    if (!rows.length) return '<em>이 범위와 조건에 맞는 줄이 없다</em>';
    const ds = rows.map(logDayFn(W.all, c.rng === 'game' ? 'game' : 'real')).filter(Boolean);
    const md = d => esc(d.slice(5).replace('-', '/'));
    const span = ds.length ? ` · ${md(ds[0])}${ds[0] !== ds[ds.length - 1] ? ' ~ ' + md(ds[ds.length - 1]) : ''}` : '';
    return `<b>${rows.length.toLocaleString()}줄</b>${span}${c.rng === 'game' ? ' (게임 속)' : ''}${c.each && c.secs.length > 1 ? ` · 로그 ${c.secs.length}개` : ''}`;
  }
  /* 이어진 캠페인과 폴더를 읽어 채운다 */
  async function logLoadCamps(W) {
    try {
      W.camps = await window.OM_NOTES.roomCamps();
    } catch (e) {
      W.camps = [];
    }
    await logPickCamp(W, W.camps[0] || null);
  }
  async function logPickCamp(W, camp) {
    W.camp = camp;
    W.folders = null;
    W.box = '';
    logDrawNote(W);
    if (!camp) return;
    const list = await logFoldersOf(camp).catch(() => []);
    if (W.camp !== camp || !W.m.isConnected) return;
    W.folders = list;
    const was = (LS.get(LOGBOX_KEY, {}) || {})[camp.id];
    W.box = list.some(f => f.id === was) ? was : '';
    logDrawNote(W);
  }
  function logDrawNote(W) {
    $('#lg_note', W.m).innerHTML = logNoteHtml(W);
    logPaint(W);
  }
  /* 로그 한 묶음을 만들어 파일로 받고 · 보낸다 */
  async function logOutput(W, c, rows, tag, to) {
    const clean = s => s.replace(/[\\/:*?"<>|]/g, '_');
    const title = $('#lg_fn', W.m)
      .value.trim()
      .replace(/\.(txt|html?)$/i, '');
    const room = clean((ST.roomRow && ST.roomRow.name) || ST.room);
    const md = d => (d || '').slice(5).replace('-', '');
    const range = c.rng === 'real' || c.rng === 'game' ? `_${md(c.rf)}-${md(c.rt)}` : '';
    const auto = `${room}_${c.oocm === 'only' ? '잡담' : '로그'}_${new Date().toISOString().slice(0, 10)}${range}`;
    const file = (title ? clean(title) : auto) + (tag ? '_' + clean(tag).replace(/\s+/g, '_') : '');
    /* 파일 이름과 달리 보이는 제목은 방 이름 그대로 · 구역 이름. 비워 두면 정리기가 방 이름과 날짜로 붙인다 */
    const shown = tag ? `${title || (ST.roomRow && ST.roomRow.name) || ST.room} · ${tag}` : title;
    if (c.dest !== 'note') {
      if (c.fmt === 'txt') saveBlob(buildLogTxt(rows, c), 'text/plain', file + '.txt');
      else saveBlob(buildLogHtml(rows, Object.assign({}, c, { title: shown })), 'text/html', file + '.html');
    }
    if (c.dest === 'file') return { ok: true };
    return sendLogToNotes(buildLogHtml(rows, Object.assign({}, c, { title: shown || file })), shown || file, to);
  }
  /* 11-13 22:00 망령 「씬별로 로그 분리하는 기능은?」: 「따로」면 고른 구역마다 하나씩 (이름 끝에 차례 · 구역 이름) */
  function logBundles(W, c) {
    const rowsOf = x => mergeLogRows(keepLog(W.all, x), c.merge);
    if (!c.each) return [{ rows: rowsOf(c), tag: '' }];
    return W.secs
      .filter(x => c.secs.includes(logSecKey(x)))
      .reverse()
      .map((x, i) => ({ rows: rowsOf(Object.assign({}, c, { secs: [logSecKey(x)] })), tag: `${p2(i + 1)} ${logSecName(x)}` }));
  }
  async function logGo(W) {
    const c = logReadForm(W);
    const list = logBundles(W, c).filter(x => x.rows.length);
    if (!list.length) return toast('담을 줄이 없다');
    const box = c.dest === 'file' ? null : logBoxOf(W);
    if (box === 'empty') {
      $('#lg_newbox', W.m).focus();
      return toast('새 폴더 이름을 적어 줘');
    }
    const camp = W.camp || { id: '', name: '' };
    const to = { camp: camp.id, name: camp.name, box, cdate: W.cdate };
    if (c.dest !== 'file' && camp.id) LS.set(LOGBOX_KEY, Object.assign({}, LS.get(LOGBOX_KEY, {}), { [camp.id]: box ? box.id : '' }));
    W.busy = true;
    const go = $('#lg_go', W.m);
    go.disabled = true;
    const done = [];
    for (const [i, x] of list.entries()) {
      go.textContent = `${c.dest === 'file' ? '저장하는' : '보내는'} 중${list.length > 1 ? ` ${i + 1}/${list.length}` : '…'}`;
      if (i) await new Promise(r => setTimeout(r, 450));
      done.push(await logOutput(W, c, x.rows, x.tag, to));
    }
    if (W.m.isConnected) closeModal();
    const lines = list.reduce((n, x) => n + x.rows.length, 0);
    toast(c.dest === 'file' ? `${lines}줄을 저장했다${list.length > 1 ? ` (파일 ${list.length}개)` : ''}` : sentWord(done, to));
  }
  function logQuickDays(W, how) {
    const mode = logReadForm(W).rng;
    const ds = logDaysOf(W, mode);
    if (!ds.length) return;
    const last = ds[ds.length - 1];
    const week = new Date(last + 'T00:00:00');
    week.setDate(week.getDate() - 6);
    const from = { last, min: ds[0], 7: realDay({ at: week }) }[how];
    $('#lg_rt', W.m).value = last;
    $('#lg_rf', W.m).value = from < ds[0] ? ds[0] : from;
  }
  function logQuickSecs(W, how) {
    W.m.querySelectorAll('[data-lsec]').forEach((x, i) => (x.checked = how === 'all' || (how === 'last' && !i) || x.dataset.k === how));
  }
  function logBind(W) {
    W.m.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.lsr === 'rng') $('#lg_rf', W.m).value = $('#lg_rt', W.m).value = '';
      if (t.id === 'lg_camp')
        return logPickCamp(
          W,
          W.camps.find(c => c.id === t.value)
        );
      if (t.name === 'lgw_box') {
        W.box = t.value;
        const inp = $('#lg_newbox', W.m);
        inp.hidden = W.box !== '+';
        if (!inp.hidden) inp.focus();
      }
      logPaint(W);
    });
    W.m.addEventListener('input', e => {
      if (e.target.id === 'lg_cdate') W.cdate = e.target.value.trim();
      if (e.target.id !== 'lg_newbox') return;
      W.newBox = e.target.value;
      $('#lg_go', W.m).textContent = logGoWord(W, logReadForm(W));
    });
    W.m.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'lg_go') return logGo(W);
      if (b.dataset.lglink !== undefined) return window.OM_NOTES.menu();
      if (b.dataset.lq) logQuickDays(W, b.dataset.lq);
      else if (b.dataset.lsq) logQuickSecs(W, b.dataset.lsq);
      else return;
      logPaint(W);
    });
  }
  function openSaveLog() {
    const o = logSaveCfg();
    const m =
      openModal(`<div class="lgw"><header class="lgw-top"><h2>로그 저장</h2><button type="button" class="lgw-x" data-x aria-label="닫기">✕</button></header>
  <div class="lgw-body">${logWhatHtml(o)}${logWhereHtml(o)}${logLookHtml(o)}</div>
  <footer class="lgw-foot"><span id="lg_cnt">로그를 세는 중…</span><button type="button" class="lgw-go" id="lg_go" disabled></button></footer></div>`);
    m.classList.add('lgw-modal');
    const W = { m, all: null, secs: null, camps: null, camp: null, folders: null, box: '', newBox: '', cdate: '' };
    logBind(W);
    logPaint(W);
    fetchAllLog()
      .then(rows => {
        W.all = rows;
        $('#lg_secs', m).innerHTML = logSecsHtml(W);
        logPaint(W);
      })
      .catch(e => ($('#lg_cnt', m).textContent = '로그를 읽지 못했다: ' + e.message));
    if ((window.OM_CONFIG || {}).organizerUrl) logLoadCamps(W);
  }
  /* ── 조각 10_seat.js — 좌석 · 파티 불러오기 ── */
  /* ---------- 좌석 ---------- */
  /* 관전자도 이름을 정해 접속자 칸에 보이게 */
  function openNick() {
    const isG = ST.role === 'gm';
    const m = openModal(
      `<div class="mhead"><h2>${isG ? 'GM 닉네임' : '내 이름'}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><p class="small muted">${isG ? 'GM 이 여럿일 때 접속자 칸 · 입력 중 표시 · 채팅에 「GM · 닉」으로 보인다.' : '접속자 칸과 입력 중 표시에 이 이름이 보인다. 자리에 앉으면 그 자리 이름을 따른다.'}</p><div class="row"><input type="text" id="nickIn" value="${esc(isG ? ST.gmNick || '' : ST.name || '')}" placeholder="닉네임" style="flex:1"><button class="btn pri" id="nickOk">저장</button></div>${!ST.role ? '<div class="row" style="margin-top:8px"><button class="btn sm" id="nickSeat">자리에 앉기</button></div>' : ST.role === 'seat' && !ST.asPlGm ? '<div class="row" style="margin-top:8px"><button class="btn sm" id="nickSeat">자리 옮기기</button></div>' : ''}`
    );
    const ok = async () => {
      const n = $('#nickIn', m).value.trim();
      if (isG) {
        ST.gmNick = n;
        LS.set('om_gmnick_' + ST.room, n);
        closeModal();
        presTrack();
        drawPresence();
        return toast(n ? `이제 「GM · ${n}」로 보인다` : 'GM 닉을 비웠다');
      }
      if (!n) return toast('이름을 적어 줘');
      ST.name = n;
      LS.set('om_name_' + ST.room, n);
      if (ST.role === 'seat') {
        const info = LS.get('om_seat_' + ST.room, null);
        if (String(ST.secret).startsWith('u:')) {
          try {
            await DBS().claimSeat(ST.room, ST.seat, ST.secret, n);
          } catch (e) {}
        } else if (info) {
          info.name = n;
          LS.set('om_seat_' + ST.room, info);
          try {
            await DBS().claimSeat(ST.room, ST.seat, ST.secret, n);
          } catch (e) {}
        }
      }
      closeModal();
      presTrack();
      drawPresence();
      renderRoom();
      toast(`이제 「${n}」로 보인다`);
    };
    $('#nickOk', m).onclick = ok;
    $('#nickIn', m).onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) ok();
    };
    const ns = $('#nickSeat', m);
    if (ns)
      ns.onclick = () => {
        closeModal();
        openSeatPicker();
      };
  }
  /* 로그 비우기 (GM): 「화면 비우기」는 모두의 채팅 창에서 지금까지를 숨긴다 (기록은 남아 로그 저장으로 받을 수 있다). 「완전히 지우기」는 서버에서 지운다 */
  /* 구역별 비우기: 최근 구역부터. 숨기기는 rp.logHide (되돌릴 수 있음), 지우기는 서버에서 그 구역 줄만 (om_log_clear_range) */
  function secListHTML() {
    const S = logSecs().reverse().slice(0, 40);
    const H = logHides();
    const tm = x => (x ? fmtTime(x) : '');
    return `<div class="sec" style="margin-top:14px">구역별 <span class="small muted" style="font-weight:400">씬 오픈 ~ 씬 종료 · 배틀 시작 ~ 끝 — 지금 불러온 로그 안에서</span></div>${
      S.length
        ? `<ul class="pick lcsec">${S.map(x => {
            const z = x.z || ST.lastLogId || x.a;
            const hid = H.some(h => h.a === x.a);
            const by = H.filter(h => h.a === x.a && h.who !== 'gm').map(h => esc(((ST.state.seats || {})[h.who] || {}).name || h.who));
            return `<li><span class="badge ${x.k === 'scene' ? '' : 'right'}">${x.k === 'scene' ? '씬' : '배틀'}</span><b>${esc(x.n || (x.k === 'scene' ? '씬' : '배틀'))}</b><span class="small muted">${tm(x.at)}${x.z ? ' ~ ' + tm(x.zat) : ' ~ 진행 중'} · ${x.rows}줄${hid ? ' · <b>숨김</b>' + (by.length ? ' (' + by.join(', ') + ')' : '') : ''}</span><span class="sp"></span>${hid ? `<button class="btn xs ghost" data-lcs="show" data-a="${x.a}">다시 보이기</button>` : `<button class="btn xs" data-lcs="hide" data-a="${x.a}" data-z="${z}">숨기기</button>`}<button class="btn xs danger" data-lcs="del" data-a="${x.a}" data-z="${z}" title="서버에서 이 구역 줄만 지운다 — 되돌릴 수 없다">지우기</button></li>`;
          }).join('')}</ul>`
        : '<p class="small muted">아직 구역이 없다. 공지 「씬 오픈」 · 「씬 종료」, 배틀 「시합 개시」 · 「배틀 비우기」가 구역을 나눈다.</p>'
    }`;
  }
  function secListBind(m) {
    m.querySelectorAll('[data-lcs]').forEach(
      bt =>
        (bt.onclick = async () => {
          const a = +bt.dataset.a,
            z = +bt.dataset.z || 0,
            k = bt.dataset.lcs;
          if (k === 'hide') {
            await set(['rp', 'logHide', String(a)], z);
            toast('그 구역을 채팅 창에서 숨겼다 — 기록은 남아 있다');
          } else if (k === 'show') {
            const ops = [[['rp', 'logHide', String(a)], null]];
            const pub = ST.state.pub || {};
            for (const sd in pub) if (((pub[sd] || {}).logHide || {})[a] != null) ops.push([['pub', sd, 'logHide', String(a)], null]);
            await setMany(ops);
            toast('다시 보인다');
          } else if (k === 'del') {
            if (!confirm('이 구역의 로그를 서버에서 지울까? 되돌릴 수 없다.')) return;
            try {
              const keep = !$('#lc_smsdel', m).checked;
              const n = await DBS().logClearRange(ST.room, ST.secret, a, z, keep);
              sceneMarkDrop(a, z || Infinity);
              ST.log = ST.log.filter(r => r.id < a || r.id > z || (keep && r.kind === 'chat' && r.data && r.data.sms));
              await set(['rp', 'logHide', String(a)], null);
              toast(`로그 ${n || 0}줄을 지웠다`);
            } catch (e) {
              toast('지우지 못했다: ' + e.message + ' — supabase/patch_2026-11-06_로그구역.sql 을 SQL Editor 에서 실행해야 한다');
              return;
            }
          }
          closeModal();
          renderLog(true);
          openClearLog();
        })
    );
  }
  function openClearLog() {
    if (ST.role !== 'gm') return;
    const cut = +(ST.state.rp || {}).logClearAt || 0;
    const m = openModal(`<div class="mhead"><h2>로그 비우기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="row" style="align-items:flex-start;gap:12px;flex-wrap:wrap"><div style="flex:1;min-width:240px"><div class="sec">화면 비우기</div><p class="small muted">모두의 채팅 창에서 지금까지의 로그를 숨긴다. 기록은 남아서 「💾 로그」로 받을 수 있고, 되돌릴 수 있다. </p><label class="small"><input type="checkbox" id="lc_vsms"> 휴대폰 문자도 비우기</label><div class="row" style="margin-top:6px"><button class="btn pri" id="lc_view">화면 비우기</button>${cut || +(ST.state.rp || {}).smsClearAt ? '<button class="btn ghost" id="lc_undo">다시 보이기</button>' : ''}</div></div>
  <div style="flex:1;min-width:240px"><div class="sec">완전히 지우기</div><p class="small muted">서버에서 로그를 지운다. <b>되돌릴 수 없다.</b> 먼저 로그를 저장해 두길.</p><label class="small"><input type="checkbox" id="lc_smsdel"> 휴대폰 문자도 같이 지우기</label><div class="row" style="margin-top:6px"><button class="btn" id="lc_save">💾 먼저 저장</button><button class="btn danger" id="lc_hard">완전히 지우기</button></div></div></div>${secListHTML()}`);
    secListBind(m);
    $('#lc_view', m).onclick = async () => {
      const sm = $('#lc_vsms', m).checked;
      const ops = [[['rp', 'logClearAt'], ST.lastLogId || 0]];
      if (sm) ops.push([['rp', 'smsClearAt'], ST.lastLogId || 0]);
      await setMany(ops);
      closeModal();
      renderLog(true);
      try {
        window.OM_PHONE_UI && window.OM_PHONE_UI.refresh && window.OM_PHONE_UI.refresh();
      } catch (e) {}
      toast(sm ? '채팅 창과 휴대폰 문자를 비웠다 — 기록은 남아 있다' : '채팅 창을 비웠다 — 기록은 남아 있다');
    };
    const un = $('#lc_undo', m);
    if (un)
      un.onclick = async () => {
        await setMany([
          [['rp', 'logClearAt'], 0],
          [['rp', 'smsClearAt'], 0]
        ]);
        closeModal();
        renderLog(true);
        toast('지난 로그를 다시 보인다');
      };
    $('#lc_save', m).onclick = () => {
      closeModal();
      openSaveLog();
    };
    $('#lc_hard', m).onclick = async () => {
      if (!confirm('서버에서 로그를 완전히 지울까? 되돌릴 수 없다.')) return;
      const before = ST.lastLogId || 0;
      try {
        const keep = !$('#lc_smsdel', m).checked;
        const n = await DBS().logClear(ST.room, ST.secret, keep);
        sceneMarkDrop(0, before);
        ST.log = ST.log.filter(r => r.id > before || (keep && r.kind === 'chat' && r.data && r.data.sms));
        await set(['rp', 'logClearAt'], 0);
        closeModal();
        renderLog(true);
        toast(`로그 ${n || 0}줄을 지웠다`);
      } catch (e) {
        toast('지우지 못했다: ' + e.message + ' — supabase/schema.sql 을 다시 실행했는지 확인');
      }
    };
  }
  /* 10-26 망령: GM ↔ PL 은 권한만 바꾼다 — 다시 들어가지 않고(로그인 · 자리 없음 문제 없이) GM 비밀값을 쥔 채 role 만 seat 로, 고른 트레이너 자리에서 본다 */
  function asPlPick() {
    const b = B();
    const ro = (ST.state.roster || {}).trainers || {};
    const trs = Object.assign({}, ro, b.trainers || {});
    const seats = ST.state.seats || {};
    const ids = [...new Set(Object.keys(trs).concat(Object.keys(seats)))];
    const m =
      openModal(`<div class="mhead"><h2>PL 로 보기 — 누구 자리?</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><p class="small muted">권한만 PL 로 바뀐다. 그 ${sysBattle() ? '자리' : '트레이너'}의 PL 이 보는 화면 그대로 보고, 그 자리로 말하고 지시할 수 있다. 「GM 으로」를 누르면 바로 돌아온다.</p>
  <ul class="pick">${ids
    .map(id => {
      const t = trs[id] || {};
      const o = seats[id];
      return `<li><b>${esc(t.name || (o && o.name) || id)}</b>${t.side ? `<span class="badge ${t.side}">${t.side === 'left' ? '좌측' : '우측'}</span>` : ''}<span class="small muted">${o ? 'PL: ' + esc(o.name || '') : '빈 자리'}</span><span class="sp"></span><button class="btn sm pri" data-asp="${esc(id)}">이 자리로</button></li>`;
    })
    .join(
      ''
    )}<li><b>구경꾼</b><span class="small muted">자리 없이 보기만</span><span class="sp"></span><button class="btn sm" data-asp="">구경</button></li></ul>`);
    m.querySelectorAll('[data-asp]').forEach(
      bt =>
        (bt.onclick = () => {
          closeModal();
          asPlSet(bt.dataset.asp);
        })
    );
  }
  function asPlSet(seat) {
    if (!ST.asPlGm) ST.asPlGm = { secret: ST.secret, gmNick: ST.gmNick };
    ST.role = seat ? 'seat' : null;
    ST.seat = seat || '';
    const t = seat ? ((ST.state.roster || {}).trainers || {})[seat] || (B().trainers || {})[seat] || (ST.state.seats || {})[seat] || {} : {};
    ST.name = t.name || seat || '구경';
    ST.canGm = true;
    try {
      sessionStorage.setItem('om_aspl_' + ST.room, JSON.stringify({ seat }));
    } catch (e) {}
    if (seat) LS.set('om_aspl_keep_' + ST.room, { seat });
    /* 11-07: 다음에 이 방에 들어올 때도 이 자리로 (구경은 남기지 않음) */ if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.resetLocal)
      window.OM_BATTLE_UI.resetLocal();
    renderRoom();
    toast(seat ? `PL 권한 · ${ST.name} 자리로 본다` : 'PL 권한 · 구경');
  }
  function asGmBack() {
    const g = ST.asPlGm;
    if (!g) return;
    ST.role = 'gm';
    ST.secret = g.secret;
    ST.gmNick = g.gmNick;
    ST.seat = '';
    ST.name = 'GM';
    ST.asPlGm = null;
    try {
      sessionStorage.removeItem('om_aspl_' + ST.room);
      localStorage.removeItem('om_aspl_keep_' + ST.room);
    } catch (e) {}
    if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.resetLocal) window.OM_BATTLE_UI.resetLocal();
    renderRoom();
    toast('GM 권한으로 돌아왔다');
  }
  /* 방 설정의 룰 시스템 스위치 — 하나를 켜면 나머지는 꺼진다. [칸 id, 방 이름, 배틀 탭에 뜨는 것] (12-01 시노비 · 12-09 아컴호러 · 01-03 카미가카리) */
  const SYS_SWITCH = {
    sg: ['sgRoom', '시노비가미 방', '플롯 화면으로'],
    mkh: ['mkhRoom', '아컴호러 방', '탁자로'],
    kg: ['kgRoom', '카미가카리 방', '전투지대로']
  };
  function bindSysSwitches(m) {
    const boxes = Object.entries(SYS_SWITCH).map(([sys, [id, name, face]]) => ({ sys, name, face, box: $('#' + id, m) }));
    boxes
      .filter(one => one.box)
      .forEach(one => {
        one.box.onchange = async () => {
          const on = one.box.checked;
          await set(['rp', 'sys'], on ? one.sys : null);
          boxes.filter(other => other !== one && other.box).forEach(other => (other.box.checked = false));
          sysLog(on ? `방 설정: ${one.name} — 배틀 탭이 ${one.face} 바뀐다` : `방 설정: ${one.name}을 껐다`);
          toast(`${one.name} ${on ? '켬' : '끔'}`);
        };
      });
  }
  /* 자리 고르기 창 위 안내 — 시노비 방은 닌자 자리 */
  const seatHow = () =>
    sgRoom()
      ? '이름을 적고 닌자 자리에 앉으면 된다. GM 이 불러온 닌자 말고도, 세션 노트 시노비 캠페인에 만든 내 닌자 시트(「세션 노트 닌자」 칸)에 앉으면 그 시트를 바로 불러온다.'
      : seatLoader()
        ? '이름을 적고 내 캐릭터 자리에 앉으면 된다. GM 이 불러온 캐릭터 말고도, 이어 둔 세션 노트(카미가카리 캠페인)에 만든 내 시트에 앉으면 그 시트를 바로 불러온다.'
        : ((ST.state || {}).rp || {}).sys === 'mkh'
          ? '이름을 적고 내 조사자 자리에 앉으면 된다. 조사자는 이어 둔 세션 노트(아컴호러 캠페인)의 조사자 시트에서 탁자를 펼 때 불러온다.'
          : '이름을 적고 앉으면 된다. 앉은 뒤 시트 탭에서 「내 파티 불러오기」로 제작기의 트레이너를 가져온다. GM 이 먼저 불러온 트레이너가 있으면 그 자리에 바로 앉을 수도 있다.';
  /* 12-13 망령 「시노비 시험에 PL 들이 링크로 접속하면 자리 앉을 수 있게」: 아직 자리가 없는 사람에게 방에 안 불러온 세션 노트 닌자(PC 시트)도 자리로 띄운다(sg_room seatNinjas).
    01-03 카미가카리도 같은 길로 — 룰마다의 차이는 SYS_SEATS 표 한 줄.
    앉으면 앉은 자리의 비밀값으로 그 닌자 칸을 쓴다(loadNoteSeat) — GM 이 「닌자 불러오기」를 먼저 누르지 않아도 된다 */
  const SYS_SEATS = {
    sg: { who: '닌자', module: 'sg', list: 'seatNinjas', entry: 'ninjaEntry' },
    kg: { who: '캐릭터', module: 'kg', list: 'seatList', entry: 'seatEntry' }
  };
  const seatLoader = () => SYS_SEATS[((ST.state || {}).rp || {}).sys] || null;
  async function addNoteSeats(m, sitAt) {
    const loader = seatLoader();
    let L = [];
    try {
      L = await (await ensure(loader.module))[loader.list]();
    } catch (e) {
      return;
    }
    const seats = ST.state.seats || {};
    L = L.filter(x => !seats[x.id]);
    if (!L.length || !document.body.contains(m)) return;
    const tile = x =>
      `<div class="sgt seatt" data-q="${esc(x.name)}"><i style="${x.image ? `background-image:url('${cssu(x.image)}')` : ''}">${x.image ? '' : esc(String(x.name).slice(0, 1))}</i><span class="seatw"><span class="sgn">${esc(x.name)}</span><small>세션 노트 ${loader.who} · 앉으면 불러와요</small></span><span class="seatact"><button class="btn xs pri" data-seat="${esc(x.id)}" data-noteload="1">앉기</button></span></div>`;
    const card = `<div class="sgc"><div class="sgh"><span class="sgi">📜</span><b style="flex:1">세션 노트 ${loader.who}</b><small class="seatn">${L.length}</small></div><div class="sgl">${L.map(tile).join('')}</div></div>`;
    let bd = $('#stb', m);
    if (!bd) {
      const em = $('.empty', m);
      if (em) em.outerHTML = '<div class="sgboard seatbd" id="stb"></div>';
      bd = $('#stb', m);
    }
    if (!bd) return;
    bd.insertAdjacentHTML('beforeend', card);
    bd.querySelectorAll('[data-noteload]').forEach(bt => (bt.onclick = () => sitAt(bt)));
  }
  async function loadNoteSeat(id, secret) {
    const loader = seatLoader();
    try {
      const ent = await (await ensure(loader.module))[loader.entry](id);
      if (ent) await DBS().setState(ST.room, secret, ['battle', 'trainers', id], ent);
    } catch (e) {
      toast(`${loader.who} 시트를 불러오지 못했다: ${e.message} — GM 에게 불러오기를 부탁하자`);
    }
  }
  /* 01-03 망령 「NPC 자리에도 PL이 앉을 수 있게 되는데 이거 수정하는 게 좋을 거 같네요」: 앉기 단추는 GM 이거나 NPC 가 아닌 자리에만.
    시노비 방의 NPC = 불러올 때 「우측」이 된 닌자, 그 밖의 방 = 시트 탭의 분류(trCls — 야생 포함, 객원 · PVP 는 앉을 수 있다) */
  function isNpcSeat(t, id) {
    if (!t) return false;
    if (seatLoader()) return t.side === 'right';
    const SH = window.OM_SHEET_UI;
    const cls = SH && SH.trCls ? SH.trCls({ r: ST.state.roster || {}, ST, gm: ST.role === 'gm' }, id) : '';
    return !!t.wild || (cls || t.kind) === 'npc';
  }
  /* 12-15 망령 「웹툴에서도 전체적으로 ui 개선」: 자리 고르기 창 — 긴 안내는 「앉는 법」 접기(아직 자리가 없는 PL 은 펼쳐서), 자리는 넓은 칸에 초상 크게(css .seatbd) */
  function openSeatPicker() {
    const b = B();
    const ro = (ST.state.roster || {}).trainers || {};
    const trs = Object.assign({}, ro, b.trainers || {});
    const seats = ST.state.seats || {};
    const gmOnly = id => ST.role !== 'gm' && isNpcSeat(trs[id], id);
    /* 01-03 망령 「공개 해둔게 아니면 목록에도 당연히 안뜨겠지?」: 시노비 방의 숨긴 NPC 는 방 상태에 아예 없다. 다른 방은 NPC 를 공개했다는 표시가 없으니
      PL 에게는 아무도 안 앉은 NPC · 야생을 목록에서 뺀다 (내 자리 · 내 추가 파티는 그대로) */
    const unseen = id => !sgRoom() && gmOnly(id) && !seats[id] && !(ST.seat && (id === ST.seat || id.startsWith(ST.seat + '~')));
    const ids = Object.keys(trs).filter(id => !unseen(id));
    const free = Object.keys(seats).filter(id => !trs[id]);
    /* 11-07 망령 「한 플레이어가 파티 여러 개를 쓰기도 하니, 자기가 가진 자리를 쉽게 옮길 수 있어야」: 계정으로 앉은 PL 은 빈 자리로 스스로 옮긴다
    (서버 om_claim_seat 가 계정의 om_members.seat 를 새 자리로 바꾼다 = 예전 자리는 저절로 빈다). 링크 비밀값으로 앉은 자리는 서버가 자리마다 비밀값을 따로 쥐어서 옮기지 못한다 → GM 이 비워 준다 */
    const isPl = ST.role === 'seat' && !ST.asPlGm,
      canMove = isPl && String(ST.secret || '').startsWith('u:');
    const myX = id => !!ST.seat && id.startsWith(ST.seat + '~');
    /* 11-08 자리 더 앉기: 내 자리 전부(own) — 지금 자리 말고도 앉아 있는 자리는 「이 자리로」 · 「일어나기」, 빈 자리는 「＋ 더 앉기」 */
    const multi = canMove && Array.isArray(ST.mySeats);
    const own = new Set(multi ? ST.mySeats : []);
    if (isPl && ST.seat) own.add(ST.seat);
    const myOwn = id => isPl && own.has(id) && id !== ST.seat; /* 「추가 파티로 함께 불러오기」 트레이너(X~2 …) = 이미 내 자리 것 */
    /* 11-07 23:23 망령 「자리도 초상 뜨게 · 화자 정리처럼 폴더로」: 칸 = 내 자리 · 앉은 자리 · 빈 자리 · NPC · 야생 · 파티 없는 자리. 칸 머리를 누르면 접힘(이 브라우저 · 방마다, 야생은 처음부터 접힘) */
    const stKey = 'om_seatfold_' + ST.room;
    const FOLD = LS.get(stKey, {});
    const isWild = t => !!(t && (t.wild || /^야생\s*[·・]/.test(String(t.name || ''))));
    const monImg = id => {
      const L = [...Object.values((ST.state.roster || {}).mons || {}), ...Object.values((ST.state.battle || {}).mons || {})];
      const x = L.find(q => q && q.tid === id && q.image);
      return x ? x.image : '';
    }; /* 트레이너 그림이 없으면(야생 등) 그 첫 포켓몬 */
    const img = (t, o, id) => {
      let v = '';
      try {
        v = portraitOf((t && t.name) || (o && o.name) || '', (t && (t.image || t.img)) || '') || '';
      } catch (e) {
        v = (t && t.image) || '';
      }
      return v || monImg(id);
    };
    const tile = (id, isFree) => {
      const t = trs[id] || {};
      const o = seats[id];
      const mine = ST.seat === id;
      const nm = isFree ? (o && o.name) || id : t.name || id;
      const im = isFree ? '' : img(t, o, id);
      const st = isFree
        ? mine
          ? '내 자리 · 아직 파티 없음'
          : myOwn(id)
            ? '내 자리 · 아직 파티 없음'
            : '아직 파티 없음'
        : myOwn(id)
          ? '내 자리 · 쉬는 중'
          : o
            ? mine
              ? own.size > 1
                ? '내 자리 · 지금'
                : '내 자리'
              : '앉은 사람: ' + esc(o.name)
            : isPl && myX(id)
              ? '내 추가 파티'
              : gmOnly(id)
                ? 'GM 이 다루는 자리'
                : '빈 자리';
      const ownAct = myOwn(id)
        ? `<button class="btn xs pri" data-use="${id}">이 자리로</button><button class="btn xs ghost" data-leave="${id}">일어나기</button>`
        : mine && own.size > 1
          ? `<span class="badge seat">나</span><button class="btn xs ghost" data-leave="${id}">일어나기</button>`
          : '';
      const act = ownAct
        ? ownAct + (ST.role === 'gm' && o ? `<button class="btn xs ghost danger" data-free="${id}">비우기</button>` : '')
        : isFree
          ? `${mine ? '<span class="badge seat">나</span>' : ''}${ST.role === 'gm' ? `<button class="btn xs ghost danger" data-free="${id}">비우기</button>` : ''}`
          : `${mine ? '<span class="badge seat">나</span>' : o || gmOnly(id) ? '' : isPl ? (canMove && !myX(id) ? `<button class="btn xs pri" data-move="${id}" title="지금 자리를 비우고 여기로 옮긴다">${multi ? '옮기기' : '여기로 옮기기'}</button>${multi ? `<button class="btn xs" data-more="${id}" title="지금 자리는 그대로 두고 이 자리에도 앉는다">＋ 앉기</button>` : ''}` : '') : `<button class="btn xs pri" data-seat="${id}">앉기</button>`}${ST.role === 'gm' && o ? `<button class="btn xs ghost danger" data-free="${id}">비우기</button>` : ''}`;
      return `<div class="sgt seatt${mine ? ' sel' : ''}" data-q="${esc(nm + ' ' + ((o && o.name) || ''))}">${ST.role === 'gm' && o ? `<input type="checkbox" class="fsel" data-fsel="${id}"${isFree ? ' data-nop="1"' : ''} title="여러 자리 한 번에 비우기">` : ''}<i style="${im ? `background-image:url('${cssu(im)}')` : ''}">${
        im
          ? ''
          : esc(
              String(nm)
                .replace(/^야생\s*[·・]\s*/, '')
                .slice(0, 1)
            )
      }</i><span class="seatw"><span class="sgn">${esc(nm)}${t.side && !isFree ? ` <span class="badge ${t.side}">${t.side === 'left' ? '좌측' : '우측'}</span>` : ''}</span><small>${st}</small></span><span class="seatact">${act}</span></div>`;
    };
    const gIds = f => ids.filter(f);
    const stGroups = [
      {
        id: 'mine',
        name: '내 자리',
        ico: '🪑',
        L: [
          ...gIds(id => ST.seat === id || (isPl && (myX(id) || own.has(id)))).map(id => [id, 0]),
          ...free.filter(id => ST.seat === id || myOwn(id)).map(id => [id, 1])
        ]
      },
      { id: 'on', name: '앉은 자리', ico: '👤', L: gIds(id => seats[id] && ST.seat !== id && !myOwn(id) && !isWild(trs[id])).map(id => [id, 0]) },
      {
        id: 'open',
        name: '빈 자리',
        ico: '◌',
        L: gIds(id => !seats[id] && ST.seat !== id && !(isPl && myX(id)) && !isWild(trs[id]) && !isNpcSeat(trs[id], id)).map(id => [id, 0])
      },
      {
        id: 'npc',
        name: 'NPC',
        ico: '🎭',
        L: gIds(id => !seats[id] && ST.seat !== id && !(isPl && myX(id)) && !isWild(trs[id]) && isNpcSeat(trs[id], id)).map(id => [id, 0]),
        fold: ST.role === 'gm' ? 0 : 1
      },
      { id: 'wild', name: '야생', ico: '🌿', L: gIds(id => isWild(trs[id]) && ST.seat !== id).map(id => [id, 0]), fold: 1 },
      { id: 'nop', name: '파티 없는 자리', ico: '·', L: free.filter(id => ST.seat !== id && !myOwn(id)).map(id => [id, 1]) }
    ].filter(g => g.L.length);
    const stCard = g => {
      const cl = FOLD[g.id] != null ? !!FOLD[g.id] : !!g.fold;
      return `<div class="sgc${cl ? ' cl' : ''}"><div class="sgh" data-stg="${g.id}" style="cursor:pointer" title="눌러서 접기 / 펼치기"><span class="sgi">${g.ico}</span><b style="flex:1">${g.name}</b><small class="seatn">${g.L.length}</small><small>${cl ? '▸' : '▾'}</small></div><div class="sgl">${g.L.map(([id, f]) => tile(id, f)).join('')}</div></div>`;
    };
    const m =
      openModal(`<div class="mhead"><h2>${isPl ? '자리 옮기기' : '자리 고르기'}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <details class="seathelp"${ST.seat || ST.role === 'gm' ? '' : ' open'}><summary>앉는 법 · 자리 기억</summary><p class="small muted">${seatHow()} 한 번 앉은 자리는 로그인했으면 계정에(어느 기기에서든 같은 자리), 아니면 이 브라우저에 기억되고, 남이 앉을 수 없다 (${canMove ? '로그인한 계정은 아래 「여기로 옮기기」로 스스로 옮긴다' : '로그인한 계정은 스스로 옮길 수 있고, 아니면 GM 이 비워 준다'}).</p></details>
  ${multi ? `<p class="small"><b>한 사람이 여러 자리에 앉을 수 있다</b> — 빈 자리의 「＋ 앉기」로 앉아 있던 자리는 그대로 두고 더 앉는다. 말하기 · 지시는 지금 쓰는 자리(「나」)로 하고, 내 다른 자리는 「이 자리로」로 바꾼다.${own.size > 1 ? ` 지금 내 자리 ${own.size}개.` : ''}</p>` : ''}
  ${isPl && !canMove ? '<p class="small" style="color:var(--red2)">이 자리는 로그인 없이(링크 비밀값으로) 앉은 자리라 스스로 옮기지 못한다 — 로그인하고 다시 앉거나 GM 에게 비워 달라고 하자.</p>' : ''}
  <div class="row" style="margin-bottom:8px"><label>내 이름</label><input type="text" id="seatName" value="${esc(ST.name && ST.name !== 'GM' ? ST.name : '')}" placeholder="플레이어 이름" style="flex:1">${ST.role === 'seat' ? (canMove ? '<button class="btn" data-move="new" title="지금 자리를 비우고 파티 없는 새 자리에 앉는다">새 자리로 옮기기</button>' + (multi ? '<button class="btn" data-more="new" title="지금 자리는 그대로 두고 파티 없는 새 자리에도 앉는다">＋ 새 자리 더 앉기</button>' : '') : '') : '<button class="btn pri" data-seat="new">새 자리에 앉기</button>'}</div>
  ${ST.role === 'gm' && Object.keys(seats).length ? `<div class="row fbulk"><button class="btn sm ghost" id="fAll">모두 선택</button>${free.length ? `<button class="btn sm ghost" id="fNop">파티 없는 자리만 (${free.length})</button>` : ''}<button class="btn sm ghost" id="fNone">선택 해제</button><span class="sp"></span><button class="btn sm danger" id="fGo" disabled>선택한 자리 비우기</button></div>` : ''}
  <div class="sgtool" style="margin:6px 0"><input type="search" id="stq" placeholder="이름 · 앉은 사람으로 찾기" style="width:220px"></div>
  ${ids.length || free.length ? `<div class="sgboard seatbd" id="stb">${stGroups.map(g => stCard(g)).join('')}</div>` : '<div class="empty">아직 아무도 없다. 이름을 적고 「새 자리에 앉기」.</div>'}`);
    /* 자리 칸 접기 (이 브라우저 · 방마다) · 찾기 */
    m.querySelectorAll('[data-stg]').forEach(
      h =>
        (h.onclick = e => {
          if (e.target.closest('button,input')) return;
          const id = h.dataset.stg;
          const c = h.closest('.sgc');
          const cl = !c.classList.contains('cl');
          c.classList.toggle('cl', cl);
          const F = Object.assign({}, LS.get(stKey, {}));
          F[id] = cl ? 1 : 0;
          LS.set(stKey, F);
        })
    );
    {
      const q = $('#stq', m);
      if (q)
        q.oninput = () => {
          const v = q.value.trim().toLowerCase();
          m.querySelectorAll('.seatt').forEach(t => {
            t.style.display =
              !v ||
              String(t.dataset.q || '')
                .toLowerCase()
                .includes(v)
                ? ''
                : 'none';
          });
          m.querySelectorAll('.seatbd .sgc').forEach(c => {
            const n = [...c.querySelectorAll('.seatt')].filter(t => t.style.display !== 'none').length;
            if (v) c.classList.remove('cl');
            c.style.display = v && !n ? 'none' : '';
            const k = c.querySelector('.seatn');
            if (k) k.textContent = n;
          });
        };
    }
    const sitAt = async bt => {
      const name = $('#seatName', m).value.trim();
      if (!name) return toast('이름을 적어 줘');
      LS.set('om_name_' + ST.room, name);
      const info = LS.get('om_seat_' + ST.room, null);
      const tok = !params().pl && ACCT.tok();
      const secret = tok ? 'u:' + tok : (info && info.secret) || rnd(24);
      const seatId = bt.dataset.seat === 'new' ? 'p' + rnd(8).toLowerCase() : bt.dataset.seat;
      bt.dataset.seat = seatId;
      try {
        const ok = await DBS().claimSeat(ST.room, seatId, secret, name);
        if (!ok) return toast('누군가 먼저 앉은 자리다');
        if (!tok) LS.set('om_seat_' + ST.room, { seat: bt.dataset.seat, secret, name });
        if (bt.dataset.noteload) await loadNoteSeat(seatId, secret);
        closeModal();
        route();
      } catch (e) {
        toast('앉지 못했다: ' + e.message);
      }
    };
    m.querySelectorAll('[data-seat]').forEach(bt => (bt.onclick = () => sitAt(bt)));
    if (seatLoader() && !ST.role) addNoteSeats(m, sitAt);
    m.querySelectorAll('[data-free]').forEach(
      bt =>
        (bt.onclick = async () => {
          try {
            await DBS().claimSeat(ST.room, bt.dataset.free, ST.secret, null);
            closeModal();
            toast('자리를 비웠다');
          } catch (e) {
            toast(e.message);
          }
        })
    );
    /* 자리 옮기기 (계정 PL): 예전 자리 표시(seats/<예전>)를 먼저 지우고(내 자리일 때만 쓸 수 있으니) → 새 자리에 앉는다. 실패하면 예전 자리에 다시 앉는다 */
    m.querySelectorAll('[data-move]').forEach(
      bt =>
        (bt.onclick = async () => {
          const name = $('#seatName', m).value.trim() || ST.name || '';
          if (!name) return toast('이름을 적어 줘');
          const old = ST.seat,
            to = bt.dataset.move === 'new' ? 'p' + rnd(8).toLowerCase() : bt.dataset.move;
          if (!old || to === old) return;
          const toName = bt.dataset.move === 'new' ? '새 자리' : `「${(trs[to] || {}).name || to}」`,
            oldName = (trs[old] || {}).name || (seats[old] || {}).name || old;
          const ext = ids.filter(myX).map(id => (trs[id] || {}).name || id);
          if (
            !confirm(
              `${toName}(으)로 옮길까?\n\n지금 자리 「${oldName}」는 빈 자리가 되고, 그 트레이너 · 파티${ext.length ? ` · 추가 파티 ${ext.length}개(${ext.join(', ')})` : ''}는 그 자리에 그대로 남는다. 다시 돌아오려면 그 자리에서 「여기로 옮기기」.`
            )
          )
            return;
          bt.disabled = true;
          try {
            try {
              await DBS().setState(ST.room, ST.secret, ['seats', old], null);
            } catch (e) {}
            const ok = await DBS().claimSeat(ST.room, to, ST.secret, name);
            if (!ok) {
              try {
                await DBS().claimSeat(ST.room, old, ST.secret, name);
              } catch (e) {}
              bt.disabled = false;
              return toast('누군가 먼저 앉은 자리다');
            }
            LS.set('om_name_' + ST.room, name);
            closeModal();
            toast(`${toName}(으)로 옮겼다`);
            route();
          } catch (e) {
            try {
              await DBS().claimSeat(ST.room, old, ST.secret, name);
            } catch (e2) {}
            bt.disabled = false;
            toast('옮기지 못했다: ' + e.message);
          }
        })
    );
    /* 11-08 자리 더 앉기 · 내 자리 바꾸기 · 한 자리에서 일어나기 (계정 PL) */
    const seatName = id => (trs[id] || {}).name || (seats[id] || {}).name || id;
    m.querySelectorAll('[data-more]').forEach(
      bt =>
        (bt.onclick = async () => {
          const name = $('#seatName', m).value.trim() || ST.name || '';
          if (!name) return toast('이름을 적어 줘');
          const to = bt.dataset.more === 'new' ? 'p' + rnd(8).toLowerCase() : bt.dataset.more;
          bt.disabled = true;
          try {
            const ok = await DBS().claimMore(ST.room, to, ST.secret, name);
            if (!ok) {
              bt.disabled = false;
              return toast('누군가 먼저 앉은 자리다');
            }
            LS.set('om_name_' + ST.room, name);
            closeModal();
            toast(`${bt.dataset.more === 'new' ? '새 자리' : `「${seatName(to)}」`}에도 앉았다 — 앉아 있던 자리도 그대로 (자리 단추에서 바꾼다)`);
            route();
          } catch (e) {
            bt.disabled = false;
            toast('앉지 못했다: ' + e.message);
          }
        })
    );
    m.querySelectorAll('[data-use]').forEach(
      bt =>
        (bt.onclick = async () => {
          bt.disabled = true;
          try {
            await DBS().seatUse(ST.room, ST.secret, bt.dataset.use);
            closeModal();
            toast(`「${seatName(bt.dataset.use)}」 자리로 바꿨다`);
            route();
          } catch (e) {
            bt.disabled = false;
            toast('바꾸지 못했다: ' + e.message);
          }
        })
    );
    m.querySelectorAll('[data-leave]').forEach(
      bt =>
        (bt.onclick = async () => {
          const id = bt.dataset.leave;
          if (
            !confirm(
              `「${seatName(id)}」 자리에서 일어날까?\n\n그 트레이너 · 파티는 그 자리에 그대로 남고, 빈 자리가 된다.${id === ST.seat ? ' 지금 쓰는 자리라 남은 내 자리로 바뀐다.' : ''}`
            )
          )
            return;
          bt.disabled = true;
          try {
            await DBS().seatLeave(ST.room, ST.secret, id);
            closeModal();
            toast(`「${seatName(id)}」 자리에서 일어났다`);
            route();
          } catch (e) {
            bt.disabled = false;
            toast('일어나지 못했다: ' + e.message);
          }
        })
    );
    /* 여러 자리 한 번에 비우기 (GM) */
    const fs = () => [...m.querySelectorAll('[data-fsel]')],
      fGo = $('#fGo', m);
    const fUpd = () => {
      if (!fGo) return;
      const n = fs().filter(x => x.checked).length;
      fGo.disabled = !n;
      fGo.textContent = n ? `선택한 자리 비우기 (${n})` : '선택한 자리 비우기';
    };
    fs().forEach(x => (x.onchange = fUpd));
    const fSet = f => {
      fs().forEach(x => (x.checked = f(x)));
      fUpd();
    };
    if ($('#fAll', m)) $('#fAll', m).onclick = () => fSet(() => true);
    if ($('#fNop', m)) $('#fNop', m).onclick = () => fSet(x => !!x.dataset.nop);
    if ($('#fNone', m)) $('#fNone', m).onclick = () => fSet(() => false);
    if (fGo)
      fGo.onclick = async () => {
        const sel = fs()
          .filter(x => x.checked)
          .map(x => x.dataset.fsel);
        if (!sel.length) return;
        if (!confirm(`자리 ${sel.length}개를 비울까? 앉아 있던 사람은 다시 자리를 골라야 한다 (트레이너 · 파티는 그대로).`)) return;
        fGo.disabled = true;
        let ok = 0,
          bad = '';
        for (const id of sel) {
          fGo.textContent = `비우는 중… ${ok}/${sel.length}`;
          try {
            await DBS().claimSeat(ST.room, id, ST.secret, null);
            ok++;
            if (ST.state.seats) delete ST.state.seats[id];
          } catch (e) {
            bad = e.message;
          }
        }
        toast(bad ? `${ok}개 비움 · 실패: ${bad}` : `자리 ${ok}개를 비웠다`);
        openSeatPicker();
      };
  }

  const PCT_LABELS = ['드물게', '저확률', '중확률', '고확률'];
  function pctBase(l) {
    const F = window.OM_FX;
    return F && F.percentBase ? Math.round(F.percentBase(l)) : { 드물게: 10, 저확률: 30, 중확률: 50, 고확률: 60 }[l] || 100;
  }
  /* 설정 창: 「내 설정」(OM_PREFS — 소리·알림·글자·이미지·단축키, 이 기기에서만) · 「방 설정」(GM — 방 이름·배틀·확률·자리) */
  let SET_TAB = 'me';
  function openRoomSettings(tab) {
    const r = ST.roomRow;
    const isGm = ST.role === 'gm';
    if (typeof tab === 'string') SET_TAB = tab;
    if (!isGm) SET_TAB = 'me';
    const rp = ST.state.rp || {};
    const card = (ic, ttl, body, sub) =>
      `<section class="pf-card"><header><i>${ic}</i><b>${ttl}</b>${sub ? `<small>${sub}</small>` : ''}</header>${body}</section>`;
    const sw = (id, on, label, sub) =>
      `<label class="pf-sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i><span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
    const room = isGm
      ? `<div class="pf">
  ${card('🏠', '방', `<div class="pf-sel"><span class="pf-lb">방 이름</span><input type="text" id="rn" value="${esc(r.name)}"><button class="btn xs pri" id="rnSave">저장</button></div><div class="pf-note">방 id <span class="mono">${esc(r.id)}</span></div><div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap"><button class="btn xs" id="copyLink2" title="플레이어에게 줄 방 링크">플레이어 링크 복사</button>${String(ST.secret).startsWith('u:') ? '' : '<button class="btn xs" id="copyGm2" title="이 링크를 가진 사람은 누구나 GM — 남에게 주지 말 것">GM 링크 복사</button>'}</div>${String(ST.secret).startsWith('u:') ? '<div class="pf-note">계정으로 들어온 GM 은 GM 링크가 없다 — 다른 기기에서도 로그인하면 GM.</div>' : ''}`)}
  ${(() => {
    const ct = rp.ctimer || {};
    return card(
      '⏱',
      '커뮤 씬',
      `<div class="pf-note" style="margin:0 0 6px">커뮤 장면 타이머(체스 시계) — 씬 하나에 몇 분을 줄지 · 플레이어가 자기 씬을 열고 닫을 수 있게. 흐르는 시계 · ±1분 · 씬 시작은 무대 위 「⏱ 타이머」 창에서.</div>
   <div class="pf-sel"><span class="pf-lb">기본 씬 시간</span><input type="number" class="n" id="ctBaseR" min="1" max="600" step="1" value="${+ct.base || 30}" style="width:70px"><em>분</em><button class="btn xs pri" id="ctBaseSave">저장</button><button class="btn xs" id="ctFillR" title="모든 자리의 남은 시간을 이 시간으로 새로 채운다">모두 채우기</button></div>
   ${sw('ctOn', !!ct.on, '장면 타이머 화면에 띄우기', '채팅창 위에 모두의 남은 시간 · 아래 내 줄에 내 시간이 뜬다')}
   ${sw('ctFresh', !!ct.fresh, '씬마다 기본 시간으로 새로', '켜면 씬을 열 때마다 그 사람 시간을 기본 시간으로 다시 채운다. 끄면 체스 시계처럼 남은 시간을 다음 씬에 이어 쓴다')}
   ${sw('ctPl', ct.pl !== false, '플레이어도 씬 오픈 · 씬 종료', '플레이어 내 줄에 「▶ 씬 오픈」 · 「■ 씬 종료」 — 타이머가 켜져 있으면 공지([씬 오픈] · [씬 종료])와 자기 시계가 같이 움직인다(GM 화면이 열려 있어야 된다). 타이머가 꺼져 있으면 GM 없이 바로 여닫는다 — 개인플용')}
   <div class="row" style="margin-top:6px"><button class="btn xs" id="ctOpenR">⏱ 타이머 창 열기</button></div>`
    );
  })()}
  ${(() => {
    const own = rp.seatOwn === true,
      run = !own && rp.plBattle !== false;
    return card(
      '⚔',
      '배틀',
      `<div class="pf-note" style="margin:0 0 6px">플레이어가 배틀에서 어디까지 누를 수 있나 — 위 두 칸은 둘 중 하나만 켠다 (둘 다 끄면 배틀 올리기·진행은 GM 만, 플레이어는 자기 지시만 입력)</div>
   ${sw('plBattle', run, '① 플레이어도 배틀 진행 (모의전)', '플레이어도 파티 불러오기 · 시합 개시 · 턴 진행 · 필드를 누른다. GM 없이 플레이어끼리 붙을 때. 엿보기 · 강제 · 모두 공개는 GM 만')}
   ${sw('seatOwn', own, '② 플레이어는 자기 것만 (세션)', '플레이어는 자기 트레이너를 배틀에 올리고 자기 포켓몬 · 지시 · 스킬만 만진다. 턴 진행 · 필드 · 남의 HP 는 GM 이')}
   ${sw('gmHands', rp.gmHands === false, 'GM 불간섭 (GM 도 플레이어처럼)', '플레이어가 배틀에 올린 트레이너의 지시 · 준비 · HP · 랭크 · 상태는 그 플레이어만. GM 이 직접 불러온 파티와 NPC 는 GM 이 그대로 지시하고 턴도 진행한다 (자동 처리는 그대로)')}
   ${sw('gmReadyEdit', rp.gmReadyEdit === true, 'GM 은 준비 완료 뒤에도 지시 보충', '지시 준비 단계에서 GM 권한이면 준비 완료한 트레이너의 지시도 고쳐 「저장」할 수 있다 — 지시형 묘사 등 플레이어가 적은 지시를 GM 이 읽기 모자란 데를 채울 때. 배틀 탭 「PL 권한」 중에는 안 된다')}
   ${sw('slotRule', rp.slotFree !== true, '트레이너마다 필드 1칸 (태그 · 3+3)', '한 진영의 트레이너 수와 에리어 수가 같을 때(2명 더블 · 3명 트리플) 트레이너마다 자기 칸 하나만 쓴다 — 남의 칸에는 못 내고, 같은 편이 전멸해야 빈 칸에 낼 수 있다. 끄면 누구든 빈 칸에 낼 수 있다 (NPC 가 3+3 으로 나올 때 등)')}
   ${sw('sgRoom', rp.sys === 'sg', '시노비가미 방 (플롯 배틀)', '배틀 탭이 시노비가미 플롯 화면으로 바뀐다 — 왼쪽 생명력 패널 · 속도 칸 0~7 · 플롯을 몰래 내고 한꺼번에 공개. 닌자는 이어 둔 세션 노트의 닌자 시트에서 불러온다')}
   ${sw('mkhRoom', rp.sys === 'mkh', '아컴호러 방 (탁자)', '배틀 탭이 아컴호러 카드게임 탁자로 바뀐다 — 주요사건 · 주요목적 · 조우 덱 · 혼돈 주머니, 장소 카드와 길, 조사자 현황판과 매트. 조사자는 이어 둔 세션 노트(아컴호러 캠페인)의 조사자 시트에서 불러오고, 자리에 앉은 누구나 판을 만진다')}
   ${sw('kgRoom', rp.sys === 'kg', '카미가카리 방 (전투지대)', '배틀 탭이 카미가카리 전투지대로 바뀐다 — 영력 손패 · 탤런트 · 거리와 이동 · 공격 겨루기 · 법칙장해 · 정산. 캐릭터와 모노노케는 이어 둔 세션 노트(카미가카리 캠페인)의 시트에서 불러온다')}
   ${sw('noLead', rp.noLead === true, '통솔점 · 기술 소켓 없는 방', '이 방의 캠페인은 통솔점 · 기술 소켓 개념을 쓰지 않는다(몽환 세계 등) — 시트 탭의 통솔점 · 할인점 칸을 감추고, 이 방에서는 통솔점 · 기술점을 따지지 않는다')}`
    );
  })()}
  ${(() => {
    const sc = rp.standCrop || {};
    const bust = sc.mode === 'bust';
    return card(
      '🧍',
      '무대 스탠딩',
      `<div class="pf-sel"><span class="pf-lb">보이는 모양</span><select id="stCrop"><option value="">전신 (기본)</option><option value="bust" ${bust ? 'selected' : ''}>상반신 — 허리 위로 크게</option></select></div>
   <div class="pf-sel"><span class="pf-lb">허리 높이</span><input type="number" class="n" id="stWaist" min="30" max="80" step="1" value="${+sc.waist || 52}" style="width:70px"><em>%</em><button class="btn xs pri" id="stCropSave">저장</button></div>
   <div class="pf-note">상반신이면 스탠딩 그림 맨 위에서 이 % 까지(허리)를 무대 높이에 맞춰 키우고, 그 아래는 무대 밑으로 잘린다. 그림마다 허리 자리가 다르면 「표정 · 스탠딩 편집」의 허리 % 칸에서 그 그림만 따로 맞춘다. 초상 그림은 그대로.</div>`
    );
  })()}
  ${card('📟', '도감 이름', `<div class="pf-sel"><span class="pf-lb">해석 기능 이름</span><input type="text" id="dexNm" maxlength="20" placeholder="포켓몬 도감" value="${esc(rp.dexName || '')}"><button class="btn xs pri" id="dexNmSave">저장</button></div><div class="pf-note">이 방에서 『포켓몬 도감』이 보이는 이름 — 예: 데이터 애널라이저. 비우면 「포켓몬 도감」. 도감 단추 · 해석 창 · 해석 로그에 이 이름이 나온다 (포텐셜 글 · 판정은 그대로)</div>`)}
  ${card('💞', '유대 발동', `<div class="pf-sel"><span class="pf-lb">PVP 아닐 때</span><select id="bondMode"><option value="">자연스럽게 굴림 (확률대로)</option><option value="gm" ${rp.bondMode === 'gm' ? 'selected' : ''}>GM 이 정함 — 굴림 · 확정 발동 · 발동 안 함 · 행동 뒤로 미룸</option><option value="all" ${rp.bondMode === 'all' ? 'selected' : ''}>모든 빈사에 GM 에게 묻는다 — 쓰러짐 · 유대로 버팀 · 행동 뒤로 미룸</option></select></div><div class="pf-note">『사랑의 유대』 · 『영혼의 유대』처럼 「기술 대미지로 빈사가 되지 않는」 유대 포텐셜. 쓰러질 피해를 받을 때 정한다. 「모든 빈사에」는 유대가 없는 포켓몬도 기술 대미지로 쓰러질 때마다 GM 에게 묻는다. 「행동 뒤로 미룸」은 대미지를 그 포켓몬의 행동이 끝날 때(이미 행동했으면 턴 종료 시) 받는다. PVP 를 켠 배틀은 늘 확률대로 굴리고 시합 중 한 번만 버틴다.</div>`)}
  ${card(
    '🎲',
    '확률 표식',
    `<div class="pf-pct">${PCT_LABELS.map(l => {
      const base = pctBase(l);
      const cur = (rp.pct || {})[l];
      return `<label><span>${l}</span><input type="number" min="0" max="100" step="1" data-pct="${l}" value="${cur != null && cur !== '' ? esc(String(cur)) : ''}" placeholder="${base}"><em>%</em></label>`;
    }).join('')}</div>
   <div class="row" style="margin-top:8px"><button class="btn xs pri" id="pctSave">저장</button><button class="btn xs ghost" id="pctReset">기본값으로</button></div><div class="pf-note">효과 글의 「드물게·저확률·중확률·고확률」 판정 %. 비운 칸은 흐린 기본값. 이 방에만.</div>`
  )}
  ${card('🔗', 'DB · 설정 · BGM 목록 따라가기', `<div id="folBox" class="pf-note">확인 중…</div><div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap"><input type="text" id="folRoom" placeholder="주 방 id (예: 56e191e857)" style="width:170px"><button class="btn xs" id="folSet">이 방을 따라가기</button><button class="btn xs ghost" id="folOff">끄기</button><button class="btn xs ghost" id="folAuto">노트 잇기대로</button><button class="btn xs pri" id="folNow">지금 맞추기</button></div><div class="pf-note">따라가면 GM 화면이 들어올 때 · 2분마다 주 방의 DB(레디메이드 · 특성 · 포텐셜 · 소지품 · 기술 · 상태 수정)와 방 규칙(배틀 · 확률 · 유대 · 스탠딩 자르기) · BGM 목록(더한 곡 · 지운 것 · 곡 손질 · 방 효과음)을 그대로 받는다. 이 방에서 DB 나 곡 목록을 고쳐도 주 방 것으로 돌아가니 고칠 땐 주 방에서. 배틀 · 채팅 · 자리 · 시트 · 무대는 각 방 따로.</div>`)}
  ${card('🪑', '자리', `<div class="row"><button class="btn sm" id="seatMgr">자리 관리</button></div>`)}
  ${card('🔐', '입장', `${sw('acctOnly', !!(r.settings || {}).accountOnly, '계정 전용 방', '켜면 로그인해야 들어오고, 관리자가 PL 권한을 준 계정만 자리에 앉는다. 예전 방 링크 · GM 링크 · 기기에 기억된 자리는 안 먹힌다 (관리자는 언제나 GM)')}<div class="pf-note">GM · PL 권한은 로비의 「계정 관리」(관리자)에서 준다. 끈 방에서는 로그인한 누구나 들어와 자리에 앉을 수 있고, 앉으면 그 자리가 계정에 붙는다 (PL 권한이 저절로 생긴다).</div>`)}</div>`
      : '';
    const myUid = (ACCT.get() || {}).uid || '';
    const foldCard = myUid
      ? `<div class="pf">${card('🗂', '내 로비', sw('foldRoom', FOLD.has(myUid, r.id), '이 방을 내 로비에서 접어 두기', '로비의 「접어 둔 방」으로 내려간다. 방은 그대로이고 남에게도 그대로 보인다 — 이 기기의 내 계정에만 기억한다'))}</div>`
      : '';
    const m = openModal(`<div class="mhead"><h2>설정</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="pf-tabs"><button data-stab="me" class="${SET_TAB === 'me' ? 'on' : ''}"><span>내 설정</span></button>${isGm ? `<button data-stab="room" class="${SET_TAB === 'room' ? 'on' : ''}"><span>방 설정</span></button>${window.OM_BBS_UI && window.OM_BBS_UI.dcMount ? `<button data-stab="dc" class="${SET_TAB === 'dc' ? 'on' : ''}"><span>디스코드</span></button>` : ''}` : `<button class="ghost" id="seatMgr2"><span>자리 옮기기</span></button>`}</div>
  <div id="setBody" class="pf-host">${SET_TAB === 'room' && isGm ? room : SET_TAB === 'dc' && isGm ? '' : (window.OM_PREFS ? window.OM_PREFS.html() : '') + foldCard}</div>`);
    m.classList.add('setmodal');
    m.querySelectorAll('[data-stab]').forEach(
      b =>
        (b.onclick = () => {
          SET_TAB = b.dataset.stab;
          openRoomSettings();
        })
    );
    const s2 = $('#seatMgr2', m);
    if (s2)
      s2.onclick = () => {
        closeModal();
        openSeatPicker();
      };
    if (SET_TAB === 'me' || !isGm) {
      const host = $('#setBody', m);
      if (window.OM_PREFS) window.OM_PREFS.bind(host);
      const fold = $('#foldRoom', m);
      if (fold) fold.onchange = () => FOLD.set(myUid, r.id, fold.checked);
      return;
    }
    /* 11-02 망령 「디스코드 설정은 설정 → 방 설정 옆에」: 학교 게시판 · 시트 「한 장 요약 → 디코로」가 가는 곳 (js/bbs_ui.js dcMount) */
    if (SET_TAB === 'dc') {
      const host = $('#setBody', m);
      if (!window.OM_BBS_UI) {
        host.innerHTML = '<div class="small dim">불러오는 중…</div>';
        ensure('bbs')
          .then(() => {
            if (host.isConnected && window.OM_BBS_UI.dcMount) window.OM_BBS_UI.dcMount(host);
          })
          .catch(() => {});
        return;
      }
      if (window.OM_BBS_UI.dcMount) window.OM_BBS_UI.dcMount(host);
      return;
    }
    const pb = $('#plBattle', m),
      so = $('#seatOwn', m);
    /* ①·② 는 둘 중 하나만 — 하나가 켜져 있으면 다른 칸은 막아 둔다 */
    const lockPair = () => {
      if (!pb || !so) return;
      pb.disabled = so.checked;
      so.disabled = pb.checked;
      for (const x of [pb, so]) {
        const l = x.closest('.pf-sw');
        if (l) {
          l.classList.toggle('off', x.disabled);
          l.title = x.disabled ? '다른 쪽을 끄면 고를 수 있다' : '';
        }
      }
    };
    lockPair();
    if (pb)
      pb.onchange = async () => {
        lockPair();
        await set(['rp', 'plBattle'], pb.checked);
        if (pb.checked && rp.seatOwn) await set(['rp', 'seatOwn'], false);
        sysLog(pb.checked ? '방 설정: 플레이어도 배틀을 진행한다 (모의전)' : '방 설정: 배틀 진행은 GM 만');
        toast(pb.checked ? '플레이어도 배틀 진행' : '배틀 진행은 GM 만');
      };
    if (so)
      so.onchange = async () => {
        lockPair();
        await set(['rp', 'seatOwn'], so.checked);
        if (so.checked) await set(['rp', 'plBattle'], false);
        sysLog(so.checked ? '방 설정: 플레이어는 자기 것만 (턴 진행·필드는 GM)' : '방 설정: 「자기 것만」을 껐다');
        toast(so.checked ? '플레이어는 자기 것만' : '「자기 것만」 끔');
      };
    const ps = $('#pctSave', m);
    if (ps)
      ps.onclick = async () => {
        const o = {};
        let bad = '';
        m.querySelectorAll('[data-pct]').forEach(x => {
          const v = x.value.trim();
          if (v === '') return;
          const n = +v;
          if (!isFinite(n) || n < 0 || n > 100) {
            bad = x.dataset.pct;
            return;
          }
          o[x.dataset.pct] = Math.round(n);
        });
        if (bad) return toast(`「${bad}」 은 0~100 사이 숫자로 적어 줘`);
        const has = Object.keys(o).length;
        if (!(await set(['rp', 'pct'], has ? o : null))) return;
        sysLog('방 설정: 확률 — ' + PCT_LABELS.map(l => `${l} ${o[l] != null ? o[l] : pctBase(l)}%`).join(' · '));
        toast('확률을 저장했다');
      };
    const pr = $('#pctReset', m);
    if (pr)
      pr.onclick = async () => {
        if (!(await set(['rp', 'pct'], null))) return;
        m.querySelectorAll('[data-pct]').forEach(x => (x.value = ''));
        sysLog('방 설정: 확률을 기본값으로 — ' + PCT_LABELS.map(l => `${l} ${pctBase(l)}%`).join(' · '));
        toast('기본값으로 돌렸다');
      };
    const bm = $('#bondMode', m);
    if (bm)
      bm.onchange = async () => {
        await set(['rp', 'bondMode'], bm.value || null);
        sysLog(
          bm.value === 'all'
            ? '방 설정: 모든 빈사에 GM 에게 묻는다 — 쓰러짐 · 유대로 버팀 · 행동 뒤로 미룸 (PVP 아닐 때)'
            : bm.value
              ? '방 설정: 유대 발동은 GM 이 정한다 (PVP 아닐 때)'
              : '방 설정: 유대 발동은 확률대로 굴린다'
        );
        toast('유대 발동 설정을 바꿨다');
      }; /* 11-04 20:40 망령 */
    const nl = $('#noLead', m);
    if (nl)
      nl.onchange = async () => {
        await set(['rp', 'noLead'], nl.checked ? true : null);
        sysLog(nl.checked ? '방 설정: 이 방은 통솔점 · 기술 소켓을 쓰지 않는다' : '방 설정: 통솔점 · 기술 소켓을 다시 쓴다');
        toast(nl.checked ? '통솔점 · 기술 소켓 없는 방' : '통솔점 · 기술 소켓 다시 씀');
      }; /* 11-25 망령 「몽환 세계에 연동된 웹툴 방에서도 통솔점 검사를 끈다」 */
    const sr = $('#slotRule', m);
    if (sr)
      sr.onchange = async () => {
        await set(['rp', 'slotFree'], sr.checked ? null : true);
        sysLog(
          sr.checked
            ? '방 설정: 트레이너마다 필드 1칸 규칙을 켰다 (태그 · 3+3)'
            : '방 설정: 트레이너마다 필드 1칸 규칙을 껐다 — 누구든 빈 칸에 낼 수 있다'
        );
        toast(sr.checked ? '필드 1칸 규칙 켬' : '필드 1칸 규칙 끔');
      }; /* 11-24 망령 */
    bindSysSwitches(m);
    const gh = $('#gmHands', m);
    if (gh)
      gh.onchange = async () => {
        await set(['rp', 'gmHands'], gh.checked ? false : null);
        sysLog(gh.checked ? '방 설정: GM 도 플레이어의 지시·상태를 건드리지 않는다' : '방 설정: 「GM 불간섭」을 껐다');
        toast(gh.checked ? 'GM 불간섭 켬' : 'GM 불간섭 끔');
      };
    const dn = $('#dexNmSave', m);
    if (dn)
      dn.onclick = async () => {
        const v = String($('#dexNm', m).value || '')
          .replace(/[『』「」]/g, '')
          .trim()
          .slice(0, 20);
        await set(['rp', 'dexName'], v || null);
        sysLog(v ? `방 설정: 해석 기능 이름 → 『${v}』` : '방 설정: 해석 기능 이름을 「포켓몬 도감」으로 되돌렸다');
        toast(v ? `『${v}』로 바꿨다` : '「포켓몬 도감」으로 되돌렸다');
        renderRoom();
      }; /* 11-30 망령 */
    const gre = $('#gmReadyEdit', m);
    if (gre)
      gre.onchange = async () => {
        await set(['rp', 'gmReadyEdit'], gre.checked ? true : null);
        sysLog(gre.checked ? '방 설정: GM 은 준비 완료한 지시도 고칠 수 있다' : '방 설정: 「GM 지시 보충」을 껐다');
        toast(gre.checked ? 'GM 지시 보충 켬' : 'GM 지시 보충 끔');
      }; /* 11-30 망령 */
    const ao = $('#acctOnly', m);
    if (ao)
      ao.onchange = async () => {
        if (
          ao.checked &&
          !String(ST.secret).startsWith('u:') &&
          !confirm(
            '지금 GM 링크(예전 방식)로 들어와 있다. 켜면 이 링크로는 GM 이 안 된다 — 관리자 계정이나 이 방 GM 권한이 있는 계정으로 다시 들어와야 한다. 켤까?'
          )
        ) {
          ao.checked = false;
          return;
        }
        const s = Object.assign({}, r.settings || {}, { accountOnly: ao.checked });
        try {
          await DBS().roomUpdate(ST.room, ST.secret, null, s);
          r.settings = s;
          sysLog(ao.checked ? '방 설정: 계정 전용 방 (로그인한 계정만)' : '방 설정: 「계정 전용」을 껐다');
          toast(ao.checked ? '계정 전용 방' : '예전 링크도 다시 된다');
        } catch (e) {
          ao.checked = !ao.checked;
          toast(e.message);
        }
      };
    /* 11-13 21:39 망령 「씬 오픈 · 씬 종료는 PL 도 · 방 설정 아래에 씬마다 기본 씬 몇 분 줄지」 (js/ctimer_ui.js) */
    {
      const CT = window.OM_CTIMER;
      const ctSet = async (k, v, msg) => {
        const T = Object.assign({ base: 30, bank: {} }, (ST.state.rp || {}).ctimer || {});
        T[k] = v;
        T.at = Date.now();
        if (await set(['rp', 'ctimer'], T)) {
          sysLog('방 설정: ' + msg);
          toast(msg);
        }
      };
      const bs = $('#ctBaseSave', m);
      if (bs)
        bs.onclick = () => {
          const v = Math.max(1, Math.min(600, Math.round(+$('#ctBaseR', m).value || 30)));
          ctSet('base', v, `기본 씬 시간 ${v}분`);
        };
      const fl = $('#ctFillR', m);
      if (fl)
        fl.onclick = async () => {
          const v = Math.max(1, Math.min(600, Math.round(+$('#ctBaseR', m).value || 30)));
          const cur = (ST.state.rp || {}).ctimer || {};
          if (cur.run && !confirm('지금 흐르는 씬이 있다. 모두 새로 채우고 멈출까?')) return;
          if (CT && CT.fill) {
            await CT.fill(v);
            toast(`모두 ${v}분으로 채웠다`);
          }
        };
      const on = $('#ctOn', m);
      if (on)
        on.onchange = async () => {
          if (CT && CT.setOn) await CT.setOn(on.checked);
        };
      const fr = $('#ctFresh', m);
      if (fr) fr.onchange = () => ctSet('fresh', fr.checked || null, fr.checked ? '씬마다 기본 시간으로 새로' : '남은 시간을 다음 씬에 이어 쓴다');
      const pl = $('#ctPl', m);
      if (pl) pl.onchange = () => ctSet('pl', pl.checked ? null : false, pl.checked ? '플레이어도 씬 오픈 · 씬 종료' : '씬 오픈 · 종료는 GM 만');
      const op = $('#ctOpenR', m);
      if (op)
        op.onclick = () => {
          closeModal();
          if (CT && CT.open) CT.open();
        };
    }
    const rs = $('#rnSave', m);
    if (rs)
      rs.onclick = async () => {
        try {
          await DBS().roomUpdate(ST.room, ST.secret, $('#rn', m).value.trim(), null);
          ST.roomRow.name = $('#rn', m).value.trim();
          remember(ST.room, ST.roomRow.name, ST.secret);
          closeModal();
          renderRoom();
        } catch (e) {
          toast(e.message);
        }
      };
    {
      const cs = $('#stCropSave', m),
        cm = $('#stCrop', m);
      const save = async () => {
        const mode = cm.value,
          w = Math.max(30, Math.min(80, Math.round(+$('#stWaist', m).value || 52)));
        if (!(await set(['rp', 'standCrop'], mode || w !== 52 ? { mode, waist: w } : null))) return;
        sysLog(`방 설정: 무대 스탠딩 — ${mode === 'bust' ? '상반신 (허리 ' + w + '%)' : '전신'}`);
        toast(mode === 'bust' ? '스탠딩을 상반신으로' : '스탠딩을 전신으로');
      };
      if (cs) cs.onclick = save;
      if (cm) cm.onchange = save;
    }
    /* 11-07 망령 「캠퍼스 2 는 늘 캠퍼스 1 이랑 같은 상태로」: 방 따라가기 (db_ui followOf · syncFrom) */
    {
      const D = window.OM_DB_UI,
        box = $('#folBox', m);
      const show = async () => {
        if (!box || !D || !D.followOf) return;
        const f = (ST.state.rp || {}).follow;
        const par = await D.followOf();
        let nm = par || '';
        if (par) {
          try {
            const r = await DBS().getRoom(par);
            nm = (r && r.name) || par;
          } catch (e) {}
        }
        box.innerHTML = par
          ? `이 방은 「<b>${esc(nm)}</b>」(${esc(par)})를 따라간다 — ${typeof f === 'string' ? '직접 정함' : '세션 노트 잇기(여러 방)에서 자동'}`
          : f === ''
            ? '따라가지 않음 (끔)'
            : '따라가지 않음 — 이 방이 주 방이거나 이어진 방이 없다';
      };
      show();
      const put = async v => {
        await set(['rp', 'follow'], v);
        show();
        if (v === false && D && D.bbsShare) D.bbsShare('');
        sysLog(
          v === null
            ? '방 설정: DB · 설정 따라가기 — 세션 노트 잇기대로'
            : v
              ? `방 설정: DB · 설정은 방 ${v} 를 따라간다`
              : '방 설정: DB · 설정 따라가기를 껐다'
        );
      };
      const fs = $('#folSet', m),
        fo = $('#folOff', m),
        fa = $('#folAuto', m),
        fn = $('#folNow', m),
        fr = $('#folRoom', m);
      if (fs)
        fs.onclick = async () => {
          const v = fr.value
            .trim()
            .replace(/^.*[#&]r=/, '')
            .replace(/[&#].*$/, '');
          if (!/^[a-z0-9]{6,20}$/i.test(v) || v === ST.room) return toast('주 방 id 를 적어 줘 (방 주소 #r= 뒤)');
          try {
            const r = await DBS().getRoom(v);
            if (!r) return toast('그런 방이 없다');
          } catch (e) {
            return toast('방을 못 읽었다');
          }
          await put(v);
        };
      if (fo) fo.onclick = () => put('');
      if (fa) fa.onclick = () => put(null);
      if (fn)
        fn.onclick = async () => {
          const par = D && D.followOf ? await D.followOf() : null;
          if (!par) return toast('따라가는 방이 없다');
          fn.disabled = true;
          try {
            await D.syncFrom(par);
            toast('주 방과 맞췄다');
          } finally {
            fn.disabled = false;
            show();
          }
        };
    }
    $('#seatMgr', m).onclick = () => {
      closeModal();
      openSeatPicker();
    };
    {
      const cl = $('#copyLink2', m);
      if (cl) cl.onclick = () => copy(roomLink(ST.room), '플레이어 링크를 복사했다');
      const cg = $('#copyGm2', m);
      if (cg) cg.onclick = () => copy(gmLink(ST.room, ST.secret), 'GM 링크를 복사했다 (아무에게도 주지 말 것)');
    }
  }

  /* ── 조각 11_modal_start.js — 모달 · 시작 ── */
  /* ---------- 모달 ---------- */
  function openModal(html) {
    closeModal();
    const bg = document.createElement('div');
    bg.className = 'modalbg';
    bg.innerHTML = `<div class="modal">${html}</div>`;
    document.body.appendChild(bg);
    bg.addEventListener('click', e => {
      if (e.target === bg) closeModal();
    });
    bg.querySelectorAll('[data-x]').forEach(b => (b.onclick = closeModal));
    return bg.firstElementChild;
  }
  function closeModal() {
    document.querySelectorAll('.modalbg').forEach(x => x.remove());
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });

  /* 이름으로 기본 초상 찾기: 그림이 따로 없으면 같은 이름의 로스터 트레이너 → 포켓몬 → 관계도 노드의 그림을 쓴다 */
  /* 11-30 망령 「포켓몬 도감/데이터 애널라이저처럼 해석 기능의 이름을 바꿀 수 있게」: 방마다 rp.dexName — 단추 · 창 · 로그에 쓰는 이름만 바꾼다 (판정 · 포텐셜 글은 그대로)
    「트레이너가 개별로도 바꿀 수 있게」: tid 를 주면 그 트레이너(roster)의 dexName 이 먼저 */
  function dexName(short, tid) {
    const t = tid ? ((ST.state.roster || {}).trainers || {})[tid] : null;
    const n = String((t && t.dexName) || (ST.state.rp || {}).dexName || '').trim();
    return n || (short ? '도감' : '포켓몬 도감');
  }
  function portraitOf(name, img) {
    if (img) return img;
    if (!name) return '';
    const ro = ST.state.roster || {};
    const t = Object.values(ro.trainers || {}).find(x => x.name === name);
    if (t && t.image) return t.image;
    const m = Object.values(ro.mons || {}).find(x => x.name === name && x.image);
    if (m) return m.image;
    const n = Object.values((ST.state.graph || {}).nodes || {}).find(x => x.name === name && x.img);
    if (n) return n.img;
    /* 11-29 엑스트라(rp.extras · rp_ui openExtras): 이름 붙여 쓰는 실루엣 인물 */
    const ex = Object.values((ST.state.rp || {}).extras || {}).find(x => x.name === name);
    return ex ? ex.img || `img/extra/${ex.type}.webp` : '';
  }
  window.OM_APP = {
    askOk,
    resync,
    dexName,
    renderRoom,
    chatSty,
    logSecs,
    logHides,
    renderLog,
    relog,
    openClearLog,
    itemBanWhy,
    itemOk,
    flush,
    setNow,
    openAddMon,
    bindDrag,
    undoLast,
    redoLast,
    openUndoList,
    ensure,
    loadScript,
    seatCanLoad,
    raidInit,
    twoAble,
    twoPids,
    twoApply,
    twoPickOf,
    pickSlot,
    setPicks,
    twoLabel,
    cycleTwo,
    teamOf,
    teamPicks,
    mainOut,
    mainOutText,
    sitsOut,
    setTeam,
    setOrderKind,
    TWO_TITLE,
    acctKey,
    ACCT,
    presList,
    gmLead,
    logEditsIn,
    dupItems,
    dupItemText,
    logFill,
    pollWhispers,
    bchOpen,
    selfLog,
    splitLog,
    contactOf,
    fontCss,
    UI,
    UI_DEF,
    UI_FONTS,
    UI_HEADS,
    applyUi,
    setAlarm,
    openRoomSettings,
    ST,
    set,
    setMany,
    setDiff,
    diffOps,
    sysLog,
    openModal,
    closeModal,
    toast,
    typeChip,
    renderScene,
    cleanupTrainer,
    openMon,
    openLoadParty,
    openTeamPor,
    canTeamPor,
    bindSide,
    perMatchMax,
    uniqHome,
    carryOps,
    matchOf,
    matchOps,
    coBackOps,
    emptyBattleOps,
    wildUsesHTML,
    loadFromRoster,
    encounter,
    loadMaker,
    loadMakerParty,
    unloadTrainer,
    openHatch,
    esc,
    portraitOf,
    alarm,
    isMineLog,
    flashTitle,
    isTwin: () => PRES.twin,
    online: s => !!s && Object.values(PRES.who).some(v => v.role === 'seat' && v.seat === s && presAlive(v, Date.now())),
    get view() {
      return VIEW;
    },
    goView: v => {
      VIEW = v || scene();
      renderScene();
    },
    set view(v) {
      VIEW = v;
    }
  };
  route();
})();

/* 11-11 망령 「채팅 칠 때 자동완성 이상한 것들 뜨는 거 안 뜨게」: 브라우저 입력 기록 자동완성 — 글 입력칸은 모두 끈다 (로그인처럼 autocomplete 를 따로 적어 둔 칸은 그대로) */
(() => {
  const off = t => {
    if (t && t.tagName === 'INPUT' && /^(text|search|)$/i.test(t.getAttribute('type') || '') && !t.hasAttribute('autocomplete'))
      t.setAttribute('autocomplete', 'off');
  };
  document.addEventListener('focusin', e => off(e.target), true);
  document.addEventListener('pointerdown', e => off(e.target), true);
})();
