  /* ── 조각 05_cast.js — 인물 관리 창 ── */
  /* ----- 10-24 망령: 인물 관리 창 — 화자로 쓰는 모든 개체(인물 · PC · 포켓몬)를 카드로 한눈에 보고, 오른쪽에서 고친다 -----
    인물(NPC)은 관계도 노드(graph.nodes)에 산다: 이름 · 초상(img) · 스탠딩(stands) · 메모(note). 화자 칸의 폴더 · 숨김은 rp.spk.
    PC · 포켓몬은 시트가 원본이라 이름은 여기서 안 바꾸고, 표정 · 폴더 · 숨김 · 말하기만 */
  const PP = { q: '', f: 'all', sel: '', top: 0, more: false, draft: null, multi: new Set() };
  /* 10-24 망령: 폴더별로 접고 편다 — 접힌 폴더는 이 브라우저에 기억 */
  let PPC = {};
  try {
    PPC = JSON.parse(localStorage.getItem('om_pp_fold') || '{}') || {};
  } catch (e) {}
  const ppSaveC = () => {
    try {
      localStorage.setItem('om_pp_fold', JSON.stringify(PPC));
    } catch (e) {}
  };
  const PPK = { npc: '인물', pc: 'PC', pm: '포켓몬' };
  function ppList() {
    const C = spkConf();
    const fOf = k => Object.keys(C.folders).find(id => (C.folders[id].keys || []).includes(k)) || '';
    const g = (A().ST.state.graph || {}).nodes || {};
    return allSpeakers()
      .filter(x => x.key !== 'gm')
      .map(x => {
        const c = charOf(x.key) || {};
        const node = x.kind === 'npc' ? Object.values(g).find(n => n.name === c.name) : null;
        const fid = fOf(x.key);
        const cls = x.kind === 'pc' ? trainerCls(c.id) : '';
        return {
          key: x.key,
          kind: x.kind,
          grp: cls === 'npc' ? 'npc' : x.kind,
          tag: TRAINER_CLS[cls] || PPK[x.kind] || '',
          name: c.name || x.name,
          sub: x.kind === 'pm' ? String(x.name).replace(/^.*? · /, '') : '',
          c,
          node,
          fid,
          fname: fid ? (C.folders[fid] || {}).name : '',
          hid: !!C.hidden[x.key]
        };
      });
  }
  async function ppMoveFolder(key, fid) {
    const C = spkConf();
    C.order = C.order.filter(x => x !== key);
    for (const f of Object.values(C.folders)) f.keys = (f.keys || []).filter(x => x !== key);
    if (fid && C.folders[fid]) C.folders[fid].keys.push(key);
    else C.order.push(key);
    await saveSpk(C);
  }
  async function ppNewFolder() {
    const name = prompt('새 폴더 이름', '새 폴더');
    if (name == null || !name.trim()) return '';
    const C = spkConf();
    const id = 'f' + Date.now().toString(36);
    C.folders[id] = { name: name.trim(), keys: [] };
    C.order.push('f:' + id);
    await saveSpk(C);
    return id;
  }
  function ppFolderSel(id, cur) {
    const C = spkConf();
    return `<select id="${id}"><option value="">폴더 없음</option>${Object.entries(C.folders)
      .map(([k, f]) => `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>📁 ${esc(f.name)}</option>`)
      .join('')}<option value="__new">＋ 새 폴더…</option></select>`;
  }
  const ppThumb = (src, cls, txt) =>
    `<i class="${cls || 'ppth'}${src ? '' : ' noimg'}" style="${src ? `background-image:url('${cssu(src)}')` : ''}">${src ? '' : esc([...(txt || '')].slice(0, 2).join(''))}</i>`;
  /* 10-25 망령: 폴더 머리에 ✎ 이름 · 🗑 지우기, 머리를 끌어 순서 바꾸기. 빈 폴더 · 「폴더 없음」도 끌어 놓을 자리로 보인다 */
  function ppGroups(vis, card, showEmpty) {
    const C = spkConf();
    const ids = [];
    for (const k of C.order || []) if (String(k).startsWith('f:') && C.folders[k.slice(2)]) ids.push(k.slice(2));
    for (const id of Object.keys(C.folders)) if (!ids.includes(id)) ids.push(id);
    ids.push('');
    if (!vis.length && !showEmpty) return '';
    const q = PP.q.trim();
    return ids
      .map(id => {
        const xs = vis.filter(x => (x.fid || '') === id);
        if (!xs.length && !(showEmpty && (id || ids.length > 1))) return '';
        const shut = !q && PPC[id] && xs.length;
        const nm = id ? (C.folders[id] || {}).name || '' : '';
        return `<div class="ppgrp${shut ? ' shut' : ''}${xs.length ? '' : ' empty'}" data-ppg="${esc(id)}"><div class="ppghr"${id ? ` draggable="true" data-ppfd="${esc(id)}" title="끌어서 폴더 순서 바꾸기"` : ''}><button type="button" class="ppgh" data-ppgh><span class="ppar">▾</span> ${id ? '📁 <span class="ppfn">' + esc(nm) + '</span>' + ((C.folders[id] || {}).hid ? ' <em class="pphid" title="화자 정리에서 폴더째 숨김">숨김</em>' : '') : '📂 폴더 없음'} <small>${xs.length}</small></button>${id ? `<span class="ppgact"><button type="button" data-ppren="${esc(id)}" title="폴더 이름 바꾸기">✎</button><button type="button" data-ppfdel="${esc(id)}" title="폴더 지우기 (안의 인물은 「폴더 없음」으로)">🗑</button></span>` : ''}</div><div class="ppgc">${xs.map(card).join('') || '<div class="ppdrop">여기로 카드를 끌어 놓는다</div>'}</div></div>`;
      })
      .join('');
  }
  async function ppMoveMany(keys, fid) {
    const C = spkConf();
    for (const key of keys) {
      C.order = C.order.filter(x => x !== key);
      for (const f of Object.values(C.folders)) f.keys = (f.keys || []).filter(x => x !== key);
      if (fid && C.folders[fid]) C.folders[fid].keys.push(key);
      else C.order.push(key);
    }
    await saveSpk(C);
  }
  function openPeople(sel) {
    if (!gm()) return A().toast('인물 관리는 GM 만');
    if (sel !== undefined) PP.sel = sel;
    const L = ppList();
    const q = PP.q.trim().toLowerCase();
    const cnt = { all: L.length, npc: 0, pc: 0, pm: 0, hid: 0 };
    L.forEach(x => {
      cnt[x.grp] = (cnt[x.grp] || 0) + 1;
      if (x.hid) cnt.hid++;
    });
    const vis = L.filter(
      x =>
        (PP.f === 'all' ? true : PP.f === 'hid' ? x.hid : x.grp === PP.f) &&
        (!q || x.name.toLowerCase().includes(q) || x.sub.toLowerCase().includes(q) || (x.fname || '').toLowerCase().includes(q))
    );
    if (PP.sel && PP.sel !== 'new' && !L.some(x => x.key === PP.sel)) PP.sel = '';
    const card = x => {
      const av = x.c.img || '';
      const st = (x.c.stands || []).length;
      return `<div role="button" tabindex="0" draggable="true" class="ppc ${PP.sel === x.key ? 'on' : ''} ${x.hid ? 'hid' : ''} ${PP.multi.has(x.key) ? 'pick' : ''}" data-pp="${esc(x.key)}">${ppThumb(standSrc(x.c) || av, 'ppst', x.name)}${ppThumb(av, 'ppth', x.name)}<span class="ppn"><b>${esc(x.name)}</b><small><em class="ppk k-${x.grp}">${x.tag}</em>${[x.sub ? esc(x.sub) : '', x.fname ? '📁 ' + esc(x.fname) : '', st ? `표정 ${st}` : ''].filter(Boolean).join(' · ')}</small></span>${x.hid ? '<span class="pphid" title="화자 칸에서 숨김">🙈</span>' : ''}</div>`;
    };
    const chip = (k, n) => `<button type="button" class="chip ${PP.f === k ? 'on' : ''}" data-ppf="${k}">${n} <small>${cnt[k] || 0}</small></button>`;
    const md = A()
      .openModal(`<div class="mhead"><h2>인물 관리</h2><span class="small dim pphint" style="margin-left:8px">관계도 NPC · PC · 포켓몬 — 화자로 쓰는 모두</span><span class="sp"></span><button class="btn sm pri" data-ppa="new">＋ 새 인물</button><button class="btn sm ghost" data-ppa="ntimp" title="이어진 세션 노트의 NPC · PC 시트 · 인물 항목을 이 방 인물로 — 이름 · 초상 · 스탠딩 · 표정 (다시 누르면 바뀐 그림만 덮어씀)">📓 노트에서</button><button class="btn sm ghost" data-ppa="fadd" title="새 폴더 — 카드를 끌어 넣는다">＋ 폴더</button><button class="btn sm ghost" data-ppa="spkmgr" title="화자 줄의 칩 순서 · 숨김을 칸별로 정리">화자 줄 정리</button><button class="btn ghost" data-x>닫기</button></div>
   <div class="pptool"><input type="search" id="pp_q" placeholder="이름 · 트레이너 · 폴더로 찾기" value="${esc(PP.q)}"><span class="chips">${chip('all', '전체')}${chip('npc', '인물')}${chip('pc', 'PC')}${chip('pm', '포켓몬')}${cnt.hid ? chip('hid', '숨김') : ''}</span></div>
   <div class="pphelp small dim">카드를 끌어 폴더에 놓으면 옮겨진다 · Ctrl(⌘)·Shift+클릭으로 여러 장을 골라 한꺼번에 · 폴더 머리를 끌면 순서가 바뀐다</div>
   <div class="ppwrap"><div class="ppgrid" id="pp_g">${ppGroups(vis, card, !q && PP.f === 'all') || `<div class="empty small">${L.length ? '찾는 인물이 없다' : '아직 인물이 없다 — 「＋ 새 인물」'}</div>`}</div><div class="ppdet" id="pp_d">${ppDetail(L)}</div></div>`);
    md.classList.add('wide', 'ppmodal');
    const g = $('#pp_g', md);
    g.scrollTop = PP.top || 0;
    const re = s => {
      PP.top = g.scrollTop;
      openPeople(s);
    };
    const qi = $('#pp_q', md);
    qi.oninput = () => {
      PP.q = qi.value;
      const qq = qi.value.trim().toLowerCase();
      md.querySelectorAll('.ppc').forEach(b => {
        const x = L.find(y => y.key === b.dataset.pp);
        b.style.display =
          !qq || (x && (x.name.toLowerCase().includes(qq) || x.sub.toLowerCase().includes(qq) || (x.fname || '').toLowerCase().includes(qq)))
            ? ''
            : 'none';
      });
      md.querySelectorAll('.ppgrp').forEach(gp => {
        const any = [...gp.querySelectorAll('.ppc')].some(b => b.style.display !== 'none');
        gp.style.display = any ? '' : 'none';
        gp.classList.toggle('shut', !qq && !!PPC[gp.dataset.ppg]);
      });
    };
    md.querySelectorAll('[data-ppgh]').forEach(
      b =>
        (b.onclick = () => {
          const gp = b.closest('.ppgrp');
          const f = gp.dataset.ppg;
          if (PPC[f]) delete PPC[f];
          else PPC[f] = 1;
          ppSaveC();
          gp.classList.toggle('shut', !!PPC[f]);
        })
    );
    md.querySelectorAll('[data-ppf]').forEach(
      b =>
        (b.onclick = () => {
          PP.f = b.dataset.ppf;
          re();
        })
    );
    md.querySelectorAll('[data-pp]').forEach(
      b =>
        (b.onclick = e => {
          const k = b.dataset.pp;
          if (e.ctrlKey || e.metaKey || e.shiftKey) {
            if (PP.multi.has(k)) PP.multi.delete(k);
            else PP.multi.add(k);
            b.classList.toggle('pick', PP.multi.has(k));
            ppMultiBar(md);
            return;
          }
          PP.multi.clear();
          re(k);
        })
    );
    ppDnD(md, re);
    ppMultiBar(md);
    md.querySelectorAll('[data-ppa]').forEach(
      b =>
        (b.onclick = async () => {
          if (b.dataset.ppa === 'new') {
            PP.draft = null;
            return re('new');
          }
          if (b.dataset.ppa === 'fadd') {
            const id = await ppNewFolder();
            if (id) {
              delete PPC[id];
              if (PP.multi.size) {
                await ppMoveMany([...PP.multi], id);
                PP.multi.clear();
              }
            }
            return re();
          }
          if (b.dataset.ppa === 'spkmgr') {
            A().closeModal();
            return openSpkMgr();
          }
          if (b.dataset.ppa === 'ntimp') {
            A().closeModal();
            return ppFromNotes();
          }
        })
    );
    ppBind(md, L, re);
  }
  /* 11-21 망령 「세션 노트에 트레이너가 아니더라도 NPC 를 만들어서 웹툴 인물 정리 쪽에 올릴 수 있게」: 노트 인물 → 이 방 관계도 노드(= 인물 관리 · 화자).
    표정은 노트 시트 칸(노트 전용 시트), 없으면 같은 id 의 제작기 트레이너 stands. 노트에서 공개가 아닌(GM 전용) 인물은 n.sec = 1 → GM 이 아니면 관계도에 안 보인다.
    n.ntP = '<캠페인>/<kind>:<id>' (관계도 연동의 n.nt 와 따로 — 연동이 지우지 않게). 이미 있는 이름이면 초상 · 표정만 덮어쓴다 */
  async function ppFromNotes() {
    if (!gm()) return;
    if (!window.OM_NOTES || !OM_NOTES.peopleFull) return A().toast('노트 연결 기능이 아직 안 불러졌다');
    A().toast('세션 노트 인물 읽는 중…');
    let R0 = null;
    try {
      R0 = await OM_NOTES.peopleFull();
    } catch (e) {
      return A().toast('노트를 못 읽었다: ' + (e.message || e));
    }
    if (!R0) return A().toast('이 방이 세션 노트와 이어져 있지 않다 — 위 「📓 노트」에서 먼저 이어 줘');
    const ST = A().ST;
    const trN = new Set(Object.values((ST.state.roster || {}).trainers || {}).map(t => t.name));
    const KN = { npc: 'NPC 시트', sgn: '닌자 NPC 시트', pc: 'PC 시트', ents: '인물 항목' };
    const ord = { npc: 0, sgn: 0, ents: 1, pc: 2 };
    const seen = new Set();
    const L = R0.list
      .filter(x => x.name && !trN.has(x.name))
      .sort((a, b) => ord[a.kind] - ord[b.kind] || a.name.localeCompare(b.name, 'ko'))
      .filter(x => {
        if (seen.has(x.name)) return false;
        seen.add(x.name);
        return true;
      });
    const nodeOf = nm => Object.values((ST.state.graph || {}).nodes || {}).find(n => n.kind !== 'org' && n.name === nm);
    const row = (x, i) => {
      const ex = nodeOf(x.name);
      return `<label class="ntpr" data-q="${esc(x.name.toLowerCase())}" style="display:flex;align-items:center;gap:8px;padding:5px 4px;border-bottom:1px solid var(--line,#333)"><input type="checkbox" data-ni="${i}"><i style="flex:none;width:34px;height:34px;border-radius:8px;background:#333 center top/cover no-repeat;${x.img ? `background-image:url('${cssu(x.img)}')` : ''}"></i><span style="flex:1;min-width:0"><b>${esc(x.name)}</b> <small class="dim">${KN[x.kind] || x.kind}${x.vis !== 'pub' ? ' · 🔒 GM 전용' : ''}${x.stands.length ? ' · 표정 ' + x.stands.length : ''}</small></span><small class="${ex ? '' : 'dim'}">${ex ? '이미 있음 — 덮어씀' : '새로'}</small></label>`;
    };
    const md = A().openModal(
      `<div class="mhead"><h2>📓 노트에서 인물 가져오기</h2><span class="small dim" style="margin-left:8px">「${esc(R0.camp.name || '')}」</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <p class="small dim" style="margin:0 0 8px">이름 · 초상 · 스탠딩 · 표정을 이 방 인물(관계도 NPC)로 넣는다. 표정은 노트 시트 「학생증 고치기 → 스탠딩 · 표정」에 넣은 것, 없으면 제작기 트레이너 것. 🔒 GM 전용은 플레이어 관계도에 안 보인다.</p>
   <div class="row" style="gap:6px;margin-bottom:6px"><input id="ntq" type="search" placeholder="이름 찾기" style="flex:1"><button class="btn xs ghost" id="ntall">보이는 것 모두</button><button class="btn xs ghost" id="ntnone">모두 풀기</button></div>
   <div id="ntl" style="max-height:52vh;overflow:auto">${L.length ? L.map(row).join('') : '<div class="empty small">노트에 인물이 없다</div>'}</div>
   <div class="row" style="margin-top:10px;gap:6px"><span class="small dim">폴더</span>${ppFolderSel('ntf', '').replace('<option value="">폴더 없음</option>', '<option value="__auto" selected>자동 — NPC · 트레이너 / NPC · 민간인</option><option value="">폴더 없음</option>')}<span class="sp"></span><span class="small dim" id="ntn">0명</span><button class="btn pri" id="ntok">가져오기</button></div>`,
      'ntpm'
    );
    const cnt = () => {
      $('#ntn', md).textContent = md.querySelectorAll('[data-ni]:checked').length + '명';
    };
    md.addEventListener('change', e => {
      if (e.target.dataset && e.target.dataset.ni != null) cnt();
    });
    $('#ntq', md).oninput = () => {
      const q = $('#ntq', md).value.trim().toLowerCase();
      md.querySelectorAll('.ntpr').forEach(r => (r.style.display = !q || r.dataset.q.includes(q) ? 'flex' : 'none'));
    };
    $('#ntall', md).onclick = () => {
      md.querySelectorAll('.ntpr').forEach(r => {
        if (r.style.display !== 'none') r.querySelector('input').checked = true;
      });
      cnt();
    };
    $('#ntnone', md).onclick = () => {
      md.querySelectorAll('[data-ni]').forEach(c => (c.checked = false));
      cnt();
    };
    {
      const fs = $('#ntf', md);
      if (fs)
        fs.onchange = async () => {
          if (fs.value === '__new') {
            const id = await ppNewFolder();
            fs.outerHTML = ppFolderSel('ntf', id || '');
          }
        };
    }
    $('#ntok', md).onclick = async () => {
      const pick = [...md.querySelectorAll('[data-ni]:checked')].map(c => L[+c.dataset.ni]);
      if (!pick.length) return A().toast('가져올 인물을 골라 줘');
      const b = $('#ntok', md);
      b.disabled = true;
      b.textContent = '가져오는 중…';
      const fv = (($('#ntf', md) || {}).value || '').replace('__new', '');
      const auto = fv === '__auto';
      const fid = auto ? '' : fv;
      const nodes = (ST.state.graph || {}).nodes || {};
      let i = Object.keys(nodes).length,
        add = 0,
        upd = 0;
      const ops = [],
        keys = [],
        kTr = [],
        kCv = [];
      for (const x of pick) {
        let st = x.stands,
          sa = x.standActive,
          img = x.img;
        let isTr = false;
        if (x.kind !== 'ents') {
          const m = await OM_NOTES.mkStands(x.id);
          if (m) {
            isTr = true;
            if (!st.length) {
              st = m.stands;
              sa = m.standActive;
            }
            img = img || m.img;
          }
        }
        /* 11-21 망령 「NPC도 트레이너/민간인 폴더로 구분」: 자동 = 제작기 트레이너가 있으면 「NPC · 트레이너」, 없으면 「NPC · 민간인」 (PC 시트는 폴더 그대로) */
        if (auto && x.kind !== 'pc') (isTr ? kTr : kCv).push('npc:' + x.name);
        st = st.map(s =>
          Object.assign(
            { label: String(s.label || '기본').slice(0, 40) || '기본', src: s.src, point: +s.point || 0 },
            s.kind ? { kind: s.kind } : {},
            window.OM_STANDS.extra(s)
          )
        );
        sa = Math.max(0, Math.min(st.length - 1, sa || 0));
        const ntP = R0.camp.id + '/' + x.key;
        const ex = nodeOf(x.name);
        if (ex) {
          const nn = Object.assign({}, ex, { ntP });
          if (img) nn.img = img;
          if (st.length) {
            nn.stands = st;
            nn.standActive = sa;
          }
          if (x.vis !== 'pub' && !ex.nt) nn.sec = 1;
          const d = A().diffOps(['graph', 'nodes', ex.id], ex, nn, 1);
          if (d.length) {
            ops.push(...d);
            upd++;
          }
        } else {
          const id = 'n' + Date.now().toString(36) + add.toString(36);
          const kind = ['pc', 'guest', 'pvp', 'npc'].includes(x.cls) ? x.cls : x.kind === 'pc' ? 'pc' : 'npc';
          ops.push([
            ['graph', 'nodes', id],
            Object.assign(
              {
                id,
                name: x.name,
                kind,
                img: img || '',
                note: x.note || '',
                x: 120 + (i % 6) * 140,
                y: 120 + Math.floor(i / 6) * 140,
                stands: st,
                standActive: sa,
                ntP
              },
              x.vis !== 'pub' ? { sec: 1 } : {}
            )
          ]);
          i++;
          add++;
        }
        keys.push('npc:' + x.name);
      }
      if (ops.length) await A().setMany(ops);
      if (fid) await ppMoveMany(keys, fid);
      if (auto && (kTr.length || kCv.length)) {
        const C = spkConf();
        const fOf = nm => {
          let id = Object.keys(C.folders).find(k => (C.folders[k] || {}).name === nm);
          if (!id) {
            id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
            C.folders[id] = { name: nm, keys: [] };
            C.order.push('f:' + id);
          }
          return id;
        };
        const fT = kTr.length ? fOf('NPC · 트레이너') : '',
          fC = kCv.length ? fOf('NPC · 민간인') : '';
        await saveSpk(C);
        if (fT) await ppMoveMany(kTr, fT);
        if (fC) await ppMoveMany(kCv, fC);
      }
      A().closeModal();
      A().toast(`노트에서 ${add}명 새로 · ${upd}명 덮어씀${pick.length - add - upd > 0 ? ` · ${pick.length - add - upd}명은 바뀐 것 없음` : ''}`);
      if (add + upd) A().sysLog(`인물: 세션 노트 「${R0.camp.name || ''}」에서 ${add + upd}명 가져옴`);
      openPeople();
    };
  }
  /* 여러 장 골랐을 때 아래 띠 — 폴더로 옮기기 · 고르기 풀기 */
  function ppMultiBar(md) {
    let bar = $('.ppmulti', md);
    const n = PP.multi.size;
    if (!n) {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'ppmulti';
      $('.ppwrap', md).before(bar);
    }
    bar.innerHTML = `<b>${n}장 고름</b><span class="small dim">폴더에 끌어 놓거나 고른다</span>${ppFolderSel('pp_mf', '').replace('<option value="">폴더 없음</option>', '<option value="" disabled selected>폴더로 옮기기…</option><option value="__none">폴더 없음</option>')}<span class="sp"></span><button class="btn xs ghost" data-ppmx>고르기 풀기</button>`;
    $('[data-ppmx]', bar).onclick = () => {
      PP.multi.clear();
      md.querySelectorAll('.ppc.pick').forEach(c => c.classList.remove('pick'));
      ppMultiBar(md);
    };
    const sel = $('#pp_mf', bar);
    sel.onchange = async () => {
      let fid = sel.value;
      if (fid === '__new') {
        fid = await ppNewFolder();
        if (!fid) return;
      }
      const keys = [...PP.multi];
      PP.multi.clear();
      await ppMoveMany(keys, fid === '__none' ? '' : fid);
      A().toast(`${keys.length}장을 옮겼다`);
      const g = $('#pp_g', md);
      PP.top = g ? g.scrollTop : 0;
      openPeople();
    };
  }
  /* 끌어 놓기: 카드 → 폴더(빈 폴더 · 폴더 없음 포함), 폴더 머리 → 다른 폴더 머리(순서) · 머리 ✎ 이름 · 🗑 지우기 */
  function ppDnD(md, re) {
    let drag = null;
    md.querySelectorAll('.ppc[data-pp]').forEach(c => {
      c.addEventListener('dragstart', e => {
        const k = c.dataset.pp;
        const keys = PP.multi.has(k) ? [...PP.multi] : [k];
        drag = { t: 'card', keys };
        e.dataTransfer.setData('text/om-pp', k);
        e.dataTransfer.effectAllowed = 'move';
        c.classList.add('dragging');
        md.classList.add('ppdragging');
        if (keys.length > 1) {
          const g = document.createElement('div');
          g.className = 'ppghost';
          g.textContent = keys.length + '장';
          document.body.appendChild(g);
          e.dataTransfer.setDragImage(g, 20, 20);
          setTimeout(() => g.remove(), 0);
        }
      });
      c.addEventListener('dragend', () => {
        c.classList.remove('dragging');
        md.classList.remove('ppdragging');
        md.querySelectorAll('.ppgrp.over').forEach(x => x.classList.remove('over'));
        drag = null;
      });
    });
    md.querySelectorAll('[data-ppfd]').forEach(h => {
      h.addEventListener('dragstart', e => {
        if (e.target.closest('input')) return e.preventDefault();
        drag = { t: 'folder', id: h.dataset.ppfd };
        e.dataTransfer.setData('text/om-ppf', h.dataset.ppfd);
        e.dataTransfer.effectAllowed = 'move';
        md.classList.add('ppdragging');
      });
      h.addEventListener('dragend', () => {
        md.classList.remove('ppdragging');
        md.querySelectorAll('.ppgrp.over,.ppgrp.before').forEach(x => x.classList.remove('over', 'before'));
        drag = null;
      });
    });
    md.querySelectorAll('.ppgrp').forEach(gp => {
      let d = 0;
      const ok = () => drag && (drag.t === 'card' || (drag.t === 'folder' && gp.dataset.ppg && gp.dataset.ppg !== drag.id));
      gp.addEventListener('dragenter', e => {
        if (!ok()) return;
        e.preventDefault();
        d++;
        gp.classList.add(drag.t === 'card' ? 'over' : 'before');
      });
      gp.addEventListener('dragover', e => {
        if (ok()) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }
      });
      gp.addEventListener('dragleave', () => {
        if (--d <= 0) {
          d = 0;
          gp.classList.remove('over', 'before');
        }
      });
      gp.addEventListener('drop', async e => {
        if (!ok()) return;
        e.preventDefault();
        d = 0;
        gp.classList.remove('over', 'before');
        const fid = gp.dataset.ppg || '';
        const dr = drag;
        drag = null;
        if (dr.t === 'card') {
          const keys = dr.keys.filter(k => {
            const it = md.querySelector(`.ppc[data-pp="${CSS.escape(k)}"]`);
            return !it || it.closest('.ppgrp') !== gp;
          });
          if (!keys.length) return;
          PP.multi.clear();
          await ppMoveMany(keys, fid);
          if (fid) delete PPC[fid];
          A().toast(keys.length > 1 ? `${keys.length}장을 옮겼다` : fid ? '폴더로 옮겼다' : '폴더에서 뺐다');
          return re();
        }
        if (dr.t === 'folder') {
          const C = spkConf();
          const a = 'f:' + dr.id,
            b = 'f:' + fid;
          C.order = C.order.filter(x => x !== a);
          const i = C.order.indexOf(b);
          C.order.splice(i < 0 ? C.order.length : i, 0, a);
          await saveSpk(C);
          return re();
        }
      });
    });
    md.querySelectorAll('[data-ppren]').forEach(
      b =>
        (b.onclick = e => {
          e.stopPropagation();
          const id = b.dataset.ppren;
          const C = spkConf();
          const f = C.folders[id];
          if (!f) return;
          const sp = b.closest('.ppghr').querySelector('.ppfn');
          if (!sp) return;
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.value = f.name;
          inp.className = 'ppfin';
          sp.replaceWith(inp);
          inp.focus();
          inp.select();
          inp.onclick = ev => ev.stopPropagation();
          let done = false;
          const fin = async save => {
            if (done) return;
            done = true;
            const v = inp.value.trim();
            if (save && v && v !== f.name) {
              const C2 = spkConf();
              if (C2.folders[id]) {
                C2.folders[id].name = v;
                await saveSpk(C2);
              }
            }
            re();
          };
          inp.onkeydown = ev => {
            if (ev.key === 'Enter' && !ev.isComposing) {
              ev.preventDefault();
              fin(true);
            }
            if (ev.key === 'Escape') {
              ev.preventDefault();
              ev.stopPropagation();
              fin(false);
            }
          };
          inp.onblur = () => fin(true);
        })
    );
    md.querySelectorAll('[data-ppfdel]').forEach(
      b =>
        (b.onclick = async e => {
          e.stopPropagation();
          const id = b.dataset.ppfdel;
          const C = spkConf();
          const f = C.folders[id];
          if (!f) return;
          const n = (f.keys || []).length;
          if (!confirm(`「${f.name}」 폴더를 지울까?${n ? `\n안의 ${n}명은 「폴더 없음」으로 나온다 (인물은 지워지지 않는다).` : ''}`)) return;
          C.order = C.order.filter(x => x !== 'f:' + id);
          C.order.push(...(f.keys || []));
          delete C.folders[id];
          if (typeof SPK !== 'undefined' && SPK.fo) SPK.fo = SPK.fo.filter(x => x !== id);
          await saveSpk(C);
          A().toast('폴더를 지웠다');
          re();
        })
    );
  }
  /* 10-26 망령: 인물 지우기 — 인물 관리 · 화자 칩 우클릭 둘 다에서. confirm() 이 막히는 창도 있어 askYes 로 묻는다 */
  /* 11-03 감우 (검토 20-13): 진행류 확인(정지 · 되돌리기 · 덮어쓰기 · 취소 …)은 app.js 의 askYes 창으로 — 없으면 battle_ui 의 것, 그것도 없으면 confirm. 지우기(삭제)류만 confirm 그대로.
    askYes 는 열려 있던 창(콘솔 등)을 닫으니, 부르는 쪽은 예/아니요 뒤에 창을 다시 연다 */
  async function askOk(q, yes, no) {
    const Ap = A();
    const Y = (Ap && Ap.askYes) || (window.OM_BATTLE_UI || {}).askYes;
    if (Y) return Y(q, yes || '지운다', no || '그만');
    return confirm(q);
  }
  /* 12-01 망령 「오른쪽에 튀어나온 애들 지워도 자꾸 다시 생기는데?」: 세션 노트 연동(graph.live)으로 들어온 인물(노드에 nt 가 있다)은 여기서 지워도 다음 연동 때 노트에서 다시 만들어진다
     → 그런 인물은 지우는 대신 화자 줄에서 숨긴다(인물 관리 「숨김」에서 되돌린다). 완전히 없애려면 세션 노트에서 지운다 */
  async function hideNotesPerson(key, name, ids) {
    const g = A().ST.state.graph || {};
    if (g.live != 1 || !ids.some(id => (g.nodes[id] || {}).nt)) return false;
    const C = spkConf();
    C.hidden[key] = 1;
    await saveSpk(C);
    if (SPK.key === key) SPK.key = 'gm';
    A().toast(`${name} — 세션 노트에서 온 인물이라 지우면 다시 생겨요. 화자 줄에서 숨겼어요 (없애려면 세션 노트에서 지워요)`);
    return true;
  }
  async function ppDelNpc(key) {
    const ST = A().ST;
    const name = String(key).replace(/^npc:/, '');
    const g = ST.state.graph || {};
    const ids = Object.keys(g.nodes || {}).filter(id => (g.nodes[id] || {}).name === name && g.nodes[id].kind !== 'org');
    const extra = extrasList().find(x => x.name === name);
    if (!ids.length && extra) return dropExtraSpeaker(key, extra);
    if (!ids.length) {
      A().toast('지울 인물을 찾지 못했다');
      return false;
    }
    if (await hideNotesPerson(key, name, ids)) return true;
    const lines = Object.entries(g.edges || {}).filter(([, ed]) => ids.includes(ed.a) || ids.includes(ed.b));
    if (
      !(await askOk(
        `「${name}」 인물을 지울까?\n관계도에서도 빠지고${lines.length ? ` 이어진 선 ${lines.length}개도 지워진다` : ''}. 되돌릴 수 없다.`
      ))
    )
      return false;
    for (const [eid] of lines) await A().set(['graph', 'edges', eid], null);
    for (const id of ids) await A().set(['graph', 'nodes', id], null);
    await forgetSpeaker(key);
    A().toast(`${name} 를 지웠다`);
    return true;
  }
  /* 화자 줄 · 폴더 · 숨김 목록에서 그 화자 열쇠를 걷는다 (인물 · 엑스트라를 지운 뒤) */
  async function forgetSpeaker(key) {
    const C = spkConf();
    C.order = C.order.filter(y => y !== key);
    for (const f of Object.values(C.folders)) f.keys = (f.keys || []).filter(y => y !== key);
    delete C.hidden[key];
    await saveSpk(C);
    if (SPK.key === key) SPK.key = 'gm';
  }
  /* 12-01 15:54 망령 「여전히 … 지울 인물을 찾지 못했다라고 뜨는데」: 화자 정리 창의 × 가 같은 지우기를 따로 한 벌 들고 있어서 위 고침이 안 닿았다 → 그 창도 ppDelNpc 를 부른다(지우기는 한 벌).
     12-01 15:49 망령 「추가한 엑스트라 지우려니까 안되네」: 엑스트라(rp.extras)는 관계도에 없는 인물이라, 화자 정리 · 화자 칩의 「지우기」(ppDelNpc)가 관계도만 뒤지고 아무것도 못 지웠다
     → 관계도에 없는 이름이 엑스트라면 엑스트라를 지운다 */
  async function dropExtraSpeaker(key, extra) {
    if (!(await askOk(`엑스트라 「${extra.name}」 를 지울까? (지난 대사는 남는다)`))) return false;
    await A().set(['rp', 'extras', extra.id], null);
    await forgetSpeaker(key);
    A().toast(`${extra.name} 를 지웠다`);
    return true;
  }
  /* 화자 칩 우클릭(폰은 길게 누르기) 메뉴 — GM */
  function spkMenu(e, key, extra) {
    extra = extra || [];
    e.preventDefault();
    e.stopPropagation();
    document.querySelectorAll('.spkctx').forEach(m => m.remove());
    const c = charOf(key);
    if (!c) return;
    const npc = key.startsWith('npc:');
    const m = document.createElement('div');
    m.className = 'spkctx';
    m.innerHTML = `<b>${esc(c.name)}</b>${extra.map((x, i) => `<button data-sx="${i}">${x.label}</button>`).join('')}<button data-sm="open">👥 인물 관리에서 열기</button><button data-sm="stand">✎ 표정 · 스탠딩</button><button data-sm="hide">🙈 화자 줄에서 숨기기</button>${npc ? '<button data-sm="del" class="danger">🗑 인물 지우기</button>' : '<small>PC · 포켓몬은 시트를 지우면 빠진다</small>'}`;
    document.body.appendChild(m);
    const W = m.offsetWidth,
      H = m.offsetHeight;
    m.style.left = Math.max(4, Math.min(innerWidth - W - 4, e.clientX)) + 'px';
    m.style.top = Math.max(4, Math.min(innerHeight - H - 4, e.clientY)) + 'px';
    const off = ev => {
      if (!m.contains(ev.target)) {
        m.remove();
        document.removeEventListener('pointerdown', off, true);
      }
    };
    setTimeout(() => document.addEventListener('pointerdown', off, true), 0);
    m.onclick = async ev => {
      const bx = ev.target.closest('[data-sx]');
      if (bx) {
        m.remove();
        document.removeEventListener('pointerdown', off, true);
        return extra[+bx.dataset.sx].fn();
      }
      const b = ev.target.closest('[data-sm]');
      if (!b) return;
      m.remove();
      document.removeEventListener('pointerdown', off, true);
      const a = b.dataset.sm;
      if (a === 'open') return openPeople(key);
      if (a === 'stand') return openStands(key);
      if (a === 'hide') {
        const C = spkConf();
        C.hidden[key] = 1;
        await saveSpk(C);
        A().toast(`${c.name} — 화자 줄에서 숨겼다 (인물 관리 「숨김」에서 되돌린다)`);
        return;
      }
      if (a === 'del') await ppDelNpc(key);
    };
  }
  function ppDetail(L) {
    if (PP.sel === 'new') {
      const D = (PP.draft = PP.draft || { name: '', img: '', stands: [], fid: '', note: '' });
      return `<div class="ppdh"><b>새 인물</b><span class="small dim">관계도에 NPC 로 들어가고 화자 칸에 바로 뜬다</span></div>
    <div class="ppform"><label class="ppf"><span>이름</span><input type="text" id="pn_name" value="${esc(D.name)}" placeholder="예) 유현" autocomplete="off"></label>
     <div class="ppimgs"><div class="ppimg"><span class="pplab">초상 <small>채팅 아바타 · 지도 칩</small></span><div class="pppv por" id="pn_pv">${D.img ? `<img src="${esc(D.img)}" alt="">` : '<span>없음</span>'}</div>${dzHtml('pn_idz', '초상 끌어 놓기', '클릭 · Ctrl+V')}<input type="text" id="pn_img" value="${esc(D.img)}" placeholder="또는 그림 주소"></div>
      <div class="ppimg"><span class="pplab">스탠딩 <small>여러 장 · 파일 이름이 표정 이름</small></span><div class="ppstrip" id="pn_st">${D.stands.map((s, i) => `<span class="ppsti">${ppThumb(s.src, 'ppsth')}<small>${esc(s.label)}</small><u data-pnx="${i}" title="빼기">×</u></span>`).join('') || '<span class="small dim">없으면 초상으로 선다</span>'}</div><div class="updz" id="pn_sdz"><b>스탠딩 끌어 놓기</b><span>여러 장 · 폴더째 · 클릭 · Ctrl+V</span><input type="file" accept="image/*" multiple hidden></div></div></div>
     <label class="ppf"><span>폴더</span>${ppFolderSel('pn_f', D.fid)}</label>
     <label class="ppf ppt"><span>메모</span><textarea id="pn_note" rows="3" placeholder="관계도 노드 메모 (모두가 본다)">${esc(D.note)}</textarea></label>
     <div class="row" style="margin-top:6px"><label class="small"><input type="checkbox" id="pn_more" ${PP.more ? 'checked' : ''}> 추가하고 바로 다음 인물</label><span class="sp"></span><button class="btn" data-ppd="cancel">취소</button><button class="btn pri" data-ppd="add">추가</button></div></div>`;
    }
    const x = L.find(y => y.key === PP.sel);
    if (!x)
      return `<div class="ppempty"><b>왼쪽에서 인물을 고른다</b><span class="small dim">카드를 누르면 여기서 이름 · 초상 · 스탠딩 · 메모 · 폴더를 고친다.<br>새 인물은 위 「＋ 새 인물」.</span></div>`;
    const c = x.c;
    const st = c.stands || [];
    const npc = x.kind === 'npc';
    const node = x.node || {};
    const portT = portAble(c)
      ? `<div role="button" tabindex="0" class="ppsti ${portOn(c) ? 'on' : ''}" data-pps="${PORT_IDX}" title="스탠딩 대신 초상(화자 칸 그림)으로 선다">${ppThumb(c.img, 'ppsth')}<small>${PORT_LB}</small></div>`
      : '';
    const SO = window.OM_STANDS;
    const strip = `<div data-offilter>${SO.filterBar(st, +c.active || 0)}<div class="ppstrip big">${st.length ? portT : ''}${st.map((s, i) => `<div role="button" tabindex="0" class="ppsti ${i === (+c.active || 0) && !portOn(c) ? 'on' : ''}" ${SO.itemAttr(st, +c.active || 0, i)} data-pps="${i}" title="눌러서 이 표정으로">${ppThumb(s.src, 'ppsth')}<small>${esc(s.label || '표정 ' + (i + 1))}</small></div>`).join('') || '<span class="small dim">스탠딩이 없다 — 초상으로 선다</span>'}</div></div>`;
    return `<div class="ppdh">${ppThumb(standSrc(c) || c.img, 'ppbig', x.name)}<div><b>${esc(x.name)}</b><span class="small dim"><em class="ppk k-${x.grp}">${x.tag}</em>${x.sub ? esc(x.sub) + ' · ' : ''}${st.length ? '표정 ' + st.length + '장' : '스탠딩 없음'}</span></div></div>
   <div class="ppform">${
     npc
       ? `<label class="ppf"><span>이름</span><input type="text" id="pe_name" value="${esc(x.name)}" autocomplete="off"></label>
    <div class="ppimgs one"><div class="ppimg"><span class="pplab">초상</span><div class="row" style="gap:10px;align-items:stretch;flex-wrap:nowrap"><div class="pppv por" id="pe_pv">${c.img ? `<img src="${esc(node.img || c.img)}" alt="">` : '<span>없음</span>'}</div><div style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0">${dzHtml('pe_idz', '초상 바꾸기', '끌어 놓기 · 클릭 · Ctrl+V')}<input type="text" id="pe_img" value="${esc(node.img || '')}" placeholder="그림 주소 (비우면 같은 이름 초상)"></div></div></div></div>`
       : `<div class="small dim" style="margin-bottom:6px">${x.tag}의 이름 · 그림은 캐릭터 시트에서 고친다.</div>`
   }
    <div class="ppf ppt"><span>스탠딩</span><div style="flex:1;min-width:0">${strip}<div class="row" style="margin-top:6px;gap:6px"><button class="btn sm" data-ppd="stands">✎ 표정 · 스탠딩 편집</button>${npc ? '<div class="updz mini" id="pe_sdz"><b>스탠딩 더하기</b><span>끌어 놓기 · 여러 장</span><input type="file" accept="image/*" multiple hidden></div>' : ''}</div></div></div>
    <label class="ppf"><span>폴더</span>${ppFolderSel('pe_f', x.fid)}</label>
    <label class="ppf"><span>화자 칸</span><span class="row" style="gap:8px"><label class="small"><input type="checkbox" id="pe_vis" ${x.hid ? '' : 'checked'}> 화자 줄에 보이기</label></span></label>
    ${npc ? `<label class="ppf ppt"><span>메모</span><textarea id="pe_note" rows="4" placeholder="관계도 노드 메모 (모두가 본다)">${esc(node.note || '')}</textarea></label>` : ''}
    <div class="row ppact"><button class="btn sm" data-ppd="talk" title="화자로 고르고 창을 닫는다">💬 이 인물로 말하기</button>${npc ? '<button class="btn sm ghost" data-ppd="graph" title="관계도 탭으로">관계도</button><button class="btn sm danger" data-ppd="del" title="관계도 노드와 이어진 선까지 지운다">🗑 인물 지우기</button>' : `<button class="btn sm ghost" data-ppd="hide" title="PC · 포켓몬은 시트가 원본이라 지우지 않고 화자 줄에서만 뺀다">🙈 화자 줄에서 빼기</button>`}<span class="sp"></span>${npc ? '<button class="btn pri" data-ppd="save">저장</button>' : ''}</div></div>`;
  }
  function ppBind(md, L, re) {
    const D = PP.draft;
    const x = L.find(y => y.key === PP.sel);
    const ST = A().ST;
    const fsel = async s => {
      if (!s || s.value !== '__new') return;
      const id = await ppNewFolder();
      if (D && PP.sel === 'new') {
        D.fid = id;
        grabNew();
      }
      re();
    };
    const grabNew = () => {
      if (!D) return;
      const v = id => {
        const e = $('#' + id, md);
        return e ? e.value : '';
      };
      D.name = v('pn_name').trim();
      D.img = v('pn_img').trim();
      D.note = v('pn_note');
      const f = v('pn_f');
      if (f !== '__new') D.fid = f;
      const m = $('#pn_more', md);
      if (m) PP.more = m.checked;
    };
    if (PP.sel === 'new') {
      const pv = () => {
        const p = $('#pn_pv', md);
        if (p) p.innerHTML = D.img ? `<img src="${esc(D.img)}" alt="">` : '<span>없음</span>';
      };
      $('#pn_img', md).oninput = e => {
        D.img = e.target.value.trim();
        pv();
      };
      bindDz(md, '#pn_idz', async fs => {
        D.img = await upImg(fs[0], 'npc');
        $('#pn_img', md).value = D.img;
        pv();
        A().toast('초상을 올렸다');
      });
      bindDz(
        md,
        '#pn_sdz',
        async fs => {
          grabNew();
          for (const f of fs) {
            const u = await upImg(f, 'st_npc');
            D.stands.push({ label: stLabel(f.name && f.name !== 'image.png' ? f.name : '표정' + (D.stands.length + 1)), src: u, point: 0 });
          }
          re('new');
        },
        true
      );
      md.querySelectorAll('[data-pnx]').forEach(
        u =>
          (u.onclick = () => {
            grabNew();
            D.stands.splice(+u.dataset.pnx, 1);
            re('new');
          })
      );
      const fs = $('#pn_f', md);
      fs.onchange = () => {
        grabNew();
        fsel(fs);
      };
      const nm = $('#pn_name', md);
      setTimeout(() => nm.focus(), 30);
      nm.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          md.querySelector('[data-ppd="add"]').click();
        }
      };
    } else if (x && x.kind === 'npc') {
      const pv = u => {
        const p = $('#pe_pv', md);
        if (p) p.innerHTML = u ? `<img src="${esc(u)}" alt="">` : '<span>없음</span>';
      };
      $('#pe_img', md).oninput = e => pv(e.target.value.trim());
      bindDz(md, '#pe_idz', async fs => {
        const u = await upImg(fs[0], 'npc');
        $('#pe_img', md).value = u;
        pv(u);
        if (x.node) await A().set(['graph', 'nodes', x.node.id, 'img'], u);
        A().toast('초상을 바꿨다');
      });
      bindDz(
        md,
        '#pe_sdz',
        async fs => {
          if (!x.node) return;
          let next = { stands: x.node.stands || [], active: +x.node.standActive || 0 };
          for (const f of fs) {
            const u = await upImg(f, 'st_npc');
            const label = stLabel(f.name && f.name !== 'image.png' ? f.name : '표정' + (next.stands.length + 1));
            next = window.OM_STANDS.put(next, { label, src: u, point: 0 }, window.OM_STANDS.uploadTo('pp:' + x.key, next));
          }
          await A().set(['graph', 'nodes', x.node.id, 'stands'], next.stands);
          await A().set(['graph', 'nodes', x.node.id, 'standActive'], next.active);
          A().toast(`스탠딩 ${fs.length}장을 넣었다`);
          re();
        },
        true
      );
    }
    if (x) {
      const fs = $('#pe_f', md);
      if (fs)
        fs.onchange = async () => {
          if (fs.value === '__new') {
            const id = await ppNewFolder();
            if (id) await ppMoveFolder(x.key, id);
            return re();
          }
          await ppMoveFolder(x.key, fs.value);
          A().toast(fs.value ? '폴더로 옮겼다' : '폴더에서 뺐다');
          re();
        };
      const vs = $('#pe_vis', md);
      if (vs)
        vs.onchange = async () => {
          const C = spkConf();
          if (vs.checked) delete C.hidden[x.key];
          else C.hidden[x.key] = 1;
          await saveSpk(C);
          re();
        };
      md.querySelectorAll('[data-pps]').forEach(
        b =>
          (b.onclick = async () => {
            if (await setStandIdx(x.c, +b.dataset.pps)) re();
          })
      );
    }
    md.querySelectorAll('[data-ppd]').forEach(
      b =>
        (b.onclick = async () => {
          const k = b.dataset.ppd;
          if (k === 'cancel') {
            PP.draft = null;
            return re('');
          }
          if (k === 'add') {
            grabNew();
            const n = D.name;
            if (!n) return A().toast('이름이 필요해');
            const nodes = (ST.state.graph || {}).nodes || {};
            if (Object.values(nodes).some(y => y.name === n) || Object.values((ST.state.roster || {}).trainers || {}).some(t => t.name === n))
              return A().toast('같은 이름이 이미 있다');
            const id = 'n' + Date.now().toString(36);
            const i = Object.keys(nodes).length;
            await A().set(['graph', 'nodes', id], {
              id,
              name: n,
              kind: 'npc',
              img: D.img,
              note: D.note || '',
              x: 120 + (i % 6) * 140,
              y: 120 + Math.floor(i / 6) * 140,
              stands: D.stands.slice(),
              standActive: 0
            });
            if (D.fid) await ppMoveFolder('npc:' + n, D.fid);
            SPK.key = 'npc:' + n;
            A().toast(`${n} 추가 — 관계도에도 들어갔다`);
            if (PP.more) {
              PP.draft = { name: '', img: '', stands: [], fid: D.fid, note: '' };
              return re('new');
            }
            PP.draft = null;
            return re('npc:' + n);
          }
          if (!x) return;
          if (k === 'stands') {
            A().closeModal();
            return openStands(x.key);
          }
          if (k === 'talk') {
            SPK.key = x.key;
            A().closeModal();
            A().renderScene();
            const l = document.getElementById('rpline');
            if (l) l.focus();
            return;
          }
          if (k === 'graph') {
            A().closeModal();
            A().view = 'graph';
            return A().renderScene();
          }
          if (k === 'del') {
            if (await ppDelNpc(x.key)) return re('');
            return;
          }
          if (k === 'hide') {
            const C = spkConf();
            C.hidden[x.key] = 1;
            await saveSpk(C);
            A().toast(`${x.name} — 화자 줄에서 뺐다 (「숨김」 칸에서 되돌린다)`);
            return re();
          }
          if (k === 'save') {
            if (!x.node) return A().toast('관계도 노드를 찾지 못했다');
            const n = $('#pe_name', md).value.trim();
            if (!n) return A().toast('이름이 필요해');
            if (
              n !== x.name &&
              (Object.values((ST.state.graph || {}).nodes || {}).some(y => y.name === n) ||
                Object.values((ST.state.roster || {}).trainers || {}).some(t => t.name === n))
            )
              return A().toast('같은 이름이 이미 있다');
            const nn = Object.assign({}, x.node, { name: n, img: $('#pe_img', md).value.trim(), note: $('#pe_note', md).value });
            await A().set(['graph', 'nodes', x.node.id], nn);
            if (n !== x.name) {
              const ok = 'npc:' + x.name,
                nk = 'npc:' + n;
              const C = spkConf();
              C.order = C.order.map(y => (y === ok ? nk : y));
              for (const f of Object.values(C.folders)) f.keys = (f.keys || []).map(y => (y === ok ? nk : y));
              if (C.hidden[ok]) {
                delete C.hidden[ok];
                C.hidden[nk] = 1;
              }
              await saveSpk(C);
              if (SPK.key === ok) SPK.key = nk;
              PP.sel = nk;
            }
            A().toast('저장했다');
            return re();
          }
        })
    );
  }
  /* (예전) 인물 빠른 추가 — 이제 「인물 관리」의 새 인물 칸을 쓴다 */
