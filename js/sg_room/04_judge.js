  /* ── 조각 04_judge.js — 시트 읽기 · 목표값 · 2D6 판정 · 효과음 ── */
  /* ----- 판정 · 인법 · 오의 · 상태이상 자동화 (12-01 망령 「다음 작업 계속」) -----
     목표값 계산은 세션 노트의 js/sg_db.js(NT_SG_DB)를 그대로 불러 쓴다 (OM_LAZY.sgdb — 특기표 · 거리 계산을 두 벌 두지 않는다).
     시트(특기 · 인법 · 오의)는 방 상태에 넣지 않고 이어 둔 노트에서 읽어 이 브라우저에만 둔다: GM 은 온 시트, PL 은 공개 쪽 + 자기 것 */
  const X = () => window.NT_SG_DB;
  const SHEETS = { key: '', map: {} };
  /* 12-19 시노비 피드백 「세션노트에서 감정 추가해도 웹툴의 감정/배경 항목에서 확인되지 않는」: fresh = 같은 방 · 같은 닌자여도 다시 읽는다(한 장 요약을 열 때).
     읽은 뒤 시트 인물란의 감정을 방의 맺은 감정에 맞춘다(syncFeels) */
  async function loadSheets(fresh) {
    const key =
      A().ST.room +
      '|' +
      chars()
        .map(c => c.id)
        .join(',');
    if ((SHEETS.key === key && !fresh) || !chars().length) return;
    SHEETS.key = key;
    try {
      const camp = await window.OM_NOTES.linked();
      const docs = await S().ntDocs(camp.id, noteSecret(camp.id), ['pc', 'pcp', 'sgn', 'sgnp']);
      const pick = (kind, id) => (docs.find(d => d.kind === kind && d.id === id) || {}).data || null;
      for (const c of chars()) {
        SHEETS.map[c.id] = (pick('pcp', c.id) || {}).sg || pick('sgn', c.id) || (pick('pc', c.id) || {}).sg || pick('sgnp', c.id) || null;
      }
      await syncFeels();
    } catch (e) {}
    draw();
  }
  const sheetOf = id => SHEETS.map[id] || null;
  /* 12-13 「비밀 → 추가 비밀 같은 게 있는 경우도」: 비밀을 넘길 때 세션 노트 시트의 추가 비밀(secretsX)도 함께 — 넘기는 글은 이 함수 하나로 */
  const secretOf = sheet =>
    [(sheet || {}).secret, ...((sheet || {}).secretsX || []).filter(x => x && x.t).map(x => `【${x.n || '추가 비밀'}】\n${x.t}`)]
      .filter(Boolean)
      .join('\n\n');
  const charOf = id => chars().find(c => c.id === id);
  const henCount = (c, auto) => (c.hencho || []).filter(h => henOf(h).auto === auto).length;
  const lockedOf = (c, auto) => (c.locks || []).filter(l => henOf(l.h).auto === auto).map(l => l.what);
  /* 펌블치: 기본 2, 플롯이 공개된 전투 중에는 자기 속도, 불덩어리마다 +1, 손으로 고친 만큼(fumbleMod — 행동 칸 머리에서) */
  /* 규칙 4.03.02 「펌블치는 12 이상이 되지 않는다」 → 11 에서 멈춘다 */
  const FUMBLE_MAX = 11;
  const fumbleOf = (c, calm) =>
    Math.min(
      FUMBLE_MAX,
      (!calm && phase() === 'open' && c.pos != null ? Math.max(2, c.pos) : 2) +
        henCount(c, 'fumble_up') +
        (calm ? 0 : +fieldFx().fumble || 0) +
        (+c.fumbleMod || 0)
    );
  /* 12-01 17:08 망령 「부위 소실에 의한 판정치 변경 안되고 있는거 아님?」: 생명력을 잃은 분야의 특기는 가진 것으로 치지 않는다 —
     목표값은 남은 분야의 특기에서만 센다(마비로 막힌 특기도 뺀다) */
  /* 12-01 18:59 망령 「특기가 하나도 없으면 난이도 12라고 쳐둬」: 쓸 수 있는 특기가 하나도 없으면(안 가졌거나, 잃은 분야 · 봉인으로 다 막혔거나) 목표값 12 —
     전에는 목표값을 못 구해 손으로 묻는 창이 떴다(시트를 못 읽은 것처럼 보였음) */
  const NO_SKILL_GOAL = { value: 12, by: '', d: 0, none: true };
  function targetOf(id, skill) {
    const sheet = sheetOf(id);
    if (!sheet || !X()) return null;
    const gaps = skillGaps(sheet);
    const c = charOf(id) || {};
    const locked = lockedOf(c, 'skill_lock');
    /* 에너미로 만든 시트(flat)의 생명력은 분야에 매이지 않는다(규칙 25.01) — 분야를 잃어도 특기는 그대로 쓴다 */
    const fieldLost = k => !sheet.flat && !c.yoma && X().POS[k] && (c.life || {})[FIELDS[X().POS[k][1]]] === false;
    const usable = (sheet.skills || []).filter(k => !locked.includes(k) && !fieldLost(k));
    return usable.length ? X().target(skill, usable, gaps, sheet.wrap) : NO_SKILL_GOAL;
  }
  /* 12-01 망령 「스페셜치도 좀 정할 수 있음 좋겠네 그거 건드리는 인법이 의외로 많기도 하고」: 닌자마다 스페셜치(special · 기본 12)를 행동 창에서 정하고,
     인법을 쓸 때는 그 값에 자동화 구문(스페셜11 · 스페셜-1)을 얹은 값을 칸에서 다시 고칠 수 있다 */
  const specialOf = c => +c.special || 12;
  const ninpoSpecial = (c, auto) => (auto.special != null ? Math.min(auto.special, specialOf(c)) : specialOf(c)) + (+auto.specialMod || 0);
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  /* 12-01 망령 「여전히 효과음 너무큰데? 특히 날카로운 그거」: 소리는 작게, 날카로운 합성 타격음은 쓰지 않는다.
     12-01 망령 「다이스 굴릴 때 다이스 효과음」「효과음이 두번씩 나오고 있는 것 같고」「공격과 타격 좀 더 괜찮은 효과음」: 합성음 대신 저장소의 효과음 파일 —
     굴린 사람 화면에서 따로 울리지 않고, 모두의 화면이 상태(battle.sg.fx · 생명력 · 플롯 공개)를 보고 한 번씩만 울린다(10_fx). 같은 소리는 0.3초 안에 다시 안 울린다.
     SOUNDS = 이름: [파일, 크기 배율] — 소리를 바꾸려면 이 표만 */
  const SOUNDS = {
    dice: ['sfx/ba/SE_Dice_01.mp3', 0.55],
    fumble: ['sfx/ba/SE_RetroMiss_01.mp3', 0.35],
    swing: ['sfx/ba/SE_BatSwing_02.mp3', 0.5],
    support: ['sfx/ba/SE_Magic_01.mp3', 0.35],
    hit: ['sfx/ba/SE_Hit_07.mp3', 0.45],
    ougi: ['sfx/ba/SE_Henshin_03.mp3', 0.45],
    reveal: ['sfx/ba/SE_CardDraw_01.mp3', 0.5]
  };
  /* 12-01 15:47 망령 「효과음이 좀 겹쳐 들리는 문제」: 소리를 한 번에 하나씩 — 앞 소리가 시작한 지 0.45초가 안 됐으면 그 뒤로 미뤄 차례대로 울린다.
     0.9초 넘게 밀린 소리는 버린다(공격 한 번에 주사위 · 휘두름 · 주사위 · 타격이 몰릴 때) */
  const lastSound = {};
  const SOUND_GAP = 450;
  let soundFreeAt = 0;
  function playSound(name, file) {
    try {
      if (window.OM_PREFS && window.OM_PREFS.get().seMute) return;
      const audio = new Audio(file || SOUNDS[name][0]);
      audio.volume = Math.min(1, Math.max(0, +(localStorage.getItem('om_vol_se') ?? 0.7) * SOUNDS[name][1]));
      audio.play().catch(() => {});
    } catch (e) {}
  }
  /* 12-01 16:56 망령 「오의 효과음 뭔가 이거저거 겹치는거 같은데?」: 오의는 컷인 소리 하나만 — 그 뒤 2.5초는 다른 소리를 내지 않고,
     타격 소리는 대미지가 여러 점이어도 1.5초에 한 번만(SOUND_REST) */
  const SOUND_REST = { hit: 1500 };
  const OUGI_QUIET = 2500;
  let quietUntil = 0;
  const sound = (name, file) => {
    const now = Date.now();
    if (!SOUNDS[name] || now - (lastSound[name] || 0) < (SOUND_REST[name] || 300)) return;
    if (name !== 'ougi' && now < quietUntil) return;
    if (name === 'ougi') quietUntil = now + OUGI_QUIET;
    lastSound[name] = now;
    const wait = Math.max(0, soundFreeAt - now);
    if (wait > SOUND_GAP * 2) return;
    soundFreeAt = now + wait + SOUND_GAP;
    setTimeout(() => playSound(name, file), wait);
  };
  /* 12-01 망령 「판정 결과의 먹 튀김 · 다 해보자」 → 「응 시노비 전용 모양 가자」: 판정 결과는 포켓몬 쪽 페이즈 띠가 아니라
     시노비 전용 띠(10_fx.js judgeBand — 먹 붓 자국 · 주사위 눈 · 달성치/목표)로 방의 모두에게 띄운다 (battle.sg.fx kind 'judge'). */
  /* 2D6 판정 한 번 — kind: 'hit' 명중 · 'info' 정보 · 'emo' 감정 · 'etc'. calm = 전투 밖 판정(펌블치에 속도를 안 쓴다). 결과를 채팅에 적고 {ok, fumble, special} 을 돌려준다.
     결과에 따라 이어지는 처리는 opt.then(결과) 으로 넘긴다 — 다시 굴릴 때 그 처리까지 다시 하게 */
  /* 시트의 특기를 못 읽을 때(지정특기가 비어 있거나 특기표에 없는 이름) 목표값을 웹툴 창으로 묻는다 — 닫으면 판정을 그만둔다.
     12-14 전체 검토: 브라우저 입력 창(prompt)이라 자동 진행 · 휴대폰에서 멈췄다(12-01 「브라우저 입력 창은 싫어함」) */
  function askGoal(skill) {
    return new Promise(resolve => {
      const modal = A().openModal(
        `<div class="mhead"><h2>판정 목표값</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">${skill ? `《${esc(skill)}》은(는) 특기표에 없어요.` : '지정특기가 비어 있어요 — 세션 노트 닌자 시트에서 지정특기를 고르면 저절로 셈해요.'} 이번 판정의 목표값을 적어 주세요.</div><div class="sgb-actline"><label class="sgb-mod">목표값 <input type="number" data-goal value="7" min="2" max="20"></label><span class="sgb-sp"></span><button type="button" class="btn pri" data-goalok>이 값으로 굴리기</button></div>`
      );
      let done = false;
      const finish = value => {
        if (done) return;
        done = true;
        resolve(value);
      };
      modal.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.x != null) return finish(null);
        if (b.dataset.goalok == null) return;
        const typed = +modal.querySelector('[data-goal]').value;
        A().closeModal();
        finish(typed > 0 ? typed : null);
      });
    });
  }
  /* 12-01 망령 「소지품 세개는 자동화도 해두고」 · 18:28 「판정직후 사용 누르면 기존 판정 결과를 되돌리고 리롤 시키게 해」: 방에서 가장 최근에 굴린 판정 하나를 적어 두고(04_reroll noteJudge),
     신통환 · 둔갑부를 누르면 그 판정이 낸 결과를 되돌린 뒤 같은 조건으로 다시 굴려 뒤따르는 처리(opt.then)까지 다시 한다 */
  const REROLL_MARK = /(?: · )?(?:다시 굴림|주사위 바꿈).*$/;
  const rerollLabel = (base, why, dice) => [base, `${dice ? '주사위 바꿈' : '다시 굴림'}(${why})`].filter(Boolean).join(' · ');
  /* 판정 주사위를 한 번 굴려 카드와 띠를 띄운다 — ctx 는 judge 가 한 번 정한 조건(목표 · 수정 · 펌블치 · 스페셜치). 다시 굴릴 수 있는 판정(asking 이고 실패)은 결과로 생기는 줄(대미지)을 카드에 안 적고 roll.open 으로 알린다 */
  /* 12-01 19:34 망령 「얘넨 자동화 되지 않나?」: 판정 때 접근전 1(중상류 dmg_on_judge — 명중 · 정보 · 감정 판정) · 펌블 때 접근전 1(불덩어리류 fumble_up)도
     전장 펌블 대미지와 함께 실제로 건다(roll.wound · roll.fire — 걸린 상태이상 수만큼, judge 가 meleeDamage 로) */
  function judgeOutcome(ctx, roll) {
    const c = ctx.c;
    const lines = [];
    if (roll.wound) lines.push(`🩸 중상 — ${c.name} 접근전 대미지 ${roll.wound}`);
    if (roll.fire) lines.push(`🔥 불덩어리 — ${c.name} 접근전 대미지 ${roll.fire}`);
    if (roll.fallDmg) lines.push(`전장 ${meta().field} — 펌블: ${c.name} 접근전 대미지 ${roll.fallDmg}`);
    if (roll.special) lines.push('스페셜 — 생명력 1점 또는 상태이상 하나 회복');
    return lines;
  }
  async function rollJudge(ctx, label, asking, dice) {
    const c = ctx.c;
    const [a, b] = dice || [d6(), d6()];
    const fumble = a + b <= ctx.fumbleAt;
    const special = !fumble && a + b >= ctx.specialAt;
    const ok = !fumble && (special || a + b + ctx.mod >= ctx.goal);
    const verdict = fumble ? '펌블' : special ? '스페셜' : ok ? '성공' : '실패';
    const roll = {
      ok,
      fumble,
      special,
      verdict,
      open: asking && !ok,
      fallDmg: fumble && !ctx.calm ? +fieldFx().fumbleDmg || 0 : 0,
      wound: ['hit', 'info', 'emo'].includes(ctx.kind) ? henCount(c, 'dmg_on_judge') : 0,
      fire: fumble ? henCount(c, 'fumble_up') : 0
    };
    const total = a + b + ctx.mod;
    const modText = ctx.mod ? (ctx.mod > 0 ? '+' : '') + ctx.mod : '';
    const tag = `${c.name} 《${ctx.skill}》${label ? ' ' + label : ''}`;
    roll.line = `2D6(${a}+${b})${modText} = ${total} / 목표 ${ctx.goal} → ${verdict}`;
    const head = `【판정】 ${tag}${ctx.via} — 2D6(${a}+${b})${modText} = ${total} / 목표 ${ctx.goal} · 펌블치 ${ctx.fumbleAt}${ctx.specialAt !== 12 ? ` · 스페셜치 ${ctx.specialAt}` : ''} → ${verdict}`;
    const notes = ctx.notes.concat(roll.open ? [] : judgeOutcome(ctx, roll));
    const card = {
      t: ctx.t,
      id: c.id,
      name: c.name,
      img: c.image || '',
      skill: ctx.skill,
      label,
      via: ctx.via,
      dice: [a, b],
      mod: ctx.mod,
      goal: ctx.goal,
      fumbleAt: ctx.fumbleAt,
      specialAt: ctx.specialAt,
      verdict,
      notes
    };
    A().sysLog([head].concat(notes).join('\n'), 'battle', { sgj: card });
    await A().set(['battle', 'sg', 'fx'], {
      t: Date.now(),
      kind: 'judge',
      id: c.id,
      n: verdict,
      tag,
      dice: [a, b],
      line: `${total} / 목표 ${ctx.goal}`
    });
    return roll;
  }
  /* 12-01 망령 「응」(다시 굴림 묻기): 판정이 실패했고 본인에게 신통환이 있으면 쓸지 묻고(04_reroll askReroll), 답할 때까지 결과(펌블 대미지 · 돌려주는 값)를 미룬다.
     그 밖에는 예전처럼 카드 한 장에 결과 줄까지 적는다 */
  /* 완전성공(오의)을 써 둔 닌자의 판정: 굴리지 않고 성공으로 적는다(스페셜 · 펌블 아님) */
  async function sureWin(id, tag) {
    await A().set(path(id, 'sure'), null);
    A().sysLog(`【판정】 ${tag} — 완전성공: 굴리지 않고 성공(달성치 10)`, 'battle');
    return { ok: true, fumble: false, special: false };
  }
  async function judge(id, skill, opt) {
    const c = charOf(id);
    const auto = targetOf(id, skill);
    let goal = opt.goal != null ? opt.goal : auto ? auto.value : null;
    if (goal == null) {
      goal = await askGoal(skill);
      if (goal == null) return null;
    }
    const ambition = henCount(c, 'hit_up') ? (opt.kind === 'hit' ? 1 : -1) : 0;
    const emoMod = +c.emoMod || 0;
    const stageMod = +c.stageMod || 0;
    const recallMod = +c.recallMod || 0;
    const notes = [];
    if (emoMod) notes.push(`감정 수정 ${emoMod > 0 ? '+' : ''}${emoMod} 이 들어갔어요`);
    if (stageMod) notes.push(`연출 수정 ${stageMod > 0 ? '+' : ''}${stageMod} 이 들어갔어요`);
    if (recallMod) notes.push(`회상 장면 +${recallMod} 이 들어갔어요`);
    if (slumpMod(c)) notes.push(`펌블 표 — 이 사이클 판정 ${slumpMod(c)}`);
    const label = opt.label || '';
    const tag = `${c.name} 《${skill}》${label ? ' ' + label : ''}`;
    const waved = waveFail(c, tag, opt.calm);
    if (waved) {
      if (opt.then) await opt.then(waved);
      return waved;
    }
    if (c.sure) {
      const won = await sureWin(id, tag);
      if (opt.then) await opt.then(won);
      return won;
    }
    const base = label.replace(REROLL_MARK, '');
    const judgeId = await noteJudge(id, tag, (why, dice) =>
      judge(id, skill, Object.assign({}, opt, { goal, dice: dice || null, label: rerollLabel(base, why, dice) }))
    );
    if (emoMod) await A().set(path(id, 'emoMod'), null);
    if (stageMod) await A().set(path(id, 'stageMod'), null);
    if (recallMod) await A().set(path(id, 'recallMod'), null);
    const ctx = {
      t: judgeId,
      c,
      skill,
      goal,
      kind: opt.kind || '',
      calm: !!opt.calm,
      mod: (+opt.mod || 0) + ambition + emoMod + stageMod + recallMod + slumpMod(c),
      fumbleAt: fumbleOf(c, opt.calm),
      specialAt: opt.special != null ? opt.special : specialOf(c),
      via: auto && auto.none ? ' (쓸 수 있는 특기 없음)' : auto && auto.d ? ` (《${auto.by}》에서 ${auto.d}칸)` : '',
      notes
    };
    let roll = await rollJudge(ctx, label, canReroll(id), opt.dice);
    while (roll.open && (await askReroll(id, tag, roll.line))) {
      roll = await rollJudge(ctx, rerollLabel(base, '신통환'), canReroll(id));
    }
    const after = roll.open ? judgeOutcome(ctx, roll) : [];
    if (after.length) A().sysLog(after.join('\n'), 'battle');
    const selfDamage = roll.wound + roll.fire + roll.fallDmg;
    if (selfDamage) await meleeDamage(id, selfDamage);
    if (roll.fumble) await afterFumble(id, opt.calm);
    /* 12-14 전체 검토: 스페셜의 「생명력 1점 또는 상태이상 하나 회복」도 글만 떴다 — 되돌릴 것이 있으면 바로(둘 이상이면 고르는 창) */
    if (roll.special && canHeal(charOf(id))) await openHealMany(id, '스페셜', 1);
    await noteJudgeRow(c, skill, label, roll, opt);
    const result = { ok: roll.ok, fumble: roll.fumble, special: roll.special };
    if (opt.then) await opt.then(result);
    return result;
  }
  /* 12-01 망령 「이건 알아먹기 어려운데 시노비 답게 좀 꾸며주시고」: 채팅의 판정 줄을 한 줄 글 대신 카드로(app.js battleCard 가 data.sgj 를 보고 부른다) —
     누구의 《특기》 무슨 판정 / 주사위 두 눈 · 셈 = 달성치 · 목표 / 결과 낙관(성공 먹빛 · 스페셜 금빛 · 실패 흐린 먹 · 펌블 주홍) / 펌블치 · 스페셜치 · 덧붙는 줄 */
  const JUDGE_SEAL = { 성공: 'ok', 스페셜: 'special', 실패: 'fail', 펌블: 'fumble' };
  const JUDGE_DICE = '⚀⚁⚂⚃⚄⚅';
  /* 12-01 19:05 망령 「주사위를 조작할 수 있는 인법도 은근 있으니까 (판정 방해도) — 주사위 클릭하면 변경할 수 있게」: 카드의 주사위 눈은 단추 —
     누르면 눈을 고르는 창(04_reroll openDie). 판정 번호(t)가 없는 옛 카드는 글자 그대로 */
  const dieHtml = (j, i) =>
    j.t
      ? `<button type="button" class="sgj-die" data-sgdie="${esc(j.t)}|${i}|${j.dice.join('|')}" title="눌러서 눈을 바꿔요">${JUDGE_DICE[j.dice[i] - 1]}</button>`
      : JUDGE_DICE[j.dice[i] - 1];
  /* 12-20 망령 「자신 캐릭터가 아니라도 판정 취소 버튼이 보이네요」: 「↩ 취소」는 GM 과 그 닌자를 다루는 사람에게만(옛 카드는 GM 만) */
  const canUndo = j => !!j.t && (isGm() || (!!j.id && mine(j.id)));
  function logCard(data) {
    const j = data.sgj;
    const [a, b] = j.dice;
    const modText = j.mod ? ` <small>${j.mod > 0 ? '+' : '−'}${Math.abs(j.mod)}</small>` : '';
    const foot = [`펌블치 ${j.fumbleAt}`, j.specialAt !== 12 ? `스페셜치 ${j.specialAt}` : '', (j.via || '').replace(/^ \(|\)$/g, '')]
      .filter(Boolean)
      .join(' · ');
    const face = j.img ? `<span class="sgb-face" style="background-image:url('${cssu(j.img)}')"></span>` : '';
    const notes = (j.notes || []).map(line => `<div class="sgj-note">${esc(line)}</div>`).join('');
    return `<div class="sgj ${JUDGE_SEAL[j.verdict] || 'ok'}"><div class="sgj-head">${face}<b>${esc(j.name)}</b><span class="sgj-skill">《${esc(j.skill)}》</span>${j.label ? `<span class="sgj-label">${esc(j.label)}</span>` : ''}</div><div class="sgj-body"><span class="sgj-dice">${dieHtml(j, 0)}${dieHtml(j, 1)}</span><span class="sgj-sum">${a} + ${b}${modText} = <b>${a + b + j.mod}</b></span><span class="sgj-goal">목표 ${esc(j.goal)}</span><span class="sgj-seal">${esc(j.verdict)}</span></div><div class="sgj-foot">${esc(foot)}${canUndo(j) ? `<button type="button" class="sgj-undo" data-sgundo="${esc(j.t)}" title="방금 굴린 판정을 없던 일로 — 가장 최근 판정 · 3분 안">↩ 취소</button>` : ''}</div>${notes}</div>`;
  }
