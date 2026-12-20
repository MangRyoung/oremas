  /* ── 조각 04_reroll.js — 다시 굴림 묻기: 신통환 · 둔갑부 ── */
  /* 12-01 망령 「응」(판정을 굴린 직후 쓸 수 있는 사람 화면에 「다시 굴릴까요」를 띄우고, 그동안 결과 적용을 멈춘다):
     굴린 쪽이 방에 물음을 적는다(battle.sg.ask {t, id, tag, line, who:{닌자:닌구}}).
     답은 그 닌자 칸에(battle.trainers.<id>.sg.rr {t, a:'use'|'pass'} — 자리 PL 이 쓸 수 있는 곳). 쓰는 쪽 화면이 닌구를 하나 줄인다.
     굴린 쪽은 누가 쓰거나 모두 넘길 때까지 기다린다 — REROLL_WAIT 가 지나거나 GM 이 「기다리지 않기」를 누르면 넘긴 것으로 친다 */
  const REROLL_WAIT = 40000;
  /* 12-01 18:28 망령 「신통환은 소유자 판정 실패했을때 물어보는 정도가 적절 · 둔갑부는 일일히 다 물어보면 밑도끝도 없어」:
     묻는 것은 신통환을 가진 본인뿐이고, 판정이 실패(펌블 포함)했을 때만(judge 가 가린다). 둔갑부는 묻지 않는다 — 쓸 사람이 소지품에서 눌러 쓴다(아래 redoJudge) */
  function rerollers(id) {
    const c = charOf(id);
    return withBasics(c.items).some(it => it.n === '신통환' && +it.c > 0) ? { [id]: '신통환' } : {};
  }
  const canReroll = id => Object.keys(rerollers(id)).length > 0;
  const rerollAnswer = (ask, nid) => {
    const rr = charOf(nid).rr;
    return rr && rr.t === ask.t ? rr.a : '';
  };
  async function askReroll(id, tag, line) {
    const who = rerollers(id);
    const names = Object.keys(who);
    if (!names.length) return false;
    const ask = { t: Date.now(), id, tag, line, who };
    await A().set(['battle', 'sg', 'ask'], ask);
    let used = '';
    while (!used && Date.now() - ask.t < REROLL_WAIT) {
      await new Promise(done => setTimeout(done, 300));
      if ((meta().ask || {}).t !== ask.t) break;
      used = names.find(nid => rerollAnswer(ask, nid) === 'use') || '';
      if (!used && names.every(nid => rerollAnswer(ask, nid))) break;
    }
    await A().setMany([[['battle', 'sg', 'ask'], null]].concat(names.filter(nid => charOf(nid).rr).map(nid => [path(nid, 'rr'), null])));
    return !!used;
  }
  async function answerReroll(nid, use) {
    const ask = meta().ask;
    if (!ask || !ask.who[nid] || rerollAnswer(ask, nid)) return;
    if (use)
      await spendItem(
        nid,
        withBasics(charOf(nid).items).findIndex(it => it.n === ask.who[nid])
      );
    await A().set(path(nid, 'rr'), { t: ask.t, a: use ? 'use' : 'pass' });
  }
  /* 물음 카드 — 화면 구석에 뜬다(다른 창을 막지 않게 창이 아니라 카드로). 내가 맡은 닌자(자리 PL · 아무도 안 앉은 닌자는 GM)의 답 단추, 나머지는 누구를 기다리는지 */
  function rerollCardHtml(ask) {
    const waiting = Object.keys(ask.who).filter(nid => !rerollAnswer(ask, nid));
    const rows = waiting
      .filter(plotter)
      .map(
        nid =>
          `<div class="sgb-askrow"><b>${esc(charOf(nid).name)}</b><button type="button" class="btn pri" data-rruse="${esc(nid)}">${esc(ask.who[nid])} 쓰기</button><button type="button" class="btn ghost" data-rrpass="${esc(nid)}">안 쓰기</button></div>`
      )
      .join('');
    const others = waiting.filter(nid => !plotter(nid)).map(nid => charOf(nid).name);
    const wait = others.length ? `<div class="sgb-note">답을 기다리는 중: ${esc(others.join(' · '))}</div>` : '';
    const skip = isGm() ? '<button type="button" class="btn ghost" data-rrskip>기다리지 않기</button>' : '';
    return `<div class="sgb-askhead">다시 굴릴까요</div><div class="sgb-asktag">${esc(ask.tag)}</div><div class="sgb-askline">${esc(ask.line)}</div>${rows}${wait}${skip}`;
  }
  function clickReroll(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.rruse) answerReroll(b.dataset.rruse, true);
    if (b.dataset.rrpass) answerReroll(b.dataset.rrpass, false);
    if (b.dataset.rrskip != null) A().set(['battle', 'sg', 'ask'], null);
  }
  function drawReroll() {
    const ask = meta().ask;
    const live = ask && ask.who && Date.now() - ask.t < REROLL_WAIT + 5000;
    let card = document.getElementById('sgbAsk');
    if (!live) return card && card.remove();
    if (!card) {
      card = document.createElement('div');
      card.id = 'sgbAsk';
      card.className = 'sgb-ask';
      card.addEventListener('click', clickReroll);
      document.body.appendChild(card);
    }
    card.innerHTML = rerollCardHtml(ask);
  }
  /* 12-01 18:28 망령 「판정직후 사용 누르면 기존 판정 결과를 되돌리고 리롤 시키게 해」: 판정을 굴리기 직전의 모습(REDO_KEYS · REDO_ROOM — 생명력 · 상태이상 · 걸린 대미지 · 회피 대기 · 정보 · 감정 …)을
     굴린 쪽 화면이 기억해 두고(REDO), 방에는 「가장 최근 판정」만 적는다(battle.sg.lastJudge {t, id, tag, round}). 신통환 · 둔갑부를 누르면 그 모습으로 되돌린 뒤 판정과 뒤따르는 처리를 다시 한다.
     누른 쪽과 굴린 쪽 화면이 다르면 방에 청을 적고(battle.sg.redo) 굴린 쪽 화면이 받아 처리한다 — REDO_ANSWER 안에 답이 없으면 못 되돌렸다고 알린다.
     소지품(쓴 닌구가 돌아오면 안 된다) · 행동 끝 표시 · 자리(플롯)는 되돌리지 않는다. 채팅에 적힌 줄은 남고 「↩ 되돌림」 줄이 붙는다 */
  const REDO_KEYS = [
    'life',
    'exLost',
    'hencho',
    'locks',
    'hurt',
    'shot',
    'pend',
    'emo',
    'emoPick',
    'emoMod',
    'stageMod',
    'recallMod',
    'recalled',
    'wave',
    'waveSkip',
    'slump',
    'yoma',
    'forms',
    'taint',
    'info',
    'cost',
    'usedNin',
    'out',
    'dead',
    'lastStrike'
  ];
  /* 19:20 방 시험: 굴린 닌자 자신의 탈락 · 사망 · 최후의 일격 표시는 되돌리지 않는다 — 최후의 일격으로 쓴 공격을 다시 굴려도 죽은 채로 남게 */
  const REDO_OWN = ['out', 'dead', 'lastStrike'];
  const REDO_ROOM = ['held', 'know', 'peek', 'ougiNow', 'ougiWait', 'used'];
  const REDO_ITEMS = ['신통환', '둔갑부'];
  const REDO_LIMIT = 180000;
  const REDO_ANSWER = 4000;
  let REDO = null;
  const pickKeys = (from, keys) => JSON.parse(JSON.stringify(Object.fromEntries(keys.map(k => [k, from[k] == null ? null : from[k]]))));
  async function noteJudge(id, tag, again) {
    const keysOf = c => (c.id === id ? REDO_KEYS.filter(k => !REDO_OWN.includes(k)) : REDO_KEYS);
    const ninjas = Object.fromEntries(chars().map(c => [c.id, pickKeys(c, keysOf(c))]));
    REDO = { t: Date.now(), again, snap: { room: pickKeys(meta(), REDO_ROOM), ninjas } };
    await A().set(['battle', 'sg', 'lastJudge'], { t: REDO.t, id, tag, round: round() });
    return REDO.t;
  }
  function restoreOps(snap) {
    const changed = (now, then) => JSON.stringify(now == null ? null : now) !== JSON.stringify(then);
    const room = REDO_ROOM.filter(k => changed(meta()[k], snap.room[k])).map(k => [['battle', 'sg', k], snap.room[k]]);
    const ninjas = chars()
      .filter(c => snap.ninjas[c.id])
      .flatMap(c =>
        Object.keys(snap.ninjas[c.id])
          .filter(k => changed(c[k], snap.ninjas[c.id][k]))
          .map(k => [path(c.id, k), snap.ninjas[c.id][k]])
      );
    return room.concat(ninjas);
  }
  /* 닌구를 쓰기 전에 가린다 — 쓸 수 없으면 까닭 글(닌구를 줄이지 않는다) */
  function redoBlock(id, item) {
    const last = meta().lastJudge;
    if (!last || last.round !== round() || Date.now() - last.t > REDO_LIMIT) return '방금 굴린 판정이 없어요 (판정 직후 3분 안에만 써요)';
    if (item === '신통환' && last.id !== id) return '신통환은 내가 방금 굴린 판정에만 써요';
    if (item === '둔갑부' && last.id === id) return '둔갑부는 다른 닌자가 방금 굴린 판정에만 써요';
    return '';
  }
  /* cancel = 다시 굴리지 않고 되돌리기만(판정 취소) */
  async function runRedo(why, dice, cancel) {
    const redo = REDO;
    REDO = null;
    await A().setMany(restoreOps(redo.snap).concat([[['battle', 'sg', 'redo'], null]]));
    const how = cancel ? '판정을 없던 일로 해요' : dice ? `주사위를 ${dice.join(' · ')}(으)로 바꿔요` : '다시 굴려요';
    A().sysLog(`↩ ${meta().lastJudge.tag} — 판정 결과를 되돌리고 ${how} (${why})`, 'battle');
    if (cancel) return A().set(['battle', 'sg', 'lastJudge'], null);
    return redo.again(why, dice);
  }
  /* dice 를 주면 다시 굴리지 않고 그 눈으로 판정을 다시 한다(주사위 바꾸기) */
  async function redoJudge(id, why, dice, cancel) {
    const last = meta().lastJudge;
    if (REDO && REDO.t === last.t) return runRedo(why, dice, cancel);
    await A().set(['battle', 'sg', 'redo'], { t: last.t, why, dice: dice || null, cancel: !!cancel });
    setTimeout(() => {
      if ((meta().redo || {}).t !== last.t) return;
      A().set(['battle', 'sg', 'redo'], null);
      A().toast('굴린 쪽 화면이 답하지 않아 되돌리지 못했어요 — GM 이 손으로 처리해 주세요');
    }, REDO_ANSWER);
  }
  function watchRedo() {
    const asked = meta().redo;
    if (asked && REDO && REDO.t === asked.t) runRedo(asked.why, asked.dice, asked.cancel);
  }
  /* 12-19 시노비 피드백 「오의파훼 주사위를 취소하는 기능」: 판정 카드의 「↩ 취소」 — 가장 최근 판정(같은 라운드 · 3분 안)을 굴리기 전 모습으로 되돌린다.
     오의 파훼면 파훼 전의 오의 대기(ougiNow)로, 대미지 · 상태이상 · 회피 대기도 함께 돌아온다. 주사위 바꾸기와 같은 길(redoJudge)이고 다시 굴리지는 않는다 */
  async function cancelJudge(t) {
    const last = meta().lastJudge;
    if (!isGm() && !(last && mine(last.id))) return A().toast('판정 취소는 GM 과 그 닌자를 다루는 사람만 할 수 있어요');
    if (!last || String(last.t) !== String(t) || last.round !== round() || Date.now() - last.t > REDO_LIMIT) {
      return A().toast('판정 취소는 방금 굴린 판정만 할 수 있어요 (가장 최근 판정 · 3분 안)');
    }
    if (!(await A().askOk(`${last.tag}\n이 판정을 취소할까요? 판정 뒤에 생긴 일(대미지 · 파훼 · 상태이상 …)도 되돌려요.`, '취소하기', '그만')))
      return;
    const who = isGm() ? 'GM' : (charOf(A().ST.seat) || {}).name || 'PL';
    redoJudge(last.id, who + ' 취소', null, true);
  }
  /* 12-01 19:05 망령 「주사위 클릭하면 변경할 수 있게」: 판정 카드의 주사위를 누르면 눈(1~6)을 고르는 창 — 고르면 그 판정의 결과를 되돌리고 바꾼 눈으로 다시 판정한다(뒤 처리까지 · redoJudge).
     닌구와 같은 틀이라 방에서 가장 최근 판정 · 같은 라운드 · REDO_LIMIT 안에서만. GM 과 자리에 앉은 PL 이 누를 수 있다. 카드는 채팅 어디에나 뜨므로 문서에 한 번만 단다 */
  function openDie(card) {
    const [t, index, a, b] = card.split('|');
    const last = meta().lastJudge;
    if (!isGm() && !A().ST.seat) return A().toast('주사위는 GM 과 자리에 앉은 사람만 바꿀 수 있어요');
    if (!last || String(last.t) !== t || last.round !== round() || Date.now() - last.t > REDO_LIMIT) {
      return A().toast('주사위는 방금 굴린 판정만 바꿀 수 있어요 (가장 최근 판정 · 3분 안)');
    }
    const faces = [1, 2, 3, 4, 5, 6]
      .map(n => `<button type="button" class="btn ${n === +[a, b][+index] ? 'pri' : ''}" data-dieto="${n}">${n}</button>`)
      .join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>주사위 눈 바꾸기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-note">${esc(last.tag)} — ${+index + 1}번째 주사위. 바꾸면 이 판정의 결과를 되돌리고 바꾼 눈으로 다시 처리해요.</div><div class="sgb-actline">${faces}</div></div>`
    );
    modal.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      A().closeModal();
      if (!button.dataset.dieto) return;
      const dice = [+a, +b];
      dice[+index] = +button.dataset.dieto;
      const who = isGm() ? 'GM' : (charOf(A().ST.seat) || {}).name || 'PL';
      redoJudge(last.id, who, dice);
    });
  }
  document.addEventListener('click', e => {
    const die = e.target.closest('[data-sgdie]');
    if (die) openDie(die.dataset.sgdie);
    const undo = e.target.closest('[data-sgundo]');
    if (undo) cancelJudge(undo.dataset.sgundo);
  });
