  /* ── 조각 05_owner_auto.js — 턴 자동 처리: 트레이너마다 맡는 창 하나 (횟수 차감 · 순서 열쇠 · 두 단계 고유 ② · 선행 발동 · 차례 공개) ── */
  /* 12-27 망령 「이것들 구조 자체를 좀 개선해봐 관련된 문제가 계속 생기잖아」: 자동 처리마다 「누가 턴을 열었나(battle.host) · PL 권한인가」를 따로 따져,
    조합 하나가 빠질 때마다 아무도 안 하거나 두 번 했다 (12-01 · 12-03 · 12-06 · 12-27 제보). 이제 약속은 셋뿐이다.
    ① 트레이너마다 맡는 창은 하나(autoOwner) — 누가 턴을 열었는지는 보지 않는다. 맡는 창이 조용하면 GM 창 하나가 AUTO 표의 시간 뒤 대신한다(standsIn).
    ② 했는지는 배틀 상태로만 본다(pcTurn · ok · fired · pf · cmds.mons) — 창이 따로 기억하지 않으니 재시합 · 되돌리기 · 새로고침 뒤에도 맞다.
    ③ 하는 일은 AUTO 표의 한 줄이다. 새 자동 처리는 표에 줄을 더한다 */
  /* ---------- 맡는 창 ---------- */
  function gmWins(c) {
    const L = (A().presList ? A().presList() : []).filter(p => p.role === 'gm');
    return !L.length && c.gm ? [{ id: myPid(), acct: gmKeyMe(), me: true }] : L;
  }
  const firstWin = L => (L.length ? String(L.reduce((x, y) => (String(y.id) < String(x.id) ? y : x)).id) : '');
  /* 그 GM 창이 이 트레이너의 지시를 열고 걸어도 되나 — fairOff 와 같은 규칙을 다른 GM 창에 대해 본다 (10-27 PL 권한 중의 GM 은 자기가 불러온 트레이너만) */
  function gmMay(c, tid, win) {
    const rp = c.ST.state.rp || {};
    const key = win.acct || 'gm';
    if (rp.gmHands !== false && !(rp.gmFair || {})[key]) return true;
    if (seatOwned(c, tid)) return false;
    const by = ((c.b.trainers || {})[tid] || {}).byAcct;
    return !by || by === 'gm' || by === key || !win.acct;
  }
  /* 플레이어 몫 = 접속한 주인 좌석(함께 지시면 접속한 첫 자리), 없으면 GM 창. GM 몫 = 불러온 GM(byAcct)의 창, 없으면 다른 GM 창, GM 이 없으면 좌석.
    job.field: 필드 · 남의 포켓몬까지 바꾸는 일 — 「플레이어는 자기 것만」(rp.seatOwn) 방에서는 서버가 좌석의 쓰기를 막으니 GM 창 먼저.
    job.any: 지시를 열지 않는 일(차감) — 맡을 창이 없으면 PL 권한 중인 GM 창이라도 */
  function autoOwner(c, tid, job) {
    const gms = gmWins(c);
    const may = gms.filter(p => gmMay(c, tid, p));
    const seat = leadSeat(c, tid);
    const seatWin = seat ? 's:' + seat : '';
    const last = job.any ? firstWin(gms) : '';
    if (job.field && c.strict && may.length) return firstWin(may);
    if (seatOwned(c, tid)) return seatWin || firstWin(may) || last;
    const by = ((c.b.trainers || {})[tid] || {}).byAcct;
    return firstWin(by ? gms.filter(p => p.acct === by) : []) || firstWin(may) || seatWin || last;
  }
  const ownsAuto = (c, tid, job) => c.role !== 'view' && autoOwner(c, tid, job) === myPid();
  /* 맡는 창이 응답하지 않을 때(가려진 휴대폰 · 멈춘 탭) 대신하는 창: 해도 되는 GM 창 중 맡는 창을 뺀 첫째 */
  function standsIn(c, tid, job) {
    if (!c.gm) return false;
    const own = autoOwner(c, tid, job);
    return firstWin(gmWins(c).filter(p => String(p.id) !== own && (job.any || gmMay(c, tid, p)))) === myPid();
  }
  /* ---------- 자동 처리 표 ----------
    need(b, tid) = 지금 할 일의 이름표(없으면 '') · run(tid) = 하는 일(지시를 못 읽었으면 false) · wait = 맡는 창이 조용할 때 GM 창이 대신하기까지(ms) */
  const AUTO = {
    charge: { need: chargeNeed, run: chargeTurn, wait: 8000, any: true },
    okey: { need: okeyNeed, run: publishOk, wait: 4000 },
    two: { need: twoStageNeed, run: twoStageTrainer, wait: 4000, field: true },
    fire: { need: preFireNeed, run: preFire, wait: 3000, field: true },
    reveal: { need: revealNeed, run: revealTurn, wait: 2500 }
  };
  const AUTO_RETRY_MS = 5000;
  /* 같은 자리를 창 둘로 열어 두면(PC · 휴대폰) 뒤 창은 이만큼 기다렸다가, 앞 창이 안 했을 때만 한다 — 공개 로그가 두 번 찍히지 않게 */
  const TWIN_WAIT_MS = 1500;
  /* 지금 이 창에서 도는 것 · 대신할 차례를 기다리는 것 · 잠시 쉬는 것 — 「했다」는 적지 않는다 (그것은 배틀 상태에) */
  const AUTO_RUN = new Map(),
    AUTO_LATE = new Map(),
    AUTO_REST = new Map();
  /* 턴 개시마다 다른 표 (같은 턴 번호라도 재시합 · 되돌리기면 다르다) */
  const openKey = b => String((b.tsOpen || {}).tk || '') + '|' + turnKey(b);
  const autoOn = b => !!b.started && (+b.phase || 0) >= 1;
  const autoNeed = (kind, tid) => {
    const b = ctx().b;
    return autoOn(b) && (b.trainers || {})[tid] ? AUTO[kind].need(b, tid) : '';
  };
  function autoRun(kind, tid) {
    const k = openKey(ctx().b) + '|' + kind + '|' + tid;
    if (AUTO_RUN.has(k)) return AUTO_RUN.get(k);
    const was = autoNeed(kind, tid);
    const job = (async () => {
      let ok = false;
      try {
        ok = await AUTO[kind].run(tid);
      } catch (e) {
        console.warn('턴 자동 처리', kind, tid, e);
      }
      AUTO_RUN.delete(k);
      const now = autoNeed(kind, tid);
      if (!now) return;
      if (now !== was) return autoDo(kind, tid);
      AUTO_REST.set(k, Date.now() + AUTO_RETRY_MS);
      if (ok === false) setTimeout(() => autoDo(kind, tid), AUTO_RETRY_MS + 50);
    })();
    AUTO_RUN.set(k, job);
    return job;
  }
  function autoDo(kind, tid) {
    const need = autoNeed(kind, tid);
    if (!need) return;
    const c = ctx();
    const job = AUTO[kind];
    const k = openKey(c.b) + '|' + kind + '|' + tid;
    if ((AUTO_REST.get(k) || 0) > Date.now()) return;
    const mine = ownsAuto(c, tid, job);
    if (mine && !A().isTwin()) return autoRun(kind, tid);
    const mayLate = () => ownsAuto(ctx(), tid, job) || standsIn(ctx(), tid, job);
    const late = k + '|' + need;
    if (AUTO_LATE.has(late) || !mayLate()) return;
    AUTO_LATE.set(
      late,
      setTimeout(
        () => {
          AUTO_LATE.delete(late);
          if (openKey(ctx().b) + '|' + kind + '|' + tid === k && autoNeed(kind, tid) === need && mayLate()) autoRun(kind, tid);
        },
        mine ? TWIN_WAIT_MS : job.wait
      )
    );
  }
  /* 상태가 바뀔 때마다 watch() 가 부른다. 이 창이 턴을 여는 중이면 두 단계 고유는 setPhase0 이 차례에 맞춰 부른다 */
  function autoWatch(b) {
    if (!autoOn(b)) return;
    const opening = Date.now() - TURN_OPEN.at < 15000;
    for (const tid of Object.keys(b.trainers || {})) for (const kind of Object.keys(AUTO)) if (!(opening && kind === 'two')) autoDo(kind, tid);
  }
  /* 이 창이 맡은 트레이너 몫을 지금 차례대로 하고 기다린다 (턴을 여는 창 · 「턴 진행 ▶」을 누른 창) */
  async function autoMine(kind, tids) {
    for (const tid of tids || Object.keys(ctx().b.trainers || {}))
      if (autoNeed(kind, tid) && ownsAuto(ctx(), tid, AUTO[kind])) await autoRun(kind, tid);
  }
  /* 이번 턴 저장된 지시 — 못 읽었으면(통신 오류) undefined, 없으면 null */
  async function readCmd(tid) {
    const c = ctx();
    let rows;
    try {
      rows = await DBS().secretGet(c.ST.room, c.ST.secret, 'cmd');
    } catch (e) {
      return undefined;
    }
    const r = (rows || []).find(q => q.id === tid && cmdFresh(q, ctx().b));
    return r ? r.data : null;
  }
  const liveMon = (b, tid, mid) => {
    const m = (b.mons || {})[mid];
    return m && m.tid === tid && m.entry && +(m.hp || {}).cur > 0 ? m : null;
  };
  /* 지시를 저장한 뒤 (saveCmd): 턴 개시 뒤라면 순서 열쇠를 다시 올리고 ② 를 다시 본다.
    11-03 21:51 망령 「우선도 문제 안 고쳐졌다」: 턴 개시 뒤에 지시를 저장하거나 바꾸면(준비 안 된 채 턴이 열린 경우 등) 순서 열쇠가 기술 없는 옛것으로 남아 우선도가 0 — 저장할 때마다 열쇠를 다시 올린다 */
  function cmdSaved(tid) {
    const b = ctx().b;
    if (!autoOn(b) || +b.phase !== 1) return;
    TWO_MISS.delete(tid);
    const going = AUTO_RUN.get(openKey(b) + '|okey|' + tid);
    Promise.resolve(going).then(() => autoRun('okey', tid));
    autoDo('two', tid);
  }

  /* ---------- 횟수 차감: 선행 입력한 지령 · 명령의 횟수를 턴마다 한 번 (맵툴 set_turn_start) ----------
    11-03 22:20 (PL 권한 판에서 선행 입력 횟수가 턴마다 들쭉날쭉 빠지던 것): 페이즈 1 을 「보는 동안」에만 깎으면 그 턴을 통째로 건너뛴다 → 시합 중이고 페이즈 1 이상이면 언제든.
    못 읽으면 「깎음」으로 적지 않고 다음에 다시. 12-06 망령 「4식 선행 입력하고 발동 안 되면 소모 안 되는 거」: GM 몫도 누가 턴을 열든 깎는다 */
  function chargeNeed(b, tid) {
    return b.trainers[tid].pcTurn === turnKey(b) ? '' : 'pc';
  }
  /* 주인의 호령(tc 7)은 능력·회복이 횟수를 같이 쓴다. 일행 몫을 빌려야 하는 열쇠는 bor 에 담아 돌려준다 */
  function chargeOne(t, data, b, tid) {
    const bor = [];
    t.orderCount = t.orderCount || {};
    /* 11-03 20:47 (이토리 시온 「지령 선행 입력이 턴 개시에 자동 발동됐는데 횟수가 안 빠졌다」): 이번 턴에 무엇을 깎았는지 남긴다 — 깎은 뒤에 넣거나 바꾼 지령은 발동 때 깎는다 */
    t.pcList = {};
    for (const mid in data.mons || {}) {
      if (!b.mons[mid]) continue;
      const x = data.mons[mid];
      /* 11-04: 선행 발동 때 이미 깎은 것(preSpent)은 건너뛴다 */
      const PS = t.preSpent && t.preSpent.k === turnKey(b) ? (t.preSpent.m || {})[mid] || {} : {};
      /* 11-03 22:20 이토리 시온 「물러나 · 피해라 · 바꿔라 · 방어지령 · 특방지령 횟수가 안 빠졌다」: 늦게 깎을 때(턴 진행 뒤) 교대로 나갔거나 쓰러진 포켓몬 몫을 건너뛰지 않는다 —
        지시는 필드에 있을 때만 넣을 수 있으니 넣은 것은 다 깎는다 */
      if (x.order && PS.o !== x.order) pSpend(b, tid, t, 'order_' + x.order, bor);
      if (x.order || x.command) t.pcList[mid] = { o: x.order || '', c: x.command || '' };
      if (!x.command || PS.c === x.command) continue;
      pSpend(b, tid, t, 'command_' + x.command, bor);
      const sk = OO().shareKey(t, x.command);
      if (sk) t.orderCount['command_' + sk] = Math.max(0, (+t.orderCount['command_' + sk] || 0) - 1);
    }
    return bor;
  }
  async function chargeTurn(tid) {
    const key = turnKey(ctx().b);
    const cm = await readCmd(tid);
    if (cm === undefined) return false;
    const b = ctx().b;
    if (turnKey(b) !== key || !(b.trainers || {})[tid]) return;
    const t0 = snap(b.trainers[tid]),
      t1 = snap(t0);
    if (t1.pcTurn === key) return;
    t1.pcList = {};
    const bor = cm ? chargeOne(t1, cm, b, tid) : [];
    t1.pcTurn = key;
    if (!(await saveTr(tid, t0, t1))) return false;
    if (bor.length) await pBorrowSave(tid, bor);
    if (cm) laterNotes(tid, cm);
  }
  /* 조건이 되면 쓰는 선행 포텐셜은 턴 개시에 주인에게만 알려 둔다 (공개 로그 ✗ — preNote) */
  function laterNotes(tid, cm) {
    const b = ctx().b;
    for (const [mid, x] of Object.entries(cm.mons || {})) {
      const m = liveMon(b, tid, mid);
      if (!m || !x || x.move === 'switch') continue;
      for (const pn of x.pots || []) if (preWhen(pn, m) !== 'now') preNote(mid, `${m.name} 『${pn}』 — 조건이 되면 「포텐셜 발동 → 선행 발동」`);
    }
  }

  /* ---------- 순서 열쇠 ---------- */
  /* 턴 개시 때 맡은 트레이너의 순서 열쇠를 cmds[tid].ok 에 올린다 (진행하는 사람이 남의 비밀 지시를 못 읽어도 순서를 계산하게 — 11-03 21:51: GM 몫도 올린다) */
  /* 11-03 21:30 (아니스 시온 「행동 진행을 안 누르는 쪽은 우선도가 반영 안 된다」): 열쇠는 턴 개시 때 한 번만 올라가서, 그 뒤(선행 발동 등)에 생긴 우선도 효과가 남의 화면 계산에 안 들어갔다.
    열쇠에 우선도에 닿는 상태의 지문(sig)을 붙이고, 지문이 바뀌면 다시 올린다. 계산하는 쪽은 지문이 맞을 때까지 잠깐 기다린다 */
  function prioSig(b, tid) {
    return Object.values((b && b.mons) || {})
      .filter(m => m && m.tid === tid && m.entry && m.hp && m.hp.cur > 0)
      .sort((x, y) => String(x.id).localeCompare(String(y.id)))
      .map(m => m.id + ':' + JSON.stringify((m.fx || {}).prio || []) + ':' + (m.prioDown ? 1 : 0) + ':' + (m.ability || '') + ':' + (m.item || ''))
      .join('|');
  }
  /* 11-07 망령 「버텨라! — PL 이 공격 창을 열어도 나와야지」: 맞을 때 쓰는 4식(버텨라! · 물러나! · 피해라!)을 선행 입력했으면 턴 개시 뒤 순서 열쇠에 그 칸(g4)을 올린다 —
    숨은 지시를 못 읽는 PL 화면도 공격 창 앞에서 선행 발동할 수 있게. 지시가 잠긴 뒤(phase 1)에만 올라간다 */
  const HIT4 = ['버텨라!', '물러나!', '피해라!'];
  const okNow = (b, tid) => {
    const ok = ((b.cmds || {})[tid] || {}).ok;
    return ok && ok.key === turnKey(b) ? ok : null;
  };
  function okeyNeed(b, tid) {
    if (+b.phase !== 1) return '';
    const sig = prioSig(b, tid);
    return (okNow(b, tid) || {}).sig === sig ? '' : 'ok:' + sig;
  }
  async function publishOk(tid) {
    const cm = await readCmd(tid);
    if (cm === undefined) return false;
    const b = ctx().b;
    const t = (b.trainers || {})[tid];
    if (!t || +b.phase !== 1) return;
    const ok = { key: turnKey(b), sig: prioSig(b, tid), m: {} };
    for (const m of Object.values(b.mons || {})) {
      if (!liveMon(b, tid, m.id)) continue;
      const x = ((cm || {}).mons || {})[m.id] || {};
      ok.m[m.id] = okeyOf(m, x);
      if (preCounts(t, x, m)) ok.m[m.id].pi = 1;
      if (x.order && HIT4.includes(OO().orderName(t, x.order))) ok.m[m.id].g4 = x.order;
    }
    if (upCounts(t, (cm || {}).upots)) ok.pre = 1;
    await A().set(['battle', 'cmds', tid, 'ok'], ok);
  }
  const autoSleep = ms => new Promise(r => setTimeout(r, ms));
  /* 좌석이 「턴 진행 ▶」을 누르면 남의 지시는 순서 열쇠로만 안다 — 접속한 주인이 아직 안 올렸으면 잠깐(3초까지) 기다린다 */
  async function waitKeys() {
    for (let k = 0; k < 12; k++) {
      const c = ctx();
      if (c.gm) return;
      const late = allEntered(c.b).some(s => !okNow(c.b, s.mon.tid) && autoOwner(c, s.mon.tid, AUTO.okey));
      if (!late) return;
      await autoSleep(250);
    }
  }

  /* ---------- 두 창이 같이 하지 않게 ----------
    같은 자리를 PC 와 휴대폰으로 같이 열어 두면 두 창 모두 「맡는 창」이고, 대신하려는 GM 창과 막 깨어난 주인 창이 겹칠 수도 있다 —
    시작 표를 쓰고 잠시 뒤에도 내 표면 진행한다 (턴 개시의 tsOpen 과 같은 방식. 난수는 쓰지 않는다 — 시뮬 씨앗) */
  const CLAIM = { n: 0 };
  async function claimAuto(tid, slot) {
    const by = myPid() + ':' + Date.now() + ':' + ++CLAIM.n;
    if (!(await A().set(['battle', 'cmds', tid, slot], { by }))) return false;
    await autoSleep(500);
    return (((ctx().b.cmds || {})[tid] || {})[slot] || {}).by === by;
  }

  /* ---------- 두 단계 고유 ② ----------
    턴 개시 때 ① 을 쓴(preDone 이번 턴) 트레이너가 선행 입력한 ② 를 저절로 발동 — 고른 기술(utm)이 공개된다 (11-11)
    12-01 망령 「선언 지정 했다는데 왜 안뜬다는거야?」: 턴 개시 순간에 저장된 선언이 없어도 끝내지 않는다 — 지시를 저장할 때(cmdSaved)와 「턴 진행 ▶」 마다 다시 본다
    12-03 망령 「은관 저장했는데도 표시가 안 된다」: 남의 숨긴 지시를 못 읽는 화면이 「저장된 지시가 없다」고 잘못 적었다 — 맡는 창만 본다 */
  const TWO_MISS = new Map(),
    TWO_SAVED = new Map(),
    TWO_SAID = new Set();
  /* 이번 턴에 ② 를 이미 걸었나 (fireSpecial 이 cmds.fired._t.pot['u2:이름'] 에 적는다 — cmds 는 턴 개시에 비워진다) */
  function twoFired(b, tid, name) {
    return !!(((((b.cmds || {})[tid] || {}).fired || {})._t || {}).pot || {})['u2:' + name];
  }
  /* 이번 턴에 ① 을 썼고 ② 가 아직 안 걸린 두 단계 고유의 이름 */
  function twoLeft(b, tid) {
    const t = (b.trainers || {})[tid] || {};
    return (t.unique || []).filter(u => u && u.name && twoStage(u.eff) && preDoneOf(t, u.name) && !twoFired(b, tid, u.name)).map(u => u.name);
  }
  /* 한 번 봤는데 선언이 없던 것(TWO_MISS)은 지시가 다시 저장될 때까지 읽지 않는다 */
  function twoStageNeed(b, tid) {
    const L = +b.phase === 1 ? twoLeft(b, tid) : [];
    if (!L.length) return '';
    const saved = (((A().ST.state.pub || {})[tid] || {}).csav || {}).at || 0;
    const key = openKey(b) + '|' + saved + '|' + L.join('·');
    return TWO_MISS.get(tid) === key ? '' : key;
  }
  /* 12-01 망령 「이번에도 … 안떴다는데?」: GM 이 모는 NPC 등은 지시 창에서 ② 를 고르고 「저장」 · 「준비 완료」 없이 턴을 여는 일이 많다 —
    이 화면의 지시 창에 ② 선언이 있으면 읽기 전에 먼저 저장한다 (같은 내용은 한 번만 · 자리 주인이 있는 트레이너의 지시는 GM 이 건드리지 않는다) */
  async function twoStageSave(tid) {
    const c = ctx();
    const cur = cmdNow(tid, c.b);
    if (!cur || (c.gm && seatOwned(c, tid))) return;
    if (!twoLeft(c.b, tid).some(n => (cur.upots || []).includes(n))) return;
    const now = openKey(c.b) + JSON.stringify(cleanCmd(cur));
    if (TWO_SAVED.get(tid) === now) return;
    TWO_SAVED.set(tid, now);
    await saveCmd(tid, true);
  }
  function twoStageMissing(tid, name, cm) {
    const b = ctx().b;
    const key = openKey(b) + '|' + tid + '|' + name;
    if (TWO_SAID.has(key)) return;
    TWO_SAID.add(key);
    const up = (cm && cm.upots) || [];
    const found = !cm ? '이번 턴에 저장된 지시가 없다' : `저장된 지시의 고유 선행: ${up.length ? up.map(n => '『' + n + '』').join(' ') : '없음'}`;
    A().sysLog(
      `【고유】 ${b.trainers[tid].name} 『${name}』 ② — 저장된 선행 입력(기술 선언)이 아직 없다 (${found}). 지시 창에서 ② 를 고르고 「저장」하면 발동한다`,
      'battle'
    );
  }
  async function twoStageTrainer(tid) {
    await twoStageSave(tid);
    const key = twoStageNeed(ctx().b, tid);
    const cm = await readCmd(tid);
    if (cm === undefined) return false;
    const declared = [];
    for (const name of twoLeft(ctx().b, tid)) {
      if (((cm && cm.upots) || []).includes(name)) declared.push(name);
      else twoStageMissing(tid, name, cm);
    }
    if (declared.length && (await claimAuto(tid, 'two')))
      for (const name of declared) if (!twoFired(ctx().b, tid, name)) await fireSpecial(tid, null, 'uq', name, 'pre');
    if (key) TWO_MISS.set(tid, twoStageNeed(ctx().b, tid) || key);
  }

  /* ---------- 선행 발동 ----------
    「턴 진행 ▶」을 누른 화면이 battle.tstep 을 2 로 올리면(preFireStage) 트레이너마다 맡는 창이 제 몫을 한 번 건다.
    표시는 cmds[tid].pf = { by 시작 표, done 끝남, man 손으로 할 것이 남음 } — cmds 는 턴 개시에 비워진다. 무엇이 남았는지는 적지 않는다(모두가 읽는 칸) */
  const pfOf = (b, tid) => ((b.cmds || {})[tid] || {}).pf || {};
  function preFireNeed(b, tid) {
    if (+b.phase !== 1 || !(+b.tstep >= 2) || pfOf(b, tid).by) return '';
    return Object.keys(b.mons || {}).some(mid => liveMon(b, tid, mid)) ? 'pf' : '';
  }
  const firedOf = (tid, mid) => (((ctx().b.cmds || {})[tid] || {}).fired || {})[mid] || {};
  /* 발동하지 않은 턴 개시 고유 선행이 남았나 */
  function uniqLeft(t, tid, ups) {
    return (ups || []).some(n => {
      if (!upCounts(t, [n])) return false;
      const u = (t.unique || []).find(q => q && q.name === n);
      if (u && twoStage(u.eff)) return !twoFired(ctx().b, tid, n);
      return !Object.values(((ctx().b.cmds || {})[tid] || {}).fired || {}).some(f => ((f || {}).pot || {})['u:' + n]);
    });
  }
  async function preFire(tid) {
    /* 가려져 있던 창은 옛 상태로 깨어난다 — 그 사이 GM 창이 대신 걸었을 수 있으니 먼저 맞춘다 */
    if (A().resync) await A().resync('선행 발동 전');
    const cm = await readCmd(tid);
    if (cm === undefined) return false;
    const b = ctx().b;
    if (!preFireNeed(b, tid)) return;
    const t = b.trainers[tid];
    const any =
      !!cm && (upCounts(t, cm.upots) || Object.entries(cm.mons || {}).some(([mid, x]) => liveMon(b, tid, mid) && preCounts(t, x, b.mons[mid])));
    const pf = ['battle', 'cmds', tid, 'pf'];
    if (!any) return A().set(pf, { by: myPid(), done: 1, man: 0 });
    if (!(await claimAuto(tid, 'pf'))) return;
    const key = openKey(ctx().b);
    const hand = await preFireAll(tid, cm);
    if (openKey(ctx().b) === key) await A().set(pf, { by: myPid(), done: 1, man: hand ? 1 : 0 });
  }
  /* 지령(6령 · 영창) → 턴 개시에 쓰는 4식 · 결계 → 턴 개시에 쓰는 선행 포텐셜. 돌려주는 값 = 손으로 할 것이 남았나
    10-31 망령 「4식 · 6령 쓰는 방식이 시뮬과 다르다 — 꼭 고쳐」: 선행 입력한 지령은 턴 개시 때 저절로 「선행 발동」. 횟수는 턴 개시에서 깎였으니 효과만 건다 (깎기 전이면 fireOrder('pre')가 1 깎고 건다)
    11-03 21:54 · 11-06 망령 「십계 턴 개시 발동」: 십계 4식(결계 · 법계)과 글에 「턴 개시」가 있는 4식도 여기서 */
  async function preFireAll(tid, cm) {
    const t = ctx().b.trainers[tid];
    const mons = Object.entries(cm.mons || {}).filter(([, x]) => x);
    const got = { command: [], order: [], pot: [], left: [], hand: false };
    for (const [mid, x] of mons) await preFireOrder(got, tid, mid, 'command', x.command);
    for (const [mid, x] of mons) await preFireOrder(got, tid, mid, 'order', x.order);
    for (const [mid, x] of mons) for (const pn of x.pots || []) await preFirePot(got, tid, mid, pn);
    if (got.command.length) A().sysLog(`【지령 자동 발동】 선행 입력한 지령 · 영창\n${got.command.join('\n')}`, 'battle');
    if (got.order.length) A().sysLog(`【명령 자동 발동】 선행 입력한 결계 · 턴 개시 4식\n${got.order.join('\n')}`, 'battle');
    if (got.pot.length || got.left.length)
      A().sysLog(
        `【선행 발동】${got.pot.length ? '\n저절로: ' + got.pot.join(' · ') : ''}${got.left.length ? '\n' + got.left.join('\n') : ''}`,
        'battle'
      );
    return got.hand || uniqLeft(t, tid, cm.upots);
  }
  /* 11-06 망령 「버텨라가 선행 입력 때 선행 타이밍에 뜬다 — 뜨면 안 된다」: 턴 개시에 쓰지 않는 4식(맞을 때 공격 창이 쓰는 버텨라! · 피해라! …)은 목록에 올리지 않는다.
    11-06 망령 「십계는 선행을 안 보여준다」: 걸리지 않은 것(남은 횟수 · 한 턴 하나 · 받을 수 없는 상태)은 이름과 할 일을 적는다 */
  async function preFireOrder(got, tid, mid, kind, key) {
    const b = ctx().b;
    const m = liveMon(b, tid, mid);
    if (!key || !m || firedOf(tid, mid)[kind]) return;
    const name = pName(b, tid, kind, key);
    if (kind === 'order' && !ordAtStart(name)) return;
    try {
      await fireOrder(tid, mid, kind, key, 'pre');
    } catch (e) {
      console.warn('선행 발동', kind, e);
    }
    const who = `${b.trainers[tid].name} · ${m.name} `;
    if (firedOf(tid, mid)[kind]) got[kind].push(`${who}『${name}』`);
    else if (kind === 'command')
      got.command.push(`${who}『${name}』 — 걸리지 않았다 (같은 무리 한 턴 하나 · 받을 수 없는 상태 — 「포텐셜 발동」에서 확인)`);
    else {
      got.left.push(`${who}명령 『${name}』 — 걸리지 않았다 (남은 횟수 · 한 턴 하나 · 받을 수 없는 상태 — 「포텐셜 발동」에서 확인)`);
      got.hand = true;
    }
  }
  /* 11-03 21:00 망령 「교대 뒤 선행 포텐셜」 · 「선행 포텐셜도 지령처럼 저절로」 · 「메진 전용을 선행 입력해 둬도 턴 개시에 알려 주지도 발동하지도 않아 깜빡」:
    턴 개시에 쓰는 선행 포텐셜(preWhen 'now')만 — 전용은 fireSpecial(횟수 · 컷인 · 구문), 메가진화 전용은 폼도, 일반은 「사용」(횟수 −1 · 구문). 구문 없는 효과는 이름을 적어 알린다 */
  async function preFirePot(got, tid, mid, pn) {
    const m = liveMon(ctx().b, tid, mid);
    if (!m) return;
    if (preWhen(pn, m) !== 'now') {
      got.hand = true;
      return;
    }
    const spec = specialPots(m).find(q => q.p.name === pn);
    if ((firedOf(tid, mid).pot || {})[(spec ? 'e:' : 'p:') + pn]) return;
    const plain = spec ? null : potList(m).find(q => q.name === pn);
    const used = (m.potUses || {})[pn];
    if (spec ? spec.left !== null && spec.left <= 0 : plain && (used == null ? plain.max : +used) <= 0) {
      preNote(mid, `${m.name} 『${pn}』 — 남은 횟수가 없다`);
      got.hand = true;
      return;
    }
    const a = FX() && FX().autoOf(m, 'pot', pn);
    const auto = !!(a && a.ops && a.ops.length && !a.manual);
    try {
      const mega = spec ? await preFireSpecial(tid, m, spec) : false;
      if (!spec) await preFirePlain(tid, m, pn, plain, auto);
      got.pot.push(`${m.name} 『${pn}』${mega ? ' → 메가진화' : ''}`);
      if (auto || mega) return;
      got.left.push(`${m.name} 『${pn}』 — 효과는 손으로`);
      got.hand = true;
    } catch (e) {
      console.warn('선행 포텐셜', e);
    }
  }
  /* 전용 — 메가진화 전용이면 폼도 바꾸고 true */
  async function preFireSpecial(tid, m, spec) {
    const pn = spec.p.name;
    await fireSpecial(tid, m.id, 'ex', pn, 'pre');
    if (!/메가진화/.test(pn + ' ' + (spec.p.eff || ''))) return false;
    const now = () => (ctx().b.mons || {})[m.id] || m;
    const form = formsOf(now()).findIndex(f => f && f.kind === '메가진화');
    if (form < 0) return false;
    if (!now().form0) await doForm(m.id, form);
    return true;
  }
  async function preFirePlain(tid, m, pn, plain, auto) {
    if (plain) await action({ act: 'usepot', mid: m.id, pot: pn });
    else if (auto) await fireAuto(m.id, 'pot', pn, { quiet: true, manual: 1 });
    else {
      const src = potSrc(m).find(q => q && q.name === pn) || {};
      A().sysLog(`【포텐셜】 ${m.name} 『${pn}』 【선행】`, 'battle', {
        mid: m.id,
        img: m.image || '',
        eff: String(src.eff || '')
          .replace(/<br\s*\/?>/g, '\n')
          .slice(0, 400)
      });
    }
    await A().set(['battle', 'cmds', tid, 'fired', m.id, 'pot', 'p:' + pn], 1);
  }

  /* ---------- 「턴 진행 ▶」을 누른 화면: 선행 발동 단계 ---------- */
  const STAGE = { at: 0, n: 0 };
  const STAGE_START_MS = 6000,
    STAGE_RUN_MS = 30000;
  /* 선행이 있는 트레이너마다 맡는 창이 끝낼 때까지 기다린다. true = 행동 순서로 넘어가도 된다 · false = 손으로 할 것이 남아 멈춘다(또는 그 사이 다른 화면이 진행했다) */
  async function preFireStage(pre) {
    const tids = Object.keys(pre).filter(t => (ctx().b.trainers || {})[t]);
    if (!tids.length) return true;
    const key = openKey(ctx().b);
    const n = ++STAGE.n;
    const here = () => n === STAGE.n && openKey(ctx().b) === key && +ctx().b.phase === 1;
    STAGE.at = Date.now();
    try {
      await A().set(['battle', 'tstep'], 2);
      await autoMine('fire', tids);
      await preFireWait(tids, here);
    } finally {
      if (n === STAGE.n) STAGE.at = 0;
    }
    if (!here()) return false;
    const b = ctx().b;
    const left = tids.filter(t => !pfOf(b, t).done || pfOf(b, t).man);
    if (left.length) preFireLeft(b, left);
    return !left.length;
  }
  /* 시작 표가 STAGE_START_MS 안에 안 뜨거나(맡을 창이 없음), 시작하고 STAGE_RUN_MS 가 지나면(고르는 창을 열어 둔 채) 더 기다리지 않는다 */
  async function preFireWait(tids, here) {
    const t0 = Date.now(),
      began = {};
    const waiting = t => {
      const pf = pfOf(ctx().b, t);
      if (pf.done || (!pf.by && !autoOwner(ctx(), t, AUTO.fire))) return false;
      if (pf.by && !began[t]) began[t] = Date.now();
      return pf.by ? Date.now() - began[t] < STAGE_RUN_MS : Date.now() - t0 < STAGE_START_MS;
    };
    while (here() && tids.some(waiting)) await autoSleep(200);
  }
  function preFireLeft(b, left) {
    const name = tid => b.trainers[tid].name || '?';
    for (const tid of left) {
      const t = b.trainers[tid];
      /* 10-24 제보: 긴 영문이 큰 글자 칸에서 겹쳤다 — 이름은 크게, 영문은 대사 칸으로 */
      cutFire(
        't:' + tid,
        firerOf(t, '').img,
        '『지령』 & 『포텐셜』 발동',
        t.name,
        t.side === 'left' ? '#1f6fd1' : '#e3101f',
        'You used the Potential!'
      );
    }
    const idle = left.filter(tid => !pfOf(b, tid).done);
    A().sysLog(
      `【『지령』 & 『포텐셜』 발동】\n${left.map(name).join(' · ')}\n${idle.length ? `${idle.map(name).join(' · ')} — 주인 화면이 아직 끝내지 않아 저절로 다 걸지 못했다\n` : ''}남은 선행(고유 · 명령 · 조건 때 쓰는 포텐셜)은 「포텐셜 발동」 → 「선행 발동」 (지령 · 턴 개시에 쓰는 선행 포텐셜은 저절로 걸었다 · 놓쳤으면 행동 순서 · 행동 처리 중에도 발동할 수 있다)\n끝나면 「턴 진행 ▶」`,
      'battle'
    );
  }

  /* ---------- 차례 공개 ----------
    차례가 온 포켓몬의 지시를 맡는 창이 연다. 12-27 망령 「아우로라측 포켓몬들이 행동 차례가 됐을 때 자동적으로 기술 공개가 안 되는」: 좌석이 턴을 열면 GM 화면이 GM 몫까지 멈췄다 */
  function revealNeed(b, tid) {
    if ((+b.phase || 0) < 2) return '';
    const o = (b.order || [])[+b.orderIdx || 0];
    return o && liveMon(b, tid, o.mid) && !revealed(b, tid, o.mid) ? String(o.mid) : '';
  }
  async function revealTurn(tid) {
    const mid = revealNeed(ctx().b, tid);
    if (mid) await revealOne(tid, mid, true);
  }
