/* 던전 경계도 규칙 한 벌 — 01-03 망령 「단계마다 달라지는 것이랑 오르내리는 때, 수치는 편집 좀 쉽게 해둬 … 세션 노트 쪽에서도」
   웹툴(던전 탭 · 경계도 창)과 세션 노트(설정 탭 · 던전 편집기)가 이 파일을 그대로 불러 쓴다. 화면을 모르는 셈 + 고치는 칸(mount).
   저장하는 것은 「기본과 다른 칸」뿐이다: 모든 던전 = 웹툴 dg.alr · 세션 노트 캠페인 설정 alr(글 한 줄), 던전 하나 = 그 던전의 alr.
   읽을 때는 of(모든 던전, 이 던전) 으로 겹친다. 모양은 css/dg_alrule.css */
window.OM_ALRULE = (() => {
  /* 오르내리는 때: [열쇠, 이름, 기본값, 최소, 최대, 덧붙임]. 기본값 null = 던전에 적힌 값(자동 생성 던전은 이기면 +5 · 지면 +10, 그 밖은 0) */
  const WHEN = [
    ['start', '던전에 들어설 때', 30, 0, 99, '% 에서 시작'],
    ['room', '처음 가는 방', 5, -50, 50, ''],
    ['spot', '야생에게 들켰을 때', 10, -50, 50, ''],
    ['rest', '휴식처에서 쉴 때', -10, -50, 50, '긴 휴식 제외'],
    ['win', '배틀에서 이겼을 때', null, -50, 50, '보스방은 그대로'],
    ['lose', '배틀에서 졌을 때', null, -50, 50, ''],
    ['waryLo', '야생 『경계』 · 최소', 5, 0, 50, '턴 종료까지 버티면'],
    ['waryHi', '야생 『경계』 · 최대', 15, 0, 50, '턴 종료까지 버티면'],
    ['loud', '조절 단추 「발각」', 20, 0, 50, ''],
    ['noise', '조절 단추 「소란」', 10, 0, 50, ''],
    ['sneak', '조절 단추 「몰래」', -10, -50, 0, '']
  ];
  /* 11-04 망령 경계도 개편 (노트 27): 30~70 사이를 오가게. 단계마다 from = 몇 % 부터, wild · boss = 야생 · 보스방 Lv 에 더하는 값(합계), calm = 숨돌리기 HP 회복이 일행 전원.
     첫 단계는 0%, 마지막 단계(강제 퇴출)는 100% 로 붙박이 */
  const LEVELS = [
    { from: 0, name: '고요', en: 'QUIET', text: '기척이 없다.', wild: 0, boss: 0, calm: 1 },
    { from: 30, name: '경계', en: 'ALERT', text: '무언가 낌새를 챘다.', wild: 0, boss: 0, calm: 0 },
    { from: 50, name: '주목', en: 'WATCHED', text: '깊은 곳의 주인이 눈치챘다.', wild: 0, boss: 5, calm: 0 },
    { from: 70, name: '위험', en: 'DANGER', text: '던전 전체가 경계 태세다.', wild: 5, boss: 10, calm: 0 },
    { from: 100, name: '퇴출', en: 'LOCKDOWN', text: '더 버틸 수 없다! 일행은 던전 밖으로 밀려난다.', wild: 5, boss: 10, calm: 0 }
  ];
  const COLORS = ['#3ee0a1', '#ffd84a', '#ffb02e', '#ff7a2f', '#ff2a3d'];
  const LAST = LEVELS.length - 1;
  const LV_MAX = 50;
  const sgn = n => (n < 0 ? '−' + -n : '+' + n);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const isNum = v => v !== null && v !== '' && v !== undefined && Number.isFinite(+v);

  function whenOf(layers) {
    const out = {};
    for (const [key, , base, lo, hi] of WHEN) {
      const own = layers.map(x => x[key]).filter(isNum);
      out[key] = own.length ? clamp(Math.round(+own[own.length - 1]), lo, hi) : base;
    }
    if (out.waryHi < out.waryLo) out.waryHi = out.waryLo;
    return out;
  }
  function levelOf(i, layers) {
    const own = Object.assign({}, ...layers.map(x => (x.lv || {})[i] || {}));
    const base = LEVELS[i];
    const pick = (key, hi) => (isNum(own[key]) ? clamp(Math.round(+own[key]), 0, hi) : base[key]);
    return {
      from: pick('from', 100),
      name: String(own.name || base.name).slice(0, 12),
      en: base.en,
      text: String(own.text == null ? base.text : own.text).slice(0, 120),
      wild: pick('wild', LV_MAX),
      boss: pick('boss', LV_MAX),
      calm: pick('calm', 1)
    };
  }
  /* 겹친 규칙 하나: 뒤에 준 것이 이긴다. 단계가 시작하는 % 는 늘 앞 단계보다 크게 맞춘다 */
  function of(...given) {
    const layers = given.map(parse).filter(Boolean);
    const rule = whenOf(layers);
    rule.lv = LEVELS.map((_, i) => levelOf(i, layers));
    rule.lv[0].from = 0;
    rule.lv[LAST].from = 100;
    for (let i = 1; i < LAST; i++) rule.lv[i].from = clamp(rule.lv[i].from, rule.lv[i - 1].from + 1, 100 - (LAST - i));
    Object.assign(rule.lv[LAST], { wild: rule.lv[LAST - 1].wild, boss: rule.lv[LAST - 1].boss });
    return rule;
  }
  /* 캠페인 설정에는 글 한 줄로 들어 있다(칸마다 합쳐 쓰는 저장이라 객체로 두면 지운 칸이 남는다) */
  function parse(x) {
    if (typeof x !== 'string') return x && typeof x === 'object' ? x : null;
    try {
      return JSON.parse(x);
    } catch (e) {
      return null;
    }
  }
  const LV_KEYS = ['from', 'name', 'text', 'wild', 'boss', 'calm'];
  /* 기본(base)과 다른 칸만 남긴다. 다 같으면 null */
  function diff(rule, base) {
    const out = {};
    for (const [key] of WHEN) if (rule[key] !== base[key]) out[key] = rule[key];
    const lv = {};
    LEVELS.forEach((_, i) => {
      const own = {};
      for (const key of LV_KEYS) if (rule.lv[i][key] !== base.lv[i][key]) own[key] = rule.lv[i][key];
      if (i === LAST) for (const key of ['wild', 'boss']) delete own[key];
      if (Object.keys(own).length) lv[i] = own;
    });
    if (Object.keys(lv).length) out.lv = lv;
    return Object.keys(out).length ? out : null;
  }
  /* 밖에서 들어온 것(가져오기 · JSON)을 규칙에 있는 칸만 남긴다 */
  const clean = x => (parse(x) ? diff(of(x), of()) : null);
  const count = own => {
    const x = parse(own) || {};
    return Object.keys(x).filter(k => k !== 'lv').length + Object.values(x.lv || {}).reduce((n, l) => n + Object.keys(l).length, 0);
  };

  const lvOf = (rule, al) => rule.lv.reduce((r, l, i) => (al >= l.from ? i : r), 0);
  /* 단계 글 = 적은 글 + 수치에서 만든 효과 — 숫자를 고치면 글도 같이 바뀐다 */
  function levelText(rule, i) {
    const l = rule.lv[i];
    const out = [l.text];
    if (l.calm) out.push('숨돌리기의 HP 회복이 일행 전원이 된다.');
    if (i < LAST) {
      if (l.wild) out.push(`야생 Lv +${l.wild}${l.boss !== l.wild ? ` (보스방은 +${l.boss})` : ''}.`);
      else if (l.boss) out.push(`보스방 Lv +${l.boss}.`);
    }
    return out.filter(Boolean).join(' ');
  }
  const spanText = (rule, i) => (i === LAST ? '100' : `${rule.lv[i].from}~${rule.lv[i + 1].from - 1}`);
  /* 조우 때 더할 Lv. down = 「보스의 흔적」(보스방만 한 단계 아래) */
  function foeLv(rule, al, boss, down) {
    const i = lvOf(rule, al);
    if (!boss) return rule.lv[i].wild;
    if (!down) return rule.lv[i].boss;
    const step = rule.lv.findIndex(l => l.boss === rule.lv[i].boss);
    return step > 0 ? rule.lv[step - 1].boss : 0;
  }
  const whenText = (rule, key) => {
    if (key === 'start') return `${rule.start}% 에서 시작`;
    if (key === 'wary') return rule.waryLo === rule.waryHi ? sgn(rule.waryLo) : `+${rule.waryLo}~${rule.waryHi}`;
    return rule[key] ? sgn(rule[key]) : '변화 없음';
  };
  const waryRoll = rule => rule.waryLo + Math.floor(Math.random() * (rule.waryHi - rule.waryLo + 1));
  /* GM 이 손으로 올리고 내리는 눈금: [값, 단추 글, 채팅에 남는 까닭] */
  const steps = rule => [
    [rule.loud, '발각', '발각'],
    [rule.noise, '소란', '소란·도주'],
    [5, '', ''],
    [-5, '', ''],
    [rule.sneak, '몰래', '몰래 통과']
  ];

  /* ---------- 고치는 칸 ---------- */
  const numCell = (path, label, lo, hi, step, note) =>
    `<div class="alr-f" data-alr-f="${path}"><span class="alr-k">${label}${note ? `<small>${note}</small>` : ''}</span><span class="alr-n"><button type="button" data-alr-step="-${step}" aria-label="${step} 내리기">−</button><input type="number" inputmode="numeric" min="${lo}" max="${hi}" data-alr="${path}" aria-label="${label}"><button type="button" data-alr-step="${step}" aria-label="${step} 올리기">+</button></span><button type="button" class="alr-back" data-alr-back="${path}" hidden></button></div>`;
  function levelHTML(l, i) {
    const p = `lv.${i}.`;
    const fixed = i === 0 || i === LAST;
    return `<li style="--lc:${COLORS[i]}"><header><b data-alr-span="${i}"></b><label>이름<input type="text" maxlength="12" data-alr="${p}name"></label></header>
    <div class="alr-row">${fixed ? '' : numCell(p + 'from', '몇 % 부터', 1, 99, 5)}${i === LAST ? '' : numCell(p + 'wild', '야생 Lv +', 0, LV_MAX, 5) + numCell(p + 'boss', '보스방 Lv +', 0, LV_MAX, 5)}${i === LAST ? '' : `<label class="alr-c"><input type="checkbox" data-alr="${p}calm"> 숨돌리기 HP 회복을 일행 전원에게</label>`}</div>
    <label class="alr-t">한 줄 글<input type="text" maxlength="120" data-alr="${p}text"></label><p data-alr-say="${i}"></p></li>`;
  }
  const formHTML = () =>
    `<div class="alr"><div class="alr-top"><span data-alr-cnt></span><button type="button" data-alr-reset>모두 기본값으로</button></div>
   <h5>오르내리는 때</h5><div class="alr-g">${WHEN.map(([key, label, , lo, hi, note]) => numCell(key, label, lo, hi, key.startsWith('wary') ? 1 : 5, note)).join('')}</div>
   <h5>단계마다 달라지는 것</h5><ul class="alr-lv">${LEVELS.map(levelHTML).join('')}</ul></div>`;

  const at = (rule, path) => path.split('.').reduce((x, k) => x[k], rule);
  function readForm(box) {
    const own = { lv: {} };
    box.querySelectorAll('[data-alr]').forEach(i => {
      const keys = i.dataset.alr.split('.');
      const v = i.type === 'checkbox' ? (i.checked ? 1 : 0) : i.value.trim();
      if (i.type === 'number' && v === '') return;
      if (keys[0] === 'lv') (own.lv[keys[1]] = own.lv[keys[1]] || {})[keys[2]] = v;
      else own[keys[0]] = v;
    });
    return own;
  }
  const shown = v => (v == null ? '던전 값' : v === 0 ? '0' : v);
  function paint(box, rule, base) {
    box.querySelectorAll('[data-alr]').forEach(i => {
      const v = at(rule, i.dataset.alr);
      if (i.type === 'checkbox') i.checked = !!v;
      else {
        i.value = v == null ? '' : v;
        i.placeholder = v == null ? '던전 값' : '';
      }
      const changed = v !== at(base, i.dataset.alr);
      i.classList.toggle('mod', changed);
    });
    box.querySelectorAll('[data-alr-back]').forEach(b => {
      const v = at(base, b.dataset.alrBack);
      b.hidden = v === at(rule, b.dataset.alrBack);
      b.textContent = `기본 ${shown(v)}`;
      b.title = '이 칸만 기본값으로';
    });
    rule.lv.forEach((_, i) => {
      box.querySelector(`[data-alr-span="${i}"]`).textContent = spanText(rule, i) + '%';
      box.querySelector(`[data-alr-say="${i}"]`).textContent = levelText(rule, i);
    });
    const n = count(diff(rule, base));
    box.querySelector('[data-alr-cnt]').textContent = n ? `기본과 다른 칸 ${n}개` : '모두 기본값 그대로';
    box.querySelector('[data-alr-reset]').disabled = !n;
  }
  /* 칸을 그리고 듣는다. opt = {own 지금 고친 것, base 그 아래 깔린 것들(배열), save(다른 칸만 | null)}. 고치는 대로 바로 저장한다 */
  function mount(box, opt) {
    const base = of(...(opt.base || []));
    let rule = of(...(opt.base || []), opt.own);
    box.innerHTML = formHTML();
    paint(box, rule, base);
    const put = next => {
      const was = JSON.stringify(rule);
      rule = next;
      paint(box, rule, base);
      if (JSON.stringify(rule) !== was) opt.save(diff(rule, base));
    };
    const read = () => put(of(...(opt.base || []), readForm(box)));
    const root = box.firstElementChild;
    root.addEventListener('change', e => {
      e.stopPropagation();
      read();
    });
    root.addEventListener('input', e => e.stopPropagation());
    root.addEventListener('click', e => {
      const step = e.target.closest('[data-alr-step]');
      const back = e.target.closest('[data-alr-back]');
      if (e.target.closest('[data-alr-reset]')) return put(of(...(opt.base || [])));
      if (!step && !back) return;
      const i = step ? step.parentElement.querySelector('input') : box.querySelector(`[data-alr="${back.dataset.alrBack}"]`);
      const v = back && at(base, back.dataset.alrBack);
      i.value = back ? (v == null ? '' : v) : clamp((+i.value || 0) + +step.dataset.alrStep, +i.min, +i.max);
      read();
    });
  }
  return { COLORS, LAST, of, parse, clean, diff, count, lvOf, levelText, spanText, foeLv, whenText, waryRoll, steps, mount, sgn };
})();
