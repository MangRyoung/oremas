  /* ── 조각 02_stage.js — 무대 ── */
  /* ----- 무대 ----- */
  function render(el) {
    feedLog(A().ST.log || []);
    expire();
    if (gm()) mapBake();
    const r = R();
    const bg = r.bg || {};
    const cap = r.caption || {};
    const manual = r.stage || {};
    const slots = {};
    for (const s of SLOTS) {
      const m = manual[s];
      slots[s] = m && m.key ? m.key : STAGE.slots[s];
    }
    const cutId = +(A().ST.state.rp || {}).logClearAt || 0;
    dqFeed(A().ST.log || [], cutId);
    const qRow = dqRow();
    const lastChat = qRow || [...(A().ST.log || [])].reverse().find(x => dqOk(x, cutId));
    const anim = !!qRow && DQ.phase === 'typing';
    const LF = window.OM_LINE || (d => ({ narr: false, text: String(d.t || ''), q: true }));
    /* 10-26 망령: 세 자리를 모두 고정해 두면 자리에 없는 사람이 말해도 스탠딩이 안 섰다 — 그 사람이 말하는 동안만 가운데에 잠깐 끼어든다 */
    {
      const sk0 = lastChat && !LF(lastChat.data || {}).narr ? speakerKey(lastChat) : '';
      if (sk0 && !isGmK(sk0) && !SLOTS.some(x => slots[x] === sk0) && SLOTS.every(x => manual[x] && manual[x].key)) slots.center = sk0;
    }
    /* 11-02 망령 「좌우 분리 했을 때도 가운데가 여전히 나온다」: 이 모드에선 가운데 자리를 아예 비운다 — 가운데 사람은 빈 쪽으로,
     양쪽이 다 차 있으면 말하는 사람이면 양쪽 중 오래 말 안 한 쪽을 대신하고, 말하는 사람이 아니면 내려간다 (좁은 화면 · 던전은 그대로) */
    if (r.dsplit && !(window.OM_DG_UI && window.OM_DG_UI.cur && window.OM_DG_UI.cur()) && innerWidth >= 761 && slots.center) {
      const c = slots.center;
      slots.center = null;
      const spk = lastChat && !LF(lastChat.data || {}).narr ? speakerKey(lastChat) : '';
      if (!slots.left) slots.left = c;
      else if (!slots.right) slots.right = c;
      else if (c === spk) {
        const v = ['left', 'right'].filter(x => slots[x] !== spk).sort((a, b) => (STAGE.last[slots[a]] || 0) - (STAGE.last[slots[b]] || 0))[0];
        if (v) slots[v] = c;
      }
    }
    const line = (name, d, tw) => {
      const f = LF(d);
      const tx = f.narr ? (window.OM_NARRQ ? window.OM_NARRQ(f.text) : esc(f.text)) : f.q ? esc(f.text.trim()) : '"' + esc(f.text) + '"';
      return `<div class="dname"><span>${esc(name)}</span></div><div class="dtext ${f.narr ? 'narr' : ''}">${tw ? `<span class="tw-on"></span><span class="tw-off">${tx}</span>` : tx}</div>`;
    };
    /* 10-23 망령: 무대를 비웠거나(clear 줄) 말한 인물이 무대에서 사라졌으면 대사 상자도 내린다 (지문은 그대로) */
    const clearAfter = !!lastChat && (A().ST.log || []).some(x => x.id > lastChat.id && x.kind === 'chat' && x.data && x.data.clear);
    const lk = lastChat ? speakerKey(lastChat) : '';
    const gone = !qRow && !!lk && !LF(lastChat.data || {}).narr && !Object.values(slots).includes(lk) && !Object.values(STAGE.slots).includes(lk);
    /* 10-24 망령: 스탠딩이 시간이 다 돼 내려가면 대사 상자도 같이 내린다 (예전엔 2배 시간 동안 대사만 남았다) — 다음 만료 때 다시 그린다 */
    const showDlg =
      cap.text || (lastChat && !clearAfter && !gone && (DQ.phase !== 'done' || Date.now() - (Date.parse(lastChat.at) || 0) < STAND_TTL));
    {
      clearTimeout(EXP_T);
      const now = Date.now();
      let nx = Infinity;
      for (const s of SLOTS) {
        const k = STAGE.slots[s];
        if (k) nx = Math.min(nx, (STAGE.last[k] || 0) + STAND_TTL - now);
      }
      if (lastChat) nx = Math.min(nx, (Date.parse(lastChat.at) || 0) + STAND_TTL - now);
      if (nx < Infinity && nx > -1000)
        EXP_T = setTimeout(
          () => {
            if (A().view === 'rp') A().renderScene();
          },
          Math.max(200, nx + 80)
        );
    }
    const dnm = showDlg && !cap.text ? lastChat.data.as || (charOf(speakerKey(lastChat)) || {}).name || lastChat.who : '';
    const dlgHtml = cap.text ? line(cap.name || '', { t: cap.text }) : showDlg ? line(dnm, lastChat.data, anim) : '';
    /* 열쇠는 타자 span 을 뺀 모양으로 — 타자가 끝나 평문으로 바뀔 때 상자를 다시 그려 「한 번 더 튀는」 일이 없게 */
    const dlgKey = cap.text ? 'cap|' + dlgHtml : showDlg ? 'r' + lastChat.id + '|' + line(dnm, lastChat.data, false) : '';
    const ST = A().ST;
    const speakers = gm()
      ? allSpeakers()
      : ST.seat
        ? [
            { key: 'me', name: (charOf(ST.seat) || {}).name || ST.name },
            ...Object.values((ST.state.roster || {}).mons || {})
              .filter(m => m.tid === ST.seat)
              .map(m => ({ key: 'pm:' + m.id, name: m.name + ' (포켓몬)' }))
          ]
        : [];
    if (gm() && !SPK.key) SPK.key = 'gm';
    if (!gm() && (!SPK.key || SPK.key === 'gm')) SPK.key = 'me';
    /* 뼈대는 한 번만 — 스탠딩이 매번 다시 그려져 애니메이션이 되풀이되지 않게 */
    let stage = $('#rpstage', el);
    if (!stage) {
      el.innerHTML = `<div class="rpwrap"><div class="rpstage" id="rpstage"><div class="stands" id="stands"></div><div class="dlg" id="dlg"></div><div class="typing" id="typing"></div><div id="bgname"></div><div id="centerimg"></div><div class="rpbtns" id="rpbtns"></div><div id="mapov"></div><div id="voteov"></div></div><div id="rpunder"></div></div>`;
      stage = $('#rpstage', el);
    }
    setStageBg(stage, bg.src || '');
    const cal = ST.state.calendar || {};
    /* 10-24 망령: 캘린더 「RP 에 날짜 표기」 — 켜면 오늘(정한 날이 없으면 실제 날짜)을 배경명 위에, 끄면 숨김. 안 정했으면 예전처럼 날짜를 정했을 때만 */ const tdy =
      cal.rpDate === 0
        ? ''
        : cal.today ||
          (cal.rpDate
            ? (() => {
                const n = new Date();
                return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
              })()
            : '');
    const dt = tdy
      ? (() => {
          const d = new Date(tdy + 'T00:00:00');
          return { md: tdy.slice(5).replace('-', '/'), wd: ['일', '월', '화', '수', '목', '금', '토'][d.getDay()] };
        })()
      : null;
    $('#bgname', el).innerHTML =
      `<div class="stagetags">${dt ? `<div class="daytag" ${gm() ? 'data-rp="phase" title="눌러서 시간대 바꾸기"' : ''}><b>${esc(dt.md)}</b><i>${dt.wd}</i>${cal.weather ? `<em>${esc(cal.weather)}</em>` : ''}${cal.phase ? `<span class="phase ${{ 아침: 'morning', 저녁: 'evening', 밤: 'night', 심야: 'night' }[cal.phase] || ''}">${esc(cal.phase)}</span>` : ''}</div>` : ''}${bg.name ? `<div class="bgname">${esc(bg.name)}</div>` : ''}${(() => {
        const CU = window.OM_CAL_UI;
        const nx = CU && CU.next && cal.today ? CU.next(cal, 14) : null;
        return nx
          ? `<div class="ddaytag ${nx.n === 0 ? 'on' : ''}" data-rp="calview" title="${esc(nx.date)} ${esc(nx.t)} — 눌러서 캘린더">${CU.ddL(nx.n)}<span>${esc(nx.t)}</span></div>`
          : '';
      })()}</div>`;
    $('#centerimg', el).innerHTML =
      r.center && r.center.src
        ? `<div class="centerimg"><img src="${esc(r.center.src)}" alt="">${gm() ? '<button class="btn xs" data-rp="centerx">닫기</button>' : ''}</div>`
        : '';
    /* 11-03 13:46 망령 「BGM 이랑 GM 콘솔이 오른쪽 스탠딩을 가린다 — 채팅창 위 여백으로」 · 14:01 「여기에 배경 · 씬 · 지도 · 단서, 나머지는 더보기」:
     넓은 화면은 무대 위 버튼 줄 대신 채팅창 머리 한 줄(psSync)에 — 왼쪽 배경 · 씬 · 지도 · ⋯ 더보기(단서 · 투표 · 기록 · 덱 · 휴대폰), 오른쪽 BGM · GM 콘솔. 모바일은 예전처럼 무대 위
     12-07 23:44 망령 「여기 좀 좁다 단서는 더보기에 넣어버려」: 단서를 더보기 맨 위로 */
    const PSLOT = innerWidth > 760 && !!document.querySelector('.side .phone .ptitle .plogs');
    const RPX = `<span class="rpbgmw">${bgmWidgetHtml()}</span>${gm() ? `<button class="btn sm pri" data-rp="gm">GM 콘솔</button>` : ''}`;
    const PSX = PSLOT
      ? `<span class="prpl">${ownBtns(0)}${gm() ? `<button class="btn xs ghost plog" data-rp="qbg" title="배경 바꾸기">🖼<span class="prl"> 배경</span></button><button class="btn xs ghost plog" data-rp="scene" title="씬 프리셋 — 배경 · BGM · 자리 · 자막을 한 번에">🎬<span class="prl"> 씬</span></button><button class="btn xs ghost plog" data-rp="ctimer" title="커뮤 장면 타이머 — 체스 시계">⏱<span class="prl"> 타이머</span></button>` : ''}<button class="btn xs ghost plog ${mapOpen ? 'on' : ''}" data-rp="map" title="${mapOpen ? '지도 닫기' : '지도 열기'}">🗺<span class="prl"> 지도</span></button><span class="prpmw"><button class="btn xs ghost plog" data-prpmore title="단서 · 투표 · 기록 · 덱 · 휴대폰">⋯<span class="prl"> 더보기</span></button><span class="prpmore"><button class="btn xs ghost plog" data-rp="cluebox" title="받은 단서 목록">🔍 단서</button>${gm() ? '<button class="btn xs ghost plog" data-rp="vote">🗳 투표</button>' : ''}<button class="btn xs ghost plog" data-rp="log">📜 기록</button><button class="btn xs ghost plog" data-rp="deck">🃏 덱</button><button class="btn xs ghost plog" data-rp="phone">📱 휴대폰</button></span></span></span><span class="prpr"><span class="rpbgmw">${bgmWidgetHtml()}</span>${gm() ? '<button class="btn xs ghost plog" data-rp="gm"><span class="pl2">GM </span>콘솔</button>' : ''}</span>`
      : '';
    if (!mapOpen) mapUnfold = false;
    $('#rpbtns', el).classList.toggle('fold', rpFold);
    $('#rpbtns', el).classList.toggle('mapon', !!mapOpen);
    $('#rpbtns', el).classList.toggle('mfold', !!mapOpen && !mapUnfold);
    $('#rpbtns', el).innerHTML =
      `<span id="typingRp" class="typingslot ${TYPING_HTML ? 'on' : ''}">${TYPING_HTML}</span><button class="btn sm rpmfb" data-rp="mfold" title="${mapUnfold ? '버튼 접기' : '무대 버튼 펼치기'}">${mapUnfold ? '▴ 접기' : '⋯'}</button><button class="btn sm rpspkbtn" data-rp="spkpop" title="화자 · 인물 · 표정">🎭 화자</button>${PSLOT ? '' : `<button class="btn sm rpfoldb" data-rp="fold" title="${rpFold ? '탭 펼치기 (배경 · BGM · 기록 · 지도 …)' : '탭 접기'}">${rpFold ? '☰' : '›'}</button>${ownBtns(1) + (gm() ? `<button class="btn sm rpt" data-rp="qbg" title="배경 바꾸기">🖼 배경</button><button class="btn sm rpt" data-rp="scene" title="씬 프리셋 — 배경 · BGM · 자리 · 자막을 한 번에">🎬 씬</button><button class="btn sm rpt" data-rp="vote" title="투표 열기 — 파티 분기 · 작전 고르기">🗳 투표</button><button class="btn sm rpt" data-rp="ctimer" title="커뮤 장면 타이머 — 체스 시계">⏱ 타이머</button>` : '')}<button class="btn sm rpt" data-rp="log" title="대화 기록">📜 기록</button><button class="btn sm rpt" data-rp="cluebox" title="받은 단서 목록">🔍 단서</button><button class="btn sm ${mapOpen ? 'pri' : 'rpt'}" data-rp="map">${mapOpen ? '🗺 지도 닫기' : '🗺 지도'}</button><button class="btn sm rpt" data-rp="deck" title="덱">🃏 덱</button><button class="btn sm rpt" data-rp="phone" title="휴대폰 — 연락처 · 협력자 · 캘린더">📱 휴대폰</button>${RPX}`}`;
    bindBgmWidget($('#rpbtns', el));
    $('#rpbtns', el).classList.toggle('pslot', PSLOT);
    psSync(PSLOT, PSX); /* 10-24 망령: RP 도 배틀처럼 BGM 위젯 (곡 · 음량 · ⟳ · ■ · BGM) */
    $('#mapov', el).innerHTML = mapOpen ? mapOverlay() : '';
    drawVote(el);
    oocTick();
    /* 그림 말풍선 (rp.bubble) — 대사 전용: 말하는 사람이 왼쪽 자리면 꼬리 왼쪽 그림을 그 오른편에, 오른쪽이면 반대, 가운데·무대 밖이면 꼬리 왼쪽 그림을 화면 가운데 오른편에(mid).
     지문(비문)·고정 자막은 꼬리 없는 그림 — 그게 없으면 기본 검은 띠 */
    /* 11-02 망령 「스탠딩 일러 절반을 대사창이 가린다 — 모드를 켜면 대사 · 스탠딩을 좌우로 떼되 가운데를 비우고 서로 붙여서」:
     21:07 망령 「개인 보기 말고 방 토글로 — GM 줄 오른쪽 여백에」: 방 상태 rp.dsplit (GM 이 무대 아래 GM 줄 「◧ 좌우 분리」로 켜고 끔, 모두에게 같이).
     21:10 망령 「반반 나누지 말고 스탠딩 옆에 말풍선을 붙이는 정도 — 대신 이 모드에선 가운데 자리를 쓰지 말고 좌우를 조금 가깝게」:
     가운데 자리 스탠딩은 빈 쪽(왼쪽 먼저) 자리로 서고(ds-l · ds-r), 좌우 자리는 안쪽으로 조금. 말풍선은 말하는 스탠딩 그림 바로 옆에 (꼬리는 그 사람 쪽).
     좁은 화면(760px 미만) · 던전 탐사 중에는 쓰지 않는다 (CSS 도 막음) */
    const dsOn = !!r.dsplit && !(window.OM_DG_UI && window.OM_DG_UI.cur && window.OM_DG_UI.cur());
    const dsSide = (() => {
      const sk = !cap.text && lastChat ? speakerKey(lastChat) : '';
      const sl = sk ? SLOTS.find(x => slots[x] === sk) : '';
      return sl === 'right' ? 'r' : sl === 'center' ? (!slots.left ? 'l' : !slots.right ? 'r' : 'l') : 'l';
    })();
    {
      const stg0 = $('#rpstage', el);
      if (stg0) {
        stg0.classList.toggle('dsplit', dsOn);
        stg0.dataset.dside = dsSide;
      }
    }
    const bub = r.bubble || {};
    let skin = null;
    if (bub.on && dlgHtml) {
      const narr = !!cap.text || !lastChat || LF(lastChat.data || {}).narr;
      const DEF = bubbleDefault;
      if (narr) {
        skin = { v: 'c', src: bub.c || DEF('c') }; /* 10-23 망령: 인물이 친 지문은 그 인물이 선 쪽으로 조금 붙는다 */
        const sk = !cap.text && lastChat ? speakerKey(lastChat) : '';
        const sl = sk ? SLOTS.find(x => slots[x] === sk) : '';
        if (sl === 'left' || sl === 'right') skin.side = sl[0];
      } else {
        const sk = speakerKey(lastChat);
        const sl = sk ? SLOTS.find(x => slots[x] === sk) : '';
        const want = sl === 'right' ? 'r' : 'l';
        const alt = want === 'l' ? 'r' : 'l';
        /* 10-21 망령: 가운데(·무대 밖) 화자는 「꼬리 가운데」 그림이 있으면 그걸로 */
        /* 10-26 망령: 던전 탐사 중엔 HUD 때문에 좌우 대사칸이 좁아져 쓰기 어렵다 — 모두 가운데 대사칸 */ const inDg = !!(
          window.OM_DG_UI &&
          window.OM_DG_UI.cur &&
          window.OM_DG_UI.cur()
        );
        if (dsOn) {
          const w2 = dsSide;
          skin = bub[w2]
            ? { v: w2, src: bub[w2] }
            : bub[w2 === 'l' ? 'r' : 'l']
              ? { v: w2, src: bub[w2 === 'l' ? 'r' : 'l'], flip: 1 }
              : { v: w2, src: DEF('l'), flip: w2 === 'r' ? 1 : 0 };
        } /* 좌우 분리: 가운데 화자도 한쪽 꼬리 그림으로 */
        else if (inDg || (sl !== 'left' && sl !== 'right')) {
          skin = { v: 'm', src: bub.m || DEF('m') };
          if (inDg && (sl === 'left' || sl === 'right')) skin.at = sl;
        } /* 10-26 망령: 던전에선 가운데 말풍선 그림을 쓰되 자리는 말하는 사람 위로 (skin.at → 아래에서 스탠딩 가운데에 맞춘다) */ else if (bub[want])
          skin = { v: want, src: bub[want] };
        else if (bub[alt]) skin = { v: want, src: bub[alt], flip: 1 };
        else skin = { v: want, src: DEF('l'), flip: want === 'r' ? 1 : 0 };
        if (!dsOn && skin.v !== 'c' && skin.v !== 'm' && sl !== 'left' && sl !== 'right') skin.mid = 1;
      }
    }
    const dlg = $('#dlg', el);
    if (dlgHtml) {
      if (dlg.dataset.k !== dlgKey) {
        dlg.innerHTML = dlgHtml;
        dlg.dataset.k = dlgKey;
        dlg.classList.remove('pop');
        void dlg.offsetWidth;
        dlg.classList.add('pop');
        if (anim && !cap.text) dqType(dlg);
      }
      dlg.style.display = '';
    } else {
      dlg.style.display = 'none';
      dlg.dataset.k = '';
    }
    {
      let mo = dlg.querySelector('.dq-more');
      const n = cap.text ? 0 : DQ.q.length;
      if (n) {
        if (!mo) {
          mo = document.createElement('i');
          mo.className = 'dq-more';
          dlg.appendChild(mo);
        }
        mo.textContent = `+${n}줄`;
      } else if (mo) mo.remove();
    }
    dlg.onclick = () => {
      if (!cap.text) dqSkip(dlg);
    };
    dlg.classList.toggle('dqable', !cap.text && DQ.phase !== 'done');
    dlg.classList.toggle('skin', !!skin);
    for (const v of ['c', 'l', 'r', 'm']) dlg.classList.toggle('s' + v, !!skin && skin.v === v);
    dlg.classList.toggle('flip', !!(skin && skin.flip));
    dlg.classList.toggle('mid', !!(skin && skin.mid));
    dlg.classList.toggle('nl', !!(skin && skin.side === 'l'));
    dlg.classList.toggle('nr', !!(skin && skin.side === 'r'));
    dlg.style.setProperty('--bub', skin ? `url('${cssu(skin.src)}')` : '');
    bubStyle(dlg, stOf(bub.st));
    fitDlg(dlg);
    syncStands($('#stands', el), slots, manual);
    {
      const sb = $('#stands', el);
      if (sb) {
        const hasL = !!slots.left,
          hasR = !!slots.right;
        sb.querySelectorAll('.stand.center').forEach(c => {
          c.classList.toggle('ds-l', dsOn && !hasL);
          c.classList.toggle('ds-r', dsOn && hasL && !hasR);
        });
      }
    } /* 좌우 분리: 가운데 자리 → 빈 쪽 */
    try {
      if (window.OM_DG_UI) window.OM_DG_UI.rpSync($('#rpstage', el));
    } catch (e) {
      console.warn('dungeon', e);
    } /* 10-26: 던전 PT 칸 높이(--dlgh)가 rpSync 에서 정해진 뒤에 말풍선 자리를 잡는다 — 먼저 잡으면 PT 를 피하느라 왼쪽에 떴다가 다음 그리기에 오른쪽으로 튀었다 */
    {
      const sat = skin && skin.at;
      const stg = $('#rpstage', el);
      const pos = () => {
        const se = sat ? $('#stands', el).querySelector('.stand.' + sat) : null;
        if (se && stg && dlgHtml && se.offsetWidth) {
          const W = stg.clientWidth,
            w = dlg.offsetWidth || W * 0.42;
          const cx = se.offsetLeft + se.offsetWidth / 2;
          /* 왼쪽 HUD · 오른쪽 지도/PT 와 겹치는 높이면 그 사이로만 (이름표가 HUD 밑에 깔리던 것) */ let lo = W * 0.01,
            hi = W * 0.99;
          const sr = stg.getBoundingClientRect(),
            dr = dlg.getBoundingClientRect();
          const vo = e => {
            if (!e || !e.offsetWidth) return null;
            /* HUD 는 칸이 넘쳐 자식이 바깥으로 나오니 자식들까지 합쳐 본다 · 이름표가 상자 위로 솟으니 위로 40px 더 */ let L = 1e9,
              R = -1e9,
              T = 1e9,
              B = -1e9;
            for (const x of [e, ...e.children]) {
              if (!x.offsetWidth) continue;
              const q = x.getBoundingClientRect();
              L = Math.min(L, q.left);
              R = Math.max(R, q.right);
              T = Math.min(T, q.top);
              B = Math.max(B, q.bottom);
            }
            return B > dr.top - 18 && T < dr.bottom ? { left: L, right: R } : null;
          };
          const hr = vo(stg.querySelector(':scope>.dgrp-hud')),
            kr = vo(stg.querySelector(':scope>.dgrp-dock'));
          if (hr) lo = Math.max(lo, hr.right - sr.left + 8);
          if (kr) hi = Math.min(hi, kr.left - sr.left - 8);
          let x = cx - w / 2;
          if (hi - lo >= w) x = Math.max(lo, Math.min(hi - w, x));
          else x = Math.max(W * 0.01, Math.min(W * 0.99 - w, lo + (hi - lo - w) / 2));
          dlg.style.left = Math.round(x) + 'px';
          dlg.style.right = 'auto';
          return true;
        }
        if (!sat) {
          dlg.style.left = '';
          dlg.style.right = '';
        }
        return false;
      };
      if (!pos() && sat) {
        setTimeout(pos, 120);
        setTimeout(pos, 500);
        const im = $('#stands', el).querySelector('.stand.' + sat + ' img');
        if (im && !im.complete) im.addEventListener('load', pos, { once: true });
      }
    }
    /* 10-26 망령: 말풍선이 말하는 쪽 얼굴을 가렸다(사진 액자 · 세로가 짧은 카드 그림 모두). ① 말풍선을 맨 아래로 ② 액자 · 카드는 말풍선 위에 세움(위 버튼 줄 밑까지, 모자라면 조금 줄여서) ③ 무대가 낮아 위에 설 자리가 없으면 그림은 바닥에, 말풍선은 그 옆에 */ {
      const adj = () => {
        const stg = $('#rpstage', el),
          sb = $('#stands', el);
        if (!stg || !sb) return;
        if (dlg.hasAttribute('data-adj')) {
          dlg.style.bottom = '';
          dlg.style.top = '';
          if (dlg.getAttribute('data-adj') === 'x') {
            dlg.style.left = '';
            dlg.style.right = '';
          }
          dlg.removeAttribute('data-adj');
        }
        sb.querySelectorAll('.stand[data-adj-b]').forEach(x => {
          x.style.bottom = '';
          x.removeAttribute('data-adj-b');
        });
        sb.querySelectorAll('.stand img[data-adj-h]').forEach(x => {
          x.style.maxHeight = '';
          x.removeAttribute('data-adj-h');
        });
        const sp = sb.querySelector('.stand.on.portrait') || sb.querySelector('.stand.on');
        if (!sp || !dlgHtml || dlg.style.display === 'none' || !dlg.classList.contains('skin') || !dlg.offsetWidth) return;
        const im = sp.querySelector('img');
        if (!im) return;
        const S = stg.getBoundingClientRect();
        let D = dlg.getBoundingClientRect();
        let P = im.getBoundingClientRect();
        if (!P.height) return;
        /* 스탠딩은 크기를 절대 건드리지 않는다(832×1216 같은 전신 그림이 비율만 보고 카드로 몰려 줄어들었다) — 줄이고 올리는 건 사진 액자만 */ const short =
          sp.classList.contains('portrait');
        const h0 = P.height;
        const cur = parseFloat(getComputedStyle(sp).bottom) || 0;
        const T0 = (() => {
          let t = S.top;
          for (const e of stg.querySelectorAll(':scope>#rpbtns,:scope>.rpbtns,:scope>.stagetags')) {
            const q = e.getBoundingClientRect();
            if (q.height && q.left < P.right && q.right > P.left) t = Math.max(t, q.bottom);
          }
          return t;
        })();
        const setH = h => {
          h = Math.round(h);
          if (h < h0 - 1) {
            im.style.maxHeight = h + 'px';
            im.setAttribute('data-adj-h', '1');
          }
          P = im.getBoundingClientRect();
        };
        const putBottom = y => {
          sp.style.bottom = Math.round(cur + (P.bottom - y)) + 'px';
          sp.setAttribute('data-adj-b', '1');
          P = im.getBoundingClientRect();
        };
        const face = () => P.top + P.height * (short ? 0.62 : 0.32);
        const hit = () => D.left < P.right - 6 && D.right > P.left + 6 && D.top < face() && D.bottom > P.top + 4;
        const under = () => short && P.top < T0 - 2;
        if (!hit() && !under()) return;
        dlg.style.top = 'auto';
        dlg.style.bottom = '4px';
        dlg.setAttribute('data-adj', 'b');
        D = dlg.getBoundingClientRect();
        if (!hit() && !under()) return;
        if (short) {
          const roomV = D.top - 6 - T0;
          if (roomV >= Math.min(h0, 96)) {
            setH(Math.min(h0, roomV));
            putBottom(D.top - 6);
            return;
          }
          setH(Math.min(h0, S.bottom - 4 - T0));
          putBottom(S.bottom - 4);
        }
        const w = D.width,
          W = S.width,
          pl = P.left - S.left,
          pr = P.right - S.left,
          mid = (pl + pr) / 2;
        const rx = pr + 8,
          lx = pl - 8 - w;
        let x = null;
        if (mid < W / 2) {
          if (rx + w <= W - 4) x = rx;
          else if (lx >= 4) x = lx;
        } else {
          if (lx >= 4) x = lx;
          else if (rx + w <= W - 4) x = rx;
        }
        if (x == null) x = mid < W / 2 ? W - 4 - w : 4;
        dlg.style.left = Math.round(x) + 'px';
        dlg.style.right = 'auto';
        dlg.setAttribute('data-adj', 'x');
      };
      adj();
      setTimeout(adj, 160);
      setTimeout(adj, 600);
    }
    try {
      emoTick(qRow || lastChat);
    } catch (e) {
      console.warn('emo', e);
    }
    try {
      clueRp($('#rpstage', el));
    } catch (e) {
      console.warn('clue', e);
    }
    /* 11-02 좌우 분리: 말풍선을 말하는 스탠딩 그림 바로 옆에 붙인다 (그림이 늦게 뜨면 다시) */
    if (dsOn && dlgHtml) {
      const place = () => {
        const stg = $('#rpstage', el),
          sb = $('#stands', el);
        if (!stg || !sb || dlg.style.display === 'none' || innerWidth < 761) return;
        const sp = sb.querySelector('.stand.on:not(.out)');
        const im = sp && sp.querySelector('img');
        if (!im || !im.offsetWidth) return;
        const sr = stg.getBoundingClientRect(),
          r = im.getBoundingClientRect(),
          W = stg.clientWidth,
          w = dlg.offsetWidth;
        if (!w) return;
        const ov = W * 0.015;
        const left = (r.left + r.right) / 2 - sr.left < W / 2;
        let x = left ? r.right - sr.left - ov : r.left - sr.left + ov - w;
        x = Math.max(W * 0.01, Math.min(W * 0.99 - w, x));
        dlg.style.left = Math.round(x) + 'px';
        dlg.style.right = 'auto';
        dlg.setAttribute('data-ds', '1');
      };
      place();
      setTimeout(place, 160);
      const im = $('#stands', el).querySelector('.stand.on img');
      if (im && !im.complete) im.addEventListener('load', place, { once: true });
    } else if (dlg.hasAttribute('data-ds')) {
      dlg.removeAttribute('data-ds');
      if (!(skin && skin.at)) {
        dlg.style.left = '';
        dlg.style.right = '';
      }
    }
    /* 무대 아래: 칸마다 바뀐 것만 다시 그린다 — 대사 입력칸은 그대로 두어야 치는 중에 끊기지 않는다 (한글 조합·포커스 유지) */
    const barH = `${
      gm()
        ? spkBarHtml(speakers)
        : speakers.length > 1
          ? `<div class="spkbar">${speakers
              .map(x => {
                const c = x.key === 'me' ? charOf(ST.seat) : charOf(x.key);
                const av = c ? standSrc(c) || c.img : '';
                return spkChip(x.key, x.name, av, SPK.key === x.key || (!SPK.key && x.key === 'me'));
              })
              .join('')}<button class="spk add" data-rp="spkedit" title="고른 인물의 표정·스탠딩"><i>✎</i><span>표정</span></button></div>`
          : ''
    }`;
    const MD = MODES[SPK.mode] || MODES.auto;
    const inH = speakers.length
      ? `<div class="rpinput"><button type="button" class="spkpbtn" id="rpspk" title="누구로 말할지 — 눌러서 고르기 (찾기 · 배틀 중 · 최근 · 폴더)"></button><span id="rpexpbox" class="rpexpbox"></span>${window.OM_EMO ? window.OM_EMO.btnHtml() : ''}<button type="button" class="btn rpmode m-${SPK.mode}" id="rpmode" title="${esc(MD.tip)} — 누르면 자동 → 대사 → 지문">${MD.lb}</button><input type="text" id="rpline" placeholder="${esc(MD.ph)}" autocomplete="off"><button class="btn pri" id="rpsend">보내기</button></div><div class="small dim rphint">${gm() ? '그냥 치면 지문, "…" 「…」 로 감싸면 대사 · 고른 인물로 말하면 그 인물의 스탠딩이 선다 · 「@웃음 "대사"」처럼 @등록명으로 표정을 바꾸며 말한다' : '그냥 치면 지문, "…" 「…」 로 감싸면 대사 · 스탠딩 그림이 아직 없으면 시트 그림(초상)으로 선다 — 「표정」에서 전신 그림을 넣고, 「@웃음 "대사"」로 표정을 바꾸며 말한다'}</div>`
      : '<div class="small dim rphint">자리에 앉으면 여기서 대사를 칠 수 있다</div>';
    const under = $('#rpunder', el);
    if (!$('#rpu_in', under)) {
      under.innerHTML =
        '<div id="rpu_bar"></div><div class="rpfabbg" id="rpu_fabbg"></div><div id="rpu_in"></div><div id="rpu_fold"></div><div id="rpu_me"></div>';
      bindSpkPop(under);
      bindSpkWheel(under);
    }
    const setH = (id, h) => {
      const bx = $('#' + id, under);
      if (bx._h === h) return false;
      bx.innerHTML = h;
      bx._h = h;
      return true;
    };
    const hadFocus = !!(document.activeElement && document.activeElement.id === 'rpline');
    setH('rpu_bar', barH);
    const inNew = setH('rpu_in', inH);
    if (inNew && hadFocus) SPK.focus = true;
    setH('rpu_me', meBarHtml());
    setH('rpu_fold', gm() ? spkFoldRowHtml(speakers) : '');
    {
      const sb = $('.rpspkbtn', el);
      if (sb) sb.style.display = $('#rpu_bar', under).innerHTML.trim() ? '' : 'none';
    }
    {
      const s = $('#rpspk', el);
      if (s) spkBtnFill(s, curSpk(speakers));
    }
    const bindRp = root =>
      root.querySelectorAll('[data-rp]').forEach(
        b =>
          (b.onclick = e => {
            if (b.dataset.rp === 'spktools') {
              e.stopPropagation();
              spkToolsToggle();
              return;
            }
            if (b.dataset.rp === 'spkpop') {
              e.stopPropagation();
              $('#rpunder', el).classList.toggle('spkpop');
              return;
            }
            if (b.dataset.rp === 'mdet') {
              e.stopPropagation();
              if (window.OM_RPMON) window.OM_RPMON.open(b.dataset.mid);
              return;
            }
            if (b.dataset.rp === 'comp') {
              e.stopPropagation();
              const t = meTrainer();
              const K = window.OM_SKILL_UI;
              if (t && K && K.setComp) K.setComp(t.id, b.dataset.mid);
              return;
            }
            if (b.dataset.rp === 'mon') {
              const ST = A().ST;
              const bm = ((ST.state.battle || {}).mons || {})[b.dataset.mid];
              if (bm) return A().openMon(b.dataset.mid);
              const m = ((ST.state.roster || {}).mons || {})[b.dataset.mid];
              if (m && window.OM_SHEET_UI) {
                window.OM_SHEET_UI.UI.tid = m.tid;
                window.OM_SHEET_UI.UI.mid = m.id;
                window.OM_SHEET_UI.UI.tab = 'poke';
                A().view = 'sheet';
                A().renderScene();
              }
              return;
            }
            act(b.dataset.rp);
          })
      );
    bindRp(el);
    {
      const sl = document.getElementById('prpslot');
      if (sl && sl._bound !== sl._h) {
        sl._bound = sl._h;
        bindRp(sl);
        const gw = document.getElementById('prpgm');
        if (gw) bindRp(gw);
      }
    }
    const refreshMeBar = () => {
      const old = el.querySelector('.mebar');
      if (!old) return;
      const tmp = document.createElement('div');
      tmp.innerHTML = meBarHtml();
      const nw = tmp.firstElementChild;
      if (nw) {
        old.replaceWith(nw);
        bindRp(nw);
      }
    };
    const spk = $('#rpspk', el);
    if (spk)
      spk.onclick = () =>
        openSpkPick(spk, {
          cur: curSpk(speakers),
          onPick: k => {
            SPK.key = k;
            pushRecent(k);
            spkBtnFill(spk, k);
            el.querySelectorAll('.spk[data-spk]').forEach(b => b.classList.toggle('on', b.dataset.spk === SPK.key));
            refreshMeBar();
            refreshExp(el);
            const inp = $('#rpline', el);
            if (inp) inp.focus();
          }
        });
    el.querySelectorAll('.spk[data-spk]').forEach(
      b =>
        (b.onclick = () => {
          SPK.key = b.dataset.spk;
          pushRecent(SPK.key);
          if (spk) spkBtnFill(spk, SPK.key);
          el.querySelectorAll('.spk[data-spk]').forEach(x => x.classList.toggle('on', x === b));
          refreshMeBar();
          refreshExp(el);
          const inp = $('#rpline', el);
          if (inp) inp.focus();
        })
    );
    {
      const mb = $('#rpmode', el);
      if (mb)
        mb.onclick = () => {
          const ks = Object.keys(MODES);
          SPK.mode = ks[(ks.indexOf(SPK.mode) + 1) % ks.length];
          try {
            localStorage.setItem('om_rpmode', SPK.mode);
          } catch (e) {}
          SPK.focus = true;
          A().renderScene();
          A().toast(MODES[SPK.mode].tip);
        };
    }
    refreshExp(el);
    if (window.OM_EMO) window.OM_EMO.bind($('#rpemo', el), emoNow);
    el.querySelectorAll('.spk[data-fold]').forEach(
      b =>
        (b.onclick = () => {
          const id = b.dataset.fold,
            i = SPK.fo.indexOf(id);
          if (i >= 0) SPK.fo.splice(i, 1);
          else {
            SPK.fo.push(id);
            if (SPK.fo.length > 3) SPK.fo.shift();
          }
          A().renderScene();
        })
    );
    el.querySelectorAll('[data-fclose]').forEach(
      fc =>
        (fc.onclick = () => {
          SPK.fo = SPK.fo.filter(x => x !== fc.dataset.fclose);
          A().renderScene();
        })
    );
    bindSpkDrag(el);
    const inp = $('#rpline', el);
    if (inp && inNew) {
      inp.value = SPK.draft || '';
      inp.oninput = () => {
        SPK.draft = inp.value;
        typingPing();
      };
      inp.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) sendLine();
      };
      $('#rpsend', el).onclick = sendLine;
      acBind(inp, () => speakerChar());
    }
    if (inp && SPK.focus) {
      inp.focus();
      SPK.focus = false;
    }
    bindMap(el);
    tickBanner();
    syncBgm();
    scheduleExpire();
    drawTyping();
  }
  /* 스탠딩 DOM 을 키로 맞춘다: 새로 선 것만 등장 애니메이션, 자리 바뀜·표정 바뀜은 제자리에서 */
  /* 스탠딩 크기 (인물마다 standScale %, 10-23 망령) — 발밑 기준으로 키우고 줄인다 */
  function standTf(img, flip, scale) {
    const k = scale && +scale !== 100 ? +scale / 100 : 1;
    img.dataset.k = k;
    img.dataset.fl = flip ? 1 : 0;
    {
      const bu = img.closest('.stand.bust');
      img.style.transformOrigin = bu ? `50% ${bu.style.getPropertyValue('--waist') || 52}%` : '50% 100%';
    }
    standPut(img, k);
    if (!img.complete) img.addEventListener('load', () => standFit(img), { once: true });
    requestAnimationFrame(() => standFit(img));
  }
  function standPut(img, k) {
    img.style.transform = (img.dataset.fl === '1' ? 'scaleX(-1) ' : '') + (k !== 1 ? `scale(${k})` : '');
  }
  /* 10-23 망령: 키운 스탠딩(인물 크기 × 내 설정 스탠딩 크기)이 무대 위로 넘치면 넘치지 않을 만큼만 키운다 (발밑 기준이라 머리가 잘리던 것) */
  function standFit(img) {
    const ch = img.closest('.stand');
    if (!ch || !img.isConnected || !img.offsetHeight || ch.classList.contains('portrait')) return;
    if (ch.classList.contains('bust')) {
      img.style.transformOrigin = `50% ${ch.style.getPropertyValue('--waist') || 52}%`;
      return;
    } /* 상반신: 허리를 축으로 키운다 (무대 밑은 잘림) */
    const k = +img.dataset.k || 1,
      g = parseFloat(getComputedStyle(img).scale) || 1,
      room = img.getBoundingClientRect().bottom - ch.getBoundingClientRect().top;
    const kk = Math.min(k, room / (img.offsetHeight * g));
    standPut(img, Math.abs(kk - 1) < 0.005 ? 1 : kk);
  }
  addEventListener('resize', () => {
    clearTimeout(standFit.t);
    standFit.t = setTimeout(() => document.querySelectorAll('#stands .stand img').forEach(standFit), 120);
  });
  function syncStands(box, slots, manual) {
    const want = {};
    const pr = dqRow(),
      pk = pr ? speakerKey(pr) : '',
      psx = pr && pr.data ? pr.data.sx : null;
    for (const s of SLOTS) {
      let c = charOf(slots[s]);
      if (c && c.key === pk && sxOk(c, psx)) c = Object.assign({}, c, { active: +psx });
      /* 큐에서 찍는 줄은 보낼 때의 표정으로 */ const src = standSrc(c);
      if (c && src)
        want[s] = {
          key: c.key,
          src,
          name: c.name,
          point: standPoint(c),
          waist: standWaist(c),
          kind: standKind(c),
          scale: +c.scale || 0,
          flip: !!(manual[s] || {}).flip,
          on: ((dqRow() ? speakerKey(dqRow()) : '') || STAGE.active) === c.key || !STAGE.active
        };
    }
    [...box.children].forEach(ch => {
      const s = ch.dataset.slot;
      if (!want[s] || want[s].key !== ch.dataset.key) {
        ch.classList.add('out');
        setTimeout(() => ch.remove(), 350);
      }
    });
    for (const s of SLOTS) {
      const w = want[s];
      if (!w) continue;
      let ch = [...box.children].find(x => x.dataset.slot === s && x.dataset.key === w.key && !x.classList.contains('out'));
      if (!ch) {
        ch = document.createElement('div');
        ch.dataset.slot = s;
        ch.dataset.key = w.key;
        ch.className = `stand ${s} in`;
        ch.innerHTML = `<img alt=""><div class="stname"></div>`;
        box.appendChild(ch);
      }
      const img = ch.querySelector('img');
      if (img.getAttribute('src') !== w.src) {
        img.src = w.src;
        ch.classList.remove('portrait');
        img.onload = () => {
          const k = ch.dataset.kind || (img.naturalHeight / Math.max(1, img.naturalWidth) < 1.45 ? 'portrait' : 'stand');
          ch.classList.toggle('portrait', k === 'portrait');
        };
      }
      ch.dataset.kind = w.kind || '';
      if (w.kind) ch.classList.toggle('portrait', w.kind === 'portrait');
      else if (img.complete && img.naturalWidth) ch.classList.toggle('portrait', img.naturalHeight / img.naturalWidth < 1.45);
      {
        const bu = !!w.waist && !ch.classList.contains('portrait');
        ch.classList.toggle('bust', bu);
        ch.style.setProperty('--waist', bu ? w.waist : '');
      }
      standTf(img, w.flip, w.scale);
      ch.style.marginBottom = ch.classList.contains('portrait') || ch.classList.contains('bust') ? '' : -w.point + 'px';
      ch.querySelector('.stname').textContent = w.name;
      ch.classList.toggle('on', w.on);
      ch.classList.toggle('off', !w.on);
    }
  }
