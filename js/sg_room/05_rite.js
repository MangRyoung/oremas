  /* ── 조각 05_rite.js — 의식 인법 ── */
  /* 12-14 망령 「이것들 다 해」(전체 검토 — 의식 인법): 세션 노트 닌자 시트의 의식 인법 줄(rite: 이름 · 운도 · 염도 · 의식 줄 · 효과)이 웹툴에는 아예 안 나왔다.
     인법 탭 아래에 의식 카드를 띄우고, 의식 줄(「《특기》 연출」 — 시트에서 앞에 ✓ 를 붙였으면 끝난 줄)마다 그 특기로 판정한다.
     성공한 줄은 방의 닌자 칸 rite = {의식 이름: {줄 번호: true}} 에 적어 ✓ 로 보인다(시트는 안 고친다) */
  const RITE_STEP = /^\s*(✓)?\s*《([^》]+)》\s*(.*)$/;
  function riteSteps(rite) {
    return String(rite.steps || '')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => {
        const m = line.match(RITE_STEP);
        return m ? { done: !!m[1], skill: m[2], text: m[3] } : { done: false, skill: '', text: line };
      });
  }
  function riteStepHtml(c, rite, index, step, k) {
    const ok = step.done || ((c.rite || {})[rite.n] || {})[k];
    const skill = step.skill ? `《${esc(step.skill)}》` : '';
    const roll =
      step.skill && !ok && canEdit(c.id)
        ? `<button type="button" class="btn xs" data-ritestep="${index}|${k}">${skill} 판정</button>`
        : `<span class="sgb-meta">${skill}</span>`;
    return `<li class="${ok ? 'done' : ''}"><span>${ok ? '✓ ' : ''}${esc(step.text || '의식')}</span>${roll}</li>`;
  }
  function riteCardHtml(c, rite, index) {
    const steps = riteSteps(rite)
      .map((step, k) => riteStepHtml(c, rite, index, step, k))
      .join('');
    return `<div class="sgb-nin rite"><div class="sgb-ninhead"><b>${esc(rite.n || '이름 없는 의식')}</b><span class="sgb-tag">의식</span><span class="sgb-meta">운도 ${esc(rite.undo || '—')}</span><span class="sgb-meta">염도 ${esc(rite.yeom || 0)}</span></div>${steps ? `<ol class="sgb-ritesteps">${steps}</ol>` : ''}${rite.fx ? `<div class="sgb-ninfx">${esc(rite.fx)}</div>` : ''}</div>`;
  }
  const ritesHtml = (c, sheet) => (sheet.rite || []).map((rite, index) => riteCardHtml(c, rite, index)).join('');
  async function riteStep(id, value) {
    const [index, k] = value.split('|').map(Number);
    const rite = ((sheetOf(id) || {}).rite || [])[index];
    const step = riteSteps(rite)[k];
    await judge(id, step.skill, {
      kind: 'etc',
      calm: phase() !== 'open',
      label: `의식 「${rite.n}」`,
      then: r => r.ok && A().set(path(id, 'rite', rite.n, String(k)), true)
    });
  }
