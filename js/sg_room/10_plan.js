  /* ── 조각 10_plan.js — 도안: 핸드아웃 귓속말 배부 · 페이즈 이벤트 · 프라이즈 · 에니그마 (GM) ── */
  /* 12-01 17:33 망령 「PC 별로 핸드아웃/비밀 설정해서 배부하기 쉽게. 페이즈 별로 일어날 이벤트 설정. 프라이즈. 혹은 에니그마.」 → 17:35 배부 = 시트에 넣기 + 귓속말 「둘 다」:
     이어 둔 세션 노트의 시노비 도안(kind sgplan · GM 만 읽는 문서 · 노트 js/sg_plan.js)을 GM 화면에서만 읽어 연다.
     핸드아웃은 그 닌자 자리에게만 가는 귓속말(S().addLog 'whisper' — 정보 넘기기와 같은 길)로 보낸다. 도안 글은 방 상태에 넣지 않는다(비밀이 새지 않게) */
  /* 12-18 망령 「도안에 시나리오 한개밖에 … +로 웹툴 쪽에서 도안 교체 기능도」: 노트 도안은 시나리오마다 문서 하나(id 'main' · 'p…').
     이 방에서 쓸 도안은 방 상태 battle.sg.plan(문서 id 만 — 글은 넣지 않는다). 없거나 지워졌으면 노트와 같은 차례의 첫 번째 */
  const planOrder = (a, b) => (a.id === 'main' ? -1 : b.id === 'main' ? 1 : (a.data.made || 0) - (b.data.made || 0));
  async function loadPlans() {
    const camp = await window.OM_NOTES.linked();
    if (!camp) throw new Error('이어 둔 세션 노트 캠페인이 없어요');
    const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['sgplan']);
    const all = docs.filter(d => d.kind === 'sgplan' && d.data).sort(planOrder);
    if (!all.length) throw new Error('세션 노트의 「시나리오 → 도안」을 먼저 저장해 주세요');
    return all;
  }
  const pickedPlan = all => all.find(d => d.id === meta().plan) || all[0];
  function planPickHtml(all, cur) {
    if (all.length < 2) return '';
    const options = all
      .map(
        (d, i) => `<option value="${esc(d.id)}" ${d.id === cur.id ? 'selected' : ''}>${esc(d.data.title || `제목 없는 시나리오 ${i + 1}`)}</option>`
      )
      .join('');
    return `<div class="sgb-actline"><span class="small">이 방에서 쓸 도안</span><select data-planpick title="세션 노트에 저장한 시나리오 중에서 골라요">${options}</select></div>`;
  }
  const planPhases = plan => [
    ['intro', '도입'],
    ...Array.from({ length: +plan.cycles || 3 }, (unused, i) => [`c${i + 1}`, `메인 · 사이클 ${i + 1}`]),
    ['climax', '클라이맥스'],
    ['epilogue', '에필로그']
  ];
  const planNowKey = () => (meta().climax ? 'climax' : `c${cycleNow()}`);
  function planHandHtml(plan) {
    const rows = chars()
      .filter(c => (plan.handouts || {})[c.id])
      .map(c => {
        const hand = plan.handouts[c.id];
        return `<div class="sgb-nin"><div class="sgb-ninhead">${faceHtml(c)}<b>${esc(c.name)}</b><span class="sgb-sp"></span><button type="button" class="btn xs pri" data-planhand="${esc(c.id)}" title="이 닌자 자리에게만 귓속말로 보내요">귓속말로 보내기</button></div>${hand.mission ? `<div class="sgb-ninfx pre"><b>사명</b> ${esc(hand.mission)}</div>` : ''}${hand.secret ? `<div class="sgb-ninfx pre"><b>비밀</b> ${esc(hand.secret)}</div>` : ''}</div>`;
      });
    return rows.join('') || '<div class="sgb-note">이 방에 불러온 닌자의 핸드아웃이 없어요.</div>';
  }
  function planEventsHtml(plan) {
    return planPhases(plan)
      .map(([key, name]) => {
        const events = (plan.events || {})[key] || [];
        const lines = events
          .map(
            (event, i) =>
              `<div class="sgb-actline"><span class="sgb-ninfx pre" style="flex:1"><b>${esc(event.n || '')}</b>${event.text ? ' — ' + esc(event.text) : ''}</span><button type="button" class="btn xs" data-planevent="${key}|${i}" title="일어날 일(이름)만 채팅에 내요 — GM 메모는 안 나가요">채팅에 내기</button></div>`
          )
          .join('');
        return `<div class="sgb-nin ${key === planNowKey() ? 'ougi' : ''}"><div class="sgb-ninhead"><b>${name}</b>${key === planNowKey() ? '<span class="sgb-tag ok">지금</span>' : ''}</div>${lines || '<div class="small muted">적어 둔 이벤트가 없어요</div>'}</div>`;
      })
      .join('');
  }
  /* 12-01 18:11 (514 개선점 7): 프라이즈 · 에니그마의 「가진 사람」을 이 창에서 바꾼다 — 도안 문서(sgplan · GM 만)에 적고,
     프라이즈는 닌자 소지품에도 옮긴다(앞 사람 것에서 빼고 새 사람에게 한 개) */
  function holderSelectHtml(listKey, i, holder) {
    const names = [''].concat(chars().map(c => c.name));
    const options = (names.includes(holder || '') ? names : names.concat(holder))
      .map(name => `<option value="${esc(name)}" ${name === (holder || '') ? 'selected' : ''}>${esc(name || '아무도 없음')}</option>`)
      .join('');
    return `<label class="sgb-hold">가진 사람<select data-planholder="${listKey}|${i}" title="지금 가진 사람">${options}</select></label>`;
  }
  async function setHolder(planId, plan, listKey, index, name) {
    const row = await freshRow(planId, plan, listKey, index);
    if (!row) return A().toast(PLAN_MOVED);
    const before = chars().find(c => c.name === row.holder);
    const after = chars().find(c => c.name === name);
    row.holder = name;
    await savePlan(planId, plan);
    if (listKey === 'prizes' && row.n) {
      const ops = [];
      if (before) ops.push([path(before.id, 'items'), withBasics(before.items).filter(it => it.n !== row.n)]);
      if (after)
        ops.push([
          path(after.id, 'items'),
          withBasics(after.items)
            .filter(it => it.n !== row.n)
            .concat({ n: row.n, c: 1 })
        ]);
      if (ops.length) await A().setMany(ops);
    }
    A().sysLog(`【${BOX_LABEL[listKey]}】 ${row.n || ''} — 가진 사람: ${name || '아무도 없음'}`, 'battle');
  }
  /* 12-23 망령 「프라이즈랑 에니그마도 추가비밀 … 공개 비공개(전체 비밀 추가비밀마다) … PC들한테 보여주는 기능」: 줄의 조각(이름 · 공개 글 / 비밀 / 추가 비밀마다)을
     「모두」는 채팅에, 닌자 한 명은 귓속말로 보낸다. 보여 준 사람은 도안에 적히고 세션 노트의 PL 화면(kind sgshow)에도 같이 뜬다 — 규칙은 노트 js/sg_db.js boxPieces · syncShown 한 벌 */
  async function savePlan(planId, plan) {
    const camp = await window.OM_NOTES.linked();
    const secret = noteSecret(camp.id);
    const kind = X().SHOW_KIND;
    await S().ntPut(camp.id, secret, 'sgplan', planId, plan, 'gm');
    const docs = await S().ntDocs(camp.id, secret, [kind]);
    await X().syncShown({
      planId,
      plan,
      have: docs.filter(d => d.kind === kind),
      put: (id, data, vis) => S().ntPut(camp.id, secret, kind, id, data, vis),
      del: id => S().ntDel(camp.id, secret, kind, id)
    });
  }
  const BOX_LABEL = { prizes: '프라이즈', enigmas: '에니그마' };
  function planPieceHtml(at, piece) {
    const people = [[X().SEEN_ALL, '모두']].concat(
      chars()
        .filter(c => c.side !== 'right')
        .map(c => [c.id, c.name])
    );
    const chips = people
      .map(([who, name]) => {
        const seen = X().seenBy(piece.to, who);
        const byAll = who !== X().SEEN_ALL && piece.to.includes(X().SEEN_ALL);
        return `<button type="button" class="sgb-chip ${seen ? 'seen' : ''}" ${byAll ? 'disabled' : ''} aria-pressed="${seen}" data-planpiece="${at}|${piece.key}|${esc(who)}" title="${seen ? '이미 보여 줬어요 — 누르면 세션 노트에서 다시 가려요(채팅에 나간 글은 남아요)' : '눌러서 보여 줘요'}">${seen ? '✓ ' : ''}${esc(name)}</button>`;
      })
      .join('');
    return `<div class="sgb-piece"><div class="sgb-ninfx pre"><b>${esc(piece.name)}</b> ${esc(piece.text)}</div><div class="sgb-pieceto"><span class="small muted">보여 주기</span>${chips}</div></div>`;
  }
  function planBoxHtml(plan, listKey) {
    return (plan[listKey] || [])
      .map((row, i) => {
        const pieces = X()
          .boxPieces(row)
          .filter(piece => piece.key === 'pub' || piece.text)
          .map(piece => planPieceHtml(`${listKey}|${i}`, piece))
          .join('');
        return `<div class="sgb-nin"><div class="sgb-ninhead"><b>${esc(row.n || '')}</b><span class="sgb-tag">${BOX_LABEL[listKey]}</span><span class="sgb-sp"></span>${holderSelectHtml(listKey, i, row.holder)}</div>${pieces}</div>`;
      })
      .join('');
  }
  const planBoxesHtml = plan => planBoxHtml(plan, 'prizes') + planBoxHtml(plan, 'enigmas');
  async function tellPiece(listKey, row, piece, who) {
    const title = `【${BOX_LABEL[listKey]}】 ${row.n || ''}${piece.key === 'pub' ? '' : ' — ' + piece.name}`;
    const text = title + (piece.text ? '\n' + piece.text : '');
    if (who === X().SEEN_ALL) return A().sysLog(text, 'battle');
    const name = (charOf(who) || {}).name || who;
    await S().addLog(A().ST.room, A().ST.secret, 'whisper', 'GM', { t: text, to: who, toName: name });
    A().toast(`${name}에게 귓속말로 보여 줬어요`);
  }
  /* 12-23 검토: 창을 열어 둔 사이 세션 노트에서 도안을 고쳤을 수 있다 — 적기 직전에 도안을 다시 읽어 그 위에 적는다(창이 들고 있던 옛 글로 덮지 않게).
     줄이 없어졌거나 다른 줄이 그 자리에 와 있으면 null */
  async function freshRow(planId, plan, listKey, i) {
    const name = ((plan[listKey] || [])[i] || {}).n;
    const now = (await loadPlans()).find(d => d.id === planId);
    if (!now) return null;
    for (const key of Object.keys(plan)) delete plan[key];
    Object.assign(plan, now.data);
    const row = (plan[listKey] || [])[i];
    return row && row.n === name ? row : null;
  }
  const PLAN_MOVED = '세션 노트에서 도안이 바뀌었어요 — 새 내용으로 다시 그렸으니 한 번 더 눌러 주세요';
  /* 12-23 검토: 비밀 · 추가 비밀은 한 번 누르면 채팅 · 귓속말로 나가 되돌릴 수 없다 — 처음 누르면 단추가 「한 번 더」로 바뀌고, 4초 안에 다시 눌러야 보낸다.
     이름 · 공개 글과 다시 가리기는 바로 한다. 보내도 되면 true */
  const ARM_MS = 4000;
  function armedPiece(button) {
    const key = button.dataset.planpiece.split('|')[2];
    if (key === 'pub' || button.getAttribute('aria-pressed') === 'true' || button.dataset.armed) return true;
    const label = button.textContent;
    button.dataset.armed = '1';
    button.classList.add('arm');
    button.textContent = `${label} — 한 번 더`;
    setTimeout(() => {
      delete button.dataset.armed;
      button.classList.remove('arm');
      button.textContent = label;
    }, ARM_MS);
    return false;
  }
  /* 도안에 먼저 적고(실패하면 채팅에도 안 나간다) 보낸다. 이미 보여 준 것을 누르면 거둔다 */
  async function togglePiece(planId, plan, at) {
    const [listKey, i, key, ...rest] = at.split('|');
    const who = rest.join('|');
    let row;
    try {
      row = await freshRow(planId, plan, listKey, +i);
    } catch (e) {
      return A().toast('도안을 다시 읽지 못했어요: ' + e.message);
    }
    const piece = row
      ? X()
          .boxPieces(row)
          .find(p => p.key === key)
      : null;
    if (!piece) return A().toast(PLAN_MOVED);
    const on = !piece.to.includes(who);
    const before = JSON.parse(JSON.stringify(row));
    X().showPiece(row, key, who, on);
    try {
      await savePlan(planId, plan);
    } catch (e) {
      plan[listKey][+i] = before;
      return A().toast('보여 주지 못했어요: ' + e.message);
    }
    if (on) return tellPiece(listKey, row, piece, who);
    A().toast('세션 노트에서 다시 가렸어요 — 채팅에 나간 글은 남아 있어요');
  }
  async function sendHandout(plan, id) {
    const c = charOf(id);
    const hand = (plan.handouts || {})[id];
    if (!c || !hand) return;
    const text = [hand.mission ? `사명 — ${hand.mission}` : '', hand.secret ? `비밀 — ${hand.secret}` : ''].filter(Boolean).join('\n');
    await S().addLog(A().ST.room, A().ST.secret, 'whisper', 'GM', { t: `【${c.name}의 핸드아웃】\n${text}`, to: id, toName: c.name });
    A().sysLog(`GM → ${c.name} : 핸드아웃을 건넸어요`, 'battle');
    A().toast(`${c.name}에게 핸드아웃을 귓속말로 보냈어요`);
  }
  async function openPlan() {
    if (!isGm()) return;
    let all;
    try {
      all = await loadPlans();
    } catch (e) {
      return A().toast(e.message);
    }
    const cur = pickedPlan(all);
    const plan = cur.data;
    /* 17:52 점검: 도안의 사이클 수와 방의 사이클 수가 다르면 맞추는 단추 */
    const cycleFix =
      (+plan.cycles || 3) !== cycleMax()
        ? `<div class="sgb-actline"><span class="small">도안은 ${+plan.cycles || 3}사이클, 이 방은 ${cycleMax()}사이클이에요.</span><button type="button" class="btn xs pri" data-plancycle="${+plan.cycles || 3}">방을 ${+plan.cycles || 3}사이클로 맞추기</button></div>`
        : '';
    const modal = A().openModal(
      `<div class="mhead"><h2>도안${plan.title ? ' — ' + esc(plan.title) : ''}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">GM 만 보는 창이에요. 고치기는 세션 노트의 「시나리오 → 도안」에서.</div>${planPickHtml(all, cur)}${cycleFix}${sumBlock('핸드아웃', planHandHtml(plan))}${sumBlock('페이즈 이벤트', planEventsHtml(plan))}${sumBlock('프라이즈 · 에니그마', `<div data-planboxes>${planBoxesHtml(plan)}</div>`)}`
    );
    modal.addEventListener('change', async e => {
      if (e.target.dataset.planpick != null) {
        A().closeModal();
        await A().set(['battle', 'sg', 'plan'], e.target.value);
        return openPlan();
      }
      if (!e.target.dataset.planholder) return;
      const [listKey, i] = e.target.dataset.planholder.split('|');
      setHolder(cur.id, plan, listKey, +i, e.target.value);
    });
    modal.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.planhand) return sendHandout(plan, b.dataset.planhand);
      if (b.dataset.plancycle) {
        A().closeModal();
        return A().set(['battle', 'sg', 'cycleMax'], +b.dataset.plancycle);
      }
      if (b.dataset.planevent) {
        const [key, index] = b.dataset.planevent.split('|');
        return A().sysLog(`【이벤트】 ${((plan.events || {})[key] || [])[+index].n || ''}`, 'battle');
      }
      if (!b.dataset.planpiece || !armedPiece(b)) return;
      const box = modal.querySelector('[data-planboxes]');
      box.inert = true;
      await togglePiece(cur.id, plan, b.dataset.planpiece);
      box.inert = false;
      box.innerHTML = planBoxesHtml(plan);
    });
  }
