/* 11-05 망령 「폰에서 타입이 Bug 처럼 영어로」: 폰에서 데이터 파일 하나(const.js 등)가 받다 끊기면 번역 · 색이 통째로 빠진다 — 빠진 것만 그 자리에서 한 번 더 받는다.
   data/ 파일들 바로 뒤, 다른 js 앞에서 불러야 한다(document.write 라 이어지는 파일보다 먼저 받아진다). */
(function () {
  const FILES = ['const', 'types', 'moves', 'traits', 'items', 'maker'];
  const got = window.OM_DB || {};
  FILES.filter(k => !got[k]).forEach(k => {
    console.warn('데이터 다시 받기', k);
    document.write(`<script src="data/${k}.js?retry=${Date.now()}"></` + 'script>');
  });
})();
