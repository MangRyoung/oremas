  /* ── 조각 01_speaker.js — 화자(스탠딩) ── */
  /* ----- 화자(스탠딩) ----- */
  function charOf(key) {
    const ST = A().ST;
    if (!key) return null;
    if (key === 'gm') {
      const g = R().gmSt || {};
      return { key, name: 'GM', img: gmImg(), stands: g.stands || [], active: g.standActive || 0, scale: g.standScale || 0, kind: 'gm', id: 'gm' };
    }
    if (key.startsWith('gm@')) {
      const n = key.slice(3);
      const g = gmProfs()[n];
      if (!g) return charOf('gm');
      return {
        key,
        name: 'GM · ' + n,
        img: g.img || '',
        stands: g.stands || [],
        active: g.standActive || 0,
        scale: g.standScale || 0,
        kind: 'gm',
        id: key,
        nick: n
      };
    }
    if (key.startsWith('pm:')) {
      const mid = key.slice(3);
      const m = ((ST.state.roster || {}).mons || {})[mid];
      if (!m) return null;
      return {
        key,
        name: m.name,
        img: m.image || '',
        stands: m.stands || [],
        active: m.standActive || 0,
        scale: m.standScale || 0,
        kind: 'pm',
        id: mid,
        tid: m.tid
      };
    }
    if (key.startsWith('as:')) {
      const t = Object.values((ST.state.roster || {}).trainers || {}).find(x => x.name === key.slice(3));
      return t ? charOf(t.id) : null;
    }
    if (key.startsWith('npc:')) {
      const name = key.slice(4);
      const n = Object.values((ST.state.graph || {}).nodes || {}).find(x => x.name === name);
      return n
        ? {
            key,
            name: n.name,
            img: A().portraitOf(n.name, n.img),
            stands: n.stands || [],
            active: ninjaTwin(name) ? ST.state.battle.trainers[ninjaTwin(name)].standActive || 0 : n.standActive || 0,
            scale: n.standScale || 0,
            kind: 'npc',
            id: n.id,
            twin: ninjaTwin(name)
          }
        : npcLoose(key, name);
    }
    const t = ((ST.state.roster || {}).trainers || {})[key];
    if (!t) return ninjaChar(key);
    return { key, name: t.name, img: t.image, stands: t.stands || [], active: t.standActive || 0, scale: t.standScale || 0, kind: 'pc', id: key };
  }
  /* 12-01 16:48 망령 「시노비 세션 노트 시트쪽에 스탠딩 기능이 없는거야? @ 해도 감정 추적이 안되는데」: 시노비 닌자(battle.trainers[id].sg)는 로스터 트레이너가 아니라
     자리에 앉은 PL 의 화자가 비어 있었다 — 닌자도 화자로 읽는다. 스탠딩은 시트에서 불러온 것(trainers[id].stands), 없으면 이름이 같은 관계도 인물의 것.
     표정 번호는 닌자 쪽(standActive)에 적는다(kind 'sg') */
  /* 12-01 18:40 망령 「8 해야할 일 다 하렴」(화자 표정 하나로): 관계도 인물과 이름이 같은 닌자가 그 인물의 스탠딩을 빌려 쓰면, 표정 번호는 닌자 쪽 하나만 쓴다 —
     인물 화자도 닌자의 번호를 읽고(charOf) 거기에 적는다(setStandIdx). 닌자가 시트에서 가져온 제 스탠딩이 있으면 그림 목록이 달라 따로 둔다 */
  /* 관계도에 없는 이름의 인물: 엑스트라(실루엣) → 아컴호러 방이면 판 위 적의 카드 그림 스탠딩 → 이름만.
     12-13 망령 「몬스터들도 스탠딩 느낌이 좀 있음 좋겠는데」: 적 카드의 그림 칸으로 만든 그림(망캄호러 room/foeart.js — 그 화면에서만 만드는 blob 주소).
     그 이름의 엑스트라 · 인물에 스탠딩을 올려 두면 그것이 먼저다 */
  function npcLoose(key, name) {
    const loose = { key, name, img: A().portraitOf(name, ''), stands: extraStands(name), active: 0, kind: 'npc', id: '', chipImg: 1 };
    if (loose.img || loose.stands.length || R().sys !== 'mkh' || !window.OM_MKH_UI || !window.OM_MKH_UI.foeChar) return loose;
    const foe = window.OM_MKH_UI.foeChar(name);
    return foe ? Object.assign(loose, { img: foe.img, stands: foe.stands, foe: foe.code }) : loose;
  }
  function ninjaTwin(name) {
    const found = Object.entries((A().ST.state.battle || {}).trainers || {}).find(
      ([, t]) => t && (t.sg || t.kg) && t.name === name && !(t.stands || []).length
    );
    return found ? found[0] : '';
  }
  function ninjaChar(key) {
    const state = A().ST.state;
    const t = ((state.battle || {}).trainers || {})[key];
    /* 12-09 망령 「시노비가미처럼 웹툴에 아캄호러 방」: 아컴호러 조사자(battle.trainers[id].mkh — 망캄호러 room/host.js 가 올린다)도 같은 식으로 화자가 된다 */
    if (!t || !(t.sg || t.mkh || t.kg)) return null;
    const node = Object.values((state.graph || {}).nodes || {}).find(x => x.name === t.name) || {};
    const stands = (t.stands || []).length ? t.stands : node.stands || [];
    return { key, name: t.name, img: t.image, stands, active: t.standActive || 0, scale: t.standScale || node.standScale || 0, kind: 'sg', id: key };
  }
  /* 12-07 망령 「스탠딩이 있어도 화자칸으로 말할 수 있게 체인지」: 표정 번호 -1 = 초상(화자 칸 그림)으로 선다 — 스탠딩이 없는 인물처럼 초상 그림을 테 두른 칸으로.
    표정 고르기 창 · 입력줄 「@초상」 · 인물 관리 표정 줄에서 고른다. 보낸 줄에도 sx -1 로 남아 다시 보기 · 배틀 대사에서도 초상으로 */
  const PORT_IDX = -1;
  const PORT_LB = '초상';
  const portOn = c => !!c && +c.active === PORT_IDX && !!c.img;
  const portAble = c => !!c && !!c.img && (c.stands || []).length > 0;
  /* 12-27: 채팅 줄의 sx 는 순서를 바꿔도 안 변하는 번호(js/stands.js no) — sxOf 로 적고 sxIdx 로 지금 자리를 찾는다 */
  const sxOf = c => window.OM_STANDS.noOf(c.stands, +c.active || 0);
  const sxIdx = (c, sx) => (+sx === PORT_IDX ? PORT_IDX : window.OM_STANDS.at(c.stands, sx));
  const sxOk = (c, sx) => sx != null && !!c && (+sx === PORT_IDX ? !!c.img : sxIdx(c, sx) >= 0);
  function standSrc(c) {
    if (!c) return '';
    if (portOn(c)) return c.img;
    const s = (c.stands || [])[c.active] || (c.stands || [])[0];
    return (s && s.src) || c.img || '';
  }
  function standKind(c) {
    if (!c) return '';
    if (portOn(c)) return 'portrait';
    const st = (c.stands || [])[c.active] || (c.stands || [])[0];
    return st && st.kind ? st.kind : '';
  }
  /* 10-27 망령: 방 설정 「상반신」 — 허리 높이(그림 맨 위에서 %). 그림마다 waist 로 따로 */
  function standWaist(c) {
    const sc = R().standCrop || {};
    if (sc.mode !== 'bust' || portOn(c)) return 0;
    const s = (c.stands || [])[c.active] || (c.stands || [])[0];
    return Math.max(30, Math.min(80, +(s && s.waist) || +sc.waist || 52));
  }
  function standPoint(c) {
    const s = (c.stands || [])[c.active] || (c.stands || [])[0];
    return (s && +s.point) || 0;
  }
  function speakerKey(row) {
    const d = row.data || {};
    if (d.k && d.k !== 'me') {
      const c = charOf(d.k);
      if (c && c.key) return c.key;
    } /* 10-25 망령: 고른 화자 키(d.k)가 먼저 — 포켓몬 · 별명으로 말하면 이름으로 찾다가 관계도 인물로 잘못 잡아 초상이 섰다 */
    if (d.as) {
      const t = Object.values((A().ST.state.roster || {}).trainers || {}).find(x => x.name === d.as);
      return t ? t.id : 'npc:' + d.as;
    }
    if (d.from && d.from !== 'gm') return d.from;
    if (d.from === 'gm') {
      const gk = gmKeyOf(d.gmn);
      return ((charOf(gk) || {}).stands || []).length ? gk : '';
    }
    return '';
  }
  /* 화자 자리: 첫 화자는 가운데, 다음 화자는 왼쪽·오른쪽을 채운다. 마지막 대사 뒤 STAND_TTL 이 지나면 사라진다 (로그 시각 기준이라 모두 같은 결과) */
  const STAND_TTL = 40000;
  let EXP_T = 0;
  function feedLog(rows) {
    for (const r of rows) {
      if (r.id <= STAGE.seen) continue;
      STAGE.seen = r.id;
      if (r.kind !== 'chat') continue;
      const d = r.data || {};
      if (d.sms || d.bat || d.ch === 'ooc') continue;
      const at = Date.parse(r.at) || Date.now();
      if (d.clear) {
        STAGE.slots = { left: null, center: null, right: null };
        STAGE.active = null;
        continue;
      }
      const k = speakerKey(r);
      if (!k || !d.t) continue;
      if (isGmK(k) && window.OM_LINE && window.OM_LINE(d).narr) continue;
      expire(at);
      STAGE.last[k] = at;
      STAGE.active = k;
      if (Object.values(STAGE.slots).includes(k)) continue;
      const DS = !!R().dsplit;
      const free = (DS ? ['left', 'right'] : ['center', 'left', 'right']).find(s => !STAGE.slots[s]);
      if (free) {
        STAGE.slots[free] = k;
        continue;
      } /* 11-02 좌우 분리: 가운데 자리는 안 쓴다 */
      const oldest = (DS ? ['left', 'right'] : SLOTS)
        .slice()
        .sort((a, b) => (STAGE.last[STAGE.slots[a]] || 0) - (STAGE.last[STAGE.slots[b]] || 0))[0];
      STAGE.slots[oldest] = k;
    }
  }
  /* 대사 없이 무대에 올린다 (감정 연출 「!한숨」 등) — 대사가 들어온 것처럼 빈 자리 · 가장 오래된 자리에 */
  /* opt.brief(ms): 대사 없는 감정 연출 — 새로 올린 인물은 그만큼만 섰다가 내려간다 (10-26 망령: 애니메이션은 금방 끝나는데 스탠딩이 한참 남았다). 이미 서 있던 인물은 시간을 건드리지 않는다 */
  function stageEnter(k, opt) {
    if (!k) return;
    opt = opt || {};
    const now = Date.now();
    expire(now);
    const was = Object.values(STAGE.slots).includes(k);
    if (opt.brief) {
      if (!was) STAGE.last[k] = now - STAND_TTL + opt.brief;
    } else STAGE.last[k] = now;
    STAGE.active = k;
    if (!was) {
      const DS = !!R().dsplit;
      const free = (DS ? ['left', 'right'] : ['center', 'left', 'right']).find(s => !STAGE.slots[s]);
      if (free) STAGE.slots[free] = k;
      else {
        const oldest = (DS ? ['left', 'right'] : SLOTS)
          .slice()
          .sort((a, b) => (STAGE.last[STAGE.slots[a]] || 0) - (STAGE.last[STAGE.slots[b]] || 0))[0];
        STAGE.slots[oldest] = k;
      }
    }
    if (A().view === 'rp') A().renderScene();
  }
  function expire(now) {
    now = now || Date.now();
    for (const s of SLOTS) {
      const k = STAGE.slots[s];
      if (k && now - (STAGE.last[k] || 0) > STAND_TTL) {
        STAGE.slots[s] = null;
        if (STAGE.active === k) STAGE.active = null;
      }
    }
  }
  let expT = null;
  function scheduleExpire() {
    clearTimeout(expT);
    const keys = Object.values(STAGE.slots).filter(Boolean);
    if (!keys.length) return;
    const next = Math.min(...keys.map(k => (STAGE.last[k] || 0) + STAND_TTL)) - Date.now();
    expT = setTimeout(
      () => {
        if (A().view === 'rp') A().renderScene();
      },
      Math.max(200, next + 50)
    );
  }
  /* ----- 대사 큐 + 타자기 (10-23 벨벳 참고) -----
    빠르게 여러 줄이 올라와도 무대 대사 상자는 한 줄씩: 한 글자씩 찍고 → 잠깐 머물렀다 → 다음 줄. 들어올 때 이미 있던 줄은 연출 없이 마지막 줄만.
    줄이 쌓이면 빨리 넘기고(3줄 이상), 아주 많이 쌓이면(8줄 이상) 마지막 3줄만 남긴다. 대사 상자를 누르면 다 찍기 → 한 번 더 누르면 다음 줄.
    설정은 「내 설정 › 대사 연출」(om_prefs tw · twSpeed · twHold · twFast) — 이 브라우저에서만 */
  const DQ = { init: false, seen: 0, q: [], cur: null, phase: 'done', t: null, cut: 0, arr: {} };
  const TW_MS = [70, 50, 35, 22, 12];
  function twCfg() {
    const p = (window.OM_PREFS && window.OM_PREFS.get()) || {};
    return {
      on: p.tw == null ? 1 : +p.tw,
      ms: TW_MS[Math.max(0, Math.min(4, (+p.twSpeed || 3) - 1))],
      hold: (p.twHold == null ? 1.5 : +p.twHold) * 1000,
      fast: p.twFast == null ? 1 : +p.twFast
    };
  }
  const dqOk = (x, cut) => x.id > cut && x.kind === 'chat' && x.data && x.data.t && !x.data.sms && !x.data.bat && x.data.ch !== 'ooc';
  /* 새 줄을 큐에 넣는다. 처음(방에 들어올 때)과 1분 넘게 지난 줄은 연출 없이 지나간다 */
  function dqFeed(rows, cut) {
    if (DQ.cut !== cut) {
      DQ.cut = cut;
      DQ.q = DQ.q.filter(x => x.id > cut);
      if (DQ.cur && DQ.cur.id <= cut) {
        DQ.cur = null;
        DQ.phase = 'done';
      }
    }
    const fresh = rows.filter(x => x.id > DQ.seen);
    if (!fresh.length) return;
    DQ.seen = Math.max(DQ.seen, ...fresh.map(x => x.id));
    const cand = fresh.filter(x => dqOk(x, cut));
    if (!DQ.init) {
      DQ.init = true;
      return;
    }
    /* 방금 실시간으로 온 줄만 찍는다: 받은 시각(onChat)이 8초 안 · 받은 시각이 없으면 줄 시각이 20초 안. 다른 화면에 있다 돌아오면 밀린 줄은 연출 없이 */
    const now = Date.now(),
      live = r => {
        const a = DQ.arr[r.id];
        return a ? now - a < 8000 : Math.abs(now - (Date.parse(r.at) || now)) < 20000;
      };
    const c = twCfg();
    for (const r of cand) {
      if (!c.on || !live(r)) {
        DQ.q = [];
        clearTimeout(DQ.t);
        DQ.cur = r;
        DQ.phase = 'done';
        continue;
      }
      DQ.q.push(r);
    }
    if (DQ.q.length >= 8) {
      DQ.q = DQ.q.slice(-3);
    }
    if (DQ.q.length && DQ.phase === 'done') {
      DQ.cur = DQ.q.shift();
      DQ.phase = 'typing';
    }
  }
  /* 지금 무대에 올릴 줄: 큐가 돌고 있으면 그 줄, 아니면 null (예전처럼 마지막 줄) */
  function dqRow() {
    return DQ.cur && DQ.phase !== 'done' ? DQ.cur : null;
  }
  function dqNext() {
    clearTimeout(DQ.t);
    if (DQ.q.length) {
      DQ.cur = DQ.q.shift();
      DQ.phase = 'typing';
    } else DQ.phase = 'done';
    if (A().view === 'rp') A().renderScene();
  }
  /* 대사 상자의 글자를 찍는다. 아직 안 찍은 글자는 투명하게 자리를 잡아 두어서 상자 크기가 흔들리지 않는다 */
  function dqType(dlg) {
    const on = dlg.querySelector('.tw-on'),
      off = dlg.querySelector('.tw-off');
    if (!on || !off) return;
    clearTimeout(DQ.t);
    const c = twCfg();
    const busy = c.fast && DQ.q.length >= 3;
    const ms = busy ? Math.max(6, c.ms / 2.5) : c.ms;
    const hold = busy ? Math.min(c.hold, 600) : c.hold;
    const step = () => {
      if (!off.isConnected) return;
      const rest = off.textContent;
      if (!rest) {
        DQ.phase = 'hold';
        dlg.classList.remove('twing');
        DQ.t = setTimeout(dqNext, hold);
        return;
      }
      const ch = Array.from(rest)[0];
      on.textContent += ch;
      off.textContent = rest.slice(ch.length);
      DQ.t = setTimeout(step, /[.!?…。,，、~]/.test(ch) ? ms * 4 : ms);
    };
    dlg.classList.add('twing');
    step();
  }
  /* 말풍선 칸에 대사가 넘치면(긴 대사·띄어쓰기 없는 긴 말) 글자를 조금씩 줄여 칸 안에 다 들어가게 — 최소 50%.
    타자 중엔 남은 글자가 자리만 차지하고 있어서(.tw-off) 처음 그릴 때 한 번 맞추면 끝까지 그대로다 */
  function fitDlg(dlg) {
    const t = dlg.querySelector('.dtext');
    if (!t || dlg.style.display === 'none') return;
    const sig = dlg.dataset.k + '|' + dlg.className.replace(/\b(pop|twing|dqable)\b/g, '') + '|' + dlg.clientWidth + 'x' + dlg.clientHeight;
    if (dlg._fit === sig) return;
    dlg._fit = sig;
    t.style.removeProperty('--fit');
    let f = 1; /* 10-24 망령: 기본 검은 띠도 (휴대폰에서 높이가 막혀 있어) 넘치면 줄인다 */
    while (f > 0.5 && (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1)) {
      f = Math.round((f - 0.05) * 100) / 100;
      t.style.setProperty('--fit', f);
    }
    /* 10-30 망령 「폰트 화질이 자글거린다」: 기울인 말풍선 글자 칸이 스크롤 칸(overflow:auto)이면 브라우저가 글자를 그림으로 한 번 찍은 뒤 돌려서 계단이 진다.
     평소엔 스크롤 칸이 아니게(overflow:hidden) 두고, 50% 까지 줄여도 넘칠 때만 .ovf 로 스크롤을 켠다 */
    t.classList.toggle('ovf', t.scrollHeight > t.clientHeight + 1);
  }
  addEventListener('resize', () => {
    const d = document.getElementById('dlg');
    if (d && d.isConnected) fitDlg(d);
  });
  function dqSkip(dlg) {
    if (DQ.phase === 'typing') {
      const on = dlg.querySelector('.tw-on'),
        off = dlg.querySelector('.tw-off');
      if (on && off) {
        on.textContent += off.textContent;
        off.textContent = '';
      }
      clearTimeout(DQ.t);
      dlg.classList.remove('twing');
      DQ.phase = 'hold';
      DQ.t = setTimeout(dqNext, Math.min(twCfg().hold, 900));
    } else if (DQ.phase === 'hold') dqNext();
  }

  /* 11-03 감우 (검토 20-1): 배경 크로스페이드 — .rpstage 의 background-image 는 transition 이 안 먹는다(--stbg 교체).
    배경이 바뀌면 이전 그림을 .stbgold 한 장으로 덧대어 0.5초 동안 투명하게(씬 프리셋 · 장소 배경 · 지도 배경 모두 rp.bg 로 오니 한 길). 무대를 새로 그린 첫 번째는 페이드 없이.
    10-24 망령: VELVET 테마(P3·P4·P5)의 .rpstage{background:…!important} 가 그림을 덮어 배경이 안 보였다 — 변수 + hasbg 로 테마보다 앞에 깐다 (css/vtheme.css 끝). 변수 속 상대 주소는 css/ 기준으로 풀리니 절대 주소로 */
  function setStageBg(stage, src) {
    let au = '';
    if (src) {
      au = src;
      try {
        au = new URL(src, location.href).href;
      } catch (e) {}
    }
    const prev = stage._bg === undefined ? null : stage._bg;
    stage._bg = au;
    stage.style.backgroundImage = au ? `url('${cssu(au)}')` : '';
    if (au) stage.style.setProperty('--stbg', `url('${cssu(au)}')`);
    else stage.style.removeProperty('--stbg');
    stage.classList.toggle('hasbg', !!au);
    if (prev === null || prev === au) return;
    let old = stage.querySelector(':scope>.stbgold');
    if (!old) {
      old = document.createElement('div');
      old.className = 'stbgold';
      stage.prepend(old);
    }
    old.style.backgroundImage = prev ? `url('${cssu(prev)}')` : '';
    clearTimeout(old._t);
    old.classList.remove('fade');
    void old.offsetWidth;
    old.classList.add('fade');
    old._t = setTimeout(() => old.remove(), 560);
  }
