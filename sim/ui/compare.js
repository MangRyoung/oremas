/* 기록 견주기 · 이 설정으로 다시 (12-22) — 기록 표에서 둘 ~ 넷을 골라 나란히 놓고, 차이가 판 수에서 오는 흔들림보다 큰지 가린다 */
'use strict';
const COMPARE_MAX = 4;
const Compare = { ids: [], query: '' };
/* [이름, 값, 꼴(share = 비율), 좋은 쪽(+1 높을수록 · −1 낮을수록 · 0 없음), 흔들림을 잴 판 수(비율일 때만)] */
const COMPARE_ROWS = [
  ['전멸', a => a.wipe, 'share', -1, a => a.n],
  ['보스 격파', a => a.boss, 'share', 1, a => a.n],
  ['보스전 승률', a => a.bossWin, 'share', 1, a => (a.bossReach || 0) * a.n],
  ['끝 HP', a => a.endHp, 'share', 1],
  ['끝 빈사', a => a.fainted, 'num', -1],
  ['체크 성공', a => a.ok, 'share', 1, a => (a.checks || 0) * a.n],
  ['부상자 있는 판', a => a.injAny, 'share', -1, a => a.n],
  ['중상자 있는 판', a => a.injSevere, 'share', -1, a => a.n],
  ['커버 / 판', a => a.covers, 'num', 0],
  ['턴 / 배틀', a => a.bturns, 'num', 0],
  ['아군 빈사 / 판', a => a.bkos, 'num', -1],
  ['4식 / 판', a => a.orders, 'num', 0],
  ['6령 / 판', a => a.commands, 'num', 0],
  ['패널티 HP / 판', a => a.penDmg, 'num', -1]
];
const recById = id => S.records.find(r => r.id === id);
const RECORD_SORT = {
  new: (a, b) => String(b.at || '').localeCompare(String(a.at || '')),
  wipe: (a, b) => b.agg.wipe - a.agg.wipe,
  dungeon: (a, b) => a.dungeonName.localeCompare(b.dungeonName, 'ko')
};
function recordHit(r) {
  const words = Compare.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [r.name, r.id, r.dungeonName, r.desc, r.comment, ...(r.partyKo || [])].join(' ').toLowerCase();
  return words.every(w => text.includes(w));
}
/* 두 비율의 차이가 95% 흔들림 안인가 (판 수를 모르는 값은 가리지 않는다) */
function withinNoise(p, n, q, m) {
  if (!n || !m) return true;
  return Math.abs(p - q) <= Math.hypot(shareErr(p, n), shareErr(q, m));
}
function compareCell(row, rec, base) {
  const [, value, kind, good, count] = row;
  const show = kind === 'share' ? pct : f2;
  const now = value(rec.agg);
  if (now == null) return '<td class="n">-</td>';
  const was = value(base.agg);
  if (rec === base || was == null) return `<td class="n"><b>${show(now)}</b></td>`;
  const gap = now - was;
  if (!gap) return `<td class="n"><b>${show(now)}</b> <span class="cp-gap">같음</span></td>`;
  const sign = gap > 0 ? '+' : '−';
  const size = kind === 'share' ? Math.round(Math.abs(gap) * 100) + '%p' : f2(Math.abs(gap));
  const noise = count && withinNoise(now, count(rec.agg), was, count(base.agg));
  const tone = noise || !good ? '' : gap * good > 0 ? 'ok' : 'bad';
  return `<td class="n"><b>${show(now)}</b> <span class="cp-gap ${tone}" ${noise ? 'title="이 판 수로는 우연일 수 있는 차이예요"' : ''}>${sign}${size}${noise ? ' ≈' : ''}</span></td>`;
}
function compareHtml(list) {
  const base = list[0];
  const head = list
    .map(
      (r, i) =>
        `<th class="n cp-head"><div>${esc(r.name)}</div><span class="small">${i ? '' : '기준 · '}${r.agg.n}판</span>${i ? ` <button class="b xs" data-cpbase="${esc(r.id)}">기준으로</button>` : ''}</th>`
    )
    .join('');
  const setting = [
    ['던전', r => r.dungeonName],
    ['일행', r => (r.partyKo || []).join(' · ')],
    ['조정 · 정책', r => r.desc]
  ].map(([ko, f]) => `<tr><td>${ko}</td>${list.map(r => `<td class="cp-set ${f(r) === f(base) ? '' : 'diff'}">${esc(f(r))}</td>`).join('')}</tr>`);
  const rows = COMPARE_ROWS.filter(row => list.some(r => row[1](r.agg) != null)).map(
    row => `<tr><td>${row[0]}</td>${list.map(r => compareCell(row, r, base)).join('')}</tr>`
  );
  return `<h3>견주기 <span class="small">맨 왼쪽이 기준 · ≈ 는 판 수에서 오는 흔들림 안의 차이</span><span class="sp"></span><button class="b sm" data-cpclose>닫기</button></h3><div class="wrap"><table class="cp-table"><thead><tr><th></th>${head}</tr></thead><tbody>${setting.join('')}${rows.join('')}</tbody></table></div>`;
}
function renderCompare() {
  Compare.ids = Compare.ids.filter(recById);
  const list = Compare.ids.map(recById);
  $('#cpInfo').textContent = list.length
    ? `${list.length}개 골랐어요${list.length < 2 ? ' — 하나 더 고르면 견줄 수 있어요' : ''}`
    : '표에서 두 개 넘게 고르면 나란히 견줘요';
  $('#cpClear').hidden = !list.length;
  $('#cpOut').hidden = list.length < 2;
  if (list.length > 1) $('#cpOut').innerHTML = compareHtml(list);
  $$('[data-cpick]').forEach(el => (el.checked = Compare.ids.includes(el.dataset.cpick)));
}
function pickCompare(id, on) {
  Compare.ids = Compare.ids.filter(x => x !== id);
  if (on && Compare.ids.length >= COMPARE_MAX) toast(`한 번에 ${COMPARE_MAX}개까지 견줘요`);
  else if (on) Compare.ids.push(id);
  renderCompare();
}

