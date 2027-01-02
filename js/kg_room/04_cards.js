  /* ── 조각 04_cards.js — 왼쪽 사람 카드 · 상태 ── */
  function condChips(c, E) {
    return (c.cond || [])
      .map((one, i) => {
        const rule = X().CONDITIONS[one.n] || {};
        return `<button type="button" class="kgr-cond ${rule.good ? 'good' : ''}" ${E ? act('conddel', c.id, i) : 'disabled'} title="${esc(rule.text || '')}${E ? ' — 누르면 지워요' : ''}">${esc(one.n)}${one.pow ? ` ${one.pow}` : ''}</button>`;
      })
      .join('');
  }
  const bankHtml = c =>
    `${(c.bank || []).map(one => `<span class="${one.used ? 'used' : ''}">${ART().die(one.v)}</span>`).join('')}${Array.from({ length: +c.extra || 0 }, () => `<span>${ART().die(0)}</span>`).join('')}`;
  function vitals(c) {
    if (!known(c)) return `<div class="kgr-vit"><span class="hp"><small>생명력</small><b>${hpWord(c)}</b></span></div>`;
    return `<div class="kgr-vit"><span class="hp"><small>생명력</small><b>${hpOf(c)}</b>/${c.hpMax}</span>${c.markMax || c.mark ? `<span class="mk"><small>영문</small><b>${markOf(c)}</b>${c.markMax ? `/${c.markMax}` : ''}</span>` : ''}</div>`;
  }
  /* PL 에게 숨긴 모노노케는 수치 대신 어림말 */
  function hpWord(c) {
    const part = hpOf(c) / (c.hpMax || 1);
    return part <= 0 ? '쓰러짐' : part <= 0.3 ? '위태로움' : part <= 0.7 ? '다침' : '멀쩡함';
  }
  function cardHtml(c) {
    const E = canEdit(c.id);
    const on = (handOwner() || {}).id === c.id;
    const turn = meta().active === c.id && meta().phase === 'act';
    const face = Object.assign({}, c, { hp: hpOf(c), mark: markOf(c) });
    if (!known(c)) Object.assign(face, { markMax: 0 });
    const marks = [
      turn ? '<em class="turn">차례</em>' : '',
      c.down ? '<em class="down">전투불능</em>' : '',
      !c.pos && meta().turn ? '<em>판 밖</em>' : ''
    ].join('');
    const bank = c.bank ? `<div class="kgr-bank small">${bankHtml(c)}</div>` : '';
    return `<article class="kgr-card ${c.foe ? 'foe' : ''} ${on ? 'on' : ''} ${turn ? 'now' : ''} ${c.down ? 'down' : ''}" ${act('pick', c.id)} tabindex="0">${ART().ring(face)}<div><header><b>${esc(c.name)}</b>${marks}${E ? button('⋯', ['menu', c.id], 'kgr-dots', '생명력 · 상태 · 빼기') : ''}</header>${vitals(c)}${bank}${(c.cond || []).length ? `<div class="kgr-conds">${condChips(c, E)}</div>` : ''}</div></article>`;
  }
  function sideHtml() {
    const list = chars();
    const part = (title, rows) => (rows.length ? `<h4>${title}<i>${rows.length}</i></h4>${rows.map(cardHtml).join('')}` : '');
    return (
      part(
        '카미가카리',
        list.filter(c => !c.foe)
      ) +
      part(
        '모노노케',
        list.filter(c => c.foe)
      )
    );
  }

  /* ----- 한 명의 손질 창: 생명력 · 영문 · 상태 · 판에서 빼기 ----- */
  function menuView(c, pow) {
    const number = (key, label, value, max) =>
      `<div class="kgr-num ${key}"><small>${label}</small>${[-10, -5, -1].map(n => `<button type="button" data-n="${key}|${n}">${n}</button>`).join('')}<b>${value}<i>/${max}</i></b>${[1, 5, 10].map(n => `<button type="button" data-n="${key}|${n}">+${n}</button>`).join('')}</div>`;
    const conds = Object.entries(X().CONDITIONS)
      .map(
        ([name, rule]) =>
          `<button type="button" class="kgr-opt ${rule.good ? 'good' : ''} ${(c.cond || []).some(one => one.n === name) ? 'on' : ''}" data-cond="${name}" title="${esc(rule.text)}"><b>${name}</b></button>`
      )
      .join('');
    const gm = isGm()
      ? `<button class="btn ghost" data-out>${c.pos ? '판에서 내리기' : '판에 올리기'}</button>${c.foe ? `<button class="btn ghost" data-open>PL 에게 능력 ${c.open === 'all' ? '숨기기' : '보이기'}</button>` : ''}<button class="btn ghost" data-rm>방에서 빼기</button>`
      : '';
    return `<h3>${esc(c.name)}</h3><div class="kgr-nums">${number('hp', '생명력', hpOf(c), c.hpMax)}${number('mark', '영문', markOf(c), c.markMax || markOf(c))}</div><section><small>상태 <i>강도 ${stepper('pow', pow, true)}</i></small><div class="kgr-row tight">${conds}</div></section><div class="kgr-foot">${gm}<span class="kgr-sp"></span>${c.foe ? '' : '<button class="btn ghost" data-note>시트에 적기</button>'}<button class="btn pri" data-x>닫기</button></div>`;
  }
  function openMenu(id) {
    let pow = 1;
    const modal = A().openModal('<div class="kgr-win"></div>');
    const box = modal.querySelector('.kgr-win');
    const draw = () => charOf(id) && (box.innerHTML = menuView(charOf(id), pow));
    box.addEventListener('click', async e => {
      const hit = name => (e.target.closest(`[data-${name}]`) || { dataset: {} }).dataset[name];
      const c = charOf(id);
      if (!c || hit('x') != null) return A().closeModal();
      if (hit('n')) changeVital(c, ...hit('n').split('|'));
      else if (hit('cond')) toggleCond(c, hit('cond'), pow);
      else if (hit('st')) pow = Math.max(1, pow + +hit('st').split('|')[1]);
      else if (hit('open') != null) A().set(path(id, 'open'), c.open === 'all' ? 'look' : 'all');
      else if (hit('out') != null) A().set(path(id, 'pos'), c.pos ? null : freeSpot(c.foe));
      else if (hit('note') != null) return saveToNote(id);
      else if (hit('rm') != null) {
        A().closeModal();
        if (await A().askOk(`「${c.name}」 방에서 뺄까요?`, '빼기', '그만')) A().set(['battle', 'trainers', id], null);
        return;
      }
      draw();
    });
    draw();
  }
  function changeVital(c, key, by) {
    const before = key === 'hp' ? hpOf(c) : markOf(c);
    /* 영문은 0 밑으로도 내려간다(영문체크에서 셈한다). 모노노케의 것만 0 에서 멈춘다 */
    const next = key === 'hp' ? clamp(before + +by, 0, c.hpMax) : clamp(before + +by, c.foe ? 0 : -99, c.markMax || 99);
    if (next === before) return;
    A().setMany(key === 'hp' ? hpOps(c, next) : [[path(c.id, 'mark'), next]]);
    log(`${c.name} — ${key === 'hp' ? '생명력' : '영문'} ${before} → ${next}`);
  }
  /* 생명력을 바꾸는 곳은 모두 여기로: 0 이 되면 전투불능, 다시 오르면 풀린다 */
  const hpOps = (c, next) => [[path(c.id, 'hp'), next], ...(next <= 0 !== !!c.down ? [[path(c.id, 'down'), next <= 0 || null]] : [])];
  function toggleCond(c, name, pow) {
    const has = (c.cond || []).some(one => one.n === name);
    const list = has
      ? c.cond.filter(one => one.n !== name)
      : (c.cond || []).concat(Object.assign({ n: name }, (X().CONDITIONS[name] || {}).pow ? { pow } : {}));
    A().set(path(c.id, 'cond'), list);
    log(`${c.name} — ${name} ${has ? '풀림' : '걸림'}`);
  }

