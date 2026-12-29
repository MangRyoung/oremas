/* ---------- login/ 페이지: 디스코드에 다녀와 로그인을 끝낸다 (12-29) ----------
   ① ?go=1 로 열리면 확인 값을 이 브라우저에 적어 두고 디스코드로 보낸다 → ② 디스코드가 ?code= 를 붙여 돌려보내면 서버(Edge Function discord-login)가
   누구인지 확인해 입장권을 준다 → ③ 이어 둔 계정이면 바로 들어가고, 처음이면 쓰던 계정을 잇거나 새로 만든다 → ④ 왔던 화면으로.
   단추와 계정 읽기는 js/dcauth.js(OM_DC), DB 함수는 supabase/patch_2026-12-29_디스코드로그인.sql */
'use strict';
(() => {
  const D = window.OM_DC;
  const FLOW = 'om_dc_flow';
  const FLOW_MS = 15 * 60 * 1000;
  const box = document.getElementById('box');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' })[c]);
  const randomText = n => b64(crypto.getRandomValues(new Uint8Array(n)));

  /* 돌아갈 곳은 우리 주소 안에서만 */
  function safeBack(back) {
    try {
      const u = new URL(back || '', location.origin);
      return back && u.origin === location.origin ? u.pathname + u.search + u.hash : '';
    } catch (e) {
      return '';
    }
  }
  function takeFlow() {
    let f = null;
    try {
      f = JSON.parse(localStorage.getItem(FLOW) || 'null');
    } catch (e) {}
    localStorage.removeItem(FLOW);
    return f && Date.now() - f.at < FLOW_MS ? f : null;
  }

  /* ----- 화면 ----- */
  function show(title, body) {
    box.innerHTML = `<h1>${esc(title)}</h1>${body || ''}<p class="err" id="err" role="alert" hidden></p>`;
    return box;
  }
  function fail(e) {
    const el = document.getElementById('err');
    el.textContent = String((e && e.message) || e);
    el.hidden = false;
  }
  /* 단추를 누르는 동안 다시 못 누르게, 실패하면 까닭을 적는다 */
  function press(el, job) {
    el.addEventListener(el.tagName === 'FORM' ? 'submit' : 'click', async e => {
      e.preventDefault();
      const buttons = [...box.querySelectorAll('button')];
      buttons.forEach(b => (b.disabled = true));
      try {
        await job();
      } catch (x) {
        buttons.forEach(b => (b.disabled = false));
        fail(x);
      }
    });
  }
  function showRetry(title, text, flow) {
    show(title, `<p>${esc(text)}</p>`);
    const back = (flow && flow.back) || '/oremas/';
    box.append(D.button('디스코드로 다시 해 보기', () => begin({ back, keep: !flow || flow.keep, link: !!(flow && flow.link) }).catch(fail), true));
    box.insertAdjacentHTML('beforeend', `<p class="more"><a href="${esc(back)}">돌아가기</a></p>`);
  }

  /* ----- ① 디스코드로 ----- */
  async function begin(o) {
    const c = await D.conf();
    if (!c.client) {
      show('아직 준비 중이에요', '<p>디스코드 로그인은 아직 켜지 않았어요. 지금은 아이디와 비밀번호로 들어와 주세요.</p>');
      box.insertAdjacentHTML('beforeend', '<p class="more"><a href="/oremas/">웹툴로 가기</a></p>');
      return;
    }
    const verifier = randomText(48),
      state = randomText(24);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    localStorage.setItem(FLOW, JSON.stringify({ state, verifier, back: o.back, keep: o.keep, link: o.link, at: Date.now() }));
    const q = new URLSearchParams({
      client_id: c.client,
      response_type: 'code',
      redirect_uri: c.redirect,
      scope: 'identify',
      state,
      code_challenge: b64(hash),
      code_challenge_method: 'S256',
      prompt: 'none'
    });
    location.replace('https://discord.com/oauth2/authorize?' + q);
  }

  /* ----- ② 돌아옴 ----- */
  async function exchange(code, verifier) {
    const res = await fetch(D.BASE + '/functions/v1/discord-login', {
      method: 'POST',
      headers: { apikey: D.KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, verifier })
    });
    const got = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(got.error || '서버가 답하지 않아요 (' + res.status + ')');
    return got;
  }
  async function comeBack(q) {
    const flow = takeFlow();
    if (q.get('error')) {
      const no = q.get('error') === 'access_denied';
      return showRetry(no ? '로그인을 취소했어요' : '디스코드에서 멈췄어요', no ? '다시 하려면 아래 단추를 눌러 주세요.' : q.get('error'), flow);
    }
    if (!flow || flow.state !== q.get('state')) {
      return showRetry(
        '처음부터 다시 해 주세요',
        '로그인을 시작한 브라우저가 아니거나 시간이 너무 지났어요. 이 브라우저에서 한 번 더 누르면 돼요.',
        flow
      );
    }
    show('확인하고 있어요', '<p>디스코드에서 온 것을 확인하는 중이에요.</p>');
    try {
      const got = await exchange(q.get('code'), flow.verifier);
      if (flow.link && D.token()) return await linkHere(got, flow);
      if (got.accounts.length === 1) return await enter(got, got.accounts[0], flow);
      if (got.accounts.length) return choose(got, flow);
      return await firstTime(got, flow);
    } catch (e) {
      showRetry('로그인하지 못했어요', String(e.message || e), flow);
    }
  }

  /* ----- ③ 계정 정하기 ----- */
  /* 「내 계정」의 기기 목록에 보일 이름 */
  const device = () =>
    [
      (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform,
      /Mobi/i.test(navigator.userAgent) ? '모바일' : 'PC',
      '디스코드'
    ]
      .filter(Boolean)
      .join(' · ');

  /* 관리자 계정은 비밀번호까지 맞아야 들어간다(12-29 망령 「최소한의 보안조치」: 디스코드가 털려도 관리자 자리는 안 넘어가게) */
  async function enter(got, acct, flow) {
    if (acct.admin) return askPw(got, acct, flow);
    await finish(await D.rpc('om_dc_login', { p_ticket: got.ticket, p_uid: acct.uid, p_device: device(), p_pw: null }), flow);
  }
  function askPw(got, acct, flow) {
    show(
      '비밀번호도 확인할게요',
      `<p>「${esc(acct.name)}」 은 관리자 계정이라, 디스코드가 털렸을 때를 대비해 비밀번호를 한 번 더 물어봐요.</p><form id="pwForm"><input type="hidden" name="username" autocomplete="username" value="${esc(acct.uid)}"><label>웹툴 비밀번호<input id="adminPw" type="password" autocomplete="current-password" required></label><button class="pri">들어가기</button></form>`
    );
    document.getElementById('adminPw').focus();
    press(document.getElementById('pwForm'), async () => {
      const pw = document.getElementById('adminPw').value;
      const tok = await D.rpc('om_dc_login', { p_ticket: got.ticket, p_uid: acct.uid, p_device: device(), p_pw: pw });
      if (!tok) throw new Error('비밀번호가 맞지 않아요. 다섯 번 틀리면 처음부터 다시 해야 해요.');
      await finish(tok, flow);
    });
  }
  async function linkHere(got, flow) {
    await D.rpc('om_dc_link', { p_token: D.token(), p_ticket: got.ticket });
    leave('이었어요', '다음부터는 디스코드로 들어오면 돼요.', flow);
  }
  function choose(got, flow) {
    show(
      '어느 계정으로 들어갈까요?',
      `<p>${esc(got.name)} 디스코드에 이어 둔 계정이에요.</p><div class="list">${got.accounts
        .map(
          a =>
            `<button type="button" data-uid="${esc(a.uid)}"><b>${esc(a.name)}</b><small>@${esc(a.uid)}${a.admin ? ' · 관리자' : ''}</small></button>`
        )
        .join('')}</div>`
    );
    box.querySelectorAll('[data-uid]').forEach(b =>
      press(b, () =>
        enter(
          got,
          got.accounts.find(a => a.uid === b.dataset.uid),
          flow
        )
      )
    );
    addLinkForm(got, flow, '다른 계정도 잇기');
  }
  /* 이은 계정이 없을 때: 지금 로그인해 있는 계정이 있으면 그것부터 권한다 */
  async function firstTime(got, flow) {
    const now = await D.me().catch(() => null);
    show(
      '반가워요, ' + got.name + ' 님',
      '<p>이 디스코드로는 처음이에요. <b>웹툴이나 노트에서 쓰던 계정이 있으면 꼭 이어 주세요.</b> 방 자리와 권한이 그대로 따라와요.</p>'
    );
    if (now && !now.linked) {
      box.insertAdjacentHTML('beforeend', `<button type="button" class="pri" id="here">지금 들어와 있는 「${esc(now.name)}」 계정에 잇기</button>`);
      press(document.getElementById('here'), () => linkHere(got, flow));
    }
    addLinkForm(got, flow, '쓰던 계정 잇기', !(now && !now.linked));
    box.insertAdjacentHTML(
      'beforeend',
      `<details id="fresh"><summary>계정이 없어요. 새로 만들기</summary><form><label>보일 이름<input id="newName" maxlength="30" value="${esc(got.name)}"></label><button class="pri">새 계정으로 시작</button></form></details>`
    );
    press(box.querySelector('#fresh form'), async () => {
      const name = document.getElementById('newName').value;
      await finish(await D.rpc('om_dc_signup', { p_ticket: got.ticket, p_name: name, p_device: device() }), flow);
    });
  }
  function addLinkForm(got, flow, title, open) {
    box.insertAdjacentHTML(
      'beforeend',
      `<details id="link" ${open ? 'open' : ''}><summary>${esc(title)}</summary><form><label>아이디<input id="oldId" autocomplete="username" autocapitalize="off" spellcheck="false" required></label><label>비밀번호<input id="oldPw" type="password" autocomplete="current-password" required></label><button class="pri">잇고 들어가기</button></form></details>`
    );
    press(box.querySelector('#link form'), async () => {
      const id = document.getElementById('oldId').value,
        pw = document.getElementById('oldPw').value;
      const tok = await D.rpc('om_dc_link_pw', { p_ticket: got.ticket, p_id: id, p_pw: pw, p_device: device() });
      if (!tok) throw new Error('아이디나 비밀번호가 맞지 않아요. 잊었으면 관리자에게 비밀번호를 새로 받아 주세요.');
      await finish(tok, flow);
    });
  }

  /* ----- ④ 왔던 화면으로 ----- */
  async function finish(tok, flow) {
    const m = await D.rpc('om_dc_me', { p_token: tok });
    /* 한 번에 적는다 — 다른 탭은 적히는 순간 이 값을 읽어 간다 */
    D.setAcct({ token: tok, uid: m.uid, name: m.name, admin: !!m.admin }, flow.keep);
    leave('들어왔어요', `${m.name} 님으로 로그인했어요.`, flow);
  }
  function leave(title, text, flow) {
    if (flow.back) {
      show(title, `<p>${esc(text)} 보던 화면으로 돌아가고 있어요.</p>`);
      location.replace(flow.back);
      return;
    }
    show(title, `<p>${esc(text)} 이 탭은 닫고 보던 화면으로 돌아가면 돼요.</p>`);
    window.close();
  }

  function main() {
    const q = new URLSearchParams(location.search);
    history.replaceState(null, '', location.pathname);
    if (q.get('code') || q.get('error')) return comeBack(q);
    const o = { back: safeBack(q.get('back')), keep: q.get('keep') !== '0', link: q.get('link') === '1' };
    if (q.get('go')) return begin(o);
    return showRetry('디스코드로 로그인', '웹툴 · 세션 노트 · 제작기에서 같이 쓰는 계정이에요.', null);
  }
  Promise.resolve(main()).catch(e => showRetry('로그인하지 못했어요', String(e.message || e), null));
})();
