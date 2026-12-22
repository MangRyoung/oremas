/* inbox.html 이 하는 일 (12-22 망령 「업로더에서 웹툴쪽에 BGM 바로 보내는 기능」):
   ① PC 의 드롭박스 업로더 화면(SENDERS)이 보낸 곡 · 그림을 받아 「받은 것」 보관함(OM_INBOX)에 담는다. 그 밖의 창이 보낸 것은 버린다.
   ② 이 브라우저의 웹툴 로그인으로 GM 인 방 · 그룹을 골라 받은 곡을 그 방의 브금 목록에 바로 넣는다(원하면 모두에게 재생까지).
   로그인 표는 이 창 밖으로 나가지 않는다 — 업로더에는 무엇을 어디에 넣었는지만 알려 준다.
   업로더와 주고받는 말: 이쪽 → {src:'om-inbox', t:'ready' | 'saved' | 'added'} · 저쪽 → {src:'om-uploader', items:[…], more: 아직 올라가는 곡 수} */
(() => {
  const SENDERS = ['http://localhost:5078', 'http://127.0.0.1:5078'];
  const TO_KEY = 'om_inbox_to';
  const NEW_GROUP = '\u0001new';
  const CLOSE_MS = 2500;
  const LIST = window.OM_BGMLIST;
  const STORE = window.OM_STORE;
  const INBOX = window.OM_INBOX;
  const BASE = (window.OM_DB || {}).bgm;
  const $ = id => document.getElementById(id);

  const readLs = (key, dflt) => {
    try {
      return JSON.parse(localStorage.getItem(key)) || dflt;
    } catch (e) {
      return dflt;
    }
  };
  /* 마지막에 고른 곳 { room, group, auto } */
  const dest = readLs(TO_KEY, {});
  const saveDest = () => localStorage.setItem(TO_KEY, JSON.stringify(dest));

  let songs = [];
  let rooms = [];
  let roomRp = null;
  let busy = false;
  let closing = 0;
  let taking = Promise.resolve(); /* 잇달아 온 말은 차례대로 */
  let more = 0; /* 업로더에서 아직 올라가는 중인 곡 수 — 남아 있으면 창을 스스로 닫지 않는다 */
  const audio = new Audio();

  function say(text, kind) {
    $('msg').textContent = text;
    $('msg').className = kind || '';
  }
  function tell(what) {
    if (window.opener) SENDERS.forEach(o => window.opener.postMessage(Object.assign({ src: 'om-inbox' }, what), o));
  }

  /* ----- 받기 ----- */
  /* 보낸 것 하나를 보관함에 맞는 모양으로. 곡은 제목 + http 주소, 그림은 파일이어야 한다 */
  function clean(x) {
    if (!x) return null;
    const title = String(x.title || x.name || '').slice(0, 200);
    if (x.kind === 'song' && /^https?:\/\//.test(String(x.url || ''))) return { kind: 'song', title, url: String(x.url) };
    if (x.kind === 'image' && x.blob instanceof Blob && /^image\//.test(x.blob.type)) return { kind: 'image', title, blob: x.blob };
    return null;
  }
  async function take(items) {
    const good = (Array.isArray(items) ? items : []).map(clean).filter(Boolean);
    const have = new Set((await INBOX.list('song')).map(x => x.url));
    for (const it of good) if (it.kind !== 'song' || !have.has(it.url)) await INBOX.add(it);
    tell({ t: 'saved', n: good.length });
    await loadSongs();
    const pics = good.filter(x => x.kind === 'image').length;
    if (pics) say(`그림 ${pics}장을 받아 두었어요.`, 'ok');
    else if (good.length) say(`${songs.length}곡을 받았어요. 제목 · 방 · 그룹을 보고 넣어 주세요.`);
    await autoPut();
  }
  /* 「묻지 않고 바로 넣기」 — 기억해 둔 방 · 그룹이 그대로 골라져 있을 때만(그 그룹이 없어졌으면 손으로 고르게 둔다) */
  async function autoPut() {
    if (dest.auto && canPut() && $('room').value === dest.room && groupNow() === dest.group) await put(false);
  }

  /* ----- 방 고르기 ----- */
  /* 이 브라우저의 로그인(「로그인 유지」)으로 GM 인 방 + 예전 GM 비밀구로 들어가 본 방. 최근에 들어간 방이 앞 */
  async function loadRooms() {
    const acct = readLs('om_acct', null);
    const recent = readLs('om_rooms', []);
    const me = acct && acct.token ? await STORE.acct.me(acct.token) : null;
    $('who').textContent = me ? me.name : '';
    const mine = ((me && me.rooms) || []).filter(x => x.role === 'gm').map(x => ({ id: x.id, name: x.name, secret: 'u:' + acct.token }));
    const old = recent.filter(x => x.gm && !mine.some(m => m.id === x.id)).map(x => ({ id: x.id, name: x.name, secret: x.gm }));
    const rank = id => {
      const i = recent.findIndex(x => x.id === id);
      return i < 0 ? recent.length : i;
    };
    rooms = mine.concat(old).sort((a, b) => rank(a.id) - rank(b.id));
    $('login').hidden = !!rooms.length || !!me;
    $('dest').hidden = !rooms.length;
    fillSelect(
      $('room'),
      rooms.map(x => [x.id, x.name || x.id]),
      dest.room
    );
    if (rooms.length) await loadGroups();
    if (me && !rooms.length) say('이 계정이 GM 인 방이 없어요. 받은 곡은 웹툴 BGM 창의 「＋ 곡 추가」에서 꺼내 쓸 수 있어요.', 'err');
  }
  function fillSelect(sel, rows, now) {
    sel.replaceChildren(...rows.map(([value, text]) => new Option(text, value)));
    if (rows.some(([value]) => value === now)) sel.value = now;
  }
  const groupNow = () => ($('group').value === NEW_GROUP ? $('newGroup').value.trim() : $('group').value);

  async function loadGroups() {
    const id = $('room').value;
    roomRp = null;
    paint();
    const rp = (await STORE.roomBgm(id)) || {};
    if ($('room').value !== id) return;
    roomRp = rp;
    const all = LIST.groups(BASE, rp.bgmX);
    const names = Object.keys(all).sort();
    fillSelect($('group'), [...names.map(g => [g, `${g} (${Object.keys(all[g]).length}곡)`]), [NEW_GROUP, '＋ 새 그룹 만들기…']], dest.group);
    $('newWrap').hidden = $('group').value !== NEW_GROUP;
    paint();
  }

  /* ----- 받은 곡 ----- */
  async function loadSongs() {
    const typed = new Map(songs.map(x => [x.id, x.title]));
    songs = (await INBOX.list('song')).map(x => ({ id: x.id, url: x.url, title: typed.has(x.id) ? typed.get(x.id) : x.title }));
    renderSongs();
    paint();
  }
  function button(text, title, onclick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.onclick = onclick;
    return b;
  }
  function songRow(x) {
    const li = document.createElement('li');
    const name = document.createElement('input');
    name.type = 'text';
    name.value = x.title;
    name.setAttribute('aria-label', '곡 제목');
    name.oninput = () => {
      x.title = name.value;
    };
    const play = button('▶', '나만 미리듣기', () => preview(x, play));
    const drop = button('✕', '이 곡은 빼기', async () => {
      await INBOX.remove(x.id);
      await loadSongs();
    });
    li.append(play, name, drop);
    return li;
  }
  function renderSongs() {
    stopPreview();
    $('songs').replaceChildren(...songs.map(songRow));
  }
  function stopPreview() {
    audio.pause();
    audio.removeAttribute('src');
    document.querySelectorAll('#songs .on').forEach(b => b.classList.remove('on'));
  }
  function preview(x, btn) {
    const was = btn.classList.contains('on');
    stopPreview();
    if (was) return;
    btn.classList.add('on');
    audio.src = LIST.direct(x.url);
    audio.play().catch(() => say('이 곡은 재생하지 못했어요. 주소를 확인해 주세요.', 'err'));
  }

  /* ----- 넣기 ----- */
  const canPut = () => !busy && !!roomRp && songs.length > 0 && !!groupNow();
  function paint() {
    $('acts').hidden = !songs.length || !rooms.length;
    $('put').disabled = $('putPlay').disabled = !canPut();
    $('put').textContent = songs.length > 1 ? `방에 ${songs.length}곡 넣기` : '방에 넣기';
    $('putPlay').hidden = songs.length !== 1;
    $('auto').checked = !!dest.auto;
  }
  async function write(room, ops) {
    const patches = ops.map(([path, value]) => ({ path, value }));
    if ((await STORE.setStateMany(room.id, room.secret, patches)) === null) throw new Error('서버에 여러 칸 쓰기 기능이 없어요');
  }
  async function playOps(room, group, title, url) {
    const v = LIST.playValue(group, title, url, LIST.modeOf(roomRp));
    await write(room, [
      [['rp', 'bgm'], v],
      [['rp', 'recentBgm'], LIST.recentWith(roomRp.recentBgm, group, title)]
    ]);
    const line = LIST.logLine(v);
    await STORE.addLog(room.id, room.secret, 'sys', 'GM', Object.assign({ t: line.text }, line.data));
  }
  /* 넣기 직전에 방 목록을 다시 읽는다 — 창을 띄워 둔 사이 웹툴에서 바뀐 것과 어긋나지 않게 */
  async function putInto(room, group, batch, play) {
    roomRp = (await STORE.roomBgm(room.id)) || {};
    const plan = LIST.addOps(BASE, roomRp.bgmX, group, batch);
    if (plan.ops.length) await write(room, plan.ops);
    if (play && plan.put.length) await playOps(room, group, plan.put[0], LIST.direct(batch[0].url));
    return plan;
  }
  function showDone(room, group, plan, play) {
    const li = document.createElement('li');
    li.textContent = plan.put.map(t => '♪ ' + t).join('  ') || '새로 넣은 곡이 없어요.';
    const where = document.createElement('small');
    where.textContent = `「${room.name || room.id}」 › ${group}${play && plan.put.length ? ' · 모두에게 재생 중' : ''}${plan.same ? ` · 이미 있는 ${plan.same}곡은 건너뜀` : ''}`;
    li.append(where);
    $('done').prepend(li);
  }
  async function put(play) {
    const room = rooms.find(x => x.id === $('room').value);
    const group = groupNow();
    const batch = songs.map(x => ({ id: x.id, url: x.url, title: x.title.trim() || '이름 없는 곡' }));
    if (!room || !canPut()) return;
    let done = false;
    busy = true;
    paint();
    say('방에 넣는 중…');
    try {
      const plan = await putInto(room, group, batch, play);
      Object.assign(dest, { room: room.id, group });
      saveDest();
      for (const x of batch) await INBOX.remove(x.id);
      showDone(room, group, plan, play);
      tell({ t: 'added', urls: batch.map(x => x.url), room: room.name || room.id, group });
      say(plan.put.length ? `${plan.put.length}곡을 넣었어요. 열려 있는 방에도 바로 보여요.` : '이미 그 그룹에 있는 곡이에요.', 'ok');
      done = true;
    } catch (e) {
      say('넣지 못했어요 — ' + ((e && e.message) || e), 'err');
    }
    busy = false;
    await loadSongs();
    await loadGroups();
    if (!done) return;
    if (songs.length) await autoPut();
    else if (!dest.auto) closeSoon();
  }
  /* 업로더가 띄운 창이면 다 넣고 나서 스스로 닫는다 — 창을 만지면 그대로 둔다 */
  function closeSoon() {
    if (window.opener && !more) closing = setTimeout(() => window.close(), CLOSE_MS);
  }

  /* ----- 시작 ----- */
  function bind() {
    $('room').onchange = () => loadGroups().catch(fail);
    $('group').onchange = () => {
      $('newWrap').hidden = $('group').value !== NEW_GROUP;
      paint();
      if (!$('newWrap').hidden) $('newGroup').focus();
    };
    $('newGroup').oninput = paint;
    $('put').onclick = () => put(false);
    $('putPlay').onclick = () => put(true);
    $('auto').onchange = () => {
      Object.assign(dest, { auto: $('auto').checked, room: $('room').value, group: groupNow() });
      saveDest();
    };
    addEventListener('pointerdown', () => clearTimeout(closing));
    addEventListener('storage', e => {
      if (e.key === 'om_acct') loadRooms().catch(fail);
    });
    addEventListener('message', e => {
      if (!SENDERS.includes(e.origin) || !e.data || e.data.src !== 'om-uploader') return;
      clearTimeout(closing);
      more = +e.data.more || 0;
      taking = taking.then(() => take(e.data.items)).catch(fail);
    });
  }
  const fail = e => say('✕ ' + ((e && e.message) || e), 'err');

  async function start() {
    bind();
    await loadSongs();
    if (!window.opener && !songs.length) say('이 장은 드롭박스 업로더의 「웹툴로」 단추가 여는 창이에요. 직접 열면 받을 것이 없어요.');
    tell({ t: 'ready' });
    try {
      await loadRooms();
      await autoPut();
    } catch (e) {
      fail(e);
    }
  }
  start();
})();
