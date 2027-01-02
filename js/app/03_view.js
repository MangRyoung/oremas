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

