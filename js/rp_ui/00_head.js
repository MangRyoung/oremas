/* ── 조각 00_head.js — 머리 · 상태 모양 · 작은 도우미 · 브금 목록 ── */
/* ---------- RP 씬 + GM 콘솔 (맵툴 Lib:GM · Lib:map · 스탠딩을 옮긴 것) ----------
   state.rp = {
     bg:{src,name,at}                                 배경 (data/bg.js 목록 또는 주소·올린 파일)
     caption:{name,text,at,fixed}                     GM 고정 자막 (없으면 채팅이 자막)
     bubble:{on,c,l,r}                                그림 말풍선 (꼬리 없음 · 왼쪽 · 오른쪽 그림 주소 — GM 이 방 저장소에 올린다)
     banner:{title,text,color,at}                     공지 배너
     bgm:{src,title,at}                               BGM (data/bgm.js 목록 또는 주소)
     center:{src,at}                                  중앙 이미지
     stage:{left:{key,flip},center,right}             자리 고정 (없으면 말하는 사람이 자동으로 선다)
     notices:[{id,name,title,ment,color,bgm}]         공지 프리셋 (없으면 기본 8개)
     recentBg:[k], recentBgm:[{g,s}]
     map:{locs:[{n,name,x,y}], vis:{n:1=가림}, party:{n,vis}, routes:[{rid,name,color,seq,vis}], npcs:[{id,name,img,n,size,vis}], ann, reveal}
   }
   스탠딩: roster.trainers[tid].stands=[{label,src,point}], standActive / graph.nodes[id].stands, standActive
   채팅: 좌석이 말하면 그 트레이너의 스탠딩이 무대에 서고, GM 은 「/as 이름 말」로 NPC 로 말한다. 「/s 라벨」 표정, 「/img 주소」 채팅 그림, 「/clear」 무대 비우기 */
