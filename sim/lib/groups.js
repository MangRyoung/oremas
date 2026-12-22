/* 일행 묶음 (「PC팀」 처럼 이름 붙인 일행) — data/party_groups.private.json 에 남는다(캠페인 자료라 git 에 안 올림).
   12-22 망령 「PC팀이야 이 조합 저장해놓고」: 전엔 브라우저마다 따로라 다른 창 · 다른 브라우저에서 안 보였다 → 시뮬 폴더의 파일로
   묶음 = {name, ids:[제작기 트레이너 id], wn 동행 수, subs:{트레이너 id: 서브 각성체 대신 데려갈 서브 id}} */
'use strict';
const fs = require('fs'),
  path = require('path');
const FILE = path.resolve(__dirname, '..', 'data', 'party_groups.private.json');
function read() {
  return fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : [];
}
function clean(g) {
  const name = String((g && g.name) || '')
    .trim()
    .slice(0, 40);
  const ids = [...new Set(((g && g.ids) || []).map(String))].slice(0, 12);
  if (!name || !ids.length) throw new Error('묶음 이름과 일행을 넣어 주세요');
  const subs = Object.fromEntries(ids.filter(id => (g.subs || {})[id]).map(id => [id, String(g.subs[id])]));
  return { name, ids, wn: Math.max(1, Math.min(6, +g.wn || 2)), subs };
}
function write(list) {
  fs.writeFileSync(FILE, JSON.stringify(list, null, 1));
  return list;
}
/* 이름이 같으면 갈아 끼운다 (자리는 그대로) */
function save(group) {
  const g = clean(group);
  const list = read();
  const i = list.findIndex(x => x.name === g.name);
  if (i >= 0) list[i] = g;
  else list.push(g);
  return write(list);
}
const drop = name => write(read().filter(g => g.name !== name));
module.exports = { read, save, drop };
