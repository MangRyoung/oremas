  /* ── 조각 04_wave.js — 레귤레이션 · 펌블 표 · 파랑 · 회상 장면 ── */
  /* 12-01 20:36 망령 「이것들도 보충 해둬」 — 레귤레이션(battle.sg.reg): 전국편이면 무작위 상태이상을 「전국 상태이상 표」로 굴린다(규칙 자료 H 명세 F3 R2).
     위 띠의 칩을 GM 이 누를 때마다 현대편 → 퇴마편 → 전국편 */
  const REGS = ['현대편', '퇴마편', '전국편'];
  const REG_TABLE = { 전국편: '전국 상태이상 표' };
  const regOf = () => meta().reg || REGS[0];
  const henTable = () => REG_TABLE[regOf()] || '상태이상 표';
  const regChipHtml = () =>
    `<button type="button" class="sgb-chip" data-regpick title="레귤레이션 — 전국편이면 무작위 상태이상을 전국 상태이상 표로 굴려요${isGm() ? ' (누르면 바뀌어요)' : ''}">${esc(regOf())}</button>`;
  async function nextReg() {
    if (!isGm()) return;
    const next = REGS[(REGS.indexOf(regOf()) + 1) % REGS.length];
    await A().set(['battle', 'sg', 'reg'], next);
    A().sysLog(`레귤레이션 — ${next}`, 'battle');
  }
  /* 펌블 표(규칙 4.03.02): 전투의 공격 처리 ~ 라운드 종료 밖에서 펌블이 나면 1D6. 글은 한 줄 요약이고 auto 가 뒤처리를 한다(12-01 21:20 망령 「계속 계속 해」 — 1·2·4 도 자동으로):
     slump = 그 사이클 동안 판정 −1(slump 에 사이클 번호를 적어 둔다) · item = 닌자도구 하나를 잃는다(여럿이면 굴린 쪽이 고른다) · life = 생명력 1점을 본인이 고른다(shot 창) ·
     hencho = 상태이상 표를 굴려 건다. 3(정보가 샘)은 채팅에 띄워 사람이 처리한다 */
  const FUMBLE_TABLE = [
    { text: '그 사이클 동안 모든 행동 판정에 −1', auto: 'slump' },
    { text: '닌자도구 하나를 잃어요', auto: 'item' },
    { text: '다른 캐릭터들이 이 닌자가 가진 【비밀】이나 【거처】 가운데 원하는 것을 하나씩 알아내요' },
    { text: '【생명력】을 아무거나 1점 잃어요 (본인이 분야를 골라요)', auto: 'life' },
    { text: '무작위 상태이상 하나에 걸려요', auto: 'hencho' },
    { text: '아무 일도 일어나지 않아요' }
  ];
  const SLUMP_MOD = -1;
  const slumpMod = c => (c.slump != null && c.slump === cycleNow() ? SLUMP_MOD : 0);
  async function loseItem(id, name) {
    const c = charOf(id);
    const next = withBasics(c.items).map(it => (it.n === name ? Object.assign({}, it, { c: Math.max(0, it.c - 1) }) : it));
    await A().set(path(id, 'items'), next);
    A().sysLog(`${c.name} — 닌자도구 「${name}」 하나를 잃었어요`, 'battle');
  }
  function fumbleLoseItem(id) {
    const c = charOf(id);
    const owned = withBasics(c.items).filter(it => it.c > 0);
    if (!owned.length) return A().sysLog(`${c.name} — 잃을 닌자도구가 없어요`, 'battle');
    if (owned.length === 1) return loseItem(id, owned[0].n);
    const modal = A().openModal(
      `<h3>펌블 표 — 잃을 닌자도구 (${esc(c.name)})</h3><div class="row" style="gap:6px;flex-wrap:wrap">${owned.map(it => `<button type="button" class="btn sm" data-loseitem="${esc(it.n)}">${esc(it.n)} ×${it.c}</button>`).join('')}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-loseitem]');
      if (!b) return;
      A().closeModal();
      loseItem(id, b.dataset.loseitem);
    });
  }
  const FUMBLE_AUTO = {
    slump: id => A().set(path(id, 'slump'), cycleNow()),
    item: id => fumbleLoseItem(id),
    life: id => {
      const c = charOf(id);
      return A().set(path(id, 'shot'), { n: (+(c.shot || {}).n || 0) + 1, by: id, from: c.name, label: '펌블 표' });
    },
    hencho: id => rollHencho(id, henTable())
  };
  async function rollFumbleTable(id) {
    const roll = d6();
    const row = FUMBLE_TABLE[roll - 1];
    await A().sysLog(`🎲 펌블 표 1D6 = ${roll} → ${charOf(id).name}: ${row.text}`, 'battle');
    if (row.auto) await FUMBLE_AUTO[row.auto](id);
  }
  /* 파랑(규칙 9.08): 플롯이 공개된 전투 중의 펌블은 펌블 표 대신 파랑 — 그 라운드의 남은 행동 판정은 자동으로 실패(달성치 0)하고 새 라운드에 풀린다.
     【완전 성공】이나 「파랑 중에도 쓸 수 있다」는 인법은 파랑보다 먼저라, 칩을 눌러 풀 수 있게 둔다(본인 · GM) */
  const waveRoll = (c, calm) => !calm && phase() === 'open' && c.pos != null;
  /* 12-19 시노비 피드백 「파랑(역지)로 셀프 추락 할 수 있게」: 파랑 칩 옆에 「스스로 탈락」 — 그 닌자를 다루는 사람(본인 · GM)만, 묻고 나서 전투에서 뺀다 */
  const waveHtml = c =>
    c.wave
      ? `<button type="button" class="sgb-tag out" data-waveoff="${esc(c.id)}" title="파랑 — 이 라운드의 남은 행동 판정은 자동 실패. 새 라운드에 풀려요 (눌러서 풀기)">🌊 파랑</button>` +
        (canEdit(c.id) && !c.out
          ? `<button type="button" class="sgb-tag ${c.waveSkip ? 'ok' : ''}" data-waveskip="${esc(c.id)}" title="파랑 영향 무시 — 다음 판정 한 번은 파랑 없이 굴려요(「파랑 중에도 판정할 수 있다」 효과). 다시 누르면 거둬요">${c.waveSkip ? '파랑 무시 ✓' : '파랑 무시'}</button>` +
            `<button type="button" class="sgb-tag out" data-waveout="${esc(c.id)}" title="파랑 상태에서 스스로 전투에서 탈락해요">스스로 탈락</button>`
          : '')
      : '';
  /* 12-19 시노비 피드백 「파랑일 때 파랑 영향 없이 판정 가능하게 … 파랑 영향 무시~ 란 특수룰은 좀 자주 나오는 편」: 파랑은 그대로 두고 다음 판정 한 번만 넘긴다(waveSkip — 판정 때 지운다) */
  async function toggleWaveSkip(id) {
    const c = charOf(id);
    if (!canEdit(id) || !c.wave) return;
    await A().set(path(id, 'waveSkip'), c.waveSkip ? null : true);
    A().sysLog(`🌊 ${c.name} — ${c.waveSkip ? '파랑 무시를 거뒀어요' : '다음 판정 한 번은 파랑 영향 없이 굴려요'}`, 'battle');
  }
  async function waveDropOut(id) {
    const c = charOf(id);
    if (!canEdit(id) || c.out) return;
    if (!(await A().askOk(`${c.name} — 파랑 상태에서 스스로 전투에서 탈락할까요?`, '탈락', '그만'))) return;
    await A().setMany([[path(id, 'out'), true], [path(id, 'wave'), null], ...followerOutOps(id)]);
    A().sysLog(`🌊 ${c.name} — 파랑 상태에서 스스로 전투에서 탈락했어요`, 'battle');
  }
  async function afterFumble(id, calm) {
    const c = charOf(id);
    if (!waveRoll(c, calm)) return rollFumbleTable(id);
    await A().set(path(id, 'wave'), true);
    A().sysLog(`🌊 파랑 — ${c.name}: 이 라운드의 남은 행동 판정은 자동으로 실패해요(달성치 0)`, 'battle');
  }
  async function clearWave(id) {
    if (!canEdit(id)) return;
    await A().setMany([
      [path(id, 'wave'), null],
      [path(id, 'waveSkip'), null]
    ]);
    A().sysLog(`${charOf(id).name} — 파랑을 풀었어요`, 'battle');
  }
  /* 파랑 중의 판정: 굴리지 않고 실패로 적는다 → 돌려주는 값 (파랑이 아니면 null) */
  function waveFail(c, tag, calm) {
    if (!c.wave || !waveRoll(c, calm)) return null;
    if (c.waveSkip) {
      A().set(path(c.id, 'waveSkip'), null);
      A().sysLog(`${tag} — 🌊 파랑 무시: 이번 판정은 파랑 없이 굴려요`, 'battle');
      return null;
    }
    A().sysLog(`【판정】 ${tag} — 🌊 파랑 중: 자동 실패(달성치 0)`, 'battle');
    return { ok: false, fumble: false, special: false };
  }
  /* 회상 장면(규칙 11.03): 클라이맥스에 한 번(recalled) — 자기 【비밀】을 공개하고 둘 가운데 하나: 다음 행동 판정에 +3(recallMod — 판정 때 얹고 지운다),
     또는 자기 공격이 맞고 상대가 회피에 실패했을 때 접근전 대미지 1점 더(고른 상대에게 바로 건다) */
  const RECALL_MOD = 3;
  /* 12-01 21:40 머리 줄이 길어져 이름이 밀리던 것: 회상 단추와 꼬리표(파랑 · 종자 · 예측 · 요마화)는 패널의 상태이상 줄에 둔다 */
  const recallHtml = c =>
    canEdit(c.id) && !c.recalled
      ? `<button type="button" class="sgb-tag" data-recall="${esc(c.id)}" title="회상 장면 — 클라이맥스에 한 번, 【비밀】을 공개하고 다음 판정 +3 또는 대미지 +1">회상</button>`
      : '';
  function openRecall(id) {
    const c = charOf(id);
    if (c.recalled) return A().toast(`${c.name}은(는) 회상 장면을 이미 열었어요`);
    const foes = chars().filter(t => t.id !== id && !t.out);
    const modal = A().openModal(
      `<h3>회상 장면 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">클라이맥스에 한 번, 자기 【비밀】을 공개하고 하나를 골라요.</div><div class="row" style="gap:6px;flex-wrap:wrap"><button type="button" class="btn sm pri" data-recallmod>다음 판정 +${RECALL_MOD}</button>${foes.map(t => `<button type="button" class="btn sm" data-recallhit="${esc(t.id)}">대미지 +1 → ${esc(t.name)}</button>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn" data-x>닫기</button></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-recallmod], [data-recallhit]');
      if (!b) return;
      A().closeModal();
      giveRecall(id, b.dataset.recallhit || '');
    });
  }
  async function giveRecall(id, targetId) {
    const c = charOf(id);
    const ops = [[path(id, 'recalled'), true]];
    if (!targetId) ops.push([path(id, 'recallMod'), RECALL_MOD]);
    await A().setMany(ops);
    A().sysLog(
      `【회상 장면】 ${c.name} — 【비밀】을 공개하고 ${targetId ? `${charOf(targetId).name}에게 접근전 대미지 +1` : `다음 판정에 +${RECALL_MOD}`}`,
      'battle'
    );
    /* 12-14 전체 검토: 「비밀을 공개하고」라고만 적고 비밀 글은 안 나갔다 — 시트를 읽을 수 있는 화면(본인 · GM)이면 비밀 글도 함께 공개한다 */
    const secret = secretOf(sheetOf(id));
    if (secret) A().sysLog(`【${c.name}의 비밀】\n${secret}`, 'battle');
    if (targetId) await meleeDamage(targetId, 1);
  }
