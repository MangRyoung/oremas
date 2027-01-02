  /* ── 조각 12_battle_stand.js — 배틀 화면 스탠딩 ── */
  /* ----- 10-25 망령: 배틀 화면에서 채팅(세션)을 치면, 말한 사람 진영 쪽에 스탠딩 + 말풍선이 잠깐 뜬다 -----
    진영: 포켓몬은 배틀 칸의 side, 트레이너 · 인물은 배틀 트레이너 이름으로 찾는다. 배틀에 없는 사람 · GM 나레이션은 가운데 위. 화면에만 그리는 연출이라 저장하지 않는다 */
  const BSAY = { el: null, t: {} };
  function bsayKey(row) {
    const d = row.data || {};
    const ST = A().ST;
    if (d.k) return d.k === 'me' ? d.from || ST.seat || '' : d.k;
    if (d.as) {
      const t = Object.values((ST.state.roster || {}).trainers || {}).find(x => x.name === d.as);
      return t ? t.id : 'npc:' + d.as;
    }
    if (d.from === 'gm') return gmKeyOf(d.gmn);
    return d.from || '';
  }
  function bsaySide(key, name) {
    const b = A().ST.state.battle || {};
    const T = b.trainers || {};
    if (key && key.startsWith('pm:')) {
      const rid = key.slice(3);
      const m = Object.values(b.mons || {}).find(x => (x.rid || x.id) === rid);
      if (m) return m.side || (T[m.tid] || {}).side || 'center';
    }
    const t = Object.values(T).find(x => (x.srcTid || x.id) === key || x.name === name);
    if (t && t.side) return t.side;
    if (key && key.startsWith('pm:')) return 'center';
    return 'center';
  }
  /* 12-01 망령 「두명 까진 동시에 나오게」: 시노비 플롯 대사창은 진영이 아니라 자리 둘(왼쪽 · 오른쪽)을 번갈아 쓴다 —
     이미 서 있는 사람은 제자리, 새 사람은 빈 자리(없으면 더 오래된 쪽)에 선다 */
  /* 12-09 망령 「스탠딩은 마찬가지로 최대 4명까진 동시에 나올 수 있게」: 자리 목록은 대사창 자리(sayFrame)가 정한다 —
     시노비 플롯 칸은 둘(left · right), 아컴호러 판은 넷(바깥 left · right, 안쪽 left2 · right2) */
  const BSAY_DUO = {};
  /* 12-10 망령 「대사창 스탠딩의 왼쪽 · 오른쪽 자리가 말한 차례에 따라 바뀌어요 — 어느 정도 고정시키는 편이 나을 듯」:
     전장에 선 화자(아컴호러 = 탁자에 앉은 조사자 차례, 시노비 = 탈락하지 않은 닌자)는 그 차례대로 자리를 하나씩 정해 둔다 — 어느 창에서 봐도 같은 자리.
     정해진 자리가 없는 화자(그 밖의 인물)는 비어 있는 자리 → 가장 오래된 자리, 다만 정해진 자리는 되도록 피한다 */
  function bsayHomes(sides) {
    const keys = battleSpkKeys(new Set()).front || [];
    return Object.fromEntries(keys.slice(0, sides.length).map((key, index) => [key, sides[index]]));
  }
  function bsayDuoSide(key, sides) {
    const homes = bsayHomes(sides);
    if (homes[key]) {
      BSAY_DUO[homes[key]] = { key, at: Date.now() };
      return homes[key];
    }
    const homeSlots = new Set(Object.values(homes));
    const shown = slot => !!(BSAY.el && BSAY.el.querySelector(`.bsay.${slot}`));
    const mine = sides.find(slot => BSAY_DUO[slot] && BSAY_DUO[slot].key === key && shown(slot));
    const free = sides.find(slot => !shown(slot) && !homeSlots.has(slot)) || sides.find(slot => !shown(slot));
    const oldest = sides.slice().sort((a, b) => (BSAY_DUO[a] || { at: 0 }).at - (BSAY_DUO[b] || { at: 0 }).at)[0];
    const side = mine || free || oldest;
    BSAY_DUO[side] = { key, at: Date.now() };
    return side;
  }
  /* 대사창이 뜰 자리: 배틀 경기장 · 시노비 플롯 칸 아래 절반(.sgb-saybox) · 아컴호러 탁자의 지도 판.
     slots = 진영이 아니라 적힌 자리들을 번갈아 쓴다(없으면 진영대로) · tall = 대사칸을 스탠딩 위에 쌓아 양옆에 좁게 세운다.
     12-09 망령 「맵 보드 좌우가 좀 비는데 저기를 대사칸 · 스탠딩 이런 느낌으로 양쪽에서 나오게」: 아컴호러 판은 shadow root 안이라 연결 줄(OM_MKH_UI.sayBox)에 묻는다 */
  function sayFrame() {
    const own = document.querySelector('#scene .stadium, #scene .sgb-saybox, #scene .kgr-field');
    if (own) return { el: own, slots: own.matches('.sgb-saybox, .kgr-field') ? ['left', 'right'] : null, tall: false };
    const board = window.OM_MKH_UI && window.OM_MKH_UI.sayBox ? window.OM_MKH_UI.sayBox() : null;
    return board ? { el: board, slots: ['left', 'right', 'left2', 'right2'], tall: true } : null;
  }
  /* 12-01 망령 「저기 반칸을 RP쪽의 스탠딩 대사 나오게」: 시노비 플롯 화면은 플롯 칸 아래 절반(.sgb-saybox)이 대사창 자리 */
  /* 세로 대사창(스탠딩 + 말풍선)이 서려면 필요한 높이(px) */
  const SAY_ROOM = 320;
  const SAY_FLOOR_MIN = 120;
  function bsayPlace() {
    const L = BSAY.el;
    if (!L) return;
    const frame = sayFrame();
    const f = matchMedia('(max-width:760px)').matches ? document.getElementById('scene') : frame && frame.el;
    L.classList.toggle('tall', !!(frame && frame.tall));
    if (!f || A().view !== 'battle') {
      L.style.display = 'none';
      return;
    }
    const r = f.getBoundingClientRect();
    const mb = document.getElementById('mbar');
    const mbH = mb && getComputedStyle(mb).display !== 'none' ? mb.getBoundingClientRect().height : 0;
    /* 12-09: 화면이 통째로 굴러가는 방(아컴호러 탁자)에서는 자리가 위 띠 밑으로 올라가므로, 굴러가는 칸(.body)의 위쪽에서 자른다 */
    const hold = document.querySelector('.body');
    const holdTop = hold ? hold.getBoundingClientRect().top : 0;
    /* 12-09 아컴호러 탁자는 손 줄을 화면 아래에 붙여 둔다 — 스탠딩이 그 위에 서게 아래 끝을 손 줄 위로 올린다 */
    const floor = Math.min(innerHeight - mbH, frame && frame.tall && window.OM_MKH_UI.sayFloor ? window.OM_MKH_UI.sayFloor() : Infinity);
    let top = Math.max(r.top, holdTop),
      bot = Math.min(r.bottom, floor);
    /* 12-09 09:14 망령 「대사 쳐도 스탠딩 안 나오고 감정 눌러도 감정 안 나오는데」: 아컴호러 탁자는 화면이 길어 매트(표정 · 감정 단추)를 보고 있으면 지도 판이 화면 밖이다 —
       판이 화면에 넉넉히(SAY_ROOM) 안 보이면 지금 보이는 탁자 화면 전체를 자리로 쓴다 */
    /* 12-13 망령 「추천대로」(판이 짧으면 스탠딩이 판 아래 매트 위까지 내려와 섰다): 판이 화면에 보이면(SAY_FLOOR_MIN 넘게) 판 아래 끝에 세운다 —
       자리가 SAY_ROOM 보다 낮으면 위로만 늘린다(판 위쪽 줄에 걸쳐 선다). 판이 거의 안 보일 때만 보이는 탁자 화면 전체를 쓴다 */
    if (frame && frame.tall && bot - top < SAY_ROOM) {
      if (bot - top > SAY_FLOOR_MIN) top = Math.max(holdTop, 0, bot - SAY_ROOM);
      else {
        top = Math.max(holdTop, 0);
        bot = floor;
      }
    }
    L.style.display = bot - top > 80 ? '' : 'none';
    Object.assign(L.style, { left: r.left + 'px', top: top + 'px', width: r.width + 'px', height: Math.max(0, bot - top) + 'px' });
    /* 12-01 망령 (플롯 칸 대사창 그림) 「짤리는데?」: 스탠딩은 대사창 높이를 넘지 않는다 — 자리 높이를 css 에 알려 준다(--sayh) */
    L.style.setProperty('--sayh', Math.max(0, bot - top) + 'px');
  }
  function battleSay(row, force) {
    try {
      if (A().view !== 'battle' || !row || row.kind !== 'chat') return;
      if (!bsayOn() && !force) return;
      const d = row.data || {};
      if (!d.t || d.ch === 'ooc' || d.sms || d.bat || d.clear) return;
      const key0 = bsayKey(row);
      const gk = isGmK(key0);
      const SXo = c0 => (sxOk(c0, d.sx) ? Object.assign({}, c0, { active: sxIdx(c0, d.sx) }) : c0);
      /* 11-08 망령 「배틀 때도 스탠딩 표정 · 감정 아이콘」: 보낼 때의 표정(sx)으로 */ const gc = gk ? SXo(charOf(key0)) : null;
      const key = gk ? 'gm' : key0;
      const c = key && key !== 'gm' ? SXo(charOf(key)) : null;
      const name = c ? c.name : d.as || (d.from === 'gm' ? d.gmn || 'GM' : row.who || '');
      const narr = window.OM_LINE ? !!window.OM_LINE(d).narr : false;
      const toneCls = toneClass(d, narr);
      const side = key === 'gm' || !key ? 'center' : (sayFrame() || {}).slots ? bsayDuoSide(key, sayFrame().slots) : bsaySide(key, name);
      const img = key === 'gm' ? standSrc(gc) : c ? standSrc(c) || c.img : '';
      if (!BSAY.el) {
        BSAY.el = document.createElement('div');
        BSAY.el.className = 'bsayL';
        document.body.appendChild(BSAY.el);
        addEventListener('resize', bsayPlace);
        document.addEventListener(
          'scroll',
          () => {
            if (BSAY.el && BSAY.el.childElementCount) bsayPlace();
          },
          true
        );
      }
      const txt0 = String(d.t);
      /* 10-25 망령: 휴대폰은 화면이 좁아 큰 스탠딩이 겹친다 — 위에서부터 한 줄씩 쌓는 작은 말풍선(얼굴 + 대사), 최대 3개. 나레이션은 늘 맨 위 */
      if ((BSAY.mob = matchMedia('(max-width:760px)').matches)) {
        bsayPlace();
        const L = BSAY.el;
        let st = L.querySelector('.bsm-stack');
        if (!st) {
          L.innerHTML = '';
          st = document.createElement('div');
          st.className = 'bsm-stack';
          L.appendChild(st);
        }
        /* 10-25 망령 A안: 휴대폰은 스탠딩을 하나만 — 가장 최근에 말한 사람이 아래에 크게 서고(오른쪽 진영이면 오른쪽) 큰 대사창. 바로 전 대사는 위에 얼굴 칩(최대 2), 나레이션은 늘 맨 위 */
        const av = key === 'gm' ? (gc && gc.img) || img : c ? c.img || standSrc(c) : '';
        const top = side === 'center' && (narr || key === 'gm' || !key);
        const bodyH = esc(txt0)
          .replace(/\*(.+?)\*/g, '<i>$1</i>')
          .replace(/\n/g, '<br>');
        const chipOf = o => {
          const it = document.createElement('div');
          it.className = `bsm ${o.side}${o.narr ? ' narr' : ''}${o.top ? ' top' : ''}${o.tone || ''}`;
          it.innerHTML = `${o.top ? '' : `<i class="bsm-av${o.av ? '' : ' noimg'}" style="${o.av ? `background-image:url('${cssu(o.av)}')` : ''}">${o.av ? '' : esc([...o.name].slice(0, 2).join(''))}</i>`}<div class="bsm-bub"><b>${esc(o.name)}</b><p>${o.body}</p></div>`;
          const kill = () => {
            it.classList.add('out');
            setTimeout(() => it.remove(), 260);
          };
          it.onclick = kill;
          setTimeout(kill, o.ms);
          return it;
        };
        const trim = () => {
          let n = [...st.children].filter(x => !x.classList.contains('top'));
          while (n.length > 2) {
            n[0].remove();
            n = n.slice(1);
          }
        };
        const ms = Math.min(12000, 4000 + txt0.length * 80);
        if (top) {
          const it = chipOf({ side, narr, top: true, av: '', name, body: bodyH, ms, tone: toneCls });
          const firstNon = [...st.children].find(x => !x.classList.contains('top'));
          st.insertBefore(it, firstNon || null);
          return;
        }
        const old = L.querySelector('.bsvn');
        if (old) {
          const o = old._o;
          old.remove();
          clearTimeout(BSAY.t.vn);
          if (o) {
            st.appendChild(chipOf(Object.assign({}, o, { ms: Math.max(2500, o.end - Date.now()) })));
            trim();
          }
        }
        const vimg = key === 'gm' ? standSrc(gc) : c ? standSrc(c) || c.img : '';
        const vs = side.startsWith('right') ? 'right' : 'left';
        const vn = document.createElement('div');
        vn.className = `bsvn ${vs}${vimg ? ' hasimg' : ''}${narr ? ' narr' : ''}${toneCls}`;
        vn._o = { side, narr, top: false, av, name, body: bodyH, end: Date.now() + ms, tone: toneCls };
        vn.innerHTML = `<div class="bsvn-band"></div>${vimg ? `<i class="bsvn-st" style="background-image:url('${cssu(vimg)}')"></i>` : ''}<div class="bsvn-bub"><b>${esc(name)}</b><p>${bodyH}</p></div>`;
        vn.querySelector('.bsvn-bub').onclick = () => {
          vn.classList.add('out');
          setTimeout(() => vn.remove(), 260);
        };
        L.appendChild(vn);
        bsayEmo(vn, d.em);
        BSAY.t.vn = setTimeout(() => {
          vn.classList.add('out');
          setTimeout(() => vn.remove(), 300);
        }, ms);
        return;
      }
      BSAY.el.style.setProperty('--bs', bsayScale() / 100);
      bsayPlace();
      const L = BSAY.el;
      {
        const st = L.querySelector('.bsm-stack');
        if (st) st.remove();
      }
      const old = L.querySelector(`.bsay.${side}`);
      if (old) old.remove();
      clearTimeout(BSAY.t[side]);
      const txt = String(d.t);
      const body = esc(txt)
        .replace(/\*(.+?)\*/g, '<i>$1</i>')
        .replace(/\n/g, '<br>');
      const showImg = !!img && !(key === 'gm' && narr);
      const el = document.createElement('div');
      el.className = `bsay ${side}${narr ? ' narr' : ''}${showImg ? ' hasimg' : ''}${c && c.foe ? ' foe' : ''}${toneCls}`;
      const tall = !!(sayFrame() || {}).tall;
      const bubHtml = tall ? sayBubbleHtml(name, body, narr, narr ? '' : toneOf(d)) : `<div class="bsay-bub"><b>${esc(name)}</b><p>${body}</p></div>`;
      el.innerHTML = `${showImg ? `<i class="bsay-st" style="background-image:url('${cssu(img)}')"></i>` : ''}${bubHtml}`;
      if (tall) bubStyle(el.querySelector('.bsay-bub'), stOf(((A().ST.state.rp || {}).bubble || {}).st));
      if (tall && showImg) fitStandBox(el.querySelector('.bsay-st'), img);
      el.querySelector('.bsay-bub').onclick = () => {
        el.classList.add('out');
        setTimeout(() => el.remove(), 250);
      };
      L.appendChild(el);
      bsayEmo(el, d.em);
      const ms = Math.min(14000, 4200 + txt.length * 90);
      BSAY.t[side] = setTimeout(() => {
        el.classList.add('out');
        setTimeout(() => el.remove(), 300);
      }, ms);
    } catch (e) {
      console.warn('battleSay', e);
    }
  }
  /* 12-09 망령 「대사칸은 우리 RP 에서 쓰는 대사칸 있잖아. 그걸 캐릭터 위에 배치해서 말풍선처럼 해야지」: 아컴호러 탁자(세로 대사창 — sayFrame 의 tall)의 대사칸은
     RP 무대의 그림 말풍선 그대로 — 방에 정해 둔 말풍선 그림(rp.bubble, 없으면 기본 그림) + 이름표(.dname) + 글(.dtext). 대사는 꼬리 가운데 그림이 스탠딩 머리 위에, 지문은 꼬리 없는 그림 */
  function sayBubbleHtml(name, body, narr, tone) {
    const bub = (A().ST.state.rp || {}).bubble || {};
    const kind = narr ? 'c' : 'm';
    const src = tone ? toneSrc(tone, 'm') : (bub.on && bub[kind]) || bubbleDefault(kind);
    return `<div class="bsay-bub rpb" style="--bub:url('${cssu(src)}')"><div class="dname"><span>${esc(name)}</span></div><div class="dtext${narr ? ' narr' : ''}">${body}</div></div>`;
  }
  /* 12-09 망령 「말풍선은 위치가 …」: 스탠딩 그림이 칸보다 작게 들어가면 말풍선과 머리 사이가 뜬다 — 그림의 가로세로 비를 칸에 알려 칸이 그림에 꼭 맞게 한다(css 의 .bsayL.tall .bsay-st 는 높이만 정한다) */
  function fitStandBox(box, src) {
    const probe = new Image();
    probe.onload = () => {
      if (probe.naturalWidth && probe.naturalHeight) box.style.aspectRatio = `${probe.naturalWidth} / ${probe.naturalHeight}`;
    };
    probe.src = src;
  }
  /* 11-08 망령 「배틀 때도 감정 아이콘」: 말풍선 스탠딩이 움직이고(emote.js 의 움직임) 말풍선 머리에 아이콘 + 소리 */
  function bsayEmo(box, em) {
    try {
      const EMO = window.OM_EMO;
      if (!box || !em || !EMO || !EMO.E[em]) return;
      const e = EMO.E[em];
      const st = box.querySelector('.bsay-st,.bsvn-st');
      if (st && e.mo) {
        st.classList.remove('emo-mo');
        void st.offsetWidth;
        st.dataset.emo = e.mo;
        st.classList.add('emo-mo');
        setTimeout(() => {
          st.classList.remove('emo-mo');
          st.removeAttribute('data-emo');
        }, 2200);
      }
      const bub = box.querySelector('.bsay-bub,.bsvn-bub');
      const onHead = !!st && !!box.closest('.bsayL.tall');
      if (onHead) setTimeout(() => emoOnHead(box, st, em), 120);
      else if (bub) setTimeout(() => EMO.play(bub, em), 120);
    } catch (e) {}
  }
  /* 12-09 14:29 망령 「이펙트가 스탠딩보다 훨씬 위에 뜨는데? ㅋㅋ」: 아컴호러 탁자의 세로 대사창(.bsayL.tall)은 말풍선이 스탠딩 위에 얹혀 있어
     말풍선 머리의 아이콘이 스탠딩에서 한참 위로 떴다 — 그 대사창에서는 아이콘을 스탠딩 머리 옆(판 안쪽)에 붙인다. 다른 방의 대사창은 그대로 말풍선 머리 */
  function emoOnHead(box, st, em) {
    if (!window.OM_EMO.play(box, em)) return;
    const icon = box.querySelector(':scope>.emo-bub');
    if (!icon) return;
    icon.classList.add('emo-head');
    placeOnHead(icon, st, /\bright2?\b/.test(box.className) ? 0.18 : 0.82);
  }
  /* 스탠딩 칸은 그림보다 클 수 있다(그림은 칸 아래에 맞춰 줄어 들어간다 — 휴대폰의 큰 대사창) → 칸이 아니라 그 안의 그림 자리를 재서 머리 높이에 놓는다.
     그림 크기를 아직 모르면 칸 크기로 먼저 놓고, 알게 되면 고쳐 놓는다. inner = 가로로 어디쯤(0 왼쪽 ~ 1 오른쪽) */
  function placeOnHead(icon, st, inner) {
    const put = (width, height) => {
      icon.style.left = st.offsetLeft + (st.offsetWidth - width) / 2 + width * inner + 'px';
      icon.style.top = st.offsetTop + (st.offsetHeight - height) + height * 0.1 + 'px';
    };
    put(st.offsetWidth, st.offsetHeight);
    const src = (st.style.backgroundImage.match(/url\(["']?(.*?)["']?\)/) || [])[1];
    if (!src) return;
    const probe = new Image();
    probe.onload = () => {
      if (!probe.naturalWidth || !probe.naturalHeight) return;
      const scale = Math.min(st.offsetWidth / probe.naturalWidth, st.offsetHeight / probe.naturalHeight);
      put(probe.naturalWidth * scale, probe.naturalHeight * scale);
    };
    probe.src = src;
  }
  /* 11-08 망령: 배틀 탭(오른쪽 채팅) 입력줄도 세션 무대 입력줄처럼 「@표정 "대사"」 · 「!감정 대사」 — 표정을 바꾸고, 줄에 sx(보낼 때 표정) · em(감정)을 붙인다.
    돌려줌 null = 보낼 줄 없음(표정만 바꿈 · 감정만 연출 · 없는 표정) / {t, X} */
  async function linePrep(t, key) {
    const EMO = window.OM_EMO;
    let EM = '';
    const c = key === 'gm' ? charOf(myGmKey()) : charOf(key);
    let m;
    if (c && (c.stands || []).length && (m = atLabel(c, t))) {
      const ok = await setStandByLabel(c, m[0]);
      if (!ok) return null;
      if (EMO) EM = EMO.fromLabel(m[0]);
      t = m[1];
      if (!t) {
        A().toast(`표정: ${m[0]}`);
        if (EM && c && c.key) setTimeout(() => emoKey(c.key, EM), 120);
        markRp(c, { lab: m[0], em: EM });
        return null;
      }
    }
    if (EMO) {
      const pe = EMO.parse(t);
      if (pe.em) {
        EM = pe.em;
        t = pe.text;
      }
      if (!t) {
        if (EM && c && c.key) {
          emoKey(c.key, EM);
          markRp(c, { lab: m ? m[0] : '', em: EM });
        }
        return null;
      }
    }
    const c2 = key === 'gm' ? charOf(myGmKey()) : charOf(key);
    const X = c2 && ((c2.stands || []).length >= 2 || portOn(c2)) ? { sx: sxOf(c2) } : {};
    if (EM) X.em = EM;
    return { t, X };
  }
  function emoKey(key, k) {
    if (!window.OM_EMO || !k) return;
    window.OM_EMO.playKey(key, k, { enter: true });
    try {
      DBS().broadcast({ t: 'emo', key, em: k, at: Date.now() });
    } catch (e) {}
  }
  function bsayClear() {
    if (BSAY.el && A().view !== 'battle') BSAY.el.innerHTML = '';
  }
  function onChat(row) {
    if (row && row.id) DQ.arr[row.id] = Date.now();
    if (row.kind === 'chat' && row.data && row.data.bat) {
      autoSe(Object.assign({}, row, { kind: row.data.bat }));
      return;
    }
    if (row.kind === 'chat' && row.data && row.data.sms) {
      if (window.OM_PHONE_UI) window.OM_PHONE_UI.onSms(row);
      return;
    }
    autoSe(row);
    feedLog([row]);
    battleSay(row);
    if (row.kind === 'chat' && row.data) {
      const nm = row.data.as || row.who;
      for (const k in TYPING.who) if (TYPING.who[k].from === row.data.from && (!nm || TYPING.who[k].who === nm)) delete TYPING.who[k];
    }
    if (A().view === 'rp' && row.kind === 'chat' && row.data && row.data.ch !== 'ooc' && (row.data.t || row.data.clear)) A().renderScene();
    oocTick();
  }
  function onState() {
    tickBanner();
    syncBgm();
    syncSe();
    voteNotice();
  }
