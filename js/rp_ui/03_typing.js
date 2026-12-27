  /* ── 조각 03_typing.js — 입력 중 표시 ── */
  /* ----- 입력 중 표시: 저장 없이 방송 ----- */
  const TYPING = { last: 0, who: {}, t: null, idle: null, sent: null };
  /* 12-22 망령 「목표는 무료로 운용하기 · 기능적 하자가 심각해지면 안 돼」(Supabase 실시간 메시지): 치는 동안 2.5초마다 보내던 신호를
    「치기 시작 → TYPING_GAP_MS 마다 → 멈춤(typingx)」으로 줄였다. 받는 쪽은 신호에 적힌 ttl 동안 보여 주고, 멈춤 신호가 오면 바로 지운다.
    화면은 그대로: 손을 떼고 TYPING_SHOW_MS 뒤(또는 보내자마자) 사라진다 */
  const TYPING_SHOW_MS = 4000;
  const TYPING_GAP_MS = 8000;
  const TYPING_TTL_MS = 10500;
  function typingRedrawIn(ms) {
    clearTimeout(TYPING.t);
    TYPING.t = setTimeout(drawTyping, ms + 200);
  }
  /* 남에게 「멈췄다」 — 보낸 적이 있을 때만 */
  function typingSendStop() {
    clearTimeout(TYPING.idle);
    const sent = TYPING.sent;
    if (!sent) return;
    TYPING.sent = null;
    TYPING.last = 0;
    DBS().broadcast({ t: 'typingx', who: sent.who, from: sent.from, ooc: sent.ooc });
  }
  /* 입력 중: 내 것은 바로 화면에(브로드캐스트는 나한테 안 돌아오니까), 남에게는 TYPING_GAP_MS 에 한 번 보낸다 */
  /* ooc: 잡담 탭에서 치는 중 — 위쪽 표시에만 나오고 무대에는 안 나온다 */
  function typingPing(ooc) {
    ooc = ooc === true;
    const now = Date.now();
    const c = ooc ? null : speakerChar();
    const who = c && c.kind !== 'gm' ? c.name : A().ST.role === 'gm' ? 'GM' + (A().ST.gmNick ? ' · ' + A().ST.gmNick : '') : A().ST.name;
    const me = A().ST.role === 'gm' ? 'gm' : A().ST.seat;
    if (!me) return;
    TYPING.who[me + '|' + who + (ooc ? '|o' : '')] = { who, at: now, me: true, from: me, ooc };
    drawTyping();
    typingRedrawIn(TYPING_SHOW_MS);
    const sent = TYPING.sent;
    const same = sent && sent.who === who && sent.from === me && sent.ooc === ooc;
    if (sent && !same) typingSendStop();
    clearTimeout(TYPING.idle);
    TYPING.idle = setTimeout(typingSendStop, TYPING_SHOW_MS);
    if (same && now - TYPING.last < TYPING_GAP_MS) return;
    TYPING.last = now;
    TYPING.sent = { who, from: me, ooc };
    DBS().broadcast({ t: 'typing', who, from: me, at: now, ooc, ttl: TYPING_TTL_MS });
  }
  function typingStop() {
    for (const k in TYPING.who) if (TYPING.who[k].me) delete TYPING.who[k];
    typingSendStop();
    drawTyping();
  }
  const typingKey = p => p.from + '|' + (p.who || '') + (p.ooc ? '|o' : '');
  /* 남의 입력 중: 같은 사람이 창 두 개나 다른 인물로 치면 따로 보인다 (from|who 로 키). ttl 이 없는 신호는 옛 판 창의 것(2.5초마다 온다) */
  function onTyping(p) {
    if (!p || !p.from) return;
    const me = A().ST.role === 'gm' ? 'gm' : A().ST.seat;
    const key = typingKey(p);
    if (p.from === me && TYPING.who[key] && TYPING.who[key].me) return;
    const ttl = Math.min(+p.ttl || TYPING_SHOW_MS, 30000);
    TYPING.who[key] = { who: p.who, at: Date.now(), from: p.from, ooc: !!p.ooc, ttl };
    drawTyping();
    typingRedrawIn(ttl);
  }
  function onTypingStop(p) {
    if (!p || !p.from) return;
    const cur = TYPING.who[typingKey(p)];
    if (!cur || cur.me) return;
    delete TYPING.who[typingKey(p)];
    drawTyping();
  }
  /* 입력 중 표시 자리: 배틀 화면은 턴 바 가운데(#typingBat), RP 무대는 버튼 줄 왼쪽(#typingRp), 그 밖의 화면은 위 바 아래(#typingTop) — 모두 떠 있어서 화면을 밀지 않는다 */
  let TYPING_HTML = '';
  function typingHtml() {
    return TYPING_HTML;
  }
  function drawTyping() {
    const now = Date.now();
    const on = !A().alarm || A().alarm().typing;
    const live = on
      ? Object.values(TYPING.who)
          .filter(x => now - x.at < (x.ttl || TYPING_SHOW_MS))
          .sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0))
      : [];
    {
      const st = document.getElementById('typing');
      if (st) {
        st.innerHTML = '';
        st.style.display = 'none';
      }
    }
    const names = [...new Set(live.map(x => (x.me ? x.who + ' (나)' : x.who) + (x.ooc ? ' · 잡담' : '')))];
    TYPING_HTML = names.length ? `<span class="dots"><i></i><i></i><i></i></span> ${esc(names.join(', '))} 입력 중…` : '';
    const slots = ['typingBat', 'typingRp'].map(id => document.getElementById(id)).filter(Boolean);
    for (const el of slots) {
      el.innerHTML = TYPING_HTML;
      el.classList.toggle('on', !!names.length);
    }
    const top = document.getElementById('typingTop');
    if (top) {
      const use = !slots.length;
      top.innerHTML = use ? TYPING_HTML : '';
      top.style.display = use && names.length ? 'inline-block' : 'none';
    }
  }
  const SPK = {
    key: '',
    draft: '',
    focus: false,
    fo: [],
    mode: (() => {
      try {
        const v = localStorage.getItem('om_rpmode');
        return ['auto', 'say', 'narr'].includes(v) ? v : 'auto';
      } catch (e) {
        return 'auto';
      }
    })()
  };
  /* 입력줄 「자동 / 대사 / 지문」 (10-23 벨벳 참고): 따옴표 규칙을 몰라도 고른 대로 나간다 — 이 브라우저에서만 기억 */
  const MODES = {
    auto: {
      lb: '자동',
      tip: '자동: 그냥 치면 지문, "…" 「…」 로 감싸면 대사 · 지문 뒤에 "대사" 를 이어 쓰면 두 줄로 나눠 보낸다',
      ph: '그냥 치면 지문 · "대사" · \'생각\' · "외침!!" · @표정 "대사"'
    },
    say: { lb: '💬 대사', tip: '대사: 따옴표 없이 쳐도 대사로 나간다', ph: '대사로 보낸다 — 따옴표 없이 그냥 쳐도 돼' },
    narr: { lb: '✎ 지문', tip: '지문: 따옴표가 있어도 지문(행동·묘사)으로 나간다', ph: '지문으로 보낸다 — 행동 · 표정 · 상황 묘사' }
  };
  /* 감싼 꼴만으로 대사(말 · 생각)인 줄 */
  function isSaid(t) {
    return QUOTED.test(t) || window.OM_THOUGHT.test(t);
  }
  const QUOTED = /^["“「『].*["”」』]$/s;
  /* 12-07 망령 「앞에 나레이션 치고 뒤에 말하는 거 생각보다 자주 있다 — 복합으로 치면 자동으로 분리」: 자동 모드에서 지문과 "대사" 를 한 줄에 쓰면
    지문 줄 · 대사 줄로 차례대로 나눠 보낸다(오른쪽 세션 탭 입력줄도 — app.js sendChat). "…" “…” 만 대사로 본다(「…」 는 용어에도 쓰여서). 따옴표가 글자에 바로 붙으면(…"라고 말했다) 인용으로 보고 안 나눈다 */
  const SPLIT_Q = /("[^"\n]+"|“[^”\n]+”)/;
  const WORD_END = /[가-힣A-Za-z0-9]$/;
  const WORD_START = /^[가-힣A-Za-z0-9]/;
  /* 12-23 망령 「웹툴쪽은 변환이나 사용이 더 쉬웠으면 · ' ' 로 치면 생각 말풍선」: 지문 뒤, 줄 맨 끝에 띄어 쓴 '…' 도 따로 나눈다.
    문장 가운데의 '…' 는 강조로 자주 쓰여서 그대로 둔다.
    같은 날 망령 「이건 개선해둬」: 「이름은 '카렌'」처럼 낱말로 끝나는 지문까지 나뉘었다 → 지문이 문장 끝 부호(. ! ? … ~)로 끝났을 때만 나눈다 */
  const END_THOUGHT = /^(.*[.!?…~。！？])\s+(['‘][^'‘’\n]+['’])$/s;
  function splitMixed(t, mode = SPK.mode) {
    if (mode !== 'auto' || /^\*.+\*$/s.test(t) || isSaid(t)) return [t];
    const m = t.match(END_THOUGHT);
    return m ? [...splitSaid(m[1]), m[2]] : splitSaid(t);
  }
  function splitSaid(t) {
    const seg = t.split(SPLIT_Q);
    if (seg.length < 3 || (seg.length === 3 && !seg[0].trim() && !seg[2].trim())) return [t];
    const out = [];
    for (let i = 0; i < seg.length; i++) {
      if (i % 2) {
        if (WORD_END.test(seg[i - 1] || '') || WORD_START.test(seg[i + 1] || '')) return [t];
        out.push(seg[i]);
      } else if (/[가-힣A-Za-z0-9]/.test(seg[i])) out.push(seg[i].trim());
    }
    return out.length >= 2 ? out : [t];
  }
  async function postLine(ST, t, SX) {
    if (ST.role === 'gm') {
      if (SPK.key === 'gm')
        return DBS().addLog(ST.room, ST.secret, 'chat', ST.name, Object.assign({ t, nf: 1 }, ST.gmNick ? { gmn: ST.gmNick } : {}, SX));
      const c = charOf(SPK.key);
      const name = c ? c.name : SPK.key.replace(/^(npc|as|pm):/, '');
      return DBS().addLog(ST.room, ST.secret, 'chat', name, Object.assign({ t, as: name, k: SPK.key, nf: 1 }, SX));
    }
    if (SPK.key && SPK.key.startsWith('pm:')) {
      const c = charOf(SPK.key);
      return DBS().addLog(ST.room, ST.secret, 'chat', c ? c.name : ST.name, Object.assign({ t, as: c ? c.name : '', k: SPK.key, nf: 1 }, SX));
    }
    const c = charOf(ST.seat);
    const nm = c ? c.name : ST.name;
    return DBS().addLog(ST.room, ST.secret, 'chat', nm, Object.assign(c ? { t, as: nm, k: ST.seat, nf: 1 } : { t, nf: 1 }, SX));
  }
  function modeText(t) {
    if (SPK.mode === 'say' && !isSaid(t) && !/^\*.+\*$/s.test(t)) return '"' + t + '"';
    if (SPK.mode === 'narr' && isSaid(t)) return '*' + t + '*';
    return t;
  }
  /* 표정 고르기: 지금 화자의 표정(스탠딩)이 둘 이상이면 입력줄 옆에 뜬다. 고르면 「@표정」 과 같이 무대 그림이 바로 바뀐다 */
  /* 11-09 21:38 망령 「이것도 눌렀을 때 UI 보강」: 표정 select → 버튼(지금 표정 그림 + 이름 ▾) · 누르면 스탠딩 그림 격자 고르기 창(화자 고르기 창 .spkp 와 같은 꼴 · 바깥 누르기 · Esc 로 닫힘) */
  function refreshExp(el) {
    const box = $('#rpexpbox', el);
    if (!box) return;
    const c = speakerChar();
    const st = c ? c.stands || [] : [];
    const cur = portOn(c) ? PORT_IDX : c ? Math.min(st.length - 1, Math.max(0, +c.active || 0)) : 0;
    const lb = i => (i === PORT_IDX ? PORT_LB : (st[i] && st[i].label) || '표정 ' + (i + 1));
    const curSrc = cur === PORT_IDX ? c.img : (st[cur] || {}).src;
    const h =
      st.length >= 2 || portAble(c)
        ? `<button type="button" class="expbtn" id="rpexp" title="${esc(c.name)} 표정 — 눌러서 고르기 (무대 그림이 바로 바뀐다 · 입력줄에 @${esc(lb(cur))} 처럼 써도 된다 · 「${PORT_LB}」 = 스탠딩 대신 초상 칸)"><i class="expbtn-im" style="${curSrc ? `background-image:url('${cssu(curSrc)}')` : ''}"></i><span class="expbtn-n">${esc(lb(cur))}</span><span class="spkpcar">▾</span></button>`
        : '';
    if (box._h !== h) {
      box.innerHTML = h;
      box._h = h;
    }
    box.classList.toggle('on', !!h);
    const se = $('#rpexp', box);
    if (se)
      se.onclick = () =>
        openExpPick(se, c, async i => {
          if (await setStandIdx(c, i)) {
            const full = i !== PORT_IDX && st[i].label ? window.OM_STANDS.nameOf(st[i]) : lb(i);
            A().toast(`표정: ${full}`);
            markRp(c, { lab: full });
          }
          const inp = $('#rpline');
          if (inp) inp.focus({ preventScroll: true });
        });
  }
  /* 11-09 21:52 망령 「@표정 칠 때 후보를 볼 수 없어 불편 — @ 치면 후보 · 자동완성 · ! 도 마찬가지」
    입력줄(RP #rpline · 옆 채팅 #chatIn)에서 맨 앞 「@…」 = 지금 화자의 표정(스탠딩) 후보, 낱말 첫머리 「!…」 = 감정 연출 후보.
    ↑↓ 고르기 · Tab / Enter 넣기 · Esc 닫기 · 누르기. getChar() 가 false 면 끔(잡담 탭 등), null 이면 표정만 없음 */
  function acCharOf(key) {
    return key === 'gm' ? charOf(myGmKey()) : charOf(key);
  }
  /* 「@」 후보의 표정: 지금 복장의 것만, 다른 복장은 이름(「@사복 …」)을 쓰기 시작하면. 아무것도 안 썼을 때는 복장 이름도 하나씩 */
  function standCandidates(c, q, rank) {
    const SO = window.OM_STANDS;
    const EMO = window.OM_EMO;
    const st = c.stands || [];
    const now = SO.outfitOf(st[+c.active || 0] || st[0]);
    const out = [];
    st.forEach((x, i) => {
      const here = SO.outfitOf(x) === now;
      const label = String(x.label || '').trim();
      const lb = here ? label : SO.nameOf(x);
      const r = here ? label && rank(q, [lb, labKey(lb)]) : q && labKey(lb).startsWith(labKey(q)) ? 2 : 0;
      if (!r) return;
      const em = EMO && EMO.fromLabel(label);
      const sub = [i === (+c.active || 0) ? '지금' : '', em && EMO.E[em] ? '감정 ' + EMO.E[em].ko + ' 같이' : ''].filter(Boolean).join(' · ');
      out.push({ r, o: i, ins: '@' + lb, lb, img: x.src || '', sub });
    });
    if (q) return out;
    const others = SO.outfits(st).filter(name => name !== now);
    return out.concat(
      others.map((name, i) => ({
        r: 1,
        o: st.length + 1 + i,
        ins: '@' + name,
        lb: name,
        img: st[SO.find(st, +c.active || 0, name)].src,
        sub: '이 복장으로'
      }))
    );
  }
  function acBind(inp, getChar) {
    if (!inp || inp._ac) return;
    inp._ac = 1;
    let pop = null,
      items = [],
      sel = 0,
      tok = null;
    const close = () => {
      if (pop) {
        pop.remove();
        pop = null;
      }
      items = [];
      tok = null;
    };
    const curTok = () => {
      const v = inp.value,
        p = inp.selectionStart == null ? v.length : inp.selectionStart;
      if (inp.selectionEnd != null && inp.selectionEnd !== p) return null;
      let s = p;
      while (s > 0 && !/\s/.test(v[s - 1])) s--;
      let e = p;
      while (e < v.length && !/\s/.test(v[e])) e++;
      const w = v.slice(s, p);
      if (!w) return null;
      if (w[0] === '@' && s === 0) return { kind: '@', s, e, q: w.slice(1) };
      if ((w[0] === '!' || w[0] === '！') && (s === 0 || /\s/.test(v[s - 1]))) return { kind: '!', s, e, q: w.slice(1) };
      return null;
    };
    const rank = (q, names) => {
      q = q.toLowerCase();
      if (!q) return 1;
      let best = 0;
      for (const n of names) {
        const x = String(n || '').toLowerCase();
        if (x === q) return 4;
        if (x.startsWith(q)) best = Math.max(best, 3);
        else if (x.includes(q)) best = Math.max(best, 2);
      }
      return best;
    };
    const build = t => {
      const out = [];
      if (t.kind === '@') {
        const c = getChar();
        if (!c) return out;
        const st = c.stands || [];
        out.push(...standCandidates(c, t.q, rank));
        if (portAble(c) && rank(t.q, [PORT_LB]))
          out.push({
            r: rank(t.q, [PORT_LB]),
            o: st.length,
            ins: '@' + PORT_LB,
            lb: PORT_LB,
            img: c.img,
            sub: portOn(c) ? '지금' : '스탠딩 대신 초상 칸'
          });
      } else {
        const EMO = window.OM_EMO;
        if (!EMO) return out;
        Object.values(EMO.E).forEach((e, i) => {
          const r = rank(t.q, [e.ko, e.k, ...e.al]);
          if (!r) return;
          out.push({
            r,
            o: i,
            ins: '!' + e.ko,
            lb: e.ko,
            ic: e.ic,
            sub: e.al
              .filter(a => a !== e.ko && /[가-힣]/.test(a))
              .slice(0, 3)
              .join(' · ')
          });
        });
      }
      return out.sort((a, b) => b.r - a.r || a.o - b.o).slice(0, 40);
    };
    const paint = () => {
      if (!pop) {
        pop = document.createElement('div');
        pop.className = 'acpop';
        document.body.appendChild(pop);
        pop.addEventListener('mousedown', e => e.preventDefault());
        pop.addEventListener('click', e => {
          const b = e.target.closest('.ac-it');
          if (b) {
            sel = +b.dataset.i;
            accept();
          }
        });
      }
      const EMO = window.OM_EMO;
      pop.innerHTML =
        `<div class="ac-h">${tok.kind === '@' ? '표정' : '감정 연출'} <small>↑↓ · Tab / Enter 로 넣기 · Esc</small></div>` +
        items
          .map(
            (x, i) =>
              `<button type="button" tabindex="-1" class="ac-it ${i === sel ? 'on' : ''}" data-i="${i}">${x.ic != null ? `<span class="ac-ic">${(EMO && x.ic && EMO.svg(x.ic, 'ac-svg')) || '·'}</span>` : `<i class="ac-im${x.img ? '' : ' noimg'}" style="${x.img ? `background-image:url('${cssu(x.img)}')` : ''}"></i>`}<span class="ac-tx"><b>${esc(x.ins)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span></button>`
          )
          .join('');
      const r = inp.getBoundingClientRect();
      const W = Math.min(300, Math.max(220, r.width), innerWidth - 16);
      pop.style.width = W + 'px';
      pop.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.left)) + 'px';
      const above = r.top - 8,
        below = innerHeight - r.bottom - 8;
      if (above >= 180 || above > below) {
        pop.style.top = '';
        pop.style.bottom = innerHeight - r.top + 4 + 'px';
        pop.style.maxHeight = Math.max(120, Math.min(320, above)) + 'px';
      } else {
        pop.style.bottom = '';
        pop.style.top = r.bottom + 4 + 'px';
        pop.style.maxHeight = Math.max(120, Math.min(320, below)) + 'px';
      }
      const on = pop.querySelector('.ac-it.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const update = () => {
      if (getChar() === false) return close();
      const t = curTok();
      if (!t) return close();
      const L = build(t);
      if (!L.length) return close();
      const same = tok && tok.kind === t.kind && tok.q === t.q;
      tok = t;
      if (!same) sel = 0;
      items = L;
      if (sel >= L.length) sel = 0;
      paint();
    };
    const accept = () => {
      const x = items[sel];
      if (!x || !tok) return close();
      const v = inp.value;
      const tail = v.slice(tok.e).replace(/^\s+/, '');
      const head = v.slice(0, tok.s) + x.ins + ' ';
      inp.value = head + tail;
      const p = head.length;
      try {
        inp.setSelectionRange(p, p);
      } catch (e) {}
      close();
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus({ preventScroll: true });
    };
    inp.addEventListener(
      'keydown',
      e => {
        if (!pop || !items.length || e.isComposing) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopImmediatePropagation();
          sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          paint();
          return;
        }
        if (e.key === 'Tab' || e.key === 'Enter') {
          e.preventDefault();
          e.stopImmediatePropagation();
          accept();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          close();
        }
      },
      true
    );
    inp.addEventListener('input', update);
    inp.addEventListener('click', update);
    inp.addEventListener('keyup', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') update();
    });
    inp.addEventListener('compositionend', () => setTimeout(update, 0));
    inp.addEventListener('blur', () => setTimeout(close, 120));
    addEventListener('resize', () => {
      if (pop) paint();
    });
  }
  function openExpPick(anchor, c, onPick) {
    if (document.querySelector('.spkp') && document.querySelector('.spkp')._anchor === anchor) return closeSpkPick();
    closeSpkPick();
    const st = c.stands || [];
    const cur = portOn(c) ? PORT_IDX : +c.active || 0;
    const many = st.length > 12;
    const SO = window.OM_STANDS;
    const lb = i => (i === PORT_IDX ? PORT_LB : st[i].label || '표정 ' + (i + 1));
    const portIt = portAble(c)
      ? `<button type="button" class="expp-it expp-port ${cur === PORT_IDX ? 'on' : ''}" data-i="${PORT_IDX}" data-q="${PORT_LB}" title="스탠딩 대신 초상(화자 칸 그림)으로 선다"><i class="expp-im" style="background-image:url('${cssu(c.img)}')"></i><span>${PORT_LB}</span></button>`
      : '';
    const pop = document.createElement('div');
    pop.className = 'spkp expp';
    pop._anchor = anchor;
    pop.innerHTML = `<div class="spkp-h expp-h"><b>${esc(c.name)}</b><small>표정 ${st.length}</small>${many ? '<input type="search" class="spkp-q" placeholder="표정 이름으로 찾기" autocomplete="off">' : ''}</div><div class="spkp-b" data-offilter>${SO.filterBar(st, cur)}<div class="expp-g">${portIt}${st.map((x, i) => `<button type="button" class="expp-it ${i === cur ? 'on' : ''}" ${SO.itemAttr(st, cur, i)} data-i="${i}" data-q="${esc(`${lb(i)} ${SO.nameOf(x)}`.toLowerCase())}" data-lb="${esc(lb(i))}" title="${esc(x.label ? SO.nameOf(x) : lb(i))}"><i class="expp-im${x.src ? '' : ' noimg'}" style="${x.src ? `background-image:url('${cssu(x.src)}')` : ''}"></i><span>${esc(lb(i))}</span></button>`).join('')}</div></div><div class="expp-f small dim">입력줄에 <code>@표정 "대사"</code> 로 써도 바뀐다</div>`;
    document.body.appendChild(pop);
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const W = Math.min(440, innerWidth - 16);
      pop.style.width = W + 'px';
      const below = innerHeight - r.bottom - 10,
        above = r.top - 10;
      const up = below < 320 && above > below;
      const mh = Math.max(200, Math.min(560, up ? above : below));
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
    const its = [...pop.querySelectorAll('.expp-it')];
    const pick = i => {
      closeSpkPick();
      onPick && onPick(i);
    };
    its.forEach(b => (b.onclick = () => pick(+b.dataset.i)));
    const q = pop.querySelector('.spkp-q');
    if (q) {
      q.oninput = () => {
        const v = q.value.trim().toLowerCase();
        /* 찾는 동안에는 다른 복장까지(복장을 붙인 이름으로), 지우면 다시 보던 복장만 */
        its.forEach(b => {
          b.style.display = !v || b.dataset.q.includes(v) ? '' : 'none';
          if (b.dataset.lb) b.querySelector('span').textContent = v ? b.title : b.dataset.lb;
          if (v) b.hidden = false;
        });
        if (!v) SO.applyFilter(pop.querySelector('[data-offilter]'));
      };
      if (matchMedia('(pointer:fine)').matches) setTimeout(() => q.focus(), 20);
    }
    const vis = () => its.filter(b => b.style.display !== 'none' && !b.hidden);
    const cols = () => {
      const g = pop.querySelector('.expp-g');
      return Math.max(1, getComputedStyle(g).gridTemplateColumns.split(' ').length);
    };
    pop.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeSpkPick();
        anchor.focus();
        return;
      }
      if (e.key === 'Enter' && e.target === q && !e.isComposing) {
        e.preventDefault();
        const f = vis()[0];
        if (f) pick(+f.dataset.i);
        return;
      }
      const mv = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols(), ArrowUp: -cols() }[e.key];
      if (mv && e.target !== q) {
        e.preventDefault();
        const L = vis();
        const k = L.indexOf(document.activeElement);
        const n = L[Math.max(0, Math.min(L.length - 1, (k < 0 ? L.findIndex(b => b.classList.contains('on')) : k) + mv))];
        if (n) n.focus();
      }
    });
    {
      const on = pop.querySelector('.expp-it.on');
      if (on) {
        on.scrollIntoView({ block: 'nearest' });
        if (!q && matchMedia('(pointer:fine)').matches) on.focus({ preventScroll: true });
      }
    }
    setTimeout(() => document.addEventListener('pointerdown', spkPickOut, true), 0);
  }
