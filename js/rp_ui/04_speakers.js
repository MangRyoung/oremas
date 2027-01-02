  /* ── 조각 04_speakers.js — 화자 목록 ── */
  /* ----- 화자 목록: 토큰이 있는 모든 개체 (GM · NPC(관계도) · PC(로스터) · 포켓몬(로스터)). 정리는 rp.spk = {order:[키|'f:폴더id'], folders:{id:{name,keys:[],hid?}}, hidden:{키:1}} — 폴더 hid:1 이면 폴더째 화자 칸 · 고르기 창에서 숨긴다 (10-28) ----- */
  /* 11-29 망령 「웹툴에 엑스트라 기능 — 맵툴의 엑스트라 토큰처럼 실루엣을 종류별로 두고, 그 자리에서 이름 붙여서 쓸 수 있게」
    실루엣 여섯(맵툴 캠페인의 엑스트라 토큰 그림, img/extra/). 엑스트라 = rp.extras[id] {id, name, type} — 관계도에는 안 들어가고,
    화자 칸에 「npc:이름」 으로 뜬다(초상은 app.js portraitOf 가 실루엣으로). 지우면 화자 칸에서만 사라지고 지난 줄은 남는다 */
  const EXTRA_KINDS = [
    ['y_male', '젊은 남성'],
    ['male', '중년 남성'],
    ['y_female', '젊은 여성'],
    ['female', '중년 여성'],
    ['boy', '남자아이'],
    ['girl', '여자아이']
  ];
  const extrasList = () => Object.values((A().ST.state.rp || {}).extras || {}).sort((a, b) => (a.at || 0) - (b.at || 0));
  const extraImg = x => x.img || `img/extra/${x.type}.webp`;
  /* 11-29 22:11 망령 「저대로면 스탠딩이 안 되니까 저거 기반으로 누끼 스탠딩을」: 틀 · 흰 바탕을 뗀 실루엣(img/extra/<종류>_st.webp, 밝은 테두리)이 무대에 선다. 초상(칩 · 채팅)은 틀 있는 그림 그대로 */
  function extraStands(name) {
    const x = extrasList().find(e => e.name === name);
    return x ? [{ label: '', src: x.st || `img/extra/${x.type}_st.webp`, point: 0, kind: 'stand' }] : [];
  }
  /* 11-29 22:16 망령 「여기 추가 예시들」(배포 실루엣 묶음 둘): 실루엣 종류를 방마다 더 올려 쓴다 — rp.exKinds[id] {id, label, img, st}.
    배포 그림은 2차 배포를 금하는 것이 있어 저장소에 싣지 않고, GM 이 이 방에 올린다(다른 초상 · 스탠딩과 같은 길).
    올릴 때 한 장으로 둘을 만든다: 초상 = 밝은 바탕 네모(칩 · 채팅), 스탠딩 = 투명 바탕 + 밝은 테두리(어두운 배경에서도 보이게) */
  const exKinds = () =>
    EXTRA_KINDS.map(([k, label]) => ({ id: k, label, img: `img/extra/${k}.webp`, st: `img/extra/${k}_st.webp`, built: 1 })).concat(
      Object.values((A().ST.state.rp || {}).exKinds || {}).sort((a, b) => String(a.label).localeCompare(String(b.label), 'ko', { numeric: true }))
    );
  const cvBlob = cv => new Promise(res => cv.toBlob(res, 'image/webp', 0.9));
  async function silhouetteMake(file) {
    const bm = await createImageBitmap(file);
    const pad = 12;
    const st = document.createElement('canvas');
    st.width = bm.width + pad * 2;
    st.height = bm.height + pad;
    let c = st.getContext('2d');
    c.shadowColor = '#eceef4';
    c.shadowBlur = 5;
    for (let i = 0; i < 4; i++) c.drawImage(bm, pad, pad);
    c.shadowColor = 'transparent';
    c.drawImage(bm, pad, pad);
    const por = document.createElement('canvas');
    por.width = por.height = 256;
    c = por.getContext('2d');
    c.fillStyle = '#eef0f4';
    c.fillRect(0, 0, 256, 256);
    const k = 256 / Math.min(bm.width, bm.height);
    c.drawImage(bm, (256 - bm.width * k) / 2, 0, bm.width * k, bm.height * k);
    return { img: await upImg(await cvBlob(por), 'exk'), st: await upImg(await cvBlob(st), 'exk_st') };
  }
  function extrasHtml(type) {
    const K = exKinds();
    const cur = K.find(k => k.id === type) || K[0];
    const rows = extrasList()
      .map(
        x =>
          `<div class="exrow"><img src="${esc(extraImg(x))}" alt=""><input type="text" data-exn="${esc(x.id)}" value="${esc(x.name)}" maxlength="30" title="이름 바꾸기 (엔터)"><button class="btn sm" data-exs="${esc(x.id)}">이 인물로 말하기</button><button class="btn sm ghost danger" data-exd="${esc(x.id)}" title="화자 칸에서 뺀다 (지난 대사는 남는다)">지우기</button></div>`
      )
      .join('');
    return `<div class="mhead"><h2>엑스트라</h2><span class="small dim" style="margin-left:8px">실루엣을 고르고 이름을 붙이면 화자 칸에 바로 뜬다 · 관계도에는 안 들어간다</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <div class="exkinds">${K.map(k => `<button type="button" class="exkind ${cur.id === k.id ? 'on' : ''}" data-exk="${esc(k.id)}" title="${esc(k.label)}"><img src="${esc(k.img)}" alt="" loading="lazy"><span>${esc(k.label)}</span>${k.built ? '' : `<u data-exkx="${esc(k.id)}" title="이 실루엣을 목록에서 뺀다">×</u>`}</button>`).join('')}</div>
   <div class="row exadd"><input type="text" id="ex_name" placeholder="이름 (비우면 「${esc(exDefName(cur))}」)" maxlength="30" autocomplete="off"><button class="btn pri" data-exa="add">이 이름으로 쓰기</button></div>
   <div class="exlist">${rows || '<div class="small dim">아직 없다 — 위에서 실루엣을 고르고 이름을 붙인다</div>'}</div>${extrasList().length > 1 ? '<div class="row"><span class="sp"></span><button class="btn sm ghost danger" data-exa="clear">모두 지우기</button></div>' : ''}
   <div class="updz" id="ex_dz"><b>실루엣 더 넣기 — 끌어 놓기</b><span>투명 바탕 PNG · 여러 장 · 폴더째 · 클릭 · 파일 이름이 종류 이름 (이 방에만 올라간다)</span><input type="file" accept="image/*" multiple hidden></div>`;
  }
  /* 이름을 비웠을 때 붙일 이름: 종류 이름(숫자뿐이면 「엑스트라」) */
  const exDefName = k => (/^\d+$/.test(String(k.label)) ? '엑스트라' : String(k.label).replace(/\s*\d+$/, '') || '엑스트라');
  function openExtras() {
    if (!gm()) return;
    const ST = A().ST;
    const X = { type: EXTRA_KINDS[0][0] };
    const byId = id => ((ST.state.rp || {}).extras || {})[id];
    const curKind = () => exKinds().find(k => k.id === X.type) || exKinds()[0];
    const taken = n =>
      extrasList().some(x => x.name === n) ||
      Object.values((ST.state.graph || {}).nodes || {}).some(x => x.name === n) ||
      Object.values((ST.state.roster || {}).trainers || {}).some(x => x.name === n);
    /* 이름을 비우면 「젊은 남성」 · 겹치면 「젊은 남성 2」 … */
    const nameFor = raw => {
      if (raw) return raw;
      const base = exDefName(curKind());
      if (!taken(base)) return base;
      let i = 2;
      while (taken(base + ' ' + i)) i++;
      return base + ' ' + i;
    };
    const md = A().openModal(extrasHtml(X.type));
    const speak = name => {
      SPK.key = 'npc:' + name;
      A().closeModal();
      A().renderScene();
      const l = document.getElementById('rpline');
      if (l) l.focus();
    };
    const add = async () => {
      const n = nameFor(($('#ex_name', md).value || '').trim());
      if (taken(n)) return A().toast('같은 이름이 이미 있다');
      const id = 'x' + Date.now().toString(36);
      const k = curKind();
      await A().set(['rp', 'extras', id], { id, name: n, type: k.id, img: k.img, st: k.st, at: Date.now() });
      speak(n);
    };
    const redraw = () => {
      const sc = $('.exkinds', md) ? $('.exkinds', md).scrollTop : 0;
      md.innerHTML = extrasHtml(X.type);
      $('.exkinds', md).scrollTop = sc;
      bind();
      A().renderScene();
    };
    const drop = async x => {
      await A().set(['rp', 'extras', x.id], null);
      if (SPK.key === 'npc:' + x.name) SPK.key = 'gm';
    };
    const rename = async el => {
      const x = byId(el.dataset.exn);
      const n = el.value.trim();
      if (!x || !n || n === x.name) return redraw();
      if (taken(n)) {
        A().toast('같은 이름이 이미 있다');
        return redraw();
      }
      const was = x.name;
      await A().set(['rp', 'extras', x.id, 'name'], n);
      if (SPK.key === 'npc:' + was) SPK.key = 'npc:' + n;
      redraw();
    };
    const addKinds = async fs => {
      let n = 0;
      for (const f of fs) {
        const label = stLabel(f.name).replace(/^실루엣\s*[-_]\s*/, '');
        if (/읽어\s*주세요|readme/i.test(label)) continue;
        const made = await silhouetteMake(f);
        const id = 'k' + Date.now().toString(36) + n;
        await A().set(['rp', 'exKinds', id], { id, label, img: made.img, st: made.st });
        n++;
      }
      A().toast(`실루엣 ${n}장을 넣었다`);
      redraw();
    };
    function bind() {
      $('[data-x]', md).onclick = () => A().closeModal();
      bindDz(md, '#ex_dz', addKinds, true);
      md.querySelectorAll('[data-exk]').forEach(
        b =>
          (b.onclick = async e => {
            const del = e.target.closest('[data-exkx]');
            if (del) {
              await A().set(['rp', 'exKinds', del.dataset.exkx], null);
              if (X.type === del.dataset.exkx) X.type = EXTRA_KINDS[0][0];
              return redraw();
            }
            const keep = $('#ex_name', md).value;
            X.type = b.dataset.exk;
            redraw();
            $('#ex_name', md).value = keep;
            $('#ex_name', md).focus();
          })
      );
      $('[data-exa="add"]', md).onclick = add;
      $('#ex_name', md).onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          add();
        }
      };
      const clr = $('[data-exa="clear"]', md);
      if (clr)
        clr.onclick = async () => {
          if (!confirm(`엑스트라 ${extrasList().length}명을 모두 지울까? (지난 대사는 남는다)`)) return;
          for (const x of extrasList()) await drop(x);
          redraw();
        };
      md.querySelectorAll('[data-exs]').forEach(b => (b.onclick = () => speak(byId(b.dataset.exs).name)));
      md.querySelectorAll('[data-exd]').forEach(
        b =>
          (b.onclick = async () => {
            const x = byId(b.dataset.exd);
            if (x) await drop(x);
            redraw();
          })
      );
      md.querySelectorAll('[data-exn]').forEach(el => (el.onchange = () => rename(el)));
    }
    bind();
    setTimeout(() => $('#ex_name', md) && $('#ex_name', md).focus(), 30);
  }
  /* 01-02 망령 「얘 왜 PC로 가있냐」: 시트가 있으면 모두 PC 로 적던 것을 시트 탭의 분류(trCls)대로. 거기서 못 정하면 시트 종류(NPC 가 아니면 PC).
    화자의 kind 「pc」 는 「시트가 있는 트레이너」 라는 뜻으로 그대로 쓴다 — 화면에 적는 이름만 여기서 */
  const TRAINER_CLS = { pc: 'PC', guest: '객원', pvp: 'PVP', npc: 'NPC' };
  function trainerCls(id) {
    const ST = A().ST;
    const roster = ST.state.roster || {};
    const t = (roster.trainers || {})[id];
    if (!t) return '';
    const SH = window.OM_SHEET_UI;
    const cls = SH && SH.trCls ? SH.trCls({ r: roster, ST, gm: gm() }, id) : '';
    return cls || (t.kind === 'npc' ? 'npc' : 'pc');
  }
  const trainerLabel = id => TRAINER_CLS[trainerCls(id)] || 'PC';
  function allSpeakers() {
    const ST = A().ST;
    const out = [{ key: 'gm', name: 'GM (나레이션)' }];
    const trNames = new Set(Object.values((ST.state.roster || {}).trainers || {}).map(t => t.name));
    for (const n of Object.values((ST.state.graph || {}).nodes || {})) {
      if (trNames.has(n.name) || n.kind === 'org') continue;
      out.push({ key: 'npc:' + n.name, name: n.name, kind: 'npc' });
    }
    for (const x of extrasList())
      if (!out.some(o => o.key === 'npc:' + x.name) && !trNames.has(x.name)) out.push({ key: 'npc:' + x.name, name: x.name, kind: 'npc', extra: 1 });
    for (const [id, t] of Object.entries((ST.state.roster || {}).trainers || {}))
      out.push({ key: 'as:' + t.name, name: `${t.name} (${trainerLabel(id)})`, kind: 'pc' });
    for (const m of Object.values((ST.state.roster || {}).mons || {})) {
      const t = ((ST.state.roster || {}).trainers || {})[m.tid];
      out.push({ key: 'pm:' + m.id, name: m.name + (t ? ' · ' + t.name : ''), kind: 'pm' });
    }
    return out;
  }
  function spkConf() {
    const c = R().spk || {};
    return {
      order: Array.isArray(c.order) ? c.order.slice() : [],
      folders: Object.assign({}, c.folders || {}),
      hidden: Object.assign({}, c.hidden || {})
    };
  }
  async function saveSpk(c) {
    await A().set(['rp', 'spk'], c);
  }
  /* 트레이너별 폴더: 트레이너(as:이름) + 그 포켓몬(pm:id) 을 트레이너 이름 폴더에 담는다. 폴더에는 tid 를 남겨 다음 불러오기 때 같은 폴더를 다시 쓴다.
    이미 다른 폴더에 넣어 둔 칩·숨긴 칩은 건드리지 않는다 (손으로 정리한 건 그대로). 돌려줌: 옮긴 칩 수 */
  /* 12-07 망령 「개선할 건 개선해」: 묶을 폴더 찾는 차례 — 트레이너 칩이 이미 들어 있는 폴더(손으로 넣은 것도) → 전에 묶기로 만든 폴더(tid)
    → 그 포켓몬이 들어 있는 폴더. 트레이너를 「교사진」 에 넣어 두면 빠진 포켓몬도 「교사진」 으로 간다(포켓몬만 든 이름 폴더가 따로 생기지 않게) */
  /* 01-02 망령 「자리에 제대로 돌려놔」: 관계도 인물일 때 넣어 둔 폴더(npc:이름)가 있으면 시트를 가져와도 그 폴더에 */
  function trainerFolder(C, keys, fOf, tid) {
    return (
      fOf(keys[0]) ||
      fOf(keys[0].replace(/^as:/, 'npc:')) ||
      Object.keys(C.folders).find(x => C.folders[x].tid === tid) ||
      keys.slice(1).map(fOf).find(Boolean)
    );
  }
  function folderTrainer(C, t) {
    const ST = A().ST;
    const mons = Object.values((ST.state.roster || {}).mons || {}).filter(m => m.tid === t.id);
    const keys = ['as:' + t.name, ...mons.map(m => 'pm:' + m.id)];
    const fOf = k => Object.keys(C.folders).find(id => (C.folders[id].keys || []).includes(k));
    /* 11-04 망령 「야생들 안 난잡하게 폴더 관리 좀 자동으로」: 던전 야생 시트(t.wild)는 방마다 폴더를 만들지 않고 그 던전 폴더 하나(「야생 · 던전 이름」, wd = 던전 id)에 모은다 */
    const wd = t.wild
      ? (() => {
          const L = (ST.state.dg || {}).list || {};
          if (t.wdg && L[t.wdg]) return [t.wdg, L[t.wdg].n || '던전'];
          for (const [did, d] of Object.entries(L)) if (Object.values((d && d.r) || {}).some(r => r && r.e === t.id)) return [did, d.n || '던전'];
          return ['_', '던전'];
        })()
      : null;
    let id = wd ? Object.keys(C.folders).find(x => C.folders[x].wd === wd[0]) : trainerFolder(C, keys, fOf, t.id);
    const loose = keys.filter(k => !fOf(k) && !C.hidden[k]);
    if (!loose.length) return 0;
    if (!id) {
      id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      C.folders[id] = wd ? { name: '야생 · ' + wd[1], keys: [], wd: wd[0], hid: 1 } : { name: t.name || '트레이너', keys: [], tid: t.id };
      const at = C.order.indexOf(loose[0]);
      if (at >= 0) C.order.splice(at, 0, 'f:' + id);
      else C.order.push('f:' + id);
    } else C.folders[id] = Object.assign({}, C.folders[id], { keys: [...(C.folders[id].keys || [])] });
    C.order = C.order.filter(x => !loose.includes(x));
    C.folders[id].keys.push(...loose);
    return loose.length;
  }
  async function autoFolder(tid) {
    if (A().ST.role !== 'gm') return;
    const t = ((A().ST.state.roster || {}).trainers || {})[tid];
    if (!t) return;
    const C = spkConf();
    if (folderTrainer(C, t)) await saveSpk(C);
  }
  async function autoFolderAll() {
    const C = spkConf();
    let n = 0;
    for (const t of Object.values((A().ST.state.roster || {}).trainers || {})) n += folderTrainer(C, t);
    if (n) await saveSpk(C);
    return n;
  }
  /* 모바일(760px 이하): 화자 칩 줄은 무대 아래에 깔지 않고 무대 버튼 줄 맨 앞(배경 왼쪽) 「🎭 화자」 버튼으로 여는 팝업에 담는다 (css .rpspkbtn · #rpunder.spkpop).
   칩 줄(#rpu_bar)은 그대로 다시 그려지고, 팝업은 #rpunder 의 클래스만 바꾼다. 화자 칩을 누르면 닫는다 */
  const SPK_TOOLS_KEY = 'om_spktools';
  const SPK_TOOLS = {
    open: (() => {
      try {
        return localStorage.getItem(SPK_TOOLS_KEY) === '1';
      } catch (e) {
        return false;
      }
    })()
  };
  function spkToolsToggle() {
    SPK_TOOLS.open = !SPK_TOOLS.open;
    try {
      localStorage.setItem(SPK_TOOLS_KEY, SPK_TOOLS.open ? '1' : '0');
    } catch (e) {}
    if (A().view === 'rp') A().renderScene();
  }
  /* 12-05 망령 「(화자 칩 줄) 두 줄로 안 늘어났으면 좋겠어」: 데스크톱은 한 줄 + 가로 스크롤(css #rpu_bar>.spkbar.top) — 마우스 휠을 가로로 돌려 준다 */
  function bindSpkWheel(under) {
    const MQ = matchMedia('(max-width:760px)');
    $('#rpu_bar', under).addEventListener(
      'wheel',
      e => {
        const bar = e.target.closest('.spkbar.top');
        if (MQ.matches || !bar || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        if (bar.scrollWidth <= bar.clientWidth) return;
        bar.scrollLeft += e.deltaY;
        e.preventDefault();
      },
      { passive: false }
    );
  }
  function bindSpkPop(under) {
    const MQ = matchMedia('(max-width:760px)');
    const close = () => under.classList.remove('spkpop');
    $('#rpu_fabbg', under).onclick = close;
    $('#rpu_bar', under).addEventListener('click', e => {
      if (!MQ.matches || !under.classList.contains('spkpop')) return;
      const b = e.target.closest('.spk');
      if (!b) return;
      if (b.dataset.spk != null)
        setTimeout(() => {
          close();
          const l = document.getElementById('rpline');
          if (l) l.focus({ preventScroll: true });
        }, 60);
      else setTimeout(close, 60);
    });
    MQ.addEventListener &&
      MQ.addEventListener('change', () => {
        if (!MQ.matches) close();
      });
  }
  function spkChip(key, name, av, on, extra) {
    const walk = isCompany(key);
    return `<button class="spk ${on ? 'on' : ''}${walk ? ' walk' : ''}" data-spk="${esc(key)}" title="${esc(name)}${walk ? ' — 지금 동행 중' : ''}" draggable="${extra && extra.drag ? 'true' : 'false'}"><i style="${av ? `background-image:url('${cssu(av)}')` : ''}">${av ? '' : key === 'gm' ? 'GM' : esc(name.slice(0, 2))}</i><span>${esc(name.replace(/ \((PC|NPC|포켓몬)\)$/, '').replace(/ · .*$/, ''))}</span>${walk ? '<em class="bspk-fd">동행</em>' : ''}</button>`;
  }
  /* 10-25 망령: 휴대폰 RP — 입력칸 바로 아래에 폴더 칩만 한 줄 (가로로 밀어 보기). 폴더를 누르면 그 안 사람들이 아래 줄에 펼쳐진다 (화자 줄의 폴더 열기 SPK.fo 와 같은 값) */
  function spkFoldRowHtml(speakers) {
    const C = spkConf();
    const byKey = {};
    speakers.forEach(x => (byKey[x.key] = x));
    const ids = [];
    for (const k of C.order || []) if (String(k).startsWith('f:') && C.folders[k.slice(2)]) ids.push(k.slice(2));
    for (const id of Object.keys(C.folders)) if (!ids.includes(id)) ids.push(id);
    ids.splice(0, ids.length, ...ids.filter(id => !C.folders[id].hid));
    if (!ids.length) return '';
    const open = ids.filter(id => SPK.fo.includes(id));
    const fc = id => {
      const f = C.folders[id];
      const n = (f.keys || []).filter(k => byKey[k] && !C.hidden[k]).length;
      return `<button class="spk folder fr ${SPK.fo.includes(id) ? 'on' : ''}" data-fold="${esc(id)}" title="${esc(f.name)} — ${n}명"><i>📁</i><span>${esc(f.name)} <small>${n}</small></span></button>`;
    };
    const mem = open
      .map(id =>
        (C.folders[id].keys || [])
          .filter(k => byKey[k] && !C.hidden[k])
          .map(k => {
            const c = charOf(k);
            const av = c ? standSrc(c) || c.img : '';
            return spkChip(k, byKey[k].name, av, SPK.key === k);
          })
          .join('')
      )
      .join('');
    return `<div class="spkfold-row">${ids.map(fc).join('')}</div>${mem ? `<div class="spkfold-mem">${mem}</div>` : ''}`;
  }
  function spkBarHtml(speakers) {
    const C = spkConf();
    const byKey = {};
    speakers.forEach(x => (byKey[x.key] = x));
    const inFolder = new Set();
    for (const f of Object.values(C.folders)) for (const k of f.keys || []) inFolder.add(k);
    const chipOf = k => {
      const x = byKey[k];
      if (!x) return '';
      const c = k === 'gm' ? null : charOf(k);
      /* chipImg(엑스트라): 칩에는 누끼 스탠딩 말고 틀 있는 초상 */
      const av = k === 'gm' ? myGmImg() : c ? (c.chipImg && c.img) || standSrc(c) || c.img : '';
      return spkChip(k, x.name, av, SPK.key === k, { drag: k !== 'gm' });
    };
    const fchip = (id, f) =>
      `<button class="spk folder ${SPK.fo.includes(id) ? 'on' : ''}" data-fold="${esc(id)}" title="${esc(f.name)} — ${(f.keys || []).length}명 · 눌러서 열기 · 칩을 끌어다 놓으면 넣는다" draggable="true"><i>📁</i><span>${esc(f.name)} <small>${(f.keys || []).filter(k => byKey[k]).length}</small></span></button>`;
    const seen = new Set(['gm']);
    let top = '';
    /* 10-24 망령: 연 폴더는 아래 새 줄이 아니라 같은 줄에서 칸을 나눠 펼친다 (폴더 칩 + 안의 칩 + ⤴) */
    SPK.fo = SPK.fo.filter(id => C.folders[id] && !C.folders[id].hid);
    const fgrp = (id, f) =>
      f.hid
        ? ''
        : !SPK.fo.includes(id)
          ? fchip(id, f)
          : `<span class="spkbar sub inl" data-fzone="${esc(id)}">${fchip(id, f)}${
              (f.keys || [])
                .filter(k => byKey[k] && !C.hidden[k])
                .map(chipOf)
                .join('') || '<span class="dim small spke">비어 있다 — 칩을 끌어 놓아</span>'
            }<span class="spkdrop" data-fout title="여기에 끌어다 놓으면 폴더에서 뺀다">⤴</span></span>`;
    /* 12-05 망령 「옆으로 정직하게 밀리면 찾기 힘드니까, 열어둔 폴더가 가장 앞에 오게」: 연 폴더는 줄 맨 앞에(최근에 연 것부터) — 나머지는 순서대로 */
    const opened = SPK.fo
      .slice()
      .reverse()
      .map(id => fgrp(id, C.folders[id]))
      .join('');
    for (const id of SPK.fo) seen.add('f:' + id);
    for (const it of C.order) {
      if (it.startsWith('f:')) {
        const id = it.slice(2);
        if (C.folders[id] && !seen.has(it)) {
          top += fgrp(id, C.folders[id]);
          seen.add(it);
        }
        continue;
      }
      if (byKey[it] && !inFolder.has(it) && !C.hidden[it]) {
        top += chipOf(it);
        seen.add(it);
      }
    }
    for (const id in C.folders) if (!seen.has('f:' + id)) top += fgrp(id, C.folders[id]);
    for (const x of speakers) if (!seen.has(x.key) && !inFolder.has(x.key) && !C.hidden[x.key]) top += chipOf(x.key);
    const sub = '';
    /* 12-05 망령 「이 관리창을 따로 열기 전엔 버튼으로 숨겨놓고. 폴더는 GM 나레이션 옆 정도면 돼」: 인물 · 엑스트라 · 표정 · 정리 · 새 폴더는 「⋯」로 접어 두고(이 브라우저에 기억), 연 폴더는 GM 칩 바로 옆 */
    const tools = SPK_TOOLS.open
      ? `<button class="spk add" data-rp="people" title="인물 — 새 인물 추가 · 모든 인물 · PC · 포켓몬의 이름 · 초상 · 스탠딩 · 메모 · 폴더"><i>👥</i><span>인물</span></button><button class="spk add" data-rp="extra" title="엑스트라 — 실루엣(젊은 남성 · 중년 여성 · 아이 …)을 골라 그 자리에서 이름 붙여 쓰기"><i>👤</i><span>엑스트라</span></button><button class="spk add" data-rp="spkedit" title="고른 인물의 표정·스탠딩"><i>✎</i><span>표정</span></button><button class="spk add" data-rp="spkmgr" title="화자 정리: 숨기기 · 폴더 이름 · 순서"><i>☰</i><span>정리</span></button><span class="spkdrop" data-fnew title="칩을 여기 끌어다 놓으면 새 폴더가 생긴다">＋📁</span>`
      : '';
    /* 01-02 망령 「왔다갔다 불편하다」: 탐사 중이면 지금 방의 야생과 일행 · 동행 포켓몬을 GM 칩 바로 옆에 */
    const dungeon = dungeonSpkSecs(new Set(speakers.map(x => x.key)))
      .filter(s => s.sep)
      .map(s => `<span class="bspk-sep">${s.sep}</span>${s.keys.map(chipOf).join('')}`)
      .join('');
    return `<div class="spkbar top" data-fzone="">${chipOf('gm')}${dungeon}${dungeon ? '<span class="bspk-sep">전체</span>' : ''}${opened}<button class="spk add spktools ${SPK_TOOLS.open ? 'on' : ''}" data-rp="spktools" title="${SPK_TOOLS.open ? '관리 버튼 접기' : '인물 · 엑스트라 · 표정 · 정리 · 새 폴더 펼치기'}"><i>${SPK_TOOLS.open ? '‹' : '⋯'}</i><span>${SPK_TOOLS.open ? '접기' : '관리'}</span></button>${tools}${top}</div>${sub}`;
  }
  /* 끌어서 순서 바꾸기 · 폴더에 넣기 (GM) */
  function bindSpkDrag(el) {
    if (!gm()) return;
    let dragKey = '',
      dragFold = '';
    el.querySelectorAll('.spk[data-spk]').forEach(ch => {
      const k = ch.dataset.spk;
      if (!k || k === 'gm') return;
      ch.addEventListener('contextmenu', e => spkMenu(e, k));
      let lt = 0;
      ch.addEventListener(
        'touchstart',
        e => {
          const t = e.touches[0];
          lt = setTimeout(() => spkMenu({ preventDefault() {}, stopPropagation() {}, clientX: t.clientX, clientY: t.clientY }, k), 550);
        },
        { passive: true }
      );
      ch.addEventListener('touchend', () => clearTimeout(lt));
      ch.addEventListener('touchmove', () => clearTimeout(lt));
    });
    el.querySelectorAll('.spk[draggable="true"]').forEach(ch => {
      ch.ondragstart = e => {
        dragKey = ch.dataset.spk || '';
        dragFold = ch.dataset.fold || '';
        e.dataTransfer.effectAllowed = 'move';
        try {
          e.dataTransfer.setData('text/plain', dragKey || 'f:' + dragFold);
        } catch (x) {}
        ch.classList.add('dragging');
      };
      ch.ondragend = () => ch.classList.remove('dragging');
    });
    const zones = el.querySelectorAll('.spk[data-spk],.spk[data-fold],[data-fnew],[data-fout],.spkbar');
    zones.forEach(z => {
      z.ondragover = e => {
        if (!dragKey && !dragFold) return;
        e.preventDefault();
        z.classList.add('over');
      };
      z.ondragleave = () => z.classList.remove('over');
      z.ondrop = async e => {
        e.preventDefault();
        e.stopPropagation();
        z.classList.remove('over');
        const C = spkConf();
        if (!dragKey && !dragFold) return;
        const removeEverywhere = k => {
          C.order = C.order.filter(x => x !== k);
          for (const f of Object.values(C.folders)) f.keys = (f.keys || []).filter(x => x !== k);
        };
        const zoneF = z.closest('[data-fzone]') ? z.closest('[data-fzone]').dataset.fzone : '';
        if (z.hasAttribute('data-fnew')) {
          if (!dragKey) return;
          const id = 'f' + Date.now().toString(36);
          const name = prompt('새 폴더 이름', '새 폴더');
          if (name == null) return;
          removeEverywhere(dragKey);
          C.folders[id] = { name: name.trim() || '폴더', keys: [dragKey] };
          C.order.push('f:' + id);
          await saveSpk(C);
          return;
        }
        if (z.hasAttribute('data-fout')) {
          if (!dragKey) return;
          removeEverywhere(dragKey);
          C.order.push(dragKey);
          await saveSpk(C);
          return;
        }
        if (z.dataset.fold && dragKey) {
          const id = z.dataset.fold;
          removeEverywhere(dragKey);
          C.folders[id].keys = [...(C.folders[id].keys || []), dragKey];
          await saveSpk(C);
          return;
        }
        if (z.dataset.spk && z.dataset.spk !== dragKey) {
          const tk = z.dataset.spk;
          if (tk === 'gm') return;
          const tF = Object.keys(C.folders).find(id => (C.folders[id].keys || []).includes(tk)) || '';
          if (dragKey) {
            removeEverywhere(dragKey);
            if (tF) {
              const ks = C.folders[tF].keys;
              ks.splice(ks.indexOf(tk), 0, dragKey);
            } else {
              if (!C.order.includes(tk)) C.order.push(tk);
              C.order.splice(C.order.indexOf(tk), 0, dragKey);
            }
          } else {
            const fi = 'f:' + dragFold;
            C.order = C.order.filter(x => x !== fi);
            if (!C.order.includes(tk)) C.order.push(tk);
            C.order.splice(C.order.indexOf(tk), 0, fi);
          }
          await saveSpk(C);
          return;
        }
        if (z.dataset.fold && dragFold && z.dataset.fold !== dragFold) {
          const a = 'f:' + dragFold,
            b = 'f:' + z.dataset.fold;
          C.order = C.order.filter(x => x !== a);
          if (!C.order.includes(b)) C.order.push(b);
          C.order.splice(C.order.indexOf(b), 0, a);
          await saveSpk(C);
          return;
        }
        if (z.classList.contains('spkbar')) {
          if (dragKey) {
            removeEverywhere(dragKey);
            if (zoneF && C.folders[zoneF]) C.folders[zoneF].keys.push(dragKey);
            else C.order.push(dragKey);
          } else {
            const fi = 'f:' + dragFold;
            C.order = C.order.filter(x => x !== fi);
            C.order.push(fi);
          }
          await saveSpk(C);
        }
      };
    });
  }
  /* 화자 정리 창: 폴더마다 카드 하나 — 칩을 끌어 다른 카드에 놓거나, 칩을 누른 뒤 옮길 카드를 누른다. 폴더 이름은 그 자리에서 고친다 */
  const SM = { q: '', pm: true, sel: '', top: 0 };
  /* 11-04 망령 「화자 정리에서도 폴더를 접고 이동시키고」: 폴더 카드 접기(이 브라우저 · 방마다, 정하지 않은 야생 폴더는 처음부터 접힘) · 폴더 머리를 끌어서 순서 바꾸기 */
  const SGK = () => 'om_sgcl_' + (A().ST.room || '');
  let SGC = null;
  const sgCl = () => {
    if (!SGC) {
      try {
        SGC = JSON.parse(localStorage.getItem(SGK()) || 'null');
      } catch (e) {}
      if (!SGC || typeof SGC !== 'object') SGC = {};
    }
    return SGC;
  };
  const sgIs = (id, f) => {
    const o = sgCl();
    return o[id] != null ? !!o[id] : !!(f && (f.wd || f.hid));
  };
  const sgSet = (id, v) => {
    const o = sgCl();
    o[id] = v ? 1 : 0;
    try {
      localStorage.setItem(SGK(), JSON.stringify(o));
    } catch (e) {}
  };
  function openSpkMgr() {
    const C = spkConf();
    const sp = allSpeakers().filter(x => x.key !== 'gm');
    const fOf = k => Object.keys(C.folders).find(id => (C.folders[id].keys || []).includes(k)) || '';
    const byKey = {};
    sp.forEach(x => (byKey[x.key] = x));
    if (SM.sel && !byKey[SM.sel]) SM.sel = '';
    const KIND = { pc: 'PC', pm: '포켓몬', npc: '인물' };
    const tile = x => {
      const c = charOf(x.key);
      const av = c ? standSrc(c) || c.img : '';
      const h = !!C.hidden[x.key];
      return `<div class="sgt ${h ? 'hid' : ''} ${SM.sel === x.key ? 'sel' : ''}" draggable="true" data-key="${esc(x.key)}" data-kind="${esc(x.kind || '')}" data-q="${esc((x.name || '').toLowerCase())}" title="${esc(x.name)}"><i style="${av ? `background-image:url('${cssu(av)}')` : ''}">${av ? '' : esc([...(x.name || '?')][0] || '?')}</i><span class="sgn">${esc(x.name.replace(/ \(PC\)$/, ''))}</span><small>${KIND[x.kind] || ''}</small><button class="sgb" data-eye="${esc(x.key)}" title="${h ? '숨김 — 눌러서 화자 칸에 보이기' : '화자 칸에 보임 — 눌러서 숨기기'}">${h ? '🙈' : '👁'}</button>${x.kind === 'npc' ? `<button class="sgb del" data-ndel="${esc(x.key)}" title="이 인물을 없앤다 — 관계도에서도 빠진다">×</button>` : ''}</div>`;
    };
    const fids = [
      ...C.order
        .filter(o => o.startsWith('f:'))
        .map(o => o.slice(2))
        .filter(id => C.folders[id]),
      ...Object.keys(C.folders).filter(id => !C.order.includes('f:' + id))
    ];
    const outside = sp.filter(x => !fOf(x.key));
    const card = (id, title, list) => {
      const fh = !!(id && C.folders[id].hid);
      const cl = sgIs(id || '_out', id ? C.folders[id] : null);
      return `<div class="sgc ${fh ? 'hid' : ''} ${cl ? 'cl' : ''}" data-drop="${id}"><div class="sgh" ${id ? `draggable="true" data-fdrag="${id}"` : ''}><button class="sgb sgtog" data-fcl="${id || '_out'}" title="${cl ? '펼치기' : '접기'}">${cl ? '▸' : '▾'}</button>${id ? `<span class="sgi" title="끌어서 폴더 순서 바꾸기">📁</span><input type="text" class="sgname" data-fren="${id}" value="${esc(title)}" title="고치면 바로 저장"><small>${list.length}</small><button class="sgb" data-feye="${id}" title="${fh ? '폴더째 숨김 — 눌러서 화자 칸에 보이기' : '폴더가 화자 칸에 보임 — 눌러서 폴더째 숨기기'}">${fh ? '🙈' : '👁'}</button><button class="btn xs ghost danger" data-fdel="${id}" title="폴더만 없애고 안의 칩은 바깥으로">풀기</button>` : `<span class="sgi">◇</span><b>${title}</b><small>${list.length}</small>`}<span class="sgmv">여기로 옮기기</span></div><div class="sgl">${list.map(tile).join('') || '<div class="sge">비어 있다 — 칩을 끌어 놓아 줘</div>'}</div></div>`;
    };
    const md = A().openModal(`<div class="mhead"><h2>화자 정리</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <div class="sgtool"><input type="search" id="sg_q" placeholder="이름으로 찾기" value="${esc(SM.q)}"><label class="small"><input type="checkbox" id="sg_pm" ${SM.pm ? 'checked' : ''}> 포켓몬 보이기</label><span class="sp"></span><button class="btn sm ghost" data-smk="clall" title="모든 폴더 접기">모두 접기</button><button class="btn sm ghost" data-smk="opall" title="모든 폴더 펴기">모두 펴기</button><button class="btn sm" data-smk="fadd">＋ 폴더</button><button class="btn sm ghost" data-smk="fauto" title="아직 폴더에 없는 트레이너·포켓몬을 묶는다 — 트레이너(또는 그 포켓몬)가 이미 든 폴더가 있으면 그리로, 없으면 트레이너 이름 폴더를 만든다 (손으로 넣은 건 그대로)">트레이너별로 묶기</button></div>
   <div class="small dim" style="margin:4px 0 8px">칩을 끌어 다른 칸에 놓거나, 칩을 누르고 옮길 칸을 누른다. 👁 은 화자 칸에 보이기/숨기기 — 폴더 이름 옆 👁 은 폴더째. 「＋ 인물」로 넣은 인물만 × 로 지운다 — PC·포켓몬은 캐릭터 시트에서.</div>
   <div class="sgboard ${SM.sel ? 'moving' : ''}" id="sg_b">${card('', '바깥 (폴더 없음)', outside)}${fids.map(id => card(id, C.folders[id].name, (C.folders[id].keys || []).map(k => byKey[k]).filter(Boolean))).join('')}</div>`);
    md.classList.add('wide', 'sgmodal');
    const bd = $('#sg_b', md);
    bd.scrollTop = SM.top || 0;
    const re = () => {
      SM.top = bd.scrollTop;
      A().closeModal();
      openSpkMgr();
    };
    const filt = () => {
      const q = SM.q.trim().toLowerCase();
      md.querySelectorAll('.sgt').forEach(t => {
        t.style.display = (!SM.pm && t.dataset.kind === 'pm') || (q && !t.dataset.q.includes(q)) ? 'none' : '';
      });
    };
    filt();
    const qi = $('#sg_q', md);
    qi.oninput = () => {
      SM.q = qi.value;
      filt();
    };
    $('#sg_pm', md).onchange = e => {
      SM.pm = e.target.checked;
      filt();
    };
    const move = async (key, fid) => {
      const C = spkConf();
      if ((fOf(key) || '') === (fid || '')) return;
      C.order = C.order.filter(x => x !== key);
      for (const f of Object.values(C.folders)) f.keys = (f.keys || []).filter(x => x !== key);
      if (fid && C.folders[fid]) C.folders[fid].keys.push(key);
      else C.order.push(key);
      await saveSpk(C);
    };
    md.querySelectorAll('.sgt').forEach(t => {
      t.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/om-spk', t.dataset.key);
        e.dataTransfer.effectAllowed = 'move';
        t.classList.add('dragging');
      });
      t.addEventListener('dragend', () => t.classList.remove('dragging'));
      t.onclick = e => {
        if (e.target.closest('button')) return;
        e.stopPropagation();
        SM.sel = SM.sel === t.dataset.key ? '' : t.dataset.key;
        md.querySelectorAll('.sgt').forEach(x => x.classList.toggle('sel', x.dataset.key === SM.sel));
        bd.classList.toggle('moving', !!SM.sel);
      };
    });
    md.querySelectorAll('.sgc').forEach(cd => {
      let d = 0;
      const isSpk = e => [...e.dataTransfer.types].includes('text/om-spk');
      cd.addEventListener('dragenter', e => {
        if (!isSpk(e)) return;
        e.preventDefault();
        d++;
        cd.classList.add('over');
      });
      cd.addEventListener('dragover', e => {
        if (isSpk(e)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }
      });
      cd.addEventListener('dragleave', () => {
        if (--d <= 0) {
          d = 0;
          cd.classList.remove('over');
        }
      });
      cd.addEventListener('drop', async e => {
        if (!isSpk(e)) return;
        e.preventDefault();
        d = 0;
        cd.classList.remove('over');
        await move(e.dataTransfer.getData('text/om-spk'), cd.dataset.drop);
        re();
      });
      cd.onclick = async e => {
        if (!SM.sel || e.target.closest('.sgt,button,input')) return;
        const k = SM.sel;
        SM.sel = '';
        await move(k, cd.dataset.drop);
        re();
      };
    });
    md.querySelectorAll('[data-fcl]').forEach(
      b =>
        (b.onclick = e => {
          e.stopPropagation();
          const id = b.dataset.fcl;
          const f = id === '_out' ? null : spkConf().folders[id];
          sgSet(id, !sgIs(id, f));
          re();
        })
    );
    md.querySelectorAll('[data-smk="clall"],[data-smk="opall"]').forEach(
      b =>
        (b.onclick = e => {
          e.stopPropagation();
          const v = b.dataset.smk === 'clall';
          sgSet('_out', v);
          for (const id of Object.keys(spkConf().folders)) sgSet(id, v);
          re();
        })
    );
    md.querySelectorAll('[data-fdrag]').forEach(h => {
      h.addEventListener('dragstart', e => {
        if (e.target.closest('input')) return e.preventDefault();
        e.dataTransfer.setData('text/om-sgf', h.dataset.fdrag);
        e.dataTransfer.effectAllowed = 'move';
        h.closest('.sgc').classList.add('dragging');
      });
      h.addEventListener('dragend', () => h.closest('.sgc').classList.remove('dragging'));
    });
    md.querySelectorAll('.sgc').forEach(cd => {
      const isF = e => [...e.dataTransfer.types].includes('text/om-sgf');
      cd.addEventListener('dragover', e => {
        if (isF(e) && cd.dataset.drop) {
          e.preventDefault();
          cd.classList.add('fover');
        }
      });
      cd.addEventListener('dragleave', () => cd.classList.remove('fover'));
      cd.addEventListener('drop', async e => {
        if (!isF(e)) return;
        e.preventDefault();
        cd.classList.remove('fover');
        const src = e.dataTransfer.getData('text/om-sgf'),
          dst = cd.dataset.drop;
        if (!src || !dst || src === dst) return;
        const C = spkConf();
        const fl = [
          ...C.order
            .filter(o => o.startsWith('f:'))
            .map(o => o.slice(2))
            .filter(id => C.folders[id]),
          ...Object.keys(C.folders).filter(id => !C.order.includes('f:' + id))
        ].filter(id => id !== src);
        const r = cd.getBoundingClientRect();
        const after = e.clientX > r.left + r.width / 2;
        fl.splice(fl.indexOf(dst) + (after ? 1 : 0), 0, src);
        /* 화자 줄의 자리는 그대로 두고, 폴더가 있던 자리들에 새 순서로 다시 끼운다 */ const slots = [];
        C.order.forEach((o, i) => {
          if (o.startsWith('f:') && C.folders[o.slice(2)]) slots.push(i);
        });
        const seq = fl.map(id => 'f:' + id);
        const nx = C.order.slice();
        slots.forEach((i, j) => {
          nx[i] = seq[j];
        });
        nx.push(...seq.slice(slots.length));
        C.order = nx.filter((o, i) => !(o.startsWith('f:') && !C.folders[o.slice(2)]) && nx.indexOf(o) === i);
        await saveSpk(C);
        re();
      });
    });
    md.querySelectorAll('[data-eye]').forEach(
      b =>
        (b.onclick = async e => {
          e.stopPropagation();
          const C = spkConf();
          const key = b.dataset.eye;
          if (C.hidden[key]) delete C.hidden[key];
          else C.hidden[key] = 1;
          await saveSpk(C);
          re();
        })
    );
    md.querySelectorAll('[data-feye]').forEach(
      b =>
        (b.onclick = async e => {
          e.stopPropagation();
          const C = spkConf();
          const id = b.dataset.feye;
          const f = C.folders[id];
          if (!f) return;
          const g = Object.assign({}, f);
          if (g.hid) delete g.hid;
          else g.hid = 1;
          C.folders[id] = g;
          if (g.hid) SPK.fo = SPK.fo.filter(x => x !== id);
          await saveSpk(C);
          re();
        })
    );
    md.querySelectorAll('[data-fren]').forEach(inp => {
      inp.onchange = async () => {
        const C = spkConf();
        const f = C.folders[inp.dataset.fren];
        if (!f || !inp.value.trim()) return;
        f.name = inp.value.trim();
        await saveSpk(C);
      };
      inp.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) inp.blur();
      };
    });
    md.querySelectorAll('[data-fdel]').forEach(
      b =>
        (b.onclick = async e => {
          e.stopPropagation();
          const C = spkConf();
          const id = b.dataset.fdel;
          const f = C.folders[id];
          if (!f || !confirm(`「${f.name}」 폴더를 풀까? (안의 칩은 바깥으로)`)) return;
          C.order = C.order.filter(x => x !== 'f:' + id);
          C.order.push(...(f.keys || []));
          delete C.folders[id];
          SPK.fo = SPK.fo.filter(x => x !== id);
          await saveSpk(C);
          re();
        })
    );
    md.querySelectorAll('[data-ndel]').forEach(
      b =>
        (b.onclick = async e => {
          e.stopPropagation();
          if (await ppDelNpc(b.dataset.ndel)) re();
        })
    );
    md.querySelectorAll('[data-smk]').forEach(
      b =>
        (b.onclick = async () => {
          const k = b.dataset.smk;
          const C = spkConf();
          if (k === 'fauto') {
            const n = await autoFolderAll();
            A().toast(n ? `${n}개를 트레이너 폴더로 묶었다` : '묶을 칩이 없다');
            return re();
          }
          if (k === 'fadd') {
            const name = prompt('폴더 이름', '새 폴더');
            if (name == null) return;
            const id = 'f' + Date.now().toString(36);
            C.folders[id] = { name: name.trim() || '폴더', keys: [] };
            C.order.push('f:' + id);
            await saveSpk(C);
            return re();
          }
        })
    );
  }
  function openGmImg(key) {
    key = isGmK(key) ? key : myGmKey();
    const gc = charOf(key) || {};
    const cur = gc.img || '';
    const ipath = key === 'gm' ? ['rp', 'gmImg'] : [...gmPath(key), 'img'];
    const md = A()
      .openModal(`<div class="mhead"><h2>${esc(gc.name || 'GM')} 그림</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><p class="small muted">화자 칸의 GM 칩과 GM 이 쓴 로그 줄의 아바타로 쓴다.</p>
   <div class="row" style="gap:14px;align-items:stretch;flex-wrap:nowrap"><i class="gmimgpv" style="${cur ? `background-image:url('${cssu(cur)}')` : ''}"></i><div style="flex:1;display:flex;flex-direction:column;gap:8px;min-width:0">${dzHtml('gi_dz')}
    <input type="text" id="gi_url" value="${esc(cur)}" placeholder="또는 그림 주소 https://…"><div class="row">${cur ? '<button class="btn sm ghost danger" id="gi_del">지우기</button>' : ''}<span class="sp"></span><button class="btn sm pri" id="gi_ok">저장</button></div></div></div>`);
    const pv = u => {
      const i = $('.gmimgpv', md);
      if (i) i.style.backgroundImage = u ? `url('${cssu(u)}')` : '';
    };
    $('#gi_url', md).oninput = e => pv(e.target.value.trim());
    const save = async u => {
      A().closeModal();
      if (await A().set(ipath, u || null)) {
        A().toast(u ? 'GM 그림을 바꿨다' : 'GM 그림을 지웠다');
        A().renderScene();
      }
    };
    bindDz(md, '#gi_dz', async fs => {
      const u = await upImg(fs[0], 'gm');
      $('#gi_url', md).value = u;
      pv(u);
      await save(u);
    });
    $('#gi_ok', md).onclick = () => save($('#gi_url', md).value.trim());
    const d = $('#gi_del', md);
    if (d) d.onclick = () => save('');
  }
  function speakerChar() {
    const ST = A().ST;
    const k = SPK.key;
    if (ST.role !== 'gm') {
      if (k && k.startsWith('pm:')) return charOf(k);
      return charOf(ST.seat);
    }
    if (!k) return null;
    return charOf(k === 'gm' ? myGmKey() : k);
  }
  /* @등록명 → 그 표정으로 바꾼다 (뒤에 대사가 있으면 바꾸고 바로 말한다) */
  /* 11-29 망령 「서서 표정 추적에 @진지한 분노 같은 건 안 된다」: 표정 이름에 빈칸이 들어갈 수 있다 —
    「@」 뒤가 그 인물의 표정 이름으로 시작하면 그중 가장 긴 것, 없으면 예전처럼 빈칸 앞까지. 돌려줌 [표정 이름, 나머지] 또는 null */
  /* 12-10 망령 「(세레나 어린 시절) @ 로 추적이 안 되네」: 띄어쓰기가 든 표정 이름(「어린 시절」)도 @ 후보에 나오고, 붙여 써도(@어린시절) 같은 표정 */
  const labKey = lb => String(lb || '').replace(/\s+/g, '');
  /* 12-27 망령 「복장 분리」: 지금 복장의 표정이 먼저 · 「@사복 웃음」 · 「@사복」(같은 표정으로 복장만) 도 된다 */
  const standIdxByLabel = (c, label) => window.OM_STANDS.find((c && c.stands) || [], c ? +c.active || 0 : 0, label);
  function atLabel(c, t) {
    if (!t || t[0] !== '@') return null;
    const body = t.slice(1);
    const cut = w => body.startsWith(w) && (body.length === w.length || /[\s"“「『!]/.test(body[w.length]));
    const hit = window.OM_STANDS.callNames((c && c.stands) || [])
      .flatMap(lb => [lb, labKey(lb)].filter(w => w && cut(w)).map(w => ({ lb, w })))
      .sort((a, b) => b.w.length - a.w.length)[0];
    if (hit) return [hit.lb, body.slice(hit.w.length).trim()];
    const m = body.match(/^(\S+)\s*([\s\S]*)$/);
    return m ? [m[1], m[2].trim()] : null;
  }
  async function setStandByLabel(c, label) {
    if (!c) return false;
    if (label === PORT_LB && portAble(c) && !(c.stands || []).some(s => s.label === PORT_LB)) return setStandIdx(c, PORT_IDX);
    const i = standIdxByLabel(c, label);
    if (i < 0) {
      A().toast(
        `「${label}」 표정이 없다${c.stands.length ? ': ' + c.stands.map(window.OM_STANDS.nameOf).join(', ') : ' — 「표정」에서 먼저 넣어 줘'}`
      );
      return false;
    }
    return setStandIdx(c, i);
  }
  async function setStandIdx(c, i) {
    if (!c) return false;
    if (c.kind === 'gm') await A().set([...gmPath(c.id), 'standActive'], i);
    else if (c.kind === 'pc') await A().set(['roster', 'trainers', c.id, 'standActive'], i);
    else if (c.kind === 'pm') await A().set(['roster', 'mons', c.id, 'standActive'], i);
    else if (c.kind === 'sg') await A().set(['battle', 'trainers', c.id, 'standActive'], i);
    else if (c.twin) await A().set(['battle', 'trainers', c.twin, 'standActive'], i);
    else {
      if (!c.id) return false;
      await A().set(['graph', 'nodes', c.id, 'standActive'], i);
    }
    return true;
  }
  /* 감정 연출: 대사 없이 지금 바로 (모두에게 신호 · 내 화면은 바로) */
  function emoKeyNow() {
    const c = speakerChar();
    return c && c.key ? c.key : '';
  }
  function emoNow(k) {
    const key = emoKeyNow();
    if (!window.OM_EMO || !k) return;
    window.OM_EMO.playKey(key, k, { enter: true });
    try {
      DBS().broadcast({ t: 'emo', key, em: k, at: Date.now() });
    } catch (e) {}
  } /* 무대에 없으면 올리고 나서 연출 (10-26 망령) */
  /* 12-04 망령 「로그 뽑을 때 표정 변경이랑 감정 연출 눌렀던 정보도 단어로나마」: 대사 없이 바꾼 표정 · 감정 연출도 로그에 남긴다.
     글(t) 없는 chat 줄(data.mk = {lab, em})이라 채팅 · 무대 · 배틀 말풍선에는 안 보이고(emoTick 은 data.em 만 보므로 다시 움직이지도 않음),
     로그 저장(HTML · TXT)에만 「표정: 웃음 · 감정: 놀람」으로 나온다 */
  function markRp(c, mk) {
    const ST = A().ST;
    if (!c || !mk || (!mk.lab && !mk.em) || !ST || !ST.room) return;
    const m = {};
    if (mk.lab) m.lab = String(mk.lab);
    if (mk.em) m.em = String(mk.em);
    const name = c.name || ST.name || '';
    DBS()
      .addLog(ST.room, ST.secret, 'chat', name, { mk: m, as: name, k: c.key, nf: 1 })
      .catch(() => {});
  }
  /* 무대에 올라온 줄에 감정(data.em)이 있으면 한 번만 — 방금 받은 줄만 (방에 들어올 때 지난 줄은 안 움직인다) */
  const EMO_SEEN = new Set();
  function emoTick(row) {
    if (!row || !row.id || !row.data || !row.data.em || !window.OM_EMO || EMO_SEEN.has(row.id)) return;
    EMO_SEEN.add(row.id);
    if (EMO_SEEN.size > 300) [...EMO_SEEN].slice(0, 150).forEach(x => EMO_SEEN.delete(x));
    const a = DQ.arr[row.id];
    if (!a || Date.now() - a > 20000) return;
    const key = speakerKey(row);
    window.OM_EMO.playKey(key, row.data.em);
  }
  async function sendLine() {
    const ST = A().ST;
    const inp = $('#rpline');
    if (!inp) return;
    let t = inp.value.trim();
    if (!t) return;
    inp.value = '';
    SPK.draft = '';
    SPK.focus = true;
    typingStop();
    try {
      if (t.startsWith('/')) {
        const ci = $('#chatIn');
        if (ci) {
          ci.value = t;
          $('#chatSend').click();
        }
        return;
      }
      const EMO = window.OM_EMO;
      let EM = ''; /* 감정 연출 (js/emote.js): !감정 · 😮 버튼으로 붙인 것 · 표정 이름이 감정 이름이면 저절로 */
      let m;
      if ((m = atLabel(speakerChar(), t))) {
        const ok = await setStandByLabel(speakerChar(), m[0]);
        if (!ok) return;
        if (EMO) EM = EMO.fromLabel(m[0]);
        t = m[1];
        if (!t && !(EMO && EMO.parse(t).em)) {
          A().toast(`표정: ${m[0]}`);
          if (EM) setTimeout(() => emoNow(EM), 120);
          markRp(speakerChar(), { lab: m[0], em: EM });
          return;
        }
      }
      if (EMO) {
        const pe = EMO.parse(t);
        if (pe.em) {
          EM = pe.em;
          t = pe.text;
        }
        const pd = EMO.takePending();
        if (!EM && pd) EM = pd;
        if (!t) {
          if (EM) {
            emoNow(EM);
            markRp(speakerChar(), { lab: m ? m[0] : '', em: EM });
          }
          return;
        }
      }
      const sxc = speakerChar();
      const SX = sxc && ((sxc.stands || []).length >= 2 || portOn(sxc)) ? { sx: sxOf(sxc) } : {};
      if (EM) SX.em = EM;
      {
        const SY = A().chatSty ? A().chatSty() : {};
        if (Object.keys(SY).length) SX.sty = SY;
      } /* 11-09 망령 「채팅 설정 왜 적용 안 돼?」: RP 무대 입력줄로 보낸 줄에도 내 말 색(글자 · 닉네임 · 말풍선) */
      const tone = toneTake();
      const parts = splitMixed(t);
      for (let i = 0; i < parts.length; i++) {
        const SXi = Object.assign({}, SX);
        if (i) delete SXi.em;
        const said = parts.length > 1 ? parts[i] : toneText(modeText(parts[i]), tone);
        if (tone && isSaid(said)) SXi.tone = tone;
        await postLine(ST, said, SXi);
      }
    } catch (e) /* 좌석이 자기 캐릭터로 말하면 캐릭터 이름으로 남긴다 (플레이어 닉 X) */ {
      A().toast('보내지 못했다: ' + e.message);
    }
  }
  function act(k) {
    if (k === 'dsplit') {
      if (!gm()) return;
      const on = !R().dsplit;
      (async () => {
        await A().set(['rp', 'dsplit'], on ? true : null);
        A().toast(on ? '좌우 분리 — 모두의 무대에서 대사 상자를 스탠딩 옆으로' : '좌우 분리 끔');
      })();
      return;
    }
    if (k === 'fold') {
      rpFold = !rpFold;
      try {
        localStorage.setItem('om_rpfold', rpFold ? '1' : '');
      } catch (e) {}
      return A().renderScene();
    }
    if (k === 'map') {
      mapOpen = !mapOpen;
      return A().renderScene();
    }
    if (k === 'mfold') {
      mapUnfold = !mapUnfold;
      return A().renderScene();
    }
    if (k === 'deck')
      return window.OM_SK3R
        ? window.OM_SK3R.open()
        : window.OM_DECK_UI.open(); /* 11-04 망령: 덱 = 은열쇠 카드 관리 창 (예전 덱 창은 그 안 「예전 덱 창」) */
    if (k === 'phone') {
      const t = gm() ? meTrainer() : null;
      if (!window.OM_PHONE_UI)
        return A()
          .ensure('phone')
          .then(() => act('phone'))
          .catch(() => {});
      return window.OM_PHONE_UI.open(null, t ? { tid: t.id } : null);
    }
    /* 12-13 (웹툴 피드백) 「씬 오픈 옆에 있는 굴림/대화 버튼을 눌러도 반응이 없네요」: 시노비 방은 포켓몬 트레이너 대신 내 닌자로(sg_room rpAct) */
    if ((k === 'roll' || k === 'talk') && R().sys === 'sg' && window.OM_SG_UI && window.OM_SG_UI.rpAct) return window.OM_SG_UI.rpAct(k);
    if ((k === 'roll' || k === 'talk') && R().sys === 'kg' && window.OM_KG_UI) return window.OM_KG_UI.rpAct(k);
    /* 12-14 망령 「아컴호러는 괜찮은지 살펴봐」: 아컴호러 방은 굴림 = 탁자의 판정 고르기, 대화 = 채팅 칸으로(망캄호러 room/web.js rpAct) */
    if ((k === 'roll' || k === 'talk') && R().sys === 'mkh' && window.OM_MKH_UI) return window.OM_MKH_UI.rpAct(k);
    if (k === 'roll') {
      const K = window.OM_SKILL_UI;
      if (!K) return;
      const t = gm() ? meTrainer() : null;
      return t ? K.openPlayer(t.id) : K.open();
    } /* 10-29 망령: GM 이 화자로 PC 를 골랐으면 그 트레이너 굴림 창 */
    if (k === 'talk') {
      const ST = A().ST;
      if (ST.role === 'seat') {
        SPK.key = 'me';
      } else {
        const t = meTrainer();
        if (t) SPK.key = 'as:' + t.name;
      }
      A().renderScene();
      const inp = $('#rpline');
      if (inp) inp.focus();
      return;
    }
    if (k === 'sound') {
      bgmSoundOn();
      A().renderScene();
      return;
    }
    if (k === 'bgmstop') {
      (async () => {
        if (!(await askOk('BGM 을 모두에게 정지할까?', '정지', '그만'))) return;
        A().set(['rp', 'bgm'], null);
      })();
      return;
    }
    if (k === 'mute') {
      userMuted = true;
      unlocked = false;
      if (audio) {
        audio.pause();
        audio = null;
      }
      lastBgm = '';
      A().renderScene();
      return;
    }
    if (k === 'gm') return openConsole();
    if (k === 'centerx') return A().set(['rp', 'center'], null);
    if (k === 'stand') return openMyStand();
    if (k === 'qbg') {
      QB.con = false;
      return quickBg();
    }
    if (k === 'calview') {
      A().view = 'calendar';
      return A().renderScene();
    }
    if (k === 'phase') {
      const PH = ['아침', '점심', '오후', '저녁', '밤', '심야'];
      const cur = (A().ST.state.calendar || {}).phase || '';
      const n = PH[(PH.indexOf(cur) + 1) % PH.length];
      return A()
        .set(['calendar', 'phase'], n)
        .then(() => A().sysLog(`시간대: ${n}`));
    }
    if (k === 'npcadd') return openPeople('new');
    if (k === 'people') return openPeople();
    if (k === 'extra') return openExtras();
    if (k === 'spkedit') {
      const key = SPK.key;
      if (key === 'gm' && gm()) return openStands(myGmKey());
      if (!key || key === 'gm' || key === 'me') return A().toast('먼저 인물을 골라 줘');
      return openStands(key);
    }
    if (k === 'spkmgr') return openSpkMgr();
    if (k === 'notice') return openConsole('notice');
    if (k === 'scene') return openConsole('scene');
    if (k === 'ctimer') return window.OM_CTIMER && window.OM_CTIMER.open(); /* 11-11 커뮤 장면 타이머 (js/ctimer_ui.js) */
    if (k === 'clues') return gcGoClue();
    if (k === 'qbgm') return quickBgm();
    if (k === 'log') return openLog();
    if (k === 'cluebox') return openClueBox();
    if (k === 'vote') return openVote();
  }
