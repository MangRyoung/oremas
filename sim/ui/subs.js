/* 서브 고르기 (12-22 망령 「서브 교체도 테스트 해보고」) — 미사그 2체에서 서브 각성체 대신 제작기의 「서브」 포켓몬을 데려간다(늘 2체 · 웹툴 「2체 · 서브」 와 같은 규칙).
   고른 것은 이 브라우저에, 묶음으로 저장하면 묶음 파일에 같이 남는다. 서버에는 'id:트레이너+서브' 로 넘긴다 (lib/party.js splitKey) */
'use strict';
const SubPick = {
  chosen: Keep.read('sim_subs', {}),
  of(t) {
    return (t.subs || []).find(s => s.id === this.chosen[t.id]) || null;
  },
  /* 실제로 나가는 포켓몬: 서브를 골랐으면 서브 각성체(out) 자리에 서브 */
  mons(t) {
    const sub = this.of(t);
    return (t.mons || []).map(m => (sub && m.out ? { name: sub.name } : m));
  },
  keyOf(id) {
    const t = trById(id);
    const sub = t && this.of(t);
    return 'id:' + id + (sub ? '+' + sub.id : '');
  },
  nameOf(id) {
    const t = trById(id) || { name: '(없는 사람)' };
    const sub = this.of(t);
    return t.name + (sub ? `(서브 ${sub.name})` : '');
  },
  put(ids, subs) {
    for (const id of ids) this.chosen[id] = (subs || {})[id] || '';
    Keep.write('sim_subs', this.chosen);
  },
  /* 지금 고른 사람들의 서브만 {트레이너 id: 서브 id} */
  pickedOf(ids) {
    const pairs = ids.map(trById).filter(t => t && this.of(t));
    return Object.fromEntries(pairs.map(t => [t.id, this.of(t).id]));
  },
  /* 각성체만 → 서브 ① → 서브 ② → 각성체만 */
  next(id) {
    const list = ['', ...trById(id).subs.map(s => s.id)];
    const now = list.indexOf(this.chosen[id] || '');
    this.put([id], { [id]: list[(now + 1) % list.length] });
  },
  button(t) {
    if (!(t.subs || []).length || !t.two) return '';
    const sub = this.of(t);
    const out = (t.mons.find(m => m.out) || {}).name || '';
    return `<button type="button" class="b xs ${sub ? 'pri' : ''}" data-subnext="${esc(t.id)}" title="누를 때마다 바뀌어요 — 각성체만 / 서브 각성체 「${esc(out)}」 대신 서브">${esc(t.name)} 서브: ${sub ? esc(sub.name) : '안 바꿈'}</button>`;
  },
  init(redraw) {
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-subnext]');
      if (!b) return;
      this.next(b.dataset.subnext);
      redraw();
    });
  }
};
