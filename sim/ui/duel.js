/* 「모의전」 탭 (12-22 망령 「기능 추가」) — 던전 없이 배틀만: 트레이너끼리 · 야생 무리와 N 판, 여럿이 돌아가며 붙는 총당.
   돌리기는 서버의 일 battle · league (lib/work.js), 진행 막대는 jobs.js. 판별 점을 누르면 그 씨앗으로 한 판을 다시 돌려 로그를 본다 */
'use strict';
const SIDES = { left: '왼쪽', right: '오른쪽' };
const Duel = {
  mode: 'vs',
  aim: 'left',
  left: { party: [], pack: '' },
  right: { party: [], pack: '' },
  league: [],
  query: '',
  folder: '',
  body: null,
  result: null,
  log: { lines: [], seed: 0, only: 'all', who: '' }
};
const duelFieldIds = ['duWn', 'duTwo', 'duTwoR', 'duFormat', 'duN', 'duLeagueN', 'duSeed', 'duMax'];
const duelKey = id => SubPick.keyOf(id);
const duelName = id => (trById(id) || { name: '(없는 사람)' }).name;

/* ---- 고르기 ---- */
function saveDuel() {
  const { mode, aim, left, right, league } = Duel;
  Keep.write('sim_duel', { mode, aim, left, right, league });
}
/* 지금 고르는 자리의 목록 (총당이면 명단, 아니면 겨눈 쪽) */
const duelPicked = () => (Duel.mode === 'league' ? Duel.league : Duel[Duel.aim].party);
function setDuelPicked(ids) {
  if (Duel.mode === 'league') Duel.league = ids;
  else Object.assign(Duel[Duel.aim], { party: ids, pack: '' });
}
function toggleDuel(id) {
  const now = duelPicked();
  setDuelPicked(now.includes(id) ? now.filter(x => x !== id) : now.concat(id));
  renderDuel();
}
const duelChip = (id, where) =>
  `<span class="chip on" data-duout="${esc(id)}" data-from="${where}" title="빼기">${esc(duelName(id))} <span class="rks">${STATS.map(s => ((trById(id) || {}).ranks || {})[s] || '-').join('/')}</span> ✕</span>${SubPick.button(trById(id))}`;
