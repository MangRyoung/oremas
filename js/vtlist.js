/* ---------- 화면 테마 목록 (웹툴 · 세션 노트가 같이 쓰는 한 벌) ----------
   01-02 망령 「P5 · 미사그 · 칼데아 · 화이트 · 동양풍 다섯만」: 목록 · 예전 테마를 새 테마로 읽는 표 · html 에 다는 표시를 여기서만 정한다.
   고른 테마는 이 브라우저(localStorage om_vt)에 남는다. 열쇠(mm · sg)는 예전 것을 그대로 써서 골라 둔 사람의 테마가 이어진다.
   겉모습은 tools/themes.js 가 만드는 css/themes.css (칼데아만 css/chaldea.css). */
'use strict';
window.OM_VTS = (() => {
  const KEY = 'om_vt';
  const BASE = 'p5';
  const LIST = [
    ['p5', 'P5'],
    ['mm', '미사그'],
    ['cd', '칼데아'],
    ['wh', '화이트'],
    ['sg', '동양풍']
  ];
  /* 없앤 테마를 골라 둔 사람 · 캠페인은 P5 로 읽는다 (P3 · P4 · 4판). cdn 은 11-04 의 칼데아 밤 */
  const MOVED = { p3: 'p5', p4: 'p5', d4: 'p5', cdn: 'cd' };
  /* 12-01 망령 「도화지랑 묵화 느낌」: 밝은 테마는 화면 밝기를 뒤집어 쓴다 (html[data-lt]) */
  const LIGHT = ['wh', 'sg'];
  const known = v => LIST.some(x => x[0] === v);
  /* 아는 테마면 그 열쇠, 모르는 값이면 '' */
  const key = v => (known(v) ? v : MOVED[v] || '');
  const mine = () => {
    try {
      return key(localStorage.getItem(KEY)) || BASE;
    } catch (e) {
      return BASE;
    }
  };
  const keep = v => {
    try {
      localStorage.setItem(KEY, v);
    } catch (e) {}
  };
  const name = v => (LIST.find(x => x[0] === v) || LIST[0])[1];
  const show = v => {
    const h = document.documentElement;
    h.setAttribute('data-vt', v);
    h.toggleAttribute('data-lt', LIGHT.includes(v));
  };
  return { LIST, BASE, key, mine, keep, name, show };
})();
