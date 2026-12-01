/* ---------- VELVET 테마: P4(기본) · P3 · P5 · 망각 ----------
   html[data-vt] 만 바꾸고, 겉모습은 css/vtheme.css 가 덮는다. 고른 테마는 이 브라우저(localStorage om_vt)에 남는다.
   고르는 단추: PC 는 위 띠 「⚙ 설정」 옆, 휴대폰은 ☰ 메뉴 창 맨 아래. */
'use strict';
window.OM_VT = (() => {
  const K = 'om_vt',
    L = [
      ['p5', 'P5'],
      ['p3', 'P3'],
      ['p4', 'P4'],
      ['mm', '망각'],
      ['cd', '칼데아'],
      ['wh', '화이트'],
      ['sg', '시노비']
    ]; /* 11-04 망령: 칼데아(cd) — css/chaldea.css, 세션 노트와 같은 키 · 예전 cdn(칼데아 밤)은 cd 로 읽는다. 12-01 시노비(sg) — css/shinobi.css (tools/theme_light.js 가 만든다) */
  /* 10-24 망령: 기본을 P4 로 — 그 전에 골라 둔 테마도 한 번만 P4 로 돌려 놓는다 (그 뒤 고른 건 그대로) */
  try {
    if (localStorage.getItem(K + '_d') !== 'p4') {
      localStorage.setItem(K + '_d', 'p4');
      localStorage.removeItem(K);
    }
  } catch (e) {}
  const get = () => {
    try {
      let v = localStorage.getItem(K);
      if (v === 'cdn') v = 'cd';
      return L.some(x => x[0] === v) ? v : 'p4';
    } catch (e) {
      return 'p4';
    }
  };
  /* 11-29 망령 「흰색 바탕으로 눈에 피로가 없는 테마도 — 제작기 · 웹툴 · 세션 노트 셋 다」: 화이트(wh) = 칼데아 자리에 html[data-lt] 를 얹어 화면 색을 뒤집는다 (css/vtheme.css 맨 아래) */
  const show = v => {
    const h = document.documentElement;
    /* 12-01 망령 「화이트 테마도 칼데아 파생이 아니라 제대로」: 화이트(wh)는 이제 제 css(css/white.css)를 쓴다 — 칼데아 자리를 빌리지 않는다 */
    h.setAttribute('data-vt', v);
    /* 12-01 망령 「도화지랑 묵화 느낌」: 시노비(sg)도 밝기를 뒤집어 한지 바탕으로 쓴다 (css/shinobi.css 의 색은 뒤집히기 전 값) */
    if (v === 'wh' || v === 'sg') h.setAttribute('data-lt', '1');
    else h.removeAttribute('data-lt');
  };
  const set = v => {
    if (!L.some(x => x[0] === v)) v = 'p4';
    show(v);
    try {
      localStorage.setItem(K, v);
    } catch (e) {}
    document.querySelectorAll('.vtsw button[data-vt]').forEach(b => b.classList.toggle('on', b.dataset.vt === v));
    document.querySelectorAll('.vtsw .vtcur').forEach(b => (b.firstChild.textContent = (L.find(x => x[0] === v) || [])[1] || 'P4'));
    document.querySelectorAll('.vtsw.open').forEach(x => x.classList.remove('open'));
  };
  show(get());
  /* 10-25 망령: 위 띠에서는 단추 하나(지금 테마 ▾)로 줄인다 — P5 · P3 은 글씨가 커서 세 칸짜리가 다음 줄로 밀렸다. 누르면 아래로 세 개가 펼쳐진다. 휴대폰 메뉴 창은 세 칸 그대로 */
  const sw = compact => {
    const s = document.createElement('span');
    s.className = 'vtsw' + (compact ? ' compact' : '');
    s.title = '화면 테마 (VELVET P5 · P3 · P4)';
    const btns = L.map(([k, l]) => `<button type="button" data-vt="${k}" class="${k === get() ? 'on' : ''}">${l}</button>`).join('');
    s.innerHTML = compact
      ? `<button type="button" class="vtcur">${(L.find(x => x[0] === get()) || [])[1]}<i>▾</i></button><span class="vtmenu">${btns}</span>`
      : btns;
    s.onclick = e => {
      const b = e.target.closest('button[data-vt]');
      if (b) return set(b.dataset.vt);
      if (e.target.closest('.vtcur')) {
        s.classList.toggle('open');
        if (s.classList.contains('open'))
          setTimeout(
            () =>
              document.addEventListener(
                'pointerdown',
                function f(ev) {
                  if (!s.contains(ev.target)) s.classList.remove('open');
                  document.removeEventListener('pointerdown', f, true);
                },
                true
              ),
            0
          );
      }
    };
    return s;
  };
  let q = 0;
  const put = () => {
    q = 0;
    const top = document.querySelector('.top');
    if (top && !top.querySelector('.vtsw')) {
      const r = top.querySelector('#roomSet');
      if (r) r.after(sw(true));
      else top.appendChild(sw(true));
    }
    const mm = document.querySelector('.mmenu');
    if (mm && !mm.querySelector('.vtsw')) {
      const w = document.createElement('div');
      w.className = 'vtrow';
      w.innerHTML = '<span>화면 테마</span>';
      w.appendChild(sw());
      mm.appendChild(w);
    }
  };
  new MutationObserver(() => {
    if (!q) q = requestAnimationFrame(put);
  }).observe(document.documentElement, { childList: true, subtree: true });
  return { get, set };
})();
