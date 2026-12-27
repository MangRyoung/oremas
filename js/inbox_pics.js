/* 12-22 망령 「1 · 2묶음 함께」(자른 그림을 웹툴로 보내 자리의 초상이나 스탠딩에 바로 넣기): inbox.html 의 그림 칸.
   인물 = 자리의 트레이너(roster.trainers — 초상 image) + 관계도 인물(graph.nodes — 초상 img). 스탠딩은 둘 다 stands[{label, src, point}].
   이름이 같은 스탠딩이 있으면 그림만 바꾼다(웹툴 「표정 · 스탠딩」 창과 같은 규칙). 시노비 닌자는 스탠딩을 세션 노트에서 받으므로 목록에 없다.
   OM_INBOX_PICS.make({ room(), say, done, write, changed }) → { load, loadCast, count } */
window.OM_INBOX_PICS = (() => {
  const STORE = window.OM_STORE;
  const INBOX = window.OM_INBOX;
  const WHO_KEY = 'om_inbox_who'; /* { 방: 마지막에 고른 인물 } */
  const PLACES = [
    ['face', '초상'],
    ['stand', '스탠딩'],
    ['', '나중에']
  ];
  const TAIL = /[_ ]*(토큰|초상|스탠딩)$/;
  const $ = id => document.getElementById(id);
  const readWho = () => {
    try {
      return JSON.parse(localStorage.getItem(WHO_KEY)) || {};
    } catch (e) {
      return {};
    }
  };

  /* 「한 번에 저장」 의 이름 꼬리(_토큰 · _초상 · _스탠딩)로 넣을 곳을 짐작한다. 초상이 따로 있으면 토큰은 남겨 둔다 */
  function guess(title, all) {
    const tail = (TAIL.exec(title) || [])[1];
    if (tail === '초상') return 'face';
    if (tail === '토큰') return all.some(x => /초상$/.test(x.title)) ? '' : 'face';
    return 'stand';
  }

  function make(env) {
    let pics = [];
    let cast = {};
    let busy = false;

    async function load() {
      const old = new Map(pics.map(x => [x.id, x]));
      const now = await INBOX.list('image');
      pics.filter(x => !now.some(y => y.id === x.id)).forEach(x => URL.revokeObjectURL(x.view));
      pics = now.map(
        x =>
          old.get(x.id) || {
            id: x.id,
            blob: x.blob,
            view: URL.createObjectURL(x.blob),
            label: x.title.replace(TAIL, '') || '기본',
            place: guess(x.title, now)
          }
      );
      $('pics').replaceChildren(...pics.map(row));
      paint();
    }
    async function loadCast() {
      const room = env.room();
      cast = {};
      if (!room || !pics.length) return paint();
      const got = await STORE.roomCast(room.id);
      if (env.room() !== room) return;
      cast = got;
      fillPeople(readWho()[room.id]);
      paint();
    }
    function fillPeople(now) {
      const KO = new Intl.Collator('ko', { numeric: true });
      const group = (label, kind, map, keep) => {
        const g = document.createElement('optgroup');
        g.label = label;
        const rows = Object.entries(map || {}).filter(([, x]) => x && x.name && keep(x));
        rows.sort((a, b) => KO.compare(a[1].name, b[1].name)).forEach(([id, x]) => g.append(new Option(x.name, `${kind}:${id}`)));
        return g;
      };
      const parts = [group('자리의 트레이너', 'pc', cast.trainers, x => !x.sg), group('관계도 인물', 'npc', cast.nodes, () => true)];
      $('person').replaceChildren(...parts.filter(g => g.children.length));
      if ([...$('person').options].some(o => o.value === now)) $('person').value = now;
      paintFace();
    }

    /* 고른 인물의 지금 초상 — 엉뚱한 사람에게 넣지 않게 */
    function paintFace() {
      const [kind, id] = $('person').value.split(/:(.*)/);
      const who = ((kind === 'pc' ? cast.trainers : cast.nodes) || {})[id] || {};
      const src = String((kind === 'pc' ? who.image : who.img) || '');
      $('face').hidden = !/^https?:/.test(src);
      if (!$('face').hidden) $('face').src = src;
    }

    function row(x) {
      const li = document.createElement('li');
      const im = new Image();
      im.src = x.view;
      im.alt = '';
      const name = document.createElement('input');
      name.type = 'text';
      name.value = x.label;
      name.setAttribute('aria-label', '스탠딩 이름');
      name.oninput = () => (x.label = name.value);
      const place = document.createElement('select');
      place.setAttribute('aria-label', '넣을 곳');
      place.append(...PLACES.map(([v, t]) => new Option(t, v)));
      place.value = x.place;
      place.onchange = () => {
        x.place = place.value;
        name.hidden = x.place !== 'stand';
        paint();
      };
      name.hidden = x.place !== 'stand';
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.textContent = '✕';
      drop.className = 'drop';
      drop.title = '이 그림은 빼기';
      drop.setAttribute('aria-label', drop.title);
      drop.onclick = async () => {
        await INBOX.remove(x.id);
        await load();
      };
      li.append(im, place, name, drop);
      return li;
    }
    const chosen = () => pics.filter(x => x.place);
    function paint() {
      const n = chosen().length;
      $('putPics').disabled = busy || !n || !$('person').value;
      $('putPics').textContent = n > 1 ? `그림 ${n}장 넣기` : '그림 넣기';
      env.changed();
    }

    /* 올린 주소들 → 그 인물에게 쓸 칸. who = 방금 다시 읽은 인물 */
    function opsFor(kind, id, who, list) {
      const base = kind === 'pc' ? ['roster', 'trainers', id] : ['graph', 'nodes', id];
      const ops = [];
      const SO = window.OM_STANDS;
      const active = +who.standActive || 0;
      let next = { stands: who.stands || [], active };
      for (const x of list) {
        if (x.place === 'face') {
          ops.push([[...base, kind === 'pc' ? 'image' : 'img'], x.src]);
          continue;
        }
        const label = x.label.trim() || '기본';
        next = SO.put(next, { label, src: x.src, point: 0 }, SO.uploadTo('inbox:' + id, next));
      }
      if (list.some(x => x.place === 'stand')) ops.push([[...base, 'stands'], next.stands]);
      if (next.active !== active) ops.push([[...base, 'standActive'], next.active]);
      return ops;
    }
    async function put() {
      const room = env.room();
      const [kind, id] = $('person').value.split(/:(.*)/);
      const list = chosen();
      if (busy || !room || !id || !list.length) return;
      busy = true;
      paint();
      try {
        for (const [i, x] of list.entries()) {
          env.say(`그림 올리는 중… ${i + 1}/${list.length}`);
          x.src = x.src || (await STORE.uploadImage(`rooms/${room.id}/st_${kind}_${id}_${x.id}`, x.blob));
        }
        const fresh = await STORE.roomCast(room.id);
        const who = ((kind === 'pc' ? fresh.trainers : fresh.nodes) || {})[id];
        if (!who) throw new Error('그 인물이 방에서 없어졌어요');
        await env.write(room, opsFor(kind, id, who, list));
        localStorage.setItem(WHO_KEY, JSON.stringify(Object.assign(readWho(), { [room.id]: `${kind}:${id}` })));
        for (const x of list) await INBOX.remove(x.id);
        const what = list.map(x => (x.place === 'face' ? '초상' : `스탠딩 「${x.label.trim() || '기본'}」`)).join(' · ');
        env.done(`${who.name} — ${what}`, `「${room.name || room.id}」에 넣었어요`);
      } catch (e) {
        env.say('그림을 넣지 못했어요 — ' + ((e && e.message) || e), 'err');
      }
      busy = false;
      await load();
    }
    $('putPics').onclick = put;
    $('person').onchange = () => {
      paintFace();
      paint();
    };
    $('face').onerror = () => ($('face').hidden = true);
    return { load, loadCast, count: () => pics.length };
  }
  return { make };
})();
