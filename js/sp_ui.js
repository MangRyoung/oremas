/* ---------- SP (서포터) 효과 (맵툴의 SP 기능을 옮김, 2026-10-25 망령) ----------
   배틀 밖에서 돕는 조력자의 한 수. 트레이너마다 여러 개를 적어 두고, 배틀에서 「SP」 → 「발동」.
   트레이너.sps = [{name, prob(%; 비우면 100), theme(한 줄), eff(효과, 한 줄에 하나), img(컷 그림), line(컷인 대사), color}]
   로스터(시트) 쪽에 산다 — 빌려 온 파티는 srcTid. 배틀에만 있는 트레이너는 battle.trainers 쪽에.
   발동: 확률이 100 미만이면 d100 을 굴려 그 값 이하면 성공 → 고유 포텐셜처럼 컷인(모두의 화면) + 로그에 효과. 실패면 로그만.
   주인(그 트레이너의 좌석 · 함께 지시하는 좌석)과 GM 만 고치고 발동한다. */
'use strict';
window.OM_SP_UI = (() => {
  const A = () => window.OM_APP,
    DBS = () => window.OM_STORE,
    BU = () => window.OM_BATTLE_UI;
  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const $ = (s, r) => (r || document).querySelector(s);
  const ST = () => A().ST;
  const gm = () => ST().role === 'gm';
  const effLines = t =>
    String(t || '')
      .replace(/<br\s*\/?>/g, '\n')
      .split('\n')
      .map(x => x.trim())
      .filter(Boolean);
  const fix = a =>
    (Array.isArray(a) ? a : [])
      .filter(x => x && typeof x === 'object' && String(x.name || '').trim())
      .map(x => ({
        name: String(x.name).trim(),
        prob: x.prob === '' || x.prob == null ? 100 : Math.max(0, Math.min(100, Math.round(+x.prob) || 0)),
        theme: String(x.theme || ''),
        eff: String(x.eff || ''),
        img: String(x.img || ''),
        line: String(x.line || ''),
        color: String(x.color || ''),
        auto:
          x.auto && typeof x.auto === 'object' && String(x.auto.dsl || '').trim()
            ? { dsl: String(x.auto.dsl), ops: Array.isArray(x.auto.ops) ? x.auto.ops : [] }
            : null,
        tg: x.tg === 'party' ? 'party' : '',
        tn: Math.max(0, Math.min(6, Math.round(+x.tn) || 0)),
        from: String(x.from || ''),
        fromImg: String(x.fromImg || '')
      }));
  const hasAuto = e => !!(e && e.auto && e.auto.ops && e.auto.ops.length);
  const COLORS = ['#e4002b', '#ff8a00', '#ffd12e', '#3ddc84', '#4aa3ff', '#9b5cff', '#ff4fa3', '#222'];
  /* 배틀의 트레이너 → SP 주인 (로스터 쪽 우선)
    12-13 망령 「함께 지시하기로 합류한 진형이면 SP 등록을 못 한다」: 합류한 트레이너(t.mates)도 저마다 SP 주인 —
    SP 는 각자의 시트(roster)에 살고, 포켓몬은 그 사람이 데려온 것(mon.otid)만 대상 · 기준으로 고른다. key = 창 안에서 주인을 가리키는 값 */
  function owners() {
    const b = ST().state.battle || {};
    const r = ST().state.roster || { trainers: {} };
    const out = [];
    for (const tid of Object.keys(b.trainers || {})) {
      const t = b.trainers[tid];
      if (!t) continue;
      const rid = t.srcTid || tid;
      const rt = (r.trainers || {})[rid];
      const mates = (t.mates || []).filter(x => x && x.id);
      out.push({
        tid,
        key: tid,
        split: mates.length > 0,
        name: (mates.length && t.name0) || t.name || tid,
        side: t.side || '',
        img: trainerImg(rt || t),
        sps: fix(rt ? rt.sps : t.sps),
        path: rt ? ['roster', 'trainers', rid, 'sps'] : ['battle', 'trainers', tid, 'sps'],
        spx: fix((t.spx || {}).own || []),
        spxPath: ['battle', 'trainers', tid, 'spx', 'own']
      });
      for (const x of mates) out.push(mateOwner(t, tid, x, (r.trainers || {})[x.id]));
    }
    return out;
  }
  function mateOwner(t, tid, x, rt) {
    return {
      tid,
      key: tid + ':' + x.id,
      mate: x.id,
      mateSeat: x.seat || '',
      name: x.name || (rt && rt.name) || x.id,
      side: t.side || '',
      img: trainerImg(rt) || x.image || '',
      sps: fix(rt ? rt.sps : x.sps),
      path: rt ? ['roster', 'trainers', x.id, 'sps'] : ['battle', 'trainers', tid, 'mates', String((t.mates || []).indexOf(x)), 'sps'],
      spx: fix((t.spx || {})[x.id] || []),
      spxPath: ['battle', 'trainers', tid, 'spx', x.id]
    };
  }
  /* 이 주인의 포켓몬인가 — 합류 진형이면 데려온 사람(mon.otid)으로 가른다 */
  function ownMon(m, o) {
    if (!m || m.tid !== o.tid) return false;
    if (o.mate) return m.otid === o.mate;
    return !o.split || !m.otid || m.otid === o.tid;
  }
  function trainerImg(t) {
    if (!t) return '';
    const st = t.stands || [];
    const a = st[+t.standActive || 0] || st[0];
    return (a && a.src) || t.image || '';
  }
  function mine(o) {
    if (gm()) return true;
    const seat = ST().seat;
    if (!seat) return false;
    if (o.tid === seat || (o.mateSeat && o.mateSeat === seat)) return true;
    try {
      const c = BU().ctx();
      return !!(c && c.role === 'seat' && ((((ST().state.roster || {}).trainers || {})[o.tid] || {}).co || []).includes(seat));
    } catch (e) {
      return false;
    }
  }
  /* 배틀 위 단추를 보일지: 내 트레이너가 이 진영(또는 이 트레이너)에 있으면 */
  function canOpen(side, tid) {
    return owners().some(o => mine(o) && (!side || o.side === side) && (!tid || o.tid === tid));
  }

  function open(side, tid) {
    side = typeof side === 'string' ? side : '';
    tid = typeof tid === 'string' ? tid : '';
    const re = () => open(side, tid);
    const L = owners()
      .filter(mine)
      .filter(o => (!side || o.side === side) && (!tid || o.tid === tid));
    const card = (
      o,
      e,
      k,
      x
    ) => `<div class="spc${x ? ' spx' : ''}" style="--spc:${esc(e.color || '#ffd12e')}">${e.img ? `<i class="spimg" style="background-image:url('${cssu(e.img)}')"></i>` : '<i class="spimg none">SP</i>'}
    <div class="spb"><div class="sph"><b>『${esc(e.name)}』</b>${x ? `<span class="spfrom">지원 · ${esc(e.from || '?')}</span>` : ''}${hasAuto(e) ? `<span class="spau" title="${esc(e.auto.dsl)}">⚙ 자동${e.tg === 'party' ? ' · 소지 ' + (e.tn ? e.tn + '체' : '전원') : ''}</span>` : ''}<span class="spp ${e.prob >= 100 ? 'all' : ''}">${e.prob >= 100 ? '확정' : e.prob + '%'}</span></div>${e.theme ? `<div class="spt">${esc(e.theme)}</div>` : ''}
     <ul class="spe">${
       effLines(e.eff)
         .map(l => `<li>${esc(l)}</li>`)
         .join('') || '<li class="dim">효과 글 없음</li>'
     }</ul>
     ${spBtns(o, e, k, x)}</div></div>`;
    const md = A()
      .openModal(`<div class="mhead"><h2>SP · 서포터</h2><span class="small dim" style="margin-left:8px">밖에서 돕는 조력자의 한 수 — 확률 · 효과를 적어 두고 배틀에서 발동</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   ${L.length ? L.map(o => `<div class="spown"><div class="spoh"><b>${esc(o.name)}</b><small>${o.sps.length}개</small><span class="sp"></span><button class="btn sm" data-sxa="${esc(o.key)}" title="다른 트레이너의 SP 를 이 배틀에서만 빌려 온다">＋ 지원</button><button class="btn sm" data-spn="${esc(o.key)}">＋ 새 SP</button></div>${o.sps.map((e, k) => card(o, e, k)).join('')}${o.spx.map((e, k) => card(o, e, k, 1)).join('')}${o.sps.length || o.spx.length ? '' : '<div class="dim small" style="padding:8px 2px">아직 SP 가 없다 — 「＋ 새 SP」 · 「＋ 지원」</div>'}</div>`).join('') : '<div class="dim">이 진영에 내 트레이너가 없다.</div>'}`);
    md.classList.add('wide', 'spmodal');
    const own = k => L.find(o => o.key === k);
    md.querySelectorAll('[data-spn]').forEach(b => (b.onclick = () => edit(own(b.dataset.spn), -1, re)));
    md.querySelectorAll('[data-sxa]').forEach(b => (b.onclick = () => pickSupport(own(b.dataset.sxa), re)));
    md.querySelectorAll('[data-sxd]').forEach(b => (b.onclick = () => dropSupport(own(b.dataset.tid), +b.dataset.sxd, re)));
    md.querySelectorAll('[data-sxf]').forEach(
      b =>
        (b.onclick = async () => {
          const o = own(b.dataset.tid);
          const e = o && o.spx[+b.dataset.sxf];
          if (!e) return;
          b.disabled = true;
          await fire(Object.assign({}, o, { name: e.from || o.name, img: e.fromImg || o.img }), e, !!b.dataset.force);
          A().closeModal();
        })
    );
    md.querySelectorAll('[data-spe]').forEach(b => (b.onclick = () => edit(own(b.dataset.tid), +b.dataset.spe, re)));
    md.querySelectorAll('[data-spd]').forEach(
      b =>
        (b.onclick = async () => {
          const o = own(b.dataset.tid);
          const k = +b.dataset.spd;
          const e = o.sps[k];
          if (!e || !confirm(`『${e.name}』 SP 를 지울까?`)) return;
          const L2 = o.sps.slice();
          L2.splice(k, 1);
          await A().set(o.path, L2);
          re();
        })
    );
    md.querySelectorAll('[data-spf]').forEach(
      b =>
        (b.onclick = async () => {
          const o = own(b.dataset.tid);
          const e = o && o.sps[+b.dataset.spf];
          if (!e) return;
          b.disabled = true;
          await fire(o, e, !!b.dataset.force);
          A().closeModal();
        })
    );
  }

  function edit(o, k, back) {
    if (!o) return;
    const e =
      k >= 0 ? Object.assign({}, o.sps[k]) : { name: '', prob: 100, theme: '', eff: '', img: '', line: '', color: '#ffd12e', tg: 'party', tn: 0 };
    const md = A()
      .openModal(`<div class="mhead"><h2>${k >= 0 ? 'SP 고치기' : '새 SP'} — ${esc(o.name)}</h2><span class="sp"></span><button class="btn ghost" id="sp_back">← 목록</button></div>
   <div class="spform">
    <label class="ppf"><span>이름</span><input type="text" id="sp_n" value="${esc(e.name)}" placeholder="예) 옛 동료의 지원 사격" autocomplete="off"></label>
    <label class="ppf"><span>확률</span><span class="row" style="gap:8px"><input type="number" id="sp_p" min="0" max="100" value="${e.prob}" style="width:90px"> % <small class="dim">100 이면 굴리지 않고 바로 발동</small></span></label>
    <label class="ppf"><span>테마</span><input type="text" id="sp_t" value="${esc(e.theme)}" placeholder="한 줄 — 누가 · 어떻게 돕는지 (예: 하늘에서 내려오는 은빛 화살)"></label>
    <label class="ppf ppt"><span>효과</span><textarea id="sp_e" rows="4" placeholder="한 줄에 하나 — 예) 상대 전체 방어 −1 랭크">${esc(e.eff)}</textarea></label>
    <label class="ppf"><span>컷인 대사</span><input type="text" id="sp_l" value="${esc(e.line)}" placeholder="(골라도 되고 비워도 된다) 컷인 아래 흰 띠"></label>
    <div class="ppf"><span>컷 그림</span><div style="flex:1;min-width:0;display:flex;gap:10px;align-items:stretch"><div class="sppv" id="sp_pv" style="${e.img ? `background-image:url('${cssu(e.img)}')` : ''}">${e.img ? '' : '없으면 트레이너 그림'}</div><div style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0"><div class="updz" id="sp_dz" tabindex="0"><b>그림 끌어 놓기</b><span>클릭 · Ctrl+V</span><input type="file" accept="image/*" hidden></div><input type="text" id="sp_i" value="${esc(e.img)}" placeholder="또는 그림 주소"></div></div></div>
    <div class="ppf ppt"><span>자동화 구문</span><div style="flex:1;min-width:0"><textarea id="sp_a" rows="3" style="width:100%;font-family:var(--mono);font-size:12.5px" placeholder="(비우면 효과 글만 로그에) — 예) 랭크 공격+1 임시 아군전체 · 상태확률 화상 30% 상대1체">${esc(e.auto ? e.auto.dsl : '')}</textarea><div class="small" id="sp_ap" style="white-space:pre-wrap;margin-top:4px"></div><div class="row small" style="gap:8px;margin-top:6px;flex-wrap:wrap"><label>구문 대상 <select id="sp_g"><option value="party" ${e.tg === 'party' ? 'selected' : ''}>소지 포켓몬 — 기본 전원, 발동할 때 고른다</option><option value="" ${e.tg !== 'party' ? 'selected' : ''}>기준 포켓몬 한 마리 (필드 위)</option></select></label><label>몇 체까지 <input type="number" id="sp_tn" min="0" max="6" value="${+e.tn || ''}" placeholder="전원" style="width:64px"></label><span class="dim">소지 = 벤치 포함 · 준비 단계에서도 · 「자신」 줄은 고른 포켓몬마다, 나머지 줄(상대 · 아군전체 …)은 한 번</span></div><details class="spgen"><summary class="small">⚙ 생성기 — 골라서 구문 만들기</summary><div id="sp_ag"></div></details><details><summary class="small dim">구문 도움말 — 발동 성공 때 고른 내 포켓몬을 기준으로 대상(자신 · 상대1체 · 아군전체 …)을 잡는다</summary><pre class="small" style="white-space:pre-wrap">${esc((window.OM_FX_UI || {}).HELP || '')}</pre></details></div></div>
    <div class="ppf"><span>색</span><span class="spcols">${COLORS.map(c => `<button type="button" class="spcol ${c === e.color ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</span></div>
    <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn" id="sp_pre">컷인 미리 보기</button><button class="btn pri" id="sp_ok">저장</button></div></div>`);
    md.classList.add('spmodal');
    const pv = u => {
      const p = $('#sp_pv', md);
      p.style.backgroundImage = u ? `url('${cssu(u)}')` : '';
      p.textContent = u ? '' : '없으면 트레이너 그림';
    };
    $('#sp_i', md).oninput = ev => pv(ev.target.value.trim());
    const up = async f => {
      if (!f || !/^image\//.test(f.type || '')) return;
      try {
        const u = await DBS().uploadImage(`rooms/${ST().room}/sp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, f);
        $('#sp_i', md).value = u;
        pv(u);
        A().toast('그림을 올렸다');
      } catch (err) {
        A().toast('올리지 못했다: ' + err.message);
      }
    };
    const dz = $('#sp_dz', md),
      fi = dz.querySelector('input');
    dz.onclick = () => fi.click();
    fi.onchange = () => up(fi.files[0]);
    dz.addEventListener('dragover', ev => {
      ev.preventDefault();
      dz.classList.add('over');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', ev => {
      ev.preventDefault();
      dz.classList.remove('over');
      up(ev.dataTransfer.files[0]);
    });
    md.addEventListener('paste', ev => {
      const it = [...((ev.clipboardData || {}).items || [])].find(x => /^image\//.test(x.type));
      if (it) {
        ev.preventDefault();
        up(it.getAsFile());
      }
    });
    const K = window.OM_FX;
    const apv = () => {
      const ta = $('#sp_a', md),
        el = $('#sp_ap', md);
      if (!K || !ta || !el) return;
      const r = K.parse(ta.value);
      el.innerHTML =
        (r.ops.length ? '미리보기: ' + esc(K.unparse(r.ops).join(' / ')) : '') +
        (r.errs.length ? ` <span style="color:var(--red)">모르는 줄: ${esc(r.errs.join(' / '))}</span>` : '');
    };
    {
      const ta = $('#sp_a', md);
      if (ta) {
        ta.addEventListener('input', apv);
        apv();
        const gh = $('#sp_ag', md);
        if (gh && window.OM_FX_UI && window.OM_FX_UI.mountGen) window.OM_FX_UI.mountGen(gh, ta, { toast: t => A().toast(t) });
      }
    }
    let col = e.color;
    md.querySelectorAll('.spcol').forEach(
      b =>
        (b.onclick = () => {
          col = b.dataset.c;
          md.querySelectorAll('.spcol').forEach(x => x.classList.toggle('on', x === b));
        })
    );
    const grab = () => ({
      name: $('#sp_n', md).value.trim(),
      prob: Math.max(0, Math.min(100, Math.round(+$('#sp_p', md).value) || 0)),
      theme: $('#sp_t', md).value.trim(),
      eff: $('#sp_e', md).value,
      img: $('#sp_i', md).value.trim(),
      line: $('#sp_l', md).value.trim(),
      color: col,
      auto: (() => {
        const dsl = $('#sp_a', md).value.trim();
        if (!dsl) return null;
        const r = K ? K.parse(dsl) : { ops: [], errs: [] };
        return { dsl, ops: r.ops };
      })(),
      tg: $('#sp_g', md).value === 'party' ? 'party' : '',
      tn: Math.max(0, Math.min(6, Math.round(+$('#sp_tn', md).value) || 0))
    });
    $('#sp_back', md).onclick = () => {
      A().closeModal();
      back && back();
    };
    $('#sp_pre', md).onclick = () => {
      const g = grab();
      if (window.OM_CUTIN) window.OM_CUTIN.fireLocal([cutOf(o, Object.assign({}, g, { name: g.name || 'SP 이름' }))]);
    };
    $('#sp_ok', md).onclick = async () => {
      const g = grab();
      if (!g.name) return A().toast('이름이 필요해');
      const L = o.sps.slice();
      if (k >= 0) L[k] = g;
      else L.push(g);
      await A().set(o.path, L);
      A().toast(`『${g.name}』 저장`);
      A().closeModal();
      back && back();
    };
  }

  /* SP 카드 아래 단추 — 내 SP 는 발동 · 강제 · 고치기 · 삭제, 빌려 온 지원(x)은 발동 · 강제 · 빼기 */
  function spBtns(o, e, k, x) {
    const f = x ? 'data-sxf' : 'data-spf';
    const tid = `data-tid="${esc(o.key)}"`;
    const go = `<button class="btn sm pri" ${f}="${k}" ${tid} title="${e.prob >= 100 ? '바로 발동 — 컷인이 모두에게 뜬다' : 'd100 을 굴려 ' + e.prob + ' 이하면 발동'}">발동</button>`;
    const force =
      e.prob < 100 || hasAuto(e)
        ? `<button class="btn sm ghost" ${f}="${k}" ${tid} data-force="1" title="굴리지 않고 성공으로 · 구문의 조건 · 확인도 건너뛴다 (주인 · GM)">강제 발동</button>`
        : '';
    const tail = x
      ? `<button class="btn xs ghost danger" data-sxd="${k}" ${tid} title="이 배틀에서 뺀다 (빌려 준 사람의 시트는 그대로)">빼기</button>`
      : `<button class="btn xs ghost" data-spe="${k}" ${tid}>✎ 고치기</button><button class="btn xs ghost danger" data-spd="${k}" ${tid}>삭제</button>`;
    return `<div class="row spa">${go}${force}<span class="sp"></span>${tail}</div>`;
  }
  /* 12-13 망령 「SP 를 미리 추가해 두는 게 아니라 밖에서 지원 느낌으로 따로 — 올가마리의 SP 를 메츠 · 이오나에게」:
    다른 트레이너(제작기 시트 · 방 시트)의 SP 를 이 배틀에서만 빌려 붙인다 → battle.trainers[tid].spx[own | 합류한 사람 id].
    빌려 준 사람의 시트는 그대로 · 배틀을 새로 차리면 사라진다 · 발동 컷인과 로그는 빌려 준 사람 이름으로 */
  async function supportSources(o) {
    const out = [];
    const seen = new Set();
    const add = (id, t) => {
      const sps = fix(t && t.sps);
      if (!sps.length || seen.has(id) || id === (o.mate || o.tid)) return;
      seen.add(id);
      out.push({ name: t.name || id, img: trainerImg(t), sps });
    };
    for (const [id, t] of Object.entries((ST().state.roster || {}).trainers || {})) add(id, t);
    try {
      for (const r of (await DBS().makerDocs('trainers')) || []) add('mk:' + r.id, (r.data && r.data.data) || r.data || {});
    } catch (e) {
      A().toast('제작기 시트를 불러오지 못했다 — 방 시트의 SP 만 보인다');
    }
    return out;
  }
  async function pickSupport(o, back) {
    if (!o) return;
    const src = await supportSources(o);
    const row = (s, i) =>
      `<div class="spown"><div class="spoh"><b>${esc(s.name)}</b><small>${s.sps.length}개</small></div>${s.sps
        .map(
          (e, k) =>
            `<div class="row" style="gap:6px;align-items:center;padding:3px 0"><button class="btn sm" data-sxp="${i}:${k}">빌려 오기</button><b>『${esc(e.name)}』</b><span class="small dim">${esc(effLines(e.eff)[0] || e.theme || '')}</span></div>`
        )
        .join('')}</div>`;
    const md = A().openModal(
      `<div class="mhead"><h2>지원 SP — ${esc(o.name)}에게</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="small dim" style="margin-bottom:8px">다른 트레이너의 SP 를 이 배틀에서만 빌려 온다 (그 사람의 시트는 그대로)</div>${src.map(row).join('') || '<div class="dim">SP 를 가진 트레이너가 없다 — 제작기나 방 시트에서 먼저 만든다</div>'}`
    );
    md.classList.add('wide', 'spmodal');
    md.querySelectorAll('[data-sxp]').forEach(
      b =>
        (b.onclick = async () => {
          const [i, k] = b.dataset.sxp.split(':').map(Number);
          const s = src[i];
          const e = s && s.sps[k];
          if (!e) return;
          await A().set(o.spxPath, o.spx.concat([Object.assign({}, e, { from: s.name, fromImg: s.img || '' })]));
          A().toast(`${s.name}의 『${e.name}』 → ${o.name} 지원`);
          A().closeModal();
          back && back();
        })
    );
  }
  async function dropSupport(o, k, back) {
    const e = o && o.spx[k];
    if (!e || !confirm(`${e.from || ''}의 『${e.name}』 지원을 이 배틀에서 뺄까?`)) return;
    const L = o.spx.slice();
    L.splice(k, 1);
    await A().set(o.spxPath, L);
    back && back();
  }

  function cutOf(o, e) {
    return {
      tok: 'sp:' + (o.key || o.tid),
      src: e.img || o.img || '',
      tag: `${o.name}의 서포터!`,
      ment: `『${e.name}』`,
      color: e.color || '#ffd12e',
      line: e.line || e.theme || '',
      gh: 'SUPPORT'
    };
  }
  /* 자동화 구문이 있으면 기준이 될 내 포켓몬(필드 위)을 고른다 — 구문의 대상(자신 · 상대1체 …)은 그 포켓몬에서 잡는다 */
  function pickAnchor(o) {
    const b = ST().state.battle || {};
    const ms = Object.values(b.mons || {})
      .filter(m => ownMon(m, o) && m.entry && m.hp && m.hp.cur > 0)
      .sort((x, y) => String(x.entry).localeCompare(String(y.entry)));
    if (!ms.length) return Promise.resolve('');
    if (ms.length === 1) return Promise.resolve(ms[0].id);
    return new Promise(res => {
      let done = false;
      const md = A().openModal(
        `<div class="mhead"><h2>SP 구문 — 기준 포켓몬</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="small dim" style="margin-bottom:8px">구문의 「자신 · 아군 · 상대」는 이 포켓몬을 기준으로 잡는다.</div><div class="mmenu">${ms.map(m => `<button class="btn" data-am="${esc(m.id)}">${esc(m.name)} <small>에리어 ${esc(String(m.entry).toUpperCase())}</small></button>`).join('')}</div>`
      );
      md.querySelectorAll('[data-am]').forEach(
        x =>
          (x.onclick = () => {
            done = true;
            A().closeModal();
            res(x.dataset.am);
          })
      );
      const xb = md.querySelector('[data-x]');
      if (xb)
        xb.addEventListener('click', () => {
          if (!done) {
            done = true;
            res(null);
          }
        });
    });
  }
  /* 11-09 망령 「SP — 준비 단계에서 소지 몇 명을 대상으로 하는 것도 있으니 기본은 전원, 발동 대상을 골라 둘 수도」: tg='party' 면 소지(벤치 포함, 쓰러지지 않은) 포켓몬을 고른다 — 기본 전원(tn 이 있으면 앞에서 tn 체), 최대 tn 체 */
  function pickParty(o, e) {
    const b = ST().state.battle || {};
    const ms = Object.values(b.mons || {})
      .filter(m => ownMon(m, o) && m.hp && m.hp.cur > 0)
      .sort(
        (x, y) => (x.entry ? 0 : 1) - (y.entry ? 0 : 1) || String(x.entry || '').localeCompare(String(y.entry || '')) || (x.slot || 0) - (y.slot || 0)
      );
    const tn = +e.tn || 0;
    if (!ms.length) return Promise.resolve([]);
    if (ms.length === 1) return Promise.resolve([ms[0].id]);
    return new Promise(res => {
      let done = false;
      const md = A().openModal(
        `<div class="mhead"><h2>SP 『${esc(e.name)}』 — 대상</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="small dim" style="margin-bottom:8px">${tn ? `최대 ${tn}체` : '기본 전원'} · 구문의 「자신」 줄은 고른 포켓몬마다, 나머지 줄은 한 번(맨 앞 포켓몬 기준)</div><div class="mmenu spparty">${ms.map((m, i) => `<label class="btn" style="justify-content:flex-start;gap:8px"><input type="checkbox" data-pm="${esc(m.id)}" ${!tn || i < tn ? 'checked' : ''}> ${esc(m.name)} <small class="dim">${m.entry ? '에리어 ' + esc(String(m.entry).toUpperCase()) : '소지'} · HP ${m.hp.cur}/${m.hp.max}</small></label>`).join('')}</div><div class="row" style="margin-top:10px"><span class="small dim" id="sp_pc"></span><span class="sp"></span><button class="btn pri" id="sp_pok">이 대상으로 발동</button></div>`
      );
      const cnt = () => {
        const n = md.querySelectorAll('[data-pm]:checked').length;
        const el = md.querySelector('#sp_pc');
        if (el) el.textContent = `${n}체${tn && n > tn ? ` — ${tn}체까지` : ''}`;
        return n;
      };
      md.addEventListener('change', cnt);
      cnt();
      md.querySelector('#sp_pok').onclick = () => {
        const L = [...md.querySelectorAll('[data-pm]:checked')].map(x => x.dataset.pm);
        if (!L.length) return A().toast('대상을 하나 이상 골라 줘');
        if (tn && L.length > tn) return A().toast(`${tn}체까지 고를 수 있다`);
        done = true;
        A().closeModal();
        res(L);
      };
      const xb = md.querySelector('[data-x]');
      if (xb)
        xb.addEventListener('click', () => {
          if (!done) {
            done = true;
            res(null);
          }
        });
    });
  }
  async function fire(o, e, force) {
    let anchor = '',
      party = null;
    if (hasAuto(e)) {
      if (e.tg === 'party') {
        party = await pickParty(o, e);
        if (party === null) return false;
        anchor = party[0] || '';
      } else {
        anchor = await pickAnchor(o);
        if (anchor === null) return false;
      }
    }
    const p = e.prob >= 100 || force ? 100 : e.prob;
    let roll = 0,
      ok = true;
    if (p < 100) {
      roll = 1 + Math.floor(Math.random() * 100);
      ok = roll <= p;
    }
    const head =
      `【SP】 ${o.name}의 서포터 『${e.name}』` +
      (p < 100 ? ` — 확률 ${p}% · d100 = ${roll} → ${ok ? '성공!' : '실패'}` : force ? (gm() ? ' — GM 강제 발동' : ' — 강제 발동') : '');
    if (!ok) {
      await A().sysLog(`${head}${e.theme ? ' · ' + e.theme : ''}`, 'battle');
      A().toast(`실패 — ${roll} > ${p}`);
      return false;
    }
    if (window.OM_CUTIN) window.OM_CUTIN.fire(cutOf(o, e));
    const body = `${e.theme ? '\n' + e.theme : ''}${
      effLines(e.eff).length
        ? '\n' +
          effLines(e.eff)
            .map(l => '· ' + l)
            .join('\n')
        : ''
    }`;
    if (party && party.length && BU() && BU().fireAuto) {
      const FX = window.OM_FX;
      const all = e.auto.ops || [];
      const selfO = all.filter(op => op && op.k !== 'choice' && (op.tgt || 'self') === 'self'),
        rest = all.filter(op => !selfO.includes(op));
      const nr = ops => !(FX && FX.lineChance && FX.lineChance(ops));
      const ms = (ST().state.battle || {}).mons || {};
      const nmOf = id => (ms[id] || {}).name || id;
      let any = false;
      for (const id of party)
        if (selfO.length) {
          const r = await BU().fireAuto(id, 'pot', e.name, {
            ...(force ? { force: true } : {}),
            auto: Object.assign({ name: e.name, src: 'sp', text: e.eff || '' }, e.auto, { ops: selfO }),
            quiet: true,
            noRoll: nr(selfO),
            head: head + ` → ${nmOf(id)}`,
            img: e.img || o.img || '',
            eff: [e.theme, e.eff].filter(Boolean).join('\n')
          });
          any = any || r !== false;
        }
      if (rest.length) {
        const r = await BU().fireAuto(anchor, 'pot', e.name, {
          ...(force ? { force: true } : {}),
          auto: Object.assign({ name: e.name, src: 'sp', text: e.eff || '' }, e.auto, { ops: rest }),
          quiet: true,
          noRoll: nr(rest),
          head: head + (selfO.length ? '' : ` → 기준 ${nmOf(anchor)}`),
          img: e.img || o.img || '',
          eff: [e.theme, e.eff].filter(Boolean).join('\n')
        });
        any = any || r !== false;
      }
      if (any) return true;
    } else if (hasAuto(e) && anchor && BU() && BU().fireAuto) {
      const m = ((ST().state.battle || {}).mons || {})[anchor];
      const okA = await BU().fireAuto(anchor, 'pot', e.name, {
        ...(force ? { force: true } : {}),
        auto: Object.assign({ name: e.name, src: 'sp', text: e.eff || '' }, e.auto),
        quiet: true,
        noRoll: !(window.OM_FX && window.OM_FX.lineChance && window.OM_FX.lineChance(e.auto.ops)),
        head: head + (m ? ` → 기준 ${m.name}` : ''),
        img: e.img || o.img || '',
        eff: [e.theme, e.eff].filter(Boolean).join('\n')
      });
      if (okA !== false) return true;
    } else if (hasAuto(e) && !anchor) A().toast('필드에 내 포켓몬이 없어 구문은 건너뛰고 효과 글만 남긴다');
    await A().sysLog(`${head}${body}`, 'battle');
    return true;
  }

  return { open, canOpen, owners, fire, pickAnchorFor: tid => pickAnchor({ tid }) };
})();
