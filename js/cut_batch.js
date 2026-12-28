/* 폴더 통째로 배경 지우기 — 원본(폴더 여러 개 · 낱장 그림)과 출력 폴더만 정하면 끝까지 도는 화면. 업로더의 탭 하나로 뜬다(cutter/index.html · 업로더 화면.html).
   화면 틀은 아래 HTML, 모양은 css/cut_batch.css(.cbatch 안에서만 먹는다). 칸 이름은 모두 cb- 로 시작한다 — 같은 장의 포트레이트 따기(cut_core.js)와 겹치지 않게.
   12-28 망령 「원본 폴더와 출력 폴더만 고르면 끝까지 도는 완성판」 · 「원본 폴더는 어떤 경우에도 수정하지 않고, 출력 폴더에만 결과를 저장」 ·
   「파일별 독립 처리, 실패해도 나머지 계속, 실패한 파일만 재처리」 · 「시험 실행 결과를 먼저 확인한 뒤 전체 작업」 · 「체크무늬 · 어두운 · 밝은 바탕에서 원본과 비교」.
   12-28 망령 「이 배경 지우기는 업로더에도 첨부해줄래? 굳이 이렇게 따로 뺄게 아니라」: 따로 있던 장(cutter/batch.html)을 없애고 업로더 탭 안에 그린다.
   배경을 지우는 것은 업로더(포트레이트 따기) 그대로다: 안에 띄운 업로더(js/cut_core.js 의 GUEST · work 'auto')에 몇 장씩 맡기고 한 장씩 돌려받는다.
   지운 결과의 검사 · 결과 폴더 대조 계산은 js/cut_check.js. 원본은 읽기 전용으로만 연다(쓰는 코드는 모두 출력 폴더 손잡이 out 만 받는다).
   OM_CUTBATCH.mount({ box: 그릴 자리, worker: 안에 띄울 업로더 주소 }) */
