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
/* 12-01 망령 「시노비 테마는 시노비 맞아? 동양풍 닌자다운 감성이 없는데」: 칼데아에서 색만 바꾼 것 위에 얹는 시노비만의 꾸밈 —
   청해파(물결) 무늬 바탕 · 붉은 달 · 먹 번짐 · 「忍」 낙관 · 붓글씨 제목 · 두루마리 같은 위 띠 · 모서리를 친 단추. 그림 파일 없이 CSS 로만 */
const WAVE = 'radial-gradient(circle at 50% 100%,transparent 11px,rgba(240,230,210,.045) 11px 12px,transparent 12px 15px,rgba(240,230,210,.045) 15px 16px,transparent 16px 19px,rgba(240,230,210,.045) 19px 20px,transparent 20px)';
const SG = 'html[data-vt="sg"]';
const EXTRA = [
  `${SG} body{background:radial-gradient(circle at 86% 120px,rgba(216,52,63,.5) 0 84px,rgba(216,52,63,.14) 85px 150px,transparent 151px),radial-gradient(900px 500px at 12% 108%,rgba(20,15,16,.0) 0,rgba(0,0,0,.55) 100%),${WAVE} 0 0/40px 20px,${WAVE} 20px 10px/40px 20px,linear-gradient(#0d0b0c,#080607)!important;background-attachment:fixed!important}`,
  `${SG} body::before{content:'忍';position:fixed;right:22px;bottom:10px;z-index:0;font:400 190px/1 'Nanum Brush Script','Song Myung',serif;color:rgba(216,52,63,.1);pointer-events:none;text-shadow:0 0 40px rgba(216,52,63,.12)}`,
  `${SG} .top{background:linear-gradient(#0b0909,#161012)!important;border-bottom:3px double #d8343f!important;box-shadow:0 6px 18px rgba(0,0,0,.6),inset 0 -8px 12px -8px rgba(216,52,63,.35)!important}`,
  `${SG} .top .name,${SG} .top h1,${SG} h2{font-family:'Nanum Brush Script','Song Myung',serif!important;font-weight:400!important;letter-spacing:.04em!important;color:#faf4e8!important;text-shadow:2px 2px 0 rgba(216,52,63,.45)}`,
  `${SG} .top .name,${SG} .top h1{font-size:30px!important}`,
  `${SG} .btn{clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px);border-radius:0!important;border:1px solid rgba(240,230,210,.45)!important;border-left:3px solid #d8343f!important;box-shadow:none!important;transform:none!important}`,
  `${SG} .btn>*{transform:none!important}`,
  `${SG} .btn:hover{background:#d8343f!important;color:#fff7ef!important}`,
  `${SG} .btn.pri{background:#b3202b!important;color:#fff7ef!important;border-color:#f1e9dc!important}`,
  `${SG} .modal,${SG} .card{border-radius:0!important;border:1px solid rgba(240,230,210,.4)!important;border-top:3px solid #d8343f!important;background:linear-gradient(rgba(26,20,22,.97),rgba(14,10,11,.97))!important;box-shadow:6px 6px 0 rgba(0,0,0,.55)!important}`,
  `${SG} ::selection{background:#d8343f;color:#fff}`,
  `${SG} ::-webkit-scrollbar{width:10px;height:10px}`,
  `${SG} ::-webkit-scrollbar-thumb{background:#5a1a20;border:2px solid #0b0a0b}`,
  `${SG} ::-webkit-scrollbar-track{background:#0b0a0b}`,
  `${SG} .sgb-area,${SG} .sgsheet{background:linear-gradient(rgba(12,9,10,.86),rgba(12,9,10,.86)),${WAVE} 0 0/40px 20px,${WAVE} 20px 10px/40px 20px!important;border:1px solid rgba(240,230,210,.4)!important}`,
  `${SG} .sgb-col b{font-family:'Nanum Brush Script','Song Myung',serif;font-size:30px;color:#f1e9dc}`,
  `${SG} .sgb-tk{border-radius:0;clip-path:polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%);border:0;outline:2px solid #d8343f;background-color:#2a1418}`,
  `${SG} .sgb-round{font-family:'Nanum Brush Script','Song Myung',serif;font-size:26px}`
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
        .replace(/#([0-9a-fA-F]{6})\b/g, (m, h) => '#' + (HEX[h.toLowerCase()] || h))
        .replace(/rgba\((\d+),\s*(\d+),\s*(\d+)/g, (m, r, g, b) => 'rgba(' + (RGB[`${r},${g},${b}`] || `${r},${g},${b}`))
        .replace(/Rajdhani,'Gothic A1'(,sans-serif)?/g, "'Song Myung','Noto Serif KR',serif")
    );
  const head = `${FONT_IMPORT}\n/* ⚠ 만들어지는 파일 — 시노비(sg) 테마. 웹툴 저장소의 tools/theme_sg.js 가 css/chaldea.css 에서 만든다 (직접 고치지 않는다) */\n`;
  fs.writeFileSync(path.join(dir, 'css/shinobi.css'), head + rules.join('\n') + '\n' + EXTRA.join('\n') + '\n');
  console.log(dir, '→ css/shinobi.css', rules.length, '덩이');
}
(process.argv.slice(2).length ? process.argv.slice(2) : ['.']).forEach(build);
