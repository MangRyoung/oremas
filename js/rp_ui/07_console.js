  /* ── 조각 07_console.js — GM 콘솔 ── */
  /* ----- GM 콘솔 (맵툴 Lib:GM 콘솔 = 배경 · 음악 · 공지 · 지도 · 무대 · 연출) -----
    왼쪽 탭 + 위 「지금」 띠(배경 · BGM · 자막 · 중앙 그림 · 파티 위치, 눌러 그 탭으로 · × 로 바로 끄기). 배경 탭은 배경 창(quickBg)을 그대로 안에 띄운다.
    설정 칸은 고치면 바로 저장(저장 버튼 없음). 창을 닫지 않고 계속 쓴다 */
  /* 11-03 감우 (검토 20-12): 콘솔은 마지막에 쓴 탭으로 열린다 (이 브라우저 om_gctab) · 맨 위 「최근」 띠 (배경 3 · 곡 3 · 공지 2 — rp.recentBg · rp.recentBgm · rp.recentNt) */
  const GC = {
    tab: (() => {
      try {
        return localStorage.getItem('om_gctab') || 'bg';
      } catch (e) {
        return 'bg';
      }
    })(),
    nEdit: false,
    seQ: ''
  };
  /* 연출 탭 카드: 제목 띠(눌러 접기) + 오른쪽 바로 쓰는 단추. 접은 칸은 이 브라우저에 기억 (om_gcfold = {칸:1}) — 11-03 망령 「연출 · 단서 UI 개선」 */
  const GCF = (() => {
    try {
      return JSON.parse(localStorage.getItem('om_gcfold') || '{}') || {};
    } catch (e) {
      return {};
    }
  })();
  function gcFold(k, v) {
    if (v) GCF[k] = 1;
    else delete GCF[k];
    try {
      localStorage.setItem('om_gcfold', JSON.stringify(GCF));
    } catch (e) {}
  }
  function gcCard(k, title, note, acts, inner, cls) {
    return `<section class="gcard ${cls || ''} ${GCF[k] ? 'fold' : ''}" data-gcard="${k}"><header class="gcard-h"><button type="button" class="gcard-tg" data-gfold="${k}" title="접기 · 펴기"><i aria-hidden="true">▾</i><b>${title}</b></button>${note ? `<span class="note">${note}</span>` : ''}<span class="sp"></span>${acts ? `<div class="gcard-go">${acts}</div>` : ''}</header><div class="gcard-b">${inner}</div></section>`;
  }
  /* 「단서 카드」 칸으로 — 접혀 있으면 편다 (단서 버튼 · 보관함 「보내기」) */
  function gcGoClue() {
    gcFold('clue', 0);
    openConsole('etc');
    setTimeout(() => {
      const g = document.querySelector('.gcclue');
      if (g) {
        g.classList.remove('fold');
        g.scrollIntoView({ block: 'start' });
      }
    }, 60);
  }
  const GC_TABS = [
    ['bg', '🖼', '배경'],
    ['bgm', '♪', '음악'],
    ['notice', '📢', '공지'],
    ['map', '🗺', '지도'],
    ['stage', '🎭', '무대'],
    ['scene', '🎬', '씬'],
    ['etc', '✨', '연출'],
    ['se', '🔊', '효과음'],
    ['misc', '✉', '귓속말 · 명령']
  ];
  function gcShell(tab, inner) {
    const r = R();
    const M = mapS();
    const loc = M.locs.find(x => x.n === M.party.n);
    const cap = r.caption || {};
    const now = [
      `<button class="gcn ${r.bg && r.bg.src ? '' : 'off'}" data-gnow="bg"><i class="th" style="${r.bg && r.bg.src ? `background-image:url('${cssu(r.bg.src)}')` : ''}"></i><span><small>배경</small><b>${esc(r.bg && r.bg.src ? r.bg.name || '이름 없음' : '없음')}</b></span>${r.bg && r.bg.src ? '<u data-gx="bgx" title="배경 지우기">×</u>' : ''}</button>`,
      `<button class="gcn ${r.bgm && r.bgm.src ? '' : 'off'}" data-gnow="bgm"><i class="ic">♪</i><span><small>BGM</small><b>${esc(r.bgm && r.bgm.src ? r.bgm.title || '곡' : '없음')}</b></span>${r.bgm && r.bgm.src ? '<u data-gx="bgmx" title="모두에게 정지">■</u>' : ''}</button>`,
      cap.fixed && cap.text
        ? `<button class="gcn" data-gnow="stage"><i class="ic">💬</i><span><small>고정 자막</small><b>${esc(cap.text)}</b></span><u data-gx="capx" title="자막 풀기">×</u></button>`
        : '',
      r.center && r.center.src
        ? `<button class="gcn" data-gnow="etc"><i class="th" style="background-image:url('${cssu(r.center.src)}')"></i><span><small>중앙 그림</small><b>띄우는 중</b></span><u data-gx="centerx" title="내리기">×</u></button>`
        : '',
      M.img && M.locs.length
        ? `<button class="gcn ${loc ? '' : 'off'}" data-gnow="map"><i class="ic">📍</i><span><small>파티</small><b>${loc ? loc.n + '. ' + esc(loc.name) : '—'}</b></span></button>`
        : ''
    ].join('');
    const rb = (r.recentBg || [])
        .map(bgOf)
        .filter(x => x && x.src)
        .slice(0, 3),
      rm = (r.recentBgm || []).filter(x => x && bgmUrl(x.g, x.s)).slice(0, 3),
      rn = (r.recentNt || [])
        .map(id => notices().find(n => n.id === id))
        .filter(Boolean)
        .slice(0, 2);
    const recent =
      rb.length + rm.length + rn.length
        ? `<div class="gcrecent"><small>최근</small>${rb.map(x => `<button class="gcr ${r.bg && r.bg.src === x.src ? 'on' : ''}" data-grb="${esc(x.k)}" title="배경 「${esc(x.l)}」 — 바로 적용"><i style="background-image:url('${cssu(x.src)}')"></i>${esc(x.l)}</button>`).join('')}${rm.map(x => `<button class="gcr ${r.bgm && r.bgm.title === x.s && r.bgm.group === x.g ? 'on' : ''}" data-grm="${esc(x.g)}\u0001${esc(x.s)}" title="${esc(gshort(x.g))} — 모두에게 재생">♪ ${esc(x.s)}</button>`).join('')}${rn.map(n => `<button class="gcr nt" data-grn="${esc(n.id)}" style="--c:${esc(n.color || '#d9243f')}" title="공지 「${esc(n.title || n.name)}」 — 바로 띄우기">📢 ${esc(n.name)}</button>`).join('')}</div>`
        : '';
    const md = A()
      .openModal(`<div class="gcx"><div class="gchead"><h2>GM 콘솔</h2><div class="gcnow">${now}</div><button class="btn ghost" data-x>닫기</button></div>${recent}
   <div class="gccols"><nav class="gcnav">${GC_TABS.map(([k, ic, n]) => `<button class="gct ${tab === k ? 'on' : ''}" data-gcn="${k}"><i>${ic}</i><span>${n}</span></button>`).join('')}</nav><div class="gcmain" id="gcmain">${inner}</div></div></div>`);
    md.classList.add('gcmodal');
    md.querySelectorAll('[data-gcn]').forEach(b => (b.onclick = () => openConsole(b.dataset.gcn)));
    md.querySelectorAll('[data-grb]').forEach(
      b =>
        (b.onclick = async () => {
          const it = bgOf(b.dataset.grb);
          if (!it) return;
          await A().set(['rp', 'bg'], { src: it.src, name: it.l, at: Date.now() });
          await A().set(['rp', 'recentBg'], [it.k, ...(R().recentBg || []).filter(x => x !== it.k)].slice(0, 12));
          A().toast(`배경: ${it.l}`);
          openConsole();
        })
    );
    md.querySelectorAll('[data-grm]').forEach(
      b =>
        (b.onclick = () => {
          const [g, sn] = b.dataset.grm.split('\u0001');
          playAll(g, sn, () => openConsole());
        })
    );
    md.querySelectorAll('[data-grn]').forEach(
      b =>
        (b.onclick = async () => {
          const n = notices().find(x => x.id === b.dataset.grn);
          if (!n) return;
          await fireNotice(n);
          A().toast(`공지: ${n.name}`);
          openConsole();
        })
    );
    md.querySelectorAll('[data-gnow]').forEach(
      b =>
        (b.onclick = async e => {
          const x = e.target.closest('[data-gx]');
          if (!x) return openConsole(b.dataset.gnow);
          e.stopPropagation();
          const k = x.dataset.gx;
          if (k === 'bgx') await A().set(['rp', 'bg'], null);
          else if (k === 'bgmx') await A().set(['rp', 'bgm'], null);
          else if (k === 'capx') await A().set(['rp', 'caption'], null);
          else if (k === 'centerx') await A().set(['rp', 'center'], null);
          openConsole();
        })
    );
    const mn = $('#gcmain', md);
    if (mn) mn.scrollTop = GC.top && GC.top.t === tab ? GC.top.y : 0;
    if (mn)
      mn.addEventListener('scroll', () => {
        GC.top = { t: tab, y: mn.scrollTop };
      });
    return md;
  }
  function openConsole(tab) {
    if (!GC_TABS.some(x => x[0] === GC.tab)) GC.tab = 'bg';
    if (tab && tab !== GC.tab) {
      GC.tab = tab;
      GC.top = null;
      try {
        localStorage.setItem('om_gctab', tab);
      } catch (e) {}
    }
    const r = R();
    const ST = A().ST;
    if (GC.tab === 'bg') {
      QB.con = true;
      return quickBg();
    }
    const re = () => openConsole();
    let body = '';
    const sec = (t, note) => `<div class="gcsec"><h3>${t}</h3>${note ? `<span class="note">${note}</span>` : ''}</div>`;
    if (GC.tab === 'bgm') body = `<div id="bgmpanel">${bgmPanelHtml()}</div>`;
    else if (GC.tab === 'notice') {
      const ns = notices();
      body = `${sec('공지 띄우기', '누르면 모두에게 배너 + 로그')}<input type="text" id="gsub" class="gcwide" placeholder="멘트를 바꿔 보내기 — 비우면 저장된 멘트">
    <div class="gcnot">${ns.map((n, i) => `<button class="gno" data-gc="note" data-i="${i}" style="--c:${esc(n.color)}"><b>${esc(n.name)}</b><span>${esc(n.title && n.title !== n.name ? n.title : '')}${n.ment ? `${n.title && n.title !== n.name ? ' · ' : ''}${esc(n.ment)}` : ''}</span>${n.bgm === 'stop' ? '<em>BGM 정지</em>' : ''}</button>`).join('')}<button class="gno cut" data-gc="cut" style="--c:#5b6278"><b>절취선</b><span>로그에 가로줄</span></button></div>
    <details class="gcdet" id="gnd" ${GC.nEdit ? 'open' : ''}><summary>공지 고치기 <span class="note">고치면 바로 저장</span></summary>
     <div class="gnrows" id="ntab">${ns
       .map(
         (n, i) =>
           `<div class="gnr"><input type="color" data-nc value="${esc(n.color)}" title="색"><input type="text" data-nn value="${esc(n.name)}" placeholder="버튼 이름"><input type="text" data-nt value="${esc(n.title)}" placeholder="배너 제목"><input type="text" data-nm value="${esc(n.ment)}" placeholder="멘트"><select data-nb><option value="" ${!n.bgm ? 'selected' : ''}>BGM 그대로</option><option value="stop" ${n.bgm === 'stop' ? 'selected' : ''}>BGM 정지</option></select><select data-ns title="효과음"><option value="" ${!n.se ? 'selected' : ''}>효과음 자동</option>${[
             ['none', '소리 없음'],
             ['Ping2', 'Ping2 (띵)'],
             ['Draw', 'Draw (공개)'],
             ['Ping', 'Ping (경고)'],
             ['dice', 'dice (주사위)'],
             ['Blow', 'Blow (타격)']
           ]
             .map(([v, l]) => `<option value="${v}" ${n.se === v ? 'selected' : ''}>${l}</option>`)
             .join('')}</select><button class="btn xs ghost danger" data-gc="ndel" data-i="${i}" title="지우기">×</button></div>`
       )
       .join('')}</div>
     <div class="row" style="margin-top:8px"><button class="btn xs" data-gc="nadd">＋ 공지</button><span class="sp"></span><button class="btn xs ghost" data-gc="nreset">기본값으로</button></div></details>`;
    } else if (GC.tab === 'map') {
      const M = mapS();
      const W = (M.img || {}).w || 1000,
        H = (M.img || {}).h || 700;
      const pins = M.img
        ? M.locs
            .map(l => {
              const h = M.vis[l.n] == 1;
              return `<button class="gmp ${h ? 'hid' : ''} ${M.party.n === l.n ? 'pc' : ''}" data-gc="pgo" data-n="${l.n}" style="left:${(l.x / W) * 100}%;top:${(l.y / H) * 100}%" title="${esc(l.name)}${h ? ' (가림)' : ''} — 눌러서 파티 이동"><b>${M.party.n === l.n ? 'PC' : l.n}</b></button>`;
            })
            .join('')
        : '';
      body = `<div class="gcmap"><div>${M.img ? `<div class="gmmini" style="aspect-ratio:${W}/${H};background-image:url('${cssu(M.img.src)}')">${pins}</div><div class="small dim" style="margin-top:4px">번호를 누르면 파티가 그곳으로 간다${M.reveal ? ' (가린 곳이면 함께 공개)' : ''}. 흐린 번호는 가린 장소.</div>` : `<div class="gcempty">지도 그림이 없다<br><button class="btn sm" data-gc="mapmgr" data-t="img">지도 그림 올리기</button></div>`}</div>
    <div>${sec('파티')}<div class="row"><button class="btn sm ${M.party.vis ? '' : 'pri'}" data-gc="pvis">${M.party.vis ? '👁 핀 보임' : '🙈 핀 숨김'}</button><label class="small"><input type="checkbox" data-gc="reveal" ${M.reveal ? 'checked' : ''}> 가린 곳으로 가면 함께 공개</label></div>
     ${sec('장소', `${M.locs.filter(l => M.vis[l.n] != 1).length}/${M.locs.length} 공개`)}<div class="gmlocs">${
       M.locs
         .map(l => {
           const h = M.vis[l.n] == 1;
           return `<div class="gml ${h ? 'hid' : ''} ${M.party.n === l.n ? 'pc' : ''}"><span class="no">${l.n}</span><span class="nm">${esc(l.name)}</span>${M.party.n === l.n ? '<span class="tag me">파티</span>' : `<button class="btn xs ghost" data-gc="pgo" data-n="${l.n}">이동</button>`}${locBg(l) ? `<button class="btn xs ghost lbbtn" data-gc="lbguse" data-n="${l.n}" title="무대 배경을 「${esc(l.bg.name || '')}」 로"><i class="lbmini" style="background-image:url('${cssu(l.bg.src)}')"></i></button>` : ''}<button class="btn xs ${h ? 'pri' : 'ghost'}" data-gc="lvis" data-n="${l.n}">${h ? '🙈' : '👁'}</button></div>`;
         })
         .join('') || '<div class="small dim">장소가 없다</div>'
     }</div>
     <div class="row" style="margin-top:10px"><button class="btn sm" data-gc="mapmgr" data-t="loc">지도 관리 (장소 · 루트 · 인물)</button><button class="btn sm ghost" data-gc="mapopen">${mapOpen ? '무대 지도 닫기' : '무대에 지도 열기'}</button></div></div></div>`;
    } else if (GC.tab === 'stage') {
      const manual = r.stage || {};
      const chars = [
        { key: 'gm', name: 'GM' },
        ...Object.keys(gmProfs())
          .filter(n => gmProfs()[n])
          .map(n => ({ key: 'gm@' + n, name: 'GM · ' + n })),
        ...Object.values((ST.state.roster || {}).trainers || {}).map(t => ({ key: t.id, name: t.name })),
        ...Object.values((ST.state.graph || {}).nodes || {})
          .filter(n => n.kind !== 'org')
          .map(n => ({ key: 'npc:' + n.name, name: n.name + ' (NPC)' }))
      ];
      const slotCard = s => {
        const m = manual[s] || {};
        const c = m.key ? charOf(m.key) : null;
        const src = c ? standSrc(c) : '';
        return `<div class="gss ${m.key ? 'set' : ''}"><div class="gssp ${m.flip ? 'flip' : ''}" style="${src ? `background-image:url('${cssu(src)}')` : ''}">${src ? '' : `<span>${m.key ? '그림 없음' : '자동'}</span>`}</div><b>${{ left: '왼쪽', center: '가운데', right: '오른쪽' }[s]}</b><select data-slot="${s}"><option value="">(자동 — 말하는 사람)</option>${chars.map(x => `<option value="${esc(x.key)}" ${m.key === x.key ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><label class="small"><input type="checkbox" data-flip="${s}" ${m.flip ? 'checked' : ''} ${m.key ? '' : 'disabled'}> 좌우 반전</label></div>`;
      };
      const bb = r.bubble || {};
      const bslot = (k, l) =>
        `<div class="gbs">${bb[k] ? `<div class="gbpv" style="background-image:url('${cssu(bb[k])}')"><u data-gc="bubx" data-v="${k}" title="지우기">×</u></div>` : `<div class="updz mini gbdz ${k === 'r' ? 'fx' : ''}" id="bub_${k}" style="--defbub:url('${new URL('img/bubble/' + { c: 'plain', l: 'left', m: 'mid', r: 'left' }[k] + '.svg?v=3', location.href).href}')"><b>＋ 올리기</b><span>비우면 기본 그림</span><input type="file" accept="image/*" hidden></div>`}<small>${l}</small></div>`;
      body = `${sec('자리 고정', '고르면 바로 무대에 반영 · 비우면 말하는 사람이 자동으로 선다')}<div class="gslots">${SLOTS.map(slotCard).join('')}</div>
    <div class="row" style="margin-top:8px"><button class="btn sm ghost" data-gc="stageclear" title="자리 고정을 풀고 서 있는 스탠딩도 내린다">무대 비우기</button><span class="sp"></span><select id="gsc">${chars.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('')}</select><button class="btn sm" data-gc="stands">표정·스탠딩 편집</button></div>
    ${sec('고정 자막', (r.caption || {}).fixed ? '<b style="color:var(--ok)">고정 중</b>' : '비우면 채팅이 그대로 자막')}<div class="row"><input type="text" id="gcn" value="${esc((r.caption || {}).name || '')}" placeholder="이름" style="width:130px"><input type="text" id="gct" value="${esc((r.caption || {}).fixed ? r.caption.text || '' : '')}" placeholder="무대에 계속 띄워 둘 대사" style="flex:1"><button class="btn sm" data-gc="cap">고정</button>${(r.caption || {}).fixed ? '<button class="btn sm ghost" data-gc="capx">풀기</button>' : ''}</div>
    ${sec('대사 상자 모양', '그림 말풍선은 대사에만 — 꼬리는 말하는 사람 자리 쪽, 지문은 꼬리 없는 나레이션')}<div class="row gbm"><button class="btn sm ${bb.on ? 'ghost' : 'pri'}" data-gc="bubon" data-v="">기본 (검은 띠)</button><button class="btn sm ${bb.on ? 'pri' : 'ghost'}" data-gc="bubon" data-v="1">그림 말풍선</button></div>
    <div class="gbslots">${bslot('c', '꼬리 없음 · 지문·자막')}${bslot('l', '꼬리 왼쪽 · 왼쪽 화자')}${bslot('m', '꼬리 가운데 · 가운데 화자')}${bslot('r', '꼬리 오른쪽 · 오른쪽 화자')}</div><div class="small dim">900×400 가로 말풍선 기준 (움직이는 APNG 그대로). 한쪽 꼬리만 있으면 반대쪽은 뒤집어 쓴다. 비운 칸은 오레마스 기본 그림(검은 상자 · 흰 테두리)을 쓴다. 그림은 이 방 저장소에만.</div>
    ${(() => {
      const st = stOf(bb.st);
      return `<div class="gbst"><label>글꼴 <select id="gbf">${BUB_FONTS.map(([v, l]) => `<option value="${v}" ${(st.font || '') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
     <label>글자 크기 <input type="range" id="gbs" min="60" max="170" step="5" value="${st.fs}"><b id="gbs_v">${st.fs}%</b></label>
     <label>상자 크기 <input type="range" id="gbw" min="30" max="85" step="1" value="${st.w}"><b id="gbw_v">${st.w}%</b></label>
     <label>굵기 <select id="gbb">${[
       ['400', '보통'],
       ['500', '중간'],
       ['600', '조금 굵게'],
       ['', '굵게'],
       ['900', '아주 굵게']
     ]
       .map(([v, l]) => `<option value="${v}" ${String(st.wt || '') === v ? 'selected' : ''}>${l}</option>`)
       .join('')}</select></label>
     <button class="btn xs ghost" data-gc="bubst0">원래대로</button><button class="btn xs ghost" data-gc="bubstcp" title="지금 무대 설정 값을 글자로 복사 (반디에게 보내면 코드 기본값으로 넣는다)">값 복사</button></div>
     ${(() => {
       /* 10-23 망령: 예시 무대에서 가운데 · 왼쪽 · 오른쪽 대사창과 지문 상자를 끌어서 옮긴다 (st.dx/dy · lx/ly · rx/ry · nx/ny = 무대 폭·높이의 %) */ const bgs =
         (r.bg || {}).src;
       const w = (+st.w || 52) * BUB_PC;
       const u = k => new URL('img/bubble/' + k + '.svg?v=3', location.href).href;
       const box = g => {
         const x = st[g.kx] || 0,
           y = st[g.ky] || 0;
         return `<div class="gbpbox ${g.k}" id="gbp_${g.k}" style="width:${w}%;left:calc(${g.base(w)}% + ${x}%);bottom:calc(${g.b0}% + ${y}%)"><i class="gbpbg" style="background-image:url('${cssu(g.src)}')${g.flip ? ';transform:scaleX(-1)' : ''}"></i><span class="gbpn">${g.lab}</span><span class="gbpt">${g.txt}</span></div>`;
       };
       const G = GBP.map(g =>
         Object.assign({}, g, {
           src:
             g.k === 'd'
               ? (bb.on && bb.m) || u('mid')
               : g.k === 'l'
                 ? (bb.on && bb.l) || u('left')
                 : g.k === 'r'
                   ? (bb.on && bb.r) || u('left')
                   : (bb.on && bb.c) || u('plain'),
           flip: g.k === 'r' && !(bb.on && bb.r)
         })
       );
       return `<div class="gbpos"><div class="gbph"><b>대사창 · 지문 상자 위치</b><span class="small dim">고를 상자를 누르고 예시 상자를 끌어서 옮기면 무대에 바로 보이고, 손을 떼면 저장</span><span class="sp"></span><span class="gbpsel">${GBP.map((g, n) => `<button class="btn xs ${n ? 'ghost' : 'pri'}" data-gbp="${g.k}">${g.btn}</button>`).join('')}</span><button class="btn xs ghost" id="gbp0">위치만 원래대로</button></div>
       <div class="gbpst" data-sel="d" id="gbpst" style="${bgs ? `background-image:url('${cssu(bgs)}')` : ''}">${G.map(box).join('')}</div></div>`;
     })()}<div class="small dim">글꼴 · 글자 크기 · 굵기는 기본 띠와 그림 말풍선 모두에, 상자 크기는 그림 말풍선에, 대사창 · 지문 상자 높이는 둘 다에 (무대 높이의 %, + 는 위로). 움직이면 무대에 바로 미리 보이고 손을 떼면 모두에게 저장된다.</div>`;
    })()}`;
    } else if (GC.tab === 'scene') {
      const L = scenes();
      const cal = ST.state.calendar || {};
      const card = (sc, i) => {
        const bgs = sc.bg && sc.bg.src;
        const st = sc.stage || {};
        const names = SLOTS.map(k => (st[k] && st[k].key ? (charOf(st[k].key) || {}).name || st[k].key : '')).filter(Boolean);
        const id = esc(sc.id);
        const sub = sc.sub ? String(sc.sub).trim().replace(/\s+/g, ' ') : '';
        return `<div class="gsc ${sc.from === 'notes' ? 'ntsc' : ''}"><div class="gscth" style="${bgs ? `background-image:url('${cssu(bgs)}')` : ''}">${bgs ? '' : '<span>배경 없음</span>'}</div><div class="gscbd"><b>${esc(sc.name || '(이름 없음)')}${sc.from === 'notes' ? ' <small class="gscfrom" title="세션 노트 「▶ 웹툴로」 가 보낸 장면">노트에서</small>' : ''}</b>
     <div class="gscl"><span>🖼 ${esc(sc.bg && sc.bg.src ? sc.bg.name || '이름 없는 배경' : '없음')}</span><span>♪ ${esc(sc.bgm && sc.bgm.src ? sc.bgm.title || '곡' : '정지')}</span><span>🎭 ${names.length ? esc(names.join(' · ')) : '자동'}</span><span>💬 ${sc.cap && sc.cap.text ? esc(sc.cap.text) : '없음'}</span>${sc.wx || sc.ph ? `<span>☀ ${esc([sc.wx, sc.ph].filter(Boolean).join(' · '))}</span>` : ''}${sub ? `<span class="gscsub" title="${esc(sub)}">📖 ${esc(sub.length > 60 ? sub.slice(0, 60) + '…' : sub)}</span>` : ''}</div>
     <div class="gsca"><button class="btn xs pri" data-gc="scuse" data-id="${id}" title="배경 · BGM · 자리 · 자막을 한 번에${sub ? ' (노트 낭독문은 나레이션 줄로)' : ''}">적용</button><button class="btn xs" data-gc="scren" data-id="${id}" title="이름 바꾸기">이름</button><button class="btn xs ghost" data-gc="scover" data-id="${id}" title="지금 무대 모습으로 이 프리셋을 덮어쓴다">지금 무대로</button><span class="sp"></span><button class="btn xs ghost" data-gc="scmv" data-id="${id}" data-d="-1" ${i <= 0 ? 'disabled' : ''}>▲</button><button class="btn xs ghost" data-gc="scmv" data-id="${id}" data-d="1" ${i >= L.length - 1 ? 'disabled' : ''}>▼</button><button class="btn xs ghost danger" data-gc="scdel" data-id="${id}">×</button></div></div></div>`;
      };
      body = `${sec('씬 프리셋', '배경 + BGM + 스탠딩 자리 + 고정 자막(+ 날씨 · 시간대)을 이름 붙여 두고 한 번에 적용 — 플레이어에겐 보이지 않는다')}
    <div class="row gscnew"><input type="text" id="gscn" placeholder="프리셋 이름 (예: 1화 교실 · 아침)" style="flex:1"><label class="small" title="캘린더의 날씨 · 시간대도 함께 저장한다"><input type="checkbox" id="gscwx" ${GC.scWx ? 'checked' : ''}> 날씨 · 시간대 포함</label><button class="btn sm pri" data-gc="scsave">지금 무대를 프리셋으로</button></div>
    <div class="small dim" style="margin:-2px 0 8px">지금: 🖼 ${esc(r.bg && r.bg.src ? r.bg.name || '이름 없는 배경' : '없음')} · ♪ ${esc(r.bgm && r.bgm.src ? r.bgm.title : '정지')} · 🎭 ${esc(
      SLOTS.map(k => ((r.stage || {})[k] && r.stage[k].key ? (charOf(r.stage[k].key) || {}).name || r.stage[k].key : ''))
        .filter(Boolean)
        .join(' · ') || '자동'
    )} · 💬 ${esc((r.caption || {}).fixed && r.caption.text ? r.caption.text : '없음')}${cal.weather || cal.phase ? ' · ☀ ' + esc([cal.weather, cal.phase].filter(Boolean).join(' · ')) : ''}</div>
    <div class="gscs">${L.map(card).join('') || '<div class="gcempty">아직 프리셋이 없다 — 무대를 꾸민 뒤 위 칸에 이름을 적고 「지금 무대를 프리셋으로」</div>'}</div>`;
    } else if (GC.tab === 'etc') {
      const CI = R().cutin || {};
      const sel = (id, cur, opts) =>
        `<select id="${id}" data-ci>${opts.map(([v, l]) => `<option value="${v}" ${String(cur) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
      /* 11-03 14:01 망령 「연출이랑 단서카드 보관소 UI 개선」: 섹션을 카드(제목 띠)로 묶고, 바로 쓰는 단추는 제목 띠 오른쪽에 크게 · 설정은 접기(이 브라우저 om_gcfold) — 저장 키 · 함수는 그대로 */
      const row = (l, ctl) => `<label class="gfrow"><span>${l}</span>${ctl}</label>`;
      const on = r.center && r.center.src;
      body = `<div class="gcfx">${gcCard(
        'cut',
        '컷인 · 연출',
        '설정은 고치면 바로 저장',
        `<button class="btn pri" data-gc="cutvs" title="VS 컷인 — 지금 모두에게">▶ VS</button><button class="btn" data-gc="cutwarn" title="경고 연출 — 지금 모두에게">▶ 경고</button><button class="btn ghost" data-gc="cuttest" title="컷인 시험 (GM 컷인 한 번)">시험</button>`,
        `<div class="gfgrid"><div class="gfcol"><small>켜고 끄기</small>${row(
          '시합 개시',
          sel('gci_start', CI.start || 'vs', [
            ['vs', '일반 (VS 컷인)'],
            ['warn', '경고 (위험 등장)'],
            ['off', '끄기']
          ])
        )}${row(
          '컷인 전체',
          sel('gci_on', String(CI.on) === '0' ? '0' : '1', [
            ['1', '켜기'],
            ['0', '끄기']
          ])
        )}${row(
          '지령·명령 컷인',
          sel('gci_ord', String(CI.ord) === '0' ? '0' : '1', [
            ['1', '켜기'],
            ['0', '끄기']
          ])
        )}${row(
          '포텐셜 컷인',
          sel('gci_pot', CI.pot || 'excl', [
            ['excl', '전용·고유만'],
            ['all', '모두'],
            ['none', '끄기']
          ])
        )}</div>
      <div class="gfcol"><small>모양</small>${row('크기 %', `<input type="number" class="n" id="gci_sc" data-ci value="${CI.sc || 70}" min="40" max="120">`)}${row(
        '위치',
        sel('gci_pos', CI.pos || 'mid', [
          ['mid', '가운데'],
          ['top', '위'],
          ['bot', '아래']
        ])
      )}${row('경고 제목', `<input type="text" id="gci_wt" data-ci value="${esc(CI.warnTitle || '')}" placeholder="강적 출현">`)}</div></div>`
      )}
    ${gcCard(
      'center',
      '중앙 그림',
      '무대 한가운데 크게 — 증거 · 편지 · 장면 컷',
      `${on ? '<button class="btn ghost" data-gc="centerx" title="모두의 무대에서 내리기">내리기</button>' : ''}<button class="btn pri" data-gc="center" title="아래 주소의 그림을 모두에게">띄우기</button>`,
      `<div class="gcctr"><div class="gcpv ${on ? 'on' : ''}" style="${on ? `background-image:url('${cssu(r.center.src)}')` : ''}">${on ? '<i>띄우는 중</i>' : '<span>없음</span>'}</div>
      <div class="gcctr-r"><input type="text" id="gci" placeholder="그림 주소 https://… — 적고 「띄우기」"><div class="updz mini" id="gcidz"><b>＋ 그림 올리기</b><span>끌어 놓기 · 클릭 · Ctrl+V — 올리면 바로 띄운다</span><input type="file" accept="image/*" hidden></div></div></div>`
    )}
    ${clueConsoleHtml(r)}</div>`;
    } else if (GC.tab === 'se') {
      const SG = seList();
      body = `${sec('효과음', '누르면 모두에게 한 번 · 배틀의 명중/급소/빗나감/빈사/주사위/공개는 자동')}<div class="row"><input type="search" id="gseq" placeholder="효과음 이름으로 찾기" value="${esc(GC.seQ)}" style="flex:1"></div>
    <div class="gsel">${seRoomHtml()}${Object.keys(SG)
      .sort()
      .map(
        g =>
          `<div class="gseg" data-seg><div class="small dim">${esc(g.replace(/^\d+\.\s*/, ''))}</div><div class="gsec">${Object.keys(SG[g])
            .map(n => `<button class="chip" data-gc="se" data-n="${esc(n)}" data-q="${esc(n.toLowerCase())}">${esc(n)}</button>`)
            .join('')}</div></div>`
      )
      .join('')}</div>
    <div class="row" style="margin-top:8px"><input type="text" id="gseu" placeholder="목록에 없는 효과음 — 직링크 · 드롭박스 공유 링크 (mp3/wav)" style="flex:2 1 200px"><button class="btn sm" data-gc="seurl">울리기</button><input type="text" id="gsen" placeholder="이름" style="flex:1 1 90px"><button class="btn sm" data-gc="seadd">이 방에 더하기</button></div>`;
    } else {
      const seats = Object.entries(ST.state.seats || {});
      body = `${sec('귓속말', '받는 사람과 GM 만 본다')}${seats.length ? `<div class="row"><select id="gwto">${seats.map(([k, v]) => `<option value="${esc(k)}">${esc((((ST.state.roster || {}).trainers || {})[k] || {}).name || k)} (${esc(v.name)})</option>`).join('')}</select><input type="text" id="gwt" placeholder="메시지 — 엔터로 보내기" style="flex:1"><button class="btn sm pri" data-gc="whisper">보내기</button></div>` : '<div class="small dim">아직 자리에 앉은 플레이어가 없다</div>'}
    ${sec('채팅 명령')}<table class="t small gccmd"><tr><td><code>/as 이름 말</code></td><td>그 인물로 말하기 (관계도의 NPC 면 스탠딩·아바타가 따라온다)</td></tr><tr><td><code>@표정 말</code></td><td>표정(스탠딩)을 바꾸며 말하기</td></tr><tr><td><code>/s 라벨</code></td><td>표정만 바꾸기</td></tr><tr><td><code>*지문*</code></td><td>따옴표 없는 기울임 지문</td></tr><tr><td><code>/img 주소</code></td><td>채팅에 그림</td></tr><tr><td><code>/r 1d100</code></td><td>주사위</td></tr><tr><td><code>/gr 1d100</code></td><td>GM 비밀 굴림 — 나만 보이는 줄로, 줄의 「공개」를 누르면 같은 결과를 모두에게</td></tr><tr><td><code>/w 이름 말</code></td><td>귓속말 (GM 에게는 /w GM)</td></tr><tr><td><code>/령주</code></td><td>지금 화자의 령주 발동 연출 — 마스터는 3획에서 한 획씩 줄고, NPC 는 무제한</td></tr><tr><td><code>/령주 충전 이름</code></td><td>3획으로 채우기 (뒤에 1 을 붙이면 1획만 · <code>/령주 지정 이름 1</code> 은 남은 획을 1획으로)</td></tr><tr><td><code>/령주 시험 이름</code></td><td>시험용 령주 — 내 화면에만 뜨고 진짜 획은 그대로 (<code>/령주 시험 충전</code> 으로 다시 3획)</td></tr><tr><td><code>/clear</code></td><td>무대의 스탠딩 모두 내리기</td></tr></table>`;
    }
    const md = gcShell(GC.tab, body);
    /* 공지 고치기: 칸을 고치면 바로 저장 */
    const saveN = async () => {
      const rows = [...md.querySelectorAll('#ntab .gnr')]
        .map((tr, i) => ({
          id: 'n' + i,
          name: tr.querySelector('[data-nn]').value.trim(),
          title: tr.querySelector('[data-nt]').value.trim(),
          ment: tr.querySelector('[data-nm]').value,
          color: tr.querySelector('[data-nc]').value,
          bgm: tr.querySelector('[data-nb]').value,
          se: tr.querySelector('[data-ns]').value
        }))
        .filter(x => x.name);
      await A().set(['rp', 'notices'], rows);
      A().toast('공지를 저장했다');
    };
    md.querySelectorAll('#ntab input,#ntab select').forEach(x => x.addEventListener('change', saveN));
    const nd = $('#gnd', md);
    if (nd)
      nd.ontoggle = () => {
        GC.nEdit = nd.open;
      };
    md.querySelectorAll('[data-gfold]').forEach(
      b =>
        (b.onclick = () => {
          const cd = b.closest('.gcard');
          if (cd) gcFold(b.dataset.gfold, cd.classList.toggle('fold'));
        })
    );
    /* 연출 설정: 고치면 바로 저장 */
    md.querySelectorAll('[data-ci]').forEach(x =>
      x.addEventListener('change', async () => {
        const v = id => $('#' + id, md).value;
        const ci = Object.assign({}, R().cutin || {}, {
          start: v('gci_start'),
          on: v('gci_on'),
          ord: v('gci_ord'),
          pot: v('gci_pot'),
          sc: +v('gci_sc') || 70,
          pos: v('gci_pos'),
          warnTitle: v('gci_wt').trim()
        });
        await A().set(['rp', 'cutin'], ci);
        A().toast('연출 설정 저장');
      })
    );
    /* 자리 고정: 고르면 바로 */
    const saveSlots = async () => {
      const st = {};
      for (const s of SLOTS) {
        const v = md.querySelector(`[data-slot="${s}"]`).value;
        if (v) st[s] = { key: v, flip: md.querySelector(`[data-flip="${s}"]`).checked };
      }
      await A().set(['rp', 'stage'], Object.keys(st).length ? st : null);
      re();
    };
    md.querySelectorAll('[data-slot],[data-flip]').forEach(x => x.addEventListener('change', saveSlots));
    const sq = $('#gseq', md);
    if (sq) {
      const f = () => {
        const q = GC.seQ.trim().toLowerCase();
        md.querySelectorAll('[data-seg]').forEach(g => {
          let n = 0;
          g.querySelectorAll('[data-q]').forEach(b => {
            const on = !q || b.dataset.q.includes(q);
            b.style.display = on ? '' : 'none';
            if (on) n++;
          });
          g.style.display = n ? '' : 'none';
        });
      };
      sq.oninput = () => {
        GC.seQ = sq.value;
        f();
      };
      f();
    }
    const wt = $('#gwt', md);
    if (wt)
      wt.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          md.querySelector('[data-gc="whisper"]').click();
        }
      };
    md.querySelectorAll('[data-gc]').forEach(b => {
      const h = async () => {
        const k = b.dataset.gc;
        if (k === 'note') {
          const n = notices()[+b.dataset.i];
          const sub = $('#gsub', md).value.trim();
          await fireNotice(n, sub);
          return A().toast(`「${n.name}」 공지를 띄웠다`);
        }
        if (k === 'cut') {
          await A().sysLog('────────────────────');
          return A().toast('절취선');
        }
        if (k === 'nadd') {
          GC.nEdit = true;
          await A().set(
            ['rp', 'notices'],
            [...notices(), { id: 'n' + Date.now().toString(36), name: '새 공지', title: '', ment: '', color: '#d9243f' }]
          );
          return re();
        }
        if (k === 'ndel') {
          await A().set(
            ['rp', 'notices'],
            notices().filter((x, i) => i !== +b.dataset.i)
          );
          return re();
        }
        if (k === 'nreset') {
          if (!(await askOk('공지를 기본 8개로 되돌릴까?', '되돌린다', '그만'))) return re();
          await A().set(['rp', 'notices'], null);
          return re();
        }
        if (k === 'pgo') {
          await partyMove(+b.dataset.n);
          return re();
        }
        if (k === 'lvis') {
          await toggleLoc(+b.dataset.n);
          return re();
        }
        if (k === 'lbguse') {
          const l = mapS().locs.find(x => x.n === +b.dataset.n);
          if (l) await useLocBg(l);
          return re();
        }
        if (k === 'pvis') {
          const M = mapS();
          await saveMap({ party: Object.assign({}, M.party, { vis: M.party.vis ? 0 : 1 }) });
          return re();
        }
        if (k === 'reveal') {
          await saveMap({ reveal: b.checked ? 1 : 0 });
          return re();
        }
        if (k === 'mapmgr') return openMapMgr(b.dataset.t || 'loc');
        if (k === 'mapopen') {
          mapOpen = !mapOpen;
          A().renderScene();
          return re();
        }
        if (k === 'scsave') {
          const n = $('#gscn', md).value.trim();
          if (!n) return A().toast('프리셋 이름을 적어 줘');
          GC.scWx = $('#gscwx', md).checked;
          const sc = sceneNow(n, GC.scWx);
          await sceneWrite(sc.id, sc);
          A().toast(`「${n}」 프리셋을 저장했다`);
          return re();
        }
        if (k === 'scuse') {
          const sc = sceneOf(b.dataset.id);
          if (sc) await sceneApply(sc);
          return re();
        }
        if (k === 'scren') {
          const sc = sceneOf(b.dataset.id);
          if (!sc) return;
          const n = prompt('프리셋 이름', sc.name || '');
          if (n == null || !n.trim()) return;
          sc.name = n.trim();
          await sceneWrite(sc.id, sc);
          return re();
        }
        if (k === 'scover') {
          const sc = sceneOf(b.dataset.id);
          if (!sc) return;
          if (!(await askOk(`「${sc.name}」 을 지금 무대 모습으로 덮어쓸까?`, '덮어쓴다', '그만'))) return re();
          const nv = Object.assign(sceneNow(sc.name, !!(sc.wx || sc.ph)), { id: sc.id, _k: sc._k, ord: scOrd(sc), at: sc.at || Date.now() });
          if (sc.from) nv.from = sc.from;
          await sceneWrite(sc.id, nv);
          A().toast('덮어썼다');
          return re();
        }
        if (k === 'scmv') {
          const L = scenes();
          const j = L.findIndex(x => x.id === b.dataset.id),
            t = j + +b.dataset.d;
          if (j < 0 || t < 0 || t >= L.length) return;
          [L[j], L[t]] = [L[t], L[j]];
          await sceneReorder(L);
          return re();
        }
        if (k === 'scdel') {
          const sc = sceneOf(b.dataset.id);
          if (!sc || !confirm(`「${sc.name}」 프리셋을 지울까?`)) return;
          await sceneWrite(sc.id, null);
          return re();
        }
        if (k === 'stageclear') {
          await A().set(['rp', 'stage'], null);
          await DBS().addLog(ST.room, ST.secret, 'chat', ST.name, { t: '', clear: 1 });
          return re();
        }
        if (k === 'stands') return openStands($('#gsc', md).value);
        if (k === 'cap') {
          const t = $('#gct', md).value.trim();
          if (!t) return A().toast('자막을 적어 줘');
          await A().set(['rp', 'caption'], { name: $('#gcn', md).value.trim(), text: t, at: Date.now(), fixed: true });
          return re();
        }
        if (k === 'capx') {
          await A().set(['rp', 'caption'], null);
          return re();
        }
        if (k === 'bubon') {
          await A().set(['rp', 'bubble', 'on'], b.dataset.v ? true : null);
          return re();
        }
        if (k === 'bubx') {
          await A().set(['rp', 'bubble', b.dataset.v], null);
          return re();
        }
        if (k === 'bubst0') {
          await A().set(['rp', 'bubble', 'st'], null);
          return re();
        }
        if (k === 'bubstcp') {
          const t = '무대설정 ' + JSON.stringify(stOf((R().bubble || {}).st));
          let ok = false;
          try {
            await navigator.clipboard.writeText(t);
            ok = true;
          } catch (e) {}
          if (ok) A().toast('복사했다 — 반디에게 붙여 넣어 줘');
          else prompt('이 글을 길게 눌러 복사', t);
          return;
        }
        if (k === 'center') {
          const u = $('#gci', md).value.trim();
          if (!u) {
            const cd = b.closest('.gcard');
            if (cd) {
              cd.classList.remove('fold');
              gcFold('center', 0);
            }
            const f = $('#gci', md);
            if (f) f.focus();
            return A().toast('그림 주소를 적거나 그림을 올려 줘');
          }
          await A().set(['rp', 'center'], { src: u, at: Date.now() });
          return re();
        }
        if (k === 'centerx') {
          await A().set(['rp', 'center'], null);
          return re();
        }
        if (['clue', 'cluesave', 'clueupd'].includes(k)) {
          const c = {
            t: $('#gclt', md).value.trim().slice(0, 60),
            d: $('#gcld', md).value.trim().slice(0, 1200),
            img: $('#gcli', md).value.trim().slice(0, 600),
            g: $('#gclg', md).value.trim().slice(0, 30)
          };
          GC.clT = c.t;
          GC.clD = c.d;
          GC.clI = c.img;
          GC.clGr = c.g;
          if (!c.t && !c.d && !c.img) return A().toast('제목 · 설명 · 그림 중 하나는 있어야 한다');
          const L = (Array.isArray(R().clueLib) ? R().clueLib : []).slice();
          if (k === 'cluesave') {
            const it = Object.assign({ id: 'c' + Date.now().toString(36) }, c);
            L.unshift(it);
            await A().set(['rp', 'clueLib'], L.slice(0, 120));
            GC.clEdit = it.id;
            A().toast('단서 목록에 저장했다');
            return re();
          }
          if (k === 'clueupd') {
            const j = L.findIndex(x => x.id === GC.clEdit);
            if (j < 0) return A().toast('고치던 단서가 목록에 없다');
            L[j] = Object.assign({}, L[j], c);
            await A().set(['rp', 'clueLib'], L);
            A().toast('고친 내용을 저장했다');
            return re();
          }
          await showClueRp(Object.assign({}, c, GC.clEdit ? { id: GC.clEdit } : {}), GC.clTo && GC.clTo.length ? GC.clTo : 'all');
          return re();
        }
        if (k === 'clueto') {
          const id = b.dataset.id;
          if (!id) GC.clTo = [];
          else {
            const T = (GC.clTo || []).slice();
            const i = T.indexOf(id);
            if (i >= 0) T.splice(i, 1);
            else T.push(id);
            GC.clTo = T;
          }
          return re();
        }
        if (k === 'cluebox') return openClueBox();
        if (k === 'cluelib') {
          const c = (R().clueLib || []).find(x => x.id === b.dataset.id);
          if (c) await showClueRp(c, GC.clTo && GC.clTo.length ? GC.clTo : 'all');
          return re();
        }
        if (k === 'clueed') {
          const c = (R().clueLib || []).find(x => x.id === b.dataset.id);
          if (c) {
            GC.clT = c.t || '';
            GC.clD = c.d || '';
            GC.clI = c.img || '';
            GC.clGr = c.g || '';
            GC.clEdit = c.id;
          }
          gcFold('clue', 0);
          re();
          setTimeout(() => {
            const f = document.getElementById('gclt');
            if (f) {
              f.scrollIntoView({ block: 'center' });
              f.focus();
            }
          }, 50);
          return;
        }
        if (k === 'cluenew') {
          GC.clT = '';
          GC.clD = '';
          GC.clI = '';
          GC.clEdit = '';
          return re();
        }
        if (k === 'cluedel') {
          const c = (R().clueLib || []).find(x => x.id === b.dataset.id);
          if (!c || !confirm(`「${c.t || '단서'}」 를 목록에서 지울까?`)) return;
          const L = (R().clueLib || []).filter(x => x.id !== c.id);
          if (GC.clEdit === c.id) GC.clEdit = '';
          await A().set(['rp', 'clueLib'], L.length ? L : null);
          return re();
        }
        if (k === 'cluegrp') {
          GC.clG = b.dataset.g || '';
          return re();
        }
        if (k === 'cluemv') {
          const L = (R().clueLib || []).slice();
          const j = L.findIndex(x => x.id === b.dataset.id),
            t = j + +b.dataset.d;
          if (j < 0 || t < 0 || t >= L.length) return;
          [L[j], L[t]] = [L[t], L[j]];
          await A().set(['rp', 'clueLib'], L);
          return re();
        }
        if (k === 'cluex') {
          await A().set(['rp', 'clue'], null);
          return re();
        }
        if (k === 'se') {
          unlocked = true;
          return playSe(b.dataset.n);
        }
        if (k === 'seurl') {
          const u = direct($('#gseu', md).value);
          if (!u) return;
          unlocked = true;
          return playSe(u);
        }
        if (k === 'seadd') {
          const u = $('#gseu', md).value.trim(),
            n = $('#gsen', md).value.trim();
          if (!/^https?:/.test(u) || !n) return A().toast(n ? '소리 주소를 적어 줘' : '효과음 이름을 적어 줘');
          await seRoomAdd(n, u);
          return re();
        }
        if (k === 'seed') {
          GC.seEd = !GC.seEd;
          return re();
        }
        if (k === 'seren') {
          await seRoomRename(b.dataset.n);
          return re();
        }
        if (k === 'sedel') {
          await A().set(['rp', 'seX', b.dataset.n], null);
          return re();
        }
        if (k === 'cutvs' || k === 'cutwarn') {
          const B = window.OM_BATTLE_UI;
          if (!B || !B.startCut) return;
          unlocked = true;
          return B.startCut(k === 'cutvs' ? 'vs' : 'warn');
        }
        if (k === 'cuttest') {
          unlocked = true;
          return window.OM_CUTIN && window.OM_CUTIN.fire({ tok: 'gm', src: '', tag: 'GM', ment: '『컷인 시험』' });
        }
        if (k === 'whisper') {
          const to = $('#gwto', md).value,
            t = $('#gwt', md).value.trim();
          if (!to || !t) return;
          await DBS().addLog(ST.room, ST.secret, 'whisper', ST.name, {
            t,
            to,
            toName: (((ST.state.roster || {}).trainers || {})[to] || {}).name || to
          });
          $('#gwt', md).value = '';
          A().toast('보냈다');
          return;
        }
      };
      if (b.type === 'checkbox') b.onchange = h;
      else b.onclick = h;
    });
    if (GC.tab === 'bgm') bindBgmPanel(md, re);
    if ($('#gbf', md)) {
      const st0 = stOf((R().bubble || {}).st);
      const POS = {};
      for (const k of BUB_POS) POS[k] = +st0[k] || 0;
      const dif = (k, v) => (v === BUB_DEF[k] ? null : v); /* 기본값(BUB_DEF)과 다른 것만 저장 */
      const rd = () => ({
        font: dif('font', $('#gbf', md).value),
        fs: dif('fs', +$('#gbs', md).value),
        w: dif('w', +$('#gbw', md).value),
        ...Object.fromEntries(BUB_POS.map(k => [k, dif(k, POS[k])])),
        wt: $('#gbb', md).value === wtBase($('#gbf', md).value) ? null : $('#gbb', md).value
      });
      const live = () => {
        const v = stOf(rd());
        $('#gbs_v', md).textContent = v.fs + '%';
        $('#gbw_v', md).textContent = v.w + '%';
        const d = document.getElementById('dlg');
        if (d) bubStyle(d, v);
        const p = $('#gbpst', md);
        if (p) bubStyle(p, v);
      };
      const save = async () => {
        live();
        const v = rd();
        for (const k in v) if (v[k] == null) delete v[k];
        await A().set(['rp', 'bubble', 'st'], Object.keys(v).length ? v : null);
      };
      ['#gbs', '#gbw'].forEach(q => {
        const e = $(q, md);
        e.oninput = live;
        e.onchange = save;
      });
      /* 예시 무대 끌기 */
      const pst = $('#gbpst', md);
      const drag = g => {
        const el = $('#gbp_' + g.k, md);
        const kx = g.kx,
          ky = g.ky,
          b0 = g.b0;
        if (!el) return;
        el.onpointerdown = e => {
          e.preventDefault();
          el.setPointerCapture(e.pointerId);
          const R = pst.getBoundingClientRect();
          const sx = e.clientX,
            sy = e.clientY,
            x0 = POS[kx] || 0,
            y0 = POS[ky] || 0;
          el.classList.add('drag');
          const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v * 2) / 2));
          const w = (+$('#gbw', md).value || 52) * BUB_PC;
          const bx = g.base(w);
          el.onpointermove = ev => {
            POS[kx] = clamp(x0 + ((ev.clientX - sx) / R.width) * 100, -bx - 2, 100 - w - bx + 2);
            POS[ky] = clamp(y0 - ((ev.clientY - sy) / R.height) * 100, -b0 - 6, 80);
            el.style.left = `calc(${bx}% + ${POS[kx]}%)`;
            el.style.bottom = `calc(${b0}% + ${POS[ky]}%)`;
            live();
          };
          el.onpointerup = el.onpointercancel = () => {
            el.onpointermove = null;
            el.onpointerup = null;
            el.classList.remove('drag');
            save();
          };
        };
      };
      GBP.forEach(drag);
      md.querySelectorAll('[data-gbp]').forEach(
        b =>
          (b.onclick = () => {
            const k = b.dataset.gbp;
            pst.dataset.sel = k;
            md.querySelectorAll('[data-gbp]').forEach(x => {
              x.classList.toggle('pri', x === b);
              x.classList.toggle('ghost', x !== b);
            });
          })
      );
      $('#gbp0', md).onclick = () => {
        for (const k of BUB_POS) POS[k] = BUB_DEF[k];
        save().then(re);
      };
      $('#gbw', md).addEventListener('input', () => {
        const w = (+$('#gbw', md).value || 52) * BUB_PC;
        GBP.forEach(g => {
          const el = $('#gbp_' + g.k, md);
          if (el) {
            el.style.width = w + '%';
            el.style.left = `calc(${g.base(w)}% + ${POS[g.kx] || 0}%)`;
          }
        });
      });
      ['#gbf', '#gbb'].forEach(q => ($(q, md).onchange = save));
      live();
    }
    for (const k of ['c', 'l', 'm', 'r'])
      if ($('#bub_' + k, md))
        bindDz(md, '#bub_' + k, async fs => {
          const u = await upImg(fs[0], 'bub_' + k);
          await A().set(['rp', 'bubble', k], u);
          if (!(R().bubble || {}).on) await A().set(['rp', 'bubble', 'on'], true);
          re();
        });
    if ($('#gcidz', md))
      bindDz(md, '#gcidz', async fs => {
        const u = await upImg(fs[0], 'rp');
        await A().set(['rp', 'center'], { src: u, at: Date.now() });
        re();
      });
    [
      ['#gclt', 'clT'],
      ['#gcld', 'clD'],
      ['#gcli', 'clI'],
      ['#gclg', 'clGr']
    ].forEach(([id, k]) => {
      const x = $(id, md);
      if (x)
        x.addEventListener('input', () => {
          GC[k] = x.value;
          if (k === 'clI') {
            const p = md.querySelector('.gccl-pv');
            if (p) {
              p.classList.toggle('none', !x.value.trim());
              p.style.backgroundImage = x.value.trim() ? `url('${cssu(x.value.trim())}')` : '';
              p.textContent = x.value.trim() ? '' : '그림 없음';
            }
          }
        });
    });
    {
      const q = $('#gclq', md);
      if (q) {
        const f = () => {
          GC.clQ = q.value;
          const w = q.value.trim().toLowerCase();
          md.querySelectorAll('.gccl-card').forEach(c => (c.hidden = !!w && !c.dataset.q.includes(w)));
        };
        q.oninput = f;
        f();
      }
    }
    if ($('#gclz', md))
      bindDz(md, '#gclz', async fs => {
        A().toast('올리는 중…');
        GC.clT = $('#gclt', md).value;
        GC.clD = $('#gcld', md).value;
        const u = await upImg(await shrinkPic(fs[0], 1600, 1600), 'clue');
        GC.clI = u || '';
        GC.clGr = $('#gclg', md).value;
        re();
      });
  }
  /* 11-03 망령: 씬 프리셋 — rp.scenes.<id> = {id,name,bg:{src,name},bgm,stage,cap,wx,ph,ord,at} (객체 — 서버 om_jset 이 경로 단위로 쓰므로 세션 노트 「▶ 웹툴로」 가 rp.scenes.nt_<루트>_<번호> 에 {…,sub,from:'notes'} 를 끼워 넣어도 서로 안 덮는다).
    예전 배열 [{…}] 이 와도 읽고, 다음 저장 때 객체로 바꿔 쓴다. 차례는 ord(없으면 at). 노트가 보낸 것은 sub(낭독문) 를 자막 대신 보여 주고 「노트에서」 표시. GM 콘솔 「씬」 탭. 적용하면 한 번에 바뀌고 로그 한 줄 */
  function scenesRaw() {
    const L = R().scenes;
    if (Array.isArray(L))
      return L.filter(x => x && typeof x === 'object').map((x, i) => Object.assign({ ord: x.ord != null ? x.ord : i }, x, { id: x.id || 'sc' + i }));
    if (L && typeof L === 'object')
      return Object.keys(L)
        .filter(k => L[k] && typeof L[k] === 'object')
        .map(k => Object.assign({}, L[k], { id: L[k].id || k, _k: k }));
    return [];
  }
  const scOrd = x => (x.ord != null && isFinite(+x.ord) ? +x.ord : (+x.at || 0) / 1000);
  function scenes() {
    return scenesRaw().sort((a, b) => scOrd(a) - scOrd(b) || String(a.name || '').localeCompare(String(b.name || ''), 'ko'));
  }
  const sceneOf = id => scenes().find(x => x.id === id || x._k === id) || null;
  const scClean = x => {
    const o = Object.assign({}, x);
    delete o._k;
    return o;
  };
  /* 쓰기: 객체 칸 하나만. 아직 배열이면(옛 모양) 통째를 객체로 바꿔 한 번에 쓴다 */
  async function sceneWrite(id, val) {
    const L = R().scenes;
    if (Array.isArray(L)) {
      const o = {};
      for (const x of scenesRaw()) {
        if (x.id === id) continue;
        o[x.id] = scClean(x);
      }
      if (val) o[id] = scClean(val);
      return A().set(['rp', 'scenes'], Object.keys(o).length ? o : null);
    }
    const key = (val && val._k) || (sceneOf(id) || {})._k || id;
    return A().set(['rp', 'scenes', key], val ? scClean(val) : null);
  }
  async function sceneReorder(list) {
    const L = R().scenes;
    const o = {};
    list.forEach((x, i) => {
      x.ord = (i + 1) * 10;
      o[x._k || x.id] = scClean(x);
    });
    if (Array.isArray(L)) return A().set(['rp', 'scenes'], o);
    return A().setMany(list.map(x => [['rp', 'scenes', x._k || x.id, 'ord'], x.ord]));
  }
  function sceneNow(name, withWx) {
    const r = R();
    const cal = A().ST.state.calendar || {};
    const L = scenes();
    const o = {
      id: 'sc' + Date.now().toString(36),
      at: Date.now(),
      ord: (L.length ? Math.max(...L.map(scOrd)) : 0) + 10,
      name: String(name || '').slice(0, 40),
      bg: r.bg && r.bg.src ? { src: r.bg.src, name: r.bg.name || '' } : null,
      bgm: r.bgm && r.bgm.src ? { src: r.bgm.src, title: r.bgm.title || '', group: r.bgm.group || '' } : null,
      stage: r.stage && Object.keys(r.stage).length ? JSON.parse(JSON.stringify(r.stage)) : null,
      cap: (r.caption || {}).fixed && r.caption.text ? { name: r.caption.name || '', text: r.caption.text } : null
    };
    if (withWx) {
      o.wx = cal.weather || '';
      o.ph = cal.phase || '';
    }
    return o;
  }
  async function sceneApply(sc) {
    const ops = [
      [['rp', 'bg'], sc.bg && sc.bg.src ? { src: sc.bg.src, name: sc.bg.name || '', at: Date.now() } : null],
      [['rp', 'stage'], sc.stage && Object.keys(sc.stage).length ? sc.stage : null],
      [['rp', 'caption'], sc.cap && sc.cap.text ? { name: sc.cap.name || '', text: sc.cap.text, at: Date.now(), fixed: true } : null]
    ];
    const cur = R().bgm || {};
    let newBgm = null;
    if (sc.bgm && sc.bgm.src) {
      if (cur.src !== sc.bgm.src) {
        const v = { src: sc.bgm.src, title: sc.bgm.title || '', group: sc.bgm.group || '', at: Date.now() };
        const qm = bgmMode();
        if (qm) v.q = qm;
        ops.push([['rp', 'bgm'], v]);
        newBgm = v;
        unlocked = true;
      }
    } else if (cur.src) ops.push([['rp', 'bgm'], null]);
    if (sc.wx != null || sc.ph != null) {
      if (sc.wx != null) ops.push([['calendar', 'weather'], sc.wx || null]);
      if (sc.ph != null) ops.push([['calendar', 'phase'], sc.ph || null]);
    }
    const ok = await A().setMany(ops);
    if (ok && sc.sub && String(sc.sub).trim()) {
      try {
        await DBS().addLog(A().ST.room, A().ST.secret, 'chat', A().ST.name, { t: '*' + String(sc.sub).trim() + '*', nf: 1 });
      } catch (e) {
        console.warn('scene sub', e);
      }
    }
    if (ok) {
      syncBgm();
      const bits = [
        sc.bg && sc.bg.src ? '배경 ' + (sc.bg.name || '') : '',
        sc.bgm && sc.bgm.src ? '♪ ' + (sc.bgm.title || '') : '',
        sc.cap && sc.cap.text ? '자막' : '',
        sc.wx || sc.ph ? [sc.wx, sc.ph].filter(Boolean).join(' · ') : ''
      ].filter(Boolean);
      await A().sysLog(`🎬 씬 — ${sc.name}${bits.length ? ' (' + bits.join(' · ') + ')' : ''}`);
      await bgmLogLine(newBgm);
      A().toast(`「${sc.name}」 적용`);
    }
    return ok;
  }
  /* 단서 카드 칸 (GM 콘솔 「연출」): 위 = 쓰기(새로 · 고치기), 아래 = 저장한 단서 카드 격자(그림 · 제목 · 묶음 · 설명, 찾기 · 묶음 거르기 · 순서) — 10-26 망령 「목록 좀 더 개선」 */
  function clueConsoleHtml(r) {
    const C = r.clue || null,
      L = Array.isArray(r.clueLib) ? r.clueLib : [];
    const groups = [...new Set(L.map(c => c.g).filter(Boolean))];
    if (GC.clG && !groups.includes(GC.clG)) GC.clG = '';
    const ed = GC.clEdit && L.find(c => c.id === GC.clEdit);
    if (GC.clEdit && !ed) GC.clEdit = '';
    /* 11-03 망령 「단서 카드 UI 개선」: 왼쪽 그림 칸 + 오른쪽 입력 · 받는 사람은 줄바꿈되는 큰 칩 · 보내기 단추는 폼 아래 고정 줄 */
    const T = clueTargets(),
      to = (GC.clTo || []).filter(id => T.some(x => x.id === id)),
      all = !to.length;
    const pv = GC.clI ? `<div class="gccl-pv" style="background-image:url('${cssu(GC.clI)}')"></div>` : '<div class="gccl-pv none">그림 없음</div>';
    const form = `${C ? `<div class="gccl-live"><i aria-hidden="true">●</i><span>무대에 「${esc(C.t || '단서')}」</span><span class="sp"></span><button class="btn xs ghost" data-gc="cluex" title="모두의 무대에서 내리기">내리기</button></div>` : ''}
   <div class="gccl-form ${ed ? 'editing' : ''}">${ed ? `<div class="gccl-edbar"><span>✎ 「${esc(ed.t || '단서')}」 고치는 중</span><span class="sp"></span><button class="btn xs ghost" data-gc="cluenew">새로 쓰기</button></div>` : ''}
   <div class="gccl-fgrid"><div class="updz mini gccl-dz" id="gclz" title="그림 올리기 — 끌어 놓기 · 클릭 · Ctrl+V">${pv}<b>＋ 그림</b><span>끌어 놓기 · 클릭 · Ctrl+V</span><input type="file" accept="image/*" hidden></div>
    <div class="gccl-fl"><div class="gccl-r1"><input type="text" id="gclt" placeholder="제목 (예: 찢어진 작업 일지)" value="${esc(GC.clT || '')}"><input type="text" id="gclg" list="gclgl" placeholder="묶음 (예: 무진 3화)" value="${esc(GC.clGr || GC.clG || '')}"><datalist id="gclgl">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>
     <textarea id="gcld" rows="3" placeholder="설명 — 줄바꿈 그대로">${esc(GC.clD || '')}</textarea><input type="text" id="gcli" placeholder="그림 주소 (비워도 된다 · 왼쪽 칸에 올려도 된다)" value="${esc(GC.clI || '')}"></div></div>
   <div class="gccl-to"><span class="gccl-tol">받는 사람</span><div class="gccl-tos"><button type="button" class="gcto ${all ? 'on' : ''}" data-gc="clueto" data-id="" aria-pressed="${all}"><i aria-hidden="true">${all ? '✓' : ''}</i>모두</button>${T.map(
     x => {
       const o = to.includes(x.id);
       return `<button type="button" class="gcto ${o ? 'on' : ''}" data-gc="clueto" data-id="${esc(x.id)}" aria-pressed="${o}" title="${esc(x.name)} 에게만"><i aria-hidden="true">${o ? '✓' : ''}</i>${esc(x.name)}</button>`;
     }
   ).join('')}${T.length ? '' : '<span class="small dim">자리에 앉은 플레이어가 없다 — 모두에게만</span>'}</div></div>
   <div class="gccl-foot"><button class="btn pri gccl-send" data-gc="clue" title="${all ? '모두의 무대에 띄운다' : esc(clueToLabel(to)) + ' 에게만 보낸다 (남은 못 본다)'}">${all ? '🔍 모두에게 띄우기' : `🔍 보내기 · ${to.length}명`}</button>${all ? '' : `<span class="gccl-tow" title="${esc(clueToLabel(to))}">${esc(clueToLabel(to))}</span>`}<span class="sp"></span>${ed ? '<button class="btn" data-gc="clueupd" title="고친 내용을 이 항목에 저장">✓ 저장</button><button class="btn ghost" data-gc="cluesave" title="새 항목으로 하나 더 저장">＋ 새로</button>' : '<button class="btn" data-gc="cluesave" title="아래 「저장한 단서」 목록에 저장">＋ 저장</button>'}</div></div>`;
    const shown = L.filter(c => !GC.clG || c.g === GC.clG);
    const lib = L.length
      ? `${L.length > 4 ? `<div class="gccl-libh"><input type="search" id="gclq" placeholder="찾기 — 제목 · 설명 · 묶음" value="${esc(GC.clQ || '')}"></div>` : ''}${groups.length ? `<div class="gccl-grps"><button class="chip ${!GC.clG ? 'on' : ''}" data-gc="cluegrp" data-g="">전체 ${L.length}</button>${groups.map(g => `<button class="chip ${GC.clG === g ? 'on' : ''}" data-gc="cluegrp" data-g="${esc(g)}">${esc(g)} ${L.filter(c => c.g === g).length}</button>`).join('')}</div>` : ''}
   <div class="gccl-grid">${
     shown
       .map(c => {
         const live = C && (C.id ? C.id === c.id : C.t === c.t && C.img === c.img);
         const i = L.indexOf(c);
         return `<div class="gccl-card ${live ? 'live' : ''} ${GC.clEdit === c.id ? 'ed' : ''}" data-q="${esc(((c.t || '') + ' ' + (c.d || '') + ' ' + (c.g || '')).toLowerCase())}">
    <button class="gccl-th" data-gc="cluelib" data-id="${esc(c.id)}" title="눌러서 ${all ? '모두에게 띄우기' : esc(clueToLabel(to)) + ' 에게 보내기'}" style="${c.img ? `background-image:url('${cssu(c.img)}')` : ''}">${c.img ? '' : '<span>🔍</span>'}${live ? '<i>무대에</i>' : ''}</button>
    <div class="gccl-bd"><b title="${esc(c.t || '')}">${esc(c.t || '(제목 없음)')}</b>${c.g ? `<em>${esc(c.g)}</em>` : ''}<p>${esc(c.d || '')}</p></div>
    <div class="gccl-ac"><button class="btn xs pri" data-gc="cluelib" data-id="${esc(c.id)}">${all ? '띄우기' : '보내기'}</button><button class="btn xs" data-gc="clueed" data-id="${esc(c.id)}" title="위 칸에 불러와 고치기">고치기</button><span class="sp"></span><button class="btn xs ghost" data-gc="cluemv" data-id="${esc(c.id)}" data-d="-1" title="앞으로" ${i <= 0 ? 'disabled' : ''}>◀</button><button class="btn xs ghost" data-gc="cluemv" data-id="${esc(c.id)}" data-d="1" title="뒤로" ${i >= L.length - 1 ? 'disabled' : ''}>▶</button><button class="btn xs ghost danger" data-gc="cluedel" data-id="${esc(c.id)}" title="지우기">×</button></div></div>`;
       })
       .join('') || '<div class="small dim">이 묶음에 단서가 없다</div>'
   }</div>`
      : '<div class="gccl-empty small dim">저장한 단서가 없다 — 위에 쓰고 「＋ 저장」을 누르면 여기에 카드로 모인다. 세션 전에 미리 만들어 두고 한 번에 띄우면 된다.</div>';
    return (
      gcCard(
        'clue',
        '단서 카드',
        '받는 사람을 고르면 그 사람에게만 (남은 못 본다)',
        '<button class="btn ghost" data-gc="cluebox" title="보낸 단서 전체 · 좌석별 · 회수">보관함</button>',
        form,
        'gcclue'
      ) +
      gcCard(
        'lib',
        `저장한 단서 <small>${L.length}</small>`,
        L.length ? '카드 그림을 누르면 바로 띄운다' : '',
        '<button class="btn ghost" data-gc="cluebox" title="단서 보관함 「📚 단서 목록」에서 만들기 · 고치기 · 복제 · 삭제">보관함에서 관리 ›</button>',
        lib,
        'gcclib'
      )
    );
  }
  /* 10-26 망령 「던전 단서 출력 기능을 RP 쪽에도」: rp.clue = {t,d,img,at} — 모두의 무대에 카드. 플레이어는 ✕ 로 내 화면에서만 닫고 「🔍 단서」로 다시 연다. GM 의 「모두 닫기」는 모두에게서 내린다
    11-03 망령 「개인 단서 · 단서 보관함」: 대상이 「모두」면 예전처럼 rp.clue (+ rp.clueLog 에 기록), 특정 좌석이면 서버 비밀 칸 om_secret(kind 'clue', id = 좌석) 에 그 사람 목록으로 — 남은 못 읽는다 (schema 그대로, SQL 추가 없음).
    받은 사람은 'clue' 신호(없으면 30초 폴링)로 읽어 무대 카드 + 토스트, 「🔍 단서」 창에서 받은 것을 다시 본다. GM 은 전체 목록 · 회수 */
  const PCL = { list: [], at: 0, room: '', show: null, t: null, gmAll: null };
  const clueKey = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function clueTargets() {
    const ST = A().ST;
    const T = (ST.state.roster || {}).trainers || {};
    return Object.keys(ST.state.seats || {}).map(k => ({ id: k, name: (T[k] || {}).name || ((ST.state.seats || {})[k] || {}).name || k }));
  }
  function clueToLabel(to) {
    if (!to || to === 'all') return '모두';
    const N = Object.fromEntries(clueTargets().map(x => [x.id, x.name]));
    return to.map(k => N[k] || k).join(' · ');
  }
  async function showClueRp(c, to) {
    const v = { t: c.t || '', d: c.d || '', img: c.img || '', at: Date.now(), k: clueKey(), scene: (R().bg || {}).name || '' };
    if (c.id) v.id = c.id;
    if (Array.isArray(to) && to.length) {
      const ok = new Set(clueTargets().map(x => x.id));
      to = to.filter(id => ok.has(id));
      if (!to.length) return A().toast('받는 사람이 자리에 없다 — 다시 골라 줘');
    }
    const all = !to || to === 'all' || !to.length;
    if (all) {
      const L = [v, ...(Array.isArray(R().clueLog) ? R().clueLog : [])].slice(0, 60);
      if (
        await A().setMany([
          [['rp', 'clue'], v],
          [['rp', 'clueLog'], L]
        ])
      ) {
        CLUE.hide = 0;
        A().sysLog(`🔍 단서 — ${v.t || '단서'}${v.d ? '\n' + v.d : ''}`);
        try {
          playSe('Draw', true);
        } catch (e) {}
      }
      return;
    }
    const ST = A().ST;
    let rows = [];
    try {
      rows = (await DBS().secretGet(ST.room, ST.secret, 'clue')) || [];
    } catch (e) {
      return A().toast('단서 칸을 읽지 못했다: ' + e.message);
    }
    let n = 0;
    for (const sid of to) {
      const row = rows.find(r => r.id === sid);
      const L = (row && row.data && Array.isArray(row.data.list) ? row.data.list : []).slice(-80);
      L.push(Object.assign({}, v, { to: sid }));
      try {
        await DBS().secretPut(ST.room, ST.secret, 'clue', sid, { list: L });
        n++;
      } catch (e) {
        A().toast(`${clueToLabel([sid])} 에게 보내지 못했다: ${e.message}`);
      }
    }
    if (!n) return;
    try {
      DBS().broadcast({ t: 'clue', to, at: v.at });
    } catch (e) {}
    if (A().selfLog) A().selfLog(`🔍 단서 「${v.t || '단서'}」 → ${clueToLabel(to)} (그 사람에게만)`);
    A().toast(`${clueToLabel(to)} 에게만 보냈다`);
    PCL.gmAll = null;
  }
  /* 좌석: 내 단서 읽기 (처음 읽을 때는 조용히, 그 뒤 새로 온 것만 카드 + 토스트) */
  async function clueFetch(quiet) {
    const ST = A().ST;
    if (!ST.role || !ST.secret || !ST.room) return;
    if (gm()) return;
    const room = ST.room;
    PCL.tried = room;
    let rows;
    try {
      rows = (await DBS().secretGet(room, ST.secret, 'clue')) || [];
    } catch (e) {
      console.warn('[오레마스] 단서 읽기 실패', e);
      return;
    }
    if (A().ST.room !== room) return;
    const me = rows.find(r => r.id === ST.seat);
    const L = me && me.data && Array.isArray(me.data.list) ? me.data.list : [];
    const first = PCL.room !== room;
    const had = new Set(PCL.list.map(x => x.k));
    PCL.list = L;
    PCL.room = room;
    if (PCL.show && !L.some(x => x.k === PCL.show.k)) {
      PCL.show = null;
      CLUE.sig = '';
      A().renderScene();
    } /* GM 이 회수했다 */
    const fresh = first ? [] : L.filter(x => !had.has(x.k));
    if (fresh.length && !quiet) {
      const c = fresh[fresh.length - 1];
      PCL.show = c;
      CLUE.hide = 0;
      CLUE.sig = '';
      A().toast(`🔍 단서 — ${c.t || '단서'} (나에게만)`);
      try {
        playSe('Draw', true);
      } catch (e) {}
      A().renderScene();
    } else if (fresh.length) {
      CLUE.sig = '';
      A().renderScene();
    }
  }
  function onClueEv(p) {
    const ST = A().ST;
    if (!p) return;
    if (gm()) {
      PCL.gmAll = null;
      return;
    }
    if (ST.role === 'seat' && (!Array.isArray(p.to) || p.to.includes(ST.seat))) clueFetch();
  }
  /* 12-14 망령 「supa 사용량도 체크나 개선하고」: 단서는 신호가 오면 바로 읽는다 — 주기 읽기는 신호를 놓쳤을 때의 안전망이라 30초 → 2분(귓속말 12-02 와 같은 길). */
  const CLUE_POLL_MS = 120000;
  setInterval(() => {
    try {
      if (document.visibilityState === 'visible' && A() && A().ST.role === 'seat') clueFetch();
    } catch (e) {}
  }, CLUE_POLL_MS);
  const CLUE = { hide: 0, sig: '' };
  function clueCur() {
    const c = R().clue;
    const p = PCL.show;
    if (p && (!c || (p.at || 0) >= (c.at || 0))) return p;
    return c && (c.t || c.d || c.img) ? c : null;
  }
  function clueRp(stage) {
    if (!stage) return;
    if (!gm() && PCL.tried !== A().ST.room && A().ST.role === 'seat') clueFetch(true);
    const c = clueCur();
    let box = stage.querySelector(':scope>.rpclue');
    if (!c) {
      if (box) box.remove();
      CLUE.sig = '';
      return;
    }
    const hidden = CLUE.hide === c.at;
    const sig = JSON.stringify([c, hidden]);
    if (box && CLUE.sig === sig) return;
    CLUE.sig = sig;
    if (!box) {
      box = document.createElement('div');
      box.className = 'rpclue';
      stage.append(box);
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-rcl]');
        if (!b) return;
        e.stopPropagation();
        const k = b.dataset.rcl;
        const cc = clueCur();
        if (!cc) return;
        if (k === 'all' && gm()) {
          A().set(['rp', 'clue'], null);
          return;
        }
        if (k === 'me') {
          CLUE.hide = cc.at;
          if (cc.to) PCL.show = null;
        }
        if (k === 'open') CLUE.hide = 0;
        if (k === 'box') return openClueBox();
        CLUE.sig = '';
        clueRp(stage);
      });
    }
    box.classList.toggle('mini', hidden);
    const mine = !!c.to;
    box.innerHTML = hidden
      ? `<button type="button" class="rpclue-pill" data-rcl="open" title="단서 다시 보기">🔍 단서 · ${esc(c.t || '')}</button>`
      : `<div class="dgcl-card ${mine ? 'mine' : ''}"><div class="dgcl-h"><div><small>CLUE${mine ? ' · 나에게만' : ''}</small><b>🔍 ${esc(c.t || '단서')}</b></div><span class="sp"></span><button type="button" data-rcl="box" title="받은 단서 목록">목록</button>${gm() && !mine ? '<button type="button" data-rcl="all" title="모두의 화면에서 내리기">모두 닫기</button>' : ''}<button type="button" data-rcl="me" title="내 화면에서 닫기">✕</button></div>${c.img ? `<img src="${esc(c.img)}" alt="${esc(c.t || '단서')}">` : ''}${c.d ? `<p>${esc(c.d).replace(/\n/g, '<br>')}</p>` : ''}</div>`;
  }
  /* 「🔍 단서」 창: 받은 단서 목록 (나에게만 + 모두). GM 은 좌석별 전체 목록 · 회수
    11-03 14:01 망령 「단서카드 보관소 UI 개선」: 카드 격자(썸네일 · 제목 · 묶음 · 시간 · 받는 사람 배지) · 묶음별로 접는 머리 · 찾기 · 누르면 크게 보기.
    GM 은 위 탭 「모두 단서 / 좌석별」(이 브라우저 om_cbtab), 회수 · 지우기는 카드 ⋯ 메뉴 안 (실수 방지). 데이터(rp.clueLog · om_secret 'clue')는 그대로 */
  const CBX = {
    q: '',
    fold: {},
    ed: null,
    dirty: false,
    to: [],
    tab: (() => {
      try {
        return localStorage.getItem('om_cbtab') || 'pub';
      } catch (e) {
        return 'pub';
      }
    })()
  };
  /* 11-03 14:22 망령 「단서 누르면 이 보관함에서 추가/수정/삭제 관리도」: GM 은 맨 앞 탭 「📚 단서 목록」(rp.clueLib — 연출 탭 「저장한 단서」와 같은 데이터)이 기본.
    카드를 누르면 오른쪽(모바일은 전체) 편집 패널 — 그림 · 제목 · 설명 · 묶음 · 받는 사람 → 띄우기/보내기(showClueRp 그대로) · 저장 · 복제 · 삭제. 항목 필드 {id,t,d,img,g} 그대로 */
  async function openClueBox(keep) {
    const ST = A().ST;
    if (!keep) {
      CBX.ed = null;
      CBX.dirty = false;
      if (gm()) CBX.tab = 'lib';
    }
    const tm = x => {
      const d = new Date(x.at || 0);
      return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    const pub = (Array.isArray(R().clueLog) ? R().clueLog : []).map(x => Object.assign({}, x, { pub: true }));
    const lib = Array.isArray(R().clueLib) ? R().clueLib : [];
    const grpOf = c => c.g || ((c.id && lib.find(x => x.id === c.id)) || {}).g || '';
    const isGm = gm();
    let per = [],
      L = [];
    if (isGm) {
      const seats = clueTargets();
      let rows = PCL.gmAll;
      if (!rows) {
        try {
          rows = (await DBS().secretGet(ST.room, ST.secret, 'clue')) || [];
        } catch (e) {
          rows = [];
          A().toast('단서 칸을 읽지 못했다: ' + e.message);
        }
        PCL.gmAll = rows;
      }
      per = seats.map(sx => {
        const row = rows.find(r => r.id === sx.id);
        const l = row && row.data && Array.isArray(row.data.list) ? row.data.list : [];
        return { seat: sx, L: l.slice().sort((a, b) => (b.at || 0) - (a.at || 0)) };
      });
    } else {
      if (ST.role === 'seat') await clueFetch(true);
      L = [...PCL.list.map(x => Object.assign({}, x)), ...pub].sort((a, b) => (b.at || 0) - (a.at || 0));
    }
    const nSeat = per.reduce((n, x) => n + x.L.length, 0);
    const tab = isGm ? (['seat', 'pub', 'lib'].includes(CBX.tab) ? CBX.tab : 'lib') : 'me';
    const seatName = id => (per.find(x => x.seat.id === id) || { seat: { name: id } }).seat.name || id;
    /* 카드 하나 — 같은 모양을 GM 콘솔 「저장한 단서」(gccl-card)에서 빌린다 */
    const card = (c, ref) => {
      const g = grpOf(c);
      const badge = c.pub
        ? '<span class="clc-b all">모두</span>'
        : isGm
          ? `<span class="clc-b me">${esc(seatName(c.to))}</span>`
          : '<span class="clc-b me">나에게만</span>';
      const acts = isGm
        ? c.pub
          ? `<button class="btn xs pri" data-cb="reshow" data-ref="${ref}" title="다시 모두에게 띄우기">다시 띄우기</button>`
          : `<button class="btn xs" data-cb="show" data-ref="${ref}" title="내 화면에 미리보기">보기</button>`
        : `<button class="btn xs pri" data-cb="show" data-ref="${ref}">무대에 보기</button>`;
      const menu = isGm
        ? `<details class="clc-menu"><summary title="더보기" aria-label="더보기">⋯</summary><div>${c.pub ? `<button type="button" data-cb="show" data-ref="${ref}">내 화면에 보기</button><button type="button" class="danger" data-cb="pubdel" data-ref="${ref}" title="기록에서 지우기 (무대에 떠 있으면 내린다)">기록 지우기</button>` : `<button type="button" class="danger" data-cb="recall" data-ref="${ref}" title="그 사람의 목록에서 거둔다">회수</button>`}</div></details>`
        : '';
      return `<div class="gccl-card clc ${c.pub ? '' : 'mine'}" data-q="${esc(((c.t || '') + ' ' + (c.d || '') + ' ' + g + ' ' + (c.scene || '')).toLowerCase())}"><button type="button" class="gccl-th clc-th" data-cb="zoom" data-ref="${ref}" title="크게 보기" style="${c.img ? `background-image:url('${cssu(c.img)}')` : ''}">${c.img ? '' : '<span>🔍</span>'}${badge}</button>
    <div class="gccl-bd"><button type="button" class="clc-t" data-cb="zoom" data-ref="${ref}" title="${esc(c.t || '')}">${esc(c.t || '(제목 없음)')}</button>${g ? `<em>${esc(g)}</em>` : ''}<small class="clc-m">${esc(tm(c))}${c.scene ? ' · ' + esc(c.scene) : ''}</small></div>
    <div class="gccl-ac">${acts}<span class="sp"></span>${menu}</div></div>`;
    };
    /* 묶음(또는 좌석)마다 접는 머리 */
    const REF = [];
    const put = (c, seat) => {
      REF.push({ c, seat });
      return REF.length - 1;
    };
    const fold = (key, title, n, inner) =>
      `<details class="clg" data-clg="${esc(key)}" ${CBX.fold[key] ? '' : 'open'}><summary><i aria-hidden="true">▸</i><b>${title}</b><small>${n}</small></summary><div class="gccl-grid clgrid">${inner}</div></details>`;
    const byGroup = (list, seat, pre) => {
      const G = new Map();
      for (const c of list) {
        const g = grpOf(c);
        if (!G.has(g)) G.set(g, []);
        G.get(g).push(c);
      }
      const ks = [...G.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0));
      return ks
        .map(g =>
          fold(
            pre + 'g:' + g,
            g ? esc(g) : '묶음 없음',
            G.get(g).length,
            G.get(g)
              .map(c => card(c, put(c, seat)))
              .join('')
          )
        )
        .join('');
    };
    let inner = '';
    /* 📚 단서 목록 — 띄운 횟수 · 마지막 시각은 띄운 기록(rp.clueLog) + 좌석 단서에서 id 로 */
    const use = {};
    if (isGm) {
      for (const c of [...pub, ...per.flatMap(x => x.L)]) {
        if (!c.id) continue;
        const u = use[c.id] || (use[c.id] = { n: 0, at: 0 });
        u.n++;
        u.at = Math.max(u.at, c.at || 0);
      }
    }
    const libCard = c => {
      const u = use[c.id];
      const on = CBX.ed && CBX.ed.id === c.id;
      return `<div class="gccl-card clc cll ${on ? 'sel' : ''}" data-q="${esc(((c.t || '') + ' ' + (c.d || '') + ' ' + (c.g || '')).toLowerCase())}"><button type="button" class="gccl-th clc-th" data-cbl="edit" data-id="${esc(c.id)}" title="눌러서 고치기" style="${c.img ? `background-image:url('${cssu(c.img)}')` : ''}">${c.img ? '' : '<span>🔍</span>'}${u ? `<span class="clc-b use" title="띄운 적 있음 — ${u.n}번, 마지막 ${esc(tm(u))}">띄움 ${u.n}</span>` : ''}</button>
    <div class="gccl-bd"><button type="button" class="clc-t" data-cbl="edit" data-id="${esc(c.id)}" title="${esc(c.t || '')}">${esc(c.t || '(제목 없음)')}</button>${c.g ? `<em>${esc(c.g)}</em>` : ''}<small class="clc-m">${u ? `마지막 ${esc(tm(u))}` : '아직 안 띄움'}</small></div>
    <div class="gccl-ac"><button class="btn xs pri" data-cbl="fire" data-id="${esc(c.id)}" title="모두에게 바로 띄우기">띄우기</button><button class="btn xs" data-cbl="edit" data-id="${esc(c.id)}">고치기</button></div></div>`;
    };
    const newCard = `<button type="button" class="cll-new ${CBX.ed && !CBX.ed.id ? 'sel' : ''}" data-cbl="new"><b>＋</b><span>새 단서</span></button>`;
    const panel = () => {
      const e = CBX.ed;
      if (!e) return '';
      const T = clueTargets(),
        to = (CBX.to || []).filter(id => T.some(x => x.id === id)),
        all = !to.length;
      const groups = [...new Set(lib.map(c => c.g).filter(Boolean))];
      return `<aside class="cled"><div class="cled-h"><b>${e.id ? '단서 고치기' : '새 단서'}</b>${CBX.dirty ? '<span class="cled-dirty">고침 · 저장 안 함</span>' : ''}<span class="sp"></span><button type="button" class="btn xs ghost" data-cbl="close" title="편집 닫기">✕</button></div>
    <div class="cled-b"><div class="updz mini gccl-dz cled-dz" id="cbz" title="그림 올리기 — 끌어 놓기 · 클릭 · Ctrl+V">${e.img ? `<div class="gccl-pv" style="background-image:url('${cssu(e.img)}')"></div>` : '<div class="gccl-pv none">그림 없음</div>'}<b>＋ 그림</b><span>끌어 놓기 · 클릭 · Ctrl+V</span><input type="file" accept="image/*" hidden></div>
     <label class="cled-f"><span>제목</span><input type="text" data-cef="t" maxlength="60" placeholder="예: 찢어진 작업 일지" value="${esc(e.t || '')}"></label>
     <label class="cled-f"><span>설명</span><textarea data-cef="d" rows="4" maxlength="1200" placeholder="줄바꿈 그대로">${esc(e.d || '')}</textarea></label>
     <label class="cled-f"><span>묶음</span><input type="text" data-cef="g" maxlength="30" list="cbgl" placeholder="고르거나 새로 입력 (예: 무진 3화)" value="${esc(e.g || '')}"><datalist id="cbgl">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
     ${groups.length ? `<div class="cled-gs">${groups.map(g => `<button type="button" class="chip ${e.g === g ? 'on' : ''}" data-cbl="grp" data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}
     <label class="cled-f"><span>그림 주소</span><input type="text" data-cef="img" maxlength="600" placeholder="비워도 된다 · 위 칸에 올려도 된다" value="${esc(e.img || '')}"></label>
     <div class="cled-f"><span>받는 사람</span><div class="gccl-tos"><button type="button" class="gcto ${all ? 'on' : ''}" data-cbl="to" data-id="" aria-pressed="${all}"><i aria-hidden="true">${all ? '✓' : ''}</i>모두</button>${T.map(
       x => {
         const o = to.includes(x.id);
         return `<button type="button" class="gcto ${o ? 'on' : ''}" data-cbl="to" data-id="${esc(x.id)}" aria-pressed="${o}" title="${esc(x.name)} 에게만"><i aria-hidden="true">${o ? '✓' : ''}</i>${esc(x.name)}</button>`;
       }
     ).join('')}${T.length ? '' : '<span class="small dim">자리에 앉은 플레이어가 없다 — 모두에게만</span>'}</div></div></div>
    <div class="cled-foot"><button class="btn pri" data-cbl="send" title="${all ? '모두의 무대에 띄운다' : esc(clueToLabel(to)) + ' 에게만 보낸다'}">${all ? '🔍 모두에게 띄우기' : `🔍 보내기 · ${to.length}명`}</button><span class="sp"></span><button class="btn" data-cbl="save" title="단서 목록에 저장">저장</button>${e.id ? `<details class="clc-menu up"><summary title="더보기" aria-label="더보기">⋯</summary><div><button type="button" data-cbl="dup">복제</button><button type="button" class="danger" data-cbl="del">삭제</button></div></details>` : ''}</div></aside>`;
    };
    if (tab === 'lib') {
      const G = new Map();
      for (const c of lib) {
        const g = c.g || '';
        if (!G.has(g)) G.set(g, []);
        G.get(g).push(c);
      }
      const ks = [...G.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0));
      const list = `<div class="cll-top">${newCard}${lib.length ? '' : '<div class="cll-hint">저장한 단서가 없다 — 「＋ 새 단서」로 만들어 두면 세션 중에 바로 띄울 수 있다. 연출 탭 「저장한 단서」와 같은 목록.</div>'}</div>${ks.map(g => fold('lg:' + g, g ? esc(g) : '묶음 없음', G.get(g).length, G.get(g).map(libCard).join(''))).join('')}`;
      inner = `<div class="cllw ${CBX.ed ? 'editing' : ''}"><div class="cll-list">${list}<div class="clbx-empty clbx-nohit" hidden>찾는 단서가 없다</div></div>${panel()}</div>`;
    } else if (tab === 'seat')
      inner =
        per
          .map(({ seat, L: l }) =>
            l.length
              ? fold('s:' + seat.id, '👤 ' + esc(seat.name), l.length, l.map(c => card(c, put(c, seat))).join(''))
              : `<div class="clg-none"><b>👤 ${esc(seat.name)}</b><span class="small dim">받은 개인 단서가 없다</span></div>`
          )
          .join('') || '<div class="clbx-empty">자리에 앉은 플레이어가 없다</div>';
    else if (tab === 'pub')
      inner = pub.length
        ? byGroup(pub, null, 'p')
        : '<div class="clbx-empty">아직 모두에게 띄운 단서가 없다<br><span class="small dim">「📚 단서 목록」에서 단서를 골라 「🔍 모두에게 띄우기」</span></div>';
    else
      inner = L.length
        ? byGroup(L, null, 'm')
        : '<div class="clbx-empty">아직 받은 단서가 없다<br><span class="small dim">GM 이 띄우거나 나에게 보내면 여기에 모인다</span></div>';
    const total = isGm ? (tab === 'seat' ? nSeat : tab === 'lib' ? lib.length : pub.length) : L.length;
    const md = A()
      .openModal(`<div class="mhead clbx-h"><h2>🔍 단서 보관함</h2>${isGm ? '<span class="clbx-gm">GM</span>' : `<span class="small dim">${L.length}개</span>`}<span class="sp"></span>${isGm ? '<button class="btn sm ghost" data-cb="refresh" title="좌석 단서를 서버에서 새로 읽기">⟳</button><button class="btn sm" data-cb="send" title="📚 단서 목록에 새 단서 쓰기">＋ 새로</button>' : ''}<button class="btn sm ghost" data-x>닫기</button></div>
   ${isGm ? `<div class="clbx-tabs" role="tablist"><button type="button" role="tab" class="${tab === 'lib' ? 'on' : ''}" data-cbt="lib" aria-selected="${tab === 'lib'}">📚 단서 목록 <small>${lib.length}</small></button><button type="button" role="tab" class="${tab === 'pub' ? 'on' : ''}" data-cbt="pub" aria-selected="${tab === 'pub'}">띄운 기록 <small>${pub.length}</small></button><button type="button" role="tab" class="${tab === 'seat' ? 'on' : ''}" data-cbt="seat" aria-selected="${tab === 'seat'}">좌석별 <small>${nSeat}</small></button></div>` : ''}
   ${total > 3 ? `<div class="clbx-bar"><input type="search" id="cbq" placeholder="찾기 — 제목 · 설명 · 묶음 · 장소" value="${esc(CBX.q)}"></div>` : ''}
   <div class="clbx2 ${tab === 'lib' ? 'lib' : ''}">${inner}${tab === 'lib' ? '' : '<div class="clbx-empty clbx-nohit" hidden>찾는 단서가 없다</div>'}</div>`);
    md.classList.add('wide', 'clbxm');
    md.classList.toggle('cled-on', tab === 'lib' && !!CBX.ed);
    md.querySelectorAll('[data-x]').forEach(
      b =>
        (b.onclick = () => {
          if (!leaveOk()) return;
          A().closeModal();
        })
    );
    /* 찾기: 다시 그리지 않고 숨기기만 */
    const q = $('#cbq', md);
    const flt = () => {
      const w = CBX.q.trim().toLowerCase();
      let hit = 0;
      md.querySelectorAll('.clg').forEach(g => {
        let n = 0;
        g.querySelectorAll('.clc').forEach(c => {
          const on = !w || c.dataset.q.includes(w);
          c.hidden = !on;
          if (on) n++;
        });
        g.hidden = !n;
        hit += n;
        if (w && n) g.open = true;
      });
      md.querySelectorAll('.clg-none').forEach(x => (x.hidden = !!w));
      const nh = md.querySelector('.clbx-nohit');
      if (nh) nh.hidden = !(w && !hit);
    };
    if (q) {
      q.oninput = () => {
        CBX.q = q.value;
        flt();
      };
      flt();
    }
    md.querySelectorAll('.clg').forEach(g =>
      g.addEventListener('toggle', () => {
        if (!CBX.q.trim()) {
          if (g.open) delete CBX.fold[g.dataset.clg];
          else CBX.fold[g.dataset.clg] = 1;
        }
      })
    );
    md.querySelectorAll('[data-cbt]').forEach(
      b =>
        (b.onclick = () => {
          if (b.dataset.cbt !== 'lib' && !leaveOk()) return;
          CBX.tab = b.dataset.cbt;
          try {
            localStorage.setItem('om_cbtab', CBX.tab);
          } catch (e) {}
          openClueBox(true);
        })
    );
    /* ⋯ 메뉴는 하나만 열리게 */
    md.addEventListener('click', e => {
      const open = md.querySelectorAll('.clc-menu[open]');
      open.forEach(d => {
        if (!d.contains(e.target)) d.open = false;
      });
    });
    const stageShow = c => {
      const cc = Object.assign({}, c);
      delete cc.pub;
      PCL.show = cc;
      CLUE.hide = 0;
      CLUE.sig = '';
      A().closeModal();
      A().renderScene();
    };
    const act = async (k, it) => {
      const c = it && it.c;
      if (k === 'show') {
        if (c) stageShow(c);
        return;
      }
      if (k === 'reshow') {
        if (!c) return;
        await showClueRp({ t: c.t, d: c.d, img: c.img, id: c.id }, 'all');
        return openClueBox(true);
      }
      if (k === 'recall') {
        const row = it && per.find(x => x.seat.id === (it.seat || {}).id);
        if (!c || !row || !confirm(`「${c.t || '단서'}」 를 ${row.seat.name} 에게서 거둘까?`)) return;
        const nl = row.L.filter(x => x.k !== c.k).sort((a, b) => (a.at || 0) - (b.at || 0));
        try {
          await DBS().secretPut(ST.room, ST.secret, 'clue', row.seat.id, { list: nl });
          DBS().broadcast({ t: 'clue', to: [row.seat.id], rm: c.k, at: Date.now() });
          PCL.gmAll = null;
          A().toast('거뒀다');
          return openClueBox(true);
        } catch (e) {
          return A().toast('거두지 못했다: ' + e.message);
        }
      }
      if (k === 'pubdel') {
        if (!c || !confirm(`「${c.t || '단서'}」 기록을 지울까?`)) return;
        const nl = pub
          .filter(x => x.k !== c.k)
          .map(x => {
            const y = Object.assign({}, x);
            delete y.pub;
            return y;
          });
        const ops = [[['rp', 'clueLog'], nl.length ? nl : null]];
        if ((R().clue || {}).k === c.k) ops.push([['rp', 'clue'], null]);
        await A().setMany(ops);
        return openClueBox(true);
      }
    };
    /* ---- 📚 단서 목록 편집 ---- */
    function leaveOk() {
      if (!CBX.ed || !CBX.dirty) return true;
      if (!confirm('고친 내용을 저장하지 않았다 — 버리고 넘어갈까?')) return false;
      CBX.dirty = false;
      return true;
    }
    const edRead = () => {
      if (!CBX.ed) return;
      md.querySelectorAll('[data-cef]').forEach(x => {
        CBX.ed[x.dataset.cef] = x.value;
      });
    };
    const edVal = () => {
      const e = CBX.ed;
      return {
        t: String(e.t || '')
          .trim()
          .slice(0, 60),
        d: String(e.d || '')
          .trim()
          .slice(0, 1200),
        img: String(e.img || '')
          .trim()
          .slice(0, 600),
        g: String(e.g || '')
          .trim()
          .slice(0, 30)
      };
    };
    md.querySelectorAll('[data-cef]').forEach(x =>
      x.addEventListener('input', () => {
        CBX.ed[x.dataset.cef] = x.value;
        if (!CBX.dirty) {
          CBX.dirty = true;
          const h = md.querySelector('.cled-h b');
          if (h && !md.querySelector('.cled-dirty')) h.insertAdjacentHTML('afterend', '<span class="cled-dirty">고침 · 저장 안 함</span>');
        }
        if (x.dataset.cef === 'img') {
          const pv = md.querySelector('.cled-dz .gccl-pv');
          if (pv) {
            const v = x.value.trim();
            pv.classList.toggle('none', !v);
            pv.style.backgroundImage = v ? `url('${cssu(v)}')` : '';
            pv.textContent = v ? '' : '그림 없음';
          }
        }
      })
    );
    if ($('#cbz', md))
      bindDz(md, '#cbz', async fs => {
        edRead();
        A().toast('올리는 중…');
        const u = await upImg(await shrinkPic(fs[0], 1600, 1600), 'clue');
        if (!u) return A().toast('그림을 올리지 못했다');
        CBX.ed.img = u;
        CBX.dirty = true;
        openClueBox(true);
      });
    const libAct = async (k, b) => {
      const LB = (Array.isArray(R().clueLib) ? R().clueLib : []).slice();
      const id = b.dataset.id;
      if (k === 'new') {
        if (CBX.ed && !CBX.ed.id && !CBX.dirty) return;
        if (!leaveOk()) return;
        CBX.ed = { id: '', t: '', d: '', img: '', g: '' };
        CBX.dirty = false;
        openClueBox(true);
        setTimeout(() => {
          const f = document.querySelector('[data-cef=t]');
          if (f) f.focus();
        }, 40);
        return;
      }
      if (k === 'edit') {
        if (CBX.ed && CBX.ed.id === id) return;
        const c = LB.find(x => x.id === id);
        if (!c || !leaveOk()) return;
        CBX.ed = { id: c.id, t: c.t || '', d: c.d || '', img: c.img || '', g: c.g || '' };
        CBX.dirty = false;
        return openClueBox(true);
      }
      if (k === 'fire') {
        const c = LB.find(x => x.id === id);
        if (c) {
          await showClueRp(c, 'all');
          A().toast(`「${c.t || '단서'}」 모두에게 띄움`);
        }
        return openClueBox(true);
      }
      if (k === 'close') {
        if (!leaveOk()) return;
        CBX.ed = null;
        return openClueBox(true);
      }
      if (!CBX.ed) return;
      edRead();
      if (k === 'grp') {
        CBX.ed.g = b.dataset.g || '';
        CBX.dirty = true;
        return openClueBox(true);
      }
      if (k === 'to') {
        if (!id) CBX.to = [];
        else {
          const T = (CBX.to || []).slice();
          const i = T.indexOf(id);
          if (i >= 0) T.splice(i, 1);
          else T.push(id);
          CBX.to = T;
        }
        return openClueBox(true);
      }
      const v = edVal();
      if (k === 'save') {
        if (!v.t && !v.d && !v.img) return A().toast('제목 · 설명 · 그림 중 하나는 있어야 한다');
        if (CBX.ed.id) {
          const j = LB.findIndex(x => x.id === CBX.ed.id);
          if (j < 0) {
            CBX.ed.id = '';
          } else {
            LB[j] = Object.assign({}, LB[j], v);
          }
        }
        if (!CBX.ed.id) {
          const it = Object.assign({ id: 'c' + Date.now().toString(36) }, v);
          LB.unshift(it);
          CBX.ed.id = it.id;
        }
        await A().set(['rp', 'clueLib'], LB.slice(0, 120));
        CBX.dirty = false;
        A().toast('단서 목록에 저장했다');
        return openClueBox(true);
      }
      if (k === 'dup') {
        const j = LB.findIndex(x => x.id === CBX.ed.id);
        const it = Object.assign({}, j >= 0 ? LB[j] : {}, v, { id: 'c' + Date.now().toString(36), t: ((v.t || '단서') + ' (사본)').slice(0, 60) });
        LB.splice(j >= 0 ? j + 1 : 0, 0, it);
        await A().set(['rp', 'clueLib'], LB.slice(0, 120));
        CBX.ed = Object.assign({ id: it.id }, { t: it.t, d: it.d || '', img: it.img || '', g: it.g || '' });
        CBX.dirty = false;
        A().toast('복제했다 — 사본을 고치는 중');
        return openClueBox(true);
      }
      if (k === 'del') {
        const c = LB.find(x => x.id === CBX.ed.id);
        if (!c || !confirm(`「${c.t || '단서'}」 를 단서 목록에서 지울까? (띄운 기록 · 받은 사람 목록은 남는다)`)) return;
        const nl = LB.filter(x => x.id !== c.id);
        if (GC.clEdit === c.id) GC.clEdit = '';
        await A().set(['rp', 'clueLib'], nl.length ? nl : null);
        CBX.ed = null;
        CBX.dirty = false;
        A().toast('지웠다');
        return openClueBox(true);
      }
      if (k === 'send') {
        if (!v.t && !v.d && !v.img) return A().toast('제목 · 설명 · 그림 중 하나는 있어야 한다');
        const to = (CBX.to || []).length ? CBX.to : 'all';
        await showClueRp(Object.assign({}, v, CBX.ed.id ? { id: CBX.ed.id } : {}), to);
        return openClueBox(true);
      }
    };
    md.querySelectorAll('[data-cbl]').forEach(b => {
      if (b.tagName === 'SUMMARY') return;
      b.onclick = e => {
        e.stopPropagation();
        const d = b.closest('details.clc-menu');
        if (d) d.open = false;
        libAct(b.dataset.cbl, b);
      };
    });
    /* 크게 보기 — 같은 창 안에서 바꿔 그리고 「← 목록」으로 돌아온다 */
    const zoom = it => {
      const c = it.c;
      const g = grpOf(c);
      const badge = c.pub ? '<span class="clc-b all">모두</span>' : `<span class="clc-b me">${isGm ? esc(seatName(c.to)) : '나에게만'}</span>`;
      const z = A()
        .openModal(`<div class="mhead clbx-h"><button class="btn sm ghost" data-cz="back" title="목록으로">← 목록</button><h2 class="clz-t" title="${esc(c.t || '')}">${esc(c.t || '(제목 없음)')}</h2><span class="sp"></span><button class="btn sm ghost" data-x>닫기</button></div>
    <div class="clz">${c.img ? `<img class="clz-img" src="${esc(c.img)}" alt="${esc(c.t || '단서')}">` : '<div class="clz-noimg">🔍 그림 없는 단서</div>'}<div class="clz-bd"><div class="clz-meta">${badge}${g ? `<em>${esc(g)}</em>` : ''}<small>${esc(tm(c))}${c.scene ? ' · ' + esc(c.scene) : ''}</small></div>${c.d ? `<p>${esc(c.d).replace(/\n/g, '<br>')}</p>` : '<p class="dim">설명 없음</p>'}</div></div>
    <div class="clz-foot">${isGm && c.pub ? '<button class="btn pri" data-cz="reshow">다시 띄우기</button><button class="btn" data-cz="show">내 화면에 보기</button>' : `<button class="btn pri" data-cz="show">${isGm ? '내 화면에 보기' : '무대에 보기'}</button>`}<span class="sp"></span>${isGm ? `<details class="clc-menu up"><summary title="더보기" aria-label="더보기">⋯</summary><div>${c.pub ? '<button type="button" class="danger" data-cz="pubdel">기록 지우기</button>' : '<button type="button" class="danger" data-cz="recall">회수</button>'}</div></details>` : ''}</div>`);
      z.classList.add('wide', 'clbxm', 'clzm');
      z.querySelectorAll('[data-cz]').forEach(
        b =>
          (b.onclick = () => {
            const k = b.dataset.cz;
            if (k === 'back') return openClueBox(true);
            act(k, it);
          })
      );
    };
    md.querySelectorAll('[data-cb]').forEach(
      b =>
        (b.onclick = async e => {
          e.stopPropagation();
          const k = b.dataset.cb;
          if (k === 'refresh') {
            PCL.gmAll = null;
            return openClueBox(true);
          }
          if (k === 'send') {
            if (!leaveOk()) return;
            CBX.tab = 'lib';
            CBX.ed = { id: '', t: '', d: '', img: '', g: '' };
            CBX.dirty = false;
            openClueBox(true);
            setTimeout(() => {
              const f = document.querySelector('[data-cef=t]');
              if (f) f.focus();
            }, 40);
            return;
          }
          const it = REF[+b.dataset.ref];
          if (!it) return;
          if (k === 'zoom') return zoom(it);
          const d = b.closest('details');
          if (d) d.open = false;
          return act(k, it);
        })
    );
    return md;
  }
  /* 올리기 전에 줄인다 (Supabase 전송량) */
  async function shrinkPic(f, W, Hh) {
    try {
      if (!/^image\/(png|jpe?g|webp|bmp)$/i.test(f.type || '')) return f;
      const bmp = await createImageBitmap(f);
      const sc = Math.min(1, W / bmp.width, Hh / bmp.height);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(bmp.width * sc));
      cv.height = Math.max(1, Math.round(bmp.height * sc));
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const bl = await new Promise(r => cv.toBlob(r, 'image/webp', 0.85));
      return bl && bl.size < f.size ? bl : f;
    } catch (e) {
      return f;
    }
  }
  /* 대사 상자 글꼴 · 글자 크기 · 상자 크기 · 굵기 · 대사창/지문 상자 높이 (rp.bubble.st, GM 콘솔 무대 탭, 10-21 · 10-23 망령: 글자 위치 대신 상자 위치) */
  const BUB_FONTS = [
    ['', '기본 (화면 글꼴)'],
    ['bhs', 'Black Han Sans'],
    ['dohyeon', 'Do Hyeon'],
    ['jua', '주아'],
    ['gugi', '구기'],
    ['plex', 'IBM Plex Sans KR'],
    ['noto', 'Noto Sans KR'],
    ['nanum', '나눔고딕'],
    ['gothica1', 'Gothic A1'],
    ['gowun', '고운돋움'],
    ['pretendard', 'Pretendard'],
    ['myeongjo', '나눔명조'],
    ['notoserif', 'Noto Serif KR (명조)']
  ];
  /* 무대 기본값 — 방에 저장된 st 는 이것과 다른 값만 담는다 (10-23 망령: 그랜드 오더 방 설정을 기본값으로) */
  /* PC 보정 (10-23 망령: 같은 설정이면 폰은 딱 맞고 PC 는 조금 크다) — PC 무대에서 상자 폭 · 글자에 곱한다. 글자 쪽은 css 의 --bubpc */
  const BUB_PC = 0.88;
  /* 12-23 망령 「폰트가 영 안어울려」: 대사 기본 글꼴 나눔고딕 보통이 검은 대사창에서 가늘어 보였다.
   * 같은 날 코코챗 예시를 보고 「굵은 고딕은 눈아픔 · 명조가 제일 가독성」 「웹툴도 어느정돈 저기에 맞춰」 → 명조(Noto Serif KR) 600. 코코챗 기본과 같다 */
  const BUB_DEF = { font: 'notoserif', fs: 105, w: 47, wt: '600', dx: 0, dy: 0, lx: 0, ly: 0, rx: 0, ry: 0, nx: 0, ny: 0 };
  const BUB_POS = ['dx', 'dy', 'lx', 'ly', 'rx', 'ry', 'nx', 'ny'];
  /* 예시 무대의 상자들: 무대(PC)의 기본 자리와 같게 — 가운데 50-w/2 · 왼쪽 21% · 오른쪽 79%-w · 바닥 9%(지문 1%) */
  const GBP = [
    { k: 'd', btn: '가운데 대사', lab: '가운데', txt: '"가운데 화자 대사"', kx: 'dx', ky: 'dy', b0: 9, base: w => 50 - w / 2 },
    { k: 'l', btn: '왼쪽 대사', lab: '왼쪽', txt: '"왼쪽 화자 대사"', kx: 'lx', ky: 'ly', b0: 9, base: () => 21 },
    { k: 'r', btn: '오른쪽 대사', lab: '오른쪽', txt: '"오른쪽 화자 대사"', kx: 'rx', ky: 'ry', b0: 9, base: w => 79 - w },
    { k: 'n', btn: '지문', lab: '지문', txt: '이건 지문 상자', kx: 'nx', ky: 'ny', b0: 1, base: w => 50 - w / 2 }
  ];
  /* 10-23 망령: 말풍선 그림 칸을 비우면 오레마스 기본 그림(img/bubble/*.svg — 직접 그린 것). 절대 주소로 — CSS 변수 안의 상대 주소는 css/ 기준으로 풀려 버린다.
     kind = 'c' 꼬리 없음(지문) · 'l' 꼬리 왼쪽 · 'm' 꼬리 가운데 */
  function bubbleDefault(kind) {
    return new URL('img/bubble/' + { c: 'plain', l: 'left', m: 'mid' }[kind] + '.svg?v=3', location.href).href;
  }
  /* 12-23 망령 「폰트가 다소 굵어진듯 · 글씨가 좀 번지는 감」: 기본 굵기를 600 으로 올리자, 글꼴만 따로 고르고 굵기는 안 고른 방(Do Hyeon 처럼 굵기가 하나뿐인 글꼴)이
   * 600 을 물려받아 브라우저가 획을 억지로 불려 그렸다. 기본 굵기 600 은 기본 글꼴(명조)의 것이고, 방이 고른 다른 글꼴은 예전 기본 500 그대로 */
  const BUB_WT_OTHER = '500';
  function wtBase(font) {
    return font == null || font === BUB_DEF.font ? BUB_DEF.wt : BUB_WT_OTHER;
  }
  function stOf(st) {
    const o = Object.assign({}, BUB_DEF);
    if (st) for (const k in BUB_DEF) if (st[k] != null) o[k] = st[k];
    if (!st || st.wt == null) o.wt = wtBase(st && st.font);
    return o;
  }
  function bubStyle(el, st) {
    st = st || {};
    const S = (k, v) => {
      if (v === '' || v == null) el.style.removeProperty(k);
      else el.style.setProperty(k, v);
    };
    S('--bubfont', st.font && A().fontCss ? A().fontCss(st.font) : '');
    S('--bubfs', st.fs && +st.fs !== 100 ? String(st.fs / 100) : '');
    S('--bubw', st.w ? st.w * BUB_PC + '%' : '');
    S('--bubwt', st.wt || '');
    for (const k of BUB_POS) S('--dlg' + k, st[k] ? String(+st[k]) : '');
  }
