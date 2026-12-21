  /* ── 조각 06_order_edit.js — 행동 순서 손으로 고치기 · 카드 끌어 옮기기 ── */
  /* 12-21 망령 「웹툴쪽 조작 자유도도 개선해둬」: 행동 순서는 다시 계산만 됐다 — 진행하는 사람이 차례를 앞뒤로 옮기고 · 빼고 · 더할 수 있게.
     손으로 옮긴 차례에는 hand 표시를 달아, 남아 있는 동안은 스피드가 바뀌어도 저절로 다시 줄 세우지 않는다(resortOrder auto). 「순서 다시 계산」을 누르면 풀린다 */
  const handMoved = list => list.some(o => o && o.hand);
  /* 고친 순서를 적는다 — 지금 차례는 자리가 바뀌어도 같은 포켓몬을 가리킨다. 지금 차례를 뺐으면 그 자리에 온 다음 차례.
     nowAt = 지금 차례 자신을 옮겼을 때 그 새 자리 */
  async function saveOrder(next, text, nowAt) {
    const b = ctx().b;
    const at = +b.orderIdx || 0;
    const found = nowAt === undefined ? next.indexOf((b.order || [])[at]) : nowAt;
    await A().setMany([
      [['battle', 'order'], next],
      [['battle', 'orderIdx'], found >= 0 ? found : Math.min(at, Math.max(0, next.length - 1))]
    ]);
    A().sysLog(`【행동 순서 고침】 ${text}`, 'battle');
  }
  const turnName = o => (V(ctx(), (ctx().b.mons || {})[o.mid] || {}) || {}).name || o.name;
  function moveOrder(from, to) {
    const list = (ctx().b.order || []).slice();
    if (!ctx().mgr || from === to || !list[from] || to < 0 || to >= list.length) return Promise.resolve();
    const [one] = list.splice(from, 1);
    list.splice(to, 0, Object.assign({}, one, { hand: 1 }));
    return saveOrder(list, `${turnName(one)} — ${from + 1}번째 → ${to + 1}번째`, from === (+ctx().b.orderIdx || 0) ? to : undefined);
  }
  function dropOrder(at) {
    const list = (ctx().b.order || []).slice();
    const [one] = list.splice(at, 1);
    if (!ctx().mgr || !one) return Promise.resolve();
    return saveOrder(list, `${turnName(one)}의 ${at + 1}번째 차례를 뺐다`);
  }
  /* 더하는 차례는 「추가 행동」 꼴로 맨 뒤에 — 이미 행동한 포켓몬도 한 번 더 행동할 수 있다 */
  function addOrder(mid) {
    const slot = allEntered(ctx().b).find(s => s.mon.id === mid);
    if (!ctx().mgr || !slot) return Promise.resolve();
    const one = xactEnt(slot, '', '손으로 더함', { hand: 1 });
    return saveOrder((ctx().b.order || []).concat([one]), `${turnName(one)}의 차례를 맨 뒤에 더했다`);
  }
  function orderRowHtml(o, i, count, now) {
    const button = (act, text, label, off) =>
      `<button type="button" class="btn sm ghost" data-oe="${act}|${i}" aria-label="${esc(turnName(o))} ${label}" ${off ? 'disabled' : ''}>${text}</button>`;
    return `<div class="oerow ${o.side} ${i === now ? 'now' : i < now ? 'done' : ''}"><b>${i + 1}</b><span class="oename">${esc(turnName(o))}${o.xact ? ' <small class="dim">추가 행동</small>' : ''}${i === now ? ' <small>지금 차례</small>' : ''}</span>${button('up', '▲', '앞으로', !i)}${button('down', '▼', '뒤로', i === count - 1)}${button('drop', '×', '차례 빼기')}</div>`;
  }
  function openOrderEdit() {
    const c = ctx();
    if (!c.mgr) return;
    const list = c.b.order || [];
    const rows = list.map((o, i) => orderRowHtml(o, i, list.length, +c.b.orderIdx || 0)).join('');
    const adds = allEntered(c.b)
      .map(s => `<button type="button" class="btn sm" data-oe="add|${esc(s.mon.id)}">＋ ${esc(V(c, s.mon).name)}</button>`)
      .join('');
    const md = A().openModal(
      `<div class="mhead"><h2>행동 순서 고치기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="small dim" style="margin-bottom:8px">손으로 옮긴 차례가 있으면 스피드가 바뀌어도 저절로 다시 줄 세우지 않는다. 처음처럼 돌리려면 「순서 다시 계산」을 누른다.</div><div class="oelist">${rows || '<div class="dim small">차례가 없다</div>'}</div><div class="small dim" style="margin:10px 0 4px">맨 뒤에 차례 더하기</div><div class="row" style="gap:6px;flex-wrap:wrap">${adds}</div>`
    );
    md.querySelectorAll('[data-oe]').forEach(
      bt =>
        (bt.onclick = async () => {
          const [act, at] = bt.dataset.oe.split('|');
          if (act === 'add') await addOrder(at);
          else if (act === 'drop') await dropOrder(+at);
          else await moveOrder(+at, +at + (act === 'up' ? -1 : 1));
          openOrderEdit();
        })
    );
  }
  /* 카드 끌기(마우스): 벤치 → 에리어 = 등장 · 교대, 에리어 → 에리어 = 자리 바꾸기, 에리어 → 벤치 = 퇴장, 행동 순서 초상 → 다른 초상 = 차례 옮기기.
     하는 일은 단추와 같은 함수라 권한 · 고정 · 자리 규칙도 같다. 손가락으로는 화면 굴리기와 겹쳐 단추로 한다 */
  const dragMon = el => {
    const c = ctx();
    const m = (c.b.mons || {})[el.closest('[data-mon]').dataset.mon];
    return m && canEdit(c, m) && m.hp.cur > 0 ? m : null;
  };
  const areaAt = (x, y, side) => {
    const under = document.elementFromPoint(x, y);
    const box = under && under.closest(`.area.${side}[data-slot]`);
    return box ? { mark: box, to: { area: box.dataset.slot.slice(side.length + 1) } } : null;
  };
  const benchAt = (x, y, side) => {
    const under = document.elementFromPoint(x, y);
    const box = under && under.closest(`.bcol.${side}`);
    return box ? { mark: box, to: { bench: true } } : null;
  };
  function dropMon(mid, to) {
    const m = (ctx().b.mons || {})[mid];
    if (!m) return;
    if (to.bench) return action({ act: 'exitx', mid });
    if (m.entry) return m.entry === to.area ? null : areaSwap(mid, to.area);
    const c = ctx();
    if (simOn(c.b, m.tid) && ((+c.b.phase || 0) < 2 || m.pend)) return action({ act: 'pend', mid });
    return enterMon(mid, to.area);
  }
  let dragReady = false;
  function bindBattleDrag() {
    if (dragReady || !A().bindDrag) return;
    dragReady = true;
    const drop = (what, to) => dropMon(what.mid, to);
    A().bindDrag({
      from: '.bench .mon.small[data-mon]:not(.secret)',
      pick: el => (dragMon(el) ? { mid: el.dataset.mon, side: dragMon(el).side } : null),
      over: (x, y, what) => areaAt(x, y, what.side),
      drop
    });
    A().bindDrag({
      from: '.area .mon.big[data-mon]>.pic',
      pick: el => (dragMon(el) ? { mid: el.parentElement.dataset.mon, side: dragMon(el).side } : null),
      over: (x, y, what) => areaAt(x, y, what.side) || benchAt(x, y, what.side),
      drop
    });
    A().bindDrag({
      from: '.ostrip>.ocard',
      pick: el => (ctx().mgr ? { from: +el.dataset.i } : null),
      over: (x, y) => {
        const under = document.elementFromPoint(x, y);
        const card = under && under.closest('.ostrip>.ocard');
        return card ? { mark: card, to: +card.dataset.i } : null;
      },
      drop: (what, to) => moveOrder(what.from, to)
    });
  }
