/* ---------- 포켓몬 도감 · 데이터 해석 (맵툴 dex_run / print_pokedex / 해석 차단을 옮김) ----------
   『포켓몬 도감』【N/시】【사전】: 지시 랭크로 횟수(B 1 · A 이상 2). 상대 포켓몬 1체를 해석하면 타입·종족치·기술·특성·포텐셜이 보인다.
   부분 해석: 기술 / 타입 / 특성 중 고른 것만 (세 부분이 모이면 전체). 「데이터 해석」(포텐셜 · 효과 · 기술)은 횟수 없이 — 11-26 망령: 해석 차단에는 막힌다. 「차단을 무시」라고 적힌 효과(구문 「해석 강제」 · 단추 「강제 해석」)만 돌파.
   차단(mon.dexFw, GM 이 랭크·상태 창에서): 0 없음 · 1 다음 해석 1회 차단 뒤 자동 해제 · 2 완전 차단(강제 해석만 통함) · 3 일부 차단(허용 부분만) · 4 노이즈(해석은 되지만 글자가 ■ 로 으깨짐).
   상태: state.dex[tid] = {used, list:[mid], part:{mid:[move|type|trait]}, fwSeen:[mid], items:[mid]}
   11-21 망령 「소지품 해석 만들자 — 데이터 해석(전체)으로는 소지품이 안 보인다, 따로 해석해야만」: items = 소지품을 해석한 포켓몬. 데이터 해석 · PVP 로는 열리지 않는다. */
