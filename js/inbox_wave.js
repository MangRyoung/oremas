/* 12-22 망령 「UI 개선해줘 이거」: 받은 곡 줄의 작은 파형 — 어떤 곡인지 눈에 보이고, 미리듣는 동안 어디쯤인지 · 누르면 그 자리부터.
   곡의 크기를 재려고 어차피 받는 것(js/loud.js — 같은 주소는 한 번만 받는다)이라 더 받는 것은 없다.
   OM_INBOX_WAVE.make({ url, seek(0~1) }) → { el, load(), at(초) } */
window.OM_INBOX_WAVE = (() => {
  const H = 26;
  const STEP = 3; /* 막대 하나의 폭(px) */
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function make({ url, seek }) {
    const el = document.createElement('div');
    const cv = document.createElement('canvas');
    const time = document.createElement('small');
    el.className = 'wave';
    el.append(cv, time);
    let got = null;
    let now = 0;
    function draw() {
      if (!got) return;
      time.textContent = now ? `${fmt(now)} / ${fmt(got.sec)}` : fmt(got.sec);
      const w = cv.clientWidth;
      if (!w) return;
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(H * dpr);
      const g = cv.getContext('2d');
      g.scale(dpr, dpr);
      const n = Math.floor(w / STEP);
      const per = got.peaks.length / n;
      const top = Math.max(...got.peaks) || 1;
      for (let i = 0; i < n; i++) {
        const p = Math.max(...got.peaks.slice(Math.floor(i * per), Math.max(Math.floor(i * per) + 1, Math.floor((i + 1) * per)))) / top;
        const h = Math.max(1, p * H);
        g.fillStyle = now && i / n <= now / got.sec ? '#ff2d55' : '#7a7a7a';
        g.fillRect(i * STEP, (H - h) / 2, STEP - 1, h);
      }
    }
    cv.onclick = e => got && seek((e.clientX - cv.getBoundingClientRect().left) / cv.clientWidth);
    new ResizeObserver(draw).observe(cv);
    return {
      el,
      async load() {
        time.textContent = '읽는 중…';
        got = await window.OM_LOUD.read(url).catch(() => null);
        time.textContent = '';
        el.classList.toggle('got', !!got);
        draw();
      },
      at(sec) {
        now = sec;
        draw();
      }
    };
  }
  return { make };
})();
