/* 웹툴 방에서 가져온 던전 — 가져오기 단추 · 야생 시트 보기 · 길 설명 · 결과의 배틀 표. 서버 쪽은 lib/room_dungeon.js
   index.html 의 본 스크립트보다 먼저 읽히고, 부를 때는 거기의 api · esc · toast 를 쓴다 */
'use strict';
/* 방 던전의 야생 → 화면이 쓰는 야생 꼴 (야생 DB 줄과 같은 칸) */
function roomWildCards(enc) {
  return enc.room.mons.map(m => ({
    e: {
      name: m.name,
      types: (m.typesKo || []).filter(t => t && t !== '-'),
      base: m.base,
      pride: m.pride,
      ability: m.ability,
      img: m.image,
      moves: (m.moves || []).map(x => x.name)
    },
    boss: !!m.boss || (m.pots || []).some(p => /레이드 배틀/.test(p.name)),
    tr: 'Lv ' + m.lv
  }));
}
/* 「성공하면 ○○ → ○○ 에 다녀와요」 · 「곁방」 */
function roomRouteKo(room, dungeon) {
  const nameOf = id => ((dungeon.rooms || []).find(r => r.id === id) || {}).name || id;
  if (room.opens) return `체크를 성공하면 ${room.opens.map(nameOf).join(' → ')}에 다녀와요`;
  if (room.side && room.from) return `${nameOf(room.from)}에 붙은 곁방 — 「곁방도 들르기」를 켜면 들러요`;
  return room.alt ? '체크를 성공해야 열리는 방' : '';
}
async function importRoomDungeons() {
  if (!Edits.okToDrop('dg')) return;
  const link = prompt('웹툴 방 링크나 방 id — 그 방에 등록된 던전을 모두 받아요 (방은 읽기만 해요)', Keep.read('sim_room', ''));
  if (!link || !link.trim()) return;
  const button = $('#dgFromRoom');
  button.disabled = true;
  try {
    const got = await api('roomDungeons', { room: link });
    Keep.write('sim_room', got.room);
    S = await api('state');
    Edits.mark('dg');
    renderDgSel();
    $('#dgEdSel').value = $('#dgSel').value = got.dungeons[0].id;
    upStrip();
    loadDgEditor();
    toast(`${got.dungeons.length}개를 받았어요 — ${got.dungeons.map(d => d.name).join(' · ')}`);
  } catch (e) {
    toast(e.message);
  } finally {
    button.disabled = false;
  }
}
/* 「전위 100% · 텔레실라 63%」 */
const shareKo = (count, n) =>
  Object.entries(count)
    .sort((a, b) => b[1] - a[1])
    .map(([name, c]) => `${name} ${pct(c / n)}`)
    .join(' · ');
function battleTableHtml(perBattle) {
  const rows = Object.entries(perBattle || {}).map(
    ([name, x]) =>
      `<tr><td>${esc(name)}</td><td class="n">${x.n}</td><td class="n">${pct(x.win / x.n)}</td><td class="n">${f2(x.turns / x.n)}</td><td class="n">${f2(x.kos / x.n)}</td><td class="n">${pct(x.hp / x.n)}</td><td class="small">${esc(shareKo(x.fought, x.n))}</td><td class="small">${esc(shareKo(x.ko, x.koAll || 1))}</td></tr>`
  );
  if (!rows.length) return '';
  return `<div style="margin:12px 0 4px"><b>배틀마다</b></div><div class="wrap"><table><thead><tr><th>방</th><th class="n">판</th><th class="n">승률</th><th class="n">턴</th><th class="n">아군 빈사</th><th class="n">끝 HP</th><th>나선 포켓몬</th><th>쓰러뜨린 몫</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
