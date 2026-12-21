  /* ── 조각 09_drag.js — 토큰 끌어 옮기기 ── */
  /* 12-21 망령 「웹툴쪽 조작 자유도도 개선해둬」: 속도 칸을 고르는 목록 말고 토큰을 바로 끌어서 옮긴다(대기 띠에 놓으면 대기). 손가락으로도 된다.
     PL 은 내 닌자를 플롯 공개 뒤에만(목록과 같다), GM 은 언제나. 추가 플롯 표시 토큰도 끌면 그 플롯치가 바뀐다. 그냥 누르면 전처럼 화자 바꾸기 */
  const canDrag = id => isGm() || (mine(id) && phase() === 'open');
  function dropSpot(x, y) {
    const area = ROOT && ROOT.isConnected && ROOT.querySelector('.sgb-area');
    if (!area) return null;
    const waiting = area.querySelector('.sgb-wait');
    const inside = (box, px, py) => px >= box.left && px <= box.right && py >= box.top && py <= box.bottom;
    if (inside(waiting.getBoundingClientRect(), x, y)) return { mark: waiting, to: { pos: null } };
    const cols = [...area.querySelectorAll('.sgb-col')];
    const at = cols.findIndex(col => inside(col.getBoundingClientRect(), x, y));
    return at < 0 ? null : { mark: cols[at], to: { pos: at } };
  }
  function bindTokenDrag() {
    A().bindDrag({
      from: '.sgb-area>.sgb-tk',
      touch: true,
      pick: el => (canDrag(el.dataset.id) ? { id: el.dataset.id } : null),
      over: dropSpot,
      drop: (what, to) => movePlot(what.id, to.pos)
    });
    A().bindDrag({
      from: '.sgb-area>.sgb-ghost',
      touch: true,
      pick: el => (canDrag(el.dataset.ghost.slice(0, el.dataset.ghost.lastIndexOf('|'))) ? { key: el.dataset.ghost } : null),
      over: (x, y) => {
        const spot = dropSpot(x, y);
        return spot && spot.to.pos != null ? spot : null;
      },
      drop: (what, to) => moveExtraPlot(what.key, to.pos)
    });
  }
  async function moveExtraPlot(key, n) {
    const [id, index] = [key.slice(0, key.lastIndexOf('|')), +key.slice(key.lastIndexOf('|') + 1)];
    const c = charOf(id);
    const list = extraList(c && c.extraPlot);
    if (!list[index] || list[index].n === n) return;
    const was = list[index].n;
    await A().set(
      path(id, 'extraPlot'),
      list.map((x, i) => (i === index ? Object.assign({}, x, { n }) : x))
    );
    A().sysLog(`${c.name} — 추가 플롯 ${was} → ${n}`, 'battle');
  }
