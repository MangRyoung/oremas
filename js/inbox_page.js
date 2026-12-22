/* inbox.html 이 하는 일 (12-22 망령 「업로더에서 웹툴쪽에 BGM 바로 보내는 기능」):
   ① PC 의 드롭박스 업로더 화면(SENDERS)이 보낸 곡 · 그림을 받아 「받은 것」 보관함(OM_INBOX)에 담는다. 그 밖의 창이 보낸 것은 버린다.
   ② 이 브라우저의 웹툴 로그인으로 GM 인 방 · 그룹을 골라(고르는 칸은 js/inbox_dest.js) 받은 곡을 그 방의 브금 목록이나 방 효과음에 바로 넣는다(원하면 모두에게 재생까지).
      넣기 전에 곡의 크기를 재 두고(js/loud.js), 앞뒤와 반복 구간도 고를 수 있다(js/bgmcue.js). 그림은 js/inbox_pics.js 가 맡는다.
   로그인 표는 이 창 밖으로 나가지 않는다 — 업로더에는 무엇을 어디에 넣었는지만 알려 준다.
   업로더와 주고받는 말: 이쪽 → {src:'om-inbox', t:'ready' | 'saved' | 'added'} · 저쪽 → {src:'om-uploader', items:[…], more: 아직 올라가는 곡 수, group: 폴더째 보낼 때 권할 그룹 이름, se: 효과음 폴더에서 왔는지} */
