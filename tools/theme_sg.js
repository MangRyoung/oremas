/* 12-01 망령 「시노비 테마도 제작해 보고」: 시노비(sg) 테마 = 칼데아(cd) 테마의 모양을 그대로 두고 색 · 글꼴만 바꾼 것 (먹 · 주홍 · 한지).
   css/chaldea.css → css/shinobi.css 를 만든다. 칼데아 테마를 고치면 다시 돌린다:  node tools/theme_sg.js [저장소 폴더 …]
   세션 노트도 같은 방식이라 이 파일 하나로 둘 다 만든다:  node tools/theme_sg.js . ../mangketmon-notes
   만들어진 shinobi.css 는 직접 고치지 않는다. */
'use strict';
const fs = require('fs');
const path = require('path');
/* 칼데아 색 → 시노비 색 (시안 → 주홍 · 남흑 → 먹 · 푸른 흰 글 → 한지) */
const HEX = {
  '5fd2ff': 'd8343f',
  '7fe0ff': 'ef5a62',
  '9be7ff': 'f58a8f',
  e9fbff: 'fff1ea',
  '050b16': '0b0a0b',
  '040915': '080708',
  '030812': '060506',
  '06121f': '160b0c',
  '08111f': '121011',
  '0a1a31': '1a1416',
  '0c1a2e': '1b1517',
  '0c2340': '2a1418',
  '0a1d47': '2b1016',
  '061634': '1e0d11',
  '12305a': '3a1a20',
  '0d2f52': '35181e',
  '0b3a66': '4a1c24',
  '0a1f4a': '2c1117',
  '081a33': '1c1013',
  '071434': '1a0c10',
  '06306b': '52161f',
  e4efff: 'f1e9dc',
  f2f8ff: 'faf4e8',
  a9c4dc: 'c9bba6',
  '8aa3bf': 'a39683',
  bcd0e6: 'd6c9b4',
  c7dcf5: 'e0d4bf'
};
const RGB = {
  '95,210,255': '216,52,63',
  '127,224,255': '239,90,98',
  '110,190,255': '200,70,70',
  '60,170,255': '190,40,50',
  '235,244,255': '240,230,210',
  '4,10,22': '10,8,9',
  '9,19,36': '20,15,16',
  '6,14,28': '14,10,11',
  '9,28,72': '44,14,20',
  '14,36,66': '52,20,26'
};
const FONT_IMPORT =
  "@import url('https://fonts.googleapis.com/css2?family=Song+Myung&family=Nanum+Brush+Script&family=IBM+Plex+Mono:wght@400;500&display=swap');";
/* 12-01 망령 「시노비 테마는 시노비 맞아? 동양풍 닌자다운 감성이 없는데」 → 「배경도 이렇게 어두운 것 보단 좀 도화지랑 묵화 느낌」 「세로쓰기 두루마리 탭 · 먹 튀김 · 수리검 다 해보자」
   시노비 테마는 화이트 테마처럼 html[data-lt](화면 밝기 뒤집기)를 같이 켠다 — 그래서 여기 색은 전부 「뒤집히기 전」 값이다.
   P(색상, 채도, 밝기, 투명도) 에는 화면에 보일(뒤집힌 뒤) 밝기를 적으면 뒤집히기 전 값으로 바꿔 준다.
   꾸밈: 한지 바탕 · 먹으로 번진 산 · 붉은 해 · 「忍」 인장 · 붓글씨 제목 · 족자 모양 세로 탭 · 먹 튀긴 판정 띠. 그림 파일 없이 CSS 로만 */
/* 화면 = hue-rotate(180deg)(invert(색)) — 채도가 높은 색은 밝기가 그대로 뒤집히지 않는다(주홍이 분홍이 됐다).
   그래서 보일 색에서 거꾸로 셈한다: 뒤집히기 전 = 1 − M·보일 색 (M = hue-rotate 180° 행렬, 두 번 하면 제자리) */
