/* ---------- 그림 정리: 목록 · 사용처 · 휴지통 · 지우기 (화면은 js/imgbox.js) ----------
   12-30 망령 「이미지 쌓이거나 잘못 넣은 것도 아마 현재 삭제 안 되고 유지되는 상태일 거 같은데, 이렇게 이미지 관리 시스템 만들어두면」 · 「세션노트 제작기 4판 모두」
   공유 저장소(버킷 oremas)의 그림은 DB 함수 om_img_* 로만 다룬다(관리자 계정만). 짝: supabase/patch_2026-12-30_그림정리.sql
   4판 제작기는 그림을 주소가 아니라 시트 · 몬스터 · 조우 문서 안에 담는다 → 여기서는 읽어서 보여 주기만 하고, 바꾸는 것은 그 시트에서 한다.
   쓰임 단계(grade): 1 지금 쓰는 자료 · 2 지난 채팅 · 전당 · 저장본 · 3 변경 이력 · 옛 백업 · 4 어디에도 없음. 1 · 2 는 DB 가 지우기를 막는다 */
'use strict';
window.OM_IMGDATA = (() => {
  const DC = window.OM_DC;
  const FILES = DC.BASE + '/storage/v1/object';
  /* 한 번에 다 훑으면 몇 초가 걸려 갈래마다 따로 묻는다 */
  const PARTS = ['maker', 'logs', 'notes', 'rooms', 'past', 'history'];
  const TOOLS = { maker: '망켓몬 제작기', notes: '세션 노트', room: '웹툴', d4e: '4판 제작기', out: '사이트 밖' };
  /* 폴더 이름 → 저절로 붙는 탭 · 안 쓰는 그림이 어느 도구에서 올라온 것인지 */
  const FOLDERS = [
    { re: /^(stands|slim)\//, kind: '스탠딩', tool: 'room' },
    { re: /^maker\//, kind: '포켓몬 · 트레이너', tool: 'maker' },
    { re: /^notes\//, kind: '노트', tool: 'notes' },
    { re: /^(rooms|gm|bbs|fields|sg)\//, kind: '방 · 배경', tool: 'room' },
    { re: /^cards\//, kind: '카드', tool: 'room' },
    { re: /^d4e\//, kind: '4판 아르마', tool: 'd4e' },
    { re: /^dc\//, kind: '디스코드 카드', tool: 'room' },
    { re: /^/, kind: '그 밖', tool: 'room' }
  ];
  /* 세션 노트 문서 종류의 이름 */
  const NOTE_KINDS = {
    ents: '항목',
    npc: 'NPC',
    pc: 'PC',
    pcp: 'PC 비밀 칸',
    spots: '장소',
    maps: '지도',
    grp: '그룹',
    town: '마을',
    dgs: '던전',
    sec: 'GM 메모',
    plan: '진행',
    sgscene: '장면표',
    sgn: '시노비 NPC',
    sgnp: '시노비 NPC',
    mkhc: '아컴호러 카드',
    mkhi: '아컴호러 조사자'
  };
  /* 4판 문서 안의 그림 칸 */
  const D4_CHAR = { port: '초상', tok: '토큰', stand: '스탠딩', cut: '컷신', face: '얼굴', form1: '폼 1', form2: '폼 2', form3: '폼 3' };
  /* 4판 몬스터의 그림 칸(4판 제작기 js/mon_pic.js) */
  const D4_MON = { img: '', imgSd: '스탠디', imgFull: '스탠딩' };
  const KINDS = FOLDERS.map(f => f.kind);
  const DAY = 86400;
  const now = () => Date.now() / 1000;

  /* 로그인 표를 머리글로도 보낸다 → 변경 이력에 누가 했는지 남는다 */
  async function rpc(fn, args) {
    const res = await DC.fetch(`${DC.BASE}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'apikey': DC.KEY, 'Authorization': 'Bearer ' + DC.KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ p_token: DC.token() }, args))
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error((body && body.message) || '서버가 답하지 않아요 (' + res.status + ')');
    return body;
  }
  const url = name => `${FILES}/public/oremas/${name}`;
  const folderOf = name => FOLDERS.find(f => f.re.test(name));

  /* 「캠페인 · npc · 이름」 → 「캠페인 · NPC · 이름」 · 이름을 모르는 방(지운 방)의 번호는 말로 */
  function placeText(tool, place) {
    if (tool !== 'notes') return place.replace(/^[0-9a-f]{10}(?= · |$)/, '지워진 방');
    return place
      .split(' · ')
      .map((w, i) => (i === 1 && NOTE_KINDS[w]) || w)
      .join(' · ');
  }
  const hiddenPlace = place => /볼 수 없는 (문서|4판 자료)$/.test(place);

  function makeItem([name, size, at]) {
    const f = folderOf(name);
    return {
      id: name,
      name,
      url: url(name),
      size,
      at,
      kind: f.kind,
      home: f.tool,
      label: '',
      tab: '',
      keep: '',
      trash: null,
      uses: [],
      grade: 4,
      owner: ''
    };
  }
  /* 그림 목록과 이름 · 탭 · 휴지통 */
  async function list() {
    const got = await rpc('om_img_list');
    const items = got.objs.map(makeItem);
    const byName = new Map(items.map(it => [it.name, it]));
    got.meta.forEach(([name, label, tab, trash, keep]) => {
      const it = byName.get(name);
      if (it) Object.assign(it, { label, tab, trash, keep });
    });
    return items;
  }
  /* 사용처를 갈래마다 세어 붙인다. 못 센 갈래의 이름을 돌려준다 — 하나라도 있으면 「안 쓰는 것」을 믿으면 안 된다 */
  async function addUses(items, onPart) {
    const byName = new Map(items.map(it => [it.name, it]));
    items.forEach(it => Object.assign(it, { uses: [], grade: 4 }));
    const failed = [];
    let done = 0;
    for (const part of PARTS) {
      try {
        (await rpc('om_img_uses', { p_part: part })).forEach(([path, tool, place, grade]) => {
          const it = byName.get(path);
          if (!it) return;
          it.uses.push({ tool, place: placeText(tool, place), grade });
          it.grade = Math.min(it.grade, grade);
        });
      } catch (e) {
        failed.push(part);
      }
      if (onPart) onPart(++done, PARTS.length);
    }
    items.forEach(it => it.uses.sort((a, b) => a.grade - b.grade || a.place.localeCompare(b.place, 'ko')));
    addOwners(items);
    return failed;
  }
  /* 파일 이름 앞쪽에 시트 번호가 들어 있다(maker/p_번호_… · stands/번호_…) → 안 쓰게 된 그림도 누구의 것이었는지 알 수 있다 */
  const ownerKey = name => (/^(maker\/[a-z]+_|stands\/)[0-9a-z]{6,}(?=_)/.exec(name) || [''])[0];
  function addOwners(items) {
    const owner = new Map();
    items.forEach(it => {
      const use = it.grade === 1 && it.uses.find(u => u.tool !== 'room' && !hiddenPlace(u.place));
      if (use && ownerKey(it.name)) owner.set(ownerKey(it.name), use.place);
    });
    items.forEach(it => (it.owner = owner.get(ownerKey(it.name)) || ''));
  }

  /* ----- 4판 제작기: 문서 안에 담긴 그림(보기만) ----- */
  async function docsRead(kind, select) {
    const res = await DC.fetch(`${DC.BASE}/rest/v1/docs?kind=eq.${kind}&select=${select}`, {
      headers: { apikey: DC.KEY, Authorization: 'Bearer ' + DC.KEY }
    });
    if (!res.ok) throw new Error('4판 자료를 읽지 못했어요 (' + res.status + ')');
    return res.json();
  }
  function docItem(id, src, kind, label, place) {
    const size = Math.round(((src.length - src.indexOf(',') - 1) * 3) / 4);
    return {
      id,
      name: id,
      url: src,
      size,
      at: 0,
      kind,
      home: 'd4e',
      label,
      tab: '',
      trash: null,
      keep: '',
      inDoc: true,
      grade: 1,
      uses: [{ tool: 'd4e', place, grade: 1 }]
    };
  }
  const isPic = v => typeof v === 'string' && v.startsWith('data:image/');
  async function listD4e() {
    const cols = Object.keys(D4_CHAR);
    const [chars, mons, encs] = await Promise.all([
      docsRead('dnd4e_char', ['id', 'nm:data->>name', 'priv:data->priv', 'own:data->>ownerHash', ...cols.map(c => `${c}:data->>${c}`)].join(',')),
      docsRead(
        'dnd4e_mon',
        'id,nm:data->>n,' +
          Object.keys(D4_MON)
            .map(k => `${k}:data->>${k}`)
            .join(',')
      ),
      docsRead('dnd4e_enc', 'id,nm:data->>name,th:data->>th')
    ]);
    const out = [];
    const mine = (DC.signNow('d4e') || {}).hash;
    chars
      .filter(c => !c.priv || (mine && c.own === mine)) /* 「내 보관용」 시트는 내 것만 */
      .forEach(c =>
        cols
          .filter(k => isPic(c[k]))
          .forEach(k =>
            out.push(docItem(`char/${c.id}/${k}`, c[k], '캐릭터', `${c.nm || '이름 없음'} · ${D4_CHAR[k]}`, `캐릭터 · ${c.nm} · ${D4_CHAR[k]} 칸`))
          )
      );
    mons.forEach(m =>
      Object.keys(D4_MON)
        .filter(k => isPic(m[k]))
        .forEach(k => {
          const name = `${m.nm}${D4_MON[k] && ' · ' + D4_MON[k]}`;
          out.push(docItem(`mon/${m.id}${k === 'img' ? '' : '/' + k}`, m[k], '몬스터', name, '몬스터 · ' + name));
        })
    );
    encs
      .filter(e => isPic(e.th))
      .forEach(e => out.push(docItem('enc/' + e.id, e.th, '조우 맵(작은 그림)', e.nm || '이름 없는 조우', '조우 · ' + (e.nm || '이름 없는 조우'))));
    return out;
  }

  /* ----- 바꾸기 ----- */
  /* 지우지 않기: 이 DB 밖에서 쓰는 그림은 셀 수 없어 까닭을 손으로 적어 둔다. DB 도 이것을 사용처로 센다 */
  function markKeep(it, why) {
    it.keep = why;
    it.uses = it.uses.filter(u => u.tool !== 'out');
    if (why) it.uses.push({ tool: 'out', place: why, grade: 2 });
    it.grade = Math.min(4, ...it.uses.map(u => u.grade));
  }
  async function set(items, patch) {
    for (let i = 0; i < items.length; i += 1000) {
      await rpc('om_img_set', { p_names: items.slice(i, i + 1000).map(it => it.name), p_patch: patch });
    }
    items.forEach(it => {
      if ('label' in patch) it.label = patch.label;
      if ('tab' in patch) it.tab = patch.tab;
      if ('trash' in patch) it.trash = patch.trash ? now() : null;
      if ('keep' in patch) markKeep(it, patch.keep);
    });
  }
  async function removeFiles(names) {
    const res = await DC.fetch(FILES + '/oremas', {
      method: 'DELETE',
      headers: { 'apikey': DC.KEY, 'Authorization': 'Bearer ' + DC.KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: names })
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(body)) throw new Error('그림 저장소가 지우기를 거절했어요 (' + res.status + ')');
    return body.map(o => o.name);
  }
  /* 되돌릴 수 없다. 휴지통에 넣고 → DB 가 지금 다시 세어 허락한 것만 → 저장소에서 지운다. 지워진 이름을 돌려준다 */
  async function erase(items, onStep) {
    const gone = [];
    for (let i = 0; i < items.length; i += 200) {
      const some = items.slice(i, i + 200);
      const loose = some.filter(it => !it.trash);
      if (loose.length) await set(loose, { trash: true });
      const got = await rpc('om_img_ready', { p_names: some.map(it => it.name) });
      if (got.ok.length) gone.push(...(await removeFiles(got.ok)));
      if (onStep) onStep(Math.min(i + 200, items.length), items.length);
    }
    if (gone.length) await rpc('om_img_sweep');
    return gone;
  }
  async function put(stem, file) {
    const blob = await window.OM_STORE.shrinkUpload(file, 2048);
    const ext = ((blob.type || '').split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    const name = `${stem}_${Date.now().toString(36)}.${ext}`;
    const res = await DC.fetch(`${FILES}/oremas/${name}`, {
      method: 'POST',
      headers: {
        'apikey': DC.KEY,
        'Authorization': 'Bearer ' + DC.KEY,
        'Content-Type': blob.type || 'image/jpeg',
        'cache-control': 'max-age=31536000'
      },
      body: blob
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || '그림을 올리지 못했어요 (' + res.status + ')');
    return makeItem([name, blob.size, now()]);
  }
  /* 새 그림: 어느 시트에도 안 붙은 채로 「그 밖」에 들어간다. 주소를 복사해 쓴다 */
  async function upload(file) {
    const it = await put('misc/' + Math.random().toString(36).slice(2, 10), file);
    await set([it], { label: file.name.replace(/\.\w+$/, '').slice(0, 80) });
    return it;
  }
  /* 그림 바꾸기: 새 그림을 올리고 제작기 · 세션 노트 자료의 주소를 새것으로. 옛 파일은 그대로 남아 「이력에만」으로 내려간다 */
  async function swap(old, file) {
    const it = await put(old.name.replace(/(_[0-9a-z]{6,9})?\.\w+$/, ''), file);
    const moved = await rpc('om_img_swap', { p_old: old.name, p_new: it.name });
    Object.assign(it, { label: old.label, tab: old.tab });
    return { item: it, moved };
  }
  const isNew = it => now() - it.at < 7 * DAY;
  const tooNew = it => now() - it.at < DAY;

  return { TOOLS, KINDS, list, addUses, listD4e, set, erase, upload, swap, hiddenPlace, isNew, tooNew };
})();
