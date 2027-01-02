/* ---------- 화면 테마 고르기 ----------
   목록과 저장은 js/vtlist.js (세션 노트와 같이 쓰는 한 벌).
   고르는 단추: PC 는 위 띠 「⚙ 설정」 옆, 휴대폰은 ☰ 메뉴 창 맨 아래. */
'use strict';
window.OM_VT = (() => {
  const VTS = window.OM_VTS,
    L = VTS.LIST,
    get = VTS.mine;
  const set = k => {
    const v = VTS.key(k) || VTS.BASE;
    VTS.show(v);
    VTS.keep(v);
    document.querySelectorAll('.vtsw button[data-vt]').forEach(b => b.classList.toggle('on', b.dataset.vt === v));
    document.querySelectorAll('.vtsw .vtcur').forEach(b => (b.firstChild.textContent = VTS.name(v)));
    document.querySelectorAll('.vtsw.open').forEach(x => x.classList.remove('open'));
  };
  VTS.show(get());
  /* 10-25 망령: 위 띠에서는 단추 하나(지금 테마 ▾)로 줄인다 — P5 · P3 은 글씨가 커서 세 칸짜리가 다음 줄로 밀렸다. 누르면 아래로 세 개가 펼쳐진다. 휴대폰 메뉴 창은 세 칸 그대로 */
  const sw = compact => {
    const s = document.createElement('span');
    s.className = 'vtsw' + (compact ? ' compact' : '');
    s.title = '화면 테마';
    const btns = L.map(([k, l]) => `<button type="button" data-vt="${k}" class="${k === get() ? 'on' : ''}">${l}</button>`).join('');
    s.innerHTML = compact ? `<button type="button" class="vtcur">${VTS.name(get())}<i>▾</i></button><span class="vtmenu">${btns}</span>` : btns;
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
