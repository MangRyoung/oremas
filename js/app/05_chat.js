  /* ── 조각 05_chat.js — 대사 · 지문 판정 · 채팅 · 기록 ── */
  /* ---------- 대사 / 지문 판정 ----------
   새 규칙(nf:1 이 붙은 줄): 그냥 치면 지문, "…" “…” 「…」 『…』 로 감싸면 대사. *…* 도 여전히 지문.
   12-23 망령 「' ' 로 치면 생각 말풍선」: '…' ‘…’ 로 감싸도 대사(생각 말풍선 — 모양은 rp_ui 02_tone). 안에 든 don't 같은 글자 사이 ' 는 괜찮다
   옛 줄(nf 없음): 예전처럼 *…* 만 지문, 나머지는 대사 (따옴표가 없으면 무대에서 붙여 준다) */
  const THOUGHT = /^['‘](?:[^'‘’\n]|(?<=[A-Za-z])['’](?=[A-Za-z]))+['’]$/;
  function lineFmt(d) {
    d = d || {};
    const raw = String(d.t || '');
    const t = raw.trim();
    const m = t.match(/^\*(.+)\*$/s);
    if (m) return { narr: true, text: m[1] };
    if (/^["“「『].*["”」』]$/s.test(t) || THOUGHT.test(t)) return { narr: false, text: t, q: true };
    if (d.nf) return { narr: true, text: raw };
    return { narr: false, text: raw, q: false };
  }
  window.OM_LINE = lineFmt;
  window.OM_THOUGHT = THOUGHT;
  /* 12-23 말풍선 모양(rp_ui 02_tone): 옆 채팅 줄에도 같은 모양 이름표를 붙인다 */
  function toneClassOf(d) {
    const R = window.OM_RP_UI;
    const tone = R && R.toneOf ? R.toneOf(d) : '';
    return tone ? ' tone-' + tone : '';
  }
  /* 12-07 망령(PL 의견) 「지문 중간에 따옴표 넣은 부분만 진하고 똑바로」: 지문으로 보이는 줄 안의 "…" “…” 는 굵게 · 똑바로(.nq).
    새로 보내는 줄은 rp_ui splitMixed 가 지문 · 대사로 나누고, 나뉘지 않은 줄(예전 줄 · 「"…"라고 말했다」)은 여기서 눈에 띄게 */
  const NARR_Q = /("[^"\n]+"|“[^”\n]+”)/;
  function narrQ(text, escFn = esc) {
    return String(text)
      .split(NARR_Q)
      .map((part, i) => (i % 2 ? `<b class="nq">${escFn(part)}</b>` : escFn(part)))
      .join('');
  }
  window.OM_NARRQ = narrQ;
  /* ---------- 채팅 ---------- */
  /* 세션 / 잡담 대화창: 잡담 탭에서 보낸 말은 data.ch='ooc' 로 남고 세션 탭 · 무대 · 로그 정리기의 세션 로그에서 빠진다 (정리기에서는 OOC) */
  const CHAN = {
    cur: (() => {
      try {
        return localStorage.getItem('om_chan') === 'o' ? 'o' : 's';
      } catch (e) {
        return 's';
      }
    })(),
    seen: { s: 0, o: 0 }
  };
  const isOoc = r => !!(r && r.data && r.data.ch === 'ooc');
  /* 12-21 톡 탭(js/talk_tabs.js): 세션 · 잡담 탭을 누르면 톡 탭에서 나가고, 탭 줄을 다시 그릴 때(quiet)는 보던 톡 탭을 지킨다 */
  function setChan(ch, quiet) {
    if (!quiet && window.OM_TALK) window.OM_TALK.leave();
    CHAN.cur = ch === 'o' ? 'o' : 's';
    try {
      localStorage.setItem('om_chan', CHAN.cur);
    } catch (e) {}
    const tb = $('#ctabs');
    if (tb) tb.querySelectorAll('[data-ch]').forEach(b => b.classList.toggle('on', b.dataset.ch === CHAN.cur));
    const inp = $('#chatIn');
    if (inp && ST.role) inp.placeholder = CHAN.cur === 'o' ? '잡담 · 세션 로그에 남지 않는다' : '메시지 · /r 1d100 · /w 이름 메시지';
    const side = $('#side');
    if (side) side.classList.toggle('ooc', CHAN.cur === 'o');
    if (window.OM_TALK) window.OM_TALK.mount();
    if (!quiet) {
      LOGNEW = false;
      renderLog('force');
    }
  } /* 탭을 바꾸면 다른 글이니 맨 아래부터 */
  function chanDots() {
    const tb = $('#ctabs');
    if (!tb) return;
    const last = { s: 0, o: 0 };
    for (const r of ST.log) {
      if (r.kind !== 'chat' && r.kind !== 'dice') continue;
      if (r.data && (r.data.sms || r.data.bat)) continue;
      const c = isOoc(r) ? 'o' : 's';
      last[c] = Math.max(last[c], r.id);
    }
    if (CHAN.room !== ST.room) {
      CHAN.room = ST.room;
      CHAN.seen = { s: last.s, o: last.o };
    } /* 방에 들어올 때까지의 줄은 읽은 것으로 */
    const seenWas = CHAN.seen[CHAN.cur];
    CHAN.seen[CHAN.cur] = Math.max(CHAN.seen[CHAN.cur], last[CHAN.cur]);
    const inTalk = !!(window.OM_TALK && window.OM_TALK.cur());
    if (inTalk) CHAN.seen[CHAN.cur] = seenWas;
    tb.querySelectorAll('[data-ch]').forEach(b =>
      b.classList.toggle('new', (inTalk || b.dataset.ch !== CHAN.cur) && last[b.dataset.ch] > CHAN.seen[b.dataset.ch])
    );
  }
  /* 01-03 망령 「여기에 배틀맵에선 현재턴인 포켓몬으로 바로 전환하는 버튼 추가해줘」: 배틀 탭에서 지금 차례인 포켓몬의 화자 키 (없으면 빈 글) */
  function turnSpkKey() {
    const B = window.OM_BATTLE_UI;
    const m = VIEW === 'battle' && B && B.turnMon ? B.turnMon(ST.state.battle || {}) : null;
    return m ? 'pm:' + (m.rid || m.id) : '';
  }
  function paintTurnSpk(key) {
    const btn = $('#chatTurn');
    btn.hidden = !key;
    if (!key) return;
    const c = window.OM_RP_UI.charOf(key);
    const on = ST.chatAs === key;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on);
    btn.title = on ? `지금 차례 「${c.name}」 — 말하는 중 (누르면 원래 화자로)` : `지금 차례 「${c.name}」 — 눌러서 이 포켓몬으로 말하기`;
    btn.innerHTML = `<i style="${c.img ? `background-image:url('${cssu(c.img)}')` : ''}"></i><span>차례</span>`;
  }
  /* GM 채팅 화자: RP 무대의 화자 목록(GM · NPC · PC · 포켓몬)을 그대로 쓴다. 열 때마다 목록을 새로 채운다 */
  function bindChatAs() {
    const s = $('#chatAs');
    if (!s) return;
    const R = () => window.OM_RP_UI;
    /* 10-25 망령: select 대신 화자 고르기 창 (RP 입력줄과 같은 창). 좌석은 내 트레이너 · 내 포켓몬 */
    const okKey = k => {
      if (!k) return false;
      if (ST.role === 'gm') return k === 'gm' || !!(R() && R().charOf && R().charOf(k));
      if (k === 'me') return true;
      if (k.startsWith('pm:')) {
        const m = ((ST.state.roster || {}).mons || {})[k.slice(3)];
        return !!(m && m.tid === ST.seat);
      }
      return false;
    };
    const def = ST.role === 'gm' ? 'gm' : 'me';
    if (!okKey(ST.chatAs)) ST.chatAs = def;
    const fill = () => {
      if (!okKey(ST.chatAs)) ST.chatAs = def;
      if (R() && R().spkBtnFill) R().spkBtnFill(s, ST.chatAs);
      if (window.OM_TALK && window.OM_TALK.paintWho) window.OM_TALK.paintWho();
      const turn = turnSpkKey();
      paintTurnSpk(okKey(turn) ? turn : '');
    };
    const speak = k => {
      ST.chatAs = k;
      if (R().pushRecent) R().pushRecent(k);
      fill();
      document.querySelectorAll('[data-bspk-k]').forEach(b => b.classList.toggle('on', b.dataset.bspkK === k));
      const i = $('#chatIn');
      if (i) i.focus();
    };
    $('#chatTurn').onclick = () => {
      const turn = turnSpkKey();
      if (okKey(turn)) speak(ST.chatAs === turn ? def : turn);
    };
    fill();
    s._fill = fill;
    s.onclick = () => {
      if (!R() || !R().openSpkPick) return;
      R().openSpkPick(s, {
        cur: ST.chatAs || def,
        onPick: speak
      });
    };
  }
  /* ---------- 채팅 설정 (10-21 망령): 글자 크기 · 프로필 크기는 내 화면만, 내 글자색 · 닉네임 색 · 말풍선 색은 보내는 줄에 실려 모두에게 ---------- */
  const HEX = v => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : '');
  function chatSty() {
    try {
      const o = JSON.parse(localStorage.getItem('om_chatsty') || '{}');
      const x = {};
      for (const k of ['tc', 'nc', 'bc']) if (HEX(o[k])) x[k] = o[k];
      return x;
    } catch (e) {
      return {};
    }
  }
  function styAttr(d) {
    const y = d && d.sty;
    if (!y) return { bub: '', who: '' };
    const tc = HEX(y.tc),
      nc = HEX(y.nc),
      bc = HEX(y.bc);
    return { bub: (tc ? `color:${tc};` : '') + (bc ? `background:${bc};` : ''), who: nc ? `color:${nc};border-left-color:${nc};` : '' };
  }
  /* 12-21 망령 「폰 알림 꺼둘 수도 있긴 해야겠다. 위쪽에다가 알림 관련, 스탠딩설정 관련 ui 띄우는 버튼」:
     채팅창 머리 줄의 🔔 · 🧍 — 환경 설정(OM_PREFS)의 그 구역만 작은 창으로 연다. 문자 알림을 끄면 종이 🔕 로 바뀐다 */
  function bindQuickPrefs() {
    const bell = $('#quickAlarm');
    const paintBell = () => {
      const on = !!alarm().sms;
      bell.classList.toggle('off', !on);
      bell.firstChild.textContent = on ? '🔔' : '🔕';
    };
    if (bell)
      bell.onclick = () => {
        if (!window.OM_PREFS) return toast('설정을 불러오지 못했다');
        window.OM_PREFS.openQuick('alarm');
        const md = $('.pf-quick');
        if (md) md.addEventListener('change', paintBell);
      };
    /* 01-02 망령 「전부 다 해」: 배틀 화면에서도 안 읽은 문자 수가 보이게 — RP 에는 제 휴대폰 단추가 있어 감춘다(renderScene) */
    const phone = $('#quickPhone');
    if (phone) phone.onclick = openPhone;
    const stand = $('#quickStand');
    if (stand) stand.onclick = () => (window.OM_PREFS ? window.OM_PREFS.openQuick('stand') : toast('설정을 불러오지 못했다'));
  }
  function openChatPrefs() {
    const y = chatSty();
    const md = openModal(`<div class="mhead"><h2>채팅 설정</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
 <div class="cpf"><div class="sec">내 화면</div>
  <label>글자 크기 <input type="range" id="cp_fs" min="11" max="22" step="1" value="${UI.chat}"><b id="cp_fs_v">${UI.chat}px</b></label>
  <label>프로필 크기 <input type="range" id="cp_av" min="24" max="72" step="2" value="${UI.av || 40}"><b id="cp_av_v">${UI.av || 40}px</b></label>
  <div class="sec">내 말 (모두에게 보인다 · 이제부터 보내는 줄에)</div>
  ${[
    ['tc', '글자색', '#111111'],
    ['nc', '닉네임 색', '#ffffff'],
    ['bc', '말풍선 색', '#ffffff']
  ]
    .map(
      ([k, l, dv]) =>
        `<label>${l} <input type="color" id="cp_${k}" value="${y[k] || dv}"><label class="small"><input type="checkbox" id="cp_${k}_on" ${y[k] ? 'checked' : ''}> 쓰기</label></label>`
    )
    .join('')}
  <div class="cpv"><div class="msg chat"><div class="av"></div><div class="bub" id="cp_pv"><span class="who" id="cp_pvw">${esc(ST.name || '나')}</span>미리보기 — 이렇게 보인다</div></div></div>
  <div class="row"><button class="btn sm ghost" id="cp_reset">원래대로</button><span class="sp"></span><button class="btn sm pri" id="cp_ok">저장</button></div></div>`);
    const g = id => $('#' + id, md);
    const rd = () => {
      const o = {};
      for (const k of ['tc', 'nc', 'bc']) if (g('cp_' + k + '_on').checked) o[k] = g('cp_' + k).value;
      return o;
    };
    const pv = () => {
      const a = styAttr({ sty: rd() });
      g('cp_pv').setAttribute('style', a.bub);
      g('cp_pvw').setAttribute('style', a.who);
      g('cp_fs_v').textContent = g('cp_fs').value + 'px';
      g('cp_av_v').textContent = g('cp_av').value + 'px';
      UI.chat = +g('cp_fs').value;
      UI.av = +g('cp_av').value;
      applyUi();
    };
    md.querySelectorAll('input').forEach(i => {
      i.oninput = pv;
      i.onchange = pv;
    });
    ['tc', 'nc', 'bc'].forEach(k =>
      g('cp_' + k).addEventListener('input', () => {
        g('cp_' + k + '_on').checked = true;
        pv();
      })
    );
    pv();
    g('cp_reset').onclick = () => {
      for (const k of ['tc', 'nc', 'bc']) g('cp_' + k + '_on').checked = false;
      g('cp_fs').value = UI_DEF.chat;
      g('cp_av').value = UI_DEF.av;
      pv();
    };
    g('cp_ok').onclick = () => {
      try {
        localStorage.setItem('om_chatsty', JSON.stringify(rd()));
        localStorage.setItem('om_ui', JSON.stringify(UI));
      } catch (e) {}
      closeModal();
      toast('채팅 설정을 저장했다');
      LOGV++;
      renderLog && renderLog();
    };
  }
  /* 11-29 망령 「/령주 로 화면에만 띄워봐」: 지금 말하는 이(플레이어는 제 자리, GM 은 고른 화자)의 이름으로 령주 연출을 모두에게 띄운다. */
  /* 11-29 망령 「메츠, 서서, 아주르에게 어울리는 령주 패턴」: 이름에 이 글이 들어 있으면 그 마스터의 문양 (cutin.js SEAL_SHAPES 의 이름). 없으면 공용 문양 npc (NPC · 표에 없는 마스터) */
  const SEAL_SHAPE_OF = [
    [/메츠|레나페/, 'metz'],
    [/서서/, 'seoseo'],
    [/아주르|이오나/, 'azure']
  ];
  function sealShapeOf(name) {
    const hit = SEAL_SHAPE_OF.find(row => row[0].test(String(name || '')));
    return hit ? hit[1] : 'npc';
  }
  /* 12-27 망령 「3획이었다가 다시 충전하기 전까지는 자동으로 바로바로 사라지게」: 남은 획은 마스터 시트의 sealLeft (없으면 3획).
     세는 것은 마스터만 — 자리에 앉은 트레이너 · SEAL_SHAPE_OF 에 문양이 있는 트레이너. 그 밖(NPC · GM)은 무제한이라 늘 3획으로 뜬다 */
  const SEAL_MAX = 3;
  const sealLeftOf = master => (master.sealLeft == null ? SEAL_MAX : Math.max(0, Math.min(SEAL_MAX, +master.sealLeft || 0)));
  function sealMasterOf(char) {
    const trainers = (ST.state.roster || {}).trainers || {};
    if (!char || char.kind === 'pm') return null;
    const id = trainers[char.id] ? char.id : Object.keys(trainers).find(k => trainers[k].name === char.name);
    if (!id) return null;
    const counted = !!(ST.state.seats || {})[id] || id === ST.seat || sealShapeOf(trainers[id].name) !== 'npc';
    return counted ? Object.assign({}, trainers[id], { id }) : null;
  }
  const sealSave = (master, left) => set(['roster', 'trainers', master.id, 'sealLeft'], left);
  function sealSpeaker() {
    const key = ST.role === 'gm' ? ST.chatAs || 'gm' : ST.seat;
    const R = window.OM_RP_UI;
    return R && R.charOf ? R.charOf(key) : null;
  }
  function commandSeal() {
    if (!ST.role) return toast('/령주 는 자리에 앉은 사람만');
    if (!window.OM_CUTIN || !window.OM_CUTIN.seal) return;
    const char = sealSpeaker();
    const gmSelf = ST.role === 'gm' && (ST.chatAs || 'gm') === 'gm';
    const name = gmSelf ? '' : char ? char.name : ST.name;
    const master = sealMasterOf(char);
    const left = master ? sealLeftOf(master) : SEAL_MAX;
    if (!left) return toast(`${name}: 남은 령주가 없다 — GM 이 「/령주 충전 ${name}」 하면 다시 3획`);
    if (master) sealSave(master, left - 1);
    window.OM_CUTIN.seal({ name, use: 1, left, shape: sealShapeOf(name) });
    if (master) toast(`${name}: 남은 령주 ${left - 1}획`);
  }
  /* 12-29 망령 「GM 이라 PL 령주를 테스트할 수 없는데 테스트용 령주」: 「/령주 시험 [이름]」 은 그 이름의 문양으로 제 화면에만 띄운다.
     획은 이 창에서만 세고(새로고침하면 3획) 마스터의 진짜 획은 건드리지 않는다. 「/령주 시험 충전」 = 다시 3획 */
  let sealTestLeft = SEAL_MAX;
  function commandSealTest(name) {
    if (ST.role !== 'gm') return toast('/령주 시험 은 GM 만');
    if (name === '충전') {
      sealTestLeft = SEAL_MAX;
      return toast(`시험용 령주: 남은 ${SEAL_MAX}획`);
    }
    if (!sealTestLeft) return toast('시험용 령주: 남은 획이 없다 — 「/령주 시험 충전」 하면 다시 3획');
    window.OM_CUTIN.seal({ name: name || '시험', use: 1, left: sealTestLeft, shape: sealShapeOf(name) }, true);
    sealTestLeft -= 1;
    toast(`시험용 령주: 남은 ${sealTestLeft}획 (나만 보임)`);
  }
  /* GM 만: 「/령주 충전 [이름] [획]」 = 더하기(획을 안 쓰면 3획으로 가득) · 「/령주 지정 [이름] 획」 = 남은 획을 그 수로. 이름을 안 쓰면 지금 화자 */
  function commandSealFill(verb, rest) {
    if (ST.role !== 'gm') return toast(`/령주 ${verb} 은 GM 만`);
    const m = rest.trim().match(/^(.*?)\s*(?:(?<!\S)(\d)획?)?$/);
    const count = m[2] == null ? null : +m[2];
    if (verb === '지정' && count == null) return toast('몇 획으로 할지 — /령주 지정 이름 1');
    const named = Object.values((ST.state.roster || {}).trainers || {}).filter(t => m[1] && String(t.name || '').includes(m[1]));
    const found = named.find(t => t.name === m[1]) || named[0];
    const master = sealMasterOf(m[1] ? found : sealSpeaker());
    if (!master) return toast('령주를 세는 마스터가 아니다 — /령주 충전 이름 (NPC 는 무제한)');
    const next = verb === '지정' ? count : count == null ? SEAL_MAX : sealLeftOf(master) + count;
    const left = Math.min(SEAL_MAX, next);
    sealSave(master, left);
    toast(`${master.name}: 남은 령주 ${left}획`);
  }
  async function sendChat() {
    const inp = $('#chatIn');
    let t = inp.value.trim();
    if (!t) return;
    LOGMINE = Date.now();
    /* 12-21 톡 탭에서는 휴대폰 문자로 보낸다 */
    const talked = window.OM_TALK ? window.OM_TALK.send(t) : '';
    if (talked) {
      if (talked === 'sent') inp.value = '';
      return;
    }
    const SY = chatSty();
    const ch = Object.assign(CHAN.cur === 'o' ? { ch: 'ooc' } : {}, Object.keys(SY).length ? { sty: SY } : {});
    const nf = CHAN.cur === 'o' ? {} : { nf: 1 };
    inp.value = '';
    if (window.OM_RP_UI && window.OM_RP_UI.typingStop) window.OM_RP_UI.typingStop();
    try {
      let m;
      /* 11-08 망령 「배틀 때도 스탠딩 표정 · 감정 아이콘」: 세션 탭 줄은 「@표정 "대사"」 · 「!감정 대사」를 읽는다 (rp_ui linePrep) — PX = {sx, em} */
      let PX = {};
      if (!t.startsWith('/') && CHAN.cur !== 'o' && ST.role && window.OM_RP_UI && window.OM_RP_UI.linePrep) {
        const kk = ST.role === 'gm' ? ST.chatAs || 'gm' : ST.chatAs && ST.chatAs.startsWith('pm:') ? ST.chatAs : ST.seat;
        const r = await window.OM_RP_UI.linePrep(t, kk);
        if (!r) return;
        t = r.t;
        PX = r.X || {};
      }
      if ((m = t.match(/^\/r(?:oll)?\s+(.+)$/i))) {
        /* 11-04 망령: 「/r 1d10 활솜씨 판정」처럼 식 뒤에 붙인 글은 메모로 — 앞에서부터 굴릴 수 있는 만큼이 식 */ const W = m[1].trim().split(/\s+/);
        let r = null,
          k = W.length;
        for (; k > 0; k--) {
          r = roll(W.slice(0, k).join(' '));
          if (r) break;
        }
        if (!r) return toast('주사위 식을 모르겠다 (예: 1d100, 2d6+3 · 뒤에 메모를 붙여도 된다)');
        const ex = W.slice(0, k).join(' '),
          memo = W.slice(k).join(' ');
        await DBS().addLog(
          ST.room,
          ST.secret,
          'dice',
          ST.name,
          Object.assign({ t: `${ex} → ${r.text} = ${r.total}${memo ? '  · ' + memo : ''}`, total: r.total }, ch)
        );
      } else if ((m = t.match(/^\/gr(?:oll)?\s+(.+)$/i))) {
        if (ST.role !== 'gm') return toast('/gr 는 GM 의 비밀 굴림 — 플레이어는 /r 로 굴려 줘');
        const r = roll(m[1]);
        if (!r) return toast('주사위 식을 모르겠다 (예: 1d100, 2d6+3)');
        selfLog(`🎲 비밀 굴림 ${m[1]} → ${r.text} = ${r.total}`, { gr: { e: m[1], x: r.text, n: r.total } });
        toast('비밀 굴림 — 나만 보인다. 줄의 「공개」로 모두에게');
      } /* 11-03: GM 비밀 굴림 */ else if ((m = t.match(/^\/w\s+(\S+)\s+(.+)$/))) {
        const to = resolveSeat(m[1]);
        if (!to) return toast('그런 자리가 없다: ' + m[1]);
        await DBS().addLog(ST.room, ST.secret, 'whisper', ST.name, { t: m[2], to, toName: m[1] });
        pollWhispers();
      } else if ((m = t.match(/^\/as\s+(\S+)\s+(.+)$/))) {
        if (ST.role !== 'gm') return toast('/as 는 GM 만');
        await DBS().addLog(ST.room, ST.secret, 'chat', m[1], { t: m[2], as: m[1], nf: 1 });
      } else if ((m = t.match(/^\/s\s+(.+)$/))) {
        await window.OM_RP_UI.setMyStand(m[1].trim());
      } else if ((m = t.match(/^\/img\s+(\S+)$/))) {
        await DBS().addLog(ST.room, ST.secret, 'chat', ST.name, Object.assign({ t: '', img: m[1] }, ch));
      } else if (/^\/clear$/.test(t)) {
        if (ST.role !== 'gm') return toast('/clear 는 GM 만');
        await DBS().addLog(ST.room, ST.secret, 'chat', ST.name, { t: '', clear: 1 });
      } else if (/^\/령주$/.test(t)) {
        commandSeal();
      } else if ((m = t.match(/^\/령주\s+(충전|지정)(.*)$/))) {
        commandSealFill(m[1], m[2]);
      } else if ((m = t.match(/^\/령주\s+시험(?:\s+(.+))?$/))) {
        commandSealTest((m[1] || '').trim());
      } else if ((m = t.match(/^\/보구(?:\s+(.+))?$/))) {
        /* 12-13 망령 「/보구 (서번트 이름) 하면 미리 설정한 보구 일러스트」: 그림은 「✎ 표정」 창의 보구 칸 (rp_ui nobleFire) */
        if (window.OM_RP_UI && window.OM_RP_UI.nobleFire) window.OM_RP_UI.nobleFire((m[1] || '').trim());
      } else if (t.startsWith('/')) return toast('모르는 명령이야: /r /gr(GM) /w /as /s /img /clear /령주 /보구');
      else {
        /* 12-07 망령 「앞에 나레이션 치고 뒤에 말하는 거 — 복합으로 치면 자동으로 분리」: 세션 탭 줄도 지문 + "대사" 를 나눠 보낸다 (rp_ui splitMixed) */
        const R = window.OM_RP_UI;
        const parts = CHAN.cur !== 'o' && R && R.splitMixed ? R.splitMixed(t, 'auto') : [t];
        for (let i = 0; i < parts.length; i++) {
          const PXi = Object.assign({}, PX);
          if (i) delete PXi.em;
          await postChatLine(parts[i], ch, nf, PXi);
        }
      }
    } catch (e) {
      toast('보내지 못했다: ' + e.message);
    }
  }
  /* 세션 · 잡담 탭 한 줄 저장 — 누구 이름으로 남길지(GM 이 고른 인물 · 좌석의 포켓몬 · 좌석 캐릭터 · 닉) */
  async function postChatLine(t, ch, nf, PX) {
    if (ST.role === 'gm' && CHAN.cur !== 'o' && ST.chatAs && ST.chatAs !== 'gm') {
      const R = window.OM_RP_UI;
      const c = R && R.charOf ? R.charOf(ST.chatAs) : null;
      const nm = c ? c.name : ST.chatAs.replace(/^(npc|as|pm):/, '');
      return DBS().addLog(ST.room, ST.secret, 'chat', nm, Object.assign({ t, as: nm, k: ST.chatAs }, ch, nf, PX));
    } /* GM 이 고른 인물로 · 11-09 망령 「채팅 설정 왜 적용 안 돼?」: 여기만 ch(내 말 색 sty)가 빠져 있었다 */ else if (
      ST.role === 'seat' &&
      CHAN.cur !== 'o' &&
      ST.chatAs &&
      ST.chatAs.startsWith('pm:') &&
      (((ST.state.roster || {}).mons || {})[ST.chatAs.slice(3)] || {}).tid === ST.seat
    ) {
      const m = ST.state.roster.mons[ST.chatAs.slice(3)];
      return DBS().addLog(ST.room, ST.secret, 'chat', m.name, Object.assign({ t, as: m.name, k: ST.chatAs }, ch, nf, PX));
    } /* 10-25: 좌석이 내 포켓몬으로 */ else {
      const tr =
        (CHAN.cur !== 'o' || ST.asPlGm) && ST.role === 'seat'
          ? ((ST.state.roster || {}).trainers || {})[ST.seat] || (B().trainers || {})[ST.seat]
          : null;
      /* 11-02 망령: GM 이 PL 권한으로 앉아 있으면 잡담 탭도 그 자리 캐릭터로 */ const nm = tr && tr.name ? tr.name : ST.name;
      return DBS().addLog(
        ST.room,
        ST.secret,
        'chat',
        nm,
        Object.assign({ t }, ch, nf, tr && tr.name ? { as: nm, k: ST.seat } : {}, ST.role === 'gm' && ST.gmNick ? { gmn: ST.gmNick } : {}, PX)
      );
    } /* 세션 탭: 좌석은 캐릭터 이름으로 · 잡담 탭은 플레이어 닉 */
  }
  function resolveSeat(n) {
    if (n === 'GM' || n === 'gm') return 'gm';
    const seats = ST.state.seats || {};
    for (const k in seats) if (seats[k] && (seats[k].name === n || k === n)) return k;
    const trs = (ST.state.battle || {}).trainers || {};
    for (const k in trs) if (trs[k].name === n) return k;
    return null;
  }
  function roll(expr) {
    const m = String(expr)
      .replace(/\s/g, '')
      .match(/^(\d*)d(\d+)([+-]\d+)?$/i);
    if (!m) return null;
    const n = Math.min(+m[1] || 1, 100),
      f = +m[2],
      mod = +(m[3] || 0);
    if (f < 1) return null;
    const rs = [];
    for (let i = 0; i < n; i++) rs.push(1 + Math.floor(Math.random() * f));
    const total = rs.reduce((a, b) => a + b, 0) + mod;
    return { total, text: '[' + rs.join(',') + ']' + (mod ? (mod > 0 ? '+' : '') + mod : '') };
  }
  /* 12-05 망령 「로그에 엑스트라는 이미지가 안 나온다」: 엑스트라 실루엣은 웹툴 안의 상대 주소(img/extra/…)라
    저장한 로그 HTML · 로그 정리기에서 그림을 못 찾았다 — 로그 · 채팅에 싣는 초상은 절대 주소로 바꿔 준다 */
  function absImg(u) {
    if (!u || /^(https?:|data:|blob:)/i.test(u)) return u || '';
    try {
      return new URL(u, location.href).href;
    } catch (e) {
      return u;
    }
  }
  function avatarOf(r) {
    return absImg(avatarSrc(r));
  }
  function avatarSrc(r) {
    const d = r.data || {};
    if (d.k && window.OM_RP_UI && window.OM_RP_UI.imgOfKey) {
      const u = window.OM_RP_UI.imgOfKey(d.k);
      if (u) return u;
    }
    if (d.as) {
      const tr = Object.values((ST.state.roster || {}).trainers || {}).find(x => x.name === d.as);
      if (tr && tr.image) return tr.image;
      const n = Object.values((ST.state.graph || {}).nodes || {}).find(x => x.name === d.as);
      return (n && n.img) || portraitOf(d.as, '');
    }
    const from = d.from;
    if (from === 'gm') {
      const U = window.OM_RP_UI;
      if (U && U.gmKeyOf && U.imgOfKey) {
        const k = U.gmKeyOf(d.gmn);
        if (k !== 'gm') return U.imgOfKey(k);
      }
      if (d.gmn && isOoc(r)) return '';
      return (ST.state.rp || {}).gmImg || '';
    }
    const b = ST.state.battle || {};
    const ro = ST.state.roster || { trainers: {} };
    const t = (b.trainers || {})[from] || (ro.trainers || {})[from];
    if (t && t.image) return t.image;
    return '';
  }
  /* 나만 보는 로그 (10-24 망령): 시트 · 상세 창에서 소지품을 착용 · 교체 · 뗀 줄은 서버에 남기지 않고 이 브라우저에만 (방마다 50줄까지 기억) */
  const SELFK = () => 'om_selflog_' + (ST.room || '');
  let SELFLOG = null;
  function selfRows() {
    if (SELFLOG && SELFLOG.room === ST.room) return SELFLOG.rows;
    let rows = [];
    try {
      rows = JSON.parse(localStorage.getItem(SELFK()) || '[]') || [];
    } catch (e) {}
    SELFLOG = { room: ST.room, rows };
    return rows;
  }
  /* 10-28 망령: 혼자 소지품을 여럿 바꾸면 줄이 너무 많다 — 그 사이 다른 로그가 없고 5분 안이면 소지품 줄은 한 줄로 합친다 (같은 포켓몬은 마지막 것만) */
  const ITEM_RX = /^(?!⚠|【)(.+?) (소지품\d?.*)$/;
  function selfLog(t, extra) {
    const rows = selfRows();
    t = String(t);
    const id = (ST.lastLogId || 0) + 0.5,
      now = Date.now();
    const m = t.match(ITEM_RX),
      last = rows[rows.length - 1];
    if (m && last && last.id === id && last.data && Array.isArray(last.data.it) && now - Date.parse(last.at) < 5 * 60e3) {
      const it = last.data.it.filter(x => x[0] !== m[1]);
      it.push([m[1], m[2]]);
      last.data = {
        it,
        t:
          it.length > 1
            ? '소지품 — ' + it.map(([n, x]) => n + ' ' + x.replace(/^소지품 → /, '').replace(/ \(시트\)$/, '')).join(' · ')
            : it[0][0] + ' ' + it[0][1]
      };
      last.at = new Date().toISOString();
      try {
        localStorage.setItem(SELFK(), JSON.stringify(rows));
      } catch (e) {}
      return renderLog(true);
    }
    rows.push({
      id: extra ? id + Math.random() * 1e-3 : id,
      kind: 'self',
      at: new Date().toISOString(),
      data: Object.assign(m ? { t, it: [[m[1], m[2]]] } : { t }, extra || {})
    });
    while (rows.length > 50) rows.shift();
    try {
      localStorage.setItem(SELFK(), JSON.stringify(rows));
    } catch (e) {}
    renderLog(true);
  }
  /* 10-26 망령: 같은 소지품은 한 파티에 하나만 — 겹치면 [[소지품, [포켓몬 이름…]]] */
  function dupItems(mons) {
    const by = {};
    for (const m of mons || []) {
      const it = String((m && m.item) || '').trim();
      if (!it) continue;
      (by[it] = by[it] || []).push(m.name || m.id);
    }
    return Object.entries(by).filter(([k, v]) => v.length > 1);
  }
  /* 11-06 망령 「블로커 무화열매 · 마제망토, 에이스 마제망토 — 착용할 때 경고 · 같은 계열도」: 룰북 「소지품 제약」 (제작기 pokeChecks 와 같은 표).
   역할 = 역할 포텐셜(m.role) + 같은 계열(fx roleFams — 하이 블로커 · 타이트엔드 = 블로커, 서브 에이스 = 에이스, 어시스트 · 옵저버 … = 서포터). 막지는 않고 묻는다 (포텐셜로 풀린 경우) */
  const ITEM_BAN_ALL = ['생명의구슬', '구애머리띠', '구애안경', '구애스카프', '돌격조끼'];
  const ITEM_BAN_ROLE = {
    에이스: ['생명의구슬', '구애머리띠', '구애안경', '진화의휘석', '마제망토'],
    블로커: ['무화열매', '마제망토', '진화의휘석'],
    서포터: ['돌격조끼']
  };
  function itemBanWhy(m, n) {
    n = String(n || '').trim();
    if (!n || !m) return '';
    const out = [];
    if (ITEM_BAN_ALL.includes(n)) out.push('공통 금지 소지품');
    const r = String(m.role || '')
      .replace(/『|』/g, '')
      .trim();
    if (r) {
      const FX = window.OM_FX;
      const fams = new Set([r, ...(FX && FX.roleFams ? FX.roleFams(r) : [])]);
      for (const f of fams)
        if ((ITEM_BAN_ROLE[f] || []).includes(n)) {
          out.push(`『${f}』 금지 소지품${f !== r ? ` (『${r}』 = ${f} 계열)` : ''}`);
          break;
        }
    }
    return out.length ? `⚠ ${m.name || ''} 「${n}」 — ${out.join(' · ')} (룰북 「소지품 제약」)` : '';
  }
  function itemOk(m, n) {
    const w = itemBanWhy(m, n);
    return !w || confirm(w + '\n포텐셜 등으로 풀린 경우가 아니면 낄 수 없다. 그래도 낄까?');
  }
  function dupItemText(name, d) {
    return `⚠ ${name} — 같은 소지품이 겹친다 (한 파티에 하나만): ${d.map(([it, ns]) => `「${it}」 ${ns.join(' · ')}`).join(' / ')}`;
  }
  /* 이 창의 GM 을 가리는 열쇠: 로그인 계정 id, 없으면 GM 닉네임 (둘 다 없으면 '' — 구분하지 않음) */
  function acctKey() {
    const a = ACCT.get();
    if (a && a.uid) return 'u:' + a.uid;
    return ST.gmNick ? 'n:' + ST.gmNick : '';
  }
  /* 소지품 줄만 나만 보는 로그로, 나머지는 모두에게 */
  function splitLog(name, L, kind) {
    const it = L.filter(x => /^소지품/.test(x)),
      rest = L.filter(x => !/^소지품/.test(x));
    if (rest.length) sysLog(`${name} ${rest.join(' · ')}`, kind || 'battle');
    if (it.length) selfLog(`${name} ${it.join(' · ')}`);
  }
  /* 채팅 고정 (10-24 망령): 켜 두면 새 글이 와도 스크롤을 그대로 둔다 — 고정 단추에 새 글 표시만 */
  /* 10-25 망령: 채팅창은 처음 들어올 때만 맨 아래로. 그 뒤로는 끌어내리지 않는다 — 맨 아래를 보고 있을 때만 새 글을 따라가고, 위를 읽는 중이면 「↓ 새 글」만 띄운다. 내가 보낸 글은 따라간다 */
  var LOGNEW = false,
    LOGMINE = 0;
  const LOGMAX = 400;
  let LOGV = 0; /* LOGV 를 올리면 다음 renderLog 는 전부 다시 그린다 (채팅 설정 · 아바타처럼 지난 줄 모양이 바뀔 때) */
  var LOGPIN = (() => {
    try {
      return localStorage.getItem('om_logpin') === '1';
    } catch (e) {
      return false;
    }
  })();
  /* 같은 GM 이 두 창(또는 두 기기)에서 방을 열고 있으면 자동 공개 같은 배틀 로그가 거의 동시에 두 번 들어온다 (10-26 FFA 시험) — 같은 사람 · 같은 글 · 4초 안이면 한 번만 보인다 */
  /* 12-12 망령 「메세지를 수정, 편집할 수 있는 기능」: 고친 글 · 지움은 새 로그 줄 {edit: 원래 줄 id, t} · {edit, del: 1} 로 남긴다 (서버의 원래 줄은 그대로).
     읽어 들일 때 원래 줄에 덮어쓰고 고침 줄은 버린다 — 채팅 · 무대 · 로그 저장 · 노트 보내기가 모두 고친 글을 본다. 보낸 사람(서버가 적는 from 이 같음) · GM 의 고침만 따른다 */
  const LOG_EDITS = new Map();
  const isLogEdit = r => !!(r && r.kind === 'chat' && r.data && r.data.edit);
  function logEditPut(tgt, e) {
    const d = tgt.data || {};
    if (e.from !== 'gm' && e.from !== d.from) return;
    const orig = d.orig != null ? d.orig : String(d.t || '');
    tgt.data = Object.assign({}, d, e.del ? { t: '', img: '', del: 1 } : { t: String(e.t || '') }, { edited: 1, orig });
  }
  function logEditsIn(rows, base) {
    const out = [];
    for (const r of rows || []) {
      if (!isLogEdit(r)) {
        const p = LOG_EDITS.get(ST.room + '|' + r.id);
        if (p) logEditPut(r, p);
        out.push(r);
        continue;
      }
      const id = +r.data.edit;
      LOG_EDITS.set(ST.room + '|' + id, r.data);
      const tgt = out.find(x => x.id === id) || (base || []).find(x => x.id === id);
      if (tgt) logEditPut(tgt, r.data);
    }
    return out;
  }
  function logEditable(r) {
    const d = r.data || {};
    if (r.kind !== 'chat' || d.bat || d.sms || d.clear || d.del || (!d.t && !d.img)) return false;
    return ST.role === 'gm' || (ST.role === 'seat' && d.from === ST.seat);
  }
  function openLogEdit(id) {
    const row = ST.log.find(x => +x.id === +id);
    if (!row || !logEditable(row)) return;
    const d = row.data || {};
    const m = openModal(`<div class="mhead"><h2>메시지 고치기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <textarea id="ledT" rows="4" style="width:100%;box-sizing:border-box">${esc(d.t || '')}</textarea>
  <div class="small dim" style="margin-top:4px">고친 글은 모두의 채팅 · 무대 · 로그 저장에 보이고 「(수정됨)」이 붙는다. 원래 글은 서버 기록에 남는다.${d.edited ? ' 처음 글: ' + esc(d.orig || '') : ''}</div>
  <div class="row" style="gap:6px;margin-top:8px"><button class="btn pri" id="ledS">저장</button><button class="btn" id="ledD">지우기</button></div>`);
    const send = async extra => {
      try {
        await DBS().addLog(ST.room, ST.secret, 'chat', row.who, Object.assign({ edit: row.id }, isOoc(row) ? { ch: 'ooc' } : {}, extra));
        closeModal();
      } catch (e) {
        toast('고치지 못했다: ' + e.message);
      }
    };
    $('#ledS', m).onclick = () => {
      const t = $('#ledT', m).value.trim();
      if (!t) return toast('빈 글로 두려면 「지우기」');
      if (t === String(d.t || '')) return closeModal();
      send({ t });
    };
    $('#ledD', m).onclick = e => {
      const b = e.currentTarget;
      if (!b.dataset.sure) {
        b.dataset.sure = 1;
        b.textContent = '한 번 더 누르면 지운다';
        return;
      }
      send({ del: 1 });
    };
  }
  function logDup() {
    const seen = [];
    return r => {
      if (r.kind !== 'battle' && !(r.kind === 'chat' && (r.data || {}).bat)) return true;
      const t = String((r.data || {}).t || '');
      if (!t) return true;
      const at = Date.parse(r.at) || 0;
      const hit = seen.find(q => q.t === t && q.w === r.who && Math.abs(at - q.at) < 4000);
      seen.push({ t, w: r.who, at });
      if (seen.length > 6) seen.shift();
      return !hit;
    };
  }
  /* 11-06 망령 「씬 오픈 / 씬 닫기 · 배틀 시작~끝을 구역으로 남기고 구역별로 비우기」
   구역은 로그 줄에서 읽는다: 공지 「[씬 오픈…]」「[씬 전환…]」 → 씬 열기(열려 있으면 앞 씬을 닫고), 「[씬 종료]」 → 씬 닫기,
   「[배틀 개시…]」 · 「시합 개시!」 → 배틀 열기(열려 있으면 그대로), 「[배틀 종료…]」 · 배틀 비우기 줄(data.sec) → 배틀 닫기.
   숨긴 구역: rp.logHide[a]=z (GM) · pub.<좌석>.logHide[a]=z (PL 이 배틀 비우기 때 고른 것) — a~z 사이 줄을 채팅 창에서 숨긴다 (기록은 남는다) */
  function secMark(r) {
    if (!r || !r.data) return null;
    const d = r.data;
    if (d.sec && typeof d.sec === 'object')
      return { k: d.sec.k === 'scene' ? 'scene' : 'battle', op: d.sec.op === 'close' ? 'close' : 'open', n: String(d.sec.n || '') };
    const t = String(d.t || '');
    if (r.kind !== 'sys' && r.kind !== 'battle' && !(r.kind === 'chat' && d.bat)) return null;
    let m;
    if ((m = t.match(/^\[(씬 오픈|씬 시작|씬 전환)\]\s*(.*)$/))) return { k: 'scene', op: 'open', n: m[2].trim(), sw: m[1] === '씬 전환' };
    if (/^\[씬 종료\]/.test(t)) return { k: 'scene', op: 'close' };
    if ((m = t.match(/^\[배틀 개시\]\s*(.*)$/))) return { k: 'battle', op: 'open', n: m[1].trim() };
    if (/^시합 개시!/.test(t)) return { k: 'battle', op: 'open', n: '' };
    if (/^\[배틀 종료\]/.test(t)) return { k: 'battle', op: 'close' };
    return null;
  }
  /* 12-23: 들어올 때 받는 최근 로그에 씬 줄이 없으면(씬을 연 뒤 말이 많이 쌓인 방) 그 앞의 마지막 씬 줄 하나를 ST.sceneMark 로 읽어 둔다 —
     새로고침해도 「씬 종료」 · 배경 단추와 PL 이 바꾼 배경(rpOv)이 남게. 채팅 창에는 그리지 않는다 */
  const isSceneMark = r => (secMark(r) || {}).k === 'scene';
  async function sceneMarkLoad(room) {
    ST.sceneMark = null;
    if (!ST.log.length || ST.log.some(isSceneMark)) return;
    try {
      const mark = (await DBS().getSceneMarks(room, ST.log[0].id)).find(isSceneMark);
      if (!mark || ST.room !== room) return;
      ST.sceneMark = mark;
      renderScene();
    } catch (e) {
      console.warn('[오레마스] 앞의 씬 줄을 읽지 못했다', e);
    }
  }
  /* 로그를 서버에서 지웠을 때(from ~ to) 따로 들고 있던 씬 줄도 버린다 */
  function sceneMarkDrop(from, to) {
    if (ST.sceneMark && ST.sceneMark.id >= from && ST.sceneMark.id <= to) ST.sceneMark = null;
  }
  function logWithMark() {
    const L = ST.log || [];
    const mark = ST.sceneMark;
    return mark && !L.some(r => r.id === mark.id) ? [mark, ...L] : L;
  }
  function logSecs(rows) {
    const L = (rows || logWithMark()).slice().sort((a, b) => a.id - b.id);
    const out = [],
      cur = { scene: null, battle: null };
    for (const r of L) {
      const m = secMark(r);
      if (m) {
        if (m.op === 'open') {
          if (cur[m.k] && m.k === 'battle') {
            if (m.n && !cur[m.k].n) cur[m.k].n = m.n;
            cur[m.k].rows++;
            continue;
          }
          if (cur[m.k]) {
            cur[m.k].z = r.id - 1;
            cur[m.k] = null;
          }
          const s = { k: m.k, a: r.id, z: null, n: m.n || '', at: r.at, zat: null, rows: 0 };
          out.push(s);
          cur[m.k] = s;
        } else if (cur[m.k]) {
          cur[m.k].z = r.id;
          cur[m.k].zat = r.at;
          cur[m.k].rows++;
          cur[m.k] = null;
          continue;
        }
      }
      for (const k of ['scene', 'battle']) if (cur[k]) cur[k].rows++;
    }
    return out;
  }
  function logHides() {
    const o = [];
    const add = (h, who) => {
      if (h && typeof h === 'object')
        for (const a in h) {
          const z = +h[a];
          if (+a > 0) o.push({ a: +a, z: z > 0 ? z : Infinity, who });
        }
    };
    add((ST.state.rp || {}).logHide, 'gm');
    const pub = ST.state.pub || {};
    for (const s in pub) add((pub[s] || {}).logHide, s);
    return o;
  }
  function logHidden(id, H) {
    for (const h of H) if (id >= h.a && id <= h.z) return true;
    return false;
  }
  /* 12-10 08:51 망령 「이런거 ui도 좀 꾸며봐」: 늦게 오는 모듈(아컴호러 탁자의 채팅 카드)이 준비되면 지난 줄도 그 카드로 다시 그린다 */
  function relog() {
    LOGV++;
    renderLog();
  }
  /* 12-14 망령 「로그는 지금처럼 접어서 안 보이되, 그 위를 더 보려면 펴서 볼 수 있게」: 로그 맨 위의 단추 —
     누르면 이 화면에서만 접힌 선(rp.logClearAt) 위를 펴고, 누를 때마다 더 옛 줄을 한 쪽(LOG_OLDER_PAGE)씩 읽어 온다. 읽는 것은 누른 사람뿐 · 「다시 접기」로 되돌린다.
     GM 이 숨긴 구간(logHide)은 펴도 안 보인다 */
  const LOG_OLDER_PAGE = 200;
  const logOlder = { open: false, extra: 0, done: false, busy: false };
  function logOlderReset() {
    Object.assign(logOlder, { open: false, extra: 0, done: false, busy: false });
  }
  function logOlderBar(folded) {
    if (!folded && logOlder.done && !logOlder.open) return '';
    const more = logOlder.done
      ? ''
      : `<button type="button" data-logolder="more">${logOlder.busy ? '읽는 중…' : folded && !logOlder.open ? '▲ 접힌 위쪽 로그 펴 보기' : '▲ 위 로그 더 보기'}</button>`;
    const fold = logOlder.open ? '<button type="button" data-logolder="fold">▼ 다시 접기</button>' : '';
    return more || fold ? `<div class="logolder">${more}${fold}</div>` : '';
  }
  async function logOlderGo(kind) {
    const el = $('#log');
    if (!el || logOlder.busy) return;
    const fromBottom = el.scrollHeight - el.scrollTop;
    if (kind === 'fold') logOlderReset();
    else {
      logOlder.open = true;
      logOlder.busy = true;
      try {
        const oldest = ST.log.reduce((min, r) => (r.kind !== 'self' && +r.id > 0 && +r.id < min ? +r.id : min), Infinity);
        const rows = isFinite(oldest) ? await DBS().getLogBefore(ST.room, oldest, LOG_OLDER_PAGE) : [];
        const have = new Set(ST.log.map(r => r.id));
        const fresh = logEditsIn(
          rows.filter(r => !have.has(r.id)),
          ST.log
        );
        ST.log = fresh.concat(ST.log);
        logOlder.extra += fresh.length;
        if (rows.length < LOG_OLDER_PAGE) logOlder.done = true;
      } catch (e) {
        toast('위 로그를 읽지 못했다: ' + e.message);
      }
      logOlder.busy = false;
    }
    LOGV++;
    renderLog(false);
    el.scrollTop = kind === 'fold' ? el.scrollHeight : Math.max(0, el.scrollHeight - fromBottom);
  }
  function renderLog(scroll) {
    const el = $('#log');
    if (!el) return;
    const top0 = el.scrollTop,
      h0 = el.scrollHeight;
    const near = h0 - top0 - el.clientHeight < 48;
    if (!el._nb) {
      el._nb = 1;
      el.addEventListener(
        'scroll',
        () => {
          if (LOGNEW && el.scrollHeight - el.scrollTop - el.clientHeight < 48) {
            LOGNEW = false;
            const b = el.querySelector('.lognew');
            if (b) b.remove();
          }
        },
        { passive: true }
      );
      el.addEventListener('click', e => {
        const older = e.target.closest('[data-logolder]');
        if (older) return logOlderGo(older.dataset.logolder);
        if (e.target.closest('.lognew')) {
          LOGNEW = false;
          e.target.closest('.lognew').remove();
          el.scrollTop = el.scrollHeight;
        }
      });
    }
    /* 12-21 톡 탭이 켜져 있으면 그 방의 문자를 그린다 */
    if (window.OM_TALK && window.OM_TALK.draw(el, scroll)) return chanDots();
    const foldAt = +(ST.state.rp || {}).logClearAt || 0;
    const cut = logOlder.open ? 0 : foldAt;
    const logMax = LOGMAX + logOlder.extra;
    /* 10-28 망령: 로그를 완전히 지우면(서버가 남기는 「GM 이 로그를 지웠다.」 줄) 이 브라우저에만 있던 「나만 보임」 줄도 그 앞의 것은 버린다 */
    const wipe = ST.log.reduce((a, r) => (r.kind === 'sys' && r.data && r.data.t === 'GM 이 로그를 지웠다.' && r.id > a ? r.id : a), 0);
    if (wipe) {
      const rs = selfRows();
      const k = rs.filter(r => r.id > wipe);
      if (k.length < rs.length) {
        rs.splice(0, rs.length, ...k);
        try {
          localStorage.setItem(SELFK(), JSON.stringify(rs));
        } catch (e) {}
      }
    }
    const SR = CHAN.cur === 'o' ? [] : selfRows().filter(r => r.id > cut);
    /* 11-02 망령 「채팅 렉」: 새 줄이 올 때마다 로그 전체(배틀 카드 포함 수백 줄)를 다시 만들던 것 → 앞부분이 그대로면 새 줄만 뒤에 붙인다.
    화면에는 최근 LOGMAX 줄만 둔다(더 위는 「로그 저장」 · 정리기로). 채널 · 지우기 · 끼워 넣은 줄이 있으면 예전처럼 전부 다시 */
    const HID = logHides();
    const LIST = (SR.length ? ST.log.concat(SR).sort((a, b) => a.id - b.id) : ST.log)
      .filter(logDup())
      .filter(r => r.kind === 'self' || (r.id > cut && !(HID.length && logHidden(r.id, HID)) && (CHAN.cur === 'o' ? isOoc(r) : !isOoc(r))));
    const KEY = [
      CHAN.cur,
      cut,
      ST.role,
      ST.seat,
      ST.gmNick || '',
      LOGV,
      gmFairOn() ? 'fair' : '',
      HID.map(h => h.a + '-' + h.z)
        .sort()
        .join(',')
    ].join('|');
    const LM = el._lm;
    const app =
      LM &&
      LM.key === KEY &&
      LIST.length >= LM.n &&
      LM.n > 0 &&
      LIST[LM.n - 1].id === LM.last &&
      LIST[0] &&
      LIST[0].id === LM.first &&
      el.querySelector('.msg');
    const rows = app ? LIST.slice(LM.n) : LIST.slice(-logMax);
    el._lm = { key: KEY, n: LIST.length, last: LIST.length ? LIST[LIST.length - 1].id : null, first: LIST.length ? LIST[0].id : null };
    const SO = new Map(),
      SC = new Map();
    if (CHAN.cur !== 'o')
      for (const x of logSecs(ST.log)) {
        SO.set(x.a, x);
        if (x.z) SC.set(x.z, x);
      }
    const HTML = rows
      .map(r => {
        const h = logRowHTML(r);
        const so = SO.get(r.id),
          sc = SC.get(r.id);
        if (!so && !sc) return h;
        const lab = x => (x.k === 'scene' ? '씬' : '배틀') + (x.n ? ' · ' + esc(x.n) : '');
        if ((r.data || {}).sec && sc && !so)
          return `<div class="logsec ${sc.k} close"><span>▲ ${lab(sc)} 끝</span><i>${esc(String((r.data || {}).t || ''))}</i></div>`;
        return (
          (so ? `<div class="logsec ${so.k} open"><span>▼ ${lab(so)}</span></div>` : '') +
          h +
          (sc && secMark(r) && secMark(r).op === 'close' ? `<div class="logsec ${sc.k} close"><span>▲ ${lab(sc)} 끝</span></div>` : '')
        );
      })
      .join('');
    /* 12-16 망령 「채팅창에도 보이게」: rp_ui bgmLogLine 이 남긴 「♪ 곡」 줄 — 그룹은 흐리게 */
    function bgmRowHTML(b) {
      const g = String(b.group || '').trim();
      return `<div class="msg sys bgmln"><div class="bub">♪ <b>${esc(b.title || 'BGM')}</b>${g ? ` <small>${esc(g)}</small>` : ''}</div></div>`;
    }
    function logRowHTML(r) {
      const d = r.data || {};
      const k = r.kind === 'chat' && d.bat ? d.bat : r.kind;
      const t = fmtTime(r.at);
      if (k === 'self')
        return `<div class="msg sys self"><div class="bub">${esc(d.t)} <span class="selftag">나만 보임</span>${d.gr ? (d.gr.pub ? ' <span class="selftag">공개함</span>' : ` <button type="button" class="btn xs" data-grpub="${r.id}" title="같은 결과를 모두에게 로그로">공개</button>`) : ''}</div></div>`;
      /* 11-07 망령: 등장 때 저절로 걸린 상시류 줄 (sysLog extra.gmPriv → GM 귓속말) — GM 에게만 흐리게 「GM 전용」 + 「출력」(같은 내용을 공개 배틀 로그로 · 낸 줄은 data.fromPriv 로 이어 「출력함」) */
      if (k === 'whisper' && !wVis(d)) return '';
      if (k === 'whisper' && (d.gmPriv || (d.priv && (d.img || /^【/.test(String(d.t || '')))))) {
        const me = ST.role === 'gm' ? 'gm' : ST.seat;
        if (ST.role !== 'gm' && d.to !== me) return '';
        /* 받는 사람(주인) · GM 만 그린다 — 보낸 쪽이 다른 PL 브라우저여도 */ const card =
          battleCard(d) || sysCard(d) || `<div class="bub">${esc(d.t)}</div>`;
        const done = gmPubDone(r.id);
        return `<div class="msg battle card gmpriv">${card}<div class="gmpbar"><span class="selftag">${d.to === me ? (ST.role === 'gm' && otherGm(d) ? '불러온 GM 만 보임 (다른 GM)' : '나만 보임') : esc(d.toName || d.to) + '만 보임'}</span>${d.conceal ? '<span class="selftag" title="【은폐】 — 「출력」 하기 전에는 다른 사람에게 보이지 않는다">【은폐】</span>' : ''}${done ? '<span class="selftag">출력함</span>' : `<button type="button" class="btn xs" data-gmpub="${r.id}" title="같은 내용을 모두에게 배틀 로그로">출력</button>`}</div><span class="time">${t}</span></div>`;
      }
      if (k === 'sys' && d.bgm && d.bgm.src) return bgmRowHTML(d.bgm);
      const trip = k === 'sys' || k === 'battle' ? window.OM_TRIPLOG.line(d) || window.OM_TRIPLOG.rest(d) : '';
      if (trip) return `<div class="msg sys trip">${trip}<span class="time">${t}</span></div>`;
      if (k === 'sys') return `<div class="msg sys"><div class="bub">${esc(d.t)}</div></div>`;
      if (k === 'chat' && d.clear) return `<div class="msg sys"><div class="bub">무대를 비웠다</div></div>`;
      if (k === 'chat' && d.sms) return '';
      if (k === 'chat' && !d.t && !d.img) return '';
      if (k === 'dice' && !isOoc(r) && window.OM_SKILL_UI && window.OM_SKILL_UI.rollCard) {
        const c = window.OM_SKILL_UI.rollCard(r);
        if (c) return `<div class="msg battle card">${c}<span class="time">${t}</span></div>`;
      } /* 10-29 망령: 스킬 체크 굴림 · 묘수 · 커버 줄은 카드로 */
      if (k === 'battle') {
        const card = battleCard(d);
        if (card) return `<div class="msg battle card">${card}<span class="time">${t}</span></div>`;
        const sc = sysCard(d);
        if (sc) return `<div class="msg battle sysc">${sc}<span class="time">${t}</span></div>`;
      }
      const mine =
        (ST.role === 'gm' && d.from === 'gm' && !d.as && (!d.gmn || d.gmn === ST.gmNick)) ||
        (ST.role === 'seat' && d.from === ST.seat && (!d.as || d.k === ST.seat));
      const who = k === 'whisper' ? `${esc(r.who)} → ${esc(d.toName || d.to)}` : esc(chatName(r));
      const av = avatarOf(r);
      const lf = k === 'chat' && !isOoc(r) ? lineFmt(d) : { narr: false, text: String(d.t || '') };
      const sa = styAttr(d);
      const ed = d.edited ? '<span class="ledited" title="고친 메시지">(수정됨)</span>' : '';
      const eb = logEditable(r) ? `<button type="button" class="ledit" data-ledit="${r.id}" title="고치기 · 지우기">✎</button>` : '';
      return `<div class="msg ${k} ${mine ? 'me' : ''} ${lf.narr ? 'narr' : ''}${k === 'chat' && !isOoc(r) && !lf.narr ? toneClassOf(d) : ''}"><div class="av" style="${av ? `background-image:url('${cssu(av)}')` : ''}"></div><div class="bub" style="${sa.bub}"><span class="who" style="${sa.who}">${who}</span>${d.img ? `<a href="${esc(d.img)}" target="_blank" rel="noopener"><img class="cimg${k === 'whisper' ? ' wsm' : ''}" src="${esc(d.img)}" alt=""></a>` : ''}${lf.narr ? narrQ(lf.text) : esc(lf.text)}${ed}</div><span class="time">${t}</span>${eb}</div>`;
    }
    if (app) {
      if (HTML) {
        const nb = el.querySelector('.lognew');
        if (nb) nb.remove();
        el.insertAdjacentHTML('beforeend', HTML);
        let k = el.querySelectorAll(':scope>.msg').length - logMax;
        while (k-- > 0) {
          const f = el.querySelector(':scope>.msg');
          if (!f) break;
          let q = f.previousElementSibling;
          while (q && q.classList.contains('logsec')) {
            const pq = q.previousElementSibling;
            q.remove();
            q = pq;
          }
          f.remove();
        }
      }
    } else el.innerHTML = logOlderBar(foldAt > 0) + HTML;
    el.querySelectorAll('[data-ledit]').forEach(bt => (bt.onclick = () => openLogEdit(bt.dataset.ledit)));
    el.querySelectorAll('[data-grpub]').forEach(
      bt =>
        (bt.onclick = async () => {
          const rows = selfRows();
          const row = rows.find(x => String(x.id) === bt.dataset.grpub);
          if (!row || !row.data.gr || row.data.gr.pub) return;
          const g = row.data.gr;
          try {
            await DBS().addLog(ST.room, ST.secret, 'dice', ST.name, { t: `${g.e} → ${g.x} = ${g.n} (GM 비밀 굴림 공개)`, total: g.n, gr: 1 });
            g.pub = 1;
            try {
              localStorage.setItem(SELFK(), JSON.stringify(rows));
            } catch (e) {}
            LOGV++;
            renderLog(true);
          } catch (e) {
            toast('공개하지 못했다: ' + e.message);
          }
        })
    ); /* 11-03: 비밀 굴림 공개 */
    el.querySelectorAll('[data-gmpub]').forEach(
      bt =>
        (bt.onclick = async () => {
          const id = +bt.dataset.gmpub;
          const row = ST.log.find(x => +x.id === id);
          if (!row || !row.data || gmPubDone(id)) return;
          bt.disabled = true;
          const d = Object.assign({}, row.data);
          ['t', 'to', 'toName', 'priv', 'gmPriv', 'bat', 'from'].forEach(q => delete d[q]);
          try {
            await sysLog(row.data.t, row.data.bat || 'battle', Object.assign(d, { privDone: 1, fromPriv: id }));
            GMPUB.add(id);
            LOGV++;
            renderLog(true);
          } catch (e) {
            bt.disabled = false;
            toast('출력하지 못했다: ' + e.message);
          }
        })
    ); /* 11-07: GM 전용 상시류 줄 출력 */
    el.querySelectorAll('[data-lmid]').forEach(
      bt =>
        (bt.onclick = () => {
          if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.action)
            window.OM_BATTLE_UI.action({
              act: 'pots',
              mid: bt.dataset.lmid,
              only: String(bt.dataset.lnm || '')
                .split('|')
                .filter(Boolean)
            });
        })
    );
    if (!el.innerHTML && CHAN.cur === 'o')
      el.innerHTML = '<div class="msg sys"><div class="bub">잡담 창 — 여기서 한 말은 세션 로그·무대에 나오지 않는다</div></div>';
    chanDots();
    const follow = scroll === 'force' || (!LOGPIN && scroll !== false && (near || Date.now() - LOGMINE < 5000));
    if (follow) {
      LOGNEW = false;
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTop = top0;
      if (el.scrollHeight > h0 + 2 && scroll !== false) {
        if (LOGPIN) {
          const pn = $('#pinLog');
          if (pn) pn.classList.add('new');
        } else LOGNEW = true;
      }
      if (LOGNEW && !LOGPIN) {
        const ob = el.querySelector('.lognew');
        if (ob) ob.remove();
        el.insertAdjacentHTML('beforeend', '<button type="button" class="lognew">↓ 새 글</button>');
      }
    }
  }

