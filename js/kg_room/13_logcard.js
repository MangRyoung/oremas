  /* ── 조각 13_logcard.js — 채팅 카드 · 시트 탭 ── */
  const head = (card, sub, title) =>
    `<header>${card.name ? ART().ring({ name: card.name, img: card.img, sp: card.sp, hp: 1, hpMax: 1, markMax: 0 }) : ''}<div><small>${esc(sub)}</small><b>${esc(title)}</b></div></header>`;
  const CARDS = {
    roll: card => head(card, card.name, card.roll.label) + rollHtml(card.roll),
    talent: card =>
      head(card, card.name, `《${card.tal.n}》`) +
      `<div class="kgr-row">${(card.pay || []).map(n => ART().die(n)).join('')}</div><p>${ART().rich(card.tal.fx)}</p>`,
    foe: card => head(card, card.name, `《${card.skill.n}》`) + `<p>${ART().rich(card.skill.fx || '')}</p>`,
    item: card => head(card, `${card.name} · 소지품`, card.item.n) + `<p>${ART().rich(card.item.fx || '')}</p>`,
    burn: card =>
      head(card, `${card.name} · 영문연소`, card.burn) +
      `<div class="kgr-row">${card.dice.map(n => ART().die(n, 'roll')).join('')}<em>영문 −${sumOf(card.dice)}</em></div><p>${esc(card.text)}</p>`,
    feel: card => head(card, `${card.name} · ${card.n}번째 감정`, card.who) + (card.emo ? `<p class="emo">「${esc(card.emo)}」</p>` : ''),
    scene: card =>
      `<div class="kgr-scenecard"><small>씬 ${card.n}</small><b>${esc(card.title || '')}</b><span>${esc((card.who || []).join(' · '))}</span></div>`,
    price: card => head(card, `${card.name} · 영문소비의 대가 ${card.eyes}`, card.n) + `<p>${esc(card.text)}</p>`,
    law: card =>
      `<header>${ART().seal(card.n)}<div><small>법칙장해 ${esc(card.word)}</small><b>${esc(card.n)}</b></div></header>${card.faces.length ? `<div class="kgr-row">${card.faces.map(n => ART().die(n, 'roll')).join('')}</div>` : ''}<ul>${card.lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul>`,
    settle: card =>
      `<header><div><small>시나리오 종료</small><b>정산</b></div></header><ul class="kgr-hits">${card.rows.map(row => `<li>${ART().ring({ name: row.name, img: row.img, hp: 1, hpMax: 1, markMax: 0 })}<span>${esc(row.name)}</span><b>+${row.xp}</b><em>${row.g ? `${row.g}G` : ''}</em></li>`).join('')}</ul>`,
    hit: card =>
      head(card, `${card.name} · ${card.kind}공격${card.el ? ` · ${card.el}` : ''}`, card.skill) +
      rollHtml(card.roll) +
      `<ul class="kgr-hits">${card.to.map(row => `<li class="${row.hit ? 'hit' : 'miss'} ${card.heal ? 'heal' : ''}">${ART().ring({ name: row.name, img: row.img, sp: row.sp, hp: row.down ? 0 : 1, hpMax: 1, markMax: 0 })}<span>${esc(row.name)}<small>${esc(row.text)}${row.weak ? ' · 약점' : ''}${row.down ? ' · 전투불능' : ''}</small></span>${row.hit ? `<b>${row.dmg}</b>` : ''}</li>`).join('')}</ul>`
  };
  /* 채팅의 카드(data.kgj). 자료를 아직 못 받았으면 글로만 나온다 */
  function logCard(data) {
    const card = data.kgj;
    if (!ART() || !X() || !CARDS[card.t]) return `<div class="msg sys"><div class="bub">${esc(data.t)}</div></div>`;
    return `<div class="msg kgr-log t-${card.t} ${card.good === false ? 'bad' : ''}">${CARDS[card.t](card)}</div>`;
  }

  /* ----- 시트 탭: 방에 온 사람들의 한 장 요약 ----- */
  const SHEET_VALUES = ['명중', '회피', '발동', '저항', '간파', '장갑', '결계', '행동치'];
  function sheetCard(c) {
    const stats = X()
      .STATS.map(name => `<span><small>${name}</small><b>${c.stat[name] || 0}</b></span>`)
      .join('');
    const vals = SHEET_VALUES.map(
      name => `<span><small>${name}</small><b>${name === '행동치' ? c.val[name] || 0 : X().signed(c.val[name] || 0)}</b></span>`
    ).join('');
    const seal = ((c.titles || [])[0] || {}).n || c.sp || c.name;
    const sub = (c.foe ? [c.sp, `레벨 ${c.lv}`] : [c.race, ...(c.titles || []).map(one => one.n), `세계간섭 ${c.lv}`]).filter(Boolean).join(' · ');
    const feel = feelsOf(c)
      .map((one, i) => `<span><i>${i + 1}</i>${esc(one.who)}${one.emo ? `<small>${esc(one.emo)}</small>` : ''}</span>`)
      .join('');
    const gear = (c.weapons || []).map(w => `<span>${esc(w.n)}<small>${esc(w.range.text)} ${X().signed(w.hit)}</small></span>`).join('');
    const tools = canEdit(c.id)
      ? `<footer>${button('손패', ['gohand', c.id], 'btn sm')}${c.foe ? '' : button('감정', ['feel', c.id], 'btn sm ghost') + button('시트에 적기', ['save', c.id], 'btn sm ghost')}${isGm() ? button('⋯', ['menu', c.id], 'btn sm ghost', '생명력 · 상태 · 빼기') : ''}</footer>`
      : '';
    const body = known(c)
      ? `<div class="kgr-five">${stats}</div><div class="kgr-eight">${vals}</div>${gear ? `<div class="kgr-chips">${gear}</div>` : ''}${feel ? `<div class="kgr-chips feel">${feel}</div>` : ''}`
      : '<p class="kgr-hint">아직 정체를 몰라요</p>';
    return `<article class="kgr-sheet ${c.foe ? 'foe' : ''}">${ART().seal(seal, 'kgr-sheetseal')}<header>${ART().ring(Object.assign({}, c, { hp: hpOf(c), mark: markOf(c) }, known(c) ? {} : { markMax: 0 }))}<div><h3>${esc(c.name)}</h3><small>${esc(known(c) ? sub : '')}</small>${vitals(c)}</div></header>${body}${tools}</article>`;
  }
  let SHEETS = null;
  function renderSheets(el) {
    SHEETS = ownPane(el, SHEETS, 'kgr-sheets');
    drawSheets();
    boot().then(drawSheets);
  }
  function drawSheets() {
    if (!SHEETS || !SHEETS.isConnected) return;
    if (!isReady()) return (SHEETS.innerHTML = '<div class="empty">카미가카리 자료를 받는 중이에요…</div>');
    const list = chars();
    const top = isGm()
      ? `<div class="kgr-sheettop">${button('불러오기', ['load'], 'btn pri')}<span class="kgr-hint">시트를 고치는 곳은 세션 노트예요. 고친 뒤 다시 불러오면 수치만 새로 와요.</span></div>`
      : '';
    SHEETS.innerHTML = `${top}<div class="kgr-sheetgrid">${list.map(sheetCard).join('') || '<div class="empty">아직 불러온 캐릭터가 없어요</div>'}</div>`;
  }

