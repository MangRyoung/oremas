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
  function sceneTableSelect() {
    const tables = SCENES.tables || [];
    if (!tables.length) return '<button class="btn sm ghost" data-scenereload title="세션 노트의 장면표를 다시 읽어요">장면표 읽기</button>';
    const groups = tables
      .map(
        t =>
          `<optgroup label="${esc(t.name)}"><option value="${esc(t.id)}|@">🎲 2D6 으로 굴리기</option>${t.rows.map((r, i) => `<option value="${esc(t.id)}|${i}">${esc((r.no ? r.no + ' · ' : '') + (r.n || '(이름 없음)'))}</option>`).join('')}</optgroup>`
      )
      .join('');
    return `<select data-scenerow title="세션 노트에서 만든 장면표 — 고르면 배경 · BGM 이 바뀌고 전환 메시지가 나가요"><option value="">장면표</option>${groups}</select><button class="btn sm ghost" data-scenereload title="세션 노트의 장면표를 다시 읽어요">↻</button>`;
  }
  function mainBarHtml() {
    const scene = meta().scene;
    const head = meta().climax ? '클라이맥스' : `사이클 ${cycleNow()} / ${cycleMax()}`;
    const now = scene
      ? `<span class="sgb-tag ok">${esc(scene.n)}의 ${esc(scene.kind)} 장면${scene.place ? ' · ' + esc(scene.place) : ''}</span>`
      : '<span class="sgb-tag">장면 사이</span>';
    if (!isGm()) return `<b class="sgb-round">${head}</b>${now}`;
    const owners = chars()
      .filter(c => !sceneDone(c.id))
      .map(c => ({ id: c.id, name: c.name }))
      .concat({ id: 'gm', name: '마스터' });
    const starter = scene
      ? `${sceneTableSelect()}<button class="btn sm pri" data-sceneend>장면 끝</button>`
      : `<select data-scene title="장면을 가질 사람 — 이번 사이클에 이미 장면을 가진 닌자는 빠져요"><option value="">＋ 장면 시작</option>${owners.map(o => SCENE_KINDS.map(kind => `<option value="${esc(o.id)}|${kind}">${esc(o.name)} — ${kind} 장면</option>`).join('')).join('')}</select>`;
    const max = `<select data-cyclemax title="모두 몇 사이클">${[2, 3, 4, 5, 6].map(n => `<option ${n === cycleMax() ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    return `<b class="sgb-round">${head}</b>${max}${now}${starter}<button class="btn sm ghost" data-cycle title="변조마다 회복 특기로 판정한 뒤 다음 사이클로 넘어가요">사이클 끝 · 변조 회복</button><i class="sgb-brk"></i>`;
  }
