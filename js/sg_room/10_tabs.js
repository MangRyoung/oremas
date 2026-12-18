  /* ── 조각 10_tabs.js — 시노비 방의 시트 탭 · 전투 기록(전당 자리) ── */
  /* 12-13 (웹툴 피드백) 「시트 탭도 푸키먼의 기능이 그대로 — 남긴다면 별도로 시노비 쪽에 연동해서」: 시노비 방의 시트 탭 = 방에 들어온 닌자들.
     카드 = 얼굴 · 이름 · 공개된 유파 · 계급 · 남은 생명력. 내가 다루는 닌자는 「한 장 요약」, 모두 「세션 노트」(노트의 공개 설정대로 보인다). GM 은 「닌자 불러오기」.
     app.js 의 SYS_TABS 가 시트 · 전당 탭을 이 두 화면으로 바꿔 그린다 */
  const TABS = { camp: '', asked: false, synced: false };
  function noteCamp(after) {
    if (TABS.camp || TABS.asked) return TABS.camp;
    TABS.asked = true;
    window.OM_NOTES.linked().then(
      camp => {
        TABS.camp = (camp && camp.id) || '';
        if (TABS.camp) after();
      },
      () => {}
    );
    return '';
  }
  function noteHref(c) {
    if (!TABS.camp) return '';
    return `${window.OM_NOTES.NOTES_URL}#c=${encodeURIComponent(TABS.camp)}&v=${c.side === 'right' ? 'sgnpc' : 'sgpc'}`;
  }
  function sheetCardHtml(c) {
    const sheet = sheetOf(c.id) || {};
    const metas = [sheet.school, sheet.rank].filter(Boolean).map(metaHtml).join('');
    const fallen = c.dead || c.out;
    const state = sgStateHtml({ dead: c.dead, out: c.out, left: lifeLeft(c) });
    const href = noteHref(c);
    const sum = canEdit(c.id) ? `<button type="button" class="btn xs" data-tsum="${esc(c.id)}">한 장 요약</button>` : '';
    const stands = canEdit(c.id)
      ? `<button type="button" class="btn xs" data-tstand="${esc(c.id)}">표정 · 스탠딩 ${(((battle().trainers || {})[c.id] || {}).stands || []).length}</button>`
      : '';
    const note = href ? `<a class="btn xs ghost" href="${esc(href)}" target="_blank" rel="noopener">세션 노트</a>` : '';
    const npc = c.side === 'right' ? '<small class="sgb-npctag">NPC</small>' : '';
    const hide =
      isGm() && c.side === 'right'
        ? `<button type="button" class="btn xs ghost" data-thide="${esc(c.id)}" title="방 상태에서 빼서 GM 만 읽는 곳에 둬요 — 「등장」하면 지금 모습 그대로 돌아와요">PL 에게 숨기기</button>`
        : '';
    return `<div class="sgb-shcard ${fallen ? 'off' : ''} ${c.side === 'right' ? 'npc' : ''}">${sgFace(c, 'lg')}<div class="sgb-shinfo"><b>${esc(c.name)}${npc}</b><div class="sgb-ninhead">${metas}</div>${state}</div><div class="sgb-shbtns">${sum}${stands}${note}${hide}</div></div>`;
  }
  function renderSheets(el) {
    const before = SHEETS.key;
    loadSheets().then(() => SHEETS.key !== before && el.isConnected && renderSheets(el));
    if (!TABS.synced) {
      TABS.synced = true;
      syncStands().then(
        n => n && A().toast(`세션 노트의 스탠딩을 닌자 ${n}명에 받았어요`),
        () => {}
      );
    }
    noteCamp(() => el.isConnected && renderSheets(el));
    if (isGm() && HIDE.room !== A().ST.room && !HIDE.loading)
      hiddenNinjas().then(
        () => el.isConnected && renderSheets(el),
        () => {}
      );
    const L = chars();
    const db = TABS.camp
      ? `<a class="btn sm ghost" href="${esc(`${window.OM_NOTES.NOTES_URL}#c=${encodeURIComponent(TABS.camp)}&v=sgdb`)}" target="_blank" rel="noopener">시노비 DB</a>`
      : '';
    const load = db + (isGm() ? '<button type="button" class="btn sm" data-tload>닌자 불러오기</button>' : '');
    const empty = `<div class="empty">${isGm() ? '아직 방에 닌자가 없어요 — 「닌자 불러오기」로 세션 노트의 닌자 시트를 받아요.' : '아직 방에 닌자가 없어요 — GM 이 닌자를 불러오면 여기에 나와요.'}</div>`;
    const head = sgTabHeadHtml(
      'shuriken',
      '닌자 시트',
      '시트 고치기 · 공개 설정은 세션 노트에서 해요. 다른 닌자는 공개로 둔 것만 보여요.',
      `<span class="sgb-tabbtns">${load}</span>`
    );
    el.innerHTML = `<div class="sgb-tab sgb-scroll">${head}${L.length ? `<div class="sgb-shgrid">${L.map(sheetCardHtml).join('')}</div>` : empty}${hiddenSectionHtml()}</div>`;
    el.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tsum) openSummary(b.dataset.tsum);
      if (b.dataset.tstand) window.OM_RP_UI.openStands(b.dataset.tstand);
      if (b.dataset.tload != null) openLoad();
      if (b.dataset.thide) hideNinja(b.dataset.thide);
      if (b.dataset.tshow) showNinja(b.dataset.tshow);
    };
  }
  /* 12-13 (웹툴 피드백) 「전당 … 시노비가미에서는 삭제해도 될 듯 · 혹은 전투 결과 정리용으로 바꾸는 것도」 → 망령 「전투 결과 정리용으로 바꾸기」:
     「전투 끝」을 누르면 battle.sg.hall 에 한 줄 — 사이클 · 라운드 · 전장 · 닌자마다 남은 생명력 · 탈락 · 사망(최근 HALL_MAX 개). GM 은 메모를 달고 지울 수 있다 */
  const HALL_MAX = 40;
  function hallEntry() {
    return {
      t: Date.now(),
      cycle: cycleNow(),
      round: round(),
      field: meta().field || '평지',
      ninjas: chars().map(c => ({
        id: c.id,
        name: c.name,
        image: c.image || '',
        npc: c.side === 'right',
        left: lifeLeft(c),
        dead: !!c.dead,
        out: !!c.out
      })),
      memo: ''
    };
  }
  async function recordHall() {
    if (!chars().length) return;
    await A().set(['battle', 'sg', 'hall'], (meta().hall || []).concat(hallEntry()).slice(-HALL_MAX));
    const fallen = chars().filter(c => c.dead || c.out);
    await noteCycle({
      kind: 'end',
      text: `전투 끝 — ${fallen.length ? fallen.map(c => c.name + (c.dead ? ' 사망' : ' 탈락')).join(' · ') : '탈락 없음'} (전투 기록 탭)`
    });
    for (const row of battleTallyRows()) await noteCycle(row);
    await A().set(['battle', 'sg', 'btally'], null);
  }
  /* 12-15 망령 「이미지도 좀 넣고 아이콘도 넣고 … 닌자 테마로」: 전투 기록 카드 — 전장 그림 띠 · 닌자 얼굴 카드(생명력 점 · 탈락 · 사망 낙관) */
  function hallNinjaHtml(n) {
    const off = n.dead || n.out;
    return `<span class="sgb-hallnin ${off ? 'off' : ''} ${n.npc ? 'npc' : ''}">${sgFace(n, 'sm')}<span><b>${esc(n.name)}</b>${n.npc ? '<small>NPC</small>' : ''}${sgStateHtml(n)}</span></span>`;
  }
  function hallCardHtml(h, index) {
    const when = new Date(h.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const memo = isGm()
      ? `<textarea rows="2" data-hmemo="${index}" placeholder="메모 — 승패 · 무엇을 걸고 싸웠는지">${esc(h.memo || '')}</textarea>`
      : h.memo
        ? `<div class="small pre sgb-hallmemo">${esc(h.memo)}</div>`
        : '';
    const del = isGm() ? `<button type="button" class="btn xs ghost danger" data-hdelrow="${index}" aria-label="이 기록 지우기">×</button>` : '';
    const fx = FIELD_FX[h.field] || {};
    const art = fx.bg ? ` style="--cycbg:url('${cssu(fx.bg)}')"` : '';
    const field = `<span class="sgb-cyckind">${sgIcon('pin')}${esc(h.field)}</span>`;
    const head = `<div class="sgb-cycbanner ${fx.bg ? 'art' : ''}"${art}><span class="sgb-ava gm">${sgIcon('swords')}</span><div class="sgb-cyctitle"><b>사이클 ${h.cycle} · ${h.round}라운드</b><span class="row">${field}<span class="sgb-cyckind">${esc(when)}</span></span></div>${del}</div>`;
    return `<div class="sgb-hallcard">${head}<div class="sgb-hallnins">${(h.ninjas || []).map(hallNinjaHtml).join('')}</div>${memo}</div>`;
  }
  function setHallMemo(index, memo) {
    return A().set(
      ['battle', 'sg', 'hall'],
      (meta().hall || []).map((h, i) => (i === index ? Object.assign({}, h, { memo }) : h))
    );
  }
  function renderHall(el) {
    /* 메모를 적는 동안에는 다시 그리지 않는다(다른 사람의 신호로 적던 글이 사라지지 않게) */
    const typing = document.activeElement;
    if (typing && typing.dataset && typing.dataset.hmemo != null && el.contains(typing)) return;
    const L = meta().hall || [];
    const body = L.length
      ? L.map((h, i) => [h, i])
          .reverse()
          .map(([h, i]) => hallCardHtml(h, i))
          .join('')
      : `<div class="sgb-cycempty big">${sgIcon('swords')}아직 남은 전투가 없어요 — 플롯 화면에서 「전투 끝」을 누르면 여기에 남아요.</div>`;
    const head = sgTabHeadHtml('swords', '전투 기록', `「전투 끝」마다 한 장 — 남은 생명력 · 탈락 · 사망 (최근 ${HALL_MAX}번까지)`);
    el.innerHTML = `<div class="sgb-tab sgb-scroll">${head}${body}</div>`;
    el.onclick = e => {
      const b = e.target.closest('[data-hdelrow]');
      if (!b) return;
      A()
        .askOk('이 전투 기록을 지울까요?', '지우기', '그만')
        .then(
          yes =>
            yes &&
            A().set(
              ['battle', 'sg', 'hall'],
              (meta().hall || []).filter((_, i) => i !== +b.dataset.hdelrow)
            )
        );
    };
    el.onchange = e => {
      const t = e.target;
      if (t.dataset.hmemo != null) setHallMemo(+t.dataset.hmemo, t.value);
    };
  }
