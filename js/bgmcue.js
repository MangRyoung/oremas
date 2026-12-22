/* 12-22 망령 「3묶음도 해둬」(곡 앞뒤 자르기 · 반복 구간): 파형 위에서 시작 · 끝 · 되돌아갈 곳을 고르는 칸 한 벌.
   웹툴 BGM 창의 곡 고치기(js/rp_ui/08_bgm.js)와 업로더가 여는 작은 창(js/inbox_page.js)이 같이 쓴다. 재생은 js/bgmlist.js 의 cue 가 맡는다.
   OM_BGMCUE.mount(칸, { url, meta, vol, change(손질) }) → { stop() }. 손질 = { a, b, r } (초 · 안 쓰면 null) */
window.OM_BGMCUE = (() => {
  const LIST = window.OM_BGMLIST;
  const H = 72;
  const GRAB = 14; /* 손잡이를 잡는 폭(px) */
  const TRY_SEC = 3; /* 「이어지는 곳 듣기」는 끝의 이만큼 앞에서 */
  const ROWS = [
    ['a', '시작', '여기부터 튼다'],
    ['b', '끝', '여기서 되돌아간다'],
    ['r', '되돌아갈 곳', '반복할 때 여기로 (비우면 시작으로)']
  ];
  const TINT = { a: '#3ddc84', b: '#ff5470', r: '#ffd12e' };
  const CSS =
    '.cuebox{display:grid;gap:8px;min-width:0;font-size:13px}' +
    `.cuebox canvas{display:block;width:100%;height:${H}px;background:#000;border:1px solid #555;touch-action:pan-y;cursor:pointer}` +
    '.cuebox .cuerow{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center}' +
    '.cuebox label{display:inline-flex;gap:5px;align-items:center;white-space:nowrap}' +
    '.cuebox label i{width:10px;height:10px;display:inline-block}' +
    '.cuebox input{flex:none!important;width:72px!important;min-width:0!important;font:13px/1.4 ui-monospace,monospace;padding:4px 6px;color:#f4f4f4;background:#000;border:1px solid #555}' +
    '.cuebox button{font:inherit;padding:4px 10px;color:#f4f4f4;background:#1a1a1a;border:1px solid #555;cursor:pointer}' +
    '.cuebox button:hover{border-color:#ffd12e;color:#ffd12e}' +
    '.cuebox small{color:#9a9a9a}';

  function ensureCss() {
    if (document.getElementById('bgmcuecss')) return;
    const st = document.createElement('style');
    st.id = 'bgmcuecss';
    st.textContent = CSS;
    document.head.append(st);
  }
  /* 초 ↔ 「1:23.4」 */
  const fmt = s => (s == null ? '' : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`);
  function parse(text) {
    const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(String(text).trim());
    return m ? Math.round(((+m[1] || 0) * 60 + +m[2]) * 10) / 10 : null;
  }
  /* 앞뒤가 뒤집히거나 곡 밖으로 나가지 않게 */
  function tidy(m, sec) {
    const inside = v => (v == null || !(v > 0) || (sec && v >= sec) ? null : v);
    const out = { a: inside(m.a), b: inside(m.b), r: m.r == null || m.r < 0 ? null : m.r };
    if (out.b != null && out.b <= (out.a || 0)) out.b = null;
    if (out.r != null && out.r >= (out.b || sec || Infinity)) out.r = null;
    return out;
  }
  const text = (tag, t, cls) => {
    const n = document.createElement(tag);
    n.textContent = t;
    if (cls) n.className = cls;
    if (tag === 'button') n.type = 'button';
    return n;
  };

  function mount(box, opt) {
    ensureCss();
    const audio = new Audio(opt.url);
    audio.preload = 'metadata';
    audio.volume = opt.vol == null ? 0.7 : opt.vol;
    let meta = tidy(opt.meta || {}, 0);
    let sec = 0;
    let peaks = [];
    let held = '';

    const root = text('div', '', 'cuebox');
    const cv = document.createElement('canvas');
    const row = text('div', '', 'cuerow');
    const acts = text('div', '', 'cuerow');
    const note = text('small', '곡을 읽는 중… 파형이 나오면 끌어서 정할 수 있어요.');
    const inputs = {};
    for (const [k, name, tip] of ROWS) {
      const lab = text('label', '');
      const dot = text('i', '');
      dot.style.background = TINT[k];
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.placeholder = '0:00.0';
      inp.setAttribute('aria-label', name);
      inp.onchange = () => set(k, parse(inp.value));
      const here = text('button', '지금');
      here.title = `듣고 있는 자리를 「${name}」로`;
      here.onclick = () => set(k, Math.round(audio.currentTime * 10) / 10);
      lab.title = tip;
      lab.append(dot, name, inp);
      const pair = text('span', '');
      pair.append(lab, ' ', here);
      row.append(pair);
      inputs[k] = inp;
    }
    const playBtn = text('button', '▶ 듣기');
    playBtn.onclick = () => (audio.paused ? play(null) : audio.pause());
    const seamBtn = text('button', '이어지는 곳 듣기');
    seamBtn.title = `끝나기 ${TRY_SEC}초 앞부터 들으며 되돌아가는 자리가 매끄러운지 본다`;
    seamBtn.onclick = () => play(Math.max(0, (meta.b || sec) - TRY_SEC));
    const clearBtn = text('button', '모두 비우기');
    clearBtn.onclick = () => update({});
    acts.append(playBtn, seamBtn, clearBtn, note);
    root.append(cv, row, acts);
    box.replaceChildren(root);

    function play(at) {
      if (at != null) {
        audio._cued = true;
        audio.currentTime = at;
      }
      LIST.cue(audio, meta);
      audio.play().catch(() => (note.textContent = '재생하지 못했어요.'));
    }
    const set = (k, v) => update(Object.assign({}, meta, { [k]: v }));
    function update(m, quiet) {
      meta = tidy(m, sec);
      LIST.cue(audio, meta);
      if (!quiet && opt.change) opt.change(Object.assign({}, meta));
      paint();
    }
    function paint() {
      for (const [k] of ROWS) inputs[k].value = fmt(meta[k]);
      draw();
    }
    /* 안 정한 시작 · 끝은 곡의 양 끝에 서 있다(거기서 끌어온다) */
    const posOf = k => (meta[k] != null ? meta[k] : k === 'a' ? 0 : k === 'b' && sec ? sec : null);
    const xOf = t => (sec ? (t / sec) * cv.clientWidth : 0);
    function draw() {
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(H * dpr);
      const g = cv.getContext('2d');
      g.scale(dpr, dpr);
      const from = xOf(meta.a || 0);
      const to = xOf(meta.b || sec);
      peaks.forEach((p, i) => {
        const x = (i / peaks.length) * w;
        g.fillStyle = x >= from && x <= to ? '#8fa3c8' : '#39404f';
        g.fillRect(x, (H - p * (H - 8)) / 2, Math.max(1, w / peaks.length - 0.5), Math.max(1, p * (H - 8)));
      });
      for (const [k] of ROWS) if (posOf(k) != null) flag(g, k, xOf(posOf(k)));
      g.fillStyle = '#fff';
      g.fillRect(xOf(audio.currentTime), 0, 1, H);
    }
    function flag(g, k, x) {
      g.fillStyle = TINT[k];
      g.fillRect(x - 1, 0, 2, H);
      g.fillRect(k === 'b' ? x - 9 : x - 1, k === 'r' ? H - 12 : 0, 10, 12);
    }

    /* 손잡이를 끌면 그 자리를, 빈 곳을 누르면 거기부터 듣는다 */
    const tOf = e => Math.min(sec, Math.max(0, ((e.clientX - cv.getBoundingClientRect().left) / cv.clientWidth) * sec));
    function handleAt(e) {
      const x = e.clientX - cv.getBoundingClientRect().left;
      const near = ROWS.map(([k]) => [k, posOf(k) == null ? Infinity : Math.abs(xOf(posOf(k)) - x)]).sort((p, q) => p[1] - q[1])[0];
      return near[1] <= GRAB ? near[0] : '';
    }
    cv.onpointerdown = e => {
      if (!sec) return;
      held = handleAt(e);
      if (held) cv.setPointerCapture(e.pointerId);
      else {
        audio._cued = true;
        audio.currentTime = tOf(e);
        draw();
      }
    };
    cv.onpointermove = e => {
      if (held) update(Object.assign({}, meta, { [held]: Math.round(tOf(e) * 10) / 10 }), true);
      else cv.style.cursor = sec && handleAt(e) ? 'ew-resize' : 'pointer';
    };
    cv.onpointerup = cv.onpointercancel = () => {
      if (!held) return;
      held = '';
      update(meta);
    };

    audio.addEventListener('timeupdate', () => (root.isConnected ? draw() : stop()));
    audio.addEventListener('play', () => (playBtn.textContent = '❚❚ 멈춤'));
    audio.addEventListener('pause', () => (playBtn.textContent = '▶ 듣기'));
    audio.addEventListener('loadedmetadata', () => {
      sec = sec || audio.duration || 0;
      paint();
    });
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    window.OM_LOUD.read(opt.url).then(
      r => {
        sec = r.sec;
        peaks = r.peaks;
        note.textContent = '손잡이를 끌거나, 들으면서 「지금」을 누르세요.';
        paint();
      },
      e => (note.textContent = `파형은 못 그렸어요(${e.message}). 시간은 직접 적을 수 있어요.`)
    );
    function stop() {
      audio.pause();
      LIST.uncue(audio);
      ro.disconnect();
    }
    paint();
    return { stop };
  }
  /* 목록에 붙이는 짧은 글: 「0:12.0~2:31.5 반복」 */
  const label = m => (m && (m.a || m.b || m.r != null) ? `${fmt(m.a || 0)}~${m.b ? fmt(m.b) : '끝'}${m.r != null ? ` · ${fmt(m.r)}로` : ''}` : '');
  return { mount, label };
})();