function duelSideHtml(side) {
  const { party, pack } = Duel[side];
  const packs = Object.values(S.wild.packs).map(
    p => `<option value="${esc(p.id)}" ${p.id === pack ? 'selected' : ''}>${esc(p.name)} (${p.mons.length}체)</option>`
  );
  const body = pack
    ? `<div class="small">야생 무리와 붙어요. 트레이너로 바꾸려면 위에서 「트레이너」를 고르세요.</div>`
    : party.map(id => duelChip(id, side)).join('') || '<span class="small">아래 목록에서 눌러 넣어요</span>';
  const canPack = side === 'right';
  return `<div class="du-side ${side} ${Duel.aim === side ? 'aim' : ''}" data-aim="${side}"><div class="row"><b class="du-tag">${SIDES[side]}</b>${
    canPack
      ? `<select class="inp" id="duPack" aria-label="오른쪽 상대"><option value="">트레이너</option>${packs.join('')}</select>`
      : '<span class="small">승률은 이쪽 기준이에요</span>'
  }<span class="sp"></span>${party.length && !pack ? `<button class="b xs" data-duclear="${side}">비우기</button>` : ''}</div><div class="row du-chips">${body}</div></div>`;
}
/* 포켓몬이 있는 사람만, 폴더 차례로 */
function duelListHtml() {
  const words = Duel.query.trim();
  const picked = new Set(duelPicked());
  const hit = t => !words || [t.name, t.fpath || t.folder || '', ...t.mons.map(m => m.name)].join(' ').includes(words);
  const byFolder = new Map();
  for (const t of visT()) {
    const folder = fgOf(t);
    if (!(t.mons || []).length || (Duel.folder && folder !== Duel.folder) || !hit(t)) continue;
    byFolder.set(folder, (byFolder.get(folder) || []).concat(t));
  }
  const card = t =>
    `<button type="button" class="du-pick ${picked.has(t.id) ? 'on' : ''}" data-dupick="${esc(t.id)}" aria-pressed="${picked.has(t.id)}" style="--tc:${hcol(t.folder || t.name)}"><b>${esc(t.name)}</b><span>${t.mons.length}체 · ${esc(t.mons.map(m => m.name).join(' · '))}</span></button>`;
  const groups = [...byFolder].map(
    ([folder, list]) => `<div class="du-folder">${esc(folder)} <span class="small">${list.length}명</span></div>${list.map(card).join('')}`
  );
  return groups.join('') || '<div class="small">찾는 사람이 없어요.</div>';
}
function renderDuel() {
  saveDuel();
  const league = Duel.mode === 'league';
  $$('#duMode [data-dm]').forEach(b => b.classList.toggle('on', b.dataset.dm === Duel.mode));
  $('#duSides').innerHTML = league
    ? `<div class="du-side left aim"><div class="row"><b class="du-tag">명단</b><span class="small">${Duel.league.length}명 · 짝 ${leaguePairs()}개</span><span class="sp"></span><button class="b xs" id="duStudents" title="맨 위 폴더가 미사그 캠퍼스인 학생 중 덱이 다 찬 사람">미사그 학생 모두</button><button class="b xs" data-duclear="league">비우기</button></div><div class="row du-chips">${Duel.league.map(id => duelChip(id, 'league')).join('') || '<span class="small">아래 목록에서 둘 이상 눌러 넣어요</span>'}</div></div>`
    : `${duelSideHtml('left')}<button class="b du-swap" id="duSwap" title="좌우 바꾸기" aria-label="좌우 바꾸기">⇄</button>${duelSideHtml('right')}`;
  $$('[data-dufor]').forEach(el => (el.hidden = el.dataset.dufor !== Duel.mode));
  const folders = [...new Set(visT().map(fgOf))];
  $('#duFolder').innerHTML =
    '<option value="">폴더 전부</option>' + folders.map(f => `<option ${f === Duel.folder ? 'selected' : ''}>${esc(f)}</option>`).join('');
  $('#duList').innerHTML = duelListHtml();
  PartyBox.draw(
    $('#duGroups'),
    duelPicked(),
    g => {
      SubPick.put(g.ids, g.subs);
      setDuelPicked(g.ids.filter(id => trById(id)));
      renderDuel();
    },
    () => {
      renderDuel();
      renderGroups();
    }
  );
  paintDuelPace();
}
const leaguePairs = () => (Duel.league.length * (Duel.league.length - 1)) / 2;
const duelPaceKind = () => 'battle' + ($('#duWn').value === '0' && !['two', 'three'].includes($('#duTwo').value) ? 'All' : 'Few');
function paintDuelPace() {
  const league = Duel.mode === 'league';
  const each = Math.max(1, +(league ? $('#duLeagueN') : $('#duN')).value || 1);
  const total = league ? each * leaguePairs() : each;
  $('#duPace').textContent = total
    ? `모두 ${total}판 · ${league ? paceKo(duelPaceKind(), total).split(' · ').slice(1).join('') : paceKo(duelPaceKind(), total)}`
    : '';
}

/* ---- 돌리기 ---- */
/* 12-22: 오른쪽만 다른 기준으로도 — 「2+2+2 대 3+3」 (비우면 왼쪽과 같게) */
const duelTwo = s => ({ sheet: undefined, all: false, two: true, three: 3 })[(s === 'right' && $('#duTwoR').value) || $('#duTwo').value];
function duelBody() {
  const rule = s => ({ wn: +$('#duWn').value, two: duelTwo(s) });
  const seed = +$('#duSeed').value || 1;
  const format = +$('#duFormat').value || 0;
  if (Duel.mode === 'league') return { party: Duel.league.map(duelKey), n: +$('#duLeagueN').value, format, seed, ...rule('left') };
  const side = s => (Duel[s].pack ? { pack: Duel[s].pack } : { party: Duel[s].party.map(duelKey), ...rule(s) });
  return { left: side('left'), right: side('right'), n: +$('#duN').value, format, seed, maxTurns: +$('#duMax').value || 30 };
}
function duelLack() {
  if (Duel.mode === 'league') return Duel.league.length < 2 ? '총당은 두 명 이상 골라 주세요' : '';
  const empty = Object.keys(SIDES).find(s => !Duel[s].pack && !Duel[s].party.length);
  return empty ? `${SIDES[empty]}에 트레이너를 넣어 주세요` : '';
}
async function runDuel() {
  const lack = duelLack();
  if (lack) return toast(lack);
  const league = Duel.mode === 'league';
  const paint = league ? renderLeague : renderDuelResult;
  Duel.body = duelBody();
  Duel.names = league ? Duel.league.slice() : null;
  $('#duGo').disabled = true;
  $('#duOut').hidden = true;
  $('#duLogCard').hidden = true;
  try {
    const job = await runJob(league ? 'league' : 'battle', Duel.body, { bar: $('#duBar'), kind: duelPaceKind(), onPartial: paint });
    if (job.result) paint(job.result, job);
    else toast('한 판도 끝나기 전에 멈췄어요');
    if (job.result && !league) showDuelLog(job.result.log, Duel.body.seed);
  } catch (e) {
    toast('오류: ' + e.message);
  }
  $('#duGo').disabled = false;
  paintDuelPace();
}
const partKo = job => (job && job.stopped ? ' · 멈춘 데까지' : job && !('result' in job) ? ' · 돌리는 중' : '');

