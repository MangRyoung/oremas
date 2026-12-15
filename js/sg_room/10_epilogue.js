  /* ── 조각 10_epilogue.js — 에필로그 · 세션 결산 ── */
  /* 12-15 망령 「해봐 룰북 올린거 참고해」(세션 끝 정리가 「에필로그」 이름뿐이던 것): GM 이 클라이맥스 뒤에 여는 결산 창.
     PC 닌자마다 사명 · 남은 상태이상 · 요마화(제어 판정 단추)를 보고, 공적점 항목에 체크해 합을 닌자 시트 「획득 공적점」(meritGain)에 더한다.
     공적점 항목과 점수는 방에 둔다(battle.sg.meritRules = [{n, pt}]) — 룰북 자료를 이 작업에서 읽지 못해 점수를 미리 넣지 않았다(GM 이 한 번 적어 두면 다음 세션도 그대로).
     더한 것은 battle.sg.meritAdded[id] = {pt, t} 에 남겨 두 번 더하지 않는다 */
  const meritRules = () => (meta().meritRules || []).filter(r => r && r.n);
  const meritAdded = () => meta().meritAdded || {};
  const pcNinjas = () => chars().filter(c => c.side !== 'right');
  /* 창 안에서만 쓰는 체크 상태 — {닌자 id: {항목 번호: true, extra: n}} */
  const EPI = { picks: {} };
  function epiPick(id) {
    return EPI.picks[id] || (EPI.picks[id] = {});
  }
  function epiSum(id) {
    const pick = epiPick(id);
    const fromRules = meritRules().reduce((sum, rule, i) => sum + (pick[i] ? +rule.pt || 0 : 0), 0);
    return fromRules + (+pick.extra || 0);
  }
  function epiRulesHtml() {
    const rows = meritRules()
      .map(
        (rule, i) =>
          `<div class="sgb-epirule"><input type="text" data-epirn="${i}" value="${esc(rule.n)}" placeholder="항목 (예: 사명 달성)"><input type="number" data-epirp="${i}" value="${+rule.pt || 0}" aria-label="점수"><button type="button" class="btn xs ghost danger" data-epirdel="${i}" aria-label="이 항목 지우기">×</button></div>`
      )
      .join('');
    const open = meritRules().length ? '' : 'open';
    return `<details class="sgb-epirules" ${open}><summary>공적점 항목 ${meritRules().length}개 <small class="muted">— 팀 룰북 기준으로 적어 두면 이 방에 남아요</small></summary>${rows || '<div class="small muted">아직 항목이 없어요. 「＋ 항목」으로 룰북의 공적점 항목과 점수를 적어 주세요.</div>'}<button type="button" class="btn xs" data-epiradd>＋ 항목</button></details>`;
  }
  function epiStateHtml(c) {
    const sheet = sheetOf(c.id) || {};
    const mission = sheet.mission ? `<div class="sgb-epimission">${sgIcon('scroll')}<b>사명</b><span>${esc(sheet.mission)}</span></div>` : '';
    const hens = (c.hencho || []).length
      ? `<div class="sgb-epiline">${sgIcon('flame')}<b class="small">남은 상태이상</b>${(c.hencho || []).map(henChipHtml).join('')}</div>`
      : '';
    const forms = (c.forms || []).length;
    const yoma =
      c.yoma || forms
        ? `<div class="sgb-epiline">${sgIcon('mask')}<b class="small">요마화</b><span class="small">이형 ${forms}개</span><button type="button" class="btn xs" data-control="${esc(c.id)}">제어 판정</button></div>`
        : '';
    const state = sgStateHtml({ dead: c.dead, out: c.out, left: lifeLeft(c) });
    return { mission, hens, yoma, state };
  }
  function epiNinjaHtml(c) {
    const pick = epiPick(c.id);
    const added = meritAdded()[c.id];
    const { mission, hens, yoma, state } = epiStateHtml(c);
    const checks = meritRules()
      .map(
        (rule, i) =>
          `<label class="chk small"><input type="checkbox" data-epick="${esc(c.id)}|${i}" ${pick[i] ? 'checked' : ''} ${added ? 'disabled' : ''}> ${esc(rule.n)} <b>${+rule.pt > 0 ? '+' : ''}${+rule.pt || 0}</b></label>`
      )
      .join('');
    const extra = `<label class="small">더하거나 빼기 <input type="number" data-epextra="${esc(c.id)}" value="${+pick.extra || 0}" ${added ? 'disabled' : ''}></label>`;
    const foot = added
      ? `<span class="small">시트에 더함 · ${added.pt > 0 ? '+' : ''}${added.pt}점</span>`
      : `<b>합 ${epiSum(c.id)}점</b><button type="button" class="btn xs pri" data-epiadd="${esc(c.id)}">시트에 더하기</button>`;
    return `<div class="sgb-epinin ${added ? 'done' : ''}"><div class="row sgb-epiwho">${sgFace(c, 'lg')}<div class="sgb-cyctitle"><b>${esc(c.name)}</b>${state}</div>${added ? `<b class="sgb-cycseal ok">${sgIcon('seal')}결산</b>` : ''}</div>${mission}${hens}${yoma}<div class="sgb-epichecks">${checks}${extra}</div><div class="row sgb-epifoot">${foot}</div></div>`;
  }
  function epiBodyHtml() {
    const ninjas = pcNinjas();
    const list = ninjas.length ? ninjas.map(epiNinjaHtml).join('') : '<div class="small muted">이 방에 PC 닌자가 없어요</div>';
    const phaseBtn = meta().epilogue
      ? '<span class="sgb-meta">에필로그 중</span>'
      : '<button type="button" class="btn xs" data-epiphase>에필로그로 넘어가기</button>';
    return `${epiRulesHtml()}<div class="row sgb-epihead"><span class="small muted">체크한 항목과 「더하거나 빼기」의 합을 그 닌자 시트의 「획득 공적점」에 더해요.</span><span class="sgb-sp"></span>${phaseBtn}</div>${list}`;
  }
  async function addMerit(id) {
    const c = charOf(id);
    const pt = epiSum(id);
    if (!c || meritAdded()[id]) return;
    if (!(await A().askOk(`${c.name}의 시트 「획득 공적점」에 ${pt > 0 ? '+' : ''}${pt}점을 더할까요?`, '더하기', '그만'))) return;
    try {
      const camp = await window.OM_NOTES.linked();
      const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['pcp']);
      const doc = docs.find(d => d.kind === 'pcp' && d.id === id && d.data && d.data.sg);
      if (!doc) return A().toast('이 닌자의 세션 노트 시트를 못 찾았어요');
      const sg = Object.assign({}, doc.data.sg, { meritGain: (+doc.data.sg.meritGain || 0) + pt });
      await S().ntPut(camp.id, noteSecret(camp.id), 'pcp', id, Object.assign({}, doc.data, { sg }), 'pl:' + id);
    } catch (e) {
      return A().toast('시트에 쓰지 못했어요 — ' + e.message);
    }
    const names = meritRules()
      .filter((rule, i) => epiPick(id)[i])
      .map(rule => rule.n);
    const extra = +epiPick(id).extra || 0;
    if (extra) names.push(`더하거나 빼기 ${extra > 0 ? '+' : ''}${extra}`);
    await A().set(['battle', 'sg', 'meritAdded', id], { pt, t: Date.now() });
    A().sysLog(`【공적점】 ${c.name} ${pt > 0 ? '+' : ''}${pt}점${names.length ? ' — ' + names.join(' · ') : ''}`, 'battle');
  }
  function setMeritRule(i, key, value) {
    const list = (meta().meritRules || []).slice();
    list[i] = Object.assign({}, list[i], { [key]: value });
    return A().set(['battle', 'sg', 'meritRules'], list);
  }
  async function startEpilogue() {
    await A().setMany([
      [['battle', 'sg', 'epilogue'], true],
      [['battle', 'sg', 'scene'], null]
    ]);
    A().sysLog('【에필로그】 세션을 마무리해요', 'battle');
  }
  function openEpilogue() {
    if (!isGm()) return;
    loadSheets();
    const modal = A().openModal(
      `<div class="mhead sgb-epimhead"><span class="sgb-tabmark">${sgIcon('sunrise')}</span><h2>에필로그 · 세션 결산</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-epi"></div>`
    );
    const body = modal.querySelector('.sgb-epi');
    const draw = () => {
      if (body.contains(document.activeElement) && document.activeElement.type === 'text') return;
      body.innerHTML = epiBodyHtml();
    };
    draw();
    modal.addEventListener('change', e => {
      const D = e.target.dataset;
      if (D.epick) {
        const [id, i] = D.epick.split('|');
        epiPick(id)[i] = e.target.checked;
      } else if (D.epextra) epiPick(D.epextra).extra = +e.target.value || 0;
      else if (D.epirn != null) return setMeritRule(+D.epirn, 'n', e.target.value.trim()).then(draw);
      else if (D.epirp != null) return setMeritRule(+D.epirp, 'pt', +e.target.value || 0).then(draw);
      else return;
      draw();
    });
    modal.addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      const D = b.dataset;
      if (D.epiradd != null) await A().set(['battle', 'sg', 'meritRules'], (meta().meritRules || []).concat({ n: '새 항목', pt: 1 }));
      else if (D.epirdel != null)
        await A().set(
          ['battle', 'sg', 'meritRules'],
          (meta().meritRules || []).filter((rule, i) => i !== +D.epirdel)
        );
      else if (D.epiadd) await addMerit(D.epiadd);
      else if (D.epiphase != null) await startEpilogue();
      else if (D.control) return openControl(D.control);
      else return;
      if (modal.isConnected) draw();
    });
  }
