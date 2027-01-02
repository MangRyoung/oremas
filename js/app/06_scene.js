  /* ── 조각 06_scene.js — 씬 · 탭 ── */
  /* ---------- 씬 ---------- */
  /* 12-01 망령 「웹툴 방을 시노비가미로도」: 방 설정 「시노비가미 방」(rp.sys = 'sg')이면 배틀 탭 자리에 플롯 배틀(js/sg_room.js)이 뜬다 */
  const sgRoom = () => ((ST.state || {}).rp || {}).sys === 'sg';
  /* 12-01 망령 「사이클이나 장면 주인은 RP 쪽에서 보거나 조정할 수 있어야지」: 룰 시스템 방이면 RP 화면 맨 위에 장면 띠(그 모듈의 rpBar)를 얹는다.
     표 = rp.sys → RP 화면에 만드는 칸들. 룰이 바뀌면 남의 칸은 걷는다 (01-03 카미가카리의 씬 띠도 같은 자리) */
  const SYS_RP = { sg: '.sgb-rpbar,.sgb-rpcards', kg: '.kgr-rpbar,.kgr-rpcards' };
  function sysRpBar(el) {
    const { sys } = ST.state.rp || {};
    Object.keys(SYS_RP)
      .filter(key => key !== sys)
      .forEach(key => el.querySelectorAll(SYS_RP[key]).forEach(x => x.remove()));
    if (sys !== 'sg') el.querySelectorAll('.sgb-on').forEach(x => x.classList.remove('sgb-on'));
    if (!SYS_RP[sys]) return;
    const [module, global] = SYS_BATTLE[sys];
    const first = !window[global];
    ensure(module).then(
      () => {
        if (first) renderLog();
        if (VIEW === 'rp' && (ST.state.rp || {}).sys === sys) window[global].rpBar(el);
      },
      () => {}
    );
  }

  /* 12-09 망령 「시노비가미처럼 웹툴에 아캄호러 방 설정」: 배틀 탭 자리를 다른 화면이 차지하는 룰 시스템 표 — rp.sys → [늦게 부르는 모듈, 그 모듈의 전역, 탭 이름, 넓게 쓰는가].
     표에 없는 값(망켓몬)은 원래 배틀 화면.
     12-09 망령 「채팅창을 좀 위로 올리고 보드를 좌우 넓게 쓰는 게 나을 수도」: 「넓게」인 화면은 넓은 창에서 채팅 창을 오른쪽 위에 짧게 띄우고 판이 폭을 다 쓴다(body.v-wide · css/app.css 끝) */
  const SYS_BATTLE = {
    sg: ['sg', 'OM_SG_UI', '플롯', false],
    mkh: ['mkh', 'OM_MKH_UI', '탁자', true],
    kg: ['kg', 'OM_KG_UI', '전투지대', false]
  };
  const sysBattle = () => SYS_BATTLE[((ST.state || {}).rp || {}).sys] || null;
  /* 12-13 (웹툴 피드백) 「시트 탭도 푸키먼의 기능이 그대로 · 전당은 전투 결과 정리용으로」: 룰 시스템마다 바꿔 그리는 탭 — 탭 → [그리는 함수, 탭 이름].
     모듈은 SYS_BATTLE 의 것(시노비 = OM_SG_UI renderSheets · renderHall) */
  /* 12-13 망령 「응. 캘린더는 싸이클 별 선언이랑 결과 기록으로 쓰지?」: 시노비 방의 캘린더 = 사이클 기록(renderCycles) · 던전 탭은 숨긴다(SYS_TABS_OFF) */
  /* 12-14 망령 「시노비는 포켓몬 측에서 남은 기능들의 호환성 문제가 있던데. 아컴호러는 괜찮은지 살펴봐」: 아컴호러 방의 시트 탭 = 조사자(망캄호러 room/web.js),
     던전 · 캘린더 · 전당은 포켓몬 것이라 숨긴다(캠페인 기록지 · 진행 기록은 탁자 메뉴). 위 띠의 포켓몬 단추(스킬 체크 · 도감 · DB · 레디메이드)도 숨긴다(MON_BTNS — body[data-sys]) */
  const SYS_TABS = {
    sg: { sheet: ['renderSheets', '시트'], calendar: ['renderCycles', '사이클 기록'], hall: ['renderHall', '전투 기록'] },
    mkh: { sheet: ['renderSheets', '조사자'] },
    kg: { sheet: ['renderSheets', '시트'] }
  };
  const SYS_TABS_OFF = { sg: ['dungeon'], mkh: ['dungeon', 'calendar', 'hall'], kg: ['dungeon', 'calendar', 'hall'] };
  /* 12-14 망령 「시노비가미도 … 전체적으로 검토하고 개선」: 시노비 방도 위 띠의 포켓몬 단추를 숨긴다 — 판정은 닌자 카드, DB 는 시트 탭의 「시노비 DB」(세션 노트) */
  const MON_BTNS = ['skillBtn', 'dexBtn', 'dbBtn', 'rmBtn'];
  const sysBtnOff = id => !!sysBattle() && MON_BTNS.includes(id);
  const sysTab = k => (SYS_TABS[((ST.state || {}).rp || {}).sys] || {})[k] || null;
  const sysTabOff = k => (SYS_TABS_OFF[((ST.state || {}).rp || {}).sys] || []).includes(k);
  const viewName = (k, n) => (k === 'battle' && sysBattle() ? sysBattle()[2] : sysTab(k) ? sysTab(k)[1] : n);
  function scene() {
    return ST.state.scene || 'rp';
  }
  let VIEW = '';
  let lastScene = '';
  const VIEWS = [
    ['rp', 'RP'],
    ['battle', '배틀'],
    ['dungeon', '던전'],
    ['sheet', '시트'],
    ['graph', '관계도'],
    ['calendar', '캘린더'],
    ['hall', '전당'],
    ['report', '제보'],
    ['guide', '튜토리얼']
  ];
  /* 12-01 15:53 망령 「제보랑 튜토리얼은 일단 지워버려」: 위 띠 탭에서 뺀다 — 화면은 그대로 있어, 다시 넣으려면 이 목록에서 빼면 된다 */
  const VIEWS_OFF = ['report', 'guide'];
  /* ---------- 접속 중인 사람 ---------- */
  /* 12-22 망령 「목표는 무료로 운용하기 · 기능적 하자가 심각해지면 안 돼」(Supabase 실시간 메시지): 25초마다 서로 보내던 인사(창 수의 제곱만큼 메시지)를
    실시간의 접속 표시(presence)로 바꿨다 — 들어올 때 · 나갈 때 · 이름이나 자리가 바뀔 때만 신호가 간다. 12-02 의 「가려 둔 창은 느린 인사」는 필요 없어져 걷음.
    끊긴 사람은 PRES_GRACE_MS 동안 접속으로 본다(소켓이 잠깐 다시 붙는 사이 「접속 아님」으로 보고 배틀이 묻는 자리를 건너뛰지 않게) */
  const PRES = { who: {}, t: null, last: 0, tracked: '', seen: '', twin: false };
  const PRES_GRACE_MS = 30000;
  const HELLO_GAP_MS = 20000;
  const HELLO_TTL_MS = 70000;
  const presAlive = (v, now) => !!v.live || now - v.at < (v.old ? HELLO_TTL_MS : PRES_GRACE_MS);
  function myId() {
    return ST.role === 'gm'
      ? 'gm:' + (ST.vid || (ST.vid = Math.random().toString(36).slice(2, 8)))
      : ST.role === 'seat'
        ? 's:' + ST.seat
        : 'v:' + (ST.vid || (ST.vid = Math.random().toString(36).slice(2, 8)));
  }
  /* 창마다 다른 표 — 같은 자리를 창 둘로 열면 id 가 같아서, 어느 창이 앞인지 이것으로 가른다 */
  const winTag = () => ST.win || (ST.win = Math.random().toString(36).slice(2, 8));
  function presMine() {
    return {
      id: myId(),
      win: winTag(),
      name: ST.role === 'gm' ? ST.gmNick || '' : ST.name || '관전',
      role: ST.role || 'view',
      seat: ST.seat || '',
      ...(ST.role === 'gm' ? { acct: acctKey() } : {})
    };
  }
  function presEntry(p, extra) {
    return Object.assign(
      {
        name: String(p.name || '').slice(0, 30),
        role: ['gm', 'seat', 'view'].includes(p.role) ? p.role : 'view',
        seat: String(p.seat || '').slice(0, 40),
        acct: String(p.acct || '').slice(0, 60),
        at: Date.now()
      },
      extra
    );
  }
  /* 내 접속 표시를 올린다 — 이름 · 자리 · 권한이 바뀌었을 때만 다시(같은 값이면 보내지 않는다). again = 다시 붙은 뒤라 같은 값이어도 */
  function presTrack(again) {
    const mine = presMine();
    const sig = JSON.stringify(mine);
    if (!again && sig === PRES.tracked) return;
    PRES.tracked = sig;
    DBS().presTrack(mine);
  }
  /* 접속 표시 목록이 바뀔 때마다 — 지금 있는 사람은 live, 방금 빠진 사람은 그때부터 PRES_GRACE_MS 만 더 본다.
    같은 창(key)이 이름표만 바꾼 것(관전 → 자리)이면 옛 이름표는 바로 지운다 */
  function onPresence(list) {
    const now = Date.now();
    const here = new Set();
    const keys = new Set(list.map(p => p && p.key));
    PRES.seen = list.map(p => (p && p.id) || '').join('|');
    PRES.twin = list.some(p => p && p.id === myId() && p.win && p.win < winTag());
    for (const p of list) {
      if (!p || !p.id || p.id === myId()) continue;
      const id = String(p.id).slice(0, 40);
      here.add(id);
      PRES.who[id] = presEntry(p, { live: true, key: p.key });
    }
    let left = false;
    for (const [id, v] of Object.entries(PRES.who)) {
      if (!v.live || here.has(id)) continue;
      if (keys.has(v.key)) delete PRES.who[id];
      else PRES.who[id] = Object.assign({}, v, { live: false, at: now });
      left = true;
    }
    drawPresence();
    if (left) setTimeout(drawPresence, PRES_GRACE_MS + 500);
  }
  /* 옛 판 창(12-22 전에 열어 둔 채 새로 고치지 않은 창)은 아직 인사를 보내고 인사로만 남을 본다 — 그 인사가 올 때만 답인사를 해서 서로 보이게 한다(옛 창이 사라지면 저절로 안 보낸다) */
  function onHello(p) {
    if (!p || !p.id || p.id === myId()) return;
    const id = String(p.id).slice(0, 40);
    if (!(PRES.who[id] || {}).live) PRES.who[id] = presEntry(p, { old: true });
    drawPresence();
    const now = Date.now();
    if (now - PRES.last < HELLO_GAP_MS) return;
    PRES.last = now;
    try {
      DBS().broadcast(Object.assign({ t: 'hello', at: now }, presMine()));
    } catch (e) {}
  }
  function presList() {
    const now = Date.now();
    return [
      {
        id: myId(),
        name: ST.role === 'gm' ? ST.gmNick || '' : ST.name || '관전',
        role: ST.role || 'view',
        seat: ST.seat || '',
        acct: acctKey(),
        me: true
      },
      ...Object.entries(PRES.who)
        .filter(([k, v]) => presAlive(v, now))
        .map(([k, v]) => Object.assign({ id: k }, v))
    ];
  }
  /* 12-12 망령 「이거 두번씩 뜨는데」: GM 창이 여럿이면(같은 계정 두 창 · GM 둘) 저절로 도는 GM 처리를 한 창만 — 접속 중인 GM 중 id 가 가장 작은 창 */
  function gmLead() {
    const gms = presList().filter(p => p.role === 'gm');
    if (!gms.length) return true;
    const first = gms.slice().sort((x, y) => (String(x.id) < String(y.id) ? -1 : String(x.id) > String(y.id) ? 1 : 0))[0];
    return !!first.me;
  }
  /* 10-24 망령: 위 띠 접속자는 잘려 보이니, 누르면 전체 목록 창 (내 이름 바꾸기는 그 안에서) */
  function openWho() {
    const list = presList();
    const trs = (ST.state.roster || {}).trainers || {};
    const rk = { gm: 0, seat: 1, view: 2 };
    list.sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || (rk[a.role] ?? 3) - (rk[b.role] ?? 3));
    const m = openModal(
      `<div class="mhead"><h2>접속 중 <span class="small dim" style="font-weight:400">${list.length}명</span></h2><span class="sp"></span><button class="btn sm" data-nick>내 이름 바꾸기</button><button class="btn ghost" data-x>닫기</button></div><div class="wholist">${list.map(x => `<div class="whorow ${x.role} ${x.me ? 'me' : ''}"><span class="whorole">${x.role === 'gm' ? 'GM' : x.role === 'seat' ? 'PL' : '관전'}</span><b>${esc(x.role === 'gm' ? x.name || 'GM' : x.name || '관전')}</b>${x.role === 'seat' && trs[x.seat] ? `<span class="dim small">${esc(trs[x.seat].name)}</span>` : ''}${x.me ? '<span class="whome">나</span>' : ''}</div>`).join('')}</div>`
    );
    const b = m.querySelector('[data-nick]');
    if (b)
      b.onclick = () => {
        closeModal();
        openNick();
      };
  }
  function drawPresence() {
    const el = $('#presence');
    if (!el) return;
    const list = presList();
    const trs = (ST.state.roster || {}).trainers || {};
    const nm = x =>
      x.role === 'gm'
        ? `GM${x.name ? ' <small>' + esc(x.name) + '</small>' : ''}`
        : x.role === 'seat'
          ? `${esc(x.name)}${trs[x.seat] ? ' <small>' + esc(trs[x.seat].name) + '</small>' : ''}`
          : esc(x.name || '관전');
    el.innerHTML = `<span class="pcount" title="${esc(list.map(x => (x.role === 'gm' ? 'GM' + (x.name ? ' ' + x.name : '') : x.name)).join(', '))}">● ${list.length}</span>${list.map(x => `<span class="pwho ${x.role} ${x.me ? 'me' : ''}">${nm(x)}</span>`).join('')}`;
  }
  function startPresence() {
    presTrack(true);
    clearInterval(PRES.t);
    /* 내 이름표가 목록에 안 보이면(보낸 것이 안 닿았으면) 다시 올린다 */
    PRES.t = setInterval(() => {
      presTrack(!PRES.seen.split('|').includes(myId()));
      drawPresence();
    }, 25000);
  }
  /* GM 이 보고 있으면 로스터 트레이너마다 관계도 노드가 있게 맞춘다 (좌석이 제 파티를 가져왔을 때 — 좌석은 graph 를 못 쓰니까) */
  /* 트레이너마다 한 번만 (graph.auto[tid]) — GM 이 지운 노드는 다시 만들지 않는다 */
  /* 10-24 망령: 시트(로스터 트레이너)가 지워지면 따라 생긴 것도 지운다 — 관계도 자동 노드(t_<id> · graph.auto[id]=1)와 그 선, 화자 칸의 트레이너 폴더(폴더 tid).
   폴더 안에 손으로 넣은 다른 칩은 폴더 밖으로 꺼낸다. 좌석이 제 시트를 지우면 GM 화면이 알아채고 대신 지운다 (좌석은 관계도 · 화자 칸을 못 쓰니까) */
  async function cleanupTrainer(tid) {
    if (ST.role !== 'gm' || !tid) return 0;
    let n = 0;
    const g = ST.state.graph || {};
    const nodes = g.nodes || {};
    const nid = 't_' + tid;
    if (nodes[nid]) {
      for (const [eid, e] of Object.entries(g.edges || {})) if (e && (e.a === nid || e.b === nid)) await set(['graph', 'edges', eid], null);
      await set(['graph', 'nodes', nid], null);
      n++;
    }
    if ((g.auto || {})[tid] != null) await set(['graph', 'auto', tid], null);
    if (((ST.state.rp || {}).spkAuto || {})[tid] != null) await set(['rp', 'spkAuto', tid], null);
    const sp = (ST.state.rp || {}).spk;
    if (sp && sp.folders) {
      const C = {
        order: Array.isArray(sp.order) ? sp.order.slice() : [],
        folders: Object.assign({}, sp.folders),
        hidden: Object.assign({}, sp.hidden || {})
      };
      const live = new Set([
        ...Object.values((ST.state.roster || {}).trainers || {}).map(t => 'as:' + t.name),
        ...Object.keys((ST.state.roster || {}).mons || {}).map(id => 'pm:' + id)
      ]);
      let ch = false;
      for (const [fid, f] of Object.entries(C.folders)) {
        if (!f || f.tid !== tid) continue;
        const keep = (f.keys || []).filter(k => !/^(as|pm):/.test(k) || live.has(k));
        C.order = C.order.filter(x => x !== 'f:' + fid);
        C.order.push(...keep.filter(k => !C.order.includes(k)));
        delete C.folders[fid];
        ch = true;
        n++;
      }
      if (ch) {
        C.order = C.order.filter(k => !/^(as|pm):/.test(k) || live.has(k));
        for (const k of Object.keys(C.hidden)) if (/^(as|pm):/.test(k) && !live.has(k)) delete C.hidden[k];
        await set(['rp', 'spk'], C);
      }
    }
    return n;
  }
  let reconT = null;
  function reconcileNodes() {
    if (ST.role !== 'gm') return;
    clearTimeout(reconT);
    reconT = setTimeout(async () => {
      const trs = (ST.state.roster || {}).trainers || {};
      const g = ST.state.graph;
      if (!g) return;
      const nodes = g.nodes || {};
      const auto = g.auto || {};
      {
        const pub = ST.state.pub || {};
        const resting = id => !!(window.OM_REST && window.OM_REST.isResting(id));
        const gone = new Set([
          ...Object.keys(pub).filter(id => pub[id] && pub[id].gone && !trs[id]),
          ...Object.values(((ST.state.rp || {}).spk || {}).folders || {})
            .map(f => f && f.tid)
            .filter(id => id && !trs[id] && !resting(id))
        ]);
        for (const id of gone) {
          await cleanupTrainer(id);
          if ((pub[id] || {}).gone) await set(['pub', id, 'gone'], null);
        }
      } /* 지워진 시트의 노드 · 폴더 — 좌석이 지운 표시(pub.<id>.gone) 또는 주인 잃은 트레이너 폴더. 예전부터 남겨 둔 관계도 노드는 건드리지 않는다 */
      try {
        if (window.OM_SHEET_UI && window.OM_SHEET_UI.fillStands) window.OM_SHEET_UI.fillStands();
      } catch (e) {}
      try {
        if (window.OM_DG_UI && window.OM_DG_UI.wildTag) await window.OM_DG_UI.wildTag();
      } catch (e) {} /* 11-04 「가」: 야생 시트 → 던전 소속 표시 */ /* 제작기에서 나중에 넣은 스탠딩 채우기 (한 번) */
      {
        /* 10-24 망령: 새 시트(어디서 만들었든 — 제작기 가져오기 · 새 트레이너 · 플레이어의 내 파티 불러오기)는 화자 칸에 트레이너 폴더를 한 번 만든다. rp.spkAuto[tid] 로 한 번만 — 처음 켜질 때 이미 있던 트레이너는 건드리지 않는다 */
        const R = ST.state.rp || {};
        const done = R.spkAuto;
        const RP = window.OM_RP_UI;
        if (RP && RP.autoFolder) {
          if (!done) {
            const all = {};
            for (const id of Object.keys(trs)) all[id] = 1;
            await set(['rp', 'spkAuto'], all);
          } else {
            for (const id of Object.keys(trs)) {
              if (done[id]) continue;
              try {
                await RP.autoFolder(id);
              } catch (e) {
                console.warn(e);
              }
              await set(['rp', 'spkAuto', id], 1);
            }
          }
        }
      }
      const have = new Set(Object.values(nodes).map(n => n.name));
      let i = Object.keys(nodes).length;
      /* 11-04 망령 「관계도에 이건 뭐니?」: 던전 야생 시트(t.wild — 「야생 · 방이름」)는 인물이 아니다 — 관계도 노드를 만들지 않고, 예전에 저절로 생긴 것(t_<id>, 이어진 선 · 메모 없음)은 걷는다 */
      for (const t of Object.values(trs)) {
        if (!t || !t.wild) continue;
        const nid = 't_' + t.id,
          n = nodes[nid];
        if (n && !String(n.note || '').trim() && !Object.values(g.edges || {}).some(e => e && (e.a === nid || e.b === nid)))
          await set(['graph', 'nodes', nid], null);
        if (auto[t.id] == null) {
          if (!g.auto) await set(['graph', 'auto'], {});
          await set(['graph', 'auto', t.id], -1);
        }
      }
      for (const t of Object.values(trs)) {
        if (!t || !t.name || t.wild || auto[t.id]) continue;
        if (!have.has(t.name)) {
          have.add(t.name);
          const id = 't_' + t.id;
          await set(['graph', 'nodes', id], {
            id,
            name: t.name,
            kind: t.kind === 'npc' ? 'npc' : 'pc',
            img: '',
            note: '',
            x: 120 + (i % 6) * 140,
            y: 120 + Math.floor(i / 6) * 140,
            stands: [],
            standActive: 0
          });
          i++;
        }
        if (!g.auto) await set(['graph', 'auto'], {});
        await set(['graph', 'auto', t.id], 1);
      }
    }, 800);
  }
  function renderScene() {
    reconcileNodes();
    const phone = $('#quickPhone');
    if (phone) phone.hidden = VIEW === 'rp';
    try {
      if (VIEW !== 'rp' && window.OM_RP_UI && window.OM_RP_UI.psClear) window.OM_RP_UI.psClear();
    } catch (e) {} /* 11-03: 채팅창 머리의 RP BGM · 콘솔 칸은 RP 에서만 */
    try {
      drawPresence();
    } catch (e) {}
    try {
      const skb = $('#skillBtn');
      if (skb && window.OM_SKILL_UI) {
        const p = window.OM_SKILL_UI.pending();
        skb.classList.toggle('pri', p);
        skb.textContent = '스킬 체크' + (p ? ' !' : '');
        if (window.OM_SKILL_UI.sync) window.OM_SKILL_UI.sync();
      }
    } catch (e) {}
    try {
      if (window.OM_RESTUI) window.OM_RESTUI.sync();
    } catch (e) {
      console.warn('rest', e);
    }
    /* 12-13 (웹툴 피드백) 「재굴림 확인 창이 다른 탭으로 이동해야 표시되거나 사라지네요」: 시노비 방의 다시 굴림 카드 · 되돌림 청은 어느 탭에서나 */
    try {
      if (sgRoom() && window.OM_SG_UI && window.OM_SG_UI.watchAsks) window.OM_SG_UI.watchAsks();
    } catch (e) {}
    /* 12-20 남의 화면에서 돈 효과 해석(battle.dexAsk)을 도감 주인 화면(없으면 GM)이 받아 적는다 */
    if (window.OM_DEX_UI && window.OM_DEX_UI.watchAsks) window.OM_DEX_UI.watchAsks().catch(e => console.warn('dexAsk', e));
    if (window.OM_DB_UI) {
      window.OM_DB_UI.applyOverride(ST.state.dbx);
      if (ST.role === 'gm' && window.OM_DB_UI.startAuto) window.OM_DB_UI.startAuto();
    } /* 10-24: 제작기 DB 자동 반영 (GM 화면) */
    /* GM 이 무대(RP/배틀)를 바꾸면 모두 그쪽으로 따라간다. 그 밖의 탭(시트·관계도·캘린더·제보)은 각자 본다 */
    if (scene() !== lastScene) {
      lastScene = scene();
      VIEW = scene();
    }
    if (!VIEW) VIEW = scene();
    if (sysTabOff(VIEW)) VIEW = 'rp';
    if (!window.OM_DG_UI && ST.room && (ST.role === 'gm' || ((ST.state.dg || {}).field || {}).mode === 'dungeon') && !LAZYP._dg) {
      LAZYP._dg = 1;
      ensure('dungeon')
        .then(() => renderScene())
        .catch(() => {
          LAZYP._dg = 0;
        });
    } /* 11-03: 던전은 GM 이거나 탐색 중일 때만 */
    const tabs = $('#sceneTabs');
    if (tabs) {
      const DGU = window.OM_DG_UI,
        dgOn = !!(DGU && DGU.on()); /* 10-26 던전 탭 (dungeon_ui.js): GM 전용 — 플레이어는 RP 무대의 작은 지도(크게 펼치기)로 본다 */
      tabs.innerHTML =
        VIEWS.filter(([k]) => !VIEWS_OFF.includes(k) && !sysTabOff(k) && (k !== 'dungeon' || (DGU && ST.role === 'gm')))
          .map(
            ([k, n]) =>
              `<button data-s="${k}" class="${VIEW === k ? 'on' : ''} ${scene() === k || (k === 'dungeon' && dgOn) ? 'stage' : ''} ${k === 'dungeon' && dgOn && VIEW !== 'dungeon' ? 'dgnew' : ''}" title="${scene() === k ? '지금 무대' : k === 'dungeon' && dgOn ? '던전 탐색 중' : ''}">${viewName(k, n)}</button>`
          )
          .join('') + (ST.role === 'gm' ? `<button class="btn xs ghost" id="stageBtn" title="모두를 이 탭으로 부른다">무대로</button>` : '');
      tabs.querySelectorAll('button[data-s]').forEach(
        b =>
          (b.onclick = () => {
            VIEW = b.dataset.s;
            renderScene();
          })
      );
      const sb = $('#stageBtn');
      if (sb)
        sb.onclick = () => {
          if (VIEW === 'rp' || VIEW === 'battle') set(['scene'], VIEW);
          else toast('무대는 RP 나 배틀만 될 수 있어');
        };
    }
    const el = $('#scene');
    if (!el) return;
    document.body.classList.toggle('v-wide', VIEW === 'battle' && !!sysBattle() && sysBattle()[3]);
    document.body.dataset.sys = ((ST.state || {}).rp || {}).sys || '';
    document.body.classList.toggle('v-guide', VIEW === 'guide'); /* 10-25: 튜토리얼 탭이면 오른쪽에 감우 (guide_ui.js) */
    if (VIEW !== 'report' && VIEW !== 'guide') ST.lastView = VIEW;
    try {
      if (window.OM_MECARD) window.OM_MECARD.draw(VIEW);
    } catch (e) {} /* 내 트레이너 미니 카드 (10-24) — 탭 그리기가 실패해도 숨김/보임은 먼저 맞춘다 */
    /* 10-24 망령: 탭 그리기가 실패하면 탭만 바뀌고 화면은 그대로 남았다 (휴대폰 시트) — 실패를 화면에 보이고 나머지는 계속 돈다 */
    /* 11-03: 나중에 불러오는 탭 — 아직 없으면 「불러오는 중」을 보이고 오면 다시 그린다 */
    const lazyView = k => {
      if (window[LAZYG[k]]) return false;
      el.innerHTML = '<div class="lobby muted">불러오는 중…</div>';
      const v = VIEW;
      ensure(k)
        .then(() => {
          if (VIEW === v) renderScene();
        })
        .catch(() => {
          if (VIEW === v) {
            VIEW = ST.lastView && ST.lastView !== v ? ST.lastView : 'rp';
            renderScene();
          }
        });
      return true;
    };
    try {
      if (sysTab(VIEW) && sysBattle()) {
        if (!lazyView(sysBattle()[0])) window[sysBattle()[1]][sysTab(VIEW)[0]](el);
      } else if (VIEW === 'battle') {
        const other = sysBattle();
        if (!other) renderBattle(el);
        else if (!lazyView(other[0])) window[other[1]].render(el);
      } else if (VIEW === 'sheet') window.OM_SHEET_UI.render(el);
      else if (VIEW === 'graph') {
        if (!lazyView('graph')) window.OM_GRAPH_UI.render(el);
      } else if (VIEW === 'calendar') window.OM_CAL_UI.render(el);
      else if (VIEW === 'dungeon') {
        if (!lazyView('dungeon')) window.OM_DG_UI.render(el);
      } else if (VIEW === 'hall') {
        if (!lazyView('hall')) window.OM_HALL_UI.render(el);
      } else if (VIEW === 'report') window.OM_REPORT_UI.render(el);
      else if (VIEW === 'guide') {
        if (!lazyView('guide')) window.OM_GUIDE_UI.render(el);
      } else {
        window.OM_RP_UI.render(el);
        sysRpBar(el);
      }
    } catch (err) {
      console.error(err);
      const n = (VIEWS.find(x => x[0] === VIEW) || [0, VIEW])[1];
      el.innerHTML = `<div class="empty vfail"><b>「${esc(n)}」 화면을 그리지 못했다.</b><div class="small dim" style="margin:6px 0 10px;word-break:break-all">${esc((err && err.message) || err)}</div><button class="btn sm" id="vfailRe">다시 그리기</button> <button class="btn sm ghost" id="vfailRp">RP 로</button><div class="small dim" style="margin-top:8px">이 글을 캡처해서 보내 주면 고칠 수 있다.</div></div>`;
      const r1 = $('#vfailRe');
      if (r1) r1.onclick = () => renderScene();
      const r2 = $('#vfailRp');
      if (r2)
        r2.onclick = () => {
          VIEW = 'rp';
          renderScene();
        };
    }
    if (window.OM_RP_UI) window.OM_RP_UI.onState();
    try {
      if (window.OM_DG_UI) window.OM_DG_UI.onState();
    } catch (e) {
      console.warn('dungeon', e);
    }
    if (window.OM_SK3R && ST.role === 'gm') window.OM_SK3R.absorb();
    if (window.OM_DECK_UI) {
      if (ST.role === 'gm') window.OM_DECK_UI.absorb();
      else if (window.OM_DECK_UI.onAck) window.OM_DECK_UI.onAck();
    }
    if (window.OM_PHONE_UI && window.OM_PHONE_UI.refresh) window.OM_PHONE_UI.refresh();
    if (window.OM_STAGE_UI) window.OM_STAGE_UI.onState();
    try {
      bchTick();
    } catch (e) {}
    try {
      const R = window.OM_RP_UI;
      if (R && R.bsayClear) {
        R.bsayClear();
        R.bsayPlace();
      }
      const ca = $('#chatAs');
      if (ca && ca._fill) ca._fill();
    } catch (e) {}
  }

