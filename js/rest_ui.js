/* 휴식 창 — 01-03 망령 「PL들끼리 ui창에서 논의해서 다같이 뭘 할지 정한 다음에 확정을 보내면 GM이 수리해서 반영하는 식으로 해」
   차례: GM 이 단계를 골라 논의를 연다(start) → 일행이 한 창에서 같이 고르고 말하고 동의한다(room) → PL 이 확정을 보낸다 → GM 이 수리하면 회복한다(accept).
   고르는 것이 없는 단계는 바로 쉰다. 회복 요소 · 고르는 개수는 rest_rule.js, 실제 회복은 skill_ui applyRest, 던전의 뒷일(경계도 · 쉼 표시)은 dungeon_ui restDone.
   상태: skill.restAsk = {id, kind, ids, by, calm, dg:{did, rid, after}, at} (GM 만 씀)
     skill.trainers._rest = {id, picks:{요소: 고른 사람}, give:{몫이 있는 요소(rest_rule share): {id: 몇 개}}, ok:{사람: 동의한 모양}, say:{사람: 한마디}, sent:{by, at}}
     — 서버가 좌석에게 열어 둔 자리가 skill.trainers 라 그 안에 둔다. 모양은 css/rest.css */
window.OM_RESTUI = (() => {
  const A = () => window.OM_APP;
  const K = () => window.OM_SKILL_UI;
  const RR = window.OM_RESTRULE;
  const H = RR.esc;
  const S = () => A().ST.state || {};
  const T = () => (S().roster || {}).trainers || {};
  const M = () => (S().roster || {}).mons || {};
  const gm = () => A().ST.role === 'gm';
  const BOARD = ['skill', 'trainers', '_rest'];
  const cssUrl = u => String(u || '').replace(/[\s"'()\\<>]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase());
  const face = (name, img, cls) => {
    const src = A().portraitOf(name, img);
    return `<i class="rst-face ${cls || ''}"${src ? ` style="background-image:url('${cssUrl(src)}')"` : ''}>${src ? '' : H([...String(name || '?')][0])}</i>`;
  };
  const nameOf = tid => (tid === 'gm' ? 'GM' : (T()[tid] || {}).name || '');
  const faceOf = (tid, cls) => (tid === 'gm' ? `<i class="rst-face gm ${cls || ''}">GM</i>` : face(nameOf(tid), (T()[tid] || {}).image, cls));
  /* 시험 방처럼 같은 글이면 다시 그리지 않는다 — 누르던 단추 · 커서가 날아가지 않게 */
  const setH = (el, html) => {
    if (el && el.__h !== html) el.innerHTML = el.__h = html;
  };

  /* ---------- 지금 열린 논의 ---------- */
  const ask = () => (S().skill || {}).restAsk || null;
  const liveBoard = a => {
    const b = ((S().skill || {}).trainers || {})._rest;
    return b && a && b.id === a.id ? b : null;
  };
  const stageFor = a => Object.assign({}, K().restStage(a.kind), a.calm && a.kind === 'breath' ? { one: '0' } : null);
  const picksOf = (b, stage) => {
    const can = new Set(RR.listOf(stage, 'pick').map(x => x.k));
    return Object.keys(b.picks || {}).filter(k => b.picks[k] && can.has(k));
  };
  /* 동의는 그때 고른 모양에 한 것 — 누가 고르기를 바꾸면 지난 동의는 저절로 풀린다 */
  const shapeOf = (b, stage) => {
    /* 서버를 다녀오면 칸의 차례가 바뀌므로 늘 같은 차례로 세운다 */
    const given = Object.entries(b.give || {}).flatMap(([k, want]) => Object.entries(want || {}).map(([id, n]) => `${k} ${id} ${n}`));
    const text = JSON.stringify([picksOf(b, stage).sort(), given.sort()]);
    let h = 5381;
    for (const c of text) h = (h * 33 + c.codePointAt(0)) >>> 0;
    return h.toString(36);
  };
  const mySeat = a => (A().ST.seat && a.ids.includes(A().ST.seat) ? A().ST.seat : '');
  const actor = a => (gm() ? 'gm' : mySeat(a));
  /* 동의를 기다리는 사람 = 일행 가운데 자리에 앉은 사람 */
  const seated = a => a.ids.filter(tid => (S().seats || {})[tid]);

  /* ---------- 일행의 몸 상태 ---------- */
  const monsOf = tid =>
    A()
      .twoPids(T()[tid] || {})
      .filter(id => M()[id]);
  function monHTML(id) {
    const v = K().vitals(id);
    const p = v.dead ? 0 : Math.round((v.c / v.mx) * 100);
    const bad = [...v.ab, ...v.sp].join(' · ');
    return `<span class="rst-mon${v.dead ? ' ko' : ''}"><small>${H(M()[id].name)}</small><span class="rst-hp ${p <= 25 ? 'low' : p <= 50 ? 'mid' : ''}"><i style="width:${p}%"></i></span><em>${v.dead ? '빈사' : p + '%'}</em>${bad ? `<small class="st">${H(bad)}</small>` : ''}</span>`;
  }
  const INJ = ['', '부상', '중상', '빈사'];
  function whoHTML(tid, mark, say) {
    const inj = INJ[K().tsk(tid).inj] || '';
    return `<div class="rst-who">${faceOf(tid)}<div><b>${H(nameOf(tid))}${inj ? `<small class="inj">${inj}</small>` : ''}${mark || ''}</b>${monsOf(tid).slice(0, 6).map(monHTML).join('')}${say ? `<q>${H(say)}</q>` : ''}</div></div>`;
  }
  /* 고르는 데 도움이 되게: 이 요소가 지금 필요한 곳 */
  function nowText(k, ids) {
    const mons = ids.flatMap(monsOf).map(id => K().vitals(id));
    const n = (list, word) => (list.length ? `지금 ${list.length}${word}` : '지금은 필요 없음');
    const room = key => {
      const items = window.OM_PPOOL.itemsFor(ids).filter(x => x.kind === key);
      const sum = f => items.reduce((a, x) => a + x[f], 0);
      return `지금 ${sum('left')} / ${sum('max')}`;
    };
    const holes = key => {
      const gone = K()
        .fillables(key, ids)
        .reduce((a, x) => a + x.max - x.left, 0);
      return gone ? `쓴 횟수 ${gone}` : '지금은 필요 없음';
    };
    const NOW = {
      hp: () =>
        n(
          mons.filter(v => !v.dead && v.c < v.mx),
          '체가 다침'
        ),
      revive: () =>
        n(
          mons.filter(v => v.dead),
          '체가 빈사'
        ),
      ab: () =>
        n(
          mons.filter(v => v.ab.length),
          '체가 걸림'
        ),
      sp: () =>
        n(
          mons.filter(v => v.sp.length),
          '체가 걸림'
        ),
      o4: () => room('order'),
      o6: () => room('command'),
      pk: () => holes('pk'),
      tr: () => holes('tr'),
      item: () => n(K().fillables('item', ids), '체가 다 씀'),
      inou: () =>
        n(
          ids.filter(t => K().tsk(t).sup),
          '명이 씀'
        ),
      inj: () =>
        n(
          ids.filter(t => K().tsk(t).inj),
          '명이 다침'
        )
    };
    return NOW[k] ? NOW[k]() : '';
  }

  /* ---------- 창 ---------- */
  function openWin(name, html) {
    const md = A().openModal(html);
    md.classList.add('rst-modal', name);
    md.addEventListener('click', e => e.target.closest('[data-x]') && A().closeModal());
    return md;
  }
  const head = (small, title) =>
    `<header class="rst-top"><div><small>${H(small)}</small><h2>${title}</h2></div><button type="button" class="rst-x" data-x aria-label="닫기">✕</button></header>`;

  /* 규칙을 고치면 이 방(skill.rest)과 이어 둔 세션 노트 캠페인 설정에 같이 적는다 */
  async function saveRule(own) {
    const N = window.OM_NOTES;
    await A().set(['skill', 'rest'], own);
    const sent = N && N.putRule ? await N.putRule('restr', own) : null;
    if (sent != null) await A().set(['skill', 'restNt'], sent);
  }
  /* 세션 노트 설정에서 고쳤으면 받아 온다 — 지난번에 본 글(restNt)과 달라졌을 때만 */
  async function pullRule() {
    const N = window.OM_NOTES;
    if (!gm() || !N || !N.getRule) return false;
    const text = await N.getRule('restr');
    if (text == null || text === ((S().skill || {}).restNt || '')) return false;
    await A().setMany([
      [['skill', 'rest'], RR.clean(text)],
      [['skill', 'restNt'], text]
    ]);
    return true;
  }
  const mountRule = (box, first, after) =>
    RR.mount(box, {
      own: (S().skill || {}).rest,
      first,
      save: async own => {
        await saveRule(own);
        if (after) after();
      }
    });

  /* ① GM: 어떤 휴식인지 고른다. ctx = {ids, by, kind 권하는 단계, where 단계 밑 글, calm, dg, all 모두까지 넓힐 수 있으면 그 목록, tail(kind) 덧붙일 글} */
  function start(ctx) {
    if (!gm() && !ctx.mgr) return;
    if (ask()) return room();
    if (!ctx.ids.length && !ctx.all) return A().toast('쉴 일행이 없다');
    let kind = RR.fix(ctx.kind);
    const md = openWin(
      'rst-start',
      `<div class="rst">${head(ctx.by || '휴식', '휴식')}<div class="rst-pt"></div>
   ${ctx.all ? '<label class="rst-ck"><input type="checkbox" data-all> 배틀에 없는 로스터 트레이너까지 모두</label>' : ''}
   <div class="rst-kinds"></div><details class="rst-edit"><summary>회복 요소 고치기</summary><div class="rst-rule"></div></details>
   <footer class="rst-foot"><span></span><button type="button" class="rst-b go" data-go></button></footer></div>`
    );
    const idsNow = () => (ctx.all && md.querySelector('[data-all]').checked ? ctx.all : ctx.ids);
    const kindHTML = ([key, name, sub]) => {
      const stage = stageFor({ kind: key, calm: ctx.calm });
      const n = RR.need(stage);
      const row = list => list.map(x => `<li>${H(x.text)}</li>`).join('');
      const tail = ctx.tail ? ctx.tail(key) : '';
      return `<button type="button" class="rst-k" data-kind="${key}" aria-pressed="${key === kind}"><b>${name}</b><small>${key === ctx.kind && ctx.where ? ctx.where : sub}</small>
     <ul>${row(RR.listOf(stage, 'all')) || '<li>늘 받는 것 없음</li>'}</ul>${
       n
         ? `<strong>${RR.listOf(stage, 'pick').length}가지 가운데 ${n}가지를 함께 고름</strong><ul class="rst-pk">${RR.listOf(stage, 'pick')
             .map(x => `<li>${H(x.n)}</li>`)
             .join('')}</ul>`
         : ''
     }${tail ? `<em>${tail}</em>` : ''}</button>`;
    };
    const paint = () => {
      const ids = idsNow();
      const n = RR.need(stageFor({ kind, calm: ctx.calm }));
      setH(md.querySelector('.rst-pt'), ids.map(t => whoHTML(t)).join(''));
      setH(md.querySelector('.rst-kinds'), RR.STAGES.map(kindHTML).join(''));
      setH(
        md.querySelector('.rst-foot span'),
        n ? `일행이 창에서 함께 고르고 확정을 보내면 GM 이 수리한다.` : `고를 것이 없어 일행 ${ids.length}명이 바로 쉰다.`
      );
      md.querySelector('[data-go]').textContent = n ? '일행에게 논의 열기' : '바로 쉬기';
      md.querySelector('[data-go]').disabled = !ids.length;
    };
    paint();
    const ruleBox = () => mountRule(md.querySelector('.rst-rule'), kind, paint);
    ruleBox();
    pullRule().then(got => {
      if (!got || !md.isConnected) return;
      ruleBox();
      paint();
    });
    md.addEventListener('change', e => e.target.matches('[data-all]') && paint());
    md.addEventListener('click', e => {
      const b = e.target.closest('[data-kind]');
      if (b) {
        kind = b.dataset.kind;
        return paint();
      }
      if (!e.target.closest('[data-go]')) return;
      A().closeModal();
      begin(Object.assign({}, ctx, { kind, ids: idsNow() }));
    });
  }
  /* 이 단계로 쉰다: 고를 것이 있으면 논의를 열고, 없으면 바로 회복한다 */
  async function begin(ctx) {
    const a = {
      id: 'r' + Date.now().toString(36),
      kind: RR.fix(ctx.kind),
      ids: ctx.ids,
      by: ctx.by || '',
      calm: ctx.calm ? 1 : 0,
      dg: ctx.dg || null,
      at: Date.now()
    };
    const stage = stageFor(a);
    if (!RR.need(stage)) return finish(a, [], {});
    if (!gm()) return openRoom(a, { picks: {}, give: {} }); /* GM 이 없이 배틀을 맡은 사람: 논의 칸은 GM 만 열 수 있어 이 창에서 고르고 바로 쉰다 */
    await A().setMany([
      [BOARD, { id: a.id, picks: {}, give: {}, ok: {}, say: {} }],
      [['skill', 'restAsk'], a]
    ]);
    A().sysLog(
      `【휴식 논의】 ${RR.nameOf(a.kind)}${a.by ? ' · ' + a.by : ''}\n${RR.need(stage)}가지를 함께 고른다 — ${a.ids.map(nameOf).join(', ')}`,
      'battle'
    );
    room();
  }
  async function finish(a, picks, want) {
    if (a.dg) {
      await A().ensure('dungeon');
      return window.OM_DG_UI.restDone(a, picks, want);
    }
    return K().applyRest(a.kind, a.ids, { by: a.by, picks, want });
  }

  /* ② 모두: 함께 고르는 창 */
  /* 몫이 모자라 누구 것을 채울지 정해야 하는 것들 [[요소, 이름, 몫]]. 전원 · 전부면 정할 것이 없다 */
  const SHARE = {
    ab: '상태 이상 치유',
    sp: '상태 변화 치유',
    item: '소지품',
    inj: '부상',
    o4: '4식',
    o6: '6령',
    pk: '포켓몬의 【N/시】',
    tr: '『고유』'
  };
  const shares = (stage, picks) =>
    RR.gets(stage, picks)
      .filter(x => SHARE[x.k])
      .map(x => [x.k, SHARE[x.k], RR.share(x.k, stage)])
      .filter(([, , share]) => share.n !== Infinity);
  /* 포켓몬 하나에 걸린 것(mid 가 있는 것)은 그 포켓몬 얼굴로, 트레이너의 것은 트레이너 얼굴로 */
  const chipFace = x => (x.mid ? face((M()[x.mid] || {}).name, (M()[x.mid] || {}).image, 'xs') : faceOf(x.tid, 'xs'));
  function shareHTML([k, name, share], a, b, locked) {
    const want = (b.give || {})[k] || {};
    const items = K().fillables(k, a.ids);
    if (!items.length) return `<section class="rst-share"><h3>${name}</h3><p>지금은 채울 것이 없다.</p></section>`;
    const plan = Object.fromEntries(
      K()
        .planFill(k, a.ids, share, want)
        .map(x => [x.id, x.add])
    );
    const chip = x => {
      const add = plan[x.id] || 0;
      const mine = Math.min(add, +want[x.id] || 0);
      const got = x.now ? '받음' : `+${add}`;
      const note = add ? (mine ? got : `${got} 자동`) : '';
      return `<button type="button" class="rst-chip${mine ? ' on' : add ? ' auto' : ''}" data-give="${k}" data-id="${H(x.id)}"${locked ? ' disabled' : ''}>${chipFace(x)}<span><b>${H(x.name)}</b><small>${x.by === x.name ? '' : H(x.by) + ' · '}${x.now ? H(x.now) : `${x.left}/${x.max}`}</small></span>${note ? `<em>${note}</em>` : ''}</button>`;
    };
    return `<section class="rst-share"><h3>${name} <small>${share.each ? '트레이너마다' : '일행 합쳐'} ${share.n}${share.unit} · 누구 것을 채울까 · 정하지 않은 몫은 골고루 나눈다</small></h3><div>${items.map(chip).join('')}</div></section>`;
  }
  function optionHTML(x, a, b, full, locked) {
    const by = (b.picks || {})[x.k];
    const now = nowText(x.k, a.ids);
    return `<button type="button" class="rst-opt" data-pick="${x.k}" aria-pressed="${!!by}"${locked || (full && !by) ? ' disabled' : ''}><span><b>${H(x.n)}</b>${by ? faceOf(by, 'xs') : ''}</span><p>${H(x.text)}</p>${now ? `<small>${now}</small>` : ''}</button>`;
  }
  /* 논의 창이 읽고 쓰는 곳: 보통은 방 상태, 휴대폰의 혼자 쉬기(solo)는 이 창 안에서만 */
  let view = null; /* {a, solo, md} */
  const boardOf = v => (v.solo ? v.solo : liveBoard(v.a));
  async function write(v, path, val) {
    if (!v.solo) {
      await A().set([...BOARD, ...path], val);
      return paintRoom();
    }
    const last = path[path.length - 1];
    const box = path.slice(0, -1).reduce((o, k) => (o[k] = o[k] || {}), v.solo);
    if (val == null) delete box[last];
    else box[last] = val;
    paintRoom();
  }
  const WAIT = '확정을 보냈다. GM 이 수리하기를 기다리는 중';
  function footHTML(v, b, st) {
    const { a } = v;
    const btn = (act, txt, cls, off) =>
      `<button type="button" class="rst-b${cls ? ' ' + cls : ''}" data-act="${act}"${off ? ' disabled' : ''}>${txt}</button>`;
    if (v.solo) return `<span>${st.left ? `${st.left}가지 더 고를 수 있다` : '다 골랐다'}</span>${btn('solo', '이렇게 쉬기', 'go', st.left > 0)}`;
    if (gm()) {
      const word = b.sent ? `${H(nameOf(b.sent.by))} 님이 확정을 보냈다` : '아직 논의 중. GM 이 골라서 바로 수리할 수도 있다';
      return `<span>${word}</span>${btn('cancel', '휴식 취소')}${b.sent ? btn('reopen', '다시 고르게') : ''}${btn('accept', '수리하고 반영', b.sent || !st.left ? 'go' : '')}`;
    }
    if (!mySeat(a)) return '<span>일행이 고르는 중</span>';
    if (b.sent) return `<span>${WAIT}</span>${btn('reopen', '다시 고르기')}`;
    const mine = (b.ok || {})[mySeat(a)] === st.shape;
    const waiting = seated(a).filter(t => t !== mySeat(a) && (b.ok || {})[t] !== st.shape);
    const note = st.left
      ? `${st.left}가지 더 고를 수 있다`
      : waiting.length
        ? `동의를 기다리는 사람: ${waiting.map(t => H(nameOf(t))).join(', ')}`
        : '모두 동의했다';
    return `<span>${note}</span>${btn('ok', mine ? '동의함 ✓' : '이대로 동의', mine ? 'on' : '', st.left > 0)}${btn('send', '확정 보내기', 'go', st.left > 0)}`;
  }
  function paintRoom() {
    const v = view;
    if (!v || !v.md.isConnected) return;
    const b = boardOf(v);
    if (!b) return;
    const { a, md } = v;
    const stage = stageFor(a);
    const picks = picksOf(b, stage);
    const n = RR.need(stage);
    const st = { left: n - picks.length, shape: shapeOf(b, stage) };
    const locked = !v.solo && ((!!b.sent && !gm()) || !actor(a));
    const ok = t => (!v.solo && (b.ok || {})[t] === st.shape ? '<small class="ok">동의</small>' : '');
    const box = q => md.querySelector(q);
    setH(box('.rst-pt'), a.ids.map(t => whoHTML(t, ok(t), (b.say || {})[t])).join(''));
    const base = RR.listOf(stage, 'all');
    setH(box('.rst-base'), base.length ? `<b>늘 받는 것</b>${base.map(x => `<span>${H(x.text)}</span>`).join('')}` : '');
    setH(box('.rst-cnt'), `${v.solo ? '고르기' : '함께 고르기'} <b>${picks.length}</b> / ${n}`);
    setH(
      box('.rst-opts'),
      RR.listOf(stage, 'pick')
        .map(x => optionHTML(x, a, b, st.left <= 0, locked))
        .join('')
    );
    setH(
      box('.rst-shares'),
      shares(stage, picks)
        .map(s => shareHTML(s, a, b, locked))
        .join('')
    );
    setH(box('.rst-foot'), footHTML(v, b, st));
    if (box('.rst-say')) box('.rst-say').hidden = !actor(a);
  }
  function openRoom(a, solo) {
    const md = openWin(
      'rst-room',
      `<div class="rst">${head(a.by || '휴식', `${RR.nameOf(a.kind)}${solo ? '' : ' — 함께 정하기'}`)}<div class="rst-pt"></div>
   ${solo ? '' : '<form class="rst-say"><input type="text" maxlength="80" placeholder="한마디 — 예: 4식 먼저 채우자" aria-label="한마디"><button type="submit" class="rst-b">말하기</button></form>'}
   <div class="rst-base"></div><h3 class="rst-cnt"></h3><div class="rst-opts"></div><div class="rst-shares"></div><footer class="rst-foot"></footer></div>`
    );
    view = { a, solo, md };
    const form = md.querySelector('.rst-say');
    if (form)
      form.onsubmit = e => {
        e.preventDefault();
        const i = form.querySelector('input');
        const text = i.value.trim();
        i.value = '';
        say(text);
      };
    md.addEventListener('click', onRoomClick);
    paintRoom();
  }
  const room = () => {
    const a = ask();
    if (!a || !liveBoard(a)) return A().toast('지금은 휴식 논의가 없다');
    seen[a.id + (gm() && liveBoard(a).sent ? '!' : '')] = 1;
    openRoom(a, null);
  };
  /* 한마디는 그 사람 얼굴 옆 말풍선에 남는다. GM 의 말은 얼굴이 없으니 채팅으로 */
  function say(text) {
    const v = view;
    const who = actor(v.a);
    if (!text || !who) return;
    if (who === 'gm') return A().sysLog(`【휴식 논의】 GM: ${text}`, 'battle');
    return write(v, ['say', who], text);
  }
  function onRoomClick(e) {
    const t = e.target.closest('[data-pick],[data-give],[data-act]');
    const v = view;
    if (!t || !v || t.disabled) return;
    const b = boardOf(v);
    if (!b) return;
    const who = v.solo ? v.a.ids[0] : actor(v.a);
    if (t.dataset.pick) return write(v, ['picks', t.dataset.pick], (b.picks || {})[t.dataset.pick] ? null : who);
    if (t.dataset.give) return give(v, b, t.dataset.give, t.dataset.id);
    return ACTS[t.dataset.act](v, b, who);
  }
  /* 칩을 누르면 그 사람 몫이 하나 는다. 더 못 늘리면 0 으로. 몫을 다 나눴으면 먼저 정한 것에서 하나를 옮겨 온다 */
  function give(v, b, k, id) {
    const share = RR.share(k, stageFor(v.a));
    const items = K().fillables(k, v.a.ids);
    const item = items.find(x => x.id === id);
    if (!item) return;
    const n = K().roomOf(item, share);
    const want = Object.assign({}, (b.give || {})[k]);
    const same = items.filter(x => !share.each || x.tid === item.tid).map(x => x.id);
    for (const key of Object.keys(want)) if (!items.some(x => x.id === key)) delete want[key];
    const cur = +want[id] || 0;
    if (cur >= Math.min(n, item.max - item.left)) delete want[id];
    else {
      want[id] = cur + 1;
      const over = same.reduce((sum, x) => sum + (+want[x] || 0), 0) > n;
      const from = over && Object.keys(want).find(x => x !== id && same.includes(x));
      if (from && !--want[from]) delete want[from];
    }
    return write(v, ['give', k], want);
  }
  const ACTS = {
    ok: (v, b, who) => {
      const shape = shapeOf(b, stageFor(v.a));
      return write(v, ['ok', who], (b.ok || {})[who] === shape ? null : shape);
    },
    async send(v, b, who) {
      const stage = stageFor(v.a);
      const shape = shapeOf(b, stage);
      const waiting = seated(v.a).filter(t => t !== who && (b.ok || {})[t] !== shape);
      if (waiting.length && !confirm(`아직 동의하지 않은 사람이 있다: ${waiting.map(nameOf).join(', ')}\n그래도 확정을 보낼까?`)) return;
      await A().setMany([
        [[...BOARD, 'ok', who], shape],
        [[...BOARD, 'sent'], { by: who, at: Date.now() }]
      ]);
      const names = RR.listOf(stage, 'pick')
        .filter(x => (b.picks || {})[x.k])
        .map(x => x.n);
      A().sysLog(`【휴식 확정】 ${RR.nameOf(v.a.kind)} — ${names.join(' · ')}\n${nameOf(who)}이(가) 보냈다 · GM 수리를 기다린다`, 'battle');
      paintRoom();
    },
    reopen: v => write(v, ['sent'], null),
    async cancel() {
      if (!confirm('이 휴식을 취소할까? (회복하지 않고 논의를 닫는다)')) return;
      A().closeModal();
      await close();
      A().sysLog('【휴식 논의】 GM 이 취소했다', 'battle');
    },
    async accept(v, b) {
      const stage = stageFor(v.a);
      const picks = picksOf(b, stage).slice(0, RR.need(stage));
      const left = RR.need(stage) - picks.length;
      if (left > 0 && !confirm(`아직 ${left}가지를 덜 골랐다. 지금 고른 것만으로 반영할까?`)) return;
      A().closeModal();
      await close();
      await finish(v.a, picks, b.give || {});
    },
    async solo(v, b) {
      const { a } = v;
      A().closeModal();
      await finish(a, picksOf(b, stageFor(a)), b.give || {});
      if (v.solo.done) v.solo.done();
    }
  };
  const close = () =>
    A().setMany([
      [['skill', 'restAsk'], null],
      [BOARD, null]
    ]);
  /* 휴대폰 캘린더의 「회복」처럼 혼자 쉬기: 고를 것이 있으면 이 창에서 고르고 바로 회복한다 */
  function solo(kind, tid, by, done) {
    const a = { id: 'solo', kind: RR.fix(kind), ids: [tid], by };
    if (!RR.need(stageFor(a))) return finish(a, [], {}).then(done);
    openRoom(a, { picks: {}, give: {}, done });
  }

  /* ---------- 늘 보이는 단추 · 저절로 열기 ---------- */
  const seen = {}; /* 이 화면에서 한 번 띄운 논의 — 닫으면 단추로만 다시 연다 */
  function pill(a, b) {
    let el = document.getElementById('restPill');
    if (!a || !b || !(gm() || mySeat(a))) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('button');
      el.id = 'restPill';
      el.type = 'button';
      el.onclick = room;
      document.body.append(el);
    }
    const stage = stageFor(a);
    const count = `${picksOf(b, stage).length} / ${RR.need(stage)}`;
    el.classList.toggle('hot', !!b.sent && gm());
    setH(
      el,
      b.sent
        ? gm()
          ? '<b>휴식 확정이 왔다</b><small>눌러서 수리</small>'
          : '<b>휴식</b><small>GM 수리를 기다리는 중</small>'
        : `<b>휴식 논의 중</b><small>${count}</small>`
    );
  }
  /* 방 상태가 바뀔 때마다 (app renderScene). 다른 창을 열어 둔 사람에게는 끼어들지 않고 단추만 보인다 */
  function sync() {
    const a = ask();
    const b = a && liveBoard(a);
    pill(a, b);
    if (view && !view.solo && view.md.isConnected) {
      if (!b || a.id !== view.a.id) {
        A().closeModal();
        return A().toast('휴식 논의가 끝났다');
      }
      if (gm() && b.sent) seen[a.id + '!'] = 1;
      return paintRoom();
    }
    if (!b || document.querySelector('.modalbg')) return;
    const due = gm() ? b.sent && !seen[a.id + '!'] : mySeat(a) && !seen[a.id];
    if (due) room();
  }

  /* 스킬 체크 창의 「휴식」 탭 */
  function tab(el) {
    el.className = 'rst rst-tab';
    el.innerHTML = `<div class="rst-tabtop"><p>요소마다 「늘 받음」과 「고르기」를 정한다. 고르기는 일행이 정한 개수만큼만 받는다. 고치면 바로 저장된다.</p><button type="button" class="rst-b go">휴식 시작</button></div><div class="rst-rule"></div>`;
    el.querySelector('button').onclick = () => {
      A().closeModal();
      start({ ids: Object.keys(T()).sort((x, y) => (T()[x].ord || 0) - (T()[y].ord || 0)), kind: 'long', by: '로스터 전원' });
    };
    const box = el.querySelector('.rst-rule');
    mountRule(box, 'mid');
    pullRule().then(got => got && box.isConnected && mountRule(box, 'mid'));
  }
  /* 한 단계가 무엇을 주는지 짧은 글 (던전 귀환 창 · 휴대폰) */
  const brief = kind => {
    const stage = K().restStage(kind);
    const n = RR.need(stage);
    return [...RR.listOf(stage, 'all').map(x => x.text), n ? `${n}가지를 함께 고름` : ''].filter(Boolean).join(' · ');
  };
  return { start, begin, solo, room, sync, tab, brief };
})();