'use strict';
window.OM_DEX_UI = (() => {
  const A = () => window.OM_APP,
    /* 11-30 망령 「해석 기능의 이름을 바꿀 수 있게」 · 「트레이너가 개별로도」: 해석하는 트레이너(viewer)의 이름 → 방 설정 → 기본 (app.js dexName 한 곳) */
    dexNm = (short, viewer) => A().dexName(short, viewer),
    S = () => window.OM_STATS,
    B = () => window.OM_BATTLE,
    DB = () => window.OM_DB || {};
  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const $ = (s, r) => (r || document).querySelector(s);
  const PARTS = [
    ['move', '기술'],
    ['type', '타입'],
    ['trait', '특성']
  ];
  const FWN = { 0: '없음', 1: '1회 차단', 2: '완전 차단', 3: '일부 차단', 4: '노이즈 차단' };
  const TYPES = [
    'Normal',
    'Fire',
    'Water',
    'Electric',
    'Grass',
    'Ice',
    'Fighting',
    'Poison',
    'Ground',
    'Flying',
    'Psychic',
    'Bug',
    'Rock',
    'Ghost',
    'Dragon',
    'Dark',
    'Steel',
    'Fairy'
  ];
  const gm = () => A().ST.role === 'gm';
  const me = () => A().ST.seat;
  /* 11-03 망령 「PVP 설정」: battle.pvp 가 켜져 있으면 배틀의 모든 포켓몬이 모두에게 전체 해석 상태 — 표시 단계에서만 덮어쓰고 해석 기록(dex)은 건드리지 않는다. 차단 · 노이즈도 무시 */
  const pvp = mid => {
    const b = A().ST.state.battle || {};
    return !!(b.pvp && (mid == null || (b.mons || {})[mid]));
  };
  const dx = tid => Object.assign({ used: 0, list: [], part: {}, fwSeen: [], items: [] }, (A().ST.state.dex || {})[tid] || {});
  const maxOf = t => {
    const L = ((DB().const || {}).lists || {}).list_pokedex_count || { E: 0, D: 0, C: 0, B: 1, A: 2, AA: 2, AAA: 2, S: 2 };
    return +(L[S().strip(((t || {}).ranks || {})['지시'] || '')] || 0);
  };
  const monOf = mid => ((A().ST.state.battle || {}).mons || {})[mid] || ((A().ST.state.roster || {}).mons || {})[mid];
  const trOf = tid => ((A().ST.state.battle || {}).trainers || {})[tid] || ((A().ST.state.roster || {}).trainers || {})[tid] || {};
  /* 12-20 망령 「해석 성공 표기는 나왔는데 정작 해석은 안 된」: 추가 파티(좌석 X 의 X~2 · X~3 …)가 하는 해석은 좌석 X 의 도감에 적는다 —
    서버는 도감 칸 dex[X] 를 좌석 X 와 GM 만 쓰게 하고, 화면도 좌석 X 의 도감을 읽는다 */
  function seatOf(tid) {
    const s = String(tid || '');
    const i = s.indexOf('~');
    const base = i > 0 ? s.slice(0, i) : '';
    return base && (A().ST.state.seats || {})[base] ? base : s;
  }
  const canWrite = viewer => gm() || (!!viewer && viewer === me());
  /* 보는 사람 기준 공개 범위: 'all' | ['move','type'] | [] */
  /* 10-25 망령: 함께 지시 · 함께 지시하기(합치기) 중이면 같이 쓰는 사람끼리 트레이너 · 도감을 나눈다
    team(viewer) = 이 좌석이 다루는 트레이너들 (자기 · co 로 받은 · 합쳐진 호스트 · 추가 파티), seats(viewer) = 도감을 함께 보는 좌석들 */
  function team(viewer) {
    const out = new Set([viewer, seatOf(viewer)]);
    const b = A().ST.state.battle || {},
      R = (A().ST.state.roster || {}).trainers || {};
    for (const id of Object.keys(b.trainers || {})) if (id !== viewer && seatOf(id) === viewer) out.add(id);
    for (const [id, t] of Object.entries(b.trainers || {}))
      if (t && (t.mates || []).some(x => x && (x.seat === viewer || x.id === viewer))) out.add(id);
    for (const [id, t] of Object.entries(R)) if (t && Array.isArray(t.co) && t.co.includes(viewer)) out.add(id);
    return out;
  }
  function seats(viewer) {
    const out = new Set(team(viewer));
    const b = A().ST.state.battle || {},
      R = (A().ST.state.roster || {}).trainers || {};
    for (const id of [...out]) {
      const t = (b.trainers || {})[id];
      for (const x of (t && t.mates) || []) if (x && x.seat) out.add(x.seat);
      const r = R[id];
      for (const s of (r && r.co) || []) out.add(s);
    }
    return out;
  }
  function scope(mid, viewer, asPl) {
    const m = monOf(mid);
    if (!m) return [];
    if (pvp(mid) || (gm() && !asPl) || m.tid === viewer) return 'all';
    const T = team(viewer);
    if (T.has(m.tid) || (m.otid && T.has(m.otid))) return 'all';
    for (const id of T) {
      const mt = trOf(id);
      if (
        mt.side &&
        m.side &&
        mt.side === m.side &&
        window.OM_TEAM &&
        window.OM_TEAM(A().ST.state.battle, id) === window.OM_TEAM(A().ST.state.battle, m)
      )
        return 'all';
    } /* 같은 편(개인전이면 저 혼자)만 다 보인다 */
    const part = new Set();
    for (const sv of seats(viewer)) {
      const d = dx(sv);
      if (d.list.includes(mid)) return 'all';
      for (const p of d.part[mid] || []) part.add(p);
    }
    return [...part];
  }
  /* 11-21 소지품이 보이나: 주인 · 같은 편 · GM, 아니면 이 좌석(함께 보는 좌석 포함)이 「소지품 해석」한 포켓몬 */
  function itemSeen(mid, viewer, asPl) {
    const m = monOf(mid);
    if (!m) return false;
    if ((gm() && !asPl) || m.tid === viewer) return true;
    const T = team(viewer);
    if (T.has(m.tid) || (m.otid && T.has(m.otid))) return true;
    for (const id of T) {
      const mt = trOf(id);
      if (
        mt.side &&
        m.side &&
        mt.side === m.side &&
        window.OM_TEAM &&
        window.OM_TEAM(A().ST.state.battle, id) === window.OM_TEAM(A().ST.state.battle, m)
      )
        return true;
    }
    for (const sv of seats(viewer)) if ((dx(sv).items || []).includes(mid)) return true;
    return false;
  }
  /* 노이즈: 같은 글에 늘 같은 자리 (이름을 씨앗으로) */
  function noise(text, key) {
    let seed = 7;
    for (const ch of String(key)) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
    const rnd = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    const NZ = ['■', '■', '▓', '▒', '█'];
    return String(text)
      .split('')
      .map(ch => (/\s/.test(ch) ? ch : rnd() < 0.35 ? NZ[Math.floor(rnd() * NZ.length)] : ch))
      .join('');
  }
  /* asPl: PL 권한(공평 모드)의 GM 이 자기 트레이너(viewer) 눈으로 본다 — GM 이라고 다 보이지 않는다 */
  /* opt.asField: 일루젼으로 이 포켓몬의 모습을 한 다른 포켓몬이 필드에 나와 있다 — 벤치에 있어도 「나와 있는 포켓몬」처럼 이름 · 그림을 보인다 (11-26) */
  function open(mid, viewer, asPl, opt) {
    viewer = viewer || me();
    const m0 = monOf(mid);
    if (!m0) return;
    const m = opt && opt.asField && !m0.entry && !m0.seen ? Object.assign({}, m0, { seen: true }) : m0;
    const G = gm() && !asPl;
    const sc = scope(mid, viewer, asPl);
    const full = sc === 'all';
    const has = p => full || sc.includes(p);
    const PV = pvp(mid);
    /* 11-03 20:15 망령 「PVP 때 상대 소지품이 보인다 — 소지품은 안 보여야 · 도감 쪽도 소지품 안 뜨게」: 소지품 줄은 주인 · 같은 편 · GM 만 (해석 · PVP 로 열리지 않음) */ const ownI =
      itemSeen(mid, viewer, asPl);
    /* 11-21: 「소지품 해석」한 상대도 */ const nz = !PV && m.dexFw === 4 && !(G || m.tid === viewer);
    const N = s => (nz ? noise(s, m.name) : s);
    const vt = trOf(viewer);
    const d = dx(viewer);
    const left = Math.max(0, maxOf(vt) - d.used);
    const isEnemy =
      !G &&
      m.tid !== viewer &&
      (!vt.side ||
        !m.side ||
        vt.side !== m.side ||
        (window.OM_TEAM && window.OM_TEAM(A().ST.state.battle, viewer) !== window.OM_TEAM(A().ST.state.battle, m)));
    const PH = '<div class="dexph">■■■ 미해석 ■■■</div>';
    const PHs = '<span class="dexph sm">■■■</span>';
    const typeRow = () =>
      has('type')
        ? `<span class="row" style="gap:4px;display:inline-flex">${(m.types || [])
            .filter(t => t && t !== '-')
            .map(t => A().typeChip(t))
            .join('')}${m.teraActive ? `<span class="rk up">테라 ${esc(m.tera)}</span>` : ''}</span>`
        : PHs;
    const weaks = () => {
      if (!has('type')) return PH;
      const rows = TYPES.map(t => {
        const e = B().effectiveness([t], m, {});
        return [t, e && typeof e === 'object' ? +e.value : +e];
      }).filter(x => x[1] !== 1);
      const G = [
        [8, '×8', 'w8'],
        [4, '×4', 'w4'],
        [2, '×2', 'w2'],
        [0.5, '×½', 'r2'],
        [0.25, '×¼', 'r4'],
        [0.125, '×⅛', 'r8'],
        [0, '×0', 'r0']
      ]
        .map(([v, l, c]) => {
          const ch = rows
            .filter(x => (x[1] >= 8 ? 8 : x[1] > 0 && x[1] <= 0.125 ? 0.125 : x[1]) === v)
            .map(x => A().typeChip(x[0]))
            .join('');
          return ch ? `<div class="dxw ${c}"><i>${l}</i>${ch}</div>` : '';
        })
        .join('');
      return `<div class="dxweak">${G || '<span class="dim small">약점·내성 없음</span>'}</div>`;
    };
    const KO = ['HP', '공격', '방어', '특공', '특방', '스피드'];
    const stats = () =>
      full ? `<div class="dxst">${(m.ranks || []).map((r, i) => `<div><small>${KO[i]}</small><b>${esc(N(r))}</b></div>`).join('')}</div>` : PH;
    const moves = () =>
      has('move')
        ? `<table class="t small dxmv"><tr><th>기술</th><th>타입</th><th>분류</th><th>위력</th><th>명중</th><th>범위</th><th>효과</th></tr>${(
            m.moves || []
          )
            .filter(mv => !mv.hide || G || m.tid === viewer)
            .map(
              mv =>
                `<tr><td class="nw"><b>${esc(N(mv.name))}</b>${mv.hide ? ' <span class="small dim" title="한 장 요약 · 남의 도감에 안 나온다">숨김</span>' : ''}</td><td class="nw">${mv.typeEn ? A().typeChip(mv.typeEn) : esc(mv.type || '')}</td><td class="nw">${esc(mv.cat || '')}</td><td class="mono">${esc(mv.pow || '-')}</td><td class="mono">${esc(mv.acc || '-')}</td><td class="nw">${esc(mv.range || '-')}${A().contactOf && A().contactOf(mv) === 'O' ? ' <span class="small dim">접촉</span>' : ''}</td><td class="small eff">${esc(N(mv.eff || ''))}</td></tr>`
            )
            .join('')}</table>`
        : PH;
    const abE = (() => {
      const a = m.abilityOrig != null ? (DB().traits || {})[m.ability] : null;
      return a ? String(a.multi || a.single || '').replace(/<br\s*\/?>/gi, '\n') : m.abilityEff || '';
    })(); /* 바뀐 특성은 DB 글 (예전에 바뀐 채 글이 남은 배틀도) */
    const trait = () => (has('trait') ? `<b>${esc(N(m.ability || '-'))}</b> <span class="small dim">${esc(N(abE))}</span>` : PHs);
    /* 전용 포텐셜은 주인과 GM 만 — 해석해도 안 보인다. 12-14 망령 「PVP 에선 도감에 전용도 나오게」: PVP 모드(battle.pvp)면 모두에게 */
    const own = G || m.tid === viewer || pvp(m.id);
    const pots = () => {
      if (!full) return PH;
      const L = [
        ...(m.pots || []).filter(p => p && p.name && !p.ph),
        ...(own && m.excl ? [Object.assign({ kind: '전용' }, m.excl)] : []),
        ...(own ? m.exclX || [] : []).map(x => Object.assign({ kind: '전용' }, x))
      ];
      return `<div class="dxpots">${L.map(p => `<div class="dxp"><div class="pn"><b>${esc(N(p.name))}</b>${p.kind ? `<small>${esc(p.kind)}</small>` : ''}</div><div class="pe">${esc(N(p.eff || ''))}</div></div>`).join('') || '<div class="dim small">없음</div>'}</div>`;
    };
    const shown = !!(m.seen || m.entry);
    const nameOk = full || sc.length || shown;
    const md = A()
      .openModal(`<div class="mhead"><h2>${esc(full ? m.name : has('type') || has('move') || has('trait') || m.seen || m.entry ? m.name : '???')} <span class="small dim">${esc(dexNm(1, viewer))} 정보</span></h2><span class="sp"></span>${PV && isEnemy ? '<span class="tag on" title="GM 의 PVP 설정 — 해석 없이 양쪽 도감이 전부 보인다">◆ PVP 공개 중</span>' : ''}${nz ? '<span class="tag" style="background:#5a2330">◆ 노이즈 차단 — 데이터 일부가 손상됨</span>' : ''}${!full && sc.length ? `<span class="tag" style="background:#2b3140;color:#f1c75b">◇ 부분 해석 — ${sc.map(p => (PARTS.find(x => x[0] === p) || [])[1]).join('·')}</span>` : ''}<button class="btn ghost" data-x>닫기</button></div>
   <div class="dxhead"><div class="dxpic" style="${m.image && nameOk ? `background-image:url('${cssu(m.image)}')` : ''}"></div>
    <div class="dxinfo"><div class="dxname">${nameOk ? esc(N(m.name)) : '<span class="dim">비공개</span>'}<span class="lv">Lv.${esc(m.lv)}</span>${typeRow()}</div>
     <div class="dxrow"><span class="k">특성</span><span>${trait()}</span></div>${
       ownI
         ? `<div class="dxrow"><span class="k">소지품</span><span>${
             [{ item: m.item, itemEff: m.itemEff }, ...(m.items2 || [])]
               .filter(x => x && x.item && x.item !== '-')
               .map(x => `${MK_ITEMICON.html(x.item)}${esc(x.item)}${x.itemEff ? ` <span class="small dim">${esc(x.itemEff)}</span>` : ''}`)
               .join('<br>') || '-'
           }</span></div>`
         : isEnemy
           ? `<div class="dxrow"><span class="k">소지품</span><span class="dexph sm" title="「소지품 해석」으로만 보인다 (데이터 해석으로는 안 보임)">■■■</span></div>`
           : ''
     }
     ${full ? `<div class="dxrow"><span class="k">종족치</span>${stats()}</div>` : `<div class="dxrow"><span class="k">종족치</span>${PHs}</div>`}
     </div><div class="dxside"><div class="k">상성</div>${weaks()}</div></div>
   <div class="sec">기술 <span class="note">${has('move') ? (m.moves || []).filter(mv => !mv.hide || G || m.tid === viewer).length + '개' : ''}</span></div>${moves()}
   <div class="sec">포텐셜</div>${pots()}
   ${isEnemy && PV ? `<div class="card"><div class="sec">해석 <span class="note">PVP 로 공개 중 — 해석하지 않아도 전부 보인다 · 『${esc(dexNm(0, viewer))}』 남은 ${left}/${maxOf(vt)} 은 그대로 (PVP 를 끄면 해석한 만큼만)</span></div></div>` : ''}
   ${
     isEnemy && !full
       ? `<div class="card hit"><div class="sec">해석 <span class="note">『${esc(dexNm(0, viewer))}』 남은 ${left}/${maxOf(vt)} (지시 ${esc((vt.ranks || {})['지시'] || '-')})</span></div>
    <div class="row" style="flex-wrap:wrap;gap:8px"><span class="small">부분만:</span>${PARTS.map(([k, n]) => `<label class="small"><input type="checkbox" data-part="${k}"> ${n}</label>`).join('')}<span class="small dim">(아무것도 안 고르면 전체)</span><span class="sp"></span><button class="btn pri" data-dex="run" ${left > 0 ? '' : 'disabled'}>『${esc(dexNm(0, viewer))}』 해석</button><button class="btn" data-dex="fx" title="포텐셜 · 효과 · 기술로 하는 해석 — 횟수 없이. 해석 차단에는 막힌다 (정직하게)">데이터 해석 (효과)</button><button class="btn" data-dex="force" title="「해석 차단을 무시」라고 적힌 효과로 하는 해석 — 횟수 없이, 차단을 돌파한다 (정직하게)">강제 해석</button></div></div>`
       : ''
   }
   ${isEnemy && !ownI ? `<div class="card"><div class="row" style="gap:8px"><span class="small dim">소지품은 「소지품 해석」으로만 보인다</span><span class="sp"></span><button class="btn" data-dex="item" title="포텐셜 · 특성 · 기술로 하는 소지품 해석 (정직하게)">소지품 해석 (효과)</button></div></div>` : ''}
   ${
     gm()
       ? `<div class="card"><div class="sec">GM · 해석 차단 <span class="note">${FWN[+m.dexFw || 0]}</span></div><div class="row" style="flex-wrap:wrap;gap:8px"><select id="dexfw">${Object.keys(
           FWN
         )
           .map(k => `<option value="${k}" ${(+m.dexFw || 0) === +k ? 'selected' : ''}>${k} · ${FWN[k]}</option>`)
           .join(
             ''
           )}</select><span class="small">일부 차단 허용:</span>${PARTS.map(([k, n]) => `<label class="small"><input type="checkbox" data-fwp="${k}" ${(m.dexFwParts || {})[k] ? 'checked' : ''}> ${n}</label>`).join('')}<button class="btn sm" data-dex="fwsave">저장</button><span class="sp"></span><span class="small dim">해석한 트레이너: ${
           Object.entries(A().ST.state.dex || {})
             .filter(([t, v]) => (v.list || []).includes(mid))
             .map(([t]) => esc(trOf(t).name))
             .join(', ') || '없음'
         }</span></div></div>`
       : ''
   }`);
    md.classList.add('wide');
    md.querySelectorAll('[data-dex]').forEach(
      b =>
        (b.onclick = async () => {
          const k = b.dataset.dex;
          if (k === 'fwsave') {
            const parts = {};
            md.querySelectorAll('[data-fwp]').forEach(c => {
              if (c.checked) parts[c.dataset.fwp] = 1;
            });
            await A().set(['battle', 'mons', mid, 'dexFw'], +$('#dexfw', md).value);
            await A().set(['battle', 'mons', mid, 'dexFwParts'], parts);
            A().toast('저장했다');
            return;
          }
          if (k === 'item') {
            A().closeModal();
            await analyzeItem(viewer, mid, {});
            return;
          }
          const parts = [...md.querySelectorAll('[data-part]:checked')].map(c => c.dataset.part);
          A().closeModal();
          await analyze(viewer, mid, { parts, forced: k === 'force', free: k === 'fx' || k === 'force' });
        })
    );
  }
  /* 해석 실행 (dex_run) */
  async function analyze(viewer, mid, o) {
    o = o || {};
    const vt = trOf(viewer);
    viewer = seatOf(viewer);
    if (!canWrite(viewer)) return askOwner('dex', viewer, mid, o);
    const m = monOf(mid);
    if (!m) return;
    const d = dx(viewer);
    const left = maxOf(vt) - d.used;
    if (!o.free && left <= 0) return A().toast(`『${dexNm(0, viewer)}』 남은 횟수가 없다`);
    if (d.list.includes(mid)) {
      if (!o.via) A().toast('이미 해석한 포켓몬이다');
      return;
    } /* 11-21: 기술 · 효과로 또 해석하면 조용히 */
    let parts = (o.parts || []).filter(p => ['move', 'type', 'trait'].includes(p));
    const prev = d.part[mid] || [];
    const want = parts.length ? [...new Set([...prev, ...parts])] : ['move', 'type', 'trait'];
    if (parts.length && want.length === prev.length) return A().toast('그 부분은 이미 해석했다');
    const fw = +m.dexFw || 0;
    let isOpen = true,
      why = '';
    if (!o.forced) {
      if (fw === 1) {
        isOpen = false;
        why = '해석 차단 (1회) — 차단이 풀렸다';
        await A().set(['battle', 'mons', mid, 'dexFw'], 0);
      } else if (fw === 2) {
        isOpen = false;
        why = '완전 차단';
      }
    }
    if (!o.forced && isOpen) {
      const nd = window.OM_FX && window.OM_FX.spOf ? window.OM_FX.spOf(m, 'nodex').find(e => !e.item) || null : null;
      /* 11-23 「해석차단 소지품」은 데이터 해석을 막지 않는다 */ if (nd) {
        isOpen = false;
        why = `해석 차단 — 「${nd.name}」`;
      }
    } /* 11-03 「해석차단」 구문 */
    let got = want;
    if (isOpen && fw === 3 && !o.forced) {
      const allow = m.dexFwParts || {};
      got = want.filter(p => allow[p]);
      if (!got.length) {
        isOpen = false;
        why = '일부 차단 — 허용된 부분이 없다';
      } else if (got.length < want.length) why = '일부 차단 — ' + got.map(p => (PARTS.find(x => x[0] === p) || [])[1]).join('·') + '만';
    }
    if (!o.free) {
      d.used = (+d.used || 0) + 1;
    }
    if (isOpen) {
      const fullNow = got.length === 3 || (!parts.length && got.length === 3);
      if (fullNow) {
        if (!d.list.includes(mid)) d.list.push(mid);
        delete d.part[mid];
      } else d.part[mid] = got;
    } else if (!d.fwSeen.includes(mid)) d.fwSeen.push(mid);
    await A().set(['dex', viewer], d);
    /* 12-05 망령 「데이터 공개」: o.reveal = 주인이 스스로 보여 준 것 — 로그는 fx 「공개」 줄 하나로, 상대의 「해석했을 때」는 부르지 않는다 */
    if (o.reveal) return;
    const tag = `${o.forced ? '【강제】' : o.free ? '【효과】' : `【${Math.max(0, maxOf(vt) - d.used)}/시】【사전】`}${parts.length ? '【' + parts.map(p => (PARTS.find(x => x[0] === p) || [])[1]).join('·') + '】' : ''}`;
    /* 11-22 【은폐】: 해석을 건 효과(o.by · o.byMid)가 【은폐】면 이 줄도 주인에게만 (상대는 해석당한 줄 모른다 · 「출력」으로 공개 가능) */
    const CN = window.OM_BATTLE_UI && window.OM_BATTLE_UI.concealName;
    const PRV = !!(o.byMid && o.by && CN && CN(o.byMid, o.by));
    A().sysLog(
      `${o.free ? '「데이터 해석」' : `『${dexNm(0, viewer)}』`} ${tag} ${vt.name} → ${isOpen && got.length === 3 ? m.name : '???'}: ${isOpen ? '해석 성공!' + (why ? ' (' + why + ')' : '') : '차단됨 (' + why + ')'}`,
      'battle',
      PRV ? { gmPriv: 1, conceal: 1, mid: o.byMid } : undefined
    );
    try {
      if (window.OM_RP_UI) window.OM_RP_UI.playSe(isOpen ? 'Ping' : 'evasion', true);
    } catch (e) {}
    /* 11-21 망령 「해석 트리거 — 해석했을 때」: 해석에 성공하면 배틀 쪽이 계기를 본다 (via: 누가 · 무엇으로) */
    if (isOpen)
      try {
        window.dispatchEvent(
          new CustomEvent('om:dexdone', { detail: { viewer, mid, parts: got, full: got.length === 3, via: o.via || '', by: o.by || '' } })
        );
      } catch (e) {}
    if (isOpen && !o.quiet) setTimeout(() => open(mid, viewer), 200);
  }
  /* 11-21 소지품 해석: 데이터 해석과 따로. 해석 차단(데이터)은 소지품 해석을 막지 않는다 */
  async function analyzeItem(viewer, mid, o) {
    o = o || {};
    const vt = trOf(viewer);
    viewer = seatOf(viewer);
    if (viewer && !canWrite(viewer)) return askOwner('item', viewer, mid, o);
    const m = monOf(mid);
    if (!m || !viewer) return false;
    /* 11-23 「해석차단 소지품」(따라큐 『수수께끼 탈』): 소지품 해석을 막는다 */ if (!o.forced) {
      try {
        const nd = window.OM_FX && window.OM_FX.spOf ? window.OM_FX.spOf(m, 'nodex').find(e => e.item) : null;
        if (nd) {
          A().sysLog(`【${dexNm(1, viewer)}】 ${m.name} 「${nd.name}」 — 소지품 해석 차단`, 'battle', { mid: m.id });
          return false;
        }
      } catch (e) {}
    }
    const d = dx(viewer);
    d.items = d.items || [];
    const L = [{ item: m.item }, ...(m.items2 || [])].filter(x => x && x.item && x.item !== '-').map(x => x.item);
    if (!d.items.includes(mid)) {
      d.items.push(mid);
      await A().set(['dex', viewer], d);
    }
    if (!o.silent)
      A().sysLog(
        `「소지품 해석」${o.by ? ' (' + o.by + ')' : ''} ${vt.name || ''} → ${m.name}: 소지품 ${L.length ? '「' + L.join('」「') + '」' : '없음'}`,
        'battle'
      );
    try {
      if (!o.silent && window.OM_RP_UI) window.OM_RP_UI.playSe('Ping', true);
    } catch (e) {}
    /* 12-28 「「소지품」을 해석한 대상을 …」 계기 (레이시아 『인형기의 설교』) — battle_ui 03_cards 가 듣는다 */
    window.dispatchEvent(new CustomEvent('om:itemdexdone', { detail: { viewer, mid, by: o.by || '' } }));
    return true;
  }
  /* 11-30 망령 「트레이너가 개별로도 바꿀 수 있게」: 해석 관리 창 맨 위 — 이 트레이너의 해석 기능 이름 (roster.trainers[tid].dexName, 비우면 방 설정 이름) */
  function nameRow(viewer) {
    const rt = ((A().ST.state.roster || {}).trainers || {})[viewer];
    if (!rt) return '';
    return `<div class="row small" style="gap:6px;flex-wrap:wrap;margin-bottom:8px"><span>이 트레이너의 해석 기능 이름</span><input type="text" id="dexTn" maxlength="20" placeholder="${esc(A().dexName(0))}" value="${esc(rt.dexName || '')}" style="width:160px"><button class="btn xs pri" data-dm="name">저장</button><span class="dim">비우면 방 설정 이름</span></div>`;
  }
  async function saveName(viewer, md) {
    const v = String((md.querySelector('#dexTn') || {}).value || '')
      .replace(/[『』「」]/g, '')
      .trim()
      .slice(0, 20);
    if (!(await A().set(['roster', 'trainers', viewer, 'dexName'], v || null))) return A().toast('방 시트에 쓰지 못했다');
    A().toast(v ? `『${v}』로 바꿨다` : '방 설정 이름으로 되돌렸다');
    A().closeModal();
    A().renderRoom();
    openMgr(viewer);
  }
  /* 해석 관리 (내 도감) */
  function openMgr(viewer) {
    viewer = viewer || me();
    if (gm() && !viewer) return A().toast(`GM 은 포켓몬 카드의 「${dexNm(1, viewer)}」에서 본다`);
    const vt = trOf(viewer);
    const d = dx(viewer);
    const b = A().ST.state.battle || {};
    const enemies = Object.values(b.mons || {}).filter(
      m =>
        m.tid !== viewer &&
        m.side &&
        (m.side !== (vt.side || '') || (window.OM_TEAM && window.OM_TEAM(b, viewer) !== window.OM_TEAM(b, m))) &&
        (m.seen || m.entry || pvp(m.id))
    );
    const PV = pvp();
    const md = A()
      .openModal(`<div class="mhead"><h2>해석 관리 · ${esc(vt.name || '')}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   ${nameRow(viewer)}
   ${PV ? '<div class="card" style="margin-bottom:8px"><b>PVP 공개 중</b> <span class="small dim">— GM 의 PVP 설정으로 양쪽 도감이 전부 보인다. 해석 횟수 · 이력은 그대로, PVP 를 끄면 해석한 만큼만 보인다</span></div>' : ''}
   <div class="row small"><span>『${esc(dexNm(0, viewer))}』 남은 <b>${Math.max(0, maxOf(vt) - d.used)}</b>/${maxOf(vt)} (지시 ${esc((vt.ranks || {})['지시'] || '-')})</span>${gm() ? `<span class="sp"></span><button class="btn xs" data-dm="minus">−1</button><button class="btn xs" data-dm="plus">+1</button>` : ''}</div>
   <div class="sec">해석 이력 <span class="note">${d.list.length}마리 · 누르면 ${esc(dexNm(1, viewer))}</span></div><div class="row" style="flex-wrap:wrap;gap:4px">${d.list.map(mid => `<button class="btn xs" data-dm="open" data-mid="${mid}">${esc((monOf(mid) || {}).name || mid)}</button>`).join('')}${Object.keys(
     d.part
   )
     .map(mid => `<button class="btn xs ghost" data-dm="open" data-mid="${mid}">${esc((monOf(mid) || {}).name || '???')} (부분)</button>`)
     .join('')}${!d.list.length && !Object.keys(d.part).length ? '<span class="dim small">아직 없다</span>' : ''}</div>
   <div class="sec">해석 대상 <span class="note">상대 필드·본 포켓몬</span></div><div class="firelist">${
     enemies
       .map(m => {
         const sc = scope(m.id, viewer);
         const full = sc === 'all';
         return `<div class="firerow"><b>${esc(full || sc.length || m.seen ? m.name : '비공개')}</b>${full ? (PV && !d.list.includes(m.id) ? '<span class="tag on">PVP 공개</span>' : '<span class="tag on">해석 완료</span>') : sc.length ? `<span class="tag">부분 ${sc.map(p => (PARTS.find(x => x[0] === p) || [])[1]).join('·')}</span>` : ''}${d.fwSeen.includes(m.id) ? '<span class="tag" style="background:#5a2330">차단됨</span>' : ''}${(d.items || []).includes(m.id) ? '<span class="tag" title="소지품 해석함">소지품</span>' : ''}<span class="sp"></span><button class="btn xs" data-dm="open" data-mid="${m.id}">${full ? `${esc(dexNm(1, viewer))} 열기` : `${esc(dexNm(1, viewer))} · 해석`}</button></div>`;
       })
       .join('') || '<div class="small dim">배틀에 상대가 없다</div>'
   }</div>`);
    md.querySelectorAll('[data-dm]').forEach(
      b =>
        (b.onclick = async () => {
          const k = b.dataset.dm;
          if (k === 'open') {
            A().closeModal();
            return open(b.dataset.mid, viewer);
          }
          if (k === 'name') return saveName(viewer, md);
          if (k === 'minus' || k === 'plus') {
            d.used = Math.max(0, (+d.used || 0) + (k === 'minus' ? 1 : -1));
            await A().set(['dex', viewer], d);
            A().closeModal();
            openMgr(viewer);
          }
        })
    );
  }
  /* 12-20 망령 「해석 성공 표기는 나왔는데 정작 해석은 안 된」: 효과 해석(비독 『변장자의 관찰』 · 「데이터 공개」 등)이 남의 화면에서 돌면
    도감 쓰기가 서버에서 거절되는데 로그만 「해석 성공」으로 남았다. 쓸 수 없는 화면은 battle.dexAsk 에 맡기고(배틀 칸은 누구나 쓴다),
    그 도감의 주인 좌석 화면이 받아 해석 · 로그 · 「해석했을 때」 계기를 낸다. 주인이 좌석이 아니거나 접속해 있지 않으면 GM 화면이 받는다 */
  const ASK_KEEP = ['parts', 'forced', 'free', 'quiet', 'via', 'by', 'byMid', 'reveal', 'silent'];
  async function askOwner(kind, viewer, mid, o) {
    const keep = {};
    for (const k of ASK_KEEP) if (o[k] !== undefined) keep[k] = o[k];
    const id = 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await A().set(['battle', 'dexAsk', id], { kind, viewer, mid, o: keep, at: Date.now() });
    return false;
  }
  function askMine(a) {
    if (!a || !a.viewer || !a.mid) return false;
    if (!gm()) return a.viewer === me();
    const isSeat = !!(A().ST.state.seats || {})[a.viewer];
    return !isSeat || !(A().online && A().online(a.viewer));
  }
  const ASK_DONE = new Set();
  async function watchAsks() {
    const Q = (A().ST.state.battle || {}).dexAsk || {};
    for (const [id, a] of Object.entries(Q)) {
      if (ASK_DONE.has(id) || !askMine(a)) continue;
      ASK_DONE.add(id);
      await A().set(['battle', 'dexAsk', id], null);
      const o = Object.assign({}, a.o || {});
      if (a.viewer !== me()) o.quiet = true;
      try {
        if (a.kind === 'item') await analyzeItem(a.viewer, a.mid, o);
        else await analyze(a.viewer, a.mid, o);
      } catch (e) {
        console.warn('dexAsk', e);
      }
    }
  }
  return { open, openMgr, analyze, analyzeItem, itemSeen, scope, watchAsks };
})();
