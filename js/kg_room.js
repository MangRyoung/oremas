/* ⚠ 만들어지는 파일 — js/kg_room/ 의 조각을 고치고 `node tools/parts.js` 로 다시 만든다. 이 파일을 직접 고치면 다음에 만들 때 사라진다. */
/* ── 조각 01_base.js — 바탕: 상태 읽기 · 권한 · 자리 ── */
/* ---------- 카미가카리 방 (01-03 망령 「시노비/아컴호러처럼 카미가카리 세팅을 새로 만들고 싶어」) ----------
   방 설정 「카미가카리 방」(rp.sys = 'kg')이면 배틀 탭 자리에 이 화면이 뜬다 (늦게 부르는 모듈 OM_LAZY.kg).
   규칙 · 셈은 세션 노트 저장소의 js/kg_db.js, 그림 조각은 js/kg_art.js 를 그대로 불러 쓴다 — 여기서 따로 셈하지 않는다.
   담는 곳 (좌석이 쓸 수 있는 battle.* 안 — SQL 을 안 바꾼다):
     battle.trainers.<id>.kg  한 명: kg_db pcSheet · monSheet 가 준 수치 + hp · mark · bank[{v, used}] · extra(초과영력 수) ·
                              cond[{n, pow}] · uses{이름: {per, n}} · pos{x, y} · done{prep, atk, end, wait} · roll(지금 굴린 판정) · feel · open(모노노케를 어디까지 보였나)
     battle.kg                {turn, phase, active, map{w, h, bg, rocks}, act(겨루는 공격), law(법칙장해), scene{n, title, in}, tally{foes, laws}(정산 장부)} */
