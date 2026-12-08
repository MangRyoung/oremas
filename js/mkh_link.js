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
  function render(el) {
    if (window.MKH && window.MKH.room) return window.MKH.room.mount(el);
    el.innerHTML = '<div class="lobby muted">아컴호러 탁자를 불러오는 중…</div>';
    if (!loading) {
      loading = loadEmbed().then(
        () => A().renderScene(),
        error => {
          loading = null;
          A().toast('아컴호러 탁자를 불러오지 못했어요: ' + error.message);
        }
      );
    }
  }
  /* 채팅 줄 카드(data.mkh): 그리는 것도 망캄호러 쪽(room/log.js). 탁자 조각을 아직 안 받았으면 null — 웹툴이 보통 글 줄로 보인다 */
  function logCard(d) {
    return window.MKH && window.MKH.roomlog ? window.MKH.roomlog.card(d) : null;
  }
  /* 배틀 대사창(rp_ui battleSay)이 스탠딩 · 대사를 띄울 자리(탁자의 지도 판). 탁자가 아직 없으면 null */
  function sayBox() {
    return window.MKH && window.MKH.room && window.MKH.room.sayBox ? window.MKH.room.sayBox() : null;
  }
  return { render, logCard, sayBox };
})();
