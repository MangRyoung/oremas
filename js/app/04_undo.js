  /* ── 조각 04_undo.js — 방금 조작 되돌리기 · 다시 하기 · 조작 기록 ── */
  /* 12-21 망령 「웹툴쪽 조작 자유도도 개선해둬」: 잘못 누른 것을 어느 방에서나 되돌린다. 상태 쓰기가 모두 지나가는 줄(wqPush) 한곳에서
     「내가 쓰기 전 값 · 쓴 값」을 바뀐 칸만 적어 두고(undoRecord), 위 띠 ↶ · Ctrl+Z 로 거꾸로 쓴다.
     · 묶음 하나 = 손짓 한 번(누르기 · 글쇠)과 그 뒤에 이어진 쓰기. 손짓 없이 도는 쓰기(남의 조작에 이어진 자동 처리)는 「자동 처리」 묶음으로 따로 둔다
     · 그 사이 남이 바꾼 칸은 건드리지 않는다(내가 쓴 값 그대로인 칸만 되돌린다)
     · 이 화면에서 한 조작만 · 새로고침하면 비워진다. 채팅 · 로그와 비밀 칸(지시 · 플롯)은 되돌리지 않는다
     · 아컴호러 탁자(battle.mkh)는 제 되돌리기가 따로 있어 담지 않는다 */
  const UNDO = { room: null, list: [], redo: [], hand: null, busy: false, mute: false };
  const UNDO_MAX = 60;
  const UNDO_BYTES = 12e6;
  const UNDO_HAND_MS = 8000;
  const UNDO_AUTO_MS = 1500;
  /* 되돌릴 수 있는 칸: 뿌리마다 「담는 아래 칸」(only) 또는 「빼는 아래 칸」(skip). 연출 · 물음 · 읽어 온 표처럼 되돌려도 뜻이 없는 것은 뺀다 */
  const UNDO_ROOTS = {
    battle: { skip: ['mkh', 'dexAsk', 'asks', 'host', 'deadline'] },
    roster: {},
    ready: {},
    rp: { only: ['bg', 'bgm', 'map', 'scenes', 'extras', 'clue', 'clueLib', 'notices', 'stage', 'center', 'caption', 'bgList'] }
  };
  const UNDO_SG_SKIP = ['fx', 'ask', 'redo', 'sceneTables', 'hen', 'gloss'];
  /* 로그 글이 없는 조작의 이름 — 칸 이름만 말하고 내용은 적지 않는다 */
  const UNDO_LABELS = [
    [/^battle\|sg\|cyclog/, '사이클 기록'],
    [/^battle\|sg/, '시노비 전투 진행'],
    [/^battle\|trainers\|[^|]*\|sg\|life/, '생명력 칸'],
    [/^battle\|trainers\|[^|]*\|sg\|items/, '소지품'],
    [/^battle\|trainers\|[^|]*\|sg/, '닌자 상태'],
    [/^battle\|mons/, '포켓몬 상태'],
    [/^battle\|trainers/, '트레이너 상태'],
    [/^battle\|cmds/, '지시'],
    [/^battle\|field/, '필드'],
    [/^battle\|order/, '행동 순서'],
    [/^battle/, '배틀 진행'],
    [/^roster/, '시트'],
    [/^ready/, '준비 표시'],
    [/^rp\|bgm/, 'BGM'],
    [/^rp\|(bg|bgList)/, '배경'],
    [/^rp\|map/, '지도'],
    [/^rp\|clue/, '단서'],
    [/^rp/, 'RP 화면']
  ];
  const copyJ = v => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
  /* 서버를 한 바퀴 돌면 칸 차례가 바뀌므로 차례를 맞춘 글로 견준다 */
  function steadyJ(v) {
    if (Array.isArray(v)) return '[' + v.map(steadyJ).join() + ']';
    if (!isObj(v)) return JSON.stringify(v === undefined ? null : v);
    return (
      '{' +
      Object.keys(v)
        .filter(k => v[k] !== undefined && v[k] !== null)
        .sort()
        .map(k => JSON.stringify(k) + ':' + steadyJ(v[k]))
        .join() +
      '}'
    );
  }
  function undoable(p) {
    const rule = UNDO_ROOTS[p[0]];
    if (!rule) return false;
    if (rule.only && !rule.only.includes(p[1])) return false;
    if ((rule.skip || []).includes(p[1])) return false;
    if (p[0] === 'battle' && p[1] === 'sg' && UNDO_SG_SKIP.includes(p[2])) return false;
    return !(p[1] === 'trainers' && p[3] === 'sg' && p[4] === 'rr');
  }
  const getAt = (root, p) => p.reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), root);
  function putAt(root, p, v) {
    const box = p.slice(0, -1).reduce((o, k) => (o[k] = o[k] !== null && typeof o[k] === 'object' ? o[k] : {}), root);
    if (v === null || v === undefined) delete box[p[p.length - 1]];
    else box[p[p.length - 1]] = copyJ(v);
  }
  /* 손짓: 진짜 누르기 · 글쇠만 센다(스크립트가 부른 click 은 아니다) */
  function undoTouch(e) {
    if (!e.isTrusted || (e.type === 'keydown' && /^(Control|Shift|Alt|Meta)$/.test(e.key))) return;
    UNDO.hand = { at: Date.now(), auto: false, name: '' };
  }
  addEventListener('pointerdown', undoTouch, true);
  addEventListener('keydown', undoTouch, true);
  /* 지금 쓰기가 딸린 손짓. 마지막 움직임에서 한참 지났으면 손짓이 아니라 자동 처리다 */
  function undoHand() {
    const now = Date.now();
    const h = UNDO.hand;
    if (!h || now - h.at > (h.auto ? UNDO_AUTO_MS : UNDO_HAND_MS)) UNDO.hand = { at: now, auto: true, name: '' };
    else if (h.auto) h.at = now;
    return UNDO.hand;
  }
  /* 공개 로그의 첫 줄을 그 조작의 이름으로 (sysLog 가 공개 줄을 쓰기 직전에 부른다 — 귓속말로 간 줄은 이름이 되지 않는다) */
  function undoName(hand, text) {
    if (!hand.name)
      hand.name = String(text || '')
        .split('\n')[0]
        .slice(0, 70);
  }
  function undoTitle(entry) {
    const key = entry.ops[0].p.join('|');
    const what = entry.hand.name || (UNDO_LABELS.find(([re]) => re.test(key)) || ['', '조작'])[1];
    return entry.hand.auto ? `자동 처리 · ${what}` : what;
  }
  /* wqPush 가 칸 하나를 화면에 얹기 직전에 부른다 */
  function undoRecord(p, value) {
    if (UNDO.mute || !UNDO_ROOTS[p[0]] || (p.length > 1 && !undoable(p))) return;
    if (UNDO.room !== ST.room) Object.assign(UNDO, { room: ST.room, list: [], redo: [] });
    const before = getAt(ST.state, p);
    const rows = diffOps(p, before, value, 3)
      .filter(([q]) => undoable(q))
      .map(([q, after]) => ({ p: q, b: copyJ(getAt(before, q.slice(p.length))), a: copyJ(after) }));
    if (rows.length) undoKeep(undoHand(), rows);
  }
  function undoKeep(hand, rows) {
    let entry = UNDO.list.find(x => x.hand === hand);
    if (!entry) {
      entry = { hand, at: Date.now(), ops: [], size: 0 };
      UNDO.list.push(entry);
      if (!hand.auto) UNDO.redo = [];
    }
    entry.ops.push(...rows);
    entry.size += JSON.stringify(rows).length;
    let total = UNDO.list.reduce((sum, x) => sum + x.size, 0);
    while (UNDO.list.length > 1 && (UNDO.list.length > UNDO_MAX || total > UNDO_BYTES)) total -= UNDO.list.shift().size;
    undoButton();
  }
  /* 되돌릴 쓰기를 셈한다: 뒤에서부터(다시 하기는 앞에서부터) 지금 값이 견줄 값과 같은 칸만. left = 그 사이 남이 바꿔 둔 칸 수 */
  function undoPlan(entries, back) {
    const now = {};
    Object.keys(UNDO_ROOTS).forEach(k => (now[k] = copyJ(ST.state[k])));
    const steps = entries.flatMap(x => (back ? x.ops.slice().reverse() : x.ops));
    const ops = [];
    let left = 0;
    for (const s of steps) {
      const [have, put] = back ? [s.a, s.b] : [s.b, s.a];
      if (steadyJ(getAt(now, s.p)) !== steadyJ(have)) {
        left++;
        continue;
      }
      putAt(now, s.p, put);
      ops.push([s.p, put]);
    }
    return { ops: wqSqueeze(ops), left };
  }
  /* entries = 되돌릴 차례대로. back = 되돌리기 / 아니면 다시 하기 */
  async function undoRun(entries, back) {
    const word = back ? '되돌리기' : '다시 하기';
    if (UNDO.busy || !entries.length) return;
    let plan = undoPlan(entries, back);
    if (!plan.ops.length) toast(`${word} — 그 사이 다른 조작으로 모두 바뀌어 손댈 칸이 없다`);
    if (plan.ops.length && plan.left) {
      const go = await askOk(
        `그 뒤에 다른 사람이나 다른 화면이 바꾼 칸이 ${plan.left}곳 있다.\n그 칸은 지금 값 그대로 두고 나머지만 ${back ? '되돌릴까' : '다시 할까'}?`,
        '나머지만',
        '그만'
      );
      if (!go) return;
      plan = undoPlan(entries, back);
    }
    const [from, to] = back ? [UNDO.list, UNDO.redo] : [UNDO.redo, UNDO.list];
    entries.forEach(x => from.splice(from.indexOf(x), 1));
    if (plan.ops.length) {
      await undoWrite(plan.ops);
      to.push(...entries);
      const mine = entries.filter(x => !x.hand.auto);
      const names = undoTitle(mine[0] || entries[0]) + (mine.length > 1 ? ` 까지 ${mine.length}개` : '');
      toast(`${back ? '↶' : '↷'} ${word} — ${names}`);
      sysLog(`${back ? '↶' : '↷'} ${word} — ${names}`, 'battle', { privDone: 1 });
    }
    undoButton();
  }
  /* 서버는 한 번에 400칸까지 받는다 */
  async function undoWrite(ops) {
    UNDO.busy = true;
    try {
      for (let i = 0; i < ops.length; i += 350) {
        UNDO.mute = true;
        wqPush(ops.slice(i, i + 350));
        UNDO.mute = false;
        await flush();
      }
      /* 턴 · 단계가 되돌아가면 이 화면이 적던 지시도 처음부터 (「턴 처음」 되돌리기와 같다) */
      if (window.OM_BATTLE_UI && ops.some(([p]) => p[0] === 'battle' && /^(turn|phase)$/.test(p[1]))) window.OM_BATTLE_UI.resetLocal();
      if (window.OM_SG_UI && window.OM_SG_UI.afterUndo) await window.OM_SG_UI.afterUndo(ops);
    } finally {
      UNDO.busy = false;
    }
  }
  const undoList = () => (UNDO.room === ST.room ? UNDO.list : []);
  const redoList = () => (UNDO.room === ST.room ? UNDO.redo : []);
  /* ↶ · Ctrl+Z 는 내 마지막 조작과 그 뒤에 이어진 자동 처리까지 — 자동 처리만 따로 되돌리려면 조작 기록 창에서 */
  function undoLast() {
    const list = undoList();
    const at = list.map(x => !x.hand.auto).lastIndexOf(true);
    if (at < 0) return toast('되돌릴 조작이 없다 — 이 화면에서 한 조작만 되돌린다');
    return undoRun(list.slice(at).reverse(), true);
  }
  function redoLast() {
    if (!redoList().length) return toast('다시 할 조작이 없다');
    return undoRun(redoList().slice(-1), false);
  }
  /* 위 띠의 ↶ — 되돌릴 것이 있을 때만 또렷하게, 무엇을 되돌리는지는 말풍선으로 */
  function undoButton() {
    const b = $('#undoBtn');
    if (!b) return;
    const last = undoList()
      .filter(x => !x.hand.auto)
      .slice(-1)[0];
    b.classList.toggle('dim', !last);
    b.title = last ? `되돌리기 (Ctrl+Z) — ${undoTitle(last)}` : '되돌릴 조작이 없다';
  }
  const undoBtnsHtml = () =>
    '<span class="undobtns"><button class="btn sm ghost dim" id="undoBtn" aria-label="방금 조작 되돌리기">↶</button><button class="btn sm ghost" id="undoMore" title="조작 기록 — 여러 개 한꺼번에 되돌리기 · 다시 하기(Ctrl+Shift+Z)" aria-label="조작 기록">▾</button></span>';
  function bindUndoBtns() {
    if (!$('#undoBtn')) return;
    $('#undoBtn').onclick = undoLast;
    $('#undoMore').onclick = openUndoList;
    undoButton();
  }
  const undoClock = at => new Date(at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  function openUndoList() {
    const done = undoList().slice().reverse();
    const undone = redoList();
    const row = (x, i, kind) =>
      `<button type="button" class="undorow ${kind} ${x.hand.auto ? 'auto' : ''}" data-${kind}="${i}"><small>${undoClock(x.at)}</small><b>${esc(undoTitle(x))}</b><i>${kind === 'undo' ? (i ? '여기까지 되돌리기' : '되돌리기') : '다시 하기'}</i></button>`;
    const list = undone.map((x, i) => row(x, i, 'redo')).join('') + done.map((x, i) => row(x, i, 'undo')).join('');
    const md = openModal(
      `<div class="mhead"><h2>조작 기록</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="small muted undonote">이 화면에서 한 조작이다. 줄을 누르면 그 조작까지 한꺼번에 되돌린다. 새로고침하면 비워지고, 채팅과 로그는 그대로 남는다.</div><div class="undolist">${list || '<div class="small dim">아직 한 조작이 없다</div>'}</div>`
    );
    md.querySelectorAll('.undorow').forEach(
      b =>
        (b.onclick = () => {
          closeModal();
          if (b.dataset.undo) undoRun(done.slice(0, +b.dataset.undo + 1), true);
          else undoRun(undone.slice(+b.dataset.redo).reverse(), false);
        })
    );
  }
  /* Ctrl+Z / Ctrl+Shift+Z · Ctrl+Y. 글 적는 칸 · 열린 창 · 시트 탭(시트 기록이 따로 있다) · 아컴호러 탁자(제 되돌리기)에서는 비켜 선다 */
  addEventListener('keydown', e => {
    const key = e.key.toLowerCase();
    if (!(e.ctrlKey || e.metaKey) || e.altKey || (key !== 'z' && key !== 'y') || e.defaultPrevented) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (!ST.room || !ST.role || VIEW === 'sheet' || ((ST.state.rp || {}).sys === 'mkh' && VIEW === 'battle')) return;
    if (document.querySelector('.modalbg')) return;
    e.preventDefault();
    if (key === 'y' || e.shiftKey) redoLast();
    else undoLast();
  });
