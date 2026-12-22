/* 12-22 망령 「업로더에서 웹툴쪽에 BGM 바로 보내는 기능」: 방의 브금 목록을 읽고 곡을 넣는 규칙 한 벌.
   웹툴 BGM 창(js/rp_ui)과 업로더가 여는 「BGM 보내기」 창(inbox.html · js/inbox_page.js)이 같이 쓴다.
   방 목록 = 기본 목록(data/bgm.js) + 방에서 더한 것 − 방에서 지운 것 (rp.bgmX = {add:{g:{s:url}}, del:{"g":1, "g\u0001s":1}}) */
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

  return { groups, direct, addOps, playValue, modeOf, recentWith, logLine };
})();
