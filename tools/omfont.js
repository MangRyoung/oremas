/* 12-23 망령 「웹툴도 폰트가 영 안어울려」 → 제목 · 이름표 글꼴을 Pretendard 굵은 것으로.
 * css/omfont.css 를 만든다: Pretendard Black 을 'OM Head', Bold 를 'OM Lab' 이라는 이름으로 다시 내건다.
 * 제목 · 이름표 자리는 굵기 400 으로 적힌 곳이 250군데라(Black Han Sans · Do Hyeon 은 굵기가 하나뿐이었다),
 * 어떤 굵기로 불러도 그 굵기가 나오는 글꼴 이름을 따로 둔다. 글자 조각(unicode-range)은 Pretendard 가 나눈 그대로.
 * 쓰는 법: npm pack pretendard@1.3.9 로 받아 푼 뒤  node tools/omfont.js <package/dist/web/static/pretendard-dynamic-subset.css> */
const fs = require('fs');
const path = require('path');
const CDN = 'https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/';
const ALIAS = [
  ['OM Head', '900'],
  ['OM Lab', '700']
];

function faces(css, weight) {
  return css.split('@font-face').filter(b => new RegExp('font-weight:\\s*' + weight + ';').test(b));
}
function aliasFace(block, name) {
  const url = /url\(\.\/(woff2-dynamic-subset\/[^)]+)\)/.exec(block)[1];
  const range = /unicode-range:\s*([^;]+);/.exec(block)[1].replace(/\s+/g, '');
  return `@font-face{font-family:'${name}';font-weight:1 1000;font-display:swap;src:url(${CDN}${url}) format('woff2');unicode-range:${range}}`;
}
function build(src) {
  const css = fs.readFileSync(src, 'utf8');
  const out = ['/* ⚠ 만들어지는 파일 — node tools/omfont.js 로 만든다. 직접 고치지 않는다. Pretendard (c) Kil Hyung-jin, SIL OFL 1.1 */'];
  for (const [name, weight] of ALIAS) for (const b of faces(css, weight)) out.push(aliasFace(b, name));
  fs.writeFileSync(path.join(__dirname, '../css/omfont.css'), out.join('\n') + '\n');
  console.log('css/omfont.css', out.length - 1, '벌');
}
build(process.argv[2]);
