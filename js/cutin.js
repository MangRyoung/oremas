/* ---------- 연출 오버레이 (맵툴 Lib:pokemon 의 js_cutin_p5 / js_cut / turn_overlay 를 옮김) ----------
   · fire(list)  : 지시·포텐셜 발동 컷인 (띠 + 카드 + 큰 글씨). list 가 2개면 VS 모양으로 둘 다
   · vs(L,R)     : 시합 개시 VS 컷인
   · raid(opt)   : 경고(위험 등장) 연출
   · phase(text) : 페이즈 띠 (지시 준비 / 턴 개시 / 행동 순서 / 행동 처리 / 턴 종료)
   · seal(D)     : 령주 발동 연출 ({name, use, left})
   · evo(D)      : 메가진화 · 폼체인지 · 폼 복귀 연출 ({kind:'mega'|'form'|'back', from:{name,img}, to:{name,img}, color})
   · np(D)       : 보구 연출 ({img, name, title}) — 채팅 /보구
   보내는 쪽은 바로 그리고 broadcast 로 같은 방의 모두에게 보낸다 (저장하지 않는다). */
'use strict';
window.OM_CUTIN = (() => {
  const DBS = () => window.OM_STORE,
    A = () => window.OM_APP;
  const esc = s =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const cfg = () => Object.assign({ sc: 70, pos: 'mid', dim: 1, dur: 0, on: 1 }, (((A() && A().ST.state) || {}).rp || {}).cutin || {});
  function se(name) {
    try {
      if (window.OM_RP_UI) window.OM_RP_UI.playSe(name, true);
    } catch (e) {}
  }
  function sfx(name) {
    try {
      const U = window.OM_RP_UI;
      if (!U || !U.seUrlOf(name)) return false;
      U.playSe(name, true);
      return true;
    } catch (e) {
      return false;
    }
  }
  function root(id) {
    let r = document.getElementById(id);
    if (r) r.remove();
    r = document.createElement('div');
    r.id = id;
    document.body.appendChild(r);
    return r;
  }

  /* ----- 발동 컷인 (10-23 망령 새 디자인): 보는 사람의 화면 테마(P5 · P3 · P4)를 따른다. 둘이면 양쪽 끝에서 날아와 가운데서 쾅 → VS.
    c = {src 그림, tag 위 작은 글, ment 큰 글(『이름』), line 컷인 대사, color, gh 띠 뒤 글자} ----- */
  const letters = s => [...String(s)].map((ch, i) => `<i style="--i:${i}">${ch === ' ' ? '&nbsp;' : esc(ch)}</i>`).join('');
  /* 01-02 망령 「테마 다섯」: 컷인 모양 셋 — 5 예고장(P5) · 3 빛나는 화면(칼데아) · 4 띠 판(나머지. 색은 css/themes.css 의 --ci-*) */
  const CUT_LOOK = { p5: '5', cd: '3' };
  const vt = () => CUT_LOOK[document.documentElement.getAttribute('data-vt')] || '4';
  /* 글자가 띠 칸 밖으로 삐져나가지 않게: 가로는 그림 옆 ~ 화면 끝, 세로는 띠 높이 안으로 줄인다 */
  function fitTxt(r) {
    r.querySelectorAll('.c2-side').forEach(sd => {
      const t = sd.querySelector('.c2-txt'),
        po = sd.querySelector('.c2-por');
      if (!t) return;
      t.style.removeProperty('--k');
      const k = parseFloat(getComputedStyle(sd).getPropertyValue('--k')) || 1;
      const nar = r.classList.contains('c2-nar');
      const aw = nar || !po ? innerWidth * 0.88 : innerWidth - po.offsetWidth - (14 * innerWidth) / 100;
      const ah = sd.offsetHeight * 0.8;
      const f = Math.min(1, aw / Math.max(1, t.offsetWidth), ah / Math.max(1, t.offsetHeight));
      if (f < 1) t.style.setProperty('--k', k * f);
    });
  }
  /* 12-22 망령 「3인 기준으론 포텐셜 발동 컷씬 너비 좀 늘려야겠다. 양 옆 둘이 좀 짤리네」: 여럿이 한 장에 든 그림(c.wide — 함께 지시로 합친 그림 · 팀 그림)은
     세로로 긴 틀 대신 정사각 틀(css .c2-wide)에 담는다. 글이 그림과 겹치지 않게 그림 너비 + 틈만큼 민다 */
  function porGap(c) {
    return c.wide ? 68 : 42;
  }
  function fireLocal(list) {
    const C = cfg();
    if (String(C.on) === '0') return;
    list = (list || []).slice(0, 2);
    if (!list.length) return;
    const dual = list.length > 1;
    if (dual && list[0].side === 'right' && list[1].side === 'left')
      list = [list[1], list[0]]; /* 11-03: 좌측 진영이 왼쪽 자리에 (side 는 battle_ui cutFire 가 준다) */
    let K = parseFloat(C.sc);
    if (!(K > 0)) K = 70;
    K = Math.max(40, Math.min(120, K)) / 70; /* 방 설정 「컷인 크기」 70 이 기본 크기 */
    {
      const pc = window.OM_PREFS ? +window.OM_PREFS.get().cutin : 100;
      if (pc > 0) K *= pc / 100;
    } /* 내 설정 「컷인」 크기 */
    const POS = C.pos || 'mid',
      DIM = String(C.dim) === '0' ? 0 : 1,
      DUR = parseFloat(C.dur);
    const END = DUR > 0 ? DUR : dual ? 3.6 : 3.1;
    const nar = innerWidth / Math.max(1, innerHeight) < 1;
    const u = Math.min(innerHeight / 100, (innerWidth / 100) * 1.5);
    const r = root('cut2');
    r.className = `c2 c2${vt()}${dual ? ' c2-vs' : ''}${nar ? ' c2-nar' : ''}`;
    r.style.cssText = `--u:${u}px;--end:${END}s`;
    if (dual) r.style.setProperty('--k', 0.74 * K);
    else r.style.setProperty('--k', K);
    let h = `<div class="c2-dim" ${DIM ? '' : 'style="display:none"'}></div><div class="c2-shake">`;
    list.forEach((c, i) => {
      const L = !dual || i === 0;
      const nm = String(c.ment || c.name || '');
      let fs = dual ? 10 : 12.5;
      if (nm.length > 7) fs = (fs * 7) / nm.length;
      const y = dual ? '' : `--y:${POS === 'top' ? 30 : POS === 'bot' ? 70 : 50}vh;`;
      const gh = c.gh || (/지시|지령/.test(String(c.tag || '')) ? 'ORDER' : 'POTENTIAL');
      const pic = !!c.src;
      /* 11-03 감우 (검토 10): 동시 컷인은 좌/우 진영을 색 보더(--pc: 좌 파랑 · 우 빨강, 부르는 쪽이 준다)와 작은 PLAYER / RIVAL 글자로 가른다 (VS 컷인 v3-side 와 같은 말) */
      const who = dual ? `<span class="c2-who">${c.side ? (c.side === 'left' ? 'PLAYER' : 'RIVAL') : L ? 'PLAYER' : 'RIVAL'}</span>` : '';
      h += `<div class="c2-side ${L ? 'c2-L' : 'c2-R'}${c.wide ? ' c2-wide' : ''}" style="${y}--pc:${esc(c.color || (dual && L ? '#1f6fd1' : '#e3101f'))};${c.cc && c.color ? `--pcc:${esc(c.color)};` : ''}--rot:${dual ? -9 : -7}deg;--org:${L ? '0%' : '100%'};--d0:0s;--fs:calc(var(--u)*${fs});--px:${L ? -60 : 60}vw;--tx:${L ? 40 : -40}vw">
    <div class="c2-band"><div class="c2-w"></div><div class="c2-c"></div><div class="c2-k"></div><div class="c2-g">${gh} ${gh} ${gh}</div></div>
    ${pic ? `<div class="c2-por" style="${L ? 'left:7vw' : 'right:7vw'}"><div class="c2-sh"></div><div class="c2-fr"></div><div class="c2-im" style="background-image:url('${esc(c.src)}')"></div></div>` : ''}
    <div class="c2-txt" style="${nar || !pic ? (L ? 'left:6vw' : 'right:6vw;text-align:right') : L ? `left:calc(7vw + var(--u)*${porGap(c)}*var(--k))` : `right:calc(7vw + var(--u)*${porGap(c)}*var(--k));text-align:right`}">${who}${c.tag ? `<span class="c2-tag">${esc(c.tag)}</span>` : ''}<span class="c2-name">${letters(nm)}</span>${c.line ? `<span class="c2-line">${/^[\x20-\x7e]+$/.test(String(c.line)) ? esc(c.line) : '「' + esc(String(c.line).replace(/^「|」$/g, '')) + '」'}</span>` : ''}</div></div>`;
    });
    if (dual) {
      let sp = '';
      for (let a = 0; a < 360; a += 30) sp += `<i style="--a:${a + 8}deg"></i>`;
      h += `<div class="c2-crack"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="0,62 22,55 30,58 41,50 47,53 53,46 60,49 70,42 79,45 100,36" fill="none" stroke="#fff" vector-effect="non-scaling-stroke" style="stroke-width:6px"/></svg></div><div class="c2-ring"></div><div class="c2-spark">${sp}</div><div class="c2-vsw"><div class="c2-burst"></div><b>VS</b></div>`;
    }
    h += '</div><div class="c2-flash"></div>';
    r.innerHTML = h;
    fitTxt(r);
    [120, 400].forEach(ms =>
      setTimeout(() => {
        if (r.parentNode) fitTxt(r);
      }, ms)
    ); /* 글꼴이 늦게 오면 한 번 더 잰다 */
    if (!list.some(c => c.se && c.se !== 'cut')) {
      if (dual) setTimeout(() => synth('hit'), 600);
      else setTimeout(() => synth('slam'), 70);
    } /* 따로 고른 효과음이 있으면 그것만 */
    setTimeout(
      () => {
        if (r.parentNode) r.remove();
      },
      (END + 0.45) * 1000
    );
  }
  /* 효과음 덧대기 (10-23 망령): 파일 없이 브라우저에서 바로 만든다 — VS 충돌 순간 「쾅」 · 혼자일 때 글자 박히는 「탁」. 효과음 끄기 · 음량 설정을 따른다 */
  let AC = null,
    MX = null;
  /* 12-01 망령 「효과음 너무 크다 좀 줄이도록」: scale = 이 소리만 작게(0~1) — 시노비 플롯 화면이 0.3 으로 부른다 */
  function synth(kind, scale) {
    try {
      if (window.OM_PREFS && window.OM_PREFS.get().seMute) return;
      {
        const U = window.OM_RP_UI;
        if (U && U.seUrlOf && U.seUrlOf('syn_' + kind)) {
          U.playSe('syn_' + kind, true);
          return;
        }
      }
      /* 10-26: 효과음 목록에 「syn_<종류>」 파일이 있으면 그걸 울린다 (블아 효과음 교체안) — 없으면 아래 합성음 */ let v = 0.7;
      try {
        v = +(localStorage.getItem('om_vol_se') ?? 0.7);
      } catch (e) {}
      v *= scale > 0 ? scale : 1;
      if (!(v > 0)) return;
      if (!AC) {
        AC = new (window.AudioContext || window.webkitAudioContext)();
        MX = AC.createDynamicsCompressor();
        MX.threshold.value = -14;
        MX.knee.value = 8;
        MX.ratio.value = 4;
        MX.attack.value = 0.003;
        MX.release.value = 0.18;
        const OUT = AC.createGain();
        OUT.gain.value = 1.35;
        MX.connect(OUT);
        OUT.connect(AC.destination);
      } /* 10-25: 압축 뒤 한 번 더 키운다 (맥아리 없다는 말) */
      if (AC.state === 'suspended') AC.resume();
      const t = AC.currentTime + 0.01;
      /* 음 하나: 파형 · 시작 · 길이 · 크기 · (끝 높이) — 짧게 올라갔다 부드럽게 줄어든다 */
      const tone = (f, ty, st, du, gn, f2) => {
        const o = AC.createOscillator(),
          g = AC.createGain();
        o.type = ty;
        o.frequency.setValueAtTime(f, t + st);
        if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + st + du * 0.8);
        g.gain.setValueAtTime(0, t + st);
        g.gain.linearRampToValueAtTime(v * gn, t + st + Math.min(0.012, du / 4));
        g.gain.exponentialRampToValueAtTime(0.0005, t + st + du);
        o.connect(g);
        g.connect(MX);
        o.start(t + st);
        o.stop(t + st + du + 0.02);
      };
      /* 잡음: 필터 종류 · 높이(끝 높이) · 시작 · 길이 · 크기 */
      const noise = (ft, f, st, du, gn, f2, q) => {
        const len = Math.floor(AC.sampleRate * du),
          buf = AC.createBuffer(1, len, AC.sampleRate),
          d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const n = AC.createBufferSource(),
          fl = AC.createBiquadFilter(),
          g = AC.createGain();
        n.buffer = buf;
        fl.type = ft;
        fl.Q.value = q || 0.8;
        fl.frequency.setValueAtTime(f, t + st);
        if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + st + du);
        g.gain.setValueAtTime(0, t + st);
        g.gain.linearRampToValueAtTime(v * gn, t + st + du * (f2 ? 0.6 : 0.04));
        g.gain.exponentialRampToValueAtTime(0.0005, t + st + du);
        n.connect(fl);
        fl.connect(g);
        g.connect(MX);
        n.start(t + st);
        n.stop(t + st + du);
      };
      if (kind === 'siren') {
        for (let k = 0; k < 6; k++) tone(k % 2 ? 620 : 880, 'square', k * 0.26, 0.24, 0.07);
        return;
      }
      if (kind === 'slam') {
        /* 발동 컷인: 띠가 쓸고 지나가는 「쉭」 → 글자 박히는 「쾅」 + 쨍 */
        /* 10-25 망령: 자주 듣는 소리라 경쾌하게 — 짧은 「휙」 → 탄력 있는 「탁!」(짧은 잡음 + 통통 튀는 중음) → 밝게 올라가는 두 음 「띠링」. 저음은 살짝만 */
        noise('bandpass', 900, 0, 0.14, 0.32, 6000, 1.4);
        noise('highpass', 3000, 0.14, 0.03, 0.55);
        tone(520, 'square', 0.14, 0.09, 0.14, 260);
        tone(140, 'sine', 0.14, 0.22, 0.45, 70);
        tone(1046, 'triangle', 0.18, 0.16, 0.13);
        tone(1568, 'triangle', 0.25, 0.28, 0.11);
        tone(2093, 'sine', 0.25, 0.22, 0.04);
        return;
      }
      if (kind === 'hit') {
        /* VS 충돌 */
        tone(140, 'sine', 0, 0.7, 1.0, 34);
        tone(62, 'sine', 0, 1.0, 0.85, 28);
        noise('highpass', 2600, 0, 0.04, 0.7);
        noise('lowpass', 1800, 0, 0.45, 0.9, 160);
        tone(260, 'square', 0, 0.18, 0.18, 80);
        tone(1100, 'triangle', 0.01, 0.45, 0.04);
        return;
      }
      if (kind === 'ball') {
        /* 몬스터볼 열림: 딸깍 → 퐁 → 반짝 */
        noise('highpass', 3200, 0, 0.022, 0.42);
        tone(1900, 'square', 0, 0.018, 0.04);
        noise('highpass', 2600, 0.03, 0.018, 0.25);
        tone(560, 'triangle', 0.05, 0.3, 0.16, 2500);
        tone(574, 'triangle', 0.05, 0.3, 0.14, 2560);
        tone(280, 'sine', 0.05, 0.2, 0.18, 1150);
        noise('bandpass', 1800, 0.06, 0.32, 0.17, 8200, 1.1);
        [2637, 3136, 2349, 3520, 2794, 3951].forEach((f, i) => tone(f, 'sine', 0.17 + i * 0.042, 0.28 - i * 0.015, 0.055 - i * 0.004));
        return;
      }
      if (kind === 'ready') {
        tone(988, 'triangle', 0, 0.22, 0.2);
        tone(1319, 'triangle', 0.11, 0.38, 0.18);
        return;
      } /* 양측 준비 완료: 가벼운 「띵동」 */
      if (kind === 'up') {
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 'triangle', i * 0.06, 0.2, 0.23));
        tone(2093, 'sine', 0.24, 0.3, 0.05);
        return;
      } /* 랭크 상승 */
      if (kind === 'down') {
        [784, 622, 494].forEach((f, i) => tone(f, 'triangle', i * 0.08, 0.24, 0.23, f * 0.94));
        return;
      } /* 랭크 하강 */
      if (kind === 'dmg') {
        noise('lowpass', 1900, 0, 0.13, 0.5);
        tone(125, 'sine', 0, 0.2, 0.6, 58);
        return;
      } /* 피해 (보통 · 상태 이상 · 반동 등) */
      if (kind === 'dmg_big') {
        noise('bandpass', 1100, 0, 0.2, 0.6, 280, 1);
        tone(160, 'sine', 0, 0.32, 0.75, 42);
        tone(95, 'square', 0.0, 0.18, 0.12, 40);
        noise('lowpass', 2600, 0.075, 0.14, 0.5);
        tone(140, 'sine', 0.075, 0.26, 0.6, 45);
        return;
      } /* 효과가 굉장했다 (상성 ×2 이상): 두 번 「콰직」 */
      if (kind === 'dmg_weak') {
        noise('lowpass', 650, 0, 0.1, 0.38);
        tone(92, 'sine', 0, 0.14, 0.38, 62);
        return;
      } /* 효과가 별로 (상성 ×1 미만): 둔한 「툭」 */
      if (kind === 'heal') {
        [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 'sine', i * 0.07, 0.6, 0.08));
        noise('bandpass', 6000, 0, 0.5, 0.05, 9000, 2);
        return;
      } /* 회복 */
    } catch (e) {}
  }
  /* 양측이 2.5초 안에 잇달아 발동하면 둘을 한 화면(VS 꼴)에 — 맵툴 cutin_last. 보낸 쪽·받는 쪽 모두 같은 규칙으로 합친다 */
  let lastFire = null;
  function showFire(c) {
    const now = Date.now();
    let list = [c];
    if (lastFire && now - lastFire.t < 2500 && lastFire.c.tok !== c.tok) {
      list = [lastFire.c, c];
      lastFire = null;
    } else lastFire = { t: now, c };
    fireLocal(list);
  }
  function preview() {
    fireLocal([{ tok: 'pv', src: '', tag: '미리 보기', ment: '『컷인 크기』', line: '이 크기로 나온다', color: '#e4002b' }]);
  }
  function fire(c) {
    c = c || {};
    {
      const IM = window.OM_BATTLE_UI && window.OM_BATTLE_UI.illuMask;
      if (IM) {
        try {
          c = IM(c);
        } catch (e) {}
      }
    }
    /* 11-05 일루젼 */ const S = c.se && c.se !== 'cut' ? c.se : '';
    if (S) se(S);
    showFire(c);
    DBS().broadcast({ t: 'cutin', k: 'fire', c, se: S });
  } /* 옛 「cut」 은 급소 소리로만 쓴다 */

  /* ----- VS 시합 개시 / 경고 ----- */
  /* 10-24 망령 새 디자인: 양쪽 판이 대각선으로 날아와 가운데서 부딪히고 VS 가 박힌다 (테마 P5 · P3 · P4, 휴대폰 세로는 위아래로) */
  const vU = () => Math.min(innerHeight / 100, (innerWidth / 100) * 1.5),
    vNar = () => innerWidth / Math.max(1, innerHeight) < 1;
  /* 볼은 여섯 칸이 기본이고 7 · 8체 파티면 그만큼 (12-31 망령 「8체까지 되게 해」) */
  const ballN = L => Math.max(6, Math.min(8, (L || []).length));
  function vsPane(S, L) {
    S = S || {};
    const mons = S.mons || [],
      bl = S.balls || [];
    const balls = Array.from({ length: ballN(bl) }, (_, i) => {
      if (bl[i] == null) return '<i class="v3-ball none"></i>';
      const m = mons[i] || {};
      return `<i class="v3-ball${bl[i] ? '' : ' dead'}" style="--bi:${i}" title="${esc(m.name || '')}">${m.img ? `<img src="${esc(m.img)}" alt="">` : ''}</i>`;
    }).join('');
    const rk = String(S.sub || '')
      .split('·')
      .map(x => x.trim())
      .filter(Boolean)
      .map(x => {
        const k = x.split(' ')[0],
          v = x.slice(k.length).trim();
        return `<span><small>${esc(k)}</small><b>${esc(v || '-')}</b></span>`;
      })
      .join('');
    /* 10-26: 한 진영에 트레이너 여럿(개인전 · 따로 세우기) — 그림 둘, 볼은 트레이너마다 한 줄 */
    const ballRow = P =>
      Array.from({ length: ballN(P.balls) }, (_, i) => {
        const b0 = (P.balls || [])[i];
        if (b0 == null) return '<i class="v3-ball none"></i>';
        const m = (P.mons || [])[i] || {};
        return `<i class="v3-ball${b0 ? '' : ' dead'}" style="--bi:${i}" title="${esc(m.name || '')}">${m.img ? `<img src="${esc(m.img)}" alt="">` : ''}</i>`;
      }).join('');
    const multi = Array.isArray(S.parts) && S.parts.length > 1;
    const rows = multi
      ? S.parts.map(P => `<div class="v3-brow">${P.t ? `<small>${esc(P.t)}</small>` : ''}<div class="v3-balls">${ballRow(P)}</div></div>`).join('')
      : `<div class="v3-balls">${balls}</div>`;
    return `<div class="v3-pane ${L ? 'v3-L' : 'v3-R'}${multi ? ' v3-multi' : ''}${S.img3 ? ' v3-trio' : ''}"><div class="v3-bg"></div><div class="v3-lines"></div><div class="v3-por${S.img ? '' : ' none'}"${S.img ? ` style="background-image:url('${cssu(S.img)}')"` : ''}></div>${[S.img2, S.img3].map((u, i) => (u ? `<div class="v3-por v3-por${i + 2}" style="background-image:url('${cssu(u)}')"></div>` : '')).join('')}
   <div class="v3-plate"><div class="v3-side">${S.solo ? 'FREE FOR ALL' : L ? 'PLAYER' : 'RIVAL'}</div><div class="v3-nm">${esc(S.p ? '《' + S.p + '》' : S.t || '???')}</div>${rk ? `<div class="v3-rk">${rk}</div>` : ''}${rows}</div></div>`;
  }
  function vsLocal(D) {
    D = D || {};
    const r = root('cut');
    const nar = vNar();
    const sa = nar
      ? 90 - (Math.atan((0.1 * innerHeight) / innerWidth) * 180) / Math.PI
      : (Math.atan((0.14 * innerWidth) / innerHeight) * 180) / Math.PI;
    r.className = `v3 v3${vt()}${nar ? ' v3-nar' : ''}`;
    r.style.cssText = `--u:${vU()}px;--sa:${sa.toFixed(2)}deg`;
    let sp = '';
    for (let a = 0; a < 360; a += 30) sp += `<i style="--a:${a + 12}deg"></i>`;
    r.innerHTML = `<div class="v3-dim"></div><div class="v3-shake">${vsPane(D.L, 1)}${vsPane(D.R, 0)}<div class="v3-seam"></div><div class="v3-ring"></div><div class="v3-spark">${sp}</div><div class="v3-vs"><b>V</b><b>S</b></div></div><div class="v3-top"><span>BATTLE START</span></div><div class="v3-flash"></div>`;
    setTimeout(() => synth('hit'), 560);
    setTimeout(() => {
      if (r.parentNode) r.remove();
    }, 4500);
  }
  /* 경고: 붉은 경보 + 기울어진 경고 테이프 + 글리치 WARNING → 실루엣이 드러나는 강적 · 레이드 HP 칸 */
  function raidLocal(D) {
    D = D || {};
    const r = root('cut');
    r.className = `r3 v3${vt()}${vNar() ? ' v3-nar' : ''}`;
    r.style.cssText = `--u:${vU()}px`;
    const one = D.tape ? String(D.tape) : '⚠ WARNING ⚠ 레이드 보스 출현';
    let msg = '';
    for (let i = 0; i < 8; i++) msg += `<span>${esc(one)}</span>`;
    const x = parseInt(D.x, 10);
    let marks = '';
    if (x > 1 && x <= 20) for (let k = 1; k < x; k++) marks += `<b style="left:${(k * 100) / x}%"></b>`;
    const nohp = String(D.nohp) === '1';
    const title = D.title ? String(D.title) : '레이드 배틀 : ' + (D.x || '?');
    r.innerHTML = `<div class="r3-dark"></div><div class="r3-vig"></div><div class="r3-scan"></div>
   <div class="r3-tape t"><div>${msg}${msg}</div></div><div class="r3-tape b"><div>${msg}${msg}</div></div>
   <div class="r3-warn"><b data-t="WARNING">WARNING</b></div>
   <div class="r3-shake"><div class="r3-boss"><div class="r3-glow"></div><div class="r3-im${D.img ? '' : ' none'}"${D.img ? ` style="background-image:url('${cssu(D.img)}')"` : ''}></div><div class="r3-fr"></div></div>
    <div class="r3-ttl"><div class="a">${esc(D.label || 'RAID BATTLE')}</div><div class="b">${esc(title)}</div>${D.n ? `<div class="n">${esc(D.n)}</div>` : ''}${D.ph > 0 ? `<div class="c">PHASE ${esc(D.ph)}</div>` : ''}</div>
    ${nohp ? '' : `<div class="r3-hp"><i></i>${marks}</div>`}</div><div class="r3-flash"></div>`;
    if (!nohp) {
      let p = parseFloat(D.hp);
      if (!(p >= 0)) p = 100;
      setTimeout(() => {
        const f = r.querySelector('.r3-hp i');
        if (f) f.style.width = Math.min(p, 100) + '%';
      }, 2500);
    }
    if (!sfx('raid_warning')) synth('siren');
    setTimeout(() => {
      if (r.parentNode) r.remove();
    }, 5400);
  } /* 맵툴에서 쓰던 경고음. 목록에 없으면 브라우저 사이렌 */
  function fit(r) {
    const f = () => {
      const s = Math.min(window.innerWidth / 960, window.innerHeight / 540) * 0.94;
      r.style.setProperty('--s', s > 0 ? s : 1);
    };
    f();
    [30, 80, 160, 320].forEach(ms => setTimeout(f, ms));
  }
  function vs(L, R) {
    vsLocal({ L, R });
    DBS().broadcast({ t: 'cutin', k: 'vs', L, R });
  }
  function raid(D) {
    raidLocal(D);
    DBS().broadcast({ t: 'cutin', k: 'raid', D });
  }

  /* ----- 페이즈 띠 (turn_overlay): 화면 위 가운데에 잠깐 ----- */
  /* 11-03 감우 (검토 9): small = 작은 띠 0.9s (교대 · 행동 순서 · 행동 처리) — 큰 띠(턴 개시 · 턴 종료)는 2.3s 그대로 */
  function phaseLocal(text, sub, small) {
    const r = root('phov');
    r.className = 'phov' + (small ? ' sm' : '');
    r.innerHTML = `<div class="phin"><div class="pht">${esc(text)}</div>${sub ? `<div class="phs">${esc(sub)}</div>` : ''}</div>`;
    const hold = small ? 600 : 1800,
      end = small ? 900 : 2300;
    setTimeout(() => r.classList.add('out'), hold);
    setTimeout(() => {
      if (r.parentNode) r.remove();
    }, end);
  }
  function phase(text, sub, small) {
    phaseLocal(text, sub, small);
    DBS().broadcast({ t: 'cutin', k: 'phase', text, sub, small: small ? 1 : 0 });
  }

  /* ----- 진화 연출: 메가진화(빛 고치 → 실루엣 깜빡임 → 번쩍 → 새 모습 + 무지개 고리) · 폼체인지(띠 위에서 실루엣이 돌며 바뀜) · 폼 복귀 ----- */
  function evoLocal(D) {
    D = D || {};
    if (String(cfg().on) === '0') return;
    const r = root('cut');
    r.className = 'cutov evo ' + (D.kind === 'mega' ? 'ev-mega' : 'ev-form');
    fit(r);
    const im = (x, c) => (x && x.img ? `<img class="${c}" src="${esc(x.img)}" alt="">` : `<i class="${c} ev-ball"></i>`);
    const fr = D.from || {},
      to = D.to || {};
    const col = D.color || '#e3101f';
    const title = D.kind === 'mega' ? '메가진화' : D.kind === 'back' ? '원래 모습으로' : D.label || '폼체인지';
    /* 11-26 05:08 망령 「연출 도중 포트가 토지신에서 토지신으로 변한다」: 폼 그림이 따로 없으면(앞뒤 그림이 같으면) 뒤집히는 연출 없이 그 그림 하나만 */
    const same = !!(fr.img && to.img && fr.img === to.img) || (!fr.img && !to.img);
    const MON = same ? im(to.img ? to : fr, 'ev-same') : im(fr, 'ev-a') + im(to, 'ev-b');
    if (D.kind === 'mega') {
      r.innerHTML = `<div class="full ev-dim"></div><div class="stage">
    <div class="ev-rays"></div><div class="ev-orb"><i></i><i></i><i></i></div>
    <div class="ev-mon">${MON}</div>
    <div class="ev-ring"></div><div class="ev-ring r2"></div>
    <div class="ev-txt"><div class="ev-t1">${esc(fr.name || '')}의</div><div class="ev-t2">${esc(title)}!</div><div class="ev-t3">「${esc(to.name || '')}」</div></div></div><div class="full ev-flash"></div>`;
      setTimeout(() => r.remove(), 5200);
    } else {
      r.style.setProperty('--ec', col);
      r.innerHTML = `<div class="full ev-dim"></div><div class="ev-band"></div><div class="stage">
    <div class="ev-mon">${MON}</div><div class="ev-spark"></div>
    <div class="ev-txt"><div class="ev-t2">${esc(title)}</div><div class="ev-t3">${to.name && to.name !== fr.name ? `${esc(fr.name || '')} → 「${esc(to.name)}」` : `「${esc(fr.name || to.name || '')}」`}</div></div></div><div class="full ev-flash"></div>`;
      setTimeout(() => r.remove(), 3400);
    }
  }
  /* 11-04 20:40 망령 「메가진화 효과음 어디 갔어?」: 메가진화는 「Mega」 효과음(효과음 DB 00. 기본), 없으면 cut */
  const evoSe = D => {
    const U = window.OM_RP_UI;
    if (D && (D.kind === 'mega' || D.kind === 'form') && U && U.seUrlOf && U.seUrlOf('Mega')) se('Mega');
    else se('cut');
  }; /* 20:46 망령 「폼체인지 할 때도 Mega 효과음」 — 원래 모습으로(back)는 cut */
  function evo(D) {
    evoLocal(D);
    evoSe(D);
    DBS().broadcast({ t: 'cutin', k: 'evo', D });
  }

  /* ----- 령주 연출: 붉은 어둠 → 손등의 문양 세 획이 떠오름 → 쓰는 획만 타올라 사라짐 → 「령주로 명한다」 -----
     11-29 망령 「/령주 로 화면에만 띄워봐」: D = {name 명하는 이, use 이번에 쓰는 획(1~3), left 쓰기 전 남은 획(기본 3), shape 문양 이름(SEAL_SHAPES — 없으면 npc)}
     획은 가운데(1) → 왼쪽(2) → 오른쪽(3) 차례로 쓴다. 이미 쓴 획은 흐린 자국으로만 남는다. */
  /* 문양 표: 이름 → 세 획(가운데 · 왼쪽 · 오른쪽)의 path (200×200 칸). 11-29 망령 「특색이 안 살고 단순하다 — 이오나는 파도치게, 서서는 동양적으로, 메츠는 인디언적인 단순한 문장으로」
     npc 공용(19:39 망령 「npc용 공용 령주도 하나」 — 칼데아 = 천문대: 네 갈래 별 · 궤도 호 둘, 표에 없는 이름은 모두 이것) / metz 화살촉까지 한 덩어리인 각진 늑대 탈 · 탈 양옆에 바짝 기운 통짜 깃털 (19:33 망령 「획이 좀 더 가운데로 모였으면」) / seoseo 환두 직검 · 청동기 뇌문 / azure 진주와 물줄기 · 부서지며 말리는 파도 */
  const SEAL_SHAPES = {
    npc: [
      'M100.0 8.0 L107.0 86.0 L132.0 96.0 L107.0 106.0 L100.0 194.0 L93.0 106.0 L68.0 96.0 L93.0 86.0 Z',
      'M88.0 22.0 L77.4 26.9 L68.3 32.8 L60.7 39.9 L54.4 47.9 L49.4 56.7 L45.7 66.1 L43.3 75.9 L42.0 85.9 L42.0 96.0 L41.8 106.1 L42.8 116.2 L45.1 126.1 L48.8 135.7 L53.7 144.6 L60.1 152.7 L67.9 159.8 L77.2 165.7 L88.0 170.0 L88.0 170.0 L76.8 166.6 L66.6 161.7 L57.6 155.4 L49.7 147.7 L43.0 138.9 L37.5 129.1 L33.4 118.6 L30.5 107.5 L29.0 96.0 L30.3 84.5 L32.9 73.3 L37.0 62.7 L42.3 52.7 L49.0 43.8 L57.0 36.0 L66.2 29.6 L76.5 24.8 L88.0 22.0 Z M84.0 58.0 L79.6 60.9 L75.8 64.2 L72.6 67.9 L70.0 72.0 L67.9 76.5 L66.4 81.2 L65.4 86.0 L64.9 91.0 L65.0 96.0 L64.8 101.0 L65.2 106.0 L66.1 110.9 L67.6 115.7 L69.6 120.2 L72.2 124.4 L75.5 128.2 L79.4 131.4 L84.0 134.0 L84.0 134.0 L79.1 131.9 L74.7 129.1 L70.8 125.7 L67.3 121.7 L64.3 117.2 L61.9 112.3 L60.0 107.1 L58.7 101.6 L58.0 96.0 L58.6 90.3 L59.8 84.8 L61.6 79.6 L64.0 74.6 L66.9 70.1 L70.4 66.0 L74.4 62.6 L79.0 59.8 L84.0 58.0 Z',
      'M112.0 22.0 L123.5 24.8 L133.8 29.6 L143.0 36.0 L151.0 43.8 L157.7 52.7 L163.0 62.7 L167.1 73.3 L169.7 84.5 L171.0 96.0 L169.5 107.5 L166.6 118.6 L162.5 129.1 L157.0 138.9 L150.3 147.7 L142.4 155.4 L133.4 161.7 L123.2 166.6 L112.0 170.0 L112.0 170.0 L122.8 165.7 L132.1 159.8 L139.9 152.7 L146.3 144.6 L151.2 135.7 L154.9 126.1 L157.2 116.2 L158.2 106.1 L158.0 96.0 L158.0 85.9 L156.7 75.9 L154.3 66.1 L150.6 56.7 L145.6 47.9 L139.3 39.9 L131.7 32.8 L122.6 26.9 L112.0 22.0 Z M116.0 58.0 L121.0 59.8 L125.6 62.6 L129.6 66.0 L133.1 70.1 L136.0 74.6 L138.4 79.6 L140.2 84.8 L141.4 90.3 L142.0 96.0 L141.3 101.6 L140.0 107.1 L138.1 112.3 L135.7 117.2 L132.7 121.7 L129.2 125.7 L125.3 129.1 L120.9 131.9 L116.0 134.0 L116.0 134.0 L120.6 131.4 L124.5 128.2 L127.8 124.4 L130.4 120.2 L132.4 115.7 L133.9 110.9 L134.8 106.0 L135.2 101.0 L135.0 96.0 L135.1 91.0 L134.6 86.0 L133.6 81.2 L132.1 76.5 L130.0 72.0 L127.4 67.9 L124.2 64.2 L120.4 60.9 L116.0 58.0 Z'
    ],
    metz: [
      'M66.0 22.0 L86.0 50.0 L100.0 44.0 L114.0 50.0 L134.0 22.0 L138.0 74.0 L120.0 100.0 L108.0 128.0 L104.0 148.0 L112.0 166.0 L100.0 197.0 L88.0 166.0 L96.0 148.0 L92.0 128.0 L80.0 100.0 L62.0 74.0 Z M81.0 85.0 L95.0 82.0 L78.0 70.0 Z M122.0 70.0 L105.0 82.0 L119.0 85.0 Z',
      'M35.2 33.7 L43.6 64.9 L55.7 68.3 L67.0 98.7 L54.4 97.1 L67.1 102.1 L74.2 130.3 L62.8 128.3 L73.3 133.8 L77.7 162.8 L76.0 190.0 L60.9 167.3 L50.1 140.1 L56.4 130.0 L47.6 137.4 L39.6 109.5 L48.0 98.8 L38.0 106.5 L32.5 74.6 L41.2 65.5 L32.8 34.3 Z',
      'M167.2 34.3 L158.8 65.5 L167.5 74.6 L162.0 106.5 L152.0 98.8 L160.4 109.5 L152.4 137.4 L143.6 130.0 L149.9 140.1 L139.1 167.3 L124.0 190.0 L122.3 162.8 L126.7 133.8 L137.2 128.3 L125.8 130.3 L132.9 102.1 L145.6 97.1 L133.0 98.7 L144.3 68.3 L156.4 64.9 L164.8 33.7 Z'
    ],
    seoseo: [
      'M111.0 14.0 L110.7 16.4 L109.9 18.8 L108.6 20.9 L106.9 22.6 L104.8 23.9 L102.4 24.7 L100.0 25.0 L97.6 24.7 L95.2 23.9 L93.1 22.6 L91.4 20.9 L90.1 18.8 L89.3 16.4 L89.0 14.0 L89.3 11.6 L90.1 9.2 L91.4 7.1 L93.1 5.4 L95.2 4.1 L97.6 3.3 L100.0 3.0 L102.4 3.3 L104.8 4.1 L106.9 5.4 L108.6 7.1 L109.9 9.2 L110.7 11.6 Z M106.3 12.6 L105.9 11.2 L105.1 9.9 L104.1 8.9 L102.8 8.1 L101.4 7.7 L100.0 7.5 L98.6 7.7 L97.2 8.1 L95.9 8.9 L94.9 9.9 L94.1 11.2 L93.7 12.6 L93.5 14.0 L93.7 15.4 L94.1 16.8 L94.9 18.1 L95.9 19.1 L97.2 19.9 L98.6 20.3 L100.0 20.5 L101.4 20.3 L102.8 19.9 L104.1 19.1 L105.1 18.1 L105.9 16.8 L106.3 15.4 L106.5 14.0 Z M103.0 23.0 L103.0 47.0 L97.0 47.0 L97.0 23.0 Z M78.5 44.5 L121.5 44.5 L121.5 51.5 L78.5 51.5 Z M78.5 51.5 L78.5 39.5 L85.5 39.5 L85.5 51.5 Z M114.5 51.5 L114.5 39.5 L121.5 39.5 L121.5 51.5 Z M100.0 50.0 L103.5 58.3 L106.1 66.7 L106.1 75.0 L105.6 83.3 L105.2 91.6 L104.7 99.9 L104.3 108.2 L103.8 116.5 L103.4 124.8 L103.0 133.0 L102.5 141.2 L102.1 149.4 L101.7 157.6 L101.3 165.7 L101.0 173.8 L100.6 181.9 L100.3 190.0 L100.0 198.0 L100.0 198.0 L99.7 190.0 L99.4 181.9 L99.0 173.8 L98.7 165.7 L98.3 157.6 L97.9 149.4 L97.5 141.2 L97.0 133.0 L96.6 124.8 L96.2 116.5 L95.7 108.2 L95.3 99.9 L94.8 91.6 L94.4 83.3 L93.9 75.0 L93.9 66.7 L96.5 58.3 L100.0 50.0 Z',
      'M88.0 180.0 L22.0 180.0 L22.0 172.0 L88.0 172.0 Z M22.0 180.0 L22.0 80.0 L30.0 80.0 L30.0 180.0 Z M22.0 80.0 L80.0 80.0 L80.0 88.0 L22.0 88.0 Z M80.0 80.0 L80.0 150.0 L72.0 150.0 L72.0 80.0 Z M80.0 150.0 L44.0 150.0 L44.0 142.0 L80.0 142.0 Z M44.0 150.0 L44.0 108.0 L52.0 108.0 L52.0 150.0 Z M44.0 108.0 L64.0 108.0 L64.0 116.0 L44.0 116.0 Z',
      'M112.0 172.0 L178.0 172.0 L178.0 180.0 L112.0 180.0 Z M170.0 180.0 L170.0 80.0 L178.0 80.0 L178.0 180.0 Z M178.0 88.0 L120.0 88.0 L120.0 80.0 L178.0 80.0 Z M128.0 80.0 L128.0 150.0 L120.0 150.0 L120.0 80.0 Z M120.0 142.0 L156.0 142.0 L156.0 150.0 L120.0 150.0 Z M148.0 150.0 L148.0 108.0 L156.0 108.0 L156.0 150.0 Z M156.0 116.0 L136.0 116.0 L136.0 108.0 L156.0 108.0 Z'
    ],
    azure: [
      'M116.0 116.0 L115.6 119.6 L114.4 122.9 L112.5 126.0 L110.0 128.5 L106.9 130.4 L103.6 131.6 L100.0 132.0 L96.4 131.6 L93.1 130.4 L90.0 128.5 L87.5 126.0 L85.6 122.9 L84.4 119.6 L84.0 116.0 L84.4 112.4 L85.6 109.1 L87.5 106.0 L90.0 103.5 L93.1 101.6 L96.4 100.4 L100.0 100.0 L103.6 100.4 L106.9 101.6 L110.0 103.5 L112.5 106.0 L114.4 109.1 L115.6 112.4 Z M109.7 113.8 L109.0 111.7 L107.8 109.8 L106.2 108.2 L104.3 107.0 L102.2 106.3 L100.0 106.0 L97.8 106.3 L95.7 107.0 L93.8 108.2 L92.2 109.8 L91.0 111.7 L90.3 113.8 L90.0 116.0 L90.3 118.2 L91.0 120.3 L92.2 122.2 L93.8 123.8 L95.7 125.0 L97.8 125.7 L100.0 126.0 L102.2 125.7 L104.3 125.0 L106.2 123.8 L107.8 122.2 L109.0 120.3 L109.7 118.2 L110.0 116.0 Z M100.0 138.0 L103.2 139.6 L105.6 142.0 L107.3 145.0 L108.4 148.3 L108.8 151.9 L108.1 155.2 L106.7 158.4 L105.1 161.5 L103.5 164.5 L101.9 167.6 L100.5 170.7 L99.2 173.9 L98.1 177.2 L97.4 180.6 L97.2 184.2 L97.4 188.0 L98.3 191.9 L100.0 196.0 L100.0 196.0 L97.8 192.1 L96.1 188.3 L95.1 184.5 L94.5 180.6 L94.4 176.7 L94.6 172.9 L95.1 169.2 L95.8 165.5 L96.5 162.0 L97.2 158.6 L97.7 155.5 L98.1 152.6 L98.6 150.2 L99.7 148.1 L100.5 146.0 L100.9 143.8 L100.8 141.2 L100.0 138.0 Z M100.0 62.0 L100.6 64.0 L101.0 65.9 L101.4 67.8 L101.8 69.7 L102.2 71.6 L102.5 73.4 L102.8 75.2 L103.1 77.0 L103.5 78.8 L103.8 80.5 L103.9 82.2 L103.2 83.9 L102.6 85.6 L102.0 87.3 L101.5 89.0 L100.9 90.7 L100.4 92.3 L100.0 94.0 L100.0 94.0 L99.6 92.3 L99.1 90.7 L98.5 89.0 L98.0 87.3 L97.4 85.6 L96.8 83.9 L96.1 82.2 L96.2 80.5 L96.5 78.8 L96.9 77.0 L97.2 75.2 L97.5 73.4 L97.8 71.6 L98.2 69.7 L98.6 67.8 L99.0 65.9 L99.4 64.0 L100.0 62.0 Z',
      'M92.0 190.0 L82.8 190.4 L73.9 189.6 L65.4 187.9 L57.2 185.4 L49.6 182.0 L42.4 177.8 L35.7 173.0 L29.6 167.4 L24.2 161.2 L19.4 154.4 L15.3 147.1 L12.0 139.3 L9.5 131.1 L7.8 122.5 L7.0 113.6 L7.1 104.4 L8.1 95.1 L10.2 85.7 L12.9 77.1 L17.0 69.5 L21.7 62.8 L26.9 57.0 L32.5 52.1 L38.5 48.1 L44.6 45.0 L50.7 42.8 L56.9 41.6 L62.9 41.2 L68.7 41.8 L74.2 43.4 L79.1 46.0 L83.3 49.6 L86.6 54.2 L88.9 59.5 L90.0 65.6 L89.9 72.3 L89.0 76.6 L87.6 80.4 L85.7 83.7 L83.5 86.4 L80.9 88.6 L78.2 90.2 L75.4 91.3 L72.6 91.9 L69.8 92.0 L67.1 91.7 L64.7 90.8 L62.5 89.5 L60.6 87.9 L59.1 85.8 L58.1 83.3 L57.5 80.6 L57.5 77.5 L58.0 74.0 L58.0 74.0 L57.8 77.5 L58.2 80.5 L59.0 83.0 L60.3 85.0 L61.8 86.5 L63.6 87.6 L65.6 88.3 L67.6 88.6 L69.7 88.5 L71.8 88.0 L73.8 87.1 L75.7 85.9 L77.4 84.4 L78.9 82.6 L80.2 80.4 L81.2 77.8 L81.8 74.9 L82.1 71.7 L81.6 66.6 L80.4 62.4 L78.6 59.1 L76.4 56.7 L73.7 54.9 L70.6 53.8 L67.1 53.2 L63.2 53.2 L59.1 53.9 L54.8 55.3 L50.4 57.3 L46.1 60.0 L41.9 63.4 L38.0 67.5 L34.4 72.2 L31.2 77.6 L28.5 83.7 L25.8 90.3 L23.4 98.2 L21.9 106.0 L21.1 113.6 L21.1 121.2 L21.8 128.6 L23.3 135.8 L25.4 142.8 L28.3 149.4 L31.8 155.8 L36.0 161.8 L40.9 167.3 L46.4 172.4 L52.5 176.9 L59.2 180.9 L66.6 184.2 L74.5 186.8 L83.0 188.7 L92.0 190.0 Z M88.0 166.0 L83.3 166.7 L78.7 166.9 L74.0 166.6 L69.5 165.8 L65.1 164.7 L60.7 163.2 L56.6 161.3 L53.1 158.4 L50.0 155.2 L47.2 151.7 L44.8 148.0 L42.8 144.1 L41.1 140.0 L39.7 135.9 L38.8 131.6 L38.2 127.1 L37.9 122.6 L38.0 118.0 L38.0 118.0 L38.5 122.6 L39.4 126.9 L40.8 131.0 L42.4 134.8 L44.4 138.4 L46.7 141.7 L49.2 144.7 L52.0 147.4 L55.0 149.8 L58.2 152.0 L61.4 154.0 L64.4 156.4 L67.7 158.5 L71.3 160.5 L75.1 162.2 L79.2 163.7 L83.5 164.9 L88.0 166.0 Z M74.5 22.0 L74.4 23.0 L74.1 24.0 L73.5 24.8 L72.8 25.5 L72.0 26.1 L71.0 26.4 L70.0 26.5 L69.0 26.4 L68.0 26.1 L67.2 25.5 L66.5 24.8 L65.9 24.0 L65.6 23.0 L65.5 22.0 L65.6 21.0 L65.9 20.0 L66.5 19.2 L67.2 18.5 L68.0 17.9 L69.0 17.6 L70.0 17.5 L71.0 17.6 L72.0 17.9 L72.8 18.5 L73.5 19.2 L74.1 20.0 L74.4 21.0 Z M55.0 30.0 L54.9 30.7 L54.7 31.3 L54.3 31.9 L53.9 32.3 L53.3 32.7 L52.7 32.9 L52.0 33.0 L51.3 32.9 L50.7 32.7 L50.1 32.3 L49.7 31.9 L49.3 31.3 L49.1 30.7 L49.0 30.0 L49.1 29.3 L49.3 28.7 L49.7 28.1 L50.1 27.7 L50.7 27.3 L51.3 27.1 L52.0 27.0 L52.7 27.1 L53.3 27.3 L53.9 27.7 L54.3 28.1 L54.7 28.7 L54.9 29.3 Z',
      'M108.0 190.0 L117.0 188.7 L125.5 186.8 L133.4 184.2 L140.8 180.9 L147.5 176.9 L153.6 172.4 L159.1 167.3 L164.0 161.8 L168.2 155.8 L171.7 149.4 L174.6 142.8 L176.7 135.8 L178.2 128.6 L178.9 121.2 L178.9 113.6 L178.1 106.0 L176.6 98.2 L174.2 90.3 L171.5 83.7 L168.8 77.6 L165.6 72.2 L162.0 67.5 L158.1 63.4 L153.9 60.0 L149.6 57.3 L145.2 55.3 L140.9 53.9 L136.8 53.2 L132.9 53.2 L129.4 53.8 L126.3 54.9 L123.6 56.7 L121.4 59.1 L119.6 62.4 L118.4 66.6 L117.9 71.7 L118.2 74.9 L118.8 77.8 L119.8 80.4 L121.1 82.6 L122.6 84.4 L124.3 85.9 L126.2 87.1 L128.2 88.0 L130.3 88.5 L132.4 88.6 L134.4 88.3 L136.4 87.6 L138.2 86.5 L139.7 85.0 L141.0 83.0 L141.8 80.5 L142.2 77.5 L142.0 74.0 L142.0 74.0 L142.5 77.5 L142.5 80.6 L141.9 83.3 L140.9 85.8 L139.4 87.9 L137.5 89.5 L135.3 90.8 L132.9 91.7 L130.2 92.0 L127.4 91.9 L124.6 91.3 L121.8 90.2 L119.1 88.6 L116.5 86.4 L114.3 83.7 L112.4 80.4 L111.0 76.6 L110.1 72.3 L110.0 65.6 L111.1 59.5 L113.4 54.2 L116.7 49.6 L120.9 46.0 L125.8 43.4 L131.3 41.8 L137.1 41.2 L143.1 41.6 L149.3 42.8 L155.4 45.0 L161.5 48.1 L167.5 52.1 L173.1 57.0 L178.3 62.8 L183.0 69.5 L187.1 77.1 L189.8 85.7 L191.9 95.1 L192.9 104.4 L193.0 113.6 L192.2 122.5 L190.5 131.1 L188.0 139.3 L184.7 147.1 L180.6 154.4 L175.8 161.2 L170.4 167.4 L164.3 173.0 L157.6 177.8 L150.4 182.0 L142.8 185.4 L134.6 187.9 L126.1 189.6 L117.2 190.4 L108.0 190.0 Z M112.0 166.0 L116.5 164.9 L120.8 163.7 L124.9 162.2 L128.7 160.5 L132.3 158.5 L135.6 156.4 L138.6 154.0 L141.8 152.0 L145.0 149.8 L148.0 147.4 L150.8 144.7 L153.3 141.7 L155.6 138.4 L157.6 134.8 L159.2 131.0 L160.6 126.9 L161.5 122.6 L162.0 118.0 L162.0 118.0 L162.1 122.6 L161.8 127.1 L161.2 131.6 L160.3 135.9 L158.9 140.0 L157.2 144.1 L155.2 148.0 L152.8 151.7 L150.0 155.2 L146.9 158.4 L143.4 161.3 L139.3 163.2 L134.9 164.7 L130.5 165.8 L126.0 166.6 L121.3 166.9 L116.7 166.7 L112.0 166.0 Z M134.5 22.0 L134.4 23.0 L134.1 24.0 L133.5 24.8 L132.8 25.5 L132.0 26.1 L131.0 26.4 L130.0 26.5 L129.0 26.4 L128.0 26.1 L127.2 25.5 L126.5 24.8 L125.9 24.0 L125.6 23.0 L125.5 22.0 L125.6 21.0 L125.9 20.0 L126.5 19.2 L127.2 18.5 L128.0 17.9 L129.0 17.6 L130.0 17.5 L131.0 17.6 L132.0 17.9 L132.8 18.5 L133.5 19.2 L134.1 20.0 L134.4 21.0 Z M151.0 30.0 L150.9 30.7 L150.7 31.3 L150.3 31.9 L149.9 32.3 L149.3 32.7 L148.7 32.9 L148.0 33.0 L147.3 32.9 L146.7 32.7 L146.1 32.3 L145.7 31.9 L145.3 31.3 L145.1 30.7 L145.0 30.0 L145.1 29.3 L145.3 28.7 L145.7 28.1 L146.1 27.7 L146.7 27.3 L147.3 27.1 L148.0 27.0 L148.7 27.1 L149.3 27.3 L149.9 27.7 L150.3 28.1 L150.7 28.7 L150.9 29.3 Z'
    ]
  };
  const SEAL_GAP = 0.45; /* 여러 획을 한 번에 쓰면 이만큼씩 늦게 탄다 (초) */
  function sealLocal(D) {
    D = D || {};
    if (String(cfg().on) === '0') return;
    const left = Math.max(0, Math.min(3, D.left == null ? 3 : Math.round(+D.left) || 0));
    const use = Math.max(1, Math.min(left || 1, Math.round(+D.use) || 1));
    const spent = 3 - left;
    const r = root('cut');
    r.className = 'cutov seal';
    fit(r);
    const kindOf = i => (i < spent ? 'sl-spent' : i < spent + use ? 'sl-burn' : 'sl-keep');
    const styleOf = i => `--i:${i};--b:${Math.max(0, i - spent) * SEAL_GAP}s`;
    const shape = SEAL_SHAPES[D.shape] || SEAL_SHAPES.npc;
    const mark = `<svg class="sl-mark" viewBox="0 0 200 200" aria-hidden="true">${shape.map((d, i) => `<path class="${kindOf(i)}" style="${styleOf(i)}" d="${d}"/>`).join('')}</svg>`;
    const tail = (use - 1) * SEAL_GAP;
    r.style.setProperty('--tail', tail + 's');
    r.innerHTML = `<div class="full sl-dim"></div><div class="stage">
    <div class="sl-glow"></div>
    ${mark}
    <div class="sl-ring"></div>
    <div class="sl-txt">${D.name ? `<div class="sl-t1">${esc(D.name)}</div>` : ''}<div class="sl-t2">${letters('령주로 명한다')}</div></div></div><div class="full sl-flash"></div>`;
    setTimeout(
      () => {
        if (r.parentNode) r.remove();
      },
      (4.2 + tail) * 1000
    );
  }
  /* 효과음 목록에 「Seal」 이 있으면 그것, 없으면 합성 쾅 — 획이 타는 순간에 맞춘다 */
  function sealSe() {
    const U = window.OM_RP_UI;
    setTimeout(() => {
      if (U && U.seUrlOf && U.seUrlOf('Seal')) se('Seal');
      else synth('slam');
    }, 1500);
  }
  /* solo: 제 화면에만 (GM 의 「/령주 시험」) */
  function seal(D, solo) {
    sealLocal(D);
    sealSe();
    if (solo) return;
    DBS().broadcast({ t: 'cutin', k: 'seal', D });
  }

  /* ----- 보구 연출 -----
     12-13 망령 「/보구 (서번트 이름) 하면 미리 설정한 보구 일러스트 · 배틀 중에도」: 가로 그림 한 장(예시 1216×832)을 금빛 띠 사이로 펼치고(그림은 잘리지 않게 통째로 · 양옆은 같은 그림을 흐리게 깔아 채움),
     아래에 서번트 이름 · 보구 이름. 누르면 바로 닫힌다. D = {img 보구 그림, name 서번트, title 보구 이름(비면 「보구 해방」)} */
  const NP_MS = 5600;
  function npLocal(D) {
    D = D || {};
    if (String(cfg().on) === '0' || !D.img) return;
    const r = root('cut');
    r.className = 'cutov npcut';
    fit(r);
    r.innerHTML = `<div class="full np-dim"></div><div class="stage">
    <div class="np-pic"><img class="np-bg" src="${esc(D.img)}" alt=""><img class="np-fg" src="${esc(D.img)}" alt=""></div>
    <div class="np-bar np-top"></div><div class="np-bar np-bot"></div>
    <div class="np-txt">${D.name ? `<div class="np-t1">${esc(D.name)}</div>` : ''}<div class="np-t2">${letters(D.title || '보구 해방')}</div></div></div><div class="full np-flash"></div>`;
    r.onclick = () => r.remove();
    setTimeout(() => {
      if (r.parentNode) r.remove();
    }, NP_MS);
  }
  /* 효과음 목록에 「NP」 가 있으면 그것, 없으면 cut */
  function npSe() {
    const U = window.OM_RP_UI;
    se(U && U.seUrlOf && U.seUrlOf('NP') ? 'NP' : 'cut');
  }
  function np(D) {
    npLocal(D);
    npSe();
    DBS().broadcast({ t: 'cutin', k: 'np', D });
  }

  function onEvent(p) {
    if (!p || p.t !== 'cutin') return;
    if (p.k === 'fire') {
      if (p.se && p.se !== 'cut') se(p.se);
      if (p.c) showFire(p.c);
      else if (p.list) fireLocal(p.list);
    } else if (p.k === 'vs') {
      vsLocal(p);
    } else if (p.k === 'raid') {
      raidLocal(p.D);
    } else if (p.k === 'phase') phaseLocal(p.text, p.sub, !!p.small);
    else if (p.k === 'evo') {
      evoSe(p.D);
      evoLocal(p.D);
    } else if (p.k === 'seal') {
      sealSe();
      sealLocal(p.D);
    } else if (p.k === 'np') {
      npSe();
      npLocal(p.D);
    }
  }
  return { synth, preview, fire, vs, raid, phase, evo, evoLocal, seal, sealLocal, np, npLocal, onEvent, fireLocal, vsLocal, raidLocal };
})();
