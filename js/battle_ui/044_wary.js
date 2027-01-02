  /* ── 조각 044_wary.js — 야생의 기본 기술 『경계』 (사전 공개 · 그 턴 행동 없음 · 턴 종료 때 경계도) ── */
  /* 01-03 망령 「야생 포켓몬은 기본 기술 중에 '경계'를 추가. 사전으로 공개해서 그 턴 행동을 스킵하고, 턴 종료 시에 본인이 살아있다면 경계도 +5~15」:
    지시 창의 기술 칸 맨 뒤에 야생에게만 뜬다. 누르면 그 자리에서 공개되고 m.wary = 그 턴 번호 — 행동 불능(misagA1)과 같은 길로 차례를 건너뛴다.
    기술 목록(MVS)에는 넣지 않는다 — 공격 창 · 모의전이 공격할 기술로 집지 않게. 오르는 폭은 던전의 경계도 규칙(dg_alrule.js) */
  const isWary = (b, m) => !!(m && m.wary) && +m.wary === (+(b || {}).turn || 0);
  function isWildMon(b, m) {
    const t = ((b || {}).trainers || {})[m.tid] || {};
    return !!(t.wild || (((A().ST.state.roster || {}).trainers || {})[m.tid] || {}).wild);
  }
  const waryWhy = (b, m) => (isWary(b, m) ? '『경계』로 주위를 살핀다' : '');
  /* 지금 던전에서 오르는 폭 「+5~15」. 던전 밖이거나 경계도를 끈 던전이면 '' */
  function waryGain() {
    const dg = A().ST.state.dg || {};
    const at = dg.field || {};
    const d = at.mode === 'dungeon' && (dg.list || {})[at.did];
    const R = window.OM_ALRULE;
    return d && !d.noal && R ? R.whenText(R.of(dg.alr, d.alr), 'wary') : '';
  }
  const waryRule = () => `턴 종료 때 살아 있으면 ${waryGain() ? `던전 경계도 ${waryGain()}` : '경계도가 오른다 (지금은 던전 밖이라 그대로)'}`;
  function waryCard(b, m) {
    if (!isWildMon(b, m) || +b.phase || !(+b.turn > 0)) return '';
    const tip = tipAt('경계', '【사전】 야생 기본 기술', `누르면 바로 모두에게 공개된다\n이번 턴은 행동하지 않는다\n${waryRule()}`);
    return `<div class="mv virt wary" role="button" tabindex="0" data-wary="${m.id}"${tip}><div class="mn">경계</div><div class="mm">【사전】 변화 · 자신</div><div class="mr">행동을 쉬고 경계도 ${waryGain() || '올림'}</div></div>`;
  }
  /* 지시 창: 행동 불능인 포켓몬의 사정 한 줄. 『경계』는 턴을 열기 전이면 거둘 수 있다 */
  function noActHTML(b, m) {
    const why = misagA1(b, m);
    if (!why) return '';
    if (!isWary(b, m))
      return `<div class="small" style="color:var(--yel2);margin:2px 0 4px">⚠ ${esc(why)} — 이번 턴은 기술 · 포텐셜을 쓸 수 없다 (행동 순서에서 저절로 건너뛴다 · 교대는 된다)</div>`;
    const undo = +b.phase ? '' : ` <button type="button" class="btn xs" data-wary="${m.id}">거두기</button>`;
    return `<div class="small warynote">『경계』 공개함 — 이번 턴은 행동하지 않는다. ${esc(waryRule())}.${undo}</div>`;
  }
  const waryChip = m => (isWary(ctx().b, m) ? `<span class="stc wary"${tipAt('경계', '【사전】 야생 기본 기술', waryRule())}>『경계』</span>` : '');
  async function toggleWary(mid) {
    const b = ctx().b;
    const m = (b.mons || {})[mid];
    if (!m || +b.phase) return;
    const on = !isWary(b, m);
    if (on && !(await askYes(`${m.name} — 『경계』를 쓸까?\n모두에게 바로 공개되고, 이번 턴은 행동하지 않는다.`, '쓴다', '그만둔다'))) return;
    const cmd = ((CMD[m.tid] || {}).mons || {})[mid];
    if (on && cmd) Object.assign(cmd, { move: '', targets: [] });
    await A().set(['battle', 'mons', mid, 'wary'], on ? +b.turn : null);
    const text = on ? `【사전】 ${m.name} 『경계』 — 이번 턴은 행동하지 않는다. ${waryRule()}` : `${m.name} — 『경계』를 거뒀다`;
    A().sysLog(text, 'battle', { mid, img: m.image || '' });
  }
  function bindWary(box) {
    box.querySelectorAll('[data-wary]').forEach(el => (el.onclick = () => toggleWary(el.dataset.wary)));
  }
  /* 턴 종료: 살아서 필드에 남은 마리의 이름을 b.waryUp 에 적어 두고 표시를 지운다. 경계도는 GM 창 하나가 올린다(waryWatch — 던전은 GM 만 바꿀 수 있다) */
  function waryEnd(b, lines) {
    const who = Object.values(b.mons || {}).filter(m => isWary(b, m) && m.entry && +(m.hp || {}).cur > 0);
    for (const m of Object.values(b.mons || {})) delete m.wary;
    if (!who.length) return;
    who.forEach(m => lines.push(`${m.name} 『경계』 — 끝까지 버텼다`));
    b.waryUp = who.map(m => m.name);
  }
  let WARY_BUSY = false;
  async function waryWatch(b) {
    const who = b.waryUp;
    const c = ctx();
    if (!who || WARY_BUSY || !c.gm || A().isTwin() || firstWin(gmWins(c)) !== myPid()) return;
    WARY_BUSY = true;
    try {
      await A().set(['battle', 'waryUp'], null);
      await (await A().ensure('dungeon')).waryUp(who);
    } finally {
      WARY_BUSY = false;
    }
  }
