  /* ── 조각 01_approve.js — 관리자 패널 「가입 승인」 (요청 · 기록 · 현황 · 디스코드 알림) ── */
  /* 12-29 망령 (카드) 「승인한 뒤에만 들어오기」 + 「승인 기록은 나한테는 제대로 새로온거 알림오고 확인할 수 있게 해주고」 「정확한 요청/기록/현황」.
     서버 짝: supabase/patch_2026-12-29_가입승인.sql. 다른 도구를 보고 있을 때 뜨는 띠는 js/dcauth.js 의 「새 가입 알림」 */
  const APPROVE_WHAT = {
    ask: ['가입 요청', ''],
    in: ['승인 없이 가입', ''],
    ok: ['승인', 'seat'],
    no: ['거절', 'gm'],
    del: ['계정 지움', '']
  };
  const APPROVE_STATE = { wait: ['승인 기다림', 'gm'], no: ['거절함', ''], ok: ['승인됨', 'seat'] };
  /* 날짜와 시각을 분까지: 12/29 15:12 */
  const exactTime = s =>
    s
      ? new Date(s)
          .toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
          .replace('. ', '/')
          .replace('.', '')
      : '—';
  const approveBadgeHtml = ([label, look]) => `<span class="badge ${look}">${label}</span>`;
  const approveWho = x => `<b>${esc(x.name || x.uid)}</b><span class="mono small muted">@${esc(x.uid)}</span>`;

  async function approveBoard(t) {
    try {
      return await DBS().acct.okBoard(t);
    } catch (e) {
      return { wait: [], log: [], hook: false, err: acctErr(e) };
    }
  }
  /* 로비의 「관리자 패널」 단추: 기다리는 사람이 있으면 수를 붙이고, 누르면 「가입 승인」부터 연다 */
  async function approveBadge(btn) {
    const wait = await DBS()
      .acct.okWait(ACCT.tok())
      .catch(() => null);
    if (!wait || !wait.length) return;
    btn.insertAdjacentHTML('beforeend', ` <span class="admnew">가입 요청 ${wait.length}</span>`);
    btn.onclick = openApprove;
  }
  /* 알림에서 온 길(#approve): 주소에서 떼어 두어야 다음 알림에서도 다시 열린다 */
  function openApprove() {
    if (/approve/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    ADM.tab = 'ok';
    openAdmin();
  }

  function approveHtml(board, users) {
    return `<div class="adm admok">${board.err ? `<p class="lgmsg">${esc(board.err)}</p>` : ''}
   ${approveAskHtml(board.wait)}${approveLogHtml(board.log)}${approveNowHtml(board.wait, users)}${approveHookHtml(board.hook)}</div>`;
  }
  function approveAskHtml(wait) {
    const row = x =>
      `<li>${approveWho(x)}${x.dname ? `<span class="badge">디스코드 ${esc(x.dname)}</span>` : ''}<span class="when">${exactTime(x.at)} 가입 · ${esc(ago(new Date(x.at).getTime()))}</span><span class="sp"></span><button class="btn sm pri" data-okgo="${esc(x.uid)}">승인</button><button class="btn sm ghost danger" data-okno="${esc(x.uid)}">거절</button></li>`;
    return `<h3>요청 <small>${wait.length}명</small></h3>
   ${wait.length ? `<ul class="admu">${wait.map(row).join('')}</ul>` : '<p class="empty">승인을 기다리는 사람이 없다</p>'}
   <p class="pf-note">승인하기 전에는 방과 캠페인을 구경만 하고, 제작기 자료도 저장하지 못한다. 거절해도 계정은 남아서 「현황」에서 다시 승인할 수 있다.</p>`;
  }
  function approveLogHtml(log) {
    const row = x =>
      `<li><span class="when">${exactTime(x.at)}</span>${approveBadgeHtml(APPROVE_WHAT[x.what])}${approveWho(x)}${x.dname ? `<span class="small muted">디스코드 ${esc(x.dname)}</span>` : ''}<span class="sp"></span>${x.by_name ? `<span class="small muted">처리 ${esc(x.by_name)}</span>` : ''}</li>`;
    return `<h3>기록 <small>최근 200건</small></h3>
   ${log.length ? `<ul class="admu">${log.map(row).join('')}</ul>` : '<p class="empty">아직 기록이 없다 — 12월 29일 뒤의 가입 · 승인 · 거절부터 남는다</p>'}`;
  }
  function approveNowHtml(wait, users) {
    const state = u => (u.ok !== false ? 'ok' : wait.some(x => x.uid === u.uid) ? 'wait' : 'no');
    const order = ['wait', 'no', 'ok'];
    const count = k => users.filter(u => state(u) === k).length;
    const list = users.slice().sort((a, b) => order.indexOf(state(a)) - order.indexOf(state(b)));
    const row = u =>
      `<li>${approveBadgeHtml(APPROVE_STATE[state(u)])}${approveWho(u)}${u.admin ? '<span class="badge gm">관리자</span>' : ''}${dcBadge(u)}<span class="sp"></span><span class="when">가입 ${exactTime(u.created_at)} · 접속 ${esc(u.last_at ? ago(new Date(u.last_at).getTime()) : '—')} · 방 ${(u.rooms || []).length}개</span>${state(u) === 'no' ? `<button class="btn xs" data-okgo="${esc(u.uid)}">승인</button>` : ''}<button class="btn xs ghost" data-okuser="${esc(u.uid)}">권한</button></li>`;
    return `<h3>현황 <small>승인됨 ${count('ok')} · 기다림 ${count('wait')} · 거절함 ${count('no')}</small></h3><ul class="admu">${list.map(row).join('')}</ul>`;
  }
  function approveHookHtml(on) {
    return `<h3>디스코드 알림 <small>${on ? '켜짐' : '꺼짐'}</small></h3>
   ${
     on
       ? '<div class="row"><span class="small muted">새 가입 요청이 오면 이어 둔 채널에도 글이 올라온다.</span><span class="sp"></span><button class="btn sm ghost" id="okHookOff">끄기</button></div>'
       : `<form class="row" id="okHookForm"><input type="password" id="okHookUrl" autocomplete="off" placeholder="https://discord.com/api/webhooks/…" aria-label="디스코드 웹후크 주소"><button class="btn sm pri">잇기</button></form>
   <p class="pf-note">나만 보는 채널의 「채널 편집 → 연동 → 웹후크 → 새 웹후크 → 웹후크 URL 복사」를 붙여 넣는다. 이으면 시험 글이 하나 올라간다. 휴대폰 알림은 그 채널의 디스코드 알림을 따른다.</p>`
   }`;
  }

  function bindApprove(m, t, users, run) {
    const nameOf = uid => (users.find(u => u.uid === uid) || {}).name || uid;
    const each = (key, f) => m.querySelectorAll(`[data-${key}]`).forEach(b => (b.onclick = () => f(b.dataset[key])));
    each('okgo', uid => run(() => DBS().acct.adminOk(t, uid, true), `승인했다 — ${nameOf(uid)}`));
    each('okno', uid => {
      if (confirm(`${nameOf(uid)} (@${uid}) 의 가입을 거절할까? 계정은 남고, 「현황」에서 다시 승인할 수 있다.`))
        run(() => DBS().acct.adminOk(t, uid, false), `거절했다 — ${nameOf(uid)}`);
    });
    each('okuser', uid => {
      ADM.sel = uid;
      ADM.tab = 'users';
      openAdmin();
    });
    const off = $('#okHookOff', m);
    if (off) off.onclick = () => run(() => DBS().acct.okHook(t, ''), '디스코드 알림을 껐다');
    const form = $('#okHookForm', m);
    if (form)
      form.onsubmit = e => {
        e.preventDefault();
        run(() => linkHook(t, $('#okHookUrl', m).value.trim()));
      };
  }
  /* 웹후크를 잇고 시험 글이 정말 갔는지 본다(서버가 보내므로 답이 몇 초 뒤에 온다). 못 갔으면 도로 끈다 */
  async function linkHook(t, url) {
    if (!url) throw new Error('웹후크 주소를 붙여 넣어 줘');
    await DBS().acct.okHook(t, url);
    toast('시험 글을 보내는 중…');
    let code = null;
    for (let i = 0; i < 8 && code == null; i++) {
      await new Promise(r => setTimeout(r, 1200));
      code = await DBS().acct.okHookSent(t);
    }
    if (code >= 200 && code < 300) return toast('이었다 — 디스코드에 시험 글이 올라갔다');
    if (code == null) return toast('이었는데 디스코드의 답이 늦다 — 채널에 시험 글이 올라왔는지 봐 줘');
    await DBS().acct.okHook(t, '');
    throw new Error(`디스코드가 받지 않았다 (${code || '시간 넘김'}) — 주소를 다시 확인해 줘`);
  }
