  /* ── 조각 10_main.js — 메인 페이즈: 사이클 · 장면 · 감정 ── */
  /* 12-01 망령 「계속 해」(468 남은 것 · 메인 페이즈): 사이클과 장면을 위 띠에서 굴린다.
     battle.sg.cycle = 몇 번째 사이클 · cycleMax = 모두 몇 사이클(기본 3) · scene = {id, n, kind} 지금 장면 · sceneDone = {닌자: 장면을 가진 사이클}
     닌자마다 emo = {상대 닌자: 감정 이름} · emoPick = {with, roll} 감정표를 굴려 놓고 아직 안 고른 것 */
  const SCENE_KINDS = ['드라마', '전투'];
  const EMOTIONS = [
    ['공감', '불신'],
    ['우정', '분노'],
    ['애정', '질투'],
    ['충성', '모멸'],
    ['동경', '열등감'],
    ['광신', '살의']
  ];
  const cycleNow = () => +meta().cycle || 1;
  const cycleMax = () => +meta().cycleMax || 3;
  const sceneDone = id => +(meta().sceneDone || {})[id] === cycleNow();
  async function startScene(value) {
    const [id, kind] = value.split('|');
    const owner = id === 'gm' ? { name: '마스터' } : charOf(id);
    const scene = { id, n: owner.name, kind, key: 's' + Date.now() };
    await A().setMany([[['battle', 'sg', 'scene'], scene], sceneLogOp(scene)]);
    A().sysLog(`【장면】 ${meta().climax ? '클라이맥스' : `사이클 ${cycleNow()}`} — ${owner.name}의 ${kind} 장면`, 'battle');
  }
  async function endScene() {
    const scene = meta().scene;
    const ops = [[['battle', 'sg', 'scene'], null]];
    if (scene.id !== 'gm') ops.push([['battle', 'sg', 'sceneDone', scene.id], cycleNow()]);
    chars().forEach(c => {
      const kept = (c.hencho || []).filter(h => henOf(h).when !== 'scene');
      if (kept.length !== (c.hencho || []).length) ops.push([path(c.id, 'hencho'), kept]);
    });
    await A().setMany(ops);
    A().sysLog(`【장면 끝】 ${scene.n}의 ${scene.kind} 장면`, 'battle');
  }
  /* 사이클 끝(GM): 상태이상 회복 판정(cycleEnd)을 돌린 뒤 다음 사이클로 — 마지막 사이클이면 클라이맥스 페이즈를 알린다 */
  async function nextCycle() {
    await cycleEnd();
    const was = cycleNow();
    const last = was >= cycleMax();
    await A().setMany([
      [['battle', 'sg', 'scene'], null],
      [['battle', 'sg', 'cycle'], last ? was : was + 1],
      [['battle', 'sg', 'climax'], last ? true : null]
    ]);
    A().sysLog(last ? `【사이클 ${was} 끝】 메인 페이즈가 끝났어요 — 클라이맥스 페이즈` : `【사이클 ${was + 1}】 장면을 시작해 주세요`, 'battle');
    if (last) await enterClimax();
  }
  /* 12-19 망령 「클라이맥스 돌입시 장면 전환이 불가능 … 클라이맥스 씬 장면 사전 지정이 가능하거나 GM은 장면변환이 가능하도록」:
     클라이맥스에 들어서면 마스터의 클라이맥스 장면을 열고, 도안(sgplan)에 미리 고른 장면(climaxScene = {table, row} · 노트 sg_plan.js)이 있으면 그 줄을 낸다.
     장면표 단추는 GM 에게 늘 보인다(mainBarHtml) — 미리 안 골랐으면 그 자리에서 고른다 */
  async function enterClimax() {
    await startScene('gm|클라이맥스');
    const preset = await climaxPreset();
    if (!preset) return;
    await loadSceneTables(false);
    const table = sceneTables().find(t => t.id === preset.table);
    const row = table && table.rows[+preset.row];
    if (row && !sceneRowBlank(row)) await applySceneRow(table, row, 0);
  }
  async function climaxPreset() {
    try {
      return pickedPlan(await loadPlans()).data.climaxScene || null;
    } catch (e) {
      return null;
    }
  }
  /* 사이클 창의 「클라이맥스」: 사이클 끝 판정 없이 바로 클라이맥스 페이즈로 */
  async function jumpClimax() {
    if (meta().scene) await endScene();
    await A().setMany([
      [['battle', 'sg', 'climax'], true],
      [['battle', 'sg', 'epilogue'], null]
    ]);
    A().sysLog('【클라이맥스】 클라이맥스 페이즈로 넘어갔어요', 'battle');
    await enterClimax();
  }
  /* 감정 판정: 성공하면 감정표 1D6 을 굴려 두 사람에게 emoPick 을 적는다 — 각자(와 GM) 패널에서 플러스 · 마이너스 가운데 하나를 고른다 */
  async function emoJudge(id, targetId, skill, mod) {
    const c = charOf(id);
    const t = charOf(targetId);
    await judge(id, skill, { kind: 'emo', mod, calm: true, label: `감정 (${t.name})`, then: r => r.ok && emoRoll(c, t) });
  }
  /* 12-19 시노비 피드백 「1d6 한번만 굴려서 … 양쪽 다 적용 — 각자 굴러가도록」: 감정표는 두 사람이 따로 1D6 을 굴린다 */
  async function emoRoll(c, t) {
    const ownRoll = d6();
    const otherRoll = d6();
    await A().setMany([
      [path(c.id, 'emoPick'), { with: t.id, roll: ownRoll }],
      [path(t.id, 'emoPick'), { with: c.id, roll: otherRoll }]
    ]);
    const line = (who, roll) => `${who.name} 1D6 = ${roll} → ${EMOTIONS[roll - 1].join(' / ')}`;
    A().sysLog(`🎲 감정표 — ${line(c, ownRoll)} · ${line(t, otherRoll)} — 각자 하나를 골라 주세요`, 'battle');
  }
  async function pickEmotion(id, name) {
    const c = charOf(id);
    const other = charOf(c.emoPick.with);
    await A().setMany([
      [path(id, 'emo', c.emoPick.with), name],
      [path(id, 'emoPick'), null]
    ]);
    A().sysLog(`${c.name} → ${other ? other.name : '?'} : 감정 「${name}」`, 'battle');
    noteCycle({ kind: 'emo', id: c.id, who: c.name, text: `→ ${other ? other.name : '?'} 감정 「${name}」` });
    if (other) noteFeel(id, other.name, name);
  }
  /* 12-01 15:25 망령 「맺은 감정은 시트 인물란에도 자동으로」(「응 그게 좋을 듯」) → 18:11 「개선할거 다 시작」: 감정을 맺거나 바꾸면 그 닌자의 세션 노트 시트 인물란에 적는다.
     온 시트 문서(pcp — 그 PL 과 GM 만)만 고친다: 같은 이름의 줄이 있으면 감정 칸만, 없으면 새 줄. 공개 사본(pc)은 건드리지 않는다(인물란을 공개로 둔 시트는 노트에서 저장할 때 맞춰진다).
     NPC · 요마 시트나 노트를 못 읽는 자리에서는 조용히 넘어간다 */
  /* 12-01 19:59 망령 「이건 웹툴에서 추가하면 시트에도 반영 되는거 맞지?」: 감정뿐 아니라 정보 판정으로 얻은 거처 · 비밀도 그 닌자 시트 인물란에 적는다(notePerson — 줄이 없으면 만든다).
     쓰는 것은 그 닌자의 온 시트(pcp)라 본인 자리나 GM 화면에서만 된다. 넘기기로 받은 정보 · 오의 정보는 아직 안 적는다 */
  async function notePerson(id, otherName, patch) {
    try {
      const camp = await window.OM_NOTES.linked();
      const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['pcp']);
      const doc = docs.find(d => d.kind === 'pcp' && d.id === id && d.data && d.data.sg);
      if (!doc) return;
      const persons = (doc.data.sg.persons || []).slice();
      const at = persons.findIndex(p => p.n === otherName);
      if (at >= 0) persons[at] = Object.assign({}, persons[at], patch);
      else if (Object.values(patch).some(Boolean))
        persons.push(Object.assign({ n: otherName, loc: false, secret: false, ougi: false, emo: '', etc: '' }, patch));
      const data = Object.assign({}, doc.data, { sg: Object.assign({}, doc.data.sg, { persons }) });
      await S().ntPut(camp.id, noteSecret(camp.id), 'pcp', id, data, 'pl:' + id);
    } catch (e) {}
  }
  const noteFeel = (id, otherName, kind) => notePerson(id, otherName, { emo: kind || '' });
  const INFO_FIELD = { 거처: 'loc', 비밀: 'secret' };
  /* 12-01 망령 「전부 다」(정보 · 감정 자동): 정보 판정에 성공하면 info = {상대: {거처, 비밀}} 에 적고 패널에 칩으로 보인다 — 내용 글은 상대나 GM 이 「정보 넘기기」로.
     감정 수정: 감정을 가진 쪽이 칩의 ± 를 누르면 상대의 다음 판정에 플러스 감정은 +1 · 마이너스 감정은 −1 (emoMod — 판정 때 얹고 지운다) */
  const INFO_KINDS = ['거처', '비밀'];
  async function infoJudge(id, targetId, what, skill, mod) {
    const c = charOf(id);
    const t = charOf(targetId);
    await judge(id, skill, { kind: 'info', mod, calm: true, label: `정보 (${t.name}의 ${what})`, then: r => r.ok && infoGot(c, t, what) });
  }
  async function infoGot(c, t, what) {
    const truth = what === '비밀' ? mundaneTruth(t) : null;
    if (truth) return truthOut(c, t, truth);
    await A().set(path(c.id, 'info', t.id, what), true);
    noteCycle({ kind: 'info', id: c.id, who: c.name, text: `${t.name}의 ${what}을(를) 얻었어요` });
    notePerson(c.id, t.name, { [INFO_FIELD[what]]: true });
    const secret = what === '비밀' ? secretOf(sheetOf(t.id)) : '';
    if (secret) await S().addLog(A().ST.room, A().ST.secret, 'whisper', t.name, { t: `【${t.name}의 비밀】\n${secret}`, to: c.id, toName: c.name });
    if (secret || what !== '비밀') return A().sysLog(`${c.name} — ${t.name}의 ${what}을(를) 얻었어요${secret ? ' (내용은 귓속말로)' : ''}`, 'battle');
    A().sysLog(`${c.name} — ${t.name}의 ${what}을(를) 얻었어요. GM 이 「넘기기」의 (GM 전달)로 내용을 전해 주세요`, 'battle');
  }
  const emoSign = name => (EMOTIONS.some(pair => pair[0] === name) ? 1 : -1);
  async function sendEmoMod(id, otherId) {
    const c = charOf(id);
    const other = charOf(otherId);
    const sign = emoSign(c.emo[otherId]);
    await A().set(path(otherId, 'emoMod'), (+other.emoMod || 0) + sign);
    A().sysLog(`감정 수정 — ${c.name}(${c.emo[otherId]}) → ${other.name}의 다음 판정에 ${sign > 0 ? '+1' : '−1'}`, 'battle');
  }
  /* 12-01 망령 「감정 수정이나 연출 수정 넣기도」: 연출 수정 — GM 이 패널의 「연출 ＋1」을 누르면 그 닌자의 다음 판정에 +1 (stageMod — 판정 때 얹고 지운다). 다시 누르면 더 쌓이고 「−」로 뺀다 */
  async function giveStageMod(id, step) {
    const c = charOf(id);
    const next = (+c.stageMod || 0) + step;
    await A().set(path(id, 'stageMod'), next || null);
    A().sysLog(`연출 수정 — ${c.name}의 다음 판정에 ${next > 0 ? '+' : ''}${next}`, 'battle');
  }
  function infoHtml(c) {
    const E = canEdit(c.id);
    const chips = Object.entries(c.info || {})
      .filter(([otherId]) => charOf(otherId))
      .flatMap(([otherId, got]) =>
        INFO_KINDS.filter(what => got[what]).map(
          what =>
            `<span class="sgb-emo">${esc(charOf(otherId).name)}의 ${what}${E ? `<button type="button" data-infodel="${esc(c.id)}|${esc(otherId)}|${what}" aria-label="표시 지우기" title="이 표시 지우기">×</button>` : ''}</span>`
        )
      )
      .join('');
    return chips ? `<div class="sgb-emos">${chips}</div>` : '';
  }
  function emoHtml(c) {
    const E = canEdit(c.id);
    const chips = Object.entries(c.emo || {})
      .filter(([otherId]) => charOf(otherId))
      .map(
        ([otherId, name]) =>
          `<span class="sgb-emo">${esc(charOf(otherId).name)} · ${esc(name)}${E ? `<button type="button" data-emomod="${esc(c.id)}|${esc(otherId)}" title="감정 수정 — 이 상대의 다음 판정에 ${emoSign(name) > 0 ? '+1' : '−1'}">${emoSign(name) > 0 ? '＋1' : '−1'}</button>` : ''}</span>`
      )
      .join('');
    const pick = c.emoPick && E && charOf(c.emoPick.with) ? EMOTIONS[c.emoPick.roll - 1] : null;
    const waiting = modTagsHtml(c);
    const picker = pick
      ? `<span class="sgb-emopick">${esc(charOf(c.emoPick.with).name)}에게 ${pick.map(name => `<button type="button" class="btn xs sgb-evade" data-emopick="${esc(c.id)}|${name}">${name}</button>`).join('')}</span>`
      : '';
    return chips || picker || waiting ? `<div class="sgb-emos">${chips}${waiting}${picker}</div>` : '';
  }
  /* 12-01 망령 「장면표는 GM이 설정해서 제작 · 각 장면마다 배경 넣고, BGM이나 전환할 때 출력 메세지 · 세션 노트에서 설정해두면 연동해둔 웹툴에 등록」:
     이어 둔 세션 노트 캠페인의 장면표 문서(kind sgscene · 노트 js/sg_scene.js)를 읽어 둔다. 장면 중에 GM 이 표를 2D6 으로 굴리거나 줄을 골라 →
     배경(rp.bg) · BGM(rp.bgm)을 바꾸고 전환 메시지를 채팅에 낸다 */
  const SCENES = { camp: '', tables: null };
  async function loadSceneTables(force) {
    const camp = await window.OM_NOTES.linked();
    if (!camp) return;
    if (!force && SCENES.camp === camp.id && SCENES.tables) return;
    SCENES.camp = camp.id;
    SCENES.tables = [];
    try {
      const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['sgscene']);
      SCENES.tables = docs
        .filter(d => d.kind === 'sgscene' && d.data)
        .map(d => ({ id: d.id, name: d.data.name || '장면표', rows: d.data.rows || [] }));
    } catch (e) {}
    await shareSceneTables();
    draw();
  }
  /* 12-19 시노비 피드백 「장면표를 PL이 굴릴 수 있도록」: 장면표 문서(sgscene)는 GM 만 읽으므로, GM 화면이 읽은 표를 방(battle.sg.sceneTables)에 올려 둔다 — 빈 줄은 뺀다.
     PL 은 자기 장면에서 그 표를 굴리기만 한다(줄을 고르거나 표를 펼쳐 보지는 않는다 — openScenePicker) */
  async function shareSceneTables() {
    const shared = (SCENES.tables || []).map(t => ({ id: t.id, name: t.name, rows: t.rows.filter(row => !sceneRowBlank(row)) }));
    if (JSON.stringify(shared) === JSON.stringify(meta().sceneTables || [])) return;
    await A().set(['battle', 'sg', 'sceneTables'], shared);
  }
  const sceneTables = () => (isGm() ? SCENES.tables : meta().sceneTables) || [];
  /* 12-19 망령 「PL도 바꿀 수 있게 해 배경/BGM」: 지금 장면이 내 닌자의 장면인 PL — 장면표 굴리기 · RP 의 배경 · BGM 단추(rp_ui ownBtns).
     PL 자리가 rp.bg · bgm 을 쓰는 것은 서버가 시노비 방에서만 받는다(supabase/patch_2026-12-19_시노비_PL배경BGM.sql) */
  const myScene = () => !isGm() && !!meta().scene && mine(meta().scene.id);
  const canRollScene = () => myScene() && sceneTables().length > 0;
  /* 12-19 장면 사이에도 GM 이 장면표를 쓸 수 있게 — 장면이 없으면 장소(scene.place)는 적지 않는다(빈 장면이 생기지 않게) */
  async function applySceneRow(table, row, roll) {
    const ops = meta().scene ? [[['battle', 'sg', 'scene', 'place'], row.n || '']] : [];
    const sceneKey = (meta().scene || {}).key;
    if (sceneKey && row.n && cyclog()[sceneKey]) ops.push([['battle', 'sg', 'cyclog', sceneKey, 'place'], row.n]);
    if (sceneKey && row.bg && cyclog()[sceneKey]) ops.push([['battle', 'sg', 'cyclog', sceneKey, 'bg'], row.bg]);
    if (row.bg) ops.push([['rp', 'bg'], { src: row.bg, name: row.n || table.name, at: Date.now() }]);
    if (row.bgm) ops.push([['rp', 'bgm'], { src: row.bgm, title: row.bgmTitle || row.n || '', group: '', at: Date.now() }]);
    await A().setMany(ops);
    const head = roll ? `🎲 ${table.name} 2D6 = ${roll}` : table.name;
    A().sysLog(`【장면표】 ${head} → ${row.n || '(이름 없는 장면)'}${row.msg ? '\n' + row.msg : ''}`, 'battle');
  }
  /* 12-14 전체 검토: 새 장면표는 2~12 빈 줄 11개로 시작해서, 고르기 창에 「(이름 없음) · 배경 없음」 카드만 가득했다 — 아무것도 안 적은 줄은 카드로 안 띄우고 굴림에도 안 걸린다 */
  const sceneRowBlank = row => !row || !(row.n || row.bg || row.bgm || row.msg);
  /* 고른 값: 「표|@」 = 2D6 으로 굴리기 · 「표|줄 번호」 = 그 줄 */
  function pickSceneRow(value) {
    const [tableId, which] = value.split('|');
    const table = sceneTables().find(t => t.id === tableId);
    if (!table) return;
    if (which !== '@' && isGm()) return applySceneRow(table, table.rows[+which], 0);
    const roll = d6() + d6();
    const row = table.rows.find(r => +r.no === roll && !sceneRowBlank(r));
    if (row) return applySceneRow(table, row, roll);
    A().sysLog(`【장면표】 🎲 ${table.name} 2D6 = ${roll} → 그 눈의 장면이 표에 비어 있어요`, 'battle');
  }
  /* 12-01 망령 「장소는 효과도 안보여주고 저렇게 투박하게 리스트업 해가지고 되겠어?」: 장면표 · 전장을 고르는 목록(select)을 그림 · 효과가 보이는 카드 창으로.
     장면표 카드 = 배경 그림 · 2D6 눈 · 장면 이름 · BGM · 전환 메시지 / 전장 카드 = 그림 글자 · 이름 · 자동으로 드는 효과 */
  function sceneCardHtml(table, row, index) {
    const art = row.bg ? `<i class="sgb-cardart" style="background-image:url('${cssu(row.bg)}')"></i>` : '<i class="sgb-cardart none">배경 없음</i>';
    const bgm = row.bgm ? `<small>♪ ${esc(row.bgmTitle || 'BGM')}</small>` : '';
    return `<button type="button" class="sgb-card" data-scenerow="${esc(table.id)}|${index}">${art}<b>${row.no ? `<em>${esc(row.no)}</em>` : ''}${esc(row.n || '(이름 없음)')}</b>${bgm}${row.msg ? `<span>${esc(row.msg)}</span>` : ''}</button>`;
  }
  const sceneRowsHtml = t =>
    t.rows.map((row, i) => (sceneRowBlank(row) ? '' : sceneCardHtml(t, row, i))).join('') ||
    '<div class="sgb-note">아직 적어 둔 장면이 없어요 — 세션 노트 「장면표」에서 채워요.</div>';
  function openScenePicker() {
    const gm = isGm();
    const body = sceneTables()
      .map(
        t =>
          `<div class="sgb-cardhead"><b>${esc(t.name)}</b><button type="button" class="btn sm pri" data-scenerow="${esc(t.id)}|@">🎲 2D6 으로 굴리기</button></div>${gm ? `<div class="sgb-cards">${sceneRowsHtml(t)}</div>` : ''}`
      )
      .join('');
    const empty = '<div class="sgb-note">이어 둔 세션 노트 캠페인에 장면표가 없어요 — 세션 노트 시트 탭 「장면표」에서 만들어요.</div>';
    const note = gm ? '' : '<div class="sgb-note">내 장면이에요 — 표를 골라 2D6 으로 굴려요.</div>';
    const reload = gm ? '<button class="btn sm ghost" data-scenereload>↻ 다시 읽기</button>' : '';
    const modal = A().openModal(
      `<div class="mhead"><h2>장면표</h2><span class="sp"></span>${reload}<button class="btn ghost" data-x>닫기</button></div>${note}${body || empty}`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.scenereload != null) return loadSceneTables(true).then(openScenePicker);
      if (!b.dataset.scenerow) return;
      A().closeModal();
      pickSceneRow(b.dataset.scenerow);
    });
  }
  const fieldNow = () => meta().field || '평지';
  const fieldCardHtml = name =>
    `<button type="button" class="sgb-card field ${name === fieldNow() ? 'on' : ''}" data-fieldset="${esc(name)}" ${isGm() ? '' : 'disabled'}><i class="sgb-cardart none">${esc(fieldOf(name).icon || '🏯')}</i><b>${esc(name)}</b><span>${esc(fieldOf(name).note)}</span></button>`;
  const customLineHtml = (f, i) =>
    `<div class="sgb-actline"><b class="small">${esc(f.icon || '🏯')} ${esc(f.n)}</b><span class="sgb-sp"></span><button type="button" class="btn" data-fieldedit="${i}">고치기</button><button type="button" class="btn" data-fielddrop="${i}">지우기</button></div>`;
  function openFieldPicker() {
    const cards = fieldNames().map(fieldCardHtml).join('');
    const own = (meta().fields || []).map(customLineHtml).join('');
    const maker = isGm()
      ? `<div class="sgb-pane">${own}<div class="sgb-actline"><button type="button" class="btn pri" data-fieldedit="-1">＋ 전장 만들기</button></div></div>`
      : '';
    const modal = A().openModal(
      `<div class="mhead"><h2>전장</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">전장 효과는 전투 중(플롯이 공개된 뒤)에만 자동으로 들어요.${isGm() ? '' : ' 전장은 GM 이 고릅니다.'}</div><div class="sgb-cards">${cards}</div>${maker}`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !isGm() || b.dataset.x != null) return;
      A().closeModal();
      if (b.dataset.fieldedit) return openFieldEdit(+b.dataset.fieldedit);
      if (b.dataset.fielddrop) return dropField(+b.dataset.fielddrop);
      if (!b.dataset.fieldset) return;
      A().set(['battle', 'sg', 'field'], b.dataset.fieldset);
      A().sysLog(`【전장】 ${b.dataset.fieldset} — ${fieldOf(b.dataset.fieldset).note}`, 'battle');
    });
  }
  /* 만든 전장의 효과 칸 — 엔진이 읽는 키 그대로(기본 전장 표 FIELD_FX 와 같은 키). 새 효과가 생기면 여기에 줄을 더한다 */
  const FIELD_KEYS = [
    ['evade', '회피 판정 수정', v => `회피 판정 ${v > 0 ? '+' : '−'}${Math.abs(v)}`],
    ['range', '공격 인법 간격', v => `공격 인법 간격 ${v > 0 ? '+' : '−'}${Math.abs(v)}`],
    ['fumble', '펌블치', v => `펌블치 ${v > 0 ? '+' : '−'}${Math.abs(v)}`],
    ['fumbleDmg', '펌블하면 접근전 대미지', v => `펌블하면 접근전 대미지 ${v}`]
  ];
  const fieldNote = f =>
    FIELD_KEYS.filter(([key]) => +f[key])
      .map(([key, , text]) => text(+f[key]))
      .concat(f.roundRoll ? ['라운드 끝 1D6 ≤ 지난 라운드 수면 모두 접근전 대미지 1'] : [], f.memo ? [f.memo] : [])
      .join(' · ') || '효과 없음';
  function openFieldEdit(index) {
    const list = meta().fields || [];
    const f = list[index] || {};
    const numbers = FIELD_KEYS.map(
      ([key, label]) =>
        `<label class="sgb-actline"><b class="small">${label}</b><input type="number" data-f="${key}" value="${+f[key] || 0}" style="width:70px"></label>`
    ).join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>${f.n ? '전장 고치기' : '전장 만들기'}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-actline"><input type="text" data-f="icon" value="${esc(f.icon || '🏯')}" style="width:56px;text-align:center" title="그림 글자"><input type="text" data-f="n" value="${esc(f.n || '')}" placeholder="전장 이름" style="flex:1;min-width:140px"></div>${numbers}<label class="sgb-actline"><input type="checkbox" data-f="roundRoll" ${f.roundRoll ? 'checked' : ''}><span>라운드 끝마다 1D6 — 지난 라운드 수 이하면 모두 접근전 대미지 1</span></label><div class="sgb-actline"><input type="text" data-f="memo" value="${esc(f.memo || '')}" placeholder="그 밖의 효과(글로만 보여요 · 자동으로 들지 않아요)" style="flex:1"></div><div class="sgb-actline"><input type="text" data-f="bg" value="${esc(f.bg || '')}" placeholder="플롯 칸 배경 그림 주소(비우면 RP 배경)" style="flex:1"><button type="button" class="btn" data-f="bgnow" title="지금 RP 배경 그림을 이 전장의 배경으로">지금 RP 배경</button></div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn pri" data-f="save">저장</button></div></div>`
    );
    modal.querySelector('[data-f="bgnow"]').onclick = () =>
      (modal.querySelector('[data-f="bg"]').value = ((A().ST.state.rp || {}).bg || {}).src || '');
    modal.querySelector('[data-f="save"]').onclick = () => saveField(modal, index);
  }
  async function saveField(modal, index) {
    const value = key => modal.querySelector(`[data-f="${key}"]`);
    const made = {
      n: value('n').value.trim(),
      icon: value('icon').value.trim() || '🏯',
      memo: value('memo').value.trim(),
      bg: value('bg').value.trim(),
      roundRoll: value('roundRoll').checked
    };
    FIELD_KEYS.forEach(([key]) => (made[key] = +value(key).value || 0));
    made.note = fieldNote(made);
    const list = (meta().fields || []).slice();
    const old = list[index];
    if (!made.n) return A().toast('전장 이름을 적어 주세요');
    if (FIELD_FX[made.n] || list.some((f, i) => i !== index && f.n === made.n)) return A().toast('같은 이름의 전장이 이미 있어요');
    if (old) list[index] = made;
    else list.push(made);
    const ops = [[['battle', 'sg', 'fields'], list]];
    if (old && old.n === fieldNow()) ops.push([['battle', 'sg', 'field'], made.n]);
    A().closeModal();
    await A().setMany(ops);
    A().sysLog(`【전장 ${old ? '고침' : '만듦'}】 ${made.n} — ${made.note}`, 'battle');
    openFieldPicker();
  }
  async function dropField(index) {
    const list = (meta().fields || []).slice();
    const [gone] = list.splice(index, 1);
    const ops = [[['battle', 'sg', 'fields'], list]];
    if (gone && gone.n === fieldNow()) ops.push([['battle', 'sg', 'field'], '평지']);
    await A().setMany(ops);
    openFieldPicker();
  }
  const fieldChipHtml = () =>
    `<button type="button" class="sgb-chip" data-fieldpick title="전장 — 누르면 전장마다의 효과를 봐요${isGm() ? ' · 바꿔요 · 만들어요' : ''}">${esc(fieldOf(fieldNow()).icon || '🏯')} ${esc(fieldNow())}<small>${esc(fieldOf(fieldNow()).note)}</small></button>`;
  /* 12-01 망령 「사이클이나 장면 주인은 RP 쪽에서 보거나 조정할 수 있어야지」 → 15:13 (고르기 목록 그림) 「이것도 개선 좀」:
     위 띠에는 사이클 칩 · 장면 칩만 두고, 누르면 창에서 고른다 — 사이클 창(지금 몇 번째 · 모두 몇 사이클 · 사이클 끝) / 장면 창(주인 카드마다 드라마 · 전투, 장면 끝).
     사이클을 손으로 맞출 때는 상태이상 회복 판정을 하지 않는다(판정은 「사이클 끝」만) */
  /* 12-15 에필로그 뒤에 사이클을 다시 맞추면 새 세션으로 보고 결산 기록(meritAdded)을 비운다 */
  async function setCycle(next) {
    await A().setMany([
      [['battle', 'sg', 'cycle'], next],
      [['battle', 'sg', 'climax'], null],
      [['battle', 'sg', 'epilogue'], null],
      [['battle', 'sg', 'meritAdded'], meta().epilogue ? null : meta().meritAdded || null]
    ]);
    A().sysLog(`【사이클】 ${next} / ${cycleMax()} (으)로 맞췄어요`, 'battle');
  }
  function openCycle() {
    const numbers = (list, now, key) =>
      list.map(n => `<button type="button" class="sgb-num ${n === now ? 'on' : ''}" data-${key}="${n}">${n}</button>`).join('');
    const current = Array.from({ length: cycleMax() }, (unused, i) => i + 1);
    const modal = A().openModal(
      `<div class="mhead"><h2>사이클</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-actline"><b class="small">지금</b>${numbers(current, meta().climax ? 0 : cycleNow(), 'cycleset')}<span class="sgb-sp"></span><b class="small">모두</b>${numbers([1, 2, 3, 4, 5, 6], cycleMax(), 'cyclemax')}</div><div class="sgb-note">숫자를 눌러 맞추면 판정 없이 그 사이클로 가요.</div><div class="row" style="justify-content:flex-end;margin-top:10px;gap:6px"><button type="button" class="btn ${meta().climax ? 'pri' : ''}" data-climax title="판정 없이 클라이맥스 페이즈로 — 도안에 정해 둔 클라이맥스 장면이 있으면 그 배경 · BGM 이 나가요">클라이맥스</button><button type="button" class="btn pri" data-cycleend title="상태이상마다 회복 특기로 판정한 뒤 다음 사이클로 넘어가요">사이클 끝 · 상태이상 회복 판정</button></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      A().closeModal();
      if (b.dataset.cycleset) return setCycle(+b.dataset.cycleset);
      if (b.dataset.cyclemax) return A().set(['battle', 'sg', 'cycleMax'], +b.dataset.cyclemax);
      if (b.dataset.cycleend != null) return nextCycle();
      if (b.dataset.climax != null) return jumpClimax();
    });
  }
  async function setScene(id, kind) {
    const owner = id === 'gm' ? { name: '마스터' } : charOf(id);
    if (!meta().scene) return startScene(`${id}|${kind}`);
    const scene = Object.assign({}, meta().scene, { id, n: owner.name, kind });
    const ops = [[['battle', 'sg', 'scene'], scene]];
    if (scene.key) ops.push(...['id', 'n', 'kind'].map(f => [['battle', 'sg', 'cyclog', scene.key, f], scene[f]]));
    await A().setMany(ops);
    A().sysLog(`【장면】 ${owner.name}의 ${kind} 장면으로 바꿨어요`, 'battle');
  }
  /* 클라이맥스 페이즈에는 마스터 카드에 「클라이맥스」 장면을 더한다 */
  const kindsOf = owner => (meta().climax && owner.id === 'gm' ? SCENE_KINDS.concat('클라이맥스') : SCENE_KINDS);
  function sceneOwnerCardHtml(owner) {
    const scene = meta().scene || {};
    const kinds = kindsOf(owner)
      .map(
        kind =>
          `<button type="button" class="btn sm ${scene.id === owner.id && scene.kind === kind ? 'pri' : ''}" data-sceneset="${esc(owner.id)}|${kind}">${kind}</button>`
      )
      .join('');
    const done = owner.id !== 'gm' && sceneDone(owner.id) ? '<small>이번 사이클에 장면을 가졌어요</small>' : '';
    return `<div class="sgb-card owner ${scene.id === owner.id ? 'on' : ''}"><b>${owner.id === 'gm' ? '<span class="sgb-face"></span>' : faceHtml(owner)}${esc(owner.name)}</b>${done}<span class="sgb-ninuse">${kinds}</span></div>`;
  }
  function openSceneOwner() {
    const owners = chars()
      .filter(c => !c.out)
      .concat({ id: 'gm', name: '마스터' });
    const modal = A().openModal(
      `<div class="mhead"><h2>장면</h2><span class="sp"></span>${meta().scene ? '<button class="btn sm pri" data-sceneend>장면 끝</button>' : ''}<button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">${meta().scene ? '지금 장면의 주인 · 종류를 바꿔요.' : '장면을 가질 사람과 종류를 골라요.'}</div><div class="sgb-cards">${owners.map(sceneOwnerCardHtml).join('')}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      A().closeModal();
      if (b.dataset.sceneend != null) return endScene();
      if (b.dataset.sceneset) return setScene(...b.dataset.sceneset.split('|'));
    });
  }
  function mainBarHtml() {
    const scene = meta().scene;
    const cycleText = meta().epilogue ? '에필로그' : meta().climax ? '클라이맥스' : `사이클 ${cycleNow()} / ${cycleMax()}`;
    const sceneText = scene ? `${esc(scene.n)}의 ${esc(scene.kind)} 장면` : '장면 사이';
    const place = scene && scene.place ? `<small>📍 ${esc(scene.place)}</small>` : '';
    if (!isGm()) {
      const roll = canRollScene() ? '<button class="btn sm" data-scenepick title="내 장면 — 장면표를 2D6 으로 굴려요">🎴 장면표</button>' : '';
      return `<span class="sgb-chip still">🌙 ${cycleText}</span><span class="sgb-chip still ${scene ? 'live' : ''}">🎭 ${sceneText}${place}</span>${roll}`;
    }
    /* 12-15 클라이맥스 · 에필로그에서는 결산 창(10_epilogue openEpilogue)을 여는 칩 */
    const epi =
      meta().climax || meta().epilogue
        ? '<button type="button" class="sgb-chip" data-epilogue title="에필로그 · 세션 결산 — 공적점 · 제어 판정 · 남은 상태이상">🌅 결산</button>'
        : '';
    const pick =
      '<button class="btn sm" data-scenepick title="세션 노트에서 만든 장면표 — 고르면 배경 · BGM 이 바뀌고 전환 메시지가 나가요">🎴 장면표</button>';
    const tools = pick + (scene ? '<button class="btn sm pri" data-sceneend>장면 끝</button>' : '');
    return `<button type="button" class="sgb-chip" data-planopen title="세션 노트의 시노비 도안 — 핸드아웃 귓속말 · 페이즈 이벤트 · 프라이즈 · 에니그마 (GM 만)">📜 도안</button><button type="button" class="sgb-chip" data-cyclepick title="사이클 맞추기 · 사이클 끝">🌙 ${cycleText}</button><button type="button" class="sgb-chip ${scene ? 'live' : ''}" data-sceneowner title="${scene ? '장면 주인 · 종류 바꾸기' : '장면 시작'}">🎭 ${scene ? sceneText : '＋ 장면 시작'}${place}</button>${epi}${tools}`;
  }
  /* RP 화면 맨 위 장면 띠(app.js 가 시노비가미 방의 RP 탭을 그린 뒤 부른다) — 배틀 탭 위 띠의 사이클 · 장면 줄과 같은 것 + 전장.
     12-01 망령 「RP 씬에서 감정맺기 기능도 제대로 지원하고 있는거 맞아?」「감정 맺은거 기록해둔 다음 자기가 보기도 편해야 … 아래 띠지도 포켓몬과는 달리 시노비 전용이 필요」:
     RP 아래 띠(#rpu_me) 바로 위에 닌자 카드 줄 — 내가 다루는 닌자마다 생명력 여섯 칸 · 상태이상 · 맺은 감정(± 감정 수정) · 받은 감정 · 얻은 정보 · 「행동」(판정 · 감정 맺기 · 정보 창).
     포켓몬용 「화자로 PC 를 고르면…」 칸은 숨긴다(css .sgb-on) */
  let RP_BAR = null;
  let RP_CARDS = null;
  function pipsHtml(c) {
    const pips = FIELDS.map(f => `<i class="${(c.life || {})[f] === false ? 'off' : ''}" title="${f}">${f[0]}</i>`).join('');
    const extra = Array.from(
      { length: +c.ex || 0 },
      (unused, i) => `<i class="ex ${i < (+c.exLost || 0) ? 'off' : ''}" title="추가 생명력">＋</i>`
    ).join('');
    return `<div class="sgb-pips">${pips}${extra}</div>`;
  }
  /* 12-01 15:40 망령 「이 카드도. 이미지를 왼쪽에 초상 넣는 곳을 두고 · 감정 맺기 거처 얻기 비밀 얻기는 판정으로 묶고 · 행동은 인법으로 · HP 는 더 적절한 자리에 · 클릭해서 한장 요약」:
     왼쪽 초상(누르면 한 장 요약) / 오른쪽 첫 줄 이름 · 상태이상 · 「판정」「인법」 / 둘째 줄 생명력 여섯 칸 / 셋째 줄 맺은 감정(→) · 받은 감정(←) · 얻은 정보 */
  /* 12-01 19:23 망령 「보스나 적대 닌자가 있을 수 있으니까 저기에 뜨게, 안뜨게, GM만 뜨게 설정 개별로」: 닌자마다 RP 카드 줄에 보일지(sg.card) —
     없음 = 기본(자기 닌자 + GM 에게) · all = 모두에게(남의 것은 보기만) · gm = GM 에게만 · none = 아무에게도. GM 이 플롯 화면 닌자 칸의 「카드」 단추로 돌려 가며 정한다 */
  const CARD_ORDER = ['', 'all', 'gm', 'none'];
  const CARD_LABEL = { '': '카드: 기본', all: '카드: 모두', gm: '카드: GM만', none: '카드: 숨김' };
  /* 12-19 시노비 피드백 「PC 끼리 서로 안보이나봐」: 기본에 PL 이 앉은 닌자(PC)를 더한다 — 남의 PC 카드는 모두에게 보기만. NPC 는 전처럼 GM 에게만 */
  const CARD_SHOWN = { '': c => canEdit(c.id) || seated(c.id), all: () => true, gm: () => isGm(), none: () => false };
  const cardShown = c => (CARD_SHOWN[c.card || ''] || CARD_SHOWN[''])(c);
  /* 내 닌자 카드가 맨 앞 */
  const cardOrder = list => list.filter(c => mine(c.id)).concat(list.filter(c => !mine(c.id)));
  function ninjaCardHtml(c) {
    const own = canEdit(c.id);
    const sum = own ? `data-sum="${esc(c.id)}" title="한 장 요약"` : 'disabled';
    const hens = (c.hencho || []).map(henChipHtml).join('');
    const got = chars()
      .filter(t => t.id !== c.id && (t.emo || {})[c.id])
      .map(t => `<span class="sgb-emo from">← ${esc(t.name)} · ${esc(t.emo[c.id])}</span>`)
      .join('');
    const portrait = `<button type="button" class="sgb-portrait" ${sum} style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}">${c.image ? '' : esc(initialOf(c))}</button>`;
    const buttons = !own
      ? ''
      : `<button type="button" class="btn xs pri" data-judgeopen="${esc(c.id)}" title="판정 · 명중 · 감정 맺기 · 거처 얻기 · 비밀 얻기">🎲 판정</button><button type="button" class="btn xs" data-act="${esc(c.id)}|ninpo" title="인법 · 오의 · 정보 넘기기">인법</button>`;
    /* 12-19 시노비 피드백 「좀 잘려서 보인다」: 남의 PC 카드까지 서면서 카드가 길어졌다 — 맺은 · 받은 감정 · 정보 칩을 한 흐름(.sgb-rplines)으로 잇고,
       단추가 없는 남의 카드는 생명력 칸을 이름 줄에 올려 줄 수를 줄인다 */
    const pips = pipsHtml(c);
    const lines = `${emoHtml(c)}${got ? `<div class="sgb-emos">${got}</div>` : ''}${infoHtml(c)}`;
    return `<div class="sgb-rpcard ${mine(c.id) ? 'mine' : ''} ${c.out ? 'out' : ''}" ${own ? `data-cardsum="${esc(c.id)}" title="한 장 요약"` : ''}>${portrait}<div class="sgb-rpbody"><div class="sgb-ninhead"><button type="button" class="sgb-namebtn" ${sum}>${esc(c.name)}</button>${hens}<span class="sgb-sp"></span>${own ? buttons : pips}</div>${own ? pips : ''}${lines ? `<div class="sgb-rplines">${lines}</div>` : ''}</div></div>`;
  }
  function drawRpBar() {
    watchFx();
    watchHenTip();
    if (RP_BAR && RP_BAR.isConnected) RP_BAR.innerHTML = `${mainBarHtml()}<span class="sgb-sp"></span>${fieldChipHtml()}`;
    if (RP_CARDS && RP_CARDS.isConnected) RP_CARDS.innerHTML = cardOrder(chars().filter(cardShown)).map(ninjaCardHtml).join('');
  }
  /* 띠 · 카드 줄 자리 만들기: 이미 있으면 그대로 쓰고, 없으면 만들어 누르기를 단다 */
  function rpSlot(parent, className, place) {
    let slot = parent.querySelector(`:scope > .${className}`);
    if (!slot) {
      slot = document.createElement('div');
      slot.className = className === 'sgb-rpbar' ? 'sgb-bar sgb-rpbar' : className;
      slot.addEventListener('click', onClick);
      place(slot);
    }
    return slot;
  }
  function rpBar(el) {
    RP_BAR = rpSlot(el, 'sgb-rpbar', slot => el.prepend(slot));
    const under = el.querySelector('#rpu_me');
    if (under) {
      under.parentElement.classList.add('sgb-on');
      RP_CARDS = rpSlot(under.parentElement, 'sgb-rpcards', slot => under.before(slot));
    }
    drawRpBar();
    loadSheets();
    if (isGm()) loadSceneTables(false);
    if (!X())
      A()
        .ensure('sgdb')
        .then(drawRpBar, () => {});
  }