(() => {
  const SENDERS = ['http://localhost:5078', 'http://127.0.0.1:5078'];
  const TO_KEY = 'om_inbox_to';
  const CLOSE_MS = 2500;
  const MEASURE_MAX = 10; /* 이보다 많으면 재지 않고 넣는다 — 웹툴 GM 화면이 처음 틀 때 잰다 */
  const MEASURE_MS = 20000;
  const LIST = window.OM_BGMLIST;
  const STORE = window.OM_STORE;
  const INBOX = window.OM_INBOX;
  const BASE = (window.OM_DB || {}).bgm;
  const SE_BASE = (window.OM_DB || {}).se;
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
  let kind = 'bgm'; /* 넣을 곳: bgm · se. 열 때마다 bgm 부터 */
  let hint = ''; /* 업로더가 권한 그룹 이름 (폴더째 보내기) */
  let cueOpen = null; /* 앞뒤를 고르는 중인 곡 { id, ui } */
  const seenPics = new Set(); /* 같은 그림이 두 번 담기지 않게 — 업로더는 받았다는 답이 늦으면 다시 보낸다 */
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
    if (x.kind === 'image' && x.blob instanceof Blob && /^image\//.test(x.blob.type)) return { kind: 'image', title, blob: x.blob, key: x.key };
    return null;
  }
  async function take(items) {
    const good = (Array.isArray(items) ? items : []).map(clean).filter(Boolean);
    const have = new Set((await INBOX.list('song')).map(x => x.url));
    for (const it of good) {
      const { key, ...item } = it;
      if (it.kind === 'song' ? have.has(it.url) : key && seenPics.has(key)) continue;
      if (key) seenPics.add(key);
      await INBOX.add(item);
    }
    tell({ t: 'saved', n: good.length });
    await loadSongs();
    await PICS.load();
    if (good.some(x => x.kind === 'image')) {
      say('그림을 받았어요. 누구의 어디에 넣을지 골라 주세요.');
      await PICS.loadCast();
    } else if (good.length) say(songsMsg());
    await autoPut();
  }
  const songsMsg = () => `${songs.length}곡을 받았어요. 제목과 넣을 곳을 확인해 주세요.`;
  /* 업로더가 곁들인 귀띔: 폴더 이름과 같은 그룹이 있으면 그 그룹, 없으면 그 이름의 새 그룹 */
  let hinted = ''; /* 같은 귀띔이 곡마다 다시 와도 한 번만 — 그사이 손으로 바꾼 것을 되돌리지 않게 */
  function takeHints(d) {
    const now = JSON.stringify([d.group || '', !!d.se]);
    if (now === hinted || !(d.items || []).length) return;
    hinted = now;
    if (d.se) setKind('se');
    hint = String(d.group || '').slice(0, 80);
    useHint();
  }
  function useHint() {
    if (!hint || !roomRp) return;
    DEST.hint(hint);
    paint();
  }
  /* 「묻지 않고 바로 넣기」 — 기억해 둔 방 · 그룹이 그대로 골라져 있을 때만(그 그룹이 없어졌으면 손으로 고르게 둔다) */
  async function autoPut() {
    if (dest.auto && kind === 'bgm' && !hint && canPut() && DEST.room().id === dest.room && DEST.group() === dest.group) await put(false);
  }

  /* ----- 방 고르기 ----- */
  /* 이 브라우저의 로그인(「로그인 유지」)으로 GM 인 방 + 예전 GM 비밀구로 들어가 본 방. 최근에 들어간 방이 앞 · 접어 둔 방과 시험방은 뺀다 */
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
    const all = mine.concat(old);
    rooms = window.OM_ROOMLIST.shown(me ? me.uid : '', all).sort((a, b) => rank(a.id) - rank(b.id));
    const hidden = all.length - rooms.length;
    $('login').hidden = !!all.length || !!me;
    const looks = DEST.setRooms(rooms, (DEST.room() || {}).id || dest.room, hidden);
    paint();
    if (rooms.length) await Promise.all([looks, loadRoom()]);
    if (me && !rooms.length)
      say(
        `${hidden ? 'GM 인 방이 모두 접어 둔 방이나 시험방이에요. 웹툴 로비에서 「펼치기」하면 여기에 나와요.' : '이 계정이 GM 인 방이 없어요.'} 받은 것은 웹툴의 「＋ 곡 추가」와 그림 칸에서 꺼내 쓸 수 있어요.`,
        'err'
      );
  }

  const loadRoom = () => Promise.all([loadGroups(), PICS.loadCast()]);
  async function loadGroups() {
    const { id } = DEST.room();
    roomRp = null;
    paint();
    const rp = (await STORE.roomBgm(id)) || {};
    if (DEST.room().id !== id) return;
    roomRp = rp;
    DEST.setGroups(LIST.groups(BASE, rp.bgmX), dest.group);
    useHint();
    paint();
  }
  function setKind(v) {
    kind = v;
    closeCue();
    paint();
  }

  /* ----- 받은 곡 ----- */
  async function loadSongs() {
    const old = new Map(songs.map(x => [x.id, x]));
    songs = (await INBOX.list('song')).map(x => old.get(x.id) || { id: x.id, url: x.url, title: x.title, cue: null, wave: null });
    if (cueOpen && !songs.some(x => x.id === cueOpen.id)) closeCue();
    renderSongs();
    paint();
    loadWaves();
  }
  /* 파형은 넣을 때 크기를 재는 곡 수까지만, 하나씩 차례로 */
  let waving = Promise.resolve();
  function loadWaves() {
    if (songs.length > MEASURE_MAX) return;
    for (const x of songs.filter(s => !s.waved)) {
      x.waved = true;
      waving = waving.then(() => songs.includes(x) && x.wave.load());
    }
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
    play.className = 'play';
    x.wave = x.wave || window.OM_INBOX_WAVE.make({ url: LIST.direct(x.url), seek: at => preview(x, play, at) });
    const drop = button('✕', '이 곡은 빼기', async () => {
      await INBOX.remove(x.id);
      await loadSongs();
    });
    const cut = button('✂ 앞뒤', '앞뒤 자르기 · 반복 구간', () => (cueOpen && cueOpen.id === x.id ? closeCue() : openCue(x, li)));
    cut.className = 'cut';
    cut.classList.toggle('set', !!window.OM_BGMCUE.label(x.cue));
    drop.className = 'drop';
    li.append(play, name, x.wave.el, cut, drop);
    if (cueOpen && cueOpen.id === x.id) li.append(cueOpen.box);
    return li;
  }
  function openCue(x, li) {
    closeCue();
    stopPreview();
    const box = document.createElement('div');
    box.className = 'cue';
    li.append(box);
    const change = m => {
      x.cue = m;
      li.querySelector('.cut').classList.toggle('set', !!window.OM_BGMCUE.label(m));
    };
    const url = LIST.direct(x.url);
    cueOpen = { id: x.id, box, ui: window.OM_BGMCUE.mount(box, { url, meta: x.cue || LIST.metaOf((roomRp || {}).bgmX, url), change }) };
  }
  function closeCue() {
    if (!cueOpen) return;
    cueOpen.ui.stop();
    cueOpen.box.remove();
    cueOpen = null;
  }
  function renderSongs() {
    stopPreview();
    $('songs').replaceChildren(...songs.map(songRow));
  }
  function stopPreview() {
    audio.pause();
    audio.ontimeupdate = null;
    audio.removeAttribute('src');
    songs.forEach(x => x.wave && x.wave.at(0));
    document.querySelectorAll('#songs .on').forEach(b => b.classList.remove('on'));
  }
  /* at = 파형에서 누른 자리(0~1). 없으면 틀기 ↔ 멈추기 */
  function preview(x, btn, at) {
    const was = btn.classList.contains('on');
    if (was && at != null && audio.duration) return void (audio.currentTime = at * audio.duration);
    stopPreview();
    if (was) return;
    btn.classList.add('on');
    audio.src = LIST.direct(x.url);
    audio.onloadedmetadata = () => {
      if (at) audio.currentTime = at * audio.duration;
    };
    audio.ontimeupdate = () => x.wave.at(audio.currentTime);
    audio.onended = stopPreview;
    audio.play().catch(() => say('이 곡은 재생하지 못했어요. 주소를 확인해 주세요.', 'err'));
  }

  /* ----- 넣기 ----- */
  const canPut = () => !busy && !!roomRp && songs.length > 0 && (kind === 'se' || !!DEST.group());
  function paint() {
    const se = kind === 'se';
    const room = DEST.room();
    const show = document.querySelector('main').classList;
    show.toggle('has-song', !!songs.length);
    show.toggle('has-pic', !!PICS.count());
    show.toggle('has-room', !!room);
    document.querySelectorAll('#kind button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === kind));
    $('songs').classList.toggle('se', se);
    $('songs').classList.toggle('many', songs.length > 3);
    $('groupWrap').hidden = $('autoWrap').hidden = se;
    $('putPlay').textContent = se ? '넣고 모두에게 울리기' : '넣고 모두에게 재생';
    $('put').disabled = $('putPlay').disabled = !canPut();
    $('put').firstElementChild.textContent = songs.length > 1 ? `방에 ${songs.length}${se ? '개' : '곡'} 넣기` : '방에 넣기';
    $('where').textContent =
      se || DEST.group() ? `${room ? room.name || room.id : ''} › ${se ? '방 효과음' : LIST.short(DEST.group())}` : '그룹을 골라 주세요';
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
  /* 곡의 크기를 재 둔다 — 몇 곡일 때만, 오래 걸리면 그냥 넣는다(웹툴 GM 화면이 처음 틀 때 잰다) */
  async function measure(batch) {
    if (batch.length > MEASURE_MAX || !LIST.evenOn(roomRp)) return;
    say('곡의 크기를 재는 중… 곡마다 비슷한 크기로 들리게 해요.');
    const late = new Promise(r => setTimeout(r, MEASURE_MS));
    const one = async x => {
      const { l } = await window.OM_LOUD.read(LIST.direct(x.url));
      if (l != null) x.l = l;
    };
    await Promise.race([Promise.allSettled(batch.map(one)), late]);
    say('방에 넣는 중…');
  }
  /* 앞뒤 · 되돌아갈 곳 · 크기 → rp.bgmX.meta 에 쓸 칸 */
  function metaPlan(x) {
    const part = Object.assign({}, x.l == null ? {} : { l: x.l }, x.cue || {});
    const now = LIST.metaOf(roomRp.bgmX, x.url);
    for (const k in part) if (part[k] == null && now[k] == null) delete part[k];
    return LIST.metaOps(x.url, part);
  }
  async function putSe(room, batch, play) {
    roomRp = (await STORE.roomBgm(room.id)) || {};
    const plan = LIST.addSeOps(SE_BASE, roomRp.seX, batch);
    if (plan.ops.length) await write(room, plan.ops);
    if (play && plan.put.length) await write(room, [[['rp', 'se'], { name: plan.put[0], src: LIST.direct(batch[0].url), at: Date.now() }]]);
    return plan;
  }
  /* 넣기 직전에 방 목록을 다시 읽는다 — 창을 띄워 둔 사이 웹툴에서 바뀐 것과 어긋나지 않게 */
  async function putInto(room, group, batch, play) {
    await measure(batch);
    roomRp = (await STORE.roomBgm(room.id)) || {};
    const plan = LIST.addOps(BASE, roomRp.bgmX, group, batch);
    plan.ops.push(...batch.flatMap(metaPlan));
    if (plan.ops.length) await write(room, plan.ops);
    if (play && plan.put.length) await playOps(room, group, plan.put[0], LIST.direct(batch[0].url));
    return plan;
  }
  function showDone(room, group, plan, play) {
    const played = play && plan.put.length ? ' · 모두에게 재생' : '';
    const same = plan.same ? ` · 이미 있는 ${plan.same}개는 건너뜀` : '';
    doneLine(plan.put.map(t => '♪ ' + t).join('  ') || '새로 넣은 것이 없어요.', `「${room.name || room.id}」 › ${group}${played}${same}`);
  }
  function doneLine(what, whereText) {
    const li = document.createElement('li');
    li.textContent = what;
    const where = document.createElement('small');
    where.textContent = whereText;
    li.append(where);
    $('done').prepend(li);
  }
  async function put(play) {
    const room = DEST.room();
    const se = kind === 'se';
    const group = se ? '방 효과음' : DEST.group();
    const batch = songs.map(x => ({ id: x.id, url: x.url, title: x.title.trim() || '이름 없는 곡', cue: x.cue }));
    if (!room || !canPut()) return;
    let done = false;
    busy = true;
    paint();
    say('방에 넣는 중…');
    try {
      const plan = se ? await putSe(room, batch, play) : await putInto(room, group, batch, play);
      Object.assign(dest, { room: room.id }, se || hint ? {} : { group });
      saveDest();
      if (hint) hint = group; /* 폴더의 나머지 곡이 뒤이어 와도 같은 그룹으로 */
      closeCue();
      for (const x of batch) await INBOX.remove(x.id);
      showDone(room, group, plan, play);
      tell({ t: 'added', urls: batch.map(x => x.url), room: room.name || room.id, group });
      const n = `${plan.put.length}${se ? '개' : '곡'}`;
      say(
        plan.put.length
          ? `${n} 넣었어요. 열려 있는 방에도 바로 보여요.`
          : `이미 ${se ? '이 방' : '그 그룹'}에 있는 소리예요.${batch.some(x => x.cue) && !se ? ' 앞뒤와 반복 구간만 고쳤어요.' : ''}`,
        'ok'
      );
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
  const DEST = window.OM_INBOX_DEST.make({
    base: BASE,
    onRoom: () => loadRoom().catch(fail),
    onGroup() {
      hint = '';
      paint();
    }
  });
  const PICS = window.OM_INBOX_PICS.make({
    room: () => DEST.room(),
    say,
    write,
    changed: () => paint(),
    done(what, where) {
      doneLine(what, where);
      say('그림을 넣었어요. 열려 있는 방에도 바로 보여요.', 'ok');
      Object.assign(dest, { room: DEST.room().id });
      saveDest();
    }
  });
  /* 업로더가 띄운 창이면 다 넣고 나서 스스로 닫는다 — 창을 만지면 그대로 둔다 */
  function closeSoon() {
    if (window.opener && !more && !PICS.count()) closing = setTimeout(() => window.close(), CLOSE_MS);
  }

  /* ----- 시작 ----- */
  function bind() {
    document.querySelectorAll('#kind button').forEach(b => (b.onclick = () => setKind(b.dataset.v)));
    $('put').onclick = () => put(false);
    $('putPlay').onclick = () => put(true);
    $('auto').onchange = () => {
      Object.assign(dest, { auto: $('auto').checked, room: DEST.room().id, group: DEST.group() });
      saveDest();
    };
    addEventListener('pointerdown', () => clearTimeout(closing));
    addEventListener('storage', e => {
      if (e.key === 'om_acct' || String(e.key).startsWith(window.OM_ROOMLIST.fold.KEY)) loadRooms().catch(fail);
    });
    addEventListener('message', e => {
      if (!SENDERS.includes(e.origin) || !e.data || e.data.src !== 'om-uploader') return;
      clearTimeout(closing);
      more = +e.data.more || 0;
      takeHints(e.data);
      taking = taking.then(() => take(e.data.items)).catch(fail);
    });
  }
  const fail = e => say('✕ ' + ((e && e.message) || e), 'err');

  async function start() {
    bind();
    await loadSongs();
    await PICS.load();
    if (!window.opener && !songs.length && !PICS.count())
      say('이 장은 드롭박스 업로더의 「웹툴로」 단추가 여는 창이에요. 직접 열면 받을 것이 없어요.');
    else if (songs.length) say(songsMsg());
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
