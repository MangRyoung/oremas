  /* ── 조각 14_events.js — 그리기 · 누르기 · 내보내기 ── */
  /* 화면 칸 하나를 만들어 두고 계속 쓴다 — 다시 그려도 누르기를 한 번만 단다 */
  function ownPane(el, pane, className) {
    if (pane && pane.parentElement === el) return pane;
    const fresh = document.createElement('div');
    fresh.className = className;
    fresh.addEventListener('click', onClick);
    fresh.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.matches('article[data-do]')) onClick(e);
    });
    el.replaceChildren(fresh);
    return fresh;
  }
  function render(el) {
    ROOT = ownPane(el, ROOT, 'kgr');
    draw();
    boot().then(draw);
  }
  /* 다시 그려도 손패 · 왼쪽 줄을 내려 둔 자리는 그대로 */
  const SCROLLS = ['.kgr-cards', '.kgr-side', '.kgr-field'];
  function draw() {
    drawRp();
    drawSheets();
    if (!ROOT || !ROOT.isConnected) return;
    if (!isReady()) {
      ROOT.innerHTML = '<div class="empty">전투지대를 펼치는 중이에요…</div>';
      return;
    }
    if (VIEW.aim && (!charOf(VIEW.aim.by) || meta().act)) VIEW.aim = null;
    const was = SCROLLS.map(name => ROOT.querySelector(name)).map(el => (el ? [el.scrollTop, el.scrollLeft] : [0, 0]));
    const over = meta().act ? stageHtml() : lawHtml();
    const rocks = VIEW.rocks
      ? `<div class="kgr-rocktip">마스를 누르면 장애물이 놓이거나 사라져요 ${button('다 놓았어요', ['rocksoff'], 'btn xs pri')}</div>`
      : '';
    ROOT.innerHTML = `${railHtml()}<div class="kgr-main"><aside class="kgr-side">${sideHtml()}</aside><div class="kgr-field">${rocks}${mapHtml()}${over ? `<div class="kgr-over ${stageUp() ? 'up' : ''}">${over}</div>` : ''}</div></div>${VIEW.aim ? aimHtml() : handHtml()}`;
    SCROLLS.forEach((name, i) => {
      const el = ROOT.querySelector(name);
      if (el) [el.scrollTop, el.scrollLeft] = was[i];
    });
  }

  /* 겨루는 사람들이 판 아래쪽에 있으면 무대를 위로 올려 가리지 않는다 */
  function stageUp() {
    const now = meta().act;
    if (!now) return false;
    const spots = [now.by, ...Object.keys(now.to)].map(charOf).filter(c => c && c.pos);
    return sumOf(spots.map(c => c.pos.y)) > ((mapOf().h - 1) / 2) * spots.length;
  }
  function aimPay(index) {
    const { pay } = VIEW.aim;
    pay.idx = pay.idx.includes(+index) ? pay.idx.filter(i => i !== +index) : pay.idx.concat(+index);
    draw();
  }
  const DO = {
    load: openLoad,
    map: openMap,
    law: openLaw,
    'settle-all': openSettle,
    start: startBattle,
    next: nextPhase,
    stop: stopBattle,
    pick: clickToken,
    menu: openMenu,
    cell: clickCell,
    token: clickToken,
    conddel: (id, i) => toggleCond(charOf(id), charOf(id).cond[+i].n),
    handtab: name => {
      VIEW.tab = name;
      draw();
    },
    judge: id => openJudge(id),
    settle: id => settleRoll(charOf(id), charOf(id).roll),
    swap: openSwap,
    burn: openBurn,
    feel: openFeel,
    gift: openGift,
    extra: (id, by) => A().set(path(id, 'extra'), Math.max(0, (+charOf(id).extra || 0) + +by) || null),
    wait: waitTurn,
    endturn: endTurnOf,
    use: useTalent,
    card: openCard,
    item: useItem,
    weapon: (id, i) => startAim(charOf(id), weaponAim(charOf(id), i)),
    foeatk: (id, i) => startAim(charOf(id), foeAim(charOf(id), i)),
    foeuse: useFoeSkill,
    aimoff: () => {
      VIEW.aim = null;
      draw();
    },
    aimgo: fireAim,
    aimmode: i => {
      VIEW.aim.mode = +i;
      applyMode(charOf(VIEW.aim.by), VIEW.aim);
      draw();
    },
    aimweapon: i => {
      VIEW.aim.weapon = +i;
      applyMode(charOf(VIEW.aim.by), VIEW.aim);
      draw();
    },
    aimmod: (key, by) => {
      VIEW.aim.mod[key] += +by;
      draw();
    },
    aimpay: aimPay,
    aimwild: () => {
      const { pay, by } = VIEW.aim;
      pay.extra = (pay.extra + 1) % ((+charOf(by).extra || 0) + 1);
      draw();
    },
    defend,
    cut: (id, by) => A().set(at('act', 'to', id, 'cut'), Math.max(0, (+meta().act.to[id].cut || 0) + +by)),
    power: rollPower,
    apply: applyAct,
    dropact: () => A().set(at('act'), null),
    lawroll: lawRoll,
    lawstep: lawStep,
    lawbreak: () => lawEnd('broken'),
    lawerase: () =>
      A().setMany([
        [at('law', 'stage'), 'erase'],
        [at('law', 'tries'), null]
      ]),
    lawoff: () => A().set(at('law'), null),
    scene: openScene,
    sceneput: id => A().set(at('scene', 'in', id), (scene().in || {})[id] ? null : true),
    enter: enterScene,
    leave: id => A().set(at('scene', 'in', id), null),
    save: saveToNote,
    gohand: id => {
      VIEW.pick = id;
      A().goView('battle');
    },
    rocksoff: () => {
      VIEW.rocks = false;
      draw();
    }
  };
  function onClick(e) {
    const hit = e.target.closest('[data-do]');
    if (!hit || hit.disabled) return;
    const [name, ...rest] = hit.dataset.do.split('|');
    DO[name](...rest);
  }
  /* 대사창의 「판정」 단추 — 내 캐릭터의 판정 창을 연다 */
  function rpAct(kind) {
    const c = handOwner();
    if (!c || !canEdit(c.id)) return A().toast('아직 내 캐릭터가 방에 없어요');
    if (kind === 'roll') return openJudge(c.id);
    if (isGm()) return window.OM_RP_UI.speakAs('npc:' + c.name);
    const input = document.getElementById('chatIn');
    return input && input.focus({ preventScroll: true });
  }
  /* RP 아래 띠의 내 캐릭터 칸 */
  function meInfo(id) {
    const c = charOf(id);
    return c && { name: c.name, image: c.img, status: `생명력 ${hpOf(c)}/${c.hpMax} · 영문 ${markOf(c)}` };
  }
  /* 세션 노트에서 그 사람의 스탠딩을 다시 받는다 */
  async function pullStands(id) {
    const x = (await sheetList()).find(one => one.id === id || id.startsWith(one.id + '-'));
    if (!x) throw new Error('세션 노트에서 시트를 찾지 못했어요');
    await A().setMany([
      [['battle', 'trainers', id, 'stands'], x.stands],
      [['battle', 'trainers', id, 'image'], x.image]
    ]);
    return x.stands.length;
  }

  return { render, rpBar, rpAct, meInfo, logCard, renderSheets, seatList, seatEntry, pullStands };
})();
/* 채팅이 이 모듈보다 먼저 그려졌으면 카드가 글로만 나와 있다 — 온 뒤에 한 번 다시 그린다 */
if (window.OM_APP && window.OM_APP.relog && window.OM_APP.ST.room)
  window.OM_KG_UI_READY = window.OM_APP.ensure('kgart').then(() => window.OM_APP.relog());
