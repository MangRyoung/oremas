/* ⚠ 만들어지는 파일 — js/sg_room/ 의 조각을 고치고 `node tools/parts.js` 로 다시 만든다. 이 파일을 직접 고치면 다음에 만들 때 사라진다. */
/* ── 조각 01_base.js — 바탕: 상태 읽기 · 권한 · 자리 ── */
/* ---------- 시노비가미 플롯 배틀 (12-01 망령 「웹툴에선 채팅 기능은 가져오되 배틀에선 시노비 플롯 특유로 UI 를 변경」) ----------
   방 설정 「시노비가미 방」(rp.sys = 'sg')이면 배틀 탭 자리에 이 화면이 뜬다 (늦게 부르는 모듈 OM_LAZY.sg).
   12-01 망령 「체력 칸은 왼쪽에 세로로 · 에리어 칸은 넓직하게 · 플롯 배치하면 토큰이 거기로 이동 · 평소엔 1~6 만, 0 과 7 은 인법 · 오의 · GM 조작으로만」.
   담는 곳 (SQL 을 안 바꾸고 좌석 권한 규칙에 맞춘 자리):
     battle.sg                {round, phase:'plot'|'open', field, hen:[상태이상 표]}   — GM 이 쓴다
     battle.trainers.<id>.sg  {kind, life:{분야:false=잃음}, ex, exLost, hencho:[], pos:0~7|null, out}  — 닌자 한 명. 그 자리 PL 도 쓴다
     ready.<id>               = 플롯을 낸 라운드 (모두에게 보이는 「냈음」 표시)
     비밀(om_secret)          PL = kind 'cmd' · id = 자리 {sg:{r, plot}} / GM = kind 'sgplot' · id 'gm' {r, plots:{id:n}} — 공개 전에는 본인과 GM 만 읽는다
   닌자는 이어 둔 세션 노트 캠페인의 닌자 시트(pc.sg · sgnp · GM 이면 sgn)에서 불러온다. 상태이상 표는 제작기 문서 표의 sgdb/hencho_* . */
'use strict';
window.OM_SG_UI = (() => {
  const A = () => window.OM_APP;
  const S = () => window.OM_STORE;
  const esc = s => A().esc(s);
  const FIELDS = ['기술', '체술', '인술', '모술', '전술', '요술'];
  const BATTLEFIELDS = ['평지', '수중', '고소', '악천후', '혼잡', '위험지대'];
  /* 12-01 망령 「전부 다」(전장 효과): 전장마다의 자동 효과 — evade 회피 판정 보정 · fumble 펌블치 더하기 · fumbleDmg 펌블하면 접근전 대미지 · range 공격 인법 간격 더하기 ·
     roundRoll 라운드 끝에 1D6 이 지난 라운드 수 이하면 모두 접근전 대미지 1. 숫자는 감우 기억값 — 망령 확인 필요 */
  /* 12-01 망령 「필요한 배경 자체는 nai 로 뽑아봐」: 기본 전장 여섯의 플롯 칸 배경(NAI V5 Full 1216×832 · 공유 저장소 oremas/sg/field) */
  const FIELD_ART = 'https://jsnvqcvwspxzfnhdethl.supabase.co/storage/v1/object/public/oremas/sg/field/';
  const FIELD_FX = {
    평지: { bg: FIELD_ART + 'plain_mx4dcaw6.webp', icon: '🌾', note: '효과 없음' },
    수중: { bg: FIELD_ART + 'water_mx4dcaw6.webp', icon: '🌊', evade: -2, note: '회피 판정 −2' },
    고소: { bg: FIELD_ART + 'height_mx4dcaw6.webp', icon: '⛰', fumbleDmg: 1, note: '펌블하면 접근전 대미지 1' },
    악천후: { bg: FIELD_ART + 'storm_mx4dcaw6.webp', icon: '⛈', range: 1, note: '공격 인법 간격 +1' },
    혼잡: { bg: FIELD_ART + 'crowd_mx4dcaw6.webp', icon: '👥', fumble: 1, note: '펌블치 +1' },
    위험지대: { bg: FIELD_ART + 'danger_mx4dcaw6.webp', icon: '☠', roundRoll: true, note: '라운드 끝 1D6 ≤ 지난 라운드 수면 모두 접근전 대미지 1' }
  };
  const MY = { round: -1, plots: {}, extra: {}, loaded: '' }; /* 이번 라운드에 내가 고른 플롯 (공개 전에는 이 브라우저와 비밀 칸에만) */
  const battle = () => A().ST.state.battle || {};
  const meta = () => battle().sg || {};
  const round = () => +meta().round || 1;
  const phase = () => meta().phase || 'plot';
  const isGm = () => A().ST.role === 'gm';
  /* 12-18 망령 「PL에게 숨기기 버튼이 안보여요」: 편(side)은 닌자 칸 맨 위(battle.trainers[id].side)에 있고 sg 안에는 없어서, c.side 를 보는 곳
     (시트 탭 NPC 표시 · 숨기기 단추 · 세션 노트 링크 · 에필로그 PC 목록 · 전투 기록 NPC 표시)이 모두 NPC 를 못 알아봤다 — 여기서 같이 꺼내 준다 */
  const chars = () =>
    Object.entries(battle().trainers || {})
      .filter(([, t]) => t && t.sg)
      .map(([id, t]) => Object.assign({ id, name: t.name || id, image: t.image || '', side: t.side || '' }, t.sg));
  /* 12-19 시노비 피드백 「캐릭터 꺼내기만 해도 전투에 참가 … 전투 참가/전투참가제외는 따로」: bench = 방에는 있지만 전투 밖(탈락과 다름).
     플롯 · 공개 · 속도 칸 토큰 · 인법/오의 상대 · 라운드 끝 처리는 전투에 든 닌자(fighting)만 센다. 드라마 판정 · 감정 · RP 카드는 그대로 */
  const fighting = c => !c.out && !c.bench;
  /* 12-14 전체 검토: 그림 없는 닌자의 머리글자 — 방에 같은 첫 글자가 또 있으면(「시험 갑」 · 「시험 을」) 마지막 글자로 갈라 보인다 */
  function initialOf(c) {
    const name = String((c && c.name) || '').replace(/\s/g, '');
    const first = name.slice(0, 1);
    const clash = chars().some(
      o =>
        o.id !== c.id &&
        String(o.name || '')
          .replace(/\s/g, '')
          .slice(0, 1) === first
    );
    return clash ? name.slice(-1) : first;
  }
  const seated = id => !!(A().ST.state.seats || {})[id];
  const mine = id => A().ST.seat === id;
  const canEdit = id => isGm() || mine(id);
  /* 플롯을 내가 대신 정하는 닌자: PL 은 자기 자리, GM 은 아무도 안 앉은 닌자 */
  const plotter = id => (isGm() ? !seated(id) : mine(id));
  const ready = id => +(A().ST.state.ready || {})[id] === round();
  /* 전투 중(플롯이 공개된 뒤)에만 전장 효과가 든다 */
  /* 12-01 망령 「지형 효과 자체 제작이나 커스텀 기능 있으면 좋을듯」: GM 이 만든 전장은 방(battle.sg.fields 목록)에 두고, 기본 전장 표와 한 표로 읽는다 */
  const customFields = () => (meta().fields || []).filter(f => f && f.n && !FIELD_FX[f.n]);
  const fieldNames = () => BATTLEFIELDS.concat(customFields().map(f => f.n));
  const fieldOf = name => FIELD_FX[name] || customFields().find(f => f.n === name) || FIELD_FX.평지;
  const fieldFx = () => (phase() === 'open' ? fieldOf(meta().field || '평지') : {});
  const henOf = name => (meta().hen || []).find(h => h.n === name) || {};
  const glossOf = (type, name) => ((meta().gloss || []).find(g => g.type === type && g.n === name) || {}).fx || '';
  const path = (id, ...rest) => ['battle', 'trainers', id, 'sg', ...rest];

  /* ── 조각 01_icons.js — 닌자 화면 아이콘 (선 그림 SVG) ── */
  /* 12-15 망령 「이런건 이미지도 좀 넣고 아이콘도 넣고 ui 보강 좀 해 … 닌자 테마로 좀 더 꾸미면서」: 사이클 기록 · 전투 기록 · 결산 창이 쓰는 작은 아이콘.
     24 칸 viewBox · 선 색은 currentColor(테마를 따른다) — 이모지 대신 쓰면 테마마다 모양이 흔들리지 않는다 */
  const SG_ICON = {
    moon: '<path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z"/>',
    flame:
      '<path d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-3.6 3-5.4 3.5-9.3 2.4 1.5 3.4 3.6 3.6 5.4.9-.8 1.4-2 1.5-3.2 2.4 2 4.4 4.3 4.4 7.3 0 3.5-2.5 6-6.5 6z"/>',
    sunrise: '<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 6v3M5 9.5l1.8 1.8M19 9.5l-1.8 1.8M8 21h8"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.3" fill="currentColor"/><circle cx="15" cy="15" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
    scroll: '<path d="M7 4h11a2 2 0 0 1 2 2v1H9M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V9M7 4a2 2 0 0 1 2 2v12M12 11h5M12 14.5h5"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    swords: '<path d="M4 4l10 10M20 4L10 14M14 14l-2 2M10 14l2 2M6.5 17.5l-3 3M17.5 17.5l3 3M8 16l-2-2M16 16l2-2"/>',
    mask: '<path d="M5 5c2.5 1 11.5 1 14 0 .6 6.5-1.5 13-7 14-5.5-1-7.6-7.5-7-14z"/><path d="M8.5 10.5c.8-.6 1.9-.6 2.7 0M12.8 10.5c.8-.6 1.9-.6 2.7 0M9.5 15c1.6 1 3.4 1 5 0"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    pin: '<path d="M12 21s-6-6.2-6-11a6 6 0 0 1 12 0c0 4.8-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    brush: '<path d="M18.5 3.5l2 2-9 9-2-2zM9.5 12.5c-2.5-.2-4.5 1.5-4.5 4 0 1.5-1 2.5-2 3 3 .8 7 .2 7.5-3.5z"/>',
    skull:
      '<path d="M12 3.5c-4.4 0-7.5 3-7.5 7 0 2.4 1.2 4 2.5 5v3h10v-3c1.3-1 2.5-2.6 2.5-5 0-4-3.1-7-7.5-7z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10.5 18.5v-2M13.5 18.5v-2"/>',
    shuriken: '<path d="M12 2.5l2 7.5 7.5 2-7.5 2-2 7.5-2-7.5-7.5-2 7.5-2z"/><circle cx="12" cy="12" r="1.6"/>',
    seal: '<rect x="4.5" y="4.5" width="15" height="15" rx="1.5"/><path d="M8.5 9h7M8.5 12h7M8.5 15h4"/>'
  };
  const sgIcon = (name, cls) =>
    SG_ICON[name]
      ? `<svg class="sgi ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SG_ICON[name]}</svg>`
      : '';
  /* 닌자 얼굴 동그라미 — 그림이 없으면 머리글자. size: 'xs' 22 · 'sm' 30 · 기본 44 · 'lg' 64 */
  function sgFace(c, size) {
    const image = c && c.image;
    const initial = c ? esc(initialOf(c)) : '?';
    return `<span class="sgb-ava ${size || ''}" style="${image ? `background-image:url('${cssu(image)}')` : ''}">${image ? '' : initial}</span>`;
  }
  /* 이름으로 방의 닌자 찾기(옛 기록 줄은 이름만 있다) */
  const charByName = name => chars().find(c => c.name === name) || null;
  /* 탭 머리 — 먹 붓 띠 위에 아이콘 · 제목 · 한 줄 안내 */
  function sgTabHeadHtml(icon, title, hint, right) {
    return `<div class="sgb-tabhead"><span class="sgb-tabmark">${sgIcon(icon)}</span><div class="sgb-tabtitle"><h2>${esc(title)}</h2>${hint ? `<p>${esc(hint)}</p>` : ''}</div>${right || ''}</div>`;
  }
  /* 닌자 상태 — 살아 있으면 생명력 마름모 6칸(남은 만큼 채움), 쓰러졌으면 탈락 · 사망 낙관. n = {dead, out, left} */
  function sgStateHtml(n) {
    if (n.dead || n.out) return `<b class="sgb-fallseal">${sgIcon(n.dead ? 'skull' : 'shuriken')}${n.dead ? '사망' : '탈락'}</b>`;
    const left = Math.max(0, Math.min(6, +n.left || 0));
    const pips = Array.from({ length: 6 }, (unused, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('');
    return `<span class="sgb-lifepips" title="생명력 ${left}">${pips}</span>`;
  }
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

  /* ── 조각 03_plot.js — 플롯 내기 · 공개 · 다음 라운드 ── */
  /* ----- 플롯 ----- */
  async function loadMine() {
    const key = A().ST.room + '|' + round() + '|' + (A().ST.seat || A().ST.role);
    if (MY.loaded === key) return;
    MY.loaded = key;
    MY.round = round();
    MY.plots = {};
    MY.extra = {};
    try {
      if (isGm()) {
        const row = ((await S().secretGet(A().ST.room, A().ST.secret, 'sgplot')) || []).find(r => r.id === 'gm');
        if (row && row.data && +row.data.r === round()) {
          MY.plots = row.data.plots || {};
          MY.extra = row.data.extra || {};
        }
      } else if (A().ST.seat) {
        const row = ((await S().secretGet(A().ST.room, A().ST.secret, 'cmd')) || []).find(r => r.id === A().ST.seat);
        const d = row && row.data && row.data.sg;
        if (d && +d.r === round()) {
          MY.plots = { [A().ST.seat]: +d.plot };
          MY.extra = { [A().ST.seat]: d.extra || [] };
        }
      }
    } catch (e) {}
    draw();
  }
  async function submitPlot(id) {
    const n = +MY.plots[id];
    if (!(n >= 1 && n <= 6)) return A().toast('플롯 값을 먼저 골라 주세요');
    try {
      if (isGm()) await S().secretPut(A().ST.room, A().ST.secret, 'sgplot', 'gm', { r: round(), plots: MY.plots, extra: MY.extra });
      else await S().secretPut(A().ST.room, A().ST.secret, 'cmd', id, { sg: { r: round(), plot: n, extra: extraList(MY.extra[id]) } });
      await A().set(['ready', id], round());
    } catch (e) {
      A().toast('플롯을 못 냈어요: ' + e.message);
    }
  }
  /* 12-19 망령 「플롯 정했는데 정했다 알람이 안 뜨네요 … 전부 다 준비하면 알람 울리게 해」: ready 칸을 지켜보다가 남이 플롯을 내면 「○○ 플롯 정함」 토스트,
     살아 있는 닌자가 모두 내면 GM 화면이 배틀 로그 【준비 완료】 줄을 남긴다 — 그 줄은 app.js notifyReady 가 모두에게 토스트 · 알림음 · 탭 제목으로 알린다.
     어느 탭에서나 돌도록 watchAsks 에서 부른다. 처음 본 상태(새로고침 직후)는 알리지 않고 기억만 한다 */
  const PLOT_SEEN = { round: 0, ids: null };
  function watchPlots() {
    if (phase() !== 'plot') {
      PLOT_SEEN.ids = null;
      return;
    }
    const live = chars().filter(fighting);
    const done = live.filter(c => ready(c.id));
    const before = PLOT_SEEN.round === round() ? PLOT_SEEN.ids : null;
    PLOT_SEEN.round = round();
    PLOT_SEEN.ids = new Set(done.map(c => c.id));
    if (!before) return;
    const fresh = done.filter(c => !before.has(c.id));
    const shown = fresh.filter(c => !plotter(c.id));
    if (shown.length) A().toast(`${shown.map(c => c.name).join(' · ')} — 플롯 정함 (${done.length}/${live.length})`, 3000);
    if (isGm() && fresh.length && done.length === live.length) {
      A().sysLog('【준비 완료】 모든 닌자가 플롯을 정했다 — GM 의 「한꺼번에 공개」를 기다린다', 'battle');
    }
  }
  /* GM: 낸 플롯을 모아 한꺼번에 공개 — 토큰이 그 칸으로 간다 */
  async function reveal() {
    const live = chars().filter(fighting);
    const plots = {};
    const extra = {};
    try {
      const mineRow = ((await S().secretGet(A().ST.room, A().ST.secret, 'sgplot')) || []).find(r => r.id === 'gm');
      if (mineRow && mineRow.data && +mineRow.data.r === round()) {
        Object.assign(plots, mineRow.data.plots || {});
        Object.assign(extra, mineRow.data.extra || {});
      }
      for (const row of (await S().secretGet(A().ST.room, A().ST.secret, 'cmd')) || []) {
        const d = row.data && row.data.sg;
        if (d && +d.r === round()) {
          plots[row.id] = +d.plot;
          extra[row.id] = d.extra || [];
        }
      }
    } catch (e) {
      return A().toast('플롯을 못 읽었어요: ' + e.message);
    }
    const missing = live.filter(c => !(plots[c.id] >= 1 && plots[c.id] <= 6));
    const goOn =
      !missing.length ||
      (await A().askOk(
        `아직 플롯을 안 낸 닌자: ${missing.map(c => c.name).join(' · ')}\n그래도 공개할까요? (안 낸 닌자는 대기선에 남아요)`,
        '공개',
        '그만'
      ));
    if (!goOn) return;
    const ops = live.filter(c => plots[c.id]).flatMap(c => plotOps(c, plots[c.id]));
    live.filter(c => plots[c.id] && extraList(extra[c.id]).length).forEach(c => ops.push([path(c.id, 'extraPlot'), extraList(extra[c.id])]));
    ops.push([['battle', 'sg', 'phase'], 'open'], [['ready'], {}]);
    await A().setMany(ops);
    const line = live
      .filter(c => plots[c.id])
      .sort((x, y) => plots[y.id] - plots[x.id])
      .map(c => `${c.name} ${plots[c.id]}${extraList(extra[c.id]).length ? ` (추가 ${extraText(extra[c.id])})` : ''}`)
      .join(' · ');
    A().sysLog(`【플롯 공개】 라운드 ${round()} — ${line}`, 'battle');
    bossRevealLog();
    try {
      window.OM_CUTIN.phase('플롯 공개', `라운드 ${round()}`, true);
    } catch (e) {}
  }
  async function toggleBench(id) {
    const c = charOf(id);
    if (!isGm() || !c) return;
    const ops = [[path(id, 'bench'), c.bench ? null : true]];
    if (!c.bench) ops.push([path(id, 'pos'), null], [path(id, 'pend'), null]);
    await A().setMany(ops);
    A().sysLog(`${c.name} — ${c.bench ? '전투에 참가해요' : '전투에서 빠져요(방에는 남아요)'}`, 'battle');
  }
  /* 12-19 시노비 피드백 「그림자분신, 나락 등 플롯치를 추가로 지정해둬야하는 인법들이 플롯치를 추가로 지정해두고 공개할 방법이 없습니다」:
     플롯 칸의 「추가 플롯」 — 본 플롯과 함께 비밀 칸에 내고(extra), 공개 때 닌자의 extraPlot 으로 드러난다(패널 · 공개 줄). 효과 처리는 사람이 */
  /* 12-21 시노비 피드백 「추가 플롯들이 2 2 5 3 이런 식으로 나와서 뭐가 어느 인법에 의한건지 텍스트 쓸 수 있게」:
     추가 플롯 하나는 {n: 플롯치, note: 어느 인법 때문인지} — 예전 방에 남은 숫자만의 목록도 같은 꼴로 읽는다 */
  function extraList(list) {
    return (list || []).map(x => (typeof x === 'object' && x ? { n: +x.n, note: String(x.note || '') } : { n: +x, note: '' }));
  }
  function extraText(list) {
    return extraList(list)
      .map(x => (x.note ? `${x.n}(${x.note})` : String(x.n)))
      .join(' · ');
  }
  /* 같은 값이 여러 개일 수 있어(12-21) 표시 토큰 열쇠는 「닌자|몇 번째」 — 그 하나만 지운다 */
  async function dropExtraPlot(key) {
    const [id, index] = [key.slice(0, key.lastIndexOf('|')), +key.slice(key.lastIndexOf('|') + 1)];
    const c = charOf(id);
    const list = extraList(c && c.extraPlot);
    if (!c || !canEdit(id) || !list[index]) return;
    await A().set(
      path(id, 'extraPlot'),
      list.filter((x, i) => i !== index)
    );
    A().sysLog(`${c.name} — 추가 플롯 ${extraText([list[index]])} 표시를 지웠어요`, 'battle');
  }
  function addExtraPlot(id, n) {
    MY.extra[id] = extraList(MY.extra[id])
      .concat({ n, note: '' })
      .sort((a, b) => a.n - b.n);
    draw();
  }
  function dropExtraPick(id, index) {
    MY.extra[id] = extraList(MY.extra[id]).filter((x, i) => i !== index);
    draw();
  }
  /* 메모는 적는 동안 화면을 다시 그리지 않는다(적던 칸이 사라지지 않게) — 내 기억에만 두고 「플롯 정하기」 때 함께 낸다 */
  function noteExtraPick(id, index, text) {
    const list = extraList(MY.extra[id]);
    if (!list[index]) return;
    list[index].note = text.slice(0, 40);
    MY.extra[id] = list;
  }
  /* 12-19 시노비 피드백 「턴 시작 후 플롯 이동도 가능해야」: 공개 뒤 속도 칸 옮기기는 GM 과 그 닌자를 다루는 사람 — 옮긴 것은 배틀 로그에 남긴다 */
  async function movePlot(id, pos) {
    const c = charOf(id);
    if (!canEdit(id) || c.pos === pos) return;
    await A().set(path(id, 'pos'), pos);
    A().sysLog(`【플롯 이동】 ${c.name} — ${c.pos == null ? '대기' : '속도 ' + c.pos} → ${pos == null ? '대기' : '속도 ' + pos}`, 'battle');
  }
  /* 12-19 시노비 피드백 「라운드 종료 타이밍이 있어야 할 듯 … 이때 들어가는 처리들이 좀 있기도 해서 (예: 극지, 유도)」:
     공개(open) → GM 의 「라운드 끝」(phase 'end' — 토큰은 이번 라운드 칸에 남는다) → 「다음 라운드」. 라운드 끝 처리(미뤄 둔 대미지 · 폭위/군세 · 전장(극지) · 맹독/기아)는
     「라운드 끝」에서 하고, 인법 · 상태이상 · 전장 글에 「라운드 끝/종료」가 적힌 것은 알림 줄로 띄운다(처리는 사람이) */
  async function roundEnd() {
    if (phase() !== 'open') return;
    await A().set(['battle', 'sg', 'phase'], 'end');
    A().sysLog(`【라운드 ${round()} 끝】 라운드 끝 처리를 해요 — 끝나면 GM 이 「다음 라운드」`, 'battle');
    await roundEndSteps();
    roundEndNotes();
  }
  async function roundEndSteps() {
    await releaseHeld();
    await bossRoundEnd();
    await fieldRoundRoll();
    roundEndRolls();
  }
  async function nextRound(end) {
    if (end) await recordHall();
    if (!end && phase() === 'open') await roundEndSteps();
    else await releaseHeld();
    const ops = chars().map(c => [path(c.id, 'pos'), null]);
    chars().forEach(c =>
      ops.push(
        [path(c.id, 'cost'), null],
        [path(c.id, 'usedNin'), null],
        [path(c.id, 'wave'), null],
        [path(c.id, 'guess'), null],
        [path(c.id, 'pend'), null],
        [path(c.id, 'acted'), null],
        [path(c.id, 'extraPlot'), null]
      )
    );
    ops.push([['battle', 'sg', 'ougiNow'], null], [['battle', 'sg', 'ougiWait'], null], [['battle', 'sg', 'peek'], null]);
    chars().forEach(c => ops.push([path(c.id, 'waveSkip'), null]));
    if (end) chars().forEach(c => ops.push([path(c.id, 'hencho'), (c.hencho || []).filter(h => henOf(h).when !== 'scene')]));
    /* 12-14 전체 검토: 쓰는 순간 방 상태가 바로 바뀌므로 다음 라운드 수는 쓰기 전에 잡는다(알림이 한 라운드 앞서 나갔다) */
    const nextNo = end ? 1 : round() + 1;
    ops.push([['battle', 'sg', 'phase'], 'plot'], [['battle', 'sg', 'round'], nextNo], [['ready'], {}]);
    if (end) chars().forEach(c => c.dead || ops.push([path(c.id, 'out'), false]));
    if (end) chars().forEach(c => c.yoma && ops.push([path(c.id, 'yoma'), null]));
    /* 12-01 17:52 점검: 전투가 끝나면 그 전투에서만 쓰던 것(마지막 판정 · 손으로 고친 펌블치 · 걸려 있던 대미지 · 고르기)을 치운다 */
    if (end) ops.push([['battle', 'sg', 'lastJudge'], null]);
    if (end) chars().forEach(c => ops.push([path(c.id, 'fumbleMod'), null], [path(c.id, 'hurt'), null], [path(c.id, 'shot'), null]));
    await A().setMany(ops);
    A().sysLog(end ? '【전투 종료】' : `【라운드 ${nextNo}】 플롯을 정해 주세요`, 'battle');
  }

  /* ── 조각 04_judge.js — 시트 읽기 · 목표값 · 2D6 판정 · 효과음 ── */
  /* ----- 판정 · 인법 · 오의 · 상태이상 자동화 (12-01 망령 「다음 작업 계속」) -----
     목표값 계산은 세션 노트의 js/sg_db.js(NT_SG_DB)를 그대로 불러 쓴다 (OM_LAZY.sgdb — 특기표 · 거리 계산을 두 벌 두지 않는다).
     시트(특기 · 인법 · 오의)는 방 상태에 넣지 않고 이어 둔 노트에서 읽어 이 브라우저에만 둔다: GM 은 온 시트, PL 은 공개 쪽 + 자기 것 */
  const X = () => window.NT_SG_DB;
  const SHEETS = { key: '', map: {} };
  /* 12-19 시노비 피드백 「세션노트에서 감정 추가해도 웹툴의 감정/배경 항목에서 확인되지 않는」: fresh = 같은 방 · 같은 닌자여도 다시 읽는다(한 장 요약을 열 때).
     읽은 뒤 시트 인물란의 감정을 방의 맺은 감정에 맞춘다(syncFeels) */
  async function loadSheets(fresh) {
    const key =
      A().ST.room +
      '|' +
      chars()
        .map(c => c.id)
        .join(',');
    if ((SHEETS.key === key && !fresh) || !chars().length) return;
    SHEETS.key = key;
    try {
      const camp = await window.OM_NOTES.linked();
      const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['pc', 'pcp', 'sgn', 'sgnp']);
      const pick = (kind, id) => (docs.find(d => d.kind === kind && d.id === id) || {}).data || null;
      for (const c of chars()) {
        SHEETS.map[c.id] = (pick('pcp', c.id) || {}).sg || pick('sgn', c.id) || (pick('pc', c.id) || {}).sg || pick('sgnp', c.id) || null;
      }
      await syncFeels();
    } catch (e) {}
    draw();
  }
  const sheetOf = id => SHEETS.map[id] || null;
  /* 12-13 「비밀 → 추가 비밀 같은 게 있는 경우도」: 비밀을 넘길 때 세션 노트 시트의 추가 비밀(secretsX)도 함께 — 넘기는 글은 이 함수 하나로 */
  const secretOf = sheet =>
    [(sheet || {}).secret, ...((sheet || {}).secretsX || []).filter(x => x && x.t).map(x => `【${x.n || '추가 비밀'}】\n${x.t}`)]
      .filter(Boolean)
      .join('\n\n');
  const charOf = id => chars().find(c => c.id === id);
  const henCount = (c, auto) => (c.hencho || []).filter(h => henOf(h).auto === auto).length;
  const lockedOf = (c, auto) => (c.locks || []).filter(l => henOf(l.h).auto === auto).map(l => l.what);
  /* 펌블치: 기본 2, 플롯이 공개된 전투 중에는 자기 속도, 불덩어리마다 +1, 손으로 고친 만큼(fumbleMod — 행동 칸 머리에서) */
  /* 규칙 4.03.02 「펌블치는 12 이상이 되지 않는다」 → 11 에서 멈춘다 */
  const FUMBLE_MAX = 11;
  const fumbleOf = (c, calm) =>
    Math.min(
      FUMBLE_MAX,
      (!calm && phase() === 'open' && c.pos != null ? Math.max(2, c.pos) : 2) +
        henCount(c, 'fumble_up') +
        (calm ? 0 : +fieldFx().fumble || 0) +
        (+c.fumbleMod || 0)
    );
  /* 12-01 17:08 망령 「부위 소실에 의한 판정치 변경 안되고 있는거 아님?」: 생명력을 잃은 분야의 특기는 가진 것으로 치지 않는다 —
     목표값은 남은 분야의 특기에서만 센다(마비로 막힌 특기도 뺀다) */
  /* 12-01 18:59 망령 「특기가 하나도 없으면 난이도 12라고 쳐둬」: 쓸 수 있는 특기가 하나도 없으면(안 가졌거나, 잃은 분야 · 봉인으로 다 막혔거나) 목표값 12 —
     전에는 목표값을 못 구해 손으로 묻는 창이 떴다(시트를 못 읽은 것처럼 보였음) */
  const NO_SKILL_GOAL = { value: 12, by: '', d: 0, none: true };
  function targetOf(id, skill) {
    const sheet = sheetOf(id);
    if (!sheet || !X()) return null;
    const gaps = skillGaps(sheet);
    const c = charOf(id) || {};
    const locked = lockedOf(c, 'skill_lock');
    /* 에너미로 만든 시트(flat)의 생명력은 분야에 매이지 않는다(규칙 25.01) — 분야를 잃어도 특기는 그대로 쓴다 */
    const fieldLost = k => !sheet.flat && !c.yoma && X().POS[k] && (c.life || {})[FIELDS[X().POS[k][1]]] === false;
    const usable = (sheet.skills || []).filter(k => !locked.includes(k) && !fieldLost(k));
    return usable.length ? X().target(skill, usable, gaps, sheet.wrap) : NO_SKILL_GOAL;
  }
  /* 12-01 망령 「스페셜치도 좀 정할 수 있음 좋겠네 그거 건드리는 인법이 의외로 많기도 하고」: 닌자마다 스페셜치(special · 기본 12)를 행동 창에서 정하고,
     인법을 쓸 때는 그 값에 자동화 구문(스페셜11 · 스페셜-1)을 얹은 값을 칸에서 다시 고칠 수 있다 */
  const specialOf = c => +c.special || 12;
  const ninpoSpecial = (c, auto) => (auto.special != null ? Math.min(auto.special, specialOf(c)) : specialOf(c)) + (+auto.specialMod || 0);
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  /* 12-01 망령 「여전히 효과음 너무큰데? 특히 날카로운 그거」: 소리는 작게, 날카로운 합성 타격음은 쓰지 않는다.
     12-01 망령 「다이스 굴릴 때 다이스 효과음」「효과음이 두번씩 나오고 있는 것 같고」「공격과 타격 좀 더 괜찮은 효과음」: 합성음 대신 저장소의 효과음 파일 —
     굴린 사람 화면에서 따로 울리지 않고, 모두의 화면이 상태(battle.sg.fx · 생명력 · 플롯 공개)를 보고 한 번씩만 울린다(10_fx). 같은 소리는 0.3초 안에 다시 안 울린다.
     SOUNDS = 이름: [파일, 크기 배율] — 소리를 바꾸려면 이 표만 */
  const SOUNDS = {
    dice: ['sfx/ba/SE_Dice_01.mp3', 0.55],
    fumble: ['sfx/ba/SE_RetroMiss_01.mp3', 0.35],
    swing: ['sfx/ba/SE_BatSwing_02.mp3', 0.5],
    support: ['sfx/ba/SE_Magic_01.mp3', 0.35],
    hit: ['sfx/ba/SE_Hit_07.mp3', 0.45],
    ougi: ['sfx/ba/SE_Henshin_03.mp3', 0.45],
    reveal: ['sfx/ba/SE_CardDraw_01.mp3', 0.5]
  };
  /* 12-01 15:47 망령 「효과음이 좀 겹쳐 들리는 문제」: 소리를 한 번에 하나씩 — 앞 소리가 시작한 지 0.45초가 안 됐으면 그 뒤로 미뤄 차례대로 울린다.
     0.9초 넘게 밀린 소리는 버린다(공격 한 번에 주사위 · 휘두름 · 주사위 · 타격이 몰릴 때) */
  const lastSound = {};
  const SOUND_GAP = 450;
  let soundFreeAt = 0;
  function playSound(name, file) {
    try {
      if (window.OM_PREFS && window.OM_PREFS.get().seMute) return;
      const audio = new Audio(file || SOUNDS[name][0]);
      audio.volume = Math.min(1, Math.max(0, +(localStorage.getItem('om_vol_se') ?? 0.7) * SOUNDS[name][1]));
      audio.play().catch(() => {});
    } catch (e) {}
  }
  /* 12-01 16:56 망령 「오의 효과음 뭔가 이거저거 겹치는거 같은데?」: 오의는 컷인 소리 하나만 — 그 뒤 2.5초는 다른 소리를 내지 않고,
     타격 소리는 대미지가 여러 점이어도 1.5초에 한 번만(SOUND_REST) */
  const SOUND_REST = { hit: 1500 };
  const OUGI_QUIET = 2500;
  let quietUntil = 0;
  const sound = (name, file) => {
    const now = Date.now();
    if (!SOUNDS[name] || now - (lastSound[name] || 0) < (SOUND_REST[name] || 300)) return;
    if (name !== 'ougi' && now < quietUntil) return;
    if (name === 'ougi') quietUntil = now + OUGI_QUIET;
    lastSound[name] = now;
    const wait = Math.max(0, soundFreeAt - now);
    if (wait > SOUND_GAP * 2) return;
    soundFreeAt = now + wait + SOUND_GAP;
    setTimeout(() => playSound(name, file), wait);
  };
  /* 12-01 망령 「판정 결과의 먹 튀김 · 다 해보자」 → 「응 시노비 전용 모양 가자」: 판정 결과는 포켓몬 쪽 페이즈 띠가 아니라
     시노비 전용 띠(10_fx.js judgeBand — 먹 붓 자국 · 주사위 눈 · 달성치/목표)로 방의 모두에게 띄운다 (battle.sg.fx kind 'judge'). */
  /* 2D6 판정 한 번 — kind: 'hit' 명중 · 'info' 정보 · 'emo' 감정 · 'etc'. calm = 전투 밖 판정(펌블치에 속도를 안 쓴다). 결과를 채팅에 적고 {ok, fumble, special} 을 돌려준다.
     결과에 따라 이어지는 처리는 opt.then(결과) 으로 넘긴다 — 다시 굴릴 때 그 처리까지 다시 하게 */
  /* 시트의 특기를 못 읽을 때(지정특기가 비어 있거나 특기표에 없는 이름) 목표값을 웹툴 창으로 묻는다 — 닫으면 판정을 그만둔다.
     12-14 전체 검토: 브라우저 입력 창(prompt)이라 자동 진행 · 휴대폰에서 멈췄다(12-01 「브라우저 입력 창은 싫어함」) */
  function askGoal(skill) {
    return new Promise(resolve => {
      const modal = A().openModal(
        `<div class="mhead"><h2>판정 목표값</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">${skill ? `《${esc(skill)}》은(는) 특기표에 없어요.` : '지정특기가 비어 있어요 — 세션 노트 닌자 시트에서 지정특기를 고르면 저절로 셈해요.'} 이번 판정의 목표값을 적어 주세요.</div><div class="sgb-actline"><label class="sgb-mod">목표값 <input type="number" data-goal value="7" min="2" max="20"></label><span class="sgb-sp"></span><button type="button" class="btn pri" data-goalok>이 값으로 굴리기</button></div>`
      );
      let done = false;
      const finish = value => {
        if (done) return;
        done = true;
        resolve(value);
      };
      modal.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.x != null) return finish(null);
        if (b.dataset.goalok == null) return;
        const typed = +modal.querySelector('[data-goal]').value;
        A().closeModal();
        finish(typed > 0 ? typed : null);
      });
    });
  }
  /* 12-01 망령 「소지품 세개는 자동화도 해두고」 · 18:28 「판정직후 사용 누르면 기존 판정 결과를 되돌리고 리롤 시키게 해」: 방에서 가장 최근에 굴린 판정 하나를 적어 두고(04_reroll noteJudge),
     신통환 · 둔갑부를 누르면 그 판정이 낸 결과를 되돌린 뒤 같은 조건으로 다시 굴려 뒤따르는 처리(opt.then)까지 다시 한다 */
  const REROLL_MARK = /(?: · )?(?:다시 굴림|주사위 바꿈).*$/;
  const rerollLabel = (base, why, dice) => [base, `${dice ? '주사위 바꿈' : '다시 굴림'}(${why})`].filter(Boolean).join(' · ');
  /* 판정 주사위를 한 번 굴려 카드와 띠를 띄운다 — ctx 는 judge 가 한 번 정한 조건(목표 · 수정 · 펌블치 · 스페셜치). 다시 굴릴 수 있는 판정(asking 이고 실패)은 결과로 생기는 줄(대미지)을 카드에 안 적고 roll.open 으로 알린다 */
  /* 12-01 19:34 망령 「얘넨 자동화 되지 않나?」: 판정 때 접근전 1(중상류 dmg_on_judge — 명중 · 정보 · 감정 판정) · 펌블 때 접근전 1(불덩어리류 fumble_up)도
     전장 펌블 대미지와 함께 실제로 건다(roll.wound · roll.fire — 걸린 상태이상 수만큼, judge 가 meleeDamage 로) */
  function judgeOutcome(ctx, roll) {
    const c = ctx.c;
    const lines = [];
    if (roll.wound) lines.push(`🩸 중상 — ${c.name} 접근전 대미지 ${roll.wound}`);
    if (roll.fire) lines.push(`🔥 불덩어리 — ${c.name} 접근전 대미지 ${roll.fire}`);
    if (roll.fallDmg) lines.push(`전장 ${meta().field} — 펌블: ${c.name} 접근전 대미지 ${roll.fallDmg}`);
    if (roll.special) lines.push('스페셜 — 생명력 1점 또는 상태이상 하나 회복');
    return lines;
  }
  async function rollJudge(ctx, label, asking, dice) {
    const c = ctx.c;
    const [a, b] = dice || [d6(), d6()];
    const fumble = a + b <= ctx.fumbleAt;
    const special = !fumble && a + b >= ctx.specialAt;
    const ok = !fumble && (special || a + b + ctx.mod >= ctx.goal);
    const verdict = fumble ? '펌블' : special ? '스페셜' : ok ? '성공' : '실패';
    const roll = {
      ok,
      fumble,
      special,
      verdict,
      open: asking && !ok,
      fallDmg: fumble && !ctx.calm ? +fieldFx().fumbleDmg || 0 : 0,
      wound: ['hit', 'info', 'emo'].includes(ctx.kind) ? henCount(c, 'dmg_on_judge') : 0,
      fire: fumble ? henCount(c, 'fumble_up') : 0
    };
    const total = a + b + ctx.mod;
    const modText = ctx.mod ? (ctx.mod > 0 ? '+' : '') + ctx.mod : '';
    const tag = `${c.name} 《${ctx.skill}》${label ? ' ' + label : ''}`;
    roll.line = `2D6(${a}+${b})${modText} = ${total} / 목표 ${ctx.goal} → ${verdict}`;
    const head = `【판정】 ${tag}${ctx.via} — 2D6(${a}+${b})${modText} = ${total} / 목표 ${ctx.goal} · 펌블치 ${ctx.fumbleAt}${ctx.specialAt !== 12 ? ` · 스페셜치 ${ctx.specialAt}` : ''} → ${verdict}`;
    const notes = ctx.notes.concat(roll.open ? [] : judgeOutcome(ctx, roll));
    const card = {
      t: ctx.t,
      id: c.id,
      name: c.name,
      img: c.image || '',
      skill: ctx.skill,
      label,
      via: ctx.via,
      dice: [a, b],
      mod: ctx.mod,
      goal: ctx.goal,
      fumbleAt: ctx.fumbleAt,
      specialAt: ctx.specialAt,
      verdict,
      notes
    };
    A().sysLog([head].concat(notes).join('\n'), 'battle', { sgj: card });
    await A().set(['battle', 'sg', 'fx'], {
      t: Date.now(),
      kind: 'judge',
      id: c.id,
      n: verdict,
      tag,
      dice: [a, b],
      line: `${total} / 목표 ${ctx.goal}`
    });
    return roll;
  }
  /* 12-01 망령 「응」(다시 굴림 묻기): 판정이 실패했고 본인에게 신통환이 있으면 쓸지 묻고(04_reroll askReroll), 답할 때까지 결과(펌블 대미지 · 돌려주는 값)를 미룬다.
     그 밖에는 예전처럼 카드 한 장에 결과 줄까지 적는다 */
  /* 완전성공(오의)을 써 둔 닌자의 판정: 굴리지 않고 성공으로 적는다(스페셜 · 펌블 아님) */
  async function sureWin(id, tag) {
    await A().set(path(id, 'sure'), null);
    A().sysLog(`【판정】 ${tag} — 완전성공: 굴리지 않고 성공(달성치 10)`, 'battle');
    return { ok: true, fumble: false, special: false };
  }
  async function judge(id, skill, opt) {
    const c = charOf(id);
    const auto = targetOf(id, skill);
    let goal = opt.goal != null ? opt.goal : auto ? auto.value : null;
    if (goal == null) {
      goal = await askGoal(skill);
      if (goal == null) return null;
    }
    const ambition = henCount(c, 'hit_up') ? (opt.kind === 'hit' ? 1 : -1) : 0;
    const emoMod = +c.emoMod || 0;
    const stageMod = +c.stageMod || 0;
    const recallMod = +c.recallMod || 0;
    const notes = [];
    if (emoMod) notes.push(`감정 수정 ${emoMod > 0 ? '+' : ''}${emoMod} 이 들어갔어요`);
    if (stageMod) notes.push(`연출 수정 ${stageMod > 0 ? '+' : ''}${stageMod} 이 들어갔어요`);
    if (recallMod) notes.push(`회상 장면 +${recallMod} 이 들어갔어요`);
    if (slumpMod(c)) notes.push(`펌블 표 — 이 사이클 판정 ${slumpMod(c)}`);
    const label = opt.label || '';
    const tag = `${c.name} 《${skill}》${label ? ' ' + label : ''}`;
    const waved = waveFail(c, tag, opt.calm);
    if (waved) {
      if (opt.then) await opt.then(waved);
      return waved;
    }
    if (c.sure) {
      const won = await sureWin(id, tag);
      if (opt.then) await opt.then(won);
      return won;
    }
    const base = label.replace(REROLL_MARK, '');
    const judgeId = await noteJudge(id, tag, (why, dice) =>
      judge(id, skill, Object.assign({}, opt, { goal, dice: dice || null, label: rerollLabel(base, why, dice) }))
    );
    if (emoMod) await A().set(path(id, 'emoMod'), null);
    if (stageMod) await A().set(path(id, 'stageMod'), null);
    if (recallMod) await A().set(path(id, 'recallMod'), null);
    const ctx = {
      t: judgeId,
      c,
      skill,
      goal,
      kind: opt.kind || '',
      calm: !!opt.calm,
      mod: (+opt.mod || 0) + ambition + emoMod + stageMod + recallMod + slumpMod(c),
      fumbleAt: fumbleOf(c, opt.calm),
      specialAt: opt.special != null ? opt.special : specialOf(c),
      via: auto && auto.none ? ' (쓸 수 있는 특기 없음)' : auto && auto.d ? ` (《${auto.by}》에서 ${auto.d}칸)` : '',
      notes
    };
    let roll = await rollJudge(ctx, label, canReroll(id), opt.dice);
    while (roll.open && (await askReroll(id, tag, roll.line))) {
      roll = await rollJudge(ctx, rerollLabel(base, '신통환'), canReroll(id));
    }
    const after = roll.open ? judgeOutcome(ctx, roll) : [];
    if (after.length) A().sysLog(after.join('\n'), 'battle');
    const selfDamage = roll.wound + roll.fire + roll.fallDmg;
    if (selfDamage) await meleeDamage(id, selfDamage);
    if (roll.fumble) await afterFumble(id, opt.calm);
    /* 12-14 전체 검토: 스페셜의 「생명력 1점 또는 상태이상 하나 회복」도 글만 떴다 — 되돌릴 것이 있으면 바로(둘 이상이면 고르는 창) */
    if (roll.special && canHeal(charOf(id))) await openHealMany(id, '스페셜', 1);
    await noteJudgeRow(c, skill, label, roll, opt);
    const result = { ok: roll.ok, fumble: roll.fumble, special: roll.special };
    if (opt.then) await opt.then(result);
    return result;
  }
  /* 12-01 망령 「이건 알아먹기 어려운데 시노비 답게 좀 꾸며주시고」: 채팅의 판정 줄을 한 줄 글 대신 카드로(app.js battleCard 가 data.sgj 를 보고 부른다) —
     누구의 《특기》 무슨 판정 / 주사위 두 눈 · 셈 = 달성치 · 목표 / 결과 낙관(성공 먹빛 · 스페셜 금빛 · 실패 흐린 먹 · 펌블 주홍) / 펌블치 · 스페셜치 · 덧붙는 줄 */
  const JUDGE_SEAL = { 성공: 'ok', 스페셜: 'special', 실패: 'fail', 펌블: 'fumble' };
  const JUDGE_DICE = '⚀⚁⚂⚃⚄⚅';
  /* 12-01 19:05 망령 「주사위를 조작할 수 있는 인법도 은근 있으니까 (판정 방해도) — 주사위 클릭하면 변경할 수 있게」: 카드의 주사위 눈은 단추 —
     누르면 눈을 고르는 창(04_reroll openDie). 판정 번호(t)가 없는 옛 카드는 글자 그대로 */
  const dieHtml = (j, i) =>
    j.t
      ? `<button type="button" class="sgj-die" data-sgdie="${esc(j.t)}|${i}|${j.dice.join('|')}" title="눌러서 눈을 바꿔요">${JUDGE_DICE[j.dice[i] - 1]}</button>`
      : JUDGE_DICE[j.dice[i] - 1];
  /* 12-20 망령 「자신 캐릭터가 아니라도 판정 취소 버튼이 보이네요」: 「↩ 취소」는 GM 과 그 닌자를 다루는 사람에게만(옛 카드는 GM 만) */
  const canUndo = j => !!j.t && (isGm() || (!!j.id && mine(j.id)));
  function logCard(data) {
    const j = data.sgj;
    const [a, b] = j.dice;
    const modText = j.mod ? ` <small>${j.mod > 0 ? '+' : '−'}${Math.abs(j.mod)}</small>` : '';
    const foot = [`펌블치 ${j.fumbleAt}`, j.specialAt !== 12 ? `스페셜치 ${j.specialAt}` : '', (j.via || '').replace(/^ \(|\)$/g, '')]
      .filter(Boolean)
      .join(' · ');
    const face = j.img ? `<span class="sgb-face" style="background-image:url('${cssu(j.img)}')"></span>` : '';
    const notes = (j.notes || []).map(line => `<div class="sgj-note">${esc(line)}</div>`).join('');
    return `<div class="sgj ${JUDGE_SEAL[j.verdict] || 'ok'}"><div class="sgj-head">${face}<b>${esc(j.name)}</b><span class="sgj-skill">《${esc(j.skill)}》</span>${j.label ? `<span class="sgj-label">${esc(j.label)}</span>` : ''}</div><div class="sgj-body"><span class="sgj-dice">${dieHtml(j, 0)}${dieHtml(j, 1)}</span><span class="sgj-sum">${a} + ${b}${modText} = <b>${a + b + j.mod}</b></span><span class="sgj-goal">목표 ${esc(j.goal)}</span><span class="sgj-seal">${esc(j.verdict)}</span></div><div class="sgj-foot">${esc(foot)}${canUndo(j) ? `<button type="button" class="sgj-undo" data-sgundo="${esc(j.t)}" title="방금 굴린 판정을 없던 일로 — 가장 최근 판정 · 3분 안">↩ 취소</button>` : ''}</div>${notes}</div>`;
  }
  /* ── 조각 04_reroll.js — 다시 굴림 묻기: 신통환 · 둔갑부 ── */
  /* 12-01 망령 「응」(판정을 굴린 직후 쓸 수 있는 사람 화면에 「다시 굴릴까요」를 띄우고, 그동안 결과 적용을 멈춘다):
     굴린 쪽이 방에 물음을 적는다(battle.sg.ask {t, id, tag, line, who:{닌자:닌구}}).
     답은 그 닌자 칸에(battle.trainers.<id>.sg.rr {t, a:'use'|'pass'} — 자리 PL 이 쓸 수 있는 곳). 쓰는 쪽 화면이 닌구를 하나 줄인다.
     굴린 쪽은 누가 쓰거나 모두 넘길 때까지 기다린다 — REROLL_WAIT 가 지나거나 GM 이 「기다리지 않기」를 누르면 넘긴 것으로 친다 */
  const REROLL_WAIT = 40000;
  /* 12-01 18:28 망령 「신통환은 소유자 판정 실패했을때 물어보는 정도가 적절 · 둔갑부는 일일히 다 물어보면 밑도끝도 없어」:
     묻는 것은 신통환을 가진 본인뿐이고, 판정이 실패(펌블 포함)했을 때만(judge 가 가린다). 둔갑부는 묻지 않는다 — 쓸 사람이 소지품에서 눌러 쓴다(아래 redoJudge) */
  function rerollers(id) {
    const c = charOf(id);
    return withBasics(c.items).some(it => it.n === '신통환' && +it.c > 0) ? { [id]: '신통환' } : {};
  }
  const canReroll = id => Object.keys(rerollers(id)).length > 0;
  const rerollAnswer = (ask, nid) => {
    const rr = charOf(nid).rr;
    return rr && rr.t === ask.t ? rr.a : '';
  };
  async function askReroll(id, tag, line) {
    const who = rerollers(id);
    const names = Object.keys(who);
    if (!names.length) return false;
    const ask = { t: Date.now(), id, tag, line, who };
    await A().set(['battle', 'sg', 'ask'], ask);
    let used = '';
    while (!used && Date.now() - ask.t < REROLL_WAIT) {
      await new Promise(done => setTimeout(done, 300));
      if ((meta().ask || {}).t !== ask.t) break;
      used = names.find(nid => rerollAnswer(ask, nid) === 'use') || '';
      if (!used && names.every(nid => rerollAnswer(ask, nid))) break;
    }
    await A().setMany([[['battle', 'sg', 'ask'], null]].concat(names.filter(nid => charOf(nid).rr).map(nid => [path(nid, 'rr'), null])));
    return !!used;
  }
  async function answerReroll(nid, use) {
    const ask = meta().ask;
    if (!ask || !ask.who[nid] || rerollAnswer(ask, nid)) return;
    if (use)
      await spendItem(
        nid,
        withBasics(charOf(nid).items).findIndex(it => it.n === ask.who[nid])
      );
    await A().set(path(nid, 'rr'), { t: ask.t, a: use ? 'use' : 'pass' });
  }
  /* 물음 카드 — 화면 구석에 뜬다(다른 창을 막지 않게 창이 아니라 카드로). 내가 맡은 닌자(자리 PL · 아무도 안 앉은 닌자는 GM)의 답 단추, 나머지는 누구를 기다리는지 */
  function rerollCardHtml(ask) {
    const waiting = Object.keys(ask.who).filter(nid => !rerollAnswer(ask, nid));
    const rows = waiting
      .filter(plotter)
      .map(
        nid =>
          `<div class="sgb-askrow"><b>${esc(charOf(nid).name)}</b><button type="button" class="btn pri" data-rruse="${esc(nid)}">${esc(ask.who[nid])} 쓰기</button><button type="button" class="btn ghost" data-rrpass="${esc(nid)}">안 쓰기</button></div>`
      )
      .join('');
    const others = waiting.filter(nid => !plotter(nid)).map(nid => charOf(nid).name);
    const wait = others.length ? `<div class="sgb-note">답을 기다리는 중: ${esc(others.join(' · '))}</div>` : '';
    const skip = isGm() ? '<button type="button" class="btn ghost" data-rrskip>기다리지 않기</button>' : '';
    return `<div class="sgb-askhead">다시 굴릴까요</div><div class="sgb-asktag">${esc(ask.tag)}</div><div class="sgb-askline">${esc(ask.line)}</div>${rows}${wait}${skip}`;
  }
  function clickReroll(e) {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.rruse) answerReroll(b.dataset.rruse, true);
    if (b.dataset.rrpass) answerReroll(b.dataset.rrpass, false);
    if (b.dataset.rrskip != null) A().set(['battle', 'sg', 'ask'], null);
  }
  function drawReroll() {
    const ask = meta().ask;
    const live = ask && ask.who && Date.now() - ask.t < REROLL_WAIT + 5000;
    let card = document.getElementById('sgbAsk');
    if (!live) return card && card.remove();
    if (!card) {
      card = document.createElement('div');
      card.id = 'sgbAsk';
      card.className = 'sgb-ask';
      card.addEventListener('click', clickReroll);
      document.body.appendChild(card);
    }
    card.innerHTML = rerollCardHtml(ask);
  }
  /* 12-01 18:28 망령 「판정직후 사용 누르면 기존 판정 결과를 되돌리고 리롤 시키게 해」: 판정을 굴리기 직전의 모습(REDO_KEYS · REDO_ROOM — 생명력 · 상태이상 · 걸린 대미지 · 회피 대기 · 정보 · 감정 …)을
     굴린 쪽 화면이 기억해 두고(REDO), 방에는 「가장 최근 판정」만 적는다(battle.sg.lastJudge {t, id, tag, round}). 신통환 · 둔갑부를 누르면 그 모습으로 되돌린 뒤 판정과 뒤따르는 처리를 다시 한다.
     누른 쪽과 굴린 쪽 화면이 다르면 방에 청을 적고(battle.sg.redo) 굴린 쪽 화면이 받아 처리한다 — REDO_ANSWER 안에 답이 없으면 못 되돌렸다고 알린다.
     소지품(쓴 닌구가 돌아오면 안 된다) · 행동 끝 표시 · 자리(플롯)는 되돌리지 않는다. 채팅에 적힌 줄은 남고 「↩ 되돌림」 줄이 붙는다 */
  const REDO_KEYS = [
    'life',
    'exLost',
    'hencho',
    'locks',
    'hurt',
    'shot',
    'pend',
    'emo',
    'emoPick',
    'emoMod',
    'stageMod',
    'recallMod',
    'recalled',
    'wave',
    'waveSkip',
    'slump',
    'yoma',
    'forms',
    'taint',
    'info',
    'cost',
    'usedNin',
    'out',
    'dead',
    'lastStrike'
  ];
  /* 19:20 방 시험: 굴린 닌자 자신의 탈락 · 사망 · 최후의 일격 표시는 되돌리지 않는다 — 최후의 일격으로 쓴 공격을 다시 굴려도 죽은 채로 남게 */
  const REDO_OWN = ['out', 'dead', 'lastStrike'];
  const REDO_ROOM = ['held', 'know', 'peek', 'ougiNow', 'ougiWait', 'used'];
  const REDO_ITEMS = ['신통환', '둔갑부'];
  const REDO_LIMIT = 180000;
  const REDO_ANSWER = 4000;
  let REDO = null;
  const pickKeys = (from, keys) => JSON.parse(JSON.stringify(Object.fromEntries(keys.map(k => [k, from[k] == null ? null : from[k]]))));
  async function noteJudge(id, tag, again) {
    const keysOf = c => (c.id === id ? REDO_KEYS.filter(k => !REDO_OWN.includes(k)) : REDO_KEYS);
    const ninjas = Object.fromEntries(chars().map(c => [c.id, pickKeys(c, keysOf(c))]));
    REDO = { t: Date.now(), again, snap: { room: pickKeys(meta(), REDO_ROOM), ninjas } };
    await A().set(['battle', 'sg', 'lastJudge'], { t: REDO.t, id, tag, round: round() });
    return REDO.t;
  }
  function restoreOps(snap) {
    const changed = (now, then) => JSON.stringify(now == null ? null : now) !== JSON.stringify(then);
    const room = REDO_ROOM.filter(k => changed(meta()[k], snap.room[k])).map(k => [['battle', 'sg', k], snap.room[k]]);
    const ninjas = chars()
      .filter(c => snap.ninjas[c.id])
      .flatMap(c =>
        Object.keys(snap.ninjas[c.id])
          .filter(k => changed(c[k], snap.ninjas[c.id][k]))
          .map(k => [path(c.id, k), snap.ninjas[c.id][k]])
      );
    return room.concat(ninjas);
  }
  /* 닌구를 쓰기 전에 가린다 — 쓸 수 없으면 까닭 글(닌구를 줄이지 않는다) */
  function redoBlock(id, item) {
    const last = meta().lastJudge;
    if (!last || last.round !== round() || Date.now() - last.t > REDO_LIMIT) return '방금 굴린 판정이 없어요 (판정 직후 3분 안에만 써요)';
    if (item === '신통환' && last.id !== id) return '신통환은 내가 방금 굴린 판정에만 써요';
    if (item === '둔갑부' && last.id === id) return '둔갑부는 다른 닌자가 방금 굴린 판정에만 써요';
    return '';
  }
  /* cancel = 다시 굴리지 않고 되돌리기만(판정 취소) */
  async function runRedo(why, dice, cancel) {
    const redo = REDO;
    REDO = null;
    await A().setMany(restoreOps(redo.snap).concat([[['battle', 'sg', 'redo'], null]]));
    const how = cancel ? '판정을 없던 일로 해요' : dice ? `주사위를 ${dice.join(' · ')}(으)로 바꿔요` : '다시 굴려요';
    A().sysLog(`↩ ${meta().lastJudge.tag} — 판정 결과를 되돌리고 ${how} (${why})`, 'battle');
    if (cancel) return A().set(['battle', 'sg', 'lastJudge'], null);
    return redo.again(why, dice);
  }
  /* dice 를 주면 다시 굴리지 않고 그 눈으로 판정을 다시 한다(주사위 바꾸기) */
  async function redoJudge(id, why, dice, cancel) {
    const last = meta().lastJudge;
    if (REDO && REDO.t === last.t) return runRedo(why, dice, cancel);
    await A().set(['battle', 'sg', 'redo'], { t: last.t, why, dice: dice || null, cancel: !!cancel });
    setTimeout(() => {
      if ((meta().redo || {}).t !== last.t) return;
      A().set(['battle', 'sg', 'redo'], null);
      A().toast('굴린 쪽 화면이 답하지 않아 되돌리지 못했어요 — GM 이 손으로 처리해 주세요');
    }, REDO_ANSWER);
  }
  function watchRedo() {
    const asked = meta().redo;
    if (asked && REDO && REDO.t === asked.t) runRedo(asked.why, asked.dice, asked.cancel);
  }
  /* 12-19 시노비 피드백 「오의파훼 주사위를 취소하는 기능」: 판정 카드의 「↩ 취소」 — 가장 최근 판정(같은 라운드 · 3분 안)을 굴리기 전 모습으로 되돌린다.
     오의 파훼면 파훼 전의 오의 대기(ougiNow)로, 대미지 · 상태이상 · 회피 대기도 함께 돌아온다. 주사위 바꾸기와 같은 길(redoJudge)이고 다시 굴리지는 않는다 */
  async function cancelJudge(t) {
    const last = meta().lastJudge;
    if (!isGm() && !(last && mine(last.id))) return A().toast('판정 취소는 GM 과 그 닌자를 다루는 사람만 할 수 있어요');
    if (!last || String(last.t) !== String(t) || last.round !== round() || Date.now() - last.t > REDO_LIMIT) {
      return A().toast('판정 취소는 방금 굴린 판정만 할 수 있어요 (가장 최근 판정 · 3분 안)');
    }
    if (!(await A().askOk(`${last.tag}\n이 판정을 취소할까요? 판정 뒤에 생긴 일(대미지 · 파훼 · 상태이상 …)도 되돌려요.`, '취소하기', '그만')))
      return;
    const who = isGm() ? 'GM' : (charOf(A().ST.seat) || {}).name || 'PL';
    redoJudge(last.id, who + ' 취소', null, true);
  }
  /* 12-01 19:05 망령 「주사위 클릭하면 변경할 수 있게」: 판정 카드의 주사위를 누르면 눈(1~6)을 고르는 창 — 고르면 그 판정의 결과를 되돌리고 바꾼 눈으로 다시 판정한다(뒤 처리까지 · redoJudge).
     닌구와 같은 틀이라 방에서 가장 최근 판정 · 같은 라운드 · REDO_LIMIT 안에서만. GM 과 자리에 앉은 PL 이 누를 수 있다. 카드는 채팅 어디에나 뜨므로 문서에 한 번만 단다 */
  function openDie(card) {
    const [t, index, a, b] = card.split('|');
    const last = meta().lastJudge;
    if (!isGm() && !A().ST.seat) return A().toast('주사위는 GM 과 자리에 앉은 사람만 바꿀 수 있어요');
    if (!last || String(last.t) !== t || last.round !== round() || Date.now() - last.t > REDO_LIMIT) {
      return A().toast('주사위는 방금 굴린 판정만 바꿀 수 있어요 (가장 최근 판정 · 3분 안)');
    }
    const faces = [1, 2, 3, 4, 5, 6]
      .map(n => `<button type="button" class="btn ${n === +[a, b][+index] ? 'pri' : ''}" data-dieto="${n}">${n}</button>`)
      .join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>주사위 눈 바꾸기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-note">${esc(last.tag)} — ${+index + 1}번째 주사위. 바꾸면 이 판정의 결과를 되돌리고 바꾼 눈으로 다시 처리해요.</div><div class="sgb-actline">${faces}</div></div>`
    );
    modal.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button) return;
      A().closeModal();
      if (!button.dataset.dieto) return;
      const dice = [+a, +b];
      dice[+index] = +button.dataset.dieto;
      const who = isGm() ? 'GM' : (charOf(A().ST.seat) || {}).name || 'PL';
      redoJudge(last.id, who, dice);
    });
  }
  document.addEventListener('click', e => {
    const die = e.target.closest('[data-sgdie]');
    if (die) openDie(die.dataset.sgdie);
    const undo = e.target.closest('[data-sgundo]');
    if (undo) cancelJudge(undo.dataset.sgundo);
  });
  /* ── 조각 04_wave.js — 레귤레이션 · 펌블 표 · 파랑 · 회상 장면 ── */
  /* 12-01 20:36 망령 「이것들도 보충 해둬」 — 레귤레이션(battle.sg.reg): 전국편이면 무작위 상태이상을 「전국 상태이상 표」로 굴린다(규칙 자료 H 명세 F3 R2).
     위 띠의 칩을 GM 이 누를 때마다 현대편 → 퇴마편 → 전국편 */
  const REGS = ['현대편', '퇴마편', '전국편'];
  const REG_TABLE = { 전국편: '전국 상태이상 표' };
  const regOf = () => meta().reg || REGS[0];
  const henTable = () => REG_TABLE[regOf()] || '상태이상 표';
  const regChipHtml = () =>
    `<button type="button" class="sgb-chip" data-regpick title="레귤레이션 — 전국편이면 무작위 상태이상을 전국 상태이상 표로 굴려요${isGm() ? ' (누르면 바뀌어요)' : ''}">${esc(regOf())}</button>`;
  async function nextReg() {
    if (!isGm()) return;
    const next = REGS[(REGS.indexOf(regOf()) + 1) % REGS.length];
    await A().set(['battle', 'sg', 'reg'], next);
    A().sysLog(`레귤레이션 — ${next}`, 'battle');
  }
  /* 펌블 표(규칙 4.03.02): 전투의 공격 처리 ~ 라운드 종료 밖에서 펌블이 나면 1D6. 글은 한 줄 요약이고 auto 가 뒤처리를 한다(12-01 21:20 망령 「계속 계속 해」 — 1·2·4 도 자동으로):
     slump = 그 사이클 동안 판정 −1(slump 에 사이클 번호를 적어 둔다) · item = 닌자도구 하나를 잃는다(여럿이면 굴린 쪽이 고른다) · life = 생명력 1점을 본인이 고른다(shot 창) ·
     hencho = 상태이상 표를 굴려 건다. 3(정보가 샘)은 채팅에 띄워 사람이 처리한다 */
  const FUMBLE_TABLE = [
    { text: '그 사이클 동안 모든 행동 판정에 −1', auto: 'slump' },
    { text: '닌자도구 하나를 잃어요', auto: 'item' },
    { text: '다른 캐릭터들이 이 닌자가 가진 【비밀】이나 【거처】 가운데 원하는 것을 하나씩 알아내요' },
    { text: '【생명력】을 아무거나 1점 잃어요 (본인이 분야를 골라요)', auto: 'life' },
    { text: '무작위 상태이상 하나에 걸려요', auto: 'hencho' },
    { text: '아무 일도 일어나지 않아요' }
  ];
  const SLUMP_MOD = -1;
  const slumpMod = c => (c.slump != null && c.slump === cycleNow() ? SLUMP_MOD : 0);
  async function loseItem(id, name) {
    const c = charOf(id);
    const next = withBasics(c.items).map(it => (it.n === name ? Object.assign({}, it, { c: Math.max(0, it.c - 1) }) : it));
    await A().set(path(id, 'items'), next);
    A().sysLog(`${c.name} — 닌자도구 「${name}」 하나를 잃었어요`, 'battle');
  }
  function fumbleLoseItem(id) {
    const c = charOf(id);
    const owned = withBasics(c.items).filter(it => it.c > 0);
    if (!owned.length) return A().sysLog(`${c.name} — 잃을 닌자도구가 없어요`, 'battle');
    if (owned.length === 1) return loseItem(id, owned[0].n);
    const modal = A().openModal(
      `<h3>펌블 표 — 잃을 닌자도구 (${esc(c.name)})</h3><div class="row" style="gap:6px;flex-wrap:wrap">${owned.map(it => `<button type="button" class="btn sm" data-loseitem="${esc(it.n)}">${esc(it.n)} ×${it.c}</button>`).join('')}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-loseitem]');
      if (!b) return;
      A().closeModal();
      loseItem(id, b.dataset.loseitem);
    });
  }
  const FUMBLE_AUTO = {
    slump: id => A().set(path(id, 'slump'), cycleNow()),
    item: id => fumbleLoseItem(id),
    life: id => {
      const c = charOf(id);
      return A().set(path(id, 'shot'), { n: (+(c.shot || {}).n || 0) + 1, by: id, from: c.name, label: '펌블 표' });
    },
    hencho: id => rollHencho(id, henTable())
  };
  async function rollFumbleTable(id) {
    const roll = d6();
    const row = FUMBLE_TABLE[roll - 1];
    await A().sysLog(`🎲 펌블 표 1D6 = ${roll} → ${charOf(id).name}: ${row.text}`, 'battle');
    if (row.auto) await FUMBLE_AUTO[row.auto](id);
  }
  /* 파랑(규칙 9.08): 플롯이 공개된 전투 중의 펌블은 펌블 표 대신 파랑 — 그 라운드의 남은 행동 판정은 자동으로 실패(달성치 0)하고 새 라운드에 풀린다.
     【완전 성공】이나 「파랑 중에도 쓸 수 있다」는 인법은 파랑보다 먼저라, 칩을 눌러 풀 수 있게 둔다(본인 · GM) */
  const waveRoll = (c, calm) => !calm && phase() === 'open' && c.pos != null;
  /* 12-19 시노비 피드백 「파랑(역지)로 셀프 추락 할 수 있게」: 파랑 칩 옆에 「스스로 탈락」 — 그 닌자를 다루는 사람(본인 · GM)만, 묻고 나서 전투에서 뺀다 */
  const waveHtml = c =>
    c.wave
      ? `<button type="button" class="sgb-tag out" data-waveoff="${esc(c.id)}" title="파랑 — 이 라운드의 남은 행동 판정은 자동 실패. 새 라운드에 풀려요 (눌러서 풀기)">🌊 파랑</button>` +
        (canEdit(c.id) && !c.out
          ? `<button type="button" class="sgb-tag ${c.waveSkip ? 'ok' : ''}" data-waveskip="${esc(c.id)}" title="파랑 영향 무시 — 다음 판정 한 번은 파랑 없이 굴려요(「파랑 중에도 판정할 수 있다」 효과). 다시 누르면 거둬요">${c.waveSkip ? '파랑 무시 ✓' : '파랑 무시'}</button>` +
            `<button type="button" class="sgb-tag out" data-waveout="${esc(c.id)}" title="파랑 상태에서 스스로 전투에서 탈락해요">스스로 탈락</button>`
          : '')
      : '';
  /* 12-19 시노비 피드백 「파랑일 때 파랑 영향 없이 판정 가능하게 … 파랑 영향 무시~ 란 특수룰은 좀 자주 나오는 편」: 파랑은 그대로 두고 다음 판정 한 번만 넘긴다(waveSkip — 판정 때 지운다) */
  async function toggleWaveSkip(id) {
    const c = charOf(id);
    if (!canEdit(id) || !c.wave) return;
    await A().set(path(id, 'waveSkip'), c.waveSkip ? null : true);
    A().sysLog(`🌊 ${c.name} — ${c.waveSkip ? '파랑 무시를 거뒀어요' : '다음 판정 한 번은 파랑 영향 없이 굴려요'}`, 'battle');
  }
  async function waveDropOut(id) {
    const c = charOf(id);
    if (!canEdit(id) || c.out) return;
    if (!(await A().askOk(`${c.name} — 파랑 상태에서 스스로 전투에서 탈락할까요?`, '탈락', '그만'))) return;
    await A().setMany([[path(id, 'out'), true], [path(id, 'wave'), null], ...followerOutOps(id)]);
    A().sysLog(`🌊 ${c.name} — 파랑 상태에서 스스로 전투에서 탈락했어요`, 'battle');
  }
  async function afterFumble(id, calm) {
    const c = charOf(id);
    if (!waveRoll(c, calm)) return rollFumbleTable(id);
    await A().set(path(id, 'wave'), true);
    A().sysLog(`🌊 파랑 — ${c.name}: 이 라운드의 남은 행동 판정은 자동으로 실패해요(달성치 0)`, 'battle');
  }
  async function clearWave(id) {
    if (!canEdit(id)) return;
    await A().setMany([
      [path(id, 'wave'), null],
      [path(id, 'waveSkip'), null]
    ]);
    A().sysLog(`${charOf(id).name} — 파랑을 풀었어요`, 'battle');
  }
  /* 파랑 중의 판정: 굴리지 않고 실패로 적는다 → 돌려주는 값 (파랑이 아니면 null) */
  function waveFail(c, tag, calm) {
    if (!c.wave || !waveRoll(c, calm)) return null;
    if (c.waveSkip) {
      A().set(path(c.id, 'waveSkip'), null);
      A().sysLog(`${tag} — 🌊 파랑 무시: 이번 판정은 파랑 없이 굴려요`, 'battle');
      return null;
    }
    A().sysLog(`【판정】 ${tag} — 🌊 파랑 중: 자동 실패(달성치 0)`, 'battle');
    return { ok: false, fumble: false, special: false };
  }
  /* 회상 장면(규칙 11.03): 클라이맥스에 한 번(recalled) — 자기 【비밀】을 공개하고 둘 가운데 하나: 다음 행동 판정에 +3(recallMod — 판정 때 얹고 지운다),
     또는 자기 공격이 맞고 상대가 회피에 실패했을 때 접근전 대미지 1점 더(고른 상대에게 바로 건다) */
  const RECALL_MOD = 3;
  /* 12-01 21:40 머리 줄이 길어져 이름이 밀리던 것: 회상 단추와 꼬리표(파랑 · 종자 · 예측 · 요마화)는 패널의 상태이상 줄에 둔다 */
  const recallHtml = c =>
    canEdit(c.id) && !c.recalled
      ? `<button type="button" class="sgb-tag" data-recall="${esc(c.id)}" title="회상 장면 — 클라이맥스에 한 번, 【비밀】을 공개하고 다음 판정 +3 또는 대미지 +1">회상</button>`
      : '';
  function openRecall(id) {
    const c = charOf(id);
    if (c.recalled) return A().toast(`${c.name}은(는) 회상 장면을 이미 열었어요`);
    const foes = chars().filter(t => t.id !== id && !t.out);
    const modal = A().openModal(
      `<h3>회상 장면 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">클라이맥스에 한 번, 자기 【비밀】을 공개하고 하나를 골라요.</div><div class="row" style="gap:6px;flex-wrap:wrap"><button type="button" class="btn sm pri" data-recallmod>다음 판정 +${RECALL_MOD}</button>${foes.map(t => `<button type="button" class="btn sm" data-recallhit="${esc(t.id)}">대미지 +1 → ${esc(t.name)}</button>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn" data-x>닫기</button></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-recallmod], [data-recallhit]');
      if (!b) return;
      A().closeModal();
      giveRecall(id, b.dataset.recallhit || '');
    });
  }
  async function giveRecall(id, targetId) {
    const c = charOf(id);
    const ops = [[path(id, 'recalled'), true]];
    if (!targetId) ops.push([path(id, 'recallMod'), RECALL_MOD]);
    await A().setMany(ops);
    A().sysLog(
      `【회상 장면】 ${c.name} — 【비밀】을 공개하고 ${targetId ? `${charOf(targetId).name}에게 접근전 대미지 +1` : `다음 판정에 +${RECALL_MOD}`}`,
      'battle'
    );
    /* 12-14 전체 검토: 「비밀을 공개하고」라고만 적고 비밀 글은 안 나갔다 — 시트를 읽을 수 있는 화면(본인 · GM)이면 비밀 글도 함께 공개한다 */
    const secret = secretOf(sheetOf(id));
    if (secret) A().sysLog(`【${c.name}의 비밀】\n${secret}`, 'battle');
    if (targetId) await meleeDamage(targetId, 1);
  }
  /* ── 조각 04_yoma.js — 종자 · 일반인 · 요마화 ── */
  /* 12-01 21:13 망령 「안한 것 계속 계속 해」 — 종자(규칙 23): 시트의 「주인」 칸(master — 주인 이름)으로 잇는다. 주인이 탈락하면 종자도 탈락하고,
     주인의 통솔력(세션 노트 sg_db leadOf — 계급으로 정해짐)보다 많은 종자가 나와 있으면 알린다. 종자는 닌자도구를 갖지 않는다(02_load fromSheet) */
  const followersOf = c => chars().filter(t => t.master && t.master === c.name && t.id !== c.id);
  const followerOutOps = id =>
    followersOf(charOf(id))
      .filter(t => !t.out)
      .map(t => [path(t.id, 'out'), true]);
  function leadWarning() {
    for (const c of chars()) {
      const here = followersOf(c).filter(t => !t.out).length;
      const lead = X() && X().leadOf ? X().leadOf((sheetOf(c.id) || {}).rank) : null;
      if (here && lead != null && here > lead) A().toast(`${c.name}의 종자가 ${here}명 — 통솔력 ${lead}을(를) 넘어요`);
    }
  }
  /* 일반인(규칙 19.03): 플롯치는 늘 0 이고 고른 수는 예측치(guess) — 예측치와 같은 속도이거나 속도 0 인 상대만 노릴 수 있다.
     닌자 쪽은 간격과 상관없이 일반인을 노린다. 전투 중 펌블치는 2(속도 0 이라 fumbleOf 가 그대로 2 를 낸다) */
  const isMundane = c => c.kind === '일반인';
  const plotOps = (c, plot) =>
    isMundane(c)
      ? [
          [path(c.id, 'pos'), 0],
          [path(c.id, 'guess'), plot]
        ]
      : [[path(c.id, 'pos'), plot]];
  function canReach(c, t, range) {
    if (isMundane(t)) return true;
    if (isMundane(c)) return t.pos === 0 || t.pos === c.guess;
    return range == null || Math.abs(t.pos - c.pos) <= range;
  }
  /* 요마화(규칙 24.04): 생명력 칸 하나를 「부정」으로 — 잃은 것으로 치고 taint 에 적어 둔다. 그 장면 동안 요마화(yoma)이고, 요마화 중에는 생명력과 상관없이 특기를 모두 쓴다(targetOf).
     요마화할 때마다 이형 표 1D6(이미 가진 이형이면 다시 굴린다) — 가진 이형(forms)은 요마화할 때마다 모두 발현한다. 전투가 끝나면 요마화는 풀리고 부정 · 이형은 남는다.
     12-01 22:04 망령 「신 이형 표」: 1 이령태 · 2 흉신태 · 3 신화태(요마 인법표 1D6 — 눈마다 인법 둘 가운데 하나를 고른다) · 4 공격태(공격 요마 인법표 1D6) ·
     5 업마태(코스트 상한 +3) · 6 불시태(이 닌자의 공격에 대한 회피 · 오의 파훼 −1). 5 · 6 만 자동으로 들어가고, 요마 인법은 이름만 알린다(시트에 직접 넣는다).
     12-01 22:22 망령 「공격태가 나오면 공격태 표의 주사위가 뭐가 나오든 A의 강맹한 위력을 선택 가능」: 공격태는 눈마다 【강맹한 위력】(옛 이형 표의 접근전 공격 대미지 증가를 인법으로 옮긴 것) / 굴린 인법.
     【강맹한 위력】을 고른 닌자는 요마화 중 【접근전 공격】의 접근전 대미지가 2점(yomaDmg). 세션 끝의 부정 회복은 자동화하지 않았다 */
  const FORM_MIGHT = '강맹한 위력';
  const MIGHT_MELEE = 2;
  const MELEE_BASIC = '접근전공격';
  const FORM_TABLE = [
    {
      name: '이령태',
      ninpo: [
        ['오우마가토키', '우츠로부네'],
        ['카미카쿠시', '꿈 포식'],
        ['쿄고츠', '금빛 체모'],
        ['코다마', '새끼줄 뱀'],
        ['츠쿠모가미', '코콘'],
        ['나마하게', '삼시']
      ]
    },
    {
      name: '흉신태',
      ninpo: [
        ['아라하바키', '아카지타'],
        ['오니비', '다이다라'],
        ['원령', '하쿠멘'],
        ['돈코우', '쟈미'],
        ['햐쿠메', '키타이'],
        ['히루코', '이와하다']
      ]
    },
    {
      name: '신화태',
      ninpo: [
        ['누에', '슈노반'],
        ['노부스마', '오사카베'],
        ['부루부루', '모노노케'],
        ['미코시', '카미마이'],
        ['요스즈메', '메쿠라베'],
        ['사냥개', '오이테케']
      ]
    },
    {
      name: '공격태',
      ninpo: [
        [FORM_MIGHT, '검은 손'],
        [FORM_MIGHT, '업의 활'],
        [FORM_MIGHT, '괴질'],
        [FORM_MIGHT, '몰살'],
        [FORM_MIGHT, '정령의 바람'],
        [FORM_MIGHT, '뇌수']
      ]
    },
    { name: '업마태', text: '코스트 상한 = 플롯치 + 3 · 장비 인법 【뒤흔드는 소리】 습득', costUp: 3 },
    { name: '불시태', text: '이 닌자의 공격에 대한 회피 판정 · 오의 파훼 판정에 −1', evade: -1 }
  ];
  const YOMA_BG = '마인';
  const formText = f => {
    const row = FORM_TABLE[f.no - 1];
    return `${row.name} — ${f.n ? `요마 인법 【${f.n}】` : row.text || '요마 인법'}`;
  };
  const formKey = f => f.no + ':' + (f.row || '');
  const formSum = (c, key) => (c.yoma ? (c.forms || []).reduce((sum, f) => sum + (+FORM_TABLE[f.no - 1][key] || 0), 0) : 0);
  /* 요마화한 닌자가 【강맹한 위력】을 가졌으면 【접근전 공격】의 대미지를 2점으로 */
  function yomaDmg(c, n, dmg) {
    const might = c.yoma && (c.forms || []).some(f => f.n === FORM_MIGHT);
    if (!might || String(n.n || '').replace(/\s/g, '') !== MELEE_BASIC) return dmg;
    return [{ kind: '접근전', n: MIGHT_MELEE }];
  }
  /* 이형 표를 굴린다 → { no, row, options } (row · options 는 요마 인법표가 있는 이형만). 이미 가진 이형(같은 눈 · 같은 줄)이면 다시 굴린다 */
  function rollForm(have) {
    for (let tries = 0; tries < 60; tries++) {
      const no = d6();
      const table = FORM_TABLE[no - 1].ninpo;
      const row = table ? d6() : 0;
      const made = table ? { no, row, options: table[row - 1] } : { no };
      if (!have.some(f => formKey(f) === formKey(made))) return made;
    }
    return null;
  }
  /* 요마 인법표의 한 눈에 인법이 둘이면 창에서 하나를 고른다 → 고른 이름 (하나뿐이면 그 이름 · 창을 그냥 닫으면 첫째) */
  function pickFormNinpo(c, made) {
    const options = made.options || [];
    if (options.length < 2) return Promise.resolve(options[0] || '');
    return new Promise(done => {
      const modal = A().openModal(
        `<h3>${esc(FORM_TABLE[made.no - 1].name)} — 요마 인법 고르기 (${esc(c.name)})</h3><div class="small muted" style="margin-bottom:8px">요마 인법표 ${made.row} — 둘 가운데 하나를 골라요.</div><div class="row" style="gap:6px;flex-wrap:wrap">${options.map(name => `<button type="button" class="btn sm" data-formnin="${esc(name)}">【${esc(name)}】</button>`).join('')}</div>`
      );
      modal.addEventListener('click', e => {
        const b = e.target.closest('[data-formnin]');
        if (!b) return;
        A().closeModal();
        done(b.dataset.formnin);
      });
    });
  }
  const canYoma = c => !c.yoma && !c.out && canEdit(c.id) && (isGm() || ((sheetOf(c.id) || {}).bg || []).some(b => b.n === YOMA_BG));
  /* 패널 이름 옆 꼬리표: 종자의 주인 · 일반인의 예측치 · 요마화(누르면 이형 목록이 풍선으로) · 요마화 단추 */
  function kindTagsHtml(c) {
    const tags = [];
    if (c.master) tags.push(`<span class="sgb-tag" title="종자 — 주인이 탈락하면 함께 탈락해요">종자 · ${esc(c.master)}</span>`);
    if (isMundane(c) && c.guess != null)
      tags.push(`<span class="sgb-tag" title="예측치 — 이 속도의 상대와 속도 0 의 상대만 노릴 수 있어요">예측 ${c.guess}</span>`);
    const forms = (c.forms || []).map(formText).join('\n');
    const taint = (c.taint || []).length ? `부정: ${c.taint.join(' · ')}\n` : '';
    if (c.yoma) tags.push(`<span class="sgb-tag out" title="${esc(taint + forms)}">👹 요마화 · 이형 ${(c.forms || []).length}</span>`);
    if (!c.yoma && (c.forms || []).length && canEdit(c.id))
      tags.push(
        `<button type="button" class="sgb-tag" data-control="${esc(c.id)}" title="제어 판정 — 요마화를 한 세션의 끝에 굴려요">제어 판정</button>`
      );
    if (!c.yoma && canYoma(c))
      tags.push(
        `<button type="button" class="sgb-tag" data-yoma="${esc(c.id)}" title="${esc(taint + (forms || '요마화 — 생명력 칸 하나를 부정으로 바꾸고 이형 표를 굴려요'))}">요마화</button>`
      );
    tags.push(bossTagHtml(c));
    return tags.join('');
  }
  function openYoma(id) {
    const c = charOf(id);
    const free = FIELDS.filter(f => (c.life || {})[f] !== false);
    if (!free.length) return A().toast('부정으로 바꿀 생명력 칸이 없어요');
    const modal = A().openModal(
      `<h3>요마화 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">부정으로 바꿀 생명력 칸을 골라요. 부정은 잃은 것으로 치고 세션 동안 회복되지 않아요. 요마화는 이 장면 동안 이어지고, 그동안에는 생명력과 상관없이 특기를 모두 써요.</div><div class="row" style="gap:6px;flex-wrap:wrap">${free.map(f => `<button type="button" class="btn sm" data-yomafield="${f}">${f}</button>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn" data-x>닫기</button></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-yomafield]');
      if (!b) return;
      A().closeModal();
      becomeYoma(id, b.dataset.yomafield);
    });
  }
  async function becomeYoma(id, field) {
    const c = charOf(id);
    const rolled = rollForm(c.forms || []);
    const made = rolled && Object.assign({ no: rolled.no }, rolled.row ? { row: rolled.row, n: await pickFormNinpo(c, rolled) } : {});
    const forms = (c.forms || []).concat(made ? [made] : []);
    await A().setMany([
      [path(id, 'life', field), false],
      [path(id, 'taint'), (c.taint || []).concat(field)],
      [path(id, 'yoma'), true],
      [path(id, 'forms'), forms]
    ]);
    const lines = [`👹 【요마화】 ${c.name} — 「${field}」 생명력이 부정이 됐어요`];
    if (made) lines.push(`🎲 이형 표 ${made.no}${made.row ? ` · 요마 인법표 ${made.row}` : ''} → ${formText(made)}`);
    if (forms.length > 1) lines.push(`발현한 이형: ${forms.map(formText).join(' / ')}`);
    A().sysLog(lines.join('\n'), 'battle');
  }
  /* 12-01 21:33 망령 「계속 계속 해~~」 — 일반인의 공격(규칙 19.03.01): 판정 종류 「일반인 공격」 — 아무 특기로 명중 판정, 맞으면 상대가 같은 특기로 회피,
     실패하면 접근전 대미지 1점(명중이 스페셜이면 1D6점). 공개된 전투에서는 예측치와 같은 속도 · 속도 0 의 상대만 */
  const MUNDANE_MODE = 'mundane';
  async function mundaneAttack(id, targetId, skill, mod) {
    const c = charOf(id);
    const t = charOf(targetId);
    if (phase() === 'open' && t.pos != null && !canReach(c, t, null))
      return A().toast(`${t.name}은(는) 예측치(${c.guess})와 속도가 달라 노릴 수 없어요`);
    await judge(id, skill, {
      kind: 'hit',
      mod,
      label: `명중 (일반인의 공격 → ${t.name})`,
      then: r =>
        r.ok
          ? A().set(path(t.id, 'pend'), {
              skill,
              from: c.name,
              by: id,
              n: '일반인의 공격',
              dmg: [{ kind: '접근전', n: r.special ? d6() : 1 }],
              hencho: [],
              mod: 0
            })
          : null
    });
  }
  /* 일반인의 【비밀】을 얻었을 때(규칙 19.02.01): 【비밀】과 아직 안 밝혀진 페르소나의 【진실】 가운데 무작위 — 【진실】이 나오면 확산 정보라 방에 알리고, 【비밀】은 얻지 못한다.
     돌려줌 = 밝혀진 페르소나 줄(온 시트를 가진 화면) · true(내용을 모르는 화면 — 숨은 수만 안다) · null(【비밀】 쪽) */
  function mundaneTruth(t) {
    const sheet = sheetOf(t.id) || {};
    const rows = (sheet.persona || []).filter(p => !p.pub);
    const hidden = rows.length || +(sheet.hid || {}).persona || 0;
    if (!isMundane(t) || !hidden) return null;
    const pick = Math.floor(Math.random() * (hidden + 1));
    return pick ? rows[pick - 1] || true : null;
  }
  function truthOut(c, t, truth) {
    const what = truth.n ? `「${truth.n}」${truth.type ? ` (${truth.type})` : ''}\n${truth.fx || ''}` : '페르소나의 【진실】 하나';
    A().sysLog(
      `【진실 공개】 ${c.name} → ${t.name}: ${what}\n확산 정보예요 — GM 이 세션 노트 시트에서 그 페르소나를 공개로 바꿔 주세요. 【비밀】은 얻지 못했어요`,
      'battle'
    );
  }
  /* 제어 판정(규칙 24.04.02): 요마화를 한 PC 가 세션 끝에 — 2D6 으로 요술 분야의 특기를 무작위로 정해 판정. 가진 이형 수만큼 −, 쓴 공적점만큼 +.
     성공하면 부정을 원하는 만큼 회복(남긴 부정 수만큼 이형을 남김), 실패하면 요마가 된다 — 결과는 알리기만 하고 시트는 사람이 고친다 */
  const SORCERY_COL = 5;
  function openControl(id) {
    const c = charOf(id);
    const forms = (c.forms || []).length;
    const modal = A().openModal(
      `<h3>제어 판정 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">요술 분야에서 2D6 으로 고른 특기로 판정해요. 이형 ${forms}개 → −${forms}. 판정 전에 쓴 공적점 1점마다 +1.</div><label class="row" style="gap:8px;align-items:center">쓸 공적점 <input type="number" data-controlmerit min="0" max="99" value="0" style="width:70px"></label><div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button type="button" class="btn" data-x>닫기</button><button type="button" class="btn pri" data-controlgo>굴리기</button></div>`
    );
    modal.querySelector('[data-controlgo]').onclick = () => {
      const merit = Math.max(0, +modal.querySelector('[data-controlmerit]').value || 0);
      A().closeModal();
      controlJudge(id, merit);
    };
  }
  async function controlJudge(id, merit) {
    const c = charOf(id);
    const forms = (c.forms || []).length;
    const pick = d6() + d6();
    const skill = X().SKILLS[pick - 2][SORCERY_COL];
    A().sysLog(
      `【제어 판정】 ${c.name} — 2D6 = ${pick} → 《${skill}》 · 이형 ${forms}개 −${forms}${merit ? ` · 공적점 ${merit}점 +${merit}` : ''}`,
      'battle'
    );
    await judge(id, skill, {
      kind: 'etc',
      calm: true,
      mod: merit - forms,
      label: '제어 판정',
      then: r =>
        A().sysLog(
          r.ok
            ? `${c.name} — 제어 성공: 부정을 원하는 만큼 회복할 수 있어요(남긴 부정 수만큼 이형이 남아요)`
            : `${c.name} — 제어 실패: 완전히 요마로 변해요(이후 NPC 요마)`,
          'battle'
        )
    });
  }
  /* 12-01 21:45 망령 「남은거 계속 계 속 해」 — 보스 요마(규칙 24.02): GM 이 상태이상 줄의 꼬리표를 누를 때마다 없음 → 폭위 1 → 폭위 2 → 군세(boss).
     폭위 n = 속도 0 처리가 끝난 뒤의 추가 공격 n회(중급요마 1 · 상급요마 2)를 플롯 공개 때 알리고, 라운드가 끝날 때도 상태이상 회복 판정을 한다(08_hencho cureRolls).
     군세 = 라운드 끝에 원군을 알린다. 추가 공격 자체와 원군 · 친위대를 내보내는 것은 GM 이 한다 */
  const BOSS_MODES = ['', '폭위 1', '폭위 2', '군세'];
  const bossRage = c => (/^폭위/.test(c.boss || '') ? +c.boss.split(' ')[1] : 0);
  const bossTagHtml = c => {
    if (!isGm()) return c.boss ? `<span class="sgb-tag out">보스 · ${esc(c.boss)}</span>` : '';
    if (!c.boss && c.kind !== '요마') return '';
    return `<button type="button" class="sgb-tag ${c.boss ? 'out' : ''}" data-boss="${esc(c.id)}" title="보스 요마 — 누를 때마다 없음 → 폭위 1(중급요마) → 폭위 2(상급요마) → 군세">${c.boss ? '보스 · ' + esc(c.boss) : '보스 아님'}</button>`;
  };
  async function nextBoss(id) {
    const c = charOf(id);
    const next = BOSS_MODES[(BOSS_MODES.indexOf(c.boss || '') + 1) % BOSS_MODES.length];
    await A().set(path(id, 'boss'), next || null);
    A().sysLog(`${c.name} — ${next ? '보스 요마: ' + next : '보스 표시를 뗐어요'}`, 'battle');
  }
  function bossRevealLog() {
    const lines = chars()
      .filter(c => !c.out && bossRage(c))
      .map(c => `폭위 — ${c.name}: 속도 0 처리가 끝난 뒤 추가 공격 ${bossRage(c)}회 (코스트 · 같은 이름 제한은 그대로 · 오의는 못 써요)`);
    if (lines.length) A().sysLog(lines.join('\n'), 'battle');
  }
  async function bossRoundEnd() {
    for (const c of chars().filter(x => !x.out && x.boss)) {
      if (bossRage(c)) await cureRolls(c);
      else A().sysLog(`군세 — ${c.name}: 자신 말고 동료가 3명 이하면 정해 둔 저급요마 1명을 원군으로 참가시킬 수 있어요`, 'battle');
    }
  }
  /* ── 조각 05_ninpo.js — 인법 쓰기 · 대미지 · 회피 ── */
  /* 12-01 17:03 망령 「공격 서포트 장비는 좀 각자 다른 색칠 해두면 가시성이」: 인법 카드의 종류 빛깔(css .sgb-nin.attack 주홍 · support 쪽빛 · equip 풀빛) */
  const NINPO_KIND = { 공격: 'attack', 서포트: 'support', 장비: 'equip' };
  /* 12-19 시노비 피드백 「지정특기가 없음(가변)으로 되어있는 공격인법들이 명중 회피 대미지 등등에 보정을 못 넣게 … 서포트인법들은 판정에 추가보정을 못」:
     지정특기가 특기표에 없는 공격 인법과 「가변 · 자유」라고 적힌 서포트 인법은 쓸 때 특기를 고르게 하고(askSkill), 보정 칸도 지정특기가 있는 인법과 같이 보인다 */
  const VARIABLE_SKILL = /가변|자유/;
  const variableSkill = n => !(X() && X().POS[n.skill]) && (n.type === '공격' || VARIABLE_SKILL.test(n.skill || ''));
  const costOf = n => (/^\d+$/.test(String(n.cost)) ? +n.cost : 0);
  /* 간격: 전장 악천후면 공격 인법의 간격이 늘어난다.
     12-19 시노비 피드백 「간격 수정 기능 필요」(비행 우산처럼 공격 인법 간격을 늘리는 서포트 · 장비): 행동 칸 머리의 「간격 +」(rangeUp)를 그 닌자의 공격 인법 간격에 더한다 */
  const rangeOf = (n, c) =>
    /^\d+$/.test(String(n.range)) ? +n.range + (n.type === '공격' ? (+fieldFx().range || 0) + (c ? +c.rangeUp || 0 : 0) : 0) : null;
  /* 12-01 20:36 망령 「이것들도 보충 해둬」 — 규칙 자료 H 명세 「전투 코스트」: 플롯 때는 쓴 코스트 합계가 6 이하, 플롯 공개 뒤에는 플롯 때 쓴 것까지 합쳐 지금 플롯치 이하.
     코스트 없음 · 0 인 인법은 이미 넘었어도 쓸 수 있다. 상한을 올리는 효과는 모두 더한다(costUp — 행동 칸 머리의 「상한 +」에 적는다). 전투 밖(속도가 없음)은 따지지 않는다 */
  const PLOT_COST_MAX = 6;
  function costLimit(c) {
    const base = meta().phase === 'plot' ? PLOT_COST_MAX : c.pos;
    return base == null ? null : base + (+c.costUp || 0) + formSum(c, 'costUp');
  }
  /* H 명세 「같은 이름 인법 제한」: 공격 · 서포트 인법은 라운드마다 한 번. 【연격】처럼 인법 효과로 다시 쓰는 경우가 먼저라, 막지 않고 한 번 알린 뒤 5초 안에 다시 누르면 쓴다 */
  const ONCE_TYPES = ['공격', '서포트'];
  const REUSE_MS = 5000;
  const REUSE = { key: '', at: 0 };
  const usedThisRound = (c, n) => ONCE_TYPES.includes(n.type) && (c.usedNin || []).includes(n.n);
  function reuseAsked(id, n) {
    const key = id + '|' + n.n;
    const again = REUSE.key === key && Date.now() - REUSE.at < REUSE_MS;
    REUSE.key = again ? '' : key;
    REUSE.at = Date.now();
    return again;
  }
  /* 인법 쓰기: 코스트(costLimit) · 같은 이름 제한 · 간격을 보고, 지정특기가 있으면 판정. 공격이 맞으면 상대에게 회피 판정을 넘긴다.
     12-01 망령 「범위계 인법들은 여러 타겟 지정 가능하도록. 명중은 한번만 굴리고, 명중 보정과 회피 보정도 넣을 수 있어야」:
     targetIds 는 여럿일 수 있고 명중은 한 번만 굴린다. 돌려줌 = 실제로 썼는지(코스트가 모자라 못 썼으면 false — 최후의 일격의 사망 처리가 이것을 본다). mods = {hit, evade, special, cost} 는 행동 창에서 적은 보정(처음 값은 자동화 구문이 읽은 것 · cost = 코스트 감소, 16:59) */
  async function useNinpo(id, index, targetIds, mods) {
    const c = charOf(id);
    const n = (sheetOf(id).ninpo || [])[index];
    const targets = (targetIds || []).map(charOf).filter(Boolean);
    const less = Math.min(costOf(n), Math.max(0, +(mods || {}).cost || 0));
    const cost = costOf(n) - less;
    const limit = costLimit(c);
    if (cost && !c.lastStrike && limit != null && (+c.cost || 0) + cost > limit) {
      A().toast(`코스트가 모자라요 — 이번 라운드 ${+c.cost || 0} 썼고 쓸 수 있는 것은 ${limit}까지예요`);
      return false;
    }
    if (!c.lastStrike && usedThisRound(c, n) && !reuseAsked(id, n)) {
      A().toast(`「${n.n}」은 이번 라운드에 이미 썼어요 — 【연격】처럼 효과로 다시 쓰는 것이면 한 번 더 눌러 주세요`);
      return false;
    }
    A().closeModal();
    const ops = [];
    if (cost && !c.lastStrike) ops.push([path(id, 'cost'), (+c.cost || 0) + cost]);
    if (ONCE_TYPES.includes(n.type) && limit != null && !usedThisRound(c, n)) ops.push([path(id, 'usedNin'), (c.usedNin || []).concat(n.n)]);
    if (ops.length) await A().setMany(ops);
    A().sysLog(
      `【인법】 ${c.name}${targets.length ? ' → ' + targets.map(t => t.name).join(' · ') : ''} 「${n.n}」 (${n.type} · 간격 ${n.range || '없음'} · 코스트 ${n.cost || '없음'}${less ? ` − ${less}` : ''}${+mods.dmg ? ` · 대미지 ${mods.dmg > 0 ? '+' : ''}${+mods.dmg}` : ''})\n${n.fx || ''}${n.memo ? '\n「' + n.memo + '」' : ''}`,
      'battle'
    );
    await A().set(['battle', 'sg', 'fx'], {
      t: Date.now(),
      kind: 'ninpo',
      id,
      to: targets.map(t => t.id),
      n: n.n,
      tag: n.type || '',
      line: n.memo || ''
    });
    if (!X()) return true;
    const asks = variableSkill(n) && (n.type !== '공격' || targets.length);
    const skill = X().POS[n.skill] ? n.skill : asks ? await askSkill(id, n.n) : '';
    if (!skill) return true;
    const auto = X().ninpoAuto(n);
    const pend = {
      skill,
      from: c.name,
      by: id,
      n: n.n,
      dmg: plusDamage(yomaDmg(c, n, auto.dmg), +mods.dmg || 0),
      hencho: auto.hencho,
      mod: (+mods.evade || 0) + formSum(c, 'evade')
    };
    const hit = n.type === '공격' && targets.length > 0;
    await judge(id, skill, {
      kind: n.type === '공격' ? 'hit' : 'etc',
      mod: mods.hit,
      special: mods.special,
      label: n.type === '공격' ? '명중' : '',
      then: r => (r.ok && hit ? A().setMany(targets.map(t => [path(t.id, 'pend'), pend])) : null)
    });
    return true;
  }
  /* 12-14 전체 검토: 지정특기가 빈 공격 인법(《자유》인 【접근전 공격】 등을 시트에서 안 고른 것)은 명중 판정 없이 글만 나가고 끝났다 —
     특기표를 띄워 이번에 쓸 특기를 고르게 한다(닫으면 판정 없이 끝). 시트에서 지정특기를 골라 두면 안 묻는다 */
  function askSkill(id, ninpoName) {
    return new Promise(resolve => {
      const modal = A().openModal(
        `<div class="mhead"><h2>「${esc(ninpoName)}」 — 지정특기 고르기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">이 인법은 지정특기가 비어 있어요(《자유》). 이번 판정에 쓸 특기를 표에서 눌러 주세요 — 세션 노트 닌자 시트에서 골라 두면 다음부터 안 물어요.</div>${skillTableHtml(id, '')}`
      );
      let done = false;
      const finish = value => {
        if (done) return;
        done = true;
        resolve(value);
      };
      modal.addEventListener('click', e => {
        if (e.target.closest('[data-x]')) return finish('');
        const b = e.target.closest('[data-skill]');
        if (!b) return;
        A().closeModal();
        finish(b.dataset.skill);
      });
    });
  }
  /* 보정의 「대미지 +」: 읽은 대미지의 첫 줄에 더한다(읽은 대미지가 없으면 접근전으로). 0 이하가 되면 그 줄은 뺀다 */
  function plusDamage(list, add) {
    if (!add) return list;
    const base = (list || []).length ? list : [{ kind: '접근전', n: 0 }];
    return base.map((d, i) => (i ? d : Object.assign({}, d, { n: d.n + add }))).filter(d => d.n > 0);
  }
  /* 공격 인법을 실제로 썼으면 그 닌자의 이번 라운드 행동은 끝 */
  async function useNinpoAct(id, index, targetIds, mods) {
    const used = await useNinpo(id, index, targetIds, mods);
    if (used && ((sheetOf(id) || {}).ninpo || [])[index].type === '공격') await setActed(id, true);
    return used;
  }
  /* 12-01 망령 「개선할건 개선 하도록」: 인법 효과 글에서 대미지를 읽어 회피 실패 때 생명력 칸까지 처리한다.
     무엇을 읽을지는 세션 노트 sg_db.js 의 ninpoAuto(자동화 구문 · 없으면 효과 글)가 정한다 — 대미지 · 상태이상 · 회피/명중 보정.
     접근전 = 1D6 으로 분야(이미 잃은 분야면 남은 것 중 무작위 · 없으면 추가 생명력), 집단전 = 상태이상 표 굴림, 사격전 = 공격한 쪽이 고른다(shotDamage) */
  async function rollHencho(id, table) {
    const roll = d6();
    const h = (meta().hen || []).find(x => x.table === table && +x.no === roll);
    await A().sysLog(`🎲 ${table} 1D6 = ${roll}${h ? ` → ${h.icon} ${h.n}` : ''}`, 'battle');
    if (h) addHencho(id, h.n);
  }
  /* 12-01 16:58 망령 「접근전 대미지도 받는 사람이 받게 해둬」: 접근전 대미지는 바로 깎지 않고 맞은 닌자에 점수만 걸어 둔다(sg.hurt) —
     받는 쪽(그 자리의 PL, 자리가 비었으면 GM) 화면에 창이 떠서 직접 1D6 을 굴린다(openHurt → rollMelee) */
  /* 12-19 시노비 피드백 「자체적으로 피해를 받는 기능 … 접근전 사격전 나눠서」: 패널의 「＋ 피해」 — 내 닌자가 스스로(인법 대가 · 효과) 대미지를 받는다.
     접근전은 1D6 창(meleeDamage), 사격전은 본인이 분야를 고른다(shotDamage 의 고르는 사람 = 자기) */
  function openSelfHurt(id) {
    const c = charOf(id);
    const modal = A().openModal(
      `<h3>스스로 대미지 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">인법의 대가 · 효과로 내가 받는 대미지예요. 접근전은 1D6 으로, 사격전은 내가 분야를 골라요.</div><div class="row" style="gap:6px;align-items:center;flex-wrap:wrap"><label class="small">점수 <input type="number" data-selfn min="1" max="12" value="1" style="width:56px"></label><button type="button" class="btn sm pri" data-selfkind="접근전">접근전</button><button type="button" class="btn sm pri" data-selfkind="사격전">사격전</button></div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn ghost" data-x>닫기</button></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-selfkind]');
      if (!b) return;
      const n = Math.max(1, Math.min(12, +modal.querySelector('[data-selfn]').value || 1));
      A().closeModal();
      A().sysLog(`${c.name} — 스스로 ${b.dataset.selfkind} 대미지 ${n}점`, 'battle');
      if (b.dataset.selfkind === '접근전') meleeDamage(id, n);
      else shotDamage(id, n, id);
    });
  }
  /* 12-19 시노비 피드백 「피해를 나중에 대신 취소하거나」: 아직 굴리지 · 고르지 않은 대미지(hurt · shot)를 지운다 — 맞은 닌자를 다루는 사람 · 분야를 고를 사람 · GM.
     이미 잃은 생명력은 생명력 칸을 눌러 되살린다 */
  async function cancelHurt(id, kind) {
    const c = charOf(id);
    const what = kind === 'hurt' ? `접근전 ${+c.hurt}점` : `${shotKind(c)} ${+(c.shot || {}).n}점`;
    if (!(await A().askOk(`${c.name}에게 걸린 ${what} 대미지를 취소할까요?`, '취소하기', '그만'))) return;
    await A().set(path(id, kind), null);
    A().sysLog(`↩ ${c.name} — 걸려 있던 ${what} 대미지를 취소했어요`, 'battle');
  }
  async function meleeDamage(id, points) {
    const c = charOf(id);
    await A().set(path(id, 'hurt'), (+c.hurt || 0) + points);
    A().sysLog(`${c.name} — 접근전 대미지 ${points}점: ${c.name} 쪽이 1D6 을 굴려 주세요`, 'battle');
  }
  function openHurt(id) {
    const c = charOf(id);
    const modal = A().openModal(
      `<h3>접근전 대미지 ${+c.hurt}점 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">1D6 을 ${+c.hurt}번 굴려 나온 분야의 생명력을 잃어요. 이미 잃은 분야가 나오면 남은 분야에서 직접 골라요.</div>${skillTableHtml(id, '')}<div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button class="btn ghost" data-x>나중에</button><button class="btn pri" data-hurtroll>🎲 1D6 굴리기</button></div>`
    );
    modal.querySelector('[data-hurtroll]').onclick = () => {
      A().closeModal();
      rollMelee(id);
    };
  }
  /* 12-01 망령 「굴려서 겹치면 골라야 되니까 띄워야 된다」: 접근전 1D6 이 이미 잃은 분야면 맞은 쪽이 남은 분야에서 고른다 —
     사격전과 같은 고르기 창(shot, 고르는 사람 = 맞은 닌자 · melee 표시). 다른 사람이 고를 사격전이 이미 걸려 있을 때만 무작위로 정한다 */
  /* 12-01 17:52 점검(시험 방에서 3점을 굴려 봄): 한 점씩 저장하며 굴리면 「고르기로 남겨 둔 분야」를 뒤의 굴림이 가져가 고를 것이 없어졌다 —
     먼저 다 굴려서 셈하고(잃을 분야 · 고를 수 · 추가 생명력) 한 번에 적는다. 남은 분야는 고르기로 남겨 둔 수만큼은 굴림이 못 가져간다 */
  function meleePlan(c, rolls) {
    const alive = FIELDS.filter(f => (c.life || {})[f] !== false);
    const out = { lost: [], picks: c.shot && c.shot.by === c.id ? +c.shot.n || 0 : 0, spare: 0, lines: [] };
    const canPick = !c.shot || c.shot.by === c.id;
    rolls.forEach(rolled => {
      const free = alive.length - out.lost.length - out.picks;
      const hit = alive.includes(rolled) && !out.lost.includes(rolled) && free > 0;
      if (hit) out.lost.push(rolled);
      else if (free > 0 && canPick) out.picks++;
      else if (free > 0) out.lost.push(alive.filter(f => !out.lost.includes(f))[0]);
      else out.spare++;
      out.lines.push(
        `1D6 → ${rolled}${hit ? ' 생명력 잃음' : free > 0 ? (canPick ? '(이미 잃음) → 남은 분야에서 골라요' : `(이미 잃음) → ${out.lost[out.lost.length - 1]}`) : ' · 남은 분야 없음'}`
      );
    });
    return out;
  }
  async function rollMelee(id) {
    const c = charOf(id);
    const points = +c.hurt || 0;
    if (!points) return;
    const plan = meleePlan(
      c,
      Array.from({ length: points }, () => FIELDS[d6() - 1])
    );
    const spare = Math.min(plan.spare, (+c.ex || 0) - (+c.exLost || 0));
    await A().setMany([
      [path(id, 'hurt'), null],
      ...plan.lost.map(f => [path(id, 'life', f), false]),
      ...(spare > 0 ? [[path(id, 'exLost'), (+c.exLost || 0) + spare]] : []),
      ...(plan.picks ? [[path(id, 'shot'), { n: plan.picks, by: id, from: c.name, melee: true }]] : [])
    ]);
    A().sysLog(`${c.name} — 접근전 대미지 ${points}점\n${plan.lines.join('\n')}${spare > 0 ? `\n추가 생명력 ${spare} 잃음` : ''}`, 'battle');
  }
  /* 12-01 망령 「시노비 작업 계속」(474 남은 것): 사격전은 공격한 쪽이 분야를 고른다 — 맞은 닌자에 shot {n, by, from} 을 적어 두면
     공격한 닌자를 다루는 사람(과 GM)의 화면에 「분야 고르기」 단추가 뜬다. 여러 번 맞으면 점수를 더한다 */
  async function shotDamage(id, points, byId) {
    const c = charOf(id);
    const by = charOf(byId);
    await A().set(path(id, 'shot'), { n: (+(c.shot || {}).n || 0) + points, by: byId || '', from: by ? by.name : '' });
    A().sysLog(`${c.name} — 사격전 대미지 ${points}점: ${by ? by.name + ' 쪽이' : '공격한 쪽이'} 잃을 분야를 골라 주세요`, 'battle');
  }
  const shotKind = c => (c.shot && c.shot.label) || (c.shot && c.shot.melee ? '접근전' : '사격전');
  /* 고를 분야가 생기면 고르는 사람 화면에 창이 바로 뜬다(같은 건은 한 번만 — 닫았으면 내 칸의 단추로 다시 연다) */
  /* 생명력이 다 떨어졌고(걸린 대미지 · 고르기가 없고) 아직 탈락 처리를 안 한 닌자 — 08_fall 의 창을 띄울 때 */
  /* 12-14 전체 검토: 「전투 끝」이 탈락 표시를 풀면 생명력 0 인 닌자에게 같은 창이 다시 떴다 — 행동불능을 고른 닌자는 fell 을 적어 두고 다시 묻지 않는다(생명력이 돌아오면 fell 은 잊는다) */
  const fallen = c => !c.out && !c.fell && !c.lastStrike && !+c.hurt && !c.shot && lifeLeft(c) === 0;
  /* 12-19 시노비 피드백 「클막에서 체력 0이 되면 탈락하는데 체력 회복되도 탈락 상태가 회복되지 않네요 — 불사신은 체력 0에서 쓸 수 있으니」:
     생명력 0 으로 행동불능(fell)을 고른 닌자는 생명력이 돌아오면 탈락도 풀고 다시 전투에 든다(사망 · 스스로 탈락은 그대로) */
  function standUp(c) {
    const ops = [[path(c.id, 'fell'), null]];
    if (c.out && !c.dead) ops.push([path(c.id, 'out'), false]);
    A().setMany(ops);
    if (c.out && !c.dead) A().sysLog(`${c.name} — 생명력이 돌아와 다시 전투에 들어와요`, 'battle');
  }
  const SHOT_ASKED = new Set();
  function askShots(list) {
    const myTurn = id => mine(id) || (isGm() && !seated(id));
    list.filter(c => c.fell && lifeLeft(c) > 0 && myTurn(c.id)).forEach(standUp);
    const asks = list
      .filter(c => !c.out)
      .flatMap(c => [
        +c.hurt && myTurn(c.id) ? { key: `${c.id}|${round()}|hurt|${c.hurt}`, open: () => openHurt(c.id) } : null,
        c.shot && myTurn(c.shot.by) ? { key: `${c.id}|${round()}|${c.shot.n}|${c.shot.by}`, open: () => openShot(c.id) } : null,
        fallen(c) && myTurn(c.id) ? { key: `${c.id}|${round()}|fall`, open: () => openFall(c.id) } : null
      ])
      .filter(Boolean);
    /* 17:52 점검: 끝난 건은 잊는다 — 같은 닌자에게 같은 점수가 다시 걸려도 창이 뜨게 */
    [...SHOT_ASKED].filter(asked => !asks.some(ask => ask.key === asked)).forEach(asked => SHOT_ASKED.delete(asked));
    const next = asks.find(ask => !SHOT_ASKED.has(ask.key));
    if (!next || document.querySelector('.modalbg')) return;
    SHOT_ASKED.add(next.key);
    next.open();
  }
  function openShot(id) {
    const c = charOf(id);
    const alive = FIELDS.filter(f => (c.life || {})[f] !== false);
    const need = Math.min(+c.shot.n, alive.length);
    const spare = Math.min(+c.shot.n - need, (+c.ex || 0) - (+c.exLost || 0));
    /* 12-14 전체 검토: 남은 분야가 잃을 수와 같으면 고를 것이 없다 — 창 없이 바로 처리 */
    if (alive.length === need) return takeShot(c, alive, spare);
    const m = A().openModal(
      `<h3>${shotKind(c)} 대미지 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">${esc(c.shot.from ? c.shot.from + ' 쪽' : '공격한 쪽')}이 잃을 분야 ${need}개를 골라요${spare > 0 ? ` · 남는 ${spare}점은 추가 생명력에서` : ''}</div>
      ${skillTableHtml(id, '')}<div class="small muted" style="margin:6px 0">표의 분야 이름을 눌러도 골라져요.</div>
      <div class="row sgb-shot" style="gap:6px;flex-wrap:wrap">${alive.map(f => `<label class="sgb-many"><input type="checkbox" value="${f}"> ${f}</label>`).join('') || '<small class="muted">남은 분야가 없어요</small>'}</div>
      <div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button class="btn ghost" data-x>닫기</button><button class="btn pri" id="sgbShotGo">대미지 주기</button></div>`
    );
    m.querySelector('[data-x]').onclick = () => A().closeModal();
    m.addEventListener('click', e => {
      const head = e.target.closest('[data-field]');
      const box = head && m.querySelector(`.sgb-shot input[value="${head.dataset.field}"]`);
      if (!box) return;
      box.checked = !box.checked;
      head.classList.toggle('pick', box.checked);
    });
    m.querySelector('#sgbShotGo').onclick = () => {
      const picked = [...m.querySelectorAll('.sgb-shot input:checked')].map(x => x.value);
      if (picked.length !== need) return A().toast(`분야를 ${need}개 골라 주세요 (지금 ${picked.length}개)`);
      A().closeModal();
      takeShot(c, picked, spare);
    };
  }
  function takeShot(c, picked, spare) {
    A().setMany([
      ...picked.map(f => [path(c.id, 'life', f), false]),
      ...(spare > 0 ? [[path(c.id, 'exLost'), (+c.exLost || 0) + spare]] : []),
      [path(c.id, 'shot'), null]
    ]);
    A().sysLog(
      `${c.name} — ${shotKind(c)} 대미지: ${picked.join(' · ') || '분야 없음'}${spare > 0 ? ` · 추가 생명력 ${spare}` : ''} 잃음${c.shot.from ? ` (${c.shot.from} 쪽이 고름)` : ''}`,
      'battle'
    );
  }
  /* 12-01 17:06 망령 「같은 플롯일 땐 공격 처리가 즉시 적용되는게 아니라 플롯에서 다 행동 끝나면 동시 적용 처리 되는 룰도」:
     때린 닌자와 같은 속도 칸에 다른 닌자가 있으면(동시 행동) 대미지를 바로 넣지 않고 방에 모아 둔다(battle.sg.held) —
     GM 이 위 띠의 「동시 행동 끝」을 누르면(또는 다음 라운드로 넘어갈 때) 한꺼번에 들어간다. 집단전 대미지(상태이상 표 굴림)도 같이 미뤄진다. 오의에 딸린 상태이상 · 인법의 다른 효과는 미루지 않는다 */
  /* 12-01 18:11 망령 「개선할거 다 시작」(514 개선점 5): 닌자마다 이번 라운드 「행동 끝」(sg.acted) — 공격 인법 · 오의를 쓰면 저절로 켜지고 내 칸 머리의 단추로도 켜고 끈다.
     같은 속도의 닌자가 모두 행동을 끝내면 모아 둔 대미지가 저절로 들어가고, 그 뒤에 생기는 대미지(늦은 회피 실패)는 바로 든다 */
  const speedGroup = pos => chars().filter(t => fighting(t) && t.pos === pos);
  const groupDone = pos => speedGroup(pos).every(t => t.acted);
  const actsTogether = byId => {
    const by = charOf(byId);
    return !!by && phase() === 'open' && by.pos != null && speedGroup(by.pos).length > 1 && !groupDone(by.pos);
  };
  async function setActed(id, on) {
    const c = charOf(id);
    if (!c || !!c.acted === on) return;
    await A().set(path(id, 'acted'), on || null);
    if (on && c.pos != null && (meta().held || []).length && groupDone(c.pos)) await releaseHeld();
  }
  async function applyDamage(id, list, byId) {
    if (!(list || []).length) return;
    if (!actsTogether(byId)) return dealDamage(id, list, byId);
    await A().set(['battle', 'sg', 'held'], (meta().held || []).concat({ id, list, by: byId }));
    A().sysLog(
      `동시 행동(속도 ${charOf(byId).pos}) — ${charOf(id).name}이(가) 받을 ${list.map(d => `${d.kind} ${d.n}점`).join(' · ')}은 이 속도의 행동이 다 끝난 뒤에 들어가요`,
      'battle'
    );
  }
  async function releaseHeld() {
    const held = meta().held || [];
    if (!held.length) return;
    await A().set(['battle', 'sg', 'held'], null);
    A().sysLog(`【동시 행동 끝】 미뤄 둔 대미지 ${held.length}건이 들어가요`, 'battle');
    for (const h of held) if (charOf(h.id)) await dealDamage(h.id, h.list, h.by);
  }
  async function dealDamage(id, list, byId) {
    for (const d of list || []) {
      if (d.kind === '접근전') await meleeDamage(id, d.n);
      else if (d.kind === '집단전') for (let k = 0; k < d.n; k++) await rollHencho(id, henTable());
      else await shotDamage(id, d.n, byId);
    }
  }
  /* 12-01 19:55 망령 「회피 굴릴 때도 본인이 수정치 넣을 수 있지?」: 회피 단추 옆 「내 수정」 칸의 값(own)을 공격 쪽 회피 보정 · 전장 효과에 더한다 */
  async function evade(id, own) {
    const c = charOf(id);
    await judge(id, c.pend.skill, {
      kind: 'etc',
      mod: (+c.pend.mod || 0) + (+fieldFx().evade || 0) + (+own || 0),
      label: `회피 (${c.pend.from} 「${c.pend.n}」)`,
      then: r => evaded(c, r)
    });
  }
  async function evaded(c, r) {
    await A().set(path(c.id, 'pend'), null);
    if (r.ok) return;
    A().sysLog(`${c.name} — 회피 실패. 「${c.pend.n}」의 효과를 받아요`, 'battle');
    await applyDamage(c.id, c.pend.dmg, c.pend.by);
    for (const name of c.pend.hencho || []) if (henOf(name).n) addHencho(c.id, name);
  }
  /* ── 조각 05_rite.js — 의식 인법 ── */
  /* 12-14 망령 「이것들 다 해」(전체 검토 — 의식 인법): 세션 노트 닌자 시트의 의식 인법 줄(rite: 이름 · 운도 · 염도 · 의식 줄 · 효과)이 웹툴에는 아예 안 나왔다.
     인법 탭 아래에 의식 카드를 띄우고, 의식 줄(「《특기》 연출」 — 시트에서 앞에 ✓ 를 붙였으면 끝난 줄)마다 그 특기로 판정한다.
     성공한 줄은 방의 닌자 칸 rite = {의식 이름: {줄 번호: true}} 에 적어 ✓ 로 보인다(시트는 안 고친다) */
  const RITE_STEP = /^\s*(✓)?\s*《([^》]+)》\s*(.*)$/;
  function riteSteps(rite) {
    return String(rite.steps || '')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const m = line.match(RITE_STEP);
        return m ? { done: !!m[1], skill: m[2], text: m[3] } : { done: false, skill: '', text: line };
      });
  }
  function riteStepHtml(c, rite, index, step, k) {
    const ok = step.done || ((c.rite || {})[rite.n] || {})[k];
    const skill = step.skill ? `《${esc(step.skill)}》` : '';
    const roll =
      step.skill && !ok && canEdit(c.id)
        ? `<button type="button" class="btn xs" data-ritestep="${index}|${k}">${skill} 판정</button>`
        : `<span class="sgb-meta">${skill}</span>`;
    return `<li class="${ok ? 'done' : ''}"><span>${ok ? '✓ ' : ''}${esc(step.text || '의식')}</span>${roll}</li>`;
  }
  function riteCardHtml(c, rite, index) {
    const steps = riteSteps(rite)
      .map((step, k) => riteStepHtml(c, rite, index, step, k))
      .join('');
    return `<div class="sgb-nin rite"><div class="sgb-ninhead"><b>${esc(rite.n || '이름 없는 의식')}</b><span class="sgb-tag">의식</span><span class="sgb-meta">운도 ${esc(rite.undo || '—')}</span><span class="sgb-meta">염도 ${esc(rite.yeom || 0)}</span></div>${steps ? `<ol class="sgb-ritesteps">${steps}</ol>` : ''}${rite.fx ? `<div class="sgb-ninfx">${esc(rite.fx)}</div>` : ''}</div>`;
  }
  const ritesHtml = (c, sheet) => (sheet.rite || []).map((rite, index) => riteCardHtml(c, rite, index)).join('');
  async function riteStep(id, value) {
    const [index, k] = value.split('|').map(Number);
    const rite = ((sheetOf(id) || {}).rite || [])[index];
    const step = riteSteps(rite)[k];
    await judge(id, step.skill, {
      kind: 'etc',
      calm: phase() !== 'open',
      label: `의식 「${rite.n}」`,
      then: r => r.ok && A().set(path(id, 'rite', rite.n, String(k)), true)
    });
  }
  /* ── 조각 06_ougi.js — 오의: 깨기 · 간파 · 개조 · 효과 ── */
  /* 오의 파훼: 지금 쓰인 오의(battle.sg.ougiNow)가 이미 본 것이면 다른 닌자 패널에 단추가 뜬다 */
  async function breakOugi(id) {
    const now = meta().ougiNow;
    await judge(id, now.skill, {
      kind: 'etc',
      mod: now.breakMod,
      label: `오의 파훼 (${now.from} 『${now.n}』)`,
      then: r => (r.ok ? brokeOugi(id, now) : breakFailed(id, now))
    });
  }
  /* 12-14 전체 검토: 파훼를 기다리는 오의(ougiNow)가 있을 때 다른 오의를 쓰면 앞의 것이 덮여 효과가 사라졌다(되받는 절대방어 등) —
     뒤에 쓴 것은 ougiWait 줄에 세우고, 앞의 것이 끝나면(효과 적용 · 파훼) 차례로 ougiNow 가 된다 */
  function ougiNextOps() {
    const wait = meta().ougiWait || [];
    return [
      [['battle', 'sg', 'ougiNow'], wait[0] || null],
      [['battle', 'sg', 'ougiWait'], wait.slice(1)]
    ];
  }
  /* 12-14 전체 검토: 오의 파훼는 오의 하나에 닌자마다 한 번 — 실패한 닌자는 ougiNow.tried 에 적어 단추를 거둔다(같은 오의가 아직 기다리는 중일 때만) */
  function breakFailed(id, now) {
    const still = meta().ougiNow;
    return still && still.id === now.id && still.n === now.n ? A().set(['battle', 'sg', 'ougiNow', 'tried', id], true) : null;
  }
  /* 12-19 「파훼 판정 기다리기로 막힌 상태」: GM 이 효과 없이 파훼 대기만 지운다(뒤에 줄 선 오의가 있으면 그것이 차례) */
  async function dropOugiWait() {
    const now = meta().ougiNow;
    if (!isGm() || !now) return;
    if (!(await A().askOk(`${now.from} 『${now.n || '오의'}』 — 효과 없이 파훼 대기를 지울까요?`, '지우기', '그만'))) return;
    await A().setMany(ougiNextOps());
    A().sysLog(`↩ ${now.from} 『${now.n || '오의'}』 — 파훼 대기를 지웠어요(효과 없음)`, 'battle');
  }
  async function setOugiUses(key, value) {
    const [id, name] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)];
    if (!canEdit(id)) return;
    const uses = Math.max(0, Math.min(20, Math.round(+value || 0)));
    await A().set(['battle', 'sg', 'used', key], uses || null);
    A().sysLog(`${charOf(id).name} 『${name}』 — 쓴 횟수를 ${uses}번으로 고쳤어요`, 'battle');
  }
  async function brokeOugi(id, now) {
    A().sysLog(`【오의 파훼】 ${charOf(id).name} — 『${now.n}』 무효`, 'battle');
    await A().setMany(ougiNextOps());
  }
  /* 12-01 망령 「오의에 간파 판정 필요한 케이스도 있으니 체크 나름으론 본다고 바로 습득할 순 없게」
     오의 정보는 닌자마다 따로 가진다: battle.sg.know[닌자|오의][아는 닌자] = true. 오의 파훼 단추는 아는 닌자에게만 뜬다.
     12-01 15:15 망령 「공용 설정으로 할게 아니라, 오의마다 간파 판정을 요구하게 하는 것을 개별로 설정」: 시트의 오의 줄에 「간파 판정이 필요해요」(insight)를 켠 오의만 —
     보는 것만으로는 못 얻고, 쓰인 오의(battle.sg.peek)에 간파 판정(지정특기)을 성공해야 얻는다. 방 전체 스위치(battle.sg.insight)는 없앴다 */
  const knows = (key, id) => !!((meta().know || {})[key] || {})[id];
  const knowers = key => chars().filter(t => knows(key, t.id));
  async function insight(id) {
    const peek = meta().peek;
    await judge(id, peek.skill, { kind: 'etc', label: `간파 (${peek.from} 『${peek.n}』)`, then: r => insighted(id, peek, r) });
  }
  async function insighted(id, peek, r) {
    const ops = [[['battle', 'sg', 'peek', 'tried', id], true]];
    if (r.ok) ops.push([['battle', 'sg', 'know', peek.key, id], true]);
    await A().setMany(ops);
    if (r.ok) A().sysLog(`${charOf(id).name} — 『${peek.n}』의 오의 정보를 얻었어요`, 'battle');
  }
  /* 12-01 망령 「오의 숫자는 맞긴 한데. 우리 개조룰 있잖아. 개조 적용도 되게 해줘 자동화면 더 좋지」
     오의 효과 기본값(OUGI_FX)에 시트의 강점 · 결점(개조)을 얹는다. 자동으로 처리하는 개조는 MOD_AUTO 표에 —
       breakMod 오의 파훼 보정 · add 대미지 더하기 · less 대미지 줄이기 · hencho 무작위 상태이상 · maxUse 쓸 수 있는 횟수 · lifeMax 남은 생명력이 이 이하일 때만
       only 이 분류만 대상 · range 사거리(속도 차) 더하기/빼기 · maxTargets 고를 수 있는 상대 수 · healFrom 불사신 회복을 「이 값 − 쓴 횟수」로 · healLess 회복 줄이기 · guard 절대방어 경감 더하기/빼기 · payLife 쓴 횟수만큼 생명력 소비
     표에 없는 개조는 DB 의 효과 글을 채팅에 그대로 띄워 사람이 처리한다 */
  const OUGI_FX = {
    크리티컬히트: { target: true, range: 1, dmg: { kind: '접근전', n: 4 } },
    범위공격: { target: true, many: true, range: 3, dmg: { kind: '사격전', n: 2 } },
    불사신: { heal: true },
    절대방어: { guard: 4 },
    완전성공: { sure: true, note: '완전성공 — 이 닌자의 다음 판정은 굴리지 않고 성공(달성치 10)이에요' },
    판정방해: { note: '판정방해 — 상대가 굴린 주사위 하나를 1로 바꿔요 (방금 굴린 판정 카드의 주사위를 눌러 1 을 골라요)' },
    추가인법: { note: '추가인법 — 정해 둔 인법을 써요' }
  };
  /* 12-01 20:40 망령 「새 시트로 통째로 교체」: 개조 이름을 개정판 번역(시노비 DB 의 오의 개조 목록)대로 — 운명 → 고정하기, 사거리저하 → 사정거리 저하, 나머지는 띄어쓰기 */
  const MOD_AUTO = {
    감추기: { breakMod: -2 },
    자르기: { add: 1 },
    쏘기: { add: 1 },
    '위력 저하': { less: 1 },
    흩트리기: { hencho: true },
    '횟수 제한': { maxUse: 2 },
    '발동 조건': { lifeMax: 3 },
    '요마 한정': { only: '요마' },
    늘이기: { range: 1 },
    '사정거리 저하': { range: -1 },
    '인원 한정': { maxTargets: 2 },
    고정하기: { healFrom: 5 },
    '회복 저하': { healLess: 2 },
    펼치기: { guard: 1 },
    '방어 저하': { guard: -1 },
    '생명 소비': { payLife: true }
  };
  const MODS = { rows: null };
  async function loadMods() {
    if (MODS.rows) return;
    MODS.rows = [];
    try {
      MODS.rows = (await S().makerDocs('sgdb')).filter(d => d.id.startsWith('mod_')).flatMap(d => (d.data && d.data.rows) || []);
    } catch (e) {}
  }
  const modsOf = o =>
    [o.str, o.weak]
      .join(',')
      .split(/[,·/]+/)
      .map(x => x.trim())
      .filter(Boolean);
  const modSum = (o, key) => modsOf(o).reduce((sum, m) => sum + (+(MOD_AUTO[m] || {})[key] || 0), 0);
  const modHas = (o, key) => modsOf(o).find(m => (MOD_AUTO[m] || {})[key] != null);
  const usesOf = key => +(meta().used || {})[key] || 0;
  /* 이 오의를 지금 쓸 수 없는 까닭 (없으면 '') */
  function ougiBlock(c, o, key) {
    const cap = modHas(o, 'maxUse');
    if (cap && usesOf(key) >= MOD_AUTO[cap].maxUse) return `【${cap}】 — 이번 세션에 이미 ${usesOf(key)}번 썼어요`;
    const need = modHas(o, 'lifeMax');
    if (need && lifeLeft(c) > MOD_AUTO[need].lifeMax)
      return `【${need}】 — 남은 생명력이 ${MOD_AUTO[need].lifeMax}점 이하일 때만 써요 (지금 ${lifeLeft(c)})`;
    return '';
  }
  /* 오의로 고를 수 있는 상대: 사거리(기본 + 늘이기 − 사거리저하) 안 · 요마한정이면 요마만. 속도를 모르면(플롯 전) 거르지 않는다 */
  /* 12-01 17:20 망령 「세션노트 / 웹툴 둘 다 오의는 좀 꾸미기 가능하게」 → 17:26 「둘 다」: 시트 오의 줄의 꾸밈(tint 빛깔 · mark 문양 · sub 부제 · cut 컷인 그림)을
     카드와 컷인이 같이 읽는다. 컷인에는 연출 줄(battle.sg.fx.deco)로 실어 보내 시트를 못 읽는 사람 화면에도 같은 모습으로 뜬다 */
  /* 12-01 18:40 망령 「8 해야할 일 다 하렴」(오의마다 효과음 · 빛깔 직접 고르기): 빛깔은 sg_db ougiTint(직접 적은 색이 먼저), 효과음은 sg_db OUGI_SOUNDS 의 이름 → 파일(없으면 기본 컷인 소리) */
  const ougiDeco = o => ({
    tint: (X() && X().ougiTint(o)) || '',
    mark: o.mark || '',
    sub: o.sub || '',
    cut: o.cut || '',
    se: (X() && X().OUGI_SOUNDS[o.se]) || ''
  });
  const decoStyle = deco => (deco.tint ? `style="--oc:${esc(deco.tint)}"` : '');
  const decoLeadHtml = deco => (deco.mark ? `<i class="sgb-omark">${esc(deco.mark)}</i>` : '');
  const decoSubHtml = deco => (deco.sub ? `<small class="sgb-osub">${esc(deco.sub)}</small>` : '');
  const ougiRange = o => ((OUGI_FX[o.fx] || {}).range || 0) + modSum(o, 'range');
  function ougiFoes(c, o, others) {
    const range = ougiRange(o);
    const only = modHas(o, 'only');
    return others.filter(t => (!only || t.kind === MOD_AUTO[only].only) && (c.pos == null || t.pos == null || canReach(c, t, range)));
  }
  /* 쓰는 순간의 효과를 한 번에 셈해 둔다 (굴림 포함) — 깨기를 기다렸다가 적용해도 같은 값 */
  function ougiPlan(o, uses) {
    const base = OUGI_FX[o.fx] || {};
    const plan = { dmg: [], lines: [], breakMod: modSum(o, 'breakMod'), hencho: !!modHas(o, 'hencho') };
    if (base.dmg) plan.dmg = [{ kind: base.dmg.kind, n: Math.max(0, base.dmg.n + modSum(o, 'add') - modSum(o, 'less')) }];
    if (base.heal) {
      const fixed = modHas(o, 'healFrom');
      const roll = d6();
      const amount = Math.max(0, (fixed ? MOD_AUTO[fixed].healFrom : roll) - uses - modSum(o, 'healLess'));
      plan.lines.push(
        `불사신 — ${fixed ? `【${fixed}】 ${MOD_AUTO[fixed].healFrom}` : `1D6(${roll})`} − 쓴 횟수 ${uses}${modSum(o, 'healLess') ? ` − ${modSum(o, 'healLess')}` : ''} = 생명력 ${amount}점 회복`
      );
      plan.heal = amount;
      plan.healDie = fixed ? null : { roll, minus: uses + modSum(o, 'healLess') };
      plan.healLabel = `불사신 『${o.n || '이름 없는 오의'}』`;
    }
    if (base.guard) {
      plan.guard = base.guard + modSum(o, 'guard');
      plan.lines.push(`절대방어 — 생명력 감소를 ${plan.guard}점까지 줄여요`);
    }
    if (base.note) plan.lines.push(base.note);
    if (base.sure) plan.sure = true;
    if (modHas(o, 'payLife')) plan.lines.push(`【생명소비】 — 생명력 ${uses}점을 내야 해요 (칸을 눌러 주세요)`);
    for (const m of modsOf(o)) {
      if (MOD_AUTO[m]) continue;
      const row = (MODS.rows || []).find(x => x.n === m);
      plan.lines.push(`【${m}】 ${row ? row.fx : '(개조 DB 에 없는 이름 — 직접 처리해 주세요)'}`);
    }
    return plan;
  }
  /* 오의 효과를 실제로 적용 — 처음 보는 오의는 바로, 이미 본 오의는 깨기 판정을 기다렸다가 쓴 쪽이 「오의 효과 적용」을 누른다 */
  /* 12-14 전체 검토: 절대방어는 글만 띄우고 사람이 칸을 되돌려야 했다 — 그 닌자에게 걸려 있는 대미지(동시 행동으로 미뤄 둔 것 held · 굴리기 전 접근전 hurt · 고르기 전 사격전 shot)를
     경감 점수만큼 먼저 깎는다. 걸린 것이 없으면(이미 칸을 잃은 뒤) 예전처럼 칸을 눌러 되돌리라고 알린다. 상태이상(집단전)은 생명력 감소가 아니라 안 깎는다 */
  async function applyGuard(id, amount) {
    const c = charOf(id);
    let left = amount;
    const take = points => {
      const cut = Math.min(left, Math.max(0, +points || 0));
      left -= cut;
      return (+points || 0) - cut;
    };
    const ops = [];
    const held = (meta().held || []).map(h =>
      h.id !== id
        ? h
        : Object.assign({}, h, { list: h.list.map(d => (d.kind === '집단전' ? d : Object.assign({}, d, { n: take(d.n) }))).filter(d => d.n > 0) })
    );
    if (left < amount) ops.push([['battle', 'sg', 'held'], held.filter(h => h.list.length)]);
    const before = left;
    const hurt = take(c.hurt);
    if (left < before) ops.push([path(id, 'hurt'), hurt || null]);
    const beforeShot = left;
    const shot = c.shot ? take(c.shot.n) : 0;
    if (left < beforeShot) ops.push([path(id, 'shot'), shot ? Object.assign({}, c.shot, { n: shot }) : null]);
    if (ops.length) await A().setMany(ops);
    const blocked = amount - left;
    A().sysLog(
      blocked
        ? `절대방어 — ${c.name}에게 걸려 있던 대미지 ${blocked}점을 막았어요${left ? ` (남은 경감 ${left}점 — 이미 잃은 칸이 있으면 눌러 되돌려 주세요)` : ''}`
        : `절대방어 — ${c.name}에게 걸려 있는 대미지가 없어요. 이미 잃은 칸을 ${amount}점까지 눌러 되돌려 주세요`,
      'battle'
    );
  }
  async function ougiEffect(now) {
    if ((now.lines || []).length) await A().sysLog(now.lines.join('\n'), 'battle');
    if (now.guard) await applyGuard(now.id, now.guard);
    if (now.heal != null) await openHealMany(now.id, now.healLabel, now.heal, true, now.healDie);
    /* 12-14 전체 검토: 완전성공도 글만 떴다 — 쓴 닌자에 sure 를 적어 두면 그 닌자의 다음 판정(judge)이 굴리지 않고 성공한다 */
    if (now.sure) await A().set(path(now.id, 'sure'), true);
    for (const target of (now.targets || []).filter(charOf)) await ougiHit(now, target);
  }
  async function ougiHit(now, target) {
    /* 18:11 (514 개선점 5): 오의에 딸린 상태이상(상태이상 표 굴림 = 집단전 1점과 같은 처리)도 대미지와 함께 넘겨 동시 행동이면 같이 미뤄지게 */
    const list = (now.dmg || []).concat(now.hencho ? [{ kind: '집단전', n: 1 }] : []);
    if (!list.length) return;
    await A().sysLog(`『${now.n}』 → ${charOf(target).name}`, 'battle');
    await applyDamage(target, list, now.id);
  }
  async function useOugi(id, index, targets) {
    const c = charOf(id);
    const o = (sheetOf(id).ougi || [])[index];
    const key = id + '|' + o.n;
    const stop = ougiBlock(c, o, key);
    if (stop) return A().toast(stop);
    await loadMods();
    const others = chars().filter(t => t.id !== id && fighting(t));
    const known = others.some(t => knows(key, t.id));
    const uses = usesOf(key) + 1;
    const plan = ougiPlan(o, uses);
    plan.breakMod += formSum(c, 'evade');
    const now = Object.assign({ id, from: c.name, n: o.n, skill: o.skill, targets: targets || [] }, plan);
    const canBreak = known && X() && X().POS[o.skill];
    const waiting = meta().ougiNow;
    const byRoll = !!o.insight;
    const mods = modsOf(o);
    A().closeModal();
    await A().sysLog(
      `【오의】 ${c.name}${now.targets.length ? ' → ' + now.targets.map(t => charOf(t).name).join(' · ') : ''} 『${o.n || '이름 없는 오의'}』 — ${o.fx || ''} · 지정특기 《${o.skill || ''}》${mods.length ? ' · 개조 ' + mods.join(' · ') : ''} · ${uses}번째${o.desc ? '\n「' + o.desc + '」' : ''}${canBreak ? `\n이미 본 오의 — 정보를 가진 사람은 《${o.skill}》 판정으로 오의 파훼${plan.breakMod ? ` (보정 ${plan.breakMod})` : ''}. 아무도 안 깨면 쓴 쪽이 「오의 효과 적용」` : ''}${byRoll ? `\n오의 정보는 간파 판정 《${o.skill || ''}》에 성공해야 얻어요` : '\n지켜본 사람은 이 오의의 정보를 얻어요'}`,
      'battle'
    );
    await A().setMany([
      ...(byRoll
        ? [[['battle', 'sg', 'peek'], { key, id, from: c.name, n: o.n, skill: o.skill }]]
        : others.map(t => [['battle', 'sg', 'know', key, t.id], true])),
      [['battle', 'sg', 'used', key], uses],
      [['battle', 'sg', 'fx'], { t: Date.now(), kind: 'ougi', id, to: now.targets, n: o.n, tag: o.fx || '', line: o.desc || '', deco: ougiDeco(o) }],
      ...(canBreak ? [waiting ? [['battle', 'sg', 'ougiWait'], (meta().ougiWait || []).concat(now)] : [['battle', 'sg', 'ougiNow'], now]] : [])
    ]);
    if (canBreak && waiting)
      A().sysLog(`『${o.n || '이름 없는 오의'}』 — 앞의 오의 『${waiting.n || '이름 없는 오의'}』 처리가 끝나면 차례가 와요`, 'battle');
    if (!canBreak) await ougiEffect(now);
    if (now.targets.length) await setActed(id, true);
  }
  /* ── 조각 07_act.js — 정보 넘기기 · 행동 창 ── */
  /* 12-01 19:20 망령 「자기 비밀/거처/오의 는 못 넘겨요. 자기가 가지고 있는 비밀/거처/오의 정보를 넘길 수 있고. 넘기기에 닌구, 프라이즈도 가능하게」:
     넘길 수 있는 것(giveOptions) = 내가 얻은 남의 거처 · 비밀(sg.info) · 내가 아는 남의 오의 정보(battle.sg.know) · 내 소지품(닌구 · 프라이즈 — 한 개씩, 닌자 한 명에게).
     받은 쪽에도 「얻은 정보」가 적힌다. 비밀 · 오의의 내용 글은 이 화면이 그 시트를 읽을 수 있을 때(GM 등)만 같이 가고, 못 읽으면 GM 이 전해 달라고 적는다.
     본인 것(own:)은 GM 화면에만 뜬다 — 정보 판정에 성공한 사람에게 내용을 전해 주는 용도. 값은 「종류:나머지」, 처리는 GIVE 표 */
  const givers = (id, to) => (to ? [to] : chars().map(t => t.id)).filter(t => t !== id && t !== 'gm');
  const ougiText = art =>
    `오의 『${art.n}』 — ${art.fx || ''} · 지정특기 《${art.skill || ''}》${art.str ? ' · 강점 ' + art.str : ''}${art.weak ? ' · 결점 ' + art.weak : ''}${art.desc ? '\n' + art.desc : ''}`;
  async function tellInfo(c, to, label, text) {
    const body = text || '(내용은 GM 이 전해 주세요)';
    if (!to) return A().sysLog(`【정보 공개】 ${c.name} — ${label}\n${body}`, 'battle');
    const toName = to === 'gm' ? 'GM' : (charOf(to) || {}).name || to;
    await S().addLog(A().ST.room, A().ST.secret, 'whisper', c.name, { t: `【${c.name} → ${label}】\n${body}`, to, toName });
    A().sysLog(`${c.name} → ${toName} : ${label}을(를) 넘겼어요`, 'battle');
  }
  const GIVE = {
    async info(c, rest, to) {
      const [targetId, what] = rest.split('|');
      const target = charOf(targetId) || { name: targetId };
      await A().setMany(
        givers(c.id, to)
          .filter(t => t !== targetId)
          .map(t => [path(t, 'info', targetId, what), true])
      );
      const secret = what === '비밀' ? secretOf(sheetOf(targetId)) : '거처를 알려 줬어요';
      return tellInfo(c, to, `${target.name}의 ${what}`, what === '비밀' && secret ? `비밀 — ${secret}` : secret);
    },
    async ougi(c, rest, to) {
      const [ownerId, name] = rest.split('|');
      const owner = charOf(ownerId) || { name: ownerId };
      const art = ((sheetOf(ownerId) || {}).ougi || []).find(o => o.n === name);
      await A().setMany(
        givers(c.id, to)
          .filter(t => t !== ownerId)
          .map(t => [['battle', 'sg', 'know', rest, t], true])
      );
      return tellInfo(c, to, `${owner.name}의 오의 『${name}』 정보`, art ? ougiText(art) : '');
    },
    item(c, name, to) {
      if (!to || to === 'gm') return A().toast('소지품은 닌자 한 명을 골라 넘겨요');
      return handOver(c.id, name, to, 1, '넘기기');
    },
    async own(c, what, to) {
      const sheet = sheetOf(c.id) || {};
      const art = (sheet.ougi || []).find(o => what === '오의|' + o.n);
      if (art) await A().setMany(givers(c.id, to).map(t => [['battle', 'sg', 'know', c.id + '|' + art.n, t], true]));
      const text = art ? ougiText(art) : what === '비밀' ? `비밀 — ${secretOf(sheet) || '(시트에 비밀이 비어 있어요)'}` : '거처를 알려 줬어요';
      return tellInfo(c, to, art ? `${c.name}의 오의 『${art.n}』 정보` : `${c.name}의 ${what}`, text);
    }
  };
  function giveInfo(id, value, to) {
    const cut = value.indexOf(':');
    if (cut < 0) return A().toast('넘길 것을 골라 주세요');
    return GIVE[value.slice(0, cut)](charOf(id), value.slice(cut + 1), to);
  }
  function giveOptions(c, sheet, noItems) {
    const name = id => (charOf(id) || {}).name || id;
    const infos = Object.entries(c.info || {}).flatMap(([targetId, got]) =>
      INFO_KINDS.filter(what => (got || {})[what]).map(what => [`info:${targetId}|${what}`, `${name(targetId)}의 ${what}`])
    );
    const ougis = Object.entries(meta().know || {})
      .filter(([key, who]) => (who || {})[c.id] && !key.startsWith(c.id + '|'))
      .map(([key]) => [`ougi:${key}`, `${name(key.split('|')[0])}의 오의 『${key.split('|').slice(1).join('|')}』 정보`]);
    const items = noItems
      ? []
      : withBasics(c.items)
          .filter(it => +it.c > 0)
          .map(it => [`item:${it.n}`, `소지품 「${it.n}」 1개`]);
    const own = isGm()
      ? INFO_KINDS.map(what => [`own:${what}`, `(GM 전달) 본인의 ${what}`]).concat(
          (sheet.ougi || []).map(o => [`own:오의|${o.n}`, `(GM 전달) 본인의 오의 『${o.n}』`])
        )
      : [];
    return infos.concat(ougis, items, own);
  }
  /* 12-01 망령 「오의 … 각각의 효과도 보여줘야」: 행동 창 오의 줄에 효과 풀이(sg_db OUGI_INFO)와 개조마다의 효과 글 */
  function ougiInfoHtml(o) {
    const info = ((X() && X().OUGI_INFO) || []).find(row => row[0] === o.fx);
    const mods = modsOf(o).map(m => {
      const row = (MODS.rows || []).find(x => x.n === m);
      return `<div>【${esc(m)}】 ${esc(row ? row.fx : '')}</div>`;
    });
    return `<div class="small">${esc(info ? info[1] : '')}</div>${mods.length ? `<div class="small muted">${mods.join('')}</div>` : ''}`;
  }
  /* 12-01 망령 「범위계 인법들은 여러 타겟 지정 … 명중 보정과 회피 보정도 넣을 수 있어야」: 인법 줄의 쓰기 칸 —
     공격 인법은 간격 안 상대를 고르고, 지정특기가 있으면 명중(판정) 보정 · 공격이면 회피 보정 · 스페셜치 칸. 처음 값은 자동화 구문이 읽은 것.
     12-01 망령 「범위계가 아닌 인법은 한 명만」: 자동화 구문에 범위가 없으면 한 명만(동그라미 고르기), 범위N 이면 N명까지 · 범위면 원하는 만큼(체크).
     12-01 15:40 망령 「인법도 대상지정 칸을 저런 식으로 하지 말고 좀 더 압축 … 줄을 넘기지 않고」: 상대는 이름 알약 대신 얼굴 동그라미(그림이 없으면 이름 두 글자 · 이름은 풍선말),
     보정 칸은 「보정」을 눌러야 펼쳐진다(자동화 구문이 읽은 값이 있으면 펼친 채) — 상대 · 보정 · 쓰기가 한 줄 */
  const faceHtml = c =>
    `<span class="sgb-face" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}">${c.image || !c.id ? '' : esc(initialOf(c))}</span>`;
  const targetChipHtml = (t, input) =>
    `<label class="sgb-tgt" title="${esc(t.name)}"><input ${input} value="${esc(t.id)}"><span style="${t.image ? `background-image:url('${cssu(t.image)}')` : ''}">${t.image ? '' : esc(initialOf(t))}</span></label>`;
  function ninpoUseHtml(c, n, index, foes, locked) {
    if (n.type === '장비') return '<small class="muted">장비 — 늘 적용</small>';
    const attack = n.type === '공격';
    if (attack && !foes.length) return '<small class="muted">간격 안에 상대가 없어요</small>';
    const auto = X() ? X().ninpoAuto(n) : {};
    const cap = +auto.many || 1;
    const rolls = X() && (X().POS[n.skill] || variableSkill(n));
    const checked = foes.length === 1 || cap >= foes.length;
    const input = `type="${cap > 1 ? 'checkbox' : 'radio'}" name="sgbNin${index}" data-ninpick="${index}" ${checked ? 'checked' : ''}`;
    const picks = attack ? foes.map(t => targetChipHtml(t, input)).join('') : '';
    const modBox = (key, label, value) =>
      `<label class="sgb-mod">${label} <input type="number" data-ninmod="${index}|${key}" value="${+value || 0}"></label>`;
    const preset = +auto.hitMod || +auto.evadeMod || ninpoSpecial(c, auto) !== 12;
    const rollMods = rolls
      ? `${modBox('hit', attack ? '명중' : '판정', auto.hitMod)}${attack ? modBox('evade', '회피', auto.evadeMod) : ''}${modBox('special', '스페셜치', ninpoSpecial(c, auto))}`
      : '';
    const costMod = costOf(n) ? modBox('cost', '코스트 감소', 0) : '';
    /* 12-14 망령 「추가 대미지 자체는 붙일 수 있는거지?」: 【위광】의 계급 차 +1 처럼 조건이 붙은 추가 대미지는 사람이 판단한다 — 쓰기 전에 보정의 「대미지 +」에 적으면 회피 실패 때 함께 들어간다 */
    const dmgMod = attack ? modBox('dmg', '대미지 +', 0) : '';
    const modRow =
      rollMods || costMod || dmgMod
        ? `<details class="sgb-mods" ${preset ? 'open' : ''}><summary>보정</summary>${rollMods}${dmgMod}${costMod}</details>`
        : '';
    const label = !attack ? '쓰기' : cap > 1 && cap < 99 ? `쓰기 (${cap}명까지)` : '쓰기';
    return `${picks}<span class="sgb-sp"></span>${modRow}<button type="button" class="btn sm pri" data-ninpo="${index}|${cap}" ${locked ? 'disabled' : ''}>${label}</button>`;
  }
  /* 12-01 망령 「감정 수정이나 연출 수정 넣기도 · 좀 편하게 할 수 있도록」: 행동 칸의 「받는 수정」 줄 — 이 닌자에게 감정을 가진 닌자마다 단추(플러스 감정 +1 · 마이너스 감정 −1),
     GM 에게는 「연출 ＋1」. 누르면 다음 판정에 얹힐 값(emoMod · stageMod)에 바로 쌓이고 줄 끝의 합계가 바뀐다 — 이 칸에서 굴리는 판정 · 인법 모두에 들어간다 */
  function bonusRowHtml(c) {
    const givers = chars().filter(t => t.id !== c.id && !t.out && (t.emo || {})[c.id] && (isGm() || mine(t.id)));
    const emoBtns = givers
      .map(t => {
        const sign = emoSign(t.emo[c.id]);
        return `<button type="button" class="btn xs" data-bonusemo="${esc(t.id)}|${sign}">${esc(t.name)} · ${esc(t.emo[c.id])} ${sign > 0 ? '＋1' : '−1'}</button>`;
      })
      .join('');
    const stageBtn = isGm() ? '<button type="button" class="btn xs" data-bonusstage>연출 ＋1</button>' : '';
    if (!emoBtns && !stageBtn) return '';
    const now = (+c.emoMod || 0) + (+c.stageMod || 0);
    return `<div class="sgb-actline"><b class="small">받는 수정</b>${emoBtns}${stageBtn}<span class="sgb-tag ok" data-f="bonus" data-now="${now}">다음 판정 ${now > 0 ? '+' : ''}${now}</span></div>`;
  }
  /* 12-01 망령 「이거 UI는 무조건 개선해야겠다」「플롯 공개 끝난 이후엔 아래쪽에 자기 행동창이 있는게 나을 듯」: 행동 칸을 한 벌(actHtml · bindAct)로 —
     머리(얼굴 · 속도 · 코스트 · 펌블치 · 스페셜치) + 탭 넷(판정 / 인법 / 오의 / 정보 넘기기). 창(openAct)으로도 띄우고, 배틀 화면 왼쪽 내 칸(drawSide)에 붙는다.
     ACT_VIEW = 고른 탭 · 왼쪽 칸에 띄운 닌자 · 마지막으로 그린 내용(같으면 다시 그리지 않아 고르던 값이 안 날아간다) */
  const ACT_VIEW = { tab: '', dockId: '', drawn: '' };
  const ACT_TABS = [
    ['judge', '🎲 판정'],
    ['ninpo', '인법'],
    ['ougi', '오의'],
    ['give', '넘기기']
  ];
  /* 12-01 15:40 망령 「감정 맺기 거처 얻기 비밀 얻기는 그냥 판정으로 묶어서 고를 수 있게」: 판정 종류 = [값, 이름, 상대를 고르는가].
     판정 · 명중은 그냥 굴리고(judge), 감정 맺기는 emoJudge, 거처 · 비밀 얻기는 infoJudge */
  const JUDGE_MODES = [
    ['etc', '판정', false],
    ['hit', '명중', false],
    ['emo', '감정 맺기', true],
    ['거처', '거처 얻기', true],
    ['비밀', '비밀 얻기', true],
    [MUNDANE_MODE, '일반인 공격', true]
  ];
  const statHtml = (label, value) => `<span class="sgb-stat"><small>${label}</small>${value}</span>`;
  /* 12-01 15:40 망령 「위에 줄을 제대로 줄여. 늘어나지 않게 해」: 머리 줄은 한 줄 — 이름은 넘치면 말줄임, 수치 칸은 옆으로 나란히 */
  /* 12-01 16:59 망령 「코스트 펌블 스페셜치 같은 경우는 클릭해서 바꿀 수 있게」: 머리의 세 값은 눌러서 고치는 칸 — 코스트 = 이번 라운드에 쓴 양,
     펌블 = 지금 펌블치(고친 만큼이 fumbleMod 로 남아 속도 · 전장이 바뀌어도 따라간다), 스페셜 = 이 닌자의 스페셜치 */
  function actHeadHtml(c) {
    const cost = `<label class="sgb-stat" title="이번 라운드에 쓴 코스트 — 눌러서 고쳐요"><small>코스트</small><input type="number" data-f="cost" min="0" max="99" value="${+c.cost || 0}">${costLimit(c) != null ? '/' + costLimit(c) : ''}<span title="코스트 상한을 올리는 효과의 합 — 여러 효과는 모두 더해요">＋<input type="number" data-f="costUp" min="0" max="20" value="${+c.costUp || 0}"></span></label>`;
    const fumble = `<label class="sgb-stat" title="펌블치 — 눌러서 고쳐요(인법 · 배경 효과 등)"><small>펌블</small><input type="number" data-f="fumble" min="2" max="12" value="${fumbleOf(c)}"></label>`;
    const special = `<label class="sgb-stat" title="이 닌자의 모든 판정에 쓰는 스페셜치 — 장비 인법 등으로 바뀌면 여기서 고쳐요"><small>스페셜</small><input type="number" data-f="special" min="2" max="12" value="${specialOf(c)}"></label>`;
    const range = `<label class="sgb-stat" title="공격 인법의 간격을 늘리는 효과의 합(비행 우산 등) — 라운드가 넘어가도 남으니 효과가 끝나면 0 으로"><small>간격</small>＋<input type="number" data-f="rangeUp" min="-6" max="6" value="${+c.rangeUp || 0}"></label>`;
    return `<div class="sgb-acthead">${faceHtml(c)}<b>${esc(c.name)}</b><span class="sgb-sp"></span>${statHtml('속도', c.pos == null ? '대기' : c.pos)}${cost}${range}${fumble}${special}</div>`;
  }
  /* 12-01 15:40 망령 「판정 표를 첨부시키고 좀 더 시각적으로 … 특기는 특기표 칸 칠해둔걸 보여줘야 … 판정 값은 어떻게 편하게 보라고?」:
     특기표(여섯 분야 × 열한 줄)를 그대로 그린다 — 가진 특기는 칠하고, 칸마다 그 닌자의 목표값을 적는다(가진 특기 5 · 멀수록 큼 · 마비로 막힌 특기는 빼고 셈).
     칸을 누르면 그 특기로 고른다(숨은 칸 data-f="skill" 에 적는다).
     12-01 15:59 망령 「특기분야 사이의 공백 갭은 있는편이 판정난이도 눈으로 볼 때 좋지 않나?」: 분야 사이(와 양 끝)에 갭 줄을 둔다 — 메운 갭(특기분야의 양옆 · 시트에서 더 메운 것)은 칠한다.
     12-01 16:02 망령 「피해 입음에도 특기표 나오게」: 잃은 분야의 줄은 흐리게 · 줄 긋기(lost). 사격전 분야 고르기 창(openShot)에도 맞은 닌자의 특기표를 같이 보여 준다.
     skillGaps = 갭 여섯 칸(0 = 기술 왼쪽이자 요술 오른쪽, n = n번째 분야의 왼쪽) */
  function skillGaps(sheet) {
    const gaps = X().fieldGaps(sheet.field);
    (sheet.gapsX || []).forEach((filled, i) => {
      if (filled) gaps[i] = true;
    });
    return gaps;
  }
  function skillTableHtml(id, picked) {
    if (!X()) return '<div class="sgb-note">특기표를 읽는 중이에요…</div>';
    const sheet = sheetOf(id) || {};
    const owned = new Set(sheet.skills || []);
    const gaps = skillGaps(sheet);
    const life = (charOf(id) || {}).life || {};
    const lost = column => (life[FIELDS[column]] === false ? 'lost' : '');
    const gap = at => `<i class="gap ${gaps[at % 6] ? 'fill' : ''}"></i>`;
    const cell = (name, column) => {
      const goal = targetOf(id, name);
      return `<button type="button" class="${owned.has(name) && !lost(column) ? 'own' : ''} ${name === picked ? 'on' : ''} ${lost(column)}" data-skill="${esc(name)}" title="${esc(glossOf('특기', name))}"><span>${esc(name)}</span>${goal ? `<b>${goal.value}</b>` : ''}</button>`;
    };
    const line = cells => cells.map((html, i) => gap(i) + html).join('') + gap(6);
    return `<div class="sgb-skills">${line(FIELDS.map((f, i) => `<b class="${lost(i)}" data-field="${f}" title="${esc(glossOf('분야', f))}">${f}</b>`))}${X()
      .SKILLS.map(row => line(row.map(cell)))
      .join('')}</div>`;
  }
  function judgePaneHtml(c, others) {
    const first = ((sheetOf(c.id) || {}).skills || [])[0] || (X() ? X().SKILLS[0][0] : '');
    const modes = JUDGE_MODES.filter(row => row[0] !== MUNDANE_MODE || isMundane(c))
      .map(
        ([value, label], i) =>
          `<label><input type="radio" name="sgbMode_${esc(c.id)}" data-f="mode" value="${value}" ${i ? '' : 'checked'}><span>${label}</span></label>`
      )
      .join('');
    const people = others.map((t, i) => targetChipHtml(t, `type="radio" name="sgbTo_${esc(c.id)}" data-f="to" ${i ? '' : 'checked'}`)).join('');
    return `<div class="sgb-actline"><span class="sgb-seg">${modes}</span><span class="sgb-to" data-f="torow" hidden><b class="small">상대</b>${people || '<small class="muted">없음</small>'}</span></div><input type="hidden" data-f="skill" value="${esc(first)}">${skillTableHtml(c.id, first)}<div class="sgb-actline sgb-rollbar"><b data-f="skillname">《${esc(first)}》</b><span class="sgb-tag ok" data-f="goal"></span><label class="sgb-mod">보정 <input type="number" data-f="mod" value="0"></label><span class="sgb-sp"></span><button type="button" class="btn pri" data-f="roll">🎲 굴리기</button></div>${bonusRowHtml(c)}`;
  }
  const metaHtml = text => `<span class="sgb-meta">${esc(text)}</span>`;
  function ninpoCardHtml(c, n, index, foes, locked) {
    const goal = X() && X().POS[n.skill] ? targetOf(c.id, n.skill) : null;
    const metas = [
      `《${n.skill || '없음'}》`,
      `간격 ${n.range || '없음'}${rangeOf(n, c) != null && rangeOf(n, c) !== +n.range ? ` → ${rangeOf(n, c)}` : ''}`,
      `코스트 ${n.cost || '없음'}`,
      usedThisRound(c, n) ? '이번 라운드 사용함' : ''
    ]
      .filter(Boolean)
      .map(metaHtml)
      .join('');
    return `<div class="sgb-nin ${NINPO_KIND[n.type] || ''} ${locked ? 'locked' : ''}"><div class="sgb-ninhead"><b>${esc(n.n)}</b><span class="sgb-tag">${esc(n.type || '')}</span>${metas}${goal ? `<span class="sgb-meta goal">목표 ${goal.value}</span>` : ''}${locked ? '<span class="sgb-meta">🧿 저주로 봉인</span>' : ''}</div><div class="sgb-ninfx clamp" title="눌러서 펼쳐요">${esc(n.fx || '')}</div><div class="sgb-ninuse">${ninpoUseHtml(c, n, index, foes, locked)}</div></div>`;
  }
  function ougiUseHtml(c, o, index, others) {
    const base = OUGI_FX[o.fx] || {};
    const foes = ougiFoes(c, o, others);
    const cap = modHas(o, 'maxTargets');
    const stop = ougiBlock(c, o, c.id + '|' + o.n);
    if (stop) return `<small class="muted">${esc(stop)}</small>`;
    if (!base.target) return `<span class="sgb-sp"></span><button type="button" class="btn sm pri" data-ougi="${index}|">오의 쓰기</button>`;
    if (!foes.length) return '<small class="muted">사거리 안에 고를 수 있는 상대가 없어요</small>';
    /* 12-14 전체 검토: 범위공격은 사거리 안 모두가 처음부터 골라져 있어 내 종자(와 내 주인)까지 맞았다 — 그 둘은 꺼 둔 채로 시작한다(눌러서 넣을 수는 있다) */
    const mineSide = t => t.master === c.name || (c.master && c.master === t.name);
    const input = t =>
      base.many
        ? `type="checkbox" data-ougipick="${index}" ${mineSide(t) ? '' : 'checked'}`
        : `type="radio" name="sgbOugi${index}" data-ougipick="${index}"`;
    const limit = base.many ? (cap ? MOD_AUTO[cap].maxTargets : 99) : 1;
    return `${foes.map(t => targetChipHtml(t, input(t))).join('')}<span class="sgb-sp"></span><button type="button" class="btn sm pri" data-ougimany="${index}|${limit}">오의 쓰기${base.many && cap ? ` (${limit}명까지)` : ''}</button>`;
  }
  function ougiCardHtml(c, o, index, others) {
    const key = c.id + '|' + o.n;
    const known =
      knowers(key)
        .map(t => t.name)
        .join(' · ') || '없음';
    const metas = [`《${o.skill || ''}》`, ...(o.insight ? ['간파 판정 필요'] : []), ...modsOf(o).map(m => `개조 ${m}`), `아는 닌자 ${known}`]
      .map(metaHtml)
      .join('');
    /* 12-19 시노비 피드백 「불사신 오의 사용이력을 수동조정도 가능하게」: 쓴 횟수는 눌러서 고치는 칸(battle.sg.used) — 잘못 쓴 오의를 되돌릴 때 */
    const uses = `<label class="sgb-meta" title="이 오의를 쓴 횟수 — 잘못 썼으면 고쳐요(불사신 회복 · 횟수 제한이 이 값을 봐요)"><input type="number" data-ougiuses="${esc(key)}" min="0" max="20" value="${usesOf(key)}" style="width:40px">번 씀</label>`;
    return `<div class="sgb-nin ougi" ${decoStyle(ougiDeco(o))}><div class="sgb-ninhead">${decoLeadHtml(ougiDeco(o))}<b>『${esc(o.n)}』</b>${decoSubHtml(ougiDeco(o))}<span class="sgb-tag">${esc(o.fx || '')}</span>${metas}${uses}</div><div class="sgb-ninfx clamp" title="눌러서 펼쳐요">${ougiInfoHtml(o)}</div><div class="sgb-ninuse">${ougiUseHtml(c, o, index, others)}</div></div>`;
  }
  function givePaneHtml(c, sheet, others, noItems) {
    const options = giveOptions(c, sheet, noItems);
    if (!options.length)
      return '<div class="sgb-note">넘길 것이 아직 없어요 — 얻은 거처 · 비밀 · 오의 정보와 소지품을 넘길 수 있어요(내 비밀 · 거처 · 오의는 넘길 수 없어요).</div>';
    return `<div class="sgb-actline"><select data-f="info">${options.map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join('')}</select><span class="small">을(를)</span><select data-f="giveto"><option value="">모두에게 공개</option>${others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}에게만</option>`).join('')}<option value="gm">GM 에게만</option></select><span class="sgb-sp"></span><button type="button" class="btn sm pri" data-f="give">넘기기</button></div><div class="sgb-note">한 사람에게만 넘기면 내용은 귓속말로 가고, 「넘겼다」는 사실만 모두에게 보여요. 소지품은 닌자 한 명을 골라 넘겨요.</div>`;
  }
  /* 「행동 끝」 단추 — 머리 줄이 넘치지 않게 탭 줄 오른쪽 끝에 둔다(18:11 넓은 화면에서 머리 줄이 밀리는 것을 보고 옮김) */
  const actedHtml = c =>
    phase() === 'open' && c.pos != null
      ? `<span class="sgb-sp"></span><button type="button" class="btn xs sgb-actedbtn ${c.acted ? 'pri' : ''}" data-acted="${esc(c.id)}" title="이번 라운드 행동을 끝냈는지 — 같은 속도가 모두 끝나면 모아 둔 대미지가 들어가요">${c.acted ? '행동 끝 ✓' : '행동 끝'}</button>`
      : '';
  function actHtml(id) {
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const curse = lockedOf(c, 'ninpo_lock');
    const others = chars().filter(t => t.id !== id && !t.out);
    const foesIn = others.filter(fighting);
    const foes = n => {
      const range = rangeOf(n, c);
      return foesIn.filter(t => c.pos == null || t.pos == null || canReach(c, t, range));
    };
    const ninpo = (sheet.ninpo || []).map((n, i) => ninpoCardHtml(c, n, i, foes(n), curse.includes(n.n))).join('') + ritesHtml(c, sheet);
    const ougi = (sheet.ougi || []).map((o, i) => ougiCardHtml(c, o, i, others)).join('');
    const panes = {
      judge: judgePaneHtml(c, others),
      ninpo: ninpo || '<div class="sgb-note">읽을 수 있는 인법이 없어요 — 시트에서 비공개로 둔 인법은 본인과 GM 화면에만 나와요.</div>',
      ougi: ougi || '<div class="sgb-note">읽을 수 있는 오의가 없어요.</div>',
      give: givePaneHtml(c, sheet, others)
    };
    const count = { ninpo: (sheet.ninpo || []).length, ougi: (sheet.ougi || []).length };
    const tabs = ACT_TABS.map(
      ([key, label]) => `<button type="button" data-acttab="${key}">${label}${count[key] ? ` <small>${count[key]}</small>` : ''}</button>`
    ).join('');
    return `${actHeadHtml(c)}<div class="sgb-tabs">${tabs}${actedHtml(c)}</div>${ACT_TABS.map(([key]) => `<div class="sgb-pane" data-actpane="${key}">${panes[key]}</div>`).join('')}`;
  }
  /* 고른 탭만 보이게 — 고른 적이 없으면 전투 중에는 인법, 아니면 판정. only 를 주면 그 탭으로(창을 그 탭으로 열 때 — 고른 탭 기억은 안 바꾼다) */
  function showActTab(root, picked, only) {
    if (picked) ACT_VIEW.tab = picked;
    const tab = only || ACT_VIEW.tab || (phase() === 'open' ? 'ninpo' : 'judge');
    root.querySelectorAll('[data-acttab]').forEach(b => b.classList.toggle('on', b.dataset.acttab === tab));
    root.querySelectorAll('[data-actpane]').forEach(pane => (pane.hidden = pane.dataset.actpane !== tab));
  }
  function addBonus(root, id, button) {
    const step = button.dataset.bonusemo != null ? +button.dataset.bonusemo.split('|')[1] : 1;
    const label = root.querySelector('[data-f="bonus"]');
    const now = +label.dataset.now + step;
    label.dataset.now = now;
    label.textContent = `다음 판정 ${now > 0 ? '+' : ''}${now}`;
    if (button.dataset.bonusemo != null) sendEmoMod(button.dataset.bonusemo.split('|')[0], id);
    else giveStageMod(id, 1);
  }
  function clickNinpo(root, id, button) {
    const [index, cap] = button.dataset.ninpo.split('|');
    const picked = [...root.querySelectorAll(`[data-ninpick="${index}"]:checked`)].map(x => x.value);
    if (!picked.length && root.querySelector(`[data-ninpick="${index}"]`)) return A().toast('상대를 한 명 이상 골라 주세요');
    if (picked.length > +cap) return A().toast(`이 인법은 ${cap}명까지만 고를 수 있어요`);
    const modOf = key => +(root.querySelector(`[data-ninmod="${index}|${key}"]`) || {}).value || 0;
    /* 12-01 17:19 망령 「최후의 일격은 서포트+공격 인법 조합 가능해」: 서포트 인법은 써도 이어지고, 공격 인법을 쓰면 그 뒤 사망 */
    const last = !!charOf(id).lastStrike && ((sheetOf(id) || {}).ninpo || [])[+index].type === '공격';
    useNinpoAct(id, +index, picked, {
      hit: modOf('hit'),
      evade: modOf('evade'),
      special: modOf('special') || null,
      cost: modOf('cost'),
      dmg: modOf('dmg')
    }).then(used => used && last && die(id, '최후의 일격을 날렸어요'));
  }
  function clickOugi(root, id, button) {
    if (button.dataset.ougi != null) return useOugi(id, +button.dataset.ougi.split('|')[0], []);
    const [index, cap] = button.dataset.ougimany.split('|');
    const picked = [...root.querySelectorAll(`[data-ougipick="${index}"]:checked`)].map(x => x.value);
    if (!picked.length) return A().toast('상대를 한 명 이상 골라 주세요');
    if (picked.length > +cap) return A().toast(`【인원한정】 — ${cap}명까지만 고를 수 있어요`);
    useOugi(id, +index, picked);
  }
  /* 판정 칸(judgePaneHtml)에 누르기를 단다 — 행동 칸과 RP 의 판정 창(openJudge)이 같이 쓴다. done = 굴린 뒤 부르는 것(창이면 닫기) */
  function bindJudge(root, id, done) {
    const field = name => root.querySelector(`[data-f="${name}"]`);
    const picked = name => (root.querySelector(`[data-f="${name}"]:checked`) || {}).value;
    const pickSkill = name => {
      field('skill').value = name;
      field('skillname').textContent = `《${name}》`;
      const goal = X() && X().POS[name] ? targetOf(id, name) : null;
      field('goal').textContent = goal ? `목표 ${goal.value}` : '목표 직접 입력';
      root.querySelectorAll('[data-skill]').forEach(b => b.classList.toggle('on', b.dataset.skill === name));
    };
    const showMode = () => {
      field('torow').hidden = !JUDGE_MODES.find(row => row[0] === picked('mode'))[2];
    };
    pickSkill(field('skill').value);
    showMode();
    root.querySelectorAll('[data-f="mode"]').forEach(input => (input.onchange = showMode));
    root.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.skill) return pickSkill(b.dataset.skill);
      if (b.dataset.bonusemo != null || b.dataset.bonusstage != null) return addBonus(root, id, b);
      if (b.dataset.f !== 'roll') return;
      const mode = picked('mode');
      const skill = field('skill').value;
      const mod = +field('mod').value || 0;
      const targetId = picked('to');
      if (JUDGE_MODES.find(row => row[0] === mode)[2] && !targetId) return A().toast('상대를 골라 주세요');
      done();
      if (mode === 'emo') return emoJudge(id, targetId, skill, mod);
      if (mode === MUNDANE_MODE) return mundaneAttack(id, targetId, skill, mod);
      if (mode === 'etc' || mode === 'hit') return judge(id, skill, { kind: mode, mod });
      return infoJudge(id, targetId, mode, skill, mod);
    });
  }
  /* 행동 칸에 누르기를 단다. done = 굴린 뒤 · 정보를 넘긴 뒤 부르는 것(창이면 닫기, 왼쪽 칸이면 아무것도 안 함) */
  function bindAct(root, id, done, onlyTab) {
    const field = name => root.querySelector(`[data-f="${name}"]`);
    showActTab(root, '', onlyTab);
    bindJudge(root.querySelector('[data-actpane="judge"]'), id, done);
    field('cost').onchange = e => {
      const value = Math.max(0, +e.target.value || 0);
      A().set(path(id, 'cost'), value || null);
      A().sysLog(`${charOf(id).name} — 이번 라운드 코스트 ${value}`, 'battle');
    };
    field('costUp').onchange = e => {
      const value = Math.max(0, +e.target.value || 0);
      A().set(path(id, 'costUp'), value || null);
      A().sysLog(`${charOf(id).name} — 코스트 상한 +${value}`, 'battle');
    };
    field('rangeUp').onchange = e => {
      const value = Math.max(-6, Math.min(6, +e.target.value || 0));
      A().set(path(id, 'rangeUp'), value || null);
      A().sysLog(`${charOf(id).name} — 공격 인법 간격 ${value >= 0 ? '+' : ''}${value}`, 'battle');
    };
    field('fumble').onchange = e => {
      const c = charOf(id);
      const value = Math.min(12, Math.max(2, +e.target.value || 2));
      A().set(path(id, 'fumbleMod'), value - (fumbleOf(c) - (+c.fumbleMod || 0)) || null);
      A().sysLog(`${c.name} — 펌블치 ${value}`, 'battle');
    };
    field('special').onchange = e => {
      const value = Math.min(12, Math.max(2, +e.target.value || 12));
      A().set(path(id, 'special'), value === 12 ? null : value);
      A().sysLog(`${charOf(id).name} — 스페셜치 ${value}`, 'battle');
    };
    root.addEventListener('change', e => {
      const key = e.target.dataset.ougiuses;
      if (key) setOugiUses(key, e.target.value);
    });
    root.addEventListener('click', e => {
      const fx = e.target.closest('.sgb-ninfx.clamp');
      if (fx) return fx.classList.toggle('open');
      const b = e.target.closest('button');
      if (!b) return;
      const D = b.dataset;
      if (D.acttab) return showActTab(root, D.acttab);
      if (D.f === 'give') {
        giveInfo(id, field('info').value, field('giveto').value);
        return done();
      }
      if (D.ritestep) {
        riteStep(id, D.ritestep);
        return done();
      }
      if (D.ninpo != null) return clickNinpo(root, id, b);
      if (D.ougi != null || D.ougimany != null) return clickOugi(root, id, b);
    });
  }
  /* tab 을 주면 그 탭으로 연다(RP 카드의 「인법」) */
  function openAct(id, tab) {
    const modal = A().openModal(
      `<div class="sgb-actwin">${actHtml(id)}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-x>닫기</button></div>`
    );
    modal.querySelector('[data-x]').onclick = () => A().closeModal();
    bindAct(modal.querySelector('.sgb-actwin'), id, () => A().closeModal(), tab);
  }
  /* RP 카드의 「판정」: 판정 칸만 있는 창 — 종류(판정 · 명중 · 감정 맺기 · 거처 얻기 · 비밀 얻기) · 상대 · 특기표 · 보정 */
  function openJudge(id) {
    const c = charOf(id);
    const others = chars().filter(t => t.id !== id && !t.out);
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 판정</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane sgb-judgewin">${judgePaneHtml(c, others)}</div>`
    );
    bindJudge(modal.querySelector('.sgb-judgewin'), id, () => A().closeModal());
  }
  /* 12-01 15:16 망령 「참전 인원의 상태를 플롯 아래쪽에 가로 1렬로 세우고 본인의 행동 요소나 상태 등을 지금의 인원 상태 위치에」:
     왼쪽 칸 = 내가 다루는 닌자 한 명의 상태 패널 + 행동 칸(늘 떠 있다 — 15:05 의 「아래 행동 칸」을 여기로 옮김). PL 은 자기 닌자, GM 은 아래 참전 줄에서 누른 닌자.
     그린 내용이 같으면 다시 그리지 않는다(고르던 값이 안 날아가게) */
  function sideChar(list) {
    const able = list.filter(c => canEdit(c.id));
    return able.find(c => c.id === ACT_VIEW.dockId) || able.find(c => mine(c.id)) || able.find(c => !seated(c.id)) || able[0] || null;
  }
  function drawSide(now) {
    const side = ROOT.querySelector('.sgb-side');
    const empty = `<div class="sgb-note">${isGm() ? '「닌자 불러오기」로 세션 노트의 닌자 시트를 받아요.' : '내 닌자가 없어요 — 「자리」에서 내 닌자에 앉으면 여기에 상태와 행동 칸이 나와요.'}</div>`;
    const bar = now
      ? `<div class="sgb-sidebar"><b>${isGm() ? '아래 참전 줄에서 닌자를 눌러 바꿔요' : '내 닌자'}</b><span class="sgb-sp"></span><button type="button" class="btn xs" data-sum="${esc(now.id)}">📜 한 장 요약</button></div>`
      : '';
    const html = now ? `${bar}${panelHtml(now)}<div class="sgb-actwin">${actHtml(now.id)}</div>` : empty;
    if (html === ACT_VIEW.drawn && side.firstChild) return;
    ACT_VIEW.drawn = html;
    side.innerHTML = html;
    if (now) bindAct(side.querySelector('.sgb-actwin'), now.id, () => {});
  }
  /* ── 조각 08_fall.js — 생명력 0: 행동불능 · 유언 · 최후의 일격 ── */
  /* 12-01 17:13 망령 「(유언 · 최후의 일격 · 사망 처리) 자동화 추가 해두자구」: 생명력(추가 생명력까지)이 0 이 되면 그 닌자를 다루는 사람 화면에 창이 뜬다 —
     행동불능(전투 탈락) / 사망 · 유언(정보 넘기기 · 소지품 넘기기 · 말 남기기 가운데 하나) / 사망 · 최후의 일격(코스트 없이 서포트 인법 + 공격 인법 한 번 — 공격 인법을 쓰면 사망. 17:19 망령 「서포트+공격 인법 조합 가능」).
     사망은 sg.dead(탈락도 같이 켠다 — 전투가 끝나도 돌아오지 않는다). 룰 글은 감우 기억값 — 망령 확인 필요 */
  const FALL_CHOICES = [
    ['out', '🩹', '행동불능', '이 전투에서 탈락해요. 죽지는 않아요.'],
    ['will', '📜', '사망 · 유언', '죽으면서 하나를 남겨요 — 정보 넘기기 · 소지품 넘기기 · 남기는 말.'],
    ['strike', '⚔', '사망 · 최후의 일격', '코스트 없이 서포트 인법을 곁들여 공격 인법을 한 번 쓰고 죽어요.']
  ];
  async function die(id, how) {
    const c = charOf(id);
    await A().setMany([[path(id, 'dead'), true], [path(id, 'out'), true], [path(id, 'lastStrike'), null], ...followerOutOps(id)]);
    A().sysLog(`【사망】 ${c.name} — ${how}`, 'battle');
  }
  function openFall(id) {
    const c = charOf(id);
    const cards = FALL_CHOICES.map(
      ([key, icon, name, note]) =>
        `<button type="button" class="sgb-card field" data-fallpick="${key}"><i class="sgb-cardart none">${icon}</i><b>${name}</b><span>${note}</span></button>`
    ).join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 생명력 0</h2><span class="sp"></span><button class="btn ghost" data-x>나중에</button></div><div class="sgb-note">어떻게 할지 골라 주세요. 닫아도 내 칸의 단추로 다시 열 수 있어요.</div><div class="sgb-cards">${cards}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button[data-fallpick]');
      if (!b) return;
      A().closeModal();
      if (b.dataset.fallpick === 'will') return openWill(id);
      if (b.dataset.fallpick === 'strike') return startLastStrike(id);
      A().setMany([[path(id, 'out'), true], [path(id, 'fell'), true], ...followerOutOps(id)]);
      A().sysLog(`${c.name} — 생명력 0: 행동불능(전투 탈락)`, 'battle');
    });
  }
  async function startLastStrike(id) {
    await A().set(path(id, 'lastStrike'), true);
    A().sysLog(`【최후의 일격】 ${charOf(id).name} — 코스트 없이 서포트 인법을 곁들일 수 있고, 공격 인법을 쓰면 끝나요`, 'battle');
    await loadMods();
    openAct(id, 'ninpo');
  }
  /* 유언: 셋 가운데 하나를 하면 사망 처리까지 한 번에 */
  function openWill(id) {
    const c = charOf(id);
    const others = chars().filter(t => t.id !== id && !t.dead);
    const toOptions = others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
    const items = withBasics(c.items).filter(it => +it.c > 0);
    const itemLine = items.length
      ? `<div class="sgb-actline"><b class="small">소지품 넘기기</b><select data-f="willitem">${items.map(it => `<option value="${esc(it.n)}">${esc(it.n)} ${+it.c}개</option>`).join('')}</select><span class="small">을(를)</span><select data-f="willto">${toOptions}</select><button type="button" class="btn pri" data-will="item">넘기고 사망</button></div>`
      : '';
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 유언</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-note">하나만 남길 수 있어요. 누르면 바로 사망 처리돼요.</div><div class="sgb-actline"><b class="small">정보 넘기기</b></div>${givePaneHtml(c, sheetOf(id) || {}, others, true).replace('data-f="give"', 'data-will="info"')}${itemLine}<div class="sgb-actline"><b class="small">남기는 말</b><input type="text" data-f="willtext" placeholder="마지막으로 남기는 말" style="flex:1;min-width:160px"><button type="button" class="btn pri" data-will="text">남기고 사망</button></div></div>`
    );
    const field = name => modal.querySelector(`[data-f="${name}"]`);
    modal.addEventListener('click', async e => {
      const b = e.target.closest('button[data-will]');
      if (!b) return;
      const kind = b.dataset.will;
      if (kind === 'text' && !field('willtext').value.trim()) return A().toast('남길 말을 적어 주세요');
      const picked = {
        info: (field('info') || {}).value || '',
        giveto: (field('giveto') || {}).value || '',
        item: (field('willitem') || {}).value,
        to: (field('willto') || {}).value,
        text: field('willtext').value.trim()
      };
      if (kind === 'info' && !picked.info) return A().toast('넘길 정보가 없어요');
      A().closeModal();
      if (kind === 'info') await giveInfo(id, picked.info, picked.giveto);
      if (kind === 'item') await handOver(id, picked.item, picked.to);
      if (kind === 'text') await A().sysLog(`【유언】 ${c.name}: 「${picked.text}」`, 'battle');
      die(id, '유언을 남겼어요');
    });
  }
  /* count 를 주면 그만큼만(평소 넘기기는 1개), 안 주면 가진 것 전부(유언). tag 는 기록 머리말 */
  async function handOver(id, itemName, toId, count, tag) {
    const c = charOf(id);
    const to = charOf(toId);
    const giverItems = withBasics(c.items);
    const have = +(giverItems.find(it => it.n === itemName) || {}).c || 0;
    const moved = Math.min(have, count || have);
    if (!to || !moved) return;
    const theirs = withBasics(to.items);
    const merged = theirs.some(it => it.n === itemName)
      ? theirs.map(it => (it.n === itemName ? { n: it.n, c: (+it.c || 0) + moved } : it))
      : theirs.concat({ n: itemName, c: moved });
    await A().setMany([
      [
        path(id, 'items'),
        giverItems.map(it => (it.n === itemName ? { n: it.n, c: have - moved } : it)).filter(it => it.c > 0 || BASIC_TOOLS.includes(it.n))
      ],
      [path(toId, 'items'), merged]
    ]);
    A().sysLog(`【${tag || '유언'}】 ${c.name} → ${to.name}: 「${itemName}」 ${moved}개를 넘겼어요`, 'battle');
  }
  /* ── 조각 08_hand.js — 손으로 고치기: 라운드 · 정보 · 봉인 · 아는 오의 · 미뤄 둔 대미지 ── */
  /* 12-21 망령 「웹툴쪽 조작 자유도도 개선해둬」: 판정이나 처리로만 바뀌던 값을 손으로도 맞춘다. 패널에 칸을 더 늘리지 않고 「✎ 손보기」 창 하나에 모은다.
     고칠 수 있는 사람은 전과 같다(본인 · GM). 장면 가짐 · 오의를 아는 닌자 · 라운드 · 미뤄 둔 대미지는 GM 만 */
  const handChip = (on, attr, text, title) =>
    `<button type="button" class="sgb-pick ${on ? 'on' : ''}" aria-pressed="${!!on}" ${attr}${title ? ` title="${esc(title)}"` : ''}>${esc(text)}</button>`;
  const handLine = (name, body) => `<div class="sgb-actline"><b class="small sgb-handname">${esc(name)}</b>${body}</div>`;
  const handStep = (key, now, less, more) =>
    `<button type="button" class="btn xs" data-hstep="${key}|-1" aria-label="${less}">−</button><b class="sgb-handnum">${now}</b><button type="button" class="btn xs" data-hstep="${key}|1" aria-label="${more}">＋</button>`;
  /* 상태이상 가운데 무언가를 막는 것(LOCK_POOL)이 몇 개 걸렸는지 — 봉인을 덜 정했으면 고르게 한다 */
  const lockKinds = c => (c.hencho || []).filter(h => LOCK_POOL[henOf(h).auto]);
  function handLocksHtml(c) {
    const chips = (c.locks || [])
      .map(
        (l, i) =>
          `<span class="sgb-emo">${esc(l.h)} → ${esc(l.what)}<button type="button" data-hlock="${i}" title="다른 것으로 바꾸기">바꾸기</button><button type="button" data-hunlock="${i}" aria-label="봉인 풀기">×</button></span>`
      )
      .join('');
    const add = lockKinds(c).length > (c.locks || []).length ? '<button type="button" class="btn xs" data-hlock="new">봉인할 것 고르기</button>' : '';
    return chips || add ? handLine('봉인', chips + add) : '';
  }
  function handInfoHtml(c, others) {
    return others
      .map(t => {
        const got = (c.info || {})[t.id] || {};
        const chips = INFO_KINDS.map(what => handChip(got[what], `data-hinfo="${esc(t.id)}|${what}"`, what)).join('');
        return `<span class="sgb-handpair">${esc(t.name)} ${chips}</span>`;
      })
      .join('');
  }
  function handOugiHtml(c, others) {
    if (!isGm()) return '';
    return ((sheetOf(c.id) || {}).ougi || [])
      .map(o => {
        const key = c.id + '|' + o.n;
        return handLine(`『${o.n}』을 아는`, others.map(t => handChip(knows(key, t.id), `data-hknow="${esc(o.n)}|${esc(t.id)}"`, t.name)).join(''));
      })
      .join('');
  }
  /* 속도 칸: PL 은 플롯이 공개된 뒤에만(패널의 목록과 같다) */
  function handSpeedHtml(c) {
    if (!isGm() && phase() !== 'open') return '';
    const chips = [null, 0, 1, 2, 3, 4, 5, 6, 7].map(n =>
      handChip(c.pos === n || (n === null && c.pos == null), `data-hpos="${n === null ? '' : n}"`, n === null ? '대기' : String(n))
    );
    return handLine('속도', chips.join(''));
  }
  function handHtml(c) {
    const others = chars().filter(t => t.id !== c.id);
    const used = (c.usedNin || []).map(
      (n, i) => `<span class="sgb-emo">${esc(n)}<button type="button" data-hunuse="${i}" aria-label="${esc(n)} 다시 쓸 수 있게">×</button></span>`
    );
    const marks =
      handChip(c.acted, 'data-hacted', '행동 끝') +
      (isGm() ? handChip(sceneDone(c.id), 'data-hscene', '이번 사이클 장면 가짐', '장면 끝을 누르면 저절로 켜져요') : '');
    return (
      handSpeedHtml(c) +
      handLine('추가 생명력', handStep('ex', +c.ex || 0, '추가 생명력 줄이기', '추가 생명력 늘리기')) +
      handLine('쓴 코스트', handStep('cost', +c.cost || 0, '쓴 코스트 줄이기', '쓴 코스트 늘리기')) +
      handLine('표시', marks) +
      (used.length ? handLine('이번 라운드에 쓴 인법', used.join('')) : '') +
      handLocksHtml(c) +
      (others.length ? handLine('얻은 정보', handInfoHtml(c, others)) : '') +
      handOugiHtml(c, others)
    );
  }
  function openHand(id) {
    const c = charOf(id);
    if (!c || !canEdit(id)) return;
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 손보기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">판정이나 처리 없이 값만 바꿔요. 잘못 눌렀으면 위 띠의 ↶ 로 되돌려요. 얻은 정보는 표시만 켜져요 — 내용은 「인법」 창의 「넘기기」로 전해요.</div><div class="sgb-hand"></div>`
    );
    const box = modal.querySelector('.sgb-hand');
    const paint = () => charOf(id) && (box.innerHTML = handHtml(charOf(id)));
    paint();
    box.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.hlock) return openLock(id, b.dataset.hlock);
      await handSet(charOf(id), b.dataset);
      paint();
    });
  }
  async function handSet(c, D) {
    if (D.hpos != null) return movePlot(c.id, D.hpos === '' ? null : +D.hpos);
    if (D.hstep) return handStepSet(c, ...D.hstep.split('|'));
    if (D.hacted != null) return setActed(c.id, !c.acted);
    if (D.hscene != null) return toggleSceneDone(c);
    if (D.hinfo) {
      const [otherId, what] = D.hinfo.split('|');
      return ((c.info || {})[otherId] || {})[what] ? dropInfo(c.id, otherId, what) : addInfo(c.id, otherId, what);
    }
    if (D.hknow) {
      const cut = D.hknow.lastIndexOf('|');
      return toggleKnow(c, D.hknow.slice(0, cut), D.hknow.slice(cut + 1));
    }
    const drop = (key, index) =>
      A().set(
        path(c.id, key),
        (c[key] || []).filter((unused, i) => i !== +index)
      );
    if (D.hunuse) {
      const name = c.usedNin[+D.hunuse];
      await drop('usedNin', D.hunuse);
      return A().sysLog(`${c.name} — 「${name}」을(를) 이번 라운드에 다시 쓸 수 있게 했어요`, 'battle');
    }
    if (D.hunlock) {
      const lock = c.locks[+D.hunlock];
      await drop('locks', D.hunlock);
      return A().sysLog(`${c.name} — 「${lock.h}」의 ${lock.what} 봉인을 풀었어요`, 'battle');
    }
  }
  async function toggleSceneDone(c) {
    const had = sceneDone(c.id);
    await A().set(['battle', 'sg', 'sceneDone', c.id], had ? null : cycleNow());
    A().sysLog(`${c.name} — 이번 사이클에 장면을 ${had ? '아직 안 가진' : '가진'} 것으로 했어요`, 'battle');
  }
  async function handStepSet(c, key, step) {
    const next = Math.max(0, (+c[key] || 0) + +step);
    if (next === (+c[key] || 0)) return;
    const ops = [[path(c.id, key), next || null]];
    if (key === 'ex' && (+c.exLost || 0) > next) ops.push([path(c.id, 'exLost'), next]);
    await A().setMany(ops);
    A().sysLog(`${c.name} — ${key === 'ex' ? '추가 생명력' : '이번 라운드에 쓴 코스트'} ${+c[key] || 0} → ${next}`, 'battle');
  }
  /* 얻은 정보 표시를 손으로 켠다(dropInfo 의 짝) — 내용은 전하지 않는다 */
  async function addInfo(id, otherId, what) {
    const c = charOf(id);
    const t = charOf(otherId);
    if (!canEdit(id) || !t || !INFO_FIELD[what]) return;
    await A().set(path(id, 'info', otherId, what), true);
    notePerson(id, t.name, { [INFO_FIELD[what]]: true });
    A().sysLog(`${c.name} — ${t.name}의 ${what} 표시를 켰어요`, 'battle');
  }
  async function toggleKnow(c, ougi, otherId) {
    const key = c.id + '|' + ougi;
    const on = !knows(key, otherId);
    await A().set(['battle', 'sg', 'know', key, otherId], on || null);
    A().sysLog(`${charOf(otherId).name} — ${c.name}의 오의 『${ougi}』 정보를 ${on ? '알게 했어요' : '모르는 것으로 했어요'}`, 'battle');
  }
  /* 봉인할 것 고르기: 시트에 있는 것 가운데서 누르거나 글로 적는다. which = 바꿀 봉인의 번호 · 'new' = 아직 안 정한 상태이상의 것 */
  function openLock(id, which) {
    const c = charOf(id);
    const old = (c.locks || [])[+which];
    const open = lockKinds(c);
    (c.locks || []).forEach(l => open.includes(l.h) && open.splice(open.indexOf(l.h), 1));
    const hen = old ? old.h : open[0];
    if (!hen) return;
    const pool = (LOCK_POOL[henOf(hen).auto] || (() => []))(sheetOf(id) || {});
    const taken = (c.locks || []).map(l => l.what);
    const chips = [...new Set(pool)]
      .map(x => handChip(old && old.what === x, `data-lockset="${esc(x)}" ${taken.includes(x) ? 'disabled' : ''}`, x))
      .join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>「${esc(hen)}」 — 봉인할 것</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">${esc(henOf(hen).fx || '')}</div><div class="sgb-actline">${chips || '<span class="small muted">시트에서 고를 것이 없어요 — 글로 적어 주세요.</span>'}</div><div class="sgb-actline"><input type="text" data-locktext maxlength="40" placeholder="직접 적기" aria-label="봉인할 것 직접 적기" style="flex:1"><button type="button" class="btn sm pri" data-lockgo>정하기</button></div>`
    );
    const choose = async what => {
      if (!what) return;
      const cur = charOf(id);
      const next = old ? (cur.locks || []).map((l, i) => (i === +which ? { h: hen, what } : l)) : (cur.locks || []).concat({ h: hen, what });
      await A().set(path(id, 'locks'), next);
      A().sysLog(`${c.name} — 상태이상 「${hen}」: ${old ? `${old.what} 대신 ` : ''}${what} 봉인`, 'battle');
      openHand(id);
    };
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b && b.dataset.lockset) return choose(b.dataset.lockset);
      if (b && b.dataset.lockgo != null) return choose(modal.querySelector('[data-locktext]').value.trim());
    });
  }
  /* 라운드 번호 · 단계를 처리 없이 맞추기 — 라운드 끝 대미지 · 굴림이 돌지 않는다. 숫자를 바꿔도 토큰 자리는 그대로 */
  const PHASE_PICKS = [
    ['plot', '플롯 정하기'],
    ['open', '공개됨'],
    ['end', '라운드 끝']
  ];
  function openRound() {
    if (!isGm()) return;
    const numbers = Array.from({ length: Math.max(10, round() + 3) }, (unused, i) => i + 1)
      .map(n => `<button type="button" class="sgb-num ${n === round() ? 'on' : ''}" data-roundset="${n}">${n}</button>`)
      .join('');
    const phases = PHASE_PICKS.map(([key, text]) => handChip(phase() === key, `data-phaseset="${key}"`, text)).join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>라운드 맞추기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">라운드 끝 처리(미뤄 둔 대미지 · 전장 · 맹독 등) 없이 표시만 바꿔요. 토큰 자리도 그대로예요.</div>${handLine('라운드', numbers)}${handLine('단계', phases)}`
    );
    modal.addEventListener('click', async e => {
      const { roundset, phaseset } = (e.target.closest('button') || { dataset: {} }).dataset;
      if (!roundset && !phaseset) return;
      A().closeModal();
      if (roundset) await A().set(['battle', 'sg', 'round'], +roundset);
      else await A().set(['battle', 'sg', 'phase'], phaseset);
      A().sysLog(`【라운드 맞춤】 라운드 ${round()} · ${PHASE_PICKS.find(([key]) => key === phase())[1]}`, 'battle');
    });
  }
  /* 미뤄 둔 대미지(battle.sg.held)를 한 건씩 — 점수 고치기 · 빼기 */
  function heldRowHtml(h, i) {
    const by = charOf(h.by);
    const parts = (h.list || [])
      .map(
        (d, k) =>
          `<span class="sgb-handpair">${esc(d.kind)} <input type="number" min="0" max="20" value="${+d.n}" data-heldn="${i}|${k}" aria-label="${esc(d.kind)} 점수" style="width:56px">점</span>`
      )
      .join('');
    return `<div class="sgb-actline"><b class="small">${esc((charOf(h.id) || {}).name || '?')}</b>${by ? `<small class="muted">← ${esc(by.name)}</small>` : ''}${parts}<span class="sgb-sp"></span><button type="button" class="btn xs" data-helddrop="${i}">빼기</button></div>`;
  }
  function openHeld() {
    const held = meta().held || [];
    if (!isGm() || !held.length) return;
    const modal = A().openModal(
      `<div class="mhead"><h2>미뤄 둔 대미지</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">같은 속도의 행동이 다 끝나면 한꺼번에 들어가요. 무효가 된 것은 빼고, 점수가 바뀐 것은 고쳐요.</div>${held.map(heldRowHtml).join('')}<div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn pri" data-heldnow>지금 넣기</button></div>`
    );
    const same = JSON.stringify(held);
    const save = async (next, text) => {
      if (JSON.stringify(meta().held || []) !== same) {
        A().toast('그 사이 목록이 바뀌었어요 — 다시 열어 주세요');
        return A().closeModal();
      }
      await A().set(['battle', 'sg', 'held'], next.length ? next : null);
      A().sysLog(text, 'battle');
      if (next.length) openHeld();
      else A().closeModal();
    };
    const nameOf = h => (charOf(h.id) || {}).name || '?';
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.heldnow != null) {
        A().closeModal();
        return releaseHeld();
      }
      if (b.dataset.helddrop == null) return;
      const at = +b.dataset.helddrop;
      save(
        held.filter((unused, i) => i !== at),
        `↩ ${nameOf(held[at])} — 미뤄 둔 대미지를 뺐어요`
      );
    });
    modal.addEventListener('change', e => {
      if (!e.target.dataset.heldn) return;
      const [at, k] = e.target.dataset.heldn.split('|').map(Number);
      const was = held[at].list[k];
      const n = Math.max(0, Math.min(20, +e.target.value || 0));
      const list = held[at].list.map((d, i) => (i === k ? Object.assign({}, d, { n }) : d)).filter(d => +d.n > 0);
      const next = held.map((h, i) => (i === at ? Object.assign({}, h, { list }) : h)).filter(h => h.list.length);
      save(next, `${nameOf(held[at])} — 미뤄 둔 ${was.kind} 대미지 ${was.n}점 → ${n}점`);
    });
  }
  /* 방금 조작 되돌리기(app 04_undo.js) 뒤: 감정 · 얻은 정보는 세션 노트 시트 인물란에도 적혀 있으므로 되돌아간 값으로 맞춘다
     (안 맞추면 다음에 시트를 읽을 때 지운 감정이 되살아난다 — syncFeels) */
  async function afterUndo(ops) {
    for (const [p] of ops) {
      const other = p[3] === 'sg' && charOf(p[5]);
      if (!other || !charOf(p[2])) continue;
      if (p[4] === 'emo') await noteFeel(p[2], other.name, (charOf(p[2]).emo || {})[p[5]]);
      if (p[4] !== 'info') continue;
      const got = (charOf(p[2]).info || {})[p[5]] || {};
      await notePerson(p[2], other.name, { loc: !!got['거처'], secret: !!got['비밀'] });
    }
  }
  /* ── 조각 08_hencho.js — 상태이상 걸기 · 풀기 · 라운드/사이클 끝 ── */
  /* 상태이상을 걸 때: 특기 · 인법 · 감정 하나를 무작위로 막는 상태이상은 막을 것을 뽑아 locks 에 적는다 */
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
    A().sysLog(`${c.name} — 상태이상 「${name}」${what ? ` → ${what} 봉인` : pool ? ' (막을 것은 시트를 보고 정해 주세요)' : ''}`, 'battle');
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
  /* 12-01 19:34 망령 「맹독 기아는 본인이 감소」: 걸리면 생명력 1점을 본인이 고른다 — 고르기 창(shot)을 본인 몫으로 건다(by = 자기, label = 상태이상 이름) */
  function roundEndRolls() {
    const lines = [];
    const ops = [];
    for (const c of chars().filter(fighting)) {
      const hits = [];
      for (const [auto, odd, label] of [
        ['round_odd', 1, '☠ 맹독'],
        ['round_even', 0, '🍚 기아']
      ]) {
        for (let k = 0; k < henCount(c, auto); k++) {
          const roll = d6();
          const hit = roll % 2 === odd;
          if (hit) hits.push(label.split(' ')[1]);
          lines.push(`${label} — ${c.name} 1D6 = ${roll} → ${hit ? '생명력 1점 감소 (본인이 분야를 골라요)' : '무사'}`);
        }
      }
      if (hits.length)
        ops.push([path(c.id, 'shot'), { n: (+(c.shot || {}).n || 0) + hits.length, by: c.id, from: c.name, label: [...new Set(hits)].join(' · ') }]);
    }
    if (lines.length) A().sysLog(lines.join('\n'), 'battle');
    if (ops.length) A().setMany(ops);
  }
  /* 라운드 끝: 전장 위험지대(와 같은 효과를 넣은 만든 전장) — 1D6 이 지난 라운드 수 이하면 남아 있는 모두가 접근전 대미지 1 */
  async function fieldRoundRoll() {
    if (!fieldOf(meta().field || '평지').roundRoll) return;
    const roll = d6();
    const hit = roll <= round();
    await A().sysLog(`전장 ${meta().field} — 1D6 = ${roll} / 지난 라운드 ${round()} → ${hit ? '모두 접근전 대미지 1' : '무사'}`, 'battle');
    if (hit) for (const c of chars().filter(x => !x.out && x.pos != null)) await meleeDamage(c.id, 1);
  }
  /* 12-19 시노비 피드백 「라운드 종료 타이밍」: 라운드 끝에 처리할 글이 있는 인법 · 상태이상 · 전장을 알림 줄로(맹독 · 기아 · 극지처럼 자동인 것은 뺀다).
     글을 읽어 고르는 꼴은 표 하나 — 새 꼴은 ROUND_END_WORDS 에 줄을 더한다 */
  const ROUND_END_WORDS = [/라운드\s*(?:의\s*)?(?:끝|종료)/, /라운드가\s*(?:끝나|종료)/];
  const atRoundEnd = text => ROUND_END_WORDS.some(re => re.test(text || ''));
  function roundEndNotes() {
    const lines = [];
    for (const c of chars().filter(fighting)) {
      ((sheetOf(c.id) || {}).ninpo || []).filter(n => atRoundEnd(n.fx)).forEach(n => lines.push(`${c.name} 「${n.n}」 — ${n.fx}`));
      [...new Set(c.hencho || [])]
        .map(henOf)
        .filter(h => !/^round_/.test(h.auto || '') && atRoundEnd(h.fx))
        .forEach(h => lines.push(`${c.name} ${h.icon || ''} ${h.n} — ${h.fx}`));
    }
    const field = fieldOf(meta().field || '평지');
    if (atRoundEnd(field.memo)) lines.push(`전장 ${meta().field} — ${field.memo}`);
    if (lines.length) A().sysLog(`【라운드 끝 효과 확인】 손으로 처리해 주세요\n${lines.join('\n')}`, 'battle');
  }
  /* 사이클 끝(GM): 회복 특기가 있는 상태이상마다 회복 판정 — 성공하면 그 상태이상이 풀린다 */
  async function cureRolls(c) {
    for (const name of [...new Set(c.hencho || [])]) {
      const h = henOf(name);
      if (h.when === 'scene' || !h.cure) continue;
      await judge(c.id, h.cure, { kind: 'etc', calm: true, label: `${h.icon || ''} ${name} 회복`, then: r => r.ok && cureHencho(c.id, name) });
    }
  }
  async function cycleEnd() {
    for (const c of chars()) await cureRolls(c);
  }
  function cureHencho(id, name) {
    const cur = charOf(id);
    return A().setMany([
      [path(id, 'hencho'), (cur.hencho || []).filter(x => x !== name)],
      [path(id, 'locks'), (cur.locks || []).filter(l => l.h !== name)]
    ]);
  }
  /* 12-01 15:40 망령 「변조는 왜 목록이 안나오게 하고 저딴 리스트 형식으로 … 변조 버튼을 누르면 효과가 생긴 목록들 중에서 누를 수 있게」:
     「＋ 상태이상」 → 상태이상 카드 창(그림 · 이름 · 효과 글 · 회복 특기). 위에 상태이상 표 · 전국 상태이상 표 굴리기 */
  function openHenPicker(id) {
    const c = charOf(id);
    const tables = [...new Set((meta().hen || []).map(h => h.table).filter(Boolean))];
    const rolls = tables.map(t => `<button type="button" class="btn sm pri" data-henroll="${esc(t)}">🎲 ${esc(t)} 굴리기</button>`).join('');
    const cards = (meta().hen || [])
      .map(
        h =>
          `<button type="button" class="sgb-card hen" data-henadd="${esc(h.n)}"><b><em>${esc(h.icon || '◆')}</em>${esc(h.n)}${h.no ? `<small>${esc(h.table || '')} ${esc(h.no)}</small>` : ''}</b><span>${esc(h.fx || '효과 글이 없어요')}</span>${h.cure ? `<small>회복 《${esc(h.cure)}》</small>` : ''}</button>`
      )
      .join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 상태이상 걸기</h2><span class="sp"></span>${rolls}<button class="btn ghost" data-x>닫기</button></div><div class="sgb-cards">${cards || '<div class="sgb-note">상태이상 자료를 못 읽었어요.</div>'}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      A().closeModal();
      if (b.dataset.henroll) return rollHencho(id, b.dataset.henroll);
      if (b.dataset.henadd) return addHencho(id, b.dataset.henadd);
    });
  }
  /* 소지품 한 개 쓰기 · 얻기 — 줄 번호는 기본 닌구 셋을 앞에 세운 목록(withBasics) 기준. 0개가 된 것은 지우되 기본 닌구 셋은 0개로 남는다 */
  /* 12-01 16:31 망령 「소지품은 누르면 사용처리 되게」 「소지품 세개는 자동화도 해두고」: 이름을 누르면 하나 쓰고 기록에 남긴다.
     기본 닌구 셋은 효과까지(ITEM_AUTO) — 병량환 = 잃은 분야나 상태이상 하나를 골라 회복 / 신통환 = 내가 방금 굴린 판정 / 둔갑부 = 다른 닌자가 방금 굴린 판정을 되돌리고 다시 굴림(04_reroll redoJudge — 방에서 가장 최근 판정 하나만).
     효과 글은 감우 기억값 — 망령 확인 필요 */
  const ITEM_NOTES = {
    병량환: '생명력 1점이나 상태이상 하나를 회복',
    신통환: '자기 판정의 주사위를 다시 굴림',
    둔갑부: '상대 판정의 주사위를 다시 굴리게 함'
  };
  function openHealPick(id) {
    const c = charOf(id);
    const lost = FIELDS.filter(f => (c.life || {})[f] === false).map(
      f => `<button type="button" class="btn" data-healfield="${f}">${f} 회복</button>`
    );
    const hens = (c.hencho || []).map(
      (h, i) => `<button type="button" class="btn" data-healhen="${i}">${henOf(h).icon || ''} ${esc(h)} 풀기</button>`
    );
    if (!lost.length && !hens.length) return A().toast('회복할 생명력도 상태이상도 없어요');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 병량환</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-note">생명력 1점이나 상태이상 하나를 골라 회복해요.</div><div class="sgb-actline">${lost.concat(hens).join('')}</div></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      A().closeModal();
      if (b.dataset.healfield) {
        A().set(path(id, 'life', b.dataset.healfield), null);
        return A().sysLog(`${c.name} — 병량환: ${b.dataset.healfield} 생명력 회복`, 'battle');
      }
      A().sysLog(`${c.name} — 병량환: 상태이상 ${(c.hencho || [])[+b.dataset.healhen]} 풀림`, 'battle');
      removeHencho(id, +b.dataset.healhen);
    });
  }
  /* 12-14 전체 검토: 불사신은 「칸을 눌러 주세요」 글만 띄웠다 — 회복 점수만큼 잃은 분야 · 상태이상을 되돌린다.
     되돌릴 것이 점수 이하면 묻지 않고 모두, 더 많으면 고르는 창(점수만큼까지). 요마화의 부정 칸은 못 되돌린다 */
  async function healPicks(id, label, fields, henNames) {
    const c = charOf(id);
    /* 같은 상태이상이 겹쳐 걸려 있으면 이름마다 하나씩만 푼다(걸어 둔 잠금 locks 도 하나) */
    const dropOne = (list, same) => henNames.reduce((left, name) => left.filter((x, k) => k !== left.findIndex(y => same(y) === name)), list || []);
    const ops = fields.map(f => [path(id, 'life', f), null]);
    if (henNames.length) ops.push([path(id, 'hencho'), dropOne(c.hencho, h => h)], [path(id, 'locks'), dropOne(c.locks, l => l.h)]);
    if (ops.length) await A().setMany(ops);
    const parts = [fields.length ? `${fields.join(' · ')} 생명력 회복` : '', henNames.length ? `상태이상 ${henNames.join(' · ')} 풀림` : ''].filter(
      Boolean
    );
    A().sysLog(`${c.name} — ${label}: ${parts.join(' · ') || '회복할 것이 없어요'}`, 'battle');
  }
  const canHeal = c => FIELDS.some(f => (c.life || {})[f] === false && !(c.taint || []).includes(f)) || (c.hencho || []).length > 0;
  /* 12-19 시노비 피드백 「불사신으로 회복하는 분량 선택창에서 변조는 제한 없이 선택이 가능해야 … 변조 회복 선택 시 체력 회복이 줄어드는」:
     henFree 면 상태이상은 회복 점수를 쓰지 않는다(불사신) — 점수는 생명력 분야에만 센다. 스페셜(생명력 1 또는 상태이상 하나)은 전처럼 함께 센다.
     12-20 「불사신 쓰고 기본회복이 아예 안되면 상태이상이 안 풀리는 듯」 · 「1d6 주사위들도 다시 굴리게 하거나 특정 숫자로 고정」: 회복 0 점이어도 상태이상이 있으면 창을 띄우고,
     die = { roll, minus } 가 있으면 창 머리에서 1D6 을 다시 굴리거나 눈을 고정해 회복 점수를 다시 셈한다 */
  function openHealMany(id, label, points, henFree, die) {
    const c = charOf(id);
    const lost = FIELDS.filter(f => (c.life || {})[f] === false && !(c.taint || []).includes(f));
    const hens = [...new Set(c.hencho || [])];
    const counted = names => (henFree ? 0 : names.length);
    if (points <= 0 && !(henFree && (hens.length || die))) return null;
    if (lost.length + counted(hens) <= points && !(henFree && hens.length) && !die) return healPicks(id, label, lost, hens);
    const checkAll = henFree && lost.length <= points ? 'checked' : '';
    const boxes = lost
      .map(f => `<label class="sgb-many"><input type="checkbox" data-healf="${f}" ${checkAll}> ${f}</label>`)
      .concat(hens.map(h => `<label class="sgb-many"><input type="checkbox" data-healh="${esc(h)}"> ${henOf(h).icon || ''} ${esc(h)} 풀기</label>`));
    const note = henFree
      ? `생명력 ${points}점 — 되돌릴 생명력 분야를 ${points}개까지 골라요. 상태이상은 개수와 상관없이 풀 것을 골라요.`
      : `회복 ${points}점 — 되돌릴 생명력 분야나 풀 상태이상을 ${points}개까지 골라요.`;
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — ${esc(label)}</h2><span class="sp"></span><button class="btn ghost" data-x>나중에</button></div>${die ? healDieHtml(die) : ''}<div class="sgb-note">${note}</div><div class="sgb-actline">${boxes.join('') || '<small class="muted">회복할 것이 없어요</small>'}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn pri" data-healgo>회복하기</button></div>`
    );
    modal.addEventListener('click', e => {
      const face = e.target.closest('[data-healdie]');
      if (face) return rerollHeal(id, label, die, face.dataset.healdie === 'roll' ? d6() : +face.dataset.healdie);
      if (!e.target.closest('[data-healgo]')) return;
      const fields = [...modal.querySelectorAll('[data-healf]:checked')].map(x => x.dataset.healf);
      const names = [...modal.querySelectorAll('[data-healh]:checked')].map(x => x.dataset.healh);
      const used = fields.length + counted(names);
      if (used > points) return A().toast(`${points}개까지 골라 주세요 (지금 ${used}개)`);
      A().closeModal();
      healPicks(id, label, fields, names);
    });
    return null;
  }
  const healDieHtml = die =>
    `<div class="sgb-actline"><b class="small">1D6 = ${die.roll} − ${die.minus} = ${Math.max(0, die.roll - die.minus)}점</b>${[1, 2, 3, 4, 5, 6]
      .map(n => `<button type="button" class="sgb-pb ${n === die.roll ? 'sel' : ''}" data-healdie="${n}" title="눈을 ${n}(으)로 고정">${n}</button>`)
      .join('')}<button type="button" class="btn sm" data-healdie="roll" title="1D6 다시 굴리기">🎲 다시</button></div>`;
  function rerollHeal(id, label, die, roll) {
    A().closeModal();
    const next = { roll, minus: die.minus };
    A().sysLog(`${charOf(id).name} — ${label}: 1D6 을 ${roll}(으)로 바꿔 생명력 ${Math.max(0, roll - die.minus)}점 회복`, 'battle');
    openHealMany(id, label, Math.max(0, roll - die.minus), true, next);
  }
  const ITEM_AUTO = { 병량환: openHealPick, 신통환: id => redoJudge(id, '신통환'), 둔갑부: id => redoJudge(id, `${charOf(id).name}의 둔갑부`) };
  async function spendItem(id, index) {
    const c = charOf(id);
    const list = withBasics(c.items);
    const item = list[+index];
    if (!item || !+item.c) return null;
    const next = list.map((it, k) => (k === +index ? { n: it.n, c: +it.c - 1 } : it)).filter(it => it.c > 0 || BASIC_TOOLS.includes(it.n));
    await A().set(path(id, 'items'), next);
    await A().sysLog(`${c.name} — 「${item.n}」 사용${ITEM_NOTES[item.n] ? ` (${ITEM_NOTES[item.n]})` : ''} · 남은 ${+item.c - 1}개`, 'battle');
    return item;
  }
  async function useItem(id, index) {
    const name = (withBasics(charOf(id).items)[+index] || {}).n;
    const block = REDO_ITEMS.includes(name) ? redoBlock(id, name) : '';
    if (block) return A().toast(block);
    const item = await spendItem(id, index);
    if (item && ITEM_AUTO[item.n]) ITEM_AUTO[item.n](id);
  }
  function changeItem(id, index, step) {
    const c = charOf(id);
    const list = withBasics(c.items);
    const next = list
      .map((it, k) => (k === +index ? { n: it.n, c: Math.max(0, (+it.c || 0) + +step) } : it))
      .filter(it => it.c > 0 || BASIC_TOOLS.includes(it.n));
    A().set(path(id, 'items'), next);
    A().sysLog(`${c.name} — ${list[+index].n} ${+step > 0 ? '+1' : '−1'}`, 'battle');
  }
  /* 12-01 15:47 망령 (브라우저 입력 창 그림) 「소지품은 이래야겠어?」: 「＋ 소지품」 → 창 — 기본 닌구 셋은 눌러서 한 개 얻고, 특수닌구 · 프라이즈는 이름을 적어 얻는다 */
  function openItemAdd(id) {
    const c = charOf(id);
    const basics = BASIC_TOOLS.map((n, i) => `<button type="button" class="btn" data-itemgain="${i}">${esc(n)} ＋1</button>`).join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 소지품 얻기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-actline"><b class="small">닌구</b>${basics}</div><div class="sgb-actline"><b class="small">특수닌구 · 프라이즈</b><input type="text" data-f="itemname" placeholder="이름" style="flex:1;min-width:140px"><button type="button" class="btn pri" data-f="itemgo">얻기</button></div></div>`
    );
    const gainNamed = () => {
      const name = modal.querySelector('[data-f="itemname"]').value.trim();
      if (!name) return A().toast('이름을 적어 주세요');
      A().closeModal();
      A().set(path(id, 'items'), withBasics(c.items).concat({ n: name, c: 1 }));
      A().sysLog(`${c.name} — 「${name}」 획득`, 'battle');
    };
    modal.querySelector('[data-f="itemname"]').onkeydown = e => e.key === 'Enter' && gainNamed();
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.f === 'itemgo') return gainNamed();
      if (b.dataset.itemgain == null) return;
      A().closeModal();
      changeItem(id, b.dataset.itemgain, 1);
    });
  }
  /* ── 조각 08_mods.js — 판정 보정 걸기 · 풀기 (펌블 표 · 감정 · 연출 · 회상) ── */
  /* 12-18 망령 「펌블로 얻는 -1 보정이라던가 감정 -1 보정이라던가 이런 건 상태이상/상태변화처럼 따로 걸고 해제할 수도 있게」:
     판정에 얹히는 보정은 이 표 한 벌로 칩을 그리고(× 로 풀기) 「＋ 보정」 창으로 건다. 값 자체는 원래 자리(slump · emoMod · stageMod · recallMod)에 그대로 두어
     판정(judge)이 읽는 법은 바뀌지 않는다. now = 지금 판정에 얹히는 값, text = 칩 글 */
  const JUDGE_MODS = [
    { key: 'slump', name: '펌블 표', now: c => slumpMod(c), text: v => `이 사이클 ${v}` },
    { key: 'emoMod', name: '감정 수정', now: c => +c.emoMod || 0, text: v => `다음 판정 ${signed(v)}` },
    { key: 'stageMod', name: '연출 수정', now: c => +c.stageMod || 0, text: v => `다음 판정 ${signed(v)}` },
    { key: 'recallMod', name: '회상 장면', now: c => +c.recallMod || 0, text: v => `다음 판정 ${signed(v)}` }
  ];
  const signed = v => (v > 0 ? '+' + v : String(v).replace('-', '−'));
  const judgeModOf = key => JUDGE_MODS.find(m => m.key === key);
  /* 걸려 있는 보정 칩 — 고칠 수 있는 사람(본인 · GM)에게는 × (풀기) */
  function modTagsHtml(c) {
    const E = canEdit(c.id);
    return JUDGE_MODS.filter(m => m.now(c))
      .map(
        m =>
          `<span class="sgb-emo" title="${esc(m.name)} — 판정에 얹혀요${E ? ' (× 로 풀기)' : ''}">${esc(m.name)} · ${m.text(m.now(c))}${E ? `<button type="button" data-moddel="${esc(c.id)}|${m.key}" aria-label="${esc(m.name)} 풀기">×</button>` : ''}</span>`
      )
      .join('');
  }
  async function clearJudgeMod(id, key) {
    const c = charOf(id);
    const m = judgeModOf(key);
    if (!canEdit(id) || !m) return;
    await A().set(path(id, key), null);
    A().sysLog(`${c.name} — ${m.name} 보정을 풀었어요`, 'battle');
  }
  /* 12-19 시노비 피드백 「파랑을 임의로 거는 건 어디서」: 「＋ 보정」 창에 파랑(효과로 거는 것 — 새 라운드에 풀린다)도 둔다 */
  /* 「＋ 보정」 창: [값, 글, GM 만] — slump 는 이 사이클 −1 을 건다(이미 걸려 있으면 못 누름), 나머지는 다음 판정에 ±1 을 쌓는다 */
  const MOD_PICKS = [
    ['slump', `펌블 표 — 이 사이클 판정 ${SLUMP_MOD}`, false],
    ['wave', '🌊 파랑 — 이 라운드 남은 행동 판정 자동 실패', false],
    ['emoMod|1', '감정 수정 ＋1', false],
    ['emoMod|-1', '감정 수정 −1', false],
    ['stageMod|1', '연출 수정 ＋1', true],
    ['stageMod|-1', '연출 수정 −1', true]
  ];
  function openModPicker(id) {
    const c = charOf(id);
    const buttons = MOD_PICKS.filter(([, , gmOnly]) => !gmOnly || isGm())
      .map(
        ([value, label]) =>
          `<button type="button" class="btn sm" data-modadd="${value}" ${(value === 'slump' && slumpMod(c)) || (value === 'wave' && c.wave) ? 'disabled' : ''}>${esc(label)}</button>`
      )
      .join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 판정 보정 걸기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">펌블 표는 이 사이클이 끝나면 저절로 풀려요. 감정 · 연출 수정은 다음 판정 한 번에 얹히고 지워져요. 걸린 보정은 패널의 칩 × 로 풀어요.</div><div class="sgb-actline">${buttons}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-modadd]');
      if (!b) return;
      A().closeModal();
      addJudgeMod(id, b.dataset.modadd);
    });
  }
  async function addJudgeMod(id, value) {
    const c = charOf(id);
    const [key, step] = value.split('|');
    if (key === 'wave') {
      await A().set(path(id, 'wave'), true);
      return A().sysLog(`🌊 ${c.name} — 파랑(손으로 걸었어요): 이 라운드의 남은 행동 판정은 자동 실패`, 'battle');
    }
    if (key === 'slump') {
      await A().set(path(id, 'slump'), cycleNow());
      return A().sysLog(`${c.name} — 펌블 표: 이 사이클 동안 모든 행동 판정에 ${SLUMP_MOD} (손으로 걸었어요)`, 'battle');
    }
    const next = (+c[key] || 0) + +step;
    await A().set(path(id, key), next || null);
    A().sysLog(`${c.name} — ${judgeModOf(key).name}: 다음 판정에 ${signed(next)}`, 'battle');
  }
  /* 얻은 정보(거처 · 비밀) 칩의 × — 웹툴 표시를 지우고 이어 둔 세션 노트의 인물 칸 표시도 함께 끈다 */
  async function dropInfo(id, otherId, what) {
    const c = charOf(id);
    const t = charOf(otherId);
    if (!canEdit(id) || !t || !INFO_FIELD[what]) return;
    await A().set(path(id, 'info', otherId, what), null);
    notePerson(id, t.name, { [INFO_FIELD[what]]: false });
    A().sysLog(`${c.name} — ${t.name}의 ${what} 표시를 지웠어요`, 'battle');
  }
  /* ── 조각 09_drag.js — 토큰 끌어 옮기기 ── */
  /* 12-21 망령 「웹툴쪽 조작 자유도도 개선해둬」: 속도 칸을 고르는 목록 말고 토큰을 바로 끌어서 옮긴다(대기 띠에 놓으면 대기). 손가락으로도 된다.
     PL 은 내 닌자를 플롯 공개 뒤에만(목록과 같다), GM 은 언제나. 추가 플롯 표시 토큰도 끌면 그 플롯치가 바뀐다. 그냥 누르면 전처럼 화자 바꾸기 */
  const canDrag = id => isGm() || (mine(id) && phase() === 'open');
  function dropSpot(x, y) {
    const area = ROOT && ROOT.isConnected && ROOT.querySelector('.sgb-area');
    if (!area) return null;
    const waiting = area.querySelector('.sgb-wait');
    const inside = (box, px, py) => px >= box.left && px <= box.right && py >= box.top && py <= box.bottom;
    if (inside(waiting.getBoundingClientRect(), x, y)) return { mark: waiting, to: { pos: null } };
    const cols = [...area.querySelectorAll('.sgb-col')];
    const at = cols.findIndex(col => inside(col.getBoundingClientRect(), x, y));
    return at < 0 ? null : { mark: cols[at], to: { pos: at } };
  }
  function bindTokenDrag() {
    A().bindDrag({
      from: '.sgb-area>.sgb-tk',
      touch: true,
      pick: el => (canDrag(el.dataset.id) ? { id: el.dataset.id } : null),
      over: dropSpot,
      drop: (what, to) => movePlot(what.id, to.pos)
    });
    A().bindDrag({
      from: '.sgb-area>.sgb-ghost',
      touch: true,
      pick: el => (canDrag(el.dataset.ghost.slice(0, el.dataset.ghost.lastIndexOf('|'))) ? { key: el.dataset.ghost } : null),
      over: (x, y) => {
        const spot = dropSpot(x, y);
        return spot && spot.to.pos != null ? spot : null;
      },
      drop: (what, to) => moveExtraPlot(what.key, to.pos)
    });
  }
  async function moveExtraPlot(key, n) {
    const [id, index] = [key.slice(0, key.lastIndexOf('|')), +key.slice(key.lastIndexOf('|') + 1)];
    const c = charOf(id);
    const list = extraList(c && c.extraPlot);
    if (!list[index] || list[index].n === n) return;
    const was = list[index].n;
    await A().set(
      path(id, 'extraPlot'),
      list.map((x, i) => (i === index ? Object.assign({}, x, { n }) : x))
    );
    A().sysLog(`${c.name} — 추가 플롯 ${was} → ${n}`, 'battle');
  }
  /* ── 조각 09_draw.js — 그리기: 패널 · 플롯 띠 · 토큰 ── */
  /* ----- 그리기 ----- */
  /* 12-01 망령 「변조도 단순 리스트업 해두니까 효과도 잘 모르겠고」: 걸린 상태이상마다 효과 글 · 회복 특기를 패널에 한 줄씩 */
  function henLineHtml(name) {
    const d = henOf(name);
    return `<div><b>${esc((d.icon || '') + ' ' + name)}</b> ${esc(d.fx || '효과 글이 없어요')}${d.cure ? ` <i>회복 《${esc(d.cure)}》</i>` : ''}</div>`;
  }
  /* 12-01 망령 「변조는 커서 올리면 효과 뜨게」: 카드 · 요약의 상태이상 칩 한 벌 — 커서를 올리면(누르면) 효과 글 · 회복 특기가 말풍선으로 뜬다(showHenTip) */
  function henChipHtml(name) {
    const d = henOf(name);
    const tip = `${d.fx || '효과 글이 없어요'}${d.cure ? ` — 회복 《${d.cure}》` : ''}`;
    return `<span class="sgb-meta sgb-hen" tabindex="0" data-hentip="${esc(tip)}">${d.icon || ''} ${esc(name)}</span>`;
  }
  function showHenTip(chip) {
    document.querySelectorAll('.sgb-tip').forEach(tip => tip.remove());
    if (!chip) return;
    const tip = document.createElement('div');
    tip.className = 'sgb-tip';
    tip.textContent = chip.dataset.hentip;
    document.body.appendChild(tip);
    const at = chip.getBoundingClientRect();
    const size = tip.getBoundingClientRect();
    tip.style.left = Math.max(6, Math.min(window.innerWidth - size.width - 6, at.left)) + 'px';
    tip.style.top = (at.top - size.height - 6 < 6 ? at.bottom + 6 : at.top - size.height - 6) + 'px';
  }
  let henTipOn = false;
  function watchHenTip() {
    if (henTipOn) return;
    henTipOn = true;
    const chipOf = e => (e.target.closest ? e.target.closest('.sgb-hen') : null);
    document.addEventListener('mouseover', e => showHenTip(chipOf(e)));
    document.addEventListener('focusin', e => showHenTip(chipOf(e)));
    document.addEventListener('click', e => showHenTip(chipOf(e)));
  }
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
        return `<span class="sgb-hen" title="${esc(d.fx || '')}"><button type="button" data-heninfo="${esc(h)}">${esc(d.icon || '')} ${esc(h)}</button>${E ? `<button type="button" data-hdel="${esc(c.id)}|${i}" aria-label="상태이상 빼기">×</button>` : ''}</span>`;
      })
      .join('');
    const henAdd = E
      ? `<button type="button" class="sgb-item add" data-henpick="${esc(c.id)}" title="상태이상 걸기 — 효과를 보고 골라요">＋ 상태이상</button>`
      : '';
    const modAdd = E
      ? `<button type="button" class="sgb-item add" data-modpick="${esc(c.id)}" title="판정 보정 걸기 — 펌블 표 사이클 −1 · 감정 · 연출 수정">＋ 보정</button>`
      : '';
    const speed =
      E && phase() === 'open' && !c.bench
        ? `<select data-pos="${esc(c.id)}" title="플롯(속도 칸) 옮기기 — 인법 · 오의 효과로 공개 뒤에 옮길 때 (0 · 7 은 효과일 때만)"><option value="">대기</option>${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<option ${c.pos === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`
        : c.pos != null
          ? `<span class="sgb-spd">속도 ${c.pos}</span>`
          : '';
    const extraPos = extraList(c.extraPlot).length
      ? `<span class="sgb-spd" title="인법으로 더 정해 둔 플롯치">추가 ${esc(extraText(c.extraPlot))}</span>`
      : '';
    const items = withBasics(c.items)
      .map(
        (it, i) =>
          `<span class="sgb-item ${+it.c ? '' : 'none'}">${E && +it.c ? `<button type="button" class="sgb-itemuse" data-itemuse="${esc(c.id)}|${i}" title="누르면 하나 써요${ITEM_NOTES[it.n] ? ' — ' + ITEM_NOTES[it.n] : ''}">${esc(it.n)}</button>` : esc(it.n)} <b>${+it.c || 0}</b>${E ? `<button type="button" data-item="${esc(c.id)}|${i}|-1" aria-label="하나 쓰기">−</button><button type="button" data-item="${esc(c.id)}|${i}|1" aria-label="하나 더">＋</button>` : ''}</span>`
      )
      .join('');
    const itemAdd = E
      ? `<button type="button" class="sgb-item add" data-itemadd="${esc(c.id)}" title="닌자도구 · 프라이즈 얻기">＋ 소지품</button>`
      : '';
    const state = c.out
      ? `<span class="sgb-tag out">${c.dead ? '사망' : '탈락'}</span>`
      : c.bench
        ? '<span class="sgb-tag">전투 밖</span>'
        : phase() === 'plot' && ready(c.id)
          ? '<span class="sgb-tag ok">플롯 냄</span>'
          : sceneDone(c.id)
            ? '<span class="sgb-tag">장면 가짐</span>'
            : '';
    const henLines = (c.hencho || []).length ? `<div class="sgb-henfx">${[...new Set(c.hencho)].map(henLineHtml).join('')}</div>` : '';
    const fallBtn =
      (fallen(c) || c.lastStrike) && E
        ? `<button type="button" class="btn xs sgb-evade" data-fall="${esc(c.id)}">생명력 0 — ${c.lastStrike ? '최후의 일격 쓰기' : '행동불능 · 유언 · 최후의 일격'}</button>`
        : '';
    const cancelBtn = kind =>
      `<button type="button" class="btn xs ghost" data-hurtcancel="${esc(c.id)}|${kind}" title="걸린 대미지 취소 — 대신 받기 · 무효 효과 등">취소</button>`;
    const hurtBtn =
      +c.hurt && !c.out && E
        ? `<button type="button" class="btn xs sgb-evade" data-hurt="${esc(c.id)}">접근전 ${+c.hurt}점 — 굴리기</button>${cancelBtn('hurt')}`
        : '';
    const shot =
      c.shot && !c.out && (isGm() || mine(c.shot.by) || E)
        ? `${isGm() || mine(c.shot.by) ? `<button type="button" class="btn xs sgb-evade" data-shot="${esc(c.id)}">${shotKind(c)} ${+c.shot.n}점 — 분야 고르기</button>` : `<span class="sgb-tag">${shotKind(c)} ${+c.shot.n}점 대기</span>`}${cancelBtn('shot')}`
        : '';
    const selfHurt =
      E && !c.out
        ? `<button type="button" class="sgb-item add" data-selfhurt="${esc(c.id)}" title="스스로 대미지 받기 — 접근전 · 사격전">＋ 피해</button>`
        : '';
    const locks = (c.locks || []).length
      ? `<div class="sgb-locks">봉인 · ${c.locks.map(l => esc(l.what)).join(' · ')}${E ? ` <button type="button" data-hand="${esc(c.id)}" title="봉인한 것 바꾸기 · 풀기">고치기</button>` : ''}</div>`
      : '';
    const act = E && (!c.out || (c.fell && !c.dead)) ? `<button type="button" class="btn xs pri" data-act="${esc(c.id)}">행동</button>` : '';
    const hand = E
      ? `<button type="button" class="btn xs ghost" data-hand="${esc(c.id)}" title="손보기 — 속도 · 추가 생명력 · 코스트 · 봉인 · 얻은 정보${isGm() ? ' · 아는 오의 · 장면 가짐' : ''}을 판정 없이 고쳐요">✎ 손보기</button>`
      : '';
    const pend =
      c.pend && E
        ? `<span class="sgb-evwrap"><button type="button" class="btn xs sgb-evade" data-evade="${esc(c.id)}">회피 판정 《${esc(c.pend.skill)}》</button><label class="small" title="회피하는 쪽이 얹는 수정치 — 공격한 쪽이 넣은 회피 보정 · 전장 효과에 더해져요">내 수정 <input type="number" data-evademod="${esc(c.id)}" value="0" step="1"></label></span>`
        : '';
    const now = meta().ougiNow;
    const breaker =
      now && now.id !== c.id && E && !c.out && knows(now.id + '|' + now.n, c.id) && !(now.tried || {})[c.id]
        ? `<button type="button" class="btn xs sgb-evade" data-break="${esc(c.id)}">오의 파훼 《${esc(now.skill)}》</button>`
        : '';
    const peek = meta().peek;
    const peekBtn =
      peek && peek.id !== c.id && E && !c.out && !knows(peek.key, c.id) && !(peek.tried || {})[c.id]
        ? `<button type="button" class="btn xs sgb-evade" data-insight="${esc(c.id)}">간파 판정 《${esc(peek.skill)}》</button>`
        : '';
    const applyNow = now && now.id === c.id && E ? `<button type="button" class="btn xs pri" data-ougigo>오의 효과 적용</button>` : '';
    const gmBtn = isGm()
      ? `<button type="button" class="btn xs ghost" data-stagemod="${esc(c.id)}|1" title="연출 수정 — 이 닌자의 다음 판정에 +1">연출 ＋1</button>${+c.stageMod ? `<button type="button" class="btn xs ghost" data-stagemod="${esc(c.id)}|-1" aria-label="연출 수정 하나 빼기">−</button>` : ''}<button type="button" class="btn xs ghost" data-size="${esc(c.id)}" title="토큰 크기 — 누를 때마다 보통 → 대형 → 거대">${c.size || '크기'}</button><button type="button" class="btn xs ghost" data-cardshow="${esc(c.id)}" title="RP 화면 아래 닌자 카드 줄에 보일지 — 누를 때마다 기본(PC 는 모두 · NPC 는 GM) → 모두 → GM만 → 숨김">${CARD_LABEL[c.card || ''] || CARD_LABEL['']}</button><button type="button" class="btn xs ${c.bench ? 'pri' : 'ghost'}" data-bench="${esc(c.id)}" title="전투에 넣거나 빼기 — 전투 밖이면 플롯 · 속도 칸 · 공격 상대에서 빠져요(탈락과 달라요)">${c.bench ? '전투 참가' : '전투 제외'}</button><button type="button" class="btn xs ghost" data-out="${esc(c.id)}">${c.out ? '복귀' : '탈락'}</button><button type="button" class="btn xs ghost danger" data-rm="${esc(c.id)}" title="이 방에서 빼기">×</button>`
      : '';
    return `<div class="sgb-panel ${c.out || c.bench ? 'out' : ''} ${mine(c.id) ? 'mine' : ''} ${c.kind !== '닌자' ? 'npc' : ''}"><div class="sgb-ph"><span class="sgb-face" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}">${c.image ? '' : esc(initialOf(c))}</span><b>${esc(c.name)}</b>${state}<span class="sgb-sp"></span>${speed}${extraPos}${gmBtn}</div><div class="sgb-lifes">${boxes}${extra}</div><div class="sgb-hens">${hens}${henAdd}${modAdd}${selfHurt}${waveHtml(c)}${kindTagsHtml(c)}${recallHtml(c)}</div>${henLines}${locks}${emoHtml(c)}${infoHtml(c)}<div class="row sgb-actrow">${act}${hand}${pend}${hurtBtn}${shot}${fallBtn}${breaker}${peekBtn}${applyNow}</div><div class="sgb-items">${items}${itemAdd}</div></div>`;
  }
  /* 12-21 시노비 피드백 「추가플롯은 최대 1개만 추가되는데 여러개 할수도 있는거라서」: 숫자 단추는 누를 때마다 하나씩 더한다(같은 값도 여러 번) —
     고른 것은 칩으로 늘어놓고 × 로 하나씩 뺀다 */
  /* 12-21 「뭐가 어느 인법에 의한건지 텍스트」: 칩마다 메모 칸 — 공개 때 패널 · 공개 줄 · 표시 토큰에 같이 나온다 */
  function extraPlotHtml(c, done) {
    const picked = extraList(MY.extra[c.id]);
    const buttons = [1, 2, 3, 4, 5, 6]
      .map(
        n =>
          `<button type="button" class="sgb-pb" data-plotx="${esc(c.id)}|${n}" ${done ? 'disabled' : ''} aria-label="추가 플롯 ${n} 더하기">${n}</button>`
      )
      .join('');
    const chips = picked
      .map(
        (x, i) =>
          `<span class="sgb-hen sgb-xplot"><b>${x.n}</b><input type="text" maxlength="40" data-plotxnote="${esc(c.id)}|${i}" value="${esc(x.note)}" placeholder="어느 인법?" ${done ? 'disabled' : ''} aria-label="추가 플롯 ${x.n} — 어느 인법 때문인지">${done ? '' : `<button type="button" data-plotxdel="${esc(c.id)}|${i}" aria-label="추가 플롯 ${x.n} 빼기">×</button>`}</span>`
      )
      .join('');
    const list = picked.length
      ? `<div class="sgb-hens">${chips}</div>`
      : '<div class="sgb-note">누를 때마다 하나씩 더해요 (같은 값도 여러 번) — 칸마다 어느 인법 때문인지 적을 수 있어요</div>';
    const summary = picked.length ? ` ${picked.length}개 · ${esc(picked.map(x => x.n).join('·'))}` : '';
    return `<details class="sgb-mods" ${picked.length ? 'open' : ''}><summary title="그림자분신 · 나락처럼 플롯치를 더 정해 두는 인법 — 본 플롯과 함께 공개돼요">추가 플롯${summary}</summary>${buttons}${list}</details>`;
  }
  /* 추가 플롯 메모를 적는 중이면 플롯 줄은 다시 그리지 않는다(남이 플롯을 내서 화면이 다시 그려져도 적던 글이 날아가지 않게) */
  function drawPlotBar() {
    const box = ROOT.querySelector('.sgb-plots');
    const typing = document.activeElement;
    if (typing && typing.dataset && typing.dataset.plotxnote != null && box.contains(typing)) return;
    box.innerHTML = plotBarHtml();
  }
  function plotBarHtml() {
    const L = chars().filter(c => fighting(c) && plotter(c.id));
    if (phase() === 'end') return `<div class="sgb-note">라운드 끝 — 라운드 끝 효과를 처리하고 GM 이 「다음 라운드」를 눌러요.</div>`;
    if (phase() !== 'plot')
      return `<div class="sgb-note">플롯이 공개됐어요 — 속도가 높은 쪽부터 행동해요. 같은 칸은 동시 행동이에요. 내 행동은 왼쪽 칸에서 해요.</div>`;
    if (!L.length) return `<div class="sgb-note">${chars().length ? '플롯을 정할 내 닌자가 없어요 — 「자리」에서 내 닌자에 앉아 주세요.' : ''}</div>`;
    return L.map(c => {
      const done = ready(c.id);
      return `<div class="sgb-plot"><b>${esc(c.name)}</b>${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="sgb-pb ${+MY.plots[c.id] === n ? 'sel' : ''}" data-plot="${esc(c.id)}|${n}" ${done ? 'disabled' : ''}>${n}</button>`).join('')}${extraPlotHtml(c, done)}<button type="button" class="btn sm ${done ? 'ghost' : 'pri'}" data-plotgo="${esc(c.id)}">${done ? '다시 정하기' : '플롯 정하기'}</button><small class="muted">공개 전까지 나와 GM 만 봐요</small></div>`;
    }).join('');
  }
  /* 12-19 「라운드 종료 타이밍」: GM 단추는 차례대로 한꺼번에 공개 → 라운드 끝 → 다음 라운드 */
  const GM_STEP = {
    plot: `<button class="btn sm pri" data-reveal>한꺼번에 공개</button>`,
    open: `<button class="btn sm pri" data-rend title="이번 라운드 행동이 다 끝났으면 — 라운드 끝 처리(전장 · 맹독/기아 · 라운드 끝 효과)를 해요">라운드 끝</button>`,
    end: `<button class="btn sm pri" data-next>다음 라운드</button>`
  };
  /* 12-19 시노비 피드백 「오의 실험하다가 파훼 판정 기다리기로 막힌 상태」: 파훼를 기다리는 오의가 있으면 위 띠에 늘 보이고, GM 은 거기서 효과 적용 · 대기 취소를 할 수 있다 */
  function ougiWaitHtml() {
    const now = meta().ougiNow;
    if (!now) return '';
    const queued = (meta().ougiWait || []).length;
    const gm = isGm()
      ? `<button class="btn sm pri" data-ougigo title="아무도 파훼하지 않았으면 — 오의 효과를 적용해요">효과 적용</button><button class="btn sm ghost" data-ougidrop title="효과 없이 파훼 대기만 지워요(잘못 쓴 오의 등)">대기 취소</button>`
      : '';
    return `<span class="sgb-tag sgb-evade" title="오의 정보를 가진 닌자는 패널의 「오의 파훼」로 판정해요">⏳ ${esc(now.from)} 『${esc(now.n || '오의')}』 파훼 대기${queued ? ` · 뒤에 ${queued}개` : ''}</span>${gm}`;
  }
  const PHASE_TAG = { open: ['ok', '공개됨'], end: ['', '라운드 끝'] };
  function toolbarHtml() {
    const L = chars().filter(fighting);
    const n = L.filter(c => ready(c.id)).length;
    const gm = isGm()
      ? `<button class="btn sm" data-load>닌자 불러오기</button>${GM_STEP[phase()] || GM_STEP.end}<button class="btn sm ghost" data-end>전투 끝</button>`
      : '';
    const held = (meta().held || []).length;
    const heldBtn =
      held && isGm()
        ? `<button class="btn sm pri sgb-evade" data-heldgo title="같은 속도의 행동이 다 끝났으면 눌러요 — 미뤄 둔 대미지가 한꺼번에 들어가요">동시 행동 끝 · 대미지 ${held}건</button><button class="btn sm ghost" data-heldlist title="미뤄 둔 대미지를 한 건씩 보고 고치거나 빼요">목록</button>`
        : '';
    /* 12-01 19:21 망령 「도안 싸이클 장면을 차라리 오른쪽에 놓자」: 왼쪽에 라운드 · 전장 · 플롯, 오른쪽에 도안 · 사이클 · 장면(도안은 GM 에게만 보인다 — mainBarHtml) 그 뒤에 단추들 */
    const roundHtml = isGm()
      ? `<button type="button" class="sgb-round" data-roundpick title="라운드 번호 · 단계를 손으로 맞춰요">라운드 ${round()}</button>`
      : `<b class="sgb-round">라운드 ${round()}</b>`;
    return `${roundHtml}${fieldChipHtml()}${regChipHtml()}<span class="sgb-tag ${(PHASE_TAG[phase()] || [''])[0]}">${(PHASE_TAG[phase()] || [])[1] || `플롯 ${n} / ${L.length}`}</span><span class="sgb-sp"></span>${mainBarHtml()}<i class="sgb-brk"></i>${ougiWaitHtml()}${heldBtn}${window.OM_RP_UI.bsayToggleHtml()}${gm}`;
  }
  /* 토큰은 지우지 않고 자리만 옮긴다 — 그래야 대기선에서 속도 칸으로 걸어가는 것이 보인다 */
  /* 12-01 망령 「배틀 토큰 사이즈는 대형/거대 가 있으면」: 닌자마다 토큰 크기(sg.size) — 보이는 것만 · 룰은 그대로 */
  const TOKEN_SIZES = { 대형: { cls: 'szl', px: 100 }, 거대: { cls: 'szg', px: 132 } };
  const SIZE_ORDER = ['', '대형', '거대'];
  /* 16:31 망령 「토큰들이 좀 작으니까 대형을 기본 사이즈로 하고 거대를 대형 사이즈로」: 보통 72 · 대형 100 · 거대 132 */
  const sizeOf = c => TOKEN_SIZES[c.size] || { cls: '', px: 72 };
  /* 12-01 망령 「지형에 따라 배경이 바뀌면」 → 16:18 「반칸을 RP쪽의 스탠딩 대사 나오게」: 플롯 칸 뒤에 옅은 배경(만든 전장의 그림 → 없으면 RP 배경)과 전장 빛깔.
     스탠딩 · 대사는 배틀 대사창(rp_ui battleSay)이 플롯 칸 아래 절반(.sgb-saybox)에 띄운다 — 여기서 따로 그리지 않는다 */
  function drawStage(area) {
    let stage = area.querySelector('.sgb-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.className = 'sgb-stage';
      area.prepend(stage);
    }
    const image = fieldOf(fieldNow()).bg || ((A().ST.state.rp || {}).bg || {}).src || '';
    stage.style.backgroundImage = image ? `url('${cssu(image)}')` : '';
    area.dataset.field = fieldNow();
  }
  function placeTokens(area) {
    const L = chars().filter(c => !c.bench);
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
        tk.dataset.id = c.id;
        area.appendChild(tk);
      }
      tk.title = c.name;
      tk.textContent = c.image ? '' : initialOf(c);
      tk.style.backgroundImage = c.image ? `url('${cssu(c.image)}')` : '';
      tk.className = `sgb-tk ${c.pos == null ? 'wait' : sizeOf(c).cls} ${c.out ? 'out' : ''} ${c.dead ? 'dead' : ''} ${c.kind !== '닌자' ? 'npc' : ''} ${mine(c.id) ? 'mine' : ''}`;
      if (c.pos == null) {
        tk.style.left = ((waiting.indexOf(c) + 0.5) / Math.max(waiting.length, 4)) * 100 + '%';
        tk.style.top = 'calc(100% - 58px)';
      } else {
        const top = stack[c.pos] || 40;
        stack[c.pos] = top + sizeOf(c).px + 8;
        tk.style.left = (c.pos + 0.5) * 12.5 + '%';
        tk.style.top = top + 'px';
      }
    });
    placeGhosts(area, L, stack);
    drawStage(area);
  }
  /* 12-20 망령 「추가 플롯 표시용 아이콘 토큰은 띄워두는게 어때? 지울 수도 있게」: 공개된 추가 플롯(extraPlot)마다 그 속도 칸에 흐린 표시 토큰 —
     표시일 뿐(간격 · 동시 행동은 본 토큰만 센다). 다루는 사람(본인 · GM)에게는 × 로 지우기 */
  function placeGhosts(area, L, stack) {
    const want = L.filter(c => !c.out).flatMap(c => extraList(c.extraPlot).map((x, i) => ({ c, n: x.n, note: x.note, key: c.id + '|' + i })));
    const keep = new Set(want.map(g => g.key));
    area.querySelectorAll('.sgb-ghost').forEach(g => keep.has(g.dataset.ghost) || g.remove());
    want.forEach(({ c, n, note, key }) => {
      let g = [...area.querySelectorAll('.sgb-ghost')].find(x => x.dataset.ghost === key);
      if (!g) {
        g = document.createElement('div');
        g.dataset.ghost = key;
        area.appendChild(g);
      }
      g.className = `sgb-ghost ${mine(c.id) ? 'mine' : ''}`;
      g.title = `${c.name} — 추가 플롯 ${n}${note ? ' · ' + note : ''}`;
      g.style.backgroundImage = c.image ? `url('${cssu(c.image)}')` : '';
      g.innerHTML = `${c.image ? '' : esc(initialOf(c))}${note ? `<span class="sgb-ghostnote">${esc(note)}</span>` : ''}${canEdit(c.id) ? `<button type="button" data-ghostdel="${esc(key)}" aria-label="추가 플롯 표시 지우기">×</button>` : ''}`;
      const top = stack[n] || 40;
      stack[n] = top + 56;
      g.style.left = (n + 0.5) * 12.5 + '%';
      g.style.top = top + 'px';
    });
  }
  /* 12-01 망령 「조우 가시성을 올려줄 요소」 → 16:16 「안한거 다 해봐」: 간격 자 — 내 닌자의 공격 인법 · 상대를 고르는 오의(16:30 「오의가 안나오는 듯」)가 닿는 속도 칸을 간격마다 띠 하나로(대기 띠 바로 위).
     내가 다루는 닌자의 것만 그린다(인법은 시트에서 읽으므로 남의 것은 애초에 안 나온다) */
  function rulerHtml(c) {
    const byRange = {};
    ((sheetOf(c.id) || {}).ninpo || [])
      .filter(n => n.type === '공격' && rangeOf(n, c) != null)
      .forEach(n => (byRange[rangeOf(n, c)] = (byRange[rangeOf(n, c)] || []).concat(n.n)));
    ((sheetOf(c.id) || {}).ougi || [])
      .filter(o => (OUGI_FX[o.fx] || {}).target)
      .forEach(o => (byRange[ougiRange(o)] = (byRange[ougiRange(o)] || []).concat(`『${o.n}』`)));
    const reach = range => chars().filter(t => t.id !== c.id && fighting(t) && t.pos != null && Math.abs(t.pos - c.pos) <= range);
    return Object.keys(byRange)
      .map(Number)
      .sort((a, b) => a - b)
      .map(range => {
        const from = Math.max(0, c.pos - range);
        const to = Math.min(7, c.pos + range);
        const names = reach(range).map(t => t.name);
        return `<div class="sgb-rule" style="margin-left:${from * 12.5}%;width:${(to - from + 1) * 12.5}%" title="간격 ${range} — ${esc(byRange[range].join(' · '))} / 닿는 상대: ${esc(names.join(' · ') || '없음')}"><b>간격 ${range}</b><span>${esc(byRange[range].join(' · '))}</span><i>${names.length}명</i></div>`;
      })
      .join('');
  }
  function placeRuler(area, now) {
    let ruler = area.querySelector('.sgb-ruler');
    if (!ruler) {
      ruler = document.createElement('div');
      ruler.className = 'sgb-ruler';
      area.appendChild(ruler);
    }
    const html = now && canEdit(now.id) && phase() === 'open' && now.pos != null && !now.out ? rulerHtml(now) : '';
    if (ruler.innerHTML !== html) ruler.innerHTML = html;
  }
  /* 12-01 16:55 망령 「포켓몬 쪽 처럼 화자 기능이 있어야 GM이 RP하기 편할 것」: 위 띠 아래에 배틀 화자 줄(rp_ui bspkHtml — 화자 칩 · 인물 추가 · 스탠딩 크기)을 그대로. GM 만.
     내용이 같으면 다시 그리지 않는다(펼친 창 · 고르던 것이 안 날아가게) */
  function drawSpeakers() {
    const slot = ROOT.querySelector('.sgb-spk');
    const html = isGm() ? window.OM_RP_UI.bspkHtml() : '';
    if (slot.dataset.html !== html) {
      slot.dataset.html = html;
      slot.innerHTML = html;
    }
    window.OM_RP_UI.bspkBind(ROOT);
  }
  let ROOT = null;
  /* 12-13 (웹툴 피드백) 「재굴림 확인 창이 다른 탭으로 이동해야 표시되거나, 넘기기를 눌러도 다른 탭으로 이동해야 사라지네요」:
     다시 굴림 카드 · 되돌림 청 받기는 플롯 화면이 없어도 돈다 — 웹툴이 탭마다 다시 그릴 때 부르는 watchAsks(app.js renderScene) 하나로 */
  function watchAsks() {
    drawReroll();
    watchRedo();
    watchPlots();
  }
  function draw() {
    drawRpBar();
    watchAsks();
    if (!ROOT || !ROOT.isConnected) return;
    const L = chars();
    ROOT.querySelector('.sgb-bar').innerHTML = toolbarHtml();
    drawSpeakers();
    const now = sideChar(L);
    drawSide(now);
    ROOT.querySelector('.sgb-row').innerHTML = L.map(c => miniHtml(c, now && now.id)).join('');
    drawPlotBar();
    placeTokens(ROOT.querySelector('.sgb-area'));
    placeRuler(ROOT.querySelector('.sgb-area'), now);
    effects(L);
    askShots(L);
    loadSheets();
  }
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
  /* ── 조각 10_epilogue.js — 에필로그 · 세션 결산 ── */
  /* 12-15 망령 「해봐 룰북 올린거 참고해」(세션 끝 정리가 「에필로그」 이름뿐이던 것): GM 이 클라이맥스 뒤에 여는 결산 창.
     PC 닌자마다 사명 · 남은 상태이상 · 요마화(제어 판정 단추)를 보고, 공적점 항목에 체크해 합을 닌자 시트 「획득 공적점」(meritGain)에 더한다.
     공적점 항목과 점수는 방에 둔다(battle.sg.meritRules = [{n, pt}]) — 룰북 자료를 이 작업에서 읽지 못해 점수를 미리 넣지 않았다(GM 이 한 번 적어 두면 다음 세션도 그대로).
     더한 것은 battle.sg.meritAdded[id] = {pt, t} 에 남겨 두 번 더하지 않는다 */
  const meritRules = () => (meta().meritRules || []).filter(r => r && r.n);
  const meritAdded = () => meta().meritAdded || {};
  const pcNinjas = () => chars().filter(c => c.side !== 'right');
  /* 창 안에서만 쓰는 체크 상태 — {닌자 id: {항목 번호: true, extra: n}} */
  const EPI = { picks: {} };
  function epiPick(id) {
    return EPI.picks[id] || (EPI.picks[id] = {});
  }
  function epiSum(id) {
    const pick = epiPick(id);
    const fromRules = meritRules().reduce((sum, rule, i) => sum + (pick[i] ? +rule.pt || 0 : 0), 0);
    return fromRules + (+pick.extra || 0);
  }
  function epiRulesHtml() {
    const rows = meritRules()
      .map(
        (rule, i) =>
          `<div class="sgb-epirule"><input type="text" data-epirn="${i}" value="${esc(rule.n)}" placeholder="항목 (예: 사명 달성)"><input type="number" data-epirp="${i}" value="${+rule.pt || 0}" aria-label="점수"><button type="button" class="btn xs ghost danger" data-epirdel="${i}" aria-label="이 항목 지우기">×</button></div>`
      )
      .join('');
    const open = meritRules().length ? '' : 'open';
    return `<details class="sgb-epirules" ${open}><summary>공적점 항목 ${meritRules().length}개 <small class="muted">— 팀 룰북 기준으로 적어 두면 이 방에 남아요</small></summary>${rows || '<div class="small muted">아직 항목이 없어요. 「＋ 항목」으로 룰북의 공적점 항목과 점수를 적어 주세요.</div>'}<button type="button" class="btn xs" data-epiradd>＋ 항목</button></details>`;
  }
  function epiStateHtml(c) {
    const sheet = sheetOf(c.id) || {};
    const mission = sheet.mission ? `<div class="sgb-epimission">${sgIcon('scroll')}<b>사명</b><span>${esc(sheet.mission)}</span></div>` : '';
    const hens = (c.hencho || []).length
      ? `<div class="sgb-epiline">${sgIcon('flame')}<b class="small">남은 상태이상</b>${(c.hencho || []).map(henChipHtml).join('')}</div>`
      : '';
    const forms = (c.forms || []).length;
    const yoma =
      c.yoma || forms
        ? `<div class="sgb-epiline">${sgIcon('mask')}<b class="small">요마화</b><span class="small">이형 ${forms}개</span><button type="button" class="btn xs" data-control="${esc(c.id)}">제어 판정</button></div>`
        : '';
    const state = sgStateHtml({ dead: c.dead, out: c.out, left: lifeLeft(c) });
    return { mission, hens, yoma, state };
  }
  function epiNinjaHtml(c) {
    const pick = epiPick(c.id);
    const added = meritAdded()[c.id];
    const { mission, hens, yoma, state } = epiStateHtml(c);
    const checks = meritRules()
      .map(
        (rule, i) =>
          `<label class="chk small"><input type="checkbox" data-epick="${esc(c.id)}|${i}" ${pick[i] ? 'checked' : ''} ${added ? 'disabled' : ''}> ${esc(rule.n)} <b>${+rule.pt > 0 ? '+' : ''}${+rule.pt || 0}</b></label>`
      )
      .join('');
    const extra = `<label class="small">더하거나 빼기 <input type="number" data-epextra="${esc(c.id)}" value="${+pick.extra || 0}" ${added ? 'disabled' : ''}></label>`;
    const foot = added
      ? `<span class="small">시트에 더함 · ${added.pt > 0 ? '+' : ''}${added.pt}점</span>`
      : `<b>합 ${epiSum(c.id)}점</b><button type="button" class="btn xs pri" data-epiadd="${esc(c.id)}">시트에 더하기</button>`;
    return `<div class="sgb-epinin ${added ? 'done' : ''}"><div class="row sgb-epiwho">${sgFace(c, 'lg')}<div class="sgb-cyctitle"><b>${esc(c.name)}</b>${state}</div>${added ? `<b class="sgb-cycseal ok">${sgIcon('seal')}결산</b>` : ''}</div>${mission}${hens}${yoma}<div class="sgb-epichecks">${checks}${extra}</div><div class="row sgb-epifoot">${foot}</div></div>`;
  }
  function epiBodyHtml() {
    const ninjas = pcNinjas();
    const list = ninjas.length ? ninjas.map(epiNinjaHtml).join('') : '<div class="small muted">이 방에 PC 닌자가 없어요</div>';
    const phaseBtn = meta().epilogue
      ? '<span class="sgb-meta">에필로그 중</span>'
      : '<button type="button" class="btn xs" data-epiphase>에필로그로 넘어가기</button>';
    return `${epiRulesHtml()}<div class="row sgb-epihead"><span class="small muted">체크한 항목과 「더하거나 빼기」의 합을 그 닌자 시트의 「획득 공적점」에 더해요.</span><span class="sgb-sp"></span>${phaseBtn}</div>${list}`;
  }
  async function addMerit(id) {
    const c = charOf(id);
    const pt = epiSum(id);
    if (!c || meritAdded()[id]) return;
    if (!(await A().askOk(`${c.name}의 시트 「획득 공적점」에 ${pt > 0 ? '+' : ''}${pt}점을 더할까요?`, '더하기', '그만'))) return;
    try {
      const camp = await window.OM_NOTES.linked();
      const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['pcp']);
      const doc = docs.find(d => d.kind === 'pcp' && d.id === id && d.data && d.data.sg);
      if (!doc) return A().toast('이 닌자의 세션 노트 시트를 못 찾았어요');
      const sg = Object.assign({}, doc.data.sg, { meritGain: (+doc.data.sg.meritGain || 0) + pt });
      await S().ntPut(camp.id, noteSecret(camp.id), 'pcp', id, Object.assign({}, doc.data, { sg }), 'pl:' + id);
    } catch (e) {
      return A().toast('시트에 쓰지 못했어요 — ' + e.message);
    }
    const names = meritRules()
      .filter((rule, i) => epiPick(id)[i])
      .map(rule => rule.n);
    const extra = +epiPick(id).extra || 0;
    if (extra) names.push(`더하거나 빼기 ${extra > 0 ? '+' : ''}${extra}`);
    await A().set(['battle', 'sg', 'meritAdded', id], { pt, t: Date.now() });
    A().sysLog(`【공적점】 ${c.name} ${pt > 0 ? '+' : ''}${pt}점${names.length ? ' — ' + names.join(' · ') : ''}`, 'battle');
  }
  function setMeritRule(i, key, value) {
    const list = (meta().meritRules || []).slice();
    list[i] = Object.assign({}, list[i], { [key]: value });
    return A().set(['battle', 'sg', 'meritRules'], list);
  }
  async function startEpilogue() {
    await A().setMany([
      [['battle', 'sg', 'epilogue'], true],
      [['battle', 'sg', 'scene'], null]
    ]);
    A().sysLog('【에필로그】 세션을 마무리해요', 'battle');
  }
  function openEpilogue() {
    if (!isGm()) return;
    loadSheets();
    const modal = A().openModal(
      `<div class="mhead sgb-epimhead"><span class="sgb-tabmark">${sgIcon('sunrise')}</span><h2>에필로그 · 세션 결산</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-epi"></div>`
    );
    const body = modal.querySelector('.sgb-epi');
    const draw = () => {
      if (body.contains(document.activeElement) && document.activeElement.type === 'text') return;
      body.innerHTML = epiBodyHtml();
    };
    draw();
    modal.addEventListener('change', e => {
      const D = e.target.dataset;
      if (D.epick) {
        const [id, i] = D.epick.split('|');
        epiPick(id)[i] = e.target.checked;
      } else if (D.epextra) epiPick(D.epextra).extra = +e.target.value || 0;
      else if (D.epirn != null) return setMeritRule(+D.epirn, 'n', e.target.value.trim()).then(draw);
      else if (D.epirp != null) return setMeritRule(+D.epirp, 'pt', +e.target.value || 0).then(draw);
      else return;
      draw();
    });
    modal.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      const D = b.dataset;
      if (D.epiradd != null) await A().set(['battle', 'sg', 'meritRules'], (meta().meritRules || []).concat({ n: '새 항목', pt: 1 }));
      else if (D.epirdel != null)
        await A().set(
          ['battle', 'sg', 'meritRules'],
          (meta().meritRules || []).filter((rule, i) => i !== +D.epirdel)
        );
      else if (D.epiadd) await addMerit(D.epiadd);
      else if (D.epiphase != null) await startEpilogue();
      else if (D.control) return openControl(D.control);
      else return;
      if (modal.isConnected) draw();
    });
  }
  /* ── 조각 10_fx.js — 연출: 수리검 · 인법 줄 · 오의 컷인 · 상태 보고 울리기 ── */
  /* 12-01 망령 「이펙트나 효과음은?」: 상태가 바뀐 것을 보고 이 화면에서 울린다 — 플롯 공개(번쩍 + 쾅) · 생명력을 잃음(패널 흔들림 + 타격음) */
  /* 12-01 망령 「플롯 공개 때 수리검 연출」: 에리어를 가로지르는 수리검 여섯 개 — 1초 뒤에 치운다 */
  function shuriken(area) {
    area.querySelectorAll('.sgb-shu').forEach(x => x.remove());
    for (let k = 0; k < 6; k++) {
      const star = document.createElement('i');
      star.className = 'sgb-shu';
      star.style.top = 8 + k * 14 + '%';
      star.style.animationDelay = k * 0.07 + 's';
      area.appendChild(star);
      setTimeout(() => star.remove(), 1400);
    }
  }
  /* 12-01 망령 「오의랑 인법 사용은 연출」: 인법 · 오의를 쓰면 battle.sg.fx 에 한 줄을 적고, 모두의 화면이 그것을 보고 에리어 위에 그린다.
     이름 띠 + 쓴 닌자에서 상대에게 긋는 먹 줄 + 상대 둘레 고리. 오의는 붉은 해가 번지고 화면이 잠깐 가라앉는다 (컷인이 지난 뒤에 나오게 늦춘다) */
  const FX_TIME = { ninpo: [0, 1700], ougi: [1500, 2600], judge: [0, 1700] };
  function tokenAt(area, id) {
    const token = area.querySelector(`.sgb-tk[data-id="${CSS.escape(id)}"]`);
    if (!token) return null;
    const box = token.getBoundingClientRect();
    const base = area.getBoundingClientRect();
    return { x: box.left - base.left + box.width / 2, y: box.top - base.top + box.height / 2 };
  }
  function fxStroke(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    return `<i class="sgb-fxline" style="left:${from.x}px;top:${from.y}px;width:${Math.hypot(dx, dy)}px;transform:rotate(${Math.atan2(dy, dx)}rad)"></i><i class="sgb-fxring" style="left:${to.x}px;top:${to.y}px"></i>`;
  }
  /* 오의 컷인: 화면 가득 — 붓 띠 · 쓴 닌자의 얼굴 · 오의 이름 · 연출 대사. 포켓몬 쪽 컷인(OM_CUTIN.fire)은 쓰지 않는다.
     12-01 17:26 꾸밈(fx.deco): 띠 빛깔 · 뒤에 큰 문양 · 부제 · 전용 그림(있으면 둥근 초상 대신 네모 그림) */
  function ougiCut(fx) {
    const c = charOf(fx.id) || {};
    const deco = fx.deco || {};
    const image = deco.cut || c.image || '';
    const cut = document.createElement('div');
    cut.className = 'sgb-cut';
    if (deco.tint) cut.style.setProperty('--oc', deco.tint);
    const face = `<span class="sgb-cutface ${deco.cut ? 'art' : ''}" style="${image ? `background-image:url('${cssu(image)}')` : ''}">${image ? '' : esc((c.name || '').slice(0, 1))}</span>`;
    const mark = deco.mark ? `<i class="sgb-cutmark">${esc(deco.mark)}</i>` : '';
    const sub = deco.sub ? `<small class="sgb-cutsub">${esc(deco.sub)}</small>` : '';
    cut.innerHTML = `<i class="sgb-cutband"></i>${mark}<div class="sgb-cutin">${face}<div class="sgb-cuttext"><small>${esc(c.name || '')} · 오의 · ${esc(fx.tag)}</small><b>『${esc(fx.n)}』</b>${sub}${fx.line ? `<em>${esc(fx.line)}</em>` : ''}</div></div>`;
    document.body.appendChild(cut);
    sound('ougi', deco.se);
    setTimeout(() => cut.remove(), FX_TIME.ougi[0] + 300);
  }
  /* 12-01 망령 「응 시노비 전용 모양 가자」: 판정 결과 띠 — 화면 위쪽에 먹 붓 자국, 그 위에 주사위 두 눈 · 누구의 무슨 판정 · 결과 · 달성치/목표.
     결과마다 먹 빛이 다르다 (JUDGE_TONE): 성공 먹빛 · 스페셜 금빛 · 실패 흐린 먹 · 펌블 주홍 */
  const JUDGE_TONE = { 성공: 'ok', 스페셜: 'special', 실패: 'fail', 펌블: 'fumble' };
  const DICE_FACE = '⚀⚁⚂⚃⚄⚅';
  function judgeBand(fx) {
    document.querySelectorAll('.sgb-jb').forEach(x => x.remove());
    const band = document.createElement('div');
    band.className = `sgb-jb ${JUDGE_TONE[fx.n] || 'ok'}`;
    const dice = (fx.dice || []).map(n => DICE_FACE[n - 1] || '').join('');
    band.innerHTML = `<div class="sgb-jbin"><i class="sgb-jbink"></i><i class="sgb-jbdot d1"></i><i class="sgb-jbdot d2"></i><i class="sgb-jbdot d3"></i><span class="sgb-jbdice">${dice}</span><div class="sgb-jbtext"><small>${esc(fx.tag || '')}</small><b>${esc(fx.n)}</b><em>${esc(fx.line || '')}</em></div></div>`;
    document.body.appendChild(band);
    sound('dice');
    if (fx.n === '펌블') setTimeout(() => sound('fumble'), 600);
    setTimeout(() => band.remove(), FX_TIME.judge[1]);
  }
  function stageFx(fx) {
    if (fx.kind === 'judge') return judgeBand(fx);
    if (fx.kind === 'ougi') ougiCut(fx);
    if (!ROOT || !ROOT.isConnected) return;
    const area = ROOT.querySelector('.sgb-area');
    const from = tokenAt(area, fx.id);
    if (!from) return;
    const [wait, length] = FX_TIME[fx.kind] || FX_TIME.ninpo;
    setTimeout(() => {
      if (!area.isConnected) return;
      const targets = (fx.to || []).map(id => tokenAt(area, id)).filter(Boolean);
      const layer = document.createElement('div');
      layer.className = `sgb-fx ${fx.kind} ${fx.tag === '공격' || fx.kind === 'ougi' ? 'hit' : 'aid'}`;
      layer.innerHTML = `${fx.kind === 'ougi' ? `<i class="sgb-fxsun" style="left:${from.x}px;top:${from.y}px"></i>` : ''}${targets.map(to => fxStroke(from, to)).join('') || `<i class="sgb-fxring self" style="left:${from.x}px;top:${from.y}px"></i>`}<div class="sgb-fxname"><small>${esc(fx.kind === 'ougi' ? '오의 · ' + fx.tag : '인법 · ' + fx.tag)}</small><b>${esc(fx.n)}</b>${fx.line ? `<em>${esc(String(fx.line).split('\n')[0].slice(0, 60))}</em>` : ''}</div>`;
      area.appendChild(layer);
      if (fx.kind !== 'ougi') sound(fx.tag === '공격' ? 'swing' : 'support');
      setTimeout(() => layer.remove(), length);
    }, wait);
  }
  /* 12-01 망령 「공격과 타격 좀 더 괜찮은 효과음이랑, 이펙트도 넣어」: 생명력을 잃으면 토큰이 흔들리고, 그 위에 붉은 칼자국 두 줄 · 번쩍 · 잃은 점수(−n)가 떠오른다 */
  function hurtMark(token, lost) {
    if (!token) return;
    token.classList.remove('hurt');
    void token.offsetWidth;
    token.classList.add('hurt');
    const mark = document.createElement('i');
    mark.className = 'sgb-slash';
    mark.style.left = token.style.left;
    mark.style.top = token.style.top;
    mark.innerHTML = `<b>−${lost}</b>`;
    token.parentElement.appendChild(mark);
    setTimeout(() => mark.remove(), 1000);
  }
  const SEEN = { phase: '', life: {}, fx: null };
  const lifeLeft = c => FIELDS.filter(f => (c.life || {})[f] !== false).length + (+c.ex || 0) - (+c.exLost || 0);
  /* 12-01 15:25 망령 「RP 에선 다이스 굴림 이펙트가 안보이는 것 같기도?」: 연출 줄(battle.sg.fx)을 보는 일을 따로 떼어, 배틀 탭(effects)과 RP 띠(drawRpBar) 둘 다에서 부른다 —
     판정 띠 · 오의 컷인은 화면 전체에 뜨는 것이라 RP 탭에서도 나오고, 속도 에리어 위에 그리는 줄 · 고리만 배틀 탭에서 */
  function watchFx() {
    const fx = meta().fx;
    if (fx && SEEN.fx != null && fx.t !== SEEN.fx) stageFx(fx);
    SEEN.fx = fx ? fx.t : 0;
  }
  function effects(L) {
    if (SEEN.phase === 'plot' && phase() === 'open') {
      const area = ROOT.querySelector('.sgb-area');
      area.classList.remove('flash');
      void area.offsetWidth;
      area.classList.add('flash');
      setTimeout(() => area.classList.remove('flash'), 600);
      sound('reveal');
      shuriken(area);
    }
    SEEN.phase = phase();
    watchFx();
    for (const c of L) {
      const now = lifeLeft(c);
      if (SEEN.life[c.id] != null && now < SEEN.life[c.id]) {
        hurtMark(ROOT.querySelector(`.sgb-tk[data-id="${CSS.escape(c.id)}"]`), SEEN.life[c.id] - now);
        sound('hit');
      }
      SEEN.life[c.id] = now;
    }
  }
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
  /* ── 조각 10_plan.js — 도안: 핸드아웃 귓속말 배부 · 페이즈 이벤트 · 프라이즈 · 에니그마 (GM) ── */
  /* 12-01 17:33 망령 「PC 별로 핸드아웃/비밀 설정해서 배부하기 쉽게. 페이즈 별로 일어날 이벤트 설정. 프라이즈. 혹은 에니그마.」 → 17:35 배부 = 시트에 넣기 + 귓속말 「둘 다」:
     이어 둔 세션 노트의 시노비 도안(kind sgplan · GM 만 읽는 문서 · 노트 js/sg_plan.js)을 GM 화면에서만 읽어 연다.
     핸드아웃은 그 닌자 자리에게만 가는 귓속말(S().addLog 'whisper' — 정보 넘기기와 같은 길)로 보낸다. 도안 글은 방 상태에 넣지 않는다(비밀이 새지 않게) */
  /* 12-18 망령 「도안에 시나리오 한개밖에 … +로 웹툴 쪽에서 도안 교체 기능도」: 노트 도안은 시나리오마다 문서 하나(id 'main' · 'p…').
     이 방에서 쓸 도안은 방 상태 battle.sg.plan(문서 id 만 — 글은 넣지 않는다). 없거나 지워졌으면 노트와 같은 차례의 첫 번째 */
  const planOrder = (a, b) => (a.id === 'main' ? -1 : b.id === 'main' ? 1 : (a.data.made || 0) - (b.data.made || 0));
  async function loadPlans() {
    const camp = await window.OM_NOTES.linked();
    if (!camp) throw new Error('이어 둔 세션 노트 캠페인이 없어요');
    const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['sgplan']);
    const all = docs.filter(d => d.kind === 'sgplan' && d.data).sort(planOrder);
    if (!all.length) throw new Error('세션 노트의 「시나리오 → 도안」을 먼저 저장해 주세요');
    return all;
  }
  const pickedPlan = all => all.find(d => d.id === meta().plan) || all[0];
  function planPickHtml(all, cur) {
    if (all.length < 2) return '';
    const options = all
      .map(
        (d, i) => `<option value="${esc(d.id)}" ${d.id === cur.id ? 'selected' : ''}>${esc(d.data.title || `제목 없는 시나리오 ${i + 1}`)}</option>`
      )
      .join('');
    return `<div class="sgb-actline"><span class="small">이 방에서 쓸 도안</span><select data-planpick title="세션 노트에 저장한 시나리오 중에서 골라요">${options}</select></div>`;
  }
  const planPhases = plan => [
    ['intro', '도입'],
    ...Array.from({ length: +plan.cycles || 3 }, (unused, i) => [`c${i + 1}`, `메인 · 사이클 ${i + 1}`]),
    ['climax', '클라이맥스'],
    ['epilogue', '에필로그']
  ];
  const planNowKey = () => (meta().climax ? 'climax' : `c${cycleNow()}`);
  function planHandHtml(plan) {
    const rows = chars()
      .filter(c => (plan.handouts || {})[c.id])
      .map(c => {
        const hand = plan.handouts[c.id];
        return `<div class="sgb-nin"><div class="sgb-ninhead">${faceHtml(c)}<b>${esc(c.name)}</b><span class="sgb-sp"></span><button type="button" class="btn xs pri" data-planhand="${esc(c.id)}" title="이 닌자 자리에게만 귓속말로 보내요">귓속말로 보내기</button></div>${hand.mission ? `<div class="sgb-ninfx pre"><b>사명</b> ${esc(hand.mission)}</div>` : ''}${hand.secret ? `<div class="sgb-ninfx pre"><b>비밀</b> ${esc(hand.secret)}</div>` : ''}</div>`;
      });
    return rows.join('') || '<div class="sgb-note">이 방에 불러온 닌자의 핸드아웃이 없어요.</div>';
  }
  function planEventsHtml(plan) {
    return planPhases(plan)
      .map(([key, name]) => {
        const events = (plan.events || {})[key] || [];
        const lines = events
          .map(
            (event, i) =>
              `<div class="sgb-actline"><span class="sgb-ninfx pre" style="flex:1"><b>${esc(event.n || '')}</b>${event.text ? ' — ' + esc(event.text) : ''}</span><button type="button" class="btn xs" data-planevent="${key}|${i}" title="일어날 일(이름)만 채팅에 내요 — GM 메모는 안 나가요">채팅에 내기</button></div>`
          )
          .join('');
        return `<div class="sgb-nin ${key === planNowKey() ? 'ougi' : ''}"><div class="sgb-ninhead"><b>${name}</b>${key === planNowKey() ? '<span class="sgb-tag ok">지금</span>' : ''}</div>${lines || '<div class="small muted">적어 둔 이벤트가 없어요</div>'}</div>`;
      })
      .join('');
  }
  /* 12-01 18:11 (514 개선점 7): 프라이즈 · 에니그마의 「가진 사람」을 이 창에서 바꾼다 — 도안 문서(sgplan · GM 만)에 적고,
     프라이즈는 닌자 소지품에도 옮긴다(앞 사람 것에서 빼고 새 사람에게 한 개) */
  function holderSelectHtml(listKey, i, holder) {
    const names = [''].concat(chars().map(c => c.name));
    const options = (names.includes(holder || '') ? names : names.concat(holder))
      .map(name => `<option value="${esc(name)}" ${name === (holder || '') ? 'selected' : ''}>${esc(name || '아무도 없음')}</option>`)
      .join('');
    return `<label class="sgb-hold">가진 사람<select data-planholder="${listKey}|${i}" title="지금 가진 사람">${options}</select></label>`;
  }
  async function setHolder(planId, plan, listKey, index, name) {
    const row = await freshRow(planId, plan, listKey, index);
    if (!row) return A().toast(PLAN_MOVED);
    const before = chars().find(c => c.name === row.holder);
    const after = chars().find(c => c.name === name);
    row.holder = name;
    await savePlan(planId, plan);
    if (listKey === 'prizes' && row.n) {
      const ops = [];
      if (before) ops.push([path(before.id, 'items'), withBasics(before.items).filter(it => it.n !== row.n)]);
      if (after)
        ops.push([
          path(after.id, 'items'),
          withBasics(after.items)
            .filter(it => it.n !== row.n)
            .concat({ n: row.n, c: 1 })
        ]);
      if (ops.length) await A().setMany(ops);
    }
    A().sysLog(`【${BOX_LABEL[listKey]}】 ${row.n || ''} — 가진 사람: ${name || '아무도 없음'}`, 'battle');
  }
  /* 12-23 망령 「프라이즈랑 에니그마도 추가비밀 … 공개 비공개(전체 비밀 추가비밀마다) … PC들한테 보여주는 기능」: 줄의 조각(이름 · 공개 글 / 비밀 / 추가 비밀마다)을
     「모두」는 채팅에, 닌자 한 명은 귓속말로 보낸다. 보여 준 사람은 도안에 적히고 세션 노트의 PL 화면(kind sgshow)에도 같이 뜬다 — 규칙은 노트 js/sg_db.js boxPieces · syncShown 한 벌 */
  async function savePlan(planId, plan) {
    const camp = await window.OM_NOTES.linked();
    const secret = noteSecret(camp.id);
    const kind = X().SHOW_KIND;
    await S().ntPut(camp.id, secret, 'sgplan', planId, plan, 'gm');
    const docs = await S().ntDocs(camp.id, secret, [kind]);
    await X().syncShown({
      planId,
      plan,
      have: docs.filter(d => d.kind === kind),
      put: (id, data, vis) => S().ntPut(camp.id, secret, kind, id, data, vis),
      del: id => S().ntDel(camp.id, secret, kind, id)
    });
  }
  const BOX_LABEL = { prizes: '프라이즈', enigmas: '에니그마' };
  function planPieceHtml(at, piece) {
    const people = [[X().SEEN_ALL, '모두']].concat(
      chars()
        .filter(c => c.side !== 'right')
        .map(c => [c.id, c.name])
    );
    const chips = people
      .map(([who, name]) => {
        const seen = X().seenBy(piece.to, who);
        const byAll = who !== X().SEEN_ALL && piece.to.includes(X().SEEN_ALL);
        return `<button type="button" class="sgb-chip ${seen ? 'seen' : ''}" ${byAll ? 'disabled' : ''} aria-pressed="${seen}" data-planpiece="${at}|${piece.key}|${esc(who)}" title="${seen ? '이미 보여 줬어요 — 누르면 세션 노트에서 다시 가려요(채팅에 나간 글은 남아요)' : '눌러서 보여 줘요'}">${seen ? '✓ ' : ''}${esc(name)}</button>`;
      })
      .join('');
    return `<div class="sgb-piece"><div class="sgb-ninfx pre"><b>${esc(piece.name)}</b> ${esc(piece.text)}</div><div class="sgb-pieceto"><span class="small muted">보여 주기</span>${chips}</div></div>`;
  }
  function planBoxHtml(plan, listKey) {
    return (plan[listKey] || [])
      .map((row, i) => {
        const pieces = X()
          .boxPieces(row)
          .filter(piece => piece.key === 'pub' || piece.text)
          .map(piece => planPieceHtml(`${listKey}|${i}`, piece))
          .join('');
        return `<div class="sgb-nin"><div class="sgb-ninhead"><b>${esc(row.n || '')}</b><span class="sgb-tag">${BOX_LABEL[listKey]}</span><span class="sgb-sp"></span>${holderSelectHtml(listKey, i, row.holder)}</div>${pieces}</div>`;
      })
      .join('');
  }
  const planBoxesHtml = plan => planBoxHtml(plan, 'prizes') + planBoxHtml(plan, 'enigmas');
  async function tellPiece(listKey, row, piece, who) {
    const title = `【${BOX_LABEL[listKey]}】 ${row.n || ''}${piece.key === 'pub' ? '' : ' — ' + piece.name}`;
    const text = title + (piece.text ? '\n' + piece.text : '');
    if (who === X().SEEN_ALL) return A().sysLog(text, 'battle');
    const name = (charOf(who) || {}).name || who;
    await S().addLog(A().ST.room, A().ST.secret, 'whisper', 'GM', { t: text, to: who, toName: name });
    A().toast(`${name}에게 귓속말로 보여 줬어요`);
  }
  /* 12-23 검토: 창을 열어 둔 사이 세션 노트에서 도안을 고쳤을 수 있다 — 적기 직전에 도안을 다시 읽어 그 위에 적는다(창이 들고 있던 옛 글로 덮지 않게).
     줄이 없어졌거나 다른 줄이 그 자리에 와 있으면 null */
  async function freshRow(planId, plan, listKey, i) {
    const name = ((plan[listKey] || [])[i] || {}).n;
    const now = (await loadPlans()).find(d => d.id === planId);
    if (!now) return null;
    for (const key of Object.keys(plan)) delete plan[key];
    Object.assign(plan, now.data);
    const row = (plan[listKey] || [])[i];
    return row && row.n === name ? row : null;
  }
  const PLAN_MOVED = '세션 노트에서 도안이 바뀌었어요 — 새 내용으로 다시 그렸으니 한 번 더 눌러 주세요';
  /* 12-23 검토: 비밀 · 추가 비밀은 한 번 누르면 채팅 · 귓속말로 나가 되돌릴 수 없다 — 처음 누르면 단추가 「한 번 더」로 바뀌고, 4초 안에 다시 눌러야 보낸다.
     이름 · 공개 글과 다시 가리기는 바로 한다. 보내도 되면 true */
  const ARM_MS = 4000;
  function armedPiece(button) {
    const key = button.dataset.planpiece.split('|')[2];
    if (key === 'pub' || button.getAttribute('aria-pressed') === 'true' || button.dataset.armed) return true;
    const label = button.textContent;
    button.dataset.armed = '1';
    button.classList.add('arm');
    button.textContent = `${label} — 한 번 더`;
    setTimeout(() => {
      delete button.dataset.armed;
      button.classList.remove('arm');
      button.textContent = label;
    }, ARM_MS);
    return false;
  }
  /* 도안에 먼저 적고(실패하면 채팅에도 안 나간다) 보낸다. 이미 보여 준 것을 누르면 거둔다 */
  async function togglePiece(planId, plan, at) {
    const [listKey, i, key, ...rest] = at.split('|');
    const who = rest.join('|');
    let row;
    try {
      row = await freshRow(planId, plan, listKey, +i);
    } catch (e) {
      return A().toast('도안을 다시 읽지 못했어요: ' + e.message);
    }
    const piece = row
      ? X()
          .boxPieces(row)
          .find(p => p.key === key)
      : null;
    if (!piece) return A().toast(PLAN_MOVED);
    const on = !piece.to.includes(who);
    const before = JSON.parse(JSON.stringify(row));
    X().showPiece(row, key, who, on);
    try {
      await savePlan(planId, plan);
    } catch (e) {
      plan[listKey][+i] = before;
      return A().toast('보여 주지 못했어요: ' + e.message);
    }
    if (on) return tellPiece(listKey, row, piece, who);
    A().toast('세션 노트에서 다시 가렸어요 — 채팅에 나간 글은 남아 있어요');
  }
  async function sendHandout(plan, id) {
    const c = charOf(id);
    const hand = (plan.handouts || {})[id];
    if (!c || !hand) return;
    const text = [hand.mission ? `사명 — ${hand.mission}` : '', hand.secret ? `비밀 — ${hand.secret}` : ''].filter(Boolean).join('\n');
    await S().addLog(A().ST.room, A().ST.secret, 'whisper', 'GM', { t: `【${c.name}의 핸드아웃】\n${text}`, to: id, toName: c.name });
    A().sysLog(`GM → ${c.name} : 핸드아웃을 건넸어요`, 'battle');
    A().toast(`${c.name}에게 핸드아웃을 귓속말로 보냈어요`);
  }
  async function openPlan() {
    if (!isGm()) return;
    let all;
    try {
      all = await loadPlans();
    } catch (e) {
      return A().toast(e.message);
    }
    const cur = pickedPlan(all);
    const plan = cur.data;
    /* 17:52 점검: 도안의 사이클 수와 방의 사이클 수가 다르면 맞추는 단추 */
    const cycleFix =
      (+plan.cycles || 3) !== cycleMax()
        ? `<div class="sgb-actline"><span class="small">도안은 ${+plan.cycles || 3}사이클, 이 방은 ${cycleMax()}사이클이에요.</span><button type="button" class="btn xs pri" data-plancycle="${+plan.cycles || 3}">방을 ${+plan.cycles || 3}사이클로 맞추기</button></div>`
        : '';
    const modal = A().openModal(
      `<div class="mhead"><h2>도안${plan.title ? ' — ' + esc(plan.title) : ''}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">GM 만 보는 창이에요. 고치기는 세션 노트의 「시나리오 → 도안」에서.</div>${planPickHtml(all, cur)}${cycleFix}${sumBlock('핸드아웃', planHandHtml(plan))}${sumBlock('페이즈 이벤트', planEventsHtml(plan))}${sumBlock('프라이즈 · 에니그마', `<div data-planboxes>${planBoxesHtml(plan)}</div>`)}`
    );
    modal.addEventListener('change', async e => {
      if (e.target.dataset.planpick != null) {
        A().closeModal();
        await A().set(['battle', 'sg', 'plan'], e.target.value);
        return openPlan();
      }
      if (!e.target.dataset.planholder) return;
      const [listKey, i] = e.target.dataset.planholder.split('|');
      setHolder(cur.id, plan, listKey, +i, e.target.value);
    });
    modal.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.planhand) return sendHandout(plan, b.dataset.planhand);
      if (b.dataset.plancycle) {
        A().closeModal();
        return A().set(['battle', 'sg', 'cycleMax'], +b.dataset.plancycle);
      }
      if (b.dataset.planevent) {
        const [key, index] = b.dataset.planevent.split('|');
        return A().sysLog(`【이벤트】 ${((plan.events || {})[key] || [])[+index].n || ''}`, 'battle');
      }
      if (!b.dataset.planpiece || !armedPiece(b)) return;
      const box = modal.querySelector('[data-planboxes]');
      box.inert = true;
      await togglePiece(cur.id, plan, b.dataset.planpiece);
      box.inert = false;
      box.innerHTML = planBoxesHtml(plan);
    });
  }
  /* ── 조각 10_sum.js — 참전 줄 · 한 장 요약 ── */
  /* 12-01 15:16 망령 「참전 인원의 상태를 플롯 아래쪽에 가로 1렬로 … UI도 좀 더 꾸며」 → 15:30 「요약은 아래쪽 카드가 아니라 왼쪽 자기 정보를 보는 용도 · 아래는 끝까지 공간을 쓰게 해서 정보를 더」:
     참전 줄 = 닌자마다 패(얼굴 · 이름 · 속도 · 생명력 여섯 칸 · 상태이상 이름 · 맺은 감정). 화면 너비를 다 쓴다. 내가 다루는 닌자의 패를 누르면 왼쪽 칸에 뜨고, 이미 떠 있는 패를 또 누르면 한 장 요약(15:55 망령 「본인 캐릭터는 클릭하면 한장 요약」) — 남의 패는 눌러도 아무 일 없음.
     그 닌자가 지금 눌러야 할 것(회피 · 사격전 분야 · 간파)이 있으면 패에 붉은 점. 한 장 요약은 왼쪽 칸의 「📜 한 장 요약」 — 내가 다루는 닌자만 */
  function miniHtml(c, nowId) {
    const able = canEdit(c.id);
    const state = c.dead
      ? '사망'
      : c.out
        ? '탈락'
        : phase() === 'plot'
          ? ready(c.id)
            ? '플롯 냄'
            : '플롯 중'
          : c.pos == null
            ? '대기'
            : `속도 ${c.pos}${c.acted ? ' · 행동 끝' : ''}`;
    const hens = (c.hencho || []).map(henChipHtml).join('');
    const feels = Object.entries(c.emo || {})
      .filter(([otherId]) => charOf(otherId))
      .map(([otherId, name]) => `<span class="sgb-emo">→ ${esc(charOf(otherId).name)} · ${esc(name)}</span>`)
      .join('');
    const urgent = able && panelHtml(c).includes('sgb-evade') ? '<i class="sgb-dot" title="눌러야 할 것이 있어요"></i>' : '';
    const head = `${faceHtml(c)}<span class="sgb-mininame"><b>${esc(c.name)}</b><small>${state}</small></span>${urgent}`;
    const main = able
      ? `<button type="button" class="sgb-minimain" ${c.id === nowId ? `data-sum="${esc(c.id)}" title="한 장 요약"` : `data-dock="${esc(c.id)}" title="왼쪽 칸에 띄워요"`}>${head}</button>`
      : `<div class="sgb-minimain">${head}</div>`;
    return `<div class="sgb-mini ${c.id === nowId ? 'on' : ''} ${c.out ? 'out' : ''} ${mine(c.id) ? 'mine' : ''} ${c.kind !== '닌자' ? 'npc' : ''}" ${able && c.id === nowId ? `data-cardsum="${esc(c.id)}"` : ''}>${main}${pipsHtml(c)}<div class="sgb-minilines">${hens}${feels}</div></div>`;
  }
  const sumBlock = (title, body) => (body ? `<h4 class="sgb-sumh">${title}</h4>${body}` : '');
  function sumCardHtml(kind, name, tag, metas, text, useButton, deco) {
    return `<div class="sgb-nin ${kind}" ${deco ? decoStyle(deco) : ''}><div class="sgb-ninhead">${deco ? decoLeadHtml(deco) : ''}<b>${esc(name || '')}</b>${deco ? decoSubHtml(deco) : ''}${tag ? `<span class="sgb-tag">${esc(tag)}</span>` : ''}${metas.filter(Boolean).map(metaHtml).join('')}${useButton ? `<span class="sgb-sp"></span>${useButton}` : ''}</div>${text ? `<div class="sgb-ninfx">${text}</div>` : ''}</div>`;
  }
  /* 한 장 요약은 내가 다루는 닌자만 연다(openSummary 가 막는다). 시트 자료도 서버가 내가 읽을 수 있는 문서만 준다(loadSheets) */
  /* 12-01 15:52 망령 「여기서 특기에 특기표를 보여줘야 하지 않을까 … 특기 / 인법+오의 / 배경은 탭을 따로」: 요약 아래쪽은 탭 셋(SUM_TABS) —
     특기 = 특기표(가진 특기 칠함 · 칸마다 목표값), 인법 · 오의, 배경. 사명은 탭 위에 늘 보인다 */
  const SUM_TABS = [
    ['skills', '특기'],
    ['arts', '인법 · 오의'],
    ['bg', '감정 · 배경']
  ];
  /* 12-01 16:38 망령 「배경탭은 감정/배경 합치자」: 맺은 · 받은 감정은 위 칸이 아니라 셋째 탭에 배경과 함께 */
  function sumSheetHtml(id, sheet, feels) {
    const useButton = tab =>
      `<button type="button" class="btn xs pri" data-act="${esc(id)}|${tab}" title="행동 창을 열어 상대 · 보정을 골라 써요">쓰기</button>`;
    const ninpoMetas = n => [`《${n.skill || '없음'}》`, `간격 ${n.range || '없음'}`, `코스트 ${n.cost || '없음'}`];
    const ninpo = (sheet.ninpo || [])
      .map(n => sumCardHtml(NINPO_KIND[n.type] || '', n.n, n.type, ninpoMetas(n), esc(n.fx || ''), useButton('ninpo')))
      .join('');
    const ougiMetas = o => [`《${o.skill || ''}》`, o.insight ? '간파 판정 필요' : ''];
    const ougi = (sheet.ougi || [])
      .map(o => sumCardHtml('ougi', `『${o.n}』`, o.fx, ougiMetas(o), ougiInfoHtml(o), useButton('ougi'), ougiDeco(o)))
      .join('');
    const background = (sheet.bg || []).map(b => sumCardHtml('', b.n, b.type, [], esc(b.fx || ''))).join('');
    const none = '<div class="sgb-note">읽을 수 있는 것이 없어요.</div>';
    const panes = { skills: skillTableHtml(id, ''), arts: ninpo + ougi || none, bg: sumBlock('감정', feels) + sumBlock('배경', background) || none };
    const mission = sheet.mission ? `<div class="sgb-ninfx pre">${esc(sheet.mission)}</div>` : '';
    const tabs = SUM_TABS.map(([key, label], i) => `<button type="button" class="${i ? '' : 'on'}" data-sumtab="${key}">${label}</button>`).join('');
    return `${sumBlock('사명', mission)}<div class="sgb-tabs sgb-sumtabs">${tabs}</div>${SUM_TABS.map(([key], i) => `<div class="sgb-pane" data-sumpane="${key}" ${i ? 'hidden' : ''}>${panes[key]}</div>`).join('')}`;
  }
  /* 12-01 16:42 망령 「감정 지우기는 아래쪽 카드에선 따로 필요 없지 싶고 대신 감정/배경 칸에서 감정의 종류 바꾸기는 있는 편이」:
     맺은 감정(→)은 요약의 「감정 · 배경」 탭에서 펼쳐 종류를 바꾸거나 지운다. 받은 감정(←)은 상대의 것이라 보기만 */
  function feelEditHtml(c, otherId, name) {
    const choices = EMOTIONS.map(pair =>
      pair
        .map(kind => `<button type="button" class="btn xs ${kind === name ? 'pri' : ''}" data-emoset="${esc(otherId)}|${kind}">${kind}</button>`)
        .join('')
    ).join('<i class="sgb-brk"></i>');
    return `<details class="sgb-emoedit"><summary class="sgb-emo">→ ${esc(charOf(otherId).name)} · ${esc(name)} <small>바꾸기</small></summary><div class="sgb-actline">${choices}<i class="sgb-brk"></i><button type="button" class="btn xs ghost" data-emoset="${esc(otherId)}|">감정 지우기</button></div></details>`;
  }
  /* 12-19 시노비 피드백 「감정을 추가하거나 바꾸는 건 세션노트에서만 … 웹툴에서도」: 판정 없이 감정을 바로 적는 칸 — 아직 감정이 없는 상대를 고르고 종류를 누른다(setFeel 과 같은 길).
     이미 맺은 감정은 위의 「바꾸기」로 */
  function feelAddHtml(c) {
    const others = chars().filter(t => t.id !== c.id && !(c.emo || {})[t.id]);
    if (!others.length) return '';
    const options = others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
    const choices = EMOTIONS.map(pair =>
      pair.map(kind => `<button type="button" class="btn xs" data-emoadd="${kind}">${kind}</button>`).join('')
    ).join('<i class="sgb-brk"></i>');
    return `<details class="sgb-emoedit"><summary class="sgb-emo">＋ 감정 적기 <small>판정 없이</small></summary><div class="sgb-actline"><select data-emotarget>${options}</select><i class="sgb-brk"></i>${choices}</div></details>`;
  }
  /* 시트 인물란에만 있는 감정(이 방에 없는 인물) — 보기만, 고치는 곳은 세션 노트 */
  function sheetFeelsHtml(c) {
    const names = chars().map(t => t.name);
    return ((sheetOf(c.id) || {}).persons || [])
      .filter(p => p.emo && p.n && !names.includes(p.n))
      .map(p => `<span class="sgb-emo note" title="세션 노트 시트 인물란">→ ${esc(p.n)} · ${esc(p.emo)} <small>시트</small></span>`);
  }
  function sumFeelHtml(c) {
    const gave = Object.entries(c.emo || {})
      .filter(([otherId]) => charOf(otherId))
      .map(([otherId, name]) => feelEditHtml(c, otherId, name));
    const got = chars()
      .filter(t => t.id !== c.id && (t.emo || {})[c.id])
      .map(t => `<span class="sgb-emo from">← ${esc(t.name)} · ${esc(t.emo[c.id])}</span>`);
    const body = gave.concat(sheetFeelsHtml(c), got).join('') + feelAddHtml(c);
    return body ? `<div class="sgb-emos">${body}</div>` : '';
  }
  async function setFeel(id, otherId, kind) {
    const c = charOf(id);
    const was = (c.emo || {})[otherId] || '없음';
    await A().set(path(id, 'emo', otherId), kind || null);
    noteFeel(id, charOf(otherId).name, kind);
    A().sysLog(`${c.name} — ${charOf(otherId).name}에 대한 감정: ${was} → ${kind || '지움'}`, 'battle');
    openSummary(id, 'bg');
  }
  /* 12-19 시노비 피드백 「세션노트에서 감정 추가해도 웹툴에서 확인되지 않는」: 시트를 읽으면 인물란의 감정을 방의 맺은 감정(emo)에 맞춘다 — 인물 이름이 방의 닌자 이름과 같을 때만.
     웹툴에서 맺거나 바꾼 감정은 시트에도 적히므로(noteFeel) 시트와 다르면 노트에서 고친 것 — 시트를 따른다. 시트 칸이 비어 있으면 방의 감정을 지우지 않는다. 고칠 수 있는 닌자만 */
  function feelsFromSheets() {
    return chars()
      .filter(c => canEdit(c.id))
      .flatMap(c =>
        ((sheetOf(c.id) || {}).persons || [])
          .map(p => [p, p.emo && chars().find(t => t.id !== c.id && t.name === (p.n || '').trim())])
          .filter(([p, other]) => other && (c.emo || {})[other.id] !== p.emo)
          .map(([p, other]) => [path(c.id, 'emo', other.id), p.emo])
      );
  }
  async function syncFeels() {
    const ops = feelsFromSheets();
    if (!ops.length) return;
    await A().setMany(ops);
    A().toast(`세션 노트 시트의 감정 ${ops.length}개를 받았어요`);
  }
  /* 12-01 16:42 망령 (요약 그림) 「여기서 회복 기능이나 소지품 소모도 있긴 해야 할듯」 · 16:43 「여기서도 인법 쓸 수 있게」:
     요약 머리 아래에 상태 패널(panelHtml — 생명력 칸 · 상태이상 · 소지품)을 그대로 두고, 인법 · 오의 카드마다 「쓰기」(행동 창을 그 탭으로 연다).
     단추는 플롯 화면과 같은 onClick 이 처리하고, 요약이 그대로 떠 있으면 바뀐 값으로 다시 그린다 */
  function openSummary(id, tabKey) {
    if (!canEdit(id)) return;
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const head = [sheet.school, sheet.sub, sheet.rank, sheet.cover, sheet.belief].filter(Boolean).map(metaHtml).join('');
    const face = `<span class="sgb-sumface" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}">${c.image ? '' : esc(initialOf(c))}</span>`;
    const modal = A().openModal(
      `<div class="sgb-sum"><div class="sgb-sumhead">${face}<div><h2>${esc(c.name)}</h2><div class="sgb-ninhead">${head}</div></div><span class="sgb-sp"></span><button class="btn ghost" data-x>닫기</button></div>${panelHtml(c)}${infoHtml(c)}${sumSheetHtml(id, sheet, sumFeelHtml(c))}</div>`
    );
    const showTab = key => {
      modal.querySelectorAll('[data-sumtab]').forEach(b => b.classList.toggle('on', b.dataset.sumtab === key));
      modal.querySelectorAll('[data-sumpane]').forEach(pane => (pane.hidden = pane.dataset.sumpane !== key));
    };
    let tabNow = tabKey || SUM_TABS[0][0];
    showTab(tabNow);
    if (!tabKey) refreshSummary(id, modal, () => tabNow);
    modal.addEventListener('click', e => {
      const feel = e.target.closest('[data-emoset]');
      if (feel) return setFeel(id, ...feel.dataset.emoset.split('|'));
      const add = e.target.closest('[data-emoadd]');
      if (add) return setFeel(id, modal.querySelector('[data-emotarget]').value, add.dataset.emoadd);
      const tab = e.target.closest('[data-sumtab]');
      if (tab) return showTab((tabNow = tab.dataset.sumtab));
      if (!e.target.closest('button') || e.target.closest('[data-x]')) return;
      onClick(e);
      setTimeout(() => modal.isConnected && modal.querySelector('.sgb-sum') && openSummary(id, tabNow), 400);
    });
  }
  /* 12-19 시노비 피드백: 한 장 요약을 열 때 시트를 다시 읽는다 — 노트에서 고친 감정 · 인물란이 페이지를 새로 열지 않아도 보이게. 바뀐 것이 있을 때만 다시 그린다 */
  async function refreshSummary(id, modal, tabOf) {
    const before = JSON.stringify([sheetOf(id), charOf(id).emo]);
    await loadSheets(true);
    const after = JSON.stringify([sheetOf(id), (charOf(id) || {}).emo]);
    if (before !== after && modal.isConnected && modal.querySelector('.sgb-sum')) openSummary(id, tabOf());
  }
  /* ── 조각 10_tabs.js — 시노비 방의 시트 탭 · 전투 기록(전당 자리) ── */
  /* 12-13 (웹툴 피드백) 「시트 탭도 푸키먼의 기능이 그대로 — 남긴다면 별도로 시노비 쪽에 연동해서」: 시노비 방의 시트 탭 = 방에 들어온 닌자들.
     카드 = 얼굴 · 이름 · 공개된 유파 · 계급 · 남은 생명력. 내가 다루는 닌자는 「한 장 요약」, 모두 「세션 노트」(노트의 공개 설정대로 보인다). GM 은 「닌자 불러오기」.
     app.js 의 SYS_TABS 가 시트 · 전당 탭을 이 두 화면으로 바꿔 그린다 */
  const TABS = { camp: '', asked: false, synced: false };
  function noteCamp(after) {
    if (TABS.camp || TABS.asked) return TABS.camp;
    TABS.asked = true;
    window.OM_NOTES.linked().then(
      camp => {
        TABS.camp = (camp && camp.id) || '';
        if (TABS.camp) after();
      },
      () => {}
    );
    return '';
  }
  function noteHref(c) {
    if (!TABS.camp) return '';
    return `${window.OM_NOTES.NOTES_URL}#c=${encodeURIComponent(TABS.camp)}&v=${c.side === 'right' ? 'sgnpc' : 'sgpc'}`;
  }
  function sheetCardHtml(c) {
    const sheet = sheetOf(c.id) || {};
    const metas = [sheet.school, sheet.rank].filter(Boolean).map(metaHtml).join('');
    const fallen = c.dead || c.out;
    const state = sgStateHtml({ dead: c.dead, out: c.out, left: lifeLeft(c) });
    const href = noteHref(c);
    const sum = canEdit(c.id) ? `<button type="button" class="btn xs" data-tsum="${esc(c.id)}">한 장 요약</button>` : '';
    const stands = canEdit(c.id)
      ? `<button type="button" class="btn xs" data-tstand="${esc(c.id)}">표정 · 스탠딩 ${(((battle().trainers || {})[c.id] || {}).stands || []).length}</button>`
      : '';
    const note = href ? `<a class="btn xs ghost" href="${esc(href)}" target="_blank" rel="noopener">세션 노트</a>` : '';
    const npc = c.side === 'right' ? '<small class="sgb-npctag">NPC</small>' : '';
    const hide =
      isGm() && c.side === 'right'
        ? `<button type="button" class="btn xs ghost" data-thide="${esc(c.id)}" title="방 상태에서 빼서 GM 만 읽는 곳에 둬요 — 「등장」하면 지금 모습 그대로 돌아와요">PL 에게 숨기기</button>`
        : '';
    return `<div class="sgb-shcard ${fallen ? 'off' : ''} ${c.side === 'right' ? 'npc' : ''}">${sgFace(c, 'lg')}<div class="sgb-shinfo"><b>${esc(c.name)}${npc}</b><div class="sgb-ninhead">${metas}</div>${state}</div><div class="sgb-shbtns">${sum}${stands}${note}${hide}</div></div>`;
  }
  function renderSheets(el) {
    const before = SHEETS.key;
    loadSheets().then(() => SHEETS.key !== before && el.isConnected && renderSheets(el));
    if (!TABS.synced) {
      TABS.synced = true;
      syncStands().then(
        n => n && A().toast(`세션 노트의 스탠딩을 닌자 ${n}명에 받았어요`),
        () => {}
      );
    }
    noteCamp(() => el.isConnected && renderSheets(el));
    if (isGm() && HIDE.room !== A().ST.room && !HIDE.loading)
      hiddenNinjas().then(
        () => el.isConnected && renderSheets(el),
        () => {}
      );
    const L = chars();
    const db = TABS.camp
      ? `<a class="btn sm ghost" href="${esc(`${window.OM_NOTES.NOTES_URL}#c=${encodeURIComponent(TABS.camp)}&v=sgdb`)}" target="_blank" rel="noopener">시노비 DB</a>`
      : '';
    const load = db + (isGm() ? '<button type="button" class="btn sm" data-tload>닌자 불러오기</button>' : '');
    const empty = `<div class="empty">${isGm() ? '아직 방에 닌자가 없어요 — 「닌자 불러오기」로 세션 노트의 닌자 시트를 받아요.' : '아직 방에 닌자가 없어요 — GM 이 닌자를 불러오면 여기에 나와요.'}</div>`;
    const head = sgTabHeadHtml(
      'shuriken',
      '닌자 시트',
      '시트 고치기 · 공개 설정은 세션 노트에서 해요. 다른 닌자는 공개로 둔 것만 보여요.',
      `<span class="sgb-tabbtns">${load}</span>`
    );
    el.innerHTML = `<div class="sgb-tab sgb-scroll">${head}${L.length ? `<div class="sgb-shgrid">${L.map(sheetCardHtml).join('')}</div>` : empty}${hiddenSectionHtml()}</div>`;
    el.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tsum) openSummary(b.dataset.tsum);
      if (b.dataset.tstand) window.OM_RP_UI.openStands(b.dataset.tstand);
      if (b.dataset.tload != null) openLoad();
      if (b.dataset.thide) hideNinja(b.dataset.thide);
      if (b.dataset.tshow) showNinja(b.dataset.tshow);
    };
  }
  /* 12-13 (웹툴 피드백) 「전당 … 시노비가미에서는 삭제해도 될 듯 · 혹은 전투 결과 정리용으로 바꾸는 것도」 → 망령 「전투 결과 정리용으로 바꾸기」:
     「전투 끝」을 누르면 battle.sg.hall 에 한 줄 — 사이클 · 라운드 · 전장 · 닌자마다 남은 생명력 · 탈락 · 사망(최근 HALL_MAX 개). GM 은 메모를 달고 지울 수 있다 */
  const HALL_MAX = 40;
  function hallEntry() {
    return {
      t: Date.now(),
      cycle: cycleNow(),
      round: round(),
      field: meta().field || '평지',
      ninjas: chars().map(c => ({
        id: c.id,
        name: c.name,
        image: c.image || '',
        npc: c.side === 'right',
        left: lifeLeft(c),
        dead: !!c.dead,
        out: !!c.out
      })),
      memo: ''
    };
  }
  async function recordHall() {
    if (!chars().length) return;
    await A().set(['battle', 'sg', 'hall'], (meta().hall || []).concat(hallEntry()).slice(-HALL_MAX));
    const fallen = chars().filter(c => c.dead || c.out);
    await noteCycle({
      kind: 'end',
      text: `전투 끝 — ${fallen.length ? fallen.map(c => c.name + (c.dead ? ' 사망' : ' 탈락')).join(' · ') : '탈락 없음'} (전투 기록 탭)`
    });
    for (const row of battleTallyRows()) await noteCycle(row);
    await A().set(['battle', 'sg', 'btally'], null);
  }
  /* 12-15 망령 「이미지도 좀 넣고 아이콘도 넣고 … 닌자 테마로」: 전투 기록 카드 — 전장 그림 띠 · 닌자 얼굴 카드(생명력 점 · 탈락 · 사망 낙관) */
  function hallNinjaHtml(n) {
    const off = n.dead || n.out;
    return `<span class="sgb-hallnin ${off ? 'off' : ''} ${n.npc ? 'npc' : ''}">${sgFace(n, 'sm')}<span><b>${esc(n.name)}</b>${n.npc ? '<small>NPC</small>' : ''}${sgStateHtml(n)}</span></span>`;
  }
  function hallCardHtml(h, index) {
    const when = new Date(h.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const memo = isGm()
      ? `<textarea rows="2" data-hmemo="${index}" placeholder="메모 — 승패 · 무엇을 걸고 싸웠는지">${esc(h.memo || '')}</textarea>`
      : h.memo
        ? `<div class="small pre sgb-hallmemo">${esc(h.memo)}</div>`
        : '';
    const del = isGm() ? `<button type="button" class="btn xs ghost danger" data-hdelrow="${index}" aria-label="이 기록 지우기">×</button>` : '';
    const fx = FIELD_FX[h.field] || {};
    const art = fx.bg ? ` style="--cycbg:url('${cssu(fx.bg)}')"` : '';
    const field = `<span class="sgb-cyckind">${sgIcon('pin')}${esc(h.field)}</span>`;
    const head = `<div class="sgb-cycbanner ${fx.bg ? 'art' : ''}"${art}><span class="sgb-ava gm">${sgIcon('swords')}</span><div class="sgb-cyctitle"><b>사이클 ${h.cycle} · ${h.round}라운드</b><span class="row">${field}<span class="sgb-cyckind">${esc(when)}</span></span></div>${del}</div>`;
    return `<div class="sgb-hallcard">${head}<div class="sgb-hallnins">${(h.ninjas || []).map(hallNinjaHtml).join('')}</div>${memo}</div>`;
  }
  function setHallMemo(index, memo) {
    return A().set(
      ['battle', 'sg', 'hall'],
      (meta().hall || []).map((h, i) => (i === index ? Object.assign({}, h, { memo }) : h))
    );
  }
  function renderHall(el) {
    /* 메모를 적는 동안에는 다시 그리지 않는다(다른 사람의 신호로 적던 글이 사라지지 않게) */
    const typing = document.activeElement;
    if (typing && typing.dataset && typing.dataset.hmemo != null && el.contains(typing)) return;
    const L = meta().hall || [];
    const body = L.length
      ? L.map((h, i) => [h, i])
          .reverse()
          .map(([h, i]) => hallCardHtml(h, i))
          .join('')
      : `<div class="sgb-cycempty big">${sgIcon('swords')}아직 남은 전투가 없어요 — 플롯 화면에서 「전투 끝」을 누르면 여기에 남아요.</div>`;
    const head = sgTabHeadHtml('swords', '전투 기록', `「전투 끝」마다 한 장 — 남은 생명력 · 탈락 · 사망 (최근 ${HALL_MAX}번까지)`);
    el.innerHTML = `<div class="sgb-tab sgb-scroll">${head}${body}</div>`;
    el.onclick = e => {
      const b = e.target.closest('[data-hdelrow]');
      if (!b) return;
      A()
        .askOk('이 전투 기록을 지울까요?', '지우기', '그만')
        .then(
          yes =>
            yes &&
            A().set(
              ['battle', 'sg', 'hall'],
              (meta().hall || []).filter((_, i) => i !== +b.dataset.hdelrow)
            )
        );
    };
    el.onchange = e => {
      const t = e.target;
      if (t.dataset.hmemo != null) setHallMemo(+t.dataset.hmemo, t.value);
    };
  }
  /* ── 조각 11_events.js — render · 누르기 ── */
  function render(el) {
    if (!el.querySelector(':scope > .sgb')) {
      el.innerHTML = `<div class="sgb"><div class="sgb-bar"></div><div class="sgb-spk"></div><div class="sgb-main"><div class="sgb-side"></div><div class="sgb-area"><div class="sgb-cols">${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<div class="sgb-col sgc${n}"><b>${n}</b></div>`).join('')}</div><div class="sgb-saybox"></div><div class="sgb-wait">플롯 전 대기</div></div></div><div class="sgb-row"></div><div class="sgb-plots"></div></div>`;
      ROOT = el.querySelector('.sgb');
      ROOT.addEventListener('click', onClick);
      ROOT.addEventListener('change', onChange);
      ROOT.addEventListener('input', onInput);
    }
    draw();
    loadMine();
    if (isGm()) loadSceneTables(false);
    if (!X())
      A()
        .ensure('sgdb')
        .then(draw, () => {});
  }

  /* ----- 누르기 ----- */
  /* 12-01 16:38 망령 「포트 말고 뭐 빈칸 아무거나 클릭해도 한장 요약 가게」: 내 닌자 카드는 단추가 아닌 빈 곳을 눌러도 요약이 열린다(상태이상 칩은 말풍선이라 뺀다) */
  /* 12-01 17:03 망령 「GM은 토큰을 클릭하는걸로 화자를 바꿀 수 있으면」: 플롯 칸의 토큰을 누르면 그 닌자(같은 이름의 인물 화자)로 말한다 — GM 만 */
  function speakAs(id) {
    const c = charOf(id);
    if (!c || !isGm()) return;
    window.OM_RP_UI.setSpeaker('npc:' + c.name, ROOT);
    A().toast(`화자: ${c.name}`);
  }
  /* 12-13 (웹툴 피드백) 「씬 오픈 옆에 있는 굴림/대화 버튼을 눌러도 반응이 없네요」: RP 아래 띠의 굴림 · 대화는 포켓몬 트레이너를 찾다 아무것도 못 했다.
     내 닌자 = 앉은 자리의 닌자, GM 은 지금 화자로 고른 닌자. 굴림 = 그 닌자의 판정 창, 대화 = 그 닌자로 말하기(채팅 칸에 초점) */
  function myNinja() {
    if (A().ST.seat && charOf(A().ST.seat)) return charOf(A().ST.seat);
    if (!isGm()) return null;
    const as = String(A().ST.chatAs || '');
    return chars().find(c => as === 'npc:' + c.name || as === 'as:' + c.name) || null;
  }
  function rpAct(k) {
    const c = myNinja();
    if (!c)
      return A().toast(
        isGm() ? '화자를 닌자로 고르거나, 닌자 카드의 「판정」을 눌러요' : '내 닌자가 아직 방에 없어요 — GM 에게 닌자 불러오기를 부탁해요'
      );
    if (k === 'roll') return openJudge(c.id);
    if (isGm()) return window.OM_RP_UI.speakAs('npc:' + c.name);
    const ci = document.getElementById('chatIn');
    if (ci) ci.focus({ preventScroll: true });
    return A().toast(`${c.name}(으)로 말해요`);
  }
  function clickCard(e) {
    const token = e.target.closest('.sgb-tk');
    if (token) return speakAs(token.dataset.id);
    const card = e.target.closest('[data-cardsum]');
    if (card && !e.target.closest('.sgb-hen')) openSummary(card.dataset.cardsum);
  }
  function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return clickCard(e);
    const D = b.dataset;
    if (D.load != null) return openLoad();
    if (D.reveal != null) return reveal();
    if (D.rend != null) return roundEnd();
    if (D.next != null) return nextRound(false);
    if (D.heldgo != null) return releaseHeld();
    if (D.heldlist != null) return openHeld();
    if (D.roundpick != null) return openRound();
    if (D.hand) return openHand(D.hand);
    if (D.acted) return setActed(D.acted, !charOf(D.acted).acted);
    if (D.planopen != null) return openPlan();
    if (D.epilogue != null) return openEpilogue();
    if (D.cyclepick != null) return openCycle();
    if (D.sceneowner != null) return openSceneOwner();
    if (D.sceneend != null) return endScene();
    if (D.scenepick != null) return openScenePicker();
    if (D.sum) return openSummary(D.sum);
    if (D.judgeopen) return openJudge(D.judgeopen);
    if (D.henpick) return openHenPicker(D.henpick);
    if (D.dock) {
      ACT_VIEW.dockId = D.dock;
      return draw();
    }
    if (D.fieldpick != null) return openFieldPicker();
    if (D.regpick != null) return nextReg();
    if (D.yoma) return openYoma(D.yoma);
    if (D.control) return openControl(D.control);
    if (D.boss) return nextBoss(D.boss);
    if (D.waveoff) return clearWave(D.waveoff);
    if (D.waveout) return waveDropOut(D.waveout);
    if (D.waveskip) return toggleWaveSkip(D.waveskip);
    if (D.selfhurt) return openSelfHurt(D.selfhurt);
    if (D.hurtcancel) return cancelHurt(...D.hurtcancel.split('|'));
    if (D.modpick) return openModPicker(D.modpick);
    if (D.moddel) return clearJudgeMod(...D.moddel.split('|'));
    if (D.infodel) return dropInfo(...D.infodel.split('|'));
    if (D.recall) return openRecall(D.recall);
    if (D.emopick) {
      const [id, name] = D.emopick.split('|');
      return pickEmotion(id, name);
    }
    if (D.stagemod) {
      const [id, step] = D.stagemod.split('|');
      return giveStageMod(id, +step);
    }
    if (D.emomod) {
      const [id, otherId] = D.emomod.split('|');
      return sendEmoMod(id, otherId);
    }
    if (D.act) return loadMods().then(() => openAct(...D.act.split('|')));
    if (D.evade) return evade(D.evade, (b.parentElement.querySelector('[data-evademod]') || {}).value);
    if (D.shot) return openShot(D.shot);
    if (D.hurt) return openHurt(D.hurt);
    if (D.fall) return charOf(D.fall).lastStrike ? loadMods().then(() => openAct(D.fall, 'ninpo')) : openFall(D.fall);
    if (D.break) return breakOugi(D.break);
    if (D.insight) return insight(D.insight);
    if (D.ougigo != null) {
      const now = meta().ougiNow;
      return A()
        .setMany(ougiNextOps())
        .then(() => ougiEffect(now));
    }
    if (D.ougidrop != null) return dropOugiWait();
    if (D.end != null)
      return A()
        .askOk('전투를 끝낼까요? 라운드와 속도 칸이 처음으로 돌아가요.', '전투 끝', '그만')
        .then(yes => yes && nextRound(true));
    if (D.ghostdel) return dropExtraPlot(D.ghostdel);
    if (D.plotx) {
      const [id, n] = D.plotx.split('|');
      return addExtraPlot(id, +n);
    }
    if (D.plotxdel) {
      const [id, index] = D.plotxdel.split('|');
      return dropExtraPick(id, +index);
    }
    if (D.plot) {
      const [id, n] = D.plot.split('|');
      MY.plots[id] = +n;
      return draw();
    }
    if (D.plotgo) return ready(D.plotgo) ? A().set(['ready', D.plotgo], null) : submitPlot(D.plotgo);
    /* 12-01 19:20 망령 「부위 대미지 입었을 때랑 회복했을 때 로그가 나왔으면」: 칸을 손으로 눌러 바꾼 것도 기록에 남긴다(자동으로 든 대미지 · 병량환은 원래 남는다) */
    if (D.life) {
      const [id, f] = D.life.split('|');
      const c = chars().find(x => x.id === id);
      const back = (c.life || {})[f] === false;
      A().sysLog(`${c.name} — ${f} ${back ? '회복' : '잃음'} (칸을 눌러 바꿈)`, 'battle');
      return A().set(path(id, 'life', f), back ? null : false);
    }
    if (D.exlost) {
      const [id, i] = D.exlost.split('|');
      const c = chars().find(x => x.id === id);
      const lost = +c.exLost || 0;
      const back = +i >= (+c.ex || 0) - lost;
      A().sysLog(`${c.name} — 추가 생명력 1 ${back ? '회복' : '잃음'} (칸을 눌러 바꿈)`, 'battle');
      return A().set(path(id, 'exLost'), back ? lost - 1 : lost + 1);
    }
    if (D.heninfo != null) {
      const d = henOf(D.heninfo);
      return A().toast(`${d.icon || ''} ${D.heninfo} — ${d.fx || '효과 글이 없어요'}${d.cure ? ` (회복 《${d.cure}》)` : ''}`);
    }
    if (D.hdel) {
      const [id, index] = D.hdel.split('|');
      return removeHencho(id, +index);
    }
    if (D.item) return changeItem(...D.item.split('|'));
    if (D.itemuse) return useItem(...D.itemuse.split('|'));
    if (D.itemadd) return openItemAdd(D.itemadd);
    if (D.cardshow) {
      const c = chars().find(x => x.id === D.cardshow);
      return A().set(path(D.cardshow, 'card'), CARD_ORDER[(CARD_ORDER.indexOf(c.card || '') + 1) % CARD_ORDER.length] || null);
    }
    if (D.size) {
      const c = chars().find(x => x.id === D.size);
      return A().set(path(D.size, 'size'), SIZE_ORDER[(SIZE_ORDER.indexOf(c.size || '') + 1) % SIZE_ORDER.length] || null);
    }
    if (D.bench) return toggleBench(D.bench);
    if (D.out) {
      const c = chars().find(x => x.id === D.out);
      A().setMany([
        [path(D.out, 'out'), !c.out],
        [path(D.out, 'dead'), null],
        [path(D.out, 'lastStrike'), null],
        ...(c.out ? [] : followerOutOps(D.out))
      ]);
      return A().sysLog(`${c.name} — ${c.out ? '전투에 복귀' : '탈락'}`, 'battle');
    }
    if (D.rm)
      return A()
        .askOk('이 닌자를 방에서 뺄까요?', '빼기', '그만')
        .then(yes => yes && A().set(['battle', 'trainers', D.rm], null));
  }
  function onChange(e) {
    const t = e.target;
    const D = t.dataset;
    if (D.pos != null) return movePlot(D.pos, t.value === '' ? null : +t.value);
  }
  function onInput(e) {
    const D = e.target.dataset;
    if (D.plotxnote == null) return;
    const [id, index] = D.plotxnote.split('|');
    noteExtraPick(id, +index, e.target.value);
  }

  if (window.OM_APP) bindTokenDrag();
  return {
    render,
    afterUndo,
    rpBar,
    myScene,
    logCard,
    seatNinjas,
    ninjaEntry,
    pullStands,
    syncStands,
    watchAsks,
    rpAct,
    renderSheets,
    renderHall,
    renderCycles
  };
})();
/* 12-14 전체 검토: 채팅 창이 이 모듈보다 먼저 그려지면(새로고침 직후) 판정 줄이 카드가 아니라 글로만 나왔다 — 모듈이 오면 한 번 다시 그린다 */
if (window.OM_APP && window.OM_APP.relog && window.OM_APP.ST.room) window.OM_APP.relog();
