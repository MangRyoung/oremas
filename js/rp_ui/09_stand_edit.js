  /* ── 조각 09_stand_edit.js — 스탠딩(표정) 편집 ── */
  /* ----- 스탠딩(표정) 편집: 트레이너는 로스터에, NPC 는 관계도 노드에 ----- */
  const ST_IMG = /\.(png|jpe?g|webp|gif|avif|bmp)$/i,
    isImg = f => f && (/^image\//.test(f.type || '') || ST_IMG.test(f.name || ''));
  const stLabel = n =>
    String(n || '')
      .split(/[\\/]/)
      .pop()
      .replace(/\.[^.]+$/, '')
      .trim() || '기본';
  /* 끌어 놓은 파일·폴더 → 그림 파일 목록 (폴더는 안까지 다 훑는다). items 는 drop 순간에만 읽을 수 있어서 await 전에 entry 로 바꿔 둔다 */
  async function dropImgs(dt) {
    const ents = [...(dt.items || [])].map(it => it.kind === 'file' && it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
    const plain = [...(dt.files || [])];
    if (!ents.length) return plain.filter(isImg);
    const out = [];
    const walk = async e => {
      if (e.isFile) {
        const f = await new Promise((r, j) => e.file(r, j));
        if (isImg(f)) out.push(f);
      } else if (e.isDirectory) {
        const rd = e.createReader();
        for (;;) {
          const xs = await new Promise((r, j) => rd.readEntries(r, j));
          if (!xs.length) break;
          for (const x of xs) await walk(x);
        }
      }
    };
    for (const e of ents) await walk(e);
    return out;
  }
  if (!window.__omDropGuard) {
    window.__omDropGuard = 1;
    const g = e => {
      if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault();
    };
    addEventListener('dragover', g);
    addEventListener('drop', g);
  }
  /* 11-28 망령 「업로더에서 보내기」: 곡 추가 칸에 「받은 곡」 — 드롭박스 업로더가 보내 둔 곡(OM_INBOX)을 누르면 제목 · 주소 칸에 채우고 보관함에서 뺀다 */
  async function edInbox(box, redraw) {
    if (!box || !window.OM_INBOX) return;
    const songs = await window.OM_INBOX.list('song').catch(() => []);
    if (!box.isConnected || !songs.length) return;
    box.innerHTML =
      `<b class="small">받은 곡 ${songs.length}</b>` +
      songs.map(x => `<button type="button" class="btn xs" data-inb="${esc(x.id)}">♪ ${esc(x.title || x.url)}</button>`).join('');
    box.querySelectorAll('[data-inb]').forEach(
      b =>
        (b.onclick = async () => {
          const x = songs.find(y => y.id === b.dataset.inb);
          if (!x || !BG.ed) return;
          BG.ed.t = BG.ed.t || x.title;
          BG.ed.u = x.url;
          await window.OM_INBOX.remove(x.id);
          redraw();
        })
    );
  }
  /* 그림 올리기 칸 (스탠딩 창과 같은 방식): 끌어 놓기 · 클릭해서 고르기 · Ctrl+V. 한 창에 여러 칸이면 마지막으로 마우스를 올린 칸이 붙여넣기를 받는다 */
  const upImg = (f, tag) =>
    DBS().uploadImage(`rooms/${A().ST.room}/${tag || 'img'}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, f);
  /* 11-28 망령 「포트레이트 따기 … 곧바로 연계」: 그림 올리는 칸마다 「✂ 자르기」 — 포트레이트 따기(OM_CUTTER)를 띄워 거기서 자른 그림을 이 칸에 그대로 올린다.
    칸 이름은 칸의 굵은 글(b)에서 읽는다. 한 줄짜리 작은 칸(.mini)에는 자리가 없어 붙이지 않는다 */
  function dzCutBtn(z, multi, run) {
    if (!window.OM_CUTTER || z.classList.contains('mini') || z.querySelector('.dzcut')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn xs ghost dzcut';
    b.textContent = '✂ 자르기';
    b.title = '포트레이트 따기를 열어 얼굴 쪽으로 자르거나 배경을 지운 뒤 이 칸에 올린다';
    b.onclick = async e => {
      e.preventDefault();
      e.stopPropagation();
      const lab = ((z.querySelector('b') || {}).textContent || '').replace(/\s*끌어 놓기.*$/, '');
      const fs = await window.OM_CUTTER.open({ label: lab, multi: !!multi, src: window.OM_CUTTER.srcIn(z) });
      if (fs.length) run(fs);
    };
    z.append(b);
  }
  /* 12-22 망령 「1 · 2묶음 함께」: 「받은 그림」 — 드롭박스 업로더의 포트레이트 따기가 보내 둔 그림(OM_INBOX)을 눌러 이 칸에 올린다. 받은 것이 있을 때만 보인다 */
  async function dzInbox(z, run) {
    if (!window.OM_INBOX || z.classList.contains('mini')) return;
    const pics = await window.OM_INBOX.list('image').catch(() => []);
    if (!pics.length || !z.isConnected || z.querySelector('.dzin')) return;
    const box = document.createElement('div');
    box.className = 'dzin';
    box.innerHTML = `<b class="small">받은 그림 ${pics.length}</b>`;
    box.onclick = e => e.stopPropagation();
    for (const x of pics) {
      const b = document.createElement('button');
      const im = new Image();
      b.type = 'button';
      b.title = `「${x.title}」을(를) 이 칸에 올린다`;
      im.alt = x.title;
      im.onload = () => URL.revokeObjectURL(im.src);
      im.src = URL.createObjectURL(x.blob);
      b.append(im);
      b.onclick = async () => {
        b.disabled = true;
        await window.OM_INBOX.remove(x.id); /* 올리고 나면 창이 새로 그려지므로 먼저 빼고, 못 올렸으면 도로 담는다 */
        const ok = await run([new File([x.blob], x.title + '.' + x.blob.type.split('/')[1], { type: x.blob.type })]);
        if (ok) return b.remove();
        await window.OM_INBOX.add({ kind: x.kind, title: x.title, blob: x.blob });
        b.disabled = false;
      };
      box.append(b);
    }
    z.append(box);
  }
  function bindDz(md, sel, onFiles, multi) {
    const z = typeof sel === 'string' ? $(sel, md) : sel;
    if (!z) return;
    const fi = z.querySelector('input[type=file]');
    const hasF = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    const run = async fs => {
      fs = (fs || []).filter(isImg);
      if (!fs.length) return A().toast('그림 파일이 없다');
      if (z.classList.contains('busy')) return;
      z.classList.add('busy');
      const t = z.querySelector('b'),
        t0 = t ? t.textContent : '';
      if (t) t.textContent = '올리는 중…';
      try {
        await onFiles(multi ? fs : [fs[0]]);
        return true;
      } catch (e) {
        A().toast('올리지 못했다: ' + e.message);
      } finally {
        if (z.isConnected) {
          z.classList.remove('busy');
          if (t) t.textContent = t0;
        }
      }
    };
    if (fi) {
      z.onclick = e => {
        if (e.target !== fi) fi.click();
      };
      fi.onchange = () => {
        const fs = [...fi.files];
        fi.value = '';
        run(fs);
      };
    }
    dzCutBtn(z, multi, run);
    dzInbox(z, run);
    let d = 0;
    z.addEventListener('dragenter', e => {
      if (!hasF(e)) return;
      e.preventDefault();
      d++;
      z.classList.add('over');
    });
    z.addEventListener('dragover', e => {
      if (hasF(e)) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    });
    z.addEventListener('dragleave', () => {
      if (--d <= 0) {
        d = 0;
        z.classList.remove('over');
      }
    });
    z.addEventListener('drop', async e => {
      e.preventDefault();
      e.stopPropagation();
      d = 0;
      z.classList.remove('over');
      run(await dropImgs(e.dataTransfer));
    });
    z.addEventListener('mouseenter', () => {
      md._dzAct = z;
    });
    z._run = run;
    if (!md._dzPaste) {
      md._dzPaste = 1;
      const onPaste = e => {
        if (!md.isConnected) return document.removeEventListener('paste', onPaste);
        const fs = [...((e.clipboardData || {}).files || [])].filter(isImg);
        if (!fs.length) return;
        const tz = md._dzAct && md._dzAct.isConnected ? md._dzAct : md.querySelector('.updz');
        if (!tz || !tz._run) return;
        e.preventDefault();
        tz._run(fs);
      };
      document.addEventListener('paste', onPaste);
    }
  }
  const dzHtml = (id, label, sub) =>
    `<div class="updz" id="${id}"><b>${label || '그림을 끌어 놓기'}</b><span>${sub || '클릭해서 고르기 · Ctrl+V 붙여넣기'}</span><input type="file" accept="image/*" hidden></div>`;
  /* GM 닉 전용 프로필 줄 — 닉이 있을 때만. 공용을 보는 중이면 「전용 만들기」, 전용을 보는 중이면 「공용 편집 · 공용으로 돌아가기」 */
  function gmProfRow(c) {
    const n = A().ST.gmNick;
    if (!n) return '<div class="small dim" style="margin:-4px 0 8px">닉네임(이름 칸)을 정하면 그 닉 전용 GM 프로필을 따로 만들 수 있다.</div>';
    const own = c.id === 'gm@' + n;
    const has = !!gmProfs()[n];
    return `<div class="row small" style="margin:-4px 0 8px;gap:6px;align-items:center"><span class="tag">${own ? `「${esc(n)}」 전용` : '공용 GM'}</span><span class="dim">${own ? '이 닉으로 쓴 줄만 이 그림 · 스탠딩을 쓴다' : has ? `「${esc(n)}」 전용 프로필이 따로 있다` : '닉이 다른 GM 끼리 같은 프로필을 쓰는 중'}</span><span class="sp"></span>${own ? '<button class="btn xs ghost" data-gmprof="shared">공용 편집</button><button class="btn xs ghost danger" data-gmprof="drop">공용으로 돌아가기</button>' : has ? `<button class="btn xs ghost" data-gmpgo>「${esc(n)}」 전용 열기</button>` : `<button class="btn xs" data-gmprof="make">「${esc(n)}」 전용 프로필 만들기</button>`}</div>`;
  }
  /* 12-13 망령 「포켓몬 표정 칸에 보구 전용 칸 · /보구 (서번트 이름) · 배틀 중에도」: 표정 · 스탠딩 창 맨 아래 「보구 일러스트」 한 칸(가로 그림 · 예시 1216×832).
     저장은 스탠딩과 같은 자리의 np = {src, title} (포켓몬 · 관계도 인물 · PC). 채팅 「/보구 이름」 이 이 그림으로 보구 연출(cutin.js np)을 모두에게 띄운다 */
  function noblePath(c) {
    if (!c || !c.id) return null;
    if (c.kind === 'pm') return ['roster', 'mons', c.id];
    if (c.kind === 'pc') return ['roster', 'trainers', c.id];
    if (c.kind === 'npc') return ['graph', 'nodes', c.id];
    return null;
  }
  function nobleOf(c) {
    const path = noblePath(c);
    if (!path) return null;
    const o = path.reduce((x, k) => (x || {})[k], A().ST.state);
    return o && o.np && o.np.src ? o.np : null;
  }
  /* 12-13 망령 「보구 컷씬에 나오는 이름은 전용 포텐셜 이름과 연동」: 포켓몬은 시트의 전용 포텐셜(m.excl) 이름을 그대로 쓴다.
     전용 포텐셜이 없는 포켓몬 · 관계도 인물 · PC 는 보구 칸에 적은 이름 */
  function nobleExcl(c) {
    const m = c.kind === 'pm' ? ((A().ST.state.roster || {}).mons || {})[c.id] : null;
    return String((m && m.excl && m.excl.name) || '')
      .replace(/^『|』$/g, '')
      .trim();
  }
  const nobleCut = (c, np) => ({ img: np.src, name: c.name, title: nobleExcl(c) || np.title || '' });
  function nobleSlotHtml(c, canEdit) {
    if (!noblePath(c)) return '';
    const np = nobleOf(c) || {};
    const pic = np.src ? `<img src="${esc(np.src)}" alt="" loading="lazy">` : '<span class="small dim">보구 그림 없음</span>';
    if (!canEdit)
      return np.src
        ? `<section class="npslot"><b>⚔ 보구${nobleExcl(c) || np.title ? ' — ' + esc(nobleExcl(c) || np.title) : ''}</b><div class="npprev">${pic}</div></section>`
        : '';
    const off = np.src ? '' : 'disabled';
    return `<section class="npslot"><div class="row small"><b>⚔ 보구 일러스트</b><span class="dim">가로 그림 (예: 1216×832) · 채팅에 <code>/보구 ${esc(c.name)}</code></span></div>
    <div class="npprev">${pic}</div>
    <div class="row">${nobleNameHtml(c, np)}<button class="btn xs" data-np="show" ${off}>▶ 미리보기</button><button class="btn xs ghost danger" data-np="del" ${off}>지우기</button></div>
    ${dzHtml('np_dz', '보구 그림을 끌어 놓기', '클릭해서 고르기 · 끌어 놓기 · 다시 올리면 교체')}</section>`;
  }
  /* 보구 이름 칸: 전용 포텐셜이 있으면 그 이름을 보여 주기만(시트에서 고친다), 없으면 직접 적는다 */
  function nobleNameHtml(c, np) {
    const ex = nobleExcl(c);
    if (ex)
      return `<span class="npname" style="flex:1" title="시트의 전용 포텐셜 이름 — 시트에서 고치면 컷씬도 바뀐다">『${esc(ex)}』 <span class="small dim">전용 포텐셜과 연동</span></span>`;
    return `<input type="text" id="np_t" value="${esc(np.title || '')}" placeholder="보구 이름 (비우면 「보구 해방」)" style="flex:1">`;
  }
  function bindNobleSlot(md, c, key) {
    const path = noblePath(c);
    if (!path || !$('.npslot', md)) return;
    const title = () => ($('#np_t', md) ? $('#np_t', md).value.trim() : '');
    const reopen = () => {
      A().closeModal();
      openStands(key);
    };
    /* Ctrl+V 붙여넣기는 이 창의 스탠딩 칸 몫 — 보구 칸은 끌어 놓기 · 클릭만 (bindDz 가 붙여넣기를 따로 잡지 않게) */
    md._dzPaste = 1;
    bindDz(md, '#np_dz', async fs => {
      const src = await upImg(fs[0], 'np_' + c.id);
      await A().set([...path, 'np'], { src, title: title() });
      A().toast('보구 그림을 넣었다');
      reopen();
    });
    if ($('#np_t', md))
      $('#np_t', md).onchange = () => {
        if (nobleOf(c)) A().set([...path, 'np', 'title'], title());
      };
    md.querySelectorAll('[data-np]').forEach(
      b =>
        (b.onclick = async () => {
          const np = nobleOf(c);
          if (!np) return;
          if (b.dataset.np === 'show') return window.OM_CUTIN && window.OM_CUTIN.npLocal(nobleCut(c, np));
          if (!(await askOk(`「${c.name}」 의 보구 그림을 지울까?`, '지운다'))) return;
          await A().set([...path, 'np'], null);
          reopen();
        })
    );
  }
  /* /보구 이름 — 보구 그림이 있는 포켓몬 · 관계도 인물 · PC 중 이름이 같은 것(없으면 이름이 들어 있는 것). 이름을 안 쓰면 지금 화자.
     플레이어는 제 자리의 PC 와 그 포켓몬만, GM 은 누구든 */
  function nobleFind(name) {
    const S = A().ST.state;
    const keys = [
      ...Object.keys((S.roster || {}).mons || {}).map(id => 'pm:' + id),
      ...Object.values((S.graph || {}).nodes || {}).map(n => 'npc:' + n.name),
      ...Object.keys((S.roster || {}).trainers || {})
    ];
    const has = keys.map(charOf).filter(c => c && nobleOf(c));
    return has.find(c => c.name === name) || has.find(c => String(c.name).includes(name)) || null;
  }
  function nobleFire(name) {
    const ST = A().ST;
    const c = name ? nobleFind(name) : speakerChar();
    if (!c)
      return A().toast(
        name ? `보구 그림이 있는 「${name}」 이(가) 없다 — 「✎ 표정」 창 맨 아래 보구 칸에서 넣어 줘` : '누구의 보구인지 — /보구 이름'
      );
    const np = nobleOf(c);
    if (!np) return A().toast(`「${c.name}」 의 보구 그림이 없다 — 「✎ 표정」 창 맨 아래 보구 칸에서 넣어 줘`);
    const mine = !!ST.seat && (c.id === ST.seat || c.tid === ST.seat);
    if (!gm() && !mine) return A().toast('보구 연출은 그 마스터나 GM 만');
    window.OM_CUTIN.np(nobleCut(c, np));
  }
  const STAND_KINDS = [
    ['', '모양 자동'],
    ['stand', '스탠딩'],
    ['portrait', '초상']
  ];
  const kindSel = (attr, v) =>
    `<select ${attr}>${STAND_KINDS.map(([k, n]) => `<option value="${k}" ${(v || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  /* 표정 · 스탠딩 창의 카드 한 장. edit = {cur 목록, act 지금 표정, canUse, canEdit} */
  function standCardHtml(edit, s, i, { attr, tools }) {
    return `<div class="stxc ${i === edit.act ? 'on' : ''}" ${attr}>
    <div class="stxp" data-ofpic ${edit.canUse ? `data-st="use" data-i="${i}" title="눌러서 이 표정으로"` : ''}>${s.src ? `<img src="${esc(s.src)}" alt="" loading="lazy">` : '<span class="small dim">그림 없음</span>'}${i === edit.act ? '<span class="stxon">사용 중</span>' : ''}${s.kind ? `<span class="stxk">${s.kind === 'stand' ? '스탠딩' : '초상'}</span>` : ''}</div>${tools}
    ${
      edit.canEdit
        ? `<div class="stxf"><input type="text" class="stxl" data-sl="${i}" value="${esc(s.label || '')}" placeholder="라벨"><input type="number" class="n stxn" data-sp="${i}" value="${+s.point || 0}" title="보정 — 위로 올릴 px (음수면 내림)"><input type="number" class="n stxn" data-swa="${i}" value="${+s.waist || ''}" min="30" max="80" placeholder="허리%" title="상반신(방 설정)일 때 이 그림의 허리 높이 % — 그림 맨 위에서 허리까지. 비우면 방 설정 값"></div>
    <div class="stxf">${kindSel(`data-stk="${i}"`, s.kind)}<label class="btn xs ghost" title="그림만 바꾸기">교체<input type="file" accept="image/*" data-srep="${i}" hidden></label><button class="btn xs ghost danger" data-st="del" data-i="${i}" title="지우기">×</button></div>`
        : `<div class="stxf"><b class="stxb">${esc(s.label || '기본')}</b></div>`
    }</div>`;
  }
  const standState = edit => ({ stands: edit.cur, active: edit.act });
  function standSet(edit, next) {
    edit.cur = next.stands;
    edit.act = next.active;
  }
  /* 카드 묶음. 고칠 수 있으면 순서 · 복장 단추까지, 고르기만 하면 복장 탭만 (js/stands.js) */
  function standBodyHtml(edit) {
    const SO = window.OM_STANDS;
    const state = standState(edit);
    if (!edit.cur.length) return '<div class="empty small">아직 스탠딩이 없다 — 시트 그림(초상)을 쓴다</div>';
    if (!edit.canEdit) {
      const cards = edit.cur.map((s, i) => standCardHtml(edit, s, i, { attr: SO.itemAttr(edit.cur, edit.act, i), tools: '' }));
      return `<div data-offilter>${SO.filterBar(edit.cur, edit.act)}<div class="stxg">${cards.join('')}</div></div>`;
    }
    const card = (s, i) => standCardHtml(edit, s, i, { attr: SO.cardAttr(edit.key, state, i), tools: SO.tools(edit.key, state, i) });
    return `${SO.bar(edit.key, state)}<div class="stxg">${SO.grid(edit.key, state, card)}</div>`;
  }
  /* 창을 닫았다 열지 않고 카드 묶음만 다시 그린다 — 보던 자리가 그대로이게 */
  function standRedraw(md, edit) {
    $('#st_body', md).innerHTML = standBodyHtml(edit);
    $('#st_count', md).textContent = `${edit.cur.length}장`;
    bindStandCards(md, edit);
  }
  function bindStandOrder(md, edit) {
    window.OM_STANDS.bind($('#st_body', md), {
      key: edit.key,
      get: () => standState(edit),
      set: next => {
        standSet(edit, next);
        edit.save(true);
      },
      redraw: () => standRedraw(md, edit),
      toast: t => A().toast(t)
    });
  }
  /* 새 그림 한 장: 보고 있는 복장으로. 같은 이름이 있어 그림만 바꿨으면 true */
  function standAdd(edit, item) {
    const state = standState(edit);
    const next = window.OM_STANDS.put(state, item, window.OM_STANDS.uploadTo(edit.key, state));
    standSet(edit, next);
    return next.rep;
  }
  /* 카드마다의 칸 · 단추: 이름 · 보정 · 허리 · 모양 · 교체 · 이 표정으로 · 지우기 · 주소로 추가 */
  function bindStandCards(md, edit) {
    md.querySelectorAll('[data-sl]').forEach(
      inp =>
        (inp.onchange = () => {
          const i = +inp.dataset.sl;
          edit.cur[i] = Object.assign({}, edit.cur[i], { label: inp.value.trim() || '기본' });
          edit.save(false);
        })
    );
    md.querySelectorAll('[data-sp]').forEach(
      inp =>
        (inp.onchange = () => {
          const i = +inp.dataset.sp;
          edit.cur[i] = Object.assign({}, edit.cur[i], { point: +inp.value || 0 });
          edit.save(false);
        })
    );
    md.querySelectorAll('[data-swa]').forEach(
      inp =>
        (inp.onchange = () => {
          const i = +inp.dataset.swa;
          const w = Math.round(+inp.value || 0);
          const o = Object.assign({}, edit.cur[i]);
          if (w >= 30 && w <= 80) o.waist = w;
          else delete o.waist;
          edit.cur[i] = o;
          edit.save(false);
        })
    );
    md.querySelectorAll('[data-stk]').forEach(
      sel =>
        (sel.onchange = () => {
          const i = +sel.dataset.stk;
          const s = Object.assign({}, edit.cur[i]);
          if (sel.value) s.kind = sel.value;
          else delete s.kind;
          edit.cur[i] = s;
          edit.save(true);
        })
    );
    md.querySelectorAll('[data-srep]').forEach(
      fi =>
        (fi.onchange = async () => {
          const i = +fi.dataset.srep,
            f = fi.files[0];
          if (!f) return;
          A().toast('올리는 중…');
          try {
            const url = await edit.upOne(f);
            edit.cur[i] = Object.assign({}, edit.cur[i], { src: url });
            await edit.save(true);
          } catch (e) {
            A().toast(e.message);
          }
        })
    );
    md.querySelectorAll('[data-st]').forEach(
      b =>
        (b.onclick = async () => {
          const k = b.dataset.st;
          const i = +b.dataset.i;
          if (k === 'use') {
            edit.act = i;
            return edit.save(true);
          }
          if (k === 'del') {
            if (!confirm(`「${edit.cur[i].label || '기본'}」 스탠딩을 지울까?`)) return;
            standSet(edit, window.OM_STANDS.remove(standState(edit), i));
            return edit.save(true);
          }
          if (k === 'add') {
            const u = $('#st_u', md).value.trim();
            if (!u) return A().toast('그림 주소가 필요해');
            const kd = $('#st_k', md).value;
            standAdd(
              edit,
              Object.assign({ label: $('#st_l', md).value.trim() || stLabel(u.split('?')[0]) || '기본', src: u, point: 0 }, kd ? { kind: kd } : {})
            );
            edit.act = edit.cur.findIndex(s => s.src === u);
            $('#st_l', md).value = $('#st_u', md).value = '';
            return edit.save(true);
          }
        })
    );
  }
  function openStands(key) {
    const c = charOf(key);
    if (!c) return A().toast('그 인물이 없다');
    const ST = A().ST;
    /* 12-13 (웹툴 피드백) 시노비 닌자(kind 'sg'): 스탠딩은 세션 노트 닌자 시트에서 올리므로 여기서는 고르기만 — GM 과 그 닌자 자리의 PL.
      그림 목록은 「노트에서 다시 받기」(sg_room pullStands)로 새로 받는다 */
    const sgNin = c.kind === 'sg';
    const canEdit = !sgNin && (gm() || (c.kind === 'pc' && c.id === ST.seat) || (c.kind === 'pm' && c.tid === ST.seat));
    const canUse = canEdit || (sgNin && (gm() || c.id === ST.seat));
    const act = portOn(c) ? PORT_IDX : Math.max(0, Math.min(c.active || 0, c.stands.length - 1));
    const edit = { key: c.key, cur: c.stands.map(s => Object.assign({}, s)), act, canUse, canEdit };
    window.OM_STANDS.forget(edit.key);
    const md = A()
      .openModal(`<div class="mhead"><h2>${esc(c.name)} — 표정·스탠딩</h2><span class="sp"></span><span class="tag" id="st_count">${edit.cur.length}장</span><button class="btn ghost" data-x>닫기</button></div>${c.kind === 'gm' ? `<div class="row small dim" style="margin:-4px 0 8px">GM 도 스탠딩을 쓴다 — 「GM」으로 따옴표 대사("…")를 칠 때 무대에 서고, 따옴표 없는 지문은 그대로 나레이션.<span class="sp"></span><button class="btn xs ghost" data-gmimg>칩·로그 그림</button></div>${gm() ? gmProfRow(c) : ''}` : ''}
   ${
     canEdit
       ? `<div class="stdz" id="st_dz"><div class="stdzt"><b>그림을 여기로 끌어 놓기</b><span class="small dim">여러 장·폴더째로 된다 · 파일 이름이 라벨 · 같은 라벨은 그림만 바뀐다 · 보고 있는 복장에 들어간다 · Ctrl+V 로 붙여넣기도</span></div>
    <div class="row stdzb"><label class="btn sm pri">파일 고르기<input type="file" accept="image/*" multiple id="st_f" hidden></label><label class="btn sm">폴더 올리기<input type="file" webkitdirectory directory multiple id="st_d" hidden></label><span class="sp"></span>${kindSel('id="st_k" title="새로 올리는 그림의 모양"', '')}</div>
    <div class="stprog" id="st_pg" hidden><i></i><span></span></div></div>`
       : ''
   }
   ${canEdit ? `<div class="row stscale"><b>스탠딩 크기</b><input type="range" id="st_sc" min="40" max="200" step="5" value="${c.scale || 100}" style="flex:1"><b id="st_sc_v">${c.scale || 100}%</b><button class="btn xs ghost" id="st_sc0">원래대로</button></div><div class="small dim" style="margin:-4px 0 8px">이 인물의 모든 표정에 같이 적용 · 발밑 기준 · 움직이면 무대에 바로 보이고 손을 떼면 저장</div>` : ''}
   ${sgNin && canUse ? `<div class="row small dim" style="margin:-4px 0 8px">스탠딩은 세션 노트 시트(고치기 → 「스탠딩」)에서 올려요. 올린 뒤 받아 오기<span class="sp"></span><button class="btn xs" data-stpull>노트에서 다시 받기</button></div>` : ''}
   <div id="st_body">${standBodyHtml(edit)}</div>
   ${nobleSlotHtml(c, canEdit)}
   ${canEdit ? `<details class="stmore"><summary>그림 주소로 추가</summary><div class="row"><input type="text" id="st_l" placeholder="라벨" style="width:120px"><input type="text" id="st_u" placeholder="그림 주소 (투명 PNG 전신 권장)" style="flex:1"><button class="btn sm" data-st="add">추가</button></div></details>` : ''}
   <details class="stmore"><summary>도움말</summary><div class="small dim">채팅할 때 「사용 중」인 스탠딩이 무대에 선다. 없으면 초상(시트 그림)을 쓴다. 그림을 누르면 그 표정으로 바뀌고, 채팅에서 <code>/s 라벨</code> 로도 바꿀 수 있다. 순서는 그림을 끌거나 ◀ ▶ 로. 복장은 「복장 편집」에서 마음대로 만들고, 나눠 두면 채팅에서는 지금 복장의 표정만 나온다 — 갈아입기는 <code>@복장 이름</code>, 다른 복장의 표정은 <code>@복장 표정</code>. 숫자 칸은 보정 — 위로 올릴 px (음수면 내림). 모양: 「스탠딩」은 틀 없이 전신으로, 「초상」은 네모 틀 안에 선다 (「자동」은 그림 비율로 정한다).</div></details>`);
    md.classList.add('stmodal2');
    if (canEdit) bindNobleSlot(md, c, key);
    if (sgNin && canUse)
      md.querySelectorAll('[data-st="use"]').forEach(
        b =>
          (b.onclick = async () => {
            await setStandIdx(c, +b.dataset.i);
            A().closeModal();
            openStands(key);
          })
      );
    {
      const pull = $('[data-stpull]', md);
      if (pull)
        pull.onclick = async () => {
          const n = await window[R().sys === 'kg' ? 'OM_KG_UI' : 'OM_SG_UI'].pullStands(c.id).catch(e => (A().toast(e.message), null));
          if (n == null) return;
          A().toast(n < 0 ? '세션 노트에 이 시트가 없어요' : `스탠딩 ${n}장을 받았어요`);
          A().closeModal();
          openStands(key);
        };
    }
    {
      const gi = $('[data-gmimg]', md);
      if (gi)
        gi.onclick = () => {
          A().closeModal();
          openGmImg(c.id);
        };
    }
    {
      const gp = $('[data-gmprof]', md);
      if (gp)
        gp.onclick = async () => {
          const n = A().ST.gmNick;
          if (!n) return;
          const how = gp.dataset.gmprof;
          if (how === 'make') {
            const g = R().gmSt || {};
            if (
              !(await A().set(['rp', 'gmProf', n], {
                img: gmImg() || null,
                stands: (g.stands || []).map(x => Object.assign({}, x)),
                standActive: g.standActive || 0,
                standScale: g.standScale || null
              }))
            )
              return;
            A().toast(`「${n}」 전용 프로필을 만들었다 — 지금부터 고치는 건 이 닉에만`);
            A().closeModal();
            A().renderScene();
            openStands('gm@' + n);
          } else if (how === 'drop') {
            if (!(await askOk(`「${n}」 전용 프로필을 지우고 공용 GM 프로필로 돌아갈까?\n전용으로 올린 그림 · 스탠딩은 사라진다.`, '돌아간다')))
              return;
            if (!(await A().set(['rp', 'gmProf', n], null))) return;
            A().toast('공용 GM 프로필로 돌아갔다');
            A().closeModal();
            A().renderScene();
            openStands('gm');
          } else if (how === 'shared') {
            A().closeModal();
            openStands('gm');
          }
        };
    }
    {
      const go = $('[data-gmpgo]', md);
      if (go)
        go.onclick = () => {
          A().closeModal();
          openStands('gm@' + A().ST.gmNick);
        };
    }
    const path =
      c.kind === 'gm'
        ? gmPath(c.id)
        : c.kind === 'pc'
          ? ['roster', 'trainers', c.id]
          : c.kind === 'pm'
            ? ['roster', 'mons', c.id]
            : ['graph', 'nodes', c.id];
    const okPath = () => {
      if (c.kind !== 'pc' && c.kind !== 'pm' && !c.id) {
        A().toast('관계도에 없는 인물이다 — 관계도에 먼저 넣어 줘');
        return false;
      }
      return true;
    };
    const save = async re => {
      if (!okPath()) return;
      if (edit.act !== PORT_IDX) edit.act = Math.max(0, Math.min(edit.act, edit.cur.length - 1));
      if (re) standRedraw(md, edit);
      await A().set([...path, 'stands'], edit.cur.slice());
      await setStandIdx(c, edit.act);
    };
    const upOne = f =>
      DBS().uploadImage(`rooms/${ST.room}/st_${c.kind}_${c.id || c.name}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, f);
    Object.assign(edit, { save, upOne });
    let busy = false;
    const addFiles = async files => {
      if (!canEdit || busy) return;
      files = files
        .filter(isImg)
        .sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, 'ko', { numeric: true }));
      if (!files.length) return A().toast('그림 파일이 없다');
      if (!okPath()) return;
      busy = true;
      const pg = $('#st_pg', md),
        bar = pg.querySelector('i'),
        txt = pg.querySelector('span');
      pg.hidden = false;
      const kd = $('#st_k', md).value;
      const urls = new Array(files.length);
      let done = 0,
        fail = 0,
        nx = 0;
      const tick = () => {
        bar.style.width = (done / files.length) * 100 + '%';
        txt.textContent = `올리는 중 ${done}/${files.length}${fail ? ` · 실패 ${fail}` : ''}`;
      };
      tick();
      const worker = async () => {
        while (nx < files.length) {
          const k = nx++;
          try {
            urls[k] = await upOne(files[k]);
          } catch (e) {
            fail++;
            A().toast(e.message);
          }
          done++;
          tick();
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      let add = 0,
        rep = 0;
      files.forEach((f, k) => {
        const url = urls[k];
        if (!url) return;
        const item = Object.assign({ label: stLabel(f.name), src: url, point: 0 }, kd ? { kind: kd } : {});
        if (standAdd(edit, item)) rep++;
        else add++;
      });
      busy = false;
      pg.hidden = true;
      if (!add && !rep) return;
      await save(true);
      A().toast(`스탠딩 ${add}장 추가${rep ? ` · ${rep}장 교체` : ''}${fail ? ` · ${fail}장 실패` : ''}`);
      return true;
    };
    if (canEdit) {
      const dz = $('#st_dz', md);
      dzInbox(dz, addFiles);
      let depth = 0;
      md.addEventListener('dragenter', e => {
        if (![...e.dataTransfer.types].includes('Files')) return;
        e.preventDefault();
        depth++;
        dz.classList.add('over');
      });
      md.addEventListener('dragover', e => {
        if ([...e.dataTransfer.types].includes('Files')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      });
      md.addEventListener('dragleave', () => {
        if (--depth <= 0) {
          depth = 0;
          dz.classList.remove('over');
        }
      });
      md.addEventListener('drop', async e => {
        e.preventDefault();
        depth = 0;
        dz.classList.remove('over');
        addFiles(await dropImgs(e.dataTransfer));
      });
      $('#st_f', md).onchange = e => addFiles([...e.target.files]);
      $('#st_d', md).onchange = e => addFiles([...e.target.files]);
      const onPaste = e => {
        if (!md.isConnected) return document.removeEventListener('paste', onPaste);
        const fs = [...((e.clipboardData || {}).files || [])].filter(isImg);
        if (!fs.length) return;
        e.preventDefault();
        addFiles(
          fs.map((f, k) => new File([f], f.name && f.name !== 'image.png' ? f.name : `붙여넣기${edit.cur.length + k + 1}.png`, { type: f.type }))
        );
      };
      document.addEventListener('paste', onPaste);
      {
        const sc = $('#st_sc', md),
          sv = $('#st_sc_v', md);
        const live = v => {
          sv.textContent = v + '%';
          document.querySelectorAll('#stands .stand').forEach(ch => {
            if (ch.dataset.key === c.key) {
              const im = ch.querySelector('img');
              if (im) standTf(im, /scaleX\(-1\)/.test(im.style.transform), v);
            }
          });
        };
        const put = async v => {
          if (!okPath()) return;
          await A().set([...path, 'standScale'], +v === 100 ? null : +v);
        };
        sc.oninput = () => live(+sc.value);
        sc.onchange = () => put(+sc.value);
        $('#st_sc0', md).onclick = () => {
          sc.value = 100;
          live(100);
          put(100);
        };
      }
      bindStandCards(md, edit);
      bindStandOrder(md, edit);
    }
  }
  function openMyStand() {
    const ST = A().ST;
    if (gm()) {
      const chars = [
        { key: 'gm', name: 'GM' },
        ...Object.keys(gmProfs())
          .filter(n => gmProfs()[n])
          .map(n => ({ key: 'gm@' + n, name: 'GM · ' + n })),
        ...Object.values((ST.state.roster || {}).trainers || {}).map(t => ({ key: t.id, name: t.name })),
        ...Object.entries((ST.state.battle || {}).trainers || {})
          .filter(([, t]) => t && (t.sg || t.kg))
          .map(([id, t]) => ({ key: id, name: t.name + (t.sg ? ' (닌자)' : '') })),
        ...Object.values((ST.state.graph || {}).nodes || {}).map(n => ({ key: 'npc:' + n.name, name: n.name + ' (NPC)' }))
      ];
      const md = A().openModal(
        `<div class="mhead"><h2>표정·스탠딩</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="row"><select id="gsc2" style="flex:1">${chars.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('')}</select><button class="btn sm pri" id="gsc2ok">열기</button></div>`
      );
      $('#gsc2ok', md).onclick = () => openStands($('#gsc2', md).value);
      return;
    }
    if (!ST.seat) return A().toast('자리에 앉아야 한다');
    openStands(ST.seat);
  }
  /* 채팅 /s 라벨 */
  async function setMyStand(label) {
    const ST = A().ST;
    if (ST.role === 'gm') return A().toast('GM 은 콘솔 → 무대·스탠딩에서 바꿔');
    const c = charOf(ST.seat);
    if (!c) return;
    const i = standIdxByLabel(c, label);
    if (i < 0) return A().toast('그런 표정이 없다: ' + c.stands.map(window.OM_STANDS.nameOf).join(', '));
    await setStandIdx(c, i);
    A().toast(`표정: ${label}`);
  }
  /* 12-09 망령 「표정 감정표현 기능도 쓰기 쉽게」: 아컴호러 탁자의 매트에 표정 · 감정 단추 줄이 있다(망캄호러 room/view.js moodBar).
     그 줄이 읽고 누르는 것 셋 — 화자의 표정 목록 · 표정 바꾸기 · 대사 없는 감정 연출. 연출은 방 신호(emo)로 모두에게 가고, 배틀 화면에서는 대사창에 뜬다(bsayEmote) */
  function standsOfKey(key) {
    const c = charOf(key);
    /* 12-09 09:06 망령 「표정은 등록된 것만 나오게」: 그림이 없는 표정 칸은 null 로 준다(차례 번호는 그대로 — 탁자가 건너뛴다) */
    if (!c) return { labels: [], active: 0 };
    /* 12-27: 다른 복장의 표정은 복장까지 붙인 이름으로 */
    const SO = window.OM_STANDS;
    const now = SO.outfitOf(c.stands[c.active]);
    const nameHere = stand => (SO.outfitOf(stand) === now ? stand.label || '' : SO.nameOf(stand));
    return { labels: c.stands.map(stand => (stand.src ? nameHere(stand) : null)), active: c.active };
  }
  async function standSetKey(key, index) {
    const c = charOf(key);
    if (!c || !c.stands[index]) return;
    await setStandIdx(c, index);
    markRp(c, { lab: window.OM_STANDS.nameOf(c.stands[index]) });
  }
  function emoteKey(key, em) {
    const c = charOf(key);
    if (!c || !window.OM_EMO || !window.OM_EMO.E[em]) return;
    bsayEmote({ key, em });
    try {
      DBS().broadcast({ t: 'emo', key, em, at: Date.now() });
    } catch (e) {}
    markRp(c, { em });
  }
  /* 대사 없는 감정 연출을 배틀 대사창에: 감정 이름을 지문처럼 적은 짧은 대사칸 + 스탠딩의 움직임 · 아이콘 */
  function bsayEmote(p) {
    const e = window.OM_EMO && window.OM_EMO.E[p.em];
    if (!e || !p.key) return;
    battleSay({ kind: 'chat', who: '', data: { t: `*${e.ko}*`, k: p.key, em: p.em } });
  }

