  /* ── 조각 03_roll.js — 굴리기 · 영력조작 · 일반 판정 ── */
  /* 굴림 하나 = {label, base(기준치), mod, dice[지금 눈], first[처음 나온 눈], goal, swap(영력조작을 했나)}.
     크리티컬 · 펌블은 처음 나온 눈으로만 정한다(영력조작으로 새로 생기지 않는다) */
  function rollDie() {
    return 1 + Math.floor(Math.random() * 6);
  }
  const rollDice = n => Array.from({ length: n }, rollDie);
  const sumOf = list => list.reduce((n, x) => n + x, 0);
  function makeRoll({ label, base, mod, goal, count }) {
    const dice = rollDice(Math.max(1, count || 2));
    return { label, base: +base || 0, mod: +mod || 0, goal: goal == null ? null : +goal, dice, first: dice.slice(), swap: false };
  }
  /* 굴림 읽기 → {crit, fumble, sum, top, total, win} */
  function readRoll(roll) {
    const read = X().readDice(roll.dice, roll.first);
    const total = read.sum + roll.base + roll.mod;
    const win = read.crit || (!read.fumble && (roll.goal == null || total >= roll.goal));
    return Object.assign(read, { total, win });
  }
  const canSwap = (c, roll) => {
    const read = readRoll(roll);
    return !roll.swap && !read.crit && !read.fumble && roll.dice.length > 1 && (c.bank || []).some(one => !one.used);
  };
  /* 크리티컬이면 영력 하나를 원하는 눈으로(gift), 펌블이면 가장 큰 영력 하나가 1 이 된다 */
  function afterRollOps(c, roll) {
    const read = readRoll(roll);
    if (!c.bank || !c.bank.length) return [];
    if (read.crit) return [[path(c.id, 'gift'), (+c.gift || 0) + 1]];
    if (!read.fumble) return [];
    const open = c.bank.map((one, i) => [one, i]).filter(([one]) => !one.used);
    if (!open.length) return [];
    const [, worst] = open.reduce((a, b) => (b[0].v > a[0].v ? b : a));
    return [[path(c.id, 'bank'), c.bank.map((one, i) => (i === worst ? { v: 1, used: false } : one))]];
  }

  /* ----- 굴림 쟁반: 주사위 + 기준치 = 달성치 ----- */
  function rollHtml(roll, more) {
    const read = readRoll(roll);
    const dice = roll.dice
      .map((n, i) => `<span class="${n !== roll.first[i] ? 'swapped' : ''}">${ART().die(n, n !== roll.first[i] ? '' : 'roll')}</span>`)
      .join('');
    const word = read.crit ? '크리티컬' : read.fumble ? '펌블' : roll.goal == null ? '' : read.win ? '성공' : '실패';
    const tone = read.crit ? 'crit' : read.fumble ? 'fumble' : roll.goal == null ? '' : read.win ? 'win' : 'lose';
    const plus = roll.base + roll.mod;
    return `<div class="kgr-roll ${tone}"><small>${esc(roll.label)}</small><div class="kgr-dice">${dice}<i>${plus ? X().signed(plus) : ''}</i><b>${read.total}</b></div>${word || roll.goal != null ? `<em>${word}${roll.goal == null ? '' : `<span>목표 ${roll.goal}</span>`}</em>` : ''}${more || ''}</div>`;
  }

  /* ----- 영력조작 창 -----
     where 가 가리키는 굴림의 주사위를 영력과 맞바꾼다. 주사위 하나는 꼭 남긴다 */
  const ROLL_AT = {
    me: id => path(id, 'roll'),
    hit: () => at('act', 'roll'),
    def: (id, target) => at('act', 'to', target, 'roll')
  };
  const readAt = keys => keys.reduce((node, key) => (node == null ? node : node[key]), A().ST.state);
  function swapView(c, roll, pairs, hold) {
    const taken = new Set(pairs.map(pair => pair.b));
    const dice = roll.dice
      .map((n, i) => {
        const pair = pairs.find(one => one.d === i);
        return `<button type="button" class="kgr-pick ${hold === i ? 'hold' : ''} ${pair ? 'done' : ''}" data-d="${i}">${pair ? ART().die(c.bank[pair.b].v) : ART().die(n, 'roll')}</button>`;
      })
      .join('');
    const bank = c.bank
      .map(
        (one, i) =>
          `<button type="button" class="kgr-pick ${taken.has(i) ? 'done' : ''}" data-b="${i}" ${one.used || taken.has(i) ? 'disabled' : ''}>${ART().die(one.v)}</button>`
      )
      .join('');
    const next = Object.assign({}, roll, {
      dice: roll.dice.map((n, i) => (pairs.find(one => one.d === i) ? c.bank[pairs.find(one => one.d === i).b].v : n))
    });
    const before = readRoll(roll).total;
    const after = readRoll(next).total;
    const hint = pairs.length
      ? `<b>${before}</b><i>→</i><b class="to">${after}</b>${roll.goal != null ? `<small>목표 ${roll.goal}</small>` : ''}`
      : `<b>${before}</b><small>바꿀 주사위를 누르고, 넣을 영력을 누르세요</small>`;
    return `<h3>영력조작</h3><div class="kgr-swap"><div><small>굴린 주사위</small><div class="kgr-row">${dice}</div></div><div class="kgr-swapsum">${hint}</div><div><small>내 영력</small><div class="kgr-row">${bank}</div></div></div><p class="kgr-hint">판정마다 한 번. 주사위 하나는 남겨야 하고, 바꾼 주사위의 눈은 내 영력이 돼요.</p><div class="kgr-foot"><button class="btn ghost" data-x>그만</button><button class="btn pri" data-go ${pairs.length ? '' : 'disabled'}>맞바꾸기</button></div>`;
  }
  function openSwap(where, id, target) {
    const keys = ROLL_AT[where](id, target);
    const c = charOf(id);
    const roll = readAt(keys);
    if (!c || !roll) return;
    let pairs = [];
    let hold = roll.dice.length === 2 ? -1 : 0;
    const modal = A().openModal('<div class="kgr-win"></div>');
    const box = modal.querySelector('.kgr-win');
    const draw = () => (box.innerHTML = swapView(c, roll, pairs, hold));
    const pickBank = b => {
      if (hold < 0) hold = roll.dice.indexOf(Math.min(...roll.dice));
      pairs = pairs.filter(one => one.d !== hold).concat({ d: hold, b });
      /* 하나는 남겨야 하니, 넘치면 먼저 바꾼 것을 되돌린다 */
      if (pairs.length > roll.dice.length - 1) pairs = pairs.slice(1);
      draw();
    };
    box.addEventListener('click', e => {
      const pick = e.target.closest('.kgr-pick');
      if (e.target.closest('[data-x]')) return A().closeModal();
      if (pick && pick.dataset.d != null) {
        hold = +pick.dataset.d;
        pairs = pairs.filter(one => one.d !== hold);
        return draw();
      }
      if (pick) return pickBank(+pick.dataset.b);
      if (!e.target.closest('[data-go]')) return;
      const bank = c.bank.map((one, i) => {
        const pair = pairs.find(x => x.b === i);
        return pair ? { v: roll.dice[pair.d], used: false } : one;
      });
      const dice = roll.dice.map((n, i) => (pairs.find(x => x.d === i) ? c.bank[pairs.find(x => x.d === i).b].v : n));
      A().setMany([
        [keys, Object.assign({}, roll, { dice, swap: true })],
        [path(id, 'bank'), bank]
      ]);
      A().closeModal();
    });
    draw();
  }

  /* ----- 일반 판정 창 ----- */
  const DEEDS = () => X().DB.rules.filter(row => row.cat === '행위');
  const GOALS = () => X().DB.rules.filter(row => row.cat === '목표치');
  const condMod = (c, key) => (c.cond || []).reduce((n, one) => n + ((X().CONDITIONS[one.n] || {})[key] || 0), 0);
  const TITLE_KINDS = ['전투계', '범용계', '마도계'];
  const kindsOf = c => (c.titles || []).map(title => (X().DB.titles.find(row => row.n === title.n) || {}).kind);
  /* 제한이 있는 행위(평가 · 감정 · 첩보)를 그 계통이 아닌 사람이 하면 주사위가 하나 준다 */
  function deedCheck(c, deed) {
    const [stat, limit] = deed.fx.split(' · ');
    const off = limit && TITLE_KINDS.includes(limit) && !kindsOf(c).includes(limit);
    return { label: deed.n, base: c.stat[stat], stat, count: off ? 1 : 2, note: off ? `${limit} 칭호가 아니라 주사위 하나` : '' };
  }
  function judgeView(c, pick, mod, goal) {
    const chip = (key, label, n) =>
      `<button type="button" class="kgr-opt ${pick.key === key ? 'on' : ''}" data-key="${esc(key)}"><b>${esc(label)}</b><small>${n}</small></button>`;
    const stats = X().STATS.map(name => chip('s:' + name, name, X().signed(c.stat[name] || 0)));
    const fights = Object.keys(X().FIGHT).map(name => chip('v:' + name, name, X().signed(c.val[name] || 0)));
    const deeds = c.foe ? [] : DEEDS().map(row => chip('d:' + row.n, row.n, row.fx.split(' · ')[0]));
    const goals = [`<button type="button" class="kgr-opt ${goal === '' ? 'on' : ''}" data-goal=""><b>없음</b></button>`]
      .concat(
        GOALS().map(
          row =>
            `<button type="button" class="kgr-opt ${String(goal) === row.n ? 'on' : ''}" data-goal="${row.n}" title="${esc(row.fx)}"><b>${row.n}</b></button>`
        )
      )
      .join('');
    const goalNote = (GOALS().find(row => row.n === String(goal)) || {}).fx || '';
    return `<h3>${esc(c.name)} · 판정</h3><div class="kgr-judge"><section><small>능력치</small><div class="kgr-row">${stats.join('')}</div></section><section><small>전투치</small><div class="kgr-row">${fights.join('')}</div></section>${deeds.length ? `<section><small>행위</small><div class="kgr-row tight">${deeds.join('')}</div></section>` : ''}<section><small>목표치 ${goalNote ? `<i>${esc(goalNote)}</i>` : ''}</small><div class="kgr-row tight">${goals}</div></section></div><div class="kgr-sum"><span>수정</span>${stepper('mod', mod)}<span class="kgr-sp"></span><strong>${esc(pick.label || '무엇으로 굴릴까요')}${pick.label ? ` <i>${pick.count}d${X().signed((+pick.base || 0) + mod)}</i>` : ''}</strong>${pick.note ? `<small>${esc(pick.note)}</small>` : ''}</div><div class="kgr-foot"><button class="btn ghost" data-x>닫기</button><button class="btn pri" data-go ${pick.label ? '' : 'disabled'}>굴리기</button></div>`;
  }
  const stepper = (key, n, plain) =>
    `<span class="kgr-stepper"><button type="button" data-st="${key}|-1">−</button><b>${n > 0 && !plain ? '+' + n : n}</b><button type="button" data-st="${key}|1">+</button></span>`;
  function pickOf(c, key) {
    const [kind, name] = key.split(':');
    if (kind === 'd')
      return Object.assign(
        { key },
        deedCheck(
          c,
          DEEDS().find(row => row.n === name)
        )
      );
    return { key, label: name, base: kind === 's' ? c.stat[name] : c.val[name], count: 2, note: '' };
  }
  /* preset = {key, goal, done(굴림)} — 등장판정 · 법칙장해처럼 미리 정해진 판정 */
  function openJudge(id, preset = {}) {
    const c = charOf(id);
    if (!c) return;
    let pick = preset.key ? pickOf(c, preset.key) : {};
    let mod = condMod(c, 'act') + (preset.mod || 0);
    let goal = preset.goal == null ? '' : preset.goal;
    const modal = A().openModal('<div class="kgr-win"></div>');
    const box = modal.querySelector('.kgr-win');
    const draw = () => (box.innerHTML = judgeView(c, pick, mod, goal));
    box.addEventListener('click', e => {
      const hit = name => (e.target.closest(`[data-${name}]`) || { dataset: {} }).dataset[name];
      if (hit('x') != null) return A().closeModal();
      if (hit('key')) pick = pickOf(c, hit('key'));
      else if (hit('goal') != null) goal = hit('goal') === '' ? '' : +hit('goal');
      else if (hit('st')) mod += +hit('st').split('|')[1];
      else if (hit('go') != null) {
        A().closeModal();
        return rollCheck(c, {
          label: preset.label || pick.label,
          base: pick.base,
          mod,
          goal: goal === '' ? null : goal,
          count: pick.count,
          tag: preset.tag
        });
      }
      draw();
    });
    draw();
  }
  function rollCheck(c, want) {
    const burst = +c.burst || 0;
    const roll = Object.assign(makeRoll(Object.assign({}, want, { count: (want.count || 2) + burst })), want.tag ? { tag: want.tag } : {});
    const ops = afterRollOps(c, roll);
    if (burst) ops.push([path(c.id, 'burst'), null]);
    if (canSwap(c, roll)) return A().setMany(ops.concat([[path(c.id, 'roll'), roll]]));
    A().setMany(ops);
    return settleRoll(c, roll);
  }
  const VERDICT = read => (read.crit ? '크리티컬' : read.fumble ? '펌블' : read.win ? '성공' : '실패');
  /* 굴림을 굳힌다: 기록에 카드로 남기고, 꼬리표(등장 · 장해)가 있으면 그 뒷일을 한다 */
  function settleRoll(c, roll) {
    const read = readRoll(roll);
    const word = roll.goal == null && !read.crit && !read.fumble ? '' : ` ${VERDICT(read)}`;
    log(`${c.name} — ${roll.label} ${read.total}${roll.goal == null ? '' : ` (목표 ${roll.goal})`}${word}`, {
      t: 'roll',
      name: c.name,
      img: c.img,
      roll
    });
    if (c.roll) A().set(path(c.id, 'roll'), null);
    if (roll.tag) tagDone(c, roll, read);
  }
  /* 기다리는 내 굴림(영력조작을 할지) — 손패와 RP 띠에 같은 것 */
  function trayHtml(c) {
    if (!c.roll) return '';
    const more = canEdit(c.id)
      ? `<div class="kgr-trayb">${canSwap(c, c.roll) ? button('영력조작', ['swap', 'me', c.id], 'btn sm') : ''}${button('이대로', ['settle', c.id], 'btn sm pri')}</div>`
      : '<small>영력조작을 고르는 중</small>';
    return `<div class="kgr-tray">${rollHtml(c.roll, more)}</div>`;
  }