/* ---- 결과: 한 짝 ---- */
const sideTitle = side =>
  Duel.body[side].pack
    ? S.wild.packs[Duel.body[side].pack].name
    : Duel.body[side].party.map(key => SubPick.nameOf(key.slice(3).split('+')[0])).join(' · ');
function winBarHtml(r) {
  const part = (cls, share) => (share ? `<i class="${cls}" style="width:${share * 100}%"></i>` : '');
  /* 반올림한 셋이 늘 100% 가 되게 오른쪽은 나머지로 */
  const lose = 100 - Math.round(r.win * 100) - Math.round(r.draw * 100) + '%';
  return `<div class="du-win"><div class="du-names"><b>${esc(sideTitle('left'))}</b><b>${esc(sideTitle('right'))}</b></div><div class="du-bar" role="img" aria-label="왼쪽 ${pct(r.win)}, 무승부 ${pct(r.draw)}, 오른쪽 ${lose}">${part('left', r.win)}${part('draw', r.draw)}${part('right', r.lose)}</div><div class="du-names"><span class="mono">${pct(r.win)} <small>${errKo(r.win, r.n)}</small></span><span class="small">${r.draw ? '무승부 ' + pct(r.draw) : ''}</span><span class="mono">${lose}</span></div></div>`;
}
function duelMonsHtml(side, mons) {
  const top = Math.max(1, ...mons.map(m => m.dmg));
  const mine = mons.filter(m => m.side === side);
  const moves = m =>
    m.moves
      .slice(0, 8)
      .map(
        v =>
          `<tr><td>${esc(v.name)}</td><td class="n">${(v.use / m.n).toFixed(1)}</td><td class="n">${v.use ? Math.round(v.dmg / v.use) : 0}</td><td class="n">${(v.ko / m.n).toFixed(2)}</td><td class="n">${v.miss ? (v.miss / m.n).toFixed(1) : ''}</td></tr>`
      )
      .join('');
  const card = m =>
    `<details class="du-mon"><summary><b>${esc(m.name)}</b><span class="du-dmg" title="판마다 준 대미지"><i style="width:${(m.dmg / top) * 100}%"></i><em>${m.unclear ? '같은 이름이라 못 나눔' : Math.round(m.dmg)}</em></span><span class="mono" title="판마다 쓰러뜨린 수">${m.unclear ? '-' : m.ko.toFixed(2)}</span><span class="mono" title="끝까지 살아남은 판">${pct(m.alive)}</span></summary>${
      m.moves.length
        ? `<div class="wrap"><table><thead><tr><th>기술</th><th class="n">씀 / 판</th><th class="n">대미지 / 번</th><th class="n">쓰러뜨림 / 판</th><th class="n">빗나감 / 판</th></tr></thead><tbody>${moves(m)}</tbody></table></div>`
        : '<div class="small">내보낸 기술이 없어요.</div>'
    }</details>`;
  return `<div class="du-mons ${side}"><div class="du-monh"><b>${SIDES[side]}</b><span>준 대미지</span><span>쓰러뜨림</span><span>생존</span></div>${mine
    .sort((a, b) => b.dmg - a.dmg)
    .map(card)
    .join('')}</div>`;
}
function renderDuelResult(r, job) {
  Duel.result = r;
  const out = $('#duOut');
  out.hidden = false;
  const WHO = { left: '왼쪽 승', right: '오른쪽 승', draw: '무승부' };
  const kpi = [
    [r.turns.toFixed(1) + '턴', '한 판 길이'],
    [pct(r.hp), '왼쪽 남은 HP']
  ];
  out.innerHTML = `<h3>결과 <span class="small">${r.n}판${partKo(job)}</span></h3>${winBarHtml(r)}
  <div class="kpi" style="margin-top:12px">${kpi.map(([v, k]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>
  <div class="small" style="margin:12px 0 4px">판마다 (누르면 그 판의 로그)</div><div class="du-games">${r.games
    .map(
      (g, i) =>
        `<button type="button" class="${g.winner}" data-dugame="${i}" title="${i + 1}번째 판 · ${WHO[g.winner]} · ${g.turns}턴" aria-label="${i + 1}번째 판, ${WHO[g.winner]}, ${g.turns}턴"></button>`
    )
    .join('')}</div>
  <div class="du-monwrap">${duelMonsHtml('left', r.mons)}${duelMonsHtml('right', r.mons)}</div>`;
}

