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
  /* 펌블 표(규칙 4.03.02): 전투의 공격 처리 ~ 라운드 종료 밖에서 펌블이 나면 1D6. 글은 한 줄 요약이고, auto 가 있는 줄만 바로 처리한다(hencho = 상태이상 표를 굴려 건다) —
     나머지는 채팅에 띄워 사람이 처리한다 */
  const FUMBLE_TABLE = [
    { text: '그 사이클 동안 모든 행동 판정에 −1' },
    { text: '닌자도구 하나를 잃어요' },
    { text: '다른 캐릭터들이 이 닌자가 가진 【비밀】이나 【거처】 가운데 원하는 것을 하나씩 알아내요' },
    { text: '【생명력】을 아무거나 1점 잃어요' },
    { text: '무작위 상태이상 하나에 걸려요', auto: 'hencho' },
    { text: '아무 일도 일어나지 않아요' }
  ];
  async function rollFumbleTable(id) {
    const roll = d6();
    const row = FUMBLE_TABLE[roll - 1];
    await A().sysLog(`🎲 펌블 표 1D6 = ${roll} → ${charOf(id).name}: ${row.text}`, 'battle');
    if (row.auto === 'hencho') await rollHencho(id, henTable());
  }
  /* 파랑(규칙 9.08): 플롯이 공개된 전투 중의 펌블은 펌블 표 대신 파랑 — 그 라운드의 남은 행동 판정은 자동으로 실패(달성치 0)하고 새 라운드에 풀린다.
     【완전 성공】이나 「파랑 중에도 쓸 수 있다」는 인법은 파랑보다 먼저라, 칩을 눌러 풀 수 있게 둔다(본인 · GM) */
  const waveRoll = (c, calm) => !calm && phase() === 'open' && c.pos != null;
  const waveHtml = c =>
    c.wave
      ? `<button type="button" class="sgb-tag out" data-waveoff="${esc(c.id)}" title="파랑 — 이 라운드의 남은 행동 판정은 자동 실패. 새 라운드에 풀려요 (눌러서 풀기)">🌊 파랑</button>`
      : '';
  async function afterFumble(id, calm) {
    const c = charOf(id);
    if (!waveRoll(c, calm)) return rollFumbleTable(id);
    await A().set(path(id, 'wave'), true);
    A().sysLog(`🌊 파랑 — ${c.name}: 이 라운드의 남은 행동 판정은 자동으로 실패해요(달성치 0)`, 'battle');
  }
  async function clearWave(id) {
    if (!canEdit(id)) return;
    await A().set(path(id, 'wave'), null);
    A().sysLog(`${charOf(id).name} — 파랑을 풀었어요`, 'battle');
  }
  /* 파랑 중의 판정: 굴리지 않고 실패로 적는다 → 돌려주는 값 (파랑이 아니면 null) */
  function waveFail(c, tag, calm) {
    if (!c.wave || !waveRoll(c, calm)) return null;
    A().sysLog(`【판정】 ${tag} — 🌊 파랑 중: 자동 실패(달성치 0)`, 'battle');
    return { ok: false, fumble: false, special: false };
  }
  /* 회상 장면(규칙 11.03): 클라이맥스에 한 번 — 자기 【비밀】을 공개하고 다음 행동 판정에 +3 (recallMod — 판정 때 얹고 지운다 · recalled 로 한 번만).
     대미지 상승 쪽(접근전 +1)은 자동화하지 않았다 — 「회상 ＋3」 대신 GM 이 대미지를 더한다 */
  const RECALL_MOD = 3;
  async function giveRecall(id) {
    const c = charOf(id);
    if (c.recalled) return A().toast(`${c.name}은(는) 회상 장면을 이미 열었어요`);
    await A().setMany([
      [path(id, 'recallMod'), RECALL_MOD],
      [path(id, 'recalled'), true]
    ]);
    A().sysLog(`【회상 장면】 ${c.name} — 【비밀】을 공개하고 다음 판정에 +${RECALL_MOD}`, 'battle');
  }
