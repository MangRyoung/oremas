/* ---------- 시노비가미 플롯 배틀 (12-01 망령 「웹툴에선 채팅 기능은 가져오되 배틀에선 시노비 플롯 특유로 UI 를 변경」) ----------
   방 설정 「시노비가미 방」(rp.sys = 'sg')이면 배틀 탭 자리에 이 화면이 뜬다 (늦게 부르는 모듈 OM_LAZY.sg).
   12-01 망령 「체력 칸은 왼쪽에 세로로 · 에리어 칸은 넓직하게 · 플롯 배치하면 토큰이 거기로 이동 · 평소엔 1~6 만, 0 과 7 은 인법 · 오의 · GM 조작으로만」.
   담는 곳 (SQL 을 안 바꾸고 좌석 권한 규칙에 맞춘 자리):
     battle.sg                {round, phase:'plot'|'open', field, hen:[변조 표]}   — GM 이 쓴다
     battle.trainers.<id>.sg  {kind, life:{분야:false=잃음}, ex, exLost, hencho:[], pos:0~7|null, out}  — 닌자 한 명. 그 자리 PL 도 쓴다
     ready.<id>               = 플롯을 낸 라운드 (모두에게 보이는 「냈음」 표시)
     비밀(om_secret)          PL = kind 'cmd' · id = 자리 {sg:{r, plot}} / GM = kind 'sgplot' · id 'gm' {r, plots:{id:n}} — 공개 전에는 본인과 GM 만 읽는다
   닌자는 이어 둔 세션 노트 캠페인의 닌자 시트(pc.sg · sgnp · GM 이면 sgn)에서 불러온다. 변조 표는 제작기 문서 표의 sgdb/hencho_* . */
