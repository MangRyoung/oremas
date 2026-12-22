/* 12-22 망령 「업로더에서 웹툴쪽에 BGM 바로 보내는 기능」: 방의 브금 목록을 읽고 곡을 넣는 규칙 한 벌.
   웹툴 BGM 창(js/rp_ui)과 업로더가 여는 「BGM 보내기」 창(inbox.html · js/inbox_page.js)이 같이 쓴다.
   방 목록 = 기본 목록(data/bgm.js) + 방에서 더한 것 − 방에서 지운 것 (rp.bgmX = {add:{g:{s:url}}, del:{"g":1, "g\u0001s":1}})
   곡마다의 손질 = rp.bgmX.meta[songKey(주소)] = {l: 음량(LUFS), a: 시작 초, b: 끝 초, r: 되돌아갈 초} — 이름을 바꾸거나 다른 그룹에 넣어도 따라간다
   방 효과음 = rp.seX = {이름: 주소} */
window.OM_BGMLIST = (() => {
  const SEP = '\u0001';
  const RECENT_MAX = 10;

  function groups(base, bgmX) {
    const X = bgmX || {};
    const del = X.del || {};
    const add = X.add || {};
    const out = {};
    for (const src of [(base && base.groups) || {}, add]) {
      for (const g in src) {
        if (del[g]) continue;
        out[g] = out[g] || {};
        for (const s in src[g]) if (!del[g + SEP + s]) out[g][s] = src[g][s];
      }
    }
    for (const g in out) if (!Object.keys(out[g]).length && !add[g]) delete out[g];
    return out;
  }

  /* 드롭박스 공유 링크 → 바로 재생되는 주소. 다른 주소는 그대로 */
  function direct(url) {
    const u = String(url || '').trim();
    const m = u.match(/^https?:\/\/(?:www\.)?dropbox\.com\/(scl\/fi\/[^?]+|s\/[^?]+)(\?.*)?$/);
    if (!m) return u;
    const q = (m[2] || '').replace(/[?&]dl=\d/, '').replace(/^&/, '?');
    return 'https://dl.dropboxusercontent.com/' + m[1] + (q === '?' ? '' : q);
  }

  /* 그룹 이름에서 차례를 정하는 앞 번호를 뺀 것: 「01. 일상 · 마을」 → 「일상 · 마을」 */
  const short = g => String(g).replace(/^[0-9.]+\s*/, '');

  /* 같은 제목의 다른 곡이 있으면 「제목 (2)」 · 「제목 (3)」 … — 있던 곡을 덮지 않는다 */
  function freeTitle(songs, title) {
    let t = title;
    for (let n = 2; t in songs; n++) t = `${title} (${n})`;
    return t;
  }

  /* 그룹 하나에 곡 여럿을 넣는 쓰기. songs = [{title, url}] → { ops: [[path, value]], put: [넣은 제목], same: 이미 있어 건너뛴 수 } */
  function addOps(base, bgmX, group, songs) {
    const del = (bgmX || {}).del || {};
    const have = Object.assign({}, groups(base, bgmX)[group] || {});
    const out = { ops: [], put: [], same: 0 };
    if (del[group]) out.ops.push([['rp', 'bgmX', 'del', group], null]);
    for (const x of songs) {
      const url = direct(x.url);
      if (Object.values(have).some(u => direct(u) === url)) {
        out.same++;
        continue;
      }
      const t = freeTitle(have, x.title);
      have[t] = url;
      out.ops.push([['rp', 'bgmX', 'add', group, t], url]);
      if (del[group + SEP + t]) out.ops.push([['rp', 'bgmX', 'del', group + SEP + t], null]);
      out.put.push(t);
    }
    return out;
  }

  /* 모두에게 재생: rp.bgm 에 넣을 값. mode = 이어 재생('seq' · 'shuf') 또는 빈 값(한 곡 반복) */
  function playValue(group, title, src, mode) {
    const v = { src, title, group, at: Date.now() };
    if (mode) v.q = mode;
    return v;
  }
  const modeOf = rp => (rp && (rp.bgmMode === 'seq' || rp.bgmMode === 'shuf') ? rp.bgmMode : '');
  const recentWith = (list, group, title) =>
    [{ g: group, s: title }, ...(list || []).filter(x => !(x.g === group && x.s === title))].slice(0, RECENT_MAX);

  /* 로그의 「♪ 곡」 줄에 싣는 것 (채팅창 · 로그 정리기가 읽는다) */
  const logLine = v => ({ text: '♪ ' + (v.title || 'BGM'), data: { bgm: { src: v.src, title: v.title || '', group: v.group || '' } } });

  /* ----- 곡마다의 손질: 음량 맞추기 · 시작과 끝 · 되돌아갈 곳 (12-22 망령 「3묶음도 해둬」) ----- */
  /* 물음표 뒤(드롭박스의 st · dl 따위)는 링크를 다시 만들 때마다 달라지므로 빼고 짧은 이름표로 */
  function songKey(url) {
    const u = direct(url).split('?')[0];
    let h1 = 0x811c9dc5;
    let h2 = 0x1000193;
    for (let i = 0; i < u.length; i++) {
      h1 = Math.imul(h1 ^ u.charCodeAt(i), 0x01000193) >>> 0;
      h2 = Math.imul(h2 + u.charCodeAt(i), 0x9e3779b1) >>> 0;
    }
    return h1.toString(36) + h2.toString(36);
  }
  const metaOf = (bgmX, url) => ((bgmX || {}).meta || {})[songKey(url)] || {};
  const metaOps = (url, part) => Object.entries(part).map(([k, v]) => [['rp', 'bgmX', 'meta', songKey(url), k], v]);

  /* 음량 맞추기: 큰 곡을 LOUD_TO 까지 줄인다(작은 곡을 키우면 깨질 수 있어 키우지는 않는다). 아직 안 잰 곡은 흔한 크기로 본다 */
  const LOUD_TO = -16;
  const LOUD_GUESS = -13;
  const evenOn = rp => (rp || {}).bgmEven !== 0;
  function gainOf(rp, url) {
    if (!evenOn(rp)) return 1;
    const l = metaOf((rp || {}).bgmX, url).l;
    return Math.min(1, Math.pow(10, (LOUD_TO - (l == null ? LOUD_GUESS : l)) / 20));
  }

  /* 시작 · 끝 · 되돌아갈 곳을 audio 에 건다. next = 끝나면 부를 것(이어 재생) · 없으면 혼자 반복. 같은 audio 에 몇 번을 불러도 된다 */
  const CUE_NEAR = 0.4; /* timeupdate 는 0.25초쯤마다 온다 — 끝이 이만큼 가까우면 시계로 맞춘다 */
  const loopTo = m => (m.r == null ? m.a || 0 : m.r);
  function cue(a, meta, next) {
    const m = meta || {};
    const back = () => {
      clearTimeout(a._cueT);
      if (next) {
        a.pause();
        a.ontimeupdate = null;
        return next();
      }
      a.currentTime = loopTo(m);
      a.play().catch(() => {});
    };
    const start = () => {
      if (!a._cued && m.a && a.currentTime < m.a) a.currentTime = m.a;
      a._cued = true;
    };
    clearTimeout(a._cueT);
    a.loop = !next && !m.b && !loopTo(m);
    a.onended = a.loop ? null : back;
    a.ontimeupdate = m.b ? () => cueWatch(a, m.b, back) : null;
    if (a.readyState) start();
    else a.onloadedmetadata = start;
  }
  function cueWatch(a, end, back) {
    const left = end - a.currentTime;
    clearTimeout(a._cueT);
    if (left > CUE_NEAR || a.paused) return;
    if (left <= 0.01) back();
    else a._cueT = setTimeout(() => !a.paused && back(), left * 1000);
  }
  function uncue(a) {
    clearTimeout(a._cueT);
    a.loop = false;
    a.onended = a.ontimeupdate = a.onloadedmetadata = null;
  }

  /* ----- 방 효과음 ----- */
  /* 기본 효과음과 이름이 같으면 자동 효과음이 바뀌므로 「이름 (2)」 로. 돌려주는 모양은 addOps 와 같다 */
  function addSeOps(base, seX, list) {
    const have = Object.assign({}, ...Object.values((base && base.groups) || {}), seX || {});
    const out = { ops: [], put: [], same: 0 };
    for (const x of list) {
      const url = direct(x.url);
      if (Object.values(seX || {}).includes(url)) {
        out.same++;
        continue;
      }
      const t = freeTitle(have, x.title);
      have[t] = url;
      out.ops.push([['rp', 'seX', t], url]);
      out.put.push(t);
    }
    return out;
  }

  return {
    groups,
    short,
    direct,
    addOps,
    playValue,
    modeOf,
    recentWith,
    logLine,
    songKey,
    metaOf,
    metaOps,
    evenOn,
    gainOf,
    cue,
    uncue,
    addSeOps
  };
})();
