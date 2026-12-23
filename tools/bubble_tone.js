/* 말풍선 모양(외침 · 속삭임 · 생각) 그림을 만든다: node tools/bubble_tone.js → img/bubble/<모양>_<꼬리>.svg
   꼬리 l = 왼쪽 화자(오른쪽 화자는 뒤집어 쓴다) · m = 가운데 화자. 글 칸 자리는 css/app.css 의 .dlg.skin.sl · .sm 과 짝이다.
   12-23 망령(일행 의견) 「강조하거나 소리지르면 삐죽빼죽한 형태로」 · 「뾰족 말풍선은 더 뾰족하고 말꼬리 살려서」 */
'use strict';
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'img', 'bubble');
const FRAMES = 4;

/* 글 칸을 감싸는 몸통: 가운데(cx, cy) · 반지름(a, b) · 기울기 · 말꼬리 끝 · 말꼬리 밑동 너비(양옆 칸 수) · 말꼬리 휨 */
const BODY = {
  l: { cx: 540, cy: 196, a: 284, b: 104, tilt: -3, tail: [22, 350], tailBase: [5, 5], tailBend: [14, 10], tailRim: 20 },
  m: { cx: 452, cy: 178, a: 368, b: 110, tilt: -2.4, tail: [404, 396], tailBase: [3, 5], tailBend: [14, -4], tailRim: 11 }
};
const round1 = n => Math.round(n * 10) / 10;

/* 네모에 가까운 타원 위의 점 (power 가 클수록 네모지다) */
function onBody(body, angle, grow, power) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const r = Math.pow(Math.pow(Math.abs(c), power) + Math.pow(Math.abs(s), power), -1 / power);
  const x = c * r * (body.a + grow);
  const y = s * r * (body.b + grow);
  const t = (body.tilt * Math.PI) / 180;
  return [body.cx + x * Math.cos(t) - y * Math.sin(t), body.cy + x * Math.sin(t) + y * Math.cos(t)];
}
/* 몸통 둘레를 길이로 고르게 나눈 각도들 */
function evenAngles(body, count, power) {
  const steps = 1440;
  const cum = [0];
  let prev = onBody(body, 0, 0, power);
  for (let i = 1; i <= steps; i++) {
    const p = onBody(body, (i / steps) * Math.PI * 2, 0, power);
    cum.push(cum[i - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1]));
    prev = p;
  }
  const angles = [];
  let i = 0;
  for (let k = 0; k < count; k++) {
    while (cum[i] < (cum[steps] * k) / count) i++;
    angles.push((i / steps) * Math.PI * 2);
  }
  return angles;
}
function nearestTo(body, angles, target, power) {
  const far = a => {
    const p = onBody(body, a, 0, power);
    return Math.hypot(p[0] - target[0], p[1] - target[1]);
  };
  return angles.reduce((best, a, i) => (i % 2 && far(a) < far(angles[best]) ? i : best), 1);
}

/* 외침: 성게처럼 가늘고 긴 가시가 빽빽하게 뻗는다. 말하는 사람 쪽 가시들을 하나로 합쳐 굵은 말꼬리를 뽑는다.
   12-23 망령(일행 의견) 「후자케루나는 좀 더 성게같은 feel」. 테를 선으로 그으면 가시 끝이 뭉툭해져서 흰 판(rim 만큼 큰 것) 위에 검은 판을 겹친다 */
const SPIKES = 58;
const POWER = 4.4;
const LONG = [62, 34, 74, 44, 56, 28, 80, 40, 66, 48];
const LONG_SCALE = { l: 0.94, m: 0.74 };
/* 몸통 위 한 점에서 바깥으로 length 만큼 나간 자리 — 곧은 방향과 가운데에서 퍼지는 방향의 중간 */
function outward(body, angle, length) {
  const p = onBody(body, angle, 0, POWER);
  const before = onBody(body, angle - 0.01, 0, POWER);
  const after = onBody(body, angle + 0.01, 0, POWER);
  const straight = [after[1] - before[1], before[0] - after[0]];
  const spread = [p[0] - body.cx, p[1] - body.cy];
  const unit = v => v.map(x => x / Math.hypot(...v));
  const [s, r] = [unit(straight), unit(spread)];
  const dir = unit([s[0] * 0.6 + r[0] * 0.4, s[1] * 0.6 + r[1] * 0.4]);
  return [p[0] + dir[0] * length, p[1] + dir[1] * length];
}
/* rim = 테 두께: 골짜기는 그만큼, 가시 끝은 그 세 배쯤 더 나간다 */
function shoutPath(kind, frame, rim) {
  const body = BODY[kind];
  const angles = evenAngles(body, SPIKES * 2, POWER);
  const n = angles.length;
  const tailAt = nearestTo(body, angles, body.tail, POWER);
  const valley = i => outward(body, angles[(i + n) % n], rim);
  const away = [body.tail[0] - body.cx, body.tail[1] - body.cy].map(x => x / Math.hypot(body.tail[0] - body.cx, body.tail[1] - body.cy));
  const back = rim ? 0 : body.tailRim;
  const tail = [body.tail[0] + (frame % 2) * 5 - away[0] * back, body.tail[1] - (frame % 3) * 4 - away[1] * back];
  const [from, to] = [tailAt + body.tailBase[1], tailAt - body.tailBase[0] + n];
  let d = `M${valley(from).map(round1)}`;
  for (let i = from + 1; i < to; i += 2) {
    const long = LONG[((i - 1) / 2) % LONG.length] * LONG_SCALE[kind] + ((i * 5 + frame * 7) % 13) - 6;
    d += `L${outward(body, angles[i % n], long + rim * 3).map(round1)}L${valley(i + 1).map(round1)}`;
  }
  const [start, end] = [valley(to), valley(from)];
  const lean = p => [p[0] * 0.5 + tail[0] * 0.5 + body.tailBend[0], p[1] * 0.5 + tail[1] * 0.5 + body.tailBend[1]].map(round1);
  return `${d}Q${lean(start)} ${tail.map(round1)}Q${lean(end)} ${end.map(round1)}Z`;
}
function animated(attrs, frames) {
  return `<path ${attrs} d="${frames[0]}"><animate attributeName="d" dur="0.5s" repeatCount="indefinite" calcMode="discrete" values="${frames.join(';')}"/></path>`;
}
function shout(kind) {
  const frames = rim => Array.from({ length: FRAMES }, (_, f) => shoutPath(kind, f, rim));
  const outer = frames(5);
  return [animated('fill="#e3101f" transform="translate(8 9)"', outer), animated('fill="#fff"', outer), animated('fill="#000"', frames(0))];
}

