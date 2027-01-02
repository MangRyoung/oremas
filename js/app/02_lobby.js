  /* ── 조각 02_lobby.js — 로비 · 방 들어가기 ── */
  /* ---------- 로비 ---------- */
  function renderLobby() {
    const app = $('#app');
    const mine = LS.get('om_rooms', []);
    app.innerHTML = `<div class="lobby">
  <div class="brand">오레마스 <small>망켓몬 배틀 · 세션 툴</small></div>
  <div class="card lbnick"><h2>내 닉네임</h2><div class="row"><input type="text" id="lbNick" value="${esc(LS.get('om_nick', ''))}" placeholder="접속자 칸 · 입력 중 표시에 보일 이름" style="flex:1"><button class="btn" id="lbNickOk">저장</button></div>
   <p class="small muted">GM 으로 들어가면 「GM · 닉」, PL 로 들어가면 이 닉으로 자리에 앉는다. GM 링크를 가진 사람이 여럿이면 다 같이 GM 으로 들어와도 된다 — 닉으로 구분된다.</p></div>
  ${recent(mine)}
  <div class="card"><h2>방 만들기</h2><p class="small muted">방은 관리자 계정만 만들 수 있다. <a href="#">계정으로 로그인</a>해서 로비에서 만든다.</p></div>
  <div class="card"><h2>방 들어가기</h2>
   <div class="row"><input type="text" id="joinId" placeholder="방 링크 또는 방 id" style="flex:1"><button class="btn" id="join">입장</button></div></div>
  ${mine.length ? '' : '<p class="hint">들어간 방은 이 기기에 기억해 두고 맨 위에 「최근 방」으로 보여 준다.</p>'}
  <p class="hint"><a href="#">← 계정으로 로그인</a></p>
 </div>`;
    {
      const ni = $('#lbNick'),
        save = () => {
          LS.set('om_nick', ni.value.trim());
          toast(ni.value.trim() ? `닉네임: ${ni.value.trim()}` : '닉네임을 비웠다');
        };
      $('#lbNickOk').onclick = save;
      ni.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) save();
      };
    }
    app.querySelectorAll('[data-rmdel]').forEach(
      b =>
        (b.onclick = e => {
          e.preventDefault();
          const id = b.dataset.rmdel;
          if (!confirm('이 기기의 최근 방 목록에서 뺄까? (방은 그대로 있다)')) return;
          LS.set(
            'om_rooms',
            LS.get('om_rooms', []).filter(r => r.id !== id)
          );
          renderLobby();
        })
    );
    {
      const mk = $('#mk');
      if (mk)
        mk.onclick = async () => {
          const name = $('#newName').value.trim() || '새 방';
          const sec = rnd(24);
          try {
            const id = await DBS().createRoom(name, sec);
            remember(id, name, sec);
            location.hash = 'r=' + id + '&gm=' + sec;
          } catch (e) {
            toast('방을 만들지 못했다: ' + e.message);
          }
        };
    }
    $('#join').onclick = () => {
      const v = $('#joinId').value.trim();
      const m = v.match(/#?r=([a-z0-9]+)(?:&gm=([a-z0-9]+))?/) || [null, v];
      if (!m[1]) return toast('방 id 를 넣어 줘');
      location.hash = 'r=' + m[1] + (m[2] ? '&gm=' + m[2] : '');
    };
  }
  function remember(id, name, gm) {
    const L = LS.get('om_rooms', []).filter(r => r.id !== id);
    L.unshift({ id, name, gm: gm || (LS.get('om_rooms', []).find(r => r.id === id) || {}).gm || '', at: Date.now() });
    LS.set('om_rooms', L.slice(0, 20));
  }
  /* 로비 맨 위: 최근 들어간 방 (이 기기에만 기억) */
  function ago(t) {
    if (!t) return '';
    const m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return '방금';
    if (m < 60) return m + '분 전';
    const h = Math.floor(m / 60);
    if (h < 24) return h + '시간 전';
    const d = Math.floor(h / 24);
    return d < 7 ? d + '일 전' : new Date(t).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' });
  }
  function recent(mine) {
    if (!mine.length) return '';
    return `<div class="card"><h2>최근 방</h2><ul class="rooms">${mine.map(r => `<li><b>${esc(r.name || r.id)}</b>${r.at ? `<span class="when">${esc(ago(r.at))}</span>` : ''}<span class="sp"></span>${r.gm ? `<a class="btn sm ${r === mine[0] ? 'pri' : ''}" href="${esc(gmLink(r.id, r.gm))}" title="GM 권한으로 들어간다">GM 으로</a><a class="btn sm ghost" href="${esc(roomLink(r.id) + '&pl=1')}" title="GM 링크가 있어도 플레이어로 — 자리에 앉아 PL 닉으로 논다">PL 로</a>` : `<a class="btn sm ${r === mine[0] ? 'pri' : ''}" href="${esc(roomLink(r.id))}">들어가기</a>`}<button class="rmdel" type="button" data-rmdel="${esc(r.id)}" title="목록에서 빼기" aria-label="목록에서 빼기">✕</button></li>`).join('')}</ul></div>`;
  }

  /* ---------- 방 ---------- */
  /* 12-01 망령 「전부 다」(방 만들기 창): 로비에서 방을 만들 때 고른 룰 시스템(시노비가미)을 그 방에 처음 들어가는 순간 rp.sys 에 적는다 */
  async function applyNewRoomSystem(id) {
    const sys = sessionStorage.getItem('om_newsys_' + id);
    if (!sys) return;
    sessionStorage.removeItem('om_newsys_' + id);
    try {
      const v = await DBS().setState(id, ST.secret, ['rp', 'sys'], sys);
      ST.state.rp.sys = sys;
      ST.v = Math.max(ST.v, v || 0);
    } catch (e) {}
  }
  async function openRoom(id, gm, asPl) {
    const app = $('#app');
    app.innerHTML = '<div class="lobby muted">방에 들어가는 중…</div>';
    let row;
    try {
      row = await DBS().getRoom(id);
    } catch (e) {
      app.innerHTML = `<div class="lobby">방을 읽지 못했다: ${esc(e.message)}<br><a href="#">로비로</a></div>`;
      return;
    }
    if (!row) {
      app.innerHTML = '<div class="lobby">그런 방이 없다. <a href="#">로비로</a></div>';
      return;
    }
    if (ST.room !== id) ST.chatAs = ''; /* 10-26: 다른 방의 화자(pm:…)가 따라오지 않게 */
    ST.room = id;
    ST.roomRow = row;
    ST._sub = false;
    ST.canGm = false;
    ST.asPlGm = null;
    if (window.OM_BATTLE_UI) window.OM_BATTLE_UI.resetLocal();
    ST.role = null;
    ST.secret = '';
    ST.seat = '';
    ST.name = '';
    ST.mySeats = null;
    let waiting = false; /* 승인 전 계정이라 구경만 */
    const seatInfo = LS.get('om_seat_' + id, null);
    const tok = ACCT.tok();
    /* 계정으로: 방 권한(GM · PL 자리)을 서버가 정한다. 「PL 로」(asPl) 는 예전 방식으로 */
    if (!gm && tok && !asPl) {
      let w = null;
      try {
        await DBS().acct.join(tok, id);
      } catch (e) {
        waiting = !!window.OM_DC && (await OM_DC.showWait(() => route()));
      }
      /* 10-24 망령: 로그인해서 들어오면 기본 PL 권한 (patch_2026-10-24_PL기본.sql) */ try {
        w = await DBS().whoami(id, 'u:' + tok);
      } catch (e) {}
      if (w === 'gm') {
        ST.role = 'gm';
        ST.secret = 'u:' + tok;
        ST.name = 'GM';
        ST.gmNick = LS.get('om_gmnick_' + id, '') || (ACCT.get() || {}).name || LS.get('om_nick', '') || '';
        remember(id, row.name, '');
      } else if (w) {
        ST.role = 'seat';
        ST.secret = 'u:' + tok;
        ST.seat = w;
        ST.name = LS.get('om_name_' + id, '') || (ACCT.get() || {}).name || w;
      }
      /* 11-08 망령 「웹툴에서도 자리 더 앉기」: 이 계정이 앉은 자리 전부 (서버에 patch_2026-11-08_여러자리.sql 이 없으면 null = 예전처럼 한 자리) */
      if (w !== 'gm') {
        try {
          const r = await DBS().mySeats(id, 'u:' + tok);
          ST.mySeats = r && Array.isArray(r.seats) ? r.seats.filter(Boolean) : null;
        } catch (e) {
          ST.mySeats = null;
        }
      }
    }
    /* 10-22 망령: 「PL 로」 로 들어온 계정 GM 도 「GM 으로」 돌아갈 수 있게 — 계정 권한을 따로 물어 둔다 */
    if (asPl && tok) {
      try {
        ST.canGm = (await DBS().whoami(id, 'u:' + tok)) === 'gm';
      } catch (e) {}
    }
    if (gm) {
      const w = await DBS().whoami(id, gm);
      if (w === 'gm') {
        ST.role = 'gm';
        ST.secret = gm;
        ST.name = 'GM';
        ST.gmNick = LS.get('om_gmnick_' + id, '') || LS.get('om_nick', '') || '';
        remember(id, row.name, gm);
      } else toast('GM 비밀값이 맞지 않는다');
    }
    if (!ST.role && seatInfo && seatInfo.secret) {
      const w = await DBS().whoami(id, seatInfo.secret);
      if (w && w !== 'gm') {
        ST.role = 'seat';
        ST.secret = seatInfo.secret;
        ST.seat = w;
        ST.name = seatInfo.name || w;
      }
    }
    if (!ST.role && !tok && !gm) {
      const only = !!(row.settings || {}).accountOnly;
      let guest = false;
      try {
        guest = !!sessionStorage.getItem('om_guest_' + id);
      } catch (e) {}
      if (only || !guest) {
        renderLogin(only ? `「${row.name || id}」 은 계정 전용 방이다 — 로그인해야 들어갈 수 있다` : `「${row.name || id}」 에 들어가려면 로그인`, {
          room: id,
          noGuest: only
        });
        return;
      }
    }
    if (!ST.role) {
      remember(id, row.name, '');
      ST.name = LS.get('om_name_' + id, '') || (tok && !asPl && (ACCT.get() || {}).name) || LS.get('om_nick', '') || '';
    }
    const st = await loadStateRetry(id, app, row.name);
    if (st === LOAD_FAIL) return;
    ST.state = (st && st.data) || {};
    ST.v = (st && st.v) || 0;
    PATCH.pend.clear();
    /* GM 이 방을 열면 좌석이 쓸 상자(roster · pub · graph · skill · dex)를 먼저 만들어 둔다 — 서버의 jsonb_set 은 부모가 없으면 조용히 실패하니까 */
    if (ST.role === 'gm') {
      const need = {
        roster: { trainers: {}, mons: {} },
        pub: {},
        ready: {},
        graph: { nodes: {}, edges: {} },
        skill: {},
        dex: {},
        rp: {},
        battle: {}
      };
      for (const k in need) {
        if (typeof ST.state[k] !== 'object' || ST.state[k] === null) {
          try {
            const v = await DBS().setState(id, ST.secret, [k], need[k]);
            ST.state[k] = need[k];
            ST.v = Math.max(ST.v, v || 0);
          } catch (e) {}
        } else if (k === 'roster') {
          for (const kk of ['trainers', 'mons'])
            if (typeof ST.state.roster[kk] !== 'object' || ST.state.roster[kk] === null) {
              try {
                const v = await DBS().setState(id, ST.secret, ['roster', kk], {});
                ST.state.roster[kk] = {};
                ST.v = Math.max(ST.v, v || 0);
              } catch (e) {}
            }
        }
      }
    }
    if (ST.role === 'gm') await applyNewRoomSystem(id);
    logOlderReset();
    ST.log = logEditsIn(await DBS().getLogTail(id, 200));
    ST.lastLogId = ST.log.length ? ST.log[ST.log.length - 1].id : 0;
    sceneMarkLoad(id);
    /* 새로고침해도 「PL 로 보기」 유지 (이 탭에서만) */
    /* 11-07 망령 「GM 이어도 PL 로 자리 한번 앉으면 다음부턴 기본적으론 그 자리 PL 로」: 이 탭 기록(sessionStorage)이 없으면 이 브라우저에 남긴 자리(om_aspl_keep_<방>)로 — 그 자리가 아직 방에 있을 때만. 「GM 으로」를 누르면 잊는다 */
    if (ST.role === 'gm') {
      try {
        let a = JSON.parse(sessionStorage.getItem('om_aspl_' + id) || 'null');
        let kept = false;
        if (!a) {
          const k = LS.get('om_aspl_keep_' + id, null);
          const S0 = ST.state || {};
          if (k && k.seat && (((S0.roster || {}).trainers || {})[k.seat] || ((S0.battle || {}).trainers || {})[k.seat] || (S0.seats || {})[k.seat])) {
            a = { seat: k.seat };
            kept = true;
            try {
              sessionStorage.setItem('om_aspl_' + id, JSON.stringify(a));
            } catch (e) {}
          }
        }
        if (a) {
          if (kept)
            setTimeout(() => {
              if (ST.room === id && ST.asPlGm) toast(`지난번처럼 「${ST.name}」 자리 PL 로 들어왔다 — GM 화면은 「GM 으로」`);
            }, 600);
          ST.asPlGm = { secret: ST.secret, gmNick: ST.gmNick };
          ST.role = a.seat ? 'seat' : null;
          ST.seat = a.seat || '';
          {
            const t = a.seat
              ? ((ST.state.roster || {}).trainers || {})[a.seat] ||
                ((ST.state.battle || {}).trainers || {})[a.seat] ||
                (ST.state.seats || {})[a.seat] ||
                {}
              : {};
            ST.name = t.name || a.seat || '구경';
          }
          ST.canGm = true;
        }
      } catch (e) {}
    }
    ST.asPlGm = ST.asPlGm && ST.role !== 'gm' ? ST.asPlGm : null;
    CHAN.cur = 's';
    ST._toBottom = true;
    renderRoom();
    setTimeout(() => {
      if (ST.room !== id) return;
      for (const k of ['phteam', 'bbs', 'tour', 'hall']) ensure(k).catch(() => {});
      ensure('phone')
        .then(P => P.smsEnter())
        .catch(e => console.warn('[오레마스] 휴대폰 문자 읽기', e));
      if (window.OM_REST) window.OM_REST.wakeSeat().catch(e => console.warn('[오레마스] 휴면 깨우기', e));
    }, 2500); /* 11-03: 휴대폰 · 게시판 · 둘러보기 · 전당(배틀 비우기 때 저장 제안)은 방이 뜬 뒤 한숨 돌리고 */
    ST.subH = {
      onPatch,
      onPresence,
      onEvent: p => {
        PATCH.last = Date.now();
        if (p && p.t === 'hello') onHello(p);
        if (window.OM_RP_UI && p && p.t === 'typing') window.OM_RP_UI.onTyping(p);
        if (window.OM_RP_UI && p && p.t === 'typingx') window.OM_RP_UI.onTypingStop(p);
        if (p && p.t === 'wh' && ST.role) pollWhispers();
        if (window.OM_CUTIN && p && p.t === 'cutin') window.OM_CUTIN.onEvent(p);
        if (window.OM_EMO && p && p.t === 'emo' && VIEW === 'rp') window.OM_EMO.onEvent(p);
        if (window.OM_RP_UI && p && p.t === 'emo' && VIEW === 'battle') window.OM_RP_UI.bsayEmote(p);
        if (window.OM_HALL_UI && p && p.t === 'hall') window.OM_HALL_UI.onEvent(p);
        if (window.OM_BBS_UI && p && p.t === 'bbs') window.OM_BBS_UI.onEvent(p);
        if (window.OM_RP_UI && p && p.t === 'clue' && window.OM_RP_UI.onClueEv) window.OM_RP_UI.onClueEv(p);
      },
      onState: (d, v) => {
        if (v >= ST.v) {
          ST.state = d;
          ST.v = v;
          renderScene();
          if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.watch) window.OM_BATTLE_UI.watch().catch(e => console.warn(e));
        }
      },
      onLog: r => {
        PATCH.last = Date.now();
        logFill();
        if (isLogEdit(r)) {
          logEditsIn([r], ST.log);
          ST.lastLogId = Math.max(ST.lastLogId, r.id);
          LOGV++;
          return renderLog(true);
        }
        logEditsIn([r]);
        if (r.id > ST.lastLogId) {
          ST.log.push(r);
          ST.lastLogId = r.id;
          renderLog(true);
          notifyLog(r);
          mobNote(r);
          if (window.OM_RP_UI) window.OM_RP_UI.onChat(r);
        } else if (!ST.log.some(x => x.id === r.id)) {
          ST.log.push(r);
          ST.log.sort((x, y) => x.id - y.id);
          renderLog(true);
        }
      },
      onStatus: s => {
        const el = $('#conn');
        if (el) {
          el.textContent = s === 'SUBSCRIBED' ? '● 실시간' : '○ ' + s;
          el.style.color = s === 'SUBSCRIBED' ? 'var(--acc2)' : 'var(--mute)';
        }
        RT.st = s;
        RT.at = Date.now();
        if (s === 'SUBSCRIBED') {
          startPresence();
          if (ST._sub) resync('재연결');
          else checkState('구독');
          ST._sub = true;
        }
      }
    };
    PRES.who = {};
    ST.unsub = DBS().subscribe(id, ST.subH);
    if (ST.role) {
      pollWhispers();
      ST.wtimer = setInterval(() => {
        if (document.visibilityState === 'visible') pollWhispers();
      }, WHISPER_POLL_MS);
    } /* 10-28 이그레스: 숨겨진 창은 쉰다 (다시 보이면 resync 가 한 번 읽는다) */
    if (!ST.role && !ST.asPlGm && !waiting) openSeatPicker();
    if (window.OM_NOTES && window.OM_NOTES.afterOpen) window.OM_NOTES.afterOpen();
  } /* 10-29: 세션 노트 잇기 확인 · 「⚔ 웹툴로」 트레이너 받기 */

  /* 실시간 로그가 한꺼번에 몰리면(퇴장 · 등장 · 자동 효과가 동시에) 순서가 뒤바뀌거나 몇 줄이 아예 안 오는 일이 있었다 (10-26 FFA 시험: 4줄 누락) —
 늦게 온 줄은 제자리에 끼우고, 로그가 들어오면 2.5초 뒤 그 사이 서버 로그를 한 번 더 읽어 빠진 줄을 채운다 */
  const LOGFILL = { t: null, base: null };
  function logFill() {
    if (!ST.room) return;
    if (LOGFILL.base == null) LOGFILL.base = ST.lastLogId;
    clearTimeout(LOGFILL.t);
    LOGFILL.t = setTimeout(async () => {
      const room = ST.room,
        base = LOGFILL.base;
      LOGFILL.base = null;
      try {
        const rows = await DBS().getLog(room, base, 200);
        if (ST.room !== room || !rows || !rows.length) return;
        const have = new Set(ST.log.map(x => x.id));
        const fresh = rows.filter(r => !have.has(r.id));
        if (!fresh.length) return;
        const add = logEditsIn(fresh, ST.log);
        if (add.length < fresh.length) LOGV++;
        ST.log.push(...add);
        ST.log.sort((x, y) => x.id - y.id);
        ST.lastLogId = Math.max(ST.lastLogId, ...fresh.map(r => r.id));
        renderLog(true);
        notifyMissed(add);
      } catch (e) {}
    }, 2500);
  }
  /* 실시간이 끊겼다 다시 붙거나(노트북 절전 · 폰 백그라운드) 창이 다시 보이면, 그사이 놓친 로그와 상태를 다시 읽는다 (점검 3-9) */
  let RESYNC = null;
  function resync(why) {
    if (!ST.room) return Promise.resolve();
    if (RESYNC) return RESYNC;
    const room = ST.room;
    RESYNC = (async () => {
      try {
        const fresh = [];
        for (let i = 0; i < 20; i++) {
          const rows = await DBS().getLog(room, ST.lastLogId, 500);
          if (ST.room !== room) return;
          for (const r of rows)
            if (r.id > ST.lastLogId) {
              ST.lastLogId = r.id;
              if (isLogEdit(r)) {
                logEditsIn([r], ST.log);
                LOGV++;
                continue;
              }
              logEditsIn([r]);
              ST.log.push(r);
              fresh.push(r);
            }
          if (rows.length < 500) break;
        }
        const got = fresh.length;
        if (got) {
          renderLog(true);
          notifyMissed(fresh);
          /* 놓친 줄은 무대 기록에만 넣고, 무대 자막·효과음은 마지막 한 줄만 (한꺼번에 울리지 않게) */
          const R = window.OM_RP_UI;
          if (R) {
            if (got > 1 && R.feedLog) R.feedLog(fresh.slice(0, -1));
            R.onChat(fresh[got - 1]);
          }
        }
        const newer = await checkState(why);
        if (ST.room !== room) return; /* 10-23 이그레스: 버전만 확인하고, 앞서 있을 때만 전체를 읽는다 */
        if (ST.role) pollWhispers();
        if (got || newer) console.info('[오레마스] 다시 맞춤', why, got + '줄');
      } catch (e) {
        console.warn('[오레마스] 다시 맞추기 실패', e);
      } finally {
        RESYNC = null;
      }
    })();
    return RESYNC;
  }
  /* 10-25 망령 제보: 모바일에서 배틀 · 채팅이 안 올라옴 — 폰이 화면을 끄거나 다른 앱에 갔다 오면 실시간 소켓이 열린 척 죽어 있을 수 있다.
   ① 20초 넘게 가려졌다 돌아오면 소켓을 새로 붙이고 ② 실시간이 끊긴 채(구독 아님)면 10초 뒤 다시 붙이고 ③ 신호가 25초 없으면 로그 · 상태를 함께 다시 읽는다 */
  const RT = { st: '', at: 0, hid: 0 };
  let RJ = null;
  function rtRejoin(why) {
    if (!ST.room || !ST.subH || RJ) return;
    const room = ST.room; /* 소켓을 먼저 끊어야 죽은 소켓에서 떠나기 응답을 기다리지 않는다 */
    RJ = (async () => {
      try {
        if (DBS().rtReset) DBS().rtReset();
        const u = ST.unsub;
        ST.unsub = null;
        if (u) await Promise.race([u(), new Promise(r => setTimeout(r, 3000))]);
        if (ST.room !== room) return;
        ST.unsub = DBS().subscribe(room, ST.subH);
        console.info('[오레마스] 실시간 다시 붙임', why);
      } catch (e) {
        console.warn('[오레마스] 실시간 다시 붙이기 실패', e);
      } finally {
        RJ = null;
      }
    })();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      RT.hid = Date.now();
      return;
    }
    if (!ST.room) return;
    const away = RT.hid ? Date.now() - RT.hid : 0;
    RT.hid = 0;
    if (away > 20000 || RT.st !== 'SUBSCRIBED') rtRejoin('다시 보임');
    resync('다시 보임');
  });
  setInterval(() => {
    if (!ST.room || document.visibilityState !== 'visible') return;
    if (RT.st && RT.st !== 'SUBSCRIBED' && Date.now() - RT.at > 10000) {
      RT.at = Date.now();
      rtRejoin(RT.st);
    }
  }, 5000);
  window.addEventListener('online', () => {
    if (ST.room) resync('온라인');
  });
  /* 10-25 망령: 모바일이 옛 index.html 을 붙들고 있으면(깃허브 페이지 캐시 10분 · 탭 복원) 새 버전을 못 받는다 — 올라온 index 의 ?v= 가 지금 읽은 것과 다르면 알린다.
   cache:'reload' 로 받아 두니 띠를 눌러 새로고침하면 바로 새 index 를 읽는다 */
  const VER_HAVE = () =>
    [...document.scripts, ...document.querySelectorAll('link[rel=stylesheet]')]
      .map(s => s.src || s.href || '')
      .filter(u => /[?&]v=[\w.-]+/.test(u))
      .map(u => u.replace(/^.*\/(?=[^/]+\?)/, '').replace(/\?.*?v=([\w.-]+).*$/, '@$1'));
  let verT = 0,
    verShown = false;
  async function verCheck(force) {
    if (verShown || (!force && Date.now() - verT < 60000)) return;
    verT = Date.now();
    try {
      const r = await fetch('index.html', { cache: 'reload' });
      if (!r.ok) return;
      const t = await r.text();
      const have = new Set(VER_HAVE());
      if (!have.size) return;
      const want = [...t.matchAll(/(?:src|href)="([^"]+\?v=[\w.-]+)"/g)].map(m =>
        m[1].replace(/^.*\/(?=[^/]+\?)/, '').replace(/\?.*?v=([\w.-]+).*$/, '@$1')
      );
      if (want.some(w => !have.has(w))) verBar();
    } catch (e) {}
  }
  function verBar() {
    if (verShown) return;
    verShown = true;
    const d = document.createElement('button');
    d.id = 'verbar';
    d.type = 'button';
    d.textContent = '새 버전이 올라왔어요 · 눌러서 새로고침';
    d.onclick = () => location.reload();
    document.body.appendChild(d);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') verCheck();
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted) verCheck(1);
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') verCheck();
  }, 300000);
  setTimeout(() => verCheck(1), 8000);

  /* 10-23 이그레스: 방 상태는 바뀐 칸만 받는다 — supabase/patch_2026-10-23_이그레스.sql 의 'st' 신호 {v, path, value} (value 가 null 이면 그 칸을 지운다).
   버전 순서대로 고치고, 빈 버전이 1.5초 넘게 안 채워지거나 「전체」 신호가 오면 그때만 상태 전체를 다시 읽는다.
   패치 전 서버에서는 신호 없이 예전처럼 onState 로 상태 전체가 온다. 내가 쓴 것도 신호로 돌아와야 버전이 오른다 (화면은 setRaw 가 먼저 고친다) */
  const PATCH = { pend: new Map(), t: null, last: 0, pull: null };
  /* 경로를 따라 사본을 떠서 고친다 — 남이 들고 있는 옛 상태 조각은 그대로 (예전처럼 신호마다 새 상태) */
  function putPath(o, path, value) {
    const root = Object.assign({}, o || {});
    let x = root;
    for (let i = 0; i < path.length - 1; i++) {
      const c = x[path[i]];
      const n = c && typeof c === 'object' && !Array.isArray(c) ? Object.assign({}, c) : {};
      x[path[i]] = n;
      x = n;
    }
    const k = path[path.length - 1];
    if (value === null || value === undefined) delete x[k];
    else x[k] = value;
    return root;
  }
  /* 11-03 감우: 신호가 잇달아 오면(여러 칸 쓰기 · 턴 종료) 신호마다 전체를 다시 그리던 것 — 한 프레임에 한 번만. 가려진 탭은 rAF 가 멈추니 짧은 타이머로 */
  let SC_P = false;
  function stateChanged() {
    if (SC_P) return;
    SC_P = true;
    const run = () => {
      SC_P = false;
      renderScene();
      if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.watch) window.OM_BATTLE_UI.watch().catch(e => console.warn(e));
    };
    if (document.visibilityState === 'visible') requestAnimationFrame(run);
    else setTimeout(run, 40);
  }
  function onPatch(p) {
    if (!p || !ST.room) return;
    const v = +p.v || 0;
    PATCH.last = Date.now();
    if (!(v > ST.v)) return;
    if (p.full || (!p.same && !(Array.isArray(p.path) && p.path.length))) {
      pullState('전체 신호', true);
      return;
    }
    PATCH.pend.set(v, p);
    if (drainPatch()) stateChanged();
  }
  function drainPatch() {
    let n = 0;
    while (PATCH.pend.has(ST.v + 1)) {
      const p = PATCH.pend.get(ST.v + 1);
      PATCH.pend.delete(ST.v + 1);
      if (!p.same) {
        ST.state = putPath(ST.state, p.path.map(String), p.value);
        n++;
      }
      ST.v++;
    }
    if (n && WQ.ops.length) wqReapply(); /* 11-06: 아직 안 보낸 내 쓰기가 신호에 덮이지 않게 */
    for (const k of [...PATCH.pend.keys()]) if (k <= ST.v) PATCH.pend.delete(k);
    clearTimeout(PATCH.t);
    if (PATCH.pend.size)
      PATCH.t = setTimeout(() => {
        if (PATCH.pend.size) pullState('빈 버전');
      }, 1500);
    return n;
  }
  /* 10-28 이그레스: 방에 들어올 때 — 이 브라우저에 저장해 둔 마지막 상태(방 하나만)가 있으면 그 뒤 신호만 받아 이어 붙인다. 못 하면 전체 */
  const STC = { k: id => 'om_st_' + id, at: 0, v: 0 };
  function stCacheGet(id) {
    try {
      const x = JSON.parse(localStorage.getItem(STC.k(id)) || 'null');
      return x && x.v > 0 && x.data && typeof x.data === 'object' ? x : null;
    } catch (e) {
      return null;
    }
  }
  function stCacheSave() {
    if (!ST.room || !ST.v || ST.v === STC.v || WQ.ops.length || WQ.run) return;
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith('om_st_') && k !== STC.k(ST.room)) localStorage.removeItem(k);
      }
      localStorage.setItem(STC.k(ST.room), JSON.stringify({ v: ST.v, data: ST.state }));
      STC.v = ST.v;
      STC.at = Date.now();
    } catch (e) {
      try {
        localStorage.removeItem(STC.k(ST.room));
      } catch (e2) {}
    }
  }
  /* 12-05 망령 「새로고침하려니 방에 들어가는 중 로딩이 엄청 길게」: 큰 방(1.2MB)은 서버가 바쁠 때 om_get_state 가 시간 초과(57014)로 끊기는데,
    그 오류가 그대로 던져져 「방에 들어가는 중…」에서 멈춰 있었다 — 몇 번 다시 읽고, 끝내 못 읽으면 까닭과 「다시 시도」를 보인다 */
  const LOAD_FAIL = {};
  const LOAD_TRIES = 4;
  async function loadStateRetry(id, app, name) {
    let last = null;
    for (let i = 1; i <= LOAD_TRIES; i++) {
      if (ST.room !== id) return LOAD_FAIL;
      try {
        return await loadState(id);
      } catch (e) {
        last = e;
        console.warn('[오레마스] 방 상태 읽기 실패', i, e);
        if (i < LOAD_TRIES) {
          app.innerHTML = `<div class="lobby muted">방에 들어가는 중… 서버가 바빠 다시 읽는 중 (${i + 1}/${LOAD_TRIES})</div>`;
          await new Promise(r => setTimeout(r, 1500 * i));
        }
      }
    }
    if (ST.room !== id) return LOAD_FAIL;
    app.innerHTML = `<div class="lobby">「${esc(name || id)}」 상태를 읽지 못했다: ${esc((last && last.message) || '')}<br><button class="btn pri" id="loadRetry">다시 시도</button> <a href="#">로비로</a></div>`;
    const b = $('#loadRetry', app);
    if (b) b.onclick = () => route();
    return LOAD_FAIL;
  }
  async function loadState(id) {
    const ca = stCacheGet(id);
    if (ca && DBS().patchesSince) {
      try {
        const L = await DBS().patchesSince(id, ca.v);
        if (L) {
          let s = ca.data,
            v = ca.v,
            ok = true;
          for (const p of L.slice().sort((a, b) => a.v - b.v)) {
            if (+p.v !== v + 1 || p.full || (!p.same && !(Array.isArray(p.path) && p.path.length))) {
              ok = false;
              break;
            }
            if (!p.same) s = putPath(s, p.path.map(String), p.value);
            v++;
          }
          if (ok) {
            console.info('[오레마스] 저장해 둔 상태에 이어받음', ca.v, '→', v);
            STC.v = 0;
            return { data: s, v };
          }
        }
      } catch (e) {
        console.warn('[오레마스] 이어받기 실패', e);
      }
    }
    return DBS().getState(id);
  }
  setInterval(() => {
    if (Date.now() - STC.at > 60000) stCacheSave();
  }, 20000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stCacheSave();
  });
  addEventListener('pagehide', stCacheSave);
  /* 10-28 이그레스: 전체(큰 방은 560KB)를 읽기 전에 놓친 신호만 이어받아 본다 — 휴대폰을 껐다 켤 때 · 빈 버전. 「전체」 신호일 때는 바로 전체 */
  async function catchUp(room) {
    if (!DBS().patchesSince) return false;
    const v0 = ST.v;
    let L;
    try {
      L = await DBS().patchesSince(room, v0);
    } catch (e) {
      console.warn('[오레마스] 이어받기 실패', e);
      return false;
    }
    if (ST.room !== room || !L) return false;
    for (const p of L) {
      const v = +p.v || 0;
      if (v <= ST.v) continue;
      if (p.full || (!p.same && !(Array.isArray(p.path) && p.path.length))) return false;
      PATCH.pend.set(v, p);
    }
    const n = drainPatch();
    if (n) stateChanged();
    if (PATCH.pend.size) return false;
    if (L.length) console.info('[오레마스] 놓친 신호 이어받음', ST.v - v0);
    return true;
  }
  function pullState(why, full) {
    if (PATCH.pull) return PATCH.pull;
    const room = ST.room;
    if (!room) return Promise.resolve(false);
    PATCH.pull = (async () => {
      try {
        if (!full && ST.v && (await catchUp(room))) return true;
        if (ST.room !== room) return false;
        const st = await DBS().getState(room);
        if (ST.room !== room || !st) return false;
        if ((st.v || 0) <= ST.v) {
          if (drainPatch()) stateChanged();
          return false;
        }
        ST.state = st.data || {};
        ST.v = st.v || 0;
        drainPatch();
        wqReapply();
        stateChanged();
        console.info('[오레마스] 상태 다시 읽음', why);
        return true;
      } catch (e) {
        console.warn('[오레마스] 상태 다시 읽기 실패', e);
        return false;
      } finally {
        PATCH.pull = null;
      }
    })();
    return PATCH.pull;
  }
  /* 버전만 가볍게 확인하고, 서버가 앞서 있으면 그때 전체를 읽는다 */
  async function checkState(why) {
    const room = ST.room;
    if (!room) return false;
    try {
      const r = await DBS().getStateV(room);
      if (ST.room !== room || !r) return false;
      return (r.v || 0) > ST.v ? await pullState(why) : false;
    } catch (e) {
      console.warn('[오레마스] 버전 확인 실패', e);
      return false;
    }
  }
  /* 신호를 놓쳤을 때의 안전망: 25초 넘게 신호가 없으면 30초마다 버전만 확인 */
  setInterval(() => {
    if (ST.room && document.visibilityState === 'visible' && Date.now() - PATCH.last > 25000) resync('점검');
  }, 30000); /* 10-25: 상태만이 아니라 놓친 로그(채팅)도 */

  /* 11-07 23:00 망령 「PL 권한인데도 왜 GM 귓속말이 보이지」: 귓속말을 볼 수 있는가 — GM 화면만 전부. 자리(「PL 로」 앉은 GM 포함)는 나에게 온 것 · 내가 보낸 것(저절로 생긴 비공개 줄은 빼고)만.
   「PL 로」 앉은 GM 은 서버가 GM 몫으로 전부 돌려주므로 여기서 거른다 */
  /* 11-08 20:24 망령 「GM 이어도 배틀 탭 PL 권한(GM 불간섭, rp.gmHands=false)일 땐 이거 안 보여야지」: 그동안 GM 화면은 플레이어 자리로 간 비공개 줄(priv · gmPriv — 등장 때 켠 상시류 · 숨은 소지품 · 특성)을 숨긴다. GM 몫(to:'gm')과 사람끼리 귓속말은 그대로.
   raw = 받아 둘 때(pollWhispers) — 불간섭을 끄면 다시 보이게 로그에는 넣어 둔다 */
  /* 11-14 망령 「GM 이어도 닉이 다르면 다른 사람」: PL 권한은 GM 마다(rp.gmFair[계정 키]) · GM 몫 비공개 줄도 불러온 GM(gmAcct = 트레이너 byAcct)이 따로 있으면 그 GM 의 것 —
   PL 권한인 GM 은 다른 GM 이 불러온 파티의 비공개 줄도 안 본다. 예전 줄(gmAcct 없음)은 지금 배틀의 그 포켓몬 트레이너 byAcct 로 판단 */
  function gmKey() {
    return acctKey() || 'gm';
  }
  function gmFairOn() {
    const rp = (ST.state || {}).rp || {};
    return ST.role === 'gm' && (rp.gmHands === false || !!(rp.gmFair || {})[gmKey()]);
  }
  function lineAcct(d) {
    if (d.gmAcct != null) return d.gmAcct;
    try {
      const B0 = (ST.state || {}).battle || {};
      const m = d.mid && (B0.mons || {})[d.mid];
      const t = m && (B0.trainers || {})[m.tid];
      return (t && t.by === 'gm' && t.byAcct) || '';
    } catch (e) {
      return '';
    }
  }
  function otherGm(d) {
    if (d.to !== 'gm') return false;
    const a = lineAcct(d);
    return !!a && a !== gmKey();
  }
  /* 11-14 18:04 망령 「배틀 중 PL 권한은 GM 으로 접속해도 PL 처럼 PVP 하려고 있는 버튼」 · B 「PL 권한은 GM 눈을 가린다」: PL 권한인 GM 은 자기가 불러온 파티(gmAcct = 내 키)의 비공개 줄만 본다 — 플레이어 자리 몫 · 다른 GM 몫 · 주인을 모르는 GM 몫은 숨긴다 */
  function gmFairHide(d) {
    if (!gmFairOn() || !(d.priv || d.gmPriv) || !d.to) return false;
    if (d.to !== 'gm') return true;
    return lineAcct(d) !== gmKey();
  }
  function wVis(d, raw) {
    d = d || {};
    if (ST.role === 'gm') return raw || !gmFairHide(d);
    const me = ST.seat || '';
    if (me && d.to === me) return true;
    if (d.priv || d.gmPriv) return false;
    if (me && d.from === me) return true;
    return !ST.asPlGm;
  }
  /* 12-02 망령 「줄일 방도가 어떻게 없나」(전송량): 귓속말은 4초마다 묻던 것(하루 18,000건)을 「보낸 쪽이 쏘는 신호(ev · t:'wh')가 오면 읽기」로 —
    신호를 놓쳤을 때(옛 판 화면이 보낸 것 · 끊긴 사이)를 위해 45초마다 한 번은 그대로 묻는다 */
  const WHISPER_POLL_MS = 45000;
  async function pollWhispers() {
    try {
      const ws = await DBS().whispers(ST.room, ST.secret, ST.lastWhisper);
      if (!ws || !ws.length) return;
      ws.forEach(w => {
        ST.lastWhisper = Math.max(ST.lastWhisper, w.id);
        if (!wVis(w.data, 1)) return;
        /* 11-07 숨은 소지품 · 특성 줄: 보낸 쪽(상대)에겐 안 보인다 */ if (!ST.log.find(x => x.id === w.id)) ST.log.push(w);
      });
      ST.log.sort((a, b) => a.id - b.id);
      renderLog(true);
    } catch (e) {}
  }

