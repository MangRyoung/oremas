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