/* ---- 결과: 총당 ---- */
function renderLeague(r, job) {
  const out = $('#duOut');
  out.hidden = false;
  const rate = s => (s.win + s.lose + s.draw ? (s.win + s.draw / 2) / (s.win + s.lose + s.draw) : 0);
  const order = r.score.map((s, i) => ({ ...s, i, rate: rate(s), n: s.win + s.lose + s.draw })).sort((a, b) => b.rate - a.rate);
  const cell = (row, col) => {
    if (row.i === col.i) return '<td class="du-self"></td>';
    const c = r.grid[row.i][col.i];
    if (!c.n) return '<td class="n">·</td>';
    const share = c.win / c.n;
    const tone = share >= 0.5 ? 'var(--ok)' : 'var(--warn)';
    return `<td class="n" style="background:color-mix(in srgb,${tone} ${Math.round(Math.abs(share - 0.5) * 110)}%,transparent)"><button type="button" class="du-cell" data-dupair="${row.i},${col.i}" title="${esc(row.name)} 대 ${esc(col.name)} — ${c.n}판 중 ${c.win}승 · 눌러서 자세히">${pct(share)}</button></td>`;
  };
  out.innerHTML = `<h3>총당 <span class="small">${r.n}판${partKo(job)} · 한 판 ${r.turns.toFixed(1)}턴 · 좌우를 바꿔 가며 붙였어요</span></h3>
  <div class="wrap"><table class="du-league"><thead><tr><th>#</th><th>트레이너</th><th class="n">승률</th><th class="n">승 · 무 · 패</th>${order.map((s, k) => `<th class="n" title="${esc(s.name)}">${k + 1}</th>`).join('')}</tr></thead><tbody>${order
    .map(
      (s, k) =>
        `<tr><td class="n">${k + 1}</td><td><b>${esc(s.name)}</b></td><td class="n"><b>${pct(s.rate)}</b> <span class="small">${errKo(s.rate, s.n)}</span></td><td class="n">${s.win} · ${s.draw} · ${s.lose}</td>${order.map(o => cell(s, o)).join('')}</tr>`
    )
    .join(
      ''
    )}</tbody></table></div><div class="small" style="margin-top:6px">칸 = 줄의 사람이 칸 번호의 사람을 이긴 비율. 칸을 누르면 그 둘만 여러 판 붙여 볼 수 있어요. 무승부는 순위에서 반 승으로 쳐요.</div>`;
}
function openPair(pair) {
  const [a, b] = pair.split(',').map(i => Duel.names[+i]);
  Duel.mode = 'vs';
  Duel.left = { party: [a], pack: '' };
  Duel.right = { party: [b], pack: '' };
  renderDuel();
  $('#duSides').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ---- 로그 ---- */
const TURN_HEAD = /^턴 개시 — TURN (\d+)/;
function splitTurns(lines) {
  const turns = [{ no: 0, lines: [] }];
  for (const line of lines) {
    const m = line.match(TURN_HEAD);
    if (m) turns.push({ no: +m[1], lines: [] });
    else turns[turns.length - 1].lines.push(line);
  }
  return turns.filter(t => t.lines.length);
}
/* 거르기: 전부 / 공격 요약과 쓰러짐만 */
const LOG_ONLY = { all: () => true, attack: line => /^【공격】.*→/.test(line) || /쓰러|빈사|등장|교대/.test(line.split('\n')[0]) };
function logLineHtml(line) {
  const first = line.split('\n')[0];
  const kind = /^【공격】/.test(first) ? 'atk' : /쓰러|빈사/.test(first) ? 'down' : /^【(포텐셜|특성|소지품)】/.test(first) ? 'fx' : '';
  return `<div class="du-line ${kind}">${esc(line)}</div>`;
}
function renderDuelLog() {
  const { lines, seed, only, who } = Duel.log;
  $('#duLogCard').hidden = false;
  $('#duLogTitle').textContent = `씨앗 ${seed}`;
  $$('[data-dulog]').forEach(b => b.classList.toggle('on', b.dataset.dulog === only));
  const names = [...new Set((Duel.result ? Duel.result.mons : []).map(m => m.name))];
  $('#duLogWho').innerHTML =
    '<option value="">모든 포켓몬</option>' + names.map(n => `<option ${n === who ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const hit = line => LOG_ONLY[only](line) && (!who || line.includes(who));
  const turns = splitTurns(lines).map(t => ({ no: t.no, lines: t.lines.filter(hit) }));
  $('#duLog').innerHTML =
    turns
      .filter(t => t.lines.length)
      .map(
        (t, i) =>
          `<details class="du-turn" ${i < 2 || only !== 'all' ? 'open' : ''}><summary>${t.no ? t.no + '턴' : '등장'} <span class="small">${t.lines.length}줄</span></summary>${t.lines.map(logLineHtml).join('')}</details>`
      )
      .join('') || '<div class="small">맞는 줄이 없어요.</div>';
}
function showDuelLog(lines, seed) {
  Object.assign(Duel.log, { lines, seed });
  if (Duel.log.who && !Duel.result.mons.some(m => m.name === Duel.log.who)) Duel.log.who = '';
  renderDuelLog();
}
async function openDuelGame(i) {
  const seed = Duel.body.seed + i;
  try {
    const job = await runJob('battle', { ...Duel.body, n: 1, seed }, { bar: $('#duBar') });
    if (!job.result) return;
    showDuelLog(job.result.log, seed);
    $('#duLogCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    toast('오류: ' + e.message);
  }
}
async function takeStudents() {
  try {
    const list = await api('duelStudents', { two: $('#duTwo').value === 'two' });
    if (!list.length) return toast('스냅샷에 덱이 다 찬 미사그 학생이 없어요');
    Duel.league = list.map(s => s.id);
    renderDuel();
  } catch (e) {
    toast('오류: ' + e.message);
  }
}

/* ---- 손잡이 ---- */
const DUEL_CLICKS = [
  ['[data-dm]', el => (Duel.mode = el.dataset.dm)],
  ['[data-duout]', el => dropFromDuel(el.dataset.from, el.dataset.duout)],
  ['[data-duclear]', el => clearDuel(el.dataset.duclear)],
  ['#duSwap', () => ([Duel.left, Duel.right] = Duel.right.pack ? [Duel.left, Duel.right] : [Duel.right, Duel.left])],
  ['[data-aim]', el => (Duel.aim = el.dataset.aim)]
];
function dropFromDuel(from, id) {
  if (from === 'league') Duel.league = Duel.league.filter(x => x !== id);
  else Duel[from].party = Duel[from].party.filter(x => x !== id);
}
function clearDuel(from) {
  if (from === 'league') Duel.league = [];
  else Duel[from].party = [];
}
function duelClick(e) {
  if (e.target.closest('select')) return;
  if (e.target.closest('#duStudents')) return takeStudents();
  const pick = e.target.closest('[data-dupick]');
  if (pick) return toggleDuel(pick.dataset.dupick);
  const game = e.target.closest('[data-dugame]');
  if (game) return openDuelGame(+game.dataset.dugame);
  const pair = e.target.closest('[data-dupair]');
  if (pair) return openPair(pair.dataset.dupair);
  const only = e.target.closest('[data-dulog]');
  if (only) {
    Duel.log.only = only.dataset.dulog;
    return renderDuelLog();
  }
  for (const [css, act] of DUEL_CLICKS) {
    const el = e.target.closest(css);
    if (el) {
      act(el);
      return renderDuel();
    }
  }
}
function initDuel() {
  const saved = Keep.read('sim_duel', {});
  for (const k of ['mode', 'aim', 'left', 'right', 'league']) if (saved[k]) Duel[k] = saved[k];
  const root = $('#t-duel');
  root.addEventListener('click', duelClick);
  root.addEventListener('change', e => {
    if (e.target.id === 'duPack') {
      Duel.right.pack = e.target.value;
      if (Duel.right.pack) Duel.aim = 'left';
      renderDuel();
    }
    if (e.target.id === 'duFolder') {
      Duel.folder = e.target.value;
      renderDuel();
    }
    if (e.target.id === 'duLogWho') {
      Duel.log.who = e.target.value;
      renderDuelLog();
    }
  });
  $('#duQ').oninput = e => {
    Duel.query = e.target.value;
    $('#duList').innerHTML = duelListHtml();
  };
  for (const id of ['duN', 'duLeagueN']) $('#' + id).addEventListener('input', paintDuelPace);
  $('#duGo').onclick = runDuel;
  KeepFields.bind('sim_duelset', duelFieldIds, paintDuelPace);
}
/* 스냅샷이 바뀌어 없어진 사람 · 무리는 뺀다 */
function refreshDuel() {
  const alive = ids => ids.filter(id => trById(id));
  Duel.league = alive(Duel.league);
  for (const s of Object.keys(SIDES)) {
    Duel[s].party = alive(Duel[s].party);
    if (Duel[s].pack && !S.wild.packs[Duel[s].pack]) Duel[s].pack = '';
  }
  renderDuel();
}
