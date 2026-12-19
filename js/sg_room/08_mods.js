  /* ── 조각 08_mods.js — 판정 보정 걸기 · 풀기 (펌블 표 · 감정 · 연출 · 회상) ── */
  /* 12-18 망령 「펌블로 얻는 -1 보정이라던가 감정 -1 보정이라던가 이런 건 상태이상/상태변화처럼 따로 걸고 해제할 수도 있게」:
     판정에 얹히는 보정은 이 표 한 벌로 칩을 그리고(× 로 풀기) 「＋ 보정」 창으로 건다. 값 자체는 원래 자리(slump · emoMod · stageMod · recallMod)에 그대로 두어
     판정(judge)이 읽는 법은 바뀌지 않는다. now = 지금 판정에 얹히는 값, text = 칩 글 */
  const JUDGE_MODS = [
    { key: 'slump', name: '펌블 표', now: c => slumpMod(c), text: v => `이 사이클 ${v}` },
    { key: 'emoMod', name: '감정 수정', now: c => +c.emoMod || 0, text: v => `다음 판정 ${signed(v)}` },
    { key: 'stageMod', name: '연출 수정', now: c => +c.stageMod || 0, text: v => `다음 판정 ${signed(v)}` },
    { key: 'recallMod', name: '회상 장면', now: c => +c.recallMod || 0, text: v => `다음 판정 ${signed(v)}` }
  ];
  const signed = v => (v > 0 ? '+' + v : String(v).replace('-', '−'));
  const judgeModOf = key => JUDGE_MODS.find(m => m.key === key);
  /* 걸려 있는 보정 칩 — 고칠 수 있는 사람(본인 · GM)에게는 × (풀기) */
  function modTagsHtml(c) {
    const E = canEdit(c.id);
    return JUDGE_MODS.filter(m => m.now(c))
      .map(
        m =>
          `<span class="sgb-emo" title="${esc(m.name)} — 판정에 얹혀요${E ? ' (× 로 풀기)' : ''}">${esc(m.name)} · ${m.text(m.now(c))}${E ? `<button type="button" data-moddel="${esc(c.id)}|${m.key}" aria-label="${esc(m.name)} 풀기">×</button>` : ''}</span>`
      )
      .join('');
  }
  async function clearJudgeMod(id, key) {
    const c = charOf(id);
    const m = judgeModOf(key);
    if (!canEdit(id) || !m) return;
    await A().set(path(id, key), null);
    A().sysLog(`${c.name} — ${m.name} 보정을 풀었어요`, 'battle');
  }
  /* 12-19 시노비 피드백 「파랑을 임의로 거는 건 어디서」: 「＋ 보정」 창에 파랑(효과로 거는 것 — 새 라운드에 풀린다)도 둔다 */
  /* 「＋ 보정」 창: [값, 글, GM 만] — slump 는 이 사이클 −1 을 건다(이미 걸려 있으면 못 누름), 나머지는 다음 판정에 ±1 을 쌓는다 */
  const MOD_PICKS = [
    ['slump', `펌블 표 — 이 사이클 판정 ${SLUMP_MOD}`, false],
    ['wave', '🌊 파랑 — 이 라운드 남은 행동 판정 자동 실패', false],
    ['emoMod|1', '감정 수정 ＋1', false],
    ['emoMod|-1', '감정 수정 −1', false],
    ['stageMod|1', '연출 수정 ＋1', true],
    ['stageMod|-1', '연출 수정 −1', true]
  ];
  function openModPicker(id) {
    const c = charOf(id);
    const buttons = MOD_PICKS.filter(([, , gmOnly]) => !gmOnly || isGm())
      .map(
        ([value, label]) =>
          `<button type="button" class="btn sm" data-modadd="${value}" ${(value === 'slump' && slumpMod(c)) || (value === 'wave' && c.wave) ? 'disabled' : ''}>${esc(label)}</button>`
      )
      .join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 판정 보정 걸기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">펌블 표는 이 사이클이 끝나면 저절로 풀려요. 감정 · 연출 수정은 다음 판정 한 번에 얹히고 지워져요. 걸린 보정은 패널의 칩 × 로 풀어요.</div><div class="sgb-actline">${buttons}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-modadd]');
      if (!b) return;
      A().closeModal();
      addJudgeMod(id, b.dataset.modadd);
    });
  }
  async function addJudgeMod(id, value) {
    const c = charOf(id);
    const [key, step] = value.split('|');
    if (key === 'wave') {
      await A().set(path(id, 'wave'), true);
      return A().sysLog(`🌊 ${c.name} — 파랑(손으로 걸었어요): 이 라운드의 남은 행동 판정은 자동 실패`, 'battle');
    }
    if (key === 'slump') {
      await A().set(path(id, 'slump'), cycleNow());
      return A().sysLog(`${c.name} — 펌블 표: 이 사이클 동안 모든 행동 판정에 ${SLUMP_MOD} (손으로 걸었어요)`, 'battle');
    }
    const next = (+c[key] || 0) + +step;
    await A().set(path(id, key), next || null);
    A().sysLog(`${c.name} — ${judgeModOf(key).name}: 다음 판정에 ${signed(next)}`, 'battle');
  }
  /* 얻은 정보(거처 · 비밀) 칩의 × — 웹툴 표시를 지우고 이어 둔 세션 노트의 인물 칸 표시도 함께 끈다 */
  async function dropInfo(id, otherId, what) {
    const c = charOf(id);
    const t = charOf(otherId);
    if (!canEdit(id) || !t || !INFO_FIELD[what]) return;
    await A().set(path(id, 'info', otherId, what), null);
    notePerson(id, t.name, { [INFO_FIELD[what]]: false });
    A().sysLog(`${c.name} — ${t.name}의 ${what} 표시를 지웠어요`, 'battle');
  }