/* ---- 이 설정으로 다시 ---- */
const ADJ_FIELDS = {
  target: ['aTarget', 0],
  penScale: ['aPen', 1],
  checkEvery: ['aEvery', 1],
  stepAll: ['aStep', 0],
  wildLv: ['aWildLv', 0],
  wildExtra: ['aWildExtra', 0],
  bossN: ['aBossN', 0],
  raidX: ['aRaidX', ''],
  raidMode: ['aRaidMode', 'barrier'],
  fieldMax: ['aField', 1],
  side: ['aSide', '']
};
const POLICY_FIELDS = { who: ['pWho', 'best'], cover: ['pCover', ''], partner: ['pPartner', 'match'], inou: ['pInou', 'yes'] };
function fillFields(fields, values) {
  for (const [key, [id, base]] of Object.entries(fields)) KeepFields.put(document.getElementById(id), (values || {})[key] ?? base);
}
/* 화면에 칸이 없는 값(명령줄로 돌린 기록)은 되살리지 못한다 → 이름을 알려 준다 */
const unknownKeys = (fields, values) => Object.keys(values || {}).filter(k => !(k in fields) && values[k]);
function replayRecord(id) {
  const r = recById(id);
  const lost = [];
  if (S.dungeons[r.dungeon]) $('#dgSel').value = r.dungeon;
  else lost.push('던전');
  const parts = (r.party || []).map(key => key.replace(/^id:/, '').split('+'));
  const people = parts.map(([who]) => S.trainers.find(t => t.id === who || t.name === who));
  if (people.some(t => !t)) lost.push('일행 일부');
  sel = new Set(people.filter(Boolean).map(t => t.id));
  people.forEach((t, i) => t && SubPick.put([t.id], { [t.id]: parts[i][1] }));
  fillFields(ADJ_FIELDS, r.adjust);
  fillFields(POLICY_FIELDS, r.policy);
  KeepFields.put($('#pCards'), r.cards || '');
  KeepFields.put($('#wn'), r.wn || (S.dungeons[r.dungeon] || {}).wn || 2);
  $('#n').value = r.n;
  $('#seed').value = r.seed || 1;
  if (unknownKeys(ADJ_FIELDS, r.adjust).length || unknownKeys(POLICY_FIELDS, r.policy).length) lost.push('화면에 칸이 없는 조정');
  KeepFields.store('sim_run', RUN_FIELDS);
  redrawParty();
  upStrip();
  paintRunPace();
  showTab('run');
  scrollTo({ top: 0, behavior: 'smooth' });
  toast(lost.length ? `설정을 옮겼어요. 못 옮긴 것: ${lost.join(' · ')}` : `「${r.name}」 의 설정을 옮겼어요`);
}
function initCompare() {
  $('#recQ').oninput = e => {
    Compare.query = e.target.value;
    renderRecords();
  };
  $('#recSort').onchange = renderRecords;
  $('#cpClear').onclick = () => {
    Compare.ids = [];
    renderCompare();
  };
  $('#recTable').addEventListener('change', e => {
    if (e.target.dataset.cpick) pickCompare(e.target.dataset.cpick, e.target.checked);
  });
  $('#recTable').addEventListener('click', e => {
    const again = e.target.closest('[data-rrun]');
    if (again) replayRecord(again.dataset.rrun);
  });
  $('#cpOut').addEventListener('click', e => {
    const base = e.target.closest('[data-cpbase]');
    if (base) Compare.ids = [base.dataset.cpbase, ...Compare.ids.filter(id => id !== base.dataset.cpbase)];
    else if (e.target.closest('[data-cpclose]')) Compare.ids = [];
    else return;
    renderCompare();
  });
}
