/* ---------- 「내 이미지」 화면 (업로더 장의 탭 · 관리자에게만) ----------
   12-30 망령 「이렇게 이미지 관리 시스템 만들어두면」(예시: 분류 탭 · 휴지통 · 이름 · 사용처 · 이미지 교체가 있는 창) · 「세션노트 제작기 4판 모두」
   업로더 장(cutter/index.html)이 mount 하고, 세션 노트 · 제작기 · 4판 제작기가 그 장을 저마다 띄운다. 자료를 읽고 쓰는 것은 js/imgbox_data.js.
   쓰는 그림은 휴지통에도 못 넣는다. 지우기는 휴지통 → 영구 삭제 두 단계이고, 마지막 확인은 DB 가 한 번 더 한다.
   OM_IMGBOX.mount(el, { tool }) → { show }   tool = 'maker' | 'notes' | 'd4e' | '' */
'use strict';
window.OM_IMGBOX = (() => {
  const D = window.OM_IMGDATA;
  /* 전송량을 아끼려고 한 번에 이만큼만 그린다(그림이 원본 크기 그대로라 한 장에 100KB 남짓) */
  const PAGE = 48;
  const ALL = '전체';
  const TABS_KEY = 'om_imgbox_tabs';
  /* 쓰임으로 거르는 단추 */
  const VIEWS = [
    { id: 'all', name: '전체', has: it => !it.trash, tip: '휴지통에 넣은 것만 빼고 모두' },
    { id: 'live', name: '쓰는 중', has: it => !it.trash && it.grade === 1, tip: '지금 시트 · 노트 · 방 어딘가에서 보이는 그림이에요.' },
    {
      id: 'past',
      name: '지난 기록',
      has: it => !it.trash && it.grade === 2,
      tip: '지난 채팅 · 저장한 로그 · 전당 · 방 저장본 · 디스코드 카드에서만 보이거나, 지우지 않기로 해 둔 그림이에요. 지우면 그 기록이 비어서, 지울 수 없게 해 뒀어요.'
    },
    {
      id: 'undo',
      name: '되돌리기용',
      has: it => !it.trash && it.grade === 3,
      tip: '화면에는 안 보이고 변경 이력 · 옛 백업에만 있어요. 지우면 옛 판으로 되돌렸을 때 그 그림만 비어요.'
    },
    {
      id: 'free',
      name: '안 쓰는 것',
      has: it => !it.trash && it.grade === 4,
      tip: '어느 시트 · 노트 · 방 · 기록에도 없는 그림이에요. 내려받아 둔 로그 파일이나 다른 사이트에서 쓰는지는 여기서 알 수 없으니, 그런 그림은 「지우지 않기」로 지켜 주세요.'
    },
    { id: 'trash', name: '휴지통', has: it => !!it.trash, tip: '넣어 두기만 한 상태라 언제든 되돌릴 수 있어요. 저절로 지워지지 않아요.' }
  ];
  const D4E_TIP =
    '4판 제작기는 그림을 시트 · 몬스터 · 조우 안에 바로 담아서, 시트에서 바꾸거나 지우면 그림도 같이 사라져요. 그런 그림은 여기서 보기만 하고, 바꾸는 것은 그 시트에서 해요.';
  const SORTS = {
    new: { name: '새것 먼저', by: (a, b) => b.at - a.at },
    old: { name: '옛것 먼저', by: (a, b) => a.at - b.at },
    big: { name: '큰 것 먼저', by: (a, b) => b.size - a.size },
    name: { name: '이름 순', by: (a, b) => nameOf(a).localeCompare(nameOf(b), 'ko') }
  };
  const HTML = `
    <div class="ib-head">
      <h2>내 이미지</h2><span class="small muted" data-ib="sum"></span>
      <button type="button" class="quiet" data-ib="reload">다시 세기</button>
      <button type="button" data-ib="up">이미지 올리기</button>
      <input type="file" accept="image/*" multiple hidden data-ib="upFile">
      <input type="file" accept="image/*" hidden data-ib="swapFile">
    </div>
    <p class="msg" data-ib="msg" role="status"></p>
    <div class="ib-kinds" data-ib="kinds" role="group" aria-label="분류"></div>
    <div class="ib-views" data-ib="views" role="group" aria-label="쓰임"></div>
    <p class="small muted" data-ib="tip"></p>
    <div class="ib-find">
      <input type="search" placeholder="이름 · 쓰는 곳으로 찾기" aria-label="이름 · 쓰는 곳으로 찾기" data-ib="q">
      <select data-ib="tool" aria-label="도구"></select>
      <select data-ib="sort" aria-label="차례"></select>
    </div>
    <div class="ib-body">
      <div class="ib-main">
        <div class="ib-bulk" data-ib="bulk"></div>
        <div class="ib-grid" data-ib="grid"></div>
        <button type="button" class="quiet ib-more" data-ib="more" hidden></button>
      </div>
      <aside class="ib-side" data-ib="side" aria-label="고른 그림"></aside>
    </div>
    <dialog class="ib-ask" data-ib="ask"></dialog>`;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const sizeText = n => (n >= 1048576 ? (n / 1048576).toFixed(n >= 104857600 ? 0 : 1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
  const sum = L => L.reduce((n, it) => n + it.size, 0);
  const dayText = at => new Date(at * 1000).toLocaleDateString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric' });
  /* 붙인 이름 → 쓰는 곳의 이름 → 누구의 옛 그림인지 → 파일 이름 */
  function nameOf(it) {
    if (it.label) return it.label;
    const use = it.uses.find(u => !D.hiddenPlace(u.place));
    if (use && it.grade < 3) return use.place;
    return it.owner ? it.owner + ' (옛 그림)' : it.name.split('/').pop();
  }
  /* 내가 볼 수 없는 문서에서만 쓰는 그림은 미리 보이지 않게 */
  const veiled = it => it.uses.length > 0 && it.uses.every(u => D.hiddenPlace(u.place));
  const kindOf = it => it.tab || it.kind;
  function toolsOf(it) {
    const from = it.uses.map(u => u.tool).filter(t => t !== 'out');
    return from.length ? from : [it.home];
  }
  /* 한꺼번에 바꿀 수 있는 자리(제작기 · 세션 노트의 지금 자료) */
  const swapSpots = it => it.uses.filter(u => u.grade === 1 && (u.tool === 'maker' || u.tool === 'notes')).length;
  const locked = it => it.inDoc || it.grade < 3;
  function pic(it, cls) {
    if (veiled(it)) return `<span class="ib-veil ${cls}">볼 수 없는 자료의 그림</span>`;
    return `<img class="${cls}" src="${esc(it.url)}" alt="" loading="lazy" decoding="async">`;
  }

  function mount(el, { tool }) {
    el.classList.add('ib');
    el.innerHTML = HTML;
    const $ = k => el.querySelector(`[data-ib="${k}"]`);
    const S = {
      items: null,
      d4e: null,
      ok: false,
      busy: false,
      tool: tool || '',
      view: 'all',
      kind: ALL,
      q: '',
      sort: 'new',
      shown: PAGE,
      cur: null,
      picked: new Set()
    };

    function say(text, kind) {
      $('msg').textContent = text || '';
      $('msg').className = 'msg ' + (kind || '');
    }
    /* 일 하나를 돌리는 동안 다시 못 누르게. 잘못되면 까닭을 적는다 */
    async function run(text, job) {
      if (S.busy) return;
      S.busy = true;
      el.classList.add('is-busy');
      say(text);
      try {
        say((await job()) || '', 'ok');
      } catch (e) {
        say('✕ ' + ((e && e.message) || e), 'err');
      }
      S.busy = false;
      el.classList.remove('is-busy');
      draw();
    }

    /* ----- 자료 ----- */
    async function load() {
      S.items = await D.list();
      S.ok = false;
      draw();
      const failed = await D.addUses(S.items, (n, all) => say(`어디에 쓰는지 세는 중이에요… ${n} / ${all}`));
      if (failed.length) throw new Error('쓰는 곳을 다 세지 못해서 지우기를 막아 뒀어요. 「다시 세기」를 눌러 주세요.');
      S.ok = true;
      return '';
    }
    const reload = () =>
      run('그림 목록을 받는 중이에요…', async () => {
        if (S.tool === 'd4e') S.d4e = await D.listD4e();
        return load();
      });
    /* 4판 제작기는 문서 안의 그림에, 저장소에 올린 아르마 그림을 더해 보여 준다 */
    const inTool = () => [...(S.tool === 'd4e' ? S.d4e || [] : []), ...(S.items || []).filter(it => !S.tool || toolsOf(it).includes(S.tool))];
    const viewNow = () => VIEWS.find(v => v.id === S.view);
    const inView = () => inTool().filter(viewNow().has);
    function shownItems() {
      const q = S.q.trim().toLowerCase();
      const hit = it => !q || [nameOf(it), it.name, ...it.uses.map(u => u.place)].some(w => w.toLowerCase().includes(q));
      return inView()
        .filter(it => (S.kind === ALL || kindOf(it) === S.kind) && hit(it))
        .sort(SORTS[S.sort].by);
    }
    const find = id => inTool().find(it => it.id === id);
    const pickedItems = () => shownItems().filter(it => S.picked.has(it.id));

    /* ----- 직접 만든 탭 -----  비어 있는 새 탭은 이 브라우저에만 적어 두고, 그림을 넣으면 그림에 적힌다 */
    function emptyTabs(list) {
      if (list) localStorage.setItem(TABS_KEY, JSON.stringify(list));
      try {
        return JSON.parse(localStorage.getItem(TABS_KEY) || '[]');
      } catch (e) {
        return [];
      }
    }
    const ownTabs = () =>
      [...new Set([...(S.items || []).map(it => it.tab).filter(Boolean), ...emptyTabs()])].sort((a, b) => a.localeCompare(b, 'ko'));
    async function newTab() {
      const name = await askText('새 탭', '탭 이름', '');
      if (!name) return;
      emptyTabs([...new Set([...emptyTabs(), name])]);
      draw();
      return name;
    }
    async function renameTab(name) {
      const next = await askText('탭 이름 고치기', '비우면 탭을 없애고, 안의 그림은 저절로 나뉜 탭으로 돌아가요.', name);
      if (next == null || next === name) return;
      const inside = S.items.filter(it => it.tab === name);
      await run('탭을 고치는 중이에요…', async () => {
        await D.set(inside, { tab: next });
        emptyTabs([...new Set(emptyTabs().map(t => (t === name ? next : t)))].filter(Boolean));
        S.kind = next || ALL;
      });
    }
    async function moveTo(items, tab) {
      if (tab === '+') tab = await newTab();
      if (tab == null) return draw();
      await run('옮기는 중이에요…', async () => {
        await D.set(items, { tab });
        return `${items.length}장을 「${tab || '저절로 나누기'}」로 옮겼어요.`;
      });
    }
    const tabOptions = cur =>
      `<option value=""${cur ? '' : ' selected'}>저절로 나누기</option>` +
      ownTabs()
        .map(t => `<option${t === cur ? ' selected' : ''}>${esc(t)}</option>`)
        .join('') +
      '<option value="+">＋ 새 탭…</option>';

    /* ----- 묻는 창 ----- */
    function ask(html) {
      const box = $('ask');
      box.innerHTML = `<form method="dialog">${html}</form>`;
      box.returnValue = '';
      box.showModal();
      return new Promise(done => box.addEventListener('close', () => done(box.returnValue), { once: true }));
    }
    async function askText(title, note, value) {
      const ok = await ask(`<h3>${esc(title)}</h3><p class="small muted">${esc(note)}</p>
        <input type="text" maxlength="30" value="${esc(value)}" aria-label="${esc(title)}" autofocus>
        <div class="row"><button value="ok">확인</button><button value="" class="quiet" formnovalidate>그만두기</button></div>`);
      return ok === 'ok' ? $('ask').querySelector('input').value.trim() : null;
    }

    /* ----- 휴지통 · 영구 삭제 · 바꾸기 ----- */
    async function toTrash(items, on) {
      const can = on ? items.filter(it => !locked(it)) : items;
      const left = items.length - can.length;
      if (!can.length) return say('쓰는 중이거나 지난 기록에 보이는 그림이라 휴지통에 넣을 수 없어요.', 'err');
      await run(on ? '휴지통에 넣는 중이에요…' : '되돌리는 중이에요…', async () => {
        await D.set(can, { trash: on });
        S.picked.clear();
        if (!on) return `${can.length}장을 되돌렸어요.`;
        return `${can.length}장을 휴지통에 넣었어요.` + (left ? ` 쓰는 중인 ${left}장은 그대로 뒀어요.` : '');
      });
    }
    /* 다른 사이트 · 내려받은 파일에서 쓰는 그림을 손으로 지켜 둔다. 까닭을 비우면 푼다 */
    async function keepAsk(items) {
      const why = await askText('지우지 않기', '어디에 쓰는지 적어 주세요. 비우면 지켜 둔 것을 풀어요.', items[0].keep || '따로 쓰는 그림');
      if (why == null) return;
      await run('적는 중이에요…', async () => {
        await D.set(items, why ? { keep: why, trash: false } : { keep: '' });
        S.picked.clear();
        return why ? `${items.length}장을 지우지 않게 지켜 뒀어요. 「지난 기록」에 있어요.` : `${items.length}장을 풀었어요.`;
      });
    }
    async function eraseAsk(items) {
      const can = items.filter(it => !locked(it) && !D.tooNew(it));
      if (!can.length) return say('올린 지 하루가 안 된 그림은 아직 지울 수 없어요. 지금 시트에 넣는 중일 수 있어서요.', 'err');
      const undo = can.filter(it => it.grade === 3).length;
      const ok = await ask(`<h3>${can.length}장을 영구 삭제할까요?</h3>
        <p>${sizeText(sum(can))} 를 비워요. <b>지운 그림은 되돌릴 수 없어요.</b></p>
        ${undo ? `<p class="small">이 가운데 ${undo}장은 변경 이력에 남아 있어요. 지우면 옛 판으로 되돌렸을 때 그 그림만 비어요.</p>` : ''}
        ${can.length < items.length ? `<p class="small muted">올린 지 하루가 안 됐거나 쓰는 중인 ${items.length - can.length}장은 빼고 지워요.</p>` : ''}
        <div class="row"><button value="ok" class="ib-danger">영구 삭제</button><button value="" class="quiet" autofocus>그만두기</button></div>`);
      if (ok !== 'ok') return;
      await run('지금도 안 쓰는지 한 번 더 보고 지우는 중이에요…', async () => {
        const gone = new Set(await D.erase(can, (n, all) => say(`지우는 중이에요… ${n} / ${all}`)));
        S.items = S.items.filter(it => !gone.has(it.name));
        S.picked.clear();
        const kept = can.length - gone.size;
        return `${gone.size}장을 지웠어요.` + (kept ? ` 그사이 쓰이기 시작한 ${kept}장은 휴지통에 남겼어요. 「다시 세기」로 확인해 주세요.` : '');
      });
    }
    async function swapWith(old, file) {
      const spots = swapSpots(old);
      const view = URL.createObjectURL(file);
      const ok = await ask(`<h3>이 그림으로 바꿀까요?</h3>
        <div class="ib-pair">${pic(old, 'ib-thumb')}<span aria-hidden="true">→</span><img class="ib-thumb" src="${view}" alt="새 그림"></div>
        <p>제작기 · 세션 노트의 ${spots}곳에 새 그림이 들어가요. 옛 그림은 지우지 않고 남겨 둬요.</p>
        <div class="row"><button value="ok">바꾸기</button><button value="" class="quiet">그만두기</button></div>`);
      URL.revokeObjectURL(view);
      if (ok !== 'ok') return;
      await run('그림을 바꾸는 중이에요…', async () => {
        const { item, moved } = await D.swap(old, file);
        await load();
        S.cur = item.id;
        S.view = 'all';
        const rooms = old.uses.filter(u => u.grade === 1 && u.tool === 'room').length;
        return (
          `제작기 ${moved.maker}곳 · 세션 노트 ${moved.notes}곳을 새 그림으로 바꿨어요.` +
          (rooms ? ' 웹툴 방은 그대로예요. 방에서 시트를 다시 불러오면 바뀌어요.' : '')
        );
      });
    }
    async function addFiles(files) {
      const pics = files.filter(f => /^image\//.test(f.type));
      if (!pics.length) return say('그림 파일만 올릴 수 있어요.', 'err');
      await run('올리는 중이에요…', async () => {
        for (const f of pics) {
          const it = await D.upload(f);
          S.items.unshift(it);
          S.cur = it.id;
        }
        Object.assign(S, { tool: '', view: 'all', kind: ALL, sort: 'new' });
        return `${pics.length}장을 올렸어요. 「주소 복사」로 그림 칸에 붙여 쓰면 돼요.`;
      });
    }

    /* ----- 그리기 ----- */
    const chip = (attr, id, name, n, on, tip) =>
      `<button type="button" ${attr}="${esc(id)}" aria-pressed="${on}"${tip ? ` title="${esc(tip)}"` : ''}>${esc(name)}<span>${n}</span></button>`;
    function drawKinds() {
      const L = inView();
      const count = new Map();
      L.forEach(it => count.set(kindOf(it), (count.get(kindOf(it)) || 0) + 1));
      ownTabs().forEach(t => count.has(t) || count.set(t, 0));
      if (S.kind !== ALL && !count.has(S.kind)) S.kind = ALL;
      const place = k => (D.KINDS.includes(k) ? D.KINDS.indexOf(k) : 99);
      const rows = [...count]
        .sort((a, b) => place(a[0]) - place(b[0]) || a[0].localeCompare(b[0], 'ko'))
        .map(([k, n]) => chip('data-kind', k, k, n, S.kind === k));
      const own = ownTabs().includes(S.kind);
      $('kinds').innerHTML =
        chip('data-kind', ALL, ALL, L.length, S.kind === ALL) +
        rows.join('') +
        '<button type="button" class="ib-plus" data-act="newTab">＋ 탭 추가</button>' +
        (own ? '<button type="button" class="ib-plus" data-act="renameTab">탭 이름 고치기</button>' : '');
    }
    function drawViews() {
      const L = inTool();
      $('views').innerHTML = VIEWS.map(v =>
        chip('data-view', v.id, v.name, S.ok || v.id === 'all' || v.id === 'trash' ? L.filter(v.has).length : '…', S.view === v.id, v.tip)
      ).join('');
      const some = inView();
      const total = S.view === 'all' ? '' : ` 여기 있는 것은 모두 ${sizeText(sum(some))}예요.`;
      $('tip').textContent = S.tool === 'd4e' && S.view === 'all' ? D4E_TIP : viewNow().tip + total;
    }
    function drawBulk(L) {
      const P = pickedItems();
      const box = $('bulk');
      box.hidden = !L.some(it => !it.inDoc);
      const all = P.length && P.length === L.length;
      const pick = `<button type="button" class="tiny" data-act="${all ? 'pickNone' : 'pickAll'}">${all ? '모두 풀기' : `${S.view === 'free' ? '새로 올린 것 빼고 ' : ''}모두 고르기`}</button>`;
      if (!P.length) {
        box.innerHTML = `<span class="small muted">${L.length}장</span>${pick}`;
        return;
      }
      const acts =
        S.view === 'trash'
          ? '<button type="button" class="quiet" data-act="back">되돌리기</button><button type="button" class="ib-danger" data-act="erase">영구 삭제</button>'
          : `<select data-ib="move" aria-label="고른 그림을 옮길 탭"><option value="?">탭 옮기기…</option>${tabOptions('?')}</select>
             <button type="button" class="quiet" data-act="keep"${S.ok ? '' : ' disabled'}>지우지 않기</button>
             <button type="button" data-act="trash"${S.ok ? '' : ' disabled'}>휴지통에 넣기</button>`;
      box.innerHTML = `<b>${P.length}장 고름</b><span class="small muted">${sizeText(sum(P))}</span>${pick}<button type="button" class="tiny" data-act="pickNone">고른 것 풀기</button>${acts}`;
    }
    const badge = it =>
      it.inDoc || !S.ok
        ? ''
        : it.grade === 4 && D.isNew(it)
          ? '<i class="ib-new">새로 올림</i>'
          : it.grade < 3
            ? ''
            : `<i>${it.grade === 3 ? '이력만' : '안 씀'}</i>`;
    function card(it) {
      const name = nameOf(it);
      return `<div class="ib-card${S.cur === it.id ? ' on' : ''}">
        <button type="button" class="ib-open" data-open="${esc(it.id)}" aria-label="${esc(name)} 자세히" title="${esc(name)}">${pic(it, 'ib-thumb')}<b>${esc(name)}</b><span class="small muted">${sizeText(it.size)}${badge(it)}</span></button>
        ${it.inDoc ? '' : `<label class="ib-check"><input type="checkbox" data-pick="${esc(it.id)}"${S.picked.has(it.id) ? ' checked' : ''} aria-label="${esc(name)} 고르기"></label>`}
      </div>`;
    }
    function drawGrid() {
      const L = shownItems();
      drawBulk(L);
      $('grid').innerHTML = L.length
        ? L.slice(0, S.shown).map(card).join('')
        : `<p class="muted ib-none">${S.items || S.d4e ? '여기에는 그림이 없어요.' : ''}</p>`;
      $('more').hidden = L.length <= S.shown;
      $('more').textContent = `더 보기 (${Math.max(0, L.length - S.shown)}장 남음)`;
    }
    function useList(it) {
      if (!S.ok && !it.inDoc) return `<p class="small muted">${S.busy ? '쓰는 곳을 세는 중이에요…' : '쓰는 곳을 아직 다 못 셌어요.'}</p>`;
      if (!it.uses.length) return '<p class="small muted">어디에서도 안 써요.</p>';
      const GRADE = { 1: '', 2: '지난 기록', 3: '이력' };
      const rows = it.uses
        .slice(0, 40)
        .map(u => `<li><b>${esc(D.TOOLS[u.tool])}</b> ${esc(u.place)}${GRADE[u.grade] ? ` <i>${GRADE[u.grade]}</i>` : ''}</li>`);
      if (it.uses.length > 40) rows.push(`<li class="muted">그 밖에 ${it.uses.length - 40}곳</li>`);
      return `<ul class="ib-uses">${rows.join('')}</ul>`;
    }
    /* 왜 못 지우는지 · 지우면 어떻게 되는지 한 줄 */
    function whyText(it) {
      if (it.inDoc) return '4판 제작기의 그림은 그 시트 · 몬스터 · 조우를 열어서 바꿔 주세요.';
      if (!S.ok) return '';
      if (it.keep) return '지우지 않기로 해 둔 그림이에요.';
      if (it.grade === 1) return '쓰는 중인 그림은 지울 수 없어요. 그 자리에서 먼저 빼거나 「이미지 교체」를 써 주세요.';
      if (it.grade === 2) return '지난 채팅이나 저장본에서 보이는 그림이라 지울 수 없게 해 뒀어요.';
      if (D.tooNew(it)) return '올린 지 하루가 안 돼서 영구 삭제는 아직 안 돼요. 지금 시트에 넣는 중일 수 있어서요.';
      if (it.grade === 3) return '화면에는 안 보여요. 지우면 옛 판으로 되돌렸을 때 이 그림만 비어요.';
      return '';
    }
    function sideActs(it) {
      if (it.inDoc) return '';
      const free = S.ok && !locked(it);
      const canSwap = S.ok && swapSpots(it) > 0;
      const dis = on => (on ? '' : ' disabled');
      return `<div class="ib-acts">
        <button type="button" data-act="swap"${dis(canSwap)} title="제작기 · 세션 노트에서 쓰는 자리를 새 그림으로 한꺼번에 바꿔요">이미지 교체</button>
        ${
          it.trash
            ? '<button type="button" class="quiet" data-act="backOne">되돌리기</button>'
            : `<button type="button" class="quiet" data-act="trashOne"${dis(free)}>휴지통에 넣기</button>`
        }
        ${free || it.keep ? `<button type="button" class="quiet" data-act="keepOne">${it.keep ? '지켜 둔 것 풀기' : '지우지 않기'}</button>` : ''}
        <button type="button" class="ib-danger" data-act="eraseOne"${dis(free && !D.tooNew(it))}>영구 삭제</button>
      </div>`;
    }
    function drawSide() {
      const it = S.cur && find(S.cur);
      const box = $('side');
      box.classList.toggle('open', !!it);
      if (!it) {
        box.innerHTML = '<p class="muted ib-none">그림을 누르면 쓰는 곳이 여기에 보여요.</p>';
        return;
      }
      const type = it.inDoc ? it.url.slice(11, it.url.indexOf(';')) : it.name.split('.').pop();
      const see = veiled(it)
        ? ''
        : `<a href="${esc(it.url)}" ${it.inDoc ? 'download="그림.webp"' : 'target="_blank" rel="noopener"'}>${it.inDoc ? '내려받기' : '크게 보기'}</a>`;
      box.innerHTML = `<button type="button" class="tiny ib-close" data-act="close">닫기</button>
        ${pic(it, 'ib-big')}
        ${it.inDoc ? `<b>${esc(nameOf(it))}</b>` : `<label class="ib-field">이름<input type="text" maxlength="80" data-ib="label" value="${esc(it.label)}" placeholder="${esc(nameOf(it))}"></label>`}
        <p class="small muted">${esc(type.toUpperCase())} · ${sizeText(it.size)}${it.at ? ' · ' + dayText(it.at) : ''}</p>
        ${it.inDoc ? '' : `<label class="ib-field">탭<select data-ib="tabOne">${tabOptions(it.tab)}</select></label>`}
        <div class="label">쓰는 곳${it.uses.length ? ` ${it.uses.length}` : ''}</div>
        ${useList(it)}
        <p class="small">${see}${it.inDoc ? '' : ' <button type="button" class="tiny" data-act="copy">주소 복사</button>'}</p>
        <p class="small muted">${esc(whyText(it))}</p>
        ${sideActs(it)}`;
    }
    function draw() {
      const L = S.items || [];
      $('sum').textContent = S.items ? `${L.length.toLocaleString()}개 · ${sizeText(sum(L))}` : '';
      $('tool').value = S.tool;
      $('sort').value = S.sort;
      drawViews();
      drawKinds();
      drawGrid();
      drawSide();
    }

    /* ----- 누르기 ----- */
    const ACTS = {
      newTab,
      renameTab: () => renameTab(S.kind),
      pickAll() {
        shownItems()
          .filter(it => !it.inDoc && !(S.view === 'free' && D.isNew(it)))
          .forEach(it => S.picked.add(it.id));
        drawGrid();
      },
      pickNone() {
        S.picked.clear();
        drawGrid();
      },
      trash: () => toTrash(pickedItems(), true),
      back: () => toTrash(pickedItems(), false),
      erase: () => eraseAsk(pickedItems()),
      trashOne: () => toTrash([find(S.cur)], true),
      backOne: () => toTrash([find(S.cur)], false),
      eraseOne: () => eraseAsk([find(S.cur)]),
      keep: () => keepAsk(pickedItems()),
      keepOne: () => keepAsk([find(S.cur)]),
      swap: () => $('swapFile').click(),
      async copy() {
        await navigator.clipboard.writeText(find(S.cur).url).then(
          () => say('주소를 복사했어요.', 'ok'),
          () => say('✕ 주소를 복사하지 못했어요. 「크게 보기」로 연 창의 주소를 써 주세요.', 'err')
        );
      },
      close() {
        S.cur = null;
        draw();
      }
    };
    /* 거르는 것을 바꾸면 처음 쪽부터 · 고른 것은 푼다 */
    function refilter(patch) {
      Object.assign(S, patch, { shown: PAGE, cur: null });
      S.picked.clear();
      if (!S.busy && S.ok) say('');
      draw();
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || S.busy) return;
      if (b.dataset.kind) refilter({ kind: b.dataset.kind });
      else if (b.dataset.view) refilter({ view: b.dataset.view });
      else if (b.dataset.open) {
        S.cur = b.dataset.open;
        draw();
      } else if (ACTS[b.dataset.act]) ACTS[b.dataset.act]();
    });
    const CHANGES = {
      tool: v => pickTool(v),
      sort: v => refilter({ sort: v }),
      move: v => v !== '?' && moveTo(pickedItems(), v),
      tabOne: v => moveTo([find(S.cur)], v),
      label: v => run('이름을 적는 중이에요…', () => D.set([find(S.cur)], { label: v.trim() }).then(() => '이름을 적었어요.'))
    };
    el.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.pick) {
        S.picked[t.checked ? 'add' : 'delete'](t.dataset.pick);
        drawBulk(shownItems());
      } else if (CHANGES[t.dataset.ib]) CHANGES[t.dataset.ib](t.value);
    });
    /* 4판 문서 안의 그림은 4판을 고를 때 처음 한 번만 받는다 */
    function pickTool(v) {
      refilter({ tool: v, kind: ALL, view: v === 'd4e' ? 'all' : S.view });
      if (!S.items || (v === 'd4e' && !S.d4e)) reload();
    }
    $('q').addEventListener('input', e => {
      S.q = e.target.value;
      S.shown = PAGE;
      drawGrid();
    });
    $('more').addEventListener('click', () => {
      S.shown += PAGE;
      drawGrid();
    });
    $('reload').addEventListener('click', reload);
    $('up').addEventListener('click', () => $('upFile').click());
    const files = (key, use) =>
      $(key).addEventListener('change', e => {
        const L = [...e.target.files];
        e.target.value = '';
        if (L.length) use(L);
      });
    files('upFile', async L => {
      if (!S.items) await reload();
      addFiles(L);
    });
    files('swapFile', L => swapWith(find(S.cur), L[0]));
    $('tool').innerHTML =
      `<option value="">모든 도구</option>` +
      Object.entries(D.TOOLS)
        .map(([k, n]) => `<option value="${k}">${n}</option>`)
        .join('');
    $('sort').innerHTML = Object.entries(SORTS)
      .map(([k, s]) => `<option value="${k}">${s.name}</option>`)
      .join('');
    draw();

    let opened = false;
    return {
      /* 탭을 처음 열 때만 자료를 받는다 */
      show() {
        if (opened) return;
        opened = true;
        pickTool(S.tool);
      }
    };
  }
  return { mount };
})();
