  /* ── 조각 11_events.js — render · 누르기 ── */
  function render(el) {
    if (!el.querySelector(':scope > .sgb')) {
      el.innerHTML = `<div class="sgb"><div class="sgb-bar"></div><div class="sgb-spk"></div><div class="sgb-main"><div class="sgb-side"></div><div class="sgb-area"><div class="sgb-cols">${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<div class="sgb-col sgc${n}"><b>${n}</b></div>`).join('')}</div><div class="sgb-saybox"></div><div class="sgb-wait">플롯 전 대기</div></div></div><div class="sgb-row"></div><div class="sgb-plots"></div></div>`;
      ROOT = el.querySelector('.sgb');
      ROOT.addEventListener('click', onClick);
      ROOT.addEventListener('change', onChange);
      ROOT.addEventListener('input', onInput);
    }
    draw();
    loadMine();
    if (isGm()) loadSceneTables(false);
    if (!X())
      A()
        .ensure('sgdb')
        .then(draw, () => {});
  }

  /* ----- 누르기 ----- */
  /* 12-01 16:38 망령 「포트 말고 뭐 빈칸 아무거나 클릭해도 한장 요약 가게」: 내 닌자 카드는 단추가 아닌 빈 곳을 눌러도 요약이 열린다(상태이상 칩은 말풍선이라 뺀다) */
  /* 12-01 17:03 망령 「GM은 토큰을 클릭하는걸로 화자를 바꿀 수 있으면」: 플롯 칸의 토큰을 누르면 그 닌자(같은 이름의 인물 화자)로 말한다 — GM 만 */
  function speakAs(id) {
    const c = charOf(id);
    if (!c || !isGm()) return;
    window.OM_RP_UI.setSpeaker('npc:' + c.name, ROOT);
    A().toast(`화자: ${c.name}`);
  }
  /* 12-13 (웹툴 피드백) 「씬 오픈 옆에 있는 굴림/대화 버튼을 눌러도 반응이 없네요」: RP 아래 띠의 굴림 · 대화는 포켓몬 트레이너를 찾다 아무것도 못 했다.
     내 닌자 = 앉은 자리의 닌자, GM 은 지금 화자로 고른 닌자. 굴림 = 그 닌자의 판정 창, 대화 = 그 닌자로 말하기(채팅 칸에 초점) */
  function myNinja() {
    if (A().ST.seat && charOf(A().ST.seat)) return charOf(A().ST.seat);
    if (!isGm()) return null;
    const as = String(A().ST.chatAs || '');
    return chars().find(c => as === 'npc:' + c.name || as === 'as:' + c.name) || null;
  }
  function rpAct(k) {
    const c = myNinja();
    if (!c)
      return A().toast(
        isGm() ? '화자를 닌자로 고르거나, 닌자 카드의 「판정」을 눌러요' : '내 닌자가 아직 방에 없어요 — GM 에게 닌자 불러오기를 부탁해요'
      );
    if (k === 'roll') return openJudge(c.id);
    if (isGm()) return window.OM_RP_UI.speakAs('npc:' + c.name);
    const ci = document.getElementById('chatIn');
    if (ci) ci.focus({ preventScroll: true });
    return A().toast(`${c.name}(으)로 말해요`);
  }
  function clickCard(e) {
    const token = e.target.closest('.sgb-tk');
    if (token) return speakAs(token.dataset.id);
    const card = e.target.closest('[data-cardsum]');
    if (card && !e.target.closest('.sgb-hen')) openSummary(card.dataset.cardsum);
  }
  function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return clickCard(e);
    const D = b.dataset;
    if (D.load != null) return openLoad();
    if (D.reveal != null) return reveal();
    if (D.rend != null) return roundEnd();
    if (D.next != null) return nextRound(false);
    if (D.heldgo != null) return releaseHeld();
    if (D.heldlist != null) return openHeld();
    if (D.roundpick != null) return openRound();
    if (D.hand) return openHand(D.hand);
    if (D.acted) return setActed(D.acted, !charOf(D.acted).acted);
    if (D.planopen != null) return openPlan();
    if (D.epilogue != null) return openEpilogue();
    if (D.cyclepick != null) return openCycle();
    if (D.sceneowner != null) return openSceneOwner();
    if (D.sceneend != null) return endScene();
    if (D.scenepick != null) return openScenePicker();
    if (D.sum) return openSummary(D.sum);
    if (D.judgeopen) return openJudge(D.judgeopen);
    if (D.henpick) return openHenPicker(D.henpick);
    if (D.dock) {
      ACT_VIEW.dockId = D.dock;
      return draw();
    }
    if (D.fieldpick != null) return openFieldPicker();
    if (D.regpick != null) return nextReg();
    if (D.yoma) return openYoma(D.yoma);
    if (D.control) return openControl(D.control);
    if (D.boss) return nextBoss(D.boss);
    if (D.waveoff) return clearWave(D.waveoff);
    if (D.waveout) return waveDropOut(D.waveout);
    if (D.waveskip) return toggleWaveSkip(D.waveskip);
    if (D.selfhurt) return openSelfHurt(D.selfhurt);
    if (D.hurtcancel) return cancelHurt(...D.hurtcancel.split('|'));
    if (D.modpick) return openModPicker(D.modpick);
    if (D.moddel) return clearJudgeMod(...D.moddel.split('|'));
    if (D.infodel) return dropInfo(...D.infodel.split('|'));
    if (D.recall) return openRecall(D.recall);
    if (D.emopick) {
      const [id, name] = D.emopick.split('|');
      return pickEmotion(id, name);
    }
    if (D.stagemod) {
      const [id, step] = D.stagemod.split('|');
      return giveStageMod(id, +step);
    }
    if (D.emomod) {
      const [id, otherId] = D.emomod.split('|');
      return sendEmoMod(id, otherId);
    }
    if (D.act) return loadMods().then(() => openAct(...D.act.split('|')));
    if (D.evade) return evade(D.evade, (b.parentElement.querySelector('[data-evademod]') || {}).value);
    if (D.shot) return openShot(D.shot);
    if (D.hurt) return openHurt(D.hurt);
    if (D.fall) return charOf(D.fall).lastStrike ? loadMods().then(() => openAct(D.fall, 'ninpo')) : openFall(D.fall);
    if (D.break) return breakOugi(D.break);
    if (D.insight) return insight(D.insight);
    if (D.ougigo != null) {
      const now = meta().ougiNow;
      return A()
        .setMany(ougiNextOps())
        .then(() => ougiEffect(now));
    }
    if (D.ougidrop != null) return dropOugiWait();
    if (D.end != null)
      return A()
        .askOk('전투를 끝낼까요? 라운드와 속도 칸이 처음으로 돌아가요.', '전투 끝', '그만')
        .then(yes => yes && nextRound(true));
    if (D.ghostdel) return dropExtraPlot(D.ghostdel);
    if (D.plotx) {
      const [id, n] = D.plotx.split('|');
      return addExtraPlot(id, +n);
    }
    if (D.plotxdel) {
      const [id, index] = D.plotxdel.split('|');
      return dropExtraPick(id, +index);
    }
    if (D.plot) {
      const [id, n] = D.plot.split('|');
      MY.plots[id] = +n;
      return draw();
    }
    if (D.plotgo) return ready(D.plotgo) ? A().set(['ready', D.plotgo], null) : submitPlot(D.plotgo);
    /* 12-01 19:20 망령 「부위 대미지 입었을 때랑 회복했을 때 로그가 나왔으면」: 칸을 손으로 눌러 바꾼 것도 기록에 남긴다(자동으로 든 대미지 · 병량환은 원래 남는다) */
    if (D.life) {
      const [id, f] = D.life.split('|');
      const c = chars().find(x => x.id === id);
      const back = (c.life || {})[f] === false;
      A().sysLog(`${c.name} — ${f} ${back ? '회복' : '잃음'} (칸을 눌러 바꿈)`, 'battle');
      return A().set(path(id, 'life', f), back ? null : false);
    }
    if (D.exlost) {
      const [id, i] = D.exlost.split('|');
      const c = chars().find(x => x.id === id);
      const lost = +c.exLost || 0;
      const back = +i >= (+c.ex || 0) - lost;
      A().sysLog(`${c.name} — 추가 생명력 1 ${back ? '회복' : '잃음'} (칸을 눌러 바꿈)`, 'battle');
      return A().set(path(id, 'exLost'), back ? lost - 1 : lost + 1);
    }
    if (D.heninfo != null) {
      const d = henOf(D.heninfo);
      return A().toast(`${d.icon || ''} ${D.heninfo} — ${d.fx || '효과 글이 없어요'}${d.cure ? ` (회복 《${d.cure}》)` : ''}`);
    }
    if (D.hdel) {
      const [id, index] = D.hdel.split('|');
      return removeHencho(id, +index);
    }
    if (D.item) return changeItem(...D.item.split('|'));
    if (D.itemuse) return useItem(...D.itemuse.split('|'));
    if (D.itemadd) return openItemAdd(D.itemadd);
    if (D.cardshow) {
      const c = chars().find(x => x.id === D.cardshow);
      return A().set(path(D.cardshow, 'card'), CARD_ORDER[(CARD_ORDER.indexOf(c.card || '') + 1) % CARD_ORDER.length] || null);
    }
    if (D.size) {
      const c = chars().find(x => x.id === D.size);
      return A().set(path(D.size, 'size'), SIZE_ORDER[(SIZE_ORDER.indexOf(c.size || '') + 1) % SIZE_ORDER.length] || null);
    }
    if (D.bench) return toggleBench(D.bench);
    if (D.out) {
      const c = chars().find(x => x.id === D.out);
      A().setMany([
        [path(D.out, 'out'), !c.out],
        [path(D.out, 'dead'), null],
        [path(D.out, 'lastStrike'), null],
        ...(c.out ? [] : followerOutOps(D.out))
      ]);
      return A().sysLog(`${c.name} — ${c.out ? '전투에 복귀' : '탈락'}`, 'battle');
    }
    if (D.rm)
      return A()
        .askOk('이 닌자를 방에서 뺄까요?', '빼기', '그만')
        .then(yes => yes && A().set(['battle', 'trainers', D.rm], null));
  }
  function onChange(e) {
    const t = e.target;
    const D = t.dataset;
    if (D.pos != null) return movePlot(D.pos, t.value === '' ? null : +t.value);
  }
  function onInput(e) {
    const D = e.target.dataset;
    if (D.plotxnote == null) return;
    const [id, index] = D.plotxnote.split('|');
    noteExtraPick(id, +index, e.target.value);
  }

  if (window.OM_APP) bindTokenDrag();
  return {
    render,
    afterUndo,
    rpBar,
    myScene,
    logCard,
    seatNinjas,
    ninjaEntry,
    pullStands,
    syncStands,
    watchAsks,
    rpAct,
    renderSheets,
    renderHall,
    renderCycles
  };
})();
/* 12-14 전체 검토: 채팅 창이 이 모듈보다 먼저 그려지면(새로고침 직후) 판정 줄이 카드가 아니라 글로만 나왔다 — 모듈이 오면 한 번 다시 그린다 */
if (window.OM_APP && window.OM_APP.relog && window.OM_APP.ST.room) window.OM_APP.relog();
