/* 저장 안 한 편집 지키기 — 던전 편집기 · 야생 · 피드백 글. 창으로 돌아올 때 제작기 사본을 저절로 받으면서 화면을 통째로 다시 그려
   고치던 것이 말없이 사라지던 것을 막는다(12-22). 저장된 모양(base)과 지금 모양을 견줘 달라졌으면 「저장 안 함」 */
'use strict';
const Edits = {
  base: { dg: '', wild: '', fb: '' },
  /* 이름 · 지금 모양 · 탭 */
  kinds: {
    dg: { ko: '던전', now: () => (DG ? JSON.stringify(dungeonNow()) : '') },
    wild: { ko: '야생', now: () => (WILD ? wildShape() : Edits.base.wild) },
    fb: { ko: '피드백 글', now: () => $('#fbText').value }
  },
  mark(kind) {
    this.base[kind] = this.kinds[kind].now();
    this.paint();
  },
  dirty(kind) {
    return this.kinds[kind].now() !== this.base[kind];
  },
  list() {
    return Object.keys(this.kinds).filter(kind => this.dirty(kind));
  },
  /* 버려도 되는지 묻는다. 고친 것이 없으면 그냥 넘어간다 */
  okToDrop(kind) {
    return !this.dirty(kind) || confirm(`저장하지 않은 ${this.kinds[kind].ko} 편집이 있어요. 버리고 넘어갈까요?`);
  },
  /* 탭 이름 옆 점 · 저장 단추 옆 글 */
  paint() {
    const spots = { dg: '#nav [data-t=dg]', wild: '#nav [data-t=wild]', fb: '#nav [data-t=fb]' };
    for (const kind of Object.keys(spots)) $(spots[kind]).classList.toggle('unsaved', this.dirty(kind));
  },
  init() {
    addEventListener('beforeunload', e => {
      if (this.list().length) e.preventDefault();
    });
    /* 고치는 곳이 많아 칸마다 달지 않고, 손을 뗄 때마다 한 번 본다 */
    let timer;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => S && this.paint(), 250);
    };
    for (const type of ['change', 'click', 'input']) document.addEventListener(type, soon);
  }
};
/* 편집기 위쪽 칸(id · 이름 · 메모 …)까지 넣은 지금 던전 — 칸을 고친 직후에도 맞게 */
function dungeonNow() {
  const now = Object.assign({}, DG, {
    id: $('#dgId').value.trim(),
    name: $('#dgName').value.trim(),
    wn: +$('#dgWn').value || 2,
    note: $('#dgNote').value,
    private: $('#dgPriv').checked || undefined
  });
  return now;
}
/* 그림은 넣는 즉시 서버에 남으므로 뺀다 */
function wildShape() {
  const packs = Object.values(WILD.packs).map(({ _open, ...pack }) => pack);
  const mons = WDB.map(({ img, imgAt, ...mon }) => mon);
  return JSON.stringify([packs, mons, WILD._del || []]);
}
/* 다른 탭이 야생 DB 에 직접 넣기 전에: 야생 탭의 저장 안 한 편집은 저장할 때 DB 를 통째로 덮으므로 먼저 저장하게 한다 */
function wildReady() {
  if (!Edits.dirty('wild')) return true;
  toast('야생 탭에 저장 안 한 편집이 있어요 — 먼저 「야생 저장」을 눌러 주세요');
  return false;
}
