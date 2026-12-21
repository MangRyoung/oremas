/* ---------- 아컴호러 연결 줄 (12-09 망령 「시노비가미처럼 웹툴에 아캄호러 방 설정을 만들고 싶은 거야」 · 「저장소는 분리」) ----------
   방 설정 「아컴호러 방」(rp.sys = 'mkh')이면 배틀 탭 자리에 아컴호러 탁자가 뜬다 (늦게 부르는 모듈 OM_LAZY.mkh).
   탁자의 화면 · 규칙은 이 저장소에 없다 — 망캄호러 저장소(MangRyoung/mangkham-horror)의 room/embed.js 를 불러 그 칸에 붙인다.
   판 번호는 그쪽 version.json 을 읽어 따라가므로, 망캄호러만 고쳤을 때 여기는 올릴 것이 없다.
   탁자는 방 상태의 battle.mkh 에 담기고(자리에 앉은 PL 도 쓰는 자리), 조사자 시트는 이어 둔 세션 노트 캠페인에서 받는다 — 그쪽 room/host.js · room/store.js 머리글 참고. */
'use strict';
window.OM_MKH_UI = (() => {
  const A = () => window.OM_APP;
  const BASE = '/mangkham-horror/';
  let loading = null;
  async function loadEmbed() {
    const response = await fetch(BASE + 'version.json', { cache: 'no-store' });
    const { v } = await response.json();
    await A().loadScript(`${BASE}room/embed.js?v=${v}`);
  }
  /* 12-09 09:54 망령 「탁자에서 BGM 틀 방법이 없네」: 탁자 위에 웹툴의 BGM 위젯(곡 · 음량 · 고르기 — rp_ui bgmWidgetHtml)을 한 줄 둔다.
     탁자는 shadow root 안이라 웹툴 스타일이 안 닿으므로 위젯은 그 바깥(탁자 묶음 앞)에 놓는다. 곡이 바뀌었을 때만 다시 그린다 */
  function bgmBar(el) {
    const R = window.OM_RP_UI;
    if (!R || !R.bgmWidgetHtml) return;
    let bar = el.querySelector(':scope > .mkh-bgm');
    if (R.bgmSlot()) {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'mkh-bgm';
      el.prepend(bar);
    }
    const html = R.bgmWidgetHtml();
    if (bar._html !== html) {
      bar.innerHTML = html;
      bar._html = html;
      R.bindBgmWidget(bar);
    }
  }
  /* 12-13 망령 「GM 으로 진행할 때 화자 변경 좀 편했으면 좋겠고」: 탁자 위에 배틀 · 시노비 방과 같은 화자 줄(rp_ui bspkHtml — GM · 조사자 · 판 위의 적 · 고정 인물,
     누르면 그 화자로 말한다)을 둔다. GM 만(아무 화자로나 말할 수 있는 것은 GM 뿐). 탁자는 shadow root 라 BGM 줄처럼 그 바깥(탁자 묶음 앞)에 둔다 */
  /* 12-21 16:33 망령 「화자 스탠딩 창이 한 줄 밀리게 하는 것 같은데, 저기 BGM 칸 줄 넓직하니 저기로」: 접어 둔 화자 줄(단추 하나 + 「지금 화자」)은
     채팅창 머리의 BGM 칸(rp_ui psSync 의 #prpslot — 넓은 화면에서 bgmSlot 이 만든다) 앞쪽에 둔다 — 탁자 위에 한 줄을 차지하지 않는다.
     편 화자 줄(칩이 늘어선 줄)은 전처럼 탁자 위에. BGM 칸이 없으면(좁은 화면) 접은 것도 탁자 위에 */
  function speakerHost(el, html) {
    const slot = document.getElementById('prpslot');
    const folded = html.includes('class="bspk shut"');
    return folded && slot && slot.isConnected ? slot : el;
  }
  function speakerBar(el) {
    const R = window.OM_RP_UI;
    let bar = document.querySelector('.mkh-bspk');
    const html = R && R.bspkHtml && A().ST.role === 'gm' ? R.bspkHtml() : '';
    if (!html) {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'mkh-bspk';
    }
    const host = speakerHost(el, html);
    if (bar.parentNode !== host) host.prepend(bar);
    if (bar._html !== html) {
      bar.innerHTML = html;
      bar._html = html;
      R.bspkBind(bar);
    }
  }
  function render(el) {
    if (window.MKH && window.MKH.room) {
      window.MKH.room.mount(el);
      bgmBar(el);
      return speakerBar(el);
    }
    el.innerHTML = '<div class="lobby muted">아컴호러 탁자를 불러오는 중…</div>';
    if (!el._waiting) {
      el._waiting = true;
      ensure().then(
        () => A().renderScene(),
        error => A().toast('아컴호러 탁자를 불러오지 못했어요: ' + error.message)
      );
    }
  }
  /* 탁자 조각(room/embed.js)을 한 번만 받는다. 실패하면 다음에 다시 */
  function ensure() {
    if (!loading) {
      loading = loadEmbed().catch(error => {
        loading = null;
        throw error;
      });
    }
    return loading;
  }
  /* 채팅 줄 카드(data.mkh): 그리는 것도 망캄호러 쪽(room/log.js). 탁자 조각을 아직 안 받았으면 null — 웹툴이 보통 글 줄로 보이고,
     12-10 08:51 망령 「이런거 ui도 좀 꾸며봐」: 탁자 탭을 열지 않은 채팅에서도 조각을 받아 두고(warm), 준비되면 지난 줄까지 카드로 다시 그린다(app relog) */
  function logCard(d) {
    if (window.MKH && window.MKH.roomlog) return window.MKH.roomlog.card(d);
    warm();
    return null;
  }
  let warmed = false;
  function warm() {
    if (warmed) return;
    warmed = true;
    ensure().then(
      () => window.MKH.room.warm && window.MKH.room.warm(),
      () => (warmed = false)
    );
  }
  /* 배틀 대사창(rp_ui battleSay)이 스탠딩 · 대사를 띄울 자리(탁자의 지도 판). 탁자가 아직 없으면 null */
  function sayBox() {
    return window.MKH && window.MKH.room && window.MKH.room.sayBox ? window.MKH.room.sayBox() : null;
  }
  /* 대사창이 내려올 수 있는 아래 끝(화면 좌표) — 탁자가 화면 아래에 붙여 둔 손 줄 위쪽. 없으면 한계 없음 */
  function sayFloor() {
    return window.MKH && window.MKH.room && window.MKH.room.sayFloor ? window.MKH.room.sayFloor() : Infinity;
  }
  /* 판 위의 적(화자 줄 · 화자 고르기 창)과 그 적의 화자 모양(카드 그림 스탠딩) — 탁자 조각(room/embed.js foes · foeChar)이 아직 없으면 빈 것 */
  function foes() {
    return window.MKH && window.MKH.room && window.MKH.room.foes ? window.MKH.room.foes() : [];
  }
  function foeChar(name) {
    return window.MKH && window.MKH.room && window.MKH.room.foeChar ? window.MKH.room.foeChar(name) : null;
  }
  /* 12-14 망령 「아컴호러는 (포켓몬 기능 호환) 괜찮은지 살펴봐」: 시트 탭 = 조사자(renderSheets), RP 아래 띠의 내 캐릭터(meInfo) · 굴림 · 대화(rpAct) — 망캄호러 room/web.js.
     탁자 조각이 아직 없으면 받아 오게 하고(다 되면 웹툴이 다시 그린다) 그동안은 빈 것 */
  function renderSheets(el) {
    if (window.MKH && window.MKH.room && window.MKH.room.renderSheets) return window.MKH.room.renderSheets(el);
    el.innerHTML = '<div class="lobby muted">아컴호러 조사자를 불러오는 중…</div>';
    ensure().then(
      () => A().renderScene(),
      () => {}
    );
  }
  function meInfo(key) {
    if (window.MKH && window.MKH.room && window.MKH.room.meInfo) return window.MKH.room.meInfo(key);
    warm();
    return null;
  }
  function rpAct(kind) {
    ensure().then(
      () => window.MKH.room.rpAct(kind),
      () => {}
    );
  }
  return { render, logCard, sayBox, sayFloor, foes, foeChar, renderSheets, meInfo, rpAct };
})();