'use strict';
window.OM_RP_UI = (() => {
  const A = () => window.OM_APP,
    DBS = () => window.OM_STORE,
    DB = () => window.OM_DB || {};
  const esc = s =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const $ = (s, r) => (r || document).querySelector(s);
  const SLOTS = ['left', 'center', 'right'];
  const RCOL = { red: '#d63f4f', blue: '#2e86de', gold: '#f0aa1e', green: '#28a064', purple: '#8e5bd6' };
  const MAP_IMG = { src: 'img/map/mujin.webp', w: 1800, h: 1104 };
  const DEFAULT_LOCS = [
    { 'n': 1, 'name': '무진 중고등학교', 'x': 591, 'y': 162 },
    { 'n': 2, 'name': '무연고 묘지', 'x': 213, 'y': 145 },
    { 'n': 3, 'name': '숲 속의 폐가', 'x': 313, 'y': 294 },
    { 'n': 4, 'name': '등불 교회', 'x': 74, 'y': 867 },
    { 'n': 5, 'name': '무진포 (어선·항구)', 'x': 349, 'y': 996 },
    { 'n': 6, 'name': '철물점 겸 고물상', 'x': 378, 'y': 886 },
    { 'n': 7, 'name': '무진 경찰서', 'x': 557, 'y': 778 },
    { 'n': 8, 'name': '마을회관 (대피소)', 'x': 679, 'y': 629 },
    { 'n': 9, 'name': '무진 요양병원', 'x': 511, 'y': 552 },
    { 'n': 10, 'name': '구(舊) 도서관', 'x': 650, 'y': 389 },
    { 'n': 11, 'name': '흑익단 사무소', 'x': 981, 'y': 316 },
    { 'n': 12, 'name': '무진 대학교', 'x': 1157, 'y': 98 },
    { 'n': 13, 'name': '연구소', 'x': 1562, 'y': 105 },
    { 'n': 14, 'name': '허수아비 헛간', 'x': 1688, 'y': 466 },
    { 'n': 15, 'name': '자경단 초소', 'x': 1398, 'y': 467 },
    { 'n': 16, 'name': '고문서 번역소', 'x': 1108, 'y': 644 },
    { 'n': 17, 'name': '눈먼 갈매기 술집', 'x': 1005, 'y': 749 },
    { 'n': 18, 'name': '수렵 총포사', 'x': 1313, 'y': 752 },
    { 'n': 19, 'name': '검은모래 해변 (낡은 매점)', 'x': 1723, 'y': 1014 }
  ];
  const DEFAULT_NOTICES = [
    { id: 'n_open', name: '씬 오픈', title: '씬 오픈', ment: '', color: '#5fd38d' },
    { id: 'n_change', name: '씬 전환', title: '씬 전환', ment: '', color: '#6cb6ff' },
    { id: 'n_soon', name: '씬 종료 예고', title: '곧 씬이 종료됩니다', ment: '', color: '#f2a65a' },
    { id: 'n_end', name: '씬 종료', title: '씬 종료', ment: '', color: '#ff6b6b', bgm: 'stop' },
    { id: 'n_bstart', name: '배틀 개시', title: '배틀 개시', ment: '', color: '#ff4f6d' },
    { id: 'n_bend', name: '배틀 종료', title: '배틀 종료', ment: '', color: '#9aa4b8' },
    { id: 'n_warn', name: '플레이 시작 경고', title: '플레이 시작', ment: '플레이가 곧 시작됩니다\n채팅을 잠시 멈춰 주세요.', color: '#f1c75b' },
    { id: 'n_attend', name: '출석 체크', title: '출석 체크', ment: '출석,,,체크핢...', color: '#7ee0d8' }
  ];
  let audio = null,
    lastBgm = '',
    unlocked = false,
    bannerT = null,
    lastBanner = 0,
    mapOpen = false,
    vol = 0.5;
  /* 브라우저는 사용자가 한 번 누르기 전엔 소리를 막는다 — 새로고침 뒤 화면 어디든 처음 누르면(키 입력 포함) 바로 소리를 켠다. 「끄기」를 누른 사람은 다시 켜지 않는다 */
  let userMuted = false;
  const autoUnlock = () => {
    if (unlocked || userMuted) return;
    try {
      if (!A() || !A().ST || !A().ST.room) return;
      unlocked = true;
      if ((R().bgm || {}).src) {
        syncBgm(true);
        setTimeout(() => {
          if (A().view === 'rp') A().renderScene();
        }, 0);
      }
    } catch (e) {}
  };
  document.addEventListener('click', autoUnlock, true);
  document.addEventListener('keydown', autoUnlock, true);
  try {
    vol = +(localStorage.getItem('om_vol') || 0.5);
  } catch (e) {}
  let rpFold = false,
    mapUnfold = false;
  /* 11-03 망령 「2번으로」: 휴대폰에서 지도가 열려 있으면 무대 버튼을 ⋯ 하나(와 지도 닫기)로 접는다. ⋯ 를 누르면 펼침, 지도를 닫으면 다시 접힘 상태로 */ try {
    rpFold = !!localStorage.getItem('om_rpfold');
  } catch (e) {} // 무대 우상단 탭(배경·BGM·기록·지도·덱·휴대폰·표정) 접기 — 내 브라우저에만
  /* 무대 위 화자 자리: 로그를 차례로 먹여서 모두 같은 결과가 나온다 */
  const STAGE = { slots: { left: null, center: null, right: null }, last: {}, active: null, seen: 0 };
  function R() {
    const r = A().ST.state.rp || {};
    const C = window.OM_CTIMER;
    return C && C.ovRp ? C.ovRp(r) : r;
  } /* 11-15: PL 개인플 씬의 배경 · BGM 덮개(pub.<좌석>.rpOv)를 덮어 본다 — ctimer_ui */
  function gm() {
    return A().ST.role === 'gm';
  }
  function bgmOk() {
    if (gm()) return true;
    const ST = A().ST;
    const rp = ST.state.rp || {};
    if (ST.role === 'seat' && window.OM_CTIMER && OM_CTIMER.plOwn && OM_CTIMER.plOwn()) return true;
    return ST.role === 'seat' && rp.plBattle !== false && rp.seatOwn !== true;
  }
  /* GM(나레이션) 칩 · 로그 아바타 그림: rp.gmImg */
  const gmImg = () => (A().ST.state.rp || {}).gmImg || '';
  /* 10-26 망령: GM 닉네임마다 따로 쓰는 프로필 rp.gmProf[닉] = {img,stands,standActive,standScale}. 키 'gm' = 공용(rp.gmImg · rp.gmSt), 'gm@닉' = 그 닉 전용. 전용이 없는 닉은 공용을 쓴다 */
  const gmProfs = () => (A().ST.state.rp || {}).gmProf || {};
  const isGmK = k => k === 'gm' || (typeof k === 'string' && k.startsWith('gm@'));
  const gmKeyOf = n => (n && gmProfs()[n] ? 'gm@' + n : 'gm');
  const myGmKey = () => (gm() ? gmKeyOf(A().ST.gmNick) : 'gm');
  const gmPath = k => (k && k.startsWith('gm@') ? ['rp', 'gmProf', k.slice(3)] : ['rp', 'gmSt']);
  const myGmImg = () => {
    const c = charOf(myGmKey());
    return (c && c.img) || '';
  };
  /* 지도 그림: 방에서 올린 그림(rp.map.img) → 「무진」 기본(preset 'mujin') → 없음. 예전 방(그림 설정 없이 지도를 쓰던 방)은 그대로 무진 기본을 쓴다 */
  function mapImg() {
    const m = R().map || {};
    if (m.img && m.img.src) return m.img;
    if (m.preset === 'mujin') return MAP_IMG;
    if (m.preset === 'none') return null;
    const legacy = !!(m.vis || m.party || m.routes || m.npcs || (m.locs && m.locs.length));
    return legacy ? MAP_IMG : null;
  }
  function mapIsMujin() {
    const m = R().map || {};
    return !(m.img && m.img.src) && m.preset !== 'none' && mapImg() === MAP_IMG;
  }
  function mapS() {
    const m = R().map || {};
    const locs = m.locs && m.locs.length ? m.locs : mapIsMujin() ? DEFAULT_LOCS : [];
    return {
      locs,
      vis: m.vis || {},
      party: m.party || { n: 0, vis: 1 },
      routes: m.routes || [],
      npcs: npcsEff(m.npcs || []).L,
      ann: m.ann == null ? 1 : m.ann,
      reveal: m.reveal == null ? 1 : m.reveal,
      img: mapImg()
    };
  }
  /* 10-30 망령 「웹툴에도 인물 추가 기능 세션 노트랑 비슷하게 넣어서 보낼 수 있어야지」: 지도 인물 상태(감정 이모지 + 한 줄) — 노트 지도의 st={e,m,at} 와 같은 모양.
    GM 은 rp.map.npcs[].st 를 쓰고, 플레이어는 자기 트레이너와 같은 이름의 인물만 pub.<좌석>.mapSt 로 쓴다. 더 최근(at) 쪽이 보인다. 노트 지도와는 지도 연동(notes_link)이 주고받는다 */
  const MEMO = [
    ['surprise', '❗', '놀람'],
    ['question', '❓', '의문'],
    ['angry', '💢', '화남'],
    ['happy', '🎵', '기쁨'],
    ['heart', '💗', '하트'],
    ['sweat', '💦', '당황'],
    ['sad', '💧', '슬픔'],
    ['shy', '☺️', '부끄'],
    ['think', '💭', '생각'],
    ['idea', '💡', '번뜩'],
    ['sigh', '😮‍💨', '한숨'],
    ['sleepy', '💤', '졸림'],
    ['sparkle', '✨', '반짝'],
    ['fear', '😱', '오싹'],
    ['nod', '👍', '끄덕'],
    ['no', '🙅', '도리도리']
  ];
  const emoOf = k => (MEMO.find(x => x[0] === k) || [])[1] || '';
  const trName = id => {
    const ST = A().ST;
    const t = ((ST.state.battle || {}).trainers || {})[id] || ((ST.state.roster || {}).trainers || {})[id];
    return (t && t.name) || '';
  };
  const seatOfNpc = n => {
    const pub = A().ST.state.pub || {};
    return n && n.name ? Object.keys(pub).find(id => pub[id] && pub[id].mapSt && trName(id) === n.name) || '' : '';
  };
  function stRaw(n) {
    let s = (n && n.st) || null;
    const sid = seatOfNpc(n);
    const p = sid ? A().ST.state.pub[sid].mapSt : null;
    if (p && (+p.at || 0) > (+(s && s.at) || 0)) s = p;
    return s;
  }
  const effSt = n => {
    const s = stRaw(n);
    return s && (s.e || s.m) ? s : null;
  };
  window.OM_MAP_ST = stRaw;
  const myNpc = n => A().ST.role === 'seat' && !!(n && n.name) && trName(A().ST.seat) === n.name;
  /* 10-31 망령 「웹툴 · 세션 노트 둘 다 지도에 PL 도 자기 권한 있는 캐릭터를 배치 · 이동 · 빼기」: 플레이어는 방 상태 중 pub.<좌석> 만 쓸 수 있어서
    자리 = pub.<좌석>.mapPos {n(장소 번호, 0 = 뺌), at}. 보일 때는 rp.map.npcs 와 합친다 — 그 좌석 트레이너와 같은 이름의 인물 자리를 더 최근(at) 쪽으로,
    지도에 없으면 그 트레이너 얼굴을 새로 세운다. GM 이 옮기면 npc.at 이 새로 붙어 GM 쪽이 이긴다.
    GM 화면이 열려 있으면 합친 결과를 rp.map.npcs 에 굳히고 pub 값은 비운다 → 지도 연동(notes_link)으로 노트 지도에도 넘어간다 */
  function npcsEff(raw) {
    const ST = A().ST;
    const pub = ST.state.pub || {};
    const L = raw.slice();
    const used = [];
    for (const sid of Object.keys(pub)) {
      const mp = pub[sid] && pub[sid].mapPos;
      if (!mp || !mp.at) continue;
      const nm = trName(sid);
      if (!nm) continue;
      used.push(sid);
      const i = L.findIndex(x => x && x.name === nm);
      if (i >= 0) {
        if (+mp.at <= (+L[i].at || 0)) continue;
        if (+mp.n > 0) L[i] = Object.assign({}, L[i], { n: +mp.n, at: +mp.at, fx: mp.fx != null ? +mp.fx : null, fy: mp.fy != null ? +mp.fy : null });
        else L.splice(i, 1);
      } else if (+mp.n > 0) {
        const t = ((ST.state.roster || {}).trainers || {})[sid] || ((ST.state.battle || {}).trainers || {})[sid] || {};
        L.push(
          Object.assign(
            { id: 'seat:' + sid, name: nm, img: t.image || '', n: +mp.n, size: 's', vis: 1, at: +mp.at },
            mp.fx != null ? { fx: +mp.fx, fy: +mp.fy } : {}
          )
        );
      }
    }
    return { L, used };
  }
  const MAPBAKE = { busy: false };
  async function mapBake() {
    if (!gm() || MAPBAKE.busy) return;
    const m = R().map || {};
    const E = npcsEff(m.npcs || []);
    if (!E.used.length) return;
    MAPBAKE.busy = true;
    try {
      await A().set(['rp', 'map'], Object.assign({}, R().map || {}, { npcs: E.L }));
      for (const sid of E.used) await A().set(['pub', sid, 'mapPos'], null);
    } catch (e) {
      console.warn('mapBake', e);
    } finally {
      MAPBAKE.busy = false;
    }
  }
  async function myMapPos(n, fx, fy) {
    const ST = A().ST;
    if (ST.role !== 'seat' || !ST.seat) return;
    await A().set(['pub', ST.seat, 'mapPos'], Object.assign({ n: +n || 0, at: Date.now() }, fx != null ? { fx, fy } : {}));
    if (fx != null) return;
    const l = mapS().locs.find(x => x.n === +n);
    A().toast(+n ? `${trName(ST.seat)} → ${n}. ${(l || {}).name || ''}` : `${trName(ST.seat)} — 지도에서 뺐다`);
  }
  const myOnMap = () => {
    const nm = A().ST.role === 'seat' ? trName(A().ST.seat) : '';
    return nm ? mapS().npcs.find(x => x.name === nm) || null : null;
  };
  /* 플레이어: 내 캐릭터를 놓을 장소 고르기 (가린 장소는 빼고) */
  function myPlacePick() {
    const M = mapS();
    const me = myOnMap();
    const nm = trName(A().ST.seat);
    const L = M.locs.filter(l => M.vis[l.n] != 1);
    if (!L.length) return A().toast('놓을 수 있는 장소가 아직 없다');
    const md = A()
      .openModal(`<div class="mhead"><h2>📍 ${esc(nm || '내 캐릭터')} 놓기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <div class="small dim" style="margin-bottom:6px">${me ? `지금 ${me.n}. ${esc((M.locs.find(l => l.n === me.n) || {}).name || '')} — 다른 장소를 누르면 옮겨진다` : '누른 장소에 내 캐릭터 얼굴이 선다'}</div>
   <div class="lgrid">${L.map(l => `<button class="lb ${me && l.n === me.n ? 'cur' : ''}" data-myp="${l.n}"><span class="no">${l.n}</span>${esc(l.name)}</button>`).join('')}</div>
   ${me ? '<div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn sm ghost danger" data-myp="0">지도에서 빼기</button></div>' : ''}`);
    md.querySelectorAll('[data-myp]').forEach(
      b =>
        (b.onclick = async () => {
          A().closeModal();
          await myMapPos(+b.dataset.myp);
        })
    );
  }
  const npKey = (n, i) => n.id || '#' + i;
  const npFind = key => {
    const L = mapS().npcs;
    return L.find((x, i) => npKey(x, i) === key);
  };
  const stBub = st => (st ? `<b class="mnst">${st.e ? `<span>${emoOf(st.e)}</span>` : ''}${st.m ? esc(st.m) : ''}</b>` : '');
  /* 11-13 21:47 망령 「씬의 주인인 PL 은 배경 · BGM · RP 맵도 바꿀 수 있게」: 장면 타이머가 켜져 있고 지금 씬 주인인 좌석. 쓰기는 ctimer_ui 가 pub 요청으로 돌려 GM 화면이 대신 쓴다 */
  const sceneOwn = () => {
    try {
      const ST = A().ST,
        T = R().ctimer;
      if (window.OM_CTIMER && OM_CTIMER.plOwn && OM_CTIMER.plOwn()) return true;
      /* 11-15 타이머 없는 개인플 씬: 씬이 열려 있으면 앉은 PL 누구나 */ return (
        ST.role === 'seat' && !!ST.seat && !!T && !!T.on && T.pl !== false && T.run === ST.seat
      );
    } catch (e) {
      return false;
    }
  };
  /* 12-19 망령 「PL도 바꿀 수 있게 해 배경/BGM」: 시노비 방은 지금 장면의 주인 PL 에게도(sg_room myScene) — 쓰기는 가로채지 않고 바로 rp 에 */
  const sgSceneOwn = () => (A().ST.state.rp || {}).sys === 'sg' && !!window.OM_SG_UI && !!window.OM_SG_UI.myScene && window.OM_SG_UI.myScene();
  const ownBtns = sm =>
    !gm() && (sceneOwn() || sgSceneOwn())
      ? `<button class="btn ${sm ? 'sm rpt' : 'xs ghost plog'}" data-rp="qbg" title="내 씬 — 배경 바꾸기">🖼${sm ? ' 배경' : '<span class="prl"> 배경</span>'}</button><button class="btn ${sm ? 'sm rpt' : 'xs ghost plog'}" data-rp="qbgm" title="내 씬 — BGM">♪${sm ? ' BGM' : '<span class="prl"> BGM</span>'}</button>`
      : '';
  function notices() {
    return R().notices && R().notices.length ? R().notices : DEFAULT_NOTICES;
  }
  function bgGroups() {
    return R().bgList || DB().bg || [];
  }
  function bgOf(k) {
    for (const g of bgGroups()) for (const i of g.i) if (i.k === k) return Object.assign({ g: g.n }, i);
    return null;
  }
  /* 브금 목록 = 기본 목록 + 방에서 더한 것 − 방에서 지운 것 (rp.bgmX = {add:{g:{s:url}}, del:{"g":1, "g\u0001s":1}}) */
  function bgmGroups() {
    const b = DB().bgm || { groups: {} };
    const X = R().bgmX || {};
    const del = X.del || {};
    const out = {};
    for (const g in b.groups) {
      if (del[g]) continue;
      out[g] = {};
      for (const s in b.groups[g]) {
        if (del[g + '\u0001' + s]) continue;
        out[g][s] = b.groups[g][s];
      }
    }
    for (const g in X.add || {}) {
      if (del[g]) continue;
      out[g] = out[g] || {};
      for (const s in X.add[g]) {
        if (del[g + '\u0001' + s]) continue;
        out[g][s] = X.add[g][s];
      }
    }
    for (const g in out) if (!Object.keys(out[g]).length && !(X.add || {})[g]) delete out[g];
    return out;
  }
  function bgmUrl(g, s) {
    const b = DB().bgm || {};
    const p = (bgmGroups()[g] || {})[s];
    return p ? (/^https?:/.test(p) ? p : b.base + p) : '';
  }

