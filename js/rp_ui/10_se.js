  /* ── 조각 10_se.js — 효과음 · 배너 · BGM · 상태 변화 ── */
  /* ----- 효과음: rp.se={name,src,at} 가 바뀌면 모두 한 번 울린다. 음량은 각자 (om_vol_se) ----- */
  let volSe = 0.7,
    lastSe = 0;
  try {
    volSe = +(localStorage.getItem('om_vol_se') ?? 0.7);
  } catch (e) {}
  function seUrl(name) {
    const G = (DB().se || {}).groups || {};
    for (const g in G) if (G[g][name]) return G[g][name];
    return (R().seX || {})[name] || '';
  }
  function seList() {
    const G = (DB().se || {}).groups || {};
    return G;
  }
  /* 12-22 망령 「1 · 2묶음 함께」: 방 효과음 — 이 방에서만 쓰는 소리 목록 rp.seX = {이름: 주소}. 업로더가 여는 작은 창(js/inbox_page.js)도 같은 자리에 넣는다 */
  function seRoomHtml() {
    const X = R().seX || {};
    const chips = Object.keys(X)
      .sort()
      .map(n =>
        GC.seEd
          ? `<span class="chip seed"><b>${esc(n)}</b><button class="btn xs ghost" data-gc="seren" data-n="${esc(n)}" title="이름 바꾸기">✎</button><button class="btn xs ghost danger" data-gc="sedel" data-n="${esc(n)}" title="목록에서 빼기">✕</button></span>`
          : `<button class="chip" data-gc="se" data-n="${esc(n)}" data-q="${esc(n.toLowerCase())}">${esc(n)}</button>`
      )
      .join('');
    const edit = chips ? ` <button class="btn xs ghost" data-gc="seed">${GC.seEd ? '다 고쳤다' : '고치기'}</button>` : '';
    const none = '<span class="small dim">아래에 주소를 적어 더하거나, 드롭박스 업로더의 「웹툴로」에서 「방 효과음」을 골라 보낸다</span>';
    return `<div class="gseg" data-seg><div class="small dim">이 방 효과음${edit}</div><div class="gsec">${chips || none}</div></div>`;
  }
  async function seRoomAdd(name, url) {
    const plan = window.OM_BGMLIST.addSeOps(DB().se, R().seX, [{ title: name, url }]);
    for (const [path, v] of plan.ops) await A().set(path, v);
    A().toast(plan.put.length ? `효과음 「${plan.put[0]}」을(를) 이 방에 더했다` : '이미 이 방에 있는 소리다');
  }
  async function seRoomRename(old) {
    const X = Object.assign({}, R().seX);
    const n = (prompt('효과음 이름', old) || '').trim();
    if (!n || n === old) return;
    if (seUrl(n)) return A().toast('이미 있는 이름이다');
    X[n] = X[old];
    delete X[old];
    await A().set(['rp', 'seX'], X);
  }
  const seOff = () => !!(window.OM_PREFS && window.OM_PREFS.get().seMute);
  /* 10-24 망령: 같은 소리는 한 번 받아 둔 걸 다시 쓴다 (매번 새로 받느라 컷인보다 늦게 울리던 것). 배틀 기본 효과음은 첫 클릭 뒤 미리 받아 둔다 */
  const SEC = new Map();
  /* 효과음별 손질: vol 크기 배수 · end 초에서 끊기(fade 초 동안 줄이며) */
  const SE_TUNE = { ball_open: { vol: 0.65, end: 1.9, fade: 1 } };
  function seAudio(u, tn) {
    try {
      let b = SEC.get(u);
      if (!b) {
        b = new Audio(u);
        b.preload = 'auto';
        SEC.set(u, b);
      }
      const a = b.paused || b.ended ? b : b.cloneNode();
      a.currentTime = 0;
      const v0 = Math.min(1, volSe * ((tn && tn.vol) || 1));
      a.volume = v0;
      a.play().catch(() => {});
      if (tn && tn.end) {
        const fd = tn.fade || 0.15,
          st = Date.now();
        clearInterval(a._tn);
        a._tn = setInterval(() => {
          const t = (Date.now() - st) / 1000;
          if (t >= tn.end) {
            clearInterval(a._tn);
            a.pause();
            a.volume = v0;
            return;
          }
          if (t > tn.end - fd) {
            const q = Math.max(0, (tn.end - t) / fd);
            a.volume = v0 * q * q;
          }
        }, 25);
      }
    } catch (e) {}
  }
  document.addEventListener(
    'pointerdown',
    () =>
      setTimeout(() => {
        try {
          const g = seList()['00. 기본 (배틀)'] || {};
          for (const n of ['Blow', 'Draw', 'Ping', 'fail', 'Ping2', 'cut', 'cut_critical', 'dice', 'evasion', 'Dead', 'raid_warning', 'ball_open']) {
            const u = g[n];
            if (u && !SEC.has(u)) {
              const b = new Audio(u);
              b.preload = 'auto';
              SEC.set(u, b);
            }
          }
        } catch (e) {}
      }, 1500),
    { once: true }
  );
  function playSe(name, localOnly) {
    if (seOff() && localOnly !== 'force') return;
    const u = /^https?:/.test(name) ? name : seUrl(name);
    if (!u) return;
    if (!gm()) localOnly = true;
    /* 좌석은 rp 를 못 쓰니 내 쪽에서만 울린다 */ if (localOnly) {
      seAudio(u, SE_TUNE[name]);
      return;
    }
    A().set(['rp', 'se'], { name, src: u, at: Date.now() });
  }
  /* 로그를 보고 자동 효과음: 주사위 → dice, 지시 공개 → Draw, 턴 개시 → Ping2, 공격 명중 → Blow, 급소 → cut_critical, 빗나감 → evasion, 빈사 → Dead */
  let seenLog = new Set(),
    lastBall = 0;
  function autoSe(row) {
    if (!row || !row.id || seenLog.has(row.id)) return;
    seenLog.add(row.id);
    if (seenLog.size > 500) seenLog = new Set([...seenLog].slice(-200));
    if (row.at && Date.now() - new Date(row.at).getTime() > 15000) return;
    /* 12-01 17:03 망령 「대미지 입을 때 여전히 효과음 좀 겹치는 것 같고」: 시노비 방의 배틀 기록 줄은 시노비 쪽(sg_room)이 소리를 낸다 —
       포켓몬용 자동 소리(명중 · 피해 · 랭크 글 읽기)가 같은 줄에 또 울리지 않게 */
    if (row.kind === 'battle' && ['sg', 'kg'].includes(R().sys)) return;
    try {
      if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.logFx) window.OM_BATTLE_UI.logFx(row);
    } catch (e) {} /* 11-03 감우 (검토 6 · 7): 피해 · 급소 · 빈사 · 턴 종료 순차 — 카드 연출은 소리 설정과 상관없이 (battle_ui logFx) */
    if (!unlocked) return;
    const t = String((row.data || {}).t || '');
    let n = '';
    if (row.kind === 'dice') n = 'dice';
    else if (row.kind === 'battle') {
      if (/^【공개】/.test(t)) n = 'Draw';
      else if (/^턴 개시/.test(t)) n = 'Ping2';
      else if (/급소!/.test(t)) n = 'cut_critical';
      else if (/명중\(|필중/.test(t)) n = 'Blow';
      else if (/빗나감/.test(t)) n = 'evasion';
      else if (/풀이 죽어|잠자고|저려서|얼어붙어|홀딱 반해|스스로를 공격/.test(t)) n = seUrl('fail') ? 'fail' : 'Ping';
    }
    /* 10-24 망령: 파일 없이 브라우저에서 만드는 소리 — 등장(볼 열림) · 랭크 상승/하강 · 회복 · 양측 지시 준비 완료 */
    if (!n && row.kind === 'battle') {
      const sy = k => {
        try {
          if (window.OM_CUTIN && window.OM_CUTIN.synth) window.OM_CUTIN.synth(k);
        } catch (e) {}
      };
      const h = (row.data || {}).hp;
      if (/^【준비 완료】/.test(t)) return sy('ready');
      if (/ 등장 \((좌측|우측) /.test(t)) {
        const now = Date.now();
        const ball = () => {
          if (seUrl('ball_open')) playSe('ball_open', true);
          else sy('ball');
        };
        if (now - lastBall > 90) {
          lastBall = now;
          ball();
        } else setTimeout(ball, 140);
        return;
      }
      if (h && +h.cur > +h.prev && +h.prev > 0) return sy('heal');
      if ((h && +h.cur < +h.prev) || /^【피해】/.test(t)) {
        const em = t.match(/상성 ×([\d.]+)/),
          e = em ? +em[1] : 1;
        sy(e > 1 ? 'dmg_big' : e < 1 ? 'dmg_weak' : 'dmg');
        if (/빈사!|쓰러졌다!/.test(t)) setTimeout(() => playSe('Dead', true), 650);
        return;
      }
      let d = 0;
      t.replace(/배율 ×([\d.]+) → ×([\d.]+)/g, (_, x, y) => {
        d += Math.sign(+y - +x);
      });
      if (/^【랭크·배율】/.test(t))
        t.replace(/랭크 ([+-]?\d+) → ([+-]?\d+)/g, (_, x, y) => {
          d += +y - +x;
        });
      else if (!d) {
        const mm = t.match(/(?:공격|방어|특공|특방|스피드|명중|회피)\s*(?:랭크\s*)?([+-])\d/);
        if (mm) d = mm[1] === '+' ? 1 : -1;
        else {
          const mx = t.match(/(?:공격|방어|특공|특방|스피드|명중|회피) ×([\d.]+)/);
          if (mx && +mx[1] !== 1) d = +mx[1] > 1 ? 1 : -1;
        }
      }
      if (d) return sy(d > 0 ? 'up' : 'down');
    }
    const dead = /빈사!|쓰러졌다!/.test(t);
    if (!n && !dead) return;
    if (n) playSe(n, true);
    if (dead) setTimeout(() => playSe('Dead', true), n ? 700 : 0);
  }
  function syncSe() {
    const se = R().se;
    if (!se || !se.at || se.at === lastSe) return;
    lastSe = se.at;
    if (Date.now() - se.at > 8000) return;
    if (seOff()) return;
    if (!unlocked && !gm()) return;
    seAudio(se.src);
  }
  function setVolume(kind, v) {
    if (kind === 'se') {
      volSe = v;
      try {
        localStorage.setItem('om_vol_se', v);
      } catch (e) {}
    } else {
      vol = v;
      try {
        localStorage.setItem('om_vol', v);
      } catch (e) {}
      if (audio) audio.volume = volOf(audio);
      if (PV.audio) PV.audio.volume = volOf(PV.audio);
    }
  }
  /* ----- 배너 / BGM / 상태 변화 ----- */
  /* 11-03 감우 (검토 20-2): 배너는 무대 영역 폭에 맞추고(채팅 열 · 모달을 안 덮게 — 무대가 없는 화면이면 예전처럼 화면 폭), 5.6초 뒤 0.4초 퇴장 애니메이션, 공지에 담긴 효과음(se)을 각자 소리 설정대로 */
  /* 11-15 좌석이 연 씬 공지(pub.<좌석>.banner — 좌석은 rp 를 못 쓴다)도 함께 보고 가장 새것을 띄운다 */
  function tickBanner() {
    let b = R().banner;
    {
      const P = A().ST.state.pub || {};
      for (const k in P) {
        const q = P[k] && P[k].banner;
        if (q && q.at && (!b || !b.at || +q.at > +b.at)) b = q;
      }
    }
    if (!b || !b.at || b.at === lastBanner || Date.now() - b.at > 15000) return;
    lastBanner = b.at;
    const el = document.createElement('div');
    el.className = 'banner';
    el.style.setProperty('--bc', b.color || '#d9243f');
    el.innerHTML = `<div class="bt">${esc(b.title || '')}</div>${b.text ? `<div class="bm">${esc(b.text).replace(/\n/g, '<br>')}</div>` : ''}`;
    const st = document.getElementById('rpstage');
    const q = st && st.offsetWidth ? st.getBoundingClientRect() : null;
    if (q && q.width >= 280 && q.bottom > 0 && q.top < innerHeight) {
      el.classList.add('instage');
      el.style.left = Math.round(q.left) + 'px';
      el.style.width = Math.round(q.width) + 'px';
      el.style.top = Math.round(q.top + q.height * 0.16) + 'px';
    }
    /* 6초 안에 새 공지가 오면 앞 배너를 바로 치운다 (예전엔 앞 배너의 타이머만 지워서 영영 남았다 · 점검 3-13) */
    document.querySelectorAll('body > .banner').forEach(x => x.remove());
    document.body.appendChild(el);
    if (b.se && b.se !== 'none' && Date.now() - b.at < 8000) {
      try {
        playSe(b.se, true);
      } catch (e) {}
    }
    clearTimeout(bannerT);
    bannerT = setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 420);
    }, 5600);
  }
  const bgmOff = () => !!(window.OM_PREFS && window.OM_PREFS.get().bgmMute);
  function bgmMuted(on) {
    if (on && !(gm() && (R().bgm || {}).q)) {
      if (audio) {
        fadeOut(audio);
        audio = null;
      }
      lastBgm = '';
    } else syncBgm(true);
  }
  /* 11-03 망령: ① 그룹 「이어 재생」(rp.bgm.q = seq 순서 · shuf 섞기) — 곡이 끝나면 GM 화면이 다음 곡을 모두에게 건다 (GM 이 소리를 꺼 두었어도 소리 없이 재생해 끝을 잰다)
    ② 곡이 바뀔 때 0.8초 페이드(각자 브라우저) ③ 재생 실패(죽은 링크 · 디코딩 오류)는 GM 에게 토스트 + 콘솔 목록 ⚠, 이어 재생 중이면 다음 곡으로 */
  const FADE_MS = 800;
  /* 12-22 망령 「3묶음도 해둬」: 곡마다의 손질(음량 맞추기 · 시작과 끝) — 규칙은 js/bgmlist.js, 재는 것은 js/loud.js. a._gain = 이 곡에 곱할 크기 */
  const volOf = a => vol * (a._gain == null ? 1 : a._gain);
  const EVEN_WAIT = 4000; /* 다른 화면들이 곡을 받기 시작한 다음에 */
  const GAIN_STEP = 0.04;
  function setGain(a, src) {
    const g = window.OM_BGMLIST.gainOf(R(), src);
    if (a._gain == null) a._gain = g;
    if (a._gain === g || a._gainTo === g) return;
    a._gainTo = g;
    clearInterval(a._gainT);
    a._gainT = setInterval(() => {
      const d = g - a._gain;
      a._gain = Math.abs(d) <= GAIN_STEP ? g : a._gain + Math.sign(d) * GAIN_STEP;
      if (!a._fading) a.volume = volOf(a);
      if (a._gain === g) clearInterval(a._gainT);
    }, 60);
  }
  /* 아직 안 잰 곡은 GM 화면이 처음 틀 때 한 번 재서 방에 적어 둔다 — 다음부터는 모두가 그 값을 쓴다 */
  const EVEN_TRIED = new Set();
  function measureLater(a, src) {
    const LIST = window.OM_BGMLIST;
    if (!gm() || !LIST.evenOn(R()) || LIST.metaOf(R().bgmX, src).l != null || EVEN_TRIED.has(src)) return;
    setTimeout(async () => {
      if (audio !== a || EVEN_TRIED.has(src) || LIST.metaOf(R().bgmX, src).l != null) return;
      EVEN_TRIED.add(src);
      try {
        const { l } = await (await A().ensure('loud')).read(src);
        if (l != null) for (const [path, v] of LIST.metaOps(src, { l })) await A().set(path, v);
      } catch (e) {
        console.warn('[오레마스] 곡 음량을 재지 못함', e);
      }
    }, EVEN_WAIT);
  }
  function fadeOut(a) {
    if (!a) return;
    try {
      window.OM_BGMLIST.uncue(a);
      clearInterval(a._gainT);
      a.onerror = null;
    } catch (e) {}
    const v0 = a.volume,
      t0 = Date.now();
    const iv = setInterval(() => {
      const k = 1 - (Date.now() - t0) / FADE_MS;
      if (k <= 0) {
        clearInterval(iv);
        try {
          a.pause();
          a.src = '';
          a.load();
        } catch (e) {}
        return;
      }
      try {
        a.volume = Math.max(0, v0 * k);
      } catch (e) {}
    }, 50);
  }
  function fadeIn(a) {
    if (!a) return;
    const t0 = Date.now();
    a._fading = true;
    try {
      a.volume = 0;
    } catch (e) {}
    const iv = setInterval(() => {
      if (audio !== a) {
        clearInterval(iv);
        return;
      }
      const k = (Date.now() - t0) / FADE_MS;
      if (k >= 1) {
        clearInterval(iv);
        a._fading = false;
        try {
          a.volume = volOf(a);
        } catch (e) {}
        return;
      }
      try {
        a.volume = volOf(a) * k;
      } catch (e) {}
    }, 50);
  }
  const BGMBAD = (() => {
    try {
      return JSON.parse(localStorage.getItem('om_bgmbad') || '{}') || {};
    } catch (e) {
      return {};
    }
  })();
  function bgmBadSet(src, msg) {
    if (!src) return;
    if (msg === null) delete BGMBAD[src];
    else BGMBAD[src] = { m: String(msg || '재생 실패').slice(0, 80), at: Date.now() };
    try {
      localStorage.setItem('om_bgmbad', JSON.stringify(BGMBAD));
    } catch (e) {}
  }
  function bgmErrMsg(a) {
    const e = a && a.error;
    if (!e) return '재생 실패';
    return (
      { 1: '중단됨', 2: '받지 못함 (주소 · 네트워크)', 3: '디코딩 오류 (파일이 깨졌거나 형식)', 4: '지원하지 않는 형식 · 없는 주소' }[e.code] ||
      '재생 실패'
    );
  }
  function bgmNextPick(b) {
    const G = bgmGroups();
    const ss = Object.keys(G[b.group] || {}).sort();
    if (!ss.length) return null;
    const i = ss.indexOf(b.title);
    if (b.q === 'shuf') {
      if (ss.length === 1) return ss[0];
      let p = ss[Math.floor(Math.random() * ss.length)];
      if (p === b.title) p = ss[(ss.indexOf(p) + 1) % ss.length];
      return p;
    }
    return ss[(i + 1) % ss.length];
  }
  const BGQ = { busy: false };
  async function bgmAdvance(b, why) {
    if (!gm() || !b || !b.q || BGQ.busy) return;
    BGQ.busy = true;
    try {
      await new Promise(r => setTimeout(r, 200 + Math.random() * 500)); /* GM 창이 둘이면 한쪽만 — 잠깐 기다렸다가 아직 그 곡이면 */
      const cur = R().bgm || {};
      if (cur.src !== b.src || cur.at !== b.at) return;
      const G = bgmGroups();
      const ss = Object.keys(G[b.group] || {});
      const tried = new Set([b.title]);
      let pick = bgmNextPick(b);
      while (pick && BGMBAD[bgmUrl(b.group, pick)] && tried.size < ss.length) {
        tried.add(pick);
        pick = bgmNextPick(Object.assign({}, b, { title: pick }));
      } /* 실패로 표시된 곡은 건너뛴다 */
      if (!pick || (ss.length > 1 && pick === b.title && why === 'error')) return;
      await playAll(b.group, pick, null, b.q);
    } finally {
      BGQ.busy = false;
    }
  }
  function bgmHook(a, b) {
    setGain(a, b.src);
    window.OM_BGMLIST.cue(a, window.OM_BGMLIST.metaOf(R().bgmX, b.src), b.q ? () => audio === a && bgmAdvance(b, 'ended') : null);
    a.onplaying = () => {
      if (audio === a) BGQ.errs = 0;
    };
    a.onerror = () => {
      if (audio !== a) return;
      const msg = bgmErrMsg(a);
      bgmBadSet(b.src, msg);
      console.warn('[오레마스] BGM 재생 실패', b.title, msg);
      if (gm()) {
        A().toast(`⚠ BGM 재생 실패 — ${b.title || '곡'}: ${msg}`);
        if (b.q) {
          BGQ.errs = (BGQ.errs || 0) + 1;
          if (BGQ.errs >= 3) {
            A().toast('⚠ 곡이 연달아 실패해서 이어 재생을 멈춘다 — 「링크 점검」으로 확인해 줘');
            return;
          }
          bgmAdvance(b, 'error');
        }
      }
    };
  }
  /* 12-22: 곡이 하나뿐인 그룹을 이어 재생하면 다음 곡도 같은 주소다 — 끝나서 멈춰 있던 화면(플레이어 쪽)이 그대로 조용해지지 않게 처음부터 다시 */
  let lastBgmAt = 0;
  function replayIfEnded(a, b) {
    const again = !!b.at && b.at !== lastBgmAt;
    lastBgmAt = b.at;
    if (!again || !a.paused) return;
    a.currentTime = window.OM_BGMLIST.metaOf(R().bgmX, b.src).a || 0;
    a.play().catch(() => {});
  }
  function syncBgm(force) {
    const b = R().bgm;
    const src = (b && b.src) || '';
    const drive = !!(gm() && b && b.q && src); /* drive: 소리를 못 내도 끝을 재야 한다 */
    const stop = () => {
      if (audio) {
        fadeOut(audio);
        audio = null;
      }
      lastBgm = '';
    };
    if (bgmOff() && !drive) {
      stop();
      return;
    } /* 내 설정에서 BGM 정지 */
    if (!src) {
      stop();
      return;
    }
    if (!unlocked && !drive) return;
    const silent = bgmOff() || !unlocked;
    if (src === lastBgm && !force && audio) {
      if (audio.muted !== silent) {
        audio.muted = silent;
        if (!silent && !audio._fading) audio.volume = volOf(audio);
      }
      bgmHook(audio, b);
      replayIfEnded(audio, b);
      return;
    }
    if (src !== lastBgm || force) {
      if (audio) fadeOut(audio);
      const a = new Audio(src);
      a.preload = 'auto';
      a.muted = silent;
      bgmBadSet(src, null);
      bgmHook(a, b);
      audio = a;
      lastBgm = src;
      lastBgmAt = b.at;
      a.play().catch(e => {
        if (audio === a && !/NotAllowed|NotSupported|Abort/.test(String(e && e.name))) console.warn('[오레마스] BGM', e);
      });
      if (!silent) fadeIn(a);
      measureLater(a, src);
    }
  }
