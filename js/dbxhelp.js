/* 11-28 망령 「드롭박스 업로더 … 웹툴에 곧바로 연계」 · 「(유튜브는) 도우미 켜져 있으면 바로」:
   GM 의 PC 에서 도는 「드롭박스 업로더」 도우미(http://localhost:5078 · uploader.ps1 4판부터)를 부르는 한 곳.
   도우미가 유튜브를 받거나 파일을 받아 드롭박스에 올리고 링크를 돌려준다 — 드롭박스 연결 정보는 도우미 밖으로 나오지 않는다.
   도우미가 꺼져 있으면 info() 가 null · 나머지는 알아듣는 말로 오류를 던진다. */
window.OM_DBXHELP = (() => {
  // 도우미가 띄운 업로더 화면(같은 주소)에서는 제 주소로 부른다
  const HERE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.port === '5078';
  const BASE = HERE ? '' : 'http://localhost:5078';
  const OFF = '드롭박스 업로더가 꺼져 있다 — PC 에서 「드롭박스 업로더.bat」을 켠 뒤 다시';
  const BLOCKED = '브라우저가 이 PC 의 업로더를 부르지 못하게 막아 뒀다 — 주소창 왼쪽 아이콘에서 「로컬 네트워크」(기기의 앱) 접근을 허용으로';
  const YT_RE = /^https?:\/\/(?:[\w-]+\.)?(?:youtube\.com|youtu\.be)\//i;
  const isYoutube = u => YT_RE.test(String(u || '').trim());

  async function call(path, opt, ms) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms || 8000);
    try {
      const r = await fetch(BASE + path, Object.assign({ headers: { 'X-Uploader': '1' }, signal: ctl.signal }, opt || {}));
      const j = await r.json().catch(() => ({}));
      if (!r.ok)
        throw new Error(j.error || (r.status === 403 ? '드롭박스 업로더가 옛 판이다 — 새 판(4판)으로 바꿔야 한다' : '도우미 오류 ' + r.status));
      return j;
    } catch (e) {
      if (e.name === 'AbortError' || e instanceof TypeError) throw new Error(OFF);
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /* 12-22: 크롬(142판쯤부터)은 사이트가 이 PC 의 도우미(localhost)를 처음 부를 때 허락을 묻는다. 그 권한의 상태 — 'prompt' · 'denied' · 'granted', 모르면 '' */
  const PERMS = ['loopback-network', 'local-network-access'];
  async function localPerm() {
    for (const name of PERMS) {
      try {
        return (await navigator.permissions.query({ name })).state;
      } catch (e) {}
    }
    return '';
  }

  /* 켜져 있는가 · 드롭박스에 연결돼 있는가. 꺼져 있으면 null. 브라우저가 허락을 묻는 중이면 답할 때까지 기다린다 */
  async function info() {
    const wait = (await localPerm()) === 'prompt' ? 60000 : 1500;
    try {
      return await call('/api/info', null, wait);
    } catch (e) {
      return null;
    }
  }

  const STATE_KO = { starting: '준비 중', download: '유튜브에서 받는 중', upload: '드롭박스에 올리는 중' };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* 시작한 작업을 끝날 때까지 지켜본다 → { name, url(공유 링크), direct } */
  async function follow(id, onState) {
    for (;;) {
      await wait(700);
      const st = await call('/api/job?id=' + id);
      if (st.state === 'done') return st;
      if (st.state === 'error') throw new Error(st.message || '받지 못했다');
      if (onState) onState((STATE_KO[st.state] || '하는 중') + (st.pct != null ? ' ' + st.pct + '%' : '') + '…');
    }
  }

  async function ready() {
    const i = await info();
    if (!i && (await localPerm()) === 'denied') throw new Error(BLOCKED);
    if (!i) throw new Error(OFF);
    if (!i.connected) throw new Error('드롭박스 업로더가 드롭박스에 연결돼 있지 않다 — 업로더 화면에서 먼저 연결');
  }

  async function fromUrl(url, onState) {
    await ready();
    const { id } = await call('/api/link', {
      method: 'POST',
      headers: { 'X-Uploader': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    return follow(id, onState);
  }

  async function fromFile(file, onState) {
    await ready();
    if (onState) onState('도우미에게 보내는 중…');
    const { id } = await call('/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', body: file }, 120000);
    return follow(id, onState);
  }

  /* 파일 이름 → 곡 제목 (확장자 뗀 것) */
  const titleOf = name => String(name || '').replace(/\.[A-Za-z0-9]{2,5}$/, '');

  /* 12-28 망령 「정밀 모델을 … 연동된 폴더 어딘가에 넣어서 한번에 찾게 하지?」: 도우미 폴더의 「모델」 에 둔 배경 지우기 모델(도우미 7판부터, 쓰는 곳은 js/model_keep.js).
     묻지 않은 허락 창이 뜨지 않게, 브라우저가 이 PC 의 도우미를 부르도록 이미 허락해 둔 때만 부른다. 꺼져 있거나 옛 판이면 조용히 null · false */
  async function modelCall(name, more, opt) {
    if (!HERE && !['granted', ''].includes(await localPerm())) return null;
    const url = BASE + '/api/model?name=' + encodeURIComponent(name) + (more || '');
    const r = await fetch(url, Object.assign({ headers: { 'X-Uploader': '1' } }, opt || {})).catch(() => null);
    return r && r.ok ? r : null;
  }
  const model = name => modelCall(name);
  async function keepModel(name, blob) {
    // 크기를 물어 답이 없으면 옛 판(6판까지)이거나 꺼진 것 — 옛 판은 큰 본문을 글로 읽으려 드니 보내지 않는다
    const has = await modelCall(name, '&head=1');
    if (!has) return false;
    if ((await has.json().catch(() => ({}))).size === blob.size) return true;
    return !!(await modelCall(name, '&size=' + blob.size, { method: 'POST', body: blob }));
  }

  return { isYoutube, info, fromUrl, fromFile, titleOf, model, keepModel };
})();
