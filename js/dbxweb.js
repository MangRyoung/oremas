/* 12-25 망령 「도우미 안켜도 저기서 자체적으로 드롭박스 세팅해두고 쓸 수 있게는 못 해?」:
   PC 도우미 없이 브라우저가 드롭박스에 바로 올린다. 연결은 업로더 화면과 같은 길(App key + 로그인 코드 붙여넣기 · PKCE)이고,
   연결 정보는 이 브라우저(localStorage `om.dbxweb`)에만 둔다 — 저장소 · 서버 · 방 상태 어디에도 보내지 않는다.
   같은 사이트(mangryoung.github.io)의 웹툴 · 세션 노트 · 4판 제작기가 같이 쓰므로 브라우저마다 한 번만 연결하면 된다.
   유튜브에서 소리를 받는 일은 브라우저가 못 한다 — 그것만은 도우미(OM_DBXHELP)가 한다. 올린 결과 꼴은 도우미와 같다({ name, url, direct }). */
window.OM_DBXWEB = (() => {
  const API = 'https://api.dropboxapi.com';
  const CONTENT = 'https://content.dropboxapi.com';
  const AUTH = 'https://www.dropbox.com/oauth2/authorize';
  const SCOPE = 'account_info.read files.content.write files.content.read sharing.write sharing.read';
  /* 12-25 망령 「해둬 내 개인용 사이트니까」: 망령의 드롭박스 앱 App key 를 사이트에 넣어 둔다(붙여넣기 없이 로그인만). 비밀 값이 아니다 — 로그인 토큰은 여전히 브라우저에만 */
  const APP_KEY = 'w8unbsh1mw4f90g';
  const KEY = 'om.dbxweb';
  const PKCE = 'om.dbxweb.pkce';
  const MAX = 140 * 1024 * 1024;
  /* 드롭박스가 돌려주는 오류 글 → 알아듣는 말. 새 경우는 여기에 줄을 더한다 */
  const ERR_KO = [
    [/code.*(expired|doesn't exist|invalid)/i, '로그인 코드가 틀렸거나 시간이 지났어요 — 「로그인 창 열기」부터 다시 해 주세요'],
    [/invalid_grant|invalid_access_token|expired_access_token/, '드롭박스 로그인이 풀렸어요 — 「연결 끊기」 뒤 다시 연결해 주세요'],
    [/invalid_client|unknown.*client|Invalid client_id/i, '드롭박스 앱(App key)을 찾지 못했어요 — 앱이 지워졌거나 키가 바뀌었어요'],
    [/missing_scope|required scope/, '드롭박스 앱 권한이 모자라요 — 앱의 Permissions 에서 files · sharing 항목을 켜고 다시 연결해 주세요'],
    [/insufficient_space/, '드롭박스 용량이 모자라요']
  ];
  const koError = (status, text) => {
    const hit = ERR_KO.find(([re]) => re.test(text || ''));
    return hit ? hit[1] : '드롭박스 오류 ' + status;
  };

  function load() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch (e) {
      return null;
    }
  }
  const save = cfg => localStorage.setItem(KEY, JSON.stringify(cfg));
  const linked = () => !!(load() || {}).refreshToken;
  const folder = () => (load() || {}).folder || '';
  const account = () => (load() || {}).name || '';
  function setFolder(name) {
    const cfg = load();
    if (!cfg) return;
    cfg.folder = String(name || '')
      .trim()
      .replace(/^\/+|\/+$/g, '');
    save(cfg);
  }
  function unlink() {
    localStorage.removeItem(KEY);
    token = null;
  }

  const b64url = buf =>
    btoa(String.fromCharCode(...new Uint8Array(buf)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  /* 로그인 창 주소를 만든다. 드롭박스가 보여 주는 코드를 finish 에 넘긴다 */
  async function start() {
    const key = APP_KEY;
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    sessionStorage.setItem(PKCE, JSON.stringify({ appKey: key, verifier }));
    const q = {
      client_id: key,
      response_type: 'code',
      token_access_type: 'offline',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      scope: SCOPE
    };
    return AUTH + '?' + new URLSearchParams(q);
  }

  async function tokenCall(params) {
    let r;
    try {
      r = await fetch(API + '/oauth2/token', { method: 'POST', body: new URLSearchParams(params) });
    } catch (e) {
      throw new Error('드롭박스에 닿지 못했어요 — 인터넷 연결을 확인해 주세요');
    }
    const text = await r.text();
    if (!r.ok) throw new Error(koError(r.status, text));
    return JSON.parse(text);
  }

  async function finish(code) {
    const pk = JSON.parse(sessionStorage.getItem(PKCE) || 'null');
    if (!pk) throw new Error('「로그인 창 열기」를 먼저 눌러 주세요');
    const c = String(code || '').trim();
    if (!c) throw new Error('드롭박스가 보여 준 코드를 붙여 주세요');
    const d = await tokenCall({ code: c, grant_type: 'authorization_code', code_verifier: pk.verifier, client_id: pk.appKey });
    save({ appKey: pk.appKey, refreshToken: d.refresh_token, folder: folder(), name: '' });
    sessionStorage.removeItem(PKCE);
    token = { value: d.access_token, until: Date.now() + (d.expires_in - 60) * 1000 };
    try {
      const me = await rpc('/2/users/get_current_account', null);
      save(Object.assign(load(), { name: (me.name && me.name.display_name) || me.email || '' }));
    } catch (e) {}
  }

  let token = null;
  async function accessToken() {
    if (token && token.until > Date.now()) return token.value;
    const cfg = load();
    if (!cfg || !cfg.refreshToken) throw new Error('드롭박스에 연결돼 있지 않아요');
    const d = await tokenCall({ grant_type: 'refresh_token', refresh_token: cfg.refreshToken, client_id: cfg.appKey });
    token = { value: d.access_token, until: Date.now() + (d.expires_in - 60) * 1000 };
    return token.value;
  }

  async function rpc(path, arg) {
    const head = { Authorization: 'Bearer ' + (await accessToken()) };
    if (arg) head['Content-Type'] = 'application/json';
    const r = await fetch(API + path, { method: 'POST', headers: head, body: arg ? JSON.stringify(arg) : null });
    const text = await r.text();
    if (!r.ok) throw Object.assign(new Error(koError(r.status, text)), { status: r.status, text });
    return JSON.parse(text);
  }

  /* 머리글에 싣는 JSON 은 아스키만 — 한글 파일 이름을 \uXXXX 로 */
  const asciiJson = o => JSON.stringify(o).replace(/[\u007f-\uffff]/g, c => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4));
  const safeName = name =>
    String(name || '')
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
      .trim()
      .replace(/\.+$/, '') || 'file';

  /* 파일 하나를 올린다(진행률이 보이게 XHR) → 드롭박스의 파일 정보 */
  function put(file, bearer, onPct) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      const dir = folder();
      x.open('POST', CONTENT + '/2/files/upload');
      x.setRequestHeader('Authorization', 'Bearer ' + bearer);
      x.setRequestHeader('Content-Type', 'application/octet-stream');
      x.setRequestHeader(
        'Dropbox-API-Arg',
        asciiJson({ path: (dir ? '/' + dir : '') + '/' + safeName(file.name), mode: 'add', autorename: true, mute: false })
      );
      x.upload.onprogress = e => e.lengthComputable && onPct(Math.floor((100 * e.loaded) / Math.max(1, e.total)));
      x.onerror = () => reject(new Error('드롭박스에 닿지 못했어요 — 인터넷 연결을 확인해 주세요'));
      x.onload = () => (x.status === 200 ? resolve(JSON.parse(x.responseText)) : reject(new Error(koError(x.status, x.responseText))));
      x.send(file);
    });
  }

  async function shareLink(path) {
    try {
      return (await rpc('/2/sharing/create_shared_link_with_settings', { path })).url;
    } catch (e) {
      if (e.status !== 409 || !/shared_link_already_exists/.test(e.text || '')) throw e;
      const d = await rpc('/2/sharing/list_shared_links', { path, direct_only: true });
      if (!d.links || !d.links.length) throw e;
      return d.links[0].url;
    }
  }
  /* 도우미(uploader.ps1 Get-DirectLink)와 같은 꼴 */
  const directOf = url => (/dl=0/.test(url) ? url.replace('dl=0', 'dl=1') : url + (url.includes('?') ? '&' : '?') + 'dl=1');

  async function fromFile(file, onState) {
    if (file.size > MAX) throw new Error('140MB 를 넘는 파일은 PC 의 드롭박스 업로더로 올려 주세요');
    const say = onState || (() => {});
    say('드롭박스에 올리는 중…');
    const meta = await put(file, await accessToken(), pct => say('드롭박스에 올리는 중 ' + pct + '%…'));
    say('링크 만드는 중…');
    const url = await shareLink(meta.path_lower || meta.path_display);
    return { name: meta.name, url, direct: directOf(url) };
  }

  return { linked, folder, account, setFolder, unlink, start, finish, fromFile };
})();
