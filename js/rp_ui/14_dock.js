  /* ── 조각 14_dock.js — 아래 띠 · 끝 ── */
  /* ----- 아래 띠: 내 캐릭터 · 굴림(스킬 체크) · 폰 · 대화(장면 등장) · 소지 포켓몬 현황 ----- */
  /* 12-14 망령 「아컴호러는 괜찮은지 살펴봐」: 아컴호러 방의 내 캐릭터 = 조사자(자리 PL 은 내 자리, GM 은 지금 화자가 조사자일 때) — 이름 · 초상 · 체력 · 정신력 · 자원 · 단서(망캄호러 room/web.js meInfo).
     포켓몬 부상 · 지침 · 스킬 체크 · 소지 포켓몬은 안 보인다. 조사자가 아니면 null */
  /* 01-03 카미가카리 방도 같은 띠 — 표 = rp.sys → [meInfo 를 가진 모듈, 사람을 부르는 말, 굴림 단추 설명] */
  const SYS_ME = {
    mkh: ['OM_MKH_UI', '조사자', '탁자에서 판정 고르기'],
    kg: ['OM_KG_UI', '캐릭터', '판정 고르기']
  };
  function sysMe() {
    const module = window[SYS_ME[R().sys][0]];
    if (!module || !module.meInfo) return null;
    const ST = A().ST;
    const key = ST.role === 'seat' ? ST.seat : gm() ? ST.chatAs : '';
    return key ? module.meInfo(key) : null;
  }
  function sysMeBar() {
    const me = sysMe();
    const [, word, rollHint] = SYS_ME[R().sys];
    const who = me
      ? `<div class="meid"><i class="ph-av" style="${me.image ? `background-image:url('${cssu(me.image)}')` : ''}"></i><div><b>${esc(me.name)}</b><small>${esc(me.status)}</small></div></div>`
      : `<div class="meid"><div><b>${gm() ? 'GM' : esc(A().ST.name || '')}</b><small>${gm() ? `화자로 ${word}를 고르면 여기 선다` : '자리 없음'}</small></div></div>`;
    return `<div class="mebar mkhbar">${who}${window.OM_CTIMER && window.OM_CTIMER.slotHtml ? window.OM_CTIMER.slotHtml() : ''}<div class="mebtns"><button class="btn sm" data-rp="roll" title="${rollHint}">🎲 굴림</button><button class="btn sm" data-rp="phone" title="휴대폰">📱 폰</button><button class="btn sm ghost" data-rp="talk" title="${me ? esc(me.name) + ' (으)로 말하기' : '대사 입력'}">💬 대화</button>${gm() ? `<button class="btn sm ghost" data-rp="notice" title="공지 띄우기 (GM 콘솔 「공지」)">📢 공지</button><button class="btn sm ghost ${mapOpen ? 'on' : ''}" data-rp="map" title="지도 펴기 / 접기">🗺 지도</button><button class="btn sm ghost ${R().clue ? 'on' : ''}" data-rp="cluebox" title="단서 보관함 — 보낸 단서 전체">🔍 단서</button>` : ''}</div></div>`;
  }
  function meTrainer() {
    const ST = A().ST;
    const T = (ST.state.roster || {}).trainers || {};
    if (ST.role === 'seat') return T[ST.seat] || null;
    if (gm()) {
      const c = speakerChar();
      if (c && c.kind === 'pc') return T[c.id] || null;
      if (c && c.kind === 'pm') {
        const m = ((ST.state.roster || {}).mons || {})[c.id];
        return m ? T[m.tid] || null : null;
      }
    }
    return null;
  }
  /* 10-24 망령: 아래 띠 오른쪽 빈 곳에 지금 제시된 스킬 체크 — 상황 · 자질 · 목표와 대상별 결과. 누르면 스킬 체크 창 */
  function meCheck(O) {
    if (!O) return '';
    const ST = A().ST;
    const T = (ST.state.roster || {}).trainers || {};
    const R = (ST.state.skill || {}).res || {};
    const RES = [
      '실패',
      '실패',
      '성공',
      '성공',
      '대성공'
    ]; /* 10-29 스킬 체크 v4 결과 이름 (skill_ui RES 와 같게 — 예전 「대실패 · 대가」 이름이 남아 있었다) */
    const ids = (O.ids || []).filter(id => T[id]);
    const done = ids.filter(id => R[id] && R[id].offerId === O.id);
    const mine = ST.role === 'seat' && ids.includes(ST.seat) && !done.includes(ST.seat);
    const chip = id => {
      const r = R[id] && R[id].offerId === O.id ? R[id] : null;
      return `<span class="mck mk-${r ? [1, 1, 3, 3, 4][r.ri] : 'w'}${ST.role === 'seat' && id === ST.seat ? ' self' : ''}" title="${esc(T[id].name)} — ${r ? RES[r.ri] : '아직 안 굴림'}"><b>${esc(T[id].name)}</b>${r ? `<em>${RES[r.ri]}</em>` : ''}</span>`;
    };
    /* 10-29 망령 「대기 칸도 일렬이 아니라 위아래를 다 쓰는 사각형으로」: 4줄까지 세로로 채우고 열을 늘린다 (9명 3×3 · 13명 4×4) */
    const cols = Math.max(1, Math.ceil(ids.length / 4));
    return `<div class="mecheck ${mine ? 'me' : ''}" data-rp="roll" title="스킬 체크 창 열기"><div class="mcq"><small>스킬 체크${mine ? ' · <b>내 차례</b>' : ''} · ${done.length}/${ids.length}</small><b>${esc(O.label || '판정')}</b><span>${esc(O.stat || '')}${O.mode === 'inou' ? ' · 이능' : ''} · 목표 ${esc(O.target)}${O.npc ? ' · 대항 ' + esc(O.npc) : ''}</span></div><div class="mcks" style="--mc:${cols}">${ids.map(chip).join('')}</div></div>`;
  }
  /* 10-29 망령 「늘린 공간으로 파티 현황을 더 보기 좋게」: 포켓몬 한 체 = 가로 카드 (그림 · 이름 · HP 막대 · HP 숫자 · 상태 · 동행/상세).
    배틀 밖 HP · 상태는 시트 값(sheetHp · sheetStates — 상세 창 · 던전 · 휴식이 고치는 칸), 배틀 중이면 배틀 값 */
  const stKo = k => ((((window.OM_DB || {}).states || {}).st || {})[k] || {}).ko || k;
  function memonHtml(m, b, comp) {
    let cur, max, sts;
    if (b) {
      max = Math.max(1, b.hp.max);
      cur = Math.max(0, b.hp.cur);
      sts = b.states || {};
    } else {
      max = Math.max(1, (m.hp && m.hp.max) || (m.stats || [])[0] || 1);
      sts = m.sheetStates || {};
      cur = sts.Dead ? 0 : m.sheetHp == null ? max : Math.max(0, Math.min(max, +m.sheetHp || 0));
    }
    const ko = cur <= 0,
      pct = ko ? 0 : Math.max(1, Math.min(100, Math.round((cur / max) * 100)));
    const st = Object.keys(sts).filter(k => k !== 'Dead' && sts[k]);
    const ent = b && b.entry ? String(b.entry).toUpperCase() : '';
    return `<div class="memon ${ko ? 'ko' : ''} ${comp ? 'comp' : ''}" title="${esc(m.name)} HP ${cur}/${max}${st.length ? ' · ' + esc(st.map(stKo).join(' ')) : ''}${ent ? ' · 무대 ' + ent : ''}${comp ? ' · 동행' : ''}"><i data-rp="comp" data-mid="${m.id}" title="${comp ? '동행 중 — 눌러서 빼기' : '눌러서 동행으로 지정 (스킬 체크에 함께 굴린다)'}" style="${m.image ? `background-image:url('${cssu(m.image)}')` : ''}">${ent ? `<u>${esc(ent)}</u>` : ''}${comp ? '<u class="cp">동행</u>' : ''}</i><div class="mei"><small>${esc(m.name)}</small><div class="mhp ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><b style="width:${pct}%"></b></div><div class="meft"><span class="mhpt">${ko ? '빈사' : cur + '/' + max}${st.length ? ` <s>${esc(st.map(stKo).join(' '))}</s>` : ''}</span><span class="mepills"><em class="medet" data-rp="mdet" data-mid="${m.id}" title="상세 — 데이터 · 능력 변화 · 대미지 · 효과 출력">상세</em></span></div></div></div>`;
  }
  const DICE_TTL = 20000;
  function meBarHtml() {
    const ST = A().ST;
    if (!ST.role) return '';
    if (SYS_ME[R().sys]) return sysMeBar();
    const t = meTrainer();
    const K = window.OM_SKILL_UI;
    const k = t && K ? K.tsk(t.id) : {};
    const O = K && (ST.state.skill || {}).offer;
    const pend = K && K.pending();
    const mons = t ? Object.values((ST.state.roster || {}).mons || {}).filter(m => m.tid === t.id) : [];
    const bm = (ST.state.battle || {}).mons || {};
    /* 10-30 망령 「굴림 결과는 시간 지나면 내려가도록 — 언제까지 띄워 놓네」: 마지막 굴림은 DICE_TTL 동안만 보이고, 남은 시간 뒤에 스르륵 사라진다 */
    const lastDice0 = [...(ST.log || [])].reverse().find(r => r.kind === 'dice');
    const diceLeft = lastDice0 ? DICE_TTL - (Date.now() - (Date.parse(lastDice0.at) || 0)) : 0;
    const lastDice = diceLeft > 0 ? lastDice0 : null;
    return `<div class="mebar${R().sys === 'sg' ? ' sgbar' : ''}">${t ? `<div class="meid"><i class="ph-av" style="${t.image ? `background-image:url('${cssu(t.image)}')` : ''}"></i><div><b>${esc(t.name)}</b><small>${k.inj >= 3 ? '<span class="bad">빈사</span>' : k.inj >= 2 ? '<span class="bad">중상</span>' : k.inj === 1 ? '<span class="bad">부상</span>' : '건강'}${k.tired && k.tired.length ? ' · 지침 ' + k.tired.length : ''}${O && (O.ids || []).includes(t.id) ? ' · <span class="warn">체크 대기</span>' : ''}</small></div></div>` : `<div class="meid"><div><b>${gm() ? 'GM' : esc(ST.name || '')}</b><small>${gm() ? '화자로 PC 를 고르면 그 캐릭터가 여기 선다' : '자리 없음'}</small></div></div>`}
   ${window.OM_CTIMER && window.OM_CTIMER.slotHtml ? window.OM_CTIMER.slotHtml() : ''}<div class="mebtns"><button class="btn sm ${pend ? 'pri' : ''}" data-rp="roll" title="스킬 체크 창">🎲 굴림${pend ? ' !' : ''}</button><button class="btn sm" data-rp="phone" title="휴대폰">📱 폰</button><button class="btn sm ghost" data-rp="talk" title="${t ? t.name + ' (으)로 말하기 — 무대에 선다' : '대사 입력'}">💬 대화</button>${gm() ? `<button class="btn sm ghost" data-rp="notice" title="공지 띄우기 (GM 콘솔 「공지」)">📢 공지</button><button class="btn sm ghost ${mapOpen ? 'on' : ''}" data-rp="map" title="지도 펴기 / 접기">🗺 지도</button><button class="btn sm ghost ${R().clue ? 'on' : ''}" data-rp="cluebox" title="단서 보관함 — 보낸 단서 전체 (새 단서 카드는 보관함 · GM 콘솔 「연출」에서)">🔍 단서</button>` : ''}</div>
   ${gm() ? `<label class="medsplit ${R().dsplit ? 'on' : ''}" title="방 전체 — 켜면 모두의 무대에서 대사 상자를 말하는 사람 스탠딩 반대쪽으로 떼어 일러를 가리지 않는다 (좁은 화면 · 던전은 그대로)"><input type="checkbox" data-rp="dsplit" ${R().dsplit ? 'checked' : ''}><i aria-hidden="true"></i><span><b>◧ 좌우 분리</b><small>스탠딩 다 보이기 · 방 전체</small></span></label>` : ''}
   ${meCheck(O)}
   <div class="memons">${mons.map(m => memonHtml(m, bm[m.id], !!(t && K && (K.tsk(t.id).comp || []).includes(m.id)))).join('')}</div>
   ${
     lastDice
       ? `<div class="melast" style="--left:${Math.round(diceLeft)}ms" title="${esc(lastDice.data.t || '')}">🎲 ${esc(
           (lastDice.who || '') +
             ' · ' +
             String(lastDice.data.t || '')
               .split('\n')
               .slice(-2)
               .join(' · ')
         )}</div>`
       : ''
   }</div>`;
  }
  /* ----- 잡담 서랍 (10-24 벨벳 참고) -----
    휴대폰처럼 옆 채팅창이 안 보이는 화면에서, 무대 오른쪽 끝 「잡담」 세로 탭을 누르면 잡담만 담긴 서랍이 미끄러져 나온다.
    채팅 탭으로 넘어가지 않고 무대를 보면서 「밥 먹고 옴」을 주고받는 용도. 보내기는 채팅창의 잡담 탭 보내기를 그대로 빌려 쓴다
    (/r 주사위 · 채팅 꾸미기 · GM 닉 같은 규칙이 한곳에만 있게). 옆 채팅창이 보이는 PC 화면에선 탭을 숨긴다 */
  const OOC = { open: false, seen: -1, room: '', key: '' };
  function oocRows() {
    const ST = A().ST;
    const cut = +(ST.state.rp || {}).logClearAt || 0;
    return (ST.log || []).filter(r => r.id > cut && r.data && r.data.ch === 'ooc' && (r.kind === 'chat' || r.kind === 'dice'));
  }
  function sideShown() {
    const s = document.getElementById('side');
    return !!(s && s.offsetWidth > 0 && getComputedStyle(s).display !== 'none');
  }
  function oocEl() {
    let d = document.getElementById('oocdr');
    if (d) return d;
    d = document.createElement('div');
    d.id = 'oocdr';
    d.className = 'oocdr';
    d.setAttribute('aria-hidden', 'true');
    d.innerHTML = `<div class="oochd"><b>💬 잡담</b><small>세션 로그 · 무대에 안 남는 이야기</small><span class="sp"></span><button class="btn xs ghost" data-oc="x" title="닫기">✕</button></div><div class="ooclog" id="ooclog"></div><div class="oocin"><input type="text" id="oocIn" autocomplete="off" placeholder="잡담 · /r 1d100"><button class="btn pri" id="oocSend">보내기</button></div>`;
    document.body.appendChild(d);
    d.querySelector('[data-oc="x"]').onclick = () => oocOpen(false);
    $('#oocSend', d).onclick = oocSend;
    $('#oocIn', d).onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        oocSend();
      } else if (e.key === 'Escape') oocOpen(false);
    };
    return d;
  }
  function oocOpen(on) {
    OOC.open = !!on;
    const d = oocEl();
    d.classList.toggle('on', OOC.open);
    d.setAttribute('aria-hidden', OOC.open ? 'false' : 'true');
    OOC.key = '';
    oocTick();
    if (OOC.open) {
      const i = $('#oocIn', d);
      if (i && A().ST.role && !matchMedia('(hover:none)').matches) i.focus({ preventScroll: true });
    }
  }
  function oocSend() {
    const d = oocEl();
    const inp = $('#oocIn', d);
    const t = inp.value.trim();
    if (!t) return;
    const ci = $('#chatIn'),
      tabs = $('#ctabs'),
      send = $('#chatSend');
    if (!ci || !tabs || !send || !A().ST.role) return A().toast('자리에 앉아야 말할 수 있다');
    const prev = ((tabs.querySelector('[data-ch].on') || {}).dataset || {}).ch || 's';
    const talkWas = window.OM_TALK ? window.OM_TALK.cur() : '';
    const keep = ci.value;
    const to = tabs.querySelector('[data-ch="o"]');
    if (!to) return;
    /* sendChat 은 첫 await 전에 채널을 읽어 두므로, 잡담 탭으로 잠깐 돌려 보내고 바로 원래 탭으로 */
    to.click();
    ci.value = t;
    send.click();
    ci.value = keep;
    if (prev !== 'o') {
      const b = tabs.querySelector(`[data-ch="${prev}"]`);
      if (b) b.click();
    }
    if (talkWas) window.OM_TALK.show(talkWas);
    inp.value = '';
    inp.focus();
  }
  function oocTick() {
    const ST = A().ST;
    if (OOC.room !== ST.room) {
      OOC.room = ST.room;
      const r = oocRows();
      OOC.seen = r.length ? r[r.length - 1].id : 0;
      OOC.key = '';
    }
    const stage = document.getElementById('rpstage');
    const show = !!(
      ST.room &&
      stage &&
      stage.isConnected &&
      A().view === 'rp' &&
      !sideShown() &&
      !matchMedia('(max-width:760px)').matches
    ); /* 11-04: 휴대폰은 배틀과 같은 채팅 서랍(app.js bchTick)을 쓴다 — 잡담만 서랍은 그보다 넓은 화면에서만 */
    let tab = document.getElementById('ooctab');
    if (show && !tab) {
      tab = document.createElement('button');
      tab.id = 'ooctab';
      tab.className = 'ooctab';
      tab.title = '잡담 서랍';
      tab.onclick = () => oocOpen(!OOC.open);
    }
    if (show && tab.parentNode !== stage) stage.appendChild(tab);
    if (!show) {
      if (tab) tab.remove();
      if (OOC.open) {
        OOC.open = false;
        const d = document.getElementById('oocdr');
        if (d) d.classList.remove('on');
      }
      return;
    }
    const rows = oocRows();
    const last = rows.length ? rows[rows.length - 1].id : 0;
    if (OOC.open) OOC.seen = Math.max(OOC.seen, last);
    const unread = rows.filter(r => r.id > OOC.seen && !A().isMineLog(r)).length;
    const th = `<span>잡담</span>${unread ? `<em>${unread > 9 ? '9+' : unread}</em>` : ''}`;
    if (tab._h !== th) {
      tab.innerHTML = th;
      tab._h = th;
    }
    tab.classList.toggle('on', OOC.open);
    tab.classList.toggle('new', !!unread);
    if (!OOC.open) return;
    const d = oocEl();
    const box = $('#ooclog', d);
    const key = ST.room + '|' + last + '|' + rows.length;
    if (OOC.key === key) return;
    OOC.key = key;
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.innerHTML = rows.length
      ? rows
          .slice(-60)
          .map(r => {
            const dd = r.data || {};
            const mine = A().isMineLog(r);
            const nm = dd.gmn || r.who || '';
            const tm = (() => {
              const x = new Date(r.at);
              return isNaN(x) ? '' : String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0');
            })();
            const body = r.kind === 'dice' ? `🎲 ${esc(dd.t || '')}` : dd.img ? `<img src="${esc(dd.img)}" alt="" loading="lazy">` : esc(dd.t || '');
            return `<div class="oor ${mine ? 'me' : ''} ${r.kind === 'dice' ? 'dice' : ''}"><div class="oorm"><b>${esc(nm)}</b><time>${tm}</time></div><div class="oorb">${body}</div></div>`;
          })
          .join('')
      : '<div class="oornone">아직 잡담이 없어. 여기서 한 말은 세션 로그 · 무대에 나오지 않아.</div>';
    if (near || box._first !== ST.room) {
      box.scrollTop = box.scrollHeight;
      box._first = ST.room;
    }
    const inp = $('#oocIn', d);
    if (inp) {
      inp.disabled = !ST.role;
      inp.placeholder = ST.role ? '잡담 · /r 1d100' : '자리에 앉으면 말할 수 있다';
    }
  }
  addEventListener('resize', () => {
    try {
      oocTick();
    } catch (e) {}
  });
  /* 11-03 감우 (검토 20-14): 단축키 — GM 만, 칸에 치는 중 · 창이 떠 있을 때는 무시. B = 배경 창, / = 채팅 입력칸.
    prefs_ui 의 등록 표 window.OM_KEYS.add({id,label,key,grp:'r',run}) 에 넣는다(한 번만 · grp 'r' = RP 화면에서만 · 입력칸 포커스는 표가 거른다 · run 이 false 를 돌려주면 preventDefault 안 함).
    표의 일반 묶음에 같은 키가 이미 있으면(예: '/' = chat) 그쪽이 먼저 받으니 겹쳐 넣지 않는다. 표가 없으면(prefs_ui 가 빠졌을 때) 여기 keydown 이 직접 본다 — 표가 있으면 이 fallback 은 꺼진다 */
  const KEYS = [
    {
      id: 'rBg',
      key: 'b',
      label: '배경 창 (GM)',
      gm: true,
      fn: () => {
        QB.con = false;
        quickBg();
      }
    },
    {
      id: 'rChat',
      key: '/',
      label: '채팅 입력칸으로 (GM)',
      gm: true,
      fn: () => {
        const c = document.getElementById('chatIn');
        if (c) {
          c.focus();
          c.scrollIntoView && c.scrollIntoView({ block: 'nearest' });
        }
      }
    }
  ];
  const keyFree = e => {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return false;
    return !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('.modalbg');
  };
  const keyOk = () => {
    const Ap = A();
    return !!(Ap && Ap.ST && Ap.ST.room) && gm();
  };
  let keysReg = false;
  function regKeys() {
    if (keysReg) return true;
    const K = window.OM_KEYS;
    if (!K || typeof K.add !== 'function') return false;
    keysReg = true;
    let taken = [];
    try {
      taken = (K.list ? K.list() : []).filter(x => !x.grp).map(x => x.key);
    } catch (e) {}
    for (const k of KEYS) {
      if (taken.includes(k.key)) continue;
      try {
        K.add({
          id: k.id,
          label: k.label,
          key: k.key,
          grp: 'r',
          run: () => {
            if (!keyOk() || document.querySelector('.modalbg')) return false;
            k.fn();
            return true;
          }
        });
      } catch (e) {
        console.warn('OM_KEYS', e);
      }
    }
    return true;
  }
  setTimeout(regKeys, 0);
  document.addEventListener('keydown', e => {
    if (regKeys()) return;
    if (!keyFree(e) || !keyOk()) return;
    const key = (e.key || '').toLowerCase();
    const k = KEYS.find(x => x.key === key);
    if (!k) return;
    e.preventDefault();
    k.fn();
  });
  return {
    fireNotice,
    noticeSe,
    acBind,
    acCharOf,
    linePrep,
    splitMixed,
    toneOf,
    psClear,
    bgmSlot,
    onClueEv,
    openClueBox,
    stageEnter,
    bspkHtml,
    bspkBind,
    bsayToggleHtml,
    setSpeaker: bspkSet,
    openSpkPick,
    spkBtnFill,
    spkInfo,
    pushRecent,
    curSpk,
    battleSay,
    bsayPlace,
    bsayClear,
    bsayToggle,
    speakAs,
    bsayEmote,
    standsOfKey,
    standSetKey,
    emoteKey,
    bsayOn,
    typingHtml,
    autoFolder,
    bgmMuted,
    seUrlOf: seUrl,
    render,
    allSpeakers,
    onChat,
    feedLog,
    onState,
    onTyping,
    onTypingStop,
    typingPing,
    typingStop,
    drawTyping,
    mapData: mapS,
    openConsole,
    openStands,
    nobleFire,
    openPeople,
    setMyStand,
    charOf,
    playSe,
    setVolume,
    bgmWidgetHtml,
    bindBgmWidget,
    gmKeyOf,
    imgOfKey: k => {
      if (k === 'gm') return gmImg();
      const c = charOf(k);
      return c ? c.img || standSrc(c) : '';
    },
    curSpeaker: () => {
      const ST = A().ST;
      const c = speakerChar();
      if (c) return { key: c.key, name: c.name, img: c.img || standSrc(c) };
      return gm() ? { key: 'gm', name: 'GM', img: myGmImg() } : { key: 'me', name: ST.name || '', img: '' };
    }
  };
})();
