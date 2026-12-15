  /* ── 조각 10_cyclog.js — 시노비 방의 사이클 기록(캘린더 자리) ── */
  /* 12-13 망령 「캘린더는 싸이클 별 선언이랑 결과 기록으로 쓰지?」: battle.sg.cyclog = {열쇠: 장면 한 칸}.
     장면을 시작하면 칸이 생기고(열쇠 = scene.key) 장면 주인 · GM 이 「선언」을 적는다. 그 장면의 전투 밖 판정(정보 · 감정 · 회복 …)과
     결과(얻은 정보 · 맺은 감정 · 전투 끝)는 rows 에 저절로 붙는다. 장면 밖에서 생긴 것(사이클 끝 회복 판정 등)은 그 페이즈의 「장면 밖」 칸(c1 · climax)에 */
  const phaseKey = () => (meta().climax ? 'climax' : 'c' + cycleNow());
  const cyclog = () => meta().cyclog || {};
  /* 같은 1ms 에 두 줄(판정 + 얻은 정보)이 생겨도 열쇠가 겹치지 않게 붙이는 차례 번호 */
  let cycSeq = 0;
  function logCell(scene) {
    return {
      t: Date.now(),
      cycle: cycleNow(),
      climax: !!meta().climax,
      id: scene.id || '',
      n: scene.n || '장면 밖',
      kind: scene.kind || '',
      decl: ''
    };
  }
  /* 장면을 시작할 때 쓸 칸 — startScene 이 장면과 함께 한 번에 쓴다 */
  function sceneLogOp(scene) {
    return [['battle', 'sg', 'cyclog', scene.key], logCell(scene)];
  }
  /* 지금 장면(없으면 이 페이즈의 장면 밖 칸)에 한 줄 — row = {who, text, verdict} */
  async function noteCycle(row) {
    const scene = meta().scene;
    const key = scene && scene.key ? scene.key : phaseKey();
    const ops = [];
    if (!cyclog()[key]) ops.push([['battle', 'sg', 'cyclog', key], logCell(scene && scene.key ? scene : {})]);
    const t = Date.now();
    cycSeq += 1;
    ops.push([['battle', 'sg', 'cyclog', key, 'rows', `r${t}_${cycSeq}`], Object.assign({ t, n: cycSeq }, row)]);
    await A().setMany(ops);
  }
  /* 판정 한 번을 적는다 — 전투 밖 판정은 한 줄씩, 전투 중 판정은 닌자마다 셈만 해 두고 「전투 끝」에 요약 한 줄(battleTallyRows) */
  function noteJudgeRow(c, skill, label, roll, opt) {
    if (!opt.calm) return tallyJudge(c, label, roll);
    return noteCycle({ kind: 'judge', id: c.id, who: c.name, text: `《${skill}》${label ? ' ' + label : ''}`, verdict: roll.verdict });
  }
  /* 12-15 망령 「해봐」(전투 중 판정이 사이클 기록에 「전투 끝」 한 줄만 남던 것): 판정 이름표로 종류를 가른다 — 표에 없는 것은 「그 밖」 */
  const TALLY_KIND = [
    ['hit', '명중', /^명중/],
    ['evade', '회피', /^회피/],
    ['break', '오의 파훼', /^오의 파훼/],
    ['etc', '그 밖', /./]
  ];
  const tallyKindOf = label => TALLY_KIND.find(([, , re]) => re.test(String(label || '').replace(REROLL_MARK, '') || '그 밖'))[0];
  const tallyOf = () => meta().btally || {};
  /* 다시 굴린 판정(이름표에 「다시 굴림」 · 「주사위 바꿈」)은 앞의 실패를 바꾸는 것이라 횟수는 그대로, 성공만 더한다 */
  function tallyJudge(c, label, roll) {
    const kind = tallyKindOf(label);
    const again = REROLL_MARK.test(String(label || ''));
    const [ok, all] = (tallyOf()[c.id] || {})[kind] || [0, 0];
    return A().set(['battle', 'sg', 'btally', c.id, kind], [ok + (roll.ok ? 1 : 0), all + (again ? 0 : 1)]);
  }
  /* 「전투 끝」에 붙는 닌자별 요약 — 「명중 2/3 · 회피 1/2 · 생명력 4」 */
  function battleTallyRows() {
    const tally = tallyOf();
    return chars()
      .filter(c => tally[c.id] || c.dead || c.out)
      .map(c => {
        const mine = tally[c.id] || {};
        const counts = TALLY_KIND.filter(([kind]) => mine[kind]).map(([kind, name]) => `${name} ${mine[kind][0]}/${mine[kind][1]}`);
        const state = c.dead ? '사망' : c.out ? '탈락' : `생명력 ${lifeLeft(c)}`;
        return { kind: 'tally', id: c.id, who: c.name, text: counts.concat(state).join(' · '), tally: mine, state };
      });
  }
  /* 12-15 망령 「이런건 이미지도 좀 넣고 아이콘도 넣고 ui 보강 좀 해」: 사이클 기록을 두루마리 꼴로 — 장면 칸은 배경 그림 띠 · 주인 얼굴 · 종류 표,
     줄마다 종류 아이콘(판정 · 정보 · 감정 · 전투) · 누구 얼굴 · 결과 낙관, 전투 요약은 닌자마다 명중 · 회피 칸. 옛 줄(kind 없음)은 글에서 종류를 읽는다 */
  const CYC_VERDICT = { 성공: 'ok', 스페셜: 'special', 실패: 'fail', 펌블: 'fumble' };
  const CYC_KIND = {
    judge: { icon: 'dice', name: '판정' },
    info: { icon: 'eye', name: '정보' },
    emo: { icon: 'heart', name: '감정' },
    end: { icon: 'swords', name: '전투 끝' },
    tally: { icon: 'shuriken', name: '전투 요약' },
    note: { icon: 'brush', name: '기록' }
  };
  const CYC_GUESS = [
    ['judge', r => !!r.verdict],
    ['end', r => /^전투 끝/.test(r.text || '')],
    ['emo', r => /감정 「/.test(r.text || '')],
    ['info', r => /얻었어요$/.test(r.text || '')]
  ];
  const cycKindOf = r => (CYC_KIND[r.kind] ? r.kind : (CYC_GUESS.find(([, test]) => test(r)) || ['note'])[0]);
  const SCENE_KIND_ICON = { 드라마: 'mask', 전투: 'swords', 마스터: 'scroll' };
  const rowWho = r => (r.id && charOf(r.id)) || (r.who && charByName(r.who)) || (r.who ? { name: r.who } : null);
  /* 전투 요약 한 칸 — 「명중 2/3」 을 성공 · 실패 점으로 */
  function tallyPipsHtml(name, pair) {
    const [ok, all] = pair;
    const pips = Array.from({ length: Math.min(all, 8) }, (unused, i) => `<i class="${i < ok ? 'on' : ''}"></i>`).join('');
    return `<span class="sgb-tally"><small>${esc(name)}</small><span class="sgb-tallypips">${pips}</span><b>${ok}/${all}</b></span>`;
  }
  function tallyRowBody(r) {
    const chips = TALLY_KIND.filter(([kind]) => (r.tally || {})[kind])
      .map(([kind, name]) => tallyPipsHtml(name, r.tally[kind]))
      .join('');
    const bad = /사망|탈락/.test(r.state || '');
    return `<span class="sgb-tallyrow">${chips}<span class="sgb-tallystate ${bad ? 'bad' : ''}">${esc(r.state || '')}</span></span>`;
  }
  function cycRowHtml(r) {
    const kind = cycKindOf(r);
    const who = rowWho(r);
    const face = who ? sgFace(who, 'xs') : '';
    const name = who ? `<b>${esc(who.name)}</b>` : '';
    const body = kind === 'tally' && r.tally ? tallyRowBody(r) : `<span class="sgb-cyctext">${esc(r.text || '')}</span>`;
    const seal = r.verdict ? `<b class="sgb-cycseal ${CYC_VERDICT[r.verdict] || ''}">${esc(r.verdict)}</b>` : '';
    return `<li class="sgb-cycrow k-${kind}"><span class="sgb-cycico" title="${esc(CYC_KIND[kind].name)}">${sgIcon(CYC_KIND[kind].icon)}</span>${face}<span class="sgb-cycline">${name}${body}</span>${seal}</li>`;
  }
  function cycDeclHtml(key, cell) {
    if (!cell.id) return '';
    const canDecl = isGm() || (cell.id !== 'gm' && canEdit(cell.id));
    const label = `<span class="sgb-cycdecllabel">${sgIcon('brush')}선언</span>`;
    if (canDecl)
      return `<label class="sgb-cycdecl">${label}<input type="text" data-cdecl="${esc(key)}" value="${esc(cell.decl || '')}" placeholder="이 장면에서 하려는 것 (예: ○○의 비밀을 노린 정보 판정)"></label>`;
    return cell.decl ? `<div class="sgb-cycdecl">${label}<span>${esc(cell.decl)}</span></div>` : '';
  }
  function cycBannerHtml(key, cell) {
    const now = (meta().scene || {}).key === key;
    const owner = cell.id && cell.id !== 'gm' ? charOf(cell.id) : null;
    const face = owner ? sgFace(owner, 'lg') : `<span class="sgb-ava lg gm">${sgIcon(cell.id === 'gm' ? 'scroll' : 'brush')}</span>`;
    const kind = cell.kind ? `<span class="sgb-cyckind">${sgIcon(SCENE_KIND_ICON[cell.kind] || 'mask')}${esc(cell.kind)} 장면</span>` : '';
    const place = cell.place ? `<span class="sgb-cyckind">${sgIcon('pin')}${esc(cell.place)}</span>` : '';
    const nowSeal = now ? '<b class="sgb-cycnow">지금</b>' : '';
    const del = isGm() ? `<button type="button" class="btn xs ghost danger" data-cdel="${esc(key)}" aria-label="이 장면 기록 지우기">×</button>` : '';
    const art = cell.bg ? ` style="--cycbg:url('${cssu(cell.bg)}')"` : '';
    return `<div class="sgb-cycbanner ${cell.bg ? 'art' : ''}"${art}>${face}<div class="sgb-cyctitle"><b>${esc(cell.n || '장면 밖')}</b><span class="row">${kind}${place}</span></div>${nowSeal}${del}</div>`;
  }
  function cycSceneHtml(key, cell) {
    const now = (meta().scene || {}).key === key;
    const rows = Object.values(cell.rows || {}).sort((a, b) => a.t - b.t || (a.n || 0) - (b.n || 0));
    const list = rows.length
      ? `<ul class="sgb-cycrows">${rows.map(cycRowHtml).join('')}</ul>`
      : '<div class="sgb-cycempty">아직 판정 · 결과가 없어요</div>';
    return `<div class="sgb-cycscene ${now ? 'now' : ''}">${cycBannerHtml(key, cell)}${cycDeclHtml(key, cell)}${list}</div>`;
  }
  /* 머리의 셈 — 장면 · 판정 · 정보 · 감정 수 */
  function cycCountsHtml(cells) {
    const rows = cells.flatMap(([, c]) => Object.values(c.rows || {}));
    const count = kind => rows.filter(r => cycKindOf(r) === kind).length;
    const chip = (icon, name, n) => `<span class="sgb-cyccount">${sgIcon(icon)}${name} <b>${n}</b></span>`;
    return `<div class="sgb-cyccounts">${chip('mask', '장면', cells.filter(([, c]) => c.id).length)}${chip('dice', '판정', count('judge'))}${chip('eye', '정보', count('info'))}${chip('heart', '감정', count('emo'))}${chip('swords', '전투', count('end'))}</div>`;
  }
  /* 페이즈 칸 — 메인 사이클 1 ~ 모두, 그리고 클라이맥스. 기록에만 있는 사이클(모두를 줄인 경우)도 보인다 */
  function cycPhases(cells) {
    const most = Math.max(cycleMax(), ...cells.filter(([, c]) => !c.climax).map(([, c]) => +c.cycle || 1));
    const phases = Array.from({ length: most }, (unused, i) => ({
      icon: 'moon',
      name: `메인 · 사이클 ${i + 1}`,
      test: c => !c.climax && (+c.cycle || 1) === i + 1,
      cur: !meta().climax && cycleNow() === i + 1
    }));
    return phases.concat({ icon: 'flame', name: '클라이맥스', test: c => !!c.climax, cur: !!meta().climax && !meta().epilogue });
  }
  function renderCycles(el) {
    const typing = document.activeElement;
    if (typing && typing.dataset && typing.dataset.cdecl != null && el.contains(typing)) return;
    const cells = Object.entries(cyclog()).sort((a, b) => a[1].t - b[1].t);
    const body = cycPhases(cells)
      .map(p => {
        const mine = cells.filter(([, c]) => p.test(c));
        const inner = mine.length ? mine.map(([k, c]) => cycSceneHtml(k, c)).join('') : '<div class="sgb-cycempty">아직 장면이 없어요</div>';
        return `<section class="sgb-cycphase ${p.cur ? 'cur' : ''} ${mine.length ? '' : 'blank'}"><h3><span class="sgb-cycnode">${sgIcon(p.icon)}</span>${esc(p.name)}${p.cur ? '<b class="sgb-cycnow">지금</b>' : ''}</h3>${inner}</section>`;
      })
      .join('');
    const head = sgTabHeadHtml(
      'moon',
      '사이클 기록',
      '장면을 시작하면 칸이 생겨요. 선언은 장면 주인과 GM 이 적고, 전투 밖 판정 · 얻은 정보 · 맺은 감정 · 전투 끝은 저절로 붙어요.'
    );
    el.innerHTML = `<div class="sgb-tab sgb-scroll">${head}${cycCountsHtml(cells)}<div class="sgb-cyctrack">${body}</div></div>`;
    el.onclick = e => {
      const b = e.target.closest('[data-cdel]');
      if (b)
        A()
          .askOk('이 장면 기록을 지울까요?', '지우기', '그만')
          .then(yes => yes && A().set(['battle', 'sg', 'cyclog', b.dataset.cdel], null));
    };
    el.onchange = e => {
      const t = e.target;
      if (t.dataset.cdecl != null) A().set(['battle', 'sg', 'cyclog', t.dataset.cdecl, 'decl'], t.value.trim());
    };
  }