'use strict';
window.OM_KG_UI = (() => {
  const A = () => window.OM_APP;
  const S = () => window.OM_STORE;
  const X = () => window.NT_KG_DB;
  const ART = () => window.NT_KG_ART;
  const esc = s => A().esc(s);
  const isGm = () => A().ST.role === 'gm';
  const battle = () => A().ST.state.battle || {};
  const meta = () => battle().kg || {};
  const tally = () => meta().tally || {};
  const path = (id, ...rest) => ['battle', 'trainers', id, 'kg', ...rest];
  const at = (...rest) => ['battle', 'kg', ...rest];
  const chars = () =>
    Object.entries(battle().trainers || {})
      .filter(([, t]) => t && t.kg)
      .map(([id, t]) => Object.assign({ id, name: t.name || id, img: t.image || '', foe: t.side === 'right' }, t.kg));
  const charOf = id => chars().find(c => c.id === id) || null;
  const mine = id => A().ST.seat === id;
  const canEdit = id => isGm() || mine(id);
  /* 모노노케의 수치를 보여도 되나 — GM 이 「능력까지」 보인 것만 PL 에게 */
  const known = c => isGm() || !c.foe || c.open === 'all';
  const fighting = c => !!c.pos;
  const standing = c => fighting(c) && !c.down;
  const hpOf = c => (c.hp == null ? c.hpMax : c.hp);
  const markOf = c => (c.mark == null ? c.markMax || 0 : c.mark);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const log = (text, card) => A().sysLog(text, 'battle', card ? { kgj: card } : undefined);
  /* 화면에만 있는 것: 고른 사람 · 겨누는 중인 공격 · 접은 것. 방에는 안 남는다 */
  const VIEW = { pick: '', aim: null, tab: '', rocks: false };
  let ROOT = null;
  /* 누르는 단추: data-do="이름|값|값" → 11_events 의 DO 표 */
  const act = (...words) => `data-do="${esc(words.join('|'))}"`;
  const button = (label, words, className, title) =>
    `<button type="button" class="${className || 'btn sm'}" ${act(...words)} ${title ? `title="${esc(title)}"` : ''}>${label}</button>`;
  /* 아래 손패에 보이는 사람: 고른 사람 → 내 자리 → (GM) 지금 차례 */
  function handOwner() {
    const list = chars();
    const find = id => list.find(c => c.id === id);
    return find(VIEW.pick) || find(A().ST.seat) || (isGm() && (find(meta().active) || list[0])) || null;
  }

  /* ── 조각 02_load.js — 자료집 받기 · 세션 노트에서 불러오기 · 되돌려 적기 ── */
  /* 규칙 · 그림 조각과 자료집(공유 DB kgdb)을 한 번만 받는다 */
  let booted = null;
  function boot() {
    if (!booted) {
      booted = ['bookdb', 'kgdb', 'kgart']
        .reduce((wait, name) => wait.then(() => A().ensure(name)), Promise.resolve())
        .then(() => X().load())
        .catch(error => {
          booted = null;
          A().toast('카미가카리 자료를 받지 못했어요: ' + error.message);
        });
    }
    return booted;
  }
  const isReady = () => !!(X() && ART() && X().DB.ready);

  async function linkedCamp() {
    const camp = await window.OM_NOTES.linked(true);
    if (!camp) throw new Error('이어 둔 세션 노트 캠페인이 없어요. 위 띠 「노트」에서 먼저 이어 주세요');
    return { id: camp.id, secret: window.OM_NOTES.secOf(camp.id) };
  }
  /* 세션 노트의 캐릭터(pc.kg)와 모노노케(kgn — GM 만) */
  async function sheetList() {
    await boot();
    const camp = await linkedCamp();
    const docs = await S().ntDocs(camp.id, camp.secret, ['pc', 'kgn']);
    return docs
      .filter(doc => doc.kind === 'kgn' || (doc.data || {}).kg)
      .map(({ id, kind, data }) => ({
        id,
        foe: kind === 'kgn',
        name: data.name || id,
        image: data.image || data.img || (data.kg || {}).img || '',
        stands: data.stands || [],
        standActive: +data.standActive || 0,
        data
      }));
  }
  const freshBank = n => Array.from({ length: n }, () => ({ v: rollDie(), used: false }));
  /* 시트 하나 → 방의 한 칸. 이미 있던 사람이면 생명력 · 영문 · 자리는 그대로 두고 수치만 새로 */
  function entryOf(x) {
    const old = (battle().trainers || {})[x.id] || {};
    const keep = old.kg || {};
    const kg = x.foe ? Object.assign(X().monSheet(x.data.row), { open: x.data.show || '', loot: x.data.row.loot || [] }) : X().pcSheet(x.data.kg);
    const hp = keep.hp != null ? keep.hp : x.foe || x.data.kg.hp == null ? kg.hpMax : x.data.kg.hp;
    const mark = keep.mark != null ? keep.mark : x.foe ? +x.data.row.mark || 0 : x.data.kg.mark;
    return Object.assign({}, old, {
      name: x.name,
      image: x.image,
      stands: x.stands,
      standActive: x.standActive,
      side: x.foe ? 'right' : 'left',
      kg: Object.assign({}, keep, kg, { hp: Math.min(hp, kg.hpMax), mark }, x.foe || keep.bank ? {} : { bank: freshBank(kg.bankMax) })
    });
  }
  /* 자리 고르기 창이 쓰는 둘 (app 10_seat.js SYS_SEATS) */
  async function seatList() {
    const have = battle().trainers || {};
    return (await sheetList()).filter(x => !x.foe && !have[x.id]).map(x => ({ id: x.id, name: x.name, image: x.image }));
  }
  async function seatEntry(id) {
    const x = (await sheetList()).find(one => one.id === id && !one.foe);
    return x ? entryOf(x) : null;
  }
  function loadRow(x) {
    const here = !!charOf(x.id);
    const face = ART().ring({ name: x.name, img: x.image, sp: x.foe && x.data.row.sp, hp: 1, hpMax: 1, mark: 0, markMax: 0 });
    const sub = x.foe
      ? `${x.data.row.boss ? '보스 · ' : ''}${x.data.row.sp} · 레벨 ${x.data.row.lv}`
      : `${x.data.kg.race || '종족 없음'} · 레벨 ${x.data.kg.lv}`;
    const count = x.foe ? `<input type="number" min="1" max="9" value="1" data-n="${esc(x.id)}" aria-label="몇 체">` : '';
    return `<label class="kgr-load ${here ? 'here' : ''}"><input type="checkbox" value="${esc(x.id)}" ${here || x.foe ? '' : 'checked'}>${face}<span><b>${esc(x.name)}</b><small>${esc(sub)}${here ? ' · 이미 있어요' : ''}</small></span>${count}</label>`;
  }
  /* 같은 모노노케를 여럿 들이면 둘째부터 이름에 번호를 붙인다 */
  function copiesOf(x, n) {
    const used = new Set(chars().map(c => c.id));
    if (!x.foe || (n === 1 && !used.has(x.id))) return [[x.id, entryOf(x)]];
    const out = [];
    for (let i = 1; out.length < n; i++) {
      const id = `${x.id}-${i}`;
      if (!used.has(id)) out.push([id, entryOf(Object.assign({}, x, { id, name: `${x.name} ${i}` }))]);
    }
    return out;
  }
  async function openLoad() {
    let list;
    try {
      list = await sheetList();
    } catch (error) {
      return A().toast(error.message);
    }
    if (!list.length) return A().toast('세션 노트에 카미가카리 시트가 없어요');
    const part = (title, rows) => (rows.length ? `<h4>${title}</h4><div class="kgr-loads">${rows.map(loadRow).join('')}</div>` : '');
    const modal = A().openModal(
      `<div class="kgr-win"><h3>불러오기</h3><p class="kgr-hint">세션 노트의 시트에서 받아요. 이미 방에 있는 캐릭터는 생명력과 영문을 그대로 두고 수치만 새로 받아요.</p>${part(
        '캐릭터',
        list.filter(x => !x.foe)
      )}${part(
        '모노노케 · NPC',
        list.filter(x => x.foe)
      )}<div class="kgr-foot"><button class="btn ghost" data-x>닫기</button><button class="btn pri" data-go>불러오기</button></div></div>`
    );
    modal.querySelector('[data-go]').onclick = async () => {
      const ids = [...modal.querySelectorAll('.kgr-load input[type=checkbox]:checked')].map(box => box.value);
      const ops = list
        .filter(x => ids.includes(x.id))
        .flatMap(x => copiesOf(x, +(modal.querySelector(`[data-n="${CSS.escape(x.id)}"]`) || { value: 1 }).value || 1))
        .map(([id, entry]) => [['battle', 'trainers', id], entry]);
      A().closeModal();
      if (!ops.length) return;
      await A().setMany(ops);
      log(`불러옴: ${ops.map(([, entry]) => entry.name).join(', ')}`);
    };
  }
  /* 세션에서 달라진 것을 세션 노트 시트에 되돌려 적는다. patch(시트) 가 시트를 고친다 */
  async function writeBack(id, patch) {
    const camp = await linkedCamp();
    const doc = await S().ntGet(camp.id, camp.secret, 'pc', id);
    if (!doc || !doc.data || !doc.data.kg) throw new Error('세션 노트에서 시트를 찾지 못했어요');
    const data = JSON.parse(JSON.stringify(doc.data));
    patch(data.kg);
    await S().ntPut(camp.id, camp.secret, 'pc', id, data, doc.vis || 'pub');
  }
  function keepState(sheet, c) {
    Object.assign(sheet, { hp: hpOf(c), mark: markOf(c), feel: c.feel || [] });
    /* 소지품은 시트의 줄 차례 그대로 방에 와 있다 — 수만 맞춘다 */
    (sheet.items || []).forEach((line, i) => {
      if ((c.items || [])[i]) line.c = c.items[i].c;
    });
  }
  async function saveToNote(id) {
    const c = charOf(id);
    try {
      await writeBack(id, sheet => keepState(sheet, c));
      A().toast(`${c.name} — 생명력 · 영문 · 소지품 · 감정을 시트에 적었어요`);
    } catch (error) {
      A().toast('시트에 적지 못했어요: ' + error.message);
    }
  }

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

  /* ── 조각 05_map.js — 전투지대: 마스 · 토큰 · 이동 ── */
  const MAP_BASE = { w: 12, h: 8 };
  const mapOf = () => Object.assign({}, MAP_BASE, meta().map);
  const cellName = pos => String.fromCharCode(65 + pos.y) + (pos.x + 1);
  const gap = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const sameCell = (a, b) => a && b && a.x === b.x && a.y === b.y;
  const isRock = pos => !!(mapOf().rocks || {})[`${pos.x}_${pos.y}`];
  const holderOf = pos => chars().find(c => sameCell(c.pos, pos));
  const engaged = c => chars().some(o => o.foe !== c.foe && standing(o) && c.pos && gap(o.pos, c.pos) === 1);
  /* 처음 서는 자리: 카미가카리는 왼쪽, 모노노케는 오른쪽부터 빈 칸 */
  function freeSpot(foe, taken = []) {
    const { w, h } = mapOf();
    const middle = (h - 1) / 2;
    /* 가운데 줄부터, 한 줄씩 건너 서서 이름이 겹치지 않게 */
    const rows = Array.from({ length: h }, (unused, y) => y).sort((a, b) => (a % 2) - (b % 2) || Math.abs(a - middle) - Math.abs(b - middle));
    for (let i = 0; i < w; i++) {
      const x = foe ? w - 2 - i : 1 + i;
      for (const y of rows) {
        const pos = { x, y };
        if (x >= 0 && x < w && !isRock(pos) && !holderOf(pos) && !taken.some(one => sameCell(one, pos))) return pos;
      }
    }
    return { x: 0, y: 0 };
  }
  /* 그 칸까지 가려면 무슨 이동인가 → {n: 이름, need: 쓰는 타이밍, text} · 못 가면 null */
  function moveKind(c, pos) {
    const half = (c.cond || []).some(one => (X().CONDITIONS[one.n] || {}).half);
    const [step, fight, run] = (c.move || [1, 1, 1]).map((n, i) => (half && i ? Math.ceil(n / 2) : n));
    const far = gap(c.pos, pos);
    if (!far) return null;
    if (engaged(c) && far <= fight) return { n: '이탈', far, text: '이탈하며 전투이동력만큼. 능동판정 주사위 −1' };
    if (far <= step) return { n: '간이이동', far, text: '행동을 쓰지 않아요' };
    if (far <= fight) return { n: '전투이동', far, text: '이 뒤로 사격 · 마법은 못 써요' };
    if (far <= run && (c.pos.x === pos.x || c.pos.y === pos.y)) return { n: '전력이동', far, text: '곧게만. 능동판정 주사위 −1' };
    return null;
  }
  const BAND = { 간이이동: 'step', 전투이동: 'fight', 전력이동: 'run', 이탈: 'leave' };
  function cellHtml(pos, c) {
    const kind = c && !holderOf(pos) && !isRock(pos) ? moveKind(c, pos) : null;
    const aim = VIEW.aim && charOf(VIEW.aim.by);
    const range = aim && aim.pos && VIEW.aim.range && gap(aim.pos, pos) <= VIEW.aim.range.n ? 'reach' : '';
    return `<button type="button" class="kgr-cell ${isRock(pos) ? 'rock' : ''} ${kind ? 'go ' + BAND[kind.n] : ''} ${range}" ${act('cell', pos.x, pos.y)} ${kind ? `title="${kind.n} ${kind.far}마스 — ${kind.text}"` : ''} aria-label="${cellName(pos)}"></button>`;
  }
  const inRange = (aim, from, to) => !aim.range || aim.range.all || (from.pos && to.pos && gap(from.pos, to.pos) <= (aim.range.n || 99));
  function tokenHtml(c) {
    const { w, h } = mapOf();
    const aim = VIEW.aim;
    const from = aim && charOf(aim.by);
    const targeted = aim ? aim.to.includes(c.id) : !!((meta().act || {}).to || {})[c.id];
    const state = [
      c.foe ? 'foe' : '',
      c.down ? 'down' : '',
      meta().active === c.id ? 'now' : '',
      (handOwner() || {}).id === c.id ? 'on' : '',
      targeted ? 'target' : '',
      aim && from && c.id !== aim.by ? (inRange(aim, from, c) ? 'can' : 'far') : ''
    ].join(' ');
    const face = Object.assign({}, c, { hp: hpOf(c), mark: markOf(c) }, known(c) ? {} : { markMax: 0 });
    const conds = (c.cond || []).map(one => `<i class="${(X().CONDITIONS[one.n] || {}).good ? 'good' : ''}">${esc(one.n.slice(0, 1))}</i>`).join('');
    return `<button type="button" class="kgr-tk ${state}" style="left:${((c.pos.x + 0.5) / w) * 100}%;top:${((c.pos.y + 0.5) / h) * 100}%" ${act('token', c.id)} title="${esc(c.name)}">${ART().ring(face)}<span>${esc(c.name)}</span>${conds ? `<em>${conds}</em>` : ''}</button>`;
  }
  /* 겨루는 공격이 있으면 쏜 쪽에서 맞는 쪽으로 빛줄기를 긋는다 */
  function beamHtml() {
    const now = meta().act;
    const from = now && charOf(now.by);
    if (!from || !from.pos) return '';
    const { w, h } = mapOf();
    const point = pos => [((pos.x + 0.5) / w) * 100, ((pos.y + 0.5) / h) * 100];
    const [x, y] = point(from.pos);
    const lines = Object.keys(now.to)
      .map(charOf)
      .filter(c => c && c.pos && c.id !== from.id)
      .map(c => {
        const [tx, ty] = point(c.pos);
        return `<line x1="${x}" y1="${y}" x2="${tx}" y2="${ty}"/>`;
      })
      .join('');
    return `<svg class="kgr-beam k-${now.kind}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>`;
  }
  function mapHtml() {
    const map = mapOf();
    const mover = handOwner();
    const walker = !VIEW.aim && !VIEW.rocks && mover && mover.pos && !mover.down && canEdit(mover.id) && meta().turn ? mover : null;
    const cells = Array.from({ length: map.w * map.h }, (unused, i) => cellHtml({ x: i % map.w, y: Math.floor(i / map.w) }, walker)).join('');
    const bg = map.bg ? `<i class="kgr-bg" style="background-image:url('${ART().cssu(map.bg)}')"></i>` : ART().seal('엘리멘탈 어뎁트', 'kgr-floor');
    const cols = Array.from({ length: map.w }, (unused, i) => `<span>${i + 1}</span>`).join('');
    const rows = Array.from({ length: map.h }, (unused, i) => `<span>${String.fromCharCode(65 + i)}</span>`).join('');
    return `<div class="kgr-map ${map.bg ? 'hasbg' : ''} ${VIEW.rocks ? 'rocks' : ''}" style="--w:${map.w};--h:${map.h}"><div class="kgr-cols">${cols}</div><div class="kgr-rows">${rows}</div><div class="kgr-board">${bg}<div class="kgr-grid">${cells}</div>${beamHtml()}${chars().filter(fighting).map(tokenHtml).join('')}</div></div>`;
  }

  /* ----- 누르기 ----- */
  function clickCell(x, y) {
    const pos = { x: +x, y: +y };
    if (VIEW.rocks) return A().set(at('map', 'rocks', `${pos.x}_${pos.y}`), isRock(pos) ? null : 1);
    const c = handOwner();
    if (VIEW.aim || !c || !c.pos || !canEdit(c.id) || isRock(pos)) return;
    const kind = moveKind(c, pos);
    /* GM 은 어디로든 옮길 수 있다(강제이동 · 배치). PL 은 이동력 안에서만 */
    if (!kind && !isGm()) return A().toast('이동력이 닿지 않는 마스예요');
    A().setMany([
      [path(c.id, 'pos'), pos],
      [path(c.id, 'moved'), kind ? kind.n : null]
    ]);
    if (meta().turn) log(`${c.name} — ${cellName(c.pos)} → ${cellName(pos)} ${kind ? `${kind.n} ${kind.far}마스` : '옮김'}`);
  }
  function clickToken(id) {
    if (VIEW.aim) return toggleTarget(id);
    VIEW.pick = VIEW.pick === id ? '' : id;
    draw();
  }
  function openMap() {
    const map = mapOf();
    const modal = A().openModal(
      `<div class="kgr-win"><h3>전투지대</h3><div class="kgr-form"><label><small>가로</small><input type="number" min="6" max="20" value="${map.w}" data-k="w"></label><label><small>세로</small><input type="number" min="4" max="14" value="${map.h}" data-k="h"></label><label class="wide"><small>배경 그림 주소</small><input type="text" value="${esc(map.bg || '')}" data-k="bg" placeholder="비우면 영문 바닥"></label></div><div class="kgr-foot"><label class="btn ghost">배경 그림 올리기<input type="file" accept="image/*" hidden data-file></label><button class="btn ghost" data-rock>장애물 놓기</button><span class="kgr-sp"></span><button class="btn ghost" data-x>닫기</button><button class="btn pri" data-go>바꾸기</button></div></div>`
    );
    const field = key => modal.querySelector(`[data-k="${key}"]`);
    modal.querySelector('[data-file]').onchange = async e => {
      try {
        A().toast('배경을 올리는 중이에요…');
        field('bg').value = await S().uploadImage(`rooms/${A().ST.room}/kgmap`, e.target.files[0]);
        A().toast('올렸어요. 「바꾸기」를 누르면 깔려요');
      } catch (error) {
        A().toast('배경을 못 올렸어요: ' + error.message);
      }
    };
    modal.querySelector('[data-rock]').onclick = () => {
      VIEW.rocks = true;
      A().closeModal();
      draw();
    };
    modal.querySelector('[data-go]').onclick = () => {
      const next = {
        w: clamp(+field('w').value || 12, 6, 20),
        h: clamp(+field('h').value || 8, 4, 14),
        bg: field('bg').value.trim(),
        rocks: map.rocks || {}
      };
      /* 판이 줄면 밖으로 나간 사람을 안으로 당긴다 */
      const pulled = chars()
        .filter(c => c.pos && (c.pos.x >= next.w || c.pos.y >= next.h))
        .map(c => [path(c.id, 'pos'), { x: Math.min(c.pos.x, next.w - 1), y: Math.min(c.pos.y, next.h - 1) }]);
      A().setMany([[at('map'), next], ...pulled]);
      A().closeModal();
    };
  }

  /* ── 조각 06_turn.js — 턴 진행: 개시 → 행동 → 종료 → 정리 ── */
  const PHASES = [
    ['open', '개시', '개시 타이밍의 탤런트를 쓰는 때예요'],
    ['act', '행동', '행동치가 높은 차례로 준비 1번 · 공격 1번'],
    ['end', '종료', '종료 타이밍의 탤런트를 쓰는 때예요'],
    ['mend', '정리', '맹독 같은 상태를 처리해요. 다음 턴에 영력이 돌아와요']
  ];
  /* 행동치 차례(같으면 PC 먼저). 대기한 사람은 뒤로 */
  const turnOrder = () =>
    chars()
      .filter(standing)
      .sort((a, b) => !!(a.done || {}).wait - !!(b.done || {}).wait || (b.val.행동치 || 0) - (a.val.행동치 || 0) || a.foe - b.foe);
  const waiting = () => turnOrder().filter(c => !(c.done || {}).end);
  function coinHtml(c) {
    const done = c.done || {};
    const face = Object.assign({}, c, { hp: hpOf(c), markMax: 0 });
    return `<button type="button" class="kgr-coin ${c.foe ? 'foe' : ''} ${meta().active === c.id && meta().phase === 'act' ? 'now' : ''} ${done.end ? 'done' : ''}" ${act('pick', c.id)} title="${esc(c.name)}${known(c) ? ` · 행동치 ${c.val.행동치 || 0}` : ''}${done.wait ? ' · 대기' : ''}">${ART().ring(face)}<i>${known(c) ? c.val.행동치 || 0 : '?'}</i></button>`;
  }
  function railHtml() {
    const { turn, phase } = meta();
    const gm = isGm();
    const stuff = [
      button('불러오기', ['load'], 'btn sm ghost'),
      button('전투지대', ['map'], 'btn sm ghost'),
      button('법칙장해', ['law'], 'btn sm ghost'),
      button('정산', ['settle-all'], 'btn sm ghost')
    ];
    const tools = !gm
      ? ''
      : turn
        ? `<details class="kgr-more"><summary class="btn sm ghost">도구</summary><div>${stuff.join('')}${button('전투 끝', ['stop'], 'btn sm')}</div></details>`
        : `<span class="kgr-tools">${stuff.join('')}</span>`;
    if (!turn) {
      const ready = chars().length;
      return `<div class="kgr-rail idle"><strong>${ready ? '전투 준비' : '카미가카리'}</strong><span class="kgr-hint">${ready ? '토큰을 놓고 전투를 시작해요' : '세션 노트에서 캐릭터를 불러오면 시작할 수 있어요'}</span><span class="kgr-sp"></span>${tools}${gm && ready ? button('전투 시작', ['start'], 'btn sm pri') : ''}</div>`;
    }
    const steps = PHASES.map(([key, name, text]) => `<li class="${phase === key ? 'on' : ''}" title="${text}">${name}</li>`).join('');
    const next = gm ? button(nextWord(), ['next'], 'btn sm pri') : '';
    return `<div class="kgr-rail"><div class="kgr-turn"><small>턴</small><b>${turn}</b></div><ol class="kgr-steps">${steps}</ol><div class="kgr-order">${turnOrder().map(coinHtml).join('')}</div><span class="kgr-sp"></span>${tools}${next}</div>`;
  }
  function nextWord() {
    if (meta().phase === 'open') return '행동으로';
    if (meta().phase === 'act') return waiting().length > 1 ? '다음 차례' : '종료로';
    return meta().phase === 'end' ? '정리로' : '다음 턴';
  }

  /* ----- 진행 ----- */
  function startBattle() {
    const spots = [];
    const place = c => {
      if (c.pos) return [];
      const pos = freeSpot(c.foe, spots);
      spots.push(pos);
      return [[path(c.id, 'pos'), pos]];
    };
    const ops = chars()
      .filter(c => !c.down)
      .flatMap(c => [...place(c), [path(c.id, 'done'), null], [path(c.id, 'moved'), null], [path(c.id, 'uses'), dropUses(c, ['턴', '전투'])]]);
    A().setMany([...ops, [at('turn'), 1], [at('phase'), 'open'], [at('active'), null], [at('act'), null]]);
    log('전투 시작 — 1턴 개시');
  }
  /* 쓴 횟수에서 그 단위(턴 · 전투 · 씬)의 것만 지운 나머지 */
  const dropUses = (c, units) => {
    const left = Object.fromEntries(Object.entries(c.uses || {}).filter(([, use]) => use && !units.includes(use.per)));
    return Object.keys(left).length ? left : null;
  };
  /* 쓴 영력은 다시 굴려 돌아오고, 초과영력은 사라진다 */
  const refillOps = c =>
    c.bank
      ? [
          [path(c.id, 'bank'), c.bank.map(one => (one.used ? { v: rollDie(), used: false } : one))],
          [path(c.id, 'extra'), null]
        ]
      : [];
  function endTurnOf(id) {
    const rest = waiting().filter(c => c.id !== id);
    A().setMany([
      [path(id, 'done', 'end'), true],
      ...(rest.length
        ? [[at('active'), rest[0].id]]
        : [
            [at('active'), null],
            [at('phase'), 'end']
          ])
    ]);
    if (!rest.length) log('모두 움직였어요 — 종료 타이밍');
  }
  function waitTurn(id) {
    const rest = waiting().filter(c => c.id !== id);
    if (!rest.length) return A().toast('더 늦게 움직일 사람이 없어요');
    A().setMany([
      [path(id, 'done', 'wait'), true],
      [at('active'), rest[0].id]
    ]);
    log(`${charOf(id).name} — 대기`);
  }
  /* 정리: 맹독은 강도만큼 생명력을 깎는다 */
  function mendOps() {
    return chars()
      .filter(standing)
      .flatMap(c => {
        const poison = (c.cond || []).find(one => one.n === '맹독');
        if (!poison) return [];
        const next = Math.max(0, hpOf(c) - (poison.pow || 1));
        log(`${c.name} — 맹독 ${poison.pow || 1} (생명력 ${hpOf(c)} → ${next})`);
        return hpOps(c, next);
      });
  }
  function nextPhase() {
    const { phase, turn } = meta();
    if (phase === 'open') {
      const [first] = turnOrder();
      return A().setMany([
        [at('phase'), first ? 'act' : 'end'],
        [at('active'), first ? first.id : null]
      ]);
    }
    if (phase === 'act') {
      const now = meta().active || (waiting()[0] || {}).id;
      return now ? endTurnOf(now) : A().set(at('phase'), 'end');
    }
    if (phase === 'end') return A().setMany([[at('phase'), 'mend'], ...mendOps()]);
    const ops = chars().flatMap(c => [
      [path(c.id, 'done'), null],
      [path(c.id, 'moved'), null],
      [path(c.id, 'uses'), dropUses(c, ['턴'])],
      ...refillOps(c)
    ]);
    A().setMany([...ops, [at('turn'), turn + 1], [at('phase'), 'open'], [at('active'), null]]);
    log(`${turn + 1}턴 개시 — 쓴 영력이 돌아왔어요`);
  }
  /* 전투가 끝나면 쓰러뜨린 모노노케의 레벨 ÷ 5(올림)만큼 영문이 돌아오고, 쓰러뜨린 것은 정산 장부(battle.kg.tally)에 적힌다 */
  async function stopBattle() {
    if (!(await A().askOk('전투를 끝낼까요? 차례와 판 위의 자리가 비워져요. 생명력 · 영문은 그대로예요.', '전투 끝', '그만'))) return;
    const beaten = chars().filter(c => c.foe && c.pos && c.down);
    const gain = beaten.reduce((n, c) => n + Math.ceil((+c.lv || 0) / 5), 0);
    const healed = c => (c.foe || !c.pos || !gain ? [] : [[path(c.id, 'mark'), Math.min(c.markMax, markOf(c) + gain)]]);
    const ops = chars().flatMap(c => [
      ...healed(c),
      [path(c.id, 'pos'), null],
      [path(c.id, 'done'), null],
      [path(c.id, 'moved'), null],
      [path(c.id, 'uses'), dropUses(c, ['턴', '전투'])],
      ...refillOps(c)
    ]);
    const spoils = (tally().foes || []).concat(beaten.map(c => ({ n: c.name, lv: +c.lv || 0, loot: c.loot || [] })));
    A().setMany([...ops, [at('turn'), null], [at('phase'), null], [at('active'), null], [at('act'), null], [at('tally', 'foes'), spoils]]);
    log(`전투 끝${gain ? ` — 쓰러뜨린 모노노케만큼 영문 ${gain} 회복` : ''}`);
  }

  /* ── 조각 07_hand.js — 손패: 영력 · 탤런트 · 무기 · 소지품 ── */
  /* 방에는 탤런트의 번호만 있고 글은 자료집에서 읽는다. 직접 만든 탤런트는 통째로 들어 있다 */
  const talentsIn = c => (c.tal || []).map(one => (typeof one === 'string' ? X().find('talents', one) : one)).filter(Boolean);
  const usesLeft = (c, t) => {
    const limit = X().limitOf(t);
    return limit ? limit.n - (((c.uses || {})[t.n] || {}).n || 0) : Infinity;
  };
  const openFaces = c => (c.bank || []).map((one, i) => ({ v: one.v, i, used: one.used })).filter(one => !one.used);
  /* 지금 낼 수 있는 영력 묶음(자리 번호) — 없으면 null */
  function payPick(c, t) {
    const open = openFaces(c);
    const found = X().costPick(
      X().costOf(t.c),
      open.map(one => one.v),
      +c.extra || 0
    );
    return found && { idx: found.idx.map(i => open[i].i), extra: found.extra };
  }
  /* 지금 쓸 수 있는 타이밍: 단계가 개시 · 종료면 그것만, 행동이면 내 차례에 준비 · 공격. 방어 · 특수는 늘 */
  function timely(c, t) {
    const when = String(t.t || '상시').split('/');
    if (when.includes('상시')) return false;
    if (!meta().turn || when.some(one => one === '특수' || one === '방어')) return true;
    const phase = { open: '개시', end: '종료' }[meta().phase];
    if (phase) return when.includes(phase);
    const done = c.done || {};
    return meta().active === c.id && ((when.includes('준비') && !done.prep) || (when.includes('공격') && !done.atk));
  }
  function whyNot(c, t) {
    if (usesLeft(c, t) <= 0) return '쓸 수 있는 횟수를 다 썼어요';
    if (!payPick(c, t)) return '영력이 모자라요';
    return timely(c, t) ? '' : '지금은 쓰는 때가 아니에요';
  }
  const TABS = ['지금', '개시', '준비', '공격', '방어', '특수', '종료', '상시'];
  function tabOf(c) {
    return VIEW.tab || (meta().turn && !c.foe ? '지금' : '공격');
  }
  function talentHand(c, tab) {
    const rows = talentsIn(c)
      .map(t => ({ t, why: whyNot(c, t) }))
      .filter(({ t, why }) =>
        tab === '지금'
          ? !why
          : String(t.t || '상시')
              .split('/')
              .includes(tab)
      );
    return rows
      .map(({ t, why }) => {
        const passive = tab === '상시';
        const left = usesLeft(c, t);
        const note = why && !passive ? `<small class="why">${why}</small>` : left < Infinity ? `<small>${left}번 남음</small>` : '';
        return ART().talent(t, {
          attr: act('card', c.id, t.id || t.n),
          cls: `kgr-tal ${why && !passive ? 'dim' : ''}`,
          short: true,
          foot: `${note}${canEdit(c.id) && !passive ? button('쓰기', ['use', c.id, t.id || t.n], 'btn xs ' + (why ? 'ghost' : 'pri')) : ''}`
        });
      })
      .join('');
  }
  /* 무기로 그냥 때리기 (무기공격) */
  function weaponHand(c) {
    return (c.weapons || [])
      .map((w, i) => {
        const spent = (c.done || {}).atk || (meta().turn && meta().active !== c.id);
        return `<article class="kgr-weapon ${spent ? 'dim' : ''}"><i>${esc(w.form)}</i><div><b>${esc(w.n)}</b><small>${esc(w.range.text)} · ${esc(w.tg)}${w.el ? ` · ${esc(w.el)}` : ''}</small><p><span>${w.kind === '마법' ? '발동' : '명중'} ${X().signed(w.hit)}</span><span>데미지 ${w.rank > 1 ? w.rank + '랭크 ' : ''}${X().signed(w.dmg)}</span></p></div>${canEdit(c.id) ? button('공격', ['weapon', c.id, i], 'btn xs pri') : ''}</article>`;
      })
      .join('');
  }
  function foeHand(c) {
    return (c.atk || [])
      .map((one, i) => {
        const read = X().monAttack(one);
        const can = !!read.dice;
        const limit = read.limit;
        const used = limit ? (((c.uses || {})[one.n] || {}).n || 0) >= limit.n : false;
        return `<article class="kgr-weapon foe ${used ? 'dim' : ''}"><div><b>${esc(one.n)}</b><small>${esc(String(one.h || '').replace(/\//g, ' · '))}${limit ? ` · ${limit.per}마다 ${limit.n}번` : ''}</small><p class="fx">${ART().rich(one.fx || '')}</p></div>${canEdit(c.id) ? button(can ? '공격' : '쓰기', [can ? 'foeatk' : 'foeuse', c.id, i], 'btn xs ' + (can ? 'pri' : 'ghost')) : ''}</article>`;
      })
      .join('');
  }
  function itemHand(c) {
    return (c.items || [])
      .map(
        (item, i) =>
          `<article class="kgr-item ${item.c ? '' : 'dim'}"><b>${esc(item.n)}<i>×${item.c}</i></b><p>${ART().rich(item.fx || '')}</p>${canEdit(c.id) && item.c ? button('쓰기', ['item', c.id, i], 'btn xs ghost') : ''}</article>`
      )
      .join('');
  }
  function bankBar(c) {
    if (!c.bank) return '';
    const E = canEdit(c.id);
    const dice = c.bank
      .map(
        (one, i) =>
          `<button type="button" class="kgr-spirit ${one.used ? 'used' : ''} ${+c.gift ? 'gift' : ''}" ${E && +c.gift && !one.used ? act('gift', c.id, i) : 'disabled'} title="${one.used ? '썼어요. 턴이 끝나면 돌아와요' : `눈 ${one.v}`}">${ART().die(one.v)}</button>`
      )
      .join('');
    const wild = Array.from({ length: +c.extra || 0 }, () => `<span class="kgr-spirit">${ART().die(0)}</span>`).join('');
    const extra = E
      ? `<span class="kgr-wild">${button('−', ['extra', c.id, -1], 'kgr-mini', '초과영력 빼기')}<small>초과영력</small>${button('+', ['extra', c.id, 1], 'kgr-mini', '초과영력 얻기')}</span>`
      : '';
    return `<div class="kgr-bank"><small>영력</small>${dice}${wild}${extra}${+c.gift ? '<em>크리티컬! 원하는 눈으로 바꿀 영력을 누르세요</em>' : ''}</div>`;
  }
  function handButtons(c) {
    if (!canEdit(c.id)) return '';
    const acting = meta().phase === 'act' && meta().active === c.id;
    const done = c.done || {};
    return `<div class="kgr-hb">${button('판정', ['judge', c.id], 'btn sm')}${c.foe ? '' : button('영문연소', ['burn', c.id], 'btn sm')}${acting ? `<span class="kgr-acts"><i class="${done.prep ? 'off' : ''}">준비</i><i class="${done.atk ? 'off' : ''}">공격</i></span>${c.foe || done.wait ? '' : button('대기', ['wait', c.id], 'btn sm ghost')}${button('차례 끝', ['endturn', c.id], 'btn sm pri')}` : ''}</div>`;
  }
  function handHtml() {
    const c = handOwner();
    if (!c)
      return `<div class="kgr-hand none"><span>${isGm() ? '불러오기에서 캐릭터와 모노노케를 들여요' : '자리에 앉으면 내 손패가 여기에 펼쳐져요'}</span></div>`;
    const face = Object.assign({}, c, { hp: hpOf(c), mark: markOf(c) }, known(c) ? {} : { markMax: 0 });
    const head = `<div class="kgr-me">${ART().ring(face)}<div><b>${esc(c.name)}</b>${vitals(c)}</div></div>`;
    if (!known(c))
      return `<div class="kgr-hand"><div class="kgr-left">${head}</div><div class="kgr-cards"><p class="kgr-hint">아직 정체를 몰라요. 식별에 성공하면 GM 이 열어 줘요.</p></div></div>`;
    const tab = tabOf(c);
    const tabs = (c.foe ? [] : TABS)
      .concat(c.foe ? [] : '소지품')
      .map(name => `<button type="button" class="${name === tab ? 'on' : ''}" ${act('handtab', name)}>${name}</button>`)
      .join('');
    const cards = c.foe
      ? foeHand(c)
      : tab === '소지품'
        ? itemHand(c)
        : (tab === '공격' || (tab === '지금' && timely(c, { t: '공격' })) ? weaponHand(c) : '') + talentHand(c, tab);
    return `<div class="kgr-hand"><div class="kgr-left">${head}${bankBar(c)}${handButtons(c)}</div><div class="kgr-right">${tabs ? `<nav class="kgr-tabs">${tabs}</nav>` : ''}<div class="kgr-cards">${cards || '<p class="kgr-hint">지금 낼 수 있는 카드가 없어요.</p>'}</div></div>${trayHtml(c)}</div>`;
  }

  /* 카드를 누르면 글을 다 편 큰 카드로 */
  function openCard(id, key) {
    const c = charOf(id);
    const t = talentsIn(c).find(one => (one.id || one.n) === key);
    const use = canEdit(id) && !/^상시$/.test(t.t || '상시') ? '<button class="btn pri" data-go>쓰기</button>' : '';
    const modal = A().openModal(
      `<div class="kgr-win"><div class="kgr-cards big">${ART().talent(t)}</div><div class="kgr-foot"><button class="btn ghost" data-x>닫기</button>${use}</div></div>`
    );
    const go = modal.querySelector('[data-go]');
    if (go)
      go.onclick = () => {
        A().closeModal();
        useTalent(id, key);
      };
  }

  /* ----- 쓰기 ----- */
  const payOps = (c, pay) => [
    ...(pay.idx.length ? [[path(c.id, 'bank'), c.bank.map((one, i) => (pay.idx.includes(i) ? { v: one.v, used: true } : one))]] : []),
    ...(pay.extra ? [[path(c.id, 'extra'), (+c.extra || 0) - pay.extra || null]] : [])
  ];
  function useOps(c, name, limit) {
    if (!limit) return [];
    const had = ((c.uses || {})[name] || {}).n || 0;
    return [[path(c.id, 'uses'), Object.assign({}, c.uses, { [name]: { per: limit.per, n: had + 1 } })]];
  }
  const spendTiming = (c, when) => {
    const key = { 준비: 'prep', 공격: 'atk' }[String(when || '').split('/')[0]];
    return key && meta().turn ? [[path(c.id, 'done', key), true]] : [];
  };
  const costWords = (c, pay) =>
    pay.idx
      .map(i => c.bank[i].v)
      .concat(Array(pay.extra).fill('초과'))
      .join(' · ') || '없음';
  async function useTalent(id, key) {
    const c = charOf(id);
    const t = talentsIn(c).find(one => (one.id || one.n) === key);
    if (!t) return;
    const why = whyNot(c, t);
    if (why && !(await A().askOk(`${why}. 그래도 《${t.n}》를 쓸까요?`, '쓰기', '그만'))) return;
    const modes = X().attackRead(t);
    if (modes.length) return startAim(c, talentAim(c, t, modes));
    const pay = payPick(c, t) || { idx: [], extra: 0 };
    A().setMany([...payOps(c, pay), ...useOps(c, t.n, X().limitOf(t)), ...spendTiming(c, t.t)]);
    log(`${c.name} — 《${t.n}》 (영력 ${costWords(c, pay)})`, {
      t: 'talent',
      name: c.name,
      img: c.img,
      tal: t,
      pay: pay.idx.map(i => c.bank[i].v).concat(Array(pay.extra).fill(0))
    });
  }
  function useItem(id, index) {
    const c = charOf(id);
    const item = c.items[+index];
    A().set(
      path(id, 'items'),
      c.items.map((one, i) => (i === +index ? Object.assign({}, one, { c: Math.max(0, one.c - 1) }) : one))
    );
    log(`${c.name} — ${item.n} 사용 (남은 수 ${item.c - 1})\n${item.fx || ''}`, {
      t: 'item',
      name: c.name,
      img: c.img,
      item: { n: item.n, fx: item.fx, left: item.c - 1 }
    });
  }
  function useFoeSkill(id, index) {
    const c = charOf(id);
    const one = c.atk[+index];
    const read = X().monAttack(one);
    A().setMany([...useOps(c, one.n, read.limit), ...spendTiming(c, read.when)]);
    log(`${c.name} — 《${one.n}》`, c.open === 'all' ? { t: 'foe', name: c.name, img: c.img, skill: one } : undefined);
  }
  function openGift(id, index) {
    const modal = A().openModal(
      `<div class="kgr-win small"><h3>어떤 눈으로 바꿀까요</h3><div class="kgr-row">${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="kgr-pick" data-v="${n}">${ART().die(n)}</button>`).join('')}</div></div>`
    );
    modal.addEventListener('click', e => {
      const pick = e.target.closest('[data-v]');
      if (!pick) return;
      const c = charOf(id);
      A().setMany([
        [path(id, 'bank'), c.bank.map((one, i) => (i === +index ? { v: +pick.dataset.v, used: false } : one))],
        [path(id, 'gift'), (+c.gift || 1) - 1 || null]
      ]);
      A().closeModal();
    });
  }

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

  /* ── 조각 10_law.js — 법칙장해: 감지 → 돌파 · 소거 ── */
  /* battle.kg.law = {id(자료집 번호), stage('sense' | 'choose' | 'erase'), seen(0 모름 · 1 소거법만 · 2 전부), tries{사람: {total, win}}} */
  const lawNow = () => {
    const law = meta().law;
    return law ? Object.assign({ tries: {} }, law, { row: X().find('hazards', law.id) || {} }) : null;
  };
  const inScene = () => {
    const pcs = chars().filter(c => !c.foe);
    const here = (meta().scene || {}).in || {};
    return pcs.some(c => here[c.id]) ? pcs.filter(c => here[c.id]) : pcs;
  };
  const senseGoals = row => (String(row.det).match(/\d+/g) || []).map(Number);
  const eraseRule = row => {
    const found = String(row.era).match(/【(.+?)】\s*(\d+)/);
    return found ? { stat: found[1], goal: +found[2] } : null;
  };
  const needCount = row => (row.need === '전원' ? inScene().length : parseInt(row.need, 10) || 1);
  function openLaw() {
    if (meta().law) return A().toast('이미 법칙장해가 놓여 있어요. 먼저 끝내거나 거둬 주세요');
    const rows = X()
      .DB.hazards.map(
        row =>
          `<button type="button" class="kgr-law" data-id="${esc(row.id)}"><b>${esc(row.n)}</b><em>강도 ${esc(row.pow)}</em><span>${esc(row.d)}</span><small>감지 ${esc(row.det)} · 소거 ${esc(row.era)} (${esc(row.need)}) · 데미지 ${esc(row.dmg)}</small></button>`
      )
      .join('');
    const modal = A().openModal(
      `<div class="kgr-win"><h3>법칙장해 놓기</h3><input type="search" class="kgr-text" placeholder="이름 · 설명으로 찾기" aria-label="찾기"><div class="kgr-laws">${rows}</div><div class="kgr-foot"><button class="btn ghost" data-x>닫기</button></div></div>`
    );
    modal.querySelector('input').oninput = e => {
      const word = e.target.value.trim();
      modal.querySelectorAll('.kgr-law').forEach(row => (row.hidden = !!word && !row.textContent.includes(word)));
    };
    modal.querySelector('.kgr-laws').onclick = e => {
      const pick = e.target.closest('.kgr-law');
      if (!pick) return;
      const row = X().find('hazards', pick.dataset.id);
      const open = !senseGoals(row).length;
      A().closeModal();
      A().set(at('law'), { id: row.id, stage: open ? 'choose' : 'sense', seen: open ? 2 : 0 });
      log(open ? `법칙장해 「${row.n}」` : '기이한 일그러짐이 느껴져요 — 법칙장해를 감지해 보세요');
    };
  }
  const lawFact = (label, text) => `<div><small>${label}</small><b>${esc(text)}</b></div>`;
  function lawHtml() {
    const law = lawNow();
    if (!law) return '';
    const { row, stage, tries } = law;
    const seen = isGm() ? 2 : law.seen || 0;
    const erase = eraseRule(row);
    const facts = seen ? [lawFact('소거', row.era), lawFact('필요 인원', row.need)] : [];
    if (seen > 1) facts.unshift(lawFact('강도', row.pow));
    if (seen > 1)
      facts.push(
        lawFact('특수데미지', row.dmg),
        lawFact('패널티', row.pen),
        lawFact('대상', row.tg),
        lawFact('얻는 것', row.ea),
        lawFact('술자', row.eb)
      );
    const people = inScene()
      .map(c => {
        const done = tries[c.id];
        const ask =
          !done && canEdit(c.id) && stage !== 'choose'
            ? button(stage === 'sense' ? '감지' : `${erase ? erase.stat : ''} 판정`, ['lawroll', c.id], 'btn xs pri')
            : '';
        return `<li class="${done ? (done.win ? 'win' : 'lose') : ''}">${ART().ring(Object.assign({}, c, { hp: hpOf(c), markMax: 0 }))}<span>${esc(c.name)}</span>${done ? `<b>${done.total}</b>` : ask}</li>`;
      })
      .join('');
    const wins = Object.values(tries).filter(one => one.win).length;
    const gm = isGm()
      ? {
          sense: button('감지 마치기', ['lawstep'], 'btn sm pri'),
          choose: button('돌파', ['lawbreak'], 'btn sm pri') + (erase ? button('소거', ['lawerase'], 'btn sm') : ''),
          erase: button(`소거 마치기 (${wins}/${needCount(row)})`, ['lawstep'], 'btn sm pri')
        }[stage] + button('거두기', ['lawoff'], 'btn sm ghost')
      : '';
    const hint = {
      sense: '행운으로 감지해요. 한 명만 성공해도 모두가 알아요',
      choose: '다 같이 돌파할지 소거할지 정해요',
      erase: `${needCount(row)}명이 성공해야 지워져요`
    }[stage];
    return `<div class="kgr-lawbox"><div class="kgr-lawh">${ART().seal(row.n || '법칙장해')}<div><small>법칙장해</small><b>${seen > 1 ? esc(row.n) : '정체를 알 수 없는 일그러짐'}</b><span>${seen > 1 ? esc(row.d) : hint}</span></div></div>${facts.length ? `<div class="kgr-facts">${facts.join('')}</div>` : ''}<ul>${people}</ul><footer><small>${seen > 1 ? hint : ''}</small><span class="kgr-sp"></span>${gm}</footer></div>`;
  }

  /* ----- 판정과 결말 ----- */
  function lawRoll(id) {
    const { stage, row } = lawNow();
    if (stage === 'sense') return openJudge(id, { key: 'd:감지', label: '법칙장해 감지', tag: 'law' });
    const rule = eraseRule(row);
    const short = Math.max(0, needCount(row) - inScene().length);
    return openJudge(id, { key: 's:' + rule.stat, label: '법칙장해 소거', goal: rule.goal + short * 2, tag: 'law' });
  }
  /* 꼬리표가 붙은 굴림의 뒷일 (03_roll settleRoll 이 부른다) */
  function tagDone(c, roll, read) {
    if (roll.tag === 'enter') return read.win && A().set(at('scene', 'in', c.id), true);
    const law = roll.tag === 'law' && lawNow();
    if (!law) return;
    const [low] = senseGoals(law.row);
    const win = law.stage === 'sense' ? read.crit || (!read.fumble && read.total >= low) : read.win;
    return A().set(at('law', 'tries', c.id), { total: read.total, win, crit: read.crit || null });
  }
  function lawStep() {
    const law = lawNow();
    const done = Object.values(law.tries);
    if (law.stage === 'erase') return lawEnd(done.filter(one => one.win).length >= needCount(law.row) ? 'erased' : 'failed');
    if (!done.some(one => one.win)) return lawEnd('unseen');
    const high = senseGoals(law.row)[1] || 0;
    const seen = done.some(one => one.win && (one.crit || one.total >= high)) ? 2 : 1;
    A().setMany([
      [at('law', 'stage'), 'choose'],
      [at('law', 'seen'), seen],
      [at('law', 'tries'), null]
    ]);
    return log(seen > 1 ? `법칙장해를 간파했어요 — 「${law.row.n}」` : '법칙장해를 지우는 법을 알아냈어요');
  }
  /* 「【영문】을 [강도]+2만큼」 · 「【생명력】이 20」 · 「영력 2개를 임의의 눈으로」처럼 수로 읽히는 이득만 바로 적용한다 */
  function lawGift(row, c) {
    const text = String(row.ea);
    const power = +row.pow || 0;
    const mark = text.match(/【영문】을.*?\[강도\]\s*(?:([+×-])\s*(\d+))?/);
    if (mark) return { mark: Math.max(0, mark[1] === '×' ? power * +mark[2] : power + (+((mark[1] || '+') + (mark[2] || 0)) || 0)) };
    if (/【생명력】.*최대치/.test(text)) return { hp: c.hpMax };
    const heal = text.match(/【생명력】이\s*(\d+)/);
    if (heal) return { hp: +heal[1] };
    const wild = text.match(/\[영력\]\s*(\d+)개를 임의의 눈/);
    return wild ? { gift: +wild[1] } : {};
  }
  /* 특수데미지 글 → 굴린 값. 「4d」 · 「20(장갑무효)」 · 「강도+2d」 · 「강도d」 */
  function lawDamage(row) {
    const text = String(row.dmg);
    const power = +row.pow || 0;
    const dice = text.match(/(\d+|강도)d/);
    const flat = /강도\+/.test(text) ? power : dice ? 0 : parseInt(text, 10) || 0;
    const faces = dice ? rollDice(dice[1] === '강도' ? power : +dice[1]) : [];
    return { n: sumOf(faces) + flat, faces, pierce: /장갑무효/.test(text), heal: /회복/.test(text) };
  }
  const LAW_END = {
    broken: { word: '돌파', gain: true, mark: 5, hurt: true, caster: true },
    erased: { word: '소거', gain: true, mark: 0, hurt: false, caster: false },
    failed: { word: '소거 실패', gain: false, mark: 0, hurt: true, caster: true },
    unseen: { word: '감지 실패', gain: false, mark: 0, hurt: true, caster: true }
  };
  function lawEnd(how) {
    const { row } = lawNow();
    const end = LAW_END[how];
    const hurt = end.hurt ? lawDamage(row) : { n: 0, faces: [] };
    const hurtAll = how !== 'failed' || !/참가/.test(row.tg);
    const tried = lawNow().tries;
    const ops = inScene().flatMap(c => {
      const gift = end.gain ? lawGift(row, c) : {};
      const taken = (hurtAll || tried[c.id]) && hurt.n ? (hurt.heal ? -hurt.n : Math.max(0, hurt.n - (hurt.pierce ? 0 : c.val.장갑 || 0))) : 0;
      const hp = clamp(hpOf(c) + (gift.hp || 0), 0, c.hpMax);
      const mark = Math.min(c.markMax, markOf(c) + end.mark + (gift.mark || 0));
      return [
        ...hpOps(c, clamp(hp - taken, 0, c.hpMax)),
        [path(c.id, 'mark'), mark],
        ...(gift.gift ? [[path(c.id, 'gift'), (+c.gift || 0) + gift.gift]] : [])
      ];
    });
    A().setMany([...ops, [at('law'), null], [at('tally', 'laws'), (tally().laws || 0) + 1]]);
    const words = [
      end.mark ? `영문 ${end.mark} 회복` : '',
      end.gain && row.ea !== '없음' ? row.ea : '',
      hurt.n ? `특수${hurt.heal ? '회복' : '데미지'} ${hurt.n}${hurt.pierce ? ' (장갑 무시)' : ''}` : '',
      end.hurt && row.pen !== '없음' ? `패널티 ${row.pen}` : '',
      end.caster ? `술자: ${row.eb}` : ''
    ].filter(Boolean);
    log(`법칙장해 「${row.n}」 ${end.word}\n${words.join('\n')}`, {
      t: 'law',
      n: row.n,
      word: end.word,
      good: how === 'erased' || how === 'broken',
      faces: hurt.faces,
      lines: words
    });
  }

  /* ── 조각 11_scene.js — RP 화면의 씬 띠 · 사람 카드 ── */
  let RP_BAR = null;
  let RP_CARDS = null;
  const scene = () => meta().scene || {};
  function sceneBarHtml() {
    const { n, title } = scene();
    const here = scene().in || {};
    const pcs = chars().filter(c => !c.foe);
    const faces = pcs
      .map(
        c =>
          `<button type="button" class="kgr-here ${here[c.id] ? 'on' : ''}" ${isGm() ? act('sceneput', c.id) : 'disabled'} title="${esc(c.name)} — ${here[c.id] ? '등장' : '미등장'}${isGm() ? ' (누르면 바꿔요)' : ''}">${ART().ring(Object.assign({}, c, { hp: hpOf(c), markMax: 0 }))}</button>`
      )
      .join('');
    const me = charOf(A().ST.seat);
    const mineBtns =
      me && n && !me.foe ? (here[me.id] ? button('퇴장', ['leave', me.id], 'btn sm ghost') : button('등장판정', ['enter', me.id], 'btn sm pri')) : '';
    const gm = isGm()
      ? `${button(n ? '다음 씬' : '첫 씬 열기', ['scene'], 'btn sm pri')}${button('법칙장해', ['law'], 'btn sm ghost')}${button('불러오기', ['load'], 'btn sm ghost')}${button('정산', ['settle-all'], 'btn sm ghost')}`
      : '';
    return `<div class="kgr-scenen"><small>씬</small><b>${n || '–'}</b></div><strong>${esc(title || (n ? '' : '아직 씬을 열지 않았어요'))}</strong><div class="kgr-heres">${faces}</div><span class="kgr-sp"></span>${mineBtns}${gm}`;
  }
  /* RP 에서는 내 카드(GM 은 PC 모두)를 가로로 */
  function rpCardHtml(c) {
    const face = Object.assign({}, c, { hp: hpOf(c), mark: markOf(c) });
    return `<article class="kgr-rpcard ${c.down ? 'down' : ''}">${ART().ring(face)}<div><header><b>${esc(c.name)}</b>${vitals(c)}</header>${bankBar(c)}<div class="kgr-hb">${button('판정', ['judge', c.id], 'btn xs pri')}${button('영문연소', ['burn', c.id], 'btn xs')}${button(`감정 ${feelsOf(c).length}`, ['feel', c.id], 'btn xs')}${button('⋯', ['menu', c.id], 'btn xs ghost', '생명력 · 상태')}</div></div>${trayHtml(c)}</article>`;
  }
  function drawRp() {
    if (!isReady()) return;
    if (RP_BAR && RP_BAR.isConnected) RP_BAR.innerHTML = `<div class="kgr-scenebar">${sceneBarHtml()}</div>${meta().turn ? '' : lawHtml()}`;
    if (!RP_CARDS || !RP_CARDS.isConnected) return;
    const list = chars().filter(c => !c.foe && canEdit(c.id));
    RP_CARDS.innerHTML = list.map(rpCardHtml).join('');
  }
  /* 띠 · 카드 줄 자리: 이미 있으면 그대로 쓰고, 없으면 만들어 누르기를 단다 */
  function rpSlot(parent, className, place) {
    let slot = parent.querySelector(`:scope > .${className}`);
    if (!slot) {
      slot = document.createElement('div');
      slot.className = `${className} sys-rp`;
      slot.addEventListener('click', onClick);
      place(slot);
    }
    return slot;
  }
  function rpBar(el) {
    RP_BAR = rpSlot(el, 'kgr-rpbar', slot => el.prepend(slot));
    const under = el.querySelector('#rpu_me');
    if (under) RP_CARDS = rpSlot(under.parentElement, 'kgr-rpcards', slot => under.before(slot));
    boot().then(drawRp);
    drawRp();
  }

  /* ----- 씬 진행 ----- */
  function openScene() {
    const { n } = scene();
    const pcs = chars().filter(c => !c.foe);
    const faces = pcs
      .map(
        c =>
          `<label class="kgr-load"><input type="checkbox" value="${esc(c.id)}" ${(scene().in || {})[c.id] ? 'checked' : ''}>${ART().ring(Object.assign({}, c, { hp: hpOf(c), markMax: 0 }))}<span><b>${esc(c.name)}</b></span></label>`
      )
      .join('');
    const modal = A().openModal(
      `<div class="kgr-win"><h3>${n ? `씬 ${n} 닫고 다음 씬` : '첫 씬'}</h3><div class="kgr-form"><label class="wide"><small>씬 이름</small><input type="text" data-title placeholder="예: 오프닝 · 폐신사의 밤"></label></div><section><small>처음부터 나오는 사람 <i>나머지는 등장판정(행운 8)으로 들어와요</i></small><div class="kgr-loads">${faces}</div></section>${n ? '<p class="kgr-hint">나왔던 사람은 쓴 영력이 돌아오고, 나오지 않았던 사람은 소휴식이나 매매를 할 수 있어요.</p>' : ''}<div class="kgr-foot"><button class="btn ghost" data-x>닫기</button><button class="btn pri" data-go>씬 열기</button></div></div>`
    );
    modal.querySelector('[data-go]').onclick = () => {
      const here = Object.fromEntries([...modal.querySelectorAll('.kgr-load input:checked')].map(box => [box.value, true]));
      nextScene(modal.querySelector('[data-title]').value.trim(), here);
      A().closeModal();
    };
  }
  function nextScene(title, here) {
    const { n = 0 } = scene();
    const was = scene().in || {};
    const pcs = chars().filter(c => !c.foe);
    const ops = pcs.flatMap(c => [...(was[c.id] ? refillOps(c) : []), [path(c.id, 'uses'), dropUses(c, ['씬', '턴'])]]);
    A().setMany([...ops, [at('scene'), { n: n + 1, title, in: here }]]);
    const rested = pcs.filter(c => n && !was[c.id]).map(c => c.name);
    log(
      `씬 ${n + 1}${title ? ` 「${title}」` : ''}${rested.length ? `\n지난 씬에 없던 ${rested.join(', ')} — 소휴식이나 매매를 할 수 있어요` : ''}`,
      { t: 'scene', n: n + 1, title, who: pcs.filter(c => here[c.id]).map(c => c.name) }
    );
  }
  /* 등장판정: 행운 8. 그 씬에 감정을 맺은 사람이 있으면 +2 */
  function enterScene(id) {
    const c = charOf(id);
    const here = chars().filter(o => (scene().in || {})[o.id]);
    const bond = feelsOf(c).some(one => here.some(o => o.name === one.who));
    openJudge(id, { key: 's:행운', label: '등장판정', goal: 8, mod: bond ? 2 : 0, tag: 'enter' });
  }

  /* ── 조각 12_settle.js — 정산: 영문체크 · 소재 · 경험치를 시트로 ── */
  const MARK_FULL = 22;
  const priceOf = name => +(String(name).match(/(\d+)\s*G/) || [])[1] || 0;
  /* 소재표는 2d 로 읽는다 */
  function rollLoot(foe) {
    const eyes = sumOf(rollDice(2));
    const row = (foe.loot || []).find(one => eyes >= one.lo && eyes <= one.hi);
    return row && row.n !== '없음' ? { n: row.n, g: priceOf(row.n), eyes } : { n: '없음', g: 0, eyes };
  }
  function settleSum(form) {
    const foes = tally().foes || [];
    const common = (form.goal ? 50 : 0) + (form.boss ? 50 : 0) + foes.reduce((n, foe) => n + foe.lv, 0) + form.laws * 10 + form.bonus;
    const pcs = chars().filter(c => !c.foe);
    const sale = form.mats.filter(mat => mat.sell).reduce((n, mat) => n + mat.g, 0) + form.gold;
    return { pcs, common, each: pcs.length ? Math.floor(sale / pcs.length) : 0 };
  }
  /* 지우는 감정은 첫 번째를 뺀 나머지 */
  const lostFeels = c => Math.max(0, feelsOf(c).length - 1);
  function settleView(form) {
    const { pcs, common, each } = settleSum(form);
    const number = (key, label, unit) =>
      `<label><small>${label}</small><input type="number" data-k="${key}" value="${form[key]}"><i>${unit}</i></label>`;
    const check = (key, label) =>
      `<label class="chk"><input type="checkbox" data-k="${key}" ${form[key] ? 'checked' : ''}>${label}<i>+50</i></label>`;
    const foes = (tally().foes || [])
      .map(
        (foe, i) =>
          `<li><b>${esc(foe.n)}</b><span>레벨 ${foe.lv}</span>${(foe.loot || []).length ? `<button type="button" class="btn xs" data-loot="${i}">소재 굴리기</button>` : ''}</li>`
      )
      .join('');
    const mats = form.mats
      .map(
        (mat, i) =>
          `<li><label><input type="checkbox" data-mat="${i}" ${mat.sell ? 'checked' : ''}>팔기</label><b>${esc(mat.n)}</b><span>${mat.g ? `${mat.g}G` : ''}</span></li>`
      )
      .join('');
    const rows = pcs
      .map(c => {
        const mark = markOf(c);
        const need =
          mark < 0
            ? form.checked[c.id] == null
              ? `<button type="button" class="btn xs pri" data-mark="${esc(c.id)}">영문체크 ${Math.min(4, Math.ceil(feelsOf(c).length / 2))}d</button>`
              : `<em>영문체크 +${form.checked[c.id]}</em>`
            : '';
        const price =
          mark < 0 && form.checked[c.id] != null && mark + form.checked[c.id] < 0
            ? form.price[c.id]
              ? `<em class="bad">${esc(form.price[c.id][2])}</em>`
              : `<button type="button" class="btn xs" data-price="${esc(c.id)}">대가 굴리기</button>`
            : '';
        return `<li>${ART().ring(Object.assign({}, c, { hp: hpOf(c), mark }))}<div><b>${esc(c.name)}</b><small>영문 ${mark} ${need}${price}</small></div><strong>+${common + lostFeels(c) * 2}<i>경험치</i></strong><strong>+${each}<i>G</i></strong></li>`;
      })
      .join('');
    return `<h3>정산</h3><div class="kgr-settle"><section><small>이번 시나리오</small><div class="kgr-form">${check('goal', '목적 달성')}${check('boss', '아라미타마 단편')}${number('laws', '법칙장해', '개')}${number('bonus', '보너스', '점')}${number('gold', '더 나눌 돈', 'G')}${number('kushi', '쿠시미타마', '개')}</div>${foes ? `<small>쓰러뜨린 모노노케</small><ul class="kgr-foes">${foes}</ul>` : ''}${mats ? `<small>얻은 소재</small><ul class="kgr-foes">${mats}</ul>` : ''}</section><section><small>한 사람마다</small><ul class="kgr-shares">${rows}</ul></section></div><p class="kgr-hint">시트에 적으면 경험치 · 돈 · 쿠시미타마가 더해지고, 영문은 ${MARK_FULL}까지 돌아오고, 감정은 첫 번째만 남아요.</p><div class="kgr-foot"><button class="btn ghost" data-x>닫기</button><button class="btn pri" data-go>시트에 적기</button></div>`;
  }
  function openSettle() {
    const form = { goal: true, boss: false, laws: tally().laws || 0, bonus: 0, gold: 0, kushi: 0, mats: [], checked: {}, price: {} };
    const modal = A().openModal('<div class="kgr-win wide"></div>');
    const box = modal.querySelector('.kgr-win');
    const draw = () => (box.innerHTML = settleView(form));
    box.addEventListener('change', e => {
      const { k, mat } = e.target.dataset;
      if (k) form[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value || 0;
      if (k === 'boss') form.kushi = form.boss ? 1 : 0;
      if (mat != null) form.mats[+mat].sell = e.target.checked;
      setTimeout(draw, 150);
    });
    box.addEventListener('click', e => {
      const hit = name => (e.target.closest(`[data-${name}]`) || { dataset: {} }).dataset[name];
      if (hit('x') != null) return A().closeModal();
      if (hit('loot') != null) {
        const foe = tally().foes[+hit('loot')];
        const got = rollLoot(foe);
        if (got.g || got.n !== '없음') form.mats.push(Object.assign(got, { sell: true }));
        log(`${foe.n}의 소재 (2d ${got.eyes}) — ${got.n}`);
      } else if (hit('mark')) markCheck(charOf(hit('mark')), form);
      else if (hit('price')) form.price[hit('price')] = payPrice(charOf(hit('price')));
      else if (hit('go') != null) return saveSettle(form);
      else return;
      draw();
    });
    draw();
  }
  function markCheck(c, form) {
    const dice = rollDice(Math.min(4, Math.ceil(feelsOf(c).length / 2)) || 0);
    form.checked[c.id] = sumOf(dice);
    log(`${c.name} — 영문체크 ${dice.length}d = ${sumOf(dice)} (영문 ${markOf(c)} → ${markOf(c) + sumOf(dice)})`);
  }
  function payPrice(c) {
    const table = X().DB.tables.find(one => one.n === '영문소비의 대가');
    const eyes = rollDie();
    const row = table.rows.find(one => eyes >= one[0] && eyes <= one[1]);
    log(`${c.name} — 영문소비의 대가 ${eyes}: ${row[2]}\n${row[3]}`, { t: 'price', name: c.name, img: c.img, eyes, n: row[2], text: row[3] });
    return row;
  }
  async function saveSettle(form) {
    const { pcs, common, each } = settleSum(form);
    if (!(await A().askOk(`${pcs.length}명의 시트에 경험치와 돈을 적을까요?`, '적기', '그만'))) return;
    const ops = [];
    try {
      for (const c of pcs) {
        const gain = common + lostFeels(c) * 2;
        const price = form.price[c.id];
        const full = price && price[0] <= 4 ? markOf(c) + (form.checked[c.id] || 0) : MARK_FULL;
        await writeBack(c.id, sheet => {
          keepState(sheet, c);
          Object.assign(sheet, {
            xp: (+sheet.xp || 0) + gain,
            money: (+sheet.money || 0) + each,
            kushi: (+sheet.kushi || 0) + form.kushi,
            mark: full,
            hp: null,
            feel: feelsOf(c).slice(0, 1)
          });
        });
        ops.push([path(c.id, 'mark'), full], [path(c.id, 'feel'), feelsOf(c).slice(0, 1)]);
      }
    } catch (error) {
      if (ops.length) A().setMany(ops);
      return A().toast('시트에 적다가 멈췄어요: ' + error.message);
    }
    A().closeModal();
    A().setMany([...ops, [at('tally'), null], [at('scene'), null]]);
    log(`정산 — ${pcs.map(c => `${c.name} 경험치 +${common + lostFeels(c) * 2}`).join(' · ')}${each ? ` · 저마다 ${each}G` : ''}`, {
      t: 'settle',
      rows: pcs.map(c => ({ name: c.name, img: c.img, xp: common + lostFeels(c) * 2, g: each, kushi: form.kushi }))
    });
  }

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
