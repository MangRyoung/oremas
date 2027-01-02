/* ---------- 시트 탭: 방 로스터(트레이너·포켓몬) 관리 ----------
   state.roster = { trainers:{tid:{…}}, mons:{mid:{…}} }  — 제작기에서 가져온 뒤 여기서 레벨·개체값·노력치·소지품·기술·특성을 다듬고, 배틀은 여기서 불러온다.
   편집 권한: GM, 또는 그 트레이너 자리에 앉은 플레이어. */
'use strict';
/* 12-01 20:18 망령 「PNG로 저장할 땐 현재 테마를 안 따라가고 망각으로 고정되는 것 같은데 · 기존 포켓몬 쪽도」: 밝은 테마(화이트 · 시노비)는 화면 전체를 뒤집어 보여 주는 것
   (html[data-lt] 의 filter)인데 html2canvas 가 filter 를 못 읽어 뒤집기 전(어두운) 빛깔로 찍혔다 — 찍은 그림(shot)을 같은 식(invert 1 → hue-rotate 180°)으로 뒤집고,
   화면에서 되뒤집어 보이던 그림 칸(초상 등 — 계산된 filter 에 invert 가 있는 것)은 찍힌 그대로 다시 덮는다. 세션 노트 cardshot.js 의 flipLight 와 같은 식.
   el = 찍은 요소, scale = html2canvas 에 준 배율. 어두운 테마면 shot 을 그대로 돌려준다 */