'use strict';
window.OM_SG_UI = (() => {
  const A = () => window.OM_APP;
  const S = () => window.OM_STORE;
  const esc = s => A().esc(s);
  const FIELDS = ['기술', '체술', '인술', '모술', '전술', '요술'];
  const BATTLEFIELDS = ['평지', '수중', '고소', '악천후', '혼잡', '위험지대'];
  const MY = { round: -1, plots: {}, loaded: '' }; /* 이번 라운드에 내가 고른 플롯 (공개 전에는 이 브라우저와 비밀 칸에만) */
  const battle = () => A().ST.state.battle || {};
  const meta = () => battle().sg || {};
  const round = () => +meta().round || 1;
  const phase = () => meta().phase || 'plot';
  const isGm = () => A().ST.role === 'gm';
  const chars = () =>
    Object.entries(battle().trainers || {})
      .filter(([, t]) => t && t.sg)
      .map(([id, t]) => Object.assign({ id, name: t.name || id, image: t.image || '' }, t.sg));
  const seated = id => !!(A().ST.state.seats || {})[id];
  const mine = id => A().ST.seat === id;
  const canEdit = id => isGm() || mine(id);
  /* 플롯을 내가 대신 정하는 닌자: PL 은 자기 자리, GM 은 아무도 안 앉은 닌자 */
  const plotter = id => (isGm() ? !seated(id) : mine(id));
  const ready = id => +(A().ST.state.ready || {})[id] === round();
  const henOf = name => (meta().hen || []).find(h => h.n === name) || {};
  const path = (id, ...rest) => ['battle', 'trainers', id, 'sg', ...rest];

  /* ----- 닌자 불러오기 (세션 노트 닌자 시트 → 이 방) ----- */
  function noteSecret(camp) {
    try {
      const own = localStorage.getItem('nt_sec_' + camp);
      if (own) return own;
      const acct = JSON.parse(localStorage.getItem('om_acct') || sessionStorage.getItem('om_acct') || 'null');
      return acct && acct.token ? 'u:' + acct.token : '';
    } catch (e) {
      return '';
    }
  }
  /* 12-01 망령 「소지품 세개도 기본적으로 몇개씩 · 세션 중 다른 소지품이나 프라이즈 획득」: 패널의 소지품 = [{n, c}].
     시트에서 닌구 · 프라이즈를 「공개」로 둔 것만 따라온다(비공개는 노트 시트에서 본인이 센다). 세션 중 얻은 것은 패널의 「＋ 소지품」 */
  const sheetItems = sheet =>
    Object.entries(sheet.tools || {})
      .map(([n, c]) => ({ n, c: +c || 0 }))
      .concat((sheet.toolsX || []).map(t => ({ n: t.n, c: +t.c || 0 })))
      .concat((sheet.prize || []).map(p => ({ n: p.n, c: 1 })))
      .filter(x => x.n && x.c > 0);
  const fromSheet = (sheet, kind) => ({
    kind: sheet.kind || kind,
    life: sheet.life || {},
    ex: +sheet.exLife || 0,
    exLost: +sheet.exLost || 0,
    hencho: sheet.hencho || [],
    items: sheetItems(sheet),
    pos: null,
    out: false
  });
  async function sheetList() {
    const camp = await window.OM_NOTES.linked(true);
    if (!camp) throw new Error('이어 둔 세션 노트 캠페인이 없어요 — 위 띠 「노트」에서 먼저 이어 주세요');
    const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['pc', 'sgn', 'sgnp']);
    const seen = new Set();
    const out = [];
    for (const kind of ['pc', 'sgn', 'sgnp']) {
      for (const d of docs.filter(x => x.kind === kind)) {
        const sheet = kind === 'pc' ? (d.data || {}).sg : d.data;
        if (!sheet || seen.has(d.id)) continue;
        seen.add(d.id);
        out.push({ id: d.id, name: sheet.name || (d.data || {}).name || d.id, image: sheet.img || '', npc: kind !== 'pc', sheet });
      }
    }
    return out;
  }
  async function henchoTable() {
    const docs = await S().makerDocs('sgdb');
    return docs
      .filter(d => d.id.startsWith('hencho_'))
      .flatMap(d => (d.data && d.data.rows) || [])
      .map(h => ({
        n: h.n,
        icon: h.icon || '',
        auto: h.auto || '',
        cure: h.cure || '',
        when: h.when || 'cycle',
        stack: !!h.stack,
        table: h.table || '',
        no: +h.no || 0,
        fx: h.fx || ''
      }));
  }
  async function openLoad() {
    let list;
    try {
      list = await sheetList();
    } catch (e) {
      return A().toast(e.message);
    }
    if (!list.length) return A().toast('세션 노트에 닌자 시트가 없어요');
    const have = new Set(chars().map(c => c.id));
    const m = A().openModal(
      `<h3>닌자 불러오기</h3><div class="small muted" style="margin-bottom:8px">세션 노트의 닌자 시트에서 이름 · 그림 · 생명력 · 변조를 받아요. 이미 있는 닌자는 다시 받으면 생명력 · 변조가 시트 값으로 돌아가요.</div><div class="sgb-load">${list.map(x => `<label class="sgb-pick"><input type="checkbox" value="${esc(x.id)}" ${have.has(x.id) ? '' : 'checked'}><span class="sgb-face" style="${x.image ? `background-image:url('${cssu(x.image)}')` : ''}"></span><b>${esc(x.name)}</b><small class="muted">${x.npc ? esc(x.sheet.kind || 'NPC') : 'PC'}${have.has(x.id) ? ' · 이미 있음' : ''}</small></label>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-x>닫기</button><button class="btn pri" id="sgbLoadGo">불러오기</button></div>`
    );
    m.querySelector('[data-x]').onclick = () => A().closeModal();
    m.querySelector('#sgbLoadGo').onclick = async () => {
      const ids = [...m.querySelectorAll('input:checked')].map(i => i.value);
      const ops = [];
      for (const x of list.filter(y => ids.includes(y.id))) {
        const old = (battle().trainers || {})[x.id] || {};
        ops.push([
          ['battle', 'trainers', x.id],
          Object.assign({}, old, { name: x.name, image: x.image, side: x.npc ? 'right' : 'left', sg: fromSheet(x.sheet, x.npc ? 'NPC' : '닌자') })
        ]);
      }
      if (!(meta().hen || []).length) {
        try {
          ops.push([['battle', 'sg', 'hen'], await henchoTable()]);
        } catch (e) {}
      }
      if (!meta().round) ops.push([['battle', 'sg', 'round'], 1], [['battle', 'sg', 'phase'], 'plot'], [['battle', 'sg', 'field'], '평지']);
      await A().setMany(ops);
      A().closeModal();
      A().toast(`닌자 ${ids.length}명을 불러왔어요`);
      A().renderScene();
    };
  }

  /* ----- 플롯 ----- */
  async function loadMine() {
    const key = A().ST.room + '|' + round() + '|' + (A().ST.seat || A().ST.role);
    if (MY.loaded === key) return;
    MY.loaded = key;
    MY.round = round();
    MY.plots = {};
    try {
      if (isGm()) {
        const row = ((await S().secretGet(A().ST.room, A().ST.secret, 'sgplot')) || []).find(r => r.id === 'gm');
        if (row && row.data && +row.data.r === round()) MY.plots = row.data.plots || {};
      } else if (A().ST.seat) {
        const row = ((await S().secretGet(A().ST.room, A().ST.secret, 'cmd')) || []).find(r => r.id === A().ST.seat);
        const d = row && row.data && row.data.sg;
        if (d && +d.r === round()) MY.plots = { [A().ST.seat]: +d.plot };
      }
    } catch (e) {}
    draw();
  }
  async function submitPlot(id) {
    const n = +MY.plots[id];
    if (!(n >= 1 && n <= 6)) return A().toast('플롯 값을 먼저 골라 주세요');
    try {
      if (isGm()) await S().secretPut(A().ST.room, A().ST.secret, 'sgplot', 'gm', { r: round(), plots: MY.plots });
      else await S().secretPut(A().ST.room, A().ST.secret, 'cmd', id, { sg: { r: round(), plot: n } });
      await A().set(['ready', id], round());
    } catch (e) {
      A().toast('플롯을 못 냈어요: ' + e.message);
    }
  }
  /* GM: 낸 플롯을 모아 한꺼번에 공개 — 토큰이 그 칸으로 간다 */
  async function reveal() {
    const live = chars().filter(c => !c.out);
    const plots = {};
    try {
      const mineRow = ((await S().secretGet(A().ST.room, A().ST.secret, 'sgplot')) || []).find(r => r.id === 'gm');
      if (mineRow && mineRow.data && +mineRow.data.r === round()) Object.assign(plots, mineRow.data.plots || {});
      for (const row of (await S().secretGet(A().ST.room, A().ST.secret, 'cmd')) || []) {
        const d = row.data && row.data.sg;
        if (d && +d.r === round()) plots[row.id] = +d.plot;
      }
    } catch (e) {
      return A().toast('플롯을 못 읽었어요: ' + e.message);
    }
    const missing = live.filter(c => !(plots[c.id] >= 1 && plots[c.id] <= 6));
    if (
      missing.length &&
      !confirm(`아직 플롯을 안 낸 닌자: ${missing.map(c => c.name).join(' · ')}\n그래도 공개할까요? (안 낸 닌자는 대기선에 남아요)`)
    )
      return;
    const ops = live.filter(c => plots[c.id]).map(c => [path(c.id, 'pos'), plots[c.id]]);
    ops.push([['battle', 'sg', 'phase'], 'open'], [['ready'], {}]);
    await A().setMany(ops);
    const line = live
      .filter(c => plots[c.id])
      .sort((x, y) => plots[y.id] - plots[x.id])
      .map(c => `${c.name} ${plots[c.id]}`)
      .join(' · ');
    A().sysLog(`【플롯 공개】 라운드 ${round()} — ${line}`, 'battle');
    try {
      window.OM_CUTIN.phase('플롯 공개', `라운드 ${round()}`, true);
    } catch (e) {}
  }
  async function nextRound(end) {
    const ops = chars().map(c => [path(c.id, 'pos'), null]);
    chars().forEach(c => ops.push([path(c.id, 'cost'), null], [path(c.id, 'pend'), null]));
    ops.push([['battle', 'sg', 'ougiNow'], null]);
    if (!end) roundEndRolls();
    else chars().forEach(c => ops.push([path(c.id, 'hencho'), (c.hencho || []).filter(h => henOf(h).when !== 'scene')]));
    ops.push([['battle', 'sg', 'phase'], 'plot'], [['battle', 'sg', 'round'], end ? 1 : round() + 1], [['ready'], {}]);
    if (end) chars().forEach(c => ops.push([path(c.id, 'out'), false]));
    await A().setMany(ops);
    A().sysLog(end ? '【전투 종료】' : `【라운드 ${round() + 1}】 플롯을 정해 주세요`, 'battle');
  }

  /* ----- 판정 · 인법 · 오의 · 변조 자동화 (12-01 망령 「다음 작업 계속」) -----
     목표값 계산은 세션 노트의 js/sg_db.js(NT_SG_DB)를 그대로 불러 쓴다 (OM_LAZY.sgdb — 특기표 · 거리 계산을 두 벌 두지 않는다).
     시트(특기 · 인법 · 오의)는 방 상태에 넣지 않고 이어 둔 노트에서 읽어 이 브라우저에만 둔다: GM 은 온 시트, PL 은 공개 쪽 + 자기 것 */
  const X = () => window.NT_SG_DB;
  const SHEETS = { key: '', map: {} };
  async function loadSheets() {
    const key =
      A().ST.room +
      '|' +
      chars()
        .map(c => c.id)
        .join(',');
    if (SHEETS.key === key || !chars().length) return;
    SHEETS.key = key;
    try {
      const camp = await window.OM_NOTES.linked();
      const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['pc', 'pcp', 'sgn', 'sgnp']);
      const pick = (kind, id) => (docs.find(d => d.kind === kind && d.id === id) || {}).data || null;
      for (const c of chars()) {
        SHEETS.map[c.id] = (pick('pcp', c.id) || {}).sg || pick('sgn', c.id) || (pick('pc', c.id) || {}).sg || pick('sgnp', c.id) || null;
      }
    } catch (e) {}
    draw();
  }
  const sheetOf = id => SHEETS.map[id] || null;
  const charOf = id => chars().find(c => c.id === id);
  const henCount = (c, auto) => (c.hencho || []).filter(h => henOf(h).auto === auto).length;
  const lockedOf = (c, auto) => (c.locks || []).filter(l => henOf(l.h).auto === auto).map(l => l.what);
  /* 펌블치: 기본 2, 플롯이 공개된 전투 중에는 자기 속도, 불덩어리마다 +1 */
  const fumbleOf = (c, calm) => (!calm && phase() === 'open' && c.pos != null ? Math.max(2, c.pos) : 2) + henCount(c, 'fumble_up');
  function targetOf(id, skill) {
    const sheet = sheetOf(id);
    if (!sheet || !X() || !(sheet.skills || []).length) return null;
    const gaps = X().fieldGaps(sheet.field);
    (sheet.gapsX || []).forEach((v, i) => {
      if (v) gaps[i] = true;
    });
    const locked = lockedOf(charOf(id), 'skill_lock');
    return X().target(
      skill,
      sheet.skills.filter(k => !locked.includes(k)),
      gaps,
      sheet.wrap
    );
  }
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  /* 12-01 망령 「여전히 효과음 너무큰데? 특히 날카로운 그거」: 합성음을 0.12 배로, 0.4초 안에 겹치는 소리는 건너뛴다. 날카로운 타격음(hit)은 쓰지 않는다 */
  let lastSound = 0;
  const sound = kind => {
    if (Date.now() - lastSound < 400) return;
    lastSound = Date.now();
    try {
      window.OM_CUTIN.synth(kind, 0.12);
    } catch (e) {}
  };
  /* 2D6 판정 한 번 — kind: 'hit' 명중 · 'info' 정보 · 'emo' 감정 · 'etc'. calm = 전투 밖 판정(펌블치에 속도를 안 쓴다). 결과를 채팅에 적고 {ok, fumble, special} 을 돌려준다 */
  async function judge(id, skill, opt) {
    const c = charOf(id);
    const auto = targetOf(id, skill);
    let goal = opt.goal != null ? opt.goal : auto ? auto.value : null;
    if (goal == null) {
      const typed = prompt(`《${skill}》 판정 목표값 (시트의 특기를 읽을 수 없어 직접 적어요)`, '7');
      if (typed == null || !(+typed > 0)) return null;
      goal = +typed;
    }
    const ambition = henCount(c, 'hit_up') ? (opt.kind === 'hit' ? 1 : -1) : 0;
    const mod = (+opt.mod || 0) + ambition;
    const a = d6();
    const b = d6();
    const fumbleAt = fumbleOf(c, opt.calm);
    const fumble = a + b <= fumbleAt;
    const special = !fumble && a + b >= 12;
    const ok = !fumble && (special || a + b + mod >= goal);
    const verdict = fumble ? '펌블' : special ? '스페셜' : ok ? '성공' : '실패';
    const via = auto && auto.d ? ` (《${auto.by}》에서 ${auto.d}칸)` : '';
    const lines = [
      `【판정】 ${c.name} 《${skill}》${opt.label ? ' ' + opt.label : ''}${via} — 2D6(${a}+${b})${mod ? (mod > 0 ? '+' : '') + mod : ''} = ${a + b + mod} / 목표 ${goal} · 펌블치 ${fumbleAt} → ${verdict}`
    ];
    if (['hit', 'info', 'emo'].includes(opt.kind) && henCount(c, 'dmg_on_judge')) lines.push(`🩸 중상 — ${c.name} 접근전 대미지 1`);
    if (fumble && henCount(c, 'fumble_up')) lines.push(`🔥 불덩어리 — ${c.name} 접근전 대미지 1`);
    if (special) lines.push('스페셜 — 생명력 1점 또는 변조 하나 회복');
    A().sysLog(lines.join('\n'), 'battle');
    sound(fumble ? 'down' : special ? 'up' : ok ? 'ready' : 'back');
    return { ok, fumble, special };
  }
  const costOf = n => (/^\d+$/.test(String(n.cost)) ? +n.cost : 0);
  const rangeOf = n => (/^\d+$/.test(String(n.range)) ? +n.range : null);
  /* 인법 쓰기: 코스트(이번 라운드 합계 ≤ 내 플롯) · 간격을 보고, 지정특기가 있으면 판정. 공격이 맞으면 상대에게 회피 판정을 넘긴다 */
  async function useNinpo(id, index, targetId) {
    const c = charOf(id);
    const n = (sheetOf(id).ninpo || [])[index];
    const t = targetId ? charOf(targetId) : null;
    const cost = costOf(n);
    if (cost && c.pos != null && (+c.cost || 0) + cost > c.pos)
      return A().toast(`코스트가 모자라요 — 이번 라운드 ${+c.cost || 0} 썼고 플롯은 ${c.pos}`);
    A().closeModal();
    if (cost) await A().set(path(id, 'cost'), (+c.cost || 0) + cost);
    A().sysLog(
      `【인법】 ${c.name}${t ? ' → ' + t.name : ''} 「${n.n}」 (${n.type} · 간격 ${n.range || '없음'} · 코스트 ${n.cost || '없음'})\n${n.fx || ''}`,
      'battle'
    );
    if (!X() || !X().POS[n.skill]) return;
    const r = await judge(id, n.skill, { kind: n.type === '공격' ? 'hit' : 'etc', label: n.type === '공격' ? '명중' : '' });
    if (r && r.ok && t && n.type === '공격') await A().set(path(t.id, 'pend'), { skill: n.skill, from: c.name, n: n.n, dmg: damageOf(n.fx) });
  }
  /* 12-01 망령 「개선할건 개선 하도록」: 인법 효과 글에서 대미지를 읽어 회피 실패 때 생명력 칸까지 처리한다.
     접근전 = 1D6 으로 분야(이미 잃은 분야면 남은 것 중 무작위 · 없으면 추가 생명력), 집단전 = 변조표 굴림, 사격전 = 공격한 쪽이 고르므로 줄만 띄운다 */
  const DAMAGE = [
    ['접근전', /접근전\s*대미지를?\s*(\d)점/],
    ['사격전', /사격전\s*대미지를?\s*(\d)점/],
    ['집단전', /집단전\s*대미지를?\s*(\d)점/]
  ];
  const damageOf = text => DAMAGE.map(([kind, re]) => ({ kind, n: +((String(text || '').match(re) || [])[1] || 0) })).filter(d => d.n);
  async function rollHencho(id, table) {
    const roll = d6();
    const h = (meta().hen || []).find(x => x.table === table && +x.no === roll);
    await A().sysLog(`🎲 ${table} 1D6 = ${roll}${h ? ` → ${h.icon} ${h.n}` : ''}`, 'battle');
    if (h) addHencho(id, h.n);
  }
  async function meleeDamage(id, points) {
    for (let k = 0; k < points; k++) {
      const c = charOf(id);
      const alive = FIELDS.filter(f => (c.life || {})[f] !== false);
      const rolled = FIELDS[d6() - 1];
      const field = alive.includes(rolled) ? rolled : alive[Math.floor(Math.random() * alive.length)];
      if (field) await A().set(path(id, 'life', field), false);
      else if ((+c.ex || 0) - (+c.exLost || 0) > 0) await A().set(path(id, 'exLost'), (+c.exLost || 0) + 1);
      A().sysLog(
        `${c.name} — 접근전 대미지: 1D6 → ${rolled}${field && field !== rolled ? `(이미 잃음) → ${field}` : ''}${field ? ' 생명력 잃음' : ' · 남은 분야 없음'}`,
        'battle'
      );
    }
  }
  async function applyDamage(id, list) {
    for (const d of list || []) {
      if (d.kind === '접근전') await meleeDamage(id, d.n);
      else if (d.kind === '집단전') for (let k = 0; k < d.n; k++) await rollHencho(id, '변조표');
      else A().sysLog(`${charOf(id).name} — 사격전 대미지 ${d.n}점: 공격한 쪽이 고른 분야 칸을 눌러 주세요`, 'battle');
    }
  }
  async function evade(id) {
    const c = charOf(id);
    const r = await judge(id, c.pend.skill, { kind: 'etc', label: `회피 (${c.pend.from} 「${c.pend.n}」)` });
    if (!r) return;
    await A().set(path(id, 'pend'), null);
    if (r.ok) return;
    A().sysLog(`${c.name} — 회피 실패. 「${c.pend.n}」의 효과를 받아요`, 'battle');
    await applyDamage(id, c.pend.dmg);
  }
  /* 오의 깨기: 지금 쓰인 오의(battle.sg.ougiNow)가 이미 본 것이면 다른 닌자 패널에 단추가 뜬다 */
  async function breakOugi(id) {
    const now = meta().ougiNow;
    const r = await judge(id, now.skill, { kind: 'etc', label: `오의 깨기 (${now.from} 『${now.n}』)` });
    if (r && r.ok) {
      A().sysLog(`【오의 깨기】 ${charOf(id).name} — 『${now.n}』 무효`, 'battle');
      await A().set(['battle', 'sg', 'ougiNow'], null);
    }
  }
  /* 오의: 컷인 + 채팅. 한 번 본 오의는 다음부터 「오의 깨기」를 알린다 (battle.sg.seen) */
  /* 12-01 망령 「개선 개선 개선」: 오의 효과별 처리. 숫자는 감우가 기억으로 적은 기본값 — 룰북과 다르면 이 표만 고친다.
     target = 상대를 고르는가 · dmg = 상대가 받는 대미지 · self = 쓴 사람에게 띄우는 안내 */
  const OUGI_FX = {
    크리티컬히트: { target: true, dmg: [{ kind: '접근전', n: 4 }] },
    범위공격: { target: true, dmg: [{ kind: '사격전', n: 2 }] },
    불사신: { self: c => `불사신 — 1D6 = ${d6()} (이 오의를 쓴 횟수만큼 빼고) 생명력을 회복해요. 칸을 눌러 주세요 (${c.name})` },
    절대방어: { self: () => '절대방어 — 받은 생명력 감소를 4점까지 줄여요. 꺼진 칸을 다시 눌러 되돌려 주세요' },
    완전성공: { self: () => '완전성공 — 이 판정은 굴리지 않고 성공(달성치 10)이에요' },
    판정방해: { self: () => '판정방해 — 상대가 굴린 주사위 하나를 1로 바꿔요' }
  };
  /* 오의 효과를 실제로 적용 — 처음 보는 오의는 바로, 이미 본 오의는 깨기 판정을 기다렸다가 쓴 쪽이 「오의 효과 적용」을 누른다 */
  async function ougiEffect(now) {
    const fx = OUGI_FX[now.fx] || {};
    const c = charOf(now.id);
    if (fx.self) A().sysLog(fx.self(c), 'battle');
    if (fx.dmg && now.target && charOf(now.target)) {
      A().sysLog(`『${now.n}』 → ${charOf(now.target).name}`, 'battle');
      await applyDamage(now.target, fx.dmg);
    }
  }
  async function useOugi(id, index, targetId) {
    const c = charOf(id);
    const o = (sheetOf(id).ougi || [])[index];
    const key = id + '|' + o.n;
    const seen = !!(meta().seen || {})[key];
    const now = { id, from: c.name, n: o.n, skill: o.skill, fx: o.fx, target: targetId || '' };
    const canBreak = seen && X() && X().POS[o.skill];
    A().closeModal();
    try {
      window.OM_CUTIN.fire({ src: c.image, tag: `오의 · ${o.fx || ''}`, ment: `『${o.n}』`, line: o.desc || '' });
    } catch (e) {}
    await A().sysLog(
      `【오의】 ${c.name} 『${o.n}』 — ${o.fx || ''} · 지정특기 《${o.skill || ''}》${o.str ? ' · 강점 ' + o.str : ''}${o.weak ? ' · 약점 ' + o.weak : ''}${canBreak ? `\n이미 본 오의 — 정보를 가진 사람은 《${o.skill}》 판정으로 오의 깨기. 아무도 안 깨면 쓴 쪽이 「오의 효과 적용」` : '\n지켜본 사람은 이 오의의 정보를 얻어요'}`,
      'battle'
    );
    await A().setMany([
      [['battle', 'sg', 'seen', key], true],
      [['battle', 'sg', 'ougiNow'], canBreak ? now : null]
    ]);
    if (!canBreak) await ougiEffect(now);
  }
  /* 정보 넘기기: 비밀 · 거처 · 오의를 모두에게(채팅) 또는 한 사람에게(귓속말). 귓속말일 때는 「넘겼다」는 사실만 모두에게 보인다 */
  async function giveInfo(id, what, to) {
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const art = (sheet.ougi || []).find(o => what === '오의:' + o.n);
    const text = art
      ? `오의 『${art.n}』 — ${art.fx || ''} · 지정특기 《${art.skill || ''}》${art.str ? ' · 강점 ' + art.str : ''}${art.weak ? ' · 약점 ' + art.weak : ''}${art.desc ? '\n' + art.desc : ''}`
      : what === '비밀'
        ? `비밀 — ${sheet.secret || '(시트에 비밀이 비어 있어요)'}`
        : '거처를 알려 줬어요';
    const label = art ? '오의 정보' : what;
    if (!to) return A().sysLog(`【정보 공개】 ${c.name}의 ${label}\n${text}`, 'battle');
    const toName = to === 'gm' ? 'GM' : (charOf(to) || {}).name || to;
    await S().addLog(A().ST.room, A().ST.secret, 'whisper', c.name, { t: `【${c.name}의 ${label}】\n${text}`, to, toName });
    A().sysLog(`${c.name} → ${toName} : ${label}을(를) 넘겼어요`, 'battle');
  }
  function openAct(id) {
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const skills = X() ? X().SKILLS.flat() : [];
    const curse = lockedOf(c, 'ninpo_lock');
    const foes = n => {
      const range = rangeOf(n);
      return chars().filter(t => t.id !== id && !t.out && (c.pos == null || t.pos == null || range == null || Math.abs(t.pos - c.pos) <= range));
    };
    const ninpo = (sheet.ninpo || [])
      .map((n, i) => {
        const locked = curse.includes(n.n);
        const goal = X() && X().POS[n.skill] ? targetOf(id, n.skill) : null;
        const who =
          n.type === '공격'
            ? foes(n)
                .map(t => `<button type="button" class="btn xs" data-ninpo="${i}|${esc(t.id)}" ${locked ? 'disabled' : ''}>→ ${esc(t.name)}</button>`)
                .join('') || '<small class="muted">간격 안에 상대가 없어요</small>'
            : n.type === '장비'
              ? '<small class="muted">장비 — 늘 적용</small>'
              : `<button type="button" class="btn xs" data-ninpo="${i}|" ${locked ? 'disabled' : ''}>쓰기</button>`;
        return `<div class="sgb-nin ${locked ? 'locked' : ''}"><div><b>${esc(n.n)}</b> <span class="sgb-tag">${esc(n.type || '')}</span> <small class="muted">《${esc(n.skill || '없음')}》 · 간격 ${esc(n.range || '없음')} · 코스트 ${esc(n.cost || '없음')}${goal ? ` · 목표 ${goal.value}` : ''}${locked ? ' · 🧿 저주로 봉인' : ''}</small></div><div class="small">${esc(n.fx || '')}</div><div class="row" style="gap:4px;margin-top:3px">${who}</div></div>`;
      })
      .join('');
    const others = chars().filter(t => t.id !== id && !t.out);
    const ougi = (sheet.ougi || [])
      .map((o, i) => {
        const btns = (OUGI_FX[o.fx] || {}).target
          ? others.map(t => `<button type="button" class="btn xs pri" data-ougi="${i}|${esc(t.id)}">→ ${esc(t.name)}</button>`).join('')
          : `<button type="button" class="btn xs pri" data-ougi="${i}|">오의 쓰기</button>`;
        return `<div class="sgb-nin"><b>『${esc(o.n)}』</b> <span class="sgb-tag">${esc(o.fx || '')}</span> <small class="muted">《${esc(o.skill || '')}》</small><div class="row" style="gap:4px;margin-top:3px">${btns}</div></div>`;
      })
      .join('');
    const infoRow = `<div class="row sgb-give" style="gap:6px;margin-top:10px"><b class="small">정보 넘기기</b><select id="sgbInfo"><option>비밀</option><option>거처</option>${(sheet.ougi || []).map(o => `<option value="오의:${esc(o.n)}">오의 『${esc(o.n)}』</option>`).join('')}</select><select id="sgbTo"><option value="">모두에게 공개</option>${others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}에게만</option>`).join('')}<option value="gm">GM 에게만</option></select><button class="btn sm" id="sgbGive">넘기기</button></div>`;
    const m = A().openModal(
      `<h3>${esc(c.name)} — 행동</h3><div class="small muted" style="margin-bottom:8px">속도 ${c.pos == null ? '대기' : c.pos} · 이번 라운드 코스트 ${+c.cost || 0}${c.pos != null ? ' / ' + c.pos : ''} · 펌블치 ${fumbleOf(c)}</div>
      <div class="row" style="gap:6px;margin-bottom:10px"><select id="sgbSkill">${skills.map(k => `<option>${esc(k)}</option>`).join('')}</select><select id="sgbKind"><option value="etc">그 밖의 판정</option><option value="hit">명중 판정</option><option value="info">정보 판정</option><option value="emo">감정 판정</option></select><input type="number" id="sgbMod" value="0" style="width:64px" title="보정"><button class="btn sm pri" id="sgbRoll">판정 굴리기</button></div>
      <div class="sgb-acts">${ninpo || '<div class="small muted">읽을 수 있는 인법이 없어요 — 시트에서 비공개로 둔 인법은 본인과 GM 화면에만 나와요.</div>'}${ougi}</div>
      ${infoRow}
      <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-x>닫기</button></div>`
    );
    m.querySelector('#sgbGive').onclick = () => {
      giveInfo(id, m.querySelector('#sgbInfo').value, m.querySelector('#sgbTo').value);
      A().closeModal();
    };
    m.querySelector('[data-x]').onclick = () => A().closeModal();
    m.querySelector('#sgbRoll').onclick = () =>
      judge(id, m.querySelector('#sgbSkill').value, { kind: m.querySelector('#sgbKind').value, mod: +m.querySelector('#sgbMod').value || 0 });
    m.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.ninpo != null) {
        const [index, targetId] = b.dataset.ninpo.split('|');
        useNinpo(id, +index, targetId);
      } else if (b.dataset.ougi != null) {
        const [index, targetId] = b.dataset.ougi.split('|');
        useOugi(id, +index, targetId);
      }
    });
  }
  /* 변조를 걸 때: 특기 · 인법 · 감정 하나를 무작위로 막는 변조는 막을 것을 뽑아 locks 에 적는다 */
  const LOCK_POOL = {
    skill_lock: sheet => sheet.skills || [],
    ninpo_lock: sheet => (sheet.ninpo || []).map(n => n.n),
    emo_lock: sheet => (sheet.persons || []).filter(p => p.emo).map(p => `${p.n}에게 ${p.emo}`)
  };
  function addHencho(id, name) {
    const c = charOf(id);
    const pool = LOCK_POOL[henOf(name).auto];
    const taken = (c.locks || []).map(l => l.what);
    const left = pool ? pool(sheetOf(id) || {}).filter(x => !taken.includes(x)) : [];
    const what = left.length ? left[Math.floor(Math.random() * left.length)] : '';
    const ops = [[path(id, 'hencho'), (c.hencho || []).concat(name)]];
    if (what) ops.push([path(id, 'locks'), (c.locks || []).concat({ h: name, what })]);
    A().setMany(ops);
    A().sysLog(`${c.name} — 변조 「${name}」${what ? ` → ${what} 봉인` : pool ? ' (막을 것은 시트를 보고 정해 주세요)' : ''}`, 'battle');
  }
  function removeHencho(id, index) {
    const c = charOf(id);
    const name = (c.hencho || [])[index];
    const lockAt = (c.locks || []).findIndex(l => l.h === name);
    A().setMany([
      [path(id, 'hencho'), (c.hencho || []).filter((_, k) => k !== index)],
      [path(id, 'locks'), (c.locks || []).filter((_, k) => k !== lockAt)]
    ]);
  }
  /* 라운드 끝: 맹독(홀수) · 기아(짝수) — 걸린 수만큼 1D6 */
  function roundEndRolls() {
    const lines = [];
    for (const c of chars().filter(x => !x.out)) {
      for (const [auto, odd, label] of [
        ['round_odd', 1, '☠ 맹독'],
        ['round_even', 0, '🍚 기아']
      ]) {
        for (let k = 0; k < henCount(c, auto); k++) {
          const roll = d6();
          lines.push(`${label} — ${c.name} 1D6 = ${roll} → ${roll % 2 === odd ? '생명력 1점 감소 (칸을 눌러 주세요)' : '무사'}`);
        }
      }
    }
    if (lines.length) A().sysLog(lines.join('\n'), 'battle');
  }
  /* 사이클 끝(GM): 회복 특기가 있는 변조마다 회복 판정 — 성공하면 그 변조가 풀린다 */
  async function cycleEnd() {
    for (const c of chars()) {
      for (const name of [...new Set(c.hencho || [])]) {
        const h = henOf(name);
        if (h.when === 'scene' || !h.cure) continue;
        const r = await judge(c.id, h.cure, { kind: 'etc', calm: true, label: `${h.icon || ''} ${name} 회복` });
        if (r && r.ok) {
          const cur = charOf(c.id);
          await A().setMany([
            [path(c.id, 'hencho'), (cur.hencho || []).filter(x => x !== name)],
            [path(c.id, 'locks'), (cur.locks || []).filter(l => l.h !== name)]
          ]);
        }
      }
    }
  }

  /* ----- 그리기 ----- */
  function panelHtml(c) {
    const E = canEdit(c.id);
    const boxes = FIELDS.map(
      f =>
        `<button type="button" class="sgb-life ${(c.life || {})[f] === false ? 'off' : ''}" ${E ? `data-life="${esc(c.id)}|${f}"` : 'disabled'}>${f}</button>`
    ).join('');
    const extra = Array.from({ length: +c.ex || 0 }, (_, i) => {
      const lost = i >= (+c.ex || 0) - (+c.exLost || 0);
      return `<button type="button" class="sgb-life ex ${lost ? 'off' : ''}" ${E ? `data-exlost="${esc(c.id)}|${i}"` : 'disabled'}>추가</button>`;
    }).join('');
    const hens = (c.hencho || [])
      .map((h, i) => {
        const d = henOf(h);
        return `<span class="sgb-hen" title="${esc(d.fx || '')}">${esc(d.icon || '')} ${esc(h)}${E ? `<button type="button" data-hdel="${esc(c.id)}|${i}" aria-label="변조 빼기">×</button>` : ''}</span>`;
      })
      .join('');
    const henAdd = E
      ? `<select data-hadd="${esc(c.id)}"><option value="">＋ 변조</option><option value="@변조표">🎲 변조표 굴리기</option><option value="@전국변조표">🎲 전국변조표 굴리기</option>${(meta().hen || []).map(h => `<option value="${esc(h.n)}">${esc(h.icon + ' ' + h.n)}</option>`).join('')}</select>`
      : '';
    const speed =
      isGm() && phase() === 'open'
        ? `<select data-pos="${esc(c.id)}" title="속도 칸 옮기기 (0 · 7 은 인법 · 오의 효과일 때)"><option value="">대기</option>${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<option ${c.pos === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`
        : c.pos != null
          ? `<span class="sgb-spd">속도 ${c.pos}</span>`
          : '';
    const items = (c.items || [])
      .map(
        (it, i) =>
          `<span class="sgb-item">${esc(it.n)} <b>${+it.c || 0}</b>${E ? `<button type="button" data-item="${esc(c.id)}|${i}|-1" aria-label="하나 쓰기">−</button><button type="button" data-item="${esc(c.id)}|${i}|1" aria-label="하나 더">＋</button>` : ''}</span>`
      )
      .join('');
    const itemAdd = E
      ? `<button type="button" class="sgb-item add" data-itemadd="${esc(c.id)}" title="닌자도구 · 프라이즈 얻기">＋ 소지품</button>`
      : '';
    const state = c.out
      ? '<span class="sgb-tag out">탈락</span>'
      : phase() === 'plot' && ready(c.id)
        ? '<span class="sgb-tag ok">플롯 냄</span>'
        : '';
    const locks = (c.locks || []).length ? `<div class="sgb-locks">봉인 · ${c.locks.map(l => esc(l.what)).join(' · ')}</div>` : '';
    const act = E && !c.out ? `<button type="button" class="btn xs pri" data-act="${esc(c.id)}">행동</button>` : '';
    const pend =
      c.pend && E ? `<button type="button" class="btn xs sgb-evade" data-evade="${esc(c.id)}">회피 판정 《${esc(c.pend.skill)}》</button>` : '';
    const now = meta().ougiNow;
    const breaker =
      now && now.id !== c.id && E && !c.out
        ? `<button type="button" class="btn xs sgb-evade" data-break="${esc(c.id)}">오의 깨기 《${esc(now.skill)}》</button>`
        : '';
    const applyNow = now && now.id === c.id && E ? `<button type="button" class="btn xs pri" data-ougigo>오의 효과 적용</button>` : '';
    const gmBtn = isGm()
      ? `<button type="button" class="btn xs ghost" data-out="${esc(c.id)}">${c.out ? '복귀' : '탈락'}</button><button type="button" class="btn xs ghost danger" data-rm="${esc(c.id)}" title="이 방에서 빼기">×</button>`
      : '';
    return `<div class="sgb-panel ${c.out ? 'out' : ''} ${mine(c.id) ? 'mine' : ''} ${c.kind !== '닌자' ? 'npc' : ''}"><div class="sgb-ph"><span class="sgb-face" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}"></span><b>${esc(c.name)}</b>${state}<span class="sgb-sp"></span>${speed}${gmBtn}</div><div class="sgb-lifes">${boxes}${extra}</div><div class="sgb-hens">${hens}${henAdd}</div>${locks}<div class="row sgb-actrow">${act}${pend}${breaker}${applyNow}</div><div class="sgb-items">${items}${itemAdd}</div></div>`;
  }
  function plotBarHtml() {
    const L = chars().filter(c => !c.out && plotter(c.id));
    if (phase() !== 'plot') return `<div class="sgb-note">플롯이 공개됐어요 — 속도가 높은 쪽부터 행동해요. 같은 칸은 동시 행동이에요.</div>`;
    if (!L.length) return `<div class="sgb-note">${chars().length ? '플롯을 정할 내 닌자가 없어요 — 「자리」에서 내 닌자에 앉아 주세요.' : ''}</div>`;
    return L.map(c => {
      const done = ready(c.id);
      return `<div class="sgb-plot"><b>${esc(c.name)}</b>${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="sgb-pb ${+MY.plots[c.id] === n ? 'sel' : ''}" data-plot="${esc(c.id)}|${n}" ${done ? 'disabled' : ''}>${n}</button>`).join('')}<button type="button" class="btn sm ${done ? 'ghost' : 'pri'}" data-plotgo="${esc(c.id)}">${done ? '다시 정하기' : '플롯 정하기'}</button><small class="muted">공개 전까지 나와 GM 만 봐요</small></div>`;
    }).join('');
  }
  function toolbarHtml() {
    const L = chars().filter(c => !c.out);
    const n = L.filter(c => ready(c.id)).length;
    const gm = isGm()
      ? `<button class="btn sm" data-load>닌자 불러오기</button>${phase() === 'plot' ? `<button class="btn sm pri" data-reveal>한꺼번에 공개</button>` : `<button class="btn sm pri" data-next>다음 라운드</button>`}<button class="btn sm ghost" data-cycle title="변조마다 회복 특기로 판정해서 성공하면 풀어요">사이클 끝 · 변조 회복</button><button class="btn sm ghost" data-end>전투 끝</button>`
      : '';
    const field = isGm()
      ? `<select data-field title="전장">${BATTLEFIELDS.map(f => `<option ${f === (meta().field || '평지') ? 'selected' : ''}>${f}</option>`).join('')}</select>`
      : `<span class="sgb-tag">전장 · ${esc(meta().field || '평지')}</span>`;
    return `<b class="sgb-round">라운드 ${round()}</b>${field}<span class="sgb-tag ${phase() === 'open' ? 'ok' : ''}">${phase() === 'open' ? '공개됨' : `플롯 ${n} / ${L.length}`}</span><span class="sgb-sp"></span>${gm}`;
  }
  /* 토큰은 지우지 않고 자리만 옮긴다 — 그래야 대기선에서 속도 칸으로 걸어가는 것이 보인다 */
  function placeTokens(area) {
    const L = chars();
    const keep = new Set(L.map(c => c.id));
    area.querySelectorAll('.sgb-tk').forEach(t => {
      if (!keep.has(t.dataset.id)) t.remove();
    });
    const stack = {};
    const waiting = L.filter(c => c.pos == null);
    L.forEach(c => {
      let tk = area.querySelector(`.sgb-tk[data-id="${CSS.escape(c.id)}"]`);
      if (!tk) {
        tk = document.createElement('div');
        tk.className = 'sgb-tk';
        tk.dataset.id = c.id;
        area.appendChild(tk);
      }
      tk.title = c.name;
      tk.textContent = c.image ? '' : c.name.slice(0, 1);
      tk.style.backgroundImage = c.image ? `url('${cssu(c.image)}')` : '';
      tk.classList.toggle('out', !!c.out);
      tk.classList.toggle('npc', c.kind !== '닌자');
      tk.classList.toggle('mine', mine(c.id));
      if (c.pos == null) {
        tk.style.left = ((waiting.indexOf(c) + 0.5) / Math.max(waiting.length, 4)) * 100 + '%';
        tk.style.top = 'calc(100% - 58px)';
      } else {
        const row = stack[c.pos] || 0;
        stack[c.pos] = row + 1;
        tk.style.left = (c.pos + 0.5) * 12.5 + '%';
        tk.style.top = 40 + row * 58 + 'px';
      }
    });
  }
  let ROOT = null;
  function draw() {
    if (!ROOT || !ROOT.isConnected) return;
    const L = chars();
    ROOT.querySelector('.sgb-bar').innerHTML = toolbarHtml();
    ROOT.querySelector('.sgb-side').innerHTML =
      L.map(panelHtml).join('') ||
      `<div class="sgb-note">${isGm() ? '「닌자 불러오기」로 세션 노트의 닌자 시트를 받아요.' : 'GM 이 닌자를 불러오면 여기에 나와요.'}</div>`;
    ROOT.querySelector('.sgb-plots').innerHTML = plotBarHtml();
    placeTokens(ROOT.querySelector('.sgb-area'));
    effects(L);
    loadSheets();
  }
  /* 12-01 망령 「이펙트나 효과음은?」: 상태가 바뀐 것을 보고 이 화면에서 울린다 — 플롯 공개(번쩍 + 쾅) · 생명력을 잃음(패널 흔들림 + 타격음) */
  const SEEN = { phase: '', life: {} };
  const lifeLeft = c => FIELDS.filter(f => (c.life || {})[f] !== false).length + (+c.ex || 0) - (+c.exLost || 0);
  function effects(L) {
    if (SEEN.phase === 'plot' && phase() === 'open') {
      const area = ROOT.querySelector('.sgb-area');
      area.classList.remove('flash');
      void area.offsetWidth;
      area.classList.add('flash');
      sound('ready');
    }
    SEEN.phase = phase();
    for (const c of L) {
      const now = lifeLeft(c);
      if (SEEN.life[c.id] != null && now < SEEN.life[c.id]) {
        const face = ROOT.querySelector(`.sgb-tk[data-id="${CSS.escape(c.id)}"]`);
        if (face) {
          face.classList.remove('hurt');
          void face.offsetWidth;
          face.classList.add('hurt');
        }
        sound('down');
      }
      SEEN.life[c.id] = now;
    }
  }
  function render(el) {
    if (!el.querySelector(':scope > .sgb')) {
      el.innerHTML = `<div class="sgb"><div class="sgb-bar"></div><div class="sgb-main"><div class="sgb-side"></div><div class="sgb-area"><div class="sgb-cols">${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<div class="sgb-col sgc${n}"><b>${n}</b></div>`).join('')}</div><div class="sgb-wait">플롯 전 대기</div></div></div><div class="sgb-plots"></div></div>`;
      ROOT = el.querySelector('.sgb');
      ROOT.addEventListener('click', onClick);
      ROOT.addEventListener('change', onChange);
    }
    draw();
    loadMine();
    if (!X())
      A()
        .ensure('sgdb')
        .then(draw, () => {});
  }

  /* ----- 누르기 ----- */
  function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const D = b.dataset;
    if (D.load != null) return openLoad();
    if (D.reveal != null) return reveal();
    if (D.next != null) return nextRound(false);
    if (D.cycle != null) return cycleEnd();
    if (D.act) return openAct(D.act);
    if (D.evade) return evade(D.evade);
    if (D.break) return breakOugi(D.break);
    if (D.ougigo != null) {
      const now = meta().ougiNow;
      return A()
        .set(['battle', 'sg', 'ougiNow'], null)
        .then(() => ougiEffect(now));
    }
    if (D.end != null) return confirm('전투를 끝낼까요? 라운드와 속도 칸이 처음으로 돌아가요.') && nextRound(true);
    if (D.plot) {
      const [id, n] = D.plot.split('|');
      MY.plots[id] = +n;
      return draw();
    }
    if (D.plotgo) return ready(D.plotgo) ? A().set(['ready', D.plotgo], null) : submitPlot(D.plotgo);
    if (D.life) {
      const [id, f] = D.life.split('|');
      const c = chars().find(x => x.id === id);
      return A().set(path(id, 'life', f), (c.life || {})[f] === false ? null : false);
    }
    if (D.exlost) {
      const [id, i] = D.exlost.split('|');
      const c = chars().find(x => x.id === id);
      const lost = +c.exLost || 0;
      return A().set(path(id, 'exLost'), +i >= (+c.ex || 0) - lost ? lost - 1 : lost + 1);
    }
    if (D.hdel) {
      const [id, index] = D.hdel.split('|');
      return removeHencho(id, +index);
    }
    if (D.item) {
      const [id, i, d] = D.item.split('|');
      const c = chars().find(x => x.id === id);
      const next = (c.items || []).map((it, k) => (k === +i ? { n: it.n, c: (+it.c || 0) + +d } : it)).filter(it => it.c > 0);
      A().set(path(id, 'items'), next);
      return A().sysLog(`${c.name} — ${c.items[+i].n} ${+d > 0 ? '+1' : '−1'}`, 'battle');
    }
    if (D.itemadd) {
      const c = chars().find(x => x.id === D.itemadd);
      const name = (prompt('얻은 소지품 · 프라이즈 이름') || '').trim();
      if (!name) return;
      A().set(path(c.id, 'items'), (c.items || []).concat({ n: name, c: 1 }));
      return A().sysLog(`${c.name} — 「${name}」 획득`, 'battle');
    }
    if (D.out) {
      const c = chars().find(x => x.id === D.out);
      A().set(path(D.out, 'out'), !c.out);
      return A().sysLog(`${c.name} — ${c.out ? '전투에 복귀' : '탈락'}`, 'battle');
    }
    if (D.rm && confirm('이 닌자를 방에서 뺄까요?')) return A().set(['battle', 'trainers', D.rm], null);
  }
  function onChange(e) {
    const t = e.target;
    const D = t.dataset;
    if (D.field != null) return A().set(['battle', 'sg', 'field'], t.value);
    if (D.pos != null) return A().set(path(D.pos, 'pos'), t.value === '' ? null : +t.value);
    if (D.hadd && t.value) return t.value[0] === '@' ? rollHencho(D.hadd, t.value.slice(1)) : addHencho(D.hadd, t.value);
  }

  return { render };
})();