/* 속삭임: 기본 말풍선과 같은 윤곽 · 점선 테 · 비치는 판. 12-23 망령 「꼬리 움직임 다른 말풍선도 살려주고」 → 꼬리 점(TAIL_AT 부터)만 꾸물거린다 */
const PLAIN = {
  l: [[248, 112], [876, 92], [818, 296], [292, 310], [214, 344], [142, 310], [96, 330], [30, 304], [102, 302], [147, 271], [231, 286]],
  m: [[61, 98], [862, 53], [811, 294], [99, 327], [419, 313], [410, 343], [436, 340], [452, 386], [505, 352], [477, 350], [531, 306]]
};
const TAIL_AT = { l: [4, 9], m: [5, 9] };
const WIGGLE = [[0, 0], [5, -5], [-4, 5], [3, 4]];
function softPoints(kind, frame) {
  const [from, to] = TAIL_AT[kind];
  const moved = PLAIN[kind].map(([x, y], i) => {
    if (i < from || i > to) return [x, y];
    const [dx, dy] = WIGGLE[(frame + i) % WIGGLE.length];
    return [x + dx, y + dy];
  });
  /* m 은 꼬리가 아랫변 가운데에 있어 차례를 거꾸로 적었다 — 왼쪽 아래 모서리 앞에 끼운다 */
  const order = kind === 'm' ? [...moved.slice(0, 3), ...moved.slice(4).reverse(), moved[3]] : moved;
  return order.join(' ');
}
function soft(kind) {
  const frames = Array.from({ length: FRAMES }, (_, f) => softPoints(kind, f));
  const look = 'fill="#000" fill-opacity=".66" stroke="#fff" stroke-width="4" stroke-dasharray="15 10" stroke-linejoin="round"';
  const move = `<animate attributeName="points" dur="0.8s" repeatCount="indefinite" calcMode="discrete" values="${frames.join(';')}"/>`;
  return [`<polygon points="${frames[0]}" ${look}>${move}</polygon>`];
}

/* 생각: 둥근 판 + 화자 쪽으로 작아지는 원 셋(큰 것부터). 12-23 망령 「생각 말풍선도 화자로 이어지는 원이 있어야」 · 「생각쪽도 애니메이션」
   → 원은 화자 쪽 작은 것부터 차례로 부풀며 떠오르고, 판은 천천히 숨 쉰다 */
const DROPS = {
  l: [[204, 304, 27], [130, 334, 19], [70, 354, 12]],
  m: [[470, 320, 25], [436, 358, 17], [412, 384, 10]]
};
const THINK_SEC = 2.4;
function eased(attr, values, shift) {
  const spline = Array(values.length - 1).fill('.45 0 .55 1').join(';');
  const keys = values.map((_, i) => round1((i / (values.length - 1)) * 100) / 100).join(';');
  const timing = `dur="${THINK_SEC}s" begin="${round1(shift)}s" repeatCount="indefinite" calcMode="spline" keyTimes="${keys}" keySplines="${spline}"`;
  return `<animate attributeName="${attr}" ${timing} values="${values.map(round1).join(';')}"/>`;
}
function drop([x, y, r], i, look) {
  const shift = -THINK_SEC + (2 - i) * 0.35;
  const swell = k => [r * k, r * 1.22 * k, r * k];
  const moves = eased('cy', [y + 3, y - 6, y + 3], shift) + eased('rx', swell(1), shift) + eased('ry', swell(0.9), shift);
  return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${round1(r * 0.9)}" ${look}>${moves}</ellipse>`;
}
function thinkPoints(body, grow) {
  return Array.from({ length: 72 }, (_, i) => onBody(body, (i / 72) * Math.PI * 2, grow, 3.4).map(round1)).join(' ');
}
function think(kind) {
  const plates = [24, 29, 24].map(grow => thinkPoints(BODY[kind], grow));
  const look = 'fill="#10121f" stroke="#fff" stroke-width="6"';
  const ease = 'calcMode="spline" keyTimes="0;.5;1" keySplines=".45 0 .55 1;.45 0 .55 1"';
  const breathe = `<animate attributeName="points" dur="${THINK_SEC * 1.5}s" repeatCount="indefinite" ${ease} values="${plates.join(';')}"/>`;
  const plate = `<polygon points="${plates[0]}" ${look} stroke-linejoin="round">${breathe}</polygon>`;
  return [plate, ...DROPS[kind].map((d, i) => drop(d, i, look))];
}

const TONES = { shout, soft, think };
for (const [name, draw] of Object.entries(TONES)) {
  for (const kind of ['l', 'm']) {
    const note = '<!-- 만들어지는 파일: tools/bubble_tone.js -->';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 400" preserveAspectRatio="none">\n${note}\n${draw(kind).join('\n')}\n</svg>\n`;
    fs.writeFileSync(path.join(OUT, `${name}_${kind}.svg`), svg);
  }
}
