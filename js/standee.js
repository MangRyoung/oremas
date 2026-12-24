/* 스탠디 프레임 — 아치 액자와 받침을 그리고, 인물만 액자 밖으로 나오게 한 장으로 합친다.
   12-16 망령 「대경기장 스탠디 좋던데 우리 토큰툴 따는거 스탠디 프레임도 지원하게 하자」 · 「아마존 플에 쓰일법한 스탠디 프레임도 미리 여러개」
   쓰는 곳: cutter/index.html(포트레이트 따기). PC 의 업로더 화면.html 에도 이 파일이 통째로 들어 있다 — 고칠 때는 같이.
   OM_STANDEE.render({ w, theme, color, hue, back, backCol, pop, rim, figure(ctx), photo(ctx) }) → 정사각 캔버스
     figure = 배경을 지운 인물을 그리는 함수, photo = 배경이 있는 원본을 그리는 함수(없으면 null). 둘 다 한 변이 w 인 판에 그린다
   자리는 전부 한 변을 1 로 본 비율이다. 새 프레임은 THEMES 에 한 줄(재료 · 무늬 함수)을 더하면 된다 */
'use strict';
window.OM_STANDEE = (() => {
  const G = { cx: 0.5, hw: 0.262, spring: 0.366, floor: 0.914, band: 0.024, baseHw: 0.322, baseTop: 0.912, baseH: 0.062 };
  const TAU = Math.PI * 2;

  /* ----- 작은 도구 ----- */
  /* 같은 프레임은 늘 같은 모양이게, 씨앗이 있는 난수 */
  function seeded(seed) {
    let s = seed;
    return () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  }
  function canvas(w) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = w;
    return c;
  }
  function archPath(ctx, inset) {
    const hw = G.hw - inset;
    ctx.beginPath();
    ctx.moveTo(G.cx - hw, G.floor);
    ctx.lineTo(G.cx - hw, G.spring);
    ctx.arc(G.cx, G.spring, hw, Math.PI, 0);
    ctx.lineTo(G.cx + hw, G.floor);
    ctx.closePath();
  }
  /* 아치를 따라 n 개의 점: t 0(왼쪽 아래) ~ 1(오른쪽 아래), nx · ny = 바깥쪽 */
  function along(n, off) {
    const side = G.floor - G.spring;
    const bow = Math.PI * G.hw;
    const total = side * 2 + bow;
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const d = t * total;
      let p;
      if (d < side) p = { x: G.cx - G.hw, y: G.floor - d, nx: -1, ny: 0 };
      else if (d > side + bow) p = { x: G.cx + G.hw, y: G.spring + (d - side - bow), nx: 1, ny: 0 };
      else {
        const a = Math.PI + (d - side) / G.hw;
        p = { x: G.cx + Math.cos(a) * G.hw, y: G.spring + Math.sin(a) * G.hw, nx: Math.cos(a), ny: Math.sin(a) };
      }
      p.x += p.nx * (off || 0);
      p.y += p.ny * (off || 0);
      p.t = t;
      p.i = i;
      p.a = Math.atan2(p.ny, p.nx);
      out.push(p);
    }
    return out;
  }
  function at(ctx, x, y, rot, size, draw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.scale(size, size);
    draw(ctx);
    ctx.restore();
  }
  function shape(ctx, pts, fill, stroke, lw) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  }
  function dot(ctx, x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  /* ----- 무늬 조각 (크기 1 짜리를 at 으로 놓는다) ----- */
  const diamond = (fill, line) => ctx =>
    shape(
      ctx,
      [
        [0, -1],
        [0.72, 0],
        [0, 1],
        [-0.72, 0]
      ],
      fill,
      line,
      0.22
    );
  const leaf = (fill, vein) => ctx => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0.9, -0.75, 2, 0);
    ctx.quadraticCurveTo(0.9, 0.75, 0, 0);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = vein;
    ctx.lineWidth = 0.13;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.1, 0);
    ctx.lineTo(1.7, 0);
    ctx.stroke();
  };
  const flower =
    (petal, heart, n = 5) =>
    ctx => {
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.rotate((i / n) * TAU);
        ctx.beginPath();
        ctx.ellipse(0, -0.62, 0.4, 0.56, 0, 0, TAU);
        ctx.fillStyle = petal;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.28)';
        ctx.lineWidth = 0.07;
        ctx.stroke();
        ctx.restore();
      }
      dot(ctx, 0, 0, 0.34, heart);
    };
  const thorn = fill => ctx =>
    shape(
      ctx,
      [
        [0, -0.42],
        [1.7, 0.1],
        [0, 0.42]
      ],
      fill
    );
  const crystal = (light, mid, dark) => ctx => {
    shape(
      ctx,
      [
        [0, -0.55],
        [1.35, -0.5],
        [2.1, 0],
        [1.35, 0.5],
        [0, 0.55]
      ],
      mid,
      'rgba(10,0,30,.5)',
      0.1
    );
    shape(
      ctx,
      [
        [0, -0.55],
        [1.35, -0.5],
        [2.1, 0],
        [0, -0.08]
      ],
      light
    );
    shape(
      ctx,
      [
        [0, 0.3],
        [1.5, 0.2],
        [1.35, 0.5],
        [0, 0.55]
      ],
      dark
    );
  };
  const mushroom = (cap, spot) => ctx => {
    ctx.fillStyle = '#e9dcc3';
    ctx.fillRect(0, -0.2, 0.75, 0.4);
    ctx.beginPath();
    ctx.ellipse(0.7, 0, 0.75, 1, 0, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    ctx.fillStyle = cap;
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,15,0,.5)';
    ctx.lineWidth = 0.1;
    ctx.stroke();
    dot(ctx, 1.05, -0.35, 0.17, spot);
    dot(ctx, 1.15, 0.3, 0.13, spot);
    dot(ctx, 0.85, 0.02, 0.1, spot);
  };
  const tusk = (fill, edge) => ctx => {
    ctx.beginPath();
    ctx.moveTo(0, -0.5);
    ctx.quadraticCurveTo(1.5, -0.5, 2.1, -1.3);
    ctx.quadraticCurveTo(1.8, 0.5, 0, 0.5);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.12;
    ctx.stroke();
  };
  const rivet = (light, dark) => ctx => {
    dot(ctx, 0, 0, 1, dark);
    dot(ctx, -0.12, -0.14, 0.78, light);
    dot(ctx, -0.3, -0.34, 0.24, 'rgba(255,255,255,.75)');
  };
  const skull = (bone, hole) => ctx => {
    ctx.beginPath();
    ctx.ellipse(0, -0.18, 0.86, 0.8, 0, 0, TAU);
    ctx.rect(-0.46, 0.35, 0.92, 0.55);
    ctx.fillStyle = bone;
    ctx.fill();
    dot(ctx, -0.34, -0.08, 0.24, hole);
    dot(ctx, 0.34, -0.08, 0.24, hole);
    shape(
      ctx,
      [
        [0, 0.12],
        [0.12, 0.36],
        [-0.12, 0.36]
      ],
      hole
    );
    ctx.strokeStyle = hole;
    ctx.lineWidth = 0.09;
    [-0.22, 0, 0.22].forEach(x => {
      ctx.beginPath();
      ctx.moveTo(x, 0.56);
      ctx.lineTo(x, 0.9);
      ctx.stroke();
    });
  };

  /* 12-25 망령 「스탠디 프레임은 종류가 더 여러개」: 새 프레임들이 쓰는 조각. 전부 +x 가 바깥쪽 */
  const flame = (outer, inner) => ctx => {
    const lick = (k, fill) => {
      ctx.beginPath();
      ctx.moveTo(0, -0.5 * k);
      ctx.quadraticCurveTo(1.1 * k, -0.6 * k, 2 * k, 0.12 * k);
      ctx.quadraticCurveTo(0.9 * k, 0.2 * k, 0, 0.5 * k);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    lick(1, outer);
    lick(0.55, inner);
  };
  const star =
    (fill, n = 4, deep = 0.38) =>
    ctx => {
      const pts = [];
      for (let i = 0; i < n * 2; i++) {
        const r = i % 2 ? deep : 1;
        const a = (i / (n * 2)) * TAU - Math.PI / 2;
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      shape(ctx, pts, fill);
    };
  const wave = (fill, foam) => ctx => {
    ctx.beginPath();
    ctx.moveTo(-1, 0.4);
    ctx.quadraticCurveTo(-0.2, -1.2, 0.8, -0.2);
    ctx.quadraticCurveTo(0.2, -0.3, 0.1, 0.4);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    dot(ctx, 0.75, -0.25, 0.2, foam);
  };
  const scale = (fill, line) => ctx => {
    ctx.beginPath();
    ctx.arc(0, 0, 1, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 0.14;
    ctx.stroke();
  };
  const block = (fill, line) => ctx =>
    shape(
      ctx,
      [
        [-0.8, -1],
        [0.8, -1],
        [0.8, 1],
        [-0.8, 1]
      ],
      fill,
      line,
      0.14
    );
  const bolt = fill => ctx =>
    shape(
      ctx,
      [
        [0, -0.3],
        [0.9, -0.5],
        [0.7, -0.05],
        [1.9, -0.2],
        [0.6, 0.55],
        [0.8, 0.1],
        [0, 0.3]
      ],
      fill
    );
  const moon = fill => ctx => {
    ctx.beginPath();
    ctx.arc(0, 0, 1, Math.PI / 2, Math.PI * 1.5);
    ctx.quadraticCurveTo(-0.9, 0, 0, 1);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const cross = fill => ctx => {
    ctx.fillStyle = fill;
    ctx.fillRect(-0.2, -1, 0.4, 2);
    ctx.fillRect(-0.68, -0.48, 1.36, 0.4);
  };
  const butterfly = (wing, body) => ctx => {
    [-1, 1].forEach(s => {
      ctx.fillStyle = wing;
      ctx.beginPath();
      ctx.ellipse(s * 0.55, -0.3, 0.56, 0.42, s * 0.5, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(s * 0.4, 0.36, 0.36, 0.28, -s * 0.4, 0, TAU);
      ctx.fill();
    });
    ctx.fillStyle = body;
    ctx.fillRect(-0.07, -0.5, 0.14, 1);
  };
  const crown = (fill, line) => ctx => {
    shape(
      ctx,
      [
        [-1, 0.5],
        [-1, -0.4],
        [-0.5, 0.05],
        [0, -0.7],
        [0.5, 0.05],
        [1, -0.4],
        [1, 0.5]
      ],
      fill,
      line,
      0.1
    );
    [-1, 0, 1].forEach(x => dot(ctx, x, x ? -0.46 : -0.76, 0.15, fill));
  };

  /* ----- 바탕: 아치 띠 · 받침 ----- */
  function strokeArch(ctx, inset, lw, style) {
    archPath(ctx, inset);
    ctx.strokeStyle = style;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  function band(ctx, m) {
    const B = G.band;
    strokeArch(ctx, 0, B * 1.34, m.edge);
    strokeArch(ctx, 0, B, m.mid);
    strokeArch(ctx, -B * 0.3, B * 0.22, m.light);
    strokeArch(ctx, B * 0.34, B * 0.2, m.dark);
    if (m.inner) strokeArch(ctx, B * 0.62, B * 0.16, m.inner);
  }
  function basePath(ctx, kind) {
    const x = G.cx - G.baseHw;
    const y = G.baseTop;
    const w = G.baseHw * 2;
    const h = G.baseH;
    ctx.beginPath();
    if (kind === 'point') {
      const k = h * 0.34;
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w + k, y + h / 2);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x - k, y + h / 2);
    } else if (kind === 'rough') {
      const R = seeded(77);
      const n = 26;
      for (let i = 0; i <= n; i++) ctx.lineTo(x + (w * i) / n, y + (R() - 0.5) * h * 0.14);
      for (let i = n; i >= 0; i--) ctx.lineTo(x + (w * i) / n + (R() - 0.5) * 0.008, y + h + (R() - 0.6) * h * 0.26);
    } else ctx.roundRect(x, y, w, h, kind === 'round' ? h * 0.5 : h * 0.14);
    ctx.closePath();
  }
  function base(ctx, m, kind) {
    const y = G.baseTop;
    const h = G.baseH;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, m.light);
    g.addColorStop(0.16, m.mid);
    g.addColorStop(0.8, m.mid);
    g.addColorStop(1, m.dark);
    basePath(ctx, kind);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = m.edge;
    ctx.lineWidth = 0.004;
    ctx.stroke();
  }
  /* 재료 결: 아치 띠와 받침 안에만 가는 줄을 긋는다 */
  function grain(ctx, m, kind, col, n) {
    const R = seeded(n * 31 + 5);
    ctx.save();
    basePath(ctx, kind);
    ctx.clip();
    ctx.strokeStyle = col;
    for (let i = 0; i < n; i++) {
      const y = G.baseTop + R() * G.baseH;
      const x = G.cx - G.baseHw + R() * G.baseHw * 2;
      const l = 0.04 + R() * 0.14;
      ctx.lineWidth = 0.0012 + R() * 0.0018;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + l / 2, y + (R() - 0.5) * 0.012, x + l, y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = col;
    along(n * 2).forEach(p => {
      const k = (R() - 0.5) * G.band * 0.8;
      const l = 0.01 + R() * 0.02;
      ctx.lineWidth = 0.0012 + R() * 0.0012;
      ctx.beginPath();
      ctx.moveTo(p.x + p.nx * k - p.ny * l, p.y + p.ny * k + p.nx * l);
      ctx.lineTo(p.x + p.nx * k + p.ny * l, p.y + p.ny * k - p.nx * l);
      ctx.stroke();
    });
  }
  const baseMid = G.baseTop + G.baseH / 2;
  const archTop = G.spring - G.hw;
  /* 받침 가운데를 비우고 좌우로 고르게 n 쌍 */
  function basePairs(n, from, to, fn) {
    for (let i = 0; i < n; i++) {
      const d = from + ((to - from) * i) / Math.max(1, n - 1);
      fn(G.cx - d, -1, i);
      fn(G.cx + d, 1, i);
    }
  }
  function glow(ctx, col, blur, draw) {
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = blur * ctx.canvas.width;
    draw();
    ctx.restore();
  }

  /* ----- 프레임 표 -----
     g 묶음(폴더) · n 이름 · s 주인(있으면) · m 재료 빛깔 · sky 창 안 빛깔(위 → 아래) · foot 받침 꼴 · arch(아치 무늬 — 인물 뒤) · plinth(받침 무늬 — 인물 앞) */
  const THEMES = {
    night: {
      g: '대경기장',
      n: '밤의 성채',
      s: '골리아스',
      m: { edge: '#0b0b12', mid: '#1d1e2b', light: '#3b3d52', dark: '#101019', inner: '#9c2430' },
      sky: ['#5f6b8d', '#1a1d33'],
      foot: 'point',
      arch(c) {
        along(46).forEach(p => at(c, p.x, p.y, 0, p.i % 2 ? 0.0046 : 0.0068, diamond(p.i % 2 ? '#8d8f9e' : '#efe9dc')));
      },
      plinth(c) {
        c.fillStyle = '#b32b38';
        c.fillRect(G.cx - G.baseHw, baseMid + G.baseH * 0.28, G.baseHw * 2, 0.003);
        basePairs(5, 0.056, 0.29, x => at(c, x, baseMid, 0, 0.0115, diamond('#e8dfca', '#0b0b12')));
        basePairs(4, 0.084, 0.26, x => at(c, x, baseMid, 0, 0.0055, diamond('#777a8c')));
        at(c, G.cx, baseMid, 0, 0.02, diamond('#c03543', '#f0e6d2'));
        at(c, G.cx, baseMid, 0, 0.0085, diamond('#f5ecd9'));
        [-1, 1].forEach(s => at(c, G.cx + s * (G.baseHw + 0.004), baseMid, 0, 0.022, diamond('#a52a37', '#0b0b12')));
      }
    },
    meadow: {
      g: '대경기장',
      n: '들꽃 나무',
      s: '민나',
      m: { edge: '#3a2415', mid: '#7a5233', light: '#b48a5d', dark: '#4e321d' },
      sky: ['#dff0c8', '#7fa871'],
      foot: 'board',
      arch(c) {
        grain(c, 0, 'board', 'rgba(50,28,12,.45)', 46);
        along(50).forEach(p => at(c, p.x, p.y, p.a + (p.i % 2 ? 0.9 : -0.9), 0.0082, leaf(p.i % 3 ? '#5f9b5a' : '#8cc7a4', 'rgba(20,50,20,.6)')));
        along(7).forEach(p => at(c, p.x, p.y, p.a + Math.PI / 2, 0.0125, flower('#7fb4ee', '#ffe28a')));
      },
      plinth(c) {
        basePairs(6, 0.052, 0.21, (x, s, i) =>
          at(c, x, baseMid, s > 0 ? -0.5 : Math.PI + 0.5, 0.011, leaf(i % 2 ? '#86c2a0' : '#4f8c4c', 'rgba(20,50,20,.7)'))
        );
        at(c, G.cx, baseMid, 0, 0.03, flower('#5b9c57', '#5b9c57', 6));
        at(c, G.cx, baseMid, 0, 0.02, flower('#79aef0', '#ffe28a'));
        [-1, 1].forEach(s => at(c, G.cx + s * 0.292, baseMid, 0, 0.014, flower('#79aef0', '#ffe28a')));
      }
    },
    bramble: {
      g: '대경기장',
      n: '보라 가시',
      s: '라크리마',
      m: { edge: '#190b24', mid: '#3d2053', light: '#7c4a9e', dark: '#26123a', inner: '#b04be0' },
      sky: ['#b99ec6', '#3a2447'],
      foot: 'board',
      arch(c) {
        along(34, G.band * 0.4).forEach(p => at(c, p.x, p.y, p.a + (p.i % 2 ? 0.45 : -0.45), 0.019, thorn(p.i % 2 ? '#3d2053' : '#55306f')));
        along(7).forEach(p => at(c, p.x, p.y, p.a + Math.PI / 2, 0.014, diamond('#e05cff', '#2b0f3d')));
        const R = seeded(19);
        for (let i = 0; i < 9; i++) {
          const s = i % 2 ? 1 : -1;
          at(c, G.cx + s * (0.33 + R() * 0.12), 0.16 + R() * 0.66, R() * 3, 0.009 + R() * 0.006, diamond('#8d55c9'));
        }
      },
      plinth(c) {
        c.strokeStyle = '#a15cc9';
        c.lineWidth = 0.0025;
        c.strokeRect(G.cx - G.baseHw + 0.012, G.baseTop + 0.013, G.baseHw * 2 - 0.024, G.baseH - 0.026);
        basePairs(5, 0.07, 0.27, (x, s) => at(c, x, baseMid, s > 0 ? 0 : Math.PI, 0.0115, thorn('#8d55c9')));
        at(c, G.cx, baseMid, 0, 0.021, diamond('#e05cff', '#f3d4ff'));
      }
    },
    temple: {
      g: '대경기장',
      n: '백색 신전',
      s: '아우렐',
      m: { edge: '#a58b55', mid: '#efe7d2', light: '#fffdf4', dark: '#cdbf9a', inner: '#cfa549' },
      sky: ['#a9d6f2', '#e7f3ef'],
      foot: 'board',
      arch(c) {
        /* 해 좌우로 뻗은 월계수 */
        along(44, G.band * 0.5).forEach(p => {
          const d = Math.abs(p.i - 21.5);
          if (d > 8 || d < 1) return;
          const s = p.i < 21.5 ? -1 : 1;
          at(c, p.x, p.y, p.a + s * 0.95, 0.0125, leaf(p.i % 2 ? '#8fa55d' : '#a7bb72', '#5b6c34'));
        });
        sun(c, G.cx, G.spring - G.hw, 0.02);
      },
      plinth(c) {
        c.strokeStyle = '#b59a5e';
        c.lineWidth = 0.0028;
        basePairs(7, 0.062, 0.285, (x, s) => meander(c, x, baseMid, 0.016, s));
        sun(c, G.cx, baseMid, 0.017);
      }
    },
    worldtree: {
      g: '원시 아마존',
      n: '세계수',
      m: { edge: '#1d2a16', mid: '#4d4a2a', light: '#a7a05c', dark: '#2b2c18', inner: '#8ff0b8' },
      sky: ['#d9ffd6', '#2f7a5c'],
      foot: 'rough',
      arch(c) {
        grain(c, 0, 'rough', 'rgba(22,24,8,.6)', 56);
        roots(c, '#3c3a20', '#7d7742');
        along(34, 0.004).forEach(p =>
          at(c, p.x, p.y, p.a + (p.i % 2 ? 1 : -1) * 0.75, 0.0155 + (p.i % 3) * 0.003, leaf(p.i % 3 ? '#4fa564' : '#a8e08a', 'rgba(10,50,25,.65)'))
        );
        glow(c, '#7dffb8', 0.03, () => along(9, 0).forEach(p => dot(c, p.x, p.y, 0.0055, '#d8ffe8')));
        [-1.25, -0.65, 0, 0.65, 1.25].forEach(a =>
          at(c, G.cx, G.spring - G.hw, -Math.PI / 2 + a, 0.027 - Math.abs(a) * 0.005, leaf('#e8d571', '#8b7423'))
        );
      },
      plinth(c) {
        glow(c, '#7dffb8', 0.025, () => {
          c.strokeStyle = '#9bf5c4';
          c.lineWidth = 0.0028;
          [-1, 1].forEach(s => {
            c.beginPath();
            c.moveTo(G.cx + s * 0.034, baseMid);
            c.bezierCurveTo(G.cx + s * 0.12, baseMid - 0.03, G.cx + s * 0.16, baseMid + 0.03, G.cx + s * 0.29, baseMid - 0.004);
            c.stroke();
          });
        });
        basePairs(4, 0.08, 0.27, (x, s, i) => at(c, x, baseMid, (s > 0 ? 0 : Math.PI) + (i % 2 ? 0.6 : -0.6), 0.0098, leaf('#8fd37c', '#1f5a30')));
        glow(c, '#fff0a0', 0.03, () => dot(c, G.cx, baseMid, 0.014, '#ffe98a'));
        [0, 1, 2, 3, 4, 5].forEach(i => at(c, G.cx, baseMid, (i / 6) * TAU, 0.0125, leaf('rgba(232,213,113,.9)', '#8b7423')));
      }
    },
    jungle: {
      g: '원시 아마존',
      n: '밀림 덩굴',
      m: { edge: '#10200f', mid: '#2e5a2b', light: '#6da653', dark: '#1a3a1b' },
      sky: ['#cfe8a0', '#23523a'],
      foot: 'rough',
      arch(c) {
        vine(c, '#6b4a2a', '#3f7a35');
        along(30, 0.005).forEach(p =>
          at(
            c,
            p.x,
            p.y,
            p.a + (p.i % 2 ? 1.05 : -1.05),
            0.0135 + (p.i % 4) * 0.002,
            leaf(['#3f8f3f', '#74b84c', '#2f7a4a'][p.i % 3], 'rgba(8,40,10,.7)')
          )
        );
        along(5).forEach(p =>
          at(c, p.x + p.nx * 0.006, p.y + p.ny * 0.006, p.a + Math.PI / 2, 0.0185, flower(p.i % 2 ? '#ff7a59' : '#ffb13d', '#6b1f2a', 6))
        );
      },
      plinth(c) {
        grain(c, 0, 'rough', 'rgba(10,30,8,.6)', 40);
        basePairs(8, 0.04, 0.3, (x, s, i) =>
          at(
            c,
            x,
            G.baseTop + 0.006,
            -Math.PI / 2 + s * (i % 2 ? 0.7 : 0.25),
            0.012 + (i % 3) * 0.002,
            leaf(i % 2 ? '#74b84c' : '#3f8f3f', 'rgba(8,40,10,.7)')
          )
        );
        at(c, G.cx, baseMid + 0.002, 0, 0.026, flower('#ff7a59', '#6b1f2a', 6));
        [-1, 1].forEach(s => at(c, G.cx + s * 0.2, baseMid + 0.004, 0, 0.015, flower('#ffb13d', '#6b1f2a', 6)));
      }
    },
    bone: {
      g: '원시 아마존',
      n: '사냥꾼의 뼈',
      m: { edge: '#2e1d12', mid: '#6b4630', light: '#a67c57', dark: '#432a1b' },
      sky: ['#f2d49b', '#8a4a2c'],
      foot: 'rough',
      arch(c) {
        grain(c, 0, 'rough', 'rgba(35,18,8,.5)', 44);
        lashing(c, '#d9b98a');
        along(22, G.band * 0.45).forEach(p => {
          const up = p.t < 0.5 ? 1 : -1;
          c.save();
          c.translate(p.x, p.y);
          c.rotate(p.a);
          c.scale(0.0155, 0.0155 * up);
          tusk('#efe3c6', '#7d6543')(c);
          c.restore();
        });
        at(c, G.cx, G.spring - G.hw, 0, 0.034, skull('#efe3c6', '#3a2415'));
      },
      plinth(c) {
        basePairs(6, 0.075, 0.285, (x, s, i) => {
          c.strokeStyle = i % 2 ? '#b8402c' : '#efe3c6';
          c.lineWidth = 0.005;
          c.beginPath();
          c.moveTo(x - 0.011, baseMid + 0.014);
          c.lineTo(x, baseMid - 0.014);
          c.lineTo(x + 0.011, baseMid + 0.014);
          c.stroke();
        });
        at(c, G.cx, baseMid - 0.002, 0, 0.026, skull('#efe3c6', '#3a2415'));
      }
    },
    spore: {
      g: '원시 아마존',
      n: '포자 소굴',
      m: { edge: '#241226', mid: '#5a3a56', light: '#a784a0', dark: '#38203a', inner: '#7de0c8' },
      sky: ['#ffd9a8', '#4a2b57'],
      foot: 'rough',
      arch(c) {
        grain(c, 0, 'rough', 'rgba(30,10,32,.5)', 40);
        along(24, G.band * 0.4).forEach(p =>
          at(
            c,
            p.x,
            p.y,
            p.a + ((p.i * 7) % 5) * 0.12 - 0.24,
            0.011 + ((p.i * 5) % 4) * 0.0032,
            mushroom(['#e2703a', '#c9485b', '#e9a13b'][p.i % 3], '#fff0cf')
          )
        );
        const R = seeded(41);
        glow(c, '#9dffe6', 0.02, () => {
          for (let i = 0; i < 16; i++) dot(c, G.cx + (i % 2 ? 1 : -1) * (0.3 + R() * 0.14), 0.1 + R() * 0.72, 0.0022 + R() * 0.003, '#c9fff2');
        });
      },
      plinth(c) {
        grain(c, 0, 'rough', 'rgba(30,10,32,.5)', 30);
        glow(c, '#9dffe6', 0.015, () => basePairs(7, 0.05, 0.29, (x, s, i) => dot(c, x, baseMid + (i % 2 ? 0.009 : -0.005), 0.0042, '#9df0dc')));
        basePairs(3, 0.13, 0.3, (x, s, i) =>
          at(c, x, G.baseTop + 0.008, -Math.PI / 2 + s * 0.15, 0.019 - i * 0.002, mushroom(i % 2 ? '#e9a13b' : '#e2703a', '#fff0cf'))
        );
      }
    },
    crystal: {
      g: '원시 아마존',
      n: '수정 광맥',
      m: { edge: '#170f2b', mid: '#463a63', light: '#8f80bd', dark: '#2a2142', inner: '#d79bff' },
      sky: ['#f0d4ff', '#3a2370'],
      foot: 'rough',
      arch(c) {
        glow(c, '#c27bff', 0.02, () =>
          along(26, G.band * 0.2).forEach(p =>
            at(
              c,
              p.x,
              p.y,
              p.a + ((p.i * 3) % 5) * 0.24 - 0.48,
              0.0105 + ((p.i * 7) % 4) * 0.0038,
              crystal('#f6dcff', p.i % 2 ? '#b06bf0' : '#8d5be0', '#5a2fa8')
            )
          )
        );
      },
      plinth(c) {
        grain(c, 0, 'rough', 'rgba(20,10,45,.6)', 34);
        glow(c, '#c27bff', 0.02, () =>
          basePairs(4, 0.11, 0.3, (x, s, i) =>
            at(
              c,
              x,
              G.baseTop + G.baseH * 0.62,
              -Math.PI / 2 + s * (0.5 + (i % 2) * 0.35),
              0.0165 - (i % 2) * 0.004,
              crystal('#f6dcff', i % 2 ? '#b06bf0' : '#8d5be0', '#5a2fa8')
            )
          )
        );
        glow(c, '#e6b8ff', 0.03, () => at(c, G.cx, baseMid, 0, 0.024, diamond('#d79bff', '#f8e9ff')));
      }
    },
    hive: {
      g: '원시 아마존',
      n: '벌레 요새',
      m: { edge: '#150d06', mid: '#3a2a1a', light: '#a5753a', dark: '#21170d', inner: '#ffb347' },
      sky: ['#ffcf7a', '#5a2c0e'],
      foot: 'point',
      arch(c) {
        along(30).forEach(p =>
          at(c, p.x, p.y, p.a, 0.015, x =>
            shape(
              x,
              [
                [-0.85, -0.95],
                [0.9, -0.6],
                [1.15, 0],
                [0.9, 0.6],
                [-0.85, 0.95]
              ],
              p.i % 2 ? '#553a20' : '#6e4a26',
              '#150d06',
              0.14
            )
          )
        );
        glow(c, '#ff9a2e', 0.025, () => along(8).forEach(p => at(c, p.x, p.y, p.a, 0.0095, hex('#ffd07a', '#8a4a10'))));
        [-1, 1].forEach(s => horn(c, s, '#4a3018', '#a5753a'));
      },
      plinth(c) {
        glow(c, '#ff9a2e', 0.02, () =>
          basePairs(6, 0.054, 0.284, (x, s, i) => at(c, x, baseMid, 0, 0.0165, hex(i % 2 ? '#7a4a18' : '#ffb84f', '#150d06')))
        );
        glow(c, '#ffb347', 0.03, () => at(c, G.cx, baseMid, 0, 0.0235, hex('#ffe0a0', '#8a4a10')));
      }
    },
    bloom: {
      g: '원시 아마존',
      n: '붉은 개화',
      m: { edge: '#22080f', mid: '#5a1a2b', light: '#b04a55', dark: '#350d19', inner: '#ffb3a1' },
      sky: ['#ffd2c2', '#6b1030'],
      foot: 'rough',
      arch(c) {
        vine(c, '#3d1420', '#7a2438');
        along(26, 0.003).forEach(p => at(c, p.x, p.y, p.a + (p.i % 2 ? 0.6 : -0.6), 0.0125, thorn(p.i % 2 ? '#7a2438' : '#4a1422')));
        along(7).forEach(p => peony(c, p.x + p.nx * 0.004, p.y + p.ny * 0.004, 0.021 + (p.i === 3 ? 0.012 : (p.i % 2) * 0.004)));
      },
      plinth(c) {
        grain(c, 0, 'rough', 'rgba(30,4,12,.6)', 34);
        basePairs(5, 0.1, 0.29, (x, s, i) => at(c, x, baseMid, (s > 0 ? 0 : Math.PI) + (i % 2 ? 0.45 : -0.45), 0.0115, leaf('#8a2f3f', '#2b0710')));
        peony(c, G.cx, baseMid, 0.033);
        [-1, 1].forEach(s => peony(c, G.cx + s * 0.19, baseMid + 0.003, 0.019));
      }
    },
    spirit: {
      g: '원시 아마존',
      n: '푸른 고목',
      m: { edge: '#0c1f26', mid: '#48606a', light: '#b7ccd2', dark: '#273c45', inner: '#7fe9ff' },
      sky: ['#dffaff', '#1f5a78'],
      foot: 'rough',
      arch(c) {
        grain(c, 0, 'rough', 'rgba(8,30,40,.5)', 54);
        roots(c, '#2c444e', '#8ea9b1');
        glow(c, '#6fe6ff', 0.028, () => {
          along(22, 0.006).forEach(p =>
            at(c, p.x, p.y, p.a + (p.i % 2 ? 0.85 : -0.85), 0.0165, leaf(p.i % 2 ? '#8eefff' : '#4fc0e0', 'rgba(10,70,95,.6)'))
          );
          const R = seeded(23);
          for (let i = 0; i < 12; i++) dot(c, G.cx + (i % 2 ? 1 : -1) * (0.31 + R() * 0.12), 0.12 + R() * 0.7, 0.003 + R() * 0.004, '#d6fbff');
        });
      },
      plinth(c) {
        grain(c, 0, 'rough', 'rgba(8,30,40,.5)', 36);
        glow(c, '#6fe6ff', 0.025, () => {
          basePairs(5, 0.08, 0.28, (x, s, i) => ring(c, x, baseMid, 0.011 - (i % 2) * 0.004, '#a5f3ff', 0.0026));
          ring(c, G.cx, baseMid, 0.02, '#c9f9ff', 0.003);
          ring(c, G.cx, baseMid, 0.012, '#c9f9ff', 0.0026);
          dot(c, G.cx, baseMid, 0.0055, '#ffffff');
        });
      }
    },
    village: {
      g: '원시 아마존',
      n: '개척 마을',
      m: { edge: '#33210f', mid: '#a2783f', light: '#dcb878', dark: '#6d4d25' },
      sky: ['#cfe9f5', '#f3e2b5'],
      foot: 'board',
      arch(c) {
        grain(c, 0, 'board', 'rgba(70,40,10,.4)', 52);
        lashing(c, '#efe0b8');
        along(5, 0).forEach(p => at(c, p.x, p.y, p.a + 1.2, 0.0135, leaf('#6da653', '#2e5a2b')));
        pennants(c);
      },
      plinth(c) {
        c.fillStyle = 'rgba(70,40,10,.4)';
        c.fillRect(G.cx - G.baseHw, baseMid - 0.001, G.baseHw * 2, 0.0022);
        basePairs(2, 0.17, 0.3, x => [-0.015, 0.015].forEach(d => at(c, x, baseMid + d, 0, 0.0052, rivet('#8c8f94', '#3a3c40'))));
        at(c, G.cx, baseMid, -0.75, 0.0165, leaf('#6da653', '#2e5a2b'));
        at(c, G.cx, baseMid, -2.39, 0.0165, leaf('#8cc46a', '#2e5a2b'));
      }
    },
    arena: {
      g: '대경기장',
      n: '검투 모래',
      m: { edge: '#2a1a0c', mid: '#a8763a', light: '#e8c88a', dark: '#6a4520', inner: '#c0282e' },
      sky: ['#f6e2b8', '#c98a4a'],
      foot: 'board',
      arch(c) {
        along(26).forEach(p => at(c, p.x, p.y, 0, 0.0056, rivet('#f3dca8', '#5a3a18')));
        along(44, G.band * 0.5).forEach(p => {
          const d = Math.abs(p.i - 21.5);
          if (d > 9 || d < 1) return;
          at(c, p.x, p.y, p.a + (p.i < 21.5 ? -1 : 1) * 0.95, 0.0125, leaf(p.i % 2 ? '#c9a23a' : '#e6c55a', '#6a4520'));
        });
        at(c, G.cx, archTop, 0, 0.02, diamond('#c0282e', '#f3dca8'));
      },
      plinth(c) {
        c.fillStyle = '#c0282e';
        c.fillRect(G.cx - G.baseHw, baseMid + G.baseH * 0.28, G.baseHw * 2, 0.003);
        basePairs(6, 0.06, 0.29, x => at(c, x, baseMid, 0, 0.0075, rivet('#f3dca8', '#5a3a18')));
        at(c, G.cx, baseMid, 0, 0.021, diamond('#c0282e', '#f3dca8'));
      }
    },
    ember: {
      g: '원소',
      n: '불꽃',
      m: { edge: '#1c0906', mid: '#5a1f10', light: '#c2552a', dark: '#34110a', inner: '#ffb13b' },
      sky: ['#ffd9a0', '#7a1c0c'],
      foot: 'rough',
      arch(c) {
        glow(c, '#ff7a1e', 0.025, () =>
          along(30, G.band * 0.3).forEach(p =>
            at(c, p.x, p.y, p.a + (p.i % 2 ? 0.35 : -0.35), 0.011 + ((p.i * 5) % 3) * 0.004, flame(p.i % 2 ? '#ff7a1e' : '#e8421a', '#ffe38a'))
          )
        );
        glow(c, '#ffb13b', 0.02, () => motes(c, 41, 16, '#ffd27a', 0.0035));
      },
      plinth(c) {
        grain(c, 0, 'rough', 'rgba(20,5,0,.6)', 30);
        glow(c, '#ff7a1e', 0.02, () =>
          basePairs(5, 0.075, 0.285, (x, s, i) =>
            at(c, x, G.baseTop + G.baseH * 0.78, -Math.PI / 2 + s * 0.18, 0.0125 - (i % 2) * 0.003, flame('#ff7a1e', '#ffe38a'))
          )
        );
        glow(c, '#ffb13b', 0.03, () => at(c, G.cx, baseMid, 0, 0.021, diamond('#ffb13b', '#fff1c0')));
      }
    },
    frost: {
      g: '원소',
      n: '서리',
      m: { edge: '#0e2233', mid: '#3f6f8f', light: '#c9eefc', dark: '#1f445c', inner: '#e8fbff' },
      sky: ['#f2fbff', '#6fa9cf'],
      foot: 'point',
      arch(c) {
        glow(c, '#bfeaff', 0.018, () =>
          along(26, G.band * 0.2).forEach(p =>
            at(
              c,
              p.x,
              p.y,
              p.a + ((p.i * 3) % 5) * 0.2 - 0.4,
              0.009 + ((p.i * 7) % 4) * 0.0034,
              crystal('#ffffff', p.i % 2 ? '#a8e0f5' : '#7cc4e6', '#3f86ad')
            )
          )
        );
        along(7).forEach(p => at(c, p.x, p.y, 0, 0.012, star('#ffffff', 6, 0.42)));
        motes(c, 23, 18, 'rgba(255,255,255,.9)', 0.003);
      },
      plinth(c) {
        basePairs(5, 0.07, 0.285, (x, s, i) => at(c, x, baseMid, 0, i % 2 ? 0.008 : 0.012, star('#e8fbff', 6, 0.42)));
        glow(c, '#bfeaff', 0.03, () => at(c, G.cx, baseMid, 0, 0.022, diamond('#e8fbff', '#3f86ad')));
      }
    },
    storm: {
      g: '원소',
      n: '번개',
      m: { edge: '#0c0f1f', mid: '#2b3358', light: '#7f8fd0', dark: '#171b36', inner: '#ffe45c' },
      sky: ['#8fa0d8', '#1a1d3d'],
      foot: 'point',
      arch(c) {
        along(40).forEach(p => at(c, p.x, p.y, 0, 0.0042, rivet('#aab6ee', '#171b36')));
        glow(c, '#ffe45c', 0.025, () =>
          along(14, G.band * 0.5).forEach(p => at(c, p.x, p.y, p.a + (p.i % 2 ? 0.4 : -0.4), 0.013 + (p.i % 3) * 0.004, bolt('#fff3a0')))
        );
      },
      plinth(c) {
        glow(c, '#ffe45c', 0.02, () => basePairs(4, 0.09, 0.27, (x, s) => at(c, x, baseMid, s > 0 ? 0 : Math.PI, 0.013, bolt('#fff3a0'))));
        glow(c, '#ffe45c', 0.03, () => at(c, G.cx, baseMid, 0, 0.021, diamond('#ffe45c', '#ffffff')));
      }
    },
    tide: {
      g: '원소',
      n: '파도',
      m: { edge: '#07263a', mid: '#1b6a8c', light: '#7fd6e8', dark: '#0f4560', inner: '#e2fbff' },
      sky: ['#d5fbff', '#1f7aa8'],
      foot: 'round',
      arch(c) {
        along(26, G.band * 0.35).forEach(p => at(c, p.x, p.y, p.a + Math.PI / 2, 0.0135, wave(p.i % 2 ? '#3fb0d0' : '#2a8fb8', '#ffffff')));
        glow(c, '#c8f6ff', 0.02, () => along(9).forEach(p => dot(c, p.x, p.y, 0.006, '#f4feff')));
        motes(c, 57, 12, 'rgba(210,248,255,.85)', 0.004);
      },
      plinth(c) {
        basePairs(6, 0.06, 0.28, (x, s, i) => at(c, x, baseMid + 0.006, 0, 0.012, wave(i % 2 ? '#7fd6e8' : '#3fb0d0', '#ffffff')));
        glow(c, '#c8f6ff', 0.03, () => dot(c, G.cx, baseMid, 0.014, '#f4feff'));
      }
    },
    stone: {
      g: '원소',
      n: '바위',
      m: { edge: '#1e1b17', mid: '#6b6257', light: '#aaa091', dark: '#3f3931' },
      sky: ['#d9d2c4', '#6b6257'],
      foot: 'rough',
      arch(c) {
        along(24).forEach(p => at(c, p.x, p.y, p.a, 0.0155, block(p.i % 2 ? '#7b7164' : '#5d554b', '#1e1b17')));
        along(11, 0.006).forEach(p => at(c, p.x, p.y, p.a + (p.i % 2 ? 0.9 : -0.9), 0.009, leaf('#6f8f4a', 'rgba(25,45,15,.7)')));
      },
      plinth(c) {
        grain(c, 0, 'rough', 'rgba(20,16,10,.55)', 36);
        basePairs(4, 0.09, 0.28, x => at(c, x, baseMid, 0, 0.011, diamond('#8f8576', '#1e1b17')));
        ring(c, G.cx, baseMid, 0.016, '#d9d2c4', 0.003);
        dot(c, G.cx, baseMid, 0.006, '#d9d2c4');
      }
    },
    gale: {
      g: '원소',
      n: '바람',
      m: { edge: '#2c4a44', mid: '#7fb9a8', light: '#e2fff4', dark: '#4c8274', inner: '#ffffff' },
      sky: ['#f3fff8', '#8fd0c0'],
      foot: 'round',
      arch(c) {
        along(26, 0.004).forEach(p =>
          at(c, p.x, p.y, p.a + (p.i % 2 ? 1 : -1) * 1.05, 0.013 + (p.i % 3) * 0.002, leaf(p.i % 2 ? '#ffffff' : '#c8f0e2', 'rgba(60,110,100,.6)'))
        );
        crest(c, [-0.9, -0.45, 0, 0.45, 0.9], 0.024, leaf('#ffffff', 'rgba(60,110,100,.7)'));
        motes(c, 91, 14, 'rgba(255,255,255,.9)', 0.003);
      },
      plinth(c) {
        basePairs(5, 0.06, 0.26, (x, s, i) =>
          at(c, x, baseMid, (s > 0 ? 0 : Math.PI) + (i % 2 ? 0.4 : -0.4), 0.011, leaf('#e2fff4', 'rgba(60,110,100,.7)'))
        );
        glow(c, '#ffffff', 0.03, () => dot(c, G.cx, baseMid, 0.012, '#ffffff'));
      }
    },
    holy: {
      g: '신앙 · 마법',
      n: '성광',
      m: { edge: '#8a6a1f', mid: '#f3d98a', light: '#fff8d8', dark: '#c9a548', inner: '#ffffff' },
      sky: ['#fffbe0', '#f0c96a'],
      foot: 'board',
      arch(c) {
        glow(c, '#fff2a8', 0.03, () => crest(c, [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2], 0.034, thorn('#fff2a8')));
        along(40).forEach(p => dot(c, p.x, p.y, p.i % 2 ? 0.0028 : 0.0042, '#ffffff'));
        glow(c, '#ffffff', 0.03, () => at(c, G.cx, archTop - 0.004, 0, 0.022, cross('#ffffff')));
      },
      plinth(c) {
        basePairs(5, 0.07, 0.285, (x, s, i) => at(c, x, baseMid, 0, i % 2 ? 0.007 : 0.011, star('#ffffff', 4)));
        at(c, G.cx, baseMid, 0, 0.022, cross('#8a6a1f'));
        at(c, G.cx, baseMid, 0, 0.018, cross('#ffffff'));
      }
    },
    shadow: {
      g: '신앙 · 마법',
      n: '그림자',
      m: { edge: '#050508', mid: '#1b1a26', light: '#4a4763', dark: '#0c0c13', inner: '#7d5cff' },
      sky: ['#6e6a8c', '#0d0c18'],
      foot: 'point',
      arch(c) {
        along(32, G.band * 0.3).forEach(p =>
          at(c, p.x, p.y, p.a + (p.i % 2 ? 0.55 : -0.55), 0.016 + (p.i % 3) * 0.005, thorn(p.i % 2 ? '#1b1a26' : '#2a2840'))
        );
        glow(c, '#7d5cff', 0.03, () => at(c, G.cx, archTop - 0.006, 0.5, 0.024, moon('#cfc4ff')));
        glow(c, '#7d5cff', 0.02, () => motes(c, 13, 14, '#b9a8ff', 0.0032));
      },
      plinth(c) {
        basePairs(5, 0.07, 0.28, (x, s, i) => at(c, x, baseMid, 0, i % 2 ? 0.006 : 0.01, diamond(i % 2 ? '#4a4763' : '#7d5cff')));
        glow(c, '#7d5cff', 0.03, () => at(c, G.cx, baseMid, 0.5, 0.02, moon('#cfc4ff')));
      }
    },
    arcane: {
      g: '신앙 · 마법',
      n: '비전',
      m: { edge: '#10143a', mid: '#2f3f9a', light: '#8fa6ff', dark: '#1a2260', inner: '#7df0ff' },
      sky: ['#c9d6ff', '#1d2a78'],
      foot: 'board',
      arch(c) {
        along(48).forEach(p => dot(c, p.x, p.y, p.i % 2 ? 0.0024 : 0.004, p.i % 2 ? '#8fa6ff' : '#e6faff'));
        glow(c, '#7df0ff', 0.025, () => {
          along(11, G.band * 0.9).forEach(p => at(c, p.x, p.y, p.i * 0.4, 0.0115, star('#e6faff', 4)));
          ring(c, G.cx, archTop, 0.03, '#7df0ff', 0.003);
          at(c, G.cx, archTop, 0, 0.02, star('#ffffff', 4));
          motes(c, 71, 14, '#aef6ff', 0.003);
        });
      },
      plinth(c) {
        c.strokeStyle = '#7df0ff';
        c.lineWidth = 0.0022;
        c.strokeRect(G.cx - G.baseHw + 0.012, G.baseTop + 0.013, G.baseHw * 2 - 0.024, G.baseH - 0.026);
        basePairs(4, 0.09, 0.27, (x, s, i) => at(c, x, baseMid, 0, i % 2 ? 0.007 : 0.01, star('#e6faff', 4)));
        glow(c, '#7df0ff', 0.03, () => {
          ring(c, G.cx, baseMid, 0.018, '#7df0ff', 0.003);
          at(c, G.cx, baseMid, 0, 0.013, star('#ffffff', 4));
        });
      }
    },
    fey: {
      g: '신앙 · 마법',
      n: '요정',
      m: { edge: '#4a2347', mid: '#b56bb0', light: '#ffd3f5', dark: '#7a3f77', inner: '#fff2a8' },
      sky: ['#ffe9fb', '#c79be8'],
      foot: 'round',
      arch(c) {
        along(40).forEach(p => at(c, p.x, p.y, p.a + (p.i % 2 ? 0.9 : -0.9), 0.0078, leaf(p.i % 3 ? '#9ad08a' : '#d6f0a8', 'rgba(40,80,40,.55)')));
        along(9).forEach(p => at(c, p.x, p.y, p.a + Math.PI / 2, 0.0125, flower('#ffb3e6', '#fff2a8')));
        [-1, 1].forEach(s => at(c, G.cx + s * 0.335, 0.24, s * 0.4, 0.02, butterfly('#ffe08a', '#7a3f77')));
        glow(c, '#fff2a8', 0.02, () => motes(c, 37, 14, '#fff7c8', 0.003));
      },
      plinth(c) {
        basePairs(5, 0.07, 0.27, (x, s, i) =>
          i % 2
            ? at(c, x, baseMid, 0, 0.011, flower('#ffb3e6', '#fff2a8'))
            : at(c, x, baseMid, s > 0 ? -0.5 : Math.PI + 0.5, 0.01, leaf('#9ad08a', 'rgba(40,80,40,.7)'))
        );
        at(c, G.cx, baseMid, 0, 0.022, butterfly('#ffe08a', '#7a3f77'));
      }
    },
    infernal: {
      g: '신앙 · 마법',
      n: '지옥불',
      m: { edge: '#120305', mid: '#4a0e14', light: '#a8323a', dark: '#28070b', inner: '#ff5a2a' },
      sky: ['#ff9a6a', '#3a0508'],
      foot: 'point',
      arch(c) {
        along(28, G.band * 0.4).forEach(p => at(c, p.x, p.y, p.a + (p.i % 2 ? 0.3 : -0.3), 0.017, thorn(p.i % 2 ? '#28070b' : '#4a0e14')));
        glow(c, '#ff5a2a', 0.025, () => along(7).forEach(p => at(c, p.x, p.y, p.a + Math.PI / 2, 0.012, diamond('#ff8a3a', '#28070b'))));
        [-1, 1].forEach(s => horn(c, s, '#28070b', '#a8323a'));
      },
      plinth(c) {
        basePairs(5, 0.07, 0.275, (x, s) => at(c, x, baseMid, s > 0 ? 0 : Math.PI, 0.0115, thorn('#a8323a')));
        glow(c, '#ff5a2a', 0.03, () => at(c, G.cx, baseMid, 0, 0.022, diamond('#ff8a3a', '#ffe0b0')));
      }
    },
    dragon: {
      g: '신앙 · 마법',
      n: '용 비늘',
      m: { edge: '#0c2418', mid: '#1f6a45', light: '#6fd09a', dark: '#124030', inner: '#ffd76a' },
      sky: ['#d8ffe6', '#145038'],
      foot: 'point',
      arch(c) {
        along(36).forEach(p => at(c, p.x, p.y, p.a, 0.0165, scale(p.i % 2 ? '#2a8a5a' : '#1f6a45', '#0c2418')));
        glow(c, '#ffd76a', 0.02, () => along(7).forEach(p => dot(c, p.x, p.y, 0.0055, '#ffe9a0')));
        [-1, 1].forEach(s => at(c, G.cx + s * 0.075, archTop - 0.004, -Math.PI / 2 + s * 0.55, 0.017, tusk('#f3e6c0', '#6b5a2a')));
      },
      plinth(c) {
        basePairs(7, 0.05, 0.29, (x, s, i) =>
          at(c, x, G.baseTop + G.baseH * 0.86, -Math.PI / 2, 0.015, scale(i % 2 ? '#2a8a5a' : '#6fd09a', '#0c2418'))
        );
        glow(c, '#ffd76a', 0.03, () => at(c, G.cx, baseMid, 0, 0.022, diamond('#ffd76a', '#fff6d0')));
      }
    },
    dungeon: {
      g: '모험',
      n: '던전',
      m: { edge: '#14161a', mid: '#4a4f58', light: '#8b93a0', dark: '#2a2e35', inner: '#ff9d3a' },
      sky: ['#7d848f', '#20232a'],
      foot: 'board',
      arch(c) {
        along(26).forEach(p => at(c, p.x, p.y, p.a, 0.0148, block(p.i % 2 ? '#5a606b' : '#444a54', '#14161a')));
        [-1, 1].forEach(s => {
          const x = G.cx + s * (G.hw + 0.034);
          c.fillStyle = '#2a2e35';
          c.fillRect(x - 0.006, 0.5, 0.012, 0.05);
          glow(c, '#ff9d3a', 0.035, () => at(c, x, 0.5, -Math.PI / 2, 0.02, flame('#ff8a2a', '#ffe38a')));
        });
      },
      plinth(c) {
        c.fillStyle = 'rgba(10,12,15,.55)';
        c.fillRect(G.cx - G.baseHw, baseMid - 0.001, G.baseHw * 2, 0.0022);
        basePairs(5, 0.07, 0.295, x => at(c, x, baseMid, 0, 0.008, rivet('#aab1bd', '#20232a')));
        ring(c, G.cx, baseMid, 0.016, '#ff9d3a', 0.003);
        dot(c, G.cx, baseMid, 0.006, '#ff9d3a');
      }
    },
    tavern: {
      g: '모험',
      n: '여관',
      m: { edge: '#2a1608', mid: '#8a5a2c', light: '#d09a5a', dark: '#5a3718', inner: '#ffd27a' },
      sky: ['#ffe6b0', '#a8642a'],
      foot: 'board',
      arch(c) {
        grain(c, 0, 'board', 'rgba(40,20,5,.5)', 50);
        along(12).forEach(p => at(c, p.x, p.y, 0, 0.0066, rivet('#ffe0a0', '#6a4a18')));
        c.fillStyle = '#2a1608';
        c.fillRect(G.cx - 0.002, archTop, 0.004, 0.03);
        glow(c, '#ffd27a', 0.04, () => at(c, G.cx, archTop + 0.04, 0, 0.014, hex('#ffe9a8', '#6a4a18')));
      },
      plinth(c) {
        c.fillStyle = 'rgba(40,20,5,.45)';
        c.fillRect(G.cx - G.baseHw, baseMid - 0.001, G.baseHw * 2, 0.0022);
        basePairs(3, 0.12, 0.3, x => [-0.015, 0.015].forEach(d => at(c, x, baseMid + d, 0, 0.0055, rivet('#ffe0a0', '#6a4a18'))));
        at(c, G.cx, baseMid, 0, 0.021, hex('#ffd27a', '#2a1608'));
      }
    },
    royal: {
      g: '모험',
      n: '왕궁',
      m: { edge: '#3a2a08', mid: '#d4a72c', light: '#fff0a8', dark: '#8f6c14', inner: '#b3202e' },
      sky: ['#fbe9ef', '#8f1f3a'],
      foot: 'board',
      arch(c) {
        along(44).forEach(p => dot(c, p.x, p.y, 0.003, '#fff6cf'));
        along(11).forEach(p => at(c, p.x, p.y, p.a + Math.PI / 2, 0.0125, diamond(p.i % 2 ? '#2f6fd8' : '#d0283a', '#fff0a8')));
        at(c, G.cx, archTop - 0.02, 0, 0.032, crown('#ffd84a', '#8f6c14'));
        dot(c, G.cx, archTop - 0.016, 0.006, '#d0283a');
      },
      plinth(c) {
        c.strokeStyle = '#8f6c14';
        c.lineWidth = 0.0025;
        c.strokeRect(G.cx - G.baseHw + 0.012, G.baseTop + 0.013, G.baseHw * 2 - 0.024, G.baseH - 0.026);
        basePairs(4, 0.09, 0.27, (x, s, i) => at(c, x, baseMid, 0, 0.011, diamond(i % 2 ? '#2f6fd8' : '#d0283a', '#fff0a8')));
        at(c, G.cx, baseMid + 0.002, 0, 0.024, crown('#fff0a8', '#3a2a08'));
      }
    },
    grave: {
      g: '모험',
      n: '묘지',
      m: { edge: '#0f1512', mid: '#44524a', light: '#8fa397', dark: '#25302a', inner: '#9dffb0' },
      sky: ['#b7c9bd', '#1d2a24'],
      foot: 'rough',
      arch(c) {
        grain(c, 0, 'rough', 'rgba(8,14,10,.6)', 48);
        along(12, G.band * 0.5).forEach(p => at(c, p.x, p.y, p.a + (p.i % 2 ? 0.5 : -0.5), 0.012, thorn('#25302a')));
        at(c, G.cx, archTop - 0.008, 0, 0.024, skull('#e6ead9', '#1d2a24'));
        glow(c, '#9dffb0', 0.03, () => motes(c, 5, 12, '#c9ffd4', 0.0036));
      },
      plinth(c) {
        basePairs(3, 0.11, 0.28, x => at(c, x, baseMid - 0.002, 0, 0.012, skull('#cfd6c4', '#1d2a24')));
        at(c, G.cx, baseMid, 0, 0.022, cross('#e6ead9'));
      }
    },
    desert: {
      g: '모험',
      n: '사막',
      m: { edge: '#4a2c10', mid: '#d9a45a', light: '#ffe3a8', dark: '#a06a2c', inner: '#2fb8b0' },
      sky: ['#fff0c2', '#f0a04a'],
      foot: 'board',
      arch(c) {
        along(38).forEach(p => at(c, p.x, p.y, p.a + Math.PI / 2, p.i % 2 ? 0.0056 : 0.0082, diamond(p.i % 2 ? '#c2502a' : '#2fb8b0', '#4a2c10')));
        sun(c, G.cx, archTop, 0.024);
      },
      plinth(c) {
        basePairs(7, 0.055, 0.29, (x, s, i) => at(c, x, baseMid, 0, 0.0095, diamond(i % 2 ? '#2fb8b0' : '#c2502a', '#4a2c10')));
        sun(c, G.cx, baseMid, 0.017);
      }
    },
    plain: {
      g: '기본',
      n: '단색',
      m: null,
      sky: ['#eef1f6', '#b9c2d0'],
      foot: 'board',
      arch() {},
      plinth() {}
    },
    iron: {
      g: '기본',
      n: '강철',
      m: { edge: '#15181d', mid: '#59616d', light: '#b4bdc9', dark: '#353b45' },
      sky: ['#cfd8e4', '#4a5566'],
      foot: 'board',
      arch(c) {
        along(18).forEach(p => at(c, p.x, p.y, 0, 0.0062, rivet('#c6ced8', '#2a2f37')));
      },
      plinth(c) {
        basePairs(5, 0.06, 0.296, x => at(c, x, baseMid, 0, 0.0085, rivet('#c6ced8', '#2a2f37')));
      }
    }
  };

  /* ----- 프레임 여럿이 같이 쓰는 큰 무늬 ----- */
  /* 액자 양옆에 떠 있는 작은 점(불티 · 눈 · 반딧불) */
  function motes(c, seed, n, col, r) {
    const R = seeded(seed);
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1;
      dot(c, G.cx + s * (0.31 + R() * 0.14), 0.12 + R() * 0.74, r * (0.5 + R()), col);
    }
  }
  /* 아치 꼭대기에서 부채꼴로 뻗는 조각 */
  function crest(c, angles, size, draw) {
    angles.forEach(a => at(c, G.cx, G.spring - G.hw, -Math.PI / 2 + a, size - Math.abs(a) * size * 0.18, draw));
  }
  function ring(c, x, y, r, col, lw) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.stroke();
  }
  function sun(c, x, y, r) {
    for (let i = 0; i < 12; i++) at(c, x, y, (i / 12) * TAU, r * 0.62, thorn('#d9ab45'));
    dot(c, x, y, r * 0.72, '#b98a2e');
    dot(c, x, y, r * 0.56, '#f2cf72');
    ring(c, x, y, r * 0.3, '#b98a2e', r * 0.12);
  }
  function meander(c, x, y, r, s) {
    const P = [
      [-1, 0.9],
      [-1, -0.9],
      [0.8, -0.9],
      [0.8, 0.45],
      [-0.3, 0.45],
      [-0.3, -0.2],
      [0.25, -0.2]
    ];
    c.beginPath();
    P.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](x + p[0] * r * s, y + p[1] * r));
    c.stroke();
  }
  function hex(fill, line) {
    const P = [0, 1, 2, 3, 4, 5].map(i => [Math.cos((i / 6) * TAU + TAU / 12), Math.sin((i / 6) * TAU + TAU / 12)]);
    return c => shape(c, P, fill, line, 0.2);
  }
  /* 아치를 감고 도는 두 가닥 */
  function vine(c, a, b) {
    const L = along(140);
    [a, b].forEach((col, k) => {
      c.beginPath();
      L.forEach((p, i) => {
        const o = Math.sin(i * 0.42 + k * Math.PI) * G.band * 0.46;
        c[i ? 'lineTo' : 'moveTo'](p.x + p.nx * o, p.y + p.ny * o);
      });
      c.strokeStyle = col;
      c.lineWidth = 0.0085;
      c.lineJoin = 'round';
      c.stroke();
    });
  }
  /* 아치 아래쪽에서 받침으로 뻗는 뿌리 */
  function roots(c, dark, light) {
    [-1, 1].forEach(s =>
      [0.0, 0.5, 1].forEach((k, i) => {
        const x = G.cx + s * G.hw;
        const y = G.floor - 0.2 + k * 0.1;
        [
          [dark, 0.017 - i * 0.003],
          [light, 0.005]
        ].forEach(([col, lw]) => {
          c.beginPath();
          c.moveTo(x, y);
          c.bezierCurveTo(x + s * 0.012, y + 0.07, x + s * (0.018 + k * 0.014), G.floor - 0.04, x + s * (0.022 + k * 0.034), G.floor + 0.012);
          c.strokeStyle = col;
          c.lineWidth = lw;
          c.lineCap = 'round';
          c.stroke();
        });
      })
    );
  }
  /* 끈으로 동여맨 자리 */
  function lashing(c, col) {
    along(9).forEach(p => {
      for (let k = -2; k <= 2; k++) {
        const o = k * 0.0052;
        const x = p.x - p.ny * o;
        const y = p.y + p.nx * o;
        const r = G.band * 0.74;
        c.beginPath();
        c.moveTo(x - p.nx * r, y - p.ny * r);
        c.lineTo(x + p.nx * r, y + p.ny * r);
        c.strokeStyle = 'rgba(40,20,5,.55)';
        c.lineWidth = 0.0052;
        c.stroke();
        c.strokeStyle = col;
        c.lineWidth = 0.0034;
        c.stroke();
      }
    });
  }
  /* 벌레 요새: 아치 위로 솟은 뿔 한 쌍 */
  function horn(c, s, dark, light) {
    const x = G.cx + s * G.hw * 0.78;
    const y = G.spring - G.hw * 0.66;
    c.beginPath();
    c.moveTo(x - s * 0.02, y - 0.016);
    c.quadraticCurveTo(x + s * 0.075, y - 0.03, x + s * 0.06, y - 0.125);
    c.quadraticCurveTo(x + s * 0.12, y - 0.015, x + s * 0.018, y + 0.03);
    c.closePath();
    c.fillStyle = dark;
    c.fill();
    c.strokeStyle = light;
    c.lineWidth = 0.0035;
    c.stroke();
  }
  function peony(c, x, y, r) {
    [
      [1, '#a11f38', 8],
      [0.72, '#d8394c', 7],
      [0.46, '#ff7a6b', 6]
    ].forEach(([k, col, n], j) => at(c, x, y, j * 0.4, r * k * 0.86, flower(col, col, n)));
    dot(c, x, y, r * 0.2, '#ffe08a');
  }
  /* 개척 마을: 아치 안쪽 위에 걸린 깃발 줄 */
  function pennants(c) {
    const y0 = G.spring - 0.02;
    const X = t => G.cx - G.hw + 0.014 + t * (G.hw * 2 - 0.028);
    const Y = t => y0 + Math.sin(t * Math.PI) * 0.05;
    c.beginPath();
    for (let i = 0; i <= 20; i++) c[i ? 'lineTo' : 'moveTo'](X(i / 20), Y(i / 20));
    c.strokeStyle = '#5a3d1c';
    c.lineWidth = 0.003;
    c.stroke();
    ['#d4553a', '#efc04a', '#4f9a8c', '#d4553a', '#efc04a', '#4f9a8c', '#d4553a'].forEach((col, i) => {
      const t = (i + 0.6) / 7.2;
      shape(
        c,
        [
          [X(t) - 0.019, Y(t)],
          [X(t) + 0.019, Y(t)],
          [X(t), Y(t) + 0.042]
        ],
        col
      );
    });
  }

  /* ----- 합치기 ----- */
  /* 단색 프레임: 고른 빛깔 하나에서 밝고 어두운 빛깔을 만든다 */
  function tint(hex6, k) {
    const n = parseInt(String(hex6).replace('#', ''), 16) || 0;
    const part = v => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
    return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map(part).join(',') + ')';
  }
  function material(T, color) {
    return T.m || { edge: tint(color, -0.65), mid: color, light: tint(color, 0.45), dark: tint(color, -0.4) };
  }
  /* 12-25 망령 「스탠디 프레임은 종류가 더 여러개」: 빛깔 돌리기(내 프레임). 색상환을 deg 만큼 — 점마다 같은 행렬을 곱한다 */
  function hueMatrix(deg) {
    const a = (deg * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [
      0.213 + c * 0.787 - s * 0.213,
      0.715 - c * 0.715 - s * 0.715,
      0.072 - c * 0.072 + s * 0.928,
      0.213 - c * 0.213 + s * 0.143,
      0.715 + c * 0.285 + s * 0.14,
      0.072 - c * 0.072 - s * 0.283,
      0.213 - c * 0.213 - s * 0.787,
      0.715 - c * 0.715 + s * 0.715,
      0.072 + c * 0.928 + s * 0.072
    ];
  }
  function spinRgb(m, r, g, b) {
    return [m[0] * r + m[1] * g + m[2] * b, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b];
  }
  function spinHex(hex6, deg) {
    const n = parseInt(hex6.slice(1), 16);
    return (
      'rgb(' +
      spinRgb(hueMatrix(deg), n >> 16, (n >> 8) & 255, n & 255)
        .map(v => Math.max(0, Math.min(255, Math.round(v))))
        .join(',') +
      ')'
    );
  }
  function spinCanvas(c, deg) {
    const ctx = c.getContext('2d');
    const im = ctx.getImageData(0, 0, c.width, c.height);
    const d = im.data;
    const m = hueMatrix(deg);
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const v = spinRgb(m, d[i], d[i + 1], d[i + 2]);
      d[i] = v[0];
      d[i + 1] = v[1];
      d[i + 2] = v[2];
    }
    ctx.putImageData(im, 0, 0);
  }
  /* 액자(뒤) · 받침(앞)은 빛깔 · 크기가 같으면 다시 그리지 않는다 — 끌어 움직이는 동안 인물만 새로 그린다 */
  const kept = new Map();
  function layer(id, color, w, part, hue) {
    const T = THEMES[id];
    const key = [id, T.m ? '' : color, w, part, hue || 0].join('|');
    if (kept.has(key)) return kept.get(key);
    const c = canvas(w);
    const ctx = c.getContext('2d');
    ctx.scale(w, w);
    const m = material(T, color);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = w * 0.012;
    ctx.shadowOffsetY = w * 0.005;
    if (part === 'arch') strokeArch(ctx, 0, G.band * 1.34, m.edge);
    else {
      basePath(ctx, T.foot);
      ctx.fillStyle = m.mid;
      ctx.fill();
    }
    ctx.restore();
    if (part === 'arch') {
      band(ctx, m);
      T.arch(ctx, m);
    } else {
      base(ctx, m, T.foot);
      T.plinth(ctx, m);
    }
    if (hue) spinCanvas(c, hue);
    if (kept.size > 160) kept.clear();
    kept.set(key, c);
    return c;
  }
  function sky(ctx, w, T, o) {
    ctx.save();
    ctx.scale(w, w);
    archPath(ctx, 0);
    ctx.restore();
    ctx.save();
    ctx.clip();
    if (o.back === 'color') ctx.fillStyle = o.backCol;
    else {
      const g = ctx.createLinearGradient(0, w * (G.spring - G.hw), 0, w * G.floor);
      g.addColorStop(0, o.hue ? spinHex(T.sky[0], o.hue) : T.sky[0]);
      g.addColorStop(1, o.hue ? spinHex(T.sky[1], o.hue) : T.sky[1]);
      ctx.fillStyle = g;
    }
    ctx.fillRect(0, 0, w, w);
    if (o.back === 'photo' && o.photo) o.photo(ctx);
    ctx.restore();
  }
  /* 인물이 나올 수 있는 자리: 액자 안 + (머리만) 어깨선 위 · (전부) 받침 위 전체 */
  function popClip(ctx, w, pop) {
    ctx.save();
    ctx.scale(w, w);
    archPath(ctx, 0);
    if (pop === 'head') ctx.rect(G.cx - G.hw - 0.06, -1, G.hw * 2 + 0.12, 1 + G.spring + 0.02);
    if (pop === 'all') ctx.rect(-1, -1, 3, 1 + G.baseTop + 0.004);
    ctx.restore();
    ctx.clip();
  }
  /* 인물 둘레의 흰 선: 인물 한 장을 빛깔로 채워 둘레로 조금씩 밀어 찍는다 */
  function rimOf(fig, w, col, size) {
    const s = canvas(w);
    const a = s.getContext('2d');
    a.drawImage(fig, 0, 0);
    a.globalCompositeOperation = 'source-in';
    a.fillStyle = col;
    a.fillRect(0, 0, w, w);
    const out = canvas(w);
    const b = out.getContext('2d');
    for (let i = 0; i < 16; i++) b.drawImage(s, Math.cos((i / 16) * TAU) * size, Math.sin((i / 16) * TAU) * size);
    return out;
  }
  function render(o) {
    const w = Math.max(16, Math.round(o.w));
    const T = THEMES[o.theme] || THEMES.night;
    const id = THEMES[o.theme] ? o.theme : 'night';
    const c = canvas(w);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    sky(ctx, w, T, o);
    const fig = canvas(w);
    const f = fig.getContext('2d');
    f.imageSmoothingQuality = 'high';
    o.figure(f);
    if (o.pop === 'none') {
      ctx.save();
      popClip(ctx, w, 'none');
      ctx.drawImage(fig, 0, 0);
      ctx.restore();
    }
    ctx.drawImage(layer(id, o.color, w, 'arch', o.hue), 0, 0);
    if (o.pop !== 'none') {
      ctx.save();
      popClip(ctx, w, o.pop);
      if (o.rim > 0) ctx.drawImage(rimOf(fig, w, o.rimCol || '#ffffff', (w * o.rim) / 1000), 0, 0);
      ctx.shadowColor = 'rgba(0,0,0,.5)';
      ctx.shadowBlur = w * 0.012;
      ctx.drawImage(fig, 0, 0);
      ctx.restore();
    }
    ctx.drawImage(layer(id, o.color, w, 'base', o.hue), 0, 0);
    return c;
  }
  /* 고르기 칸에 쓰는 작은 본보기(인물 없이) */
  function sample(id, w, color, hue) {
    return render({ w, theme: id, color: color || '#2350d8', hue, back: 'theme', pop: 'none', rim: 0, figure: () => {}, photo: null });
  }
  /* sub = 이름 아래 작은 글(그 프레임의 주인 — 대경기장 PC) */
  const list = () => Object.keys(THEMES).map(id => ({ id, name: THEMES[id].n, group: THEMES[id].g, sub: THEMES[id].s || '' }));
  return { render, sample, list, G };
})();
