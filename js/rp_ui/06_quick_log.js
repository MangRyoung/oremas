  /* ── 조각 06_quick_log.js — 빠른 배경 · BGM 고르기 · 대화 기록 · 지도 ── */
  /* ----- 빠른 배경 / BGM 고르기 (무대 위 버튼) ----- */
  const QB = { g: '' };
  /* 배경 창 하나에서 고르기 + (GM) 목록 고치기: 그룹 추가·이름·순서·삭제, 썸네일 위 ✎ ◀ ▶ ×, 끌어 놓은 그림은 지금 그룹에 들어간다 */
  function quickBg() {
    const r = R();
    const groups = JSON.parse(JSON.stringify(bgGroups()));
    const isGm = gm();
    const recent = (r.recentBg || []).map(bgOf).filter(x => x && x.src);
    const RC = '★최근';
    if (!QB.g || (QB.g === RC && !recent.length) || (QB.g !== RC && !groups.find(x => x.n === QB.g)))
      QB.g = recent.length ? RC : groups[0] ? groups[0].n : '';
    const cur = r.bg || null;
    const gi = groups.findIndex(x => x.n === QB.g);
    const G = gi >= 0 ? groups[gi] : null;
    const nav = [
      ...(recent.length ? [{ n: RC, c: recent.length, l: '최근' }] : []),
      ...groups.map(x => ({ n: x.n, c: x.i.filter(i => i.src).length, l: x.n }))
    ];
    const qbOpen = h =>
      QB.con
        ? gcShell('bg', h)
        : A().openModal(`<div class="mhead"><h2>배경</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>` + h);
    const md =
      qbOpen(`<div class="qbtop"><div class="qbcur" style="${cur && cur.src ? `background-image:url('${cssu(cur.src)}')` : ''}"><span><small>지금</small><b>${esc(cur && cur.src ? cur.name || '이름 없는 배경' : '배경 없음')}</b></span></div>
    <div class="qbtopr"><input type="search" id="qbq" placeholder="배경 이름으로 찾기 (모든 그룹)" value="${esc(QB.q || '')}"><div class="row" style="justify-content:flex-end">${isGm && r.bgList ? '<button class="btn xs ghost" data-q="reset" title="방에서 고친 목록을 버리고 기본 목록으로">기본 목록으로</button>' : ''}<button class="btn sm ghost" data-q="bgx" ${cur ? '' : 'disabled'}>배경 없애기</button></div></div></div>
   <div class="qbcols"><nav class="qbnav">${nav.map(x => `<button class="qbn ${x.n === QB.g && !QB.q ? 'on' : ''}" data-q="g" data-g="${esc(x.n)}"><span>${esc(x.l)}</span><em>${x.c}</em></button>`).join('')}${isGm ? '<button class="qbn add" data-q="gadd"><span>＋ 그룹</span></button>' : ''}</nav>
    <div class="qbmain">${isGm && G && !QB.q ? `<div class="qbgh"><b>${esc(G.n)}</b><span class="dim small">${G.i.length}장</span><span class="sp"></span><button class="btn xs ghost" data-q="gren">이름</button><button class="btn xs ghost" data-q="gtop" title="그룹 맨 위로">⤒</button><button class="btn xs ghost" data-q="gup" title="그룹 위로">↑</button><button class="btn xs ghost" data-q="gdn" title="그룹 아래로">↓</button><button class="btn xs ghost danger" data-q="gdel">그룹 삭제</button></div>` : ''}<div class="qbgrid" id="qbgrid"></div></div></div>
   <div class="qbadd"><div class="updz sm" id="qb_dz"><b>새 그림 끌어 놓기</b><span>여러 장 · 클릭 · Ctrl+V</span><input type="file" accept="image/*" multiple hidden></div>
    <div class="qbaddr"><div class="row"><input type="text" id="qbgu" placeholder="또는 그림 주소 https://…" style="flex:1"><input type="text" id="qbgn" placeholder="장소 이름" style="width:130px"><button class="btn sm pri" data-q="url">적용</button></div>
    <div class="small dim">${isGm && G ? `새 그림은 「${esc(G.n)}」 그룹에 들어가고, 한 장이면 바로 배경이 된다. 썸네일에 마우스를 올리면 ✎ 이름 · ◀ ▶ 순서 · × 삭제.` : '한 장이면 바로 배경이 된다.'}</div></div></div>`);
    md.classList.add(...(QB.con ? ['qbmodal', 'qbin'] : ['wide', 'qbmodal']));
    const saveGs = async () => {
      await A().set(['rp', 'bgList'], groups);
      quickBg();
    };
    const items = () => {
      const q = (QB.q || '').trim().toLowerCase();
      if (q) {
        const out = [];
        for (const g of groups) for (const it of g.i) if (it.src && (it.l || '').toLowerCase().includes(q)) out.push(Object.assign({ g: g.n }, it));
        return out;
      }
      if (QB.g === RC) return recent;
      return G ? G.i.filter(i => i.src) : [];
    };
    const draw = () => {
      const xs = items();
      const q = (QB.q || '').trim();
      const ed = isGm && G && QB.g !== RC && !q;
      $('#qbgrid', md).innerHTML =
        xs
          .map(it => {
            const on = cur && cur.src === it.src;
            return `<div class="qbt ${on ? 'on' : ''}" data-k="${esc(it.k)}" title="${esc(it.l)}" role="button" tabindex="0"><img src="${esc(it.src)}" loading="lazy" alt=""><span class="qbl">${esc(it.l)}${q && it.g ? `<small>${esc(it.g)}</small>` : ''}</span>${on ? '<em>사용 중</em>' : ''}${ed ? `<span class="qbx"><i data-e="ren" title="이름">✎</i><i data-e="l" title="앞으로">◀</i><i data-e="r" title="뒤로">▶</i><i data-e="del" title="지우기">×</i></span>` : ''}</div>`;
          })
          .join('') || `<div class="empty small">${q ? '찾는 배경이 없다' : '이 그룹에 그림이 없다 — 아래에 끌어 놓아 줘'}</div>`;
      $('#qbgrid', md)
        .querySelectorAll('.qbt')
        .forEach(b => {
          b.onclick = e => {
            const x = e.target.closest('[data-e]');
            if (x) {
              e.stopPropagation();
              return editIt(b.dataset.k, x.dataset.e);
            }
            useBg(b.dataset.k);
          };
          b.onkeydown = e => {
            if (e.key === 'Enter') useBg(b.dataset.k);
          };
        });
    };
    const editIt = async (k, op) => {
      if (!G) return;
      const i = G.i.findIndex(x => x.k === k);
      if (i < 0) return;
      const it = G.i[i];
      if (op === 'ren') {
        const l = prompt('배경 이름', it.l);
        if (l == null || !l.trim()) return;
        it.l = l.trim();
        return saveGs();
      }
      if (op === 'del') {
        if (!confirm(`「${it.l}」 배경을 목록에서 지울까?`)) return;
        G.i.splice(i, 1);
        return saveGs();
      }
      const j = op === 'l' ? i - 1 : i + 1;
      if (j < 0 || j >= G.i.length) return;
      [G.i[i], G.i[j]] = [G.i[j], G.i[i]];
      return saveGs();
    };
    const useBg = async k => {
      const it = bgOf(k);
      if (!it) return;
      if (!QB.con) A().closeModal();
      await A().set(['rp', 'bg'], { src: it.src, name: it.l, at: Date.now() });
      await A().set(['rp', 'recentBg'], [k, ...(r.recentBg || []).filter(x => x !== k)].slice(0, 12));
      if (QB.con) quickBg();
    };
    const addTo = (src, l) => {
      if (!isGm || !G || QB.g === RC) return '';
      const key = (G.n + '_' + l + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4)).replace(/\s+/g, '_');
      G.i.push({ k: key, l: l || '새 배경', src });
      return key;
    };
    const useUrl = async (u, name) => {
      if (!u) return;
      const key = addTo(u, name);
      if (key) await A().set(['rp', 'bgList'], groups);
      if (!QB.con) A().closeModal();
      await A().set(['rp', 'bg'], { src: u, name, at: Date.now() });
      if (key) await A().set(['rp', 'recentBg'], [key, ...(r.recentBg || [])].slice(0, 12));
      if (QB.con) quickBg();
    };
    draw();
    const qi = $('#qbq', md);
    qi.oninput = () => {
      QB.q = qi.value;
      md.querySelectorAll('.qbn[data-g]').forEach(b => b.classList.toggle('on', !QB.q.trim() && b.dataset.g === QB.g));
      draw();
    };
    bindDz(
      md,
      '#qb_dz',
      async fs => {
        const nm0 = $('#qbgn', md).value.trim();
        const lab = f => (nm0 && fs.length === 1 ? nm0 : f.name && f.name !== 'image.png' ? stLabel(f.name) : '새 배경');
        if (fs.length === 1) {
          const u = await upImg(fs[0], 'bg');
          return useUrl(u, lab(fs[0]));
        }
        if (!isGm || !G || QB.g === RC) return A().toast('여러 장은 그룹을 고른 뒤에 넣어 줘');
        for (const f of fs) {
          const u = await upImg(f, 'bg');
          addTo(u, lab(f));
        }
        A().toast(`배경 ${fs.length}장 추가`);
        return saveGs();
      },
      true
    );
    md.querySelectorAll('[data-q]').forEach(
      b =>
        (b.onclick = async () => {
          const k = b.dataset.q;
          if (k === 'g') {
            if (Date.now() - (QB.dragAt || 0) < 400) return;
            QB.g = b.dataset.g;
            QB.q = '';
            return quickBg();
          }
          if (k === 'bgx') {
            if (!QB.con) A().closeModal();
            await A().set(['rp', 'bg'], null);
            if (QB.con) quickBg();
            return;
          }
          if (k === 'url') return useUrl($('#qbgu', md).value.trim(), $('#qbgn', md).value.trim());
          if (k === 'reset') {
            const ok = await askOk('방에서 고친 배경 목록을 버리고 기본 목록으로 돌릴까?', '기본 목록으로', '그만');
            if (ok) await A().set(['rp', 'bgList'], null);
            return quickBg();
          }
          if (k === 'gadd') {
            const n = prompt('새 그룹 이름');
            if (!n || !n.trim()) return;
            if (groups.some(x => x.n === n.trim())) return A().toast('같은 이름의 그룹이 있다');
            groups.push({ n: n.trim(), i: [] });
            QB.g = n.trim();
            QB.q = '';
            return saveGs();
          }
          if (!G) return;
          if (k === 'gren') {
            const n = prompt('그룹 이름', G.n);
            if (!n || !n.trim() || n.trim() === G.n) return;
            if (groups.some(x => x.n === n.trim())) return A().toast('같은 이름의 그룹이 있다');
            G.n = n.trim();
            QB.g = G.n;
            return saveGs();
          }
          if (k === 'gdel') {
            if (!confirm(`「${G.n}」 그룹(${G.i.length}장)을 지울까?`)) return;
            groups.splice(gi, 1);
            QB.g = '';
            return saveGs();
          }
          if (k === 'gtop' && gi > 0) {
            const [mv] = groups.splice(gi, 1);
            groups.unshift(mv);
            return saveGs();
          }
          if (k === 'gup' && gi > 0) {
            [groups[gi - 1], groups[gi]] = [groups[gi], groups[gi - 1]];
            return saveGs();
          }
          if (k === 'gdn' && gi < groups.length - 1) {
            [groups[gi + 1], groups[gi]] = [groups[gi], groups[gi + 1]];
            return saveGs();
          }
        })
    );
    /* 10-30 망령 「배경 그룹을 끌어서 순서 조정」: GM 은 왼쪽 그룹 목록을 마우스로 끌어 옮긴다 (터치는 그룹 머리의 ⤒ ↑ ↓) */
    if (isGm) {
      const nav = md.querySelector('.qbnav');
      let drag = null;
      const clr = () => nav.querySelectorAll('.qbn').forEach(x => x.classList.remove('dropb', 'dropa', 'dragging'));
      const tgt = e => {
        const row = getComputedStyle(nav).flexDirection === 'row';
        let best = null;
        nav.querySelectorAll('.qbn[data-g]').forEach(x => {
          if (x.dataset.g === RC) return;
          const rc = x.getBoundingClientRect();
          const inn = row ? e.clientX >= rc.left && e.clientX <= rc.right : e.clientY >= rc.top && e.clientY <= rc.bottom;
          if (inn) best = { x, after: row ? e.clientX > rc.left + rc.width / 2 : e.clientY > rc.top + rc.height / 2 };
        });
        return best;
      };
      nav.querySelectorAll('.qbn[data-g]').forEach(b => {
        if (b.dataset.g === RC) return;
        b.classList.add('qbdrag');
        b.title = '끌어서 순서 바꾸기';
        b.addEventListener('pointerdown', e => {
          if (e.button !== 0 || e.pointerType === 'touch') return;
          drag = { b, g: b.dataset.g, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, t: null };
        });
      });
      nav.addEventListener('pointermove', e => {
        if (!drag) return;
        if (!drag.on) {
          if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
          drag.on = true;
          try {
            drag.b.setPointerCapture(drag.id);
          } catch (er) {}
        }
        e.preventDefault();
        clr();
        drag.b.classList.add('dragging');
        const t = tgt(e);
        drag.t = t && t.x !== drag.b ? t : null;
        if (drag.t) drag.t.x.classList.add(drag.t.after ? 'dropa' : 'dropb');
      });
      nav.addEventListener('pointerup', async () => {
        if (!drag) return;
        const d = drag;
        drag = null;
        clr();
        if (!d.on || !d.t) return;
        QB.dragAt = Date.now();
        const from = groups.findIndex(x => x.n === d.g);
        if (from < 0) return;
        const [mv] = groups.splice(from, 1);
        let to = groups.findIndex(x => x.n === d.t.x.dataset.g);
        if (to < 0) to = groups.length;
        if (d.t.after) to++;
        groups.splice(to, 0, mv);
        await saveGs();
        A().toast(`「${mv.n}」 그룹을 옮겼다`);
      });
      nav.addEventListener('pointercancel', () => {
        drag = null;
        clr();
      });
    }
  }
  function quickBgm() {
    const md = A().openModal(
      `<div class="mhead"><h2>BGM</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div id="bgmpanel">${bgmPanelHtml()}</div>`
    );
    md.classList.add('wide');
    const re = () => {
      const el = $('#bgmpanel');
      if (!el) return;
      el.innerHTML = bgmPanelHtml();
      bindBgmPanel(md, re);
    };
    bindBgmPanel(md, re);
  }
  /* ----- 대화 기록 ----- */
  /* 11-03: 화면에 받아 둔 로그(처음 200줄)만 보여 줘서 새로고침하면 이전 대화가 빠졌다 — 뒤에서부터 한 쪽(500줄)씩 더 읽고 「전부 불러오기」, 화자 · 글 검색(강조), 날짜로 건너뛰기 */
  let logOoc = false;
  const LG = { rows: [], room: '', oldest: 0, done: false, busy: false, q: '', who: '', day: '' };
  function lgChatRow(x) {
    return x.kind === 'chat' && x.data && !x.data.bat && !x.data.sms && !x.data.clear && (x.data.t || x.data.img);
  }
  /* 12-12 메시지 고치기: 고침 줄은 원래 줄에 덮어쓰고 버린다 (app logEditsIn) */
  function lgMerge(rows) {
    const have = new Set(LG.rows.map(r => r.id));
    for (const r of A().logEditsIn ? A().logEditsIn(rows, LG.rows) : rows || [])
      if (!have.has(r.id)) {
        LG.rows.push(r);
        have.add(r.id);
      }
    LG.rows.sort((a, b) => a.id - b.id);
    /* GM 이 서버에서 완전히 지웠으면(「GM 이 로그를 지웠다.」 줄) 그 앞은 버린다 */ const wipe = LG.rows.reduce(
      (a, r) => (r.kind === 'sys' && r.data && r.data.t === 'GM 이 로그를 지웠다.' && r.id > a ? r.id : a),
      0
    );
    if (wipe) {
      LG.rows = LG.rows.filter(r => r.id >= wipe);
      LG.done = true;
    }
    if (LG.rows.length) LG.oldest = LG.rows[0].id;
  }
  async function lgMore(all, onStep) {
    if (LG.busy || LG.done) return;
    LG.busy = true;
    const room = LG.room;
    try {
      for (let i = 0; i < (all ? 200 : 1); i++) {
        const rows = await DBS().getLogBefore(room, LG.oldest, 500);
        if (LG.room !== room) return;
        if (!rows.length) {
          LG.done = true;
          break;
        }
        lgMerge(rows);
        if (rows.length < 500) {
          LG.done = true;
          break;
        }
        if (onStep) onStep();
      }
    } catch (e) {
      A().toast('기록을 읽지 못했다: ' + e.message);
    } finally {
      LG.busy = false;
    }
  }
  function lgHl(t, q) {
    t = String(t || '');
    if (!q) return esc(t);
    const L = t.toLowerCase(),
      out = [];
    let i = 0;
    while (true) {
      const j = L.indexOf(q, i);
      if (j < 0) {
        out.push(esc(t.slice(i)));
        break;
      }
      out.push(esc(t.slice(i, j)), '<mark>', esc(t.slice(j, j + q.length)), '</mark>');
      i = j + q.length;
    }
    return out.join('');
  }
  function openLog() {
    const ST = A().ST;
    const isO = x => x.data.ch === 'ooc';
    if (LG.room !== ST.room) {
      LG.rows = [];
      LG.room = ST.room;
      LG.oldest = 0;
      LG.done = false;
      LG.busy = false;
      LG.q = '';
      LG.who = '';
      LG.day = '';
    }
    lgMerge(ST.log || []);
    const cut = +R().logClearAt || 0;
    const name = x => x.data.as || (charOf(speakerKey(x)) || {}).name || x.who;
    const tm = x => {
      const d = new Date(x.at);
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    };
    const day = x => {
      const d = new Date(x.at);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    };
    const dayL = k => {
      const d = new Date(k + 'T00:00:00');
      return `${d.getMonth() + 1}/${d.getDate()} (${['일', '월', '화', '수', '목', '금', '토'][d.getDay()]})`;
    };
    const md = A()
      .openModal(`<div class="mhead"><h2>대화 기록</h2><span class="small dim" id="lgcnt"></span><span class="sp"></span><label class="small" title="잡담 탭에서 한 말도 같이 보이고, 복사·파일에도 들어간다"><input type="checkbox" id="lgooc" ${logOoc ? 'checked' : ''}> 잡담 포함</label><button class="btn sm ghost" id="lgcopy" title="보이는 줄을 글로">글로 복사</button><button class="btn sm ghost" id="lgdl" title="보이는 줄을 txt 파일로">파일로</button><button class="btn ghost" data-x>닫기</button></div>
   <div class="row lgtools"><input type="search" id="lgq" placeholder="찾기 — 대사 · 지문" value="${esc(LG.q)}" style="flex:1;min-width:120px"><select id="lgwho" title="화자"></select><select id="lgday" title="날짜로 건너뛰기"><option value="">날짜…</option></select><button class="btn sm ghost" id="lgprev" title="더 오래된 기록을 500줄 더 읽는다">↑ 이전 500줄</button><button class="btn sm" id="lgall" title="이 방의 대화를 처음부터 전부 읽는다">전부 불러오기</button></div>
   <div class="rplog" id="lgbox"></div>`);
    md.classList.add('wide');
    md.classList.add('lgm');
    const box = $('#lgbox', md);
    let lastRows = [];
    const rowsNow = () => LG.rows.filter(x => x.id > cut && lgChatRow(x) && (logOoc || !isO(x)));
    const draw = keepTop => {
      const all = rowsNow();
      const q = LG.q.trim().toLowerCase();
      const who = LG.who;
      const rows = all.filter(
        x =>
          (!who || name(x) === who) &&
          (!q ||
            String(x.data.t || '')
              .toLowerCase()
              .includes(q) ||
            name(x).toLowerCase().includes(q))
      );
      lastRows = rows;
      const top = box.scrollTop,
        h0 = box.scrollHeight;
      let lastDay = '';
      box.innerHTML =
        rows
          .map(x => {
            const f = isO(x)
              ? { narr: false, text: String(x.data.t || '') }
              : window.OM_LINE
                ? window.OM_LINE(x.data)
                : { narr: false, text: String(x.data.t || '') };
            const dk = day(x);
            const head = dk !== lastDay ? `<div class="rlday" data-day="${dk}">${esc(dayL(dk))}</div>` : '';
            lastDay = dk;
            return `${head}<div class="rl ${f.narr ? 'narr' : ''}"><span class="rt">${tm(x)}</span><b class="rn">${lgHl(name(x), q)}${isO(x) ? ' <small class="dim">· 잡담</small>' : ''}</b><span class="rx">${x.data.img ? `<a href="${esc(x.data.img)}" target="_blank" rel="noopener">[그림]</a> ` : ''}${lgHl(f.text, q)}</span></div>`;
          })
          .join('') || `<div class="empty">${q || who ? '맞는 줄이 없다' : '아직 대화가 없다'}</div>`;
      if (!LG.done)
        box.insertAdjacentHTML(
          'afterbegin',
          `<div class="rlmore small dim">${LG.busy ? '읽는 중…' : '더 오래된 기록이 있을 수 있다 — 「↑ 이전 500줄」 또는 「전부 불러오기」'}</div>`
        );
      $('#lgcnt', md).textContent = `${rows.length}줄${rows.length !== all.length ? ' / ' + all.length : ''}${LG.done ? ' · 전부' : ''}`;
      /* 화자 · 날짜 목록 */
      {
        const ws = [...new Set(all.map(name))].sort((a, b) => a.localeCompare(b, 'ko'));
        const sel = $('#lgwho', md);
        sel.innerHTML = `<option value="">화자 전체</option>${ws.map(w => `<option value="${esc(w)}" ${w === who ? 'selected' : ''}>${esc(w)}</option>`).join('')}`;
        const ds = [...new Set(all.map(day))];
        const dsel = $('#lgday', md);
        dsel.innerHTML = `<option value="">날짜…</option>${ds.map(d => `<option value="${d}">${esc(dayL(d))}</option>`).join('')}`;
      }
      $('#lgprev', md).disabled = LG.done || LG.busy;
      $('#lgall', md).disabled = LG.done || LG.busy;
      $('#lgall', md).textContent = LG.busy ? '읽는 중…' : LG.done ? '전부 읽었다' : '전부 불러오기';
      if (keepTop === 'keep') box.scrollTop = top + (box.scrollHeight - h0);
      else if (keepTop === 'top') box.scrollTop = 0;
      else box.scrollTop = box.scrollHeight;
    };
    draw();
    $('#lgooc', md).onchange = e => {
      logOoc = e.target.checked;
      draw();
    };
    let qt = null;
    $('#lgq', md).oninput = e => {
      LG.q = e.target.value;
      clearTimeout(qt);
      qt = setTimeout(async () => {
        draw('top');
        if (LG.q.trim() && !LG.done) {
          await lgMore(true, () => draw('top'));
          draw('top');
        }
      }, 250);
    };
    $('#lgwho', md).onchange = e => {
      LG.who = e.target.value;
      draw('top');
    };
    $('#lgday', md).onchange = e => {
      const d = e.target.value;
      if (!d) return;
      const el = box.querySelector(`.rlday[data-day="${d}"]`);
      if (el) box.scrollTop = el.offsetTop - box.offsetTop - 4;
      e.target.value = '';
    };
    $('#lgprev', md).onclick = async () => {
      draw('keep');
      await lgMore(false);
      draw('keep');
    };
    $('#lgall', md).onclick = async () => {
      draw('keep');
      await lgMore(true, () => draw('keep'));
      draw('keep');
      A().toast(LG.done ? '전부 읽었다' : '읽기를 멈췄다');
    };
    box.addEventListener('scroll', () => {
      if (box.scrollTop < 40 && !LG.busy && !LG.done && !LG.q.trim()) {
        lgMore(false).then(() => {
          draw('keep');
        });
      }
    });
    const text = () => lastRows.map(x => `[${day(x)} ${tm(x)}] ${isO(x) ? '[잡담] ' : ''}${name(x)}: ${x.data.t || x.data.img || ''}`).join('\n');
    $('#lgcopy', md).onclick = () => {
      const t = text();
      navigator.clipboard.writeText(t).then(
        () => A().toast('복사했다'),
        () => prompt('복사해서 쓰기', t)
      );
    };
    $('#lgdl', md).onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text()], { type: 'text/plain' }));
      a.download = `대화기록_${ST.room}_${new Date().toISOString().slice(0, 10)}.txt`;
      a.click();
    };
    /* 처음 열 때 200줄도 안 되면 자동으로 한 쪽 더 */
    if (!LG.done && rowsNow().length < 60) lgMore(false).then(() => draw());
  }

  /* ----- 지도 ----- */
  function mapOverlay() {
    const M = mapS();
    const isGm = gm();
    if (!M.img)
      return `<div class="mapov"><div class="mapempty"><b>지도가 없다</b><div class="small dim">${isGm ? '「지도 관리」에서 그림을 올리고 핀을 꽂아 줘' : 'GM 이 아직 지도를 올리지 않았다'}</div>${isGm ? '<button class="btn sm pri" data-mapmgr data-t="img">지도 관리</button>' : ''}</div></div>`;
    const W = M.img.w || 1000,
      H = M.img.h || 700;
    const px = (x, y) => `left:${(x / W) * 100}%;top:${(y / H) * 100}%`;
    const hid = n => M.vis[n] == 1;
    const locHtml = M.locs
      .map(l => {
        const h = hid(l.n);
        if (h && !isGm) return `<div class="cover" style="${px(l.x, l.y)}" title="?"><span>?</span></div>`;
        const dgn = l.dg && window.OM_DG_UI ? window.OM_DG_UI.nameOf(l.dg) : '';
        const dgNow = dgn && window.OM_DG_UI.on() && (window.OM_DG_UI.cur() || {}).id === l.dg;
        return `<div class="loc ${h ? 'hid' : ''} ${M.party.n === l.n && (M.party.vis || isGm) ? 'party' : ''} ${dgn ? 'dgl' : ''} ${dgNow ? 'dgon' : ''}" data-loc="${l.n}" style="${px(l.x, l.y)}" title="${esc(l.name)}${dgn ? ' — 던전: ' + esc(dgn) : ''}"><span class="ln">${l.n}</span><span class="lt">${esc(l.name)}${h ? ' (가림)' : ''}</span>${dgn ? `<span class="ldg" title="던전: ${esc(dgn)}">⚔</span>` : ''}</div>`;
      })
      .join('');
    const pin = (() => {
      const l = M.locs.find(x => x.n === M.party.n);
      if (!l || (!M.party.vis && !isGm)) return '';
      return `<div class="ppin ${M.party.vis ? '' : 'hid'}" style="${px(l.x, l.y)}" title="파티"><span>PC</span></div>`;
    })();
    const routes = `<svg class="routes" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${M.routes
      .filter(rt => rt.vis || isGm)
      .map(rt => {
        const pts = rt.seq.map(n => M.locs.find(x => x.n === n)).filter(Boolean);
        if (pts.length < 2) return '';
        const d = pts.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' ');
        const c = RCOL[rt.color] || rt.color || '#d63f4f';
        return `<path d="${d}" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="${rt.vis ? 0.85 : 0.35}" stroke-dasharray="${rt.vis ? '' : '18 14'}"/>${pts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="11" fill="${c}" stroke="#fff" stroke-width="3"/>`).join('')}<text x="${(pts[0].x + pts[1].x) / 2 + 14}" y="${(pts[0].y + pts[1].y) / 2 - 10}" font-size="28" fill="${c}" stroke="#000" stroke-width="4" paint-order="stroke" font-weight="bold">${esc(rt.name || rt.seq.join('→'))}</text>`;
      })
      .join('')}</svg>`;
    const npcs = M.npcs
      .map((n, i) => [n, i])
      .filter(([n]) => n.vis || isGm)
      .map(([n, i], _, all) => {
        /* 11-03 14:24 망령 「지도 인물을 드래그로 자유롭게」: 핀 가까이 놓으면 핀에 붙고, 아무 데나 놓으면 그 자리(fx · fy, 지도 좌표). n 은 가장 가까운 핀으로 남겨 노트 지도 연동은 그대로 */ const free =
          n.fx != null && n.fy != null;
        const l = free ? { x: +n.fx - 30, y: +n.fy + 10 } : M.locs.find(x => x.n === n.n);
        if (!l) return '';
        const sz = { s: 34, m: 48, l: 64 }[n.size || 's'];
        const grp = free ? [[n]] : all.filter(([x]) => x.n === n.n && !(x.fx != null && x.fy != null));
        const cnt = grp.length;
        const idx = grp.findIndex(([x]) => x === n);
        const can = isGm || myNpc(n);
        /* 11-03 14:13 망령 「여전히 이상하다」: 한 핀에 둘 이상이면 핀 오른쪽에 세로 목록 — 한 줄에 얼굴 · 이름 · 상태 말풍선(꼬리 없음). 혼자면 예전 모양 */
        const many = cnt > 1;
        const off = many ? `margin-top:${Math.round((idx - (cnt - 1) / 2) * (sz + 6))}px;` : '';
        return `<div class="mnpc ${many ? 'grp' : ''} ${MPEEK.has(npKey(n, i)) ? 'peek' : ''} ${n.vis ? '' : 'hid'} ${can ? 'can' : ''} ${n.img ? '' : 'noimg'}" data-np="${esc(npKey(n, i))}" style="${px(l.x + 30, l.y - 10)};${off}${free ? 'transform:translate(-50%,-50%);' : ''}width:${sz}px;height:${sz}px;z-index:${3 + idx};${n.img ? `background-image:url('${cssu(n.img)}')` : ''}" title="${esc(n.name)}${n.vis ? '' : ' (숨김)'}${isGm ? ' — 누르면 메뉴 · 끌어서 아무 데나(핀 가까이면 핀에 붙음)' : can ? ' — 눌러서 상태 말풍선' : ''}">${n.img ? '' : `<u>${esc([...(n.name || '?')][0] || '?')}</u>`}${many ? `<span class="mnr"><i>${esc(n.name)}</i>${stBub(effSt(n))}</span>` : `${stBub(effSt(n))}<i>${esc(n.name)}</i>`}</div>`;
      })
      .join('');
    const shown = M.locs.filter(l => !hid(l.n)).length;
    return `<div class="mapov"><div class="mapwrap ${isGm && MM.pin ? 'pinmode' : ''} ${MPALL ? 'peekall' : ''}" data-mapw><img src="${esc(M.img.src)}" alt="" draggable="false">${routes}${locHtml}${npcs}${pin}</div>
   <div class="maplist">${isGm ? `<button class="btn xs ${MM.pin ? 'pri' : ''}" data-pinmode title="켜면 지도를 눌러 그 자리에 핀을 꽂는다">${MM.pin ? '핀 찍기 중 — 지도를 눌러' : '📍 핀 찍기'}</button>` : ''}<button class="btn xs ${MPALL ? 'pri' : ''} mpeekb" data-mappeek title="폰: 지도 인물의 이름 · 상태 말풍선을 모두 보이기 / 숨기기 (얼굴을 누르면 하나씩)">${MPALL ? '이름 숨기기' : '이름 보기'}</button>${isGm && ((R().map || {}).ntRel || []).length ? ((R().map || {}).ntRel || []).map(x => `<button class="btn xs mapgo" data-ntmap="${esc(x.id)}" title="세션 노트의 ${x.up ? '큰' : '안쪽'} 지도로 바꾼다 (지도 연동 그대로)">${x.up ? '↖' : '↘'} ${esc(x.name)}</button>`).join('') : ''}<span class="chip">${shown}/${M.locs.length} 공개</span>${M.party.n ? `<span class="chip on">파티: ${M.party.n}. ${esc((M.locs.find(x => x.n === M.party.n) || {}).name || '')}${M.party.vis ? '' : ' (핀 숨김)'}</span>` : ''}${M.routes
     .filter(r => r.vis)
     .map(r => `<span class="chip" style="border-color:${RCOL[r.color] || '#888'}">${esc(r.name || r.seq.join('→'))}</span>`)
     .join(
       ''
     )}${!isGm && A().ST.role === 'seat' && trName(A().ST.seat) ? `<span class="sp"></span><button class="btn sm" data-myplace title="내 캐릭터 얼굴을 지도 장소에 놓거나 옮기거나 뺀다 (지도에서 내 얼굴을 끌어 다른 핀에 놓아도 된다)">📍 내 캐릭터 ${myOnMap() ? '옮기기' : '놓기'}</button>` : ''}${isGm ? '<span class="sp"></span><button class="btn sm" data-mppl title="관계도 · 트레이너 · 세션 노트 인물을 핀에 놓는다">👤 인물 놓기</button><button class="btn sm pri" data-mapmgr>지도 관리</button><span class="dim small">핀 · 얼굴 클릭 = 메뉴 · 끌면 이동</span>' : ''}</div></div>`;
  }
  function bindMap(el) {
    const isGm = gm();
    const wrap = el.querySelector('[data-mapw]');
    const M = mapS();
    const W = (M.img || {}).w || 1000,
      H = (M.img || {}).h || 700;
    el.querySelectorAll('[data-ntmap]').forEach(
      b =>
        (b.onclick = async () => {
          if (!window.OM_NOTES) return;
          b.disabled = true;
          try {
            await OM_NOTES.importMap({ mapId: b.dataset.ntmap, live: (R().map || {}).live == 1, quiet: true });
          } finally {
            b.disabled = false;
          }
        })
    );
    {
      const pb = el.querySelector('[data-mappeek]');
      if (pb)
        pb.onclick = () => {
          MPALL = !MPALL;
          MPEEK.clear();
          A().renderScene();
        };
      if (wrap)
        wrap.addEventListener('click', e => {
          if (e.target.closest('.mnpc') || !MPEEK.size) return;
          MPEEK.clear();
          wrap.querySelectorAll('.mnpc.peek').forEach(x => x.classList.remove('peek'));
        });
    }
    const toXY = e => {
      const r = wrap.getBoundingClientRect();
      return {
        x: Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * W),
        y: Math.round(Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * H)
      };
    };
    el.querySelectorAll('[data-loc]').forEach(b => {
      const n = +b.dataset.loc;
      if (!isGm && sceneOwn()) {
        b.onclick = () => ownLocMenu(n);
        return;
      } /* 11-13 씬 주인 PL: 파티 이동 · 장소 배경 */
      if (!isGm) {
        b.onclick = () => {
          const l = mapS().locs.find(x => x.n === n);
          if (!l) return;
          const DGU = window.OM_DG_UI;
          const dgn = l.dg && DGU ? DGU.nameOf(l.dg) : '';
          if (dgn && DGU.on() && (DGU.cur() || {}).id === l.dg) {
            mapOpen = false;
            return A().renderScene();
          } /* 탐색 중인 던전이면 지도를 닫고 무대(방 화면)로 */
          A().toast(dgn ? `${l.n}. ${l.name} — 던전 「${dgn}」 · GM 이 진입하면 열린다` : `${l.n}. ${l.name}`);
        };
        return;
      }
      /* GM: 누르면 메뉴, 끌면 이동 (맵툴 토큰 끌기) */
      let st = null,
        moved = false;
      b.onpointerdown = e => {
        if (e.button !== 0) return;
        st = { x: e.clientX, y: e.clientY };
        moved = false;
        b.setPointerCapture(e.pointerId);
        e.preventDefault();
      };
      b.onpointermove = e => {
        if (!st) return;
        if (!moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) < 5) return;
        moved = true;
        const p = toXY(e);
        b.style.marginLeft = '0';
        b.style.marginTop = '0';
        b.style.left = (p.x / W) * 100 + '%';
        b.style.top = (p.y / H) * 100 + '%';
        b.classList.add('drag');
      };
      b.onpointerup = async e => {
        if (!st) return;
        const was = moved;
        st = null;
        b.classList.remove('drag');
        if (!was) {
          locMenu(n);
          return;
        }
        const p = toXY(e);
        const cur = mapS();
        await saveMap({ locs: cur.locs.map(x => (x.n === n ? Object.assign({}, x, { x: p.x, y: p.y }) : x)) });
      };
      b.onpointercancel = () => {
        st = null;
        b.classList.remove('drag');
        A().renderScene();
      };
    });
    if (wrap && isGm && MM.pin) {
      wrap.onclick = async e => {
        if (e.target.closest('[data-loc],.mnpc,.ppin')) return;
        const p = toXY(e);
        const nm = prompt('새 장소 이름');
        if (nm == null || !nm.trim()) return;
        const cur = mapS();
        const n = Math.max(0, ...cur.locs.map(x => x.n)) + 1;
        await saveMap({ locs: [...cur.locs, { n, name: nm.trim(), x: p.x, y: p.y }] });
        if (cur.ann) A().sysLog(`지도: ${n}. ${nm.trim()} 추가`);
      };
    }
    const pm = el.querySelector('[data-pinmode]');
    if (pm)
      pm.onclick = () => {
        MM.pin = !MM.pin;
        A().renderScene();
      };
    el.querySelectorAll('[data-mapmgr]').forEach(mg => (mg.onclick = () => openMapMgr(mg.dataset.t || 'loc')));
    {
      const pp = el.querySelector('[data-mppl]');
      if (pp) pp.onclick = () => peoplePick(0);
    }
    {
      const mp = el.querySelector('[data-myplace]');
      if (mp) mp.onclick = () => myPlacePick();
    }
    /* 인물 얼굴: GM 은 누르면 메뉴, 끌어서 다른 핀 근처에 놓으면 그 장소로. 플레이어는 자기 캐릭터 얼굴을 눌러 상태 말풍선 */
    el.querySelectorAll('[data-np]').forEach(f => {
      const key = f.dataset.np;
      const own = !isGm && myNpc(npFind(key));
      if (!isGm && !own) {
        f.onclick = e => {
          e.stopPropagation();
          if (mapMob() && !MPALL) {
            if (MPEEK.has(key)) MPEEK.delete(key);
            else MPEEK.add(key);
            f.classList.toggle('peek', MPEEK.has(key));
            return;
          }
          const n = npFind(key);
          if (!n) return;
          const st = effSt(n);
          A().toast(n.name + (st ? ' — ' + (st.e ? emoOf(st.e) + ' ' : '') + (st.m || '') : ''));
        };
        return;
      }
      let s0 = null,
        mv = false,
        tg = null;
      const near = p => {
        const r = wrap.getBoundingClientRect();
        const lim = (W * 30) / Math.max(1, r.width);
        /* 11-03 자유 배치가 생겨 핀에 붙는 거리 56→30px */ let best = null,
          bd = 1e9;
        for (const l of mapS().locs) {
          const d = Math.hypot(l.x - p.x, l.y - p.y);
          if (d < bd) {
            bd = d;
            best = l;
          }
        }
        return best && bd <= lim ? best : null;
      };
      const hl = l => {
        el.querySelectorAll('.loc.droptgt').forEach(x => x.classList.remove('droptgt'));
        if (l) {
          const d = el.querySelector(`[data-loc="${l.n}"]`);
          if (d) d.classList.add('droptgt');
        }
      };
      f.onpointerdown = e => {
        if (e.button !== 0) return;
        s0 = { x: e.clientX, y: e.clientY };
        mv = false;
        tg = null;
        try {
          f.setPointerCapture(e.pointerId);
        } catch (er) {}
        e.preventDefault();
        e.stopPropagation();
      };
      f.onpointermove = e => {
        if (!s0) return;
        if (!mv && Math.hypot(e.clientX - s0.x, e.clientY - s0.y) < 5) return;
        mv = true;
        const p = toXY(e);
        f.style.marginLeft = '0';
        f.style.marginTop = '0';
        f.style.transform = 'translate(-50%,-50%)';
        f.style.left = (p.x / W) * 100 + '%';
        f.style.top = (p.y / H) * 100 + '%';
        f.classList.add('drag');
        tg = near(p);
        hl(tg);
      };
      f.onpointerup = async e => {
        if (!s0) return;
        const was = mv;
        s0 = null;
        f.classList.remove('drag');
        hl(null);
        e.stopPropagation();
        if (!was) {
          if (mapMob() && !MPALL && !MPEEK.has(key)) {
            MPEEK.add(key);
            f.classList.add('peek');
            return;
          }
          return npcMenu(key);
        }
        const n = npFind(key);
        if (!n) return A().renderScene();
        const p = toXY(e);
        if (!tg) {
          /* 핀에서 먼 곳 — 그 자리에 자유롭게. n 은 가장 가까운 핀 */ const L = mapS().locs.filter(l => !own || mapS().vis[l.n] != 1);
          let nb = null,
            bd = 1e9;
          for (const l of L) {
            const d = Math.hypot(l.x - p.x, l.y - p.y);
            if (d < bd) {
              bd = d;
              nb = l;
            }
          }
          const nn = nb ? nb.n : n.n || 0;
          if (own) return myMapPos(nn, Math.round(p.x), Math.round(p.y));
          await npcPatch(key, { n: nn, fx: Math.round(p.x), fy: Math.round(p.y) });
          return;
        }
        if (tg.n === n.n && n.fx == null) return A().renderScene();
        if (own) {
          if (mapS().vis[tg.n] == 1) {
            A().toast('가린 장소에는 놓을 수 없다');
            return A().renderScene();
          }
          return myMapPos(tg.n);
        }
        await npcPatch(key, { n: tg.n, fx: null, fy: null });
        A().toast(`${n.name} → ${tg.n}. ${tg.name}`);
      };
      f.onpointercancel = () => {
        s0 = null;
        hl(null);
        A().renderScene();
      };
      f.onclick = e => e.stopPropagation();
    });
  }
  /* 인물 하나 고치기 (patch=null 이면 빼기). 예전 인물에 id 가 없으면 이참에 붙인다 */
  async function npcPatch(key, patch) {
    const src = mapS().npcs;
    const i = src.findIndex((x, j) => npKey(x, j) === key);
    if (i < 0) return;
    const L = src.map((x, j) => (x.id ? x : Object.assign({}, x, { id: 'p' + j + Date.now().toString(36) })));
    if (patch === null) L.splice(i, 1);
    else L[i] = Object.assign({}, L[i], patch, patch && 'n' in patch ? { at: Date.now() } : {});
    await saveMap({ npcs: L });
  }
  const NPM = { e: '' };
  function npcMenu(key) {
    const M = mapS();
    const n = npFind(key);
    if (!n) return;
    const isGm = gm();
    const st = effSt(n) || {};
    NPM.e = st.e || '';
    const nt = String(n.id || '').startsWith('nt:');
    const ln = (M.locs.find(l => l.n === n.n) || {}).name || '';
    const md = A()
      .openModal(`<div class="mhead"><i class="tpic" style="${n.img ? `background-image:url('${cssu(n.img)}')` : ''}"></i><h2>${esc(n.name)}</h2>${nt ? '<span class="chip" title="세션 노트 인물 — 옮기거나 상태를 바꾸면 노트 지도에도 간다 (지도 연동이 켜져 있을 때)">📓 노트 인물</span>' : ''}<span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <div class="sec">상태 말풍선 <span class="note">지도 얼굴 위에 뜬다${nt ? ' · 노트 지도와 같이' : ''}</span></div>
   <div class="npemo">${MEMO.map(([k, e, t]) => `<button class="btn xs ${NPM.e === k ? 'pri' : 'ghost'}" data-npe="${k}" title="${t}">${e}</button>`).join('')}</div>
   <div class="row"><input type="text" id="npstm" maxlength="40" placeholder="한 줄 상태 (예: 도서관에서 리포트 마감 중)" value="${esc(st.m || '')}" style="flex:1"><button class="btn sm pri" data-npa="st">올리기</button><button class="btn sm ghost" data-npa="stx">내리기</button></div>
   ${
     !isGm && myNpc(n)
       ? `<div class="sec" style="margin-top:12px">자리 <span class="note">지금 ${n.n}. ${esc(ln)} · 지도에서 얼굴을 끌어 다른 핀에 놓아도 된다</span></div>
   <div class="lgrid">${M.locs
     .filter(l => M.vis[l.n] != 1)
     .map(l => `<button class="lb ${l.n === n.n ? 'cur' : ''}" data-npa="mv" data-n="${l.n}"><span class="no">${l.n}</span>${esc(l.name)}</button>`)
     .join('')}</div>
   <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn sm ghost danger" data-npa="del">지도에서 빼기</button></div>`
       : ''
   }
   ${
     isGm
       ? `<div class="sec" style="margin-top:12px">자리 <span class="note">지금 ${n.n}. ${esc(ln)} · 지도에서 얼굴을 끌어 다른 핀에 놓아도 된다</span></div>
   <div class="lgrid">${M.locs.map(l => `<button class="lb ${l.n === n.n ? 'cur' : ''} ${M.vis[l.n] == 1 ? 'hid' : ''}" data-npa="mv" data-n="${l.n}"><span class="no">${l.n}</span>${esc(l.name)}</button>`).join('')}</div>
   <div class="row" style="margin-top:10px"><select id="npsz"><option value="s" ${(n.size || 's') === 's' ? 'selected' : ''}>작게</option><option value="m" ${n.size === 'm' ? 'selected' : ''}>보통</option><option value="l" ${n.size === 'l' ? 'selected' : ''}>크게</option></select><button class="btn sm ${n.vis ? '' : 'pri'}" data-npa="vis">${n.vis ? '🙈 숨기기' : '👁 공개'}</button><span class="sp"></span><button class="btn sm ghost danger" data-npa="del">지도에서 빼기</button></div>`
       : ''
   }`);
    md.querySelectorAll('[data-npe]').forEach(
      b =>
        (b.onclick = () => {
          NPM.e = NPM.e === b.dataset.npe ? '' : b.dataset.npe;
          md.querySelectorAll('[data-npe]').forEach(x => {
            x.classList.toggle('pri', x.dataset.npe === NPM.e);
            x.classList.toggle('ghost', x.dataset.npe !== NPM.e);
          });
        })
    );
    const inp = $('#npstm', md);
    inp.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        md.querySelector('[data-npa="st"]').click();
      }
    };
    const putSt = async (e, m) => {
      const v = { e, m, at: Date.now() };
      if (isGm) await npcPatch(key, { st: v });
      else await A().set(['pub', A().ST.seat, 'mapSt'], v);
    };
    const sz = $('#npsz', md);
    if (sz) sz.onchange = () => npcPatch(key, { size: sz.value });
    md.querySelectorAll('[data-npa]').forEach(
      b =>
        (b.onclick = async () => {
          const k = b.dataset.npa;
          if (k === 'st') {
            const m = inp.value.trim().slice(0, 40);
            A().closeModal();
            await putSt(m || NPM.e ? NPM.e : '', m);
            return A().toast(m || NPM.e ? '말풍선을 올렸다' : '말풍선을 내렸다');
          }
          if (k === 'stx') {
            A().closeModal();
            await putSt('', '');
            return A().toast('말풍선을 내렸다');
          }
          if (!isGm) {
            if (!myNpc(n)) return;
            if (k === 'mv') {
              A().closeModal();
              return myMapPos(+b.dataset.n);
            }
            if (k === 'del') {
              if (!confirm(`「${n.name}」을(를) 지도에서 뺄까?`)) return;
              A().closeModal();
              return myMapPos(0);
            }
            return;
          }
          if (k === 'mv') {
            const to = +b.dataset.n;
            A().closeModal();
            await npcPatch(key, { n: to, fx: null, fy: null });
            return A().toast(`${n.name} → ${to}. ${(M.locs.find(l => l.n === to) || {}).name || ''}`);
          }
          if (k === 'vis') {
            A().closeModal();
            return npcPatch(key, { vis: n.vis ? 0 : 1 });
          }
          if (k === 'del') {
            if (!confirm(`「${n.name}」을(를) 지도에서 뺄까?${nt ? '\n(지도 연동이 켜져 있으면 노트 지도에서도 이 장소에서 빠진다)' : ''}`)) return;
            A().closeModal();
            return npcPatch(key, null);
          }
        })
    );
  }
  /* 인물 고르기: 세션 노트 인물(이어진 캠페인) · 관계도 · 트레이너 · 포켓몬 → 고른 장소 핀에 놓는다 (이미 놓인 인물은 옮긴다) */
  const MPK = { q: '', n: 0, sz: 's', vis: 1 };
  async function peoplePick(n0) {
    const M0 = mapS();
    if (!M0.locs.length) return A().toast('먼저 장소 핀을 찍어 줘');
    const ST = A().ST;
    MPK.n = n0 || MPK.n || M0.party.n || M0.locs[0].n;
    if (!M0.locs.some(l => l.n === MPK.n)) MPK.n = M0.locs[0].n;
    let nt = [];
    try {
      if (window.OM_NOTES && OM_NOTES.people) nt = await OM_NOTES.people();
    } catch (e) {}
    const local = [
      ...Object.values((ST.state.graph || {}).nodes || {}).map(n => ({ name: n.name, img: A().portraitOf(n.name, n.img), tag: '관계도' })),
      ...Object.values((ST.state.roster || {}).trainers || {}).map(t => ({ name: t.name, img: t.image || '', tag: '트레이너' })),
      ...Object.values((ST.state.roster || {}).mons || {}).map(m => ({ name: m.name, img: m.image || '', tag: '포켓몬' }))
    ].filter(p => p.name);
    const all = [
      ...nt.map(p => ({
        id: p.id,
        name: p.name,
        img: p.img || A().portraitOf(p.name, ''),
        tag: '📓 노트 ' + ({ pc: 'PC', npc: 'NPC', ents: '인물' }[p.kind] || ''),
        nvis: p.vis
      })),
      ...local.filter(p => !nt.some(q => q.name === p.name))
    ].filter((p, i, a) => a.findIndex(q => (q.id || q.name) === (p.id || p.name)) === i);
    const md = A().openModal(`<div class="mhead"><h2>👤 인물 놓기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <div class="row"><select id="ppk_loc" style="flex:1">${M0.locs.map(l => `<option value="${l.n}" ${l.n === MPK.n ? 'selected' : ''}>${l.n}. ${esc(l.name)}${M0.vis[l.n] == 1 ? ' (가림)' : ''}</option>`).join('')}</select><select id="ppk_sz"><option value="s">작게</option><option value="m">보통</option><option value="l">크게</option></select><label class="small"><input type="checkbox" id="ppk_vis" ${MPK.vis ? 'checked' : ''}> 바로 공개</label></div>
   <div class="row"><input type="text" id="ppk_q" placeholder="이름 찾기" value="${esc(MPK.q)}" style="flex:1"><button class="btn sm ghost" id="ppk_new" title="목록에 없는 인물을 이름으로">＋ 이름 직접</button></div>
   <div class="small dim">${nt.length ? `세션 노트 인물 ${nt.length}명 — 지도 연동이 켜져 있으면 노트 지도에도 같은 장소로 간다` : '세션 노트 인물은 노트와 이어진 방(📓)에서 보인다'} · 누르면 고른 장소에 놓이고, 이미 있는 인물은 그리로 옮긴다</div>
   <div class="pplist" id="ppk_list"></div>`);
    $('#ppk_sz', md).value = MPK.sz;
    const draw = () => {
      const M = mapS();
      const q = MPK.q.trim().toLowerCase();
      const at = p => M.npcs.find(x => (p.id ? x.id === p.id : !String(x.id || '').startsWith('nt:') && x.name === p.name));
      $('#ppk_list', md).innerHTML =
        all
          .filter(p => !q || p.name.toLowerCase().includes(q))
          .map((p, i) => {
            const h = at(p);
            const l = h && M.locs.find(x => x.n === h.n);
            return `<button type="button" class="ppc ${h ? 'on' : ''}" data-ppi="${all.indexOf(p)}"><i style="${p.img ? `background-image:url('${cssu(p.img)}')` : ''}">${p.img ? '' : esc([...p.name][0] || '?')}</i><span><b>${esc(p.name)}</b><small>${esc(p.tag || '')}${h ? ` · 📍 ${l ? l.n + '. ' + esc(l.name) : '?'}` : ''}</small></span></button>`;
          })
          .join('') || '<div class="empty small">맞는 인물이 없다</div>';
      md.querySelectorAll('[data-ppi]').forEach(b => (b.onclick = () => place(all[+b.dataset.ppi])));
    };
    const place = async p => {
      const M = mapS();
      const n = +$('#ppk_loc', md).value;
      MPK.n = n;
      MPK.sz = $('#ppk_sz', md).value;
      MPK.vis = $('#ppk_vis', md).checked ? 1 : 0;
      const ln = (M.locs.find(l => l.n === n) || {}).name || '';
      const i = M.npcs.findIndex(x => (p.id ? x.id === p.id : !String(x.id || '').startsWith('nt:') && x.name === p.name));
      if (i >= 0) {
        if (M.npcs[i].n === n) return A().toast(`${p.name} — 이미 ${n}. ${ln}`);
        await npcPatch(npKey(M.npcs[i], i), { n });
      } else
        await saveMap({
          npcs: [
            ...M.npcs,
            { id: p.id || 'p' + Date.now().toString(36), name: p.name, img: p.img || '', n, size: MPK.sz, vis: MPK.vis, at: Date.now() }
          ]
        });
      A().toast(`${p.name} → ${n}. ${ln}`);
      draw();
    };
    $('#ppk_q', md).oninput = e => {
      MPK.q = e.target.value;
      draw();
    };
    $('#ppk_new', md).onclick = () => {
      const nm = prompt('인물 이름');
      if (!nm || !nm.trim()) return;
      place({ name: nm.trim(), img: A().portraitOf(nm.trim(), '') });
    };
    draw();
  }
  async function saveMap(patch) {
    const m = Object.assign({}, R().map || {}, patch);
    await A().set(['rp', 'map'], m);
  }
  async function toggleLoc(n) {
    const M = mapS();
    const vis = Object.assign({}, M.vis);
    const wasHidden = vis[n] == 1;
    if (wasHidden) delete vis[n];
    else vis[n] = 1;
    await saveMap({ vis });
    const l = M.locs.find(x => x.n === n);
    if (M.ann && l) A().sysLog(`지도: ${l.name} ${wasHidden ? '공개' : '가림'}`);
  }
  async function partyMove(n) {
    const M = mapS();
    const vis = Object.assign({}, M.vis);
    let rev = false;
    if (M.reveal && vis[n] == 1) {
      delete vis[n];
      rev = true;
    }
    await saveMap({ party: { n, vis: M.party.vis == null ? 1 : M.party.vis }, vis });
    const l = M.locs.find(x => x.n === n);
    if (l && (R().map || {}).autoBg !== 0) await useLocBg(l, true);
    if (M.ann && l) A().sysLog(`파티가 ${l.n}. ${l.name}(으)로 이동했습니다.${rev ? ' (장소 공개)' : ''}`);
  }
  /* 10-30 망령 「웹툴도 장소마다 배경 이미지」: loc.bg={src,name}. 장소 메뉴 · 지도 관리 · GM 콘솔에서 고르고 쓴다.
    파티를 옮기면(map.autoBg, 기본 켬) 그 장소 배경으로 바뀐다. 세션 노트 장소의 「웹툴 배경」(spot.bg)은 「지도 가져오기」 때 따라온다 */
  const locBg = l => (l && l.bg && l.bg.src ? l.bg : null);
  async function useLocBg(l, quiet) {
    const b = locBg(l);
    if (!b) return false;
    const cur = R().bg;
    if (cur && cur.src === b.src) return false;
    await A().set(['rp', 'bg'], { src: b.src, name: b.name || l.name, at: Date.now() });
    if (!quiet) A().toast(`배경: ${b.name || l.name}`);
    return true;
  }
  /* 10-30 망령 「(노트의) 지도 배경 한번에 넣기를 웹툴 지도 기능에도」: 파일 이름 앞 번호(01_정문…) = 장소 번호, 아니면 이름으로 맞춘다 */
  const lbKey = x =>
    String(x || '')
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/^\d+[_\s.-]*/, '')
      .replace(/^미사그[_\s]*/, '')
      .replace(/[\s_·・()（）\-]/g, '')
      .toLowerCase();
  async function bulkLocBg(files) {
    const cur = mapS();
    const locs = cur.locs.map(l => Object.assign({}, l));
    let ok = 0;
    const miss = [];
    const match = f => {
      const mm = /^(\d+)[_\s.-]/.exec(f.name || '');
      if (mm) {
        const l = locs.find(x => x.n === +mm[1]);
        if (l) return l;
      }
      const k = lbKey(f.name);
      if (!k) return null;
      return (
        locs.find(x => lbKey(x.name) === k) ||
        locs.find(x => {
          const n = lbKey(x.name);
          return n && (n.includes(k) || k.includes(n));
        }) ||
        null
      );
    };
    A().toast(`배경 ${files.length}장 올리는 중…`);
    for (const f of files) {
      const l = match(f);
      if (!l) {
        miss.push(f.name);
        continue;
      }
      try {
        l.bg = { src: await upImg(f, 'locbg'), name: l.name };
        ok++;
      } catch (e) {
        miss.push(f.name);
      }
    }
    if (ok) await saveMap({ locs });
    A().toast(
      `장소 배경 ${ok}곳 넣었다${miss.length ? ` · 못 맞춘 것 ${miss.length}장: ${miss.slice(0, 3).join(', ')}${miss.length > 3 ? ' …' : ''}` : ''}`
    );
    openMapMgr('loc');
  }
  async function setLocBg(n, bg) {
    const cur = mapS();
    await saveMap({ locs: cur.locs.map(x => (x.n === n ? Object.assign({}, x, { bg: bg || null }) : x)) });
  }
  function pickLocBg(n, back) {
    const M = mapS();
    const l = M.locs.find(x => x.n === n);
    if (!l) return;
    const cur = locBg(l);
    const G = bgGroups()
      .map(g => ({ n: g.n, i: (g.i || []).filter(i => i.src) }))
      .filter(g => g.i.length);
    const hit = g => g.i.some(i => cur && i.src === cur.src) || g.i.some(i => l.name && (l.name.includes(i.l) || i.l.includes(l.name)));
    G.sort((a, b) => hit(b) - hit(a));
    const md = A()
      .openModal(`<div class="mhead"><h2>🖼 ${n}. ${esc(l.name)} — 장소 배경</h2><span class="sp"></span>${cur ? '<button class="btn sm ghost danger" data-lb="clr">배경 빼기</button>' : ''}<button class="btn ghost" data-x>닫기</button></div>
   <p class="small dim" style="margin-top:0">고른 그림이 이 장소의 배경이 된다. 장소 메뉴의 「이 배경으로」를 누르거나, 파티를 이 장소로 옮기면 무대 배경이 바뀐다 (지도 관리 「파티」 탭에서 끌 수 있다).</p>
   ${cur ? `<div class="locbg cur"><i class="lbthumb" style="background-image:url('${cssu(cur.src)}')"></i><span class="small">지금: <b>${esc(cur.name || '')}</b></span></div>` : ''}
   <div class="row" style="gap:6px;margin:8px 0"><input type="text" id="lb_url" placeholder="그림 주소 (https://…)" style="flex:1"><button class="btn sm" data-lb="url">주소로</button><label class="btn sm" style="cursor:pointer">⬆ 올리기<input type="file" accept="image/*" id="lb_file" style="display:none"></label></div>
   <div class="lbxgrid">${G.map(g => `<div class="lbg"><div class="sec">${esc(g.n)}</div><div class="lbitems">${g.i.map(i => `<button type="button" class="lbi ${cur && cur.src === i.src ? 'on' : ''}" data-lbk="${esc(i.k)}" title="${esc(i.l)}"><i style="background-image:url('${cssu(i.src)}')"></i><span>${esc(i.l)}</span></button>`).join('')}</div></div>`).join('')}</div>`);
    md.classList.add('wide');
    const done = async bg => {
      await setLocBg(n, bg);
      A().closeModal();
      A().toast(bg ? `${l.name} 배경: ${bg.name}` : `${l.name} 배경을 뺐다`);
      if (back) back();
      else locMenu(n);
    };
    md.querySelectorAll('[data-lbk]').forEach(
      b =>
        (b.onclick = () => {
          const it = bgOf(b.dataset.lbk);
          if (it) done({ src: it.src, name: it.l });
        })
    );
    const cl = md.querySelector('[data-lb="clr"]');
    if (cl) cl.onclick = () => done(null);
    md.querySelector('[data-lb="url"]').onclick = () => {
      const u = $('#lb_url', md).value.trim();
      if (!u) return A().toast('주소를 적어 줘');
      done({ src: u, name: l.name });
    };
    $('#lb_file', md).onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      A().toast('올리는 중…');
      try {
        done({ src: await upImg(f, 'locbg'), name: l.name });
      } catch (er) {
        A().toast('올리기 실패: ' + er.message);
      }
    };
  }
  /* 11-13 21:47 씬 주인 PL 의 장소 메뉴 — 파티를 여기로(장소 배경도) · 이 배경만. 핀 옮기기 · 공개 · 던전은 GM 만 */
  function ownLocMenu(n) {
    const M = mapS();
    const l = M.locs.find(x => x.n === n);
    if (!l) return;
    const bg = locBg(l);
    const md = A()
      .openModal(`<div class="mhead"><h2>${n}. ${esc(l.name)}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <div class="small dim" style="margin:2px 0 8px">내 씬 — 장소를 옮기면 GM 화면이 대신 적용한다</div>
   <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn pri" id="olParty">파티를 여기로${bg && (R().map || {}).autoBg !== 0 ? ' (장소 배경도)' : ''}</button>${bg ? `<button class="btn" id="olBg">🖼 이 장소 배경만</button>` : ''}</div>`);
    $('#olParty', md).onclick = async () => {
      A().closeModal();
      await partyMove(n);
      A().toast('파티 이동을 보냈다');
    };
    {
      const x = $('#olBg', md);
      if (x)
        x.onclick = async () => {
          A().closeModal();
          await useLocBg(l, true);
          A().toast('배경 바꾸기를 보냈다');
        };
    }
  }
  function locMenu(n) {
    const M = mapS();
    const l = M.locs.find(x => x.n === n);
    if (!l) return;
    const h = M.vis[n] == 1;
    const md = A()
      .openModal(`<div class="mhead"><h2>${n}. ${esc(l.name)}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <div class="row"><button class="btn ${h ? 'pri' : ''}" id="lopen">${h ? '공개하기' : '가리기'}</button><button class="btn" id="lparty">파티를 여기로</button><button class="btn ghost" id="lfocus">자막으로 알리기</button><button class="btn" id="lppl">👤 인물 놓기</button><button class="btn ghost" id="lmgr">지도 관리</button></div>
   ${(() => {
     const ps = M.npcs.map((x, i) => [x, i]).filter(([x]) => x.n === n);
     return ps.length
       ? `<div class="locppl"><span class="small"><b>👤 여기 있는 인물</b></span>${ps.map(([x, i]) => `<button class="btn xs ${x.vis ? '' : 'ghost'}" data-lnp="${esc(npKey(x, i))}">${esc(x.name)}${effSt(x) ? ' 💬' : ''}</button>`).join('')}</div>`
       : '';
   })()}
   ${(() => {
     const b = locBg(l);
     return `<div class="locbg">${b ? `<i class="lbthumb" style="background-image:url('${cssu(b.src)}')"></i><span class="small"><b>🖼 배경</b> ${esc(b.name || '')}</span><button class="btn pri" id="lbuse">이 배경으로</button>` : '<span class="small"><b>🖼 배경</b> <span class="dim">없음 — 파티가 와도 무대 배경은 그대로</span></span>'}<button class="btn ghost" id="lbpick">${b ? '바꾸기' : '배경 고르기'}</button></div>`;
   })()}
   ${(() => {
     const DGU = window.OM_DG_UI;
     if (!DGU) return '';
     const L = DGU.list();
     const dn = l.dg ? DGU.nameOf(l.dg) : '';
     const now = dn && DGU.on() && (DGU.cur() || {}).id === l.dg;
     return `<div class="locdg"><span class="small"><b>⚔ 던전</b> 이 장소를 던전 입구로</span><select id="ldg"><option value="">연결 안 함</option>${L.map(d => `<option value="${esc(d.id)}" ${l.dg === d.id ? 'selected' : ''}>${esc(d.n)} (방 ${d.rooms}개)</option>`).join('')}</select>${dn ? (now ? '<button class="btn pri" id="ldggo">던전 탭으로</button>' : `<button class="btn pri" id="ldgin" title="파티를 여기로 옮기고 던전에 들어간다 — 모두의 화면이 던전 탭으로">⚔ 던전 진입</button>`) : ''}${L.length ? '' : '<span class="small dim">준비한 던전이 없다 — 위 탭 「던전」 → 던전 관리</span>'}</div>`;
   })()}`);
    {
      const sel = $('#ldg', md);
      if (sel)
        sel.onchange = async () => {
          const v = sel.value;
          const cur = mapS();
          await saveMap({ locs: cur.locs.map(x => (x.n === n ? Object.assign({}, x, { dg: v || undefined }) : x)) });
          A().closeModal();
          locMenu(n);
          A().toast(v ? `${l.name} = 던전 「${window.OM_DG_UI.nameOf(v)}」` : '던전 연결을 풀었다');
        };
    }
    {
      const bi = $('#ldgin', md);
      if (bi)
        bi.onclick = async () => {
          A().closeModal();
          await partyMove(n);
          await window.OM_DG_UI.enter(l.dg, '', `지도 ${n}. ${l.name}`);
        };
    }
    {
      const bg = $('#ldggo', md);
      if (bg)
        bg.onclick = () => {
          A().closeModal();
          A().goView('dungeon');
        };
    }
    $('#lopen', md).onclick = async () => {
      A().closeModal();
      await toggleLoc(n);
    };
    $('#lparty', md).onclick = async () => {
      A().closeModal();
      await partyMove(n);
    };
    $('#lfocus', md).onclick = async () => {
      A().closeModal();
      await A().set(['rp', 'caption'], { name: '장소', text: l.name, at: Date.now(), fixed: false });
    };
    $('#lmgr', md).onclick = () => openMapMgr('loc');
    $('#lppl', md).onclick = () => {
      A().closeModal();
      peoplePick(n);
    };
    md.querySelectorAll('[data-lnp]').forEach(
      b =>
        (b.onclick = () => {
          A().closeModal();
          npcMenu(b.dataset.lnp);
        })
    );
    {
      const u = $('#lbuse', md);
      if (u)
        u.onclick = async () => {
          A().closeModal();
          await useLocBg(l);
        };
    }
    $('#lbpick', md).onclick = () => {
      A().closeModal();
      pickLocBg(n);
    };
  }
  /* 지도 관리 창 (맵툴 Lib:map 의 두 탭) */
  /* 11-05 망령 「모바일에선 지도 아이콘만 뜨고 이름/메세지는 클릭하면 보이게」: 폰(≤760px)에선 인물 이름 · 상태 말풍선을 숨기고, 얼굴을 한 번 누르면 그 사람만(peek) · 「이름 보기」는 전부 */
  let MPEEK = new Set(),
    MPALL = false;
  const mapMob = () => window.matchMedia && matchMedia('(max-width:760px)').matches;
  const MM = { tab: 'loc', seq: [], col: 'red', rname: '', pin: false, mode: 'sel', hl: 0 };
  function openMapMgr(tab) {
    if (tab) MM.tab = tab;
    const M = mapS();
    const ST = A().ST;
    const locName = n => (M.locs.find(x => x.n === n) || {}).name || '';
    /* 장소 · 루트: 왼쪽 미니 지도에서 바로 — 「선택」은 핀을 끌어 옮기고 누르면 목록에서 찾아 준다, 「＋ 장소 찍기」는 누른 자리에 새 장소, 「루트 그리기」는 핀을 차례로 누른다 */
    const W0 = (M.img || {}).w || 1000,
      H0 = (M.img || {}).h || 700;
    const pc = (x, y) => `left:${(x / W0) * 100}%;top:${(y / H0) * 100}%`;
    const seqPath = MM.seq.map(n => M.locs.find(x => x.n === n)).filter(Boolean);
    const mini = M.img
      ? `<div class="mmtools"><button class="btn xs ${MM.mode === 'sel' ? 'pri' : 'ghost'}" data-mm="mode" data-v="sel">✥ 선택 · 옮기기</button><button class="btn xs ${MM.mode === 'add' ? 'pri' : 'ghost'}" data-mm="mode" data-v="add">＋ 장소 찍기</button><button class="btn xs ${MM.mode === 'route' ? 'pri' : 'ghost'}" data-mm="mode" data-v="route">〰 루트 그리기</button>${MM.mode === 'add' ? `<input type="text" id="mm_new" placeholder="새 장소 이름 (비우면 「장소 N」)" style="flex:1;min-width:120px">` : ''}</div>
    <div class="mmmap m-${MM.mode}" id="mm_map" style="aspect-ratio:${W0}/${H0};background-image:url('${cssu(M.img.src)}')">
     <svg class="routes" viewBox="0 0 ${W0} ${H0}" preserveAspectRatio="none">${M.routes
       .map(rt => {
         const pts = rt.seq.map(n => M.locs.find(x => x.n === n)).filter(Boolean);
         if (pts.length < 2) return '';
         return `<path d="${pts.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' ')}" stroke="${RCOL[rt.color] || '#d63f4f'}" stroke-width="${W0 / 180}" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="${rt.vis ? 0.85 : 0.3}"/>`;
       })
       .join(
         ''
       )}${seqPath.length > 1 ? `<path d="${seqPath.map((p, i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' ')}" stroke="${RCOL[MM.col] || '#d63f4f'}" stroke-width="${W0 / 150}" stroke-dasharray="${W0 / 60} ${W0 / 90}" fill="none" stroke-linecap="round"/>` : ''}</svg>
     ${M.locs
       .map(l => {
         const h = M.vis[l.n] == 1;
         const si = MM.seq.indexOf(l.n);
         return `<div class="mmp ${h ? 'hid' : ''} ${MM.hl === l.n ? 'hl' : ''} ${si >= 0 ? 'inseq' : ''}" data-pin="${l.n}" style="${pc(l.x, l.y)}" title="${esc(l.name)}${h ? ' (가림)' : ''}"><b>${l.n}</b><span>${esc(l.name)}</span>${M.party.n === l.n ? '<em>PC</em>' : ''}</div>`;
       })
       .join('')}
    </div><div class="small dim" style="margin-top:4px">${MM.mode === 'add' ? '지도를 누르면 그 자리에 장소가 생긴다 (이름은 위 칸, 여러 번 연달아 찍을 수 있다)' : MM.mode === 'route' ? '지나갈 순서대로 핀을 누른다 → 오른쪽에서 이름·색을 고르고 「루트 그리기」' : '핀을 끌면 자리가 옮겨지고, 누르면 오른쪽 목록에서 그 장소를 찾아 준다. 흐린 핀은 가린 장소'}</div>`
      : `<div class="mapprev big"><span class="dim">지도 그림이 없다 — 「지도 그림」 탭에서 먼저 올려 줘</span></div>`;
    const locTab = `<div class="mmcols mmloc"><div>${mini}</div>
   <div><div class="sec">장소 <span class="note">${M.locs.filter(l => M.vis[l.n] != 1).length}/${M.locs.length} 공개</span><span class="sp"></span><button class="btn xs" data-mm="all" data-v="0">모두 공개</button><button class="btn xs ghost" data-mm="all" data-v="1">모두 가리기</button><button class="btn xs ${M.ann ? 'pri' : 'ghost'}" data-mm="ann" title="공개·가림·루트를 채팅에 알린다">알림 ${M.ann ? '켬' : '끔'}</button></div>
    <div class="row lbbulk"><span class="small dim">장소 배경 ${M.locs.filter(locBg).length}/${M.locs.length}</span><span class="sp"></span><label class="btn xs" title="파일 이름 앞 번호(01_정문 …)나 장소 이름으로 알아서 맞춰 넣는다 (세션 노트 지도와 같은 방식)" style="cursor:pointer">🖼 배경 여러 장 한꺼번에<input type="file" accept="image/*" multiple data-mmbulk style="display:none"></label><button class="btn xs ghost" data-mm="lbgmatch" title="이 방 배경 목록(빠른 배경)에서 장소 이름과 같은 그림을 찾아 비어 있는 장소에 넣는다">배경 목록에서 이름 맞추기</button></div>
    <div class="mmlist mmlocs">${
      M.locs
        .map(l => {
          const h = M.vis[l.n] == 1;
          return `<div class="mml ${h ? 'hid' : ''} ${MM.hl === l.n ? 'hl' : ''}" data-row="${l.n}"><span class="no">${l.n}</span><input type="text" class="mmname" data-mmren="${l.n}" value="${esc(l.name)}" title="고치면 바로 저장">${M.party.n === l.n ? '<span class="tag me">파티</span>' : ''}<button class="btn xs ${locBg(l) ? '' : 'ghost'} lbbtn" data-mm="lbg" data-n="${l.n}" title="${locBg(l) ? '배경: ' + esc(l.bg.name || '') + ' — 눌러서 바꾸기' : '장소 배경 고르기'}">${locBg(l) ? `<i class="lbmini" style="background-image:url('${cssu(l.bg.src)}')"></i>` : '🖼'}</button><button class="btn xs ${h ? 'pri' : 'ghost'}" data-mm="t" data-n="${l.n}" title="${h ? '지금 가림 — 눌러서 공개' : '지금 공개 — 눌러서 가리기'}">${h ? '🙈 가림' : '👁 공개'}</button><button class="btn xs ghost danger" data-mm="del" data-n="${l.n}">×</button></div>`;
        })
        .join('') || '<div class="empty small">장소가 없다 — 왼쪽에서 「＋ 장소 찍기」</div>'
    }</div>
    <div class="sec" style="margin-top:12px">루트 <span class="sp"></span>${M.routes.length ? '<button class="btn xs ghost danger" data-mm="wipe">모두 지우기</button>' : ''}</div>
    <div class="seq">${MM.seq.length ? MM.seq.map((n, i) => `${i ? ' → ' : ''}<b>${n}</b> ${esc(locName(n))}`).join('') : `<span class="dim small">${MM.mode === 'route' ? '지도에서 핀을 차례로 눌러 줘' : '「〰 루트 그리기」를 켜고 핀을 차례로 누른다'}</span>`}</div>
    <div class="row"><button class="btn xs ghost" data-mm="undo" ${MM.seq.length ? '' : 'disabled'}>하나 빼기</button><button class="btn xs ghost" data-mm="clr" ${MM.seq.length ? '' : 'disabled'}>비우기</button><span class="sp"></span>${Object.entries(
      RCOL
    )
      .map(([k, c]) => `<span class="sw ${MM.col === k ? 'on' : ''}" data-mm="col" data-c="${k}" style="background:${c}"></span>`)
      .join('')}</div>
    <div class="row"><input type="text" id="mm_rname" placeholder="루트 이름 (비우면 번호 순서)" value="${esc(MM.rname)}" style="flex:1"><button class="btn sm pri" data-mm="draw" ${MM.seq.length < 2 ? 'disabled' : ''}>루트 그리기</button></div>
    ${M.routes.map((r, i) => `<div class="mml ${r.vis ? '' : 'hid'}"><i class="sw" style="background:${RCOL[r.color] || '#888'}"></i><span class="nm">${esc(r.name || '')}<small class="dim"> ${r.seq.map(n => n + '.' + locName(n)).join(' → ')}</small></span><button class="btn xs ghost" data-mm="rvis" data-i="${i}">${r.vis ? '숨기기' : '보이기'}</button><button class="btn xs ghost danger" data-mm="rdel" data-i="${i}">×</button></div>`).join('')}</div></div>`;
    const pics = [
      ...Object.values((ST.state.graph || {}).nodes || {}).map(n => ({ name: n.name, img: A().portraitOf(n.name, n.img) })),
      ...Object.values((ST.state.roster || {}).trainers || {}).map(t => ({ name: t.name, img: t.image || '' })),
      ...Object.values((ST.state.roster || {}).mons || {}).map(m => ({ name: m.name, img: m.image || '' }))
    ].filter((p, i, a) => a.findIndex(q => q.name === p.name) === i);
    const pcTab = `<div class="mmcols"><div><div class="sec">파티 현재 위치</div>
    <div class="partycard"><div class="ppin static"><span>PC</span></div><div style="flex:1"><small class="dim">지금 있는 곳</small><br><b>${M.party.n ? M.party.n + '. ' + esc(locName(M.party.n)) : '—'}</b> ${M.party.vis ? '<span class="chip on">플레이어에게 보임</span>' : '<span class="chip">핀 숨김 (GM만)</span>'}</div><button class="btn sm ${M.party.vis ? '' : 'pri'}" data-mm="pvis">${M.party.vis ? '핀 숨기기' : '핀 보이기'}</button></div>
    <label class="small"><input type="checkbox" data-mm="reveal" ${M.reveal ? 'checked' : ''}> 가려진 장소로 이동하면 그 장소도 함께 공개</label>
    <label class="small"><input type="checkbox" data-mm="autobg" ${(R().map || {}).autoBg !== 0 ? 'checked' : ''}> 이동하면 그 장소 배경으로 무대 배경도 바꾸기 (배경을 넣은 장소만)</label>
    <div class="small dim" style="margin:6px 0">장소를 누르면 핀이 그곳으로 옮겨진다${M.ann ? ' (채팅에 알림)' : ''}</div>
    <div class="lgrid">${M.locs.map(l => `<button class="lb ${M.party.n === l.n ? 'cur' : ''} ${M.vis[l.n] == 1 ? 'hid' : ''}" data-mm="pmove" data-n="${l.n}"><span class="no">${l.n}</span>${esc(l.name)}</button>`).join('')}</div></div>
   <div><div class="sec">주요 인물 배치</div>
    <div class="row"><select id="mm_np" style="flex:1"><option value="">인물 고르기 (관계도·로스터)</option>${pics.map(p => `<option value="${esc(p.name)}" data-img="${esc(p.img)}">${esc(p.name)}</option>`).join('')}</select><input type="text" id="mm_npn" placeholder="또는 이름 직접" style="width:120px"></div>
    <div class="row"><select id="mm_nploc">${M.locs.map(l => `<option value="${l.n}">${l.n}. ${esc(l.name)}${M.vis[l.n] == 1 ? ' (가림)' : ''}</option>`).join('')}</select><select id="mm_npsz"><option value="s">작게</option><option value="m">보통</option><option value="l">크게</option></select><label class="small"><input type="checkbox" id="mm_npvis" checked> 바로 공개</label><span class="sp"></span><button class="btn sm pri" data-mm="nadd">지도에 배치</button></div>
    <div class="sec" style="margin-top:10px">배치된 인물 <span class="dim small">${M.npcs.length}명</span><span class="sp"></span>${M.npcs.length ? '<button class="btn xs ghost danger" data-mm="nclr">모두 빼기</button>' : ''}</div>
    ${M.npcs.length ? M.npcs.map((n, i) => `<div class="mml ${n.vis ? '' : 'hid'}"><i class="tpic sm" style="${n.img ? `background-image:url('${cssu(n.img)}')` : ''}"></i><span class="nm">${esc(n.name)}<small class="dim"> ${n.vis ? '공개' : '숨김'}</small></span><select data-mm="nmove" data-i="${i}">${M.locs.map(l => `<option value="${l.n}" ${l.n === n.n ? 'selected' : ''}>${l.n}. ${esc(l.name)}</option>`).join('')}</select><button class="btn xs ${n.vis ? '' : 'pri'}" data-mm="nvis" data-i="${i}">${n.vis ? '숨기기' : '공개'}</button><button class="btn xs ghost danger" data-mm="ndel" data-i="${i}">빼기</button></div>`).join('') : '<div class="empty small">배치된 인물이 없다</div>'}</div></div>`;
    const isMujin = mapIsMujin();
    const hist = (R().mapHist || []).filter(h => h && h.src && !(M.img && M.img.src === h.src));
    const imgTab = `<div class="mmcols mmimg"><div><div class="sec">지금 지도 <span class="dim small">${M.img ? `${isMujin ? '무진 기본 지도' : '올린 지도'} · ${M.img.w}×${M.img.h} · 장소 ${M.locs.length}곳` : ''}</span></div>
    <div class="mapprev big" style="${M.img ? `background-image:url('${cssu(M.img.src)}')` : ''}">${M.img ? '' : '<span class="dim">지도가 없다 — 오른쪽에 그림을 끌어 놓아 줘</span>'}</div>
    <div class="small dim" style="margin-top:8px">핀은 무대 지도에서 「📍 핀 찍기」를 켜고 그림을 누르면 꽂히고, 핀을 끌면 옮겨진다. 지도를 바꾸면 핀 좌표는 새 그림 크기에 맞춰 비율로 남는다.</div></div>
   <div><div class="sec">지도 바꾸기</div>
    <div class="updz" id="mm_dz" style="min-height:110px"><b>지도 그림을 끌어 놓기</b><span>클릭해서 고르기 · Ctrl+V 붙여넣기 · 올리면 바로 적용</span><input type="file" accept="image/*" hidden></div>
    <div class="row" style="margin-top:8px"><input type="text" id="mm_url" placeholder="또는 그림 주소 (https://…)" style="flex:1"><button class="btn sm" data-mm="url">적용</button></div>
    ${hist.length ? `<div class="sec" style="margin-top:12px">전에 쓴 지도 <span class="dim small">눌러서 되돌리기</span></div><div class="mmhist">${hist.map((h, i) => `<button class="mmh" data-mm="hist" data-i="${i}" title="${h.w}×${h.h}"><i style="background-image:url('${cssu(h.src)}')"></i><small>${h.w}×${h.h}</small></button>`).join('')}</div>` : ''}
    <div class="sec" style="margin-top:14px">정리</div><div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn sm" data-mm="notes" title="세션 노트(mangketmon-notes)의 지도 · 장소 · 루트를 이 방으로">📓 세션 노트에서 가져오기</button><button class="btn sm ghost danger" data-mm="noimg">지도 비우기</button><button class="btn sm ghost danger" data-mm="wipeall">핀·루트·인물 모두 지우기</button></div></div></div>`;
    const md = A().openModal(
      `<div class="mhead"><h2>지도 관리</h2><span class="tabs2" style="margin:0 0 0 14px;flex:0 1 520px"><button class="tab2 ${MM.tab === 'img' ? 'on' : ''}" data-mm="tab" data-t="img">지도 그림 <small>${M.img ? (isMujin ? '무진' : '올린 그림') : '없음'}</small></button><button class="tab2 ${MM.tab === 'loc' ? 'on' : ''}" data-mm="tab" data-t="loc">장소 · 루트 <small>${M.locs.filter(l => M.vis[l.n] != 1).length}/${M.locs.length} 공개</small></button><button class="tab2 ${MM.tab === 'pc' ? 'on' : ''}" data-mm="tab" data-t="pc">파티 위치 · 인물 <small>${M.party.n ? M.party.n + '. ' + esc(locName(M.party.n)) : ''}</small></button></span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>${MM.tab === 'pc' ? pcTab : MM.tab === 'img' ? imgTab : locTab}`
    );
    const applyImg = async src => {
      A().toast('그림 크기를 재는 중…');
      const im = new Image();
      im.onload = async () => {
        const nw = im.naturalWidth || 1000,
          nh = im.naturalHeight || 700;
        const ow = (M.img || {}).w,
          oh = (M.img || {}).h;
        let locs = M.locs;
        if (ow && oh && (ow !== nw || oh !== nh))
          locs = locs.map(l => Object.assign({}, l, { x: Math.round((l.x / ow) * nw), y: Math.round((l.y / oh) * nh) }));
        await saveMap({ img: { src, w: nw, h: nh }, preset: '', locs });
        const H = [...(M.img && M.img.src && M.img.src !== src ? [M.img] : []), ...(R().mapHist || [])]
          .filter((h, i, arr) => h && h.src && h.src !== src && arr.findIndex(x => x.src === h.src) === i)
          .slice(0, 8);
        await A().set(['rp', 'mapHist'], H);
        A().toast('지도를 바꿨다');
        openMapMgr('img');
      };
      im.onerror = () => A().toast('그림을 불러오지 못했다');
      im.src = src;
    };
    if ($('#mm_dz', md))
      bindDz(md, '#mm_dz', async fs => {
        await applyImg(await upImg(fs[0], 'map'));
      });
    md.classList.add('wide');
    const re = () => openMapMgr();
    if (MM.tab === 'loc') {
      const mp = $('#mm_map', md);
      {
        const bk = md.querySelector('[data-mmbulk]');
        if (bk)
          bk.onchange = () => {
            const fs = [...bk.files];
            if (fs.length) {
              A().closeModal();
              bulkLocBg(fs);
            }
          };
      }
      md.querySelectorAll('[data-mmren]').forEach(
        inp =>
          (inp.onchange = async () => {
            const n = +inp.dataset.mmren;
            const v = inp.value.trim();
            if (!v) return;
            const M2 = mapS();
            await saveMap({ locs: M2.locs.map(x => (x.n === n ? Object.assign({}, x, { name: v }) : x)) });
          })
      );
      const hl = n => {
        MM.hl = n;
        md.querySelectorAll('[data-row]').forEach(r => r.classList.toggle('hl', +r.dataset.row === n));
        md.querySelectorAll('[data-pin]').forEach(p => p.classList.toggle('hl', +p.dataset.pin === n));
        const r = md.querySelector(`[data-row="${n}"]`);
        if (r) r.scrollIntoView({ block: 'nearest' });
      };
      md.querySelectorAll('[data-row]').forEach(
        r =>
          (r.onclick = e => {
            if (e.target.closest('button,input')) return;
            hl(+r.dataset.row);
          })
      );
      if (mp) {
        const at = e => {
          const rc = mp.getBoundingClientRect();
          return {
            x: Math.round(Math.max(0, Math.min(1, (e.clientX - rc.left) / rc.width)) * W0),
            y: Math.round(Math.max(0, Math.min(1, (e.clientY - rc.top) / rc.height)) * H0)
          };
        };
        mp.addEventListener('click', async e => {
          if (MM.mode !== 'add' || e.target.closest('[data-pin]')) return;
          const p = at(e);
          const M2 = mapS();
          const n = Math.max(0, ...M2.locs.map(x => x.n)) + 1;
          const ni = $('#mm_new', md);
          const name = (ni && ni.value.trim()) || '장소 ' + n;
          await saveMap({ locs: [...M2.locs, { n, name, x: p.x, y: p.y }] });
          MM.hl = n;
          A().toast(`${n}. ${name} 추가`);
          re();
        });
        mp.querySelectorAll('[data-pin]').forEach(pin => {
          const n = +pin.dataset.pin;
          pin.addEventListener('pointerdown', e => {
            if (MM.mode === 'route') {
              e.preventDefault();
              if (MM.seq[MM.seq.length - 1] !== n) MM.seq.push(n);
              const rn = $('#mm_rname', md);
              if (rn) MM.rname = rn.value;
              return re();
            }
            if (MM.mode !== 'sel') return;
            e.preventDefault();
            pin.setPointerCapture(e.pointerId);
            const sx = e.clientX,
              sy = e.clientY;
            let moved = false;
            const mv = ev => {
              if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
              moved = true;
              const p = at(ev);
              pin.style.left = (p.x / W0) * 100 + '%';
              pin.style.top = (p.y / H0) * 100 + '%';
              pin.classList.add('drag');
            };
            const up = async ev => {
              pin.removeEventListener('pointermove', mv);
              pin.removeEventListener('pointerup', up);
              pin.classList.remove('drag');
              if (!moved) return hl(n);
              const p = at(ev);
              const M2 = mapS();
              await saveMap({ locs: M2.locs.map(x => (x.n === n ? Object.assign({}, x, { x: p.x, y: p.y }) : x)) });
              re();
            };
            pin.addEventListener('pointermove', mv);
            pin.addEventListener('pointerup', up);
          });
        });
      }
    }
    md.querySelectorAll('[data-mm]').forEach(b => {
      const h = async () => {
        const k = b.dataset.mm;
        const re = () => openMapMgr();
        if (k === 'tab') {
          MM.tab = b.dataset.t;
          return re();
        }
        if (k === 'mode') {
          MM.mode = b.dataset.v;
          const rn = $('#mm_rname', md);
          if (rn) MM.rname = rn.value;
          return re();
        }
        if (k === 'url') {
          const u = $('#mm_url', md).value.trim();
          if (!u) return;
          return applyImg(u);
        }
        if (k === 'hist') {
          const h = hist[+b.dataset.i];
          if (h) return applyImg(h.src);
          return;
        }
        if (k === 'mujin') {
          if (!(await askOk('무진 기본 지도를 쓸까? (핀이 없으면 기본 장소 목록이 들어간다)', '쓴다', '그만'))) return re();
          await saveMap({ img: null, preset: 'mujin', locs: M.locs.length && !isMujin ? M.locs : [] });
          return re();
        }
        if (k === 'notes') {
          A().closeModal();
          return window.OM_NOTES && OM_NOTES.importMap();
        }
        if (k === 'noimg') {
          if (!(await askOk('지도를 비울까? (핀·루트·인물은 남는다)', '비운다', '그만'))) return re();
          await saveMap({ img: null, preset: 'none' });
          return re();
        }
        if (k === 'wipeall') {
          if (!confirm('핀·루트·인물을 모두 지울까?')) return;
          await saveMap({
            locs: [],
            vis: {},
            routes: [],
            npcs: [],
            party: { n: 0, vis: 1 },
            preset: (R().map || {}).preset || ((R().map || {}).img ? '' : 'none')
          });
          return re();
        }
        if (k === 'ann') {
          await saveMap({ ann: M.ann ? 0 : 1 });
          return re();
        }
        if (k === 'all') {
          const vis = {};
          if (b.dataset.v === '1') M.locs.forEach(l => (vis[l.n] = 1));
          await saveMap({ vis });
          if (M.ann) A().sysLog(b.dataset.v === '1' ? '지도: 모든 장소 가림' : '지도: 모든 장소 공개');
          return re();
        }
        if (k === 't') {
          await toggleLoc(+b.dataset.n);
          return re();
        }
        if (k === 'ren') {
          const l = M.locs.find(x => x.n === +b.dataset.n);
          const nm = prompt('장소 이름', l.name);
          if (nm == null || !nm.trim()) return;
          await saveMap({ locs: M.locs.map(x => (x.n === l.n ? Object.assign({}, x, { name: nm.trim() }) : x)) });
          return re();
        }
        if (k === 'del') {
          const l = M.locs.find(x => x.n === +b.dataset.n);
          if (!confirm(`${l.n}. ${l.name} 을 지도에서 지울까?`)) return;
          await saveMap({ locs: M.locs.filter(x => x.n !== l.n) });
          return re();
        }
        if (k === 'add') {
          const nm = $('#mm_new', md).value.trim();
          if (!nm) return;
          const n = Math.max(0, ...M.locs.map(x => x.n)) + 1;
          await saveMap({ locs: [...M.locs, { n, name: nm, x: +$('#mm_x', md).value || 900, y: +$('#mm_y', md).value || 650 }] });
          return re();
        }
        if (k === 'seq') {
          const n = +b.dataset.n;
          if (MM.seq[MM.seq.length - 1] !== n) MM.seq.push(n);
          MM.rname = $('#mm_rname', md).value;
          return re();
        }
        if (k === 'undo') {
          MM.seq.pop();
          return re();
        }
        if (k === 'clr') {
          MM.seq = [];
          return re();
        }
        if (k === 'col') {
          MM.col = b.dataset.c;
          MM.rname = $('#mm_rname', md).value;
          return re();
        }
        if (k === 'draw') {
          if (MM.seq.length < 2) return;
          const name = $('#mm_rname', md).value.trim() || MM.seq.join(' → ');
          await saveMap({ routes: [...M.routes, { rid: 'r' + Date.now().toString(36), name, color: MM.col, seq: MM.seq.slice(), vis: 1 }] });
          if (M.ann) A().sysLog(`지도: 루트 「${name}」`);
          MM.seq = [];
          MM.rname = '';
          return re();
        }
        if (k === 'rvis') {
          const rs = M.routes.map((r, i) => (i === +b.dataset.i ? Object.assign({}, r, { vis: r.vis ? 0 : 1 }) : r));
          await saveMap({ routes: rs });
          return re();
        }
        if (k === 'rdel') {
          await saveMap({ routes: M.routes.filter((r, i) => i !== +b.dataset.i) });
          return re();
        }
        if (k === 'wipe') {
          if (!confirm('루트를 모두 지울까?')) return;
          await saveMap({ routes: [] });
          return re();
        }
        if (k === 'pvis') {
          await saveMap({ party: Object.assign({}, M.party, { vis: M.party.vis ? 0 : 1 }) });
          return re();
        }
        if (k === 'reveal') {
          await saveMap({ reveal: b.checked ? 1 : 0 });
          return;
        }
        if (k === 'autobg') {
          await saveMap({ autoBg: b.checked ? 1 : 0 });
          return;
        }
        if (k === 'lbg') {
          A().closeModal();
          return pickLocBg(+b.dataset.n, () => openMapMgr('loc'));
        }
        if (k === 'lbgmatch') {
          const cur = mapS();
          const items = bgGroups().flatMap(g => (g.i || []).filter(i => i && i.src).map(i => ({ src: i.src, name: i.l || i.n || '' })));
          const hits = [];
          const locs = cur.locs.map(l => {
            if (locBg(l)) return l;
            const k = lbKey(l.name);
            if (!k) return l;
            const it =
              items.find(i => lbKey(i.name) === k) ||
              items.find(i => {
                const q = lbKey(i.name);
                return q && (q.includes(k) || k.includes(q));
              });
            if (!it) return l;
            hits.push(l.n + '. ' + l.name);
            return Object.assign({}, l, { bg: { src: it.src, name: it.name || l.name } });
          });
          if (!hits.length) return A().toast('이름이 맞는 배경이 없다 (이미 배경이 있는 장소는 건너뛴다)');
          if (
            !(await askOk(
              `배경 목록에서 ${hits.length}곳을 찾았다. 넣을까?\n${hits.slice(0, 12).join('\n')}${hits.length > 12 ? '\n…' : ''}`,
              '넣는다',
              '그만'
            ))
          )
            return openMapMgr('loc');
          await saveMap({ locs });
          A().toast(`장소 배경 ${hits.length}곳`);
          return openMapMgr('loc');
        }
        if (k === 'pmove') {
          await partyMove(+b.dataset.n);
          return re();
        }
        if (k === 'nadd') {
          const sel = $('#mm_np', md);
          const opt = sel.options[sel.selectedIndex];
          const name = $('#mm_npn', md).value.trim() || sel.value;
          if (!name) return A().toast('인물을 고르거나 이름을 적어 줘');
          const img = (opt && opt.dataset.img) || (pics.find(p => p.name === name) || {}).img || '';
          await saveMap({
            npcs: [
              ...M.npcs,
              {
                id: 'p' + Date.now().toString(36),
                name,
                img,
                n: +$('#mm_nploc', md).value,
                size: $('#mm_npsz', md).value,
                vis: $('#mm_npvis', md).checked ? 1 : 0,
                at: Date.now()
              }
            ]
          });
          return re();
        }
        if (k === 'nmove') {
          const ns = M.npcs.map((x, i) => (i === +b.dataset.i ? Object.assign({}, x, { n: +b.value, at: Date.now() }) : x));
          await saveMap({ npcs: ns });
          return re();
        }
        if (k === 'nvis') {
          const ns = M.npcs.map((x, i) => (i === +b.dataset.i ? Object.assign({}, x, { vis: x.vis ? 0 : 1 }) : x));
          await saveMap({ npcs: ns });
          return re();
        }
        if (k === 'ndel') {
          await saveMap({ npcs: M.npcs.filter((x, i) => i !== +b.dataset.i) });
          return re();
        }
        if (k === 'nclr') {
          await saveMap({ npcs: [] });
          return re();
        }
      };
      if (b.tagName === 'SELECT' || b.type === 'checkbox') b.onchange = h;
      else b.onclick = h;
    });
  }

