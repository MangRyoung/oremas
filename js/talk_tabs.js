/* ---------- 채팅창 톡 탭 (2026-12-21 망령) ----------
   「채팅창 세션/잡담 탭 외에도 휴대폰 톡 기능이나 파티 방 채팅 같은 거 추가해서 열었다 닫을 수 있게」
   · 채팅창 탭 줄(#ctabs)의 「＋」로 휴대폰 문자 방(파티 방 · 1:1 · 단톡방 · GM 이 만든 방)을 탭으로 연다. 탭의 ✕ 로 닫는다(대화는 휴대폰에 그대로 남는다)
   · 방 목록 · 말풍선 · 안 읽은 수 · 보내기는 휴대폰 문자(js/phone_ui.js 의 talk)를 그대로 쓴다 — 여기서 한 말도 세션 로그 · 무대에 안 남는다
   · 열어 둔 탭은 이 브라우저에 방마다 기억한다(localStorage om_talk_tabs). 지금 보는 탭은 방을 옮기면 세션 탭으로 돌아간다
   · app.js 가 부르는 곳: setChan(탭 줄 다시 그리기 · 톡 탭에서 나가기) · renderLog(톡 탭이면 여기서 그린다) · sendChat(톡 탭이면 문자로 보낸다) */
'use strict';
window.OM_TALK = (() => {
  const A = () => window.OM_APP;
  const phoneTalk = () => (window.OM_PHONE_UI || {}).talk || null;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const TABS_KEY = 'om_talk_tabs';
  const TABS_MAX = 6;
  const KIND_ICON = { party: '👥', dm: '📱', group: '💬', gm: '💬' };
  const KIND_NAME = { party: '파티 방', dm: '1:1', group: '단톡방', gm: 'GM 이 만든 방' };
  const TALK = { room: '', cur: '', loading: false };
  const iconOf = room => KIND_ICON[room.kind] || '💬';

  function savedTabs() {
    try {
      return JSON.parse(localStorage.getItem(TABS_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }
  function openIds() {
    const list = savedTabs()[A().ST.room];
    if (!Array.isArray(list)) return [];
    const talk = phoneTalk();
    return talk ? [...new Set(list.map(talk.roomKey))] : list;
  }
  function saveIds(ids) {
    const all = savedTabs();
    all[A().ST.room] = ids.slice(-TABS_MAX);
    try {
      localStorage.setItem(TABS_KEY, JSON.stringify(all));
    } catch (e) {}
  }
  /* 지금 보는 톡 탭(방 id) — 웹툴 방을 옮겼으면 비운다 */
  function cur() {
    if (TALK.room !== A().ST.room) {
      TALK.room = A().ST.room;
      TALK.cur = '';
    }
    return TALK.cur;
  }
  /* 열어 둔 탭 중 지금 이 휴대폰 주인에게 보이는 방만 (나간 단톡방 · 바뀐 파티 방은 빠진다) */
  function openRooms() {
    const talk = phoneTalk();
    if (!talk) return [];
    const byId = new Map(talk.rooms().map(room => [room.id, room]));
    return openIds()
      .map(id => byId.get(id))
      .filter(Boolean);
  }
  function loadPhone() {
    if (phoneTalk() || TALK.loading) return;
    TALK.loading = true;
    A()
      .ensure('phone')
      .then(() => {
        TALK.loading = false;
        mount();
        if (cur()) A().renderLog('force');
      })
      .catch(() => {
        TALK.loading = false;
      });
  }
  function tabHtml(room, now) {
    const cls = ['tktab', room.id === now ? 'on' : '', room.unread && room.id !== now ? 'new' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" data-talk="${esc(room.id)}" title="${esc(room.name)} · 휴대폰 문자 (${KIND_NAME[room.kind] || '문자 방'})"><span class="tkn">${iconOf(room)} ${esc(room.name)}</span><i class="cdot"></i><span class="tkx" data-talkx="${esc(room.id)}" title="탭 닫기 — 대화는 휴대폰에 남는다">✕</span></button>`;
  }
  /* 톡 탭이 켜져 있을 때의 채팅창 모양: 세션 · 잡담 탭 불 끄기 · 입력칸 안내 · 잡담 표시 걷기 */
  function applyCur(tabs, now) {
    const side = $('#side');
    if (side) side.classList.toggle('talk', !!now);
    if (!now) return;
    tabs.querySelectorAll('[data-ch]').forEach(b => b.classList.remove('on'));
    if (side) side.classList.remove('ooc');
    paintWho();
  }
  /* 입력칸 안내: 지금 누구 이름으로 문자가 나가는지 — GM 이 화자 단추를 바꾸면 app.js 가 다시 부른다 */
  function paintWho() {
    const talk = phoneTalk();
    const inp = $('#chatIn');
    if (cur() && inp && A().ST.role) inp.placeholder = `${talk ? talk.who() + ' 이름으로 ' : ''}문자 · 세션 로그에 남지 않는다`;
  }
  /* 탭 줄(#ctabs) 뒤쪽에 톡 탭과 「＋」를 그린다. 바뀐 것이 없으면 그대로 둔다 */
  function mount() {
    const tabs = $('#ctabs');
    if (!tabs || !A()) return;
    const now = cur();
    if (!phoneTalk() && (openIds().length || now)) loadPhone();
    const rooms = openRooms();
    const sig = rooms.map(room => [room.id, room.name, room.unread ? 1 : 0].join(':')).join('|') + '#' + now;
    if (tabs._talkSig !== sig || !tabs.querySelector('[data-talkadd]')) {
      tabs._talkSig = sig;
      tabs.querySelectorAll('[data-talk],[data-talkadd]').forEach(b => b.remove());
      tabs.insertAdjacentHTML(
        'beforeend',
        rooms.map(room => tabHtml(room, now)).join('') +
          '<button type="button" class="tkadd" data-talkadd title="휴대폰 톡 · 파티 방 채팅을 탭으로 열기">＋</button>'
      );
      tabs.classList.toggle('tk', rooms.length > 0);
      tabs.querySelectorAll('[data-talk]').forEach(
        b =>
          (b.onclick = e => {
            if (e.target.closest('[data-talkx]')) return closeTab(b.dataset.talk);
            show(b.dataset.talk);
          })
      );
      tabs.querySelector('[data-talkadd]').onclick = pick;
    }
    applyCur(tabs, now);
  }
  function show(id) {
    TALK.room = A().ST.room;
    TALK.cur = id;
    mount();
    A().renderLog('force');
    const inp = $('#chatIn');
    if (inp) inp.focus();
  }
  /* 세션 · 잡담 탭으로 돌아갈 때 app.js setChan 이 부른다 */
  function leave() {
    TALK.cur = '';
  }
  function backToChat() {
    let ch = 's';
    try {
      ch = localStorage.getItem('om_chan') === 'o' ? 'o' : 's';
    } catch (e) {}
    const b = $(`#ctabs [data-ch="${ch}"]`);
    if (b) b.click();
  }
  function openTab(id) {
    const ids = openIds().filter(x => x !== id);
    ids.push(id);
    saveIds(ids);
    show(id);
  }
  function closeTab(id) {
    saveIds(openIds().filter(x => x !== id));
    if (cur() === id) return backToChat();
    mount();
  }
  /* 「＋」: 휴대폰 문자 방 가운데 탭으로 열 것을 고른다 */
  async function pick() {
    if (!A().ST.role) return A().toast('자리에 앉아야 톡을 열 수 있다');
    try {
      await A().ensure('phone');
    } catch (e) {
      return A().toast('휴대폰을 불러오지 못했다');
    }
    const talk = phoneTalk();
    const opened = new Set(openIds());
    const rooms = talk.rooms();
    const rows = rooms
      .map(
        room =>
          `<div class="ph-item" data-talkpick="${esc(room.id)}"><i class="ph-av ph-room">${iconOf(room)}</i><div class="ph-it"><b>${esc(room.name)}${room.unread ? ` <em class="ph-badge inline">${room.unread}</em>` : ''}</b><small>${esc(KIND_NAME[room.kind] || '문자 방')}${room.last ? ' · ' + esc(room.last) : ''}</small></div>${opened.has(room.id) ? '<span class="ph-tag">열려 있음</span>' : ''}</div>`
      )
      .join('');
    const none = '<div class="ph-empty">아직 문자 방이 없다.<br>휴대폰 「문자」에서 1:1 · 단톡방을 만들거나 파티를 맺으면 여기에 나온다.</div>';
    const md = A().openModal(
      `<div class="mhead"><h2>톡 탭 열기</h2><span class="small dim">${esc(talk.who())}의 휴대폰</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="ph-list tkpick">${rows || none}</div><div class="row" style="gap:8px;padding:0 10px 10px"><span class="small dim">고른 방이 채팅창 탭으로 열린다 · 탭의 ✕ 로 닫는다 (대화는 휴대폰에 남는다)</span><span class="sp"></span><button class="btn sm" data-talksms>📱 휴대폰 문자 열기</button></div>`
    );
    md.querySelectorAll('[data-talkpick]').forEach(
      row =>
        (row.onclick = () => {
          A().closeModal();
          openTab(row.dataset.talkpick);
        })
    );
    md.querySelector('[data-talksms]').onclick = () => {
      A().closeModal();
      window.OM_PHONE_UI.open('sms');
    };
  }
  /* 톡 탭이 켜져 있으면 채팅 로그 칸(#log)에 그 방의 문자를 그린다 — 그렸으면 true (app.js renderLog 가 제 일을 건너뛴다) */
  function draw(el, scroll) {
    const id = cur();
    if (!id) return false;
    const talk = phoneTalk();
    if (!talk) {
      loadPhone();
      el._lm = null;
      el.innerHTML = '<div class="msg sys"><div class="bub">휴대폰을 불러오는 중…</div></div>';
      return true;
    }
    const room = talk.rooms().find(x => x.id === id);
    if (!room) {
      TALK.cur = '';
      mount();
      return false;
    }
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    const top0 = el.scrollTop;
    const fresh = el._talkId !== id;
    el._lm = null;
    el._talkId = id;
    el.innerHTML = `<div class="tkhead"><b>${iconOf(room)} ${esc(room.name)}</b><small>휴대폰 문자 · 세션 로그 · 무대에 안 남는다</small><span class="sp"></span><button type="button" class="btn xs ghost" data-talkphone title="이 방을 휴대폰에서 연다 — 그림 보내기 · 연락처 카드 · 초대는 휴대폰에서">📱 휴대폰으로</button></div><div class="ph-sms tklog">${talk.html(id) || '<div class="ph-empty">첫 메시지를 보내 봐</div>'}</div>${room.can ? '' : '<div class="msg sys"><div class="bub">자리에 앉아야 보낼 수 있다 — 지금은 읽기만 된다</div></div>'}`;
    el.querySelectorAll('[data-talkphone],[data-ph]').forEach(b => (b.onclick = () => talk.openRoom(id)));
    el.scrollTop = scroll === 'force' || fresh || near ? el.scrollHeight : top0;
    if (el.offsetParent !== null && !document.hidden) talk.markSeen(id);
    mount();
    return true;
  }
  /* 톡 탭에서 누른 「보내기」 — 'sent'(보냄) · 'blocked'(막음 — 친 글은 입력칸에 남긴다) · ''(톡 탭이 아님 — app.js sendChat 이 제 일을 한다) */
  function send(text) {
    const id = cur();
    const talk = phoneTalk();
    if (!id || !talk) return '';
    const room = talk.rooms().find(x => x.id === id);
    if (!room) return '';
    if (!A().ST.role || !room.can) {
      A().toast('자리에 앉아야 보낼 수 있다');
      return 'blocked';
    }
    talk.send(id, text);
    return 'sent';
  }
  /* 새 문자가 왔을 때 휴대폰(onSms)이 부른다: 그 방 탭을 보고 있으면 다시 그리고 true (휴대폰 알림 카드는 띄우지 않는다) */
  function onRow(roomId) {
    const el = $('#log');
    const showing = !!el && cur() === roomId && el.offsetParent !== null && !document.hidden;
    if (cur()) A().renderLog();
    else mount();
    return showing;
  }
  return { mount, show, leave, cur, draw, send, onRow, paintWho };
})();
