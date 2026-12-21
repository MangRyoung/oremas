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
    return `<select data-planholder="${listKey}|${i}" title="지금 가진 사람">${options}</select>`;
  }
  async function setHolder(planId, plan, listKey, index, name) {
    const row = plan[listKey][index];
    const before = chars().find(c => c.name === row.holder);
    const after = chars().find(c => c.name === name);
    row.holder = name;
    const camp = await window.OM_NOTES.linked();
    await S().ntPut(camp.id, noteSecret(camp.id), 'sgplan', planId, plan, 'gm');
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
    A().sysLog(`【${listKey === 'prizes' ? '프라이즈' : '에니그마'}】 ${row.n || ''} — 가진 사람: ${name || '아무도 없음'}`, 'battle');
  }
  function planBoxHtml(plan, listKey, label) {
    return (plan[listKey] || [])
      .map(
        (row, i) =>
          `<div class="sgb-nin"><div class="sgb-ninhead"><b>${esc(row.n || '')}</b><span class="sgb-tag">${label}</span><span class="sgb-sp"></span>${holderSelectHtml(listKey, i, row.holder)}<button type="button" class="btn xs" data-planshow="${listKey}|${i}" title="이름과 공개 글만 채팅에 내요">공개 글 내기</button></div>${row.pub ? `<div class="sgb-ninfx pre">${esc(row.pub)}</div>` : ''}${row.secret ? `<div class="sgb-ninfx pre"><b>비밀(GM)</b> ${esc(row.secret)}</div>` : ''}</div>`
      )
      .join('');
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
    const boxes = planBoxHtml(plan, 'prizes', '프라이즈') + planBoxHtml(plan, 'enigmas', '에니그마');
    /* 17:52 점검: 도안의 사이클 수와 방의 사이클 수가 다르면 맞추는 단추 */
    const cycleFix =
      (+plan.cycles || 3) !== cycleMax()
        ? `<div class="sgb-actline"><span class="small">도안은 ${+plan.cycles || 3}사이클, 이 방은 ${cycleMax()}사이클이에요.</span><button type="button" class="btn xs pri" data-plancycle="${+plan.cycles || 3}">방을 ${+plan.cycles || 3}사이클로 맞추기</button></div>`
        : '';
    const modal = A().openModal(
      `<div class="mhead"><h2>도안${plan.title ? ' — ' + esc(plan.title) : ''}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">GM 만 보는 창이에요. 고치기는 세션 노트의 「시나리오 → 도안」에서.</div>${planPickHtml(all, cur)}${cycleFix}${sumBlock('핸드아웃', planHandHtml(plan))}${sumBlock('페이즈 이벤트', planEventsHtml(plan))}${sumBlock('프라이즈 · 에니그마', boxes)}`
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
    modal.addEventListener('click', e => {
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
      if (!b.dataset.planshow) return;
      const [listKey, i] = b.dataset.planshow.split('|');
      const row = plan[listKey][+i];
      A().sysLog(`【${listKey === 'prizes' ? '프라이즈' : '에니그마'}】 ${row.n || ''}${row.pub ? '\n' + row.pub : ''}`, 'battle');
    });
  }
