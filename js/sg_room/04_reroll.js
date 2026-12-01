  /* ── 조각 04_reroll.js — 다시 굴림 묻기: 신통환 · 둔갑부 ── */
  /* 12-01 망령 「응」(판정을 굴린 직후 쓸 수 있는 사람 화면에 「다시 굴릴까요」를 띄우고, 그동안 결과 적용을 멈춘다):
     굴린 쪽이 방에 물음을 적는다(battle.sg.ask {t, id, tag, line, who:{닌자:닌구}}) — 신통환을 가진 본인 · 둔갑부를 가진 다른 닌자.
     답은 그 닌자 칸에(battle.trainers.<id>.sg.rr {t, a:'use'|'pass'} — 자리 PL 이 쓸 수 있는 곳). 쓰는 쪽 화면이 닌구를 하나 줄인다.
     굴린 쪽은 누가 쓰거나 모두 넘길 때까지 기다린다 — REROLL_WAIT 가 지나거나 GM 이 「기다리지 않기」를 누르면 넘긴 것으로 친다 */
  const REROLL_WAIT = 40000;
  function rerollers(id) {
    const who = {};
    chars()
      .filter(c => !c.out && !c.dead)
      .forEach(c => {
        const item = c.id === id ? '신통환' : '둔갑부';
        if (withBasics(c.items).some(it => it.n === item && +it.c > 0)) who[c.id] = item;
      });
    return who;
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
          `<div class="sgb-askrow"><b>${esc(charOf(nid).name)}</b><button type="button" class="btn pri" data-rruse="${esc(nid)}">${esc(ask.who[nid])} 쓰기</button><button type="button" class="btn ghost" data-rrpass="${esc(nid)}">넘기기</button></div>`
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
