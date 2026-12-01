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
      `<h3>닌자 불러오기</h3><div class="small muted" style="margin-bottom:8px">세션 노트의 닌자 시트에서 이름 · 그림 · 생명력 · 변조를 받아요. 이미 있는 닌자는 다시 받으면 생명력 · 변조가 시트 값으로 돌아가요. 불러오면 오의를 쓴 횟수(횟수제한)도 처음으로 돌아가요.</div><div class="sgb-load">${list.map(x => `<label class="sgb-pick"><input type="checkbox" value="${esc(x.id)}" ${have.has(x.id) ? '' : 'checked'}><span class="sgb-face" style="${x.image ? `background-image:url('${cssu(x.image)}')` : ''}"></span><b>${esc(x.name)}</b><small class="muted">${x.npc ? esc(x.sheet.kind || 'NPC') : 'PC'}${have.has(x.id) ? ' · 이미 있음' : ''}</small></label>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-x>닫기</button><button class="btn pri" id="sgbLoadGo">불러오기</button></div>`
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
      ops.push([['battle', 'sg', 'used'], null]);
      if (!meta().round) ops.push([['battle', 'sg', 'round'], 1], [['battle', 'sg', 'phase'], 'plot'], [['battle', 'sg', 'field'], '평지']);
      await A().setMany(ops);
      A().closeModal();
      A().toast(`닌자 ${ids.length}명을 불러왔어요`);
      A().renderScene();
    };
  }

