  /* ── 조각 102_log_window.js — 로그 저장 창 ── */
  /* 01-03 망령 「이거 개선 좀 하고. 특히 로그쪽에 어디 탭으로 보낼지라던지도」: 왼쪽 = 무엇을 담을지, 오른쪽 = 어디로 보낼지(파일 · 세션 노트 「로그」 탭의 폴더), 아래 = 단추 하나.
    모양은 css/logsave.css. 고른 것은 LOGSAVE_KEY 에, 마지막으로 보낸 폴더는 캠페인마다 LOGBOX_KEY 에 기억한다 */
  const LOGBOX_KEY = 'om_logbox';
  const LOG_RANGES = [
    ['all', '전체'],
    ['sec', '씬 · 배틀별'],
    ['real', '보낸 날짜'],
    ['game', '게임 속 날짜']
  ];
  const LOG_KINDS = [
    ['chat', '대화'],
    ['dice', '주사위'],
    ['battle', '배틀 · 시스템'],
    ['fx', '표정 · 감정 연출'],
    ['bgm', 'BGM 곡 링크'],
    ['sms', '문자'],
    ['whisper', '내 귓속말']
  ];
  const LOG_OOC = [
    ['off', '빼기'],
    ['with', '함께 넣기'],
    ['only', '잡담만']
  ];
  const LOG_DEST = [
    ['file', '파일로 받기'],
    ['note', '세션 노트로'],
    ['both', '둘 다']
  ];
  const LOG_LOOK = [
    ['img', '올린 그림'],
    ['days', '날짜 구분선'],
    ['narr', '지문은 기울임']
  ];
  const LOG_SELECTS = [
    [
      'pav',
      '얼굴 그림',
      [
        ['0', '없음'],
        ['28', '작게'],
        ['36', '보통'],
        ['52', '크게'],
        ['72', '아주 크게']
      ]
    ],
    [
      'pshape',
      '얼굴 모양',
      [
        ['round', '둥글게'],
        ['square', '네모']
      ]
    ],
    [
      'theme',
      '바탕',
      [
        ['dark', '어둡게'],
        ['light', '밝게']
      ]
    ],
    ['size', '글씨', [13, 14, 15, 16, 17, 18, 20].map(v => [String(v), v + 'px'])],
    [
      'merge',
      '같은 사람이 이어 쓴 줄',
      [
        ['', '그대로'],
        ['name', '이름 한 번만'],
        ['join', '한 문단으로']
      ]
    ]
  ];
  const logSegHtml = (key, list, now, label) =>
    `<div class="lgw-seg" role="radiogroup" aria-label="${label}">${list
      .map(
        ([v, l]) =>
          `<label><input type="radio" name="lgw_${key}" data-lsr="${key}" value="${v}" ${now === v ? 'checked' : ''}><span>${l}</span></label>`
      )
      .join('')}</div>`;
  const logChipHtml = (list, o) =>
    `<div class="lgw-chips">${list.map(([k, l]) => `<label><input type="checkbox" data-ls="${k}" ${o[k] ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  const logSelHtml = ([k, l, opts], o) =>
    `<label><small>${l}</small><select data-lsv="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(o[k] ?? '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const logSecName = x => `${x.k === 'scene' ? '씬' : '배틀'} ${x.n || ''}`.trim();
  const logSecKey = x => x.a + '-' + (x.z || '');
  function logWhatHtml(o) {
    return `<section class="lgw-what">
   <div class="lgw-g"><h3>범위</h3>${logSegHtml('rng', LOG_RANGES, o.rng, '범위')}
    <div class="lgw-days" id="lg_days" hidden><input type="date" id="lg_rf" aria-label="처음 날"><span>~</span><input type="date" id="lg_rt" aria-label="마지막 날"><span class="lgw-quick"><button type="button" data-lq="last">마지막 날</button><button type="button" data-lq="7">최근 7일</button><button type="button" data-lq="min">처음부터</button></span></div>
    <div id="lg_sw" hidden><div class="lgw-quick"><button type="button" data-lsq="last">마지막 하나</button><button type="button" data-lsq="scene">씬만</button><button type="button" data-lsq="battle">배틀만</button><button type="button" data-lsq="all">모두</button><button type="button" data-lsq="none">비우기</button></div><div class="lgw-secs" id="lg_secs"></div><label class="lgw-ck"><input type="checkbox" data-ls="each" ${o.each ? 'checked' : ''}> 고른 구역마다 로그 하나씩 따로</label></div></div>
   <div class="lgw-g"><h3>넣을 것</h3><div id="lg_kinds">${logChipHtml(LOG_KINDS, o)}</div></div>
   <div class="lgw-g"><h3>잡담 탭</h3>${logSegHtml('oocm', LOG_OOC, o.oocm, '잡담 탭')}<p id="lg_oocw"></p></div>
  </section>`;
  }
  const logLookHtml = o =>
    `<section class="lgw-look"><div class="lgw-g"><h3>보이는 모양</h3>${logChipHtml(LOG_LOOK, o)}<div class="lgw-sel">${LOG_SELECTS.map(x => logSelHtml(x, o)).join('')}</div></div></section>`;
  function logWhereHtml(o) {
    const note = !!(window.OM_CONFIG || {}).organizerUrl;
    const fmt = [
      ['html', 'HTML'],
      ['txt', 'TXT']
    ];
    return `<section class="lgw-where">
   <div class="lgw-g"><h3>로그 제목</h3><input type="text" id="lg_fn" placeholder="비우면 방 이름과 날짜로" maxlength="120"></div>
   <div class="lgw-g"><h3>보낼 곳</h3>${note ? logSegHtml('dest', LOG_DEST, o.dest, '보낼 곳') : ''}
    <div class="lgw-row" data-lgto="file"><small>파일 형식</small>${logSegHtml('fmt', fmt, o.fmt === 'txt' ? 'txt' : 'html', '파일 형식')}</div></div>
   <div class="lgw-g" data-lgto="note" id="lg_note"><p>세션 노트를 찾는 중…</p></div>
  </section>`;
  }
  /* 세션 노트로 보낼 때의 칸: 캠페인 · 폴더 · 캠페인 안 날짜 */
  function logNoteHtml(W) {
    if (!W.camps) return '<p>세션 노트를 찾는 중…</p>';
    if (!W.camps.length)
      return `<h3>세션 노트</h3><p>이 방은 세션 노트 캠페인과 이어져 있지 않다. 보내면 GM 받은편지함에 남고, GM 이 받으면 노트에 올라간다.</p>${ST.role === 'gm' ? '<button type="button" class="btn sm" data-lglink>노트 캠페인과 잇기</button>' : ''}`;
    const camp = W.camp;
    const pick =
      W.camps.length > 1
        ? `<select id="lg_camp" aria-label="캠페인">${W.camps.map(c => `<option value="${esc(c.id)}" ${c === camp ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`
        : `<b>${esc(camp.name)}</b>`;
    const org = window.OM_CONFIG.organizerUrl;
    const orgHref = `${org}${org.includes('?') ? '&' : '?'}oremas=${encodeURIComponent(ST.room)}&camp=${encodeURIComponent(camp.id)}&cn=${encodeURIComponent(camp.name || '')}`;
    return `<h3>세션 노트 「로그」 탭</h3><div class="lgw-row"><small>캠페인</small>${pick}</div>
   <div class="lgw-fd"><small>폴더</small>${logFolderHtml(W)}</div>
   <label class="lgw-row"><small>캠페인 안 날짜</small><input type="text" id="lg_cdate" value="${esc(W.cdate || '')}" placeholder="선택 · 예: 1788.09.26" title="적어 두면 세션 노트 타임라인에서 이 날짜로 바로 더할 수 있다"></label>
   <p class="lgw-links"><a href="${esc(window.OM_NOTES.notesLink(camp.id))}" target="mangketmon-notes" rel="noopener">세션 노트 열기 ↗</a><a href="${esc(orgHref)}" target="mtlog" rel="noopener" title="이 방 로그를 로그 정리기에서 바로 연다">로그 정리기 열기 ↗</a></p>`;
  }
  function logFolderHtml(W) {
    if (!W.folders) return '<p>폴더를 읽는 중…</p>';
    const tile = (v, l, cls) =>
      `<label class="${cls || ''}"><input type="radio" name="lgw_box" value="${esc(v)}" ${W.box === v ? 'checked' : ''}><span>${esc(l)}</span></label>`;
    return `<div class="lgw-boxes" role="radiogroup" aria-label="폴더">${tile('', '분류 안 함')}${W.folders.map(f => tile(f.id, f.name, 'fd')).join('')}${tile('+', '새 폴더', 'new')}</div><input type="text" id="lg_newbox" placeholder="새 폴더 이름 — 예: 2장" maxlength="30" value="${esc(W.newBox || '')}" ${W.box === '+' ? '' : 'hidden'}>`;
  }
  function logSecsHtml(W) {
    if (!W.all) return '<p>구역을 읽는 중…</p>';
    W.secs = W.secs || logSecs(W.all).reverse();
    if (!W.secs.length) return '<p>아직 구역이 없다. 씬 오픈 · 씬 종료, 장면 타이머, 배틀 「시합 개시」가 구역을 나눈다.</p>';
    return W.secs
      .map(
        (x, i) =>
          `<label><input type="checkbox" data-lsec="${logSecKey(x)}" data-k="${x.k}" ${i ? '' : 'checked'}><i class="${x.k}">${x.k === 'scene' ? '씬' : '배틀'}</i><b>${esc(x.n || '이름 없음')}</b><small>${esc(fmtTime(x.at))}${x.z ? ' ~ ' + esc(fmtTime(x.zat)) : ' ~ 진행 중'} · ${x.rows}줄</small></label>`
      )
      .join('');
  }
  /* 창의 칸 → 설정. 고른 것은 이 브라우저에 남기고, 날짜 · 구역은 이번에만 쓴다 */
  function logReadForm(W) {
    const c = logSaveCfg();
    W.m.querySelectorAll('[data-ls]').forEach(x => (c[x.dataset.ls] = x.checked ? 1 : 0));
    W.m.querySelectorAll('[data-lsv]').forEach(x => (c[x.dataset.lsv] = x.value));
    W.m.querySelectorAll('[data-lsr]:checked').forEach(x => (c[x.dataset.lsr] = x.value));
    c.ooc = c.oocm === 'off' ? 0 : 1;
    if (!(window.OM_CONFIG || {}).organizerUrl) c.dest = 'file';
    try {
      localStorage.setItem(LOGSAVE_KEY, JSON.stringify(c));
    } catch (e) {}
    [c.rf, c.rt] = [$('#lg_rf', W.m).value, $('#lg_rt', W.m).value];
    if (c.rf && c.rt && c.rf > c.rt) [c.rf, c.rt] = [c.rt, c.rf];
    c.secs = [...W.m.querySelectorAll('[data-lsec]:checked')].map(x => x.dataset.lsec);
    c.each = c.rng === 'sec' && c.each ? 1 : 0;
    return c;
  }
  function logDaysOf(W, mode) {
    return W.all ? [...new Set(W.all.map(logDayFn(W.all, mode)).filter(Boolean))].sort() : [];
  }
  function logFillDates(W, mode) {
    const ds = logDaysOf(W, mode);
    const last = ds[ds.length - 1] || '';
    for (const [id, def] of [
      ['#lg_rf', ds[0] || ''],
      ['#lg_rt', last]
    ]) {
      const x = $(id, W.m);
      x.min = ds[0] || '';
      x.max = last;
      if (!x.value || (ds.length && (x.value < ds[0] || x.value > last))) x.value = def;
    }
  }
  /* 지금 고른 폴더 { id, name, add } — 분류 안 함이면 null, 새 폴더에 이름을 안 적었으면 'empty' */
  function logBoxOf(W) {
    if (!W.folders || !W.box) return null;
    if (W.box !== '+') return W.folders.find(f => f.id === W.box) || null;
    const name = String(W.newBox || '').trim();
    if (!name) return 'empty';
    W.newId = W.newId || 'lf_' + Date.now().toString(36);
    return W.folders.find(f => f.name === name) || { id: W.newId, name, add: 1 };
  }
  function logGoWord(W, c) {
    const box = logBoxOf(W);
    const to = box && box !== 'empty' ? `「${box.name}」 폴더로` : '세션 노트로';
    const file = c.fmt === 'txt' ? 'TXT' : 'HTML';
    return { file: `${file} 파일로 받기`, note: `${to} 보내기`, both: `받고 ${to} 보내기` }[c.dest];
  }
  const LOG_OOC_WORD = {
    off: '세션 탭의 줄만 담는다.',
    with: '잡담 줄은 점선 말풍선으로 구별된다(TXT 는 [잡담] 표시).',
    only: '위의 「넣을 것」과 상관없이 잡담 탭의 줄만 담는다.'
  };
  /* 칸이 바뀔 때마다: 안 쓰는 칸 접기 · 몇 줄인지 · 단추 글 */
  function logPaint(W) {
    const c = logReadForm(W);
    const byDay = c.rng === 'real' || c.rng === 'game';
    if (byDay) logFillDates(W, c.rng);
    $('#lg_days', W.m).hidden = !byDay;
    $('#lg_sw', W.m).hidden = c.rng !== 'sec';
    $('#lg_kinds', W.m).classList.toggle('mute', c.oocm === 'only');
    $('#lg_oocw', W.m).textContent = LOG_OOC_WORD[c.oocm];
    W.m.querySelectorAll('[data-lgto]').forEach(x => (x.hidden = c.dest !== 'both' && c.dest !== x.dataset.lgto));
    $('.lgw-body', W.m).classList.toggle('to-note', c.dest !== 'file');
    const go = $('#lg_go', W.m);
    go.textContent = logGoWord(W, c);
    go.disabled = !W.all || W.busy;
    if (W.all) $('#lg_cnt', W.m).innerHTML = logCountHtml(W, logReadForm(W));
  }
  function logCountHtml(W, c) {
    if (c.rng === 'sec' && !c.secs.length) return '<em>구역을 하나 이상 고른다</em>';
    const rows = keepLog(W.all, c);
    if (!rows.length) return '<em>이 범위와 조건에 맞는 줄이 없다</em>';
    const ds = rows.map(logDayFn(W.all, c.rng === 'game' ? 'game' : 'real')).filter(Boolean);
    const md = d => esc(d.slice(5).replace('-', '/'));
    const span = ds.length ? ` · ${md(ds[0])}${ds[0] !== ds[ds.length - 1] ? ' ~ ' + md(ds[ds.length - 1]) : ''}` : '';
    return `<b>${rows.length.toLocaleString()}줄</b>${span}${c.rng === 'game' ? ' (게임 속)' : ''}${c.each && c.secs.length > 1 ? ` · 로그 ${c.secs.length}개` : ''}`;
  }
  /* 이어진 캠페인과 폴더를 읽어 채운다 */
  async function logLoadCamps(W) {
    try {
      W.camps = await window.OM_NOTES.roomCamps();
    } catch (e) {
      W.camps = [];
    }
    await logPickCamp(W, W.camps[0] || null);
  }
  async function logPickCamp(W, camp) {
    W.camp = camp;
    W.folders = null;
    W.box = '';
    logDrawNote(W);
    if (!camp) return;
    const list = await logFoldersOf(camp).catch(() => []);
    if (W.camp !== camp || !W.m.isConnected) return;
    W.folders = list;
    const was = (LS.get(LOGBOX_KEY, {}) || {})[camp.id];
    W.box = list.some(f => f.id === was) ? was : '';
    logDrawNote(W);
  }
  function logDrawNote(W) {
    $('#lg_note', W.m).innerHTML = logNoteHtml(W);
    logPaint(W);
  }
  /* 로그 한 묶음을 만들어 파일로 받고 · 보낸다 */
  async function logOutput(W, c, rows, tag, to) {
    const clean = s => s.replace(/[\\/:*?"<>|]/g, '_');
    const title = $('#lg_fn', W.m)
      .value.trim()
      .replace(/\.(txt|html?)$/i, '');
    const room = clean((ST.roomRow && ST.roomRow.name) || ST.room);
    const md = d => (d || '').slice(5).replace('-', '');
    const range = c.rng === 'real' || c.rng === 'game' ? `_${md(c.rf)}-${md(c.rt)}` : '';
    const auto = `${room}_${c.oocm === 'only' ? '잡담' : '로그'}_${new Date().toISOString().slice(0, 10)}${range}`;
    const file = (title ? clean(title) : auto) + (tag ? '_' + clean(tag).replace(/\s+/g, '_') : '');
    /* 파일 이름과 달리 보이는 제목은 방 이름 그대로 · 구역 이름. 비워 두면 정리기가 방 이름과 날짜로 붙인다 */
    const shown = tag ? `${title || (ST.roomRow && ST.roomRow.name) || ST.room} · ${tag}` : title;
    if (c.dest !== 'note') {
      if (c.fmt === 'txt') saveBlob(buildLogTxt(rows, c), 'text/plain', file + '.txt');
      else saveBlob(buildLogHtml(rows, Object.assign({}, c, { title: shown })), 'text/html', file + '.html');
    }
    if (c.dest === 'file') return { ok: true };
    return sendLogToNotes(buildLogHtml(rows, Object.assign({}, c, { title: shown || file })), shown || file, to);
  }
  /* 11-13 22:00 망령 「씬별로 로그 분리하는 기능은?」: 「따로」면 고른 구역마다 하나씩 (이름 끝에 차례 · 구역 이름) */
  function logBundles(W, c) {
    const rowsOf = x => mergeLogRows(keepLog(W.all, x), c.merge);
    if (!c.each) return [{ rows: rowsOf(c), tag: '' }];
    return W.secs
      .filter(x => c.secs.includes(logSecKey(x)))
      .reverse()
      .map((x, i) => ({ rows: rowsOf(Object.assign({}, c, { secs: [logSecKey(x)] })), tag: `${p2(i + 1)} ${logSecName(x)}` }));
  }
  async function logGo(W) {
    const c = logReadForm(W);
    const list = logBundles(W, c).filter(x => x.rows.length);
    if (!list.length) return toast('담을 줄이 없다');
    const box = c.dest === 'file' ? null : logBoxOf(W);
    if (box === 'empty') {
      $('#lg_newbox', W.m).focus();
      return toast('새 폴더 이름을 적어 줘');
    }
    const camp = W.camp || { id: '', name: '' };
    const to = { camp: camp.id, name: camp.name, box, cdate: W.cdate };
    if (c.dest !== 'file' && camp.id) LS.set(LOGBOX_KEY, Object.assign({}, LS.get(LOGBOX_KEY, {}), { [camp.id]: box ? box.id : '' }));
    W.busy = true;
    const go = $('#lg_go', W.m);
    go.disabled = true;
    const done = [];
    for (const [i, x] of list.entries()) {
      go.textContent = `${c.dest === 'file' ? '저장하는' : '보내는'} 중${list.length > 1 ? ` ${i + 1}/${list.length}` : '…'}`;
      if (i) await new Promise(r => setTimeout(r, 450));
      done.push(await logOutput(W, c, x.rows, x.tag, to));
    }
    if (W.m.isConnected) closeModal();
    const lines = list.reduce((n, x) => n + x.rows.length, 0);
    toast(c.dest === 'file' ? `${lines}줄을 저장했다${list.length > 1 ? ` (파일 ${list.length}개)` : ''}` : sentWord(done, to));
  }
  function logQuickDays(W, how) {
    const mode = logReadForm(W).rng;
    const ds = logDaysOf(W, mode);
    if (!ds.length) return;
    const last = ds[ds.length - 1];
    const week = new Date(last + 'T00:00:00');
    week.setDate(week.getDate() - 6);
    const from = { last, min: ds[0], 7: realDay({ at: week }) }[how];
    $('#lg_rt', W.m).value = last;
    $('#lg_rf', W.m).value = from < ds[0] ? ds[0] : from;
  }
  function logQuickSecs(W, how) {
    W.m.querySelectorAll('[data-lsec]').forEach((x, i) => (x.checked = how === 'all' || (how === 'last' && !i) || x.dataset.k === how));
  }
  function logBind(W) {
    W.m.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.lsr === 'rng') $('#lg_rf', W.m).value = $('#lg_rt', W.m).value = '';
      if (t.id === 'lg_camp')
        return logPickCamp(
          W,
          W.camps.find(c => c.id === t.value)
        );
      if (t.name === 'lgw_box') {
        W.box = t.value;
        const inp = $('#lg_newbox', W.m);
        inp.hidden = W.box !== '+';
        if (!inp.hidden) inp.focus();
      }
      logPaint(W);
    });
    W.m.addEventListener('input', e => {
      if (e.target.id === 'lg_cdate') W.cdate = e.target.value.trim();
      if (e.target.id !== 'lg_newbox') return;
      W.newBox = e.target.value;
      $('#lg_go', W.m).textContent = logGoWord(W, logReadForm(W));
    });
    W.m.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'lg_go') return logGo(W);
      if (b.dataset.lglink !== undefined) return window.OM_NOTES.menu();
      if (b.dataset.lq) logQuickDays(W, b.dataset.lq);
      else if (b.dataset.lsq) logQuickSecs(W, b.dataset.lsq);
      else return;
      logPaint(W);
    });
  }
  function openSaveLog() {
    const o = logSaveCfg();
    const m =
      openModal(`<div class="lgw"><header class="lgw-top"><h2>로그 저장</h2><button type="button" class="lgw-x" data-x aria-label="닫기">✕</button></header>
  <div class="lgw-body">${logWhatHtml(o)}${logWhereHtml(o)}${logLookHtml(o)}</div>
  <footer class="lgw-foot"><span id="lg_cnt">로그를 세는 중…</span><button type="button" class="lgw-go" id="lg_go" disabled></button></footer></div>`);
    m.classList.add('lgw-modal');
    const W = { m, all: null, secs: null, camps: null, camp: null, folders: null, box: '', newBox: '', cdate: '' };
    logBind(W);
    logPaint(W);
    fetchAllLog()
      .then(rows => {
        W.all = rows;
        $('#lg_secs', m).innerHTML = logSecsHtml(W);
        logPaint(W);
      })
      .catch(e => ($('#lg_cnt', m).textContent = '로그를 읽지 못했다: ' + e.message));
    if ((window.OM_CONFIG || {}).organizerUrl) logLoadCamps(W);
  }
