/* 휴식 규칙 한 벌 — 01-03 망령 「단계에 따른 회복 요소도 여러모로 수정하기 편하게 해둬. 그리고 저거 전부란거야? 선택제가 아니라?」
   웹툴(휴식 창 · 스킬 체크 「휴식」 탭)과 세션 노트(설정 탭)가 이 파일을 그대로 불러 쓴다. 화면을 모르는 셈 + 고치는 칸(mount).
   회복 요소마다 「안 함 · 늘 받음 · 고르기」, 단계마다 「몇 개 고르나」(n). 고르는 것은 일행이 함께 고른 것만 받는다(rest_ui.js).
   저장하는 것은 「기본과 다른 칸」뿐이다: 웹툴 skill.rest · 세션 노트 캠페인 설정 restr(글 한 줄). 모양은 css/rest_rule.css */
window.OM_RESTRULE = (() => {
  /* 11-12 03:31 망령: 짧은 휴식 없앰 (옛 short 는 mid 로 읽는다) */
  const STAGES = [
    ['long', '긴 휴식', '던전 밖에서 푹'],
    ['mid', '중간 휴식', '휴식처에서'],
    ['breath', '숨돌리기', '배틀 뒤 잠깐']
  ];
  const range = (lo, hi, word) => Array.from({ length: hi - lo + 1 }, (_, i) => [String(lo + i), word(lo + i)]);
  const HP = [
    ['1/8', '1/8'],
    ['1/4', '1/4'],
    ['1/3', '1/3'],
    ['1/2', '1/2'],
    ['2/3', '2/3'],
    ['3/4', '3/4'],
    ['full', '가득']
  ];
  /* 01-04 망령 「치유도 전원 말고 인원수 설정할 수 있게 · 4식 6령도 인당 1개 뭐 이런식으로도」: 몫을 세는 법 한 벌 —
     'all' 전부(전원) · 'e2' 트레이너마다 2 · '2' 일행 합쳐 2. 읽는 곳은 share 하나 */
  const quota = (unit, each, party, whole) => [
    ['all', whole],
    ...range(1, each, n => `트레이너마다 ${n}${unit}`).map(([v, t]) => ['e' + v, t]),
    ...range(1, party, n => `일행 합쳐 ${n}${unit}`)
  ];
  const ORDERS = quota('개', 6, 12, '전부');
  const MONS = quota('체', 3, 12, '일행 전원');
  const WHO = quota('명', 0, 6, '일행 전원');
  const quotaWord = (v, list) => (list.find(o => o[0] === v) || ['', v])[1];
  const EACH = [...range(1, 9, n => `트레이너마다 ${n}회`), ['all', '전부']];
  /* 회복 요소: k 열쇠 · n 이름 · f 고르는 칸 [[칸, 고를 것들]] · say 무엇을 받는지 (칸 값 → 글) */
  const ITEMS = [
    {
      k: 'hp',
      n: 'HP 회복',
      f: [
        ['hp', HP],
        [
          'one',
          [
            ['0', '일행 전원'],
            ['1', '트레이너마다 가장 다친 1체']
          ]
        ]
      ],
      say: s => `${s.one === '1' ? '트레이너마다 가장 다친 1체' : '일행 전원'} HP ${s.hp === 'full' ? '가득' : '+' + s.hp}`
    },
    {
      k: 'revive',
      n: '빈사 일으키기',
      f: [['revhp', [['1', 'HP 1로'], ...HP.map(([v, t]) => [v, v === 'full' ? 'HP 가득으로' : `HP ${t}로`])]]],
      say: s => `빈사 포켓몬이 HP ${s.revhp === 'full' ? '가득' : s.revhp}${s.revhp === 'full' ? ' 차서' : '로'} 일어난다`
    },
    { k: 'ab', n: '상태 이상 치유', f: [['ab', MONS]], say: s => `${quotaWord(s.ab, MONS)} 독 · 화상 · 마비 · 잠듦 · 얼음 치유` },
    { k: 'sp', n: '상태 변화 치유', f: [['sp', MONS]], say: s => `${quotaWord(s.sp, MONS)} 혼란 같은 상태 변화 해제` },
    {
      k: 'item',
      n: '소지품 다시 끼기',
      f: [['item', MONS]],
      say: s => `${quotaWord(s.item, MONS)} 다 쓴 소지품을 다시 낀다`
    },
    { k: 'o4', n: '4식 회복', f: [['o4', ORDERS]], say: s => `4식 ${quotaWord(s.o4, ORDERS)} 회복` },
    { k: 'o6', n: '6령 회복', f: [['o6', ORDERS]], say: s => `6령 ${quotaWord(s.o6, ORDERS)} 회복` },
    {
      k: 'pk',
      n: '포켓몬 포텐셜 횟수',
      f: [['pk', EACH]],
      say: s => `포켓몬의 【N/시】 ${s.pk === 'all' ? '전부' : `트레이너마다 +${s.pk}`}`
    },
    { k: 'tr', n: '『고유』 횟수', f: [['tr', EACH]], say: s => `트레이너의 『고유』 ${s.tr === 'all' ? '전부' : `+${s.tr}`}` },
    { k: 'inou', n: '초상 능력 횟수', f: [], say: () => '초상 능력을 다시 쓸 수 있다' },
    {
      k: 'inj',
      n: '트레이너 부상',
      f: [
        [
          'inj',
          [
            ['1', '1단계'],
            ['2', '2단계'],
            ['3', '전부']
          ]
        ],
        ['injw', WHO]
      ],
      say: s => `${quotaWord(s.injw, WHO)} 부상 ${s.inj === '3' ? '전부' : s.inj + '단계'} 회복`
    },
    {
      k: 'card',
      n: '은열쇠 카드',
      f: [['card', [...range(1, 5, n => `${n}장 뽑기`), ['reset', '섞고 다시 뽑기']]]],
      say: s => (s.card === 'reset' ? '손패를 섞고 다시 뽑는다' : `카드를 ${s.card}장씩 뽑는다`)
    },
    { k: 'x1', n: '직접 적기 1', f: [['x1', null]], say: s => s.x1 },
    { k: 'x2', n: '직접 적기 2', f: [['x2', null]], say: s => s.x2 }
  ];
  const MODES = [
    ['off', '안 함'],
    ['all', '늘 받음'],
    ['pick', '고르기']
  ];
  const AMOUNT = {
    hp: '1/4',
    one: '0',
    revhp: '1',
    ab: 'all',
    sp: 'all',
    item: 'all',
    injw: 'all',
    o4: '1',
    o6: '1',
    pk: '1',
    tr: '1',
    inj: '1',
    card: '1',
    x1: '',
    x2: ''
  };
  const stageBase = (n, all, pick, amount) => {
    const on = {};
    for (const { k } of ITEMS) on[k] = all.includes(k) ? 'all' : pick.includes(k) ? 'pick' : 'off';
    return Object.assign({}, AMOUNT, amount, { n, on });
  };
  /* 기본값. 긴 휴식 = 전부 (10-29 부상 2단계) · 숨돌리기 = HP 1/4(트레이너마다 1체)와 빈사 HP 1 (11-05 03:16 · 03:30 망령), 둘 다 고를 것이 없다.
     01-03 망령 「선택제」: 중간 휴식은 HP 1/2 · 빈사 1/4 만 늘 받고, 전에 한꺼번에 주던 나머지 아홉 가지(양은 10-28 망령이 정한 그대로)에서 넷을 고른다.
     01-04 망령 「중간 휴식에서 소지품을 다시 낄 수 있게」: 고르기에 소지품이 더해져 열 가지 */
  const BASE = {
    long: stageBase(0, ['hp', 'revive', 'ab', 'sp', 'item', 'o4', 'o6', 'pk', 'tr', 'inou', 'inj', 'card'], [], {
      hp: 'full',
      revhp: 'full',
      o4: 'all',
      o6: 'all',
      pk: 'all',
      tr: 'all',
      inj: '2',
      card: 'reset'
    }),
    mid: stageBase(4, ['hp', 'revive'], ['ab', 'sp', 'item', 'o4', 'o6', 'pk', 'tr', 'inou', 'inj', 'card'], {
      hp: '1/2',
      revhp: '1/4',
      o4: '2',
      o6: '3',
      card: '2'
    }),
    breath: stageBase(0, ['hp', 'revive'], [], { one: '1' })
  };
  const FIELDS = ITEMS.flatMap(it => it.f.map(([key, list]) => [key, list]));
  const MAX_TEXT = 60;
  const FRACTION = /^(\d+\/\d+|\d+|full)$/;
  const allowed = (key, list, v) => {
    if (!list) return true;
    return list.some(o => o[0] === v) || ((key === 'hp' || key === 'revhp') && FRACTION.test(v));
  };

  function parse(x) {
    if (typeof x !== 'string') return x && typeof x === 'object' ? x : null;
    try {
      return JSON.parse(x);
    } catch (e) {
      return null;
    }
  }
  /* 01-03 전에 저장한 모양(켬/끔 칸이 단계마다 통째로 — cure_ab · ord_po …)을 지금 칸으로 옮겨 읽는다. 켜 둔 것은 기본 방식(늘/고르기)을 따른다 */
  function fromOld(x, base) {
    const has = v => v != null && v !== '' && String(v) !== '0';
    const all = x.ord_n === 'all';
    const got = {
      hp: [has(x.hp), { hp: x.hp, one: +x.hp_one ? '1' : '0' }],
      revive: [+x.revive, { revhp: x.revive_hp }],
      ab: [+x.cure_ab, {}],
      sp: [+x.cure_sp, {}],
      o4: [all || +x.ord_po, { o4: all ? 'all' : x.ord_po }],
      o6: [all || +x.ord_pc, { o6: all ? 'all' : x.ord_pc }],
      pk: [has(x.pot_pk_n), { pk: x.pot_pk_n }],
      tr: [has(x.pot_tr_n), { tr: x.pot_tr_n }],
      inou: [+x.inou, {}],
      inj: [+x.inj_n, { inj: x.inj_n }],
      card: [has(x.card_n), { card: x.card_n }]
    };
    const out = { on: {} };
    for (const [k, [on, amount]] of Object.entries(got)) {
      out.on[k] = !on ? 'off' : base.on[k] === 'off' ? 'all' : base.on[k];
      if (on) Object.assign(out, amount);
    }
    return out;
  }
  function stageOf(kind, layers) {
    const base = BASE[kind];
    const out = Object.assign({}, base, { on: Object.assign({}, base.on) });
    for (const layer of layers) {
      let x = layer[kind];
      if (!x) continue;
      if ('cure_ab' in x || 'revive' in x) x = fromOld(x, base);
      for (const [key, list] of FIELDS) {
        const v = x[key] == null ? null : String(x[key]).slice(0, MAX_TEXT);
        if (v != null && allowed(key, list, v)) out[key] = v;
      }
      for (const { k } of ITEMS) if (MODES.some(m => m[0] === (x.on || {})[k])) out.on[k] = x.on[k];
      if (x.n != null && Number.isFinite(+x.n)) out.n = Math.max(0, Math.min(ITEMS.length, Math.round(+x.n)));
    }
    return out;
  }
  /* 겹친 규칙: { long, mid, breath }. 뒤에 준 것이 이긴다 */
  function of(...given) {
    const layers = given.map(parse).filter(Boolean);
    return Object.fromEntries(STAGES.map(([kind]) => [kind, stageOf(kind, layers)]));
  }
  function diffStage(now, base) {
    const own = {};
    for (const [key] of FIELDS) if (now[key] !== base[key]) own[key] = now[key];
    if (now.n !== base.n) own.n = now.n;
    const on = {};
    for (const { k } of ITEMS) if (now.on[k] !== base.on[k]) on[k] = now.on[k];
    if (Object.keys(on).length) own.on = on;
    return own;
  }
  /* 기본과 다른 칸만. 다 같으면 null */
  function diff(rule, base) {
    const out = {};
    for (const [kind] of STAGES) {
      const own = diffStage(rule[kind], base[kind]);
      if (Object.keys(own).length) out[kind] = own;
    }
    return Object.keys(out).length ? out : null;
  }
  const clean = x => (parse(x) ? diff(of(x), of()) : null);
  const countStage = x => Object.keys(x).filter(k => k !== 'on').length + Object.keys(x.on || {}).length;
  const count = own => Object.values(clean(own) || {}).reduce((n, x) => n + countStage(x), 0);

  /* 단계 하나에서 그 방식(늘/고르기)인 요소들 [{k, n, text}]. 직접 적는 칸은 글이 있을 때만 */
  const listOf = (stage, mode) =>
    ITEMS.filter(it => stage.on[it.k] === mode && (!/^x\d$/.test(it.k) || stage[it.k].trim())).map(it => ({
      k: it.k,
      n: /^x\d$/.test(it.k) ? '그 밖에' : it.n,
      text: it.say(stage)
    }));
  /* 고를 수 있는 개수 — 고를 것보다 많이 적어 두었으면 있는 만큼 */
  const need = stage => Math.min(stage.n, listOf(stage, 'pick').length);
  const word = ([, name], stage) => {
    const n = need(stage);
    return n ? `${name} · ${listOf(stage, 'pick').length}가지 가운데 ${n}가지` : name;
  };
  const nameOf = kind => (STAGES.find(s => s[0] === kind) || STAGES[1])[1];
  const fix = kind => (STAGES.some(s => s[0] === kind) ? kind : 'mid');
  /* 늘 받는 것 + 고른 것 */
  function gets(stage, picks) {
    const chosen = new Set(picks || []);
    return [...listOf(stage, 'all'), ...listOf(stage, 'pick').filter(x => chosen.has(x.k))];
  }
  /* 몫이 있는 요소: [수를 적은 칸, 세는 말] */
  const SHARED = {
    ab: ['ab', '체'],
    sp: ['sp', '체'],
    item: ['item', '체'],
    inj: ['injw', '명'],
    o4: ['o4', '개'],
    o6: ['o6', '개'],
    pk: ['pk', '개'],
    tr: ['tr', '개']
  };
  /* 그 요소의 몫 {n 몇(전부면 Infinity), each 트레이너마다인가, unit}. 몫이 없는 요소는 null */
  function share(k, stage) {
    if (!SHARED[k]) return null;
    const [key, unit] = SHARED[k];
    const v = String(stage[key]);
    return { n: v === 'all' ? Infinity : +v.replace('e', '') || 0, each: k === 'pk' || k === 'tr' || v[0] === 'e', unit };
  }
  /* 실제로 회복시키는 칸(skill_ui applyRest 가 읽는 모양). 안 받는 것은 0 · null. share = 받는 것마다의 몫 */
  function engine(stage, picks) {
    const on = new Set(gets(stage, picks).map(x => x.k));
    const has = (k, v, none) => (on.has(k) ? v : none);
    return {
      hp: has('hp', stage.hp, '0'),
      hp_one: +stage.one,
      revive: has('revive', 1, 0),
      revive_hp: stage.revhp,
      share: Object.fromEntries(Object.keys(SHARED).map(k => [k, has(k, share(k, stage), null)])),
      inou: has('inou', 1, 0),
      inj_n: has('inj', +stage.inj, 0),
      card_n: has('card', stage.card, '0'),
      memo: ['x1', 'x2'].filter(k => on.has(k)).map(k => stage[k])
    };
  }

  /* ---------- 고치는 칸 ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fieldHTML = (kind, [key, list]) =>
    list
      ? `<select data-rr="${kind}.${key}" aria-label="얼마나">${list.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`
      : `<input type="text" data-rr="${kind}.${key}" maxlength="${MAX_TEXT}" placeholder="예: 다음 스킬 체크 +1">`;
  const itemHTML = (kind, it) =>
    `<li data-rr-item="${kind}.${it.k}"><b>${it.n}</b><span class="rr-m" role="group" aria-label="${it.n}">${MODES.map(([m, t]) => `<button type="button" data-rr-mode="${m}">${t}</button>`).join('')}</span>${it.f.length ? `<span class="rr-f">${it.f.map(f => fieldHTML(kind, f)).join('')}</span>` : ''}</li>`;
  const stageHTML = ([kind, name, sub]) =>
    `<section data-rr-st="${kind}"><header><div><b>${name}</b><small>${sub}</small></div><button type="button" data-rr-back="${kind}">기본값으로</button></header>
   <div class="rr-n"><span>고르는 개수</span><span class="rr-s"><button type="button" data-rr-step="-1" aria-label="줄이기">−</button><output></output><button type="button" data-rr-step="1" aria-label="늘리기">+</button></span></div><p></p>
   <ul>${ITEMS.map(it => itemHTML(kind, it)).join('')}</ul></section>`;
  const formHTML = first =>
    `<div class="rr" data-rr-on="${first}"><nav>${STAGES.map(([kind, name]) => `<button type="button" data-rr-tab="${kind}">${name}</button>`).join('')}</nav><div class="rr-g">${STAGES.map(stageHTML).join('')}</div></div>`;
  function sayStage(stage) {
    const pick = listOf(stage, 'pick').length;
    if (!pick) return '고를 것이 없다. 「늘 받음」만 받는다.';
    if (!stage.n) return `「고르기」가 ${pick}가지 있지만 0개를 골라서 아무도 받지 못한다.`;
    return `${pick}가지 가운데 ${need(stage)}가지를 일행이 함께 고른다.`;
  }
  /* 정해진 목록에 없는 값(예전에 손으로 적은 1/5 같은 것)도 고른 채로 보이게 */
  function setValue(el, v) {
    if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === v)) el.add(new Option(v, v));
    if (el.value !== v) el.value = v;
  }
  function paintStage(box, kind, stage, base) {
    const sec = box.querySelector(`[data-rr-st="${kind}"]`);
    const own = diffStage(stage, base);
    sec.querySelector('output').textContent = stage.n;
    sec.querySelector('.rr-n').classList.toggle('mod', own.n != null);
    sec.querySelector('p').textContent = sayStage(stage);
    sec.querySelector('p').classList.toggle('warn', !stage.n && listOf(stage, 'pick').length > 0);
    sec.querySelector('[data-rr-back]').hidden = !countStage(own);
    for (const it of ITEMS) {
      const li = sec.querySelector(`[data-rr-item="${kind}.${it.k}"]`);
      li.dataset.on = stage.on[it.k];
      li.classList.toggle('mod', !!(own.on || {})[it.k] || it.f.some(([key]) => own[key] != null));
      li.querySelectorAll('[data-rr-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rrMode === stage.on[it.k]));
      for (const [key] of it.f) setValue(li.querySelector(`[data-rr="${kind}.${key}"]`), stage[key]);
    }
  }
  /* 칸을 그리고 듣는다. opt = {own 지금 고친 것, first 먼저 보일 단계(좁은 화면), save(다른 칸만 | null)}. 고치는 대로 바로 저장한다 */
  function mount(box, opt) {
    const base = of();
    let rule = of(opt.own);
    box.innerHTML = formHTML(fix(opt.first));
    const root = box.firstElementChild;
    const paint = () => {
      for (const [kind] of STAGES) paintStage(root, kind, rule[kind], base[kind]);
      root.querySelectorAll('[data-rr-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rrTab === root.dataset.rrOn));
    };
    const put = (kind, patch) => {
      const next = of(diff(Object.assign({}, rule, { [kind]: Object.assign({}, rule[kind], patch) }), base));
      if (JSON.stringify(next) !== JSON.stringify(rule)) {
        rule = next;
        opt.save(diff(rule, base));
      }
      paint();
    };
    paint();
    root.addEventListener('input', e => e.stopPropagation());
    root.addEventListener('change', e => {
      e.stopPropagation();
      if (!e.target.dataset.rr) return;
      const [kind, key] = e.target.dataset.rr.split('.');
      put(kind, { [key]: e.target.value.trim() });
    });
    root.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.rrTab) {
        root.dataset.rrOn = b.dataset.rrTab;
        return paint();
      }
      const kind = b.closest('[data-rr-st]').dataset.rrSt;
      if (b.dataset.rrBack) return put(kind, base[kind]);
      if (b.dataset.rrStep) return put(kind, { n: rule[kind].n + +b.dataset.rrStep });
      const key = b.closest('[data-rr-item]').dataset.rrItem.split('.')[1];
      put(kind, { on: Object.assign({}, rule[kind].on, { [key]: b.dataset.rrMode }) });
    });
  }
  return { STAGES, ITEMS, of, diff, clean, count, listOf, need, word, nameOf, fix, gets, share, engine, mount, esc };
})();
