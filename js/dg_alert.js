/* 던전 경계도 창 — 01-03 망령 「경계는 이걸 클릭해서 조절창이랑 룰 볼 수 있게 하는게 낫지 않아?」:
   무대의 SECURITY 칸을 누르면 열린다. GM 은 올리고 내리기 + 규칙 + 수치 고치기, 플레이어는 지금 단계 + 규칙만.
   단계 · 수치와 고치는 칸은 dg_alrule.js(세션 노트와 한 벌)의 것을 쓴다 — 여기서 따로 적지 않는다 */
window.OM_DGAL = (() => {
  const R = window.OM_ALRULE;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const PAGES = [
    ['', '조절 · 규칙'],
    ['one', '이 던전 수치'],
    ['all', '모든 던전 수치']
  ];
  const NOTE = {
    one: '이 던전에만 걸린다. 고치면 바로 저장되고, 세션 노트의 이 던전에는 「던전 주고받기」로 보낸다.',
    all: '이 방의 모든 던전에 걸린다. 던전마다 따로 고친 칸은 그 던전 값이 먼저다. 이어 둔 세션 노트 캠페인에도 같이 적힌다.'
  };
  /* env.edit = 던전 관리에서 연 것(들어가 있지 않아도 됨) — 수치만 고친다 */
  let env = null;
  let page = '';
  let drawn = '';
  function stepsHTML(rule) {
    const btn = (a, v, why, num, name) =>
      `<button type="button" class="dgal-b ${num[0] === '−' ? 'dn' : 'up'}" data-al-do="${a}" data-v="${v}" data-w="${why}"><b>${num}</b><small>${name}</small></button>`;
    return (
      btn('enc', 'spot', '', R.sgn(rule.spot), '들켰다!') +
      R.steps(rule)
        .map(([n, , why]) => btn('al', n, why, R.sgn(n), why || (n > 0 ? '조금 올림' : '조금 내림')))
        .join('')
    );
  }
  function ctrlHTML(rule, al) {
    return `<section class="dgw-sec"><div class="dgw-h"><b>조절</b><small>누르면 바로 바뀌고 채팅에 남는다</small></div><div class="dgal-bs">${stepsHTML(rule)}</div>
    <div class="dgal-set"><label for="dgAlN">직접 적기</label><input type="number" id="dgAlN" min="0" max="100" value="${al}"><button type="button" class="dgw-b sm" data-al-do="set">바꾸기</button>${al >= 100 ? '<button type="button" class="dgw-b sm" data-al-do="kick">강제 퇴출 처리</button>' : ''}</div></section>`;
  }
  const levelsHTML = (rule, lv) =>
    rule.lv
      .map(
        (l, i) =>
          `<li class="${i === lv ? 'on' : ''}" style="--lc:${R.COLORS[i]}"><span>${R.spanText(rule, i)}%</span><b>${esc(l.name)}</b><p>${esc(R.levelText(rule, i))}</p></li>`
      )
      .join('');
  function whenHTML(rule, d) {
    const rows = [
      ['던전에 들어설 때', R.whenText(rule, 'start')],
      ['처음 가는 방', R.whenText(rule, 'room')],
      ['야생에게 들켰을 때', R.whenText(rule, 'spot')],
      ['야생이 『경계』를 쓰고 턴 종료까지 버텼을 때', R.whenText(rule, 'wary')],
      ['휴식처에서 쉴 때 (긴 휴식 제외)', R.whenText(rule, 'rest')],
      ...env.battle(d)
    ];
    return rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  }
  const tabsHTML = () =>
    `<nav class="dgal-tabs">${PAGES.filter(([k]) => k || !env.edit)
      .map(([k, name]) => `<button type="button" data-al-page="${k}" aria-pressed="${k === page}">${name}</button>`)
      .join('')}</nav>`;
  function nowHTML(d, rule, al, lv) {
    const marks = rule.lv
      .slice(1, 4)
      .map(l => `<i style="left:${l.from}%"><small>${l.from} ${esc(l.name)}</small></i>`)
      .join('');
    return `<div class="dgal-now"><b>${al}<small>%</small></b><div><strong>${esc(rule.lv[lv].name)}</strong><p>${esc(R.levelText(rule, lv))}</p></div></div>
   <div class="dgal-bar"><span style="width:${al}%"></span>${marks}</div>`;
  }
  const rulesHTML = (d, rule, al, lv) =>
    `${env.gm() ? ctrlHTML(rule, al) : ''}
   <section class="dgw-sec"><div class="dgw-h"><b>단계마다 달라지는 것</b></div><ul class="dgal-lv">${levelsHTML(rule, lv)}</ul></section>
   <section class="dgw-sec"><div class="dgw-h"><b>오르내리는 때</b></div><div class="dgal-when">${whenHTML(rule, d)}</div></section>`;
  const ownOf = d => (page === 'one' ? d.alr : env.common());
  /* 고치는 칸은 내가 저장한 것으로는 다시 그리지 않는다(적던 자리를 잃지 않게) */
  function editDraw(box, d) {
    const key = JSON.stringify([page, d.id, d.alr || null, env.common() || null]);
    if (key === drawn) return;
    drawn = key;
    box.innerHTML = `<p class="dgw-note">${NOTE[page]}</p><div></div>`;
    R.mount(box.lastElementChild, {
      own: ownOf(d),
      base: page === 'one' ? [env.common()] : [],
      save: async own => {
        drawn = JSON.stringify([page, d.id, page === 'one' ? own : d.alr || null, page === 'all' ? own : env.common() || null]);
        await env.save(page, own, d.id);
        draw();
      }
    });
  }
  function draw() {
    const box = document.getElementById('dgAl');
    const d = box && env.cur();
    if (!d) return;
    const al = Math.max(0, Math.min(100, +d.al || 0));
    const rule = env.rule(d);
    const lv = R.lvOf(rule, al);
    const typing = document.activeElement && document.activeElement.id === 'dgAlN';
    if (typing && box.dataset.al === String(d.al)) return;
    box.dataset.al = String(d.al);
    box.style.setProperty('--lc', R.COLORS[lv]);
    if (!box.firstElementChild) box.innerHTML = `${env.winHead(d.n || '던전', '경계도')}<div></div><div></div><div></div>`;
    const [, now, tabs, body] = box.children;
    now.innerHTML = env.edit ? '' : nowHTML(d, rule, al, lv);
    tabs.innerHTML = env.gm() ? tabsHTML() : '';
    if (page) return editDraw(body, d);
    drawn = '';
    body.innerHTML = rulesHTML(d, rule, al, lv);
  }
  async function onClick(e) {
    const tab = e.target.closest('[data-al-page]');
    if (tab) {
      page = tab.dataset.alPage;
      return draw();
    }
    const b = e.target.closest('[data-al-do]');
    const d = b && env.cur();
    if (!d) return;
    const k = b.dataset.alDo;
    if (k !== 'set') await env.act(k, b);
    else {
      const to = Math.max(0, Math.min(100, Math.round(+document.getElementById('dgAlN').value || 0)));
      await env.act('al', { dataset: { v: to - (+d.al || 0), w: '직접' } });
    }
    draw();
  }
  function open(e) {
    env = e;
    page = env.edit ? 'one' : '';
    drawn = '';
    env.openWin('dgw-mid', '<div id="dgAl" class="dgw dgal"></div>').addEventListener('click', onClick);
    draw();
  }
  return { open, draw: () => env && draw() };
})();
