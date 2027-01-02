  /* ── 조각 02_load.js — 닌자 불러오기 (세션 노트 닌자 시트 → 이 방) ── */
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
     12-01 15:47 망령 「기초 소지품 세개는 왜 안보이는거야?」: 기본 닌구 셋(BASIC_TOOLS)은 0개여도 늘 보인다(withBasics) — 개수는 GM 이 불러올 때 온 시트(pcp)의 닌구 칸에서,
     못 읽으면 공개 쪽에서. 특수닌구 · 프라이즈는 가진 것(1개 이상)만. 세션 중 얻은 것은 패널의 「＋ 소지품」 */
  const BASIC_TOOLS = ['병량환', '신통환', '둔갑부'];
  const withBasics = items => {
    const list = items || [];
    return BASIC_TOOLS.map(n => list.find(it => it.n === n) || { n, c: 0 }).concat(list.filter(it => !BASIC_TOOLS.includes(it.n)));
  };
  const sheetItems = sheet =>
    withBasics(
      Object.entries(sheet.tools || {})
        .map(([n, c]) => ({ n, c: +c || 0 }))
        .concat((sheet.toolsX || []).map(t => ({ n: t.n, c: +t.c || 0 })))
        .concat((sheet.prize || []).map(p => ({ n: p.n, c: 1 })))
        .filter(x => x.n && x.c > 0)
    );
  const fromSheet = (sheet, kind, full) => ({
    kind: sheet.kind || kind,
    life: sheet.life || {},
    ex: +sheet.exLife || 0,
    exLost: +sheet.exLost || 0,
    hencho: sheet.hencho || [],
    items: sheet.kind === '종자' ? sheetItems({}) : sheetItems(full || sheet),
    master: sheet.master || null,
    size: sheet.size || null,
    pos: null,
    out: false
  });
  async function sheetList() {
    const camp = await window.OM_NOTES.linked(true);
    if (!camp) throw new Error('이어 둔 세션 노트 캠페인이 없어요 — 위 띠 「노트」에서 먼저 이어 주세요');
    const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['pc', 'pcp', 'sgn', 'sgnp']);
    const fullOf = id => ((docs.find(x => x.kind === 'pcp' && x.id === id) || {}).data || {}).sg || null;
    const seen = new Set();
    const out = [];
    for (const kind of ['pc', 'sgn', 'sgnp']) {
      for (const d of docs.filter(x => x.kind === kind)) {
        const sheet = kind === 'pc' ? (d.data || {}).sg : d.data;
        if (!sheet || seen.has(d.id)) continue;
        seen.add(d.id);
        out.push({
          id: d.id,
          name: sheet.name || (d.data || {}).name || d.id,
          image: sheet.img || '',
          stands: (d.data || {}).stands || [],
          standActive: +(d.data || {}).standActive || 0,
          npc: kind !== 'pc',
          sheet,
          full: kind === 'pc' ? fullOf(d.id) : null
        });
      }
    }
    return out;
  }
  /* 공유 DB(sgdb) 문서들에서 목록 하나의 줄을 모은다 */
  const sgdbRows = (docs, list) =>
    docs
      .filter(d => d.id.startsWith(list + '_'))
      .sort((one, two) => one.id.localeCompare(two.id))
      .flatMap(d => (d.data && d.data.rows) || []);
  /* 12-01 22:10 망령이 준 특기 · 분야 풀이: 방은 DB 를 직접 읽지 않으므로 불러올 때 방에 적어 둔다(battle.sg.gloss) — 판정 특기표의 풍선(01_base glossOf) */
  const glossTable = docs =>
    sgdbRows(docs, 'gloss')
      .filter(g => g.type !== '신념')
      .map(g => ({ n: g.n, type: g.type, fx: g.fx || '' }));
  function henchoTable(docs) {
    return sgdbRows(docs, 'hencho').map(h => ({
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
  /* 시트 하나 → 방의 닌자 칸 (있던 칸의 다른 값은 그대로 두고 시트 값으로 덮는다). prev = 숨긴 칸(10_hide)에 있던 닌자 칸 */
  function ninjaOf(x, prev) {
    const old = prev || (battle().trainers || {})[x.id] || {};
    return Object.assign({}, old, {
      name: x.name,
      image: x.image,
      stands: x.stands,
      standActive: x.standActive,
      side: x.npc ? 'right' : 'left',
      sg: fromSheet(x.sheet, x.npc ? 'NPC' : '닌자', x.full)
    });
  }
  /* 12-13 망령 「시노비 시험에 PL 들이 링크로 접속하면 자리 앉을 수 있게」: 자리 고르기 창(app.js)이 아직 방에 없는 세션 노트 닌자(PC 시트)도 띄우고,
    거기 앉으면 그 시트로 닌자 칸을 만든다. seatNinjas = 방에 없는 PC 닌자 목록 · ninjaEntry = 그 닌자 칸 값(앉은 자리 비밀값으로 app.js 가 쓴다) */
  async function seatNinjas() {
    const have = battle().trainers || {};
    return (await sheetList()).filter(x => !x.npc && !have[x.id]).map(x => ({ id: x.id, name: x.name, image: x.image }));
  }
  /* 12-13 (웹툴 피드백) 「스탠딩 추가 자체는 생겼는데 … 시노비 웹툴에선 스탠딩 선택이 없어서」: 세션 노트 닌자 시트에서 올린 스탠딩 · 그림만 방의 닌자에 다시 받는다
    (생명력 · 상태 같은 방 상태는 그대로). 표정 창의 「노트에서 다시 받기」 · 시트 탭을 열 때(syncStands) 부른다. 받은 장 수를 돌려준다 */
  function standsOps(x) {
    const t = (battle().trainers || {})[x.id] || {};
    return [
      [['battle', 'trainers', x.id, 'stands'], x.stands || []],
      [['battle', 'trainers', x.id, 'standActive'], window.OM_STANDS.follow(t.stands, +t.standActive || 0, x.stands)],
      [['battle', 'trainers', x.id, 'image'], x.image || t.image || '']
    ];
  }
  async function pullStands(id) {
    const x = (await sheetList()).find(y => y.id === id);
    if (!x || !(battle().trainers || {})[id]) return -1;
    await A().setMany(standsOps(x));
    return (x.stands || []).length;
  }
  /* 내가 다루는 닌자(GM 은 모두)의 스탠딩이 노트와 다르면 조용히 맞춘다 */
  async function syncStands() {
    const have = battle().trainers || {};
    const list = (await sheetList()).filter(
      x => have[x.id] && canEdit(x.id) && window.OM_STANDS.signature(x.stands) !== window.OM_STANDS.signature(have[x.id].stands)
    );
    if (list.length) await A().setMany(list.flatMap(standsOps));
    return list.length;
  }
  async function ninjaEntry(id) {
    const x = (await sheetList()).find(y => y.id === id && !y.npc);
    return x ? ninjaOf(x) : null;
  }
  /* 01-03 망령 「PC들 묶어서 시나리오별로」: 노트 도안의 묶음(cast — 규칙은 노트 js/sg_db.js castOf)으로 불러올 닌자를 거른다.
     처음에는 이 방에서 쓰는 도안(battle.sg.plan)의 닌자만. 도안을 못 읽으면(GM 비밀구가 없음 · 아직 없음) 전처럼 모두 보인다 */
  async function loadGroups(list) {
    const all = await loadPlans().catch(() => []);
    const plans = all.map(d => Object.assign({}, d.data, { id: d.id }));
    const idsOf = npc => list.filter(x => x.npc === npc).map(x => x.id);
    return plans.map((plan, i) => ({
      id: plan.id,
      name: plan.title || `제목 없는 시나리오 ${i + 1}`,
      ids: X()
        .castOf(plans, plan, 'sgpc', idsOf(false))
        .concat(X().castOf(plans, plan, 'sgnpc', idsOf(true)))
    }));
  }
  function loadGroupHtml(groups) {
    if (!groups.length) return '';
    const options = groups
      .map(g => `<option value="${esc(g.id)}" ${g.id === meta().plan ? 'selected' : ''}>${esc(g.name)} (${g.ids.length}명)</option>`)
      .join('');
    return `<label class="sgb-actline"><span class="small">시나리오</span><select data-loadgroup><option value="">모두 보기</option>${options}</select></label>`;
  }
  /* 안 보이는 줄은 체크도 풀어, 보이는 것만 불러오게 한다 */
  function showGroup(m, groups, have) {
    const group = groups.find(g => g.id === m.querySelector('[data-loadgroup]').value);
    for (const row of m.querySelectorAll('.sgb-load .sgb-pick')) {
      const box = row.querySelector('input');
      const shown = !group || group.ids.includes(box.value);
      row.style.display = shown ? '' : 'none';
      box.checked = shown && !have.has(box.value);
    }
  }
  async function openLoad() {
    let list;
    try {
      list = await sheetList();
    } catch (e) {
      return A().toast(e.message);
    }
    if (!list.length) return A().toast('세션 노트에 닌자 시트가 없어요');
    const groups = await loadGroups(list);
    const hid = await hiddenNinjas().catch(() => ({}));
    const have = new Set(
      chars()
        .map(c => c.id)
        .concat(Object.keys(hid))
    );
    const haveTag = id => (hid[id] ? ' · 숨겨 둠' : have.has(id) ? ' · 이미 있음' : '');
    const m = A().openModal(
      `<h3>닌자 불러오기</h3><div class="small muted" style="margin-bottom:8px">세션 노트의 닌자 시트에서 이름 · 그림 · 생명력 · 상태이상을 받아요. 이미 있는 닌자는 다시 받으면 생명력 · 상태이상이 시트 값으로 돌아가요. 불러오면 오의를 쓴 횟수(횟수 제한)도 처음으로 돌아가요.</div>${loadGroupHtml(groups)}<div class="sgb-load">${list.map(x => `<label class="sgb-pick"><input type="checkbox" value="${esc(x.id)}" ${have.has(x.id) ? '' : 'checked'}><span class="sgb-face" style="${x.image ? `background-image:url('${cssu(x.image)}')` : ''}"></span><b>${esc(x.name)}</b><small class="muted">${x.npc ? esc(x.sheet.kind || 'NPC') : 'PC'}${haveTag(x.id)}</small></label>`).join('')}</div><label class="small" style="display:block;margin-top:8px"><input type="checkbox" id="sgbLoadHide" checked> 방에 없는 NPC 는 PL 에게 숨긴 채로 불러오기</label><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-x>닫기</button><button class="btn pri" id="sgbLoadGo">불러오기</button></div>`
    );
    m.querySelector('[data-x]').onclick = () => A().closeModal();
    if (groups.length) {
      m.querySelector('[data-loadgroup]').onchange = () => showGroup(m, groups, have);
      showGroup(m, groups, have);
    }
    m.querySelector('#sgbLoadGo').onclick = async () => {
      const ids = [...m.querySelectorAll('.sgb-load input:checked')].map(i => i.value);
      const picked = list.filter(y => ids.includes(y.id));
      let hidden;
      try {
        hidden = await loadHidden(picked, m.querySelector('#sgbLoadHide').checked);
      } catch (e) {
        return A().toast('숨긴 칸에 쓰지 못해서 불러오기를 멈췄어요: ' + e.message);
      }
      const ops = [];
      for (const x of picked.filter(y => !hidden.has(y.id))) ops.push([['battle', 'trainers', x.id], ninjaOf(x)]);
      /* 12-01 20:51 용어를 새 번역으로 바꾸며: 방에 남은 옛 표(표 이름 「변조표」)가 굴림과 안 맞게 되므로, 불러올 때마다 DB 의 상태이상 표를 다시 받는다 */
      try {
        const docs = await S().makerDocs('sgdb');
        ops.push([['battle', 'sg', 'hen'], henchoTable(docs)], [['battle', 'sg', 'gloss'], glossTable(docs)]);
      } catch (e) {}
      ops.push([['battle', 'sg', 'used'], null]);
      if (!meta().round) ops.push([['battle', 'sg', 'round'], 1], [['battle', 'sg', 'phase'], 'plot'], [['battle', 'sg', 'field'], '평지']);
      await A().setMany(ops);
      A().closeModal();
      A().toast(`닌자 ${ids.length}명을 불러왔어요${hidden.size ? ` (그중 ${hidden.size}명은 PL 에게 숨겨 둠)` : ''}`);
      leadWarning();
      A().renderScene();
    };
  }

