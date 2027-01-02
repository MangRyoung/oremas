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

