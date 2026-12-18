  /* ── 조각 10_hide.js — PL 에게 숨긴 NPC 닌자 (GM 만 읽는 비밀 칸) ── */
  /* 12-18 망령 「닌자 시트 쪽에 불러온 NPC 닌자들을 PC 측에 안 보이게 숨기거나 삭제할 수가 없는데」 → 「방 데이터 자체도 감춰야」:
     방 상태(om_state)는 방의 누구나 읽으므로, 숨긴 NPC 는 battle.trainers 에서 빼서 GM 만 읽는 비밀 칸(om_secret kind 'sghide' · id 'gm')에 닌자 칸을 통째로 둔다.
     「등장」하면 그대로 battle.trainers 로 돌려놓는다. 옮길 때는 받는 쪽에 먼저 쓰고 나서 보내는 쪽을 지운다(도중에 끊겨도 닌자가 사라지지 않게).
     PC 닌자는 자리에 앉은 PL 이 있으므로 숨기지 않는다 */
  const HIDE_KIND = 'sghide';
  const HIDE = { room: '', list: {}, loading: null };
  const hiddenNow = () => (isGm() && HIDE.room === A().ST.room ? HIDE.list : {});
  function hiddenNinjas() {
    if (!isGm()) return Promise.resolve({});
    if (HIDE.loading) return HIDE.loading;
    const room = A().ST.room;
    HIDE.loading = S()
      .secretGet(room, A().ST.secret, HIDE_KIND)
      .then(rows => {
        const row = (rows || []).find(r => r.id === 'gm');
        HIDE.room = room;
        HIDE.list = (row && row.data && row.data.ninjas) || {};
        return HIDE.list;
      })
      .finally(() => (HIDE.loading = null));
    return HIDE.loading;
  }
  async function saveHidden(list) {
    await S().secretPut(A().ST.room, A().ST.secret, HIDE_KIND, 'gm', { ninjas: list });
    HIDE.room = A().ST.room;
    HIDE.list = list;
  }
  async function hideNinja(id) {
    const t = (battle().trainers || {})[id];
    if (!t || t.side !== 'right') return;
    try {
      const list = await hiddenNinjas();
      await saveHidden(Object.assign({}, list, { [id]: t }));
    } catch (e) {
      return A().toast('숨기지 못했어요: ' + e.message);
    }
    await A().setNow(['battle', 'trainers', id], null);
    A().toast(`${t.name || id} — PL 에게서 숨겼어요`);
    A().renderScene();
  }
  async function showNinja(id) {
    let list;
    try {
      list = await hiddenNinjas();
    } catch (e) {
      return A().toast('숨긴 닌자를 읽지 못했어요: ' + e.message);
    }
    const t = list[id];
    if (!t) return;
    if ((battle().trainers || {})[id]) return A().toast('같은 닌자가 이미 방에 있어요 — 방의 것을 먼저 빼 주세요');
    if (!(await A().setNow(['battle', 'trainers', id], t))) return;
    const rest = Object.assign({}, list);
    delete rest[id];
    try {
      await saveHidden(rest);
    } catch (e) {
      A().toast('방에는 나왔지만 숨긴 칸에서 지우지 못했어요: ' + e.message);
    }
    A().toast(`${t.name || id} — 등장했어요`);
    A().renderScene();
  }
  /* 「닌자 불러오기」: 방에 없는 NPC 는 「숨긴 채로」면 비밀 칸에 넣는다(이미 숨긴 것은 그 칸을 시트 값으로 다시 받는다). 이미 방에 나와 있는 닌자는 방에서 다시 받는다 */
  async function loadHidden(picked, hideNew) {
    const list = Object.assign({}, await hiddenNinjas());
    const inRoom = battle().trainers || {};
    const hidden = picked.filter(x => x.npc && !inRoom[x.id] && (hideNew || list[x.id]));
    hidden.forEach(x => (list[x.id] = ninjaOf(x, list[x.id])));
    if (hidden.length) await saveHidden(list);
    return new Set(hidden.map(x => x.id));
  }
  function hiddenCardHtml([id, t]) {
    const c = Object.assign({ id, name: t.name || id, image: t.image || '' }, t.sg);
    return `<div class="sgb-shcard npc off">${sgFace(c, 'lg')}<div class="sgb-shinfo"><b>${esc(c.name)}<small class="sgb-npctag">NPC</small></b><div class="small muted">PL 에게 안 보여요</div></div><div class="sgb-shbtns"><button type="button" class="btn xs" data-tshow="${esc(id)}">등장</button></div></div>`;
  }
  function hiddenSectionHtml() {
    const rows = Object.entries(hiddenNow());
    if (!rows.length) return '';
    return `<div class="sgb-note" style="margin-top:14px">PL 에게 숨긴 NPC ${rows.length} — 방 상태에 없어서 PL 화면에는 아예 오지 않아요. 「등장」하면 숨길 때 모습 그대로 나와요.</div><div class="sgb-shgrid">${rows.map(hiddenCardHtml).join('')}</div>`;
  }
