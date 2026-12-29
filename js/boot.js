/* 12-29 망령 「제작물들 보안조치를 전체적으로 검토하자고」: index.html 에 줄 안 스크립트를 두지 않으려고(CSP) 밖으로 뺀 첫 준비. */
(function () {
  /* 늦게 부르는 모듈 표 — 주소와 판 번호는 index.html 의 #omLazy 에 적는다 */
  window.OM_LAZY = JSON.parse(document.getElementById('omLazy').textContent);
  /* 소지품 아이콘(제작기 js/itemicon.js)을 못 불러와도 그림만 빠지고 화면은 그대로. 불러오면 그 파일이 덮어쓴다 */
  window.MK_ITEMICON = { html: () => '', url: () => '' };
})();
