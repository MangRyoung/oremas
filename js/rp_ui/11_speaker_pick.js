  /* ── 조각 11_speaker_pick.js — 화자 고르기 창 ── */
  /* ----- 10-25 망령: 화자 고르기 창 — RP 입력줄 · 채팅 입력칸 공용. 긴 select 목록 대신 찾기 · 배틀 중 · 최근 · 폴더별 묶음을 그림과 함께 -----
    고른 화자는 이 브라우저의 최근 목록(om_spk_recent, 8명)에 남는다. 폴더 접힘은 om_spkp_fold */
  const SPKR_LS = 'om_spk_recent';
  const recentSpk = () => {
    try {
      const v = JSON.parse(localStorage.getItem(SPKR_LS) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  };
  function pushRecent(k) {
    if (!k || k === 'gm' || k === 'me') return;
    try {
      const L = recentSpk().filter(x => x !== k);
      L.unshift(k);
      localStorage.setItem(SPKR_LS, JSON.stringify(L.slice(0, 8)));
    } catch (e) {}
  }
  let SPKF = {};
  try {
    SPKF = JSON.parse(localStorage.getItem('om_spkp_fold') || '{}') || {};
  } catch (e) {}
  function curSpk(speakers) {
    const k = SPK.key;
    if (k && (!speakers || speakers.some(x => x.key === k))) return k;
    return gm() ? 'gm' : 'me';
  }
  function spkInfo(key) {
    const ST = A().ST;
    if (key === 'gm') {
      const g = charOf(myGmKey());
      return {
        key,
        name: 'GM',
        sub: A().ST.gmNick && g.nick ? A().ST.gmNick + ' 전용 · 나레이션' : '나레이션',
        av: g.img || standSrc(g),
        kind: 'gm'
      };
    }
    if (key === 'me') {
      const c = charOf(ST.seat);
      return { key, name: c ? c.name : ST.name || '나', sub: '내 트레이너', av: c ? c.img || standSrc(c) : '', kind: 'pc' };
    }
    const c = charOf(key);
    if (!c) return { key, name: key.replace(/^(npc|as|pm):/, ''), sub: '', av: '', kind: '' };
    let sub = c.kind === 'pm' ? '포켓몬' : c.kind === 'pc' ? trainerLabel(c.id) : c.foe ? '적' : '인물';
    if (c.kind === 'pm') {
      const t = ((ST.state.roster || {}).trainers || {})[c.tid];
      if (t) sub = '포켓몬 · ' + t.name;
    }
    return { key, name: c.name, sub, av: c.img || standSrc(c), kind: c.kind };
  }
  const spkAv = (i, cls) =>
    `<i class="${cls || 'spkp-av'}${i.av ? '' : ' noimg'}" style="${i.av ? `background-image:url('${cssu(i.av)}')` : ''}">${i.av ? '' : esc(i.key === 'gm' ? 'GM' : [...(i.name || '')].slice(0, 2).join(''))}</i>`;
  function spkBtnFill(btn, key) {
    const i = spkInfo(key);
    const h = `${spkAv(i, 'spkp-av sm')}<span class="spkpbn">${esc(i.name)}</span><span class="spkpcar">▾</span>`;
    if (btn._h !== h) {
      btn.innerHTML = h;
      btn._h = h;
    }
    btn.dataset.k = key;
  }
  /* 배틀 중인 트레이너 · 포켓몬 (필드에 나온 포켓몬 먼저) — 화자 키로 */
  function battleSpkKeys(have) {
    const b = A().ST.state.battle || {};
    /* 12-01 16:55 망령 「포켓몬 쪽 처럼 화자 기능이 있어야 GM이 RP하기 편할 것」 → 16:59 「시노비가미일 땐 전장에 나와있는 애들이어야지」:
       시노비 방의 필드 = 탈락하지 않은 닌자(같은 이름의 인물 화자). 포켓몬 · 벤치 칸은 없다 */
    /* 12-09 아컴호러 방의 필드 = 탁자에 앉은 조사자(자리 id 가 곧 화자 키).
       12-10 엑셀시어 2인 시험: 전에 편 탁자의 조사자도 화자로 남아 있어(battle.trainers 에 일곱) 대사창 자리가 밀렸다 — 지금 탁자(battle.mkh)의 앉은 차례만 */
    const seated = (b.mkh && b.mkh.order) || null;
    const investigators = (seated || Object.keys(b.trainers || {})).filter(id => b.trainers && b.trainers[id] && b.trainers[id].mkh);
    if (b.mkh || investigators.length) {
      const foes = mkhFoeKeys();
      return { keys: investigators.concat(foes), field: new Set(investigators), front: investigators, bench: [], foes };
    }
    const ninjas = Object.values(b.trainers || {}).filter(x => x && x.sg);
    if (ninjas.length) {
      const front = ninjas.filter(t => !t.sg.out).map(t => 'npc:' + t.name);
      return { keys: front, field: new Set(front), front, bench: [] };
    }
    /* 01-03 카미가카리 방의 필드 = 쓰러지지 않은 사람 모두 */
    const gods = Object.values(b.trainers || {}).filter(x => x && x.kg);
    if (gods.length) {
      const front = gods.filter(t => !t.kg.down).map(t => 'npc:' + t.name);
      return { keys: front, field: new Set(front), front, bench: [] };
    }
    const out = [];
    const bench = [];
    const field = new Set();
    for (const side of ['left', 'right'])
      for (const tid of ((b.sides || {})[side] || {}).trainers || []) {
        const t = (b.trainers || {})[tid];
        if (!t) continue;
        const tk = have.has('as:' + t.name) ? 'as:' + t.name : have.has('npc:' + t.name) ? 'npc:' + t.name : '';
        if (tk) out.push(tk);
        for (const m of Object.values(b.mons || {}).filter(x => x.tid === tid)) {
          const k = 'pm:' + (m.rid || m.id);
          if (!have.has(k)) continue;
          if (m.entry && m.hp && m.hp.cur > 0) {
            out.push(k);
            field.add(k);
          } else bench.push(k);
        }
      }
    /* 11-27 망령 「트레이너랑 필드에 있는 애들이 우선적으로」: front = 트레이너 + 필드 위 포켓몬 · bench = 나머지 (keys 는 둘을 이은 것) */
    const front = [...new Set(out)];
    const rest = [...new Set(bench)].filter(k => !front.includes(k));
    return { keys: [...front, ...rest], field, front, bench: rest };
  }
  /* 12-13 망령 「GM 으로 진행할 때 화자 변경 좀 편했으면」: 아컴호러 판 위의 적(같은 이름은 하나) — 화자 키는 인물처럼 npc:이름 */
  function mkhFoeKeys() {
    const ui = window.OM_MKH_UI;
    return ui && ui.foes ? ui.foes().map(foe => 'npc:' + foe.name) : [];
  }
  /* 01-02 망령 「배틀 중 즐겨찾기처럼 던전 탐사중엔 거기에 해당하는 동행 포켓몬과 던전이 우선도 높게」: 탐사 중이면 지금 방의 야생 · 일행과 동행 포켓몬이 앞, 나머지 방의 야생은 접히는 칸.
     야생 폴더는 화자 칸에서 숨겨 두므로(04_speakers folderTrainer) 탐사 중에는 여기가 야생을 고르는 자리다 */
  const PARTY_FEW = 3; /* 2체 · 3체 편성이면 데려온 포켓몬 전부, 여섯이면 고른 동행만 */
  function dungeonMons(tid) {
    const t = ((A().ST.state.roster || {}).trainers || {})[tid];
    const all = t ? A().twoPids(t) : [];
    return [...new Set([...window.OM_DG_UI.companyOf(tid), ...(all.length <= PARTY_FEW ? all : [])])];
  }
  /* 01-03 망령 「던전 이 화자에서 현재 동행 포켓몬도 표시해줘~」: 탐사 중인 일행이 지금 데리고 다니는 포켓몬인가 (던전 파티 칸의 「동행」과 같은 판정) */
  function isCompany(key) {
    const DU = window.OM_DG_UI;
    const d = key.startsWith('pm:') && DU && DU.cur && DU.cur();
    if (!d) return false;
    const id = key.slice(3);
    const m = ((A().ST.state.roster || {}).mons || {})[id];
    return !!m && DU.party(d).includes(m.tid) && DU.companyOf(m.tid).includes(id);
  }
  function dungeonSpkSecs(have) {
    const DU = window.OM_DG_UI;
    const d = DU && DU.cur && DU.cur();
    if (!d) return [];
    const T = (A().ST.state.roster || {}).trainers || {};
    const keysOf = (tid, mids) => (T[tid] ? ['as:' + T[tid].name, ...mids.map(id => 'pm:' + id)].filter(k => have.has(k)) : []);
    const wild = tid => keysOf(tid, (T[tid] || {}).pids || []);
    const rooms = d.r || {};
    const at = rooms[d.at] || {};
    /* 01-03 망령 「던전 탐사 중엔 보스도 스탠딩에 항상 고정 해놓자」: 심층부 방의 보스(와일드 보스)는 어느 방에 있든 화자 줄에. 같이 나오는 졸개는 그 방에 갔을 때 */
    const mons = (A().ST.state.roster || {}).mons || {};
    const bossRooms = Object.values(rooms).filter(r => r.t === 'boss' && r.e && r.e !== at.e);
    const bosses = bossRooms.flatMap(r => wild(r.e)).filter(k => (mons[k.slice(3)] || {}).boss);
    const others = [...new Set(Object.values(rooms).map(r => r.e))].filter(tid => tid && tid !== at.e);
    return [
      { id: 'dgh', sep: '이 방', name: `⚠ 이 방의 야생 · ${at.n || '던전'}`, keys: wild(at.e) },
      { id: 'dgp', sep: '일행', name: '⛰ 탐사 일행 · 동행', keys: DU.party(d).flatMap(tid => keysOf(tid, dungeonMons(tid))) },
      { id: 'dgb', sep: '보스', name: '♛ 이 던전의 보스', keys: bosses },
      { id: 'dgo', sep: '', name: '⛰ 다른 방의 야생', keys: others.flatMap(wild), fold: true }
    ].filter(s => s.keys.length);
  }
  /* 플레이어: 던전 탐사 중이면 자기 동행 포켓몬을 앞으로 (나 → 동행 → 나머지) */
  function companyFirst(list, keyOf) {
    const DU = window.OM_DG_UI;
    const seat = A().ST.seat;
    const mine = DU && DU.cur && DU.cur() && seat ? dungeonMons(seat).map(id => 'pm:' + id) : [];
    const rank = x => (keyOf(x) === 'me' ? 0 : mine.includes(keyOf(x)) ? 1 : 2);
    return mine.length ? list.slice().sort((a, b) => rank(a) - rank(b)) : list;
  }
  function pickSections() {
    const ST = A().ST;
    if (!gm()) {
      const keys = [
        'me',
        ...Object.values((ST.state.roster || {}).mons || {})
          .filter(m => m.tid === ST.seat)
          .map(m => 'pm:' + m.id)
      ];
      const bs = battleSpkKeys(new Set(keys));
      return { secs: [{ id: 'mine', name: '내 캐릭터', keys: companyFirst(keys, k => k) }], field: bs.field };
    }
    const all = allSpeakers();
    const have = new Set(all.map(x => x.key));
    const C = spkConf();
    const secs = [{ id: 'gm', name: '', keys: ['gm'] }];
    const bs = battleSpkKeys(have);
    if (bs.front.length || bs.bench.length) secs.push({ id: 'bat', name: '⚔ 배틀 중', keys: bs.front.concat(bs.bench) });
    if ((bs.foes || []).length) secs.push({ id: 'foe', name: '👹 판 위의 적', keys: bs.foes });
    const dgs = dungeonSpkSecs(have);
    secs.push(...dgs.filter(s => !s.fold));
    const rc = recentSpk().filter(k => have.has(k));
    if (rc.length) secs.push({ id: 'rec', name: '🕘 최근', keys: rc });
    secs.push(...dgs.filter(s => s.fold));
    const inF = new Set();
    const fids = [];
    for (const k of C.order || []) if (String(k).startsWith('f:') && C.folders[k.slice(2)]) fids.push(k.slice(2));
    for (const id of Object.keys(C.folders)) if (!fids.includes(id)) fids.push(id);
    for (const id of fids) {
      const f = C.folders[id];
      const keys = (f.keys || []).filter(k => have.has(k) && !C.hidden[k]);
      keys.forEach(k => inF.add(k));
      if (keys.length && !f.hid) secs.push({ id: 'f:' + id, name: '📁 ' + f.name, keys, fold: true });
    }
    const loose = all.map(x => x.key).filter(k => k !== 'gm' && !inF.has(k) && !C.hidden[k]);
    if (loose.length) secs.push({ id: 'loose', name: fids.length ? '📂 폴더 밖' : '인물', keys: loose, fold: true });
    return { secs, field: bs.field };
  }
  function closeSpkPick() {
    const p = document.querySelector('.spkp');
    if (p) {
      p.remove();
      document.removeEventListener('pointerdown', spkPickOut, true);
    }
  }
  function spkPickOut(e) {
    const p = document.querySelector('.spkp');
    if (!p) return;
    if (p.contains(e.target) || (p._anchor && p._anchor.contains(e.target))) return;
    closeSpkPick();
  }
  function openSpkPick(anchor, opt) {
    if (document.querySelector('.spkp') && document.querySelector('.spkp')._anchor === anchor) return closeSpkPick();
    closeSpkPick();
    const { secs, field } = pickSections();
    const cur = opt.cur;
    const many = secs.reduce((n, s) => n + s.keys.length, 0) > 8;
    const spkTag = k => (field.has(k) ? ' <em class="spkp-fd">필드</em>' : isCompany(k) ? ' <em class="spkp-fd">동행</em>' : '');
    const it = k => {
      const i = spkInfo(k);
      return `<button type="button" class="spkp-it ${k === cur ? 'on' : ''}" data-k="${esc(k)}" data-q="${esc((i.name + ' ' + i.sub).toLowerCase())}">${spkAv(i)}<span class="spkp-tx"><b>${esc(i.name)}</b><small>${esc(i.sub)}${spkTag(k)}</small></span></button>`;
    };
    const pop = document.createElement('div');
    pop.className = 'spkp';
    pop._anchor = anchor;
    pop.innerHTML = `${many ? '<div class="spkp-h"><input type="search" class="spkp-q" placeholder="이름 · 트레이너로 찾기" autocomplete="off"></div>' : ''}<div class="spkp-b">${secs.map(s => `<div class="spkp-sec ${s.fold && SPKF[s.id] ? 'shut' : ''}" data-s="${esc(s.id)}">${s.name ? `<button type="button" class="spkp-sh" ${s.fold ? 'data-fold' : ''}>${s.fold ? '<span class="spkp-ar">▾</span> ' : ''}${esc(s.name)} <small>${s.keys.length}</small></button>` : ''}<div class="spkp-g">${s.keys.map(it).join('')}</div></div>`).join('')}</div>`;
    document.body.appendChild(pop);
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const W = Math.min(380, innerWidth - 16);
      pop.style.width = W + 'px';
      const below = innerHeight - r.bottom - 10,
        above = r.top - 10;
      const up = below < 320 && above > below;
      const mh = Math.max(180, Math.min(520, up ? above : below));
      pop.style.maxHeight = mh + 'px';
      pop.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.left)) + 'px';
      if (up) {
        pop.style.top = '';
        pop.style.bottom = innerHeight - r.top + 6 + 'px';
      } else {
        pop.style.bottom = '';
        pop.style.top = r.bottom + 6 + 'px';
      }
    };
    place();
    const pick = k => {
      closeSpkPick();
      opt.onPick && opt.onPick(k);
    };
    pop.querySelectorAll('.spkp-it').forEach(b => (b.onclick = () => pick(b.dataset.k)));
    pop.querySelectorAll('[data-fold]').forEach(
      b =>
        (b.onclick = () => {
          const sec = b.closest('.spkp-sec');
          const id = sec.dataset.s;
          if (SPKF[id]) delete SPKF[id];
          else SPKF[id] = 1;
          try {
            localStorage.setItem('om_spkp_fold', JSON.stringify(SPKF));
          } catch (e) {}
          sec.classList.toggle('shut', !!SPKF[id]);
        })
    );
    const q = pop.querySelector('.spkp-q');
    const filt = () => {
      const v = (q ? q.value : '').trim().toLowerCase();
      pop.classList.toggle('qing', !!v);
      pop.querySelectorAll('.spkp-sec').forEach(sec => {
        let any = 0;
        sec.querySelectorAll('.spkp-it').forEach(b => {
          const ok = !v || b.dataset.q.includes(v);
          b.style.display = ok ? '' : 'none';
          if (ok) any++;
        });
        sec.style.display = any ? '' : 'none';
      });
    };
    if (q) {
      q.oninput = filt;
      if (matchMedia('(pointer:fine)').matches) setTimeout(() => q.focus(), 20);
    } /* 휴대폰은 자판이 올라와 창을 가리니 바로 포커스하지 않는다 */
    pop.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeSpkPick();
        anchor.focus();
      }
      if (e.key === 'Enter' && e.target === q && !e.isComposing) {
        e.preventDefault();
        const f = [...pop.querySelectorAll('.spkp-it')].find(b => b.style.display !== 'none' && b.offsetParent);
        if (f) pick(f.dataset.k);
      }
    });
    {
      const on = pop.querySelector('.spkp-it.on');
      if (on && !on.closest('.shut')) on.scrollIntoView({ block: 'nearest' });
    }
    setTimeout(() => document.addEventListener('pointerdown', spkPickOut, true), 0);
  }
  /* ----- 10-25 망령: 배틀 화자 줄 (GM) — 「시합 개시 · 턴 진행」 줄 아래. GM · 배틀 중 트레이너/포켓몬(필드 먼저) · 인물(NPC)로 채팅 화자를 바꾼다.
    접기 · 대사창(배틀 말풍선) 켜기/끄기 · 스탠딩 크기는 이 브라우저에만 (om_bspk_open), 대사창 켜기 · 스탠딩 크기는 방마다 따로(om_bsay_on_<방> · om_bsay_scale_<방>) */
  const LSg = (k, d) => {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : v;
    } catch (e) {
      return d;
    }
  };
  const LSs = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (e) {}
  };
  /* 화자 줄 펴기 · 접기 — 이 브라우저에 기억. 12-13 망령 「(휴대폰) 세 줄이 안되게 해 + 접어둬」: 휴대폰의 아컴호러 방은 따로 기억하고 처음에는 접어 둔다 */
  function bspkOpenKey() {
    return R().sys === 'mkh' && matchMedia('(max-width:760px)').matches ? 'om_bspk_open_mkhm' : 'om_bspk_open';
  }
  function bspkOpen() {
    return LSg(bspkOpenKey(), bspkOpenKey() === 'om_bspk_open' ? '1' : '0') !== '0';
  }
  /* 12-09 망령 「다른 쪽에서 꺼뒀더니 꺼져있구나 이건 분리 시켜놔」: 대사창 켜기는 이 브라우저의 방마다 따로 기억한다(안 정한 방은 켜짐).
     전에는 열쇠 하나(om_bsay_on)라 한 방에서 끄면 아컴호러 방에서도 스탠딩이 안 떴다 */
  function bsayOnKey() {
    return 'om_bsay_on_' + (A().ST.room || '');
  }
  function bsayOn() {
    return LSg(bsayOnKey(), '1') !== '0';
  }
  /* 스탠딩 크기(%)도 방마다 따로 — 이 방에서 안 정했으면 전에 쓰던 브라우저 공통 값(om_bsay_scale) */
  function bsayScale() {
    const saved = LSg('om_bsay_scale_' + (A().ST.room || ''), '') || LSg('om_bsay_scale', '150');
    return Math.max(60, Math.min(200, +saved || 150));
  }
  /* 📌 고정: GM 이 배틀 화자 줄에 늘 둘 화자 (방에 저장 rp.bspkPin) — 아직 한 번도 안 정했으면 숨기지 않은 인물(NPC) 전부 */
  function bspkPins() {
    const v = R().bspkPin;
    if (Array.isArray(v)) return v.slice();
    const C = spkConf();
    return allSpeakers()
      .filter(x => x.kind === 'npc' && !C.hidden[x.key])
      .map(x => x.key);
  }
  async function bspkPinSave(L) {
    await A().set(['rp', 'bspkPin'], [...new Set(L)]);
  }
  /* 12-21 망령 「오른쪽에 NPC들 마구마구 튀어나와 있네. 정리 좀 시켜줘」: 고정 화자가 PIN_FOLD_OVER 명을 넘으면 접어 둔다(「📌 고정 N ▸」 단추로 펴기 — 이 브라우저의 방마다 기억).
     접혀 있어도 지금 말하는 고정 화자 한 사람은 보인다 */
  const PIN_FOLD_OVER = 4;
  function pinOpenKey() {
    return 'om_bspk_pinopen_' + (A().ST.room || '');
  }
  function pinOpen(count) {
    return LSg(pinOpenKey(), count > PIN_FOLD_OVER ? '0' : '1') !== '0';
  }
  function pinGroupHtml(pins, cur, chip, sep) {
    if (!pins.length) return '';
    if (pins.length <= PIN_FOLD_OVER) return sep('📌 고정') + pins.map(k => chip(k, true)).join('');
    const open = pinOpen(pins.length);
    const shown = open ? pins : pins.filter(k => k === cur);
    const fold = `<button type="button" class="bspk-sep bspk-pinfold" data-bspk="pinfold" data-n="${pins.length}" title="고정한 인물 ${pins.length}명 ${open ? '접기' : '펴기'}">📌 고정 ${pins.length} ${open ? '◂' : '▸'}</button>`;
    return fold + shown.map(k => chip(k, true)).join('');
  }
  function bsayToggleHtml() {
    return `<button type="button" class="btn sm ${bsayOn() ? 'pri' : 'ghost'} bsaytog" data-bspk="on" title="배틀 말풍선(대사창) 켜기 · 끄기 — 이 브라우저의 이 방에서만">💬<span class="lbl"> 대사창</span> ${bsayOn() ? 'ON' : 'OFF'}</button>`;
  }
  function bspkHtml() {
    const ST = A().ST;
    const all = allSpeakers();
    const have = new Set(all.map(x => x.key));
    const bs = battleSpkKeys(have);
    const pins = bspkPins().filter(k => have.has(k) && !bs.keys.includes(k)); /* 배틀에 나온 사람은 앞 칸에 이미 있다 */
    const cur = ST.chatAs || 'gm';
    const chip = (k, pin) => {
      const i = spkInfo(k);
      return `<button type="button" class="spk ${k === cur ? 'on' : ''}${pin ? ' pin' : ''}" data-bspk-k="${esc(k)}" title="${esc(i.name)}${i.sub ? ' — ' + esc(i.sub) : ''}${pin ? ' · × 로 이 줄에서 빼기' : ''}">${pin ? `<u class="bspk-x" data-bspk-x="${esc(k)}" title="이 줄에서 빼기">×</u>` : ''}<i style="${i.av ? `background-image:url('${cssu(i.av)}')` : ''}">${i.av ? '' : esc(k === 'gm' ? 'GM' : [...i.name].slice(0, 2).join(''))}</i><span>${esc(k === 'gm' ? 'GM (나레이션)' : i.name)}</span>${bs.field.has(k) ? '<em class="bspk-fd">필드</em>' : ''}</button>`;
    };
    const sep = t => `<span class="bspk-sep">${t}</span>`;
    return `<div class="bspk ${bspkOpen() ? '' : 'shut'}"><div class="bspk-h"><button type="button" class="btn sm ghost" data-bspk="fold" title="화자 줄 접기 · 펴기 (스탠딩 크기 · 미리보기도 여기)">🎭 화자 · 스탠딩 ${bspkOpen() ? '▴' : '▾'}</button>${bspkOpen() ? `<span class="bspk-opt"><label title="배틀 말풍선의 스탠딩 크기 — 이 브라우저에만">스탠딩 크기 <input type="range" min="60" max="200" step="10" value="${bsayScale()}" data-bspk="sc"><b data-bspk-v>${bsayScale()}%</b></label><button type="button" class="btn xs ghost" data-bspk="test" title="지금 화자로 말풍선 미리보기 (나만 보인다)">미리보기</button></span>` : `<span class="small dim bspk-now">지금 화자: <b>${esc(spkInfo(cur).name)}</b></span>`}</div>
   ${bspkOpen() ? `<div class="spkbar bspk-row">${chip('gm')}<button type="button" class="spk add" data-bspk="pin" title="배틀에 안 나온 인물을 이 줄에 늘 두기 (방 전체 · GM)"><i>＋</i><span>인물 추가</span></button><button type="button" class="spk add" data-bspk="more" title="모든 화자에서 찾아 이번만 말하기"><i>⋯</i><span>더 찾기</span></button>${bs.front.length ? sep(bs.foes ? '조사자' : '⚔ 필드') + bs.front.map(k => chip(k)).join('') : ''}${(bs.foes || []).length ? sep('👹 적') + bs.foes.map(k => chip(k)).join('') : ''}${pinGroupHtml(pins, cur, chip, sep)}${bs.bench.length ? sep('벤치') + bs.bench.map(k => chip(k)).join('') : ''}</div>` : ''}</div>`;
  }
  function bspkSet(k, el) {
    const ST = A().ST;
    ST.chatAs = k;
    pushRecent(k);
    const ca = document.getElementById('chatAs');
    if (ca && ca._fill) ca._fill();
    if (el) el.querySelectorAll('[data-bspk-k]').forEach(b => b.classList.toggle('on', b.dataset.bspkK === k));
    if (matchMedia('(max-width:760px)').matches) {
      if (A().bchOpen) A().bchOpen(true);
    }
    const ci = document.getElementById('chatIn');
    if (ci) setTimeout(() => ci.focus({ preventScroll: true }), 60);
  }
  /* 12-13 망령 「GM 으로 진행할 때 화자 변경 좀 편했으면」: 화면 밖(아컴호러 탁자의 적 창 「이 적으로 말하기」 — 망캄호러 room/host.js speakAs)에서 화자를 바꾼다.
     화자 줄 · 채팅 화자 단추도 따라 바뀐다 */
  function speakAs(key) {
    bspkSet(key, document.querySelector('.bspk'));
    A().renderScene();
    A().toast(`화자: ${spkInfo(key).name}`);
  }
  /* 배틀 말풍선(대사창) 켜고 끄기 — 이 브라우저에만. 아컴호러 탁자의 메뉴도 이것을 부른다(망캄호러 room/table.js) */
  function bsayToggle() {
    const on = !bsayOn();
    LSs(bsayOnKey(), on ? '1' : '0');
    if (!on && BSAY.el) BSAY.el.innerHTML = '';
    A().toast(on ? '배틀 말풍선을 켰다 (이 방)' : '배틀 말풍선을 껐다 (이 브라우저의 이 방)');
    return on;
  }
  function bspkBind(el) {
    const box = el.querySelector('.bspk');
    el.querySelectorAll('[data-bspk="on"]').forEach(
      b =>
        (b.onclick = () => {
          bsayToggle();
          A().renderScene();
        })
    );
    if (!box) return;
    if (gm())
      box.querySelectorAll('[data-bspk-k]').forEach(b => {
        const k = b.dataset.bspkK;
        if (!k || k === 'gm') return;
        const pin = b.classList.contains('pin');
        const ex = pin
          ? [
              {
                label: '📌 이 줄에서 빼기',
                fn: async () => {
                  await bspkPinSave(bspkPins().filter(x => x !== k));
                  A().toast('배틀 화자 줄에서 뺐다');
                }
              }
            ]
          : [];
        b.addEventListener('contextmenu', e => spkMenu(e, k, ex));
        let lt = 0;
        b.addEventListener(
          'touchstart',
          e => {
            const t = e.touches[0];
            lt = setTimeout(() => spkMenu({ preventDefault() {}, stopPropagation() {}, clientX: t.clientX, clientY: t.clientY }, k, ex), 550);
          },
          { passive: true }
        );
        b.addEventListener('touchend', () => clearTimeout(lt));
        b.addEventListener('touchmove', () => clearTimeout(lt));
      });
    box.querySelectorAll('[data-bspk-k]').forEach(
      b =>
        (b.onclick = async e => {
          const x = e.target.closest('[data-bspk-x]');
          if (x) {
            e.stopPropagation();
            const L = bspkPins().filter(k => k !== x.dataset.bspkX);
            await bspkPinSave(L);
            return;
          }
          bspkSet(b.dataset.bspkK, box);
        })
    );
    box.querySelectorAll('[data-bspk]').forEach(b => {
      const k = b.dataset.bspk;
      if (k === 'fold')
        b.onclick = () => {
          LSs(bspkOpenKey(), bspkOpen() ? '0' : '1');
          A().renderScene();
        };
      if (k === 'pinfold')
        b.onclick = () => {
          LSs(pinOpenKey(), pinOpen(+b.dataset.n) ? '0' : '1');
          A().renderScene();
        };
      if (k === 'more')
        b.onclick = () =>
          openSpkPick(b, {
            cur: A().ST.chatAs || 'gm',
            onPick: x => {
              bspkSet(x, box);
              A().renderScene();
            }
          });
      if (k === 'pin')
        b.onclick = () =>
          openSpkPick(b, {
            cur: '',
            onPick: async x => {
              if (x === 'gm') return;
              const L = bspkPins();
              if (L.includes(x)) return A().toast('이미 줄에 있다');
              L.push(x);
              await bspkPinSave(L);
              bspkSet(x, box);
              A().toast(`${spkInfo(x).name} 를 화자 줄에 고정했다`);
            }
          });
      if (k === 'sc')
        b.oninput = () => {
          LSs('om_bsay_scale_' + (A().ST.room || ''), String(+b.value));
          const v = box.querySelector('[data-bspk-v]');
          if (v) v.textContent = bsayScale() + '%';
          if (BSAY.el) BSAY.el.style.setProperty('--bs', bsayScale() / 100);
        };
      if (k === 'test')
        b.onclick = () => {
          const ST = A().ST;
          let key = ST.chatAs || 'gm';
          if (key === 'gm') {
            const bk = battleSpkKeys(new Set(allSpeakers().map(x => x.key))).keys;
            key = bk[0] || 'gm';
          }
          const c = key !== 'gm' ? charOf(key) : null;
          battleSay(
            {
              id: 0,
              kind: 'chat',
              who: c ? c.name : 'GM',
              data: Object.assign(
                { t: '"스탠딩 크기 미리보기예요. 슬라이더로 맞춰 보세요."' },
                key === 'gm' ? { from: 'gm' } : { k: key, as: c ? c.name : '' }
              )
            },
            true
          );
        };
    });
  }