window.OM_PNGLIGHT = (shot, el, scale) => {
  if (!document.documentElement.hasAttribute('data-lt')) return shot;
  const base = el.getBoundingClientRect();
  const boxes = [...el.querySelectorAll('*')]
    .filter(node => /invert/.test(getComputedStyle(node).filter))
    .map(node => node.getBoundingClientRect())
    .map(box => [(box.left - base.left + el.scrollLeft) * scale, (box.top - base.top + el.scrollTop) * scale, box.width * scale, box.height * scale]);
  const out = document.createElement('canvas');
  out.width = shot.width;
  out.height = shot.height;
  const ctx = out.getContext('2d');
  ctx.drawImage(shot, 0, 0);
  const image = ctx.getImageData(0, 0, out.width, out.height);
  const px = image.data;
  for (let k = 0; k < px.length; k += 4) {
    const r = 255 - px[k];
    const g = 255 - px[k + 1];
    const b = 255 - px[k + 2];
    px[k] = -0.574 * r + 1.43 * g + 0.144 * b;
    px[k + 1] = 0.426 * r + 0.43 * g + 0.144 * b;
    px[k + 2] = 0.426 * r + 1.43 * g - 0.856 * b;
  }
  ctx.putImageData(image, 0, 0);
  boxes.forEach(([x, y, w, h]) => w > 0 && h > 0 && ctx.drawImage(shot, x, y, w, h, x, y, w, h));
  return out;
};
window.OM_SHEET_UI = (() => {
  const A = () => window.OM_APP,
    S = () => window.OM_STATS,
    I = () => window.OM_IMPORT,
    DB = () => window.OM_DB || {},
    DBS = () => window.OM_STORE;
  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const $ = (s, r) => (r || document).querySelector(s);
  const STATS_KO = ['HP', '공격', '방어', '특공', '특방', '스피드'];
  const TYPES18 = [
    'Normal',
    'Fire',
    'Water',
    'Electric',
    'Grass',
    'Ice',
    'Fighting',
    'Poison',
    'Ground',
    'Flying',
    'Psychic',
    'Bug',
    'Rock',
    'Ghost',
    'Dragon',
    'Dark',
    'Steel',
    'Fairy'
  ];
  const UI = { tid: '', mid: '', tab: 'poke', edit: false };
  const rnd = n => {
    const a = new Uint8Array(n || 6);
    crypto.getRandomValues(a);
    return Array.from(a, b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  };

  function ctx() {
    const ST = A().ST;
    const r = ST.state.roster || { trainers: {}, mons: {} };
    return { ST, r, gm: ST.role === 'gm', seat: ST.seat };
  }
  /* 바뀐 칸만 쓴다 (점검 3-18) — src = 사본을 뜬 원본, n = 고친 사본. 시트를 통째로 쓰면 그 사이 남이 고친 칸이 지워진다 */
  const putMon = (id, src, n) => A().setDiff(['roster', 'mons', id], src, n, 1);
  const putTr = (id, src, n) => A().setDiff(['roster', 'trainers', id], src, n, 1);
  /* 편집을 안 켜도 고칠 수 있는 칸: 누르면 편집으로 들어가 그 칸에 커서를 둔다. 칸을 벗어나면 편집도 끝난다 */
  let QE = false;
  const qe = (k, h, blk) =>
    QE
      ? `<${blk ? 'div' : 'span'} class="qe" data-qe="${k}" title="눌러서 바로 고치기">${h || '<span class="dim">—</span>'}</${blk ? 'div' : 'span'}>`
      : h;
  function canEdit(c, tid) {
    return c.gm || (!!tid && tid === c.seat);
  }
  /* 볼 수 있는 시트: GM 은 전부, 좌석은 내 것 + 휴대폰 연락처의 파티원(같은 방 코드 · 공유 켠 사람) */
  function canSee(c, tid) {
    if (c.gm) return true;
    if (!c.seat) return false;
    if (tid === c.seat) return true;
    if (((c.r.trainers || {})[tid] || {}).priv) return false; /* 10-22 망령: 비공개 시트는 주인 · GM 만 */
    const ph = id => ((c.ST.state.pub || {})[id] || {}).phone || {};
    const my = String(ph(c.seat).room || '').trim();
    if (!my) return false;
    const o = ph(tid);
    return String(o.room || '').trim() === my && o.share !== false;
  }
  const typeChip = en => A().typeChip(en);

  /* ---------- 시트 폴더 (10-24 망령): 트레이너 탭이 많아지면 폴더로 묶는다. GM 이 정한 sfold → 없으면 제작기에서 가져올 때의 폴더 이름(folderName) ---------- */
  /* 11-04: 폴더를 안 정한 던전 야생 시트는 그 던전 폴더 「야생 · 던전 이름」으로 (09:03 망령 「야생 같은 지역에 있는 놈들은 같은 폴더로」) */
  let WDM = null,
    WDK = '';
  const wildDg = tid => {
    const L = ((ctx().ST || {}).state || {}).dg;
    const lst = (L && L.list) || {};
    const k = Object.keys(lst).join(',');
    if (!WDM || WDK !== k) {
      WDM = {};
      WDK = k;
      for (const d of Object.values(lst)) for (const r of Object.values((d && d.r) || {})) if (r && r.e) WDM[r.e] = d.n || '던전';
    }
    return WDM[tid] || '';
  };
  const foldOf = t => {
    const v = String(t && t.sfold != null ? t.sfold : (t && t.folderName) || '').trim();
    if (v) return v;
    if (!(t && t.wild)) return '';
    const LL = (((ctx().ST || {}).state || {}).dg || {}).list || {};
    const dn = (t.wdg && LL[t.wdg] && (LL[t.wdg].n || '던전')) || wildDg(t.id);
    return (dn ? '야생 · ' + dn : '야생') + (wildBoss(t.id) ? ' · 보스' : '');
  };
  /* 12-02 망령 「야생측도 분류별로 제대로 나뉘어 있는 것도 아니고」 → 「던전별 + 보스 따로」: 와일드 보스 포켓몬을 가진 야생은 「야생 · 던전 · 보스」 폴더 */
  /* 12-02 망령 「야생 지하수로 사건(3) 이 2개 중복 되어 있는 것 같고」: 같은 무리가 던전의 다른 방에도 나와 이름이 겹친다 — 탭에 그 방 이름을 붙여 가른다 */
  function tabName(c, id) {
    const trs = c.r.trainers || {};
    const t = trs[id];
    if (!t) return '';
    if (!t.wild || !Object.values(trs).some(x => x && x.id !== id && x.wild && x.name === t.name)) return t.name;
    const L = (((c.ST || {}).state || {}).dg || {}).list || {};
    for (const d of Object.values(L)) for (const r of Object.values((d && d.r) || {})) if (r && r.e === id) return `${t.name} · ${r.n || '방'}`;
    return t.name;
  }
  function wildBoss(tid) {
    const mons = (((ctx().ST || {}).state || {}).roster || {}).mons || {};
    return Object.values(mons).some(m => m && m.tid === tid && m.boss);
  }
  /* 11-04 망령 「여기서도 폴더별로 접기 기능 · 야생 쪽은 접어두렴」: 「전체」 보기에서 폴더 머리를 누르면 접고 편다 — 이 브라우저에 방마다 저장 · 처음엔 「야생」만 접힘 */
  const CK = () => 'om_sfcl_' + ((ctx().ST || {}).room || '');
  function closedF() {
    if (!UI.fcl) {
      let o = null;
      try {
        o = JSON.parse(localStorage.getItem(CK()) || 'null');
      } catch (e) {}
      UI.fcl = o && typeof o === 'object' ? o : {};
    }
    return UI.fcl;
  }
  const isCl = f => {
    const o = closedF();
    return o[f] != null ? !!o[f] : /^야생/.test(f);
  }; /* 정하지 않은 「야생 …」 폴더는 접힌 채로 */
  function togF(f) {
    const o = closedF();
    o[f] = isCl(f) ? 0 : 1;
    try {
      localStorage.setItem(CK(), JSON.stringify(o));
    } catch (e) {}
  }
  const FK = () => 'om_sfold_' + ((ctx().ST || {}).room || '');
  function curFold() {
    if (UI.fold == null) {
      try {
        UI.fold = localStorage.getItem(FK()) || '*';
      } catch (e) {
        UI.fold = '*';
      }
    }
    return UI.fold;
  }
  function setFold(v) {
    UI.fold = v;
    try {
      localStorage.setItem(FK(), v);
    } catch (e) {}
  }
  /* 12-01 망령 「이거 GM인 나는 PC / 객원 / NPC 분류로 큰 대분류도 필요해」: 폴더 줄 위에 대분류 줄 (GM 화면만).
    12-02 망령 「NPC는 하나도 안담겼고 객원들은 다 PC로 가있고」 → 「세션 노트 분류」: 폴더가 아니라 트레이너마다 정한다.
    차례: GM 이 끌어다 정한 것(roster.stk = {트레이너id: 'pc'|'guest'|'pvp'|'npc'}) → 야생 = NPC → 세션 노트 시트 분류(이름으로 짝) → 관계도 노드 종류 → 시트 종류 NPC → 자리 주인 = PC → 미정 */
  const SHEET_CLS = [
    ['pc', 'PC'],
    ['guest', '객원'],
    ['pvp', 'PVP'],
    ['npc', 'NPC']
  ];
  const isCls = k => SHEET_CLS.some(([x]) => x === k);
  const CLSK = () => 'om_sfcls_' + ((ctx().ST || {}).room || '');
  function curCls() {
    if (UI.cls == null) {
      try {
        UI.cls = localStorage.getItem(CLSK()) || '*';
      } catch (e) {
        UI.cls = '*';
      }
    }
    return UI.cls;
  }
  function setCls(v) {
    UI.cls = v;
    try {
      localStorage.setItem(CLSK(), v);
    } catch (e) {}
  }
  /* 세션 노트 시트 분류 (이름 → pc · guest · npc) — 방마다 한 번 읽고 10분 뒤에 다시 읽는다 */
  function ntClsMap(c) {
    const room = (c.ST || {}).room || '';
    const have = UI.ntCls && UI.ntCls.room === room ? UI.ntCls : null;
    const old = !have || Date.now() - have.at > 600000;
    if (old && c.gm && UI.ntClsBusy !== room && window.OM_NOTES && OM_NOTES.sheetCls) {
      UI.ntClsBusy = room;
      OM_NOTES.sheetCls()
        .then(map => {
          UI.ntCls = { room, map: map || {}, at: Date.now() };
          A().renderScene();
        })
        .catch(() => (UI.ntCls = { room, map: {}, at: Date.now() }))
        .finally(() => (UI.ntClsBusy = ''));
    }
    return have ? have.map : null;
  }
  /* 12-02 망령 「NPC는 세션 노트에 NPC로 제작한 파티들은 왜 아무것도 없어?」: 노트 NPC 시트(= 같은 id 의 제작기 트레이너) 중 포켓몬이 있고 아직 방에 없는 것 */
  function ntNpcMissing(c) {
    const nt = ntClsMap(c);
    if (!nt || !UI.mkHave) return [];
    const inRoom = new Set(
      Object.values(c.r.trainers || {})
        .flatMap(t => [t.id, t.mkId])
        .filter(Boolean)
    );
    return (nt.npc || []).filter(x => !inRoom.has(x.id) && UI.mkHave[x.id]);
  }
  /* 제작기에서 포켓몬이 있는 트레이너 id (한 번 읽어 둔다) */
  function mkHaveLoad() {
    if (UI.mkHave || UI.mkHaveBusy) return;
    UI.mkHaveBusy = true;
    A()
      .loadMaker()
      .then(mk => {
        UI.mkHave = {};
        for (const p of mk.pokemon || []) if (p.data && p.data.tid) UI.mkHave[p.data.tid] = true;
        A().renderScene();
      })
      .catch(() => (UI.mkHave = {}))
      .finally(() => (UI.mkHaveBusy = false));
  }
  async function importNtNpcs(c) {
    const list = ntNpcMissing(c);
    if (!list.length) return;
    if (!confirm(`세션 노트 NPC ${list.length}명을 제작기 시트로 이 방에 가져올까?\n\n${list.map(x => x.name).join(', ')}`)) return;
    const mk = await A().loadMaker(true);
    let n = 0;
    for (const x of list) {
      const tdoc = mk.trainers.find(t => t.id === x.id);
      if (!tdoc) continue;
      await importTrainer(tdoc, mk.pokemon, false, '');
      n++;
    }
    A().toast(`노트 NPC ${n}명을 가져왔다`);
    A().renderScene();
  }
  function trCls(c, id) {
    const t = (c.r.trainers || {})[id];
    if (!t) return '';
    const saved = (c.r || {}).stk || {};
    if (isCls(saved[id])) return saved[id];
    if (t.wild) return 'npc';
    const nm = String(t.name || '').trim();
    const nt = ntClsMap(c);
    const byId = (nt && nt.byId) || {};
    const byName = (nt && nt.byName) || {};
    if (isCls(byId[t.mkId || t.id])) return byId[t.mkId || t.id];
    if (isCls(byName[nm])) return byName[nm];
    const st = (c.ST || {}).state || {};
    const node = Object.values((st.graph || {}).nodes || {}).find(n => n && n.name === nm && isCls(n.kind));
    if (node) return node.kind;
    if (t.kind === 'npc') return 'npc';
    return (st.seats || {})[id] ? 'pc' : '';
  }
  async function setTrCls(c, ids, cls) {
    const next = Object.assign({}, (c.r || {}).stk || {});
    for (const id of ids) {
      if (cls) next[id] = cls;
      else delete next[id];
    }
    await A().set(['roster', 'stk'], next);
  }
  function clsRowHTML(c, idsAll, picked) {
    const count = k => idsAll.filter(id => trCls(c, id) === k).length;
    const tip = v =>
      v === '*'
        ? '대분류 가리지 않기'
        : v
          ? '시트 탭(한 명) · 폴더 칩(폴더 전체)을 여기에 끌어다 놓으면 이 대분류로'
          : '여기에 끌어다 놓으면 직접 정한 것을 지우고 자동(세션 노트 분류)으로';
    const chip = (v, lab, n) =>
      `<button type="button" class="tfold tcl ${picked === v ? 'on' : ''}" data-tcls="${v}" title="${tip(v)}">${esc(lab)} <span class="n">${n}</span></button>`;
    const none = count('');
    mkHaveLoad();
    const miss = ntNpcMissing(c).length;
    const btn = miss
      ? `<button type="button" class="btn xs" data-ntnpc title="세션 노트 NPC 시트 중 제작기에 파티가 있고 아직 이 방에 없는 트레이너">📓 노트 NPC 가져오기 (${miss})</button>`
      : '';
    return `<div class="tfolds tclsrow">${chip('*', '모두', idsAll.length)}${SHEET_CLS.map(([k, lab]) => chip(k, lab, count(k))).join('')}${chip('', '미정', none)}${btn}</div>`;
  }
  function clsBind(el, c) {
    const trs = c.r.trainers || {};
    const nb = el.querySelector('[data-ntnpc]');
    if (nb) nb.onclick = () => importNtNpcs(c);
    el.querySelectorAll('[data-tcls]').forEach(b => {
      b.onclick = () => {
        setCls(b.dataset.tcls);
        setFold('*');
        UI.mid = '';
        A().renderScene();
      };
      if (b.dataset.tcls === '*') return;
      b.ondragover = e => {
        const ty = [...e.dataTransfer.types];
        if (!ty.includes('text/om-fold') && !ty.includes('text/om-tid')) return;
        e.preventDefault();
        b.classList.add('drop');
      };
      b.ondragleave = () => b.classList.remove('drop');
      b.ondrop = async e => {
        e.preventDefault();
        b.classList.remove('drop');
        const fold = e.dataTransfer.getData('text/om-fold');
        const tid = e.dataTransfer.getData('text/om-tid');
        const ids = fold ? Object.keys(trs).filter(id => foldOf(trs[id]) === fold) : trs[tid] ? [tid] : [];
        if (!ids.length) return;
        await setTrCls(c, ids, b.dataset.tcls);
        const lab = (SHEET_CLS.find(x => x[0] === b.dataset.tcls) || ['', '자동'])[1];
        A().toast(`${fold || trs[tid].name} → ${lab}`);
        A().renderScene();
      };
    });
  }
  function openFolders() {
    const c = ctx();
    if (!c.gm) return;
    const trs = c.r.trainers || {};
    const ids = Object.keys(trs).sort((a, b) => foldOf(trs[a]).localeCompare(foldOf(trs[b])) || (trs[a].ord || 0) - (trs[b].ord || 0));
    const fl = [...new Set(ids.map(id => foldOf(trs[id])).concat(ids.map(id => String(trs[id].folderName || '').trim())))].filter(Boolean).sort();
    const md = A().openModal(`<div class="mhead"><h2>시트 폴더 정리</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <p class="small dim" style="margin:0 0 8px">폴더 이름을 적으면 탭 위 폴더 줄에 묶인다. 새 이름을 적으면 새 폴더 · 비우면 미분류. 탭을 폴더 칩으로 끌어다 놓아도 옮겨진다. 처음 값은 제작기 폴더 이름이다.</p>
   <div class="row" style="gap:6px;margin-bottom:8px"><input type="text" id="sfAll" list="sfL" placeholder="고른 트레이너를 한 번에 이 폴더로" style="flex:1"><button class="btn sm" id="sfAllGo">고른 것에 적용</button></div>
   <datalist id="sfL">${fl.map(f => `<option value="${esc(f)}">`).join('')}</datalist>
   <ul class="pick sfl">${ids.map(id => `<li><label class="row" style="gap:6px;flex:1;min-width:0"><input type="checkbox" data-sfc="${id}"><b style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(trs[id].name || '(이름 없음)')}</b></label>${trs[id].folderName ? `<span class="small dim" title="제작기 폴더">제작기: ${esc(trs[id].folderName)}</span>` : ''}<input type="text" data-sf="${id}" list="sfL" value="${esc(foldOf(trs[id]))}" placeholder="미분류" style="width:180px"></li>`).join('')}</ul>
   <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn" data-x>취소</button><button class="btn pri" id="sfSave">저장</button></div>`);
    md.querySelector('#sfAllGo').onclick = () => {
      const v = md.querySelector('#sfAll').value;
      md.querySelectorAll('[data-sfc]:checked').forEach(cb => {
        md.querySelector(`[data-sf="${cb.dataset.sfc}"]`).value = v;
      });
    };
    md.querySelector('#sfSave').onclick = async () => {
      const ops = [];
      md.querySelectorAll('[data-sf]').forEach(inp => {
        const id = inp.dataset.sf,
          v = inp.value.trim();
        if (v !== foldOf(trs[id])) ops.push([['roster', 'trainers', id, 'sfold'], v]);
      });
      if (ops.length) await A().setMany(ops);
      A().closeModal();
      A().toast(ops.length ? `폴더 ${ops.length}곳을 바꿨다` : '바뀐 것이 없다');
      A().renderScene();
    };
  }

  /* ---------- 렌더 ---------- */
  function render(el) {
    /* 글을 치는 중이면 다시 그리지 않는다 — 남의 변경이 올 때마다 입력칸이 새로 생겨 포커스·조합 중 한글이 날아갔다 (점검 3-8). 칸을 벗어나면 그때 다시 그린다 */
    const ae = document.activeElement;
    if (
      el &&
      ae &&
      el.contains(ae) &&
      ae.id !== 'addmove' &&
      (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && !/^(checkbox|radio|button|file|range|color)$/i.test(ae.type))) &&
      el.querySelector('.sheet, [data-te], [data-me], [data-mg]')
    ) {
      if (!ae._omb) {
        ae._omb = 1;
        ae.addEventListener('blur', () => setTimeout(() => A().renderScene(), 0), { once: true });
      }
      return;
    }
    const c = ctx();
    const trs = c.r.trainers || {};
    const idsAll = Object.keys(trs)
      .filter(id => canSee(c, id))
      .sort((a, b) => (trs[a].ord || 0) - (trs[b].ord || 0) || String(trs[a].name || '').localeCompare(String(trs[b].name || '')));
    const clsOn = c.gm && idsAll.length > 0;
    let clsPick = clsOn ? curCls() : '*';
    if (clsPick !== '*' && !idsAll.some(id => trCls(c, id) === clsPick)) clsPick = '*';
    const ids = clsPick === '*' ? idsAll : idsAll.filter(id => trCls(c, id) === clsPick);
    const FO = Array.isArray((c.r || {}).sfo) ? c.r.sfo : [];
    const foi = f => {
      const i = FO.indexOf(f);
      return i < 0 ? 1e4 + (/^야생/.test(f) ? 5e3 : 0) : i;
    }; /* 11-04 망령 「폴더끼리 드래그로 좌우 옮길 수 있게」: roster.sfo = 폴더 순서 (GM) · 없는 폴더는 이름순, 야생은 뒤로 */
    /* 같은 던전의 야생은 보스 폴더를 앞에 */
    const wkey = f => (!/^야생/.test(f) ? f : f.endsWith(' · 보스') ? f.slice(0, -5) + ' 0' : f + ' 1');
    const folds = [...new Set(ids.map(id => foldOf(trs[id])))].filter(Boolean).sort((a, b) => foi(a) - foi(b) || wkey(a).localeCompare(wkey(b)));
    const nUn = ids.filter(id => !foldOf(trs[id])).length;
    let F = folds.length ? curFold() : '*';
    if (F !== '*' && (F === '' ? !nUn : !folds.includes(F))) F = '*';
    const fo = id => {
      const f = foldOf(trs[id]);
      return f ? folds.indexOf(f) : folds.length;
    };
    /* 12-02 망령 「야생측도 분류별로 제대로 나뉘어」: 「야생 · 던전」 · 「야생 · 던전 · 보스」 폴더를 칩 하나로 묶지 않고 따로 보인다 (11-04 의 「야생」 한 칩은 걷음) */
    const shown = F === '*' ? ids.slice().sort((a, b) => fo(a) - fo(b)) : ids.filter(id => foldOf(trs[id]) === F);
    const gk = f => f || '미분류';
    const CLs = F === '*' && folds.length;
    const CL = new Proxy({}, { get: (o, f) => (CLs && f !== '미분류' ? isCl(f) : CLs && isCl('미분류')) });
    const vis = shown.filter(id => !CL[gk(foldOf(trs[id]))]);
    if (!ids.includes(UI.tid) || (shown.length && !shown.includes(UI.tid)))
      UI.tid = vis.includes(c.seat) ? c.seat : vis[0] || shown[0] || ids[0] || '';
    const t = trs[UI.tid];
    const fchip = (v, lab, n) =>
      `<button type="button" class="tfold ${F === v ? 'on' : ''}" data-tfold="${esc(v)}" ${c.gm && v !== '*' && v !== '' ? 'draggable="true" title="끌어서 폴더 순서 바꾸기 · 시트 탭을 여기 놓으면 이 폴더로"' : ''}>${v === '*' || v === '' ? '' : '<i class="fic" aria-hidden="true"></i>'}${esc(lab)} <span class="n">${n}</span></button>`;
    /* 11-08 망령 「모두 동기화 버튼 만들어」: 지금 고른 폴더 칩(전체면 전부)에 있는 제작기 트레이너 — 「+ 새 트레이너」 시트는 뺀다 · 12-01 야생은 제작기에서 온 것(mkId)만 넣는다 */
    const syncIds = shown.filter(id => {
      const x = trs[id];
      return x && x.src !== 'new' && (x.wild ? !!x.mkId : x.src === 'maker' || !!x.mkId);
    });
    UI.syncIds = syncIds;
    let lastF = null;
    /* 01-02 망령 「시트 탭의 폴더 · 사람 이름 단추가 아홉 줄이나 쌓인다」: 넓은 화면에서는 왼쪽 목록(.shlist) 한 줄로 세우고 시트는 오른쪽(.shmain). 좁은 화면은 전처럼 위에서 옆으로 넘긴다 (css/layout.css) */
    el.innerHTML = `<div class="sheet"><aside class="shlist${F === '*' ? '' : ' picked'}">
   ${clsOn ? clsRowHTML(c, idsAll, clsPick) : ''}
   ${
     folds.length
       ? `<div class="tfolds foldchips">${fchip('*', '전체', ids.length)}${folds
           .map(f => fchip(f, f, ids.filter(id => foldOf(trs[id]) === f).length))
           .join('')}${nUn ? fchip('', '미분류', nUn) : ''}</div>`
       : ''
   }
   <div class="ttabs">${shown
     .map(id => {
       const f = gk(foldOf(trs[id]));
       const fk = f;
       const cl = !!CL[fk];
       const sep =
         F === '*' && folds.length && f !== lastF
           ? `<button type="button" class="tfsep${cl ? ' cl' : ''}" data-tfcl="${esc(fk)}"${c.gm && fk !== '미분류' ? ' draggable="true"' : ''} title="${cl ? '펼치기' : '접기'}">${cl ? '▸' : '▾'} ${esc(fk)}${cl ? ` <span class="n">${shown.filter(x => gk(foldOf(trs[x])) === fk).length}</span>` : ''}</button>`
           : '';
       lastF = f;
       if (cl && id !== UI.tid) return sep;
       return (
         sep +
         `<button class="ttab ${id === UI.tid ? 'on' : ''}" data-tid="${id}" ${c.gm ? 'draggable="true"' : ''}>${tabFace(trs[id])}${trs[id].priv ? '<span class="tlock" title="비공개 — 주인과 GM 만 본다">🔒</span>' : ''}${esc(tabName(c, id))}${id === c.seat ? ' <span class="tag me">ME</span>' : ''}</button>`
       );
     })
     .join('')}
    <span class="sp"></span><span class="shtools">${c.gm ? `<button class="btn sm" data-act="import">제작기에서 가져오기</button>${syncIds.length ? `<button class="btn sm ghost" data-act="syncall" title="${F === '*' ? '이 방의' : '이 폴더의'} 제작기 트레이너 ${syncIds.length}명을 한꺼번에 다시 읽는다 (야생 · 방에서 만든 시트는 빼고) — 바뀌는 것을 한 창에 보여 주고 「적용」을 눌러야 쓴다">${syncLabel(syncIds, trs)}</button>` : ''}<button class="btn sm ghost" data-act="newtr">+ 새 트레이너</button><button class="btn sm ghost" data-act="sfolders" title="트레이너 탭을 폴더로 묶는다">폴더 정리</button><button class="btn sm ghost" data-act="restmgr" title="쓰지 않는 트레이너를 방 상태에서 빼 맡겨 둔다 — 입장 · 새로고침이 가벼워진다">휴면 보관함</button>` : c.seat ? `<button class="btn sm ${trs[c.seat] ? 'ghost' : 'pri'}" data-act="import" title="제작기에 있는 내 트레이너를 내 자리로 가져온다">${trs[c.seat] ? '내 파티 다시 불러오기' : '내 파티 불러오기'}</button>` : ''}</span></div></aside><div class="shmain">
   ${t ? trainerView(c, t) : '<div class="empty">아직 트레이너가 없다.' + (c.gm ? ' 「제작기에서 가져오기」로 시작한다.' : c.seat ? ' 「내 파티 불러오기」로 제작기의 트레이너를 가져온다. 남의 시트는 휴대폰 연락처에서 같은 방 코드로 들어와야 보인다.' : ' 자리에 앉은 뒤 「내 파티 불러오기」.') + '</div>'}
  </div></div>`;
    el.querySelectorAll('.ttab').forEach(
      b =>
        (b.onclick = () => {
          UI.tid = b.dataset.tid;
          UI.mid = '';
          A().renderScene();
        })
    );
    el.querySelectorAll('[data-tfcl]').forEach(
      b =>
        (b.onclick = () => {
          togF(b.dataset.tfcl);
          A().renderScene();
        })
    );
    el.querySelectorAll('.hsock').forEach(b => (b.onclick = () => A().toast(String(b.title || '').replace(/\n/g, ' · '))));
    if (clsOn) clsBind(el, c);
    bindFolders(el, c, trs, FO);
    if (c.gm)
      el.querySelectorAll('.ttab[draggable]').forEach(
        b =>
          (b.ondragstart = e => {
            e.dataTransfer.setData('text/om-tid', b.dataset.tid);
            e.dataTransfer.effectAllowed = 'move';
          })
      );
    el.querySelectorAll('[data-act]').forEach(b => {
      if (b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
      b.onclick = e => {
        e.stopPropagation();
        action(b.dataset);
      };
    });
    el.querySelectorAll('[data-pick]').forEach(
      b =>
        (b.onclick = () => {
          UI.mid = b.dataset.pick;
          A().renderScene();
        })
    );
    el.querySelectorAll('[data-hmon]').forEach(
      b =>
        (b.onclick = () => {
          const id = b.dataset.hmon;
          UI.mid = id;
          UI.tab = 'poke';
          A().renderScene(); /* 10-25 망령: 휴대폰에선 파티 그림을 누르면 한 장 요약도 바로 */
          if (window.matchMedia && matchMedia('(max-width:760px)').matches) {
            const m = ((A().ST.state.roster || {}).mons || {})[id];
            if (m) openCard(m, (trs[m.tid] || {}).name);
          }
        })
    );
    el.querySelectorAll('[data-stab]').forEach(
      b =>
        (b.onclick = () => {
          UI.tab = b.dataset.stab;
          A().renderScene();
        })
    );
    el.querySelectorAll('[data-up]').forEach(inp => bindUp(inp, c));
    if (window.OM_SK3) window.OM_SK3.bind(el);
    bindAuto(el, c);
    bindEdits(el, c);
    bindQuick(el, c);
  }
  /* 왼쪽 목록의 이름 앞 작은 얼굴 (좁은 화면의 이름 탭에서는 css 로 감춘다) */
  const tabFace = t => `<i class="tface"${t.image ? ` style="background-image:url('${cssu(t.image)}')"` : ''}></i>`;
  /* 폴더 칩(data-tfold) · 왼쪽 목록의 폴더 이름(data-tfcl): 시트 탭을 놓으면 그 폴더로, 폴더끼리 끌면 순서 바꾸기 (GM) */
  function bindFolders(el, c, trs, order) {
    el.querySelectorAll('[data-tfold]').forEach(
      b =>
        (b.onclick = () => {
          setFold(b.dataset.tfold);
          UI.mid = '';
          A().renderScene();
        })
    );
    if (!c.gm) return;
    el.querySelectorAll('[data-tfold],[data-tfcl]').forEach(b => {
      const own = b.dataset.tfold;
      const folder = own !== undefined ? own : b.dataset.tfcl === '미분류' ? '' : b.dataset.tfcl;
      if (folder === '*') return;
      b.ondragstart = e => {
        e.dataTransfer.setData('text/om-fold', folder);
        e.dataTransfer.effectAllowed = 'move';
      };
      b.ondragover = e => {
        const ty = [...e.dataTransfer.types];
        if (!ty.includes('text/om-tid') && !ty.includes('text/om-fold')) return;
        e.preventDefault();
        b.classList.add('drop');
      };
      b.ondragleave = () => b.classList.remove('drop');
      b.ondrop = async e => {
        e.preventDefault();
        b.classList.remove('drop');
        const moved = e.dataTransfer.getData('text/om-fold');
        if (moved) return moveFolder(el, e, b, moved, folder, order);
        const id = e.dataTransfer.getData('text/om-tid');
        if (!id || !trs[id]) return;
        await A().set(['roster', 'trainers', id, 'sfold'], folder);
        A().toast(`${trs[id].name} → ${folder || '미분류'}`);
        A().renderScene();
      };
    });
  }
  /* 폴더 순서 바꾸기(roster.sfo). 놓인 자리의 앞 · 뒤는 칩이면 좌우, 왼쪽 목록이면 위아래로 본다 */
  async function moveFolder(el, e, target, from, to, saved) {
    if (from === to || !to) return;
    const r = target.getBoundingClientRect();
    const after = target.dataset.tfold !== undefined ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    const names = [...el.querySelectorAll('.foldchips [data-tfold]')].map(x => x.dataset.tfold).filter(v => v !== '*' && v !== '' && v !== from);
    names.splice(names.indexOf(to) + (after ? 1 : 0), 0, from);
    await A().set(['roster', 'sfo'], [...names, ...saved.filter(f => !names.includes(f))]);
    A().renderScene();
  }
  /* 시트 탭의 「파일 올리기」 · 「그림 바꾸기」: 고른 그림을 방 저장소에 올려 트레이너 · 포켓몬 그림으로 */
  async function upRosterImage(c, kind, id, f) {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return A().toast('5MB 이하만');
    A().toast('그림을 올리는 중…');
    try {
      const url = await DBS().uploadImage(`rooms/${c.ST.room}/${kind === 'tr' ? 't_' : 'm_'}${id}`, f);
      await A().set(['roster', kind === 'tr' ? 'trainers' : 'mons', id, 'image'], url);
      A().toast('올렸다');
    } catch (e) {
      A().toast('올리지 못했다: ' + e.message);
    }
  }
  /* 11-28 망령 「포트레이트 따기 … 곧바로 연계」: 시트 탭의 그림 올리는 단추 옆에도 「✂ 자르기」 — 포트레이트 따기(OM_CUTTER)에서 자른 그림을 같은 길로 올린다 */
  function bindUp(inp, c) {
    const kind = inp.dataset.up,
      id = inp.dataset.id;
    inp.onchange = () => upRosterImage(c, kind, id, inp.files[0]);
    const lab = inp.closest('label');
    if (!window.OM_CUTTER || !lab || (lab.nextElementSibling && lab.nextElementSibling.classList.contains('upcut'))) return;
    const b = document.createElement('button');
    b.type = 'button';
    /* 12-02 망령 「자르기 버튼 투명하게 보이고」: 밝은 테마에서 되뒤집힌 칸 안의 ghost 단추는 밝은 바탕에 밝은 글자가 됐다 — 옆 「그림 바꾸기」와 같은 꼴로 */
    b.className = lab.className.replace(/\bghost\b/g, '').trim() + ' upcut';
    b.textContent = '✂ 자르기';
    b.title = '포트레이트 따기를 열어 얼굴 쪽으로 자르거나 배경을 지운 뒤 이 그림으로 올린다';
    b.style.cssText = lab.style.cssText;
    b.onclick = async e => {
      e.stopPropagation();
      const now = (((kind === 'tr' ? c.r.trainers : c.r.mons) || {})[id] || {}).image || '';
      const fs = await window.OM_CUTTER.open({ label: kind === 'tr' ? '트레이너 그림' : '포켓몬 그림', src: now });
      if (fs.length) upRosterImage(c, kind, id, fs[0]);
    };
    lab.after(b);
  }
  function bindQuick(el, c) {
    el.querySelectorAll('[data-qe]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          UI.edit = true;
          UI.quick = true;
          UI.qf = q.dataset.qe;
          A().renderScene();
        })
    );
    const t = c.r.trainers[UI.tid];
    /* 소지품 2 · 3번 칸 */
    const xPut = async (fn, logf) => {
      const m = c.r.mons[UI.mid];
      if (!m || !t || !canEdit(c, t.id)) return;
      const src = c.r.mons[m.id] || m;
      const nm = JSON.parse(JSON.stringify(src));
      nm.items2 = Array.isArray(nm.items2) ? nm.items2 : [];
      const lg = fn(nm);
      if (lg === false) return;
      if ((await putMon(m.id, src, nm)) && lg && A().selfLog) A().selfLog(`${m.name} ${lg} (시트)`);
      A().renderScene();
    };
    el.querySelectorAll('[data-qxadd]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          xPut(nm => {
            if (nm.items2.length >= 2) return false;
            nm.items2.push({ item: '', itemEff: '' });
            return '';
          });
        })
    );
    el.querySelectorAll('[data-qxdel]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          const k = +q.dataset.qxdel;
          const m = c.r.mons[UI.mid];
          const x = m && (m.items2 || [])[k];
          if (!x) return;
          if (x.item && !confirm(`소지품 ${k + 2}번 칸(「${x.item}」)을 지울까?`)) return;
          xPut(nm => {
            nm.items2.splice(k, 1);
            return x.item ? `소지품 「${x.item}」 뗌 · ${k + 2}번 칸 지움` : '';
          });
        })
    );
    el.querySelectorAll('[data-qx]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          const k = +q.dataset.qx;
          const m = c.r.mons[UI.mid];
          if (!m) return;
          const x = (m.items2 || [])[k] || {};
          window.OM_DB_UI.open({
            kind: 'item',
            sel: x.item || '',
            pick: name =>
              name !== (x.item || '') && A().itemOk && !A().itemOk(m, name)
                ? null
                : xPut(nm => {
                    const it = (DB().items || {})[name] || {};
                    nm.items2[k] = { item: name, itemEff: String(it.eff || '') };
                    return x.item === name ? '' : `소지품 ${k + 2} → 「${name}」`;
                  })
          });
        })
    );
    el.querySelectorAll('[data-qsw]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          potSwap(c, t, +q.dataset.qsw);
        })
    );
    el.querySelectorAll('[data-qdb]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          const m = c.r.mons[UI.mid];
          if (!m || !t) return;
          const k = q.dataset.qdb === 'trait' ? 'ability' : 'item';
          window.OM_DB_UI.open({
            kind: q.dataset.qdb,
            sel: m[k] || '',
            pick: async name => {
              if (k === 'item' && name !== (m.item || '') && A().itemOk && !A().itemOk(m, name)) return;
              const src = c.r.mons[m.id] || m;
              const was = src.item || '';
              const nm = JSON.parse(JSON.stringify(src));
              applyMon(nm, k, name, t);
              if ((await putMon(m.id, src, nm)) && k === 'item' && A().selfLog && was !== name) A().selfLog(`${m.name} 소지품 → 「${name}」 (시트)`);
              A().renderScene();
            }
          });
        })
    );
    /* 타입 · 종족치 전용 창 (OM_PICK), 소지품 떼기, 필드 · 폼 칸 */
    el.querySelectorAll('[data-qpk]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          const m = c.r.mons[UI.mid];
          if (!m || !t || !canEdit(c, t.id) || !window.OM_PICK) return;
          const put = fn => {
            const src = ctx().r.mons[m.id] || m;
            const nm = JSON.parse(JSON.stringify(src));
            fn(nm);
            return putMon(m.id, src, nm).then(() => A().renderScene());
          };
          if (q.dataset.qpk === 'types')
            window.OM_PICK.types(m.types, { title: m.name + ' — 타입 변경', note: '시트의 타입을 바꾼다 (다음에 배틀로 보낼 때부터).' }, nt =>
              put(nm => {
                nm.types = nt;
                nm.typesKo = nt.map(x => (x === '-' ? '-' : S().typeKo(x)));
              })
            );
          else
            window.OM_PICK.base(m.base, { title: m.name + ' — 종족치 변경', lv: m.lv, iv: m.iv, ev: m.ev }, nb =>
              put(nm => {
                nm.base = nb;
                recalc(nm, t);
              })
            );
        })
    );
    /* 10-21 망령: 캐릭터 탭 — 그 자리에서 고치기 (Enter 저장 · 여러 줄은 Ctrl+Enter · Esc 취소 · 칸 밖을 누르면 저장) */
    el.querySelectorAll('[data-ie]').forEach(
      q =>
        (q.onclick = e => {
          if (e.target.closest('button,a,input,textarea,select')) return;
          e.stopPropagation();
          openIe(q);
        })
    );
    if (UI.ief) {
      const q = el.querySelector(`[data-ie="${UI.ief}"]`);
      UI.ief = '';
      if (q) openIe(q);
    }
    el.querySelectorAll('[data-trk]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          rankPick(q.dataset.trk);
        })
    );
    el.querySelectorAll('[data-qf]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          if (UI.mid) factEdit(UI.mid, q.dataset.qf);
        })
    );
    el.querySelectorAll('[data-qitem0]').forEach(
      q =>
        (q.onclick = async e => {
          e.stopPropagation();
          const m = c.r.mons[UI.mid];
          if (!m || !t || !canEdit(c, t.id) || !confirm(`「${m.item}」을(를) 뗄까?`)) return;
          const nm = JSON.parse(JSON.stringify(m));
          applyMon(nm, 'item', '', t);
          const was = m.item;
          if ((await putMon(m.id, m, nm)) && A().selfLog) A().selfLog(`${m.name} 소지품 「${was}」 뗌 (시트)`);
          A().renderScene();
        })
    );
    el.querySelectorAll('[data-qitemback]').forEach(
      q =>
        (q.onclick = async e => {
          e.stopPropagation();
          const m = c.r.mons[UI.mid];
          if (!m || !m.itemSpent || !t || !canEdit(c, t.id)) return;
          const nm = JSON.parse(JSON.stringify(m));
          Object.assign(nm, m.itemSpent);
          delete nm.itemSpent;
          if ((await putMon(m.id, m, nm)) && A().selfLog) A().selfLog(`${m.name} 다 쓴 소지품 「${nm.item}」 다시 낌 (시트)`);
          A().renderScene();
        })
    );
    /* 10-21 망령: 기술 칸 바로 고치기 — 추가 · 바꾸기 · 기술 조정 · 순서 · 빼기 */
    el.querySelectorAll('[data-qmv]').forEach(
      q =>
        (q.onclick = e => {
          e.stopPropagation();
          const m = c.r.mons[UI.mid];
          if (!m || !t || !canEdit(c, t.id)) return;
          const i = +q.dataset.i,
            k = q.dataset.qmv;
          const put = fn => {
            const src = ctx().r.mons[m.id] || m;
            const nm = JSON.parse(JSON.stringify(src));
            if (fn(nm) === false) return;
            if (!nm.moves.length) nm.moves = [I().move('발버둥', false)];
            return putMon(m.id, src, nm).then(() => A().renderScene());
          };
          const pickMove = (sel, fn) =>
            window.OM_DB_UI.open({
              kind: 'move',
              sel: sel || '',
              pick: n => {
                if (!n) return;
                if (!(DB().moves || {})[n] && !confirm(`「${n}」은 기술 DB에 없다. 그래도 넣을까?`)) return;
                fn(n);
              }
            });
          if (k === 'add')
            return pickMove('', n =>
              put(nm => {
                nm.moves = nm.moves.filter(x => x.name !== '발버둥' || nm.moves.length > 1);
                nm.moves.push(I().move(n, false));
              })
            );
          if (k === 'hide')
            return put(nm => {
              const x = nm.moves[i];
              if (!x) return false;
              if (x.hide) delete x.hide;
              else x.hide = true;
            });
          if (k === 'swap')
            return pickMove(m.moves[i].name, n =>
              put(nm => {
                nm.moves[i] = I().move(n, !!nm.moves[i].half);
              })
            );
          if (k === 'up' || k === 'dn') {
            const j = i + (k === 'up' ? -1 : 1);
            return put(nm => {
              if (j < 0 || j >= nm.moves.length) return false;
              [nm.moves[i], nm.moves[j]] = [nm.moves[j], nm.moves[i]];
            });
          }
          if (k === 'del') {
            if (!confirm(`「${m.moves[i].name}」을(를) 뺄까?`)) return;
            return put(nm => {
              nm.moves.splice(i, 1);
            });
          }
          if (k === 'adj')
            return moveAdj(m, i, null, mv =>
              put(nm => {
                nm.moves[i] = mv;
              })
            );
        })
    );
    if (window.OM_STAGE_UI) window.OM_STAGE_UI.bindSheet(el);
    if (window.OM_PICK && t && canEdit(c, t.id)) {
      const m = c.r.mons[UI.mid];
      const putF = fn => {
        const src = ctx().r.mons[m.id];
        if (!src) return;
        const nm = JSON.parse(JSON.stringify(src));
        nm.forms = nm.forms || [];
        fn(nm.forms);
        if (!nm.forms.length) nm.forms = null;
        return putMon(m.id, src, nm).then(() => A().renderScene());
      };
      el.querySelectorAll('[data-fma]').forEach(
        b =>
          (b.onclick = e => {
            e.stopPropagation();
            window.OM_PICK.form(m, null, f => putF(L => L.push(f)));
          })
      );
      el.querySelectorAll('[data-fme]').forEach(
        b =>
          (b.onclick = e => {
            e.stopPropagation();
            const k = +b.dataset.fme;
            window.OM_PICK.form(m, (m.forms || [])[k], f =>
              putF(L => {
                L[k] = f;
              })
            );
          })
      );
      el.querySelectorAll('[data-fmd]').forEach(
        b =>
          (b.onclick = e => {
            e.stopPropagation();
            const k = +b.dataset.fmd;
            const f = (m.forms || [])[k];
            if (!f || !confirm(`폼 「${f.name}」을(를) 지울까?`)) return;
            putF(L => L.splice(k, 1));
          })
      );
    }
    if (UI.qf) {
      const [p, k] = UI.qf.split(':');
      UI.qf = '';
      const inp = el.querySelector(`[data-${p}="${k}"]`);
      if (inp) {
        inp.focus();
        if (inp.select && inp.tagName !== 'SELECT') inp.select();
        inp.scrollIntoView({ block: 'nearest' });
      }
    }
    if (!UI.quick || !UI.edit) return;
    /* 바로 고치기로 들어온 편집: 입력 칸 밖으로 나가면 저장(0.5초) 뒤 보기로 돌아간다 */
    const isIn = x => x && el.contains(x) && /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName);
    el.querySelectorAll('[data-te],[data-me]').forEach(inp => {
      inp.addEventListener('keydown', e => {
        if (e.isComposing) return;
        if (e.key === 'Escape' || (e.key === 'Enter' && inp.tagName === 'INPUT')) inp.blur();
      });
      inp.addEventListener('blur', () =>
        setTimeout(() => {
          if (!UI.quick || isIn(document.activeElement)) return;
          setTimeout(() => {
            if (!UI.quick || isIn(document.activeElement)) return;
            UI.quick = false;
            UI.edit = false;
            A().renderScene();
          }, 650);
        }, 0)
      );
    });
  }
  function bindAuto(el, c) {
    if (!el || !window.OM_FX_UI) return;
    const t = c.r.trainers[UI.tid];
    if (!t || !canEdit(c, t.id)) return;
    el.querySelectorAll('[data-auto]').forEach(
      bt =>
        (bt.onclick = () => {
          const mm = c.r.mons[UI.mid];
          if (!mm) return;
          const name = bt.dataset.name;
          const pot = [...(mm.pots || []), mm.excl, ...(mm.exclX || [])].find(p => p && p.name === name);
          window.OM_FX_UI.openEditor({
            mon: mm,
            kind: bt.dataset.auto,
            name,
            text: pot ? pot.eff : bt.dataset.auto === 'trait' ? mm.abilityEff : mm.itemEff,
            save: async auto => {
              const src = c.r.mons[UI.mid];
              const nm = JSON.parse(JSON.stringify(src));
              nm.auto = nm.auto || {};
              const key = String(name).replace(/『|』/g, '');
              if (auto) nm.auto[key] = auto;
              else delete nm.auto[key];
              await putMon(UI.mid, src, nm);
              const bm = ((A().ST.state.battle || {}).mons || {})[UI.mid];
              if (bm) {
                await A().set(['battle', 'mons', UI.mid, 'auto'], nm.auto);
              }
              A().toast(auto ? '구문을 저장했다' : '구문을 지웠다');
              A().renderScene();
            }
          });
        })
    );
    /* 트레이너 고유 포텐셜의 구문 */
    el.querySelectorAll('[data-uauto]').forEach(
      bt =>
        (bt.onclick = () => {
          const i = +bt.dataset.uauto;
          const tt = c.r.trainers[UI.tid];
          const u = (tt.unique || [])[i];
          if (!u) return;
          const fake = { name: tt.name, auto: u.auto ? { [u.name]: u.auto } : {}, tid: '' };
          window.OM_FX_UI.openEditor({
            mon: fake,
            kind: 'pot',
            name: u.name,
            text: u.eff || '',
            save: async auto => {
              const src = c.r.trainers[UI.tid];
              const nt = JSON.parse(JSON.stringify(src));
              nt.unique[i] = Object.assign({}, nt.unique[i]);
              if (auto) nt.unique[i].auto = auto;
              else delete nt.unique[i].auto;
              await putTr(UI.tid, src, nt);
              const btr = ((A().ST.state.battle || {}).trainers || {})[UI.tid];
              if (btr) {
                await A().set(['battle', 'trainers', UI.tid, 'unique'], nt.unique);
              }
              A().toast(auto ? '구문을 저장했다' : '구문을 지웠다');
              A().renderScene();
            }
          });
        })
    );
  }

  /* PT 소지품 소켓 (10-24 망령): 소지품 DB 의 소켓(오리지널 소지품은 시트에 적은 소켓) 합 / 「지시」 랭크 상한 (룰북: D 7 · C 9 · B 10 · A 11 · AA 12, 1인 기준 2.5 ~ 4.5) */
  const SOCK_CAP = { D: 7, C: 9, B: 10, A: 11, AA: 12 },
    SOCK_CAP1 = { D: 2.5, C: 3, B: 3.5, A: 4, AA: 4.5 },
    SOCK_CAP3 = { D: 3.5, C: 4.5, B: 5, A: 5.5, AA: 6 }; /* 3체 = 6체의 절반, 0.5 단위 올림 (제작기 「1인 기준 (3체)」) */
  const round1 = v => Math.round(v * 10) / 10;
  /* 포켓몬들이 지닌 소지품의 소켓 합과 내역 */
  function sockSum(mons) {
    const D = DB().items || {};
    let used = 0;
    const L = [];
    for (const m of mons)
      for (const x of [m, ...(m.items2 || [])]) {
        const n = String(x.item || '')
          .replace(/『|』/g, '')
          .trim();
        if (!n) continue;
        const it = D[n];
        const own = !it && x.itemOwn && x.itemOwn.name === n ? x.itemOwn : null;
        const v = parseFloat(it ? it.sock : own ? own.sock : '');
        const ok = isFinite(v);
        if (ok) used += v;
        L.push(`${m.name}: ${n} ${ok ? v : '?'}`);
      }
    return { used: round1(used), list: L.join('\n') || '지닌 소지품 없음' };
  }
  const sockRank = t => String((t.ranks || {})['지시'] || '').replace(/[+-]+$/, '');
  /* 01-02 파편 「시트칸에서도 2체 3체 기준 소켓 따로」: 미사그 시트는 제작기(isockTri)와 같은 셈으로 2체 = 각성체, 3체 = 각성체 + 서브(여럿이면 소켓이 큰 쪽), 6체 = 전부. 셀 포켓몬이 없으면 used = null */
  function sockTri(t, mons, whole) {
    const aw = mons.filter(m => m.awaken);
    if (t.solo || !(t.misag || aw.length)) return null;
    const adj = round1(+t.isockAdj || 0);
    const row = (lab, who, sum, caps) => {
      const cap0 = caps[sockRank(t)];
      const cap = cap0 == null ? null : round1(cap0 + adj);
      const used = sum ? sum.used : null;
      return { lab, used, cap, over: used != null && cap != null && used > cap, tip: `${lab} 기준 — ${who}\n${sum ? sum.list : ''}`.trim() };
    };
    const three = mons
      .filter(m => m.sub && !m.awaken)
      .map(m => ({ name: m.name, sum: sockSum([...aw, m]) }))
      .sort((x, y) => y.sum.used - x.sum.used)[0];
    /* 지금 2체 · 3체로 짜 둔 편성이 있으면 그 줄은 실제로 데려갈 포켓몬으로 센다 */
    const going = t.two || A().teamOf(t) ? A().twoPids(t) : [];
    const team = mons.filter(m => going.includes(m.id));
    const picked = (n, lab, caps) =>
      going.length === n && team.length === n ? row(lab, `지금 편성 (${team.map(m => m.name).join(' · ')})`, sockSum(team), caps) : null;
    return [
      picked(2, '2체', SOCK_CAP1) || row('2체', aw.length ? '각성체' : '각성체가 아직 없다', aw.length ? sockSum(aw) : null, SOCK_CAP1),
      picked(3, '3체', SOCK_CAP3) ||
        row('3체', three ? `각성체 + 서브 ${three.name}` : '제작기에서 서브를 고르면 센다', three ? three.sum : null, SOCK_CAP3),
      { lab: '6체', used: whole.used, cap: whole.cap, over: whole.over, tip: whole.tip }
    ];
  }
  /* 소지품 소켓 (10-24 망령): 랭크 줄 바로 아래 막대로 */
  function sockBar(lab, k) {
    const pct = k.cap && k.used != null ? Math.min(100, Math.round((k.used / k.cap) * 100)) : 0;
    const num = k.used == null ? '—' : k.used;
    return `<div class="hsock${k.over ? ' over' : ''}" title="${esc(k.tip)}"><span class="hsk">${lab}</span><span class="hsbar"><i style="width:${pct}%"></i></span><b>${k.cap != null ? `${num} / ${k.cap}` : num}${k.over ? ' 넘음' : ''}</b></div>`;
  }
  function sockHtml(t, mons) {
    const whole = itemSock(t, mons);
    const tri = sockTri(t, mons, whole);
    if (!tri) return sockBar('소지품 소켓', whole);
    return `<div class="hsocks"><span class="hsocks-k">소지품 소켓</span>${tri.map(k => sockBar(k.lab, k)).join('')}</div>`;
  }
  /* 01-02 망령 「전부 다 해」: 배틀 「요약」(js/status_ui.js)의 소켓 — 데려온 수가 적은 편성(app teamPicks)이면 시트의 2체 · 3체 줄과 같은 상한으로 센다 */
  function sockOfTeam(t, mons) {
    const n = mons.length;
    if (t.solo || !A().teamPicks(t, n)) return itemSock(t, mons);
    return itemSock(Object.assign({}, t, { solo: n === 3 ? 3 : 2, base: Object.assign({}, t.base, { '소지품 소켓': '' }) }), mons);
  }
  function itemSock(t, mons) {
    const { used, list } = sockSum(mons);
    const rk = sockRank(t);
    const ov = (t.base || {})['소지품 소켓'];
    const byOv = ov != null && ov !== '' && isFinite(+ov);
    const cap00 = byOv ? +ov : ((t.solo == 3 ? SOCK_CAP3 : t.solo ? SOCK_CAP1 : SOCK_CAP)[rk] ?? null);
    const adj = round1(+t.isockAdj || 0);
    const soloText = t.solo ? ` · 1인 기준 (${t.solo == 3 ? 3 : 2}체)` : '';
    const cap = cap00 != null ? round1(cap00 + adj) : null; /* 11-04 망령: 트레이너마다 조정(제작기 · 노트 「소지품 소켓 조정」) */
    return {
      used,
      cap,
      adj,
      note: String(t.isockNote || ''),
      over: cap != null && used > cap,
      basis: byOv ? `상한 = 제작기 포인트 「소지품 소켓」 ${ov}` : cap != null ? `지시 ${rk}${soloText}` : '지시 랭크로 상한을 못 정함',
      tip:
        `소지품 소켓 ${used}${cap != null ? ' / ' + cap + ` (지시 ${rk || '-'}${soloText}${adj ? ` · 조정 ${adj > 0 ? '+' : ''}${adj}${t.isockNote ? ' ' + t.isockNote : ''}` : ''})` : ' (지시 랭크로 상한을 못 정함)'}\n` +
        list
    };
  }
  function trainerView(c, t) {
    const mons = (t.pids || [])
      .map(id => c.r.mons[id])
      .filter(Boolean)
      .filter(m => !m.priv || c.gm || canEdit(c, t.id));
    /* 11-12 숨긴 포켓몬은 주인 · GM 만 */ const ed = canEdit(c, t.id);
    const E = UI.edit && ed;
    QE = ed && !UI.edit;
    if (!mons.find(m => m.id === UI.mid)) UI.mid = mons[0] ? mons[0].id : '';
    const base = t.base || {};
    const noLead =
      (c.ST.state.rp || {}).noLead === true; /* 방 설정 「통솔점 · 기술 소켓 없는 방」: 통솔점 · 할인점 칸을 감춘다 (11-26 망령 「그것도 꺼」) */
    const tiles = [
      ['포켓몬', mons.length],
      ['메인', base['메인'] ?? '-'],
      ...(noLead ? [] : [['통솔점', base['통솔점'] ?? '-']]),
      ['분배레벨', base['분배레벨'] ?? '-'],
      ...(noLead ? [] : [['할인점', base['「기술 할인점」'] ?? '-']]),
      ['1/시', base['【1/시】'] ?? '-']
    ];
    return `<div class="hero">
    <div class="hpic" style="${t.image ? `background-image:url('${cssu(t.image)}')` : ''}">${t.image ? '' : '<span>사진</span>'}</div>
    <div class="hmain"><div class="hname">${E ? `<input type="text" data-te="name" value="${esc(t.name)}">` : qe('te:name', esc(t.name))}</div>
     <div class="hbadges">${['지시', '육성', '통솔', '능력'].map(k => (E ? `<label class="hb">${k} <select data-te="rank_${k}">${['', ...RK_LIST, ...(RK_LIST.includes((t.ranks || {})[k] || '') ? [] : [(t.ranks || {})[k]])].map(r => `<option value="${r}" ${(t.ranks || {})[k] === r ? 'selected' : ''}>${r || '-'}</option>`).join('')}</select></label>` : qe('te:rank_' + k, `<span class="hb">${k} <b>${esc((t.ranks || {})[k] || '-')}</b></span>`))).join('')}${t.solo ? '<span class="hb">1인 기준</span>' : ''}</div>${sockHtml(t, mons)}
     ${E ? `<div class="row small" style="margin-top:6px"><label>사진 주소 <input type="text" data-te="image" value="${esc(t.image && !t.image.startsWith('data:') ? t.image : '')}" placeholder="https://… (비우면 그대로)" style="width:320px"></label><label class="btn xs">파일 올리기<input type="file" accept="image/*" data-up="tr" data-id="${t.id}" hidden></label></div>` : ''}</div>
    ${(() => {
      /* 10-21 망령: 가운데 빈칸에 소지 포켓몬 6체(12-31 망령 「8체까지 되게 해」) + 배틀 배치 */ const BT = A().ST.state.battle || {};
      const inB = !!(BT.trainers || {})[t.id];
      const can = c.gm || (t.id === A().ST.seat && ((A().ST.state.rp || {}).plBattle !== false || (A().ST.state.rp || {}).seatOwn === true));
      const slots = [...mons.slice(0, 8), ...Array(Math.max(0, 6 - mons.length)).fill(null)];
      return `<div class="hparty"><div class="hpmons">${slots.map(m => (m ? `<button type="button" class="hpm${m.partner ? ' partner' : ''}${m.id === UI.mid && UI.tab === 'poke' ? ' on' : ''}" data-hmon="${m.id}" title="${esc(m.name)}${m.partner ? ' (파트너)' : ''}"><span class="hpmi" style="${m.image ? `background-image:url('${cssu(m.image)}')` : ''}">${m.image ? '' : esc([...(m.name || '?')][0] || '?')}</span>${m.partner ? '<span class="hpms">★</span>' : ''}<span class="hpmn">${esc(m.name)}</span></button>` : '<span class="hpm empty"><span class="hpmi"></span></span>')).join('')}</div>
      ${can ? `<div class="hpbtn"><span class="hpbl">${inB ? '배틀 중 · 다시 보내기' : '배틀 배치'}</span><button type="button" class="btn sm" data-act="tobattle" data-tid="${t.id}" data-side="left">◀ 좌측</button><button type="button" class="btn sm" data-act="tobattle" data-tid="${t.id}" data-side="right">우측 ▶</button></div>` : ''}</div>`;
    })()}
    <div class="tiles">${tiles.map(([k, v, sk]) => (sk ? `<div class="tile sock${sk.over ? ' over' : ''}" title="${esc(sk.tip)}"><b>${esc(String(v))}</b><span>${k}</span></div>` : `<div class="tile"><b>${esc(String(v))}</b><span>${k}</span></div>`)).join('')}</div>
   </div>
   <div class="stabs"><button class="stab ${UI.tab === 'char' ? 'on' : ''}" data-stab="char">캐릭터</button><button class="stab ${UI.tab === 'poke' ? 'on' : ''}" data-stab="poke">포켓몬</button><button class="stab ${UI.tab === 'grow' ? 'on' : ''}" data-stab="grow">성장</button><button class="stab ${UI.tab === 'battle' ? 'on' : ''}" data-stab="battle">전투</button>
    <span class="sp"></span>${ed ? `<button class="btn sm ${t.priv ? 'pri' : 'ghost'} tpriv" data-act="tpriv" title="${t.priv ? '비공개 — 주인과 GM 만 이 시트를 본다 (연락처 · 시트 탭). 누르면 공개' : '공개 — 같은 방 코드의 파티원도 이 시트를 본다. 누르면 비공개'}">${t.priv ? '🔒 비공개' : '🌐 공개'}</button>` : ''}${ed ? `<button class="btn sm ${UI.edit ? 'pri' : ''}" data-act="toggleedit">${UI.edit ? '편집 끝' : '✎ 편집'}</button>` : ''}${c.gm || t.id === c.seat ? `<button class="btn sm ghost" data-act="refresh" data-tid="${t.id}" title="제작기 시트에서 다시 읽어 온다 (개체값·소지품·HP는 유지)">제작기 동기화</button><button class="btn sm ghost danger" data-act="deltr" data-tid="${t.id}">삭제</button>` : ''}</div>
   ${UI.tab === 'char' ? charTab(c, t, E) : UI.tab === 'poke' ? pokeTab(c, t, mons, E) : UI.tab === 'grow' ? growTab(c, t, mons, E) : battleTab(c, t, mons, E)}`;
  }

  function charTab(c, t, E) {
    const d = t.detail || {};
    const st = t.stands || [];
    const act = +t.standActive || 0;
    const standSec = `<div class="spanel"><div class="sh">스탠딩 <span class="note">무대에 서는 전신 그림 · 제작기에서 넣으면 「제작기 동기화」로 따라온다</span><span class="sp"></span>${canEdit(c, t.id) ? `<button class="btn sm" data-act="stands">표정·스탠딩 편집</button>` : ''}</div>
   ${st.length ? `<div data-offilter>${window.OM_STANDS.filterBar(st, act)}<div class="stgrid">${st.map((s, i) => `<div class="stcard ${i === act ? 'on' : ''}" ${window.OM_STANDS.itemAttr(st, act, i)}><div class="sth" style="${s.src ? `background-image:url('${cssu(s.src)}')` : ''}"></div><b>${esc(s.label || '기본')}</b>${i === act ? ' <span class="tag me">기본</span>' : ''}</div>`).join('')}</div></div>` : `<div class="small dim">아직 없다 — 초상(위 그림)으로 선다</div>`}</div>`;
    const fieldSec = window.OM_STAGE_UI ? window.OM_STAGE_UI.sheetSec(t.fields, canEdit(c, t.id), 'tr:' + t.id) : '';
    const sk3Sec = window.OM_SK3 ? window.OM_SK3.sec(t, A().ST.role === 'gm') : '';
    return (
      standSec +
      fieldSec +
      sk3Sec +
      `<div class="spanel two">
   ${
     E
       ? `<div><div class="sh">자질</div><table class="t">${['지시', '육성', '통솔', '능력'].map(k => `<tr><th style="width:60px">${k} ${esc((t.ranks || {})[k] || '-')}</th><td>${E ? `<input type="text" data-te="detail_${k}" value="${esc(d[k] || '')}" style="width:100%">` : qe('te:detail_' + k, esc(d[k] || ''))}</td></tr>`).join('')}</table>
    <div class="sh" style="margin-top:12px">고유 포텐셜${t.wild ? '<small class="dim" style="margin-left:6px">— 던전 전체의 『미궁 포텐셜』은 던전 편집 「⛰ 던전 기믹 · 미궁 포텐셜」에서 (조우 때 여기 고유로 붙는다)</small>' : ''}</div>${(t.unique || []).length ? `<table class="t">${t.unique.map((u, i) => `<tr><th style="width:140px;white-space:normal">${E ? `<input type="text" data-te="uniq_name_${i}" value="${esc(u.name)}" style="width:100%">` : qe(`te:uniq_name_${i}`, esc(u.name))}${u.name ? uniqAutoBtn(u, i) : ''}${E ? `<button class="btn xs ghost danger" data-act="deluniq" data-i="${i}" style="margin-top:4px">× 지우기</button>` : ''}</th><td class="pre small">${E ? `<textarea data-te="uniq_eff_${i}" rows="3" style="width:100%">${esc(u.eff)}</textarea>` : qe(`te:uniq_eff_${i}`, esc(u.eff), 1)}</td></tr>`).join('')}</table>` : '<div class="dim small">없음</div>'}${E ? `<button class="btn xs" data-act="adduniq">+ 고유</button>` : ''}</div>
   ${bioSec(t)}`
       : charView(t, d)
   }
  </div>`
    );
  }
  /* 01-03 망령 「휴식하기전엔 포켓몬의 1/시도 회복안되는걸로」: 던전 배틀에서 쓴 고유의 남은 횟수 (app carryOps 가 적는다) */
  function uniqLeft(t) {
    const left = Object.entries(t.uUses || {});
    if (!left.length) return '';
    const fill = canEdit(ctx(), t.id)
      ? '<span class="sp"></span><button class="btn xs" data-act="uqfill" title="고유 횟수를 가득 채운다">채우기</button>'
      : '';
    return `<div class="row small" style="gap:4px;margin-top:6px"><span class="dim">남은 횟수 ${left.map(([k, v]) => `${esc(k)} ${v}`).join(' · ')}</span>${fill}</div>`;
  }
  /* 10-21 망령: 캐릭터 탭 보기 — 자질 카드 (랭크 누르면 고르기 · 설명 누르면 그 자리에서 고치기) · 고유 포텐셜 카드 · 메모 */
  const RK_LIST = ['E', 'D', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+', 'AA-', 'AA', 'AA+', 'AAA', 'S'];
  function charView(t, d) {
    const U = t.unique || [];
    const rc = r => RK_COL[String(r || '-')[0]] || '#555';
    const ie = (k, h, ph, ml) =>
      QE
        ? `<div class="iedit" data-ie="${k}"${ml ? ' data-ml' : ''} title="눌러서 고치기">${h || `<span class="dim">${ph}</span>`}</div>`
        : `<div>${h || '<span class="dim">—</span>'}</div>`;
    const ucol = c => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : '#b07cff');
    /* 12-06 망령 「마술의장」: import.js 가 붙인 의장(u.mc)은 「마술의장」 표시 · 고유 포텐셜 수에 세지 않는다 */
    const uc = (u, i) =>
      `<div class="potc tuqc${u.color || u.icon ? ' tuqx' : ''}" style="--ph:${ucol(u.color)}"><div class="poth"><span class="potk"><span>${u.mc ? '마술의장' : '고유'}</span></span>${u.icon ? `<span class="tuqi">${esc(u.icon)}</span>` : ''}<b class="potn">${QE ? `<span class="iedit" data-ie="te:uniq_name_${i}" title="눌러서 이름 고치기">${esc(u.name) || '<span class="dim">이름</span>'}</span>` : esc(u.name)}${u.sub ? `<small class="tuqs">${esc(u.sub)}</small>` : ''}</b>${u.name ? uniqAutoBtn(u, i).replace('<div class="small" style="margin-top:2px">', '<div class="pota">') : ''}${QE ? `<button class="btn xs ghost danger potx" data-act="deluniq" data-i="${i}" title="지우기">×</button>` : ''}</div><div class="pote">${ie(`te:uniq_eff_${i}`, potFmt(u.eff), '눌러서 효과 쓰기', 1)}</div></div>`;
    return `<div><div class="sh">자질</div>
    <div class="tqg">${['지시', '육성', '통솔', '능력']
      .map(k => {
        const r = (t.ranks || {})[k] || '-';
        return `<div class="tqc" style="--rc:${rc(r)}"><div class="tqh"><span>${k}</span>${k === '육성' ? `<small>기본 Lv ${S().baseLevel(r)}<br>알까기 ${S().hatchCount(t)}회</small>` : ''}<span class="sp"></span><b class="tqr${QE ? ' on' : ''}" ${QE ? `data-trk="${k}" title="눌러서 랭크 바꾸기"` : ''}>${esc(r)}</b></div><div class="tqd">${ie('te:detail_' + k, esc(d[k] || ''), '눌러서 설명 쓰기')}</div></div>`;
      })
      .join('')}</div>
    <div class="sh" style="margin-top:14px">고유 포텐셜 ${U.filter(u => !(u && u.mc)).length}${QE ? '<span class="sp"></span><button class="btn xs" data-act="adduniq">＋ 고유 포텐셜</button>' : ''}</div>${uniqLeft(t)}
    ${U.length ? `<div class="potl">${U.map(uc).join('')}</div>` : '<div class="dim small">없음</div>'}</div>
   ${bioSec(t)}`;
  }
  /* 10-26 망령: 메모 칸 → 제작기 프로필 「상세」(백스토리 · 성격 · 말투 · 선호하는 전법 …) 보기. 고치는 곳은 제작기, 「제작기 동기화」로 따라온다. 예전에 여기 적은 메모는 맨 아래에 그대로 */
  function bioSec(t) {
    const B = (Array.isArray(t.bio) ? t.bio : []).filter(x => x && String(x.v || '').trim());
    const memo = String(t.memo || '').trim();
    const sec = (k, v) => `<div class="tbio"><div class="tbk">${esc(k)}</div><div class="tbv pre small">${esc(v)}</div></div>`;
    return `<div><div class="sh">상세 <span class="note">제작기 프로필 「상세」에서 적는다</span></div>${B.length || memo ? `<div class="tmemo tbios">${B.map(x => sec(x.k, x.v)).join('')}${memo ? sec('메모', memo) : ''}</div>` : '<div class="dim small">아직 없다 — 제작기 트레이너 프로필 오른쪽 위 「상세」에서 쓰고 「제작기 동기화」</div>'}</div>`;
  }

  /* 노란 초상 카드 아래: 한눈 정보 · 스탠딩 (망령 10-21 — 빈칸이 휑하다) */
  function ppMore(c, t, m, E) {
    const ed = canEdit(c, t.id);
    const st = m.stands || [];
    const act = +m.standActive || 0;
    const tot = (m.base || []).reduce((a, v) => a + (+v || 0), 0);
    const iv = (m.iv || []).length ? S().ivSum(m.iv) : null;
    const egg = (m.egg || []).filter(x => x && x !== '-');
    const QF = ed && !E;
    /* 10-21 망령: 칸을 누르면 바로 고치기 — Lv · 성별 · 테라 · 알그룹은 한눈 정보 창, 종족치는 종족치 창, 개체값은 알까기 */
    const fact = (k, v, q) =>
      QF && q
        ? `<div class="qfc" ${q} title="눌러서 고치기"><small>${k}<i>✎</i></small><b>${v}</b></div>`
        : `<div><small>${k}</small><b>${v}</b></div>`;
    return `<div class="ppfacts">${fact('Lv', m.lv, 'data-qf="lv"')}${fact('성별', esc(m.gender || '-'), 'data-qf="gender"')}${fact('테라', esc(m.tera || '-'), 'data-qf="tera"')}${fact('종족치 합', tot, 'data-qpk="base"')}${iv != null || QF ? fact('개체값 합', `${iv ?? '-'}${QF ? ' <em class="qhb">🥚 알까기</em>' : ''}`, `data-act="hatch" data-mid="${m.id}"`) : ''}${egg.length || QF ? fact('알그룹', esc(egg.join('/') || '-'), 'data-qf="egg"') : ''}${(m.fields || []).length ? fact('필드', (m.fields || []).length) : ''}${(m.forms || []).length ? fact('폼', (m.forms || []).length) : ''}</div>
   <div class="ppst"><div class="pph">스탠딩<span class="sp"></span>${ed ? `<button class="btn xs" data-act="mstands" data-mid="${m.id}">표정·스탠딩 편집</button>` : ''}</div>
    ${st.length ? `<div data-offilter>${window.OM_STANDS.filterBar(st, act)}<div class="ppstg">${st.map((x, i) => `<div class="ppsti ${i === act ? 'on' : ''}" ${window.OM_STANDS.itemAttr(st, act, i)} title="${esc(x.label || '기본')}"><i style="${x.src ? `background-image:url('${cssu(x.src)}')` : ''}"></i><span>${esc(x.label || '기본')}</span></div>`).join('')}</div></div>` : '<div class="small" style="color:#333">아직 없다 — 무대에는 위 그림으로 선다</div>'}</div>
   ${ed && !E ? `<label class="btn xs" style="margin-top:6px;align-self:flex-start">그림 바꾸기<input type="file" accept="image/*" data-up="mon" data-id="${m.id}" hidden style="display:none"></label>` : ''}`;
  }
  function pokeTab(c, t, mons, E) {
    const m = mons.find(x => x.id === UI.mid);
    const strip = `<div class="pstrip">${mons.map(x => `<div class="pcard ${x.id === UI.mid ? 'on' : ''}${x.partner ? ' partner' : ''}" data-pick="${x.id}">${x.partner ? '<span class="ppstar sm" title="파트너">★</span>' : ''}<div class="ppic" style="${x.image ? `background-image:url('${cssu(x.image)}')` : ''}"></div><div class="pn">${esc(x.name)}</div><div class="pl">Lv.${x.lv}</div></div>`).join('')}
   ${E ? `<button class="btn sm ghost" data-act="addmon">+ 포켓몬</button>` : ''}</div>`;
    if (!m) return strip + '<div class="empty">포켓몬이 없다.</div>';
    const eff = TYPES18.map(ty => ({ ty, v: S().effect(ty, m.teraActive && m.teraEn !== '-' ? [m.teraEn] : m.types) }));
    const lab = v => (v === 0 ? '무' : v >= 8 ? '약×8' : v >= 4 ? '약×4' : v > 1 ? '약' : v <= 0.125 ? '내⅛' : v <= 0.25 ? '내¼' : v < 1 ? '내' : '');
    const sheetHp = m.sheetHp == null ? m.hp.max : Math.min(m.sheetHp, m.hp.max);
    const traitNames = Object.keys(DB().traits || {}),
      itemNames = Object.keys(DB().items || {}),
      moveNames = Object.keys(DB().moves || {});
    return (
      strip +
      `<div class="pview">
   <div class="pportrait${m.partner ? ' partner' : ''}">${m.partner ? '<span class="ppstar" title="파트너">★</span>' : ''}<div class="ppbig" style="${m.image ? `background-image:url('${cssu(m.image)}')` : ''}">${m.image ? '' : '<span>그림 없음</span>'}</div><div class="ppname">${esc(m.role || '')}${m.pride ? ' · 프라이드 ' + esc(m.pride) : ''}</div>${ppMore(c, t, m, E)}
    ${E ? `<input type="text" data-me="image" value="${esc(m.image && !m.image.startsWith('data:') ? m.image : '')}" placeholder="그림 주소 https://… (비우면 그대로)" style="width:100%;margin-top:6px"><label class="btn xs" style="margin-top:6px">파일 올리기<input type="file" accept="image/*" data-up="mon" data-id="${m.id}" hidden></label>` : ''}</div>
   <div class="pinfo">
    <div class="plv"><span class="dim small">기본 Lv ${S().baseLevel((t.ranks || {})['육성'])} ${m.dist ? (m.dist > 0 ? '+' : '') + m.dist : ''}${m.lvUp && m.lvUp.n ? ` <span title="${esc((m.lvUp.by || []).join(' · '))}">【준비】 ${m.lvUp.n > 0 ? '+' : ''}${m.lvUp.n}</span>` : ''}</span><button class="btn xs plcard" data-act="pcard" data-mid="${m.id}" title="이 포켓몬을 한 장으로 요약해서 본다 · PNG 저장">한 장 요약</button></div>
    <div class="pbig pbrow"><span class="pbn">${E ? `<input type="text" data-me="name" value="${esc(m.name)}">` : qe('me:name', esc(m.name))}</span>${!E && m.species && m.species !== m.name ? `<small class="dim" title="종 이름" style="margin-left:6px">${esc(m.species)}</small>` : ''}${
      E
        ? ''
        : QE
          ? `<span class="pbty qe" data-qpk="types" title="눌러서 타입 바꾸기">${m.types
              .filter(x => x !== '-')
              .map(typeChip)
              .join('')}</span>`
          : `<span class="pbty">${m.types
              .filter(x => x !== '-')
              .map(typeChip)
              .join('')}</span>`
    }<span class="pblv">Lv.${m.lv}</span></div>
    <div class="row small" style="margin:4px 0">${E ? ['t1', 't2', 't3'].map((k, i) => `<select data-me="${k}">${['-', ...((DB().types || {}).kor || []).filter(x => x !== '-')].map(x => `<option value="${x}" ${m.typesKo[i] === x ? 'selected' : ''}>${x}</option>`).join('')}</select>`).join('') : QE ? `<button class="btn xs ghost" data-qpk="types">타입 변경</button>` : ''}
     <span class="dim">테라스탈</span> ${E ? `<select data-me="tera">${['-', ...((DB().types || {}).kor || []).filter(x => x !== '-')].map(x => `<option value="${x}" ${m.tera === x ? 'selected' : ''}>${x}</option>`).join('')}</select>` : qe('me:tera', esc(m.tera))}
     <span class="dim">성별</span> ${E ? `<select data-me="gender">${['-', '♂', '♀'].map(x => `<option ${m.gender === x ? 'selected' : ''}>${x}</option>`).join('')}</select>` : qe('me:gender', esc(m.gender || '-'))}</div>
    ${E || QE ? `<label class="row small noordr" title="명령(4식)·지령(6령)을 받을 수 없는 포켓몬 — 배틀에서 넣으려 하면 경고가 뜬다${isOldMon(m) ? ' · 올드 타입이라 기본 체크' : ''}"><input type="checkbox" data-noord="${m.id}" ${noOrdOn(m) ? 'checked' : ''}> 4식 6령 불가${isOldMon(m) && m.noOrd == null ? ' <span class="dim">(올드 타입 기본)</span>' : ''}</label>` : noOrdOn(m) ? '<div class="small noordr"><span class="tag">4식 6령 불가</span></div>' : ''}
    <div class="typerow">${eff
      .map(e => {
        const col = S().typeColor(e.ty);
        return `<div class="tcell ${e.v !== 1 ? 'mark' : ''}" title="${esc(S().typeKo(e.ty))} ×${e.v}"><span class="tch" style="background:${col.bg};color:${col.fg}">${esc(S().typeKo(e.ty).slice(0, 1))}</span><span class="tlab ${e.v > 1 ? 'weak' : e.v < 1 ? 'res' : ''}">${lab(e.v) || '·'}</span></div>`;
      })
      .join('')}</div>
    <div class="phpl"><span>HP</span><span class="sp"></span>${qe('me:sheetHp', `<b class="mono">${sheetHp}</b>`)}<span class="dim">/${m.hp.max}</span>${E ? `<input type="number" class="n" data-me="sheetHp" value="${sheetHp}">` : ''}</div>
    <div class="hpbar ${sheetHp / m.hp.max <= 0.25 ? 'low' : sheetHp / m.hp.max <= 0.5 ? 'mid' : ''}" style="transform:none"><i style="width:${Math.round((sheetHp / m.hp.max) * 100)}%"></i></div>
    ${(() => {
      const ss = m.sheetStates || {};
      const ks = Object.keys(ss).filter(k => ss[k]);
      const uses = Object.assign({}, m.potUses, m.abUses);
      const pu = Object.keys(uses);
      const tired = ks.length || pu.length || sheetHp < m.hp.max;
      if (!tired) return '';
      const ko = k => (k === 'Dead' ? '빈사' : (((DB().states || {}).st || {})[k] || {}).ko || k);
      return `<div class="row small" style="gap:4px;margin-top:6px;flex-wrap:wrap">${ks.map(k => `<span class="rk" ${k === 'Dead' ? 'style="background:var(--red);color:#fff"' : ''}>${esc(ko(k))}</span>`).join('')}${pu.length ? `<span class="dim">【N/시】 남은 횟수 ${pu.map(k => esc(k) + ' ' + uses[k]).join(' · ')}</span>` : ''}<span class="sp"></span>${E ? '<button class="btn xs" data-act="pheal" title="HP 가득 · 상태 이상·빈사 풀기 · 포텐셜 횟수 채우기">🏥 회복</button>' : ''}</div>`;
    })()}
    ${
      E
        ? `${QE ? '<div class="row small" style="margin-top:10px"><span class="dim">종족치</span><span class="sp"></span><button class="btn xs ghost" data-qpk="base" title="랭크 한 단계씩 ▲▼ 또는 수치 입력">종족치 변경</button></div>' : ''}<div class="stat6 ${QE ? 'qe' : ''}" ${QE ? 'data-qpk="base" title="눌러서 종족치 바꾸기"' : ''} style="margin-top:${QE ? 4 : 10}px">${m.stats.map((v, i) => `<div><b>${STATS_KO[i]}</b><span class="v">${esc(m.ranks[i])}</span><div class="bs">${E ? `<input type="number" class="n xs" data-me="base_${i}" value="${m.base[i]}">` : String(m.base[i])}</div><div class="small dim">실수치 ${v}</div></div>`).join('')}</div>
    <table class="t" style="margin-top:10px"><tr><th style="width:70px">특성</th><td>${E ? `<div class="row"><input type="text" data-me="ability" list="traitlist" value="${esc(m.ability)}" style="flex:1"><button class="btn sm" data-db="trait" data-me-target="ability">DB</button></div><datalist id="traitlist">${traitNames.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : QE ? `<b class="qe" data-qdb="trait" title="눌러서 DB 에서 골라 바꾸기">${esc(m.ability || '-')}</b> <button class="btn xs ghost" data-qdb="trait">특성 변경</button>` : `<b>${esc(m.ability || '-')}</b>`}<div class="dbmini">${window.OM_DB_UI.effectHtml('trait', m.ability) || `<span class="small dim">${esc(m.abilityEff)}</span>`}</div>${m.ability ? autoBtn(m, 'trait', m.ability, E) : ''}</td></tr>
     <tr><th>소지품</th><td>${E ? `<div class="row"><input type="text" data-me="item" list="itemlist2" value="${esc(m.item || '')}" style="flex:1"><button class="btn sm" data-db="item" data-me-target="item">DB</button></div><datalist id="itemlist2">${itemNames.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : QE ? `${MK_ITEMICON.html(m.item)}<b class="qe" data-qdb="item" title="눌러서 DB 에서 골라 바꾸기">${esc(m.item || '-')}</b> <button class="btn xs ghost" data-qdb="item">착용</button>${m.item ? '<button class="btn xs ghost" data-qitem0>떼기</button>' : ''}` : `${MK_ITEMICON.html(m.item)}<b>${esc(m.item || '-')}</b>`}<div class="dbmini">${window.OM_DB_UI.effectHtml('item', m.item) || `<span class="small dim">${esc(m.itemEff)}</span>`}</div>${m.item ? autoBtn(m, 'item', m.item, E) : ''}</td></tr></table>`
        : statBlock(m, QE) + kiCards(m, QE)
    }
   </div></div>
   <div class="spanel"><div class="sh">기술 ${m.moves.length}${QE ? '<span class="sp"></span><button class="btn xs" data-qmv="add" title="기술 DB 에서 골라 넣기">＋ 기술 추가</button>' : ''}</div>
    ${E ? `<div class="row small" style="margin-bottom:6px">${m.moves.map((mv, i) => `<span class="tg">${esc(mv.name)} <button class="btn xs ghost danger" data-act="delmove" data-i="${i}">×</button></span>`).join('')}<input type="text" id="addmove" list="movelist" placeholder="기술 이름 입력 후 Enter" style="width:220px"><button class="btn sm" id="addmovedb">DB</button><datalist id="movelist">${moveNames.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>` : ''}
    <div class="smvg">
    ${m.moves
      .map((mv, mi) => {
        const pr = +mv.prio || 0;
        return `<div class="mvc" style="--tc:${typeCol(mv.typeEn)}"><div class="mvh">${typeChip(mv.typeEn)}<b class="lnk mvn" data-mvdb="${esc(mv.name)}" title="DB 에서 보기">${esc(mv.name)}</b>${mv.missing ? '<span class="small" style="color:var(--red)">DB 없음</span>' : ''}${mv.adj ? '<span class="mvadj" title="이 포켓몬만 조정한 기술">조정됨</span>' : ''}${mv.hide ? '<span class="mvadj mvhid" title="한 장 요약 · 도감에 안 나온다 (시트 · 배틀에는 그대로)">숨김</span>' : ''}<span class="sp"></span><span class="mvcat c-${{ 물리: 'p', 특수: 's', 변화: 'x' }[mv.cat] || 'x'}">${esc(mv.cat || '-')}</span>${(c => (c === 'O' ? '<span class="mvct" title="접촉 기술">접촉</span>' : c === 'X' ? '<span class="mvct no" title="비접촉 기술">비접촉</span>' : ''))(window.OM_APP.contactOf(mv))}</div><div class="mvs"><span><small>위력</small><b>${mv.pow || '-'}</b></span><span><small>명중</small><b>${mv.acc || '필중'}</b></span><span><small>범위</small><b>${esc(mv.range || '-')}</b></span><span class="${pr ? 'hot' : ''}"><small>우선</small><b>${pr > 0 ? '+' + pr : pr}</b></span></div>${mv.eff ? `<div class="mve">${potFmt(mv.eff)}</div>` : ''}${QE ? `<div class="mvt"><button class="btn xs" data-qmv="adj" data-i="${mi}" title="타입 · 위력 · 명중 · 효과를 이 포켓몬만 바꾼다">기술 조정</button><button class="btn xs ghost" data-qmv="swap" data-i="${mi}" title="DB 에서 다른 기술로 바꾸기">바꾸기</button><button class="btn xs ${mv.hide ? 'pri' : 'ghost'}" data-qmv="hide" data-i="${mi}" title="켜면 한 장 요약 · 도감에 이 기술이 안 나온다 (시트 · 배틀에는 그대로)">${mv.hide ? '숨김 켬' : '숨기기'}</button><span class="sp"></span><button class="btn xs ghost" data-qmv="up" data-i="${mi}" ${mi ? '' : 'disabled'}>↑</button><button class="btn xs ghost" data-qmv="dn" data-i="${mi}" ${mi < m.moves.length - 1 ? '' : 'disabled'}>↓</button><button class="btn xs ghost danger" data-qmv="del" data-i="${mi}">빼기</button></div>` : ''}</div>`;
      })
      .join('')}</div></div>
   <div class="spanel two"><div><div class="sh">포텐셜 ${m.pots.filter(p => !p.ph).length}${QE ? '<span class="sp"></span><button class="btn xs" data-act="addpot">＋ 포텐셜</button>' : ''}</div>${E ? `<table class="t">${m.pots.map((p, i) => `<tr${p.ph ? ' style="opacity:.45"' : ''}><th style="width:140px;white-space:normal"><input type="text" data-me="pot_name_${i}" value="${esc(p.name)}" style="width:100%">${p.ph ? ' <span class="small">(미정)</span>' : ''}<div class="small dim">${esc(p.kind)}</div>${potSwapBtn(p, i)}${p.name && !p.ph ? autoBtn(m, 'pot', p.name, E) : ''}<button class="btn xs ghost danger" data-act="delpot" data-i="${i}" title="이 포텐셜 지우기" style="margin-top:4px">× 지우기</button></th><td class="pre small"><textarea data-me="pot_eff_${i}" rows="2" style="width:100%">${esc(p.eff)}</textarea></td></tr>`).join('')}</table><button class="btn xs" data-act="addpot">+ 포텐셜</button>` : `<div class="potl">${m.pots.map((p, i) => potCard(m, p.name, p.kind, p.eff, { ph: p.ph, kn: `me:pot_name_${i}`, ke: `me:pot_eff_${i}`, del: `data-act="delpot" data-i="${i}"`, sw: potSwapBtn(p, i) })).join('')}</div>`}</div>
    <div><div class="sh">${t.wild ? '야생 포텐셜 <small class="dim">(전용)</small>' : '전용 포텐셜'}${QE ? `<span class="sp"></span><button class="btn xs" data-act="addexcl">＋ ${t.wild ? '야생' : '전용'} 포텐셜</button>` : ''}</div>${
      E
        ? `<table class="t">${exclList(m)
            .map(
              (x, j) =>
                `<tr><th style="width:140px;white-space:normal"><input type="text" data-me="${j ? 'exclx_name_' + (j - 1) : 'excl_name'}" value="${esc(x.name)}" style="width:100%" placeholder="이름">${x.name ? autoBtn(m, 'pot', x.name, E) : ''}<button class="btn xs ghost danger" data-act="delexcl" data-i="${j}" style="margin-top:4px">× 지우기</button></th><td class="pre small"><textarea data-me="${j ? 'exclx_eff_' + (j - 1) : 'excl_eff'}" rows="3" style="width:100%" placeholder="효과">${esc(x.eff)}</textarea></td></tr>`
            )
            .join('')}</table><button class="btn xs" data-act="addexcl">+ 전용 포텐셜</button>`
        : (m.excl && (m.excl.name || m.excl.eff)) || (m.exclX || []).length
          ? `<div class="potl">${m.excl && (m.excl.name || m.excl.eff) ? potCard(m, m.excl.name, '전용', m.excl.eff, { ex: 1, kn: 'me:excl_name', ke: 'me:excl_eff', del: 'data-act="delexcl" data-i="0"' }) : ''}${(m.exclX || []).map((x, j) => potCard(m, x.name, '전용', x.eff, { ex: 1, kn: `me:exclx_name_${j}`, ke: `me:exclx_eff_${j}`, del: `data-act="delexcl" data-i="${j + 1}"` })).join('')}</div>`
          : '<div class="dim small">없음</div>'
    }
     <div class="sh" style="margin-top:12px">메모</div>${E ? `<textarea data-me="memo" rows="6" style="width:100%">${esc(m.memo || '')}</textarea>` : qe('me:memo', `<div class="pre small">${esc(m.memo || '') || '<span class="dim">없음</span>'}</div>`, 1)}
     ${E ? `<div class="row" style="margin-top:8px"><button class="btn xs ghost danger" data-act="delmon" data-mid="${m.id}">이 포켓몬 삭제</button></div>` : ''}</div></div>
   ${window.OM_STAGE_UI ? window.OM_STAGE_UI.sheetSec(m.fields, canEdit(c, t.id), 'mon:' + m.id) : ''}${window.OM_PICK ? window.OM_PICK.formsSec(m, canEdit(c, t.id)) : ''}`
    );
  }

  /* 개체값 6칸 — 알까기 창과 같은 모양 (능력치 이름 · 0–1 빨강 · 30–31 노랑) */
  const ivGrid = iv =>
    `<div class="ivt">${STATS_KO.map(k => `<span>${k}</span>`).join('')}${iv.map(v => `<b class="${v <= 1 ? 'lo' : v >= 30 ? 'hi' : ''}">${v}</b>`).join('')}</div>`;
  const ivCell = (c, t, m) =>
    `<div class="ivrow">${(m.iv || []).length ? ivGrid(m.iv) + `<span class="ivsm ${S().ivSum(m.iv) > 130 ? 'big' : ''}">합 <b>${S().ivSum(m.iv)}</b></span>` : '<span class="small dim">없음</span>'}${canEdit(c, t.id) ? `<button class="btn xs" data-act="hatch" data-mid="${m.id}">🥚 알까기</button>` : ''}</div>`;
  function growTab(c, t, mons, E) {
    return `<div class="spanel"><div class="sh">레벨</div>
   <div class="small dim" style="margin-bottom:6px">기본 레벨은 육성 ${esc((t.ranks || {})['육성'] || '-')} → ${S().baseLevel((t.ranks || {})['육성'])}. 분배레벨 ${esc(String((t.base || {})['분배레벨'] ?? '-'))} 안에서 포켓몬마다 보정을 나눈다. 실수치 = floor(종족치×2×Lv/100) + 5 (HP 는 + Lv + 10).</div>
   <table class="t"><tr><th>포켓몬</th><th>Lv</th><th>보정</th><th class="deskc">개체값 <span class="dim small">(알까기 · 육성 ${esc((t.ranks || {})['육성'] || '-')} → ${S().hatchCount(t)}회)</span></th><th class="deskc">실수치 (HP/공/방/특공/특방/스피드)</th></tr>
   ${mons.map(m => `<tr><td class="nw"><b>${esc(m.name)}</b></td><td class="mono">${m.lv}</td><td>${E ? `<input type="number" class="n" data-mg="dist" data-mid="${m.id}" value="${m.dist || 0}">` : m.dist || 0}</td><td class="nw deskc">${ivCell(c, t, m)}</td><td class="mono small deskc">${m.stats.join(' / ')}</td></tr><tr class="mobx"><td colspan="3">${ivCell(c, t, m)}<div class="mono small dim" style="margin-top:4px">실수치 ${m.stats.join(' / ')}</div></td></tr>`).join('')}</table>
   <div class="small dim" style="margin-top:6px">분배레벨 합: ${mons.reduce((a, m) => a + (+m.dist || 0), 0)} / ${esc(String((t.base || {})['분배레벨'] ?? '-'))}</div></div>`;
  }

  /* 10-21 망령: 포텐셜을 읽기 쉽게 — 슬롯 번호 · 분류 꼬리표 · 이름 · 효과 (「」【】 강조, ① ② 줄 나눔) */
  const POT_HUE = {
    역할: '#e6b422',
    분류: '#8d96a8',
    종족: '#4fbf73',
    속성: '#4aa3ff',
    특권: '#b07cff',
    성격: '#ff8a5c',
    기술: '#ff5c8a',
    전용: '#ffd84a'
  };
  const typeCol = en => {
    try {
      return S().typeColor(en).bg;
    } catch (e) {
      return '#666';
    }
  };
  const isOldMon = m => (m.pots || []).some(p => p && /분류/.test(p.kind || '') && String(p.name || '').trim() === '올드 타입');
  const noOrdOn = m => (m.noOrd != null ? !!m.noOrd : isOldMon(m));
  function potKind(k) {
    const m = String(k || '')
      .trim()
      .match(/^([\d.]+?)\.?\s+(.+)$/);
    return m ? { no: m[1], lab: m[2] } : { no: '', lab: String(k || '').trim() };
  }
  function potFmt(t) {
    let h = esc(t || '');
    h = h
      .replace(/【((?:[^【】]|【[^【】]*】)*)】/g, '<b class="ptbk">【$1】</b>')
      .replace(/「([^」]*)」/g, '<b class="ptqt">「$1」</b>')
      .replace(/『([^』]*)』/g, '<b class="ptqt">『$1』</b>');
    const lines = h
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);
    if (lines.length < 2 && !/^[①-⑳]/.test(lines[0] || '')) return h;
    return lines
      .map(l => {
        const m = l.match(/^([①-⑳]|\d+[.)])\s*(.*)$/);
        return m ? `<div class="pkl"><i>${m[1]}</i><span>${m[2]}</span></div>` : `<div class="pkl"><span>${l}</span></div>`;
      })
      .join('');
  }
  /* 12-21 슬라임 「역할 정도는 변경이 쉬웠으면 · 익스펜션이랑 전술도」: 시트에서 「바꾸기」로 고를 수 있는 포텐셜 묶음.
     slot = 시트의 칸이 이 묶음인지(이름 · 분류), row = 고를 후보인지(제작기 포텐셜 표 줄 [분류, 이름, 효과, 비고]). 빈 자리(역할 포텐셜 · 전술 포텐셜① · 익스펜션 : ○○)도 칸으로 친다 */
  const POT_SWAP = [
    { key: 'role', lab: '역할', slot: (n, k) => /^00\./.test(k) || n === '역할 포텐셜', row: r => /^00\.\d/.test(r[0]) && /역할/.test(r[0]) },
    { key: 'tac', lab: '전술', slot: (n, k) => /^12\./.test(k) || /^전술 포텐셜/.test(n), row: r => /^12\.\s*전술/.test(r[0]) },
    { key: 'exp', lab: '익스펜션', slot: n => /^익스펜션\s*:/.test(n), row: r => /^익스펜션\s*:/.test(r[1]) && !/○○/.test(r[1]) }
  ];
  const potSwapOf = p => (p ? POT_SWAP.find(g => g.slot(String(p.name || ''), String(p.kind || ''))) : null);
  /* 야생 전용 역할(【야생】)은 야생 시트에서만 후보로 */
  function potSwapRows(g, t) {
    const wildOnly = r => /【야생】/.test(String(r[2] || ''));
    return ((DB().maker || {}).pots || [])
      .filter(r => r && g.row(r) && (t.wild || !wildOnly(r)))
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  }
  function potSwapBtn(p, i) {
    const g = potSwapOf(p);
    return g ? `<button class="btn xs potsw" data-qsw="${i}" title="같은 묶음(${g.lab})의 다른 포텐셜로 바꾼다">${g.lab} 바꾸기</button>` : '';
  }
  /* 고른 줄로 칸을 바꾼다: 이름 · 분류 · 효과 글을 제작기 표 것으로, 옛 이름의 구문은 지우고, 역할이면 m.role 도 다시 */
  function potSwap(c, t, i) {
    const m = c.r.mons[UI.mid];
    const p = m && m.pots[i];
    const g = potSwapOf(p);
    if (!g || !t || !canEdit(c, t.id) || !window.OM_PICK) return;
    const rows = potSwapRows(g, t);
    if (!rows.length) return A().toast(`제작기 포텐셜 표에 ${g.lab} 후보가 없다`);
    const note = '시트의 이 칸만 바뀐다 (다음에 배틀로 보낼 때부터) · 제작기 시트는 그대로';
    window.OM_PICK.pot(rows, { title: `${m.name} — ${g.lab} 바꾸기`, cur: p.ph ? '' : p.name, note }, async r => {
      const src = c.r.mons[m.id] || m;
      const nm = JSON.parse(JSON.stringify(src));
      const old = nm.pots[i];
      const name = String(r[1]).replace(/『|』/g, '');
      if (old.name && nm.auto) delete nm.auto[String(old.name).replace(/『|』/g, '')];
      nm.pots[i] = Object.assign({}, old, { name, kind: r[0], eff: String(r[2] || '').replace(/<br\s*\/?>/gi, '\n'), ph: !!old.apt });
      if (g.key === 'role') nm.role = I().roleOf({ pots: nm.pots.map(x => (x && !x.ph ? x.name : '')) });
      const was = old.ph ? '(미정)' : old.name;
      if ((await putMon(m.id, src, nm)) && A().selfLog) A().selfLog(`${m.name} ${g.lab} 「${was}」 → 「${name}」 (시트)`);
      A().renderScene();
    });
  }
  function potCard(m, name, kind, eff, o) {
    o = o || {};
    const k = potKind(kind);
    const hue = POT_HUE[k.lab] || '#3fc7c0';
    return `<div class="potc${o.ph ? ' ph' : ''}${o.ex ? ' ex' : ''}" style="--ph:${hue}"><div class="poth"><span class="potk">${k.no ? `<em>${esc(k.no)}</em>` : ''}${k.lab ? `<span>${esc(k.lab)}</span>` : ''}</span><b class="potn">${o.kn ? qe(o.kn, esc(name)) : esc(name)}${o.ph ? ' <small>(미정)</small>' : ''}</b><span class="sp"></span>${name && !o.ph ? autoBtn(m, 'pot', name, false).replace('<div class="small" style="margin-top:2px">', '<div class="pota">') : ''}${QE && o.sw ? o.sw : ''}${QE && o.del ? `<button class="btn xs ghost danger potx" ${o.del} title="지우기">×</button>` : ''}</div>${o.ph ? '' : `<div class="pote">${o.ke ? qe(o.ke, potFmt(eff), 1) : potFmt(eff)}</div>`}</div>`;
  }
  /* 기술 조정 창: 이 포켓몬의 기술 하나만 타입 · 분류 · 위력 · 명중 · 범위 · 우선 · 효과를 바꾼다 (DB 는 그대로) */
  function moveAdj(m, i, st, done) {
    const mv = st || JSON.parse(JSON.stringify(m.moves[i]));
    const db = I().move(mv.name, !!mv.half);
    const diff = k => String(mv[k] ?? '') !== String(db[k] ?? '');
    const row = (lab, k, inp) =>
      `<label class="${diff(k) ? 'chg' : ''}"><span>${lab}${diff(k) ? ` <small>DB: ${esc(k === 'typeEn' ? S().typeKo(db[k]) : db[k] === 0 && k === 'acc' ? '필중' : (db[k] ?? '-'))}</small>` : ''}</span>${inp}</label>`;
    const md = A()
      .openModal(`<div class="mhead"><h2>기술 조정 — ${esc(mv.name)}</h2><span class="small dim">${esc(m.name)} 의 이 기술만 바뀐다 · 기술 DB 는 그대로</span><span class="sp"></span><button class="btn ghost" id="ma_x">닫기</button></div>
   <div class="madj">${row('타입', 'typeEn', `<span class="row" style="gap:6px"><span id="ma_ty">${typeChip(mv.typeEn)}</span><button class="btn xs" id="ma_tyb">타입 변경</button></span>`)}
    ${row('분류', 'cat', `<span class="seg" id="ma_cat">${['물리', '특수', '변화'].map(x => `<span class="${mv.cat === x ? 'on' : ''}" data-v="${x}">${x}</span>`).join('')}</span>`)}
    ${row('위력', 'pow', `<span class="row" style="gap:4px"><button class="btn xs ghost" data-st="pow" data-d="-10">−10</button><button class="btn xs ghost" data-st="pow" data-d="-5">−5</button><input type="number" class="n" id="ma_pow" value="${+mv.pow || 0}" min="0"><button class="btn xs ghost" data-st="pow" data-d="5">＋5</button><button class="btn xs ghost" data-st="pow" data-d="10">＋10</button></span>`)}
    ${row('명중', 'acc', `<span class="row" style="gap:4px"><input type="number" class="n" id="ma_acc" value="${+mv.acc || 0}" min="0" max="100"><label class="small"><input type="checkbox" id="ma_sure" ${+mv.acc ? '' : 'checked'}> 필중</label></span>`)}
    ${row('범위', 'range', `<input type="text" id="ma_rng" value="${esc(mv.range || '')}" list="ma_rl" style="width:120px"><datalist id="ma_rl">${['1체', '자진', '상대 전체', '전체', '아군 1체', '아군 전체', '랜덤 1체', '필드'].map(x => `<option value="${x}">`).join('')}</datalist>`)}
    ${row('우선', 'prio', `<span class="row" style="gap:4px"><button class="btn xs ghost" data-st="prio" data-d="-1">−</button><input type="number" class="n xs" id="ma_prio" value="${+mv.prio || 0}"><button class="btn xs ghost" data-st="prio" data-d="1">＋</button></span>`)}
    ${row('효과', 'eff', `<textarea id="ma_eff" rows="4">${esc(mv.eff || '')}</textarea>`)}</div>
   <div class="row" style="margin-top:10px"><button class="btn sm ghost" id="ma_db" ${mv.adj ? '' : 'disabled'}>DB 값으로 되돌리기</button><span class="sp"></span><button class="btn pri" id="ma_ok">저장</button></div>`);
    md.classList.add('pkmodal');
    const rd = () => {
      const g = id => md.querySelector('#' + id);
      mv.pow = Math.max(0, +g('ma_pow').value || 0);
      mv.acc = g('ma_sure').checked ? 0 : Math.max(0, Math.min(100, +g('ma_acc').value || 0));
      mv.range = g('ma_rng').value.trim();
      mv.prio = Math.round(+g('ma_prio').value || 0);
      mv.eff = g('ma_eff').value;
      const c = md.querySelector('#ma_cat .on');
      if (c) mv.cat = c.dataset.v;
    };
    md.querySelector('#ma_x').onclick = () => A().closeModal();
    md.querySelectorAll('#ma_cat [data-v]').forEach(
      b =>
        (b.onclick = () => {
          md.querySelectorAll('#ma_cat [data-v]').forEach(x => x.classList.toggle('on', x === b));
        })
    );
    md.querySelectorAll('[data-st]').forEach(
      b =>
        (b.onclick = () => {
          const el = md.querySelector('#ma_' + b.dataset.st);
          el.value = Math.max(b.dataset.st === 'pow' ? 0 : -7, (+el.value || 0) + +b.dataset.d);
        })
    );
    md.querySelector('#ma_tyb').onclick = () => {
      rd();
      window.OM_PICK.types([mv.typeEn], { title: mv.name + ' — 기술 타입', max: 1, orig: [db.typeEn], note: '이 포켓몬의 이 기술만 바뀐다.' }, nt => {
        const ty = (nt || [])[0];
        if (ty) {
          mv.typeEn = ty;
          mv.type = S().typeKo(ty);
        }
        moveAdj(m, i, mv, done);
      });
    };
    md.querySelector('#ma_db').onclick = () => {
      if (!confirm('DB 값으로 되돌릴까?')) return;
      A().closeModal();
      done(db);
    };
    md.querySelector('#ma_ok').onclick = () => {
      rd();
      const keys = ['typeEn', 'cat', 'pow', 'acc', 'range', 'prio', 'eff'];
      mv.adj = keys.some(k => String(mv[k] ?? '') !== String(db[k] ?? '')) ? 1 : 0;
      if (!mv.adj) delete mv.adj;
      A().closeModal();
      done(mv);
    };
  }
  function openIe(q) {
    if (q.classList.contains('ieon')) return;
    const [, k] = q.dataset.ie.split(':');
    const c = ctx();
    const t0 = c.r.trainers[UI.tid];
    if (!t0 || !canEdit(c, t0.id)) return;
    const get = t =>
      k === 'memo'
        ? t.memo || ''
        : k.startsWith('detail_')
          ? (t.detail || {})[k.slice(7)] || ''
          : k.startsWith('uniq_')
            ? ((t.unique || [])[+k.split('_')[2]] || {})[k.split('_')[1]] || ''
            : '';
    const cur = get(t0);
    const ml = q.hasAttribute('data-ml');
    const inp = document.createElement(ml ? 'textarea' : 'input');
    if (!ml) inp.type = 'text';
    inp.value = cur;
    inp.className = 'iein';
    if (ml) inp.rows = Math.min(16, Math.max(3, cur.split('\n').length + 1));
    q.classList.add('ieon');
    q.innerHTML = '';
    q.appendChild(inp);
    const hint = document.createElement('div');
    hint.className = 'iehint';
    hint.textContent = ml ? 'Ctrl+Enter 저장 · Esc 취소 · 밖을 누르면 저장' : 'Enter 저장 · Esc 취소';
    q.appendChild(hint);
    inp.focus();
    if (!ml) inp.select();
    else inp.setSelectionRange(cur.length, cur.length);
    let done = false;
    const fin = async save => {
      if (done) return;
      done = true;
      const v = inp.value;
      inp.onblur = null;
      if (document.activeElement === inp) inp.blur();
      if (save && v !== cur) {
        const src = ctx().r.trainers[UI.tid];
        if (src) {
          const nt = JSON.parse(JSON.stringify(src));
          applyTr(nt, k, v);
          await putTr(src.id, src, nt);
        }
      }
      A().renderScene();
    };
    inp.onkeydown = ev => {
      if (ev.isComposing) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        fin(false);
      } else if (ev.key === 'Enter' && (!ml || ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        fin(true);
      }
    };
    inp.onblur = () => fin(true);
    inp.onclick = ev => ev.stopPropagation();
  }
  function rankPick(k) {
    const c = ctx();
    const t = c.r.trainers[UI.tid];
    if (!t || !canEdit(c, t.id)) return;
    const cur = (t.ranks || {})[k] || '';
    const L = RK_LIST.includes(cur) || !cur ? RK_LIST : [...RK_LIST, cur];
    const md = A()
      .openModal(`<div class="mhead"><h2>${esc(t.name)} — ${k} 랭크</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   ${k === '육성' ? '<div class="small dim" style="margin-bottom:8px">육성은 기본 레벨과 알까기 횟수를 정한다.</div>' : k === '지시' ? '<div class="small dim" style="margin-bottom:8px">지시를 바꾸면 지령 · 명령 계열도 다시 맞춘다.</div>' : ''}
   <div class="rkp">${['', ...L].map(r => `<button type="button" class="${r === cur ? 'on' : ''}" data-r="${r}" style="--rc:${RK_COL[(r || '-')[0]] || '#555'}">${r || '없음'}${k === '육성' && r ? `<small>Lv ${S().baseLevel(r)}</small>` : ''}</button>`).join('')}</div>`);
    md.classList.add('pkmodal');
    md.querySelector('[data-x]').onclick = () => A().closeModal();
    md.querySelectorAll('[data-r]').forEach(
      b =>
        (b.onclick = async () => {
          const src = ctx().r.trainers[UI.tid];
          const nt = JSON.parse(JSON.stringify(src));
          applyTr(nt, 'rank_' + k, b.dataset.r);
          A().closeModal();
          await putTr(src.id, src, nt);
          A().renderScene();
        })
    );
  }
  /* 10-21 망령: 한눈 정보 창 — 레벨 보정 · 성별 · 테라 · 알그룹 (성장 탭까지 안 가고) */
  function factEdit(mid, focus, keep) {
    const c = ctx();
    const m0 = c.r.mons[mid];
    if (!m0) return;
    const t = c.r.trainers[m0.tid] || c.r.trainers[UI.tid];
    if (!t || !canEdit(c, t.id)) return;
    const st = keep || {
      dist: +m0.dist || 0,
      gender: m0.gender || '-',
      teraEn: m0.teraEn && m0.teraEn !== '-' ? m0.teraEn : '-',
      egg: (m0.egg || []).filter(x => x && x !== '-').slice(0, 2)
    };
    const EGGS = String(((DB().const || {}).lists || {}).list_group_egg || '')
      .split(',')
      .map(x => x.trim())
      .filter(x => x && x !== '-');
    const base = S().baseLevel((t.ranks || {})['육성']);
    const lim = (t.base || {})['분배레벨'];
    const others = Object.values(c.r.mons)
      .filter(x => x.tid === t.id && x.id !== mid)
      .reduce((a, x) => a + (+x.dist || 0), 0);
    const tchip = en => (en && en !== '-' ? typeChip(en) : '<span class="small dim">없음</span>');
    const md = A()
      .openModal(`<div class="mhead"><h2>${esc(m0.name)} — 한눈 정보</h2><span class="small dim">레벨 보정 · 성별 · 테라 · 알그룹</span><span class="sp"></span><button class="btn ghost" id="pf_x">닫기</button></div>
   <div class="madj pfe">
    <label data-pf="lv"><span>레벨 <small>기본 ${base} · 육성 ${esc((t.ranks || {})['육성'] || '-')}</small></span><span class="row" style="gap:4px;flex-wrap:wrap"><b class="pfelv" id="pf_lv"></b><span class="sp"></span><button class="btn xs ghost" data-d="-5">−5</button><button class="btn xs ghost" data-d="-1">−1</button><input type="number" class="n xs" id="pf_dist" value="${st.dist}" title="보정 (분배레벨)"><button class="btn xs ghost" data-d="1">＋1</button><button class="btn xs ghost" data-d="5">＋5</button></span></label>
    <div class="small dim pfesub" id="pf_sum"></div>
    <label data-pf="gender"><span>성별</span><span class="seg" id="pf_g">${['♂', '♀', '-'].map(x => `<span data-v="${x}" class="${st.gender === x ? 'on' : ''}">${x === '-' ? '없음' : x}</span>`).join('')}</span></label>
    <label data-pf="tera"><span>테라 타입</span><span class="row" style="gap:6px"><span id="pf_tc"></span><button class="btn xs" id="pf_tb">테라 변경</button><button class="btn xs ghost" id="pf_t0">없음</button></span></label>
    <label data-pf="egg"><span>알그룹 <small>최대 2개 · 누른 순서</small></span><span class="pfeg">${EGGS.map(x => `<button type="button" class="btn xs ghost" data-eg="${esc(x)}">${esc(x)}<i></i></button>`).join('')}</span></label>
   </div>
   <div class="row" style="margin-top:10px"><button class="btn sm ghost" id="pf_base">종족치 변경</button><button class="btn sm ghost" id="pf_hatch">🥚 알까기</button><span class="sp"></span><button class="btn pri" id="pf_ok">저장</button></div>`);
    md.classList.add('pkmodal');
    const g = id => md.querySelector('#' + id);
    const draw = () => {
      st.dist = Math.round(+g('pf_dist').value || 0);
      g('pf_lv').textContent = 'Lv ' + (base + st.dist);
      g('pf_sum').innerHTML =
        `분배레벨 합 <b>${others + st.dist}</b> / ${esc(String(lim ?? '-'))}${lim != null && lim !== '' && others + st.dist > +lim ? ' <span style="color:var(--red)">· 넘었다</span>' : ''}`;
      md.querySelectorAll('[data-eg]').forEach(b => {
        const i = st.egg.indexOf(b.dataset.eg);
        b.classList.toggle('on', i >= 0);
        b.querySelector('i').textContent = i >= 0 ? String(i + 1) : '';
      });
      g('pf_tc').innerHTML = tchip(st.teraEn);
    };
    md.querySelectorAll('[data-d]').forEach(
      b =>
        (b.onclick = e => {
          e.preventDefault();
          g('pf_dist').value = (+g('pf_dist').value || 0) + +b.dataset.d;
          draw();
        })
    );
    g('pf_dist').oninput = draw;
    md.querySelectorAll('#pf_g [data-v]').forEach(
      b =>
        (b.onclick = e => {
          e.preventDefault();
          st.gender = b.dataset.v;
          md.querySelectorAll('#pf_g [data-v]').forEach(x => x.classList.toggle('on', x === b));
        })
    );
    md.querySelectorAll('[data-eg]').forEach(
      b =>
        (b.onclick = e => {
          e.preventDefault();
          const x = b.dataset.eg;
          const i = st.egg.indexOf(x);
          if (i >= 0) st.egg.splice(i, 1);
          else {
            if (st.egg.length >= 2) st.egg.shift();
            st.egg.push(x);
          }
          draw();
        })
    );
    const save = async () => {
      draw();
      const src = ctx().r.mons[mid] || m0;
      const nm = JSON.parse(JSON.stringify(src));
      nm.dist = st.dist;
      nm.gender = st.gender;
      nm.teraEn = st.teraEn;
      nm.tera = st.teraEn === '-' ? '-' : S().typeKo(st.teraEn);
      nm.egg = [...st.egg, '-', '-'].slice(0, 2);
      recalc(nm, t);
      await putMon(mid, src, nm);
      A().renderScene();
    };
    g('pf_t0').onclick = e => {
      e.preventDefault();
      st.teraEn = '-';
      draw();
    };
    g('pf_tb').onclick = e => {
      e.preventDefault();
      draw();
      window.OM_PICK.types(
        st.teraEn === '-' ? [] : [st.teraEn],
        { title: m0.name + ' — 테라 타입', max: 1, note: '테라스탈 했을 때의 타입.' },
        nt => {
          st.teraEn = (nt || [])[0] || '-';
          factEdit(mid, 'tera', st);
        }
      );
    };
    g('pf_x').onclick = () => A().closeModal();
    g('pf_base').onclick = async () => {
      await save();
      A().closeModal();
      const m = ctx().r.mons[mid];
      window.OM_PICK.base(m.base, { title: m.name + ' — 종족치 변경', lv: m.lv, iv: m.iv, ev: m.ev }, async nb => {
        const src = ctx().r.mons[mid];
        const nm = JSON.parse(JSON.stringify(src));
        nm.base = nb;
        recalc(nm, t);
        await putMon(mid, src, nm);
        A().renderScene();
      });
    };
    g('pf_hatch').onclick = async () => {
      await save();
      A().closeModal();
      openHatch(mid);
    };
    g('pf_ok').onclick = async () => {
      await save();
      A().closeModal();
    };
    draw();
    if (focus) {
      const r = md.querySelector(`[data-pf="${focus}"]`);
      if (r) r.classList.add('chg');
    }
  }
  /* 10-21 망령: 종족치 · 특성 · 소지품 (보기) — 랭크 색 · 막대 · 카드 */
  const RK_COL = { S: '#ff5c8a', A: '#ffb340', B: '#5fd38d', C: '#4aa3ff', D: '#9a9aa6', E: '#7a7a84', F: '#6b6b74' };
  function statBlock(m, QE) {
    const tot = m.base.reduce((a, b) => a + (+b || 0), 0);
    return `<div class="stb-h"><span class="dim">종족치</span><b>합 ${tot}</b><span class="sp"></span>${QE ? '<button class="btn xs" data-qpk="base" title="랭크 한 단계씩 ▲▼ 또는 수치 입력">종족치 변경</button>' : ''}</div>
   <div class="stb ${QE ? 'qe' : ''}" ${QE ? 'data-qpk="base" title="눌러서 종족치 바꾸기"' : ''}>${m.stats
     .map((v, i) => {
       const r = String(m.ranks[i] || '');
       const col = RK_COL[r.replace(/^A{2}/, 'S')[0]] || '#9a9aa6';
       const pct = Math.max(4, Math.min(100, ((+m.base[i] || 0) / 180) * 100));
       return `<div class="stc2" style="--rc:${col}"><div class="stc2h"><small>${STATS_KO[i]}</small><b>${esc(r || '-')}</b></div><div class="stc2b"><i style="width:${pct}%"></i></div><div class="stc2n"><span>${m.base[i]}</span><em>실수치 ${v}</em></div></div>`;
     })
     .join('')}</div>`;
  }
  function kiCards(m, QE) {
    const card = (lab, kind, name, effH, btns) =>
      `<div class="kic ${kind}"><div class="kih"><span class="kit">${lab}</span>${kind === 'item' ? MK_ITEMICON.html(name) : ''}${QE ? `<b class="kin qe" data-qdb="${kind === 'trait' ? 'trait' : 'item'}" title="눌러서 DB 에서 골라 바꾸기">${esc(name || '없음')}</b>` : `<b class="kin">${esc(name || '없음')}</b>`}<span class="sp"></span>${QE ? btns : ''}</div>${name ? `<div class="kie dbmini">${effH}</div>` : ''}${name ? `<div class="kif">${autoBtn(m, kind, name, false).replace('<div class="small" style="margin-top:2px">', '<div>')}</div>` : ''}</div>`;
    return `<div class="kig">${card('특성', 'trait', m.ability, window.OM_DB_UI.effectHtml('trait', m.ability) || `<span class="small dim">${esc(m.abilityEff || '')}</span>`, '<button class="btn xs" data-qdb="trait">특성 변경</button>')}${card('소지품', 'item', m.item, window.OM_DB_UI.effectHtml('item', m.item) || `<span class="small dim">${esc(m.itemEff || '')}</span>`, `<button class="btn xs" data-qdb="item">${m.item ? '바꾸기' : '착용'}</button>${m.item ? '<button class="btn xs ghost" data-qitem0>떼기</button>' : ''}`)}${spentHtml(m, QE)}${itemsXHtml(m, QE)}</div>`;
  }
  /* 01-04: 배틀에서 다 쓴 소지품(itemSpent) — 휴식의 「소지품 다시 끼기」나 여기서 바로 돌아온다 */
  const spentHtml = (m, QE) =>
    m.item || !m.itemSpent
      ? ''
      : `<div class="kic item x"><div class="kih"><span class="kit">다 쓴 소지품</span>${MK_ITEMICON.html(m.itemSpent.item)}<b class="kin dim"><s>${esc(m.itemSpent.item)}</s></b><span class="sp"></span>${QE ? '<button class="btn xs" data-qitemback title="휴식을 기다리지 않고 바로 다시 낀다">다시 끼기</button>' : ''}</div><div class="small dim">휴식에서 「소지품 다시 끼기」를 받으면 돌아온다</div></div>`;
  /* 소지품 2 · 3번 칸 (10-24 망령): 기본 1칸 · 조건에 따라 최대 3칸 — 칸 추가 · 지우기 · 바꾸기 */
  function itemsXHtml(m, QE) {
    const X = m.items2 || [];
    return (
      X.map(
        (x, k) =>
          `<div class="kic item x"><div class="kih"><span class="kit">소지품 ${k + 2}</span>${MK_ITEMICON.html(x.item)}${QE ? `<b class="kin qe" data-qx="${k}" title="눌러서 DB 에서 골라 바꾸기">${esc(x.item || '없음')}</b>` : `<b class="kin">${esc(x.item || '없음')}</b>`}<span class="sp"></span>${QE ? `<button class="btn xs" data-qx="${k}">${x.item ? '바꾸기' : '착용'}</button><button class="btn xs ghost danger" data-qxdel="${k}" title="이 칸 지우기" aria-label="소지품 ${k + 2}번 칸 지우기">×</button>` : ''}</div>${x.item ? `<div class="kie dbmini">${window.OM_DB_UI.effectHtml('item', x.item) || `<span class="small dim">${esc(x.itemEff || '')}</span>`}</div>` : ''}</div>`
      ).join('') +
      (QE && X.length < 2
        ? `<button type="button" class="btn sm ghost kiadd" data-qxadd title="조건에 따라 소지품을 2 · 3개까지 지닐 수 있다">＋ 소지품 칸 <span class="dim">(${1 + X.length}/3)</span></button>`
        : '')
    );
  }
  /* 전용 포텐셜 목록: excl(첫째) + exclX(나머지) — 편집 모드는 빈 칸이라도 하나 보여 준다 */
  function exclList(m) {
    const L = [];
    if (m.excl) L.push({ name: m.excl.name || '', eff: m.excl.eff || '' });
    for (const x of m.exclX || []) if (x) L.push({ name: x.name || '', eff: x.eff || '' });
    return L;
  }
  /* 자동화 구문 버튼: 레디메이드 자동 / 이 포켓몬의 구문 / 없음 */
  function uniqAutoBtn(u, i) {
    const K = window.OM_FX;
    if (!K) return '';
    const has = u.auto && u.auto.ops && u.auto.ops.length;
    const base = K.rm(u.name);
    const rmHas = base && base.ops && base.ops.length && !base.manual;
    return `<div class="small" style="margin-top:2px"><button class="btn xs ${has ? 'pri' : rmHas ? '' : 'ghost'}" data-uauto="${i}" title="${esc(has ? K.unparse(u.auto.ops).join(' / ') : rmHas ? '레디메이드 자동: ' + K.unparse(base.ops).join(' / ') : '자동화 없음 — 구문을 써 넣을 수 있다')}">${has ? '구문 ✓' : rmHas ? '자동' : '구문'}</button></div>`;
  }
  function autoBtn(m, kind, name, E) {
    const K = window.OM_FX;
    if (!K) return '';
    const own = (m.auto || {})[String(name).replace(/『|』/g, '')];
    const base = K.autoOf(Object.assign({}, m, { auto: {} }), kind, name);
    const has = own && own.ops && own.ops.length;
    const rmHas = base && base.ops && base.ops.length && !base.manual;
    return `<div class="small" style="margin-top:2px"><button class="btn xs ${has ? 'pri' : rmHas ? '' : 'ghost'}" data-auto="${esc(kind)}" data-name="${esc(name)}" title="${esc(has ? K.unparse(own.ops).join(' / ') : rmHas ? '레디메이드 자동: ' + K.unparse(base.ops).join(' / ') : '자동화 없음 — 구문을 써 넣을 수 있다')}">${has ? '구문 ✓' : rmHas ? '자동' : '구문'}</button></div>`;
  }
  function battleTab(c, t, mons, E) {
    const OO = window.OM_ORDERS;
    const inB = !!((A().ST.state.battle || {}).trainers || {})[t.id];
    return `<div class="spanel two"><div><div class="sh">명령·지령 <span class="note">4식 6령 — 맵툴 trainer_mgr 와 같은 표</span></div>
    <div id="opanel">${OO.panel(t, E)}</div></div>
   <div><div class="sh">배틀</div><div class="small dim" style="margin-bottom:8px">${inB ? '지금 배틀에 들어가 있다. 시트를 고쳤으면 다시 보내야 반영된다 (HP·상태는 배틀 쪽이 따로).' : '배틀 씬으로 보내면 이 시트의 레벨·개체값·기술이 그대로 들어간다.'}</div>
    ${c.gm || (t.id === A().ST.seat && ((A().ST.state.rp || {}).plBattle !== false || (A().ST.state.rp || {}).seatOwn === true)) ? `<div class="row"><button class="btn" data-act="tobattle" data-tid="${t.id}" data-side="left">좌측 진영으로</button><button class="btn" data-act="tobattle" data-tid="${t.id}" data-side="right">우측 진영으로</button></div>` : '<div class="dim small">보내기는 GM 이 한다.</div>'}
    <div class="sh" style="margin-top:14px">파티 순서</div><div class="small dim">첫 칸이 파트너(대표 각성체).</div>
    ${E ? `<ol class="porder">${mons.map((m, i) => `<li>${esc(m.name)} <button class="btn xs ghost" data-act="mvup" data-i="${i}">↑</button><button class="btn xs ghost" data-act="mvdn" data-i="${i}">↓</button> <label class="small"><input type="checkbox" data-me-partner="${m.id}" ${m.partner ? 'checked' : ''}> 파트너</label></li>`).join('')}</ol>` : `<ol class="porder">${mons.map(m => `<li>${esc(m.name)}${m.partner ? ' <span class="tag">파트너</span>' : ''}</li>`).join('')}</ol>`}</div></div>`;
  }

  /* ---------- 편집 바인딩 (변경 즉시 저장) ---------- */
  let saveT = null;
  const pending = { tr: null, mon: null, tr0: null, mon0: null, g0: null };
  let flushRef = null;
  function bindEdits(el, c) {
    const t = c.r.trainers[UI.tid];
    if (!t || !UI.edit || !canEdit(c, t.id)) return;
    const m = c.r.mons[UI.mid];
    const queue = () => {
      clearTimeout(saveT);
      saveT = setTimeout(flush, 500);
    };
    flushRef = flush;
    el.querySelectorAll('[data-te]').forEach(inp =>
      inp.addEventListener('input', () => {
        if (!pending.tr) {
          pending.tr0 = JSON.parse(JSON.stringify(t));
          pending.tr = JSON.parse(JSON.stringify(t));
        }
        const nt = pending.tr;
        applyTr(nt, inp.dataset.te, inp.value);
        queue();
      })
    );
    const op = el.querySelector('#opanel');
    if (op)
      window.OM_ORDERS.bind(
        op,
        () => pending.tr || c.r.trainers[UI.tid],
        async nt => {
          const src = pending.tr0 || c.r.trainers[UI.tid];
          pending.tr = null;
          pending.tr0 = null;
          await putTr(nt.id, src, nt);
          A().renderScene();
        }
      );
    if (m) {
      el.querySelectorAll('[data-me]').forEach(inp =>
        inp.addEventListener('input', () => {
          if (!pending.mon) {
            pending.mon0 = JSON.parse(JSON.stringify(m));
            pending.mon = JSON.parse(JSON.stringify(m));
          }
          const nm = pending.mon;
          applyMon(nm, inp.dataset.me, inp.value, t);
          queue();
          if (inp.dataset.me === 'item' && A().itemBanWhy) {
            const w = A().itemBanWhy(nm, inp.value);
            if (w) A().toast(w);
          }
        })
      );
      el.querySelectorAll('[data-db]').forEach(
        bt =>
          (bt.onclick = () => {
            const k = bt.dataset.meTarget;
            const inp = el.querySelector(`[data-me="${k}"]`);
            window.OM_DB_UI.open({
              kind: bt.dataset.db,
              sel: inp.value,
              q: '',
              pick: async name => {
                if (k === 'item' && name !== (m.item || '') && A().itemOk && !A().itemOk(m, name)) return;
                const src = c.r.mons[m.id] || m;
                const was = src.item || '';
                const nm = JSON.parse(JSON.stringify(src));
                applyMon(nm, k, name, t);
                if ((await putMon(m.id, src, nm)) && k === 'item' && A().selfLog && was !== name)
                  A().selfLog(`${m.name} 소지품 → 「${name}」 (시트)`);
                A().renderScene();
              }
            });
          })
      );
      el.querySelectorAll('[data-noord]').forEach(cb =>
        cb.addEventListener('change', async () => {
          await A().set(['roster', 'mons', cb.dataset.noord, 'noOrd'], cb.checked);
        })
      );
      el.querySelectorAll('[data-me-partner]').forEach(cb =>
        cb.addEventListener('change', async () => {
          const mid = cb.dataset.mePartner;
          await A().set(['roster', 'mons', mid, 'partner'], cb.checked);
        })
      );
      const addMove = async n => {
        if (!n) return;
        if (!(DB().moves || {})[n] && !confirm(`「${n}」은 기술 DB에 없다. 그래도 넣을까?`)) return;
        const src = c.r.mons[UI.mid];
        const nm = JSON.parse(JSON.stringify(src));
        nm.moves = nm.moves.filter(x => x.name !== '발버둥' || nm.moves.length > 1);
        nm.moves.push(I().move(n, false));
        await putMon(UI.mid, src, nm);
      };
      const am = $('#addmove', el);
      if (am)
        am.addEventListener('keydown', async e => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault();
          addMove(am.value.trim());
        });
      const amd = $('#addmovedb', el);
      if (amd) amd.onclick = () => window.OM_DB_UI.open({ kind: 'move', sel: am.value.trim(), pick: n => addMove(n) });
      el.querySelectorAll('[data-mvdb]').forEach(b => (b.onclick = () => window.OM_DB_UI.open({ kind: 'move', sel: b.dataset.mvdb })));
    }
    el.querySelectorAll('[data-mg]').forEach(inp =>
      inp.addEventListener('input', () => {
        const mid = inp.dataset.mid;
        const src = c.r.mons[mid];
        if (!src) return;
        pending.g = pending.g || {};
        pending.g0 = pending.g0 || {};
        if (!pending.g[mid]) {
          pending.g0[mid] = JSON.parse(JSON.stringify(src));
          pending.g[mid] = JSON.parse(JSON.stringify(src));
        }
        const nm = pending.g[mid];
        const [k] = inp.dataset.mg.split('_');
        if (k === 'dist') nm.dist = +inp.value || 0;
        recalc(nm, t);
        queue();
      })
    );
    async function flush() {
      const jobs = [];
      if (pending.tr) {
        jobs.push(putTr(pending.tr.id, pending.tr0, pending.tr));
        pending.tr = null;
        pending.tr0 = null;
      }
      if (pending.mon) {
        jobs.push(putMon(pending.mon.id, pending.mon0, pending.mon));
        pending.mon = null;
        pending.mon0 = null;
      }
      if (pending.g) {
        for (const mid in pending.g) jobs.push(putMon(mid, (pending.g0 || {})[mid], pending.g[mid]));
        pending.g = null;
        pending.g0 = null;
      }
      await Promise.all(jobs);
    }
  }
  function applyTr(t, k, v) {
    if (k === 'name') t.name = v;
    else if (k === 'image') {
      if (v) t.image = v;
    } else if (k === 'memo') t.memo = v;
    else if (k.startsWith('rank_')) {
      t.ranks = t.ranks || {};
      t.ranks[k.slice(5)] = v;
    } else if (k.startsWith('detail_')) {
      t.detail = t.detail || {};
      t.detail[k.slice(7)] = v;
    } else if (k === 'orderStyle') t.orderStyle = +v;
    else if (k === 'commandStyle') {
      t.commandStyle = +v;
      t.orderStyle = window.OM_ORDERS.tordOf(+v);
    }
    if (k === 'rank_지시') {
      const rs = window.OM_ORDERS.resync(t);
      if (rs) {
        Object.assign(t, rs);
        A().toast(`지시 ${v} → 지령·명령 계열을 다시 맞췄다`);
      }
    } else if (k.startsWith('uniq_')) {
      const [, f, i] = k.split('_');
      t.unique = t.unique || [];
      t.unique[+i] = t.unique[+i] || { name: '', eff: '' };
      t.unique[+i][f] = v;
    }
  }
  function applyMon(m, k, v, t) {
    if (k === 'name') m.name = v;
    else if (k === 'image') {
      if (v) m.image = v;
    } else if (k === 'memo') m.memo = v;
    else if (k === 'sheetHp') m.sheetHp = Math.max(0, Math.min(m.hp.max, +v || 0));
    else if (k === 't1' || k === 't2' || k === 't3') {
      m.typesKo[+k[1] - 1] = v;
      m.types = m.typesKo.map(S().typeEn);
    } else if (k === 'tera') {
      m.tera = v;
      m.teraEn = v === '-' ? '-' : S().typeEn(v);
    } else if (k === 'gender') m.gender = v;
    else if (k === 'ability') {
      m.ability = v;
      const a = (DB().traits || {})[v] || {};
      m.abilityEff = String(a.multi || a.single || '').replace(/<br\s*\/?>/gi, '\n');
    } else if (k === 'item') {
      m.item = v;
      const it = (DB().items || {})[v] || {};
      m.itemEff = String(it.eff || '');
      delete m.itemSpent;
    } else if (k.startsWith('base_')) {
      m.base[+k.slice(5)] = +v || 0;
      recalc(m, t);
    } else if (k.startsWith('pot_')) {
      const [, f, i] = k.split('_');
      m.pots[+i] = m.pots[+i] || { name: '', kind: '', eff: '' };
      m.pots[+i][f] = v;
      if (f === 'name') m.pots[+i].ph = false;
    } else if (k.startsWith('exclx_')) {
      const [, f, i] = k.split('_');
      m.exclX = m.exclX || [];
      m.exclX[+i] = m.exclX[+i] || { name: '', eff: '' };
      m.exclX[+i][f] = v;
    } else if (k === 'excl_name') {
      m.excl = m.excl || { name: '', eff: '' };
      m.excl.name = v;
    } else if (k === 'excl_eff') {
      m.excl = m.excl || { name: '', eff: '' };
      m.excl.eff = v;
    }
  }
  function recalc(m, t) {
    m.lv = S().levelOf(t, m);
    m.stats = S().statsOf(m.base, m.iv, m.ev, m.lv);
    {
      const raw = m.stats.slice();
      (m.statCp || []).forEach((j, i) => {
        if (j != null && j !== '' && i > 0) m.stats[i] = raw[+j];
      });
      (m.statAdd || []).forEach((v, i) => {
        if (+v) m.stats[i] = Math.max(1, m.stats[i] + +v);
      });
    }
    /* 11-02: 제작기 시트 실수치 보정 */ m.ranks = m.base.map(S().gradeOf);
    const oldMax = m.hp.max;
    m.hp.max = m.stats[0];
    if (m.sheetHp == null || m.sheetHp >= oldMax) m.sheetHp = m.hp.max;
    else m.sheetHp = Math.min(m.sheetHp, m.hp.max);
    m.hp.cur = Math.min(m.hp.cur, m.hp.max);
  }

  /* ---------- 동작 ---------- */
  async function action(d) {
    if ((pending.tr || pending.mon || pending.g) && flushRef) {
      clearTimeout(saveT);
      await flushRef();
    }
    const c = ctx();
    const t = c.r.trainers[UI.tid];
    switch (d.act) {
      case 'import':
        return openImport();
      case 'sfolders':
        return openFolders();
      case 'newtr': {
        const id = 't' + rnd(7);
        const nt = {
          id,
          name: '새 트레이너',
          image: '',
          ranks: { 육성: 'C', 지시: 'C', 통솔: 'C', 능력: 'C' },
          base: {},
          detail: {},
          unique: [],
          pids: [],
          solo: false,
          ord: Object.keys(c.r.trainers).length,
          src: 'new'
        };
        await A().set(['roster', 'trainers', id], nt);
        UI.tid = id;
        UI.edit = true;
        A().renderScene();
        return;
      }
      case 'tpriv': {
        if (!canEdit(c, t.id)) return;
        const v = !t.priv;
        await A().set(['roster', 'trainers', t.id, 'priv'], v);
        A().toast(v ? `「${t.name}」 비공개 — 주인과 GM 만 본다` : `「${t.name}」 공개 — 같은 방 코드의 파티원도 본다`);
        A().renderScene();
        return;
      }
      case 'toggleedit':
        UI.edit = !UI.edit;
        UI.quick = false;
        A().renderScene();
        return;
      case 'hatch':
        return openHatch(d.mid);
      case 'stands':
        return window.OM_RP_UI.openStands(t.id);
      case 'mstands':
        return window.OM_RP_UI.openStands('pm:' + d.mid);
      case 'pcard':
        return openCard(c.r.mons[d.mid], t && t.name);
      case 'refresh':
        return refreshFromMaker(d.tid);
      case 'syncall':
        return syncAll(UI.syncIds || []);
      case 'restmgr':
        return window.OM_REST && window.OM_REST.openDialog();
      case 'deltr':
        if (!c.gm && t.id !== c.seat) return A().toast('내 시트만 지울 수 있다');
        if (!confirm(`${t.name} 와 파티를 로스터에서 지울까?`)) return;
        /* GM 도 좌석처럼 하나씩 지운다 — 로스터를 통째로 쓰면 그 사이 남이 고친 시트가 지워진다 (점검 2-4) */
        {
          for (const id of t.pids || []) if (c.r.mons[id]) await A().set(['roster', 'mons', id], null);
          await A().set(['roster', 'trainers', t.id], null);
        }
        if (!c.gm)
          try {
            await A().set(['pub', t.id, 'gone'], Date.now());
          } catch (e) {} /* GM 화면이 보고 관계도 노드 · 화자 폴더를 지운다 */
        if (c.gm && A().cleanupTrainer) {
          const n = await A().cleanupTrainer(t.id);
          if (n) A().toast(`${t.name} — 관계도 노드 · 화자 폴더도 같이 지웠다`);
        } /* 10-24 망령: 따라 생긴 관계도 노드 · 화자 폴더도 (좌석이 지우면 GM 화면이 대신) */
        UI.tid = '';
        A().renderScene();
        return;
      case 'uqfill': {
        if (!t || !canEdit(c, t.id)) return;
        await A().set(['roster', 'trainers', t.id, 'uUses'], null);
        A().toast(`${t.name} — 고유 횟수를 채웠다`);
        return;
      }
      case 'pheal': {
        const m = c.r.mons[UI.mid];
        if (!m || !canEdit(c, m.tid)) return;
        const nm = JSON.parse(JSON.stringify(m));
        nm.sheetHp = nm.hp.max;
        delete nm.sheetStates;
        delete nm.potUses;
        delete nm.abUses;
        await putMon(UI.mid, m, nm);
        A().toast(`${m.name} 회복 — HP 가득 · 상태 풀림 · 포텐셜 횟수 채움`);
        return;
      }
      case 'addmon': {
        if (!t || !canEdit(c, t.id)) return;
        const id = 'm' + rnd(7);
        const nm = I().pokemon(
          { id, data: { data: { id, name: '새 포켓몬', t1: '노말', base: ['50', '50', '50', '50', '50', '50'], moves: [] } } },
          t
        );
        nm.src = 'new';
        await A().set(['roster', 'mons', id], nm);
        await A().set(['roster', 'trainers', t.id, 'pids'], [...(t.pids || []), id]);
        UI.mid = id;
        A().renderScene();
        return;
      }
      case 'delmon': {
        const m = c.r.mons[d.mid];
        if (!m || !confirm(`${m.name} 을 지울까?`)) return;
        await A().set(
          ['roster', 'trainers', t.id, 'pids'],
          (t.pids || []).filter(x => x !== d.mid)
        );
        await A().set(['roster', 'mons', d.mid], null);
        UI.mid = '';
        A().renderScene();
        return;
      }
      case 'delmove': {
        const m = c.r.mons[UI.mid];
        const nm = JSON.parse(JSON.stringify(m));
        nm.moves.splice(+d.i, 1);
        if (!nm.moves.length) nm.moves = [I().move('발버둥', false)];
        await putMon(UI.mid, m, nm);
        return;
      }
      case 'addpot': {
        const m = c.r.mons[UI.mid];
        if (!m || !canEdit(c, m.tid)) return;
        const nm = JSON.parse(JSON.stringify(m));
        nm.pots.push({ name: '', kind: '', eff: '' });
        await putMon(UI.mid, m, nm);
        if (!UI.edit) UI.quick = true;
        UI.edit = true;
        UI.qf = 'me:pot_name_' + (nm.pots.length - 1);
        A().renderScene();
        return;
      }
      case 'delpot': {
        const m = c.r.mons[UI.mid];
        if (!m || !canEdit(c, m.tid)) return;
        const p = m.pots[+d.i];
        if (!p) return;
        if ((p.name || p.eff) && !confirm(`포텐셜 「${p.name || '(이름 없음)'}」을(를) 지울까?`)) return;
        const nm = JSON.parse(JSON.stringify(m));
        nm.pots.splice(+d.i, 1);
        if (p.name && nm.auto) delete nm.auto[String(p.name).replace(/『|』/g, '')];
        await putMon(UI.mid, m, nm);
        return;
      }
      case 'addexcl': {
        const m = c.r.mons[UI.mid];
        if (!m || !canEdit(c, m.tid)) return;
        const nm = JSON.parse(JSON.stringify(m));
        let qf = 'me:excl_name';
        if (!nm.excl || !(nm.excl.name || nm.excl.eff)) nm.excl = { name: '', eff: '' };
        else {
          nm.exclX = nm.exclX || [];
          nm.exclX.push({ name: '', eff: '' });
          qf = 'me:exclx_name_' + (nm.exclX.length - 1);
        }
        await putMon(UI.mid, m, nm);
        if (!UI.edit) UI.quick = true;
        UI.edit = true;
        UI.qf = qf;
        A().renderScene();
        return;
      }
      case 'delexcl': {
        const m = c.r.mons[UI.mid];
        if (!m || !canEdit(c, m.tid)) return;
        const L = exclList(m);
        const x = L[+d.i];
        if (!x) return;
        if ((x.name || x.eff) && !confirm(`전용 포텐셜 「${x.name || '(이름 없음)'}」을(를) 지울까?`)) return;
        const nm = JSON.parse(JSON.stringify(m));
        L.splice(+d.i, 1);
        nm.excl = L[0] ? Object.assign({}, L[0]) : null;
        nm.exclX = L.slice(1).map(y => Object.assign({}, y));
        if (x.name && nm.auto) delete nm.auto[String(x.name).replace(/『|』/g, '')];
        await putMon(UI.mid, m, nm);
        return;
      }
      case 'adduniq': {
        if (!canEdit(c, t.id)) return;
        const nt = JSON.parse(JSON.stringify(t));
        nt.unique = nt.unique || [];
        nt.unique.push({ name: '', eff: '' });
        if (!UI.edit) UI.ief = 'te:uniq_name_' + (nt.unique.length - 1);
        await putTr(t.id, t, nt);
        A().renderScene();
        return;
      }
      case 'deluniq': {
        if (!canEdit(c, t.id)) return;
        const u = (t.unique || [])[+d.i];
        if (!u) return;
        if ((u.name || u.eff) && !confirm(`고유 포텐셜 「${u.name || '(이름 없음)'}」을(를) 지울까?`)) return;
        const nt = JSON.parse(JSON.stringify(t));
        nt.unique.splice(+d.i, 1);
        await putTr(t.id, t, nt);
        A().renderScene();
        return;
      }
      case 'mvup':
      case 'mvdn': {
        const p = [...(t.pids || [])];
        const i = +d.i,
          j = d.act === 'mvup' ? i - 1 : i + 1;
        if (j < 0 || j >= p.length) return;
        [p[i], p[j]] = [p[j], p[i]];
        await A().set(['roster', 'trainers', t.id, 'pids'], p);
        return;
      }
      case 'tobattle':
        return A().loadFromRoster(d.tid, d.side);
    }
  }

  /* 제작기 → 로스터 */
  /* 제작기 서명 해시 — 로그인한 계정에 붙은 것, 없으면 이 브라우저의 비밀구(mkm_me). 세션 노트와 같은 한 벌(js/dcauth.js) */
  const makerMe = () => (window.OM_DC ? OM_DC.makerSign().catch(() => '') : Promise.resolve(''));
  async function openImport() {
    const c = ctx();
    if (!c.gm && !c.seat) return;
    let mk;
    try {
      mk = await A().loadMaker();
    } catch (e) {
      return A().toast('제작기 DB를 읽지 못했다: ' + e.message);
    }
    const fold = new Map(mk.folders.map(f => [f.id, (f.data || {}).name || f.id]));
    /* 제작기에서 비공개로 둔 트레이너·폴더는 만든 사람(같은 브라우저의 제작기 서명)만 목록에 보이고 가져올 수 있다 (10-22 망령: GM 도 예외 없음) */
    const me = await makerMe();
    const fpriv = new Map(mk.folders.map(f => [f.id, f.data || {}]));
    const see = o => !o || !o.priv || !!(me && o.owner === me);
    const all = mk.trainers.map(t => ({ id: t.id, d: (t.data && t.data.data) || {}, ord: (t.data || {}).ord || 0 }));
    const list = all.filter(t => see(t.d) && see(fpriv.get(t.d.folder)));
    const nHid = all.length - list.length;
    const isPriv = t => !!(t.d.priv || (fpriv.get(t.d.folder) || {}).priv);
    list.sort((a, b) => (fold.get(a.d.folder) || '').localeCompare(fold.get(b.d.folder) || '') || a.ord - b.ord);
    /* 10-24 망령: 제작기 폴더(하위 폴더 포함) 단위로 접고 펼친다 · 트레이너 그림을 같이 보여 준다. 접힘 상태는 이 브라우저에 기억 */
    const FK = 'om_mkimp_fold';
    let fst = {};
    try {
      fst = JSON.parse(localStorage.getItem(FK) || '{}') || {};
    } catch (e) {}
    const fdat = new Map(mk.folders.map(f => [f.id, f.data || {}]));
    const par = id => {
      const p = (fdat.get(id) || {}).parent;
      return p && fdat.has(p) && p !== id ? p : '';
    };
    const kids = new Map();
    for (const f of mk.folders) {
      if (!see(f.data)) continue;
      let p = par(f.id),
        g = 0;
      for (let q = p; q && g < 30; q = par(q), g++)
        if (q === f.id) {
          p = '';
          break;
        }
      if (!kids.has(p)) kids.set(p, []);
      kids.get(p).push(f.id);
    }
    for (const a of kids.values())
      a.sort((x, y) => ((fdat.get(x) || {}).ord || 0) - ((fdat.get(y) || {}).ord || 0) || (fold.get(x) || '').localeCompare(fold.get(y) || ''));
    const byF = new Map();
    for (const t of list) {
      const f = fdat.has(t.d.folder) ? t.d.folder : '';
      if (!byF.has(f)) byF.set(f, []);
      byF.get(f).push(t);
    }
    const cnt = id => (byF.get(id) || []).length + (kids.get(id) || []).reduce((n, k) => n + cnt(k), 0);
    const rowH = t => {
      const img = t.d.image || '';
      return `<li data-id="${t.id}" data-q="${esc(t.d.name || '')}">${img ? `<img class="mkimg" src="${esc(img)}" alt="" loading="lazy">` : `<span class="mkimg none">${esc((t.d.name || '?').slice(0, 1))}</span>`}${isPriv(t) ? '<span title="제작기 비공개 — 가져오면 웹툴에서도 비공개">🔒</span>' : ''}<b>${esc(t.d.name || '(이름 없음)')}</b><span class="small dim">${esc(['지시', '육성', '통솔', '능력'].map(k => k + ' ' + ((t.d.ranks || {})[k] || '-')).join(' · '))} · ${(t.d.pids || []).length}체</span><span class="sp"></span>${c.r.trainers[t.id] ? '<span class="tag">있음</span>' : ''}<button class="btn sm pri" data-pick="${t.id}">가져오기</button></li>`;
    };
    const grp = (id, depth) => {
      if (!cnt(id)) return '';
      const fp = (fdat.get(id) || {}).priv;
      return `<details class="mkfold" data-f="${esc(id)}" ${fst[id] ? '' : 'open'}><summary>📁 ${esc(fold.get(id) || id)}${fp ? ' 🔒' : ''} <span class="small dim">${cnt(id)}명</span></summary><div class="mkfin">${(kids.get(id) || []).map(k => grp(k, depth + 1)).join('')}<ul class="pick">${(byF.get(id) || []).map(rowH).join('')}</ul></div></details>`;
    };
    const body =
      (kids.get('') || []).map(k => grp(k, 0)).join('') +
      ((byF.get('') || []).length
        ? `<details class="mkfold" data-f="" ${fst[''] ? '' : 'open'}><summary>📂 폴더 없음 <span class="small dim">${byF.get('').length}명</span></summary><div class="mkfin"><ul class="pick">${byF.get('').map(rowH).join('')}</ul></div></details>`
        : '');
    const md = A()
      .openModal(`<div class="mhead"><h2>제작기에서 가져오기</h2><span class="sp"></span><button class="btn sm ghost" id="mkFoldAll" title="폴더 전부 접기/펴기">접기/펴기</button><button class="btn sm ghost" id="mkRefresh">새로 읽기</button><button class="btn ghost" data-x>닫기</button></div>
   <input type="text" id="tq" placeholder="트레이너 이름으로 찾기" style="width:100%;margin-bottom:8px">${nHid ? `<div class="small dim" style="margin:-2px 0 8px">🔒 비공개 시트 ${nHid}개는 안 보인다 — 만든 사람이 이 브라우저 제작기 「서명」에 같은 비밀구를 적어야 보이고 가져올 수 있다</div>` : ''}
   <div id="tl" class="mkimp">${body || '<div class="small dim">가져올 트레이너가 없다</div>'}</div>`);
    const saveF = () => {
      try {
        localStorage.setItem(FK, JSON.stringify(fst));
      } catch (e) {}
    };
    md.querySelectorAll('details.mkfold').forEach(d =>
      d.addEventListener('toggle', () => {
        if ($('#tq', md).value.trim()) return;
        const f = d.dataset.f;
        if (d.open) delete fst[f];
        else fst[f] = 1;
        saveF();
      })
    );
    $('#mkFoldAll', md).onclick = () => {
      const ds = [...md.querySelectorAll('details.mkfold')];
      const anyOpen = ds.some(d => d.open);
      ds.forEach(d => (d.open = !anyOpen));
    };
    $('#mkRefresh', md).onclick = async () => {
      await A().loadMaker(true);
      A().closeModal();
      openImport();
    };
    $('#tq', md).oninput = e => {
      const q = e.target.value.trim().toLowerCase();
      md.querySelectorAll('#tl li').forEach(li => (li.style.display = !q || li.textContent.toLowerCase().includes(q) ? '' : 'none'));
      [...md.querySelectorAll('details.mkfold')].reverse().forEach(d => {
        const any = [...d.querySelectorAll('li')].some(li => li.style.display !== 'none');
        d.style.display = any ? '' : 'none';
        if (q) d.open = true;
        else d.open = !fst[d.dataset.f];
      });
    };
    md.querySelectorAll('[data-pick]').forEach(
      bt =>
        (bt.onclick = async () => {
          try {
            mk = await (A().loadMakerParty ? A().loadMakerParty(bt.dataset.pick) : A().loadMaker(true));
          } catch (e) {}
          /* 10-23 망령: 가져올 땐 그 트레이너 · 포켓몬만 새로 읽는다 (방금 고친 포켓몬이 빠지지 않게, 이그레스는 아끼게) */ const tdoc =
            mk.trainers.find(t => t.id === bt.dataset.pick);
          if (!tdoc) return A().toast('제작기에서 이 트레이너를 찾지 못했다');
          const asId = c.gm ? '' : c.seat;
          /* 11-25 망령 「셰리 플뢰르가 두 개」: 새 자리에 앉아 같은 제작기 시트를 또 불러오면 사본이 둘이 됐다 — 방에 이미 있으면 먼저 알리고 그 자리로 옮겨 앉게 한다 (추가 파티 자리 X~2 는 내 것이라 뺀다) */
          if (!c.gm && c.seat) {
            const twin = Object.values(c.r.trainers || {}).find(
              x => x && x.mkId === tdoc.id && x.id !== c.seat && !String(x.id).startsWith(c.seat + '~')
            );
            if (twin) {
              const sn = String((((A().ST.state || {}).seats || {})[twin.id] || {}).name || '').trim();
              if (
                confirm(
                  `「${twin.name}」 시트는 이미 이 방에 있다 (${sn ? `「${sn}」 님이 앉았던 자리` : '지금은 빈 자리'}).\n\n[확인] 그 자리로 옮겨 앉는다 — HP · 랭크 · 메모 · 공개 설정이 그대로 이어진다.\n[취소] 지금 자리에 새 사본으로 불러온다 — 같은 시트가 방에 둘이 된다.`
                )
              ) {
                A().closeModal();
                const sb = document.querySelector('#seatBtn');
                if (sb) sb.click();
                A().toast(`자리 목록에서 「${twin.name}」 자리를 골라 앉아 줘${sn ? ' (다른 기기에서 앉은 자리면 GM 이 비워 준다)' : ''}`);
                return;
              }
            }
          }
          if (
            !c.gm &&
            c.r.trainers[c.seat] &&
            !confirm(
              `내 자리의 「${c.r.trainers[c.seat].name}」를 「${((tdoc.data && tdoc.data.data) || {}).name || ''}」로 바꿀까? (HP·랭크·메모는 새로 시작)`
            )
          )
            return;
          await importTrainer(tdoc, mk.pokemon, false, asId);
          A().closeModal();
          UI.tid = asId || tdoc.id;
          UI.tab = 'poke';
          A().renderScene();
        })
    );
  }
  /* base64 그림은 저장소에 올리고 주소로 바꾼다 (방 상태를 가볍게) */
  async function hostImages(room, trainer, mons) {
    const jobs = [];
    const up = async (obj, path) => {
      if (!obj.image || !obj.image.startsWith('data:')) return;
      try {
        obj.image = await DBS().uploadImage(path, obj.image);
      } catch (e) {
        console.warn('이미지 올리기 실패', e);
        obj.image = obj.image.length < 150000 ? obj.image : '';
        A().toast('그림을 올리지 못했다 (Storage 설정을 확인): ' + e.message);
      }
    };
    jobs.push(up(trainer, `rooms/${room}/t_${trainer.id}`));
    for (const m of mons) jobs.push(up(m, `rooms/${room}/m_${m.id}`));
    await Promise.all(jobs);
  }
  /* asId: 좌석이 제 자리로 가져올 때 — 트레이너 id 를 좌석 id 로 바꾸고 제작기 id 는 mkId 에 둔다 (새로고침용). GM 이 같은 제작기 트레이너를 또 가져오면 그 자리를 다시 쓴다 */
  async function importTrainer(tdoc, pokeDocs, keep, asId) {
    return commitTrainer(await prepTrainer(tdoc, pokeDocs, keep, asId));
  }
  /* 11-08 망령 「눌러도 아무것도 안 뜨니 뭘 알 수가 없네 — 변경 전에 뭐가 바뀌는지 보고하고 수락하게」: 가져오기를 준비(prepTrainer) · 쓰기(commitTrainer)로 나누고, 이미 있는 트레이너를 갱신할 땐 바뀌는 것(syncDiff)을 먼저 보여 준다 */
  /* 12-01 망령 「야생 애들은 포트나 포텐셜이 제대로 안 불러와진 것 같은데 — 동기화 문제?」 → 「1번(제작기에서 온 야생도 동기화)」:
    제작기 「던전 생성」으로 만든 야생(t.wild + mkId)은 가져온 때의 사본이라 제작기에서 고친 포트 · 포텐셜이 안 들어왔다 — 동기화 대상에 넣는다.
    야생 시트의 꼴은 지킨다: 야생 · NPC · 던전 소속(wdg) 그대로, 포켓몬 id 는 던전이 만든 「트레이너id + m + 순번」(6체까지) 그대로, 보스 · 역할은 포텐셜 이름으로 다시 */
  /* 12-05 「뒤틀림 하나로」: 방 몫(old.mkp — 제작기 포켓몬 id)이 있으면 그 포켓몬만 그 순서대로 · 이름은 방의 야생 이름 그대로 (한 트레이너를 여러 방에 나눠 쓰니) */
  function wildKeep(trainer, mons, old) {
    trainer.kind = 'npc';
    trainer.wild = true;
    if (old.wdg) trainer.wdg = old.wdg;
    if (old.wildN) trainer.wildN = old.wildN;
    if (Array.isArray(old.mkp) && old.mkp.length) {
      const pick = old.mkp.map(id => mons.find(m => m && m.id === id)).filter(Boolean);
      mons.splice(0, mons.length, ...pick);
      trainer.mkp = old.mkp.slice();
      if (old.name) trainer.name = old.name;
    }
    mons.splice(6);
    trainer.pids = mons.map((m, i) => {
      const names = (m.pots || []).map(p => p && p.name).filter(Boolean);
      m.id = trainer.id + 'm' + i;
      m.tid = trainer.id;
      m.boss = names.includes('와일드 보스');
      m.role = names.find(n => /^와일드( 보스)?$/.test(n)) || m.role || '';
      return m.id;
    });
  }
  /* 12-31 휴대폰 「내 편성」(app.js setTeam)은 제작기 동기화 뒤에도 잇는다: 데려갈 포켓몬(team — 1인 기준 시트가 전부 데려가던 중이면 늘어난 포켓몬까지)과
     고른 4식 · 6령(pickN — 제작기에서 지시 체계를 바꿨으면 제작기 것을 따르고 버린다) */
  function keepTeam(trainer, old, mo) {
    if (Array.isArray(old.team)) {
      const now = trainer.pids || [];
      const all = old.solo && (old.pids || []).every(id => old.team.includes(id));
      const team = all && old.team.length ? now.slice() : now.filter(id => old.team.includes(id));
      if (team.length || !old.team.length) trainer.team = team;
    }
    if (old.pickN && (!mo || ordSig(mo, trainer) === old.mkOrdSig)) trainer.pickN = old.pickN;
  }
  /* 제작기 지시 체계가 지난번과 같은지 견주는 글. 11-01: 지시 D 새 계열(9 · 10)은 제작기 설정이 같아도 한 번 다시 채운다 */
  function ordSig(mo, trainer) {
    const tcx = mo.preset && mo.preset !== 'manual' && window.OM_ORDERS ? window.OM_ORDERS.presetTc(mo.preset, (trainer.ranks || {})['지시']) : -1;
    return JSON.stringify(mo) + (tcx >= 9 ? '#' + tcx : '');
  }
  async function prepTrainer(tdoc, pokeDocs, keep, asId) {
    if (window.OM_DB_UI && window.OM_DB_UI.ensureMaker) await window.OM_DB_UI.ensureMaker();
    const c = ctx();
    const { trainer, mons } = I().party(tdoc, pokeDocs);
    if (!asId) {
      const dup = Object.values(c.r.trainers || {}).find(x => x.mkId === tdoc.id && x.id !== tdoc.id);
      if (dup) asId = dup.id;
    }
    if (asId) {
      trainer.mkId = tdoc.id;
      trainer.id = asId;
      for (const m of mons) m.tid = asId;
    }
    const wildOld = asId ? (c.r.trainers || {})[asId] : null;
    if (wildOld && wildOld.wild) wildKeep(trainer, mons, wildOld);
    const r0 = JSON.parse(JSON.stringify(c.r));
    r0.trainers = r0.trainers || {};
    r0.mons = r0.mons || {};
    await hostImages(c.ST.room, trainer, mons);
    const r = JSON.parse(JSON.stringify(r0));
    const old = r.trainers[trainer.id];
    trainer.ord = old ? old.ord : Object.keys(r.trainers).length;
    trainer.src = 'maker';
    if (old && old.sfold != null) trainer.sfold = old.sfold;
    let mkPriv = !!((tdoc.data && tdoc.data.data) || {}).priv;
    try {
      const mk = await A().loadMaker();
      const f = (mk.folders || []).find(f => f.id === trainer.folder);
      trainer.folderName = f ? String((f.data || {}).name || '') : '';
      if (f && (f.data || {}).priv) mkPriv = true;
    } catch (e) {}
    /* 10-22 망령: 제작기에서 비공개인 시트는 웹툴에서도 비공개로 시작. 이미 있던 시트는 웹툴에서 바꾼 공개 설정을 지킨다 */
    /* 11-25 망령 「비공개를 불러왔는데 웹툴에선 공개」: 새 자리로 불러온 사본은 방에 이미 있는 같은 제작기 시트(mkId)의 공개 설정을 잇는다 — 비공개가 하나라도 있으면 비공개 */
    const twins = old ? [] : Object.values(r.trainers).filter(x => x && x.id !== trainer.id && (x.mkId || x.id) === tdoc.id && x.priv != null);
    trainer.priv = old && old.priv != null ? !!old.priv : twins.length ? twins.some(x => x.priv) : mkPriv;
    if (old) {
      for (const k of ['orderStyle', 'commandStyle', 'orderCount', 'orderBase', 'orderPreset', 'orderType', 'dexName', 'uUses'])
        if (old[k] != null) trainer[k] = old[k];
      trainer.memo = old.memo;
      if (!(trainer.sps || []).length && Array.isArray(old.sps) && old.sps.length) trainer.sps = old.sps;
      /* 10-25: SP(서포터) — 제작기에 있으면 그것, 없으면 웹툴에서 적은 것을 지킨다 */ const rs = window.OM_ORDERS.resync(trainer);
      if (rs) Object.assign(trainer, rs);
    }
    /* 10-23 망령: 제작기 시트에 지시 체계가 있으면 처음 가져올 때 · 제작기에서 바꿨을 때 그대로 맞춘다 (같으면 방에서 쓴 남은 횟수를 지킨다) */
    {
      const mo = trainer.mkOrders;
      delete trainer.mkOrders;
      if (mo && (mo.two || mo.pick)) trainer.twoPick0 = mo.two || mo.pick;
      else delete trainer.twoPick0;
      if (old && old.twoSub && (trainer.pids || []).includes(old.twoSub)) trainer.twoSub = old.twoSub;
      if (old) keepTeam(trainer, old, mo);
      const pick = A().twoPickOf ? A().twoPickOf(trainer) : null;
      if (pick) trainer.twoPick = pick;
      else delete trainer.twoPick;
      if (mo) {
        const sig = ordSig(mo, trainer);
        if (!old || old.mkOrdSig !== sig) {
          const OD = window.OM_ORDERS;
          if (mo.preset === 'manual') {
            Object.assign(trainer, OD.make(trainer, mo.tc, mo.base, { reset: true }));
            trainer.orderPreset = '';
          } else Object.assign(trainer, OD.auto(Object.assign({}, trainer, { orderPreset: mo.preset }), mo.preset, mo.base));
          if (mo.type) {
            let nt = trainer;
            for (const k in mo.type) nt = OD.setItemType(nt, k[0] === 'o' ? 'order' : 'command', k.slice(2), mo.type[k]);
            Object.assign(trainer, { orderType: nt.orderType, orderCount: nt.orderCount });
          }
          if (mo.pick) {
            const oc = Object.assign({}, trainer.orderCount || {});
            for (const k of Object.keys(oc)) {
              const m = k.match(/^(order|command)_([a-z]+)$/);
              if (!m) continue;
              const L = m[1] === 'order' ? mo.pick.o : mo.pick.c;
              if (!L.includes(m[2])) oc[k] = 0;
            }
            trainer.orderCount = oc;
          }
          if (mo.off) {
            const oc = Object.assign({}, trainer.orderCount || {});
            for (const k of Object.keys(oc)) {
              const m = k.match(/^(order|command)_([a-z]+)$/);
              if (!m) continue;
              if ((m[1] === 'order' ? mo.off.o : mo.off.c).includes(m[2])) oc[k] = 0;
            }
            trainer.orderCount = oc;
          }
        }
        trainer.mkOrdSig = sig;
      } /* 10-28 미사그 대학: 각성체 대가로 뺀 항목도 0 회 */ else if (old && old.mkOrdSig) trainer.mkOrdSig = old.mkOrdSig;
      /* 1인 기준: 고르지 않은 항목은 0 회 */
    }
    Object.assign(trainer, window.OM_ORDERS.wildOrders(trainer));
    if (!trainer.orderCount) Object.assign(trainer, window.OM_ORDERS.auto(trainer, 'assoc', 1));
    if (old) {
      if (old.image && !trainer.image) trainer.image = old.image;
      if (old.sealLeft != null) trainer.sealLeft = old.sealLeft;
      if (!(trainer.stands || []).length && (old.stands || []).length) {
        trainer.stands = old.stands;
        trainer.standActive = old.standActive;
      } else {
        for (const s of trainer.stands || []) {
          const o = (old.stands || []).find(x => x.src === s.src);
          if (!s.kind && o && o.kind) s.kind = o.kind;
        }
      }
      if (!(trainer.fields || []).length && (old.fields || []).length) trainer.fields = old.fields;
    }
    /* 10-30 망령: 2체 기준(각성체만)이 켜져 있던 트레이너는 새 횟수에서 다시 고른 것만 남긴다 */ if (old && old.two && A().twoApply) {
      trainer.twoSave = old.mkOrdSig === trainer.mkOrdSig && old.twoSave ? old.twoSave : null;
      Object.assign(trainer, A().twoApply(trainer, true));
    }
    for (const id of (old && old.pids) || []) if (!trainer.pids.includes(id)) delete r.mons[id];
    for (const m of mons) {
      const om = r.mons[m.id];
      m.src = 'maker';
      if (om && keep) {
        if (!m.mkIvSig || m.mkIvSig === om.mkIvSig) {
          m.iv = om.iv;
          if (om.ivRolls) m.ivRolls = om.ivRolls;
        } /* 10-23: 제작기 시트에서 알까기 값을 바꿨으면 그 값, 아니면 방에서 깐 값 */
        /* 10-28 망령: 다시 가져올 때 소지품 — 제작기의 소지품이 지난번과 같으면 방에서 바꾼 소지품을 지키되, 같은 이름이면 글 · 소켓(itemOwn)은 새로 읽은 것으로 (예전엔 방의 옛 사본이 그대로 남아 DB · 제작기에서 고쳐도 안 바뀌었다). 제작기에서 소지품을 바꿨으면 제작기 것 */
        {
          const nI = x =>
            String((x && x.item) || '')
              .replace(/『|』/g, '')
              .trim();
          const sig = [nI(m), ...(m.items2 || []).map(nI)].join('|');
          const keepRoom = om.mkItemSig == null || om.mkItemSig === sig;
          m.mkItemSig = sig;
          if (keepRoom) {
            if (nI(om) !== nI(m)) {
              m.item = om.item || '';
              m.itemEff = om.itemEff || '';
              if (om.itemOwn) m.itemOwn = om.itemOwn;
              else delete m.itemOwn;
            }
            if (om.itemSpent && !m.item) m.itemSpent = om.itemSpent;
            if (Array.isArray(om.items2))
              m.items2 = om.items2.map((x, k) => {
                const f = (m.items2 || [])[k];
                return f && nI(f) === nI(x) ? f : x;
              });
          }
        }
        if (Array.isArray(om.moves))
          for (const mv of m.moves) {
            const o = om.moves.find(x => x && x.name === mv.name);
            if (o && o.hide) mv.hide = true;
          }
        m.sheetHp = om.sheetHp == null || (om.hp && om.sheetHp >= om.hp.max) ? null : om.sheetHp;
        /* 10-28 망령: 가득이었으면 새 최대 HP 로 가득 (개체값 · 레벨이 바뀌면 옛 최대치에 머물러 HP 가 깎인 듯 보였다) */ if (om.sheetStates)
          m.sheetStates = om.sheetStates;
        if (om.potUses) m.potUses = om.potUses;
        if (om.abUses) m.abUses = om.abUses;
        /* 10-26 제보: 제작기에서 분배 레벨 · 노력치를 바꿔도 방의 옛 값이 남던 것 — 제작기 값이 지난번 가져온 값과 같을 때만 방에서 고친 값을 지킨다 */ if (
          om.mkDist != null &&
          String(om.mkDist) === String(m.mkDist)
        )
          m.dist = om.dist;
        m.ev = om.ev;
        if (om.image && !m.image) m.image = om.image;
        if (!(m.stands || []).length && (om.stands || []).length) {
          m.stands = om.stands;
          m.standActive = om.standActive || 0;
        }
        keepNoble(m, om);
        if (!(m.fields || []).length && (om.fields || []).length) m.fields = om.fields;
        if (!(m.forms || []).length) m.forms = roomForms(om.forms);
        recalc(m, trainer);
      }
      r.mons[m.id] = m;
    }
    if (trainer.wild) trainer.folderName = '';
    r.trainers[trainer.id] = trainer;
    return { r0, r, trainer, mons, old };
  }
  /* 12-21 망령 「(일루젼 폼) 현재 삭제한 상태여도 나오는 거라 … 지워둬」: 제작기에 폼이 없을 때 방의 옛 폼을 통째로 지키던 것 —
     제작기에서 온 폼(가져올 때 mk 표시 · 그 전 것은 가져오기만 붙이는 exRep 칸으로 가림)은 제작기에서 지우면 같이 사라지고, 방 시트에서 직접 만든 폼만 남긴다 */
  function roomForms(forms) {
    const kept = (forms || []).filter(f => f && !f.mk && !('exRep' in f));
    return kept.length ? kept : null;
  }
  async function commitTrainer(P, quiet) {
    const { r0, r, trainer, mons, old } = P;
    /* 12-12: 동기화한 때 — 「모두 동기화」 숫자가 이것보다 늦게 바뀐 트레이너만 센다 */
    trainer.mkSyncAt = Date.now();
    /* 바뀐 칸만 쓴다 (점검 2-4) — GM 도 로스터를 통째로 쓰지 않는다. 그림을 올리는 사이 남이 고친 시트가 지워지지 않게 */
    await A().setMany(A().diffOps(['roster'], r0, r, 3));
    if (!trainer.wild) await ensureNode(trainer);
    try {
      if (!trainer.wild && window.OM_RP_UI && window.OM_RP_UI.autoFolder) await window.OM_RP_UI.autoFolder(trainer.id);
    } catch (e) {
      console.warn('화자 폴더', e);
    } /* 화자 칩: 트레이너 폴더로 묶기 */
    if (!quiet) A().toast(`${trainer.name} 파티 ${mons.length}체를 ${old ? '갱신했다' : '가져왔다'}`);
  }
  /* 관계도 노드: 같은 이름이 없으면 PC/NPC 구분대로 만든다 (휴대폰 협력자 · 연락처가 쓴다). 좌석은 graph 를 못 쓰니 GM 일 때만 */
  async function ensureNode(trainer) {
    const c = ctx();
    if (!c.gm) return;
    const g = c.ST.state.graph || { nodes: {}, edges: {} };
    const nodes = g.nodes || {};
    if (Object.values(nodes).some(n => n.name === trainer.name)) return;
    const i = Object.keys(nodes).length;
    await A().set(['graph', 'nodes', 't_' + trainer.id], {
      id: 't_' + trainer.id,
      name: trainer.name,
      kind: trainer.kind === 'npc' ? 'npc' : 'pc',
      img: '',
      note: '',
      x: 120 + (i % 6) * 140,
      y: 120 + Math.floor(i / 6) * 140,
      stands: [],
      standActive: 0
    });
  }
  /* 12-13 망령 「제작기에서도 보구 컷씬 — 서로 연동」: 다시 가져올 때 보구 그림은 제작기 것이 앞선다. 제작기 칸이 비었으면 방(「✎ 표정」 창)에서 넣은 것을 지키고,
     방에서 적어 둔 보구 이름(전용 포텐셜이 없을 때 쓰는 것)도 지킨다 */
  function keepNoble(m, om) {
    if (!om.np) return;
    if (!m.np) m.np = om.np;
    else if (om.np.title) m.np = Object.assign({}, m.np, { title: om.np.title });
  }
  /* 12-13 망령 「그림 주소도 비교 대상으로 하고」: 대표 그림 · 스탠딩(이름표마다 그림 주소)이 바뀐 것도 동기화 목록에 */
  function imageRows(a, b) {
    const R = [];
    if (String(a.image || '') !== String(b.image || '')) R.push('대표 그림이 바뀜');
    const SO = window.OM_STANDS;
    const byLabel = x => new Map((x.stands || []).filter(s => s && s.src).map((s, i) => [s.label ? SO.nameOf(s) : String(i + 1), String(s.src)]));
    const A0 = byLabel(a),
      B0 = byLabel(b);
    const add = [...B0.keys()].filter(k => !A0.has(k));
    const del = [...A0.keys()].filter(k => !B0.has(k));
    const ch = [...B0.keys()].filter(k => A0.has(k) && A0.get(k) !== B0.get(k));
    const o = [];
    if (add.length) o.push(`＋ ${add.join(' · ')}`);
    if (del.length) o.push(`－ ${del.join(' · ')}`);
    if (ch.length) o.push(`그림 바뀜 ${ch.join(' · ')}`);
    if (o.length) R.push(`스탠딩: ${o.join('  ')}`);
    else if (SO.signature(a.stands) !== SO.signature(b.stands)) R.push('스탠딩: 순서 · 복장이 바뀜');
    if (b.np && String((a.np || {}).src || '') !== String(b.np.src || '')) R.push('보구 그림이 바뀜');
    return R;
  }
  /* 바뀌는 것: 트레이너(이름 · 자질 · 고유 · 그림) · 포켓몬(들어옴 · 빠짐 · 레벨 · 타입 · 특성 · 소지품 · 기술 · 포텐셜 · 전용 · 자동화 구문 · 종족치 · 실수치 · 그림). 방에서 쓴 값(HP · 상태 · 횟수)은 보지 않는다 */
  function syncDiff(P) {
    const { r0, r, trainer, old } = P;
    const L = [];
    const nm = x =>
      String(x || '')
        .replace(/[『』]/g, '')
        .trim();
    const J = x => JSON.stringify(x == null ? null : x);
    const setD = (a, b) => {
      a = (a || []).map(nm).filter(Boolean);
      b = (b || []).map(nm).filter(Boolean);
      return { add: b.filter(x => !a.includes(x)), del: a.filter(x => !b.includes(x)) };
    };
    const sd = (lab, a, b) => {
      const d = setD(a, b);
      const o = [];
      if (d.add.length) o.push(`＋ ${d.add.join(' · ')}`);
      if (d.del.length) o.push(`－ ${d.del.join(' · ')}`);
      return o.length ? `${lab}: ${o.join('  ')}` : '';
    };
    const T = [];
    if (!old) {
      return { isNew: true, lines: [`새로 가져온다 — 포켓몬 ${(trainer.pids || []).length}체`] };
    }
    if (nm(old.name) !== nm(trainer.name)) T.push(`이름: ${old.name} → ${trainer.name}`);
    {
      const a = old.ranks || {},
        b = trainer.ranks || {};
      const ch = [...new Set([...Object.keys(a), ...Object.keys(b)])]
        .filter(k => String(a[k] || '') !== String(b[k] || ''))
        .map(k => `${k} ${a[k] || '-'}→${b[k] || '-'}`);
      if (ch.length) T.push('자질: ' + ch.join(' · '));
    }
    {
      const x = sd(
        '고유',
        (old.unique || []).map(u => u && u.name),
        (trainer.unique || []).map(u => u && u.name)
      );
      if (x) T.push(x);
    }
    T.push(...imageRows(old, trainer));
    if (T.length) L.push({ h: trainer.name, rows: T });
    const oldIds = old.pids || [],
      newIds = trainer.pids || [];
    const MO = r0.mons || {},
      MN = r.mons || {};
    for (const id of newIds) {
      const a = MO[id],
        b = MN[id];
      if (!b) continue;
      const mn = b.nick || b.name || id;
      if (!a) {
        L.push({ h: mn, rows: ['새로 들어온다'] });
        continue;
      }
      const R = [];
      if (+a.lv !== +b.lv) R.push(`레벨 ${a.lv} → ${b.lv}`);
      if (J(a.types) !== J(b.types)) R.push(`타입 ${(a.typesKo || a.types || []).join('/')} → ${(b.typesKo || b.types || []).join('/')}`);
      if (nm(a.ability) !== nm(b.ability)) R.push(`특성 ${a.ability || '-'} → ${b.ability || '-'}`);
      else if (String(a.abilityEff || '') !== String(b.abilityEff || '')) R.push(`특성 「${b.ability}」 글이 바뀜`);
      if (nm(a.item) !== nm(b.item)) R.push(`소지품 ${a.item || '-'} → ${b.item || '-'}`);
      {
        const x = sd(
          '기술',
          (a.moves || []).map(v => v && v.name),
          (b.moves || []).map(v => v && v.name)
        );
        if (x) R.push(x);
        else {
          const ovs = v =>
            JSON.stringify(
              v && v.ov ? ['type', 'cat', 'pow', 'acc', 'prio', 'range', 'contact', 'eff', 'auto'].map(k => (v.ov.includes(k) ? v[k] : null)) : null
            );
          const ch = (b.moves || [])
            .filter(v => v && v.name)
            .filter(v => {
              const o = (a.moves || []).find(q => q && nm(q.name) === nm(v.name));
              return o && ovs(o) !== ovs(v);
            })
            .map(v => v.name);
          if (ch.length) R.push('포켓몬별 기술 덮어쓰기가 바뀜: ' + ch.join(' · '));
        }
      } /* 11-08 포켓몬별 기술 덮어쓰기 */
      {
        const pn = m => [...(m.pots || []).filter(p => p && !p.ph).map(p => p.name)];
        const x = sd('포텐셜', pn(a), pn(b));
        if (x) R.push(x);
        else {
          const ch = (b.pots || [])
            .filter(p => p && !p.ph && p.name)
            .filter(p => {
              const o = (a.pots || []).find(q => q && nm(q.name) === nm(p.name));
              return o && String(o.eff || '') !== String(p.eff || '');
            })
            .map(p => p.name);
          if (ch.length) R.push('포텐셜 글이 바뀜: ' + ch.join(' · '));
        }
      }
      {
        const en = m => [...(m.excl ? [m.excl] : []), ...(m.exclX || [])].filter(Boolean).map(p => p.name);
        const x = sd('전용', en(a), en(b));
        if (x) R.push(x);
      }
      /* 12-13 망령 「동기화 이미 바꾼게 왜 자꾸 바꾸는 목록으로 뜨는거야」: 구문은 글(dsl)로 견준다 — 방 상태(jsonb)가 ops 객체의 열쇠 순서를 바꿔 통째로 견주면 늘 「바뀜」이었다 */
      {
        const A0 = a.auto || {},
          B0 = b.auto || {};
        const dslOf = x => String((x && x.dsl) || '').trim();
        const ks = [...new Set([...Object.keys(A0), ...Object.keys(B0)])].filter(k => dslOf(A0[k]) !== dslOf(B0[k]));
        if (ks.length) R.push('자동화 구문: ' + ks.map(k => `『${k}』${!A0[k] ? ' 새로' : !B0[k] ? ' 빠짐' : ' 바뀜'}`).join(' · '));
      }
      if (J(a.base) !== J(b.base)) R.push('종족치가 바뀜');
      else if (J(a.stats) !== J(b.stats)) R.push('실수치가 바뀜');
      R.push(...imageRows(a, b));
      if (R.length) L.push({ h: mn, rows: R });
    }
    for (const id of oldIds)
      if (!newIds.includes(id) && MO[id]) L.push({ h: MO[id].nick || MO[id].name || id, rows: ['명단에서 빠진다 (제작기에서 없어짐)'] });
    return { isNew: false, lines: L };
  }
  /* 바뀌는 것 보여 주고 묻기 — items: [{P, D}] · 돌려줌 true(적용) / false */
  function syncAsk(items, title, note) {
    return new Promise(res => {
      const body = items
        .map(({ P, D }) => {
          const nm = esc(P.trainer.name || '');
          if (D.isNew)
            return `<div class="sdg"><div class="sdh">${nm} <span class="tag ok">새로</span></div><div class="small">${esc(D.lines[0])}</div></div>`;
          if (!D.lines.length) return `<div class="sdg"><div class="sdh">${nm} <span class="small dim">바뀌는 것 없음</span></div></div>`;
          return `<div class="sdg"><div class="sdh">${nm}</div>${D.lines.map(g => `<div class="sdm"><b>${esc(g.h)}</b><ul>${g.rows.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>`;
        })
        .join('');
      const any = items.some(({ D }) => D.isNew || D.lines.length);
      const md = A()
        .openModal(`<div class="mhead"><h2>${esc(title || '제작기 동기화')} — 바뀌는 것</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
    <div class="small dim" style="margin-bottom:8px">제작기 지금 값과 이 방 명단을 견줬다. 방에서 쓴 HP · 상태 · 포텐셜 횟수 · 개체값 · (제작기에서 안 바꾼) 소지품은 그대로 지킨다.</div>
    <div class="sdiff">${body || '<div class="small dim">바뀌는 것이 없다</div>'}</div>${note ? `<div class="small" style="margin-top:8px;color:var(--yel2,#e0a040)">${esc(note)}</div>` : ''}
    <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn ghost" data-sd="no">취소</button><button class="btn pri" data-sd="ok">${any ? '적용' : '그래도 다시 읽기'}</button></div>`);
      let done = false;
      const fin = v => {
        if (done) return;
        done = true;
        A().closeModal();
        res(v);
      };
      md.querySelectorAll('[data-sd]').forEach(b => (b.onclick = () => fin(b.dataset.sd === 'ok')));
      const x = md.querySelector('[data-x]');
      if (x)
        x.addEventListener('click', () => {
          if (!done) {
            done = true;
            res(false);
          }
        });
    });
  }
  async function refreshFromMaker(tid) {
    const c = ctx();
    const t = c.r.trainers[tid];
    if (!t) return;
    if (t.src === 'new') return A().toast('제작기에서 온 트레이너가 아니다');
    let mk;
    try {
      mk = await (A().loadMakerParty ? A().loadMakerParty(t.mkId || tid) : A().loadMaker(true));
    } catch (e) {
      return A().toast(e.message);
    }
    const tdoc = mk.trainers.find(x => x.id === (t.mkId || tid));
    if (!tdoc) return A().toast('제작기에 이 트레이너가 없다');
    A().toast('제작기 값 읽는 중…');
    const P = await prepTrainer(tdoc, mk.pokemon, true, t.mkId ? tid : '');
    const D = syncDiff(P);
    if (!(await syncAsk([{ P, D }], '제작기 동기화'))) return A().toast('동기화 취소 — 아무것도 안 바꿨다');
    await commitTrainer(P);
    A().renderScene();
  }

  /* 12-12 망령 「동기화 했는데 왜 안없어지냐고」: 버튼 숫자 = 동기화한 뒤(mkSyncAt) 제작기에서 다시 바뀐 트레이너 수. 0 이면 숫자를 안 붙인다.
     제작기 수정 시각은 1분에 한 번만 읽는다(글은 안 받는다) — 읽기 전에는 숫자 없이 */
  const STAMP = { at: 0, busy: false, map: {}, key: '' };
  /* 동기화한 뒤(mkSyncAt) 제작기 수정 시각 at 이 더 늦다 */
  const behindMaker = (t, at) => !(+t.mkSyncAt >= at);
  function syncLabel(ids, trs) {
    const key = ids.map(id => trs[id].mkId || id).join(',');
    if (!STAMP.busy && (key !== STAMP.key || Date.now() - STAMP.at > 60000)) loadStamps(key);
    const stale = ids.filter(id => {
      const at = STAMP.map[trs[id].mkId || id];
      return at && behindMaker(trs[id], at);
    });
    return stale.length ? `↻ 모두 동기화 (${stale.length})` : '↻ 모두 동기화';
  }
  /* 바뀐 게 없어 다시 쓰지 않은 트레이너도 「확인했다」고 남긴다 — 숫자에서 빠지게 */
  async function markSynced(list) {
    const now = Date.now();
    const ops = list.map(x => [['roster', 'trainers', x.P.trainer.id, 'mkSyncAt'], now]);
    if (ops.length) await A().setMany(ops);
  }
  async function loadStamps(key) {
    if (!DBS().makerStamps || !key) return;
    STAMP.busy = true;
    try {
      STAMP.map = await DBS().makerStamps(key.split(','));
      STAMP.key = key;
      STAMP.at = Date.now();
      A().renderScene();
    } catch (e) {
      console.warn('makerStamps', e);
      STAMP.at = Date.now();
    } finally {
      STAMP.busy = false;
    }
  }
  /* 12-13 망령 「변동 사항 없는 것도 굳이 일일히 다 읽어야 돼? 용량 낭비 아닌가」: 수정 시각만 먼저 받아(makerStamps — 글은 안 받는다)
    동기화한 뒤 제작기에서 바뀐 트레이너만 읽는다. 한 번도 동기화 시각이 없거나 시각을 못 받으면 읽는다 */
  async function staleIds(ids) {
    const trs = ctx().r.trainers || {};
    const key = ids.map(id => (trs[id] || {}).mkId || id);
    if (!DBS().makerStamps) return ids;
    try {
      STAMP.map = await DBS().makerStamps(key);
      STAMP.key = key.join(',');
      STAMP.at = Date.now();
    } catch (e) {
      console.warn('makerStamps', e);
      return ids;
    }
    return ids.filter(id => {
      const t = trs[id];
      const at = t && STAMP.map[t.mkId || id];
      return !t || !at || behindMaker(t, at);
    });
  }
  let SYNCING = false;
  /* 바뀐 트레이너만 읽고, 하나도 없으면 묻는다 — 「그래도 다시 읽기」면 전부 */
  async function syncAll(ids) {
    if (!ctx().gm || !ids.length || SYNCING) return;
    SYNCING = true;
    let todo;
    try {
      todo = await staleIds(ids);
    } finally {
      SYNCING = false;
    }
    if (todo.length) return syncRead(todo, ids.length - todo.length);
    const again = await syncAsk(
      [],
      `모두 동기화 (${ids.length}명 중 0명)`,
      `동기화한 뒤 제작기에서 바뀐 트레이너가 없어 ${ids.length}명 모두 읽지 않았다 — 「그래도 다시 읽기」를 누르면 전부 읽는다`
    );
    if (again) return syncRead(ids, 0);
  }
  /* 11-08 망령 「모두 동기화」: 트레이너마다 제작기를 읽어(makerParty — 그 트레이너 · 포켓몬만) 준비 → 바뀌는 것을 한 창에(바뀐 트레이너 먼저) → 「적용」이면 바뀐 트레이너만 쓴다.
    바뀐 게 하나도 없을 때 「그래도 다시 읽기」면 전부 다시 쓴다. 제작기에서 못 찾은 트레이너는 창 맨 아래에 적고 건드리지 않는다 */
  async function syncRead(ids, skipped) {
    const c = ctx();
    if (!c.gm || !ids.length || SYNCING) return;
    SYNCING = true;
    try {
      const PL = [],
        miss = [];
      let i = 0;
      for (const tid of ids) {
        const t = c.r.trainers[tid];
        if (!t) continue;
        i++;
        A().toast(`제작기 값 읽는 중… ${i}/${ids.length} ${t.name || ''}`);
        try {
          const mk = await (A().loadMakerParty ? A().loadMakerParty(t.mkId || tid) : A().loadMaker(true));
          const tdoc = (mk.trainers || []).find(x => x.id === (t.mkId || tid));
          if (!tdoc) {
            miss.push(t.name || tid);
            continue;
          }
          const P = await prepTrainer(tdoc, mk.pokemon, true, t.mkId ? tid : '');
          PL.push({ P, D: syncDiff(P) });
        } catch (e) {
          miss.push((t.name || tid) + ' (' + (e.message || e) + ')');
        }
      }
      if (!PL.length) return A().toast('동기화할 트레이너를 제작기에서 찾지 못했다' + (miss.length ? ': ' + miss.join(', ') : ''));
      const ch = x => x.D.isNew || x.D.lines.length;
      const CH = PL.filter(ch),
        SAME = PL.filter(x => !ch(x));
      const shown = [...CH, ...SAME];
      const note = [
        miss.length ? '제작기에서 못 찾아 건드리지 않는다: ' + miss.join(', ') : '',
        skipped ? `동기화한 뒤 제작기에서 바뀌지 않은 ${skipped}명은 읽지 않았다` : ''
      ]
        .filter(Boolean)
        .join(' · ');
      const title = `모두 동기화 (${PL.length + skipped}명 중 ${CH.length}명)`;
      if (!(await syncAsk(shown, title, note))) return A().toast('동기화 취소 — 아무것도 안 바꿨다');
      const go = CH.length ? CH : PL;
      let n = 0;
      for (const x of go) {
        try {
          await commitTrainer(x.P, true);
          n++;
        } catch (e) {
          A().toast(`${x.P.trainer.name} 쓰지 못했다: ` + (e.message || e));
        }
      }
      await markSynced(CH.length ? SAME : []);
      A().toast(
        `제작기 동기화 — ${n}명 갱신` +
          (CH.length && SAME.length ? ` · ${SAME.length}명은 바뀐 것 없음` : '') +
          (miss.length ? ` · ${miss.length}명 못 찾음` : '')
      );
      A().renderScene();
    } finally {
      SYNCING = false;
    }
  }

  /* 알까기 — 후보마다 능력치 이름과 값, 0–1 / 30–31 표시, 개별 다시 굴림 · 개별 수정(✎) · 추가 굴림. 전부 다시 굴림과 합 130 넘는 후보 다시 굴림은 한 번 더 묻는다 */
  function openHatch(mid) {
    const c = ctx();
    const m = c.r.mons[mid];
    const t = c.r.trainers[m.tid] || c.r.trainers[UI.tid];
    if (!m || !canEdit(c, t.id)) return;
    /* 10-24 망령: 굴린 후보는 포켓몬에 남긴다(m.ivRolls) — 다시 열면 그 후보가 그대로 나와 다시 고를 수 있다. 후보가 바뀌는 건 🎲 · 전부 다시 굴림 · 추가 굴림 · ✎ 뿐.
     아직 후보가 없으면 처음 열 때 한 번 굴려 바로 남긴다 (예전에 깐 포켓몬은 후보 기록이 없어 「🎲 굴리기」) */
    const had = (m.iv || []).some(v => +v > 0);
    const lg = m.ivLog;
    const when = lg && lg.at ? new Date(lg.at) : null;
    const R0 = m.ivRolls || {};
    const saved = Array.isArray(R0.rolls) ? R0.rolls.filter(r => Array.isArray(r) && r.length === 6).map(r => S().ivNorm(r, m)) : [];
    const count = S().hatchCount(t);
    let rolls = saved.length ? saved : had ? [] : S().hatch(count, m);
    const ivFix = S().ivFixOf(m); /* 11-26 분류로 고정된 칸(천부의 재능 · 금관 사이즈) — 고칠 수 없다 */
    const same = (a, b) => a && b && a.length === b.length && a.every((v, k) => +v === +b[k]);
    let chosen = had ? rolls.findIndex(r => same(r, m.iv)) : -1,
      editing = -1;
    const used = { extra: +R0.x || 0, one: +R0.r || 0, all: 0, edit: 0 };
    const keep = async () => {
      const cur = ctx().r.mons[mid];
      if (!cur) return;
      const nm = JSON.parse(JSON.stringify(cur));
      nm.ivRolls = { rolls: rolls.map(r => r.slice()), x: used.extra, r: used.one + used.all };
      await putMon(mid, cur, nm);
    };
    if (!saved.length && rolls.length) keep();
    const edited = new Set();
    const BIG = 130;
    const cell = v => `<b class="${v <= 1 ? 'lo' : v >= 30 ? 'hi' : ''}">${v}</b>`;
    const ivTable = iv => `<div class="ivt">${STATS_KO.map(k => `<span>${k}</span>`).join('')}${iv.map(cell).join('')}</div>`;
    const ivEdit = (iv, i) =>
      `<div class="ivt ed">${STATS_KO.map(k => `<span>${k}</span>`).join('')}${iv.map((v, k) => `<input type="number" min="0" max="31" value="${v}" data-ivi="${i}" data-ivk="${k}"${ivFix && ivFix[k] != null ? ' disabled title="분류로 고정된 값"' : ''}>`).join('')}</div>`;
    const md = A()
      .openModal(`<div class="mhead"><h2>알까기 — ${esc(m.name)}</h2><span class="small dim" id="ivcnt"></span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <div class="ivnow"><span class="small dim">지금</span>${(m.iv || []).length ? ivTable(m.iv) + `<span class="small">합 <b>${S().ivSum(m.iv)}</b></span>` : '<span class="small dim">없음</span>'}</div>
   ${S().ivFixNote(m) ? `<div class="small" style="margin:6px 0"><b>${esc(S().ivFixNote(m))}</b></div>` : ''}<div class="small dim" style="margin:6px 0">제작기 시트에서도 깔 수 있다 (시트에서 바꾸면 다시 불러올 때 그 값이 들어온다) · 하나를 눌러 고른다 · <b class="ivlg lo">0–1</b> 낮음 · <b class="ivlg hi">30–31</b> 높음 · 🎲 = 그 후보만 다시 굴림 · ✎ = 값 고치기 (0–31) · <b class="ivlg big">★ 합 ${BIG} 초과</b> = 다시 굴리기 전에 한 번 더 묻는다</div>
   <div class="ivhad" id="ivhad"><div><b>남아 있는 후보가 없다</b><div class="small dim">${when ? `${when.getMonth() + 1}/${when.getDate()} 에 ${lg.by ? esc(lg.by) + ' 이(가) ' : ''}깐 값이다 · ` : ''}${m.src === 'maker' && m.mkIvSig ? '제작기 시트에서 깐 값 · ' : ''}후보를 남기기 전에 깐 포켓몬이라 지금 값만 있다. 새 후보가 필요하면 「🎲 굴리기」 — 적용을 누르기 전까지 지금 값은 그대로</div></div><button class="btn pri" id="ivroll">🎲 굴리기 (${count}회)</button></div>
   <div class="ivgrid" id="ivbox"></div>
   <div class="row" id="ivbtns" style="margin-top:12px"><button class="btn ghost" id="ivre">전부 다시 굴림</button><button class="btn ghost" id="ivadd">+ 추가 굴림</button><span class="sp"></span><button class="btn pri" id="ivok">적용</button></div>`);
    const draw = () => {
      const empty = !rolls.length;
      $('#ivbtns', md).style.display = empty ? 'none' : '';
      const hb = $('#ivhad', md);
      if (hb) hb.style.display = empty ? '' : 'none';
      $('#ivcnt', md).textContent = `육성 ${(t.ranks || {})['육성'] || '-'} → ${count}회${used.extra ? ' + 추가 ' + used.extra + '회' : ''}`;
      $('#ivbox', md).innerHTML = rolls
        .map((r, i) => {
          const sum = S().ivSum(r);
          return `<div class="ivc ${chosen === i ? 'on' : ''} ${sum > BIG ? 'big' : ''}" data-iv="${i}"><div class="ivh"><span class="dim">#${i + 1}</span>${had && same(r, m.iv) ? '<span class="ivcur">지금 값</span>' : ''}<span class="sp"></span>${edited.has(i) ? '<span class="ivmod">수정됨</span>' : ''}<span class="ivsum ${sum > BIG ? 'big' : ''}">${sum > BIG ? '★ ' : ''}합 ${sum}</span><button class="btn xs ghost" data-ivr="${i}" title="이 후보만 다시 굴림">🎲</button><button class="btn xs ghost ${editing === i ? 'on' : ''}" data-ive="${i}" title="${editing === i ? '고치기 끝' : '이 후보 값 고치기'}">${editing === i ? '✓' : '✎'}</button></div>${editing === i ? ivEdit(r, i) : ivTable(r)}</div>`;
        })
        .join('');
      md.querySelectorAll('[data-iv]').forEach(
        b =>
          (b.onclick = () => {
            chosen = +b.dataset.iv;
            draw();
          })
      );
      md.querySelectorAll('[data-ivr]').forEach(
        b =>
          (b.onclick = e => {
            e.stopPropagation();
            const i = +b.dataset.ivr;
            const sum = S().ivSum(rolls[i]);
            if (sum > BIG && !confirm(`#${i + 1} 은 합 ${sum} — ${BIG} 넘는 후보다. 정말 다시 굴릴까?`)) return;
            rolls[i] = S().rollIv(m);
            used.one++;
            edited.delete(i);
            if (editing === i) editing = -1;
            if (chosen === i) chosen = -1;
            keep();
            draw();
          })
      );
      md.querySelectorAll('[data-ive]').forEach(
        b =>
          (b.onclick = e => {
            e.stopPropagation();
            const i = +b.dataset.ive;
            editing = editing === i ? -1 : i;
            draw();
            if (editing === i) {
              const f = md.querySelector(`[data-ivi="${i}"]`);
              f && f.select();
            }
          })
      );
      md.querySelectorAll('[data-ivi]').forEach(f => {
        f.onclick = e => e.stopPropagation();
        f.onchange = () => {
          const i = +f.dataset.ivi,
            k = +f.dataset.ivk;
          let v = Math.round(+f.value);
          if (!isFinite(v)) v = 0;
          const fixed = rolls[i].slice();
          fixed[k] = v;
          v = S().ivNorm(fixed, m)[k];
          if (rolls[i][k] !== v) {
            rolls[i] = rolls[i].slice();
            rolls[i][k] = v;
            if (!edited.has(i)) {
              edited.add(i);
              used.edit++;
            }
            keep();
          }
          draw();
          const n = md.querySelector(`[data-ivi="${i}"][data-ivk="${k + 1}"]`);
          n && n.select();
        };
        f.onkeydown = e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            f.onchange();
          }
        };
      });
    };
    draw();
    $('#ivre', md).onclick = () => {
      const big = rolls.filter(r => S().ivSum(r) > BIG).length;
      if (!confirm(`후보 ${rolls.length}개가 전부 새로 바뀐다.${big ? `\n합 ${BIG} 넘는 후보 ${big}개도 같이 사라진다.` : ''}\n정말 다시 굴릴까?`))
        return;
      rolls = S().hatch(count + used.extra, m);
      used.all++;
      chosen = -1;
      editing = -1;
      edited.clear();
      keep();
      draw();
    };
    {
      const rb = $('#ivroll', md);
      if (rb)
        rb.onclick = () => {
          rolls = S().hatch(count, m);
          used.all++;
          chosen = -1;
          editing = -1;
          edited.clear();
          keep();
          draw();
        };
    }
    $('#ivadd', md).onclick = () => {
      rolls.push(S().rollIv(m));
      used.extra++;
      keep();
      draw();
      const g = $('#ivbox', md);
      g.lastElementChild && g.lastElementChild.scrollIntoView({ block: 'nearest' });
    };
    $('#ivok', md).onclick = async () => {
      if (chosen < 0) return A().toast('하나 골라 줘');
      const m1 = ctx().r.mons[mid] || m;
      const nm = JSON.parse(JSON.stringify(m1));
      nm.iv = rolls[chosen];
      nm.ivRolls = { rolls: rolls.map(r => r.slice()), x: used.extra, r: used.one + used.all };
      nm.ivLog = { at: Date.now(), n: count, x: used.extra, r: used.one + used.all, by: A().ST.role === 'gm' ? 'GM' : A().ST.name || '' };
      recalc(nm, t);
      A().closeModal();
      const note = [
        used.extra ? `추가 ${used.extra}회` : '',
        used.one ? `개별 다시 굴림 ${used.one}회` : '',
        used.all ? `전부 다시 굴림 ${used.all}회` : '',
        edited.has(chosen) ? '고른 후보는 손으로 고침' : used.edit ? `다른 후보 ${used.edit}개 손으로 고침` : ''
      ]
        .filter(Boolean)
        .join(' · ');
      if (await putMon(mid, m1, nm)) A().sysLog(`${m.name} 알까기 → ${nm.iv.join('/')} (합 ${S().ivSum(nm.iv)})${note ? ' · ' + note : ''}`);
    };
  }

  /* ---------- 한 장 요약 (망령 10-22): 포켓몬 하나를 한 장으로 — 그림 · 타입 · 특성 · 소지품 · 능력치 막대 · 받는 상성 · 기술 · 전용 · 포텐셜 · 메모. PNG 로 저장 ---------- */
  const GCOL = { E: '#7a7a7a', D: '#4a90d9', C: '#3fb56b', B: '#e6b422', A: '#ff8a3c', AA: '#ff4f7b', AAA: '#a970ff', S: '#e4002b' };
  function cardHTML(m, trName) {
    const tys = (m.teraActive && m.teraEn && m.teraEn !== '-' ? [m.teraEn] : m.types || []).filter(x => x && x !== '-');
    const D = DB();
    const ab = (D.traits || {})[m.ability] || {};
    const abE = String(ab.multi || ab.single || m.abilityEff || '').replace(/<br\s*\/?>/gi, '\n');
    const tot = (m.base || []).reduce((a, v) => a + (+v || 0), 0);
    const mul = {};
    for (const ty of TYPES18) mul[ty] = S().effect(ty, tys);
    const grp = [
      [8, '×8', 'x8'],
      [4, '×4', 'x4'],
      [2, '×2', 'x2'],
      [0.5, '×½', 'h'],
      [0.25, '×¼', 'q'],
      [0.125, '×⅛', 'e'],
      [0, '×0', 'z']
    ]
      .map(([v, l, c]) => ({
        l,
        c,
        list: TYPES18.filter(a =>
          v === 8
            ? mul[a] >= 8
            : v === 4
              ? mul[a] === 4
              : v === 2
                ? mul[a] === 2
                : v === 0.5
                  ? mul[a] === 0.5
                  : v === 0.25
                    ? mul[a] === 0.25
                    : v === 0.125
                      ? mul[a] > 0 && mul[a] <= 0.125
                      : mul[a] === 0
        )
      })) /* 11-07 망령 「실로넨 얼음 8배」: 3타입 ×8 · ×⅛ 묶음 */
      .filter(g => g.list.length);
    const pots = (m.pots || []).filter(p => p && p.name && !p.ph);
    const XL = exclList(m).filter(x => x.name);
    const c1 = (() => {
        try {
          return S().typeColor(tys[0] || 'Normal').bg;
        } catch (e) {
          return '#e4002b';
        }
      })(),
      c2 = (() => {
        try {
          return S().typeColor(tys[1] || tys[0] || 'Normal').bg;
        } catch (e) {
          return '#e4002b';
        }
      })();
    const sub = [m.role, m.pride ? '프라이드 ' + m.pride : ''].filter(Boolean).join(' · ');
    const egg = (m.egg || []).filter(x => x && x !== '-');
    const MV = (m.moves || []).filter(mv => mv && !mv.hide); /* 10-22 망령: 「숨기기」 한 기술은 한 장 요약 · PNG 에 안 나온다 */
    /* 폼체인지 · 메가진화 (10-24 망령): 시트(로스터) 폼 목록을 먼저. 배틀에서 폼을 바꾼 채 열면 지금 모습이라고 적고 원래 모습을 같이 보인다 */
    const rm = (((A().ST.state || {}).roster || {}).mons || {})[m.rid || m.id];
    const FL = ((rm && rm.forms) || m.forms || []).filter(f => f && f.name);
    const o0 = m.form0 || null;
    const formsH =
      FL.length || o0
        ? `<div class="opc-h">폼체인지 · 메가진화 <span class="dim small">${FL.length}</span></div>${o0 ? `<div class="opc-f on"><span class="opc-pk">원래 모습</span><b>${esc(o0.name || '')}</b><div class="opc-fs mono">${(o0.base || []).map((v, i) => STATS_KO[i] + ' ' + v).join(' · ')}</div></div>` : ''}${FL.map(
            (f, k) => {
              const ty = (f.types || []).filter(t => t && t !== '-');
              const cur = o0 && (m.formIdx === k || m.name === f.name);
              return `<div class="opc-f${cur ? ' cur' : ''}"><span class="opc-pk">${esc(f.kind || '폼체인지')}${cur ? ' · 지금' : ''}</span><b>${esc(f.name)}</b>${ty.map(typeChip).join('')}${f.ability ? ` <span class="opc-v">특성 ${esc(f.ability)}</span>` : ''}<div class="opc-fs mono">${(f.base || []).map((v, i) => STATS_KO[i] + ' ' + v).join(' · ')}</div>${f.cond ? `<div class="opc-e">${esc(f.cond)}</div>` : ''}</div>`;
            }
          ).join('')}`
        : '';
    return `<div class="opc" style="--c1:${c1};--c2:${c2}"><div class="opc-l">
  <div class="opc-hd"><div class="opc-img" style="${m.image ? `background-image:url('${cssu(m.image)}')` : ''}">${m.image ? '' : '<span>그림 없음</span>'}</div>
   <div class="opc-ttl"><div class="opc-nm">${m.partner ? '<span class="opc-star" title="파트너">★</span>' : ''}<b>${esc(m.name)}</b>${m.gender && m.gender !== '-' ? `<span class="opc-gd">${esc(m.gender)}</span>` : ''}<span class="opc-lv">Lv.${esc(m.lv)}</span>${o0 ? `<span class="opc-fnow" title="배틀에서 폼을 바꾼 상태 — 능력치는 지금 모습">폼체인지 중 · 원래 ${esc(o0.name || '')}</span>` : ''}</div>
    ${sub || trName ? `<div class="opc-sub">${esc(sub)}${trName ? `${sub ? ' · ' : ''}<span class="dim">${esc(trName)}</span>` : ''}</div>` : ''}
    <div class="opc-tags">${(m.types || [])
      .filter(x => x && x !== '-')
      .map(typeChip)
      .join(
        ''
      )}${m.tera && m.tera !== '-' ? `<span class="opc-k">테라</span>${typeChip(m.teraEn && m.teraEn !== '-' ? m.teraEn : S().typeEn(m.tera))}` : ''}${egg.length ? `<span class="opc-k">알그룹</span><span class="opc-v">${esc(egg.join(' · '))}</span>` : ''}</div>
   </div></div>
  <div class="opc-ab"><span class="opc-k">특성</span><b>${esc(m.ability || '-')}</b>${abE ? `<div class="opc-e">${potFmt(abE)}</div>` : ''}</div>
  ${[m, ...(m.items2 || [])]
    .filter(x => x && x.item)
    .map(x => {
      const e = String(((D.items || {})[x.item] || {}).eff || x.itemEff || '');
      return `<div class="opc-ab"><span class="opc-k">소지품</span>${MK_ITEMICON.html(x.item)}<b>${esc(x.item)}</b>${e ? `<div class="opc-e">${potFmt(e)}</div>` : ''}</div>`;
    })
    .join('')}
  <div class="opc-st">${STATS_KO.map((k, i) => {
    const v = +(m.base || [])[i] || 0,
      g = (m.ranks || [])[i] || '';
    const col = GCOL[String(g).replace(/[+-]+$/, '')] || '#888';
    return `<div class="opc-sr"><span class="opc-sl">${k}</span><span class="opc-bar"><i style="width:${Math.min(100, (v / 180) * 100)}%;background:${col}"></i></span><b class="opc-g" style="background:${col}">${esc(g)}</b><span class="mono opc-sv">${v}</span><span class="mono dim opc-sa">${esc((m.stats || [])[i] ?? '')}</span></div>`;
  }).join('')}<div class="opc-tot small dim">종족치 합 <b class="mono">${tot}</b> · 오른쪽은 실수치</div></div>
   <div class="opc-ty"><div class="opc-h">받는 상성${m.teraActive ? ' <span class="dim small">(테라스탈)</span>' : ''}</div>${grp.length ? grp.map(g => `<div class="opc-tg ${g.c}"><i>${g.l}</i><div>${g.list.map(typeChip).join('')}</div></div>`).join('') : '<div class="small dim">약점·내성 없음</div>'}</div></div>
  <div class="opc-flow"><div class="opc-mvc">${
    MV.length
      ? `<div class="opc-h">기술 <span class="dim small">${MV.length}</span></div>${MV.map(mv => {
          const pr = +mv.prio || 0;
          return `<div class="opc-m" style="--tc:${typeCol(mv.typeEn)}"><div class="opc-mh">${typeChip(mv.typeEn)}<b>${esc(mv.name)}</b><span class="sp"></span><span class="mvcat c-${{ 물리: 'p', 특수: 's', 변화: 'x' }[mv.cat] || 'x'}">${esc(mv.cat || '-')}</span></div><div class="opc-mm">위력 <b>${esc(mv.pow || '-')}</b> · 명중 <b>${esc(mv.acc || '필중')}</b> · ${esc(mv.range || '-')}${pr ? ` · 우선 <b>${pr > 0 ? '+' + pr : pr}</b>` : ''}</div>${mv.eff ? `<div class="opc-e">${potFmt(mv.eff)}</div>` : ''}</div>`;
        }).join('')}`
      : ''
  }
  </div><div class="opc-ptc">${formsH}${XL.length ? `<div class="opc-h">${(((ctx().r || {}).trainers || {})[m.tid] || {}).wild ? '야생 포텐셜' : '전용 포텐셜'}</div>${XL.map(x => `<div class="opc-x"><b>『${esc(x.name)}』</b>${x.eff ? `<div class="opc-e">${potFmt(String(x.eff).replace(/<br\s*\/?>/gi, '\n'))}</div>` : ''}</div>`).join('')}` : ''}
  ${
    pots.length
      ? `<div class="opc-h">포텐셜 <span class="dim small">${pots.length}</span></div><div class="opc-ptg">${pots
          .map(p => {
            const k = potKind(p.kind);
            return `<div class="opc-p" style="--ph:${POT_HUE[k.lab] || '#3fc7c0'}"><span class="opc-pk">${esc(k.lab || '')}</span><b>『${esc(p.name)}』</b>${p.eff ? `<div class="opc-e">${potFmt(String(p.eff).replace(/<br\s*\/?>/gi, '\n'))}</div>` : ''}</div>`;
          })
          .join('')}</div>`
      : ''
  }
  ${m.memo ? `<div class="opc-h">메모</div><div class="opc-e opc-memo">${esc(m.memo)}</div>` : ''}</div></div></div>`;
  }
  function openCard(m, trName) {
    if (!m) return;
    const ST = A().ST;
    const canDc = !!(DBS() && DBS().bbs && DBS().bbs.dcCard) && (ST.role === 'gm' || ST.role === 'seat');
    const md = A().openModal(
      `<div class="mhead"><h2>한 장 요약</h2><span class="sp"></span>${canDc ? '<button class="btn sm" data-odc title="이 요약을 그림으로 만들어 디스코드의 정해 둔 스레드에 올린다 (GM 이 학교 게시판 「🔗 디스코드」에서 이어 둔 곳)">디코로</button>' : ''}<button class="btn sm" data-opng title="이 요약을 그림 파일로 저장">PNG 저장</button><button class="btn ghost" data-x>닫기</button></div><div class="opc-wrap">${cardHTML(m, trName)}</div>`
    );
    md.classList.add('wide', 'opcbox');
    const shot = async () => {
      const el = $('.opc', md);
      if (!window.html2canvas)
        await new Promise((ok, no) => {
          const sc = document.createElement('script');
          sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
          sc.onload = ok;
          sc.onerror = () => no(new Error('html2canvas 를 불러오지 못했다'));
          document.head.appendChild(sc);
        });
      const raw = await window.html2canvas(el, {
        backgroundColor: '#141414',
        scale: 2,
        useCORS: true,
        onclone: (cd, ce) => {
          try {
            window.OM_PNGFIX && window.OM_PNGFIX(cd, ce);
          } catch (e) {}
        }
      });
      return window.OM_PNGLIGHT(raw, el, 2);
    };
    $('[data-opng]', md).onclick = async () => {
      try {
        const cv = await shot();
        const a = document.createElement('a');
        a.download = (m.name || '포켓몬') + '.png';
        a.href = cv.toDataURL('image/png');
        a.click();
      } catch (err) {
        A().toast('PNG 로 저장하지 못했다 (' + err.message + ')');
      }
    };
    /* 11-02 망령 「한 장 요약 옆에 디코로 버튼 — 지정해 둔 스레드에」: 그림(webp) → 저장소 oremas/dc/<방>/ → om_dc_card (서버가 웹후크로 보낸다) */
    const bd = $('[data-odc]', md);
    if (bd)
      bd.onclick = async () => {
        if (bd.disabled) return;
        const lab = bd.textContent;
        bd.disabled = true;
        bd.textContent = '그리는 중…';
        try {
          const cv = await shot();
          const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9));
          if (!blob) throw new Error('그림을 만들지 못했다');
          bd.textContent = '올리는 중…';
          const url = await DBS().uploadImage('dc/' + ST.room + '/' + (m.id || 'card'), blob);
          const t = ((ST.state.roster || {}).trainers || {})[m.tid] || {};
          const tn = trName || t.name || '';
          const av = tn && A().portraitOf ? A().portraitOf(tn, t.image) : t.image || '';
          bd.textContent = '보내는 중…';
          const id = await DBS().bbs.dcCard(ST.room, ST.secret, {
            title: m.name || '포켓몬',
            sub: tn,
            img: url,
            who: { n: tn || m.name || '', img: /^https?:\/\//.test(av || '') ? av : '' }
          });
          let r = null;
          for (let i = 0; i < 12; i++) {
            await new Promise(z => setTimeout(z, 900));
            try {
              r = await DBS().bbs.dcCardResult(ST.room, ST.secret, id);
            } catch (e) {
              r = null;
              break;
            }
            if (r && !r.wait) break;
          }
          if (!r || r.wait) A().toast('디스코드로 보냈다 (대답은 아직 — 디스코드에서 확인해 줘)');
          else if (r.status >= 200 && r.status < 300) A().toast('디스코드에 올렸다');
          else {
            let c = 0,
              msg = '';
            try {
              const j = JSON.parse(r.body || '{}');
              c = j.code;
              msg = j.message || '';
            } catch (e) {}
            A().toast(
              '디스코드가 거절했다 — ' +
                (c === 10003
                  ? '스레드를 찾지 못했다 (GM: 게시판 「🔗 디스코드」에서 스레드 링크 다시)'
                  : c === 10015
                    ? '웹후크가 없다 (GM: 다시 이어 줘)'
                    : r.error || msg || '오류 ' + r.status)
            );
          }
        } catch (err) {
          const msg = String((err && err.message) || err);
          A().toast(
            /function|PGRST202/i.test(msg)
              ? '디스코드 연동이 아직 없다 — Supabase 에 supabase/patch_2026-11-02_게시판_디스코드.sql 을 실행해 줘'
              : '디스코드로 보내지 못했다: ' + msg
          );
        }
        bd.disabled = false;
        bd.textContent = lab;
      };
  }
  /* 10-24 망령: 제작기에서 스탠딩을 나중에 넣은 시트 — 방의 시트에 스탠딩이 비어 있으면 제작기에서 스탠딩 · 그림을 채운다 (비어 있는 칸만, 방에서 고친 건 그대로).
    GM 화면에서 방에 들어올 때 한 번 (트레이너마다 제작기 문서 하나씩만 읽는다) */
  let FILLED = false;
  async function fillStands() {
    if (FILLED || A().ST.role !== 'gm' || !A().loadMakerParty) return;
    FILLED = true;
    const R = A().ST.state.roster || {};
    const T = R.trainers || {},
      M = R.mons || {};
    let n = 0;
    const sOf = d =>
      (Array.isArray(d && d.stands) ? d.stands : [])
        .filter(x => x && x.src)
        .map(x =>
          Object.assign(
            { label: x.label || '기본', src: x.src, point: +x.point || 0 },
            x.kind === 'stand' || x.kind === 'portrait' ? { kind: x.kind } : {},
            +x.waist ? { waist: +x.waist } : {},
            window.OM_STANDS.extra(x)
          )
        );
    for (const t of Object.values(T)) {
      const ms = Object.values(M).filter(m => m.tid === t.id);
      if (!(t.mkId || ms.some(m => m.src === 'maker'))) continue;
      if ((t.stands || []).length && ms.every(m => (m.stands || []).length)) continue;
      /* 10-24 망령(이그레스): 스탠딩이 없는 포켓몬은 흔하니 매번 읽지 않는다 — 트레이너마다 이 브라우저에서 하루 한 번만 제작기를 본다 */
      const ck = 'om_fs:' + (A().ST.room || '') + ':' + t.id;
      let last = 0;
      try {
        last = +localStorage.getItem(ck) || 0;
      } catch (e) {}
      if (Date.now() - last < 86400000) continue;
      try {
        localStorage.setItem(ck, String(Date.now()));
      } catch (e) {}
      let mk;
      try {
        mk = await A().loadMakerParty(t.mkId || t.id);
      } catch (e) {
        continue;
      }
      if (!mk) continue;
      const td = (mk.trainers || []).find(x => x.id === (t.mkId || t.id));
      if (td && !(t.stands || []).length) {
        const d = (td.data && td.data.data) || td.data || {};
        const st = sOf(d);
        if (st.length) {
          await A().set(['roster', 'trainers', t.id, 'stands'], st);
          await A().set(['roster', 'trainers', t.id, 'standActive'], +d.standActive || 0);
          n++;
        }
      }
      for (const m of ms) {
        if ((m.stands || []).length) continue;
        const pd = (mk.pokemon || []).find(x => x.id === (m.rid || m.id));
        if (!pd) continue;
        const d = (pd.data && pd.data.data) || pd.data || {};
        const st = sOf(d);
        if (st.length) {
          await A().set(['roster', 'mons', m.id, 'stands'], st);
          await A().set(['roster', 'mons', m.id, 'standActive'], +d.standActive || 0);
          n++;
        }
      }
    }
    if (n) A().toast(`제작기에서 스탠딩 ${n}개를 채웠다`);
  }
  return {
    foldOf,
    openFolders,
    render,
    UI,
    sockOfTeam,
    itemSock,
    importTrainer,
    prepTrainer,
    commitTrainer,
    syncDiff,
    syncAsk,
    refreshFromMaker,
    potFmt,
    potKind,
    trCls,
    POT_HUE,
    openCard,
    cardHTML,
    fillStands,
    openImport
  };
})();
