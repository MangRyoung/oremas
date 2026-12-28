/* 포트레이트 따기의 그림 계산 한 벌 — 떨어진 조각 찾기 · 흰 외곽선 · 또렷하게 줄이기. 화면은 js/cut_core.js 에.
   12-28 망령 「업로더에 이 도구 기능들을 적절히 추가해서 UI / 조작 / 편의성 모두 다 개선」: 망령의 「에셋 정리 도구.html」 계산을 옮긴 것.
   외곽선은 기존 에셋(outline5.py)과 같은 결과여야 하니 숫자를 바꾸지 않는다.
   OM_TIDY.pieces(alpha, w, h) · line(ImageData, 두께, [r,g,b]) · lined(ImageData) · shrink(ImageData, W, H) · unmix(RGBA, W, H)
   distance(on, w, h) · label(on, w, h) 는 지운 결과의 가장자리 검사(js/cut_check.js)도 쓴다 */
'use strict';
window.OM_TIDY = (() => {
  const BIG = 0.008; // 그림 넓이의 0.8% 보다 크면 떨어진 무기일 수 있다(기존 에셋의 이펙트는 0.6% 이하)
  const DUST = 30; // 이보다 작은 점은 조각으로 세지 않고 조각을 지울 때 같이 지운다
  const FAR = 1e20;

  /* 각 칸에서 가장 가까운 on 칸까지의 거리. 세로로 한 번, 가로로 포물선 겹치기 한 번 */
  function distance(on, w, h) {
    const n = Math.max(w, h),
      out = new Float32Array(w * h),
      f = new Float64Array(n),
      v = new Int32Array(n),
      z = new Float64Array(n + 1),
      down = columnGaps(on, w, h);
    for (let y = 0; y < h; y++) {
      const r = y * w;
      let k = -1;
      for (let q = 0; q < w; q++) {
        const g = down[r + q];
        if (g >= FAR) continue;
        f[q] = g * g;
        let s = -FAR;
        while (k >= 0) {
          s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
          if (s > z[k]) break;
          k--;
        }
        if (k < 0) s = -FAR;
        k++;
        v[k] = q;
        z[k] = s;
        z[k + 1] = FAR;
      }
      if (k < 0) {
        out.fill(1e9, r, r + w);
        continue;
      }
      for (let q = 0, j = 0; q < w; q++) {
        while (z[j + 1] < q) j++;
        const d = q - v[j];
        out[r + q] = Math.sqrt(d * d + f[v[j]]);
      }
    }
    return out;
  }
  function columnGaps(on, w, h) {
    const gap = new Float64Array(w * h);
    for (let x = 0; x < w; x++) {
      let d = FAR;
      for (let y = 0, i = x; y < h; y++, i += w) {
        d = on[i] ? 0 : d + 1;
        gap[i] = d;
      }
      d = FAR;
      for (let y = h - 1, i = x + (h - 1) * w; y >= 0; y--, i -= w) {
        d = on[i] ? 0 : d + 1;
        if (d < gap[i]) gap[i] = d;
      }
    }
    return gap;
  }

  /* 이어진 덩어리마다 번호를 붙인다(대각선 포함). size[번호] = 칸 수 */
  function label(on, w, h) {
    const lab = new Int32Array(w * h),
      stack = new Int32Array(w * h),
      size = [0];
    let n = 0;
    for (let s = 0; s < on.length; s++) {
      if (!on[s] || lab[s]) continue;
      let top = 0,
        c = 0;
      n++;
      stack[top++] = s;
      lab[s] = n;
      while (top) {
        const i = stack[--top],
          x = i % w,
          y = (i - x) / w,
          x1 = Math.min(w - 1, x + 1),
          y1 = Math.min(h - 1, y + 1);
        c++;
        for (let yy = Math.max(0, y - 1); yy <= y1; yy++)
          for (let xx = Math.max(0, x - 1); xx <= x1; xx++) {
            const j = yy * w + xx;
            if (on[j] && !lab[j]) {
              lab[j] = n;
              stack[top++] = j;
            }
          }
      }
      size.push(c);
    }
    return { lab, size, n };
  }

  /* 몸이 가로 · 세로로 어디까지 뻗는지 — 조각이 몸 안쪽(머리카락 사이 · 목 옆)에 있는지 볼 때 쓴다 */
  function spans(body, w, h) {
    const left = new Int32Array(h).fill(w),
      right = new Int32Array(h).fill(-1),
      top = new Int32Array(w).fill(h),
      bottom = new Int32Array(w).fill(-1);
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        if (!body[i]) continue;
        if (x < left[y]) left[y] = x;
        right[y] = x;
        if (y < top[x]) top[x] = y;
        bottom[x] = y;
      }
    return { left, right, top, bottom };
  }
  /* 네 쪽 가운데 세 쪽에 몸이 있으면 안쪽 조각. 12-26 나나시코 표정에서 떨어진 조각이 모두 귀걸이였던 것 — 묻지 않고 지우면 안 된다 */
  function isInner(p, s) {
    const x = (p.x0 + p.x1) >> 1,
      y = (p.y0 + p.y1) >> 1;
    return (s.left[y] < p.x0) + (s.right[y] > p.x1) + (s.top[x] < p.y0) + (s.bottom[x] > p.y1) >= 3;
  }

  /* 가장 큰 덩어리(몸)에서 떨어진 조각 찾기. 느낌표의 막대와 점처럼 가까운 것은 하나로 묶는다.
     map = 칸마다 조각 번호(0 = 몸이나 빈 곳, -1 = 먼지) · list = [{ g, n, x0, y0, x1, y1, big, inner }] · dust = 먼지 칸 수 */
  function pieces(alpha, w, h) {
    const map = new Int32Array(w * h),
      none = { map, list: [], dust: 0 },
      parts = label(
        alpha.map(v => (v > 25 ? 1 : 0)),
        w,
        h
      );
    if (!parts.n) return none;
    let main = 1;
    for (let i = 2; i <= parts.n; i++) if (parts.size[i] > parts.size[main]) main = i;
    const body = parts.lab.map(v => (v === main ? 1 : 0)),
      toBody = distance(body, w, h),
      rest = new Uint8Array(w * h);
    let any = false;
    for (let i = 0; i < rest.length; i++)
      if (alpha[i] && toBody[i] > 3) {
        rest[i] = 1;
        any = true;
      }
    if (!any) return none;
    const near = distance(rest, w, h),
      groups = label(
        Uint8Array.from(near, v => (v <= 9 ? 1 : 0)),
        w,
        h
      ),
      boxes = [];
    for (let i = 0; i < rest.length; i++) {
      if (!rest[i]) continue;
      const g = groups.lab[i],
        x = i % w,
        y = (i - x) / w,
        b = boxes[g] || (boxes[g] = { g, n: 0, x0: x, y0: y, x1: x, y1: y });
      b.n++;
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      b.y1 = y;
      map[i] = g;
    }
    return sortOut(map, boxes.filter(Boolean), spans(body, w, h), w * h);
  }
  function sortOut(map, boxes, span, area) {
    const list = boxes.filter(b => b.n >= DUST),
      specks = new Set(boxes.filter(b => b.n < DUST).map(b => b.g));
    let dust = 0;
    if (specks.size)
      for (let i = 0; i < map.length; i++)
        if (specks.has(map[i])) {
          map[i] = -1;
          dust++;
        }
    list.forEach(p => {
      p.big = p.n > area * BIG;
      p.inner = isInner(p, span);
    });
    return { map, list, dust };
  }

  /* 둘레에 외곽선. 기존 에셋을 만든 outline5.py 와 같은 계산(조금 메운 뒤 거리로) */
  function line(img, R, color) {
    const LOW = 40,
      p = R + 3,
      iw = img.width,
      ih = img.height,
      w = iw + p * 2,
      h = ih + p * 2,
      s = img.data,
      on = new Uint8Array(w * h);
    for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) if (s[(y * iw + x) * 4 + 3] >= LOW) on[(y + p) * w + x + p] = 1;
    const d = distance(closed(on, w, h), w, h),
      out = new ImageData(iw, ih),
      o = out.data;
    for (let y = 0; y < ih; y++)
      for (let x = 0; x < iw; x++) {
        const i = (y * iw + x) * 4,
          a = s[i + 3] / 255,
          ring = Math.min(1, Math.max(0, R + 0.5 - d[(y + p) * w + x + p])),
          l = Math.round(Math.max(ring, a) * 255) / 255,
          t = a + l * (1 - a);
        if (!t) continue;
        for (let k = 0; k < 3; k++) o[i + k] = (s[i + k] * a + color[k] * l * (1 - a)) / t;
        o[i + 3] = t * 255;
      }
    return out;
  }
  // 한 칸 부풀렸다가 한 칸 깎아 실금을 메운다
  function closed(on, w, h) {
    const grown = new Uint8Array(w * h),
      out = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        grown[i] = on[i] | on[i - 1] | on[i + 1] | on[i - w] | on[i + w];
      }
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        out[i] = grown[i] & grown[i - 1] & grown[i + 1] & grown[i - w] & grown[i + w];
      }
    return out;
  }
  /* 이미 흰 외곽선이 있는 그림인가: 가장자리 안쪽 2~4칸이 거의 다 흰색 */
  function lined(img) {
    const w = img.width,
      h = img.height,
      s = img.data,
      empty = new Uint8Array(w * h);
    for (let i = 0; i < empty.length; i++) empty[i] = s[i * 4 + 3] < 40 ? 1 : 0;
    const d = distance(empty, w, h);
    let all = 0,
      white = 0;
    for (let i = 0; i < d.length; i++) {
      if (d[i] < 2 || d[i] > 4) continue;
      all++;
      if (Math.min(s[i * 4], s[i * 4 + 1], s[i * 4 + 2]) >= 235) white++;
    }
    return all > 0 && white / all > 0.8;
  }

  /* 또렷하게 줄이기(Lanczos). 투명한 부분의 색이 가장자리에 번지지 않게 투명도를 곱해서 계산한다 */
  function shrink(img, W, H) {
    const w = img.width,
      h = img.height,
      s = img.data,
      mid = new Float32Array(W * h * 4),
      across = weights(w, W),
      down = weights(h, H),
      out = new ImageData(W, H),
      o = out.data;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < W; x++) {
        const [lo, ws] = across[x],
          k = (y * W + x) * 4;
        for (let j = 0; j < ws.length; j++) {
          const i = (y * w + lo + j) * 4,
            q = (s[i + 3] / 255) * ws[j];
          mid[k] += s[i] * q;
          mid[k + 1] += s[i + 1] * q;
          mid[k + 2] += s[i + 2] * q;
          mid[k + 3] += q;
        }
      }
    for (let y = 0; y < H; y++) {
      const [lo, ws] = down[y];
      for (let x = 0; x < W; x++) {
        const k = (y * W + x) * 4;
        let r = 0,
          g = 0,
          b = 0,
          t = 0;
        for (let j = 0; j < ws.length; j++) {
          const i = ((lo + j) * W + x) * 4;
          r += mid[i] * ws[j];
          g += mid[i + 1] * ws[j];
          b += mid[i + 2] * ws[j];
          t += mid[i + 3] * ws[j];
        }
        if (t <= 0) continue;
        o[k] = r / t;
        o[k + 1] = g / t;
        o[k + 2] = b / t;
        o[k + 3] = t * 255;
      }
    }
    return out;
  }
  // 새 칸마다 [읽기 시작할 칸, 몫들]
  function weights(from, to) {
    const ratio = from / to,
      f = Math.max(1, ratio),
      reach = 3 * f,
      list = [];
    for (let i = 0; i < to; i++) {
      const c = (i + 0.5) * ratio,
        lo = Math.max(0, Math.floor(c - reach + 0.5)),
        hi = Math.min(from, Math.floor(c + reach + 0.5)),
        ws = [];
      let sum = 0;
      for (let j = lo; j < hi; j++) {
        const v = lanczos((j + 0.5 - c) / f);
        ws.push(v);
        sum += v;
      }
      list.push([lo, ws.map(v => v / sum)]);
    }
    return list;
  }
  function lanczos(x) {
    if (x === 0) return 1;
    if (Math.abs(x) >= 3) return 0;
    const q = Math.PI * x;
    return (3 * Math.sin(q) * Math.sin(q / 3)) / (q * q);
  }

  /* 칸마다 인물 빛깔(F)과 바탕 빛깔(B)을 나란히 어림한다: 작은 그림에서 시작해 두 배씩 키우며, 원래 빛깔 = αF + (1-α)B 이면서
     이웃과 비슷하도록 맞춘다(Germer 외 2020 「Fast Multi-Level Foreground Estimation」) */
  function solveLevel(img, al, F, B, w, h, rounds) {
    const GLUE = 1e-5; // 이웃과 비슷해야 한다는 힘의 바닥값
    const fit = v => (v < 0 ? 0 : v > 255 ? 255 : v);
    for (let r = 0; r < rounds; r++)
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x,
            a = al[i],
            l = x ? i - 1 : i,
            t = y ? i - w : i,
            e = x < w - 1 ? i + 1 : i,
            u = y < h - 1 ? i + w : i;
          // 둘레까지 다 인물이거나 다 바탕인 칸은 풀 것이 없다 — 가장자리만 풀어서 빨라진다
          if ((a === 0 || a === 1) && al[l] === a && al[e] === a && al[t] === a && al[u] === a) {
            const to = a ? F : B;
            for (let c = 0; c < 3; c++) to[i * 3 + c] = img[i * 3 + c];
            continue;
          }
          const pl = GLUE + Math.abs(a - al[l]),
            pe = GLUE + Math.abs(a - al[e]),
            pt = GLUE + Math.abs(a - al[t]),
            pu = GLUE + Math.abs(a - al[u]),
            pull = pl + pe + pt + pu,
            ff = a * a + pull,
            bb = (1 - a) * (1 - a) + pull,
            fb = a * (1 - a),
            det = 1 / (ff * bb - fb * fb);
          for (let c = 0; c < 3; c++) {
            const v = img[i * 3 + c],
              fs = a * v + pl * F[l * 3 + c] + pe * F[e * 3 + c] + pt * F[t * 3 + c] + pu * F[u * 3 + c],
              bs = (1 - a) * v + pl * B[l * 3 + c] + pe * B[e * 3 + c] + pt * B[t * 3 + c] + pu * B[u * 3 + c];
            F[i * 3 + c] = fit(det * (bb * fs - fb * bs));
            B[i * 3 + c] = fit(det * (ff * bs - fb * fs));
          }
        }
  }
  // 가장 가까운 칸을 뽑아 크기를 바꾼다(n = 칸마다 숫자 몇 개)
  function pickResize(src, w, h, W, H, n) {
    const out = new Float32Array(W * H * n);
    for (let y = 0; y < H; y++) {
      const sy = Math.min(h - 1, Math.floor(((y + 0.5) * h) / H));
      for (let x = 0; x < W; x++) {
        const s = (sy * w + Math.min(w - 1, Math.floor(((x + 0.5) * w) / W))) * n,
          d = (y * W + x) * n;
        for (let c = 0; c < n; c++) out[d + c] = src[s + c];
      }
    }
    return out;
  }
  /* 12-28 망령 「누끼 따는 성능이 원 포토룸에 비해 좀 아쉽긴 하던데」: 반쯤 비치는 가장자리에 섞인 바탕 빛깔을 뺀다.
     d 는 원본 그림에 알파만 입힌 RGBA. 다 보이는 칸과 다 지워진 칸은 건드리지 않는다 */
  function unmix(d, W, H) {
    const n = W * H,
      img = new Float32Array(n * 3),
      al = new Float32Array(n);
    let edge = 0;
    for (let i = 0; i < n; i++) {
      img[i * 3] = d[i * 4];
      img[i * 3 + 1] = d[i * 4 + 1];
      img[i * 3 + 2] = d[i * 4 + 2];
      al[i] = d[i * 4 + 3] / 255;
      if (al[i] > 0 && al[i] < 1) edge++;
    }
    if (!edge) return;
    const steps = Math.ceil(Math.log2(Math.max(W, H)));
    let w = 1,
      h = 1,
      F = new Float32Array(3).fill(128),
      B = new Float32Array(3).fill(128);
    for (let s = 1; s <= steps; s++) {
      const nw = Math.max(1, Math.round(W ** (s / steps))),
        nh = Math.max(1, Math.round(H ** (s / steps))),
        last = s === steps;
      F = pickResize(F, w, h, nw, nh, 3);
      B = pickResize(B, w, h, nw, nh, 3);
      w = nw;
      h = nh;
      solveLevel(last ? img : pickResize(img, W, H, w, h, 3), last ? al : pickResize(al, W, H, w, h, 1), F, B, w, h, Math.max(w, h) <= 32 ? 10 : 2);
    }
    for (let i = 0; i < n; i++) if (al[i] > 0 && al[i] < 1) for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round(F[i * 3 + c]);
  }

  return { pieces, line, lined, shrink, unmix, distance, label };
})();
