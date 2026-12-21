  /* ── 조각 05_drag.js — 끌어 옮기기 (토큰 · 카드 공용) ── */
  /* 12-21 망령 「웹툴쪽 조작 자유도도 개선해둬」: 시노비 토큰 · 포켓몬 카드를 끌어서 옮긴다. 화면이 다시 그려져도 끊기지 않게 문서 전체에서 한 번만 듣는다.
     bindDrag({ from, touch, pick, over, drop })
       from  잡을 수 있는 요소(선택자) · touch 손가락으로도 끄는지(그 요소에 css touch-action:none 이 있어야 한다)
       pick(el) → 끌 것(아무 값) 또는 null(못 끄는 것) · over(x, y, 끌 것) → { mark: 밝힐 요소, to: 놓을 자리 } 또는 null · drop(끌 것, 놓을 자리)
     6px 넘게 움직여야 끌기로 친다 — 그냥 누르면 원래 누르기 그대로 */
  const DRAG = { kinds: [], now: null };
  const DRAG_START = 6;
  const bindDrag = kind => DRAG.kinds.push(kind);
  function dragPress(e) {
    if (e.button !== 0 || !e.isPrimary || DRAG.now) return;
    if (e.target.closest('button,input,select,textarea,a,label')) return;
    const kind = DRAG.kinds.find(k => (e.pointerType !== 'touch' || k.touch) && e.target.closest(k.from));
    if (!kind) return;
    const el = e.target.closest(kind.from);
    const what = kind.pick(el);
    if (what) DRAG.now = { kind, el, what, id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null, spot: null };
  }
  function dragGhost(d) {
    const box = d.el.getBoundingClientRect();
    d.ghost = d.el.cloneNode(true);
    d.ghost.classList.add('dragghost');
    Object.assign(d.ghost.style, { width: box.width + 'px', height: box.height + 'px', left: '0', top: '0', margin: '0' });
    d.dx = d.x - box.left;
    d.dy = d.y - box.top;
    document.body.appendChild(d.ghost);
    document.body.classList.add('dragging');
  }
  function dragMove(e) {
    const d = DRAG.now;
    if (!d || e.pointerId !== d.id) return;
    if (!d.ghost && Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_START) return;
    if (!d.ghost) dragGhost(d);
    d.ghost.style.transform = `translate(${e.clientX - d.dx}px,${e.clientY - d.dy}px)`;
    if (d.spot) d.spot.mark.classList.remove('dragover');
    d.spot = d.kind.over(e.clientX, e.clientY, d.what);
    if (d.spot) d.spot.mark.classList.add('dragover');
  }
  function dragStop() {
    const d = DRAG.now;
    DRAG.now = null;
    if (!d || !d.ghost) return null;
    d.ghost.remove();
    document.body.classList.remove('dragging');
    if (d.spot) d.spot.mark.classList.remove('dragover');
    return d;
  }
  /* 끌고 나서 손을 떼면 따라오는 click 은 삼킨다(토큰 누르기 = 화자 바꾸기, 카드 누르기 = 상세) */
  function dragDrop(e) {
    if (!DRAG.now || e.pointerId !== DRAG.now.id) return;
    const d = dragStop();
    if (!d) return;
    const eat = ev => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', eat, true), 60);
    if (d.spot) d.kind.drop(d.what, d.spot.to);
  }
  document.addEventListener('pointerdown', dragPress);
  document.addEventListener('pointermove', dragMove);
  document.addEventListener('pointerup', dragDrop);
  document.addEventListener('pointercancel', dragStop);
  document.addEventListener('keydown', e => e.key === 'Escape' && dragStop());
  document.addEventListener('dragstart', e => DRAG.now && e.preventDefault());
