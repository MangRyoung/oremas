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
const FONT_IMPORT = "@import url('https://fonts.googleapis.com/css2?family=Song+Myung&family=IBM+Plex+Mono:wght@400;500&display=swap');";
function build(dir) {
  const src = fs.readFileSync(path.join(dir, 'css/chaldea.css'), 'utf8');
  const rules = src
    .split('\n')
    .filter(line => line.includes('data-vt="cd"') && !/emblem/.test(line))
    .map(line =>
      line
        .replace(/data-vt="cd"/g, 'data-vt="sg"')
        .replace(/#([0-9a-fA-F]{6})\b/g, (m, h) => '#' + (HEX[h.toLowerCase()] || h))
        .replace(/rgba\((\d+),\s*(\d+),\s*(\d+)/g, (m, r, g, b) => 'rgba(' + (RGB[`${r},${g},${b}`] || `${r},${g},${b}`))
        .replace(/Rajdhani,'Gothic A1'(,sans-serif)?/g, "'Song Myung','Noto Serif KR',serif")
        .replace(/--cd:/g, '--sgc:')
    );
  const head = `${FONT_IMPORT}\n/* ⚠ 만들어지는 파일 — 시노비(sg) 테마. 웹툴 저장소의 tools/theme_sg.js 가 css/chaldea.css 에서 만든다 (직접 고치지 않는다) */\n`;
  fs.writeFileSync(path.join(dir, 'css/shinobi.css'), head + rules.join('\n') + '\n');
  console.log(dir, '→ css/shinobi.css', rules.length, '줄');
}
(process.argv.slice(2).length ? process.argv.slice(2) : ['.']).forEach(build);
