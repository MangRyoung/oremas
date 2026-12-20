  /* ── 조각 06_ougi.js — 오의: 깨기 · 간파 · 개조 · 효과 ── */
  /* 오의 파훼: 지금 쓰인 오의(battle.sg.ougiNow)가 이미 본 것이면 다른 닌자 패널에 단추가 뜬다 */
  async function breakOugi(id) {
    const now = meta().ougiNow;
    await judge(id, now.skill, {
      kind: 'etc',
      mod: now.breakMod,
      label: `오의 파훼 (${now.from} 『${now.n}』)`,
      then: r => (r.ok ? brokeOugi(id, now) : breakFailed(id, now))
    });
  }
  /* 12-14 전체 검토: 파훼를 기다리는 오의(ougiNow)가 있을 때 다른 오의를 쓰면 앞의 것이 덮여 효과가 사라졌다(되받는 절대방어 등) —
     뒤에 쓴 것은 ougiWait 줄에 세우고, 앞의 것이 끝나면(효과 적용 · 파훼) 차례로 ougiNow 가 된다 */
  function ougiNextOps() {
    const wait = meta().ougiWait || [];
    return [
      [['battle', 'sg', 'ougiNow'], wait[0] || null],
      [['battle', 'sg', 'ougiWait'], wait.slice(1)]
    ];
  }
  /* 12-14 전체 검토: 오의 파훼는 오의 하나에 닌자마다 한 번 — 실패한 닌자는 ougiNow.tried 에 적어 단추를 거둔다(같은 오의가 아직 기다리는 중일 때만) */
  function breakFailed(id, now) {
    const still = meta().ougiNow;
    return still && still.id === now.id && still.n === now.n ? A().set(['battle', 'sg', 'ougiNow', 'tried', id], true) : null;
  }
  /* 12-19 「파훼 판정 기다리기로 막힌 상태」: GM 이 효과 없이 파훼 대기만 지운다(뒤에 줄 선 오의가 있으면 그것이 차례) */
  async function dropOugiWait() {
    const now = meta().ougiNow;
    if (!isGm() || !now) return;
    if (!(await A().askOk(`${now.from} 『${now.n || '오의'}』 — 효과 없이 파훼 대기를 지울까요?`, '지우기', '그만'))) return;
    await A().setMany(ougiNextOps());
    A().sysLog(`↩ ${now.from} 『${now.n || '오의'}』 — 파훼 대기를 지웠어요(효과 없음)`, 'battle');
  }
  async function setOugiUses(key, value) {
    const [id, name] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)];
    if (!canEdit(id)) return;
    const uses = Math.max(0, Math.min(20, Math.round(+value || 0)));
    await A().set(['battle', 'sg', 'used', key], uses || null);
    A().sysLog(`${charOf(id).name} 『${name}』 — 쓴 횟수를 ${uses}번으로 고쳤어요`, 'battle');
  }
  async function brokeOugi(id, now) {
    A().sysLog(`【오의 파훼】 ${charOf(id).name} — 『${now.n}』 무효`, 'battle');
    await A().setMany(ougiNextOps());
  }
  /* 12-01 망령 「오의에 간파 판정 필요한 케이스도 있으니 체크 나름으론 본다고 바로 습득할 순 없게」
     오의 정보는 닌자마다 따로 가진다: battle.sg.know[닌자|오의][아는 닌자] = true. 오의 파훼 단추는 아는 닌자에게만 뜬다.
     12-01 15:15 망령 「공용 설정으로 할게 아니라, 오의마다 간파 판정을 요구하게 하는 것을 개별로 설정」: 시트의 오의 줄에 「간파 판정이 필요해요」(insight)를 켠 오의만 —
     보는 것만으로는 못 얻고, 쓰인 오의(battle.sg.peek)에 간파 판정(지정특기)을 성공해야 얻는다. 방 전체 스위치(battle.sg.insight)는 없앴다 */
  const knows = (key, id) => !!((meta().know || {})[key] || {})[id];
  const knowers = key => chars().filter(t => knows(key, t.id));
  async function insight(id) {
    const peek = meta().peek;
    await judge(id, peek.skill, { kind: 'etc', label: `간파 (${peek.from} 『${peek.n}』)`, then: r => insighted(id, peek, r) });
  }
  async function insighted(id, peek, r) {
    const ops = [[['battle', 'sg', 'peek', 'tried', id], true]];
    if (r.ok) ops.push([['battle', 'sg', 'know', peek.key, id], true]);
    await A().setMany(ops);
    if (r.ok) A().sysLog(`${charOf(id).name} — 『${peek.n}』의 오의 정보를 얻었어요`, 'battle');
  }
  /* 12-01 망령 「오의 숫자는 맞긴 한데. 우리 개조룰 있잖아. 개조 적용도 되게 해줘 자동화면 더 좋지」
     오의 효과 기본값(OUGI_FX)에 시트의 강점 · 결점(개조)을 얹는다. 자동으로 처리하는 개조는 MOD_AUTO 표에 —
       breakMod 오의 파훼 보정 · add 대미지 더하기 · less 대미지 줄이기 · hencho 무작위 상태이상 · maxUse 쓸 수 있는 횟수 · lifeMax 남은 생명력이 이 이하일 때만
       only 이 분류만 대상 · range 사거리(속도 차) 더하기/빼기 · maxTargets 고를 수 있는 상대 수 · healFrom 불사신 회복을 「이 값 − 쓴 횟수」로 · healLess 회복 줄이기 · guard 절대방어 경감 더하기/빼기 · payLife 쓴 횟수만큼 생명력 소비
     표에 없는 개조는 DB 의 효과 글을 채팅에 그대로 띄워 사람이 처리한다 */
  const OUGI_FX = {
    크리티컬히트: { target: true, range: 1, dmg: { kind: '접근전', n: 4 } },
    범위공격: { target: true, many: true, range: 3, dmg: { kind: '사격전', n: 2 } },
    불사신: { heal: true },
    절대방어: { guard: 4 },
    완전성공: { sure: true, note: '완전성공 — 이 닌자의 다음 판정은 굴리지 않고 성공(달성치 10)이에요' },
    판정방해: { note: '판정방해 — 상대가 굴린 주사위 하나를 1로 바꿔요 (방금 굴린 판정 카드의 주사위를 눌러 1 을 골라요)' },
    추가인법: { note: '추가인법 — 정해 둔 인법을 써요' }
  };
  /* 12-01 20:40 망령 「새 시트로 통째로 교체」: 개조 이름을 개정판 번역(시노비 DB 의 오의 개조 목록)대로 — 운명 → 고정하기, 사거리저하 → 사정거리 저하, 나머지는 띄어쓰기 */
  const MOD_AUTO = {
    감추기: { breakMod: -2 },
    자르기: { add: 1 },
    쏘기: { add: 1 },
    '위력 저하': { less: 1 },
    흩트리기: { hencho: true },
    '횟수 제한': { maxUse: 2 },
    '발동 조건': { lifeMax: 3 },
    '요마 한정': { only: '요마' },
    늘이기: { range: 1 },
    '사정거리 저하': { range: -1 },
    '인원 한정': { maxTargets: 2 },
    고정하기: { healFrom: 5 },
    '회복 저하': { healLess: 2 },
    펼치기: { guard: 1 },
    '방어 저하': { guard: -1 },
    '생명 소비': { payLife: true }
  };
  const MODS = { rows: null };
  async function loadMods() {
    if (MODS.rows) return;
    MODS.rows = [];
    try {
      MODS.rows = (await S().makerDocs('sgdb')).filter(d => d.id.startsWith('mod_')).flatMap(d => (d.data && d.data.rows) || []);
    } catch (e) {}
  }
  const modsOf = o =>
    [o.str, o.weak]
      .join(',')
      .split(/[,·/]+/)
      .map(x => x.trim())
      .filter(Boolean);
  const modSum = (o, key) => modsOf(o).reduce((sum, m) => sum + (+(MOD_AUTO[m] || {})[key] || 0), 0);
  const modHas = (o, key) => modsOf(o).find(m => (MOD_AUTO[m] || {})[key] != null);
  const usesOf = key => +(meta().used || {})[key] || 0;
  /* 이 오의를 지금 쓸 수 없는 까닭 (없으면 '') */
  function ougiBlock(c, o, key) {
    const cap = modHas(o, 'maxUse');
    if (cap && usesOf(key) >= MOD_AUTO[cap].maxUse) return `【${cap}】 — 이번 세션에 이미 ${usesOf(key)}번 썼어요`;
    const need = modHas(o, 'lifeMax');
    if (need && lifeLeft(c) > MOD_AUTO[need].lifeMax)
      return `【${need}】 — 남은 생명력이 ${MOD_AUTO[need].lifeMax}점 이하일 때만 써요 (지금 ${lifeLeft(c)})`;
    return '';
  }
  /* 오의로 고를 수 있는 상대: 사거리(기본 + 늘이기 − 사거리저하) 안 · 요마한정이면 요마만. 속도를 모르면(플롯 전) 거르지 않는다 */
  /* 12-01 17:20 망령 「세션노트 / 웹툴 둘 다 오의는 좀 꾸미기 가능하게」 → 17:26 「둘 다」: 시트 오의 줄의 꾸밈(tint 빛깔 · mark 문양 · sub 부제 · cut 컷인 그림)을
     카드와 컷인이 같이 읽는다. 컷인에는 연출 줄(battle.sg.fx.deco)로 실어 보내 시트를 못 읽는 사람 화면에도 같은 모습으로 뜬다 */
  /* 12-01 18:40 망령 「8 해야할 일 다 하렴」(오의마다 효과음 · 빛깔 직접 고르기): 빛깔은 sg_db ougiTint(직접 적은 색이 먼저), 효과음은 sg_db OUGI_SOUNDS 의 이름 → 파일(없으면 기본 컷인 소리) */
  const ougiDeco = o => ({
    tint: (X() && X().ougiTint(o)) || '',
    mark: o.mark || '',
    sub: o.sub || '',
    cut: o.cut || '',
    se: (X() && X().OUGI_SOUNDS[o.se]) || ''
  });
  const decoStyle = deco => (deco.tint ? `style="--oc:${esc(deco.tint)}"` : '');
  const decoLeadHtml = deco => (deco.mark ? `<i class="sgb-omark">${esc(deco.mark)}</i>` : '');
  const decoSubHtml = deco => (deco.sub ? `<small class="sgb-osub">${esc(deco.sub)}</small>` : '');
  const ougiRange = o => ((OUGI_FX[o.fx] || {}).range || 0) + modSum(o, 'range');
  function ougiFoes(c, o, others) {
    const range = ougiRange(o);
    const only = modHas(o, 'only');
    return others.filter(t => (!only || t.kind === MOD_AUTO[only].only) && (c.pos == null || t.pos == null || canReach(c, t, range)));
  }
  /* 쓰는 순간의 효과를 한 번에 셈해 둔다 (굴림 포함) — 깨기를 기다렸다가 적용해도 같은 값 */
  function ougiPlan(o, uses) {
    const base = OUGI_FX[o.fx] || {};
    const plan = { dmg: [], lines: [], breakMod: modSum(o, 'breakMod'), hencho: !!modHas(o, 'hencho') };
    if (base.dmg) plan.dmg = [{ kind: base.dmg.kind, n: Math.max(0, base.dmg.n + modSum(o, 'add') - modSum(o, 'less')) }];
    if (base.heal) {
      const fixed = modHas(o, 'healFrom');
      const roll = d6();
      const amount = Math.max(0, (fixed ? MOD_AUTO[fixed].healFrom : roll) - uses - modSum(o, 'healLess'));
      plan.lines.push(
        `불사신 — ${fixed ? `【${fixed}】 ${MOD_AUTO[fixed].healFrom}` : `1D6(${roll})`} − 쓴 횟수 ${uses}${modSum(o, 'healLess') ? ` − ${modSum(o, 'healLess')}` : ''} = 생명력 ${amount}점 회복`
      );
      plan.heal = amount;
      plan.healDie = fixed ? null : { roll, minus: uses + modSum(o, 'healLess') };
      plan.healLabel = `불사신 『${o.n || '이름 없는 오의'}』`;
    }
    if (base.guard) {
      plan.guard = base.guard + modSum(o, 'guard');
      plan.lines.push(`절대방어 — 생명력 감소를 ${plan.guard}점까지 줄여요`);
    }
    if (base.note) plan.lines.push(base.note);
    if (base.sure) plan.sure = true;
    if (modHas(o, 'payLife')) plan.lines.push(`【생명소비】 — 생명력 ${uses}점을 내야 해요 (칸을 눌러 주세요)`);
    for (const m of modsOf(o)) {
      if (MOD_AUTO[m]) continue;
      const row = (MODS.rows || []).find(x => x.n === m);
      plan.lines.push(`【${m}】 ${row ? row.fx : '(개조 DB 에 없는 이름 — 직접 처리해 주세요)'}`);
    }
    return plan;
  }
  /* 오의 효과를 실제로 적용 — 처음 보는 오의는 바로, 이미 본 오의는 깨기 판정을 기다렸다가 쓴 쪽이 「오의 효과 적용」을 누른다 */
  /* 12-14 전체 검토: 절대방어는 글만 띄우고 사람이 칸을 되돌려야 했다 — 그 닌자에게 걸려 있는 대미지(동시 행동으로 미뤄 둔 것 held · 굴리기 전 접근전 hurt · 고르기 전 사격전 shot)를
     경감 점수만큼 먼저 깎는다. 걸린 것이 없으면(이미 칸을 잃은 뒤) 예전처럼 칸을 눌러 되돌리라고 알린다. 상태이상(집단전)은 생명력 감소가 아니라 안 깎는다 */
  async function applyGuard(id, amount) {
    const c = charOf(id);
    let left = amount;
    const take = points => {
      const cut = Math.min(left, Math.max(0, +points || 0));
      left -= cut;
      return (+points || 0) - cut;
    };
    const ops = [];
    const held = (meta().held || []).map(h =>
      h.id !== id
        ? h
        : Object.assign({}, h, { list: h.list.map(d => (d.kind === '집단전' ? d : Object.assign({}, d, { n: take(d.n) }))).filter(d => d.n > 0) })
    );
    if (left < amount) ops.push([['battle', 'sg', 'held'], held.filter(h => h.list.length)]);
    const before = left;
    const hurt = take(c.hurt);
    if (left < before) ops.push([path(id, 'hurt'), hurt || null]);
    const beforeShot = left;
    const shot = c.shot ? take(c.shot.n) : 0;
    if (left < beforeShot) ops.push([path(id, 'shot'), shot ? Object.assign({}, c.shot, { n: shot }) : null]);
    if (ops.length) await A().setMany(ops);
    const blocked = amount - left;
    A().sysLog(
      blocked
        ? `절대방어 — ${c.name}에게 걸려 있던 대미지 ${blocked}점을 막았어요${left ? ` (남은 경감 ${left}점 — 이미 잃은 칸이 있으면 눌러 되돌려 주세요)` : ''}`
        : `절대방어 — ${c.name}에게 걸려 있는 대미지가 없어요. 이미 잃은 칸을 ${amount}점까지 눌러 되돌려 주세요`,
      'battle'
    );
  }
  async function ougiEffect(now) {
    if ((now.lines || []).length) await A().sysLog(now.lines.join('\n'), 'battle');
    if (now.guard) await applyGuard(now.id, now.guard);
    if (now.heal != null) await openHealMany(now.id, now.healLabel, now.heal, true, now.healDie);
    /* 12-14 전체 검토: 완전성공도 글만 떴다 — 쓴 닌자에 sure 를 적어 두면 그 닌자의 다음 판정(judge)이 굴리지 않고 성공한다 */
    if (now.sure) await A().set(path(now.id, 'sure'), true);
    for (const target of (now.targets || []).filter(charOf)) await ougiHit(now, target);
  }
  async function ougiHit(now, target) {
    /* 18:11 (514 개선점 5): 오의에 딸린 상태이상(상태이상 표 굴림 = 집단전 1점과 같은 처리)도 대미지와 함께 넘겨 동시 행동이면 같이 미뤄지게 */
    const list = (now.dmg || []).concat(now.hencho ? [{ kind: '집단전', n: 1 }] : []);
    if (!list.length) return;
    await A().sysLog(`『${now.n}』 → ${charOf(target).name}`, 'battle');
    await applyDamage(target, list, now.id);
  }
  async function useOugi(id, index, targets) {
    const c = charOf(id);
    const o = (sheetOf(id).ougi || [])[index];
    const key = id + '|' + o.n;
    const stop = ougiBlock(c, o, key);
    if (stop) return A().toast(stop);
    await loadMods();
    const others = chars().filter(t => t.id !== id && fighting(t));
    const known = others.some(t => knows(key, t.id));
    const uses = usesOf(key) + 1;
    const plan = ougiPlan(o, uses);
    plan.breakMod += formSum(c, 'evade');
    const now = Object.assign({ id, from: c.name, n: o.n, skill: o.skill, targets: targets || [] }, plan);
    const canBreak = known && X() && X().POS[o.skill];
    const waiting = meta().ougiNow;
    const byRoll = !!o.insight;
    const mods = modsOf(o);
    A().closeModal();
    await A().sysLog(
      `【오의】 ${c.name}${now.targets.length ? ' → ' + now.targets.map(t => charOf(t).name).join(' · ') : ''} 『${o.n || '이름 없는 오의'}』 — ${o.fx || ''} · 지정특기 《${o.skill || ''}》${mods.length ? ' · 개조 ' + mods.join(' · ') : ''} · ${uses}번째${o.desc ? '\n「' + o.desc + '」' : ''}${canBreak ? `\n이미 본 오의 — 정보를 가진 사람은 《${o.skill}》 판정으로 오의 파훼${plan.breakMod ? ` (보정 ${plan.breakMod})` : ''}. 아무도 안 깨면 쓴 쪽이 「오의 효과 적용」` : ''}${byRoll ? `\n오의 정보는 간파 판정 《${o.skill || ''}》에 성공해야 얻어요` : '\n지켜본 사람은 이 오의의 정보를 얻어요'}`,
      'battle'
    );
    await A().setMany([
      ...(byRoll
        ? [[['battle', 'sg', 'peek'], { key, id, from: c.name, n: o.n, skill: o.skill }]]
        : others.map(t => [['battle', 'sg', 'know', key, t.id], true])),
      [['battle', 'sg', 'used', key], uses],
      [['battle', 'sg', 'fx'], { t: Date.now(), kind: 'ougi', id, to: now.targets, n: o.n, tag: o.fx || '', line: o.desc || '', deco: ougiDeco(o) }],
      ...(canBreak ? [waiting ? [['battle', 'sg', 'ougiWait'], (meta().ougiWait || []).concat(now)] : [['battle', 'sg', 'ougiNow'], now]] : [])
    ]);
    if (canBreak && waiting)
      A().sysLog(`『${o.n || '이름 없는 오의'}』 — 앞의 오의 『${waiting.n || '이름 없는 오의'}』 처리가 끝나면 차례가 와요`, 'battle');
    if (!canBreak) await ougiEffect(now);
    if (now.targets.length) await setActed(id, true);
  }
