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
    await A().set(['battle', 'sg', 'scene'], { id, n: owner.name, kind });
    A().sysLog(`【장면】 사이클 ${cycleNow()} — ${owner.name}의 ${kind} 장면`, 'battle');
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
  /* 사이클 끝(GM): 변조 회복 판정(cycleEnd)을 돌린 뒤 다음 사이클로 — 마지막 사이클이면 클라이맥스 페이즈를 알린다 */
  async function nextCycle() {
    await cycleEnd();
    const last = cycleNow() >= cycleMax();
    await A().setMany([
      [['battle', 'sg', 'scene'], null],
      [['battle', 'sg', 'cycle'], last ? cycleNow() : cycleNow() + 1],
      [['battle', 'sg', 'climax'], last ? true : null]
    ]);
    A().sysLog(
      last ? `【사이클 ${cycleNow()} 끝】 메인 페이즈가 끝났어요 — 클라이맥스 페이즈` : `【사이클 ${cycleNow() + 1}】 장면을 시작해 주세요`,
      'battle'
    );
  }
  /* 감정 판정: 성공하면 감정표 1D6 을 굴려 두 사람에게 emoPick 을 적는다 — 각자(와 GM) 패널에서 플러스 · 마이너스 가운데 하나를 고른다 */
  async function emoJudge(id, targetId, skill, mod) {
    const c = charOf(id);
    const t = charOf(targetId);
    const r = await judge(id, skill, { kind: 'emo', mod, calm: true, label: `감정 (${t.name})` });
    if (!r || !r.ok) return;
    const roll = d6();
    await A().setMany([
      [path(id, 'emoPick'), { with: targetId, roll }],
      [path(targetId, 'emoPick'), { with: id, roll }]
    ]);
    A().sysLog(`🎲 감정표 1D6 = ${roll} → ${EMOTIONS[roll - 1].join(' / ')} — ${c.name} · ${t.name} 각자 하나를 골라 주세요`, 'battle');
  }
  async function pickEmotion(id, name) {
    const c = charOf(id);
    const other = charOf(c.emoPick.with);
    await A().setMany([
      [path(id, 'emo', c.emoPick.with), name],
      [path(id, 'emoPick'), null]
    ]);
    A().sysLog(`${c.name} → ${other ? other.name : '?'} : 감정 「${name}」`, 'battle');
  }
  /* 12-01 망령 「전부 다」(정보 · 감정 자동): 정보 판정에 성공하면 info = {상대: {거처, 비밀}} 에 적고 패널에 칩으로 보인다 — 내용 글은 상대나 GM 이 「정보 넘기기」로.
     감정 수정: 감정을 가진 쪽이 칩의 ± 를 누르면 상대의 다음 판정에 플러스 감정은 +1 · 마이너스 감정은 −1 (emoMod — 판정 때 얹고 지운다) */
  const INFO_KINDS = ['거처', '비밀'];
  async function infoJudge(id, targetId, what, skill, mod) {
    const c = charOf(id);
    const t = charOf(targetId);
    const r = await judge(id, skill, { kind: 'info', mod, calm: true, label: `정보 (${t.name}의 ${what})` });
    if (!r || !r.ok) return;
    await A().set(path(id, 'info', targetId, what), true);
    A().sysLog(`${c.name} — ${t.name}의 ${what}을(를) 얻었어요. ${t.name} 쪽이나 GM 이 「정보 넘기기」로 내용을 전해 주세요`, 'battle');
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
    const chips = Object.entries(c.info || {})
      .filter(([otherId]) => charOf(otherId))
      .flatMap(([otherId, got]) =>
        INFO_KINDS.filter(what => got[what]).map(what => `<span class="sgb-emo">${esc(charOf(otherId).name)}의 ${what}</span>`)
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
          `<span class="sgb-emo">${esc(charOf(otherId).name)} · ${esc(name)}${E ? `<button type="button" data-emomod="${esc(c.id)}|${esc(otherId)}" title="감정 수정 — 이 상대의 다음 판정에 ${emoSign(name) > 0 ? '+1' : '−1'}">${emoSign(name) > 0 ? '＋1' : '−1'}</button><button type="button" data-emodel="${esc(c.id)}|${esc(otherId)}" aria-label="감정 지우기">×</button>` : ''}</span>`
      )
      .join('');
    const pick = c.emoPick && E && charOf(c.emoPick.with) ? EMOTIONS[c.emoPick.roll - 1] : null;
    const bonus = (+c.emoMod || 0) + (+c.stageMod || 0);
    const waiting =
      +c.emoMod || +c.stageMod
        ? `<span class="sgb-tag ok" title="감정 수정 ${+c.emoMod || 0} · 연출 수정 ${+c.stageMod || 0}">다음 판정 ${bonus > 0 ? '+' : ''}${bonus}</span>`
        : '';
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
    draw();
  }
  async function applySceneRow(table, row, roll) {
    const ops = [[['battle', 'sg', 'scene', 'place'], row.n || '']];
    if (row.bg) ops.push([['rp', 'bg'], { src: row.bg, name: row.n || table.name, at: Date.now() }]);
    if (row.bgm) ops.push([['rp', 'bgm'], { src: row.bgm, title: row.bgmTitle || row.n || '', group: '', at: Date.now() }]);
    await A().setMany(ops);
    const head = roll ? `🎲 ${table.name} 2D6 = ${roll}` : table.name;
    A().sysLog(`【장면표】 ${head} → ${row.n || '(이름 없는 장면)'}${row.msg ? '\n' + row.msg : ''}`, 'battle');
  }
  /* 고른 값: 「표|@」 = 2D6 으로 굴리기 · 「표|줄 번호」 = 그 줄 */
  function pickSceneRow(value) {
    const [tableId, which] = value.split('|');
    const table = (SCENES.tables || []).find(t => t.id === tableId);
    if (!table) return;
    if (which !== '@') return applySceneRow(table, table.rows[+which], 0);
    const roll = d6() + d6();
    const row = table.rows.find(r => +r.no === roll);
    if (row) return applySceneRow(table, row, roll);
    A().sysLog(`【장면표】 🎲 ${table.name} 2D6 = ${roll} → 그 눈의 줄이 표에 없어요`, 'battle');
  }
  /* 12-01 망령 「장소는 효과도 안보여주고 저렇게 투박하게 리스트업 해가지고 되겠어?」: 장면표 · 전장을 고르는 목록(select)을 그림 · 효과가 보이는 카드 창으로.
     장면표 카드 = 배경 그림 · 2D6 눈 · 장면 이름 · BGM · 전환 메시지 / 전장 카드 = 그림 글자 · 이름 · 자동으로 드는 효과 */
  function sceneCardHtml(table, row, index) {
    const art = row.bg ? `<i class="sgb-cardart" style="background-image:url('${cssu(row.bg)}')"></i>` : '<i class="sgb-cardart none">배경 없음</i>';
    const bgm = row.bgm ? `<small>♪ ${esc(row.bgmTitle || 'BGM')}</small>` : '';
    return `<button type="button" class="sgb-card" data-scenerow="${esc(table.id)}|${index}">${art}<b>${row.no ? `<em>${esc(row.no)}</em>` : ''}${esc(row.n || '(이름 없음)')}</b>${bgm}${row.msg ? `<span>${esc(row.msg)}</span>` : ''}</button>`;
  }
  function openScenePicker() {
    const tables = SCENES.tables || [];
    const body = tables
      .map(
        t =>
          `<div class="sgb-cardhead"><b>${esc(t.name)}</b><button type="button" class="btn sm pri" data-scenerow="${esc(t.id)}|@">🎲 2D6 으로 굴리기</button></div><div class="sgb-cards">${t.rows.map((row, i) => sceneCardHtml(t, row, i)).join('')}</div>`
      )
      .join('');
    const empty = '<div class="sgb-note">이어 둔 세션 노트 캠페인에 장면표가 없어요 — 세션 노트 시트 탭 「장면표」에서 만들어요.</div>';
    const modal = A().openModal(
      `<div class="mhead"><h2>장면표</h2><span class="sp"></span><button class="btn sm ghost" data-scenereload>↻ 다시 읽기</button><button class="btn ghost" data-x>닫기</button></div>${body || empty}`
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
  function openFieldPicker() {
    const cards = BATTLEFIELDS.map(
      f =>
        `<button type="button" class="sgb-card field ${f === fieldNow() ? 'on' : ''}" data-fieldset="${f}" ${isGm() ? '' : 'disabled'}><i class="sgb-cardart none">${FIELD_FX[f].icon}</i><b>${f}</b><span>${esc(FIELD_FX[f].note)}</span></button>`
    ).join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>전장</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">전장 효과는 전투 중(플롯이 공개된 뒤)에만 자동으로 들어요.${isGm() ? '' : ' 전장은 GM 이 고릅니다.'}</div><div class="sgb-cards">${cards}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button[data-fieldset]');
      if (!b || !isGm()) return;
      A().closeModal();
      A().set(['battle', 'sg', 'field'], b.dataset.fieldset);
      A().sysLog(`【전장】 ${b.dataset.fieldset} — ${FIELD_FX[b.dataset.fieldset].note}`, 'battle');
    });
  }
  const fieldChipHtml = () =>
    `<button type="button" class="sgb-chip" data-fieldpick title="전장 — 누르면 전장마다의 효과를 봐요${isGm() ? ' · 바꿔요' : ''}">${FIELD_FX[fieldNow()].icon} ${esc(fieldNow())}<small>${esc(FIELD_FX[fieldNow()].note)}</small></button>`;
  /* 12-01 망령 「사이클이나 장면 주인은 RP 쪽에서 보거나 조정할 수 있어야지」 → 15:13 (고르기 목록 그림) 「이것도 개선 좀」:
     위 띠에는 사이클 칩 · 장면 칩만 두고, 누르면 창에서 고른다 — 사이클 창(지금 몇 번째 · 모두 몇 사이클 · 사이클 끝) / 장면 창(주인 카드마다 드라마 · 전투, 장면 끝).
     사이클을 손으로 맞출 때는 변조 회복 판정을 하지 않는다(판정은 「사이클 끝」만) */
  async function setCycle(next) {
    await A().setMany([
      [['battle', 'sg', 'cycle'], next],
      [['battle', 'sg', 'climax'], null]
    ]);
    A().sysLog(`【사이클】 ${next} / ${cycleMax()} (으)로 맞췄어요`, 'battle');
  }
  function openCycle() {
    const numbers = (list, now, key) =>
      list.map(n => `<button type="button" class="sgb-num ${n === now ? 'on' : ''}" data-${key}="${n}">${n}</button>`).join('');
    const current = Array.from({ length: cycleMax() }, (unused, i) => i + 1);
    const modal = A().openModal(
      `<div class="mhead"><h2>사이클</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-actline"><b class="small">지금</b>${numbers(current, meta().climax ? 0 : cycleNow(), 'cycleset')}<span class="sgb-sp"></span><b class="small">모두</b>${numbers([2, 3, 4, 5, 6], cycleMax(), 'cyclemax')}</div><div class="sgb-note">숫자를 눌러 맞추면 판정 없이 그 사이클로 가요.</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn pri" data-cycleend title="변조마다 회복 특기로 판정한 뒤 다음 사이클로 넘어가요">사이클 끝 · 변조 회복 판정</button></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      A().closeModal();
      if (b.dataset.cycleset) return setCycle(+b.dataset.cycleset);
      if (b.dataset.cyclemax) return A().set(['battle', 'sg', 'cycleMax'], +b.dataset.cyclemax);
      if (b.dataset.cycleend != null) return nextCycle();
    });
  }
  async function setScene(id, kind) {
    const owner = id === 'gm' ? { name: '마스터' } : charOf(id);
    if (!meta().scene) return startScene(`${id}|${kind}`);
    await A().set(['battle', 'sg', 'scene'], Object.assign({}, meta().scene, { id, n: owner.name, kind }));
    A().sysLog(`【장면】 ${owner.name}의 ${kind} 장면으로 바꿨어요`, 'battle');
  }
  function sceneOwnerCardHtml(owner) {
    const scene = meta().scene || {};
    const kinds = SCENE_KINDS.map(
      kind =>
        `<button type="button" class="btn sm ${scene.id === owner.id && scene.kind === kind ? 'pri' : ''}" data-sceneset="${esc(owner.id)}|${kind}">${kind}</button>`
    ).join('');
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
    const cycleText = meta().climax ? '클라이맥스' : `사이클 ${cycleNow()} / ${cycleMax()}`;
    const sceneText = scene ? `${esc(scene.n)}의 ${esc(scene.kind)} 장면` : '장면 사이';
    const place = scene && scene.place ? `<small>📍 ${esc(scene.place)}</small>` : '';
    if (!isGm())
      return `<span class="sgb-chip still">🌙 ${cycleText}</span><span class="sgb-chip still ${scene ? 'live' : ''}">🎭 ${sceneText}${place}</span>`;
    const tools = scene
      ? '<button class="btn sm" data-scenepick title="세션 노트에서 만든 장면표 — 고르면 배경 · BGM 이 바뀌고 전환 메시지가 나가요">🎴 장면표</button><button class="btn sm pri" data-sceneend>장면 끝</button>'
      : '';
    return `<button type="button" class="sgb-chip" data-cyclepick title="사이클 맞추기 · 사이클 끝">🌙 ${cycleText}</button><button type="button" class="sgb-chip ${scene ? 'live' : ''}" data-sceneowner title="${scene ? '장면 주인 · 종류 바꾸기' : '장면 시작'}">🎭 ${scene ? sceneText : '＋ 장면 시작'}${place}</button>${tools}`;
  }
  /* RP 화면 맨 위 장면 띠(app.js 가 시노비가미 방의 RP 탭을 그린 뒤 부른다) — 배틀 탭 위 띠의 사이클 · 장면 줄과 같은 것 + 전장.
     12-01 망령 「RP 씬에서 감정맺기 기능도 제대로 지원하고 있는거 맞아?」「감정 맺은거 기록해둔 다음 자기가 보기도 편해야 … 아래 띠지도 포켓몬과는 달리 시노비 전용이 필요」:
     RP 아래 띠(#rpu_me) 바로 위에 닌자 카드 줄 — 내가 다루는 닌자마다 생명력 여섯 칸 · 변조 · 맺은 감정(± 감정 수정) · 받은 감정 · 얻은 정보 · 「행동」(판정 · 감정 맺기 · 정보 창).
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
  function ninjaCardHtml(c) {
    const hens = (c.hencho || [])
      .map(h => `<span class="sgb-meta" title="${esc(henOf(h).fx || '')}">${henOf(h).icon || ''} ${esc(h)}</span>`)
      .join('');
    const got = chars()
      .filter(t => t.id !== c.id && (t.emo || {})[c.id])
      .map(t => `<span class="sgb-emo from">← ${esc(t.name)} · ${esc(t.emo[c.id])}</span>`)
      .join('');
    return `<div class="sgb-rpcard ${mine(c.id) ? 'mine' : ''} ${c.out ? 'out' : ''}"><div class="sgb-ninhead">${faceHtml(c)}<b>${esc(c.name)}</b>${hens}<span class="sgb-sp"></span><span class="sgb-quick">${Object.entries(
      QUICK
    )
      .map(([mode, row]) => `<button type="button" class="btn xs" data-quick="${esc(c.id)}|${mode}">${row[0]}</button>`)
      .join(
        ''
      )}</span><button type="button" class="btn xs pri" data-act="${esc(c.id)}" title="판정 · 감정 맺기 · 정보 얻기 · 정보 넘기기">행동</button></div>${pipsHtml(c)}${emoHtml(c)}${got ? `<div class="sgb-emos">${got}</div>` : ''}${infoHtml(c)}</div>`;
  }
  /* 12-01 15:26 망령 「아래 닌자 카드에서 감정 맺기 기능이 있어야 되는거 아냐?」 → 15:30 「RP 칸에서도 판정 교류 있어야 되고 … 감정 맺기 거처 얻기 비밀 얻기는 RP에서도」:
     RP 닌자 카드의 빠른 단추 넷 → 작은 창 하나(openQuick). QUICK = 종류: [창 제목, 굴리기 단추 글, 상대를 고르는가].
     판정은 종류(그 밖 · 명중 · 정보 · 감정)를 고르고, 감정 · 거처 · 비밀은 상대(얼굴 알약)를 고른다. 특기는 목표값을 미리 보여 준다 */
  const QUICK = {
    judge: ['판정', '🎲 판정 굴리기', false],
    emo: ['감정 맺기', '🎲 감정 판정 굴리기', true],
    거처: ['거처 얻기', '🎲 정보 판정 굴리기', true],
    비밀: ['비밀 얻기', '🎲 정보 판정 굴리기', true]
  };
  function quickHtml(c, mode, others) {
    const [title, go, withTarget] = QUICK[mode];
    const skills = X() ? X().SKILLS.flat() : [];
    const people = others
      .map(
        (t, i) =>
          `<label class="sgb-pill"><input type="radio" name="sgbQuickTo" data-f="to" value="${esc(t.id)}" ${i ? '' : 'checked'}>${faceHtml(t)}${esc(t.name)}</label>`
      )
      .join('');
    const kinds = JUDGE_KINDS.map(
      ([value, label], i) =>
        `<label><input type="radio" name="sgbQuickKind" data-f="kind" value="${value}" ${i ? '' : 'checked'}><span>${label}</span></label>`
    ).join('');
    const pick = withTarget
      ? `<div class="sgb-actline"><b class="small">상대</b>${people}</div>`
      : `<div class="sgb-actline"><b class="small">종류</b><span class="sgb-seg">${kinds}</span></div>`;
    return `<div class="mhead"><h2>${esc(c.name)} — ${title}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane">${pick}<div class="sgb-actline"><b class="small">특기</b><select data-f="skill">${skills.map(k => `<option>${esc(k)}</option>`).join('')}</select><label class="sgb-mod">보정 <input type="number" data-f="mod" value="0"></label><span class="sgb-tag ok" data-f="goal"></span><span class="sgb-sp"></span><button type="button" class="btn pri" data-f="go">${go}</button></div>${bonusRowHtml(c)}</div>`;
  }
  function openQuick(id, mode) {
    const c = charOf(id);
    const others = chars().filter(t => t.id !== id && !t.out);
    if (QUICK[mode][2] && !others.length) return A().toast('고를 상대가 없어요');
    const modal = A().openModal(quickHtml(c, mode, others));
    const field = name => modal.querySelector(`[data-f="${name}"]`);
    const picked = name => (modal.querySelector(`[data-f="${name}"]:checked`) || {}).value;
    const showGoal = () => {
      const goal = X() && X().POS[field('skill').value] ? targetOf(id, field('skill').value) : null;
      field('goal').textContent = goal ? `목표 ${goal.value}` : '목표 직접 입력';
    };
    showGoal();
    field('skill').onchange = showGoal;
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.bonusemo != null || b.dataset.bonusstage != null) return addBonus(modal, id, b);
      if (b.dataset.f !== 'go') return;
      const skill = field('skill').value;
      const mod = +field('mod').value || 0;
      const targetId = picked('to');
      const kind = picked('kind');
      A().closeModal();
      if (mode === 'judge') return judge(id, skill, { kind, mod });
      return mode === 'emo' ? emoJudge(id, targetId, skill, mod) : infoJudge(id, targetId, mode, skill, mod);
    });
  }
  function drawRpBar() {
    watchFx();
    if (RP_BAR && RP_BAR.isConnected) RP_BAR.innerHTML = `${mainBarHtml()}<span class="sgb-sp"></span>${fieldChipHtml()}`;
    if (RP_CARDS && RP_CARDS.isConnected)
      RP_CARDS.innerHTML = chars()
        .filter(c => canEdit(c.id))
        .map(ninjaCardHtml)
        .join('');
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
