/* 12-22 망령 「UI 개선해줘 이거. 방에 숨김방 안보이게 하고」: inbox.html 의 「어디에」 — 방은 로비처럼 배경 그림 카드로, 그룹은 웹툴 BGM 창처럼 띠(장면 · 배틀 · 분위기)별 타일로 고른다.
   고르개는 라디오라서 글쇠(← →)로도 움직인다.
   OM_INBOX_DEST.make({ base: 기본 브금 목록, onRoom, onGroup }) → { setRooms(방들, 고를 방, 안 보이는 수), room(), setGroups(그룹들, 고를 그룹), hint(이름), group() } */
window.OM_INBOX_DEST = (() => {
  const LIST = window.OM_BGMLIST;
  const STORE = window.OM_STORE;
  const NEW_GROUP = '\u0001new';
  const BANDS = [
    ['장면', 'scene'],
    ['배틀', 'battle'],
    ['분위기', 'mood'],
    ['', 'etc']
  ];
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  function radio(name, value, checked, cls) {
    const box = el('label', cls);
    const inp = el('input');
    inp.type = 'radio';
    inp.name = name;
    inp.value = value;
    inp.checked = checked;
    box.append(inp);
    return box;
  }
  const picked = name => (document.querySelector(`input[name=${name}]:checked`) || {}).value || '';

  function make(env) {
    let rooms = [];
    let looks = {}; /* 방 → { bg, scene } (로비 카드와 같은 것) */

    /* ----- 방 ----- */
    const room = () => rooms.find(x => x.id === picked('room')) || null;
    const nameOf = x => x.name || x.id;
    function dress(n, x) {
      const bg = (looks[x.id] || {}).bg || {};
      n.style.backgroundImage = bg.src ? `url(${JSON.stringify(String(bg.src))})` : '';
    }
    function openRooms(on) {
      $('rooms').hidden = !on;
      $('roomNow').setAttribute('aria-expanded', on);
    }
    function paintRoom() {
      const x = room();
      if (!x) return;
      const look = looks[x.id] || {};
      dress($('roomNow'), x);
      $('roomName').textContent = nameOf(x);
      $('roomMeta').textContent = [look.scene === 'battle' ? '배틀' : look.scene ? 'RP' : '', (look.bg || {}).name].filter(Boolean).join(' · ');
      $('roomNow').disabled = rooms.length < 2;
    }
    function roomTile(x, now) {
      const t = radio('room', x.id, x.id === now, 'room');
      dress(t, x);
      t.append(el('b', '', nameOf(x)));
      return t;
    }
    function drawRooms(now) {
      $('roomGrid').replaceChildren(...rooms.map(x => roomTile(x, now)));
      paintRoom();
    }
    async function setRooms(list, now, hidden) {
      rooms = list;
      const keep = [now, (list[0] || {}).id].find(id => list.some(x => x.id === id));
      drawRooms(keep);
      openRooms(false);
      $('roomHid').textContent = hidden ? `접어 둔 방 · 시험방 ${hidden}개는 여기에 안 나와요.` : '';
      const got = await STORE.roomsPeek(list.map(x => x.id)).catch(() => []);
      if (rooms !== list) return;
      looks = Object.fromEntries(got.map(x => [x.room, x]));
      drawRooms(picked('room'));
    }

    /* ----- 그룹 ----- */
    const metaOf = g => ((env.base || {}).meta || {})[g] || {};
    const isNew = () => picked('group') === NEW_GROUP;
    const group = () => (isNew() ? $('newGroup').value.trim() : picked('group'));
    function groupTile(g, n, now) {
      const t = radio('group', g, g === now, 'gr');
      t.title = metaOf(g).d || LIST.short(g);
      t.append(el('span', '', LIST.short(g)), el('i', '', n));
      return t;
    }
    function band([label, cls], names, all, now) {
      const mine = names.filter(g => (metaOf(g).b || '') === label);
      const box = el('div', 'band b_' + cls);
      const grid = el('div', 'grs');
      grid.append(...mine.map(g => groupTile(g, Object.keys(all[g]).length, now)));
      if (!label) {
        const add = radio('group', NEW_GROUP, now === NEW_GROUP, 'gr new');
        add.append(el('span', '', '＋ 새 그룹'));
        grid.append(add);
      }
      box.append(el('h3', '', label || '그 밖'), grid);
      return box;
    }
    function setGroups(all, want) {
      const names = Object.keys(all).sort();
      const old = picked('group');
      const now = [old, want].find(g => g === NEW_GROUP || names.includes(g));
      $('groups').replaceChildren(...BANDS.map(b => band(b, names, all, now)));
      paintGroup();
    }
    function paintGroup() {
      $('newWrap').hidden = !isNew();
      $('groupTip').textContent = metaOf(group()).d || '';
    }
    /* 업로더가 권한 그룹 이름: 같은 이름(앞 번호는 빼고 봄)이 있으면 그 그룹, 없으면 그 이름의 새 그룹 */
    function hint(name) {
      const all = [...document.querySelectorAll('input[name=group]')];
      const found = all.find(o => o.value !== NEW_GROUP && LIST.short(o.value) === LIST.short(name));
      const to = found || all.find(o => o.value === NEW_GROUP);
      if (!to) return;
      to.checked = true;
      if (!found) $('newGroup').value = name;
      paintGroup();
    }

    $('roomNow').onclick = () => openRooms($('rooms').hidden);
    /* 마우스로 골랐을 때만 접는다 — 글쇠로 훑는 동안에는 열어 둔다 */
    $('roomGrid').onclick = e => e.detail && e.target.closest('.room') && openRooms(false);
    $('roomGrid').onchange = () => {
      paintRoom();
      env.onRoom();
    };
    $('groups').onchange = () => {
      paintGroup();
      if (isNew()) $('newGroup').focus();
      env.onGroup();
    };
    $('newGroup').oninput = env.onGroup;
    return { setRooms, room, setGroups, hint, group };
  }
  return { make };
})();
