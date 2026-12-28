#!/usr/bin/env node
/* 망령 PC 의 「업로더 화면.html」(저장소 밖)에 포트레이트 따기 한 벌과 폴더 통째로 배경 지우기(12-28)를 옮겨 넣는다 (2026-12-22).
   업로더는 인터넷이 없어도 열려야 해서 파일 하나에 다 들어 있다 — 고치는 곳은 이 저장소의 파일들(아래 PARTS)이고, 업로더 화면에는 이 스크립트로만 넣는다.
   쓰는 법:  node tools/uploader_sync.js "<업로더 화면.html>"          옮겨 넣기
             node tools/uploader_sync.js "<업로더 화면.html>" --check  같은지만 보기 (다르면 오류로 끝난다) */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PARTS = [
  {
    src: 'css/cut.css',
    from: '/* ==== 포트레이트 따기 모양 (oremas/css/cut.css) — tools/uploader_sync.js 가 넣는다. 여기서 고치지 않는다 ==== */\n',
    to: '/* ==== 포트레이트 따기 모양 끝 ==== */'
  },
  { src: 'js/standee.js', from: '<script id="lib-standee">\n', to: '</script>' },
  { src: 'js/cut_tidy.js', from: '<script id="lib-tidy">\n', to: '</script>' },
  { src: 'js/dbxhelp.js', from: '<script id="lib-dbxhelp">\n', to: '</script>' },
  { src: 'js/model_keep.js', from: '<script id="lib-keep">\n', to: '</script>' },
  { src: 'js/cut_core.js', from: '<script id="lib-cut">\n', to: '</script>' },
  {
    src: 'css/cut_batch.css',
    from: '/* ==== 폴더 통째로 배경 지우기 모양 (oremas/css/cut_batch.css) — tools/uploader_sync.js 가 넣는다. 여기서 고치지 않는다 ==== */\n',
    to: '/* ==== 폴더 통째로 배경 지우기 모양 끝 ==== */'
  },
  { src: 'js/cut_check.js', from: '<script id="lib-check">\n', to: '</script>' },
  { src: 'js/cut_batch.js', from: '<script id="lib-batch">\n', to: '</script>' }
];

/* 표시 둘 사이를 원본으로 갈아 끼운다. 윈도우 메모장이 바꿨을지 모를 줄 끝(CRLF)은 LF 로 */
function put(html, part) {
  const a = html.indexOf(part.from);
  if (a < 0) throw new Error(`「${part.from.trim()}」 표시가 없다`);
  const start = a + part.from.length;
  const end = html.indexOf(part.to, start);
  const body = fs.readFileSync(path.join(ROOT, part.src), 'utf8').trimEnd() + '\n';
  if (body.includes('</script>')) throw new Error(part.src + ' 안에 </script> 가 있어 넣을 수 없다');
  return html.slice(0, start) + body + html.slice(end);
}

const file = process.argv[2];
if (!file) throw new Error('업로더 화면.html 의 자리를 적어 줘');
const before = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const after = PARTS.reduce(put, before);
if (process.argv.includes('--check')) {
  console.log(before === after ? '✓ 업로더 화면이 저장소와 같다' : '✗ 업로더 화면이 저장소와 다르다');
  process.exit(before === after ? 0 : 1);
}
fs.writeFileSync(file, after);
console.log(before === after ? '그대로' : '옮겨 넣음', file);
