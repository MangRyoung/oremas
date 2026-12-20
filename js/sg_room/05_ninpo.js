  /* ── 조각 05_ninpo.js — 인법 쓰기 · 대미지 · 회피 ── */
  /* 12-01 17:03 망령 「공격 서포트 장비는 좀 각자 다른 색칠 해두면 가시성이」: 인법 카드의 종류 빛깔(css .sgb-nin.attack 주홍 · support 쪽빛 · equip 풀빛) */
  const NINPO_KIND = { 공격: 'attack', 서포트: 'support', 장비: 'equip' };
  /* 12-19 시노비 피드백 「지정특기가 없음(가변)으로 되어있는 공격인법들이 명중 회피 대미지 등등에 보정을 못 넣게 … 서포트인법들은 판정에 추가보정을 못」:
     지정특기가 특기표에 없는 공격 인법과 「가변 · 자유」라고 적힌 서포트 인법은 쓸 때 특기를 고르게 하고(askSkill), 보정 칸도 지정특기가 있는 인법과 같이 보인다 */
  const VARIABLE_SKILL = /가변|자유/;
  const variableSkill = n => !(X() && X().POS[n.skill]) && (n.type === '공격' || VARIABLE_SKILL.test(n.skill || ''));
  const costOf = n => (/^\d+$/.test(String(n.cost)) ? +n.cost : 0);
  /* 간격: 전장 악천후면 공격 인법의 간격이 늘어난다.
     12-19 시노비 피드백 「간격 수정 기능 필요」(비행 우산처럼 공격 인법 간격을 늘리는 서포트 · 장비): 행동 칸 머리의 「간격 +」(rangeUp)를 그 닌자의 공격 인법 간격에 더한다 */
  const rangeOf = (n, c) =>
    /^\d+$/.test(String(n.range)) ? +n.range + (n.type === '공격' ? (+fieldFx().range || 0) + (c ? +c.rangeUp || 0 : 0) : 0) : null;
  /* 12-01 20:36 망령 「이것들도 보충 해둬」 — 규칙 자료 H 명세 「전투 코스트」: 플롯 때는 쓴 코스트 합계가 6 이하, 플롯 공개 뒤에는 플롯 때 쓴 것까지 합쳐 지금 플롯치 이하.
     코스트 없음 · 0 인 인법은 이미 넘었어도 쓸 수 있다. 상한을 올리는 효과는 모두 더한다(costUp — 행동 칸 머리의 「상한 +」에 적는다). 전투 밖(속도가 없음)은 따지지 않는다 */
  const PLOT_COST_MAX = 6;
  function costLimit(c) {
    const base = meta().phase === 'plot' ? PLOT_COST_MAX : c.pos;
    return base == null ? null : base + (+c.costUp || 0) + formSum(c, 'costUp');
  }
  /* H 명세 「같은 이름 인법 제한」: 공격 · 서포트 인법은 라운드마다 한 번. 【연격】처럼 인법 효과로 다시 쓰는 경우가 먼저라, 막지 않고 한 번 알린 뒤 5초 안에 다시 누르면 쓴다 */
  const ONCE_TYPES = ['공격', '서포트'];
  const REUSE_MS = 5000;
  const REUSE = { key: '', at: 0 };
  const usedThisRound = (c, n) => ONCE_TYPES.includes(n.type) && (c.usedNin || []).includes(n.n);
  function reuseAsked(id, n) {
    const key = id + '|' + n.n;
    const again = REUSE.key === key && Date.now() - REUSE.at < REUSE_MS;
    REUSE.key = again ? '' : key;
    REUSE.at = Date.now();
    return again;
  }
  /* 인법 쓰기: 코스트(costLimit) · 같은 이름 제한 · 간격을 보고, 지정특기가 있으면 판정. 공격이 맞으면 상대에게 회피 판정을 넘긴다.
     12-01 망령 「범위계 인법들은 여러 타겟 지정 가능하도록. 명중은 한번만 굴리고, 명중 보정과 회피 보정도 넣을 수 있어야」:
     targetIds 는 여럿일 수 있고 명중은 한 번만 굴린다. 돌려줌 = 실제로 썼는지(코스트가 모자라 못 썼으면 false — 최후의 일격의 사망 처리가 이것을 본다). mods = {hit, evade, special, cost} 는 행동 창에서 적은 보정(처음 값은 자동화 구문이 읽은 것 · cost = 코스트 감소, 16:59) */
  async function useNinpo(id, index, targetIds, mods) {
    const c = charOf(id);
    const n = (sheetOf(id).ninpo || [])[index];
    const targets = (targetIds || []).map(charOf).filter(Boolean);
    const less = Math.min(costOf(n), Math.max(0, +(mods || {}).cost || 0));
    const cost = costOf(n) - less;
    const limit = costLimit(c);
    if (cost && !c.lastStrike && limit != null && (+c.cost || 0) + cost > limit) {
      A().toast(`코스트가 모자라요 — 이번 라운드 ${+c.cost || 0} 썼고 쓸 수 있는 것은 ${limit}까지예요`);
      return false;
    }
    if (!c.lastStrike && usedThisRound(c, n) && !reuseAsked(id, n)) {
      A().toast(`「${n.n}」은 이번 라운드에 이미 썼어요 — 【연격】처럼 효과로 다시 쓰는 것이면 한 번 더 눌러 주세요`);
      return false;
    }
    A().closeModal();
    const ops = [];
    if (cost && !c.lastStrike) ops.push([path(id, 'cost'), (+c.cost || 0) + cost]);
    if (ONCE_TYPES.includes(n.type) && limit != null && !usedThisRound(c, n)) ops.push([path(id, 'usedNin'), (c.usedNin || []).concat(n.n)]);
    if (ops.length) await A().setMany(ops);
    A().sysLog(
      `【인법】 ${c.name}${targets.length ? ' → ' + targets.map(t => t.name).join(' · ') : ''} 「${n.n}」 (${n.type} · 간격 ${n.range || '없음'} · 코스트 ${n.cost || '없음'}${less ? ` − ${less}` : ''}${+mods.dmg ? ` · 대미지 ${mods.dmg > 0 ? '+' : ''}${+mods.dmg}` : ''})\n${n.fx || ''}${n.memo ? '\n「' + n.memo + '」' : ''}`,
      'battle'
    );
    await A().set(['battle', 'sg', 'fx'], {
      t: Date.now(),
      kind: 'ninpo',
      id,
      to: targets.map(t => t.id),
      n: n.n,
      tag: n.type || '',
      line: n.memo || ''
    });
    if (!X()) return true;
    const asks = variableSkill(n) && (n.type !== '공격' || targets.length);
    const skill = X().POS[n.skill] ? n.skill : asks ? await askSkill(id, n.n) : '';
    if (!skill) return true;
    const auto = X().ninpoAuto(n);
    const pend = {
      skill,
      from: c.name,
      by: id,
      n: n.n,
      dmg: plusDamage(yomaDmg(c, n, auto.dmg), +mods.dmg || 0),
      hencho: auto.hencho,
      mod: (+mods.evade || 0) + formSum(c, 'evade')
    };
    const hit = n.type === '공격' && targets.length > 0;
    await judge(id, skill, {
      kind: n.type === '공격' ? 'hit' : 'etc',
      mod: mods.hit,
      special: mods.special,
      label: n.type === '공격' ? '명중' : '',
      then: r => (r.ok && hit ? A().setMany(targets.map(t => [path(t.id, 'pend'), pend])) : null)
    });
    return true;
  }
  /* 12-14 전체 검토: 지정특기가 빈 공격 인법(《자유》인 【접근전 공격】 등을 시트에서 안 고른 것)은 명중 판정 없이 글만 나가고 끝났다 —
     특기표를 띄워 이번에 쓸 특기를 고르게 한다(닫으면 판정 없이 끝). 시트에서 지정특기를 골라 두면 안 묻는다 */
  function askSkill(id, ninpoName) {
    return new Promise(resolve => {
      const modal = A().openModal(
        `<div class="mhead"><h2>「${esc(ninpoName)}」 — 지정특기 고르기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-note">이 인법은 지정특기가 비어 있어요(《자유》). 이번 판정에 쓸 특기를 표에서 눌러 주세요 — 세션 노트 닌자 시트에서 골라 두면 다음부터 안 물어요.</div>${skillTableHtml(id, '')}`
      );
      let done = false;
      const finish = value => {
        if (done) return;
        done = true;
        resolve(value);
      };
      modal.addEventListener('click', e => {
        if (e.target.closest('[data-x]')) return finish('');
        const b = e.target.closest('[data-skill]');
        if (!b) return;
        A().closeModal();
        finish(b.dataset.skill);
      });
    });
  }
  /* 보정의 「대미지 +」: 읽은 대미지의 첫 줄에 더한다(읽은 대미지가 없으면 접근전으로). 0 이하가 되면 그 줄은 뺀다 */
  function plusDamage(list, add) {
    if (!add) return list;
    const base = (list || []).length ? list : [{ kind: '접근전', n: 0 }];
    return base.map((d, i) => (i ? d : Object.assign({}, d, { n: d.n + add }))).filter(d => d.n > 0);
  }
  /* 공격 인법을 실제로 썼으면 그 닌자의 이번 라운드 행동은 끝 */
  async function useNinpoAct(id, index, targetIds, mods) {
    const used = await useNinpo(id, index, targetIds, mods);
    if (used && ((sheetOf(id) || {}).ninpo || [])[index].type === '공격') await setActed(id, true);
    return used;
  }
  /* 12-01 망령 「개선할건 개선 하도록」: 인법 효과 글에서 대미지를 읽어 회피 실패 때 생명력 칸까지 처리한다.
     무엇을 읽을지는 세션 노트 sg_db.js 의 ninpoAuto(자동화 구문 · 없으면 효과 글)가 정한다 — 대미지 · 상태이상 · 회피/명중 보정.
     접근전 = 1D6 으로 분야(이미 잃은 분야면 남은 것 중 무작위 · 없으면 추가 생명력), 집단전 = 상태이상 표 굴림, 사격전 = 공격한 쪽이 고른다(shotDamage) */
  async function rollHencho(id, table) {
    const roll = d6();
    const h = (meta().hen || []).find(x => x.table === table && +x.no === roll);
    await A().sysLog(`🎲 ${table} 1D6 = ${roll}${h ? ` → ${h.icon} ${h.n}` : ''}`, 'battle');
    if (h) addHencho(id, h.n);
  }
  /* 12-01 16:58 망령 「접근전 대미지도 받는 사람이 받게 해둬」: 접근전 대미지는 바로 깎지 않고 맞은 닌자에 점수만 걸어 둔다(sg.hurt) —
     받는 쪽(그 자리의 PL, 자리가 비었으면 GM) 화면에 창이 떠서 직접 1D6 을 굴린다(openHurt → rollMelee) */
  /* 12-19 시노비 피드백 「자체적으로 피해를 받는 기능 … 접근전 사격전 나눠서」: 패널의 「＋ 피해」 — 내 닌자가 스스로(인법 대가 · 효과) 대미지를 받는다.
     접근전은 1D6 창(meleeDamage), 사격전은 본인이 분야를 고른다(shotDamage 의 고르는 사람 = 자기) */
  function openSelfHurt(id) {
    const c = charOf(id);
    const modal = A().openModal(
      `<h3>스스로 대미지 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">인법의 대가 · 효과로 내가 받는 대미지예요. 접근전은 1D6 으로, 사격전은 내가 분야를 골라요.</div><div class="row" style="gap:6px;align-items:center;flex-wrap:wrap"><label class="small">점수 <input type="number" data-selfn min="1" max="12" value="1" style="width:56px"></label><button type="button" class="btn sm pri" data-selfkind="접근전">접근전</button><button type="button" class="btn sm pri" data-selfkind="사격전">사격전</button></div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn ghost" data-x>닫기</button></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-selfkind]');
      if (!b) return;
      const n = Math.max(1, Math.min(12, +modal.querySelector('[data-selfn]').value || 1));
      A().closeModal();
      A().sysLog(`${c.name} — 스스로 ${b.dataset.selfkind} 대미지 ${n}점`, 'battle');
      if (b.dataset.selfkind === '접근전') meleeDamage(id, n);
      else shotDamage(id, n, id);
    });
  }
  /* 12-19 시노비 피드백 「피해를 나중에 대신 취소하거나」: 아직 굴리지 · 고르지 않은 대미지(hurt · shot)를 지운다 — 맞은 닌자를 다루는 사람 · 분야를 고를 사람 · GM.
     이미 잃은 생명력은 생명력 칸을 눌러 되살린다 */
  async function cancelHurt(id, kind) {
    const c = charOf(id);
    const what = kind === 'hurt' ? `접근전 ${+c.hurt}점` : `${shotKind(c)} ${+(c.shot || {}).n}점`;
    if (!(await A().askOk(`${c.name}에게 걸린 ${what} 대미지를 취소할까요?`, '취소하기', '그만'))) return;
    await A().set(path(id, kind), null);
    A().sysLog(`↩ ${c.name} — 걸려 있던 ${what} 대미지를 취소했어요`, 'battle');
  }
  async function meleeDamage(id, points) {
    const c = charOf(id);
    await A().set(path(id, 'hurt'), (+c.hurt || 0) + points);
    A().sysLog(`${c.name} — 접근전 대미지 ${points}점: ${c.name} 쪽이 1D6 을 굴려 주세요`, 'battle');
  }
  function openHurt(id) {
    const c = charOf(id);
    const modal = A().openModal(
      `<h3>접근전 대미지 ${+c.hurt}점 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">1D6 을 ${+c.hurt}번 굴려 나온 분야의 생명력을 잃어요. 이미 잃은 분야가 나오면 남은 분야에서 직접 골라요.</div>${skillTableHtml(id, '')}<div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button class="btn ghost" data-x>나중에</button><button class="btn pri" data-hurtroll>🎲 1D6 굴리기</button></div>`
    );
    modal.querySelector('[data-hurtroll]').onclick = () => {
      A().closeModal();
      rollMelee(id);
    };
  }
  /* 12-01 망령 「굴려서 겹치면 골라야 되니까 띄워야 된다」: 접근전 1D6 이 이미 잃은 분야면 맞은 쪽이 남은 분야에서 고른다 —
     사격전과 같은 고르기 창(shot, 고르는 사람 = 맞은 닌자 · melee 표시). 다른 사람이 고를 사격전이 이미 걸려 있을 때만 무작위로 정한다 */
  /* 12-01 17:52 점검(시험 방에서 3점을 굴려 봄): 한 점씩 저장하며 굴리면 「고르기로 남겨 둔 분야」를 뒤의 굴림이 가져가 고를 것이 없어졌다 —
     먼저 다 굴려서 셈하고(잃을 분야 · 고를 수 · 추가 생명력) 한 번에 적는다. 남은 분야는 고르기로 남겨 둔 수만큼은 굴림이 못 가져간다 */
  function meleePlan(c, rolls) {
    const alive = FIELDS.filter(f => (c.life || {})[f] !== false);
    const out = { lost: [], picks: c.shot && c.shot.by === c.id ? +c.shot.n || 0 : 0, spare: 0, lines: [] };
    const canPick = !c.shot || c.shot.by === c.id;
    rolls.forEach(rolled => {
      const free = alive.length - out.lost.length - out.picks;
      const hit = alive.includes(rolled) && !out.lost.includes(rolled) && free > 0;
      if (hit) out.lost.push(rolled);
      else if (free > 0 && canPick) out.picks++;
      else if (free > 0) out.lost.push(alive.filter(f => !out.lost.includes(f))[0]);
      else out.spare++;
      out.lines.push(
        `1D6 → ${rolled}${hit ? ' 생명력 잃음' : free > 0 ? (canPick ? '(이미 잃음) → 남은 분야에서 골라요' : `(이미 잃음) → ${out.lost[out.lost.length - 1]}`) : ' · 남은 분야 없음'}`
      );
    });
    return out;
  }
  async function rollMelee(id) {
    const c = charOf(id);
    const points = +c.hurt || 0;
    if (!points) return;
    const plan = meleePlan(
      c,
      Array.from({ length: points }, () => FIELDS[d6() - 1])
    );
    const spare = Math.min(plan.spare, (+c.ex || 0) - (+c.exLost || 0));
    await A().setMany([
      [path(id, 'hurt'), null],
      ...plan.lost.map(f => [path(id, 'life', f), false]),
      ...(spare > 0 ? [[path(id, 'exLost'), (+c.exLost || 0) + spare]] : []),
      ...(plan.picks ? [[path(id, 'shot'), { n: plan.picks, by: id, from: c.name, melee: true }]] : [])
    ]);
    A().sysLog(`${c.name} — 접근전 대미지 ${points}점\n${plan.lines.join('\n')}${spare > 0 ? `\n추가 생명력 ${spare} 잃음` : ''}`, 'battle');
  }
  /* 12-01 망령 「시노비 작업 계속」(474 남은 것): 사격전은 공격한 쪽이 분야를 고른다 — 맞은 닌자에 shot {n, by, from} 을 적어 두면
     공격한 닌자를 다루는 사람(과 GM)의 화면에 「분야 고르기」 단추가 뜬다. 여러 번 맞으면 점수를 더한다 */
  async function shotDamage(id, points, byId) {
    const c = charOf(id);
    const by = charOf(byId);
    await A().set(path(id, 'shot'), { n: (+(c.shot || {}).n || 0) + points, by: byId || '', from: by ? by.name : '' });
    A().sysLog(`${c.name} — 사격전 대미지 ${points}점: ${by ? by.name + ' 쪽이' : '공격한 쪽이'} 잃을 분야를 골라 주세요`, 'battle');
  }
  const shotKind = c => (c.shot && c.shot.label) || (c.shot && c.shot.melee ? '접근전' : '사격전');
  /* 고를 분야가 생기면 고르는 사람 화면에 창이 바로 뜬다(같은 건은 한 번만 — 닫았으면 내 칸의 단추로 다시 연다) */
  /* 생명력이 다 떨어졌고(걸린 대미지 · 고르기가 없고) 아직 탈락 처리를 안 한 닌자 — 08_fall 의 창을 띄울 때 */
  /* 12-14 전체 검토: 「전투 끝」이 탈락 표시를 풀면 생명력 0 인 닌자에게 같은 창이 다시 떴다 — 행동불능을 고른 닌자는 fell 을 적어 두고 다시 묻지 않는다(생명력이 돌아오면 fell 은 잊는다) */
  const fallen = c => !c.out && !c.fell && !c.lastStrike && !+c.hurt && !c.shot && lifeLeft(c) === 0;
  /* 12-19 시노비 피드백 「클막에서 체력 0이 되면 탈락하는데 체력 회복되도 탈락 상태가 회복되지 않네요 — 불사신은 체력 0에서 쓸 수 있으니」:
     생명력 0 으로 행동불능(fell)을 고른 닌자는 생명력이 돌아오면 탈락도 풀고 다시 전투에 든다(사망 · 스스로 탈락은 그대로) */
  function standUp(c) {
    const ops = [[path(c.id, 'fell'), null]];
    if (c.out && !c.dead) ops.push([path(c.id, 'out'), false]);
    A().setMany(ops);
    if (c.out && !c.dead) A().sysLog(`${c.name} — 생명력이 돌아와 다시 전투에 들어와요`, 'battle');
  }
  const SHOT_ASKED = new Set();
  function askShots(list) {
    const myTurn = id => mine(id) || (isGm() && !seated(id));
    list.filter(c => c.fell && lifeLeft(c) > 0 && myTurn(c.id)).forEach(standUp);
    const asks = list
      .filter(c => !c.out)
      .flatMap(c => [
        +c.hurt && myTurn(c.id) ? { key: `${c.id}|${round()}|hurt|${c.hurt}`, open: () => openHurt(c.id) } : null,
        c.shot && myTurn(c.shot.by) ? { key: `${c.id}|${round()}|${c.shot.n}|${c.shot.by}`, open: () => openShot(c.id) } : null,
        fallen(c) && myTurn(c.id) ? { key: `${c.id}|${round()}|fall`, open: () => openFall(c.id) } : null
      ])
      .filter(Boolean);
    /* 17:52 점검: 끝난 건은 잊는다 — 같은 닌자에게 같은 점수가 다시 걸려도 창이 뜨게 */
    [...SHOT_ASKED].filter(asked => !asks.some(ask => ask.key === asked)).forEach(asked => SHOT_ASKED.delete(asked));
    const next = asks.find(ask => !SHOT_ASKED.has(ask.key));
    if (!next || document.querySelector('.modalbg')) return;
    SHOT_ASKED.add(next.key);
    next.open();
  }
  function openShot(id) {
    const c = charOf(id);
    const alive = FIELDS.filter(f => (c.life || {})[f] !== false);
    const need = Math.min(+c.shot.n, alive.length);
    const spare = Math.min(+c.shot.n - need, (+c.ex || 0) - (+c.exLost || 0));
    /* 12-14 전체 검토: 남은 분야가 잃을 수와 같으면 고를 것이 없다 — 창 없이 바로 처리 */
    if (alive.length === need) return takeShot(c, alive, spare);
    const m = A().openModal(
      `<h3>${shotKind(c)} 대미지 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">${esc(c.shot.from ? c.shot.from + ' 쪽' : '공격한 쪽')}이 잃을 분야 ${need}개를 골라요${spare > 0 ? ` · 남는 ${spare}점은 추가 생명력에서` : ''}</div>
      ${skillTableHtml(id, '')}<div class="small muted" style="margin:6px 0">표의 분야 이름을 눌러도 골라져요.</div>
      <div class="row sgb-shot" style="gap:6px;flex-wrap:wrap">${alive.map(f => `<label class="sgb-many"><input type="checkbox" value="${f}"> ${f}</label>`).join('') || '<small class="muted">남은 분야가 없어요</small>'}</div>
      <div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button class="btn ghost" data-x>닫기</button><button class="btn pri" id="sgbShotGo">대미지 주기</button></div>`
    );
    m.querySelector('[data-x]').onclick = () => A().closeModal();
    m.addEventListener('click', e => {
      const head = e.target.closest('[data-field]');
      const box = head && m.querySelector(`.sgb-shot input[value="${head.dataset.field}"]`);
      if (!box) return;
      box.checked = !box.checked;
      head.classList.toggle('pick', box.checked);
    });
    m.querySelector('#sgbShotGo').onclick = () => {
      const picked = [...m.querySelectorAll('.sgb-shot input:checked')].map(x => x.value);
      if (picked.length !== need) return A().toast(`분야를 ${need}개 골라 주세요 (지금 ${picked.length}개)`);
      A().closeModal();
      takeShot(c, picked, spare);
    };
  }
  function takeShot(c, picked, spare) {
    A().setMany([
      ...picked.map(f => [path(c.id, 'life', f), false]),
      ...(spare > 0 ? [[path(c.id, 'exLost'), (+c.exLost || 0) + spare]] : []),
      [path(c.id, 'shot'), null]
    ]);
    A().sysLog(
      `${c.name} — ${shotKind(c)} 대미지: ${picked.join(' · ') || '분야 없음'}${spare > 0 ? ` · 추가 생명력 ${spare}` : ''} 잃음${c.shot.from ? ` (${c.shot.from} 쪽이 고름)` : ''}`,
      'battle'
    );
  }
  /* 12-01 17:06 망령 「같은 플롯일 땐 공격 처리가 즉시 적용되는게 아니라 플롯에서 다 행동 끝나면 동시 적용 처리 되는 룰도」:
     때린 닌자와 같은 속도 칸에 다른 닌자가 있으면(동시 행동) 대미지를 바로 넣지 않고 방에 모아 둔다(battle.sg.held) —
     GM 이 위 띠의 「동시 행동 끝」을 누르면(또는 다음 라운드로 넘어갈 때) 한꺼번에 들어간다. 집단전 대미지(상태이상 표 굴림)도 같이 미뤄진다. 오의에 딸린 상태이상 · 인법의 다른 효과는 미루지 않는다 */
  /* 12-01 18:11 망령 「개선할거 다 시작」(514 개선점 5): 닌자마다 이번 라운드 「행동 끝」(sg.acted) — 공격 인법 · 오의를 쓰면 저절로 켜지고 내 칸 머리의 단추로도 켜고 끈다.
     같은 속도의 닌자가 모두 행동을 끝내면 모아 둔 대미지가 저절로 들어가고, 그 뒤에 생기는 대미지(늦은 회피 실패)는 바로 든다 */
  const speedGroup = pos => chars().filter(t => fighting(t) && t.pos === pos);
  const groupDone = pos => speedGroup(pos).every(t => t.acted);
  const actsTogether = byId => {
    const by = charOf(byId);
    return !!by && phase() === 'open' && by.pos != null && speedGroup(by.pos).length > 1 && !groupDone(by.pos);
  };
  async function setActed(id, on) {
    const c = charOf(id);
    if (!c || !!c.acted === on) return;
    await A().set(path(id, 'acted'), on || null);
    if (on && c.pos != null && (meta().held || []).length && groupDone(c.pos)) await releaseHeld();
  }
  async function applyDamage(id, list, byId) {
    if (!(list || []).length) return;
    if (!actsTogether(byId)) return dealDamage(id, list, byId);
    await A().set(['battle', 'sg', 'held'], (meta().held || []).concat({ id, list, by: byId }));
    A().sysLog(
      `동시 행동(속도 ${charOf(byId).pos}) — ${charOf(id).name}이(가) 받을 ${list.map(d => `${d.kind} ${d.n}점`).join(' · ')}은 이 속도의 행동이 다 끝난 뒤에 들어가요`,
      'battle'
    );
  }
  async function releaseHeld() {
    const held = meta().held || [];
    if (!held.length) return;
    await A().set(['battle', 'sg', 'held'], null);
    A().sysLog(`【동시 행동 끝】 미뤄 둔 대미지 ${held.length}건이 들어가요`, 'battle');
    for (const h of held) if (charOf(h.id)) await dealDamage(h.id, h.list, h.by);
  }
  async function dealDamage(id, list, byId) {
    for (const d of list || []) {
      if (d.kind === '접근전') await meleeDamage(id, d.n);
      else if (d.kind === '집단전') for (let k = 0; k < d.n; k++) await rollHencho(id, henTable());
      else await shotDamage(id, d.n, byId);
    }
  }
  /* 12-01 19:55 망령 「회피 굴릴 때도 본인이 수정치 넣을 수 있지?」: 회피 단추 옆 「내 수정」 칸의 값(own)을 공격 쪽 회피 보정 · 전장 효과에 더한다 */
  async function evade(id, own) {
    const c = charOf(id);
    await judge(id, c.pend.skill, {
      kind: 'etc',
      mod: (+c.pend.mod || 0) + (+fieldFx().evade || 0) + (+own || 0),
      label: `회피 (${c.pend.from} 「${c.pend.n}」)`,
      then: r => evaded(c, r)
    });
  }
  async function evaded(c, r) {
    await A().set(path(c.id, 'pend'), null);
    if (r.ok) return;
    A().sysLog(`${c.name} — 회피 실패. 「${c.pend.n}」의 효과를 받아요`, 'battle');
    await applyDamage(c.id, c.pend.dmg, c.pend.by);
    for (const name of c.pend.hencho || []) if (henOf(name).n) addHencho(c.id, name);
  }
