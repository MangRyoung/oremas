  /* ── 조각 04_state.js — 상태 쓰기 · 실시간 받기 ── */
  /* ---------- 상태 쓰기 ---------- */
  /* 11-04 망령 (관사 보스방): 「저장 실패: canceling statement due to statement timeout」 한 번에 피격 적용이 날아갔다 — 잠깐 막힌 쓰기(시간 초과 · 연결)는 두 번까지 다시 쓴다 */
  const TRANSIENT = /timeout|statement|fetch|network|load failed|50[234]|gateway|ECONN|socket/i;
  async function retryT(fn) {
    let last;
    for (let i = 0; i < 3; i++) {
      try {
        return await fn();
      } catch (e) {
        last = e;
        if (!TRANSIENT.test(String((e && e.message) || e)) || i === 2) throw e;
        await new Promise(r => setTimeout(r, 500 * (i + 1)));
      }
    }
    throw last;
  }
  async function setRaw(path, value) {
    /* 2026-11-03: GM 이 중간 칸을 {} 로 먼저 쓰던 선행 쓰기를 뺐다 — 서버 om_jset 이 중간 칸을 만들어 주고, 좌석이 막 만든 칸(지시 · 준비)을 GM 화면의 옛 사본 기준 {} 로 덮을 수 있었다.
     좌석 · GM 모두 경로 그대로 쓴다. (2026-10-20: 예전엔 부모까지 올라가 통째로 썼는데, 서버에 이미 있던 칸을 덮을 수 있고 권한 검사의 NULL 구멍에 기대고 있어서 뺐다) */
    const v = await retryT(() => DBS().setState(ST.room, ST.secret, path, value));
    applyLocal(path, value);
    /* 10-23 이그레스: 버전은 여기서 올리지 않는다 — 그 사이 남이 쓴 칸의 신호를 버리지 않게. 내 쓰기도 'st' 신호(또는 패치 전 서버의 onState)로 돌아와 버전이 오른다 */
    return v;
  }
  /* 낙관적 반영: 실시간이 오기 전에 화면부터 */
  function applyLocal(path, value) {
    if (path && path.length) {
      let o = ST.state;
      for (let i = 0; i < path.length - 1; i++) {
        if (typeof o[path[i]] !== 'object' || o[path[i]] == null) o[path[i]] = {};
        o = o[path[i]];
      }
      if (value === null || value === undefined) delete o[path[path.length - 1]];
      else o[path[path.length - 1]] = value;
    } else ST.state = value || {};
  }
  /* 11-06 감우 「배틀 딜레이 ①」: 줄줄이 저장 묶기.
   예전엔 set 하나가 서버를 한 번 오간 뒤에야 다음 set 이 나갔다 — 등장 · 공개 · 턴 넘김처럼 await set 이 5~7개 이어지는 흐름은 왕복(한 번 0.3~1초)이 그 수만큼 쌓였다.
   이제 set · setMany 는 화면(ST.state)에 먼저 반영하고 쓰기를 줄에 세운 뒤 바로 돌아온다. 같은 순간(다음 타이머 전)까지 쌓인 쓰기는 om_jset_many 한 번으로 보낸다.
   · 보내는 건 한 번에 한 묶음씩, 들어온 순서대로 (앞 묶음이 서버에 닿은 뒤 다음 묶음).
   · 묶음이 막히면(권한 등 일시 오류가 아닌 것) 칸마다 다시 써서 되는 칸은 쓴다 — 예전 칸마다 쓰기와 같은 결과. 하나라도 실패하면 알리고 서버 상태를 다시 읽는다.
   · 아직 안 보낸 쓰기는 서버 상태를 다시 읽거나 신호가 와도 화면에 다시 얹는다 (곧 서버에도 그렇게 써지므로).
   · 서버에 닿은 것까지 기다려야 하면 await flush() 또는 setNow */
  const WQ = { ops: [], wait: [], t: 0, run: null, room: null, sec: null };
  function wqUnder(p, q) {
    if (p.length < q.length) return false;
    for (let i = 0; i < q.length; i++) if (String(p[i]) !== String(q[i])) return false;
    return true;
  } /* p 가 q 와 같거나 q 아래 */
  /* 뒤에 같은 칸이나 그 위 칸을 통째로 쓰는 쓰기가 있으면 앞의 것은 보낼 필요가 없다 */
  function wqSqueeze(ops) {
    const out = [];
    for (let i = 0; i < ops.length; i++) {
      const p = ops[i][0];
      let dead = false;
      for (let j = i + 1; j < ops.length; j++)
        if (wqUnder(p, ops[j][0])) {
          dead = true;
          break;
        }
      if (!dead) out.push(ops[i]);
    }
    return out;
  }
  /* 12-05 망령 「만들어」 (하시히메 『영혼의 장작』 「필드 위의 포켓몬이 「빈사」가 된 턴」): 포켓몬의 HP 를 0 으로 만드는 쓰기에 battle.koTurn = 그 턴을 덧붙인다.
     쓰러지는 길(공격 · 턴 종료 · 미룬 대미지 · 손 고침 …)이 여럿이라 쓰기 줄 한곳에서 본다 — 효과 엔진이 b.koTurn === b.turn 으로 읽는다 */
  function koCurs(p, v) {
    const at = (mons, out) => Object.keys(mons || {}).forEach(mid => out.push([mid, (((mons || {})[mid] || {}).hp || {}).cur]));
    const out = [];
    if (p[0] !== 'battle' || p.length > 5) return out;
    if (p.length === 1) at((v || {}).mons, out);
    else if (p[1] !== 'mons') return out;
    else if (p.length === 2) at(v, out);
    else if (p.length === 3) at({ [p[2]]: v }, out);
    else if (p[3] === 'hp') out.push([p[2], p.length === 4 ? (v || {}).cur : p[4] === 'cur' ? v : undefined]);
    return out;
  }
  function koStamp(ops) {
    const b = (ST.state && ST.state.battle) || {};
    const turn = +b.turn || 0;
    if (!turn || +b.koTurn === turn) return [];
    const hit = ops.some(([p, v]) =>
      koCurs(p.map(String), v).some(([mid, cur]) => cur != null && +cur <= 0 && +((((b.mons || {})[mid] || {}).hp || {}).cur || 0) > 0)
    );
    return hit ? [[['battle', 'koTurn'], turn]] : [];
  }
  function wqPush(ops) {
    ops = ops.concat(koStamp(ops));
    if (WQ.room !== ST.room) {
      WQ.ops = [];
      WQ.wait.splice(0).forEach(f => f(false));
      WQ.room = ST.room;
      WQ.sec = ST.secret;
    }
    WQ.sec = ST.secret;
    for (const [p, v] of ops) {
      undoRecord(p.map(String), v);
      applyLocal(p, v);
      WQ.ops.push([p.map(String), v === undefined ? null : v]);
    }
    const pr = new Promise(res => WQ.wait.push(res));
    wqKick();
    return pr;
  }
  function wqKick() {
    if (WQ.t || WQ.run || !WQ.ops.length) return;
    WQ.t = setTimeout(wqFlush, 0);
  }
  /* 아직 안 보낸 쓰기를 화면 상태에 다시 얹는다 (서버 상태를 통째로 다시 읽었거나 신호가 덮었을 때) */
  function wqReapply() {
    for (const [p, v] of WQ.ops) applyLocal(p, v);
  }
  async function wqSend(ops, room, sec) {
    if (ops.length === 1) {
      await retryT(() => DBS().setState(room, sec, ops[0][0], ops[0][1]));
      return '';
    }
    let r = null,
      err = null;
    if (DBS().setStateMany) {
      try {
        r = await retryT(() =>
          DBS().setStateMany(
            room,
            sec,
            ops.map(([p, v]) => ({ path: p, value: v }))
          )
        );
      } catch (e) {
        err = e;
      }
    }
    if (!err && r !== null) return '';
    let msg = '';
    for (const [p, v] of ops) {
      try {
        await retryT(() => DBS().setState(room, sec, p, v));
      } catch (e) {
        if (!msg) msg = e.message || String(e);
      }
    } /* 함수가 없는 DB · 묶음이 막혔을 때: 칸마다 */
    if (msg) throw new Error(msg);
    return '';
  }
  async function wqFlush() {
    WQ.t = 0;
    if (WQ.run || !WQ.ops.length) return;
    const room = WQ.room,
      sec = WQ.sec;
    const ops = wqSqueeze(WQ.ops),
      wait = WQ.wait;
    WQ.ops = [];
    WQ.wait = [];
    renderScene();
    let ok = true,
      msg = '';
    WQ.run = wqSend(ops, room, sec).catch(e => {
      ok = false;
      msg = e.message || String(e);
    });
    try {
      await WQ.run;
    } finally {
      WQ.run = null;
    }
    if (!ok && ST.room === room) {
      toast('저장 실패: ' + msg);
      pullState('저장 실패', true);
    }
    wait.forEach(f => f(ok));
    wqKick();
  }
  /* 줄에 선 쓰기가 모두 서버에 닿을 때까지 (실패가 있었으면 false) */
  async function flush() {
    let ok = true;
    for (let i = 0; i < 50 && (WQ.ops.length || WQ.run || WQ.t); i++) {
      if (WQ.ops.length) {
        const pr = new Promise(res => WQ.wait.push(res));
        if (!WQ.run) {
          clearTimeout(WQ.t);
          WQ.t = 0;
          wqFlush();
        }
        if (!(await pr)) ok = false;
      } else if (WQ.run) await WQ.run;
      else {
        clearTimeout(WQ.t);
        WQ.t = 0;
      }
    }
    return ok;
  }
  function set(path, value) {
    if (!Array.isArray(path) || !path.length) {
      return (async () => {
        await flush();
        try {
          await setRaw(path, value);
          renderScene();
          return true;
        } catch (e) {
          toast('저장 실패: ' + e.message);
          return false;
        }
      })();
    } /* 전체 쓰기(드묾)는 예전처럼 바로 */
    wqPush([[path, value]]);
    return Promise.resolve(true);
  }
  function setNow(path, value) {
    wqPush([[path, value]]);
    return flush();
  }
  /* 바뀐 칸만 쓴다 (점검 2-4 · 3-18) — 읽어서 고친 사본을 통째로 쓰면, 그 사이 남이 바꾼 칸이 지워진다.
   before = 사본을 뜰 때의 모습, after = 고친 사본. depth 단계까지 내려가 바뀐 칸만 쓰고, 그 아래(배열 포함)는 통째로 */
  const sameJ = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  function diffOps(path, before, after, depth, out) {
    out = out || [];
    if (sameJ(before, after)) return out;
    if (!(depth > 0) || !isObj(before) || !isObj(after)) {
      out.push([path, after === undefined ? null : after]);
      return out;
    }
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) diffOps(path.concat(k), before[k], after[k], depth - 1, out);
    return out;
  }
  /* 여러 칸을 쓰고 화면은 한 번만.
   11-03 감우: 두 칸 이상이면 서버 om_jset_many 로 한 번에(한 트랜잭션 — 하나라도 막히면 전부 되돌아온다). 그 함수가 없는 DB 면(null) 예전처럼 칸마다 — 하나가 막혀도 나머지는 쓴다 (실패 알림은 첫 번째 것만) */
  function setMany(ops) {
    ops = (ops || []).filter(x => Array.isArray(x) && Array.isArray(x[0]) && x[0].length);
    if (!ops.length) return Promise.resolve(true);
    wqPush(ops);
    return Promise.resolve(true);
  } /* 11-06: 줄에 세우고 바로 (위 「딜레이 ①」) — 예전엔 om_jset_many 한 번을 기다렸다 */
  function setDiff(path, before, after, depth) {
    return setMany(diffOps(path, before, after, depth == null ? 1 : depth));
  }
  /* 좌석은 서버가 'battle' 로그를 막을 수 있다(옛 schema) — 그러면 'chat' + bat 표시로 다시 써서 채팅 창에는 배틀 카드로 보이게 한다 */
  /* 10-24 망령: 「은(는) · 이(가) · 을(를) · 과(와) · (으)로」를 앞 글자 받침에 맞춰 하나로 (영문 · 기호 뒤는 그대로) */
  const JOSA = { '은(는)': ['은', '는'], '이(가)': ['이', '가'], '을(를)': ['을', '를'], '과(와)': ['과', '와'], '(으)로': ['으로', '로'] };
  function josa(s) {
    return String(s == null ? '' : s).replace(/([가-힣0-9])([」』]?)(은\(는\)|이\(가\)|을\(를\)|과\(와\)|\(으\)로)/g, (all, c, q, j) => {
      let jong, rieul;
      if (/\d/.test(c)) {
        jong = '013678'.includes(c);
        rieul = '178'.includes(c);
      } else {
        const k = (c.charCodeAt(0) - 0xac00) % 28;
        jong = k > 0;
        rieul = k === 8;
      }
      const w = j === '(으)로' ? (jong && !rieul ? '으로' : '로') : JOSA[j][jong ? 0 : 1];
      return c + q + w;
    });
  }
  const LASTLOG = { t: '', at: 0 };
  /* 11-07 망령 「클리어참 · 은밀망토는 본인이 출력 안 시키면 자동으로 뜨는 로그는 본인만 보이게」 → 11-07 18:36 바로잡기 「상시로 띄우지 말란 거지, 무시해서 효과가 발동했을 땐 전체 로그로」:
   · 등장 · 상시로 저절로 걸린 그 소지품 · 특성 로그(extra.privAll — fireAuto quiet)만 주인(플레이어 자리, NPC 면 GM)에게 귓속말(priv)로.
   · 줄 안에 이름이 나와도 막았다 · 받지 않음 · 무시 같은 「발동」 줄은 그대로 공개. 그 밖에 이름만 나오는 줄도 귓속말 */
  const PRIV_NM = ['은밀망토', '클리어참'];
  const PRIV_ACT = /받지\s*않|무시|막았|막는다|되지\s*않|않았다|없음/;
  function privTo(n, x) {
    const mons = Object.values((ST.state.battle || {}).mons || {});
    const holds = (m, n) =>
      [m.ability, m.item, ...(m.items2 || []).map(q => q && q.item)].some(v => String(v || '').replace(/[『』「」]/g, '') === n);
    const hs = mons.filter(m => holds(m, n));
    const h = hs.find(m => m.name && String(x).includes(m.name)) || hs[0];
    const tid = h && h.tid;
    const to = tid && (ST.state.seats || {})[tid] ? tid : 'gm';
    const tr = ((ST.state.battle || {}).trainers || {})[tid] || {};
    return Object.assign(
      { to, toName: to === 'gm' ? 'GM' : tr.name || tid },
      to === 'gm' && tr.by === 'gm' && tr.byAcct ? { gmAcct: tr.byAcct } : {}
    );
  }
  function privSplit(t, extra) {
    const s = String(t || '');
    const n0 = PRIV_NM.find(q => s.includes(q));
    if (!n0) return null;
    if (extra && extra.privAll) return { pub: '', priv: [Object.assign({ x: s.replace(/\n/g, ' · ') }, privTo(n0, s))] };
    const L = s.split('\n');
    if (/^【(?:소지품|특성|포텐셜|전용|고유)】/.test(L[0])) return null;
    const pub = [],
      priv = [];
    L.forEach((x, i) => {
      const n = PRIV_NM.find(q => x.includes(q));
      if (!n || (i === 0 && L.length > 1) || PRIV_ACT.test(x)) {
        pub.push(x);
        return;
      }
      priv.push(Object.assign({ x }, privTo(n, x)));
    });
    if (!priv.length) return null;
    return { pub: pub.join('\n'), priv };
  }
  const GMPUB = new Set();
  function gmPubDone(id) {
    id = +id;
    return GMPUB.has(id) || ST.log.some(x => x && x.data && +x.data.fromPriv === id);
  } /* 11-07: 본인 전용 줄을 이미 「출력」 했나 */
  function privOwner(mid) {
    const m = mid && ((ST.state.battle || {}).mons || {})[mid];
    const tid = m && m.tid;
    const to = tid && (ST.state.seats || {})[tid] ? tid : 'gm';
    const tr = ((ST.state.battle || {}).trainers || {})[tid] || {};
    return Object.assign(
      { to, toName: to === 'gm' ? 'GM' : tr.name || tid },
      to === 'gm' && tr.by === 'gm' && tr.byAcct ? { gmAcct: tr.byAcct } : {}
    );
  } /* 11-14: GM 몫이면 불러온 GM 계정(gmAcct)도 */ /* 11-07: 포켓몬 주인 자리 (없으면 GM) */
  async function sysLog(t, kind, extra) {
    const k = kind || 'sys';
    const hand = undoHand();
    /* 11-22 망령 「【은폐】: 사용자가 따로 공개하지 않는 이상 시스템 로그에 공개하지 않을 수 있는 키워드」 — 【은폐】 효과가 발동한 줄은 주인 귓속말(gmPriv)로. 주인은 「출력」으로 공개할 수 있다 */
    if ((k === 'battle' || k === 'sys') && !(extra && (extra.privDone || extra.gmPriv))) {
      try {
        const CL = window.OM_BATTLE_UI && window.OM_BATTLE_UI.concealLog;
        if (CL && CL(String(t || ''), extra || null)) extra = Object.assign({}, extra || {}, { gmPriv: 1, conceal: 1 });
      } catch (e) {}
    }
    if ((k === 'battle' || k === 'sys') && !(extra && extra.privDone)) {
      const sp = privSplit(t, extra);
      if (sp) {
        for (const p of sp.priv) {
          try {
            await DBS().addLog(
              ST.room,
              ST.secret,
              'whisper',
              ST.name,
              Object.assign({ t: '【나만 보기】 ' + p.x, to: p.to, toName: p.toName, priv: 1 }, p.gmAcct ? { gmAcct: p.gmAcct } : {})
            );
          } catch (e) {
            selfLog('【나만 보기】 ' + p.x);
          }
        }
        try {
          pollWhispers();
        } catch (e) {}
        if (!sp.pub.trim()) return;
        t = sp.pub;
      }
    }
    /* 11-07 망령 「등장 때 저절로 뜨는 상시류는 본인만 · 「출력」 버튼으로 공개」 → 「GM 이 아니라 본인이 봐야지」: extra.gmPriv 줄은 그 포켓몬 주인에게 귓속말(whisper) — 트레이너 자리(seats)에 사람이 있으면 그 자리, NPC · 야생 · 못 찾으면 GM. 서버 om_whispers 는 GM · 받는 사람 · 보낸 사람에게만 돌려준다 */
    if ((k === 'battle' || k === 'sys') && extra && extra.gmPriv && !extra.privDone) {
      t = josa(t);
      const ow = privOwner(extra.mid);
      const d0 = Object.assign({}, extra, { t, to: ow.to, toName: ow.toName, priv: 1, gmPriv: 1, bat: k }, ow.gmAcct ? { gmAcct: ow.gmAcct } : {});
      try {
        await DBS().addLog(ST.room, ST.secret, 'whisper', ST.name, d0);
      } catch (e) {
        console.warn('GM 전용 로그를 남기지 못했다', e);
      }
      try {
        pollWhispers();
      } catch (e) {}
      return;
    }
    /* 12-02 망령 「내보내는 기술을 은폐 혹은 다른 기술처럼」: 은폐 · 위장한 기술 이름이 든 배틀 로그는 진짜를 주인 귓속말로, 공개 로그엔 가린 이름으로 */
    if (k === 'battle' && !(extra && extra.veilDone)) {
      const VM = window.OM_BATTLE_UI && window.OM_BATTLE_UI.veilMask;
      const v = VM ? VM(t, extra) : null;
      if (v) {
        await sysLog(t, k, Object.assign({}, extra || {}, { gmPriv: 1, mid: v.mid, veilDone: 1 }));
        t = v.t;
        extra = Object.assign({}, extra || {}, { veilDone: 1 });
      }
    }
    {
      const IM = window.OM_BATTLE_UI && window.OM_BATTLE_UI.illuMask;
      if (IM && k !== 'chat' && !/【일루젼】/.test(String(t || ''))) {
        try {
          const o = IM({ t: String(t || ''), e: extra || null });
          t = o.t;
          extra = o.e || extra;
        } catch (e) {}
      }
    }
    /* 11-05 일루젼: 변장 중인 포켓몬의 진짜 이름 · 그림을 공개 로그에서 가짜로 */ t = josa(t);
    if (k === 'battle' || k === 'sys') undoName(hand, t);
    /* 10-26 망령: 같은 배틀 로그가 여러 길로 겹쳐 두 번 찍히던 것 — 6초 안에 똑같은 글이면 한 번만 */ if (k === 'battle') {
      const now = Date.now();
      if (LASTLOG.t === t && now - LASTLOG.at < 6000) return;
      LASTLOG.t = t;
      LASTLOG.at = now;
    }
    const data = Object.assign({ t }, extra || {});
    try {
      await DBS().addLog(ST.room, ST.secret, k, ST.name, data);
    } catch (e) {
      if (ST.role === 'seat' && k !== 'chat') {
        try {
          await DBS().addLog(ST.room, ST.secret, 'chat', ST.name, Object.assign({}, data, { bat: k }));
          return;
        } catch (e2) {}
      }
      console.warn('로그를 남기지 못했다', e);
      toast('로그를 남기지 못했다: ' + e.message);
    }
  }
  /* 12-02 망령 「장착칸이나 출력할 때 이미지도 볼 수 있게」: 【소지품】 로그 머리띠의 『이름』 · 「이름」 가운데 그림이 있는 첫 소지품의 아이콘 */
  function logItemIco(title) {
    const names = [...String(title).matchAll(/『([^』]+)』|「([^」]+)」/g)].map(found => found[1] || found[2]);
    return names.map(name => MK_ITEMICON.html(name)).find(Boolean) || '';
  }
  /* 배틀 로그 카드: 「【포텐셜】 이름 『효과』」 꼴의 글은 머리띠 + 본문 카드로 */
  const TAGCOL = {
    '고유': '#7b4fd6',
    '전용': '#1f6fd1',
    '포텐셜': '#7b4fd6',
    '특성': '#2f8f5b',
    '소지품': '#c7651a',
    '지령': '#e3101f',
    '명령': '#1f6fd1',
    '공개': '#d6a23b',
    '스킬 체크': '#2b8fa8',
    '해석': '#1b8f8a',
    '소지품 해석': '#c7651a',
    '모두 공개': '#d6a23b',
    '공격': '#c8362b',
    '전달': '#8a4b2a',
    '효과': '#555',
    '따라가때리기': '#b3261e',
    '피해': '#d23a3a',
    '회복': '#2f9a5b',
    '휴식': '#2f9a5b',
    '휴식 논의': '#2f8f5b',
    '휴식 확정': '#2f8f5b',
    'HP': '#777',
    '무효': '#777',
    '교대 알림': '#d6a23b',
    '『지령』 & 『포텐셜』 발동': '#7b4fd6',
    '함께 지시하기': '#d6a23b',
    '날씨': '#3b8fe0',
    '필드': '#3fae5a',
    '룸': '#c75fd0',
    '필드의 상태': '#7a6fd0',
    '설치물': '#8d877c',
    '상태 이상': '#c8362b',
    '상태 변화': '#6f8fa8',
    '상태 회복': '#6f8fa8'
  };
  /* 【공격】 카드 본문: 「→ 대상: 명중 34/80 · 급소 3/24 · 대미지 120 · 상성 ×2」 줄을 대상마다 배지로, 들여쓴 줄(판정·부가효과)은 아래 작은 글씨로 */
  function atkLines(body) {
    const out = [];
    for (const raw of body.split('\n')) {
      if (!raw.trim()) continue;
      if (/^\s{2,}/.test(raw)) {
        const t = raw.trim();
        out.push(`<div class="atsub ${/발동!|확정/.test(t) ? 'ok' : /불발|받지 않음/.test(t) ? 'no' : ''}">${esc(t)}</div>`);
        continue;
      }
      const m = raw.match(/^→\s*([^:]+):\s*(.*)$/);
      if (!m) {
        out.push(`<div class="bl">${esc(raw)}</div>`);
        continue;
      }
      const tm = Object.values((ST.state.battle || {}).mons || {}).find(q => q.name === m[1].trim());
      let rest = m[2];
      let note = '';
      rest = rest.replace(/\s*—\s*받는 쪽이 「HP」에서 적용\s*$/, () => {
        note = '<span class="atnote">HP 창에서 적용</span>';
        return '';
      });
      const parts = [];
      for (let p of rest.split(' · ')) {
        p = p.trim();
        let x;
        while ((x = p.match(/^(필중|급소!|\d+번 맞았다!|명중\(\d+\/\d+\)|빗나감\(\d+\/\d+\))\s+(.+)$/))) {
          parts.push(x[1] === '급소!' ? '급소 급소!' : x[1].replace(/^(명중|빗나감)\((.+)\)$/, '$1 $2'));
          p = x[2];
        }
        if (p) parts.push(p);
      }
      const chips = [];
      let dmg = '';
      for (const p of parts) {
        let x;
        if ((x = p.match(/^대미지\s+(\d+)\s*×([\d.]+)(?:\s*완화\s*×([\d.]+))?\s*≈\s*(\d+)(?:\s*\(남은 HP (\d+)뿐\))?/))) {
          const v = +x[2];
          chips.push(`<span class="atc ${v > 1 ? 'sup' : v === 0 ? 'imm' : v < 1 ? 'weak' : ''}">상성 ×${x[2]}</span>`);
          if (x[3]) chips.push(`<span class="atc">완화 ×${x[3]}</span>`);
          if (x[5] != null) chips.push('<span class="atc">남은 HP 전부</span>');
          dmg =
            x[5] != null
              ? `<span class="atdmg">${x[5]}<small>≈${x[4]}</small></span>`
              : `<span class="atdmg">${x[4]}<small>기본 ${x[1]}</small></span>`;
          continue;
        }
        if (/^\d+번 맞았다!$/.test(p)) {
          chips.push(`<span class="atc">${esc(p.replace('!', ''))}</span>`);
          continue;
        }
        if ((x = p.match(/^명중\s+(\d+)\/(\d+)/))) chips.push(`<span class="atc hit">명중 <small>${x[1]}/${x[2]}</small></span>`);
        else if ((x = p.match(/^빗나감\s+(\d+)\/(\d+)/))) chips.push(`<span class="atc miss">빗나감 <small>${x[1]}/${x[2]}</small></span>`);
        else if (p === '필중') chips.push(`<span class="atc hit">필중</span>`);
        else if (/^급소!\(/.test(p)) chips.push(`<span class="atc crit">급소! <small>${esc(p.slice(4, -1))}</small></span>`);
        else if (/^급소 /.test(p)) {
          const isC = /급소!/.test(p.slice(3));
          chips.push(
            `<span class="atc ${isC ? 'crit' : 'nocrit'}">${isC ? '급소!' : '급소 X'} <small>${esc(p.slice(3).replace(/급소!/g, '').replace(/[()]/g, ''))}</small></span>`
          );
        } else if ((x = p.match(/^대미지\s+(\d+)(.*)$/))) dmg = `<span class="atdmg">${x[1]}<small>${esc(x[2].trim())}</small></span>`;
        else if ((x = p.match(/^상성\s+×([\d.]+)/))) {
          const v = +x[1];
          chips.push(`<span class="atc ${v > 1 ? 'sup' : v === 0 ? 'imm' : v < 1 ? 'weak' : ''}">상성 ×${x[1]}</span>`);
        } else chips.push(`<span class="atc">${esc(p)}</span>`);
      }
      out.push(
        `<div class="atrow">${tm && tm.image ? `<span class="atav" style="background-image:url('${cssu(tm.image)}')"></span>` : ''}<b class="attg">${esc(m[1].trim())}</b><span class="atchips">${chips.join('')}${note}</span>${dmg}</div>`
      );
    }
    return out.join('');
  }
  /* 10-21 망령: HP 가 바뀐 줄 (data.hp = {prev,cur,max,d,why,faint}) — 큰 숫자 · 깎인 만큼 빗금 친 HP 바 */
  function hpCard(d) {
    const h = d.hp;
    const P = v => (v > 0 ? Math.max(1, Math.round((v / h.max) * 100)) : 0);
    const a = P(h.prev),
      b = P(h.cur);
    const dmg = h.cur < h.prev;
    const col = dmg ? '#d23a3a' : '#2f9a5b';
    const lo = Math.min(a, b),
      hi = Math.max(a, b);
    const cls = b <= 25 ? 'low' : b <= 50 ? 'mid' : '';
    return `<div class="bcard hpc ${dmg ? 'dmg' : 'heal'} ${h.faint ? 'faint' : ''}" style="--tc:${col}"><div class="hpcr">${d.img ? `<span class="hpcav" style="background-image:url('${cssu(d.img)}')"></span>` : ''}<div class="hpcm"><div class="hpct"><b>${esc(h.name || '')}</b><span class="hpcn">${dmg ? '−' : '+'}${Math.abs(h.cur - h.prev)}</span></div><div class="hpcbar ${cls}"><i style="width:${lo}%"></i><em class="${dmg ? 'cut' : 'gain'}" style="left:${lo}%;width:${hi - lo}%"></em></div><div class="hpcs"><span>HP ${h.prev} → <b>${h.cur}</b> / ${h.max}</span><span class="hpcp">${b}%</span></div>${h.why ? `<div class="hpcw">${esc(h.why)}</div>` : ''}${String(
      d.t || ''
    )
      .split('\n')
      .slice(2)
      .filter(
        l =>
          l &&
          !/쓰러졌다!$/.test(l) &&
          !String(h.why || '')
            .split('\n')
            .includes(l)
      )
      .map(l => `<div class="hpcw x">${esc(l)}</div>`)
      .join('')}</div></div>${h.faint ? `<div class="hpcf">${esc(h.name || '')}은(는) 쓰러졌다!</div>` : ''}</div>`;
  }
  /* 10-21 망령: 【…】 꼴이 아닌 배틀 알림도 모양을 갖춘다 — 페이즈 띠 · 행동 순서 표 · 차례 표시 · 한 줄 알림 */
  const PH_RE = [
    [/^시합 개시!\s*—\s*(TURN \d+)\s*\n?([\s\S]*)$/, '시합 개시'],
    [/^턴 개시\s*—\s*(TURN \d+)\s*\n?([\s\S]*)$/, '턴 개시'],
    [/^턴 개시\s*—\s*()([\s\S]*)$/, '턴 개시'],
    [/^페이즈: 지시 준비\s*—\s*()([\s\S]*)$/, '지시 준비'],
    [/^행동 처리\s*—\s*()([\s\S]*)$/, '행동 처리'],
    [/^행동 순서 끝\s*—\s*()([\s\S]*)$/, '행동 순서 끝'],
    [/^동시 내밀기!\s*()([\s\S]*)$/, '동시 내밀기!']
  ];
  function sysCard(d) {
    const t = josa(d.t || '');
    if (!t) return '';
    for (const [re, lab] of PH_RE) {
      const m = t.match(re);
      if (m)
        return `<div class="sysph"><span class="sphl">${esc(lab)}</span>${m[1] ? `<b class="spht">${esc(m[1])}</b>` : ''}${m[2].trim() ? `<small>${esc(m[2].trim()).replace(/\n/g, '<br>')}</small>` : ''}</div>`;
    }
    if (/^행동 순서\n/.test(t)) {
      const rows =
        d.ord && d.ord.length
          ? d.ord
          : t
              .split('\n')
              .slice(1)
              .map(l => {
                const m = l.match(/^(\d+)\.\s*(.+?)\s*\((.*)\)\s*$/);
                if (!m) return null;
                const sp = (m[3].match(/스피드\s*(\d+)/) || [])[1];
                return {
                  n: m[2],
                  cap: m[3]
                    .replace(/\s*·?\s*스피드\s*\d+/, '')
                    .replace(/\s*·?\s*d\d+/, '')
                    .replace(/·\s*$/, '')
                    .trim(),
                  s: sp
                };
              })
              .filter(Boolean);
      return `<div class="sysord"><div class="sysoh">행동 순서</div>${rows.map((r, i) => `<div class="sysor ${r.side || ''}"><i>${i + 1}</i>${r.img ? `<span class="soav" style="background-image:url('${cssu(r.img)}')"></span>` : ''}<b>${esc(r.n)}</b>${r.cap ? `<span class="socap">${esc(r.cap)}</span>` : ''}<span class="sp"></span>${r.s != null && r.s !== '' ? `<span class="sosp">S ${esc(r.s)}</span>` : ''}</div>`).join('')}</div>`;
    }
    const mt = t.match(/^▶\s*(.+?)의 행동\s*$/);
    if (mt) return `<div class="systurn">▶ <b>${esc(mt[1])}</b>의 차례</div>`;
    if (!/\n/.test(t)) return `<div class="syspill">${esc(t)}</div>`;
    const L = t.split('\n');
    return `<div class="bcard"><div class="bch"><b>${esc(L[0])}</b></div><div class="bcb">${L.slice(1)
      .filter(Boolean)
      .map(l => `<div class="bl">${esc(l)}</div>`)
      .join('')}</div></div>`;
  }
  /* 10-24 망령: 【공개】 · 【모두 공개】 — 쓰는 포켓몬 그림 · 기술 · 대상 그림 칩 */
  function rvCard(d, tag) {
    const av = (img, cls) => `<span class="rvav ${cls || ''}" style="${img ? `background-image:url('${cssu(img)}')` : ''}"></span>`;
    const SK = { left: '좌측', right: '우측' };
    const row = r => {
      const who = `<div class="rvw">${av(r.img)}<div class="rvwn"><b>${esc(r.name)}</b><small>${esc(r.tr)}${r.area ? ` · ${SK[r.side] || ''} ${esc(r.area)}` : ''}</small></div></div>`;
      if (r.none) return `<div class="rvr">${who}<span class="rvnone">행동 없음</span></div>`;
      if (r.sw)
        return `<div class="rvr rvsw">${who}<span class="rvar">⇄ 교대</span><div class="rvw">${av(r.sw.img)}<div class="rvwn"><b>${esc(r.sw.name)}</b><small>${r.sw.done ? '나왔다' : '나올 포켓몬'}</small></div></div></div>`; /* 10-27 망령: 누구와 바뀌는지 — 들어오는 쪽도 같은 크기 그림으로 */
      const mv = r.mv || {};
      const meta = [
        mv.cat,
        mv.pow && mv.pow !== '-' ? '위력 ' + mv.pow : '',
        mv.acc && mv.acc !== '-' ? '명중 ' + mv.acc : '',
        mv.range && mv.range !== '-' ? '범위 ' + mv.range : '',
        mv.ct ? '접촉' : '',
        mv.prio ? '우선도 ' + (mv.prio > 0 ? '+' : '') + mv.prio : ''
      ]
        .filter(Boolean)
        .join(' · ');
      return `<div class="rvr">${who}<div class="rvm">${mv.type ? typeChip(mv.type) : ''}<b>「${esc(mv.name)}」</b>${meta ? `<small>${esc(meta)}</small>` : ''}</div>${(r.tg || []).length ? `<span class="rvar">→</span><div class="rvtg">${r.tg.map(x => `<span class="rvt ${x.side === r.side ? 'ally' : 'foe'}">${av(x.img, 's')}<span><b>${esc(x.name || '빈 자리')}</b><small>${SK[x.side] || ''} ${esc(x.area)}</small></span></span>`).join('')}</div>` : ''}</div>`;
    };
    return `<div class="bcard rvc" style="--tc:${TAGCOL[tag] || '#d6a23b'}"><div class="bch"><span class="bctag">${esc(tag)}</span></div><div class="bcb">${d.rv.map(row).join('')}${(Array.isArray(
      d.rvx
    )
      ? d.rvx
      : []
    )
      .filter(Boolean)
      .map(l => `<div class="bl">${esc(josa(String(l)))}</div>`)
      .join('')}</div></div>`;
  }
  /* 12-21 망령 「이런 것도 ui 좀 꾸미시고」(해석 · 소지품 해석 줄이 밋밋한 알약으로 나옴): 도감(dex_ui)이 남기는
     「머리 (꼬리표) 누가 → 누구: 결과」 꼴을 로그 카드 글(【꼬리표】 제목 + 줄)로 바꿔 읽는다 — 이미 남은 옛 줄도 같이 카드가 된다.
     도감 이름(『…』)은 방마다 달라서 뒤에 붙는 횟수 · 강제 꼬리표로 알아본다 */
  const SCAN_RE =
    /^(「소지품 해석」|「데이터 해석」|『[^』\n]+』(?=\s*【(?:강제|\d+\/시)】))\s*((?:\([^)\n]*\)\s*)?(?:【[^】\n]*】\s*)*)([^\n]*?)\s*→\s*([^:\n]+):\s*([\s\S]+)$/;
  function scanAsCard(text) {
    const m = String(text || '').match(SCAN_RE);
    if (!m) return text;
    const head = m[1].replace(/[「」『』]/g, '');
    const tag = head === '소지품 해석' ? head : '해석';
    const note = [head === tag ? '' : head, m[2].trim()].filter(Boolean).join(' ');
    return `【${tag}】 ${m[3].trim()} → ${m[4].trim()}\n${note ? '▸ ' + note + '\n' : ''}${m[5].trim()}`;
  }
  function battleCard(d) {
    if (d.hp && d.hp.max) return josa(hpCard(d));
    if (d.fc && window.OM_BATTLE_UI && window.OM_BATTLE_UI.fieldCard) {
      const c = window.OM_BATTLE_UI.fieldCard(d);
      if (c) return c;
    }
    /* 11-01 망령 「필드 · 날씨 · 설치물 전개 때 효과 UI 를 로그에」 — data.fc 는 전개 카드 (battle_ui fieldCard) */ if (
      d.sc &&
      window.OM_BATTLE_UI &&
      window.OM_BATTLE_UI.statusCard
    ) {
      const c = window.OM_BATTLE_UI.statusCard(d);
      if (c) return c;
    }
    /* 11-01 망령 「상태 변화도 효과 로그」 — data.sc 는 상태 카드 (battle_ui statusCard) */ if (
      (/^【스킬 체크】/.test(String(d.t || '')) || d.skComp || /^[^\n]+ 동행: [^\n]*$/.test(String(d.t || ''))) &&
      window.OM_SKILL_UI &&
      window.OM_SKILL_UI.logCard
    ) {
      const c = window.OM_SKILL_UI.logCard(d);
      if (c) return c;
    }
    if (d.kgj && window.OM_KG_UI) return window.OM_KG_UI.logCard(d);
    if (d.sgj && window.OM_SG_UI && window.OM_SG_UI.logCard) return window.OM_SG_UI.logCard(d);
    /* 12-09 아컴호러 탁자가 남긴 줄(data.mkh): 탁자 조각을 받아 둔 뒤에는 그쪽이 카드로 그린다. 아직이면 아래 보통 글 줄로 */
    if (d.mkh && window.OM_MKH_UI) {
      const c = window.OM_MKH_UI.logCard(d);
      if (c) return c;
    }
    if (Array.isArray(d.rv) && d.rv.length) {
      const tg = (String(d.t || '').match(/^【([^】]+)】/) || [])[1] || '공개';
      return rvCard(d, tg);
    }
    const t = scanAsCard(josa(d.t || ''));
    const m = t.match(/^【([^】]+)】\s*([^\n]*)\n?([\s\S]*)$/);
    if (!m) return '';
    let tag = m[1];
    const title = m[2],
      body = m[3].trim();
    /* 11-11 망령 「고유랑 전용은 UI 를 좀 더 꾸미고 특화해서 강조」: 고유 = bcuq · 전용 = bcex (카드 「포텐셜」로 쓴 전용도 그 포켓몬의 전용이면 전용으로) */ let SPK =
      '';
    if (tag === '고유') SPK = 'uq';
    else if (tag === '전용') SPK = 'ex';
    else if (tag === '포텐셜' && d.mid) {
      const mm = ((ST.state.battle || {}).mons || {})[d.mid];
      const nm = (String(title).match(/『([^』]+)』/) || [])[1];
      const nn = x => String(x || '').replace(/[『』\s]/g, '');
      if (mm && nm && ((mm.excl && nn(mm.excl.name) === nn(nm)) || (mm.exclX || []).some(x => x && nn(x.name) === nn(nm)))) {
        SPK = 'ex';
        tag = '전용';
      }
    }
    const col = TAGCOL[tag] || (/^턴 \d+ 종료$/.test(tag) ? '#3b6fb0' : '#555');
    const lines =
      tag === '공격' || /^→\s*[^:\n]+:/m.test(body)
        ? atkLines(body)
        : body
            .split('\n')
            .filter(Boolean)
            .map(l =>
              /^▸ /.test(l)
                ? `<div class="bsec">${esc(l.slice(2))}</div>`
                : `<div class="bl ${/실패|차단|없|않/.test(l) ? 'neg' : /\+\d|회복|성공|→/.test(l) ? 'pos' : ''}">${esc(l)}</div>`
            )
            .join('');
    return `<div class="bcard${SPK ? ' bcsp bc' + SPK : ''}" style="--tc:${col}"><div class="bch">${d.img ? `<span class="bcav" style="background-image:url('${cssu(d.img)}')"></span>` : ''}<span class="bctag">${SPK === 'uq' ? '<i class="bcsym">♛</i>' : SPK === 'ex' ? '<i class="bcsym">◆</i>' : ''}${esc(tag)}</span>${tag === '소지품' ? logItemIco(title) : ''}<b>${SPK ? String(esc(title)).replace(/『([^』]+)』/, '<span class="bcpn">『$1』</span>') : esc(title)}</b>${d.mid ? `<span class="sp"></span><button class="btn xs ghost bcfx" data-lmid="${esc(d.mid)}" data-lnm="${esc([...String(title).matchAll(/『([^』]+)』|「([^」]+)」/g)].map(x => x[1] || x[2]).join('|'))}" title="이 포켓몬의 포텐셜 창 — 발동 중인 효과를 ✕ 로 해제">효과</button>` : ''}</div>${d.eff ? `<div class="bceff">${esc(d.eff)}</div>` : ''}${lines ? `<div class="bcb">${lines}</div>` : ''}</div>`;
  }

  /* 대사 화자 이름: as 가 있으면 그것, 좌석의 세션 대사(예전 줄)는 그 좌석 캐릭터 이름, 잡담·그 밖은 남긴 이름 그대로 */
  /* 12-21 망령 「잡담에선 GM 나레이션으로 뜨고 있다 · GM 분리 좀 해」: 잡담 탭의 GM 줄은 닉을 앞세운다(「닉 (GM)」) —
     얼굴도 공용 나레이션 그림 대신 그 닉 전용 프로필만(05_chat avatarOf). 세션 탭은 전처럼 「GM · 닉」 */
  function chatName(r) {
    const d = r.data || {};
    if (d.as) return d.as;
    if (d.gmn && d.from === 'gm') return isOoc(r) ? d.gmn + ' (GM)' : 'GM · ' + d.gmn;
    if (r.kind === 'chat' && !isOoc(r) && !d.sms && d.from && d.from !== 'gm') {
      const t = ((ST.state.roster || {}).trainers || {})[d.from];
      if (t && t.name) return t.name;
    }
    return r.who || '';
  }
