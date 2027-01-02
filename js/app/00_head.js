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

