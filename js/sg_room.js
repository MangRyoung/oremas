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
  }
  async function nextRound(end) {
    const ops = chars().map(c => [path(c.id, 'pos'), null]);
    ops.push([['battle', 'sg', 'phase'], 'plot'], [['battle', 'sg', 'round'], end ? 1 : round() + 1], [['ready'], {}]);
    if (end) chars().forEach(c => ops.push([path(c.id, 'out'), false]));
    await A().setMany(ops);
    A().sysLog(end ? '【전투 종료】' : `【라운드 ${round() + 1}】 플롯을 정해 주세요`, 'battle');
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
      ? `<select data-hadd="${esc(c.id)}"><option value="">＋ 변조</option>${(meta().hen || []).map(h => `<option value="${esc(h.n)}">${esc(h.icon + ' ' + h.n)}</option>`).join('')}</select>`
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
    const gmBtn = isGm()
      ? `<button type="button" class="btn xs ghost" data-out="${esc(c.id)}">${c.out ? '복귀' : '탈락'}</button><button type="button" class="btn xs ghost danger" data-rm="${esc(c.id)}" title="이 방에서 빼기">×</button>`
      : '';
    return `<div class="sgb-panel ${c.out ? 'out' : ''} ${mine(c.id) ? 'mine' : ''} ${c.kind !== '닌자' ? 'npc' : ''}"><div class="sgb-ph"><span class="sgb-face" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}"></span><b>${esc(c.name)}</b>${state}<span class="sgb-sp"></span>${speed}${gmBtn}</div><div class="sgb-lifes">${boxes}${extra}</div><div class="sgb-hens">${hens}${henAdd}</div><div class="sgb-items">${items}${itemAdd}</div></div>`;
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
      ? `<button class="btn sm" data-load>닌자 불러오기</button>${phase() === 'plot' ? `<button class="btn sm pri" data-reveal>한꺼번에 공개</button>` : `<button class="btn sm pri" data-next>다음 라운드</button>`}<button class="btn sm ghost" data-end>전투 끝</button>`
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
  }

  /* ----- 누르기 ----- */
  function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const D = b.dataset;
    if (D.load != null) return openLoad();
    if (D.reveal != null) return reveal();
    if (D.next != null) return nextRound(false);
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
      const [id, i] = D.hdel.split('|');
      const c = chars().find(x => x.id === id);
      return A().set(
        path(id, 'hencho'),
        (c.hencho || []).filter((_, k) => k !== +i)
      );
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
    if (D.hadd && t.value) {
      const c = chars().find(x => x.id === D.hadd);
      A().set(path(D.hadd, 'hencho'), (c.hencho || []).concat(t.value));
      A().sysLog(`${c.name} — 변조 「${t.value}」`, 'battle');
    }
  }

  return { render };
})();
