  /* ── 조각 06_turn.js — 턴 진행: 개시 → 행동 → 종료 → 정리 ── */
  const PHASES = [
    ['open', '개시', '개시 타이밍의 탤런트를 쓰는 때예요'],
    ['act', '행동', '행동치가 높은 차례로 준비 1번 · 공격 1번'],
    ['end', '종료', '종료 타이밍의 탤런트를 쓰는 때예요'],
    ['mend', '정리', '맹독 같은 상태를 처리해요. 다음 턴에 영력이 돌아와요']
  ];
  /* 행동치 차례(같으면 PC 먼저). 대기한 사람은 뒤로 */
  const turnOrder = () =>
    chars()
      .filter(standing)
      .sort((a, b) => !!(a.done || {}).wait - !!(b.done || {}).wait || (b.val.행동치 || 0) - (a.val.행동치 || 0) || a.foe - b.foe);
  const waiting = () => turnOrder().filter(c => !(c.done || {}).end);
  function coinHtml(c) {
    const done = c.done || {};
    const face = Object.assign({}, c, { hp: hpOf(c), markMax: 0 });
    return `<button type="button" class="kgr-coin ${c.foe ? 'foe' : ''} ${meta().active === c.id && meta().phase === 'act' ? 'now' : ''} ${done.end ? 'done' : ''}" ${act('pick', c.id)} title="${esc(c.name)}${known(c) ? ` · 행동치 ${c.val.행동치 || 0}` : ''}${done.wait ? ' · 대기' : ''}">${ART().ring(face)}<i>${known(c) ? c.val.행동치 || 0 : '?'}</i></button>`;
  }
  function railHtml() {
    const { turn, phase } = meta();
    const gm = isGm();
    const stuff = [
      button('불러오기', ['load'], 'btn sm ghost'),
      button('전투지대', ['map'], 'btn sm ghost'),
      button('법칙장해', ['law'], 'btn sm ghost'),
      button('정산', ['settle-all'], 'btn sm ghost')
    ];
    const tools = !gm
      ? ''
      : turn
        ? `<details class="kgr-more"><summary class="btn sm ghost">도구</summary><div>${stuff.join('')}${button('전투 끝', ['stop'], 'btn sm')}</div></details>`
        : `<span class="kgr-tools">${stuff.join('')}</span>`;
    if (!turn) {
      const ready = chars().length;
      return `<div class="kgr-rail idle"><strong>${ready ? '전투 준비' : '카미가카리'}</strong><span class="kgr-hint">${ready ? '토큰을 놓고 전투를 시작해요' : '세션 노트에서 캐릭터를 불러오면 시작할 수 있어요'}</span><span class="kgr-sp"></span>${tools}${gm && ready ? button('전투 시작', ['start'], 'btn sm pri') : ''}</div>`;
    }
    const steps = PHASES.map(([key, name, text]) => `<li class="${phase === key ? 'on' : ''}" title="${text}">${name}</li>`).join('');
    const next = gm ? button(nextWord(), ['next'], 'btn sm pri') : '';
    return `<div class="kgr-rail"><div class="kgr-turn"><small>턴</small><b>${turn}</b></div><ol class="kgr-steps">${steps}</ol><div class="kgr-order">${turnOrder().map(coinHtml).join('')}</div><span class="kgr-sp"></span>${tools}${next}</div>`;
  }
  function nextWord() {
    if (meta().phase === 'open') return '행동으로';
    if (meta().phase === 'act') return waiting().length > 1 ? '다음 차례' : '종료로';
    return meta().phase === 'end' ? '정리로' : '다음 턴';
  }

  /* ----- 진행 ----- */
  function startBattle() {
    const spots = [];
    const place = c => {
      if (c.pos) return [];
      const pos = freeSpot(c.foe, spots);
      spots.push(pos);
      return [[path(c.id, 'pos'), pos]];
    };
    const ops = chars()
      .filter(c => !c.down)
      .flatMap(c => [...place(c), [path(c.id, 'done'), null], [path(c.id, 'moved'), null], [path(c.id, 'uses'), dropUses(c, ['턴', '전투'])]]);
    A().setMany([...ops, [at('turn'), 1], [at('phase'), 'open'], [at('active'), null], [at('act'), null]]);
    log('전투 시작 — 1턴 개시');
  }
  /* 쓴 횟수에서 그 단위(턴 · 전투 · 씬)의 것만 지운 나머지 */
  const dropUses = (c, units) => {
    const left = Object.fromEntries(Object.entries(c.uses || {}).filter(([, use]) => use && !units.includes(use.per)));
    return Object.keys(left).length ? left : null;
  };
  /* 쓴 영력은 다시 굴려 돌아오고, 초과영력은 사라진다 */
  const refillOps = c =>
    c.bank
      ? [
          [path(c.id, 'bank'), c.bank.map(one => (one.used ? { v: rollDie(), used: false } : one))],
          [path(c.id, 'extra'), null]
        ]
      : [];
  function endTurnOf(id) {
    const rest = waiting().filter(c => c.id !== id);
    A().setMany([
      [path(id, 'done', 'end'), true],
      ...(rest.length
        ? [[at('active'), rest[0].id]]
        : [
            [at('active'), null],
            [at('phase'), 'end']
          ])
    ]);
    if (!rest.length) log('모두 움직였어요 — 종료 타이밍');
  }
  function waitTurn(id) {
    const rest = waiting().filter(c => c.id !== id);
    if (!rest.length) return A().toast('더 늦게 움직일 사람이 없어요');
    A().setMany([
      [path(id, 'done', 'wait'), true],
      [at('active'), rest[0].id]
    ]);
    log(`${charOf(id).name} — 대기`);
  }
  /* 정리: 맹독은 강도만큼 생명력을 깎는다 */
  function mendOps() {
    return chars()
      .filter(standing)
      .flatMap(c => {
        const poison = (c.cond || []).find(one => one.n === '맹독');
        if (!poison) return [];
        const next = Math.max(0, hpOf(c) - (poison.pow || 1));
        log(`${c.name} — 맹독 ${poison.pow || 1} (생명력 ${hpOf(c)} → ${next})`);
        return hpOps(c, next);
      });
  }
  function nextPhase() {
    const { phase, turn } = meta();
    if (phase === 'open') {
      const [first] = turnOrder();
      return A().setMany([
        [at('phase'), first ? 'act' : 'end'],
        [at('active'), first ? first.id : null]
      ]);
    }
    if (phase === 'act') {
      const now = meta().active || (waiting()[0] || {}).id;
      return now ? endTurnOf(now) : A().set(at('phase'), 'end');
    }
    if (phase === 'end') return A().setMany([[at('phase'), 'mend'], ...mendOps()]);
    const ops = chars().flatMap(c => [
      [path(c.id, 'done'), null],
      [path(c.id, 'moved'), null],
      [path(c.id, 'uses'), dropUses(c, ['턴'])],
      ...refillOps(c)
    ]);
    A().setMany([...ops, [at('turn'), turn + 1], [at('phase'), 'open'], [at('active'), null]]);
    log(`${turn + 1}턴 개시 — 쓴 영력이 돌아왔어요`);
  }
  /* 전투가 끝나면 쓰러뜨린 모노노케의 레벨 ÷ 5(올림)만큼 영문이 돌아오고, 쓰러뜨린 것은 정산 장부(battle.kg.tally)에 적힌다 */
  async function stopBattle() {
    if (!(await A().askOk('전투를 끝낼까요? 차례와 판 위의 자리가 비워져요. 생명력 · 영문은 그대로예요.', '전투 끝', '그만'))) return;
    const beaten = chars().filter(c => c.foe && c.pos && c.down);
    const gain = beaten.reduce((n, c) => n + Math.ceil((+c.lv || 0) / 5), 0);
    const healed = c => (c.foe || !c.pos || !gain ? [] : [[path(c.id, 'mark'), Math.min(c.markMax, markOf(c) + gain)]]);
    const ops = chars().flatMap(c => [
      ...healed(c),
      [path(c.id, 'pos'), null],
      [path(c.id, 'done'), null],
      [path(c.id, 'moved'), null],
      [path(c.id, 'uses'), dropUses(c, ['턴', '전투'])],
      ...refillOps(c)
    ]);
    const spoils = (tally().foes || []).concat(beaten.map(c => ({ n: c.name, lv: +c.lv || 0, loot: c.loot || [] })));
    A().setMany([...ops, [at('turn'), null], [at('phase'), null], [at('active'), null], [at('act'), null], [at('tally', 'foes'), spoils]]);
    log(`전투 끝${gain ? ` — 쓰러뜨린 모노노케만큼 영문 ${gain} 회복` : ''}`);
  }