'use strict';
window.OM_CUTBATCH = (() => {
  const $ = id => document.getElementById('cb-' + id);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const CHECK = window.OM_CUTCHECK;
  const REC_DIR = '_배경지우기_기록'; // 출력 폴더 안의 기록 자리
  const REC = { state: '상태.json', map: '대응표.csv', fail: '실패_목록.csv', log: '처리_기록.txt', audit: '무결성_검사.csv' };
  const PICS = /\.(png|jpe?g|webp|avif|bmp|gif)$/i;
  const BATCH = 8; // 업로더에 한 번에 맡기는 장수. 묶음마다 업로더를 새로 띄워서 그래픽카드 메모리가 쌓이지 않게 한다
  const READY_WAIT = 90000,
    QUIET = 300000; // 업로더가 이만큼 아무 말이 없으면 그 묶음의 남은 그림을 실패로 적고 다음 묶음으로
  // 상태 표: 줄의 딱지 · 걸러 보기 · 대응표에 쓰는 말. done = 결과 파일이 있어야 하는 상태
  const STATES = {
    wait: { label: '대기' },
    ok: { label: '정상 완료', done: true },
    check: { label: '품질 미확인', done: true },
    had: { label: '처음부터 투명', done: true },
    fail: { label: '실패' }
  };
  const SEEN = { '': '', ok: '확인함', redo: '다시 해야 함' };
  const MODELS = { fine: '정밀', anime: '빠르게', scene: '사진' };
  const HTML = `
    <p class="lead">폴더나 그림을 넣으면 모두 배경을 지워, 출력 폴더에 같은 이름 · 같은 폴더 구조의 PNG 로 저장해요. 원본에는 아무것도 쓰지 않고, 그림은 이 PC 밖으로 나가지 않아요.</p>
    <p class="msg err" id="cb-noApi" hidden>이 화면은 PC 의 크롬이나 엣지에서 써 주세요. 이 브라우저에는 폴더를 직접 읽고 쓰는 기능이 없어요.</p>
    <section class="panel">
      <h2><span class="num">1</span>원본 넣기 · 출력 폴더 고르기</h2>
      <div class="picks">
        <div class="pick" id="cb-srcBox">
          <span class="label">원본 · 읽기만</span>
          <b id="cb-srcName">아직 넣지 않았어요</b>
          <div class="srcs" id="cb-srcs"></div>
          <span class="small muted" id="cb-srcInfo"></span>
          <div class="row">
            <button type="button" id="cb-pickSrc">폴더 더하기</button>
            <button type="button" class="quiet" id="cb-pickFiles">그림 파일 더하기</button>
          </div>
          <span class="small muted">폴더나 그림 파일을 이 화면에 끌어다 놓아도 돼요. 여러 개를 한꺼번에 놓아도 돼요.</span>
        </div>
        <div class="pick">
          <span class="label">출력 폴더 · 결과와 기록</span>
          <b id="cb-outName">아직 고르지 않았어요</b>
          <span class="small muted" id="cb-outInfo"></span>
          <div class="row"><button type="button" id="cb-pickOut">출력 폴더 고르기</button></div>
        </div>
      </div>
      <p class="msg" id="cb-pickMsg" role="status"></p>
    </section>
    <section class="panel">
      <h2><span class="num">2</span>시험 실행, 그다음 전체 실행</h2>
      <div class="row">
        <label>모델
          <select id="cb-model">
            <option value="fine">정밀 · 애니 캐릭터 (그래픽카드)</option>
            <option value="anime">빠르게</option>
            <option value="scene">사진 · 복잡한 그림</option>
          </select>
        </label>
        <label>시험 장수
          <select id="cb-trialN">
            <option value="3">3장</option>
            <option value="5" selected>5장</option>
            <option value="10">10장</option>
          </select>
        </label>
        <button type="button" id="cb-runTrial" disabled>시험 실행</button>
      </div>
      <label class="okline"><input type="checkbox" id="cb-trialOk" disabled> 시험 결과를 확인했어요. 전체를 진행해도 좋아요.</label>
      <div class="row">
        <button type="button" id="cb-runAll" disabled>전체 실행</button>
        <button type="button" class="quiet" id="cb-runFail" disabled>실패한 것만 다시</button>
        <button type="button" class="quiet" id="cb-runRedo" disabled>「다시」 표시한 것만 다시</button>
        <button type="button" class="quiet" id="cb-stop" hidden>멈춤</button>
      </div>
      <progress id="cb-prog" max="1" value="0" hidden></progress>
      <p class="msg" id="cb-runMsg" role="status"></p>
      <p class="small muted" id="cb-workNote" role="status"></p>
    </section>
    <section class="panel">
      <div class="head">
        <h2><span class="num">3</span>결과</h2>
        <button type="button" class="quiet" id="cb-auditBtn" disabled>무결성 검사 다시</button>
      </div>
      <div class="chips" id="cb-filter"></div>
      <p class="msg" id="cb-auditMsg" role="status"></p>
      <div class="audit" id="cb-audit" hidden></div>
      <div class="rows" id="cb-rows"></div>
      <p class="small muted">줄을 누르면 원본과 결과를 체크무늬 · 어두운 바탕 · 밝은 바탕에서 나란히 볼 수 있어요. 「품질 미확인」 은 가장자리 검사에서 걸렸거나 다른 모델로 지운 그림이에요.</p>
    </section>
    <section class="panel">
      <h2>작업 창</h2>
      <p class="small muted" id="cb-workEmpty">실행하면 배경을 지우는 업로더가 여기에 떠요. 몇 장마다 새로 띄워서 그래픽카드 메모리가 쌓이지 않게 해요.</p>
      <div id="cb-work"></div>
    </section>
    <dialog id="cb-view">
      <div class="vhead">
        <span class="st" id="cb-viewState"></span>
        <b id="cb-viewName"></b>
        <button type="button" class="quiet" id="cb-viewClose">닫기</button>
      </div>
      <p class="small" id="cb-viewWhy"></p>
      <div class="vtools">
        <label><input type="checkbox" id="cb-marksOn" checked> 검사할 자리 표시</label>
        <span class="legend" id="cb-viewLegend"></span>
        <span class="grow"></span>
        <button type="button" class="tiny" id="cb-zoomOut" aria-label="작게">−</button>
        <span class="mono" id="cb-zoomV">100%</span>
        <button type="button" class="tiny" id="cb-zoomIn" aria-label="크게">+</button>
        <button type="button" class="tiny" id="cb-zoomFit">맞춤</button>
        <button type="button" class="tiny" id="cb-zoomOne">100%</button>
      </div>
      <div class="panes" id="cb-panes"></div>
      <div class="vfoot">
        <button type="button" class="quiet" id="cb-viewPrev">← 이전</button>
        <button type="button" id="cb-seenOk">괜찮아요</button>
        <button type="button" class="quiet" id="cb-seenRedo">다시 해야 해요</button>
        <button type="button" class="quiet" id="cb-viewNext">다음 →</button>
      </div>
    </dialog>`;

  let env = null,
    sources = [], // 넣은 원본: { kind: 'directory' | 'file', label: 출력 쪽에서 쓸 이름(겹치지 않게 지은 것), handle }
    out = null,
    jobs = [],
    running = false,
    stopping = false,
    filter = 'all',
    trialOk = false,
    auditNow = null;
  const lines = []; // 처리 기록(글)

  // ----- 폴더 읽고 쓰기. 쓰는 함수는 출력 폴더(out)에만 쓴다
  async function walk(dir, path, found) {
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'directory') {
        if (name !== REC_DIR) await walk(h, path.concat(name), found);
      } else found.push({ rel: path.concat(name).join('/'), handle: h });
    }
    return found;
  }
  async function dirAt(root, parts, create) {
    let d = root;
    for (const p of parts) d = await d.getDirectoryHandle(p, { create });
    return d;
  }
  async function fileAt(root, rel, create) {
    const parts = rel.split('/'),
      name = parts.pop();
    return (await dirAt(root, parts, create)).getFileHandle(name, { create });
  }
  async function writeOut(rel, data) {
    const w = await (await fileAt(out, rel, true)).createWritable();
    await w.write(data);
    await w.close();
  }
  const readOut = rel => fileAt(out, rel, false).then(h => h.getFile());
  // 이 장이 만든(만들) 결과 파일 하나를 출력 폴더에서 뺀다 — 실패한 그림의 옛 결과가 남아 있지 않게. 없으면 그만
  async function dropOut(rel) {
    const parts = rel.split('/'),
      name = parts.pop();
    await dirAt(out, parts, false)
      .then(d => d.removeEntry(name))
      .catch(() => {});
  }
  const writeRec = (name, text) => writeOut(REC_DIR + '/' + name, new Blob([text]));

  // ----- 기록(글) · 상태 저장 · 표
  const stamp = () => new Date().toLocaleString('sv-SE');
  function log(text) {
    lines.push(`[${stamp()}] ${text}`);
  }
  const keepOf = j => ({
    out: j.out,
    size: j.size,
    mod: j.mod,
    state: j.state,
    why: j.why,
    model: j.model,
    w: j.w,
    h: j.h,
    flags: j.flags,
    marks: j.marks,
    seen: j.seen,
    ms: j.ms,
    at: j.at
  });
  const flagText = j => (j.state === 'fail' ? j.why : j.flags.map(f => f.text).join(' / '));
  const mapRows = list => [
    ['원본', '결과', '상태', '확인', '모델', '원본 크기', '걸린 시간(초)', '검사 · 까닭', '검사할 자리', '끝난 때'],
    ...list.map(j => [
      j.rel,
      STATES[j.state].done ? j.out : '',
      STATES[j.state].label,
      SEEN[j.seen],
      j.model,
      j.w ? `${j.w}×${j.h}` : '',
      j.ms ? (j.ms / 1000).toFixed(1) : '',
      flagText(j),
      marksText(j),
      j.at
    ])
  ];
  function marksText(j) {
    const n = {};
    j.marks.forEach(m => (n[m.kind] = (n[m.kind] || 0) + 1));
    return Object.keys(n)
      .map(k => `${CHECK.KINDS[k]} ${n[k]}`)
      .join(' · ');
  }
  let saveT = 0;
  async function saveNow() {
    clearTimeout(saveT);
    if (!out) return;
    const state = {
      ver: 1,
      at: stamp(),
      source: sourceLabel(),
      trialOk,
      jobs: Object.fromEntries(jobs.filter(j => j.state !== 'wait').map(j => [j.rel, keepOf(j)]))
    };
    await writeRec(REC.state, JSON.stringify(state));
    await writeRec(REC.map, CHECK.csv(mapRows(jobs)));
    await writeRec(REC.fail, CHECK.csv(mapRows(jobs.filter(j => j.state === 'fail'))));
    await writeRec(REC.log, lines.join('\r\n') + '\r\n');
  }
  // 그림마다 쓰면 느리니 조금 모아서 쓴다. 한 판이 끝날 때는 saveNow 로 바로
  function saveSoon() {
    clearTimeout(saveT);
    saveT = setTimeout(() => saveNow().catch(e => say('runMsg', '기록을 쓰지 못했어요: ' + e.message, 'err')), 4000);
  }

  // ----- 화면 글
  function say(id, text, kind) {
    $(id).textContent = text || '';
    $(id).className = 'msg ' + (kind || '');
  }
  const count = state => jobs.filter(j => j.state === state).length;
  const doneJobs = () => jobs.filter(j => STATES[j.state].done);
  const redoJobs = () => jobs.filter(j => j.seen === 'redo' && j.state !== 'wait');
  function sync() {
    const ready = !!(sources.length && out && jobs.length) && scanDone === scanNo,
      waiting = count('wait');
    drawSources();
    $('outName').textContent = out ? out.name : '아직 고르지 않았어요';
    $('pickSrc').disabled = $('pickFiles').disabled = $('pickOut').disabled = running;
    $('runTrial').disabled = !ready || running || !waiting;
    $('trialOk').disabled = running || !doneJobs().length;
    $('trialOk').checked = trialOk;
    $('runAll').disabled = !ready || running || !trialOk || !waiting;
    $('runAll').textContent = `전체 실행 (남은 ${waiting}장)`;
    $('runFail').disabled = !ready || running || !count('fail');
    $('runFail').textContent = `실패한 것만 다시 (${count('fail')})`;
    $('runRedo').disabled = !ready || running || !redoJobs().length;
    $('runRedo').textContent = `「다시」 표시한 것만 다시 (${redoJobs().length})`;
    $('auditBtn').disabled = !ready || running || !doneJobs().length;
    $('stop').hidden = !running;
    $('stop').disabled = stopping;
    $('model').disabled = running;
    drawFilter();
    drawRows();
  }
  const FILTERS = [
    ['all', '전체', () => true],
    ['ok', '정상 완료', j => j.state === 'ok' || j.state === 'had'],
    ['check', '품질 미확인', j => j.state === 'check'],
    ['fail', '실패', j => j.state === 'fail'],
    ['wait', '대기', j => j.state === 'wait']
  ];
  const shown = () => jobs.filter(FILTERS.find(f => f[0] === filter)[2]);
  function drawFilter() {
    $('filter').innerHTML = FILTERS.map(
      ([key, label, test]) =>
        `<button type="button" class="fchip s-${key}" data-f="${key}" aria-pressed="${filter === key}">${label} <b>${jobs.filter(test).length}</b></button>`
    ).join('');
  }
  function rowHtml(j) {
    const seen = j.seen ? `<span class="seen seen-${j.seen}">${SEEN[j.seen]}</span>` : '';
    const note = j.state === 'wait' ? '' : esc(flagText(j) || '검사에서 걸린 것이 없어요');
    return `<button type="button" class="jrow" data-rel="${esc(j.rel)}"><span class="st s-${j.state}">${STATES[j.state].label}</span><span class="rel">${esc(j.rel)}</span><span class="why">${seen}${note}</span></button>`;
  }
  function drawRows() {
    const list = shown();
    $('rows').innerHTML = list.length ? list.map(rowHtml).join('') : '<p class="muted small">여기에 해당하는 그림이 없어요.</p>';
  }

  // ----- 원본 넣기 · 출력 폴더 고르기
  /* 12-28 망령 「폴더를 뭐 드래그로 올리거나 여러개 올리거나 할 순 없나?」 「폴더 말고 파일 올리기는?」:
     원본은 폴더 여러 개와 낱장 그림을 섞어 넣는다(단추 · 끌어 놓기). 넣은 것은 읽기만 한다.
     폴더 하나만 넣었으면 그 안의 구조가 출력 폴더에 그대로, 그 밖에는 폴더마다 제 이름의 폴더로 · 낱장은 출력 폴더 맨 위에 담는다(sourceFiles) */
  async function overlap(a, b) {
    if (await a.isSameEntry(b)) return true;
    if (a.kind === 'directory' && (await a.resolve(b)) !== null) return true;
    return b.kind === 'directory' && (await b.resolve(a)) !== null;
  }
  // 넣으면 안 되는 까닭(없으면 빈 글)
  async function refuse(h) {
    if (h.kind === 'file' && !PICS.test(h.name)) return '그림 파일이 아니에요';
    for (const s of sources) if (await overlap(s.handle, h)) return '이미 넣은 것과 겹쳐요';
    if (out && (await overlap(out, h))) return '출력 폴더와 겹쳐요';
    return '';
  }
  // 출력 쪽에서 쓸 이름: 이름이 같은 폴더 · 그림을 또 넣으면 뒤에 (2) (3) … 을 붙인다
  function labelFor(h) {
    const dot = h.kind === 'file' ? h.name.lastIndexOf('.') : -1,
      stem = dot > 0 ? h.name.slice(0, dot) : h.name,
      ext = dot > 0 ? h.name.slice(dot) : '';
    let label = h.name;
    for (let n = 2; sources.some(s => s.label === label); n++) label = `${stem} (${n})${ext}`;
    return label;
  }
  async function addSources(handles) {
    const skipped = [];
    let added = 0;
    for (const h of handles) {
      const why = await refuse(h);
      if (why) skipped.push(`${h.name}: ${why}`);
      else {
        sources.push({ kind: h.kind, label: labelFor(h), handle: h });
        added++;
      }
    }
    const note = skipped.length ? `넣지 않은 것 ${skipped.length}개 — ${skipped.slice(0, 3).join(' / ')}${skipped.length > 3 ? ' …' : ''}` : '';
    if (added) await scan(note);
    else say('pickMsg', note, 'err');
  }
  // 고르기 창을 띄운다. 그냥 닫았으면 null
  async function ask(open) {
    try {
      return await open();
    } catch (e) {
      if (e.name !== 'AbortError') say('pickMsg', '열지 못했어요: ' + e.message, 'err');
      return null;
    }
  }
  async function pickDir() {
    const dir = await ask(() => window.showDirectoryPicker({ id: 'omBatchsrc', mode: 'read' }));
    if (dir) await addSources([dir]);
  }
  async function pickFiles() {
    const types = [{ description: '그림', accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.bmp', '.gif'] } }];
    const list = await ask(() => window.showOpenFilePicker({ id: 'omBatchsrc', multiple: true, types }));
    if (list) await addSources(list);
  }
  async function pickOut() {
    const dir = await ask(() => window.showDirectoryPicker({ id: 'omBatchout', mode: 'readwrite' }));
    if (!dir) return;
    for (const s of sources)
      if (await overlap(dir, s.handle))
        return say(
          'pickMsg',
          '원본과 출력 폴더는 서로 다른 자리여야 해요(한쪽이 다른 쪽 안에 있어도 안 돼요). 원본은 건드리지 않게 따로 떨어진 폴더를 골라 주세요.',
          'err'
        );
    out = dir;
    await scan('');
  }
  /* 폴더 · 그림을 이 화면에 끌어다 놓으면 원본에 넣는다. 손잡이는 놓는 그 순간에만 꺼낼 수 있어서, 기다리기 전에 모두 청해 둔다 */
  function bindDrop(box) {
    const ours = e => [...e.dataTransfer.types].includes('Files') && !running && !$('view').open;
    box.addEventListener('dragover', e => {
      if (!ours(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      $('srcBox').classList.add('over');
    });
    box.addEventListener('dragleave', e => box.contains(e.relatedTarget) || $('srcBox').classList.remove('over'));
    box.addEventListener('drop', async e => {
      $('srcBox').classList.remove('over');
      if (!ours(e)) return;
      e.preventDefault();
      const asked = [...e.dataTransfer.items].filter(it => it.kind === 'file').map(it => it.getAsFileSystemHandle());
      await addSources((await Promise.all(asked)).filter(Boolean));
    });
  }
  const sourceDirs = () => sources.filter(s => s.kind === 'directory');
  const sourceLabel = () =>
    sourceDirs()
      .map(s => s.label)
      .concat(sources.length > sourceDirs().length ? [`그림 파일 ${sources.length - sourceDirs().length}개`] : [])
      .join(' · ');
  // 넣은 것의 딱지: 폴더는 하나씩, 낱장 그림은 한데 묶어 하나로. × 로 뺀다
  function drawSources() {
    const files = sources.length - sourceDirs().length,
      off = running ? ' disabled' : '';
    const chip = (text, key) =>
      `<span class="src"><span>${esc(text)}</span><button type="button" class="tiny" data-drop="${esc(key)}" aria-label="${esc(text)} 빼기"${off}>×</button></span>`;
    $('srcName').textContent = sources.length
      ? [sourceDirs().length ? `폴더 ${sourceDirs().length}개` : '', files ? `그림 파일 ${files}개` : ''].filter(Boolean).join(' · ')
      : '아직 넣지 않았어요';
    $('srcs').innerHTML = sourceDirs()
      .map(s => chip(s.label, 'd:' + s.label))
      .concat(files ? [chip(`그림 파일 ${files}개`, 'files')] : [])
      .join('');
  }
  function dropSource(key) {
    sources = sources.filter(s => (key === 'files' ? s.kind !== 'file' : 'd:' + s.label !== key));
    return scan('');
  }
  // 원본과 출력 폴더가 다 정해지면 원본을 훑어 할 일을 만들고, 출력 폴더에 지난 기록이 있으면 이어서 한다. note = 다 읽은 뒤 보여 줄 말(못 넣은 것)
  // 훑는 동안 원본을 또 넣으면 앞의 훑기는 버린다(scanNo) — 두 훑기가 한 목록에 같이 쌓이지 않게
  let scanNo = 0,
    scanDone = 0;
  async function scan(note) {
    const mine = ++scanNo;
    jobs = [];
    auditNow = null;
    drawAudit();
    $('srcInfo').textContent = '';
    if (!sources.length) {
      scanDone = mine;
      say('pickMsg', note, 'err');
      return sync();
    }
    say('pickMsg', '원본을 읽는 중…');
    sync();
    const found = await readSources();
    if (mine !== scanNo) return;
    jobs = found.list;
    $('srcInfo').textContent =
      `그림 ${jobs.length}장 · 폴더 ${found.dirs}곳${found.other ? ` · 그림이 아닌 파일 ${found.other}개는 건너뛰어요` : ''}${found.apart ? ' · 출력 폴더에는 넣은 폴더마다 제 이름으로 나눠 담고, 낱장 그림은 맨 위에 담아요' : ''}`;
    const back = out ? await resume() : 0,
      there = out && !back ? (await walk(out, [], [])).length : 0;
    if (mine !== scanNo) return;
    $('outInfo').textContent = !out
      ? ''
      : back
        ? `지난 기록에서 ${back}장을 이어 받았어요`
        : there
          ? `이미 파일이 ${there}개 있는 폴더예요. 이름이 같은 결과는 덮어쓰니 빈 폴더를 권해요`
          : `결과와 기록(${REC_DIR})을 여기에만 써요`;
    say('pickMsg', jobs.length ? note : '원본에 그림이 없어요.', 'err');
    scanDone = mine;
    sync();
  }
  // 넣은 것 → 파일 자리 목록(읽기만 한다). apart = 폴더마다 제 이름 아래에 나눠 담는가
  async function sourceFiles() {
    const apart = !(sources.length === 1 && sources[0].kind === 'directory'),
      all = [];
    for (const s of sources) {
      if (s.kind === 'directory') await walk(s.handle, apart ? [s.label] : [], all);
      else all.push({ rel: s.label, handle: s.handle });
    }
    return { all, apart };
  }
  // 원본의 그림 → 할 일 목록
  async function readSources() {
    const { all, apart } = await sourceFiles(),
      pics = all.filter(f => PICS.test(f.rel)).sort((a, b) => a.rel.localeCompare(b.rel, 'ko', { numeric: true })),
      to = CHECK.plan(pics.map(f => f.rel)),
      list = [];
    for (const [i, f] of pics.entries()) {
      const file = await f.handle.getFile();
      list.push({
        key: 'f' + String(i).padStart(5, '0'),
        rel: f.rel,
        handle: f.handle,
        out: to.get(f.rel),
        size: file.size,
        mod: file.lastModified,
        ...fresh()
      });
    }
    const dirs = new Set(pics.map(f => f.rel.slice(0, Math.max(0, f.rel.lastIndexOf('/'))))).size;
    return { list, dirs, other: all.length - pics.length, apart: apart && sources.length > 0 };
  }
  const fresh = () => ({ state: 'wait', why: '', model: '', w: 0, h: 0, flags: [], marks: [], seen: '', ms: 0, at: '' });
  async function resume() {
    lines.length = 0;
    trialOk = false;
    const text = await readOut(REC_DIR + '/' + REC.state)
      .then(f => f.text())
      .catch(() => '');
    if (!text) return 0;
    const old = await readOut(REC_DIR + '/' + REC.log)
      .then(f => f.text())
      .catch(() => '');
    lines.push(...old.split(/\r?\n/).filter(Boolean));
    let rec = null;
    try {
      rec = JSON.parse(text);
    } catch {
      return 0;
    }
    let n = 0;
    for (const j of jobs) {
      const r = rec.jobs && rec.jobs[j.rel];
      if (!r || r.size !== j.size || r.mod !== j.mod || r.out !== j.out) continue;
      Object.assign(j, fresh(), r);
      n++;
    }
    trialOk = !!rec.trialOk && n > 0;
    return n;
  }

  // ----- 안에 띄운 업로더(일꾼)와 주고받기
  const WORK = (() => {
    let frame = null,
      on = null;
    // 일꾼 창에만 들리게 그 창의 출처로 보낸다. 파일로 연 장(file://)은 출처가 없어서 가리지 못한다
    const origin = () => new URL(env.worker, location.href).origin.replace(/^null$/, '*');
    const post = m => frame.contentWindow.postMessage({ src: 'om-cut-host', ...m }, origin());
    window.addEventListener('message', e => {
      if (!frame || e.source !== frame.contentWindow || !e.data || e.data.src !== 'om-cut-guest' || !on) return;
      on(e.data);
    });
    function close() {
      if (frame) frame.remove();
      frame = null;
      on = null;
      $('workEmpty').hidden = false;
    }
    /* 업로더를 새로 띄우고 준비됐다는 말을 기다린다 */
    function open() {
      close();
      frame = document.createElement('iframe');
      frame.title = '배경을 지우는 업로더';
      $('workEmpty').hidden = true;
      $('work').append(frame);
      return new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('작업 창(업로더)이 열리지 않아요.')), READY_WAIT);
        on = m => {
          if (m.t !== 'ready') return;
          clearTimeout(t);
          res();
        };
        frame.src = env.worker;
      });
    }
    /* files 를 맡기고 한 장씩 받는다. got(m) 이 끝나야 다음 장을 달라고 답한다. 다 받거나, 멈춤을 눌렀거나(got 이 false), 오래 말이 없으면 끝난다 → 끝난 까닭 */
    function give(files, model, got) {
      return new Promise(res => {
        let quiet = 0,
          chain = Promise.resolve();
        const end = why => {
          clearTimeout(quiet);
          on = null;
          res(why);
        };
        const alive = () => {
          clearTimeout(quiet);
          quiet = setTimeout(() => end('quiet'), QUIET);
        };
        on = m => {
          alive();
          if (m.t === 'note') $('workNote').textContent = m.text || '';
          if (m.t === 'done') chain.then(() => end('done'));
          if (m.t !== 'file') return;
          chain = chain.then(async () => {
            const go = await got(m);
            post({ t: 'got', ok: true });
            if (!go) end('stop');
          });
        };
        alive();
        post({ t: 'files', files, label: '폴더 통째로 지우기', work: 'auto', model });
      });
    }
    return { open, give, close };
  })();

  // ----- 그림 읽기 · 한 장 처리
  async function pixels(blob) {
    const bmp = await createImageBitmap(blob),
      c = new OffscreenCanvas(bmp.width, bmp.height),
      g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0);
    bmp.close();
    return { w: c.width, h: c.height, data: g.getImageData(0, 0, c.width, c.height).data };
  }
  function fail(j, why) {
    Object.assign(j, fresh(), { state: 'fail', why, at: stamp() });
    log(`실패: ${j.rel} — ${why}`);
  }
  /* 돌려받은 한 장: 원본과 크기를 견주고, 가장자리를 검사하고, 걸리지 않았으면 출력 폴더에 쓴다. 무엇이 잘못돼도 그 장만 실패로 적는다 */
  async function settle(j, m, t0) {
    if (m.bg === 'none') return fail(j, m.why || '배경을 지우지 못했어요.');
    const before = await pixels(await j.handle.getFile()),
      after = await pixels(m.blob);
    if (before.w !== after.w || before.h !== after.h)
      return fail(j, `결과의 크기가 달라졌어요 (원본 ${before.w}×${before.h} · 결과 ${after.w}×${after.h})`);
    const had = m.bg === 'had',
      seen = had
        ? { state: 'had', flags: [{ key: 'had', level: 'mark', text: '처음부터 배경이 없던 그림이라 PNG 로만 저장했어요' }], marks: [] }
        : CHECK.inspect(after.data, before.data, after.w, after.h, { low: m.low });
    if (seen.state === 'fail') return fail(j, seen.flags.map(f => f.text).join(' / '));
    await writeOut(j.out, m.blob);
    const model = had ? '' : m.low || MODELS[$('model').value];
    Object.assign(j, fresh(), {
      state: seen.state,
      flags: seen.flags,
      marks: seen.marks,
      model,
      w: after.w,
      h: after.h,
      ms: Math.round(performance.now() - t0),
      at: stamp()
    });
    log(`${STATES[j.state].label}: ${j.rel} → ${j.out}${j.flags.length ? ' — ' + flagText(j) : ''}`);
  }

  // ----- 실행
  // 맡기기 전에 원본이 그림으로 열리는지 본다 — 깨진 파일은 업로더가 말없이 건너뛰니 여기서 까닭을 적는다
  async function sendable(batch) {
    const files = [];
    for (const j of batch) {
      try {
        const f = await j.handle.getFile();
        (await createImageBitmap(f)).close();
        files.push(new File([f], j.key + j.rel.slice(j.rel.lastIndexOf('.')), { type: f.type }));
      } catch (e) {
        fail(j, '원본을 그림으로 열지 못했어요(깨진 파일이거나 그림이 아니에요): ' + e.message);
      }
    }
    return files;
  }
  // 묶음이 끝난 까닭 → 돌려받지 못한 그림에 적을 말. 멈춤('stop')이면 대기로 둔다
  const LEFT_WHY = {
    quiet: `작업 창이 ${QUIET / 60000}분 동안 답하지 않았어요.`,
    done: '작업 창이 이 그림을 돌려주지 않았어요.'
  };
  async function runBatch(batch, tell) {
    const files = await sendable(batch),
      byKey = new Map(batch.map(j => [j.key, j])),
      left = new Set(batch.filter(j => j.state === 'wait'));
    tell();
    if (!files.length) return;
    try {
      await WORK.open();
    } catch (e) {
      left.forEach(j => fail(j, e.message));
      return tell();
    }
    let t0 = performance.now();
    const why = await WORK.give(files, $('model').value, async m => {
      const j = byKey.get(m.orig);
      if (j) {
        await settle(j, m, t0).catch(e => fail(j, '결과를 저장하지 못했어요: ' + e.message));
        left.delete(j);
      }
      t0 = performance.now();
      tell();
      saveSoon();
      return !stopping;
    });
    if (LEFT_WHY[why]) left.forEach(j => fail(j, LEFT_WHY[why]));
    tell();
  }
  const RUNS = {
    trial: {
      label: '시험 실행',
      list: () =>
        CHECK.spread(
          jobs.filter(j => j.state === 'wait'),
          +$('trialN').value
        )
    },
    all: { label: '전체 실행', list: () => jobs.filter(j => j.state === 'wait') },
    fail: { label: '실패한 것만 다시', list: () => jobs.filter(j => j.state === 'fail') },
    redo: { label: '「다시」 표시한 것만 다시', list: redoJobs }
  };
  async function run(kind) {
    const list = RUNS[kind].list();
    if (running || !list.length) return;
    running = true;
    stopping = false;
    say('runMsg', `${RUNS[kind].label}을 준비하는 중…`);
    sync();
    const start = performance.now();
    const tell = () => {
      const done = list.filter(j => j.state !== 'wait').length;
      $('prog').value = done / list.length;
      const rest = done ? ((performance.now() - start) / done) * (list.length - done) : 0;
      say('runMsg', `${RUNS[kind].label} ${done} / ${list.length}${rest ? ` · 남은 시간 약 ${Math.ceil(rest / 60000)}분` : ''}`);
      drawFilter();
      drawRows();
    };
    // 다시 하는 그림은 옛 결과를 빼고 처음부터 — 도중에 멈춰도 옛 결과가 새 결과처럼 남지 않는다
    for (const j of list) {
      if (j.state === 'wait') continue;
      await dropOut(j.out);
      Object.assign(j, fresh());
    }
    log(`${RUNS[kind].label} 시작: ${list.length}장 · 모델 「${MODELS[$('model').value]}」 · 원본 「${sourceLabel()}」 → 출력 「${out.name}」`);
    $('prog').hidden = false;
    sync();
    tell();
    for (let at = 0; at < list.length && !stopping; at += BATCH) await runBatch(list.slice(at, at + BATCH), tell);
    WORK.close();
    await finish(kind, list, stopping);
  }
  async function finish(kind, list, stopped) {
    const n = s => list.filter(j => j.state === s).length,
      sum = `정상 완료 ${n('ok') + n('had')}장 · 품질 미확인 ${n('check')}장 · 실패 ${n('fail')}장${n('wait') ? ` · 못 한 것 ${n('wait')}장` : ''}`;
    log(`${RUNS[kind].label} ${stopped ? '멈춤' : '끝'}: ${sum}`);
    running = stopping = false;
    $('prog').hidden = true;
    $('workNote').textContent = '';
    await audit();
    const next = kind === 'trial' ? ' 아래 줄을 눌러 결과를 확인한 뒤, 괜찮으면 「시험 결과를 확인했어요」에 체크하고 전체 실행을 눌러 주세요.' : '';
    say('runMsg', `${RUNS[kind].label}${stopped ? '을 멈췄어요' : '이 끝났어요'}. ${sum}.${next}`, n('fail') ? 'err' : 'ok');
    sync();
  }

  // ----- 무결성 검사: 결과 폴더를 다시 읽어 원본과 견준다
  async function haveNow() {
    const have = new Map();
    for (const f of await walk(out, [], [])) {
      const file = await f.handle.getFile(),
        row = { size: file.size, w: 0, h: 0, clear: false, broken: false };
      have.set(f.rel, row);
      if (!file.size || !jobs.some(j => j.out === f.rel && STATES[j.state].done)) continue;
      try {
        const px = await pixels(file);
        row.w = px.w;
        row.h = px.h;
        for (let i = 3; i < px.data.length && !row.clear; i += 4) row.clear = px.data[i] < 255;
      } catch {
        row.broken = true;
      }
    }
    return have;
  }
  async function audit() {
    if (!out || !doneJobs().length) return;
    say('auditMsg', '결과 폴더를 원본과 견주는 중…');
    const want = doneJobs().map(j => ({ rel: j.out, w: j.w, h: j.h })),
      have = await haveNow(),
      res = CHECK.audit(want, have),
      byOut = new Map(jobs.map(j => [j.out, j]));
    // 결과가 없거나 깨진 것은 실패로 돌리고 그 파일을 빼서, 「실패한 것만 다시」 에 걸리게 한다
    for (const r of res.rows) {
      if (r.kind === 'extra' || !byOut.has(r.rel)) continue;
      fail(byOut.get(r.rel), '무결성 검사: ' + r.text);
      await dropOut(r.rel);
    }
    auditNow = { at: stamp(), rows: res.rows, dirs: res.dirs, want: want.length, have: want.filter(a => have.has(a.rel)).length, total: jobs.length };
    log(
      `무결성 검사: 있어야 할 결과 ${auditNow.want}개 가운데 ${auditNow.have}개 있음 · 폴더 ${res.dirs.have} / ${res.dirs.want} · 문제 ${res.rows.length}건`
    );
    await writeRec(REC.audit, CHECK.csv([['결과 파일', '문제'], ...res.rows.map(r => [r.rel, r.text])]));
    await saveNow();
    say('auditMsg', '');
    drawAudit();
  }
  function drawAudit() {
    const a = auditNow;
    $('audit').hidden = !a;
    if (!a) return;
    const bad = a.rows.filter(r => r.kind !== 'extra'),
      extra = a.rows.filter(r => r.kind === 'extra');
    const head = `원본 그림 ${a.total}장 가운데 결과가 있어야 할 것 ${a.want}장 · 실제로 있는 것 ${a.have}장 · 폴더 ${a.dirs.have} / ${a.dirs.want}곳`;
    const verdict = bad.length
      ? `<b class="bad">문제 ${bad.length}건</b> — 실패로 돌려 뒀어요. 「실패한 것만 다시」 로 다시 할 수 있어요.`
      : '<b class="good">이름 · 폴더 · 해상도 · 투명 채널이 모두 맞아요.</b>';
    const more = extra.length ? ` 원본에 짝이 없는 파일이 ${extra.length}개 있어요(건드리지 않았어요).` : '';
    const list = a.rows.length ? `<ul>${a.rows.map(r => `<li><code>${esc(r.rel)}</code> ${esc(r.text)}</li>`).join('')}</ul>` : '';
    $('audit').innerHTML = `<p><span class="label">무결성 검사 · ${esc(a.at)}</span></p><p>${head}</p><p>${verdict}${more}</p>${list}`;
  }

  // ----- 미리보기: 원본 · 체크무늬 · 어두운 바탕 · 밝은 바탕을 같은 배율 · 같은 자리로 나란히
  const VIEW = (() => {
    const pos = { s: 1, x: 0, y: 0 };
    const FAR = 0.8; // 이보다 작게 볼 때는 네모만 그리고 글자는 뺀다(겹쳐서 못 읽는다 — 종류는 위의 빛깔 딱지로)
    let job = null,
      urls = [];
    const panes = () => [...$('panes').querySelectorAll('.pane')];
    function place() {
      panes().forEach(p => (p.firstElementChild.style.transform = `translate(${pos.x}px, ${pos.y}px) scale(${pos.s})`));
      $('zoomV').textContent = Math.round(pos.s * 100) + '%';
      $('panes').classList.toggle('far', pos.s < FAR);
    }
    function fit() {
      const box = panes()[0].getBoundingClientRect();
      pos.s = Math.min(box.width / job.vw, box.height / job.vh);
      pos.x = (box.width - job.vw * pos.s) / 2;
      pos.y = (box.height - job.vh * pos.s) / 2;
      place();
    }
    function zoom(factor, px, py) {
      const s = Math.min(16, Math.max(0.05, pos.s * factor));
      pos.x = px - ((px - pos.x) * s) / pos.s;
      pos.y = py - ((py - pos.y) * s) / pos.s;
      pos.s = s;
      place();
    }
    const marksSvg = j =>
      `<svg viewBox="0 0 ${j.vw} ${j.vh}" width="${j.vw}" height="${j.vh}">${j.marks.map(m => `<g class="k-${m.kind}"><rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}"/><text x="${m.x + 3}" y="${m.y + 13}">${CHECK.KINDS[m.kind]}</text></g>`).join('')}</svg>`;
    function paneHtml(kind, label, url, j) {
      const body = url
        ? `<img src="${url}" alt="" width="${j.vw}" height="${j.vh}" draggable="false">${marksSvg(j)}`
        : '<p class="none">결과 파일이 없어요</p>';
      return `<figure><div class="pane g-${kind}"><div class="in">${body}</div></div><figcaption>${label}</figcaption></figure>`;
    }
    async function show(j) {
      urls.forEach(u => URL.revokeObjectURL(u));
      job = j;
      const before = URL.createObjectURL(await j.handle.getFile()),
        after = STATES[j.state].done
          ? await readOut(j.out)
              .then(f => URL.createObjectURL(f))
              .catch(() => '')
          : '';
      urls = [before, after].filter(Boolean);
      if (!j.w) {
        const px = await createImageBitmap(await j.handle.getFile());
        j.vw = px.width;
        j.vh = px.height;
        px.close();
      } else Object.assign(j, { vw: j.w, vh: j.h });
      $('viewName').textContent = j.rel;
      $('viewState').textContent = STATES[j.state].label + (j.seen ? ' · ' + SEEN[j.seen] : '');
      $('viewState').className = 'st s-' + j.state;
      $('viewWhy').textContent = j.state === 'wait' ? '아직 지우지 않았어요.' : flagText(j) || '검사에서 걸린 것이 없어요.';
      $('viewLegend').innerHTML = [...new Set(j.marks.map(m => m.kind))].map(k => `<span class="k-${k}">${CHECK.KINDS[k]}</span>`).join('');
      $('panes').innerHTML = [
        paneHtml('src', '원본', before, j),
        paneHtml('check', '체크무늬', after, j),
        paneHtml('dark', '어두운 바탕', after, j),
        paneHtml('light', '밝은 바탕', after, j)
      ].join('');
      $('seenOk').disabled = $('seenRedo').disabled = !STATES[j.state].done;
      const list = shown(),
        at = list.indexOf(j);
      $('viewPrev').disabled = at <= 0;
      $('viewNext').disabled = at < 0 || at >= list.length - 1;
      if (!$('view').open) $('view').showModal();
      fit();
    }
    function step(d) {
      const list = shown(),
        next = list[list.indexOf(job) + d];
      if (next) show(next);
    }
    // 눈으로 본 결과를 적는다. 「괜찮아요」 는 품질 미확인을 정상 완료로 올리지 않고 「확인함」 표시만 단다(검사 결과는 그대로 남긴다)
    function mark(seen) {
      job.seen = job.seen === seen ? '' : seen;
      log(`눈으로 확인: ${job.rel} — ${SEEN[job.seen] || '표시를 지움'}`);
      saveSoon();
      sync();
      const list = shown(),
        next = list[list.indexOf(job) + 1];
      if (next && job.seen) show(next);
      else show(job);
    }
    function bind() {
      const box = $('panes');
      box.addEventListener(
        'wheel',
        e => {
          const pane = e.target.closest('.pane');
          if (!pane) return;
          e.preventDefault();
          const r = pane.getBoundingClientRect();
          zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
        },
        { passive: false }
      );
      let drag = null;
      box.addEventListener('pointerdown', e => {
        if (!e.target.closest('.pane')) return;
        drag = { x: e.clientX - pos.x, y: e.clientY - pos.y };
        box.setPointerCapture(e.pointerId);
      });
      box.addEventListener('pointermove', e => {
        if (!drag) return;
        pos.x = e.clientX - drag.x;
        pos.y = e.clientY - drag.y;
        place();
      });
      box.addEventListener('pointerup', () => (drag = null));
      const mid = f => {
        const r = panes()[0].getBoundingClientRect();
        zoom(f, r.width / 2, r.height / 2);
      };
      $('zoomIn').onclick = () => mid(1.4);
      $('zoomOut').onclick = () => mid(1 / 1.4);
      $('zoomFit').onclick = fit;
      $('zoomOne').onclick = () => mid(1 / pos.s);
      $('marksOn').onchange = e => box.classList.toggle('nomarks', !e.target.checked);
      $('viewPrev').onclick = () => step(-1);
      $('viewNext').onclick = () => step(1);
      $('seenOk').onclick = () => mark('ok');
      $('seenRedo').onclick = () => mark('redo');
      $('viewClose').onclick = () => $('view').close();
      $('view').addEventListener('keydown', e => {
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
      });
    }
    return { show, bind };
  })();

  function mount(e) {
    env = e;
    env.box.classList.add('cbatch');
    env.box.innerHTML = HTML;
    if (!window.showDirectoryPicker) {
      $('noApi').hidden = false;
      $('pickSrc').disabled = $('pickFiles').disabled = $('pickOut').disabled = true;
      return;
    }
    $('pickSrc').onclick = pickDir;
    $('pickFiles').onclick = pickFiles;
    $('pickOut').onclick = pickOut;
    $('srcs').onclick = ev => {
      const b = ev.target.closest('[data-drop]');
      if (b && !running) dropSource(b.dataset.drop);
    };
    bindDrop(env.box);
    $('runTrial').onclick = () => run('trial');
    $('runAll').onclick = () => run('all');
    $('runFail').onclick = () => run('fail');
    $('runRedo').onclick = () => run('redo');
    $('auditBtn').onclick = () => audit().then(sync);
    $('trialOk').onchange = ev => {
      trialOk = ev.target.checked;
      if (trialOk) log('시험 결과를 확인했다고 표시함');
      saveSoon();
      sync();
    };
    $('stop').onclick = () => {
      stopping = true;
      say('runMsg', '지금 하던 그림까지만 하고 멈춰요…');
      sync();
    };
    $('filter').onclick = ev => {
      const b = ev.target.closest('[data-f]');
      if (!b) return;
      filter = b.dataset.f;
      sync();
    };
    $('rows').onclick = ev => {
      const b = ev.target.closest('[data-rel]'),
        j = b && jobs.find(x => x.rel === b.dataset.rel);
      if (j) VIEW.show(j);
    };
    window.addEventListener('beforeunload', ev => running && ev.preventDefault());
    VIEW.bind();
    sync();
  }
  return { mount };
})();