const HUE180 = [
  [-0.574, 1.43, 0.144],
  [0.426, 0.43, 0.144],
  [0.426, 1.43, -0.856]
];
const before = rgb => HUE180.map(row => Math.round(Math.min(1, Math.max(0, 1 - row.reduce((sum, k, i) => sum + (k * rgb[i]) / 255, 0))) * 255));
function hslRgb(hue, sat, light) {
  const s = sat / 100;
  const l = light / 100;
  const k = n => (n + hue / 30) % 12;
  const f = n => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map(v => Math.round(v * 255));
}
const P = (hue, sat, light, alpha) => `rgba(${before(hslRgb(hue, sat, light)).join(',')},${alpha == null ? 1 : alpha})`;
const PAPER = P(42, 48, 90);
const INK = P(25, 25, 11);
const SEAL = P(355, 70, 43);
const WAVE_LINE = P(215, 10, 25, 0.1);
const WAVE = `radial-gradient(circle at 50% 100%,transparent 11px,${WAVE_LINE} 11px 12px,transparent 12px 15px,${WAVE_LINE} 15px 16px,transparent 16px 19px,${WAVE_LINE} 19px 20px,transparent 20px)`;
const BLOT = `radial-gradient(ellipse 46% 60% at 50% 50%,${P(25, 20, 8, 0.92)} 0 60%,transparent 62%),radial-gradient(circle at 12% 30%,${P(25, 20, 8, 0.85)} 0 9px,transparent 10px),radial-gradient(circle at 90% 68%,${P(25, 20, 8, 0.85)} 0 12px,transparent 13px),radial-gradient(circle at 80% 14%,${P(25, 20, 8, 0.8)} 0 5px,transparent 6px),radial-gradient(circle at 20% 84%,${P(25, 20, 8, 0.8)} 0 6px,transparent 7px),radial-gradient(circle at 4% 60%,${P(25, 20, 8, 0.7)} 0 3px,transparent 4px),radial-gradient(circle at 97% 36%,${P(25, 20, 8, 0.7)} 0 4px,transparent 5px)`;
const MOUNTAIN = (width, height, at, light, alpha) => `radial-gradient(ellipse ${width}% ${height}% at ${at}% 100%,${P(215, 12, light, alpha)} 0 55%,transparent 100%)`;
const SG = 'html[data-vt="sg"]';
const TAB = `${SG} #sceneTabs button[data-s],${SG} .tabs button[data-tab]`;
const BRUSH = "'Nanum Brush Script','Song Myung',serif";
const EXTRA = [
  `${SG}[data-lt]{background:${P(42, 48, 90)}}`,
  `${SG} body{background:radial-gradient(circle at 84% 130px,${SEAL} 0 66px,transparent 67px),radial-gradient(circle at 84% 130px,${P(355, 70, 50, 0.16)} 0 150px,transparent 151px),${MOUNTAIN(46, 34, 16, 22, 0.42)},${MOUNTAIN(36, 48, 40, 26, 0.28)},${MOUNTAIN(52, 30, 76, 20, 0.36)},${MOUNTAIN(28, 22, 97, 18, 0.4)},repeating-linear-gradient(92deg,${P(35, 30, 55, 0.04)} 0 1px,transparent 1px 7px),repeating-linear-gradient(3deg,${P(35, 30, 55, 0.035)} 0 1px,transparent 1px 11px),linear-gradient(${PAPER},${P(38, 42, 84)})!important;background-attachment:fixed!important;color:${INK}!important}`,
  `${SG} body::before{content:'忍';position:fixed;right:26px;bottom:22px;z-index:0;width:84px;height:84px;display:grid;place-items:center;background:${SEAL};color:${P(42, 48, 93)};font:400 66px/1 ${BRUSH};border-radius:7px;box-shadow:inset 0 0 0 3px ${P(42, 48, 93, 0.45)};opacity:.82;pointer-events:none}`,
  `${SG} .top{background:linear-gradient(${P(40, 42, 87)},${P(38, 40, 80)})!important;border-bottom:3px double ${SEAL}!important;box-shadow:0 4px 12px ${P(25, 20, 12, 0.22)}!important}`,
  `${SG} .top .name,${SG} .top h1,${SG} h2{font-family:${BRUSH}!important;font-weight:400!important;letter-spacing:.04em!important;color:${INK}!important;text-shadow:2px 2px 0 ${P(355, 70, 45, 0.3)}}`,
  `${SG} .top .name,${SG} .top h1{font-size:30px!important}`,
  `${SG} .btn{clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px);border-radius:0!important;background:${P(42, 50, 93)}!important;color:${INK}!important;border:1px solid ${P(25, 20, 20, 0.55)}!important;border-left:3px solid ${SEAL}!important;box-shadow:none!important;transform:none!important}`,
  `${SG} .btn>*{transform:none!important}`,
  `${SG} .btn:hover,${SG} .btn.pri{background:${P(355, 68, 44)}!important;color:${P(42, 50, 95)}!important}`,
  `${SG} .modal,${SG} .card{border-radius:0!important;border:1px solid ${P(25, 20, 20, 0.45)}!important;border-top:3px solid ${SEAL}!important;background:linear-gradient(${P(42, 50, 94)},${P(40, 45, 89)})!important;color:${INK}!important;box-shadow:6px 6px 0 ${P(25, 20, 15, 0.18)}!important}`,
  `${SG} ::selection{background:${SEAL};color:${P(42, 50, 95)}}`,
  `${SG} ::-webkit-scrollbar{width:10px;height:10px}`,
  `${SG} ::-webkit-scrollbar-thumb{background:${P(25, 20, 38)};border:2px solid ${P(40, 40, 86)}}`,
  `${SG} ::-webkit-scrollbar-track{background:${P(40, 40, 86)}}`,
  `@media (min-width:720px){${TAB}{writing-mode:vertical-rl;text-orientation:upright;letter-spacing:.12em;padding:10px 5px!important;min-height:76px;height:auto!important;background:${P(42, 50, 94)}!important;color:${INK}!important;border:1px solid ${P(25, 20, 20, 0.5)}!important;border-top:6px solid ${P(25, 20, 16)}!important;border-bottom:6px solid ${P(25, 20, 16)}!important;border-radius:0!important;transform:none!important;font-family:'Song Myung',serif!important;font-size:15px!important;box-shadow:2px 3px 0 ${P(25, 20, 15, 0.2)}!important}${SG} #sceneTabs button[data-s].on,${SG} .tabs button[data-tab].on{background:${P(355, 68, 44)}!important;color:${P(42, 50, 95)}!important}${TAB}>*{transform:none!important}}`,
  `${SG} .phov .phin{position:relative;background:none!important;border:0!important;box-shadow:none!important;transform:rotate(-4deg)!important;padding:26px 70px!important;color:${P(42, 50, 95)}!important}`,
  `${SG} .phov .phin::before{content:'';position:absolute;inset:-14px -46px;z-index:-1;background:${BLOT}}`,
  `${SG} .phov .pht{font-family:${BRUSH}!important;font-size:54px!important;letter-spacing:.06em!important}`,
  `${SG} .phov.sm .pht{font-size:44px!important}`,
  `${SG} .phov .phs{color:${P(42, 50, 88)}!important}`,
  `${SG} .sgb-area,${SG} .sgsheet{background:linear-gradient(${P(42, 50, 93, 0.9)},${P(42, 50, 93, 0.9)}),${WAVE} 0 0/40px 20px,${WAVE} 20px 10px/40px 20px!important;border:1px solid ${P(25, 20, 20, 0.5)}!important}`,
  `${SG} .sgb-col b,${SG} .sgb-round{font-family:${BRUSH};font-size:30px;color:${INK}}`,
  `${SG} .sgb-tk{border-radius:0;clip-path:polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%);border:0}`
];
/* 맨 바깥 규칙 단위로 자른다 (여러 줄에 걸친 규칙 · @keyframes 도 한 덩이) — 줄 단위로 자르면 괄호가 깨진다 */
function blocks(css) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) {
      out.push(css.slice(start, i + 1).trim());
      start = i + 1;
    }
  }
  return out;
}
/* 무채색에 가까운 어두운 색은 누런 기를 준다 — 밝기를 뒤집었을 때 흰 종이가 아니라 한지색이 되게 */
function warm(hex) {
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  const top = Math.max(r, g, b);
  if (top - Math.min(r, g, b) > 40 || top > 110) return hex;
  const light = top / 255;
  return [light * 1.0, light * 0.82, light * 0.52].map(v => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('');
}
/* 칼데아의 시안(강조색) 자리에 넣을 주홍 — 보일 색으로 적고 뒤집히기 전 값으로 바꿔 표에 넣는다 */
const ACCENT_HEX = { '5fd2ff': [179, 32, 43], '7fe0ff': [200, 50, 60], '9be7ff': [217, 85, 96] };
const ACCENT_RGB = { '95,210,255': [179, 32, 43], '127,224,255': [200, 50, 60], '110,190,255': [170, 40, 50], '60,170,255': [150, 30, 40] };
for (const key in ACCENT_HEX) HEX[key] = before(ACCENT_HEX[key]).map(v => v.toString(16).padStart(2, '0')).join('');
for (const key in ACCENT_RGB) RGB[key] = before(ACCENT_RGB[key]).join(',');
function build(dir) {
  const src = fs
    .readFileSync(path.join(dir, 'css/chaldea.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@import[^;]+;/g, '');
  const frames = [...src.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
  const rules = blocks(src)
    .filter(block => !/emblem/.test(block))
    .map(block =>
      frames
        .reduce((text, name) => text.replace(new RegExp('\\b' + name + '\\b', 'g'), 'sg_' + name), block)
        .replace(/data-vt="cd"/g, 'data-vt="sg"')
        .replace(/#([0-9a-fA-F]{6})\b/g, (m, h) => '#' + warm(HEX[h.toLowerCase()] || h))
        .replace(/rgba\((\d+),\s*(\d+),\s*(\d+)/g, (m, r, g, b) => 'rgba(' + (RGB[`${r},${g},${b}`] || `${r},${g},${b}`))
        .replace(/Rajdhani,'Gothic A1'(,sans-serif)?/g, "'Song Myung','Noto Serif KR',serif")
    );
  const head = `${FONT_IMPORT}\n/* ⚠ 만들어지는 파일 — 시노비(sg) 테마. 웹툴 저장소의 tools/theme_sg.js 가 css/chaldea.css 에서 만든다 (직접 고치지 않는다) */\n`;
  fs.writeFileSync(path.join(dir, 'css/shinobi.css'), head + rules.join('\n') + '\n' + EXTRA.join('\n') + '\n');
  console.log(dir, '→ css/shinobi.css', rules.length, '덩이');
}
(process.argv.slice(2).length ? process.argv.slice(2) : ['.']).forEach(build);
