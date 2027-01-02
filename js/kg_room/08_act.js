  /* ── 조각 08_act.js — 공격: 겨누기 → 명중 → 방어 → 데미지 ── */
  const PAIR = { 물리: ['명중', '회피', '장갑'], 마법: ['발동', '저항', '결계'], 특수: ['간파', '간파', ''] };
  const weaponFor = (c, kind) => (c.weapons || []).filter(w => w.kind === kind);
  /* 겨눌 것: {by, name, kind, modes, mode, weapon, range, tg, half, el, rank, plus, dice(모노노케), base, pay, when, limit, heal, to[], mod{hit, rank, dmg}} */
  const aimBase = (c, more) =>
    Object.assign(
      { by: c.id, to: [], mod: { hit: condMod(c, 'act') + condMod(c, 'hit'), rank: 0, dmg: condMod(c, 'dmg') }, pay: { idx: [], extra: 0 } },
      more
    );
  function weaponAim(c, index) {
    const w = c.weapons[+index];
    return aimBase(c, {
      name: w.n,
      kind: w.kind,
      weapon: +index,
      range: w.range,
      tg: w.tg,
      half: w.half,
      el: w.el,
      form: w.form,
      rank: w.rank,
      plus: w.dmg,
      base: w.hit,
      when: '공격'
    });
  }
  function talentAim(c, t, modes) {
    const first = Math.max(
      0,
      modes.findIndex(mode => weaponFor(c, mode.kind).length)
    );
    return applyMode(
      c,
      aimBase(c, { name: t.n, tal: t, modes, mode: first, pay: payPick(c, t) || { idx: [], extra: 0 }, when: t.t, limit: X().limitOf(t) })
    );
  }
  /* 고른 꼴(물리 · 마법)과 무기로 수치를 다시 채운다 */
  function applyMode(c, aim) {
    const mode = aim.modes[aim.mode];
    const list = weaponFor(c, mode.kind);
    const w = (c.weapons || [])[aim.weapon] && c.weapons[aim.weapon].kind === mode.kind ? c.weapons[aim.weapon] : list[0];
    const [hit] = PAIR[mode.kind];
    const own = /아이템/.test(aim.tal.r || '') || !aim.tal.r;
    return Object.assign(aim, {
      kind: mode.kind,
      weapon: w ? c.weapons.indexOf(w) : -1,
      range: own && w ? w.range : X().rangeOf(aim.tal.r, c.stat),
      tg: aim.tal.g || (w ? w.tg : '1체'),
      half: mode.half || (w ? w.half : ''),
      el: mode.el || (w ? w.el : ''),
      form: w ? w.form : '',
      rank: (mode.rank || (w ? w.rank : 1)) + mode.rankUp,
      plus: w ? w.dmg : c.val[mode.kind === '마법' ? '마D' : '물D'] || 0,
      base: w && mode.kind !== '특수' ? w.hit : c.val[hit] || 0,
      heal: mode.heal
    });
  }
  function foeAim(c, index) {
    const read = X().monAttack(c.atk[+index]);
    return aimBase(c, {
      name: read.n,
      kind: read.kind,
      range: read.range,
      tg: read.tg,
      half: read.half,
      el: read.el,
      form: read.form,
      dice: read.dice,
      rank: 0,
      plus: 0,
      base: c.val[PAIR[read.kind][0]] || 0,
      when: read.when,
      limit: read.limit,
      heal: read.heal
    });
  }
  function startAim(c, aim) {
    if (meta().act) return A().toast('겨루고 있는 공격이 있어요. 먼저 끝내 주세요');
    VIEW.aim = aim;
    VIEW.pick = c.id;
    /* 상대가 하나뿐이면 미리 겨눠 둔다 */
    const near = chars().filter(o => o.foe !== c.foe && standing(o) && inRange(aim, c, o));
    if (near.length === 1 && !aim.heal) aim.to = [near[0].id];
    draw();
  }
  function toggleTarget(id) {
    const { aim } = VIEW;
    const max = +(String(aim.tg).match(/(\d+)체/) || [])[1] || 99;
    if (aim.to.includes(id)) aim.to = aim.to.filter(one => one !== id);
    else aim.to = (max === 1 ? [] : aim.to).concat(id).slice(-max);
    draw();
  }
  function aimHtml() {
    const { aim } = VIEW;
    const c = charOf(aim.by);
    if (!c) return '';
    const names = aim.to.map(id => (charOf(id) || {}).name).filter(Boolean);
    const far = aim.to.some(id => charOf(id) && !inRange(aim, c, charOf(id)));
    const modes =
      (aim.modes || []).length > 1
        ? `<span class="kgr-seg">${aim.modes.map((mode, i) => `<button type="button" class="${i === aim.mode ? 'on' : ''}" ${act('aimmode', i)}>${mode.kind}</button>`).join('')}</span>`
        : '';
    const list = aim.tal ? weaponFor(c, aim.kind) : [];
    const weapons =
      list.length > 1
        ? `<span class="kgr-seg">${list.map(w => `<button type="button" class="${c.weapons.indexOf(w) === aim.weapon ? 'on' : ''}" ${act('aimweapon', c.weapons.indexOf(w))}>${esc(w.n)}</button>`).join('')}</span>`
        : '';
    const cost =
      aim.tal && X().costSize(X().costOf(aim.tal.c))
        ? `<div class="kgr-pay"><small>코스트 ${ART().cost(aim.tal.c)}</small>${c.bank.map((one, i) => `<button type="button" class="kgr-spirit ${aim.pay.idx.includes(i) ? 'sel' : ''} ${one.used ? 'used' : ''}" ${one.used ? 'disabled' : act('aimpay', i)}>${ART().die(one.v)}</button>`).join('')}${+c.extra ? `<button type="button" class="kgr-spirit ${aim.pay.extra ? 'sel' : ''}" ${act('aimwild')}>${ART().die(0)}<i>${aim.pay.extra}/${c.extra}</i></button>` : ''}</div>`
        : '';
    const knob = (key, label) =>
      `<label>${label}${button('−', ['aimmod', key, -1], 'kgr-mini')}<b>${X().signed(aim.mod[key])}</b>${button('+', ['aimmod', key, 1], 'kgr-mini')}</label>`;
    const power = aim.dice ? `${aim.dice.n}d+${aim.dice.plus}` : `${aim.rank}랭크 ${X().signed(aim.plus)}`;
    return `<div class="kgr-aim k-${aim.kind}"><header><small>${aim.kind}공격${aim.el ? ` · ${esc(aim.el)}` : ''}</small><b>${esc(aim.name)}</b><span>${esc(aim.range ? aim.range.text : '')} · ${esc(aim.tg)}</span><span>${aim.heal ? '회복' : '데미지'} ${power}</span>${modes}${weapons}</header>${cost}<div class="kgr-aimr"><div class="kgr-knobs">${knob('hit', PAIR[aim.kind][0])}${aim.dice ? '' : knob('rank', '랭크')}${knob('dmg', '데미지')}</div><p class="${far ? 'far' : ''}">${names.length ? `<b>${esc(names.join(', '))}</b>${far ? ' — 거리가 닿지 않아요' : ''}` : '판에서 대상을 누르세요'}</p>${button('그만', ['aimoff'], 'btn sm ghost')}${button(`${PAIR[aim.kind][0]} 굴리기`, ['aimgo'], 'btn pri')}</div></div>`;
  }

  /* ----- 굴려서 겨루기를 연다 ----- */
  function fireAim() {
    const { aim } = VIEW;
    const c = charOf(aim.by);
    if (!aim.to.length) return A().toast('대상을 먼저 눌러 주세요');
    if (aim.tal) {
      const faces = aim.pay.idx.map(i => c.bank[i].v).concat(Array(aim.pay.extra).fill(0));
      if (!X().costFits(X().costOf(aim.tal.c), faces)) return A().toast('고른 영력이 코스트와 맞지 않아요');
    }
    const burst = +c.burst || 0;
    const lost = ['전력이동', '이탈'].includes(c.moved) ? 1 : 0;
    const roll = makeRoll({ label: PAIR[aim.kind][0], base: aim.base, mod: aim.mod.hit, count: 2 + burst - lost });
    const now = {
      id: Date.now().toString(36),
      by: c.id,
      name: aim.name,
      tal: aim.tal ? aim.tal.id || aim.tal.n : null,
      kind: aim.kind,
      el: aim.el || '',
      form: aim.form || '',
      half: aim.half || '',
      heal: !!aim.heal,
      rank: aim.rank + aim.mod.rank + (+c.break || 0),
      plus: aim.plus + aim.mod.dmg,
      dice: aim.dice || null,
      roll,
      to: Object.fromEntries(aim.to.map(id => [id, { wait: !aim.heal }]))
    };
    VIEW.aim = null;
    A().setMany([
      ...afterRollOps(Object.assign({}, c, paidBank(c, aim.pay)), roll),
      ...payFirst(c, aim.pay, roll),
      ...useOps(c, aim.name, aim.limit),
      ...spendTiming(c, aim.when),
      [path(c.id, 'burst'), null],
      [path(c.id, 'break'), null],
      [at('act'), now]
    ]);
  }
  /* 펌블이면 afterRollOps 가 코스트를 낸 뒤의 영력 묶음을 통째로 적으므로, 그때는 코스트를 따로 적지 않는다 */
  const paidBank = (c, pay) => ({ bank: (c.bank || []).map((one, i) => (pay.idx.includes(i) ? { v: one.v, used: true } : one)) });
  const payFirst = (c, pay, roll) =>
    payOps(c, pay).filter(
      ([keys]) => !(readRoll(roll).fumble && keys[keys.length - 1] === 'bank' && openFaces(Object.assign({}, c, paidBank(c, pay))).length)
    );

  /* ----- 겨루기 판정 ----- */
  /* 한 대상의 결과 → {hit, half, parry(방어 크리티컬), guardless(방어 펌블), text}. 아직 안 막았으면 null */
  function clashOf(now, one) {
    if (now.heal) return { hit: true, text: '회복' };
    if (one.wait) return null;
    const atk = readRoll(now.roll);
    const def = one.roll ? readRoll(one.roll) : { total: one.fixed, crit: false, fumble: false };
    if (def.crit) return { hit: false, text: '크리티컬로 막음' };
    if (atk.fumble) return { hit: false, text: '펌블' };
    if (def.fumble) return { hit: true, guardless: true, text: '무방비' };
    if (atk.crit || atk.total >= def.total) return { hit: true, text: atk.crit ? '크리티컬' : '명중' };
    return now.half === '반감' ? { hit: true, half: true, text: '저항 — 반감' } : { hit: false, text: now.kind === '마법' ? '저항' : '회피' };
  }
  const weakTo = (c, now) => (c.weak || []).some(word => word === now.el || word === now.form);
  function damageOf(now, c, one) {
    const result = clashOf(now, one);
    if (!result || !result.hit) return 0;
    const atk = readRoll(now.roll);
    const raw = now.dice
      ? sumOf(now.power || []) + now.dice.plus + now.plus
      : X().rankDamage({ top: atk.top, crit: atk.crit, rank: now.rank + (weakTo(c, now) ? 1 : 0), plus: now.plus });
    if (now.heal) return raw;
    const guard = PAIR[now.kind][2];
    const near = charOf(now.by);
    const cover = (c.cond || []).some(x => x.n === '차폐') && near && near.pos && c.pos && gap(near.pos, c.pos) > 1 ? 5 : 0;
    return X().reduceDamage(raw, { guard: result.guardless || !guard ? 0 : c.val[guard] || 0, cut: cover + (+one.cut || 0), half: result.half });
  }
  const allGuarded = now => Object.values(now.to).every(one => !one.wait);
  function defend(target, how) {
    const c = charOf(target);
    const now = meta().act;
    const name = PAIR[now.kind][1];
    if (how === 'fixed')
      return A().setMany([
        [at('act', 'to', target, 'fixed'), (c.fixed || {})[name] || 0],
        [at('act', 'to', target, 'wait'), null]
      ]);
    const roll = makeRoll({ label: name, base: c.val[name], mod: condMod(c, 'hit'), count: 2 + (+c.burst || 0) });
    return A().setMany([
      ...afterRollOps(c, roll),
      [path(target, 'burst'), null],
      [at('act', 'to', target, 'roll'), roll],
      [at('act', 'to', target, 'wait'), null]
    ]);
  }
  /* 명중 쪽이 먼저 영력조작을 마친 뒤 막는 쪽이 굴린다 — 순서를 막지는 않고 안내만 */
  function sideHtmlOf(now, id, one) {
    const c = charOf(id);
    if (!c) return '';
    const E = canEdit(id);
    const result = clashOf(now, one);
    const name = PAIR[now.kind][1];
    const roll = one.roll
      ? rollHtml(one.roll, E && canSwap(c, one.roll) && !one.done ? button('영력조작', ['swap', 'def', id, id], 'btn xs') : '')
      : one.fixed != null
        ? `<div class="kgr-roll"><small>${name} 고정치</small><div class="kgr-dice"><b>${known(c) ? one.fixed : '?'}</b></div></div>`
        : '';
    const ask = one.wait
      ? E
        ? `<div class="kgr-trayb">${c.fixed ? button(`고정치 ${c.fixed[name] || 0}`, ['defend', id, 'fixed'], 'btn sm pri') : ''}${button(`${name} 굴리기`, ['defend', id, 'roll'], 'btn sm ' + (c.fixed ? 'ghost' : 'pri'))}</div>`
        : `<small class="kgr-hint">${esc(c.name)}의 ${name}를 기다려요</small>`
      : '';
    const ready = result && (!now.dice || now.power);
    const dmg = ready && result.hit ? damageOf(now, c, one) : 0;
    const tune =
      ready && result.hit && !one.done && E && !now.heal
        ? `<span class="kgr-cut">감소${button('−', ['cut', id, -1], 'kgr-mini')}<b>${+one.cut || 0}</b>${button('+', ['cut', id, 1], 'kgr-mini')}</span>`
        : '';
    const outcome = result
      ? `<div class="kgr-out ${result.hit ? 'hit' : 'miss'} ${now.heal ? 'heal' : ''}"><em>${result.text}${result.hit && weakTo(c, now) ? ' · 약점' : ''}</em>${ready && result.hit ? `<b>${dmg}</b>` : ''}${tune}${one.done ? '<small>적용함</small>' : ''}</div>`
      : '';
    return `<section class="kgr-def"><header>${ART().ring(Object.assign({}, c, { hp: hpOf(c), markMax: 0 }))}<b>${esc(c.name)}</b></header>${roll}${ask}${outcome}</section>`;
  }
  function stageHtml() {
    const now = meta().act;
    const c = charOf(now.by);
    if (!c) return '';
    const E = canEdit(now.by);
    const hitRoll = rollHtml(
      now.roll,
      E && canSwap(c, now.roll) && !now.power && !Object.values(now.to).some(one => one.roll || one.fixed != null)
        ? button('영력조작', ['swap', 'hit', c.id], 'btn xs')
        : ''
    );
    const over = allGuarded(now);
    const any = Object.values(now.to).some(one => (clashOf(now, one) || {}).hit);
    const power = now.dice
      ? now.power
        ? `<div class="kgr-power">${now.power.map(n => ART().die(n, 'roll')).join('')}<i>${X().signed(now.dice.plus + now.plus)}</i></div>`
        : ''
      : `<div class="kgr-power"><span>${now.rank}랭크</span><i>${X().signed(now.plus)}</i></div>`;
    const go =
      over && E
        ? any && now.dice && !now.power
          ? button('데미지 굴리기', ['power'], 'btn pri')
          : button(any ? (now.heal ? '회복 적용' : '데미지 적용') : '마치기', ['apply'], 'btn pri')
        : '';
    return `<div class="kgr-stage k-${now.kind}"><div class="kgr-atkr"><header>${ART().ring(Object.assign({}, c, { hp: hpOf(c), markMax: 0 }))}<div><small>${now.kind}공격${now.el ? ` · ${esc(now.el)}` : ''}</small><b>${esc(now.name)}</b></div></header>${hitRoll}${power}</div><div class="kgr-vs" aria-hidden="true"></div><div class="kgr-defs">${Object.entries(
      now.to
    )
      .map(([id, one]) => sideHtmlOf(now, id, one))
      .join('')}</div><footer>${go}${isGm() || E ? button('거두기', ['dropact'], 'btn sm ghost') : ''}</footer></div>`;
  }
  const rollPower = () => A().set(at('act', 'power'), rollDice(meta().act.dice.n));
  /* 모두에게 한꺼번에 적용하고 기록에 카드 한 장으로 남긴다 */
  function applyAct() {
    const now = meta().act;
    const by = charOf(now.by);
    const rows = Object.entries(now.to)
      .map(([id, one]) => ({ c: charOf(id), one }))
      .filter(row => row.c)
      .map(({ c, one }) => {
        const result = clashOf(now, one) || { hit: false, text: '' };
        const dmg = result.hit ? damageOf(now, c, one) : 0;
        const next = now.heal ? Math.min(c.hpMax, hpOf(c) + dmg) : Math.max(0, hpOf(c) - dmg);
        return { c, result, dmg, next, weak: result.hit && weakTo(c, now) };
      });
    A().setMany([...rows.filter(row => row.dmg).flatMap(row => hpOps(row.c, row.next)), [at('act'), null]]);
    const words = rows.map(row => `${row.c.name} ${row.result.text}${row.dmg ? ` ${row.dmg}` : ''}${row.next <= 0 ? ' 전투불능' : ''}`);
    log(`${by.name} — ${now.name}: ${words.join(' · ')}`, {
      t: 'hit',
      name: by.name,
      img: by.img,
      sp: by.sp,
      skill: now.name,
      kind: now.kind,
      el: now.el,
      heal: now.heal,
      roll: now.roll,
      to: rows.map(row => ({
        name: row.c.name,
        img: row.c.img,
        sp: row.c.sp,
        text: row.result.text,
        hit: row.result.hit,
        dmg: row.dmg,
        weak: row.weak,
        down: row.next <= 0
      }))
    });
  }

