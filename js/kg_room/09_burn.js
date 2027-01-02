  /* ── 조각 09_burn.js — 영문연소 · 감정 ── */
  /* 감정 몇 개에서 열리고, 영문을 얼마나 태우고, 무엇이 되나 */
  const BURN = [
    { n: '물리초월 +1', need: 1, pay: 1, text: '다음 판정의 주사위를 1개 늘려요', go: c => [[path(c.id, 'burst'), 1]] },
    { n: '물리초월 +2', need: 2, pay: 2, text: '다음 판정의 주사위를 2개 늘려요', go: c => [[path(c.id, 'burst'), 2]] },
    { n: '물리초월 +3', need: 3, pay: 3, text: '다음 판정의 주사위를 3개 늘려요', go: c => [[path(c.id, 'burst'), 3]] },
    {
      n: '생명연소',
      need: 4,
      pay: 2,
      once: true,
      text: '생명력을 【체력】만큼 되찾아요. 전투마다 한 번',
      go: c => hpOps(c, Math.min(c.hpMax, hpOf(c) + Math.max(0, +c.stat.체력 || 0)))
    },
    { n: '개념파괴', need: 7, pay: 2, text: '다음 공격의 데미지 랭크를 1d 올려요', go: c => [[path(c.id, 'break'), rollDie()]] }
  ];
  const feelsOf = c => (c.feel || []).filter(one => one && one.who);
  function openBurn(id) {
    const c = charOf(id);
    const have = feelsOf(c).length;
    const rows = BURN.map((one, i) => {
      const used = one.once && ((c.uses || {})[one.n] || {}).n;
      const why = have < one.need ? `감정 ${one.need}개부터` : used ? '이번 전투에서 이미 썼어요' : '';
      return `<button type="button" class="kgr-burn ${why ? 'dim' : ''}" data-i="${i}" ${why ? 'disabled' : ''}><b>${one.n}</b><span>${one.text}</span><em>${why || `영문 −${one.pay}d`}</em></button>`;
    }).join('');
    const pips = Array.from(
      { length: X().FEEL_MAX },
      (unused, i) => `<i class="${i < have ? 'on' : ''}" title="${esc(((c.feel || [])[i] || {}).who || '빈 자리')}"></i>`
    ).join('');
    const modal = A().openModal(
      `<div class="kgr-win"><h3>영문연소</h3><div class="kgr-feels"><span>맺은 감정</span>${pips}<b>${have}</b><span class="kgr-sp"></span><span>영문 <b class="mk">${markOf(c)}</b>/${c.markMax}</span></div><div class="kgr-burns">${rows}</div><p class="kgr-hint">영문은 0 밑으로도 내려가요. 시나리오가 끝나고 영문체크 뒤에도 −1 이하면 대가를 치러요.</p><div class="kgr-foot"><button class="btn ghost" data-x>닫기</button></div></div>`
    );
    modal.querySelector('.kgr-burns').onclick = e => {
      const pick = e.target.closest('[data-i]');
      if (pick) burn(charOf(id), BURN[+pick.dataset.i]);
    };
  }
  function burn(c, one) {
    A().closeModal();
    const dice = rollDice(one.pay);
    const left = markOf(c) - sumOf(dice);
    const ops = one.go(c);
    A().setMany([...ops, [path(c.id, 'mark'), left], ...(one.once ? useOps(c, one.n, { per: '전투', n: 1 }) : [])]);
    log(`${c.name} — 영문연소 「${one.n}」 영문 −${sumOf(dice)} (남은 영문 ${left})`, {
      t: 'burn',
      name: c.name,
      img: c.img,
      burn: one.n,
      text: one.text,
      dice,
      left
    });
  }

  /* ----- 감정 맺기: 상대를 고르고, 감정은 고르거나 굴린다 ----- */
  const emotions = () =>
    ((X().DB.tables.find(one => one.n === '감정') || {}).rows || []).map(row => ({ lo: row[0], hi: row[1], n: row[2], fx: row[3] || '' }));
  const rollEmotion = () => {
    const face = rollDie() * 10 + rollDie();
    return emotions().find(one => face >= one.lo && face <= one.hi) || emotions()[0];
  };
  function feelView(c, who, emo) {
    const have = feelsOf(c);
    const others = chars().filter(o => o.id !== c.id && !have.some(one => one.who === o.name));
    const people = others
      .map(
        o =>
          `<button type="button" class="kgr-who ${who === o.name ? 'on' : ''}" data-who="${esc(o.name)}">${ART().ring(Object.assign({}, o, { hp: 1, hpMax: 1, markMax: 0 }))}<span>${esc(o.name)}</span></button>`
      )
      .join('');
    const words = emotions()
      .map(
        one =>
          `<button type="button" class="kgr-opt ${emo === one.n ? 'on' : ''}" data-emo="${esc(one.n)}" title="${esc(one.fx)}"><b>${esc(one.n)}</b></button>`
      )
      .join('');
    const slots = have
      .map(
        (one, i) =>
          `<li><i>${i + 1}</i><b>${esc(one.who)}</b><span>${esc(one.emo || '')}</span><button type="button" data-del="${i}" title="지우기">×</button></li>`
      )
      .join('');
    return `<h3>${esc(c.name)} · 감정</h3>${slots ? `<ol class="kgr-slots">${slots}</ol>` : ''}<section><small>누구에게</small><div class="kgr-row">${people}</div><input type="text" class="kgr-text" value="${esc(who)}" placeholder="이름을 직접 적어도 돼요" aria-label="상대 이름"></section><section><small>어떤 마음 <button type="button" class="btn xs ghost" data-dice>굴리기</button></small><div class="kgr-row tight">${words}</div></section><div class="kgr-foot"><button class="btn ghost" data-x>닫기</button><button class="btn pri" data-go ${who && have.length < X().FEEL_MAX ? '' : 'disabled'}>맺기</button></div>`;
  }
  function openFeel(id) {
    let who = '';
    let emo = '';
    const modal = A().openModal('<div class="kgr-win"></div>');
    const box = modal.querySelector('.kgr-win');
    const draw = () => (box.innerHTML = feelView(charOf(id), who, emo));
    box.addEventListener('change', e => {
      if (!e.target.classList.contains('kgr-text')) return;
      who = e.target.value.trim();
      /* 「맺기」를 누르던 중이면 눌림이 사라지지 않게 그 뒤에 다시 그린다 */
      setTimeout(draw, 150);
    });
    box.addEventListener('input', e => {
      if (e.target.classList.contains('kgr-text')) box.querySelector('[data-go]').disabled = !e.target.value.trim();
    });
    box.addEventListener('click', e => {
      const hit = name => (e.target.closest(`[data-${name}]`) || { dataset: {} }).dataset[name];
      const c = charOf(id);
      if (hit('x') != null) return A().closeModal();
      if (hit('who')) who = hit('who');
      else if (hit('emo')) emo = emo === hit('emo') ? '' : hit('emo');
      else if (hit('dice') != null) emo = rollEmotion().n;
      else if (hit('del') != null) {
        A().set(
          path(id, 'feel'),
          feelsOf(c).filter((one, i) => i !== +hit('del'))
        );
      } else if (hit('go') != null) {
        who = box.querySelector('.kgr-text').value.trim();
        const n = feelsOf(c).length + 1;
        A().closeModal();
        A().set(path(id, 'feel'), feelsOf(c).concat({ who, emo }));
        return log(`${c.name} — ${who}에게 감정을 맺음${emo ? ` 「${emo}」` : ''} (${n}번째)`, {
          t: 'feel',
          name: c.name,
          img: c.img,
          who,
          emo,
          n
        });
      } else return;
      draw();
    });
    draw();
  }

