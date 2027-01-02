  /* ── 조각 11_modal_start.js — 모달 · 시작 ── */
  /* ---------- 모달 ---------- */
  function openModal(html) {
    closeModal();
    const bg = document.createElement('div');
    bg.className = 'modalbg';
    bg.innerHTML = `<div class="modal">${html}</div>`;
    document.body.appendChild(bg);
    bg.addEventListener('click', e => {
      if (e.target === bg) closeModal();
    });
    bg.querySelectorAll('[data-x]').forEach(b => (b.onclick = closeModal));
    return bg.firstElementChild;
  }
  function closeModal() {
    document.querySelectorAll('.modalbg').forEach(x => x.remove());
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });

  /* 이름으로 기본 초상 찾기: 그림이 따로 없으면 같은 이름의 로스터 트레이너 → 포켓몬 → 관계도 노드의 그림을 쓴다 */
  /* 11-30 망령 「포켓몬 도감/데이터 애널라이저처럼 해석 기능의 이름을 바꿀 수 있게」: 방마다 rp.dexName — 단추 · 창 · 로그에 쓰는 이름만 바꾼다 (판정 · 포텐셜 글은 그대로)
    「트레이너가 개별로도 바꿀 수 있게」: tid 를 주면 그 트레이너(roster)의 dexName 이 먼저 */
  function dexName(short, tid) {
    const t = tid ? ((ST.state.roster || {}).trainers || {})[tid] : null;
    const n = String((t && t.dexName) || (ST.state.rp || {}).dexName || '').trim();
    return n || (short ? '도감' : '포켓몬 도감');
  }
  function portraitOf(name, img) {
    if (img) return img;
    if (!name) return '';
    const ro = ST.state.roster || {};
    const t = Object.values(ro.trainers || {}).find(x => x.name === name);
    if (t && t.image) return t.image;
    const m = Object.values(ro.mons || {}).find(x => x.name === name && x.image);
    if (m) return m.image;
    const n = Object.values((ST.state.graph || {}).nodes || {}).find(x => x.name === name && x.img);
    if (n) return n.img;
    /* 11-29 엑스트라(rp.extras · rp_ui openExtras): 이름 붙여 쓰는 실루엣 인물 */
    const ex = Object.values((ST.state.rp || {}).extras || {}).find(x => x.name === name);
    return ex ? ex.img || `img/extra/${ex.type}.webp` : '';
  }
  window.OM_APP = {
    askOk,
    resync,
    dexName,
    renderRoom,
    chatSty,
    logSecs,
    logHides,
    renderLog,
    relog,
    openClearLog,
    itemBanWhy,
    itemOk,
    flush,
    setNow,
    openAddMon,
    bindDrag,
    undoLast,
    redoLast,
    openUndoList,
    ensure,
    loadScript,
    seatCanLoad,
    raidInit,
    twoAble,
    twoPids,
    twoApply,
    twoPickOf,
    pickSlot,
    setPicks,
    twoLabel,
    cycleTwo,
    teamOf,
    teamPicks,
    mainOut,
    mainOutText,
    sitsOut,
    setTeam,
    setOrderKind,
    TWO_TITLE,
    acctKey,
    ACCT,
    presList,
    gmLead,
    logEditsIn,
    dupItems,
    dupItemText,
    logFill,
    pollWhispers,
    bchOpen,
    selfLog,
    splitLog,
    contactOf,
    fontCss,
    UI,
    UI_DEF,
    UI_FONTS,
    UI_HEADS,
    applyUi,
    setAlarm,
    openRoomSettings,
    ST,
    set,
    setMany,
    setDiff,
    diffOps,
    sysLog,
    openModal,
    closeModal,
    toast,
    typeChip,
    renderScene,
    cleanupTrainer,
    openMon,
    openLoadParty,
    openTeamPor,
    canTeamPor,
    bindSide,
    perMatchMax,
    uniqHome,
    carryOps,
    matchOf,
    matchOps,
    coBackOps,
    emptyBattleOps,
    wildUsesHTML,
    loadFromRoster,
    encounter,
    loadMaker,
    loadMakerParty,
    unloadTrainer,
    openHatch,
    esc,
    portraitOf,
    alarm,
    isMineLog,
    flashTitle,
    isTwin: () => PRES.twin,
    online: s => !!s && Object.values(PRES.who).some(v => v.role === 'seat' && v.seat === s && presAlive(v, Date.now())),
    get view() {
      return VIEW;
    },
    goView: v => {
      VIEW = v || scene();
      renderScene();
    },
    set view(v) {
      VIEW = v;
    }
  };
  route();
})();

/* 11-11 망령 「채팅 칠 때 자동완성 이상한 것들 뜨는 거 안 뜨게」: 브라우저 입력 기록 자동완성 — 글 입력칸은 모두 끈다 (로그인처럼 autocomplete 를 따로 적어 둔 칸은 그대로) */
(() => {
  const off = t => {
    if (t && t.tagName === 'INPUT' && /^(text|search|)$/i.test(t.getAttribute('type') || '') && !t.hasAttribute('autocomplete'))
      t.setAttribute('autocomplete', 'off');
  };
  document.addEventListener('focusin', e => off(e.target), true);
  document.addEventListener('pointerdown', e => off(e.target), true);
})();
