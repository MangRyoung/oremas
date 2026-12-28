/* 배경을 지운 결과를 검사하는 계산 한 벌 — 가장자리 품질 · 검사할 자리 표시 · 결과 폴더 대조. 화면은 js/cut_batch.js(폴더 통째로 지우기)에.
   12-28 망령 「머리카락, 장식, 작은 틈처럼 분리가 어려운 부분을 검사 대상으로 표시」 · 「원본과 결과물의 파일명, 파일 수, 폴더 구조, 해상도, 투명 채널을 비교」 ·
   「가장자리 품질이 확실하지 않은 파일은 정상 완료로 표시하지 말고 품질 미확인으로 구분」.
   화면을 모르는 순수 계산(덩어리 · 거리 계산은 js/cut_tidy.js 의 것 — 먼저 불러 둔다).
   OM_CUTCHECK.inspect(결과 RGBA, 원본 RGBA, w, h, how) · plan(원본 경로들) · spread(목록, n) · audit(있어야 할 것, 있는 것) · csv(줄들) */
'use strict';
window.OM_CUTCHECK = (() => {
  const TIDY = window.OM_TIDY;
  const TILE = 48; // 검사할 자리를 묶는 칸의 한 변
  const MARK_MAX = 8; // 종류마다 화면에 그릴 자리 수
  const MID = [64, 191]; // 이 사이의 투명도는 「남길지 지울지 확실하지 않은」 칸
  const NEAR = 3; // 인물에서 이만큼 떨어진 칸부터 「지워진 그림」으로 센다(선의 번짐은 빼고)
  const THIN = 2.5; // 굵기가 이 두 배보다 가는 것은 가닥
  const BG_TOL = 24, // 바탕 빛깔과 이만큼 안에 있으면 바탕으로 본다(둘레 한 겹 · 바탕이 한 빛깔인지 볼 때)
    FLAT = 0.85; // 지워진 칸의 이만큼이 한 빛깔이어야 원본과 견주는 검사를 한다
  /* 원본과 견주는 두 검사의 문턱(12-28 · Claude 판단). 나나시코 드레스 100장을 바탕 빛깔에 얹어 「빠르게」 모델로 지운 뒤, 손봐 둔 누끼와 견줘 맞췄다:
     굵게 틀린 곳이 400칸 넘는 31장 가운데 30장이 걸리고, 걸린 53장 가운데 틀린 곳이 150칸에 못 미치는 것은 5장. 옅은 살빛 · 은빛 머리도 잡히게 빛깔 차이는 작게 잡았다 */
  const CUT_TOL = 20, // 지워진 칸인데 바탕 빛깔과 이만큼 넘게 다르면 그림이 있던 칸
    CUT_MIN = 130, // 그런 칸이 한 덩어리로 이만큼이면 「지워진 그림」
    STAY_TOL = 10, // 남긴 칸인데 바탕 빛깔과 이만큼 안이면 바탕일 수 있는 칸(진짜 원본의 바탕은 99.7% 가 8 안)
    STAY_IN = 2, // 그런 칸 가운데 가장자리에서 이만큼 들어간 것만 센다(선의 번짐 · 작은 하이라이트는 뺀다)
    STAY_MIN = 120; // 한 덩어리로 이만큼이면 「남은 바탕」. 바탕과 빛깔이 같은 옷(흰 바탕의 흰 블라우스)도 걸린다 — 가릴 수 없으니 눈으로 보게 둔다
  const KINDS = {
    cut: '지워진 그림',
    halo: '둘레에 남은 바탕',
    stay: '남은 바탕',
    blur: '번진 가장자리',
    piece: '떨어진 조각',
    strand: '가는 가닥 · 장식',
    gap: '작은 틈'
  };

  /* 판정 표: 잰 값(m) → 걸리는 줄. level 'fail' 실패(결과를 남기지 않음) · 'check' 품질 미확인 · 'mark' 검사할 자리만 표시(정상 완료).
     떨어진 조각은 표시만 한다 — 드레스 100장 가운데 54장에 있었는데 49장은 진짜 그림(몸에 가려 끊긴 머리끝)이었다. 남은 바탕 덩어리는 「남은 바탕」 이 잡는다.
     바탕이 한 빛깔이 아니면 원본과 견줄 수 없으니 품질 미확인으로 둔다 */
  const RULES = [
    { key: 'empty', level: 'fail', test: m => m.kept < 0.005, text: () => '인물까지 거의 다 지워졌어요' },
    { key: 'full', level: 'fail', test: m => m.clear < 0.005, text: () => '배경이 거의 지워지지 않았어요' },
    { key: 'low', level: 'check', test: m => !!m.low, text: m => `고른 모델이 안 돼서 「${m.low}」 모델로 지웠어요` },
    { key: 'unsure', level: 'check', test: m => m.unsure > 2.2, text: m => `가장자리가 흐려요(확실하지 않은 폭 평균 ${m.unsure.toFixed(1)}칸)` },
    {
      key: 'cut',
      level: 'check',
      test: m => m.cutMax >= CUT_MIN,
      text: m => `지워진 곳에 그림이 있었어요(가장 큰 곳 ${m.cutMax.toLocaleString()}칸)`
    },
    {
      key: 'stay',
      level: 'check',
      test: m => m.stayMax >= STAY_MIN,
      text: m => `바탕과 같은 빛깔이 남아 있어요(가장 큰 곳 ${m.stayMax.toLocaleString()}칸 · 남은 바탕이거나 흰 옷 · 장식)`
    },
    { key: 'halo', level: 'check', test: m => m.halo > 0.1, text: m => `가장자리에 바탕 빛깔이 남은 것 같아요(둘레의 ${Math.round(m.halo * 100)}%)` },
    { key: 'noflat', level: 'check', test: m => !m.flat, text: () => '바탕이 한 빛깔이 아니라 원본과 견주는 검사를 못 했어요' },
    { key: 'piece', level: 'mark', test: m => m.pieces > 0, text: m => `몸에서 떨어진 조각이 ${m.pieces}개 있어요(머리끝 · 장식일 수 있어요)` },
    { key: 'blur', level: 'mark', test: m => m.marks.some(k => k.kind === 'blur'), text: () => '넓게 번진 가장자리가 있어요' },
    { key: 'strand', level: 'mark', test: m => m.marks.some(k => k.kind === 'strand'), text: () => '가는 가닥 · 장식이 있어요' },
    { key: 'gap', level: 'mark', test: m => m.gaps > 0, text: m => `작은 틈이 ${m.gaps}곳 있어요` }
  ];
  const STATE = { fail: 'fail', check: 'check' };

  const far = (d, i, c, tol) => Math.abs(d[i] - c[0]) > tol || Math.abs(d[i + 1] - c[1]) > tol || Math.abs(d[i + 2] - c[2]) > tol;

  // 지워진 칸들의 원본 빛깔 가운데값과, 그 빛깔에 가까운 칸의 비율
  function ground(src, alpha) {
    const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
    let n = 0;
    for (let i = 0; i < alpha.length; i++) {
      if (alpha[i]) continue;
      n++;
      for (let c = 0; c < 3; c++) hist[c][src[i * 4 + c]]++;
    }
    if (!n) return { color: null, flat: false };
    const color = hist.map(h => {
      let sum = 0,
        v = 0;
      while (v < 255 && (sum += h[v]) < n / 2) v++;
      return v;
    });
    let same = 0;
    for (let i = 0; i < alpha.length; i++) if (!alpha[i] && !far(src, i * 4, color, BG_TOL)) same++;
    return { color, flat: same / n >= FLAT };
  }

  // 남긴 칸 가운데 지운 칸과 맞닿은 칸 수(둘레)
  function rim(inside, w, h) {
    let n = 0;
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        if (!inside[i]) continue;
        if ((x && !inside[i - 1]) || (x < w - 1 && !inside[i + 1]) || (y && !inside[i - w]) || (y < h - 1 && !inside[i + w])) n++;
      }
    return n;
  }

  /* 표시(map 의 1)가 많은 칸(TILE)을 이웃끼리 묶어 네모로. need = 한 칸에 이만큼은 있어야 센다 */
  function tiles(map, w, h, kind, need) {
    const tw = Math.ceil(w / TILE),
      th = Math.ceil(h / TILE),
      count = new Uint32Array(tw * th);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (map[i]) count[((y / TILE) | 0) * tw + ((x / TILE) | 0)]++;
    const groups = TIDY.label(
        Uint8Array.from(count, v => (v >= need ? 1 : 0)),
        tw,
        th
      ),
      boxes = [];
    for (let t = 0; t < count.length; t++) {
      const g = groups.lab[t];
      if (!g) continue;
      const x = t % tw,
        y = (t - x) / tw,
        b = boxes[g] || (boxes[g] = { kind, x0: x, y0: y, x1: x, y1: y, n: 0 });
      b.x0 = Math.min(b.x0, x);
      b.x1 = Math.max(b.x1, x);
      b.y1 = y;
      b.n += count[t];
    }
    return boxes.filter(Boolean).map(b => ({
      kind,
      n: b.n,
      x: b.x0 * TILE,
      y: b.y0 * TILE,
      w: Math.min(w, (b.x1 + 1) * TILE) - b.x0 * TILE,
      h: Math.min(h, (b.y1 + 1) * TILE) - b.y0 * TILE
    }));
  }
  const top = marks => marks.sort((a, b) => b.n - a.n).slice(0, MARK_MAX);
  const padded = (b, kind, w, h, pad) => {
    const x = Math.max(0, b.x0 - pad),
      y = Math.max(0, b.y0 - pad);
    return { kind, n: b.n, x, y, w: Math.min(w, b.x1 + 1 + pad) - x, h: Math.min(h, b.y1 + 1 + pad) - y };
  };

  // 인물에 둘러싸인 작은 빈 곳(머리카락 사이 · 팔과 몸 사이)
  function holes(inside, w, h) {
    const parts = TIDY.label(
        inside.map(v => (v ? 0 : 1)),
        w,
        h
      ),
      open = new Uint8Array(parts.n + 1),
      boxes = [];
    for (let x = 0; x < w; x++) {
      open[parts.lab[x]] = 1;
      open[parts.lab[(h - 1) * w + x]] = 1;
    }
    for (let y = 0; y < h; y++) {
      open[parts.lab[y * w]] = 1;
      open[parts.lab[y * w + w - 1]] = 1;
    }
    const most = w * h * 0.004;
    for (let i = 0; i < parts.lab.length; i++) {
      const g = parts.lab[i];
      if (!g || open[g] || parts.size[g] < 12 || parts.size[g] > most) continue;
      const x = i % w,
        y = (i - x) / w,
        b = boxes[g] || (boxes[g] = { x0: x, y0: y, x1: x, y1: y, n: parts.size[g] });
      b.x0 = Math.min(b.x0, x);
      b.x1 = Math.max(b.x1, x);
      b.y1 = y;
    }
    return boxes.filter(Boolean).map(b => padded(b, 'gap', w, h, 6));
  }

  // 가는 가닥: 안쪽으로 THIN 만큼 깎았다가 되살려도 돌아오지 않는 칸
  function strands(inside, w, h) {
    const toOut = TIDY.distance(
        inside.map(v => (v ? 0 : 1)),
        w,
        h
      ),
      core = Uint8Array.from(toOut, v => (v > THIN ? 1 : 0)),
      toCore = TIDY.distance(core, w, h),
      thin = new Uint8Array(w * h);
    for (let i = 0; i < thin.length; i++) if (inside[i] && toCore[i] > THIN + 1) thin[i] = 1;
    return { thin, toOut };
  }

  // 표시(map 의 1)의 덩어리 가운데 가장 큰 것의 칸 수
  function biggest(map, w, h) {
    const parts = TIDY.label(map, w, h);
    let most = 0;
    for (let g = 1; g <= parts.n; g++) most = Math.max(most, parts.size[g]);
    return most;
  }
  /* 원본에 비춰 보는 검사 — 바탕이 한 빛깔일 때만.
     cut = 인물에서 떨어진 지워진 칸인데 원본에는 그림이 있던 칸 · halo = 맨 바깥 한 겹인데 바탕 빛깔인 칸 · stay = 남긴 칸인데 바탕 빛깔인 덩어리의 속 */
  function againstSource(src, alpha, inside, toOut, bg, w, h) {
    const n = w * h,
      cut = new Uint8Array(n),
      halo = new Uint8Array(n),
      plain = new Uint8Array(n),
      toIn = TIDY.distance(inside, w, h);
    let haloN = 0;
    for (let i = 0; i < n; i++) {
      if (alpha[i] < 32) {
        if (toIn[i] > NEAR && far(src, i * 4, bg, CUT_TOL)) cut[i] = 1;
      } else if (alpha[i] >= 200) {
        if (!far(src, i * 4, bg, STAY_TOL)) plain[i] = 1;
        if (toOut[i] <= 1.5 && !far(src, i * 4, bg, BG_TOL)) {
          halo[i] = 1;
          haloN++;
        }
      }
    }
    const toOther = TIDY.distance(
        plain.map(v => (v ? 0 : 1)),
        w,
        h
      ),
      stay = Uint8Array.from(plain, (v, i) => (v && toOther[i] > STAY_IN ? 1 : 0));
    return { cut, halo, stay, haloN, cutMax: biggest(cut, w, h), stayMax: biggest(stay, w, h) };
  }

  /* 지운 결과 한 장을 잰다. out · src = 같은 크기의 RGBA, how = { low: 대신 쓴 모델 이름 }
     → { state: 'ok' | 'check' | 'fail', flags: [{ key, level, text }], marks: [{ kind, x, y, w, h }], 잰 값들 } */
  function inspect(out, src, w, h, how) {
    const n = w * h,
      alpha = new Uint8Array(n),
      inside = new Uint8Array(n),
      semi = new Uint8Array(n);
    let clear = 0,
      solid = 0,
      mid = 0,
      kept = 0;
    for (let i = 0; i < n; i++) {
      const a = (alpha[i] = out[i * 4 + 3]);
      if (!a) clear++;
      else if (a === 255) solid++;
      else semi[i] = 1;
      if (a >= MID[0] && a <= MID[1]) mid++;
      if (a > 127) {
        inside[i] = 1;
        kept++;
      }
    }
    const m = {
      low: (how && how.low) || '',
      clear: clear / n,
      kept: kept / n,
      semi: (n - clear - solid) / n,
      marks: [],
      gaps: 0,
      pieces: 0,
      dust: 0
    };
    Object.assign(m, { unsure: 0, cutMax: 0, stayMax: 0, halo: 0, flat: true });
    if (kept && kept < n) measureEdges(m, { out, src, alpha, inside, semi, mid, w, h });
    m.flags = RULES.filter(r => r.test(m)).map(r => ({ key: r.key, level: r.level, text: r.text(m) }));
    m.state = STATE[(m.flags.find(f => f.level === 'fail') || m.flags.find(f => f.level === 'check') || {}).level] || 'ok';
    return m;
  }
  function measureEdges(m, p) {
    const { src, alpha, inside, w, h } = p,
      edge = rim(inside, w, h) || 1,
      { thin, toOut } = strands(inside, w, h),
      bg = ground(src, alpha),
      gaps = holes(inside, w, h),
      parts = TIDY.pieces(alpha, w, h);
    m.unsure = p.mid / edge;
    m.gaps = gaps.length;
    m.pieces = parts.list.length;
    m.dust = parts.dust;
    m.flat = bg.flat;
    m.marks.push(...top(tiles(p.semi, w, h, 'blur', TILE * TILE * 0.3)), ...top(tiles(thin, w, h, 'strand', 40)), ...top(gaps));
    m.marks.push(...top(parts.list.map(b => padded(b, 'piece', w, h, 6))));
    if (!bg.flat) return;
    const seen = againstSource(src, alpha, inside, toOut, bg.color, w, h);
    m.cutMax = seen.cutMax;
    m.stayMax = seen.stayMax;
    m.halo = seen.haloN / edge;
    m.marks.push(...top(tiles(seen.cut, w, h, 'cut', 12)), ...top(tiles(seen.stay, w, h, 'stay', 12)), ...top(tiles(seen.halo, w, h, 'halo', 10)));
  }

  /* 원본 경로들 → 결과 경로(같은 폴더 · 같은 이름 · 확장자만 png). 한 폴더에 이름이 같고 확장자만 다른 그림이 있으면
     png 원본이 제 이름을 갖고, 나머지에는 확장자를 붙인다(angry.png · angry.jpg → angry.png · angry_jpg.png) */
  function plan(rels) {
    const used = new Set(),
      map = new Map(),
      parts = rels.map(rel => {
        const cut = rel.lastIndexOf('.');
        return { rel, stem: rel.slice(0, cut), ext: rel.slice(cut + 1).toLowerCase() };
      }),
      pngFirst = (a, b) => (b.ext === 'png') - (a.ext === 'png') || a.rel.localeCompare(b.rel, 'ko', { numeric: true });
    for (const { rel, stem, ext } of parts.sort(pngFirst)) {
      let to = stem + '.png';
      for (let n = 1; used.has(to.toLowerCase()); n++) to = `${stem}_${ext}${n > 1 ? n : ''}.png`;
      used.add(to.toLowerCase());
      map.set(rel, to);
    }
    return map;
  }

  // 목록에서 n 개를 고르게 띄워 고른다(시험 실행 — 하위 폴더가 고루 섞이게)
  function spread(list, n) {
    if (list.length <= n) return [...list];
    return Array.from({ length: n }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / n)]);
  }

  /* 결과 폴더 대조. want = [{ rel(결과 경로), w, h }](결과가 있어야 하는 것) · have = Map(경로 → { size, w, h, clear(투명한 칸이 있나), broken })
     → { rows: [{ rel, kind, text }], dirs: { want, have } } */
  const AUDIT = [
    { kind: 'missing', test: (a, b) => !b, text: () => '결과 파일이 없어요' },
    { kind: 'empty', test: (a, b) => !b.size, text: () => '0바이트 파일이에요' },
    { kind: 'broken', test: (a, b) => b.broken, text: () => '그림으로 열리지 않아요' },
    { kind: 'size', test: (a, b) => a.w !== b.w || a.h !== b.h, text: (a, b) => `해상도가 달라요 (원본 ${a.w}×${a.h} · 결과 ${b.w}×${b.h})` },
    { kind: 'alpha', test: (a, b) => !b.clear, text: () => '투명한 곳이 하나도 없어요' }
  ];
  const dirOf = rel => rel.slice(0, Math.max(0, rel.lastIndexOf('/')));
  function audit(want, have) {
    const rows = [],
      wanted = new Set(want.map(a => a.rel));
    for (const a of want) {
      const b = have.get(a.rel),
        bad = AUDIT.find(r => r.test(a, b));
      if (bad) rows.push({ rel: a.rel, kind: bad.kind, text: bad.text(a, b) });
    }
    for (const rel of have.keys()) if (!wanted.has(rel)) rows.push({ rel, kind: 'extra', text: '원본에 짝이 없는 파일이에요' });
    const wantDirs = new Set(want.map(a => dirOf(a.rel))),
      haveDirs = new Set([...have.keys()].filter(rel => wanted.has(rel)).map(dirOf));
    return { rows, dirs: { want: wantDirs.size, have: haveDirs.size } };
  }

  // 엑셀이 한글을 바로 읽게 BOM 을 붙인 csv
  const cell = v => (/[",\n]/.test((v = String(v ?? ''))) ? '"' + v.replace(/"/g, '""') + '"' : v);
  const csv = rows => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';

  return { inspect, plan, spread, audit, csv, KINDS };
})();
