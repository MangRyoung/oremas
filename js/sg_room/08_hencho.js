  /* ── 조각 08_hencho.js — 상태이상 걸기 · 풀기 · 라운드/사이클 끝 ── */
  /* 상태이상을 걸 때: 특기 · 인법 · 감정 하나를 무작위로 막는 상태이상은 막을 것을 뽑아 locks 에 적는다 */
  const LOCK_POOL = {
    skill_lock: sheet => sheet.skills || [],
    ninpo_lock: sheet => (sheet.ninpo || []).map(n => n.n),
    emo_lock: sheet => (sheet.persons || []).filter(p => p.emo).map(p => `${p.n}에게 ${p.emo}`)
  };
  function addHencho(id, name) {
    const c = charOf(id);
    const pool = LOCK_POOL[henOf(name).auto];
    const taken = (c.locks || []).map(l => l.what);
    const left = pool ? pool(sheetOf(id) || {}).filter(x => !taken.includes(x)) : [];
    const what = left.length ? left[Math.floor(Math.random() * left.length)] : '';
    const ops = [[path(id, 'hencho'), (c.hencho || []).concat(name)]];
    if (what) ops.push([path(id, 'locks'), (c.locks || []).concat({ h: name, what })]);
    A().setMany(ops);
    A().sysLog(`${c.name} — 상태이상 「${name}」${what ? ` → ${what} 봉인` : pool ? ' (막을 것은 시트를 보고 정해 주세요)' : ''}`, 'battle');
  }
  function removeHencho(id, index) {
    const c = charOf(id);
    const name = (c.hencho || [])[index];
    const lockAt = (c.locks || []).findIndex(l => l.h === name);
    A().setMany([
      [path(id, 'hencho'), (c.hencho || []).filter((_, k) => k !== index)],
      [path(id, 'locks'), (c.locks || []).filter((_, k) => k !== lockAt)]
    ]);
  }
  /* 라운드 끝: 맹독(홀수) · 기아(짝수) — 걸린 수만큼 1D6 */
  /* 12-01 19:34 망령 「맹독 기아는 본인이 감소」: 걸리면 생명력 1점을 본인이 고른다 — 고르기 창(shot)을 본인 몫으로 건다(by = 자기, label = 상태이상 이름) */
  function roundEndRolls() {
    const lines = [];
    const ops = [];
    for (const c of chars().filter(fighting)) {
      const hits = [];
      for (const [auto, odd, label] of [
        ['round_odd', 1, '☠ 맹독'],
        ['round_even', 0, '🍚 기아']
      ]) {
        for (let k = 0; k < henCount(c, auto); k++) {
          const roll = d6();
          const hit = roll % 2 === odd;
          if (hit) hits.push(label.split(' ')[1]);
          lines.push(`${label} — ${c.name} 1D6 = ${roll} → ${hit ? '생명력 1점 감소 (본인이 분야를 골라요)' : '무사'}`);
        }
      }
      if (hits.length)
        ops.push([path(c.id, 'shot'), { n: (+(c.shot || {}).n || 0) + hits.length, by: c.id, from: c.name, label: [...new Set(hits)].join(' · ') }]);
    }
    if (lines.length) A().sysLog(lines.join('\n'), 'battle');
    if (ops.length) A().setMany(ops);
  }
  /* 라운드 끝: 전장 위험지대(와 같은 효과를 넣은 만든 전장) — 1D6 이 지난 라운드 수 이하면 남아 있는 모두가 접근전 대미지 1 */
  async function fieldRoundRoll() {
    if (!fieldOf(meta().field || '평지').roundRoll) return;
    const roll = d6();
    const hit = roll <= round();
    await A().sysLog(`전장 ${meta().field} — 1D6 = ${roll} / 지난 라운드 ${round()} → ${hit ? '모두 접근전 대미지 1' : '무사'}`, 'battle');
    if (hit) for (const c of chars().filter(x => !x.out && x.pos != null)) await meleeDamage(c.id, 1);
  }
  /* 12-19 시노비 피드백 「라운드 종료 타이밍」: 라운드 끝에 처리할 글이 있는 인법 · 상태이상 · 전장을 알림 줄로(맹독 · 기아 · 극지처럼 자동인 것은 뺀다).
     글을 읽어 고르는 꼴은 표 하나 — 새 꼴은 ROUND_END_WORDS 에 줄을 더한다 */
  const ROUND_END_WORDS = [/라운드\s*(?:의\s*)?(?:끝|종료)/, /라운드가\s*(?:끝나|종료)/];
  const atRoundEnd = text => ROUND_END_WORDS.some(re => re.test(text || ''));
  function roundEndNotes() {
    const lines = [];
    for (const c of chars().filter(fighting)) {
      ((sheetOf(c.id) || {}).ninpo || []).filter(n => atRoundEnd(n.fx)).forEach(n => lines.push(`${c.name} 「${n.n}」 — ${n.fx}`));
      [...new Set(c.hencho || [])]
        .map(henOf)
        .filter(h => !/^round_/.test(h.auto || '') && atRoundEnd(h.fx))
        .forEach(h => lines.push(`${c.name} ${h.icon || ''} ${h.n} — ${h.fx}`));
    }
    const field = fieldOf(meta().field || '평지');
    if (atRoundEnd(field.memo)) lines.push(`전장 ${meta().field} — ${field.memo}`);
    if (lines.length) A().sysLog(`【라운드 끝 효과 확인】 손으로 처리해 주세요\n${lines.join('\n')}`, 'battle');
  }
  /* 사이클 끝(GM): 회복 특기가 있는 상태이상마다 회복 판정 — 성공하면 그 상태이상이 풀린다 */
  async function cureRolls(c) {
    for (const name of [...new Set(c.hencho || [])]) {
      const h = henOf(name);
      if (h.when === 'scene' || !h.cure) continue;
      await judge(c.id, h.cure, { kind: 'etc', calm: true, label: `${h.icon || ''} ${name} 회복`, then: r => r.ok && cureHencho(c.id, name) });
    }
  }
  async function cycleEnd() {
    for (const c of chars()) await cureRolls(c);
  }
  function cureHencho(id, name) {
    const cur = charOf(id);
    return A().setMany([
      [path(id, 'hencho'), (cur.hencho || []).filter(x => x !== name)],
      [path(id, 'locks'), (cur.locks || []).filter(l => l.h !== name)]
    ]);
  }
  /* 12-01 15:40 망령 「변조는 왜 목록이 안나오게 하고 저딴 리스트 형식으로 … 변조 버튼을 누르면 효과가 생긴 목록들 중에서 누를 수 있게」:
     「＋ 상태이상」 → 상태이상 카드 창(그림 · 이름 · 효과 글 · 회복 특기). 위에 상태이상 표 · 전국 상태이상 표 굴리기 */
  function openHenPicker(id) {
    const c = charOf(id);
    const tables = [...new Set((meta().hen || []).map(h => h.table).filter(Boolean))];
    const rolls = tables.map(t => `<button type="button" class="btn sm pri" data-henroll="${esc(t)}">🎲 ${esc(t)} 굴리기</button>`).join('');
    const cards = (meta().hen || [])
      .map(
        h =>
          `<button type="button" class="sgb-card hen" data-henadd="${esc(h.n)}"><b><em>${esc(h.icon || '◆')}</em>${esc(h.n)}${h.no ? `<small>${esc(h.table || '')} ${esc(h.no)}</small>` : ''}</b><span>${esc(h.fx || '효과 글이 없어요')}</span>${h.cure ? `<small>회복 《${esc(h.cure)}》</small>` : ''}</button>`
      )
      .join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 상태이상 걸기</h2><span class="sp"></span>${rolls}<button class="btn ghost" data-x>닫기</button></div><div class="sgb-cards">${cards || '<div class="sgb-note">상태이상 자료를 못 읽었어요.</div>'}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      A().closeModal();
      if (b.dataset.henroll) return rollHencho(id, b.dataset.henroll);
      if (b.dataset.henadd) return addHencho(id, b.dataset.henadd);
    });
  }
  /* 소지품 한 개 쓰기 · 얻기 — 줄 번호는 기본 닌구 셋을 앞에 세운 목록(withBasics) 기준. 0개가 된 것은 지우되 기본 닌구 셋은 0개로 남는다 */
  /* 12-01 16:31 망령 「소지품은 누르면 사용처리 되게」 「소지품 세개는 자동화도 해두고」: 이름을 누르면 하나 쓰고 기록에 남긴다.
     기본 닌구 셋은 효과까지(ITEM_AUTO) — 병량환 = 잃은 분야나 상태이상 하나를 골라 회복 / 신통환 = 내가 방금 굴린 판정 / 둔갑부 = 다른 닌자가 방금 굴린 판정을 되돌리고 다시 굴림(04_reroll redoJudge — 방에서 가장 최근 판정 하나만).
     효과 글은 감우 기억값 — 망령 확인 필요 */
  const ITEM_NOTES = {
    병량환: '생명력 1점이나 상태이상 하나를 회복',
    신통환: '자기 판정의 주사위를 다시 굴림',
    둔갑부: '상대 판정의 주사위를 다시 굴리게 함'
  };
  function openHealPick(id) {
    const c = charOf(id);
    const lost = FIELDS.filter(f => (c.life || {})[f] === false).map(
      f => `<button type="button" class="btn" data-healfield="${f}">${f} 회복</button>`
    );
    const hens = (c.hencho || []).map(
      (h, i) => `<button type="button" class="btn" data-healhen="${i}">${henOf(h).icon || ''} ${esc(h)} 풀기</button>`
    );
    if (!lost.length && !hens.length) return A().toast('회복할 생명력도 상태이상도 없어요');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 병량환</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-note">생명력 1점이나 상태이상 하나를 골라 회복해요.</div><div class="sgb-actline">${lost.concat(hens).join('')}</div></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      A().closeModal();
      if (b.dataset.healfield) {
        A().set(path(id, 'life', b.dataset.healfield), null);
        return A().sysLog(`${c.name} — 병량환: ${b.dataset.healfield} 생명력 회복`, 'battle');
      }
      A().sysLog(`${c.name} — 병량환: 상태이상 ${(c.hencho || [])[+b.dataset.healhen]} 풀림`, 'battle');
      removeHencho(id, +b.dataset.healhen);
    });
  }
  /* 12-14 전체 검토: 불사신은 「칸을 눌러 주세요」 글만 띄웠다 — 회복 점수만큼 잃은 분야 · 상태이상을 되돌린다.
     되돌릴 것이 점수 이하면 묻지 않고 모두, 더 많으면 고르는 창(점수만큼까지). 요마화의 부정 칸은 못 되돌린다 */
  async function healPicks(id, label, fields, henNames) {
    const c = charOf(id);
    /* 같은 상태이상이 겹쳐 걸려 있으면 이름마다 하나씩만 푼다(걸어 둔 잠금 locks 도 하나) */
    const dropOne = (list, same) => henNames.reduce((left, name) => left.filter((x, k) => k !== left.findIndex(y => same(y) === name)), list || []);
    const ops = fields.map(f => [path(id, 'life', f), null]);
    if (henNames.length) ops.push([path(id, 'hencho'), dropOne(c.hencho, h => h)], [path(id, 'locks'), dropOne(c.locks, l => l.h)]);
    if (ops.length) await A().setMany(ops);
    const parts = [fields.length ? `${fields.join(' · ')} 생명력 회복` : '', henNames.length ? `상태이상 ${henNames.join(' · ')} 풀림` : ''].filter(
      Boolean
    );
    A().sysLog(`${c.name} — ${label}: ${parts.join(' · ') || '회복할 것이 없어요'}`, 'battle');
  }
  const canHeal = c => FIELDS.some(f => (c.life || {})[f] === false && !(c.taint || []).includes(f)) || (c.hencho || []).length > 0;
  /* 12-19 시노비 피드백 「불사신으로 회복하는 분량 선택창에서 변조는 제한 없이 선택이 가능해야 … 변조 회복 선택 시 체력 회복이 줄어드는」:
     henFree 면 상태이상은 회복 점수를 쓰지 않는다(불사신) — 점수는 생명력 분야에만 센다. 스페셜(생명력 1 또는 상태이상 하나)은 전처럼 함께 센다.
     12-20 「불사신 쓰고 기본회복이 아예 안되면 상태이상이 안 풀리는 듯」 · 「1d6 주사위들도 다시 굴리게 하거나 특정 숫자로 고정」: 회복 0 점이어도 상태이상이 있으면 창을 띄우고,
     die = { roll, minus } 가 있으면 창 머리에서 1D6 을 다시 굴리거나 눈을 고정해 회복 점수를 다시 셈한다 */
  function openHealMany(id, label, points, henFree, die) {
    const c = charOf(id);
    const lost = FIELDS.filter(f => (c.life || {})[f] === false && !(c.taint || []).includes(f));
    const hens = [...new Set(c.hencho || [])];
    const counted = names => (henFree ? 0 : names.length);
    if (points <= 0 && !(henFree && (hens.length || die))) return null;
    if (lost.length + counted(hens) <= points && !(henFree && hens.length) && !die) return healPicks(id, label, lost, hens);
    const checkAll = henFree && lost.length <= points ? 'checked' : '';
    const boxes = lost
      .map(f => `<label class="sgb-many"><input type="checkbox" data-healf="${f}" ${checkAll}> ${f}</label>`)
      .concat(hens.map(h => `<label class="sgb-many"><input type="checkbox" data-healh="${esc(h)}"> ${henOf(h).icon || ''} ${esc(h)} 풀기</label>`));
    const note = henFree
      ? `생명력 ${points}점 — 되돌릴 생명력 분야를 ${points}개까지 골라요. 상태이상은 개수와 상관없이 풀 것을 골라요.`
      : `회복 ${points}점 — 되돌릴 생명력 분야나 풀 상태이상을 ${points}개까지 골라요.`;
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — ${esc(label)}</h2><span class="sp"></span><button class="btn ghost" data-x>나중에</button></div>${die ? healDieHtml(die) : ''}<div class="sgb-note">${note}</div><div class="sgb-actline">${boxes.join('') || '<small class="muted">회복할 것이 없어요</small>'}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn pri" data-healgo>회복하기</button></div>`
    );
    modal.addEventListener('click', e => {
      const face = e.target.closest('[data-healdie]');
      if (face) return rerollHeal(id, label, die, face.dataset.healdie === 'roll' ? d6() : +face.dataset.healdie);
      if (!e.target.closest('[data-healgo]')) return;
      const fields = [...modal.querySelectorAll('[data-healf]:checked')].map(x => x.dataset.healf);
      const names = [...modal.querySelectorAll('[data-healh]:checked')].map(x => x.dataset.healh);
      const used = fields.length + counted(names);
      if (used > points) return A().toast(`${points}개까지 골라 주세요 (지금 ${used}개)`);
      A().closeModal();
      healPicks(id, label, fields, names);
    });
    return null;
  }
  const healDieHtml = die =>
    `<div class="sgb-actline"><b class="small">1D6 = ${die.roll} − ${die.minus} = ${Math.max(0, die.roll - die.minus)}점</b>${[1, 2, 3, 4, 5, 6]
      .map(n => `<button type="button" class="sgb-pb ${n === die.roll ? 'sel' : ''}" data-healdie="${n}" title="눈을 ${n}(으)로 고정">${n}</button>`)
      .join('')}<button type="button" class="btn sm" data-healdie="roll" title="1D6 다시 굴리기">🎲 다시</button></div>`;
  function rerollHeal(id, label, die, roll) {
    A().closeModal();
    const next = { roll, minus: die.minus };
    A().sysLog(`${charOf(id).name} — ${label}: 1D6 을 ${roll}(으)로 바꿔 생명력 ${Math.max(0, roll - die.minus)}점 회복`, 'battle');
    openHealMany(id, label, Math.max(0, roll - die.minus), true, next);
  }
  const ITEM_AUTO = { 병량환: openHealPick, 신통환: id => redoJudge(id, '신통환'), 둔갑부: id => redoJudge(id, `${charOf(id).name}의 둔갑부`) };
  async function spendItem(id, index) {
    const c = charOf(id);
    const list = withBasics(c.items);
    const item = list[+index];
    if (!item || !+item.c) return null;
    const next = list.map((it, k) => (k === +index ? { n: it.n, c: +it.c - 1 } : it)).filter(it => it.c > 0 || BASIC_TOOLS.includes(it.n));
    await A().set(path(id, 'items'), next);
    await A().sysLog(`${c.name} — 「${item.n}」 사용${ITEM_NOTES[item.n] ? ` (${ITEM_NOTES[item.n]})` : ''} · 남은 ${+item.c - 1}개`, 'battle');
    return item;
  }
  async function useItem(id, index) {
    const name = (withBasics(charOf(id).items)[+index] || {}).n;
    const block = REDO_ITEMS.includes(name) ? redoBlock(id, name) : '';
    if (block) return A().toast(block);
    const item = await spendItem(id, index);
    if (item && ITEM_AUTO[item.n]) ITEM_AUTO[item.n](id);
  }
  function changeItem(id, index, step) {
    const c = charOf(id);
    const list = withBasics(c.items);
    const next = list
      .map((it, k) => (k === +index ? { n: it.n, c: Math.max(0, (+it.c || 0) + +step) } : it))
      .filter(it => it.c > 0 || BASIC_TOOLS.includes(it.n));
    A().set(path(id, 'items'), next);
    A().sysLog(`${c.name} — ${list[+index].n} ${+step > 0 ? '+1' : '−1'}`, 'battle');
  }
  /* 12-01 15:47 망령 (브라우저 입력 창 그림) 「소지품은 이래야겠어?」: 「＋ 소지품」 → 창 — 기본 닌구 셋은 눌러서 한 개 얻고, 특수닌구 · 프라이즈는 이름을 적어 얻는다 */
  function openItemAdd(id) {
    const c = charOf(id);
    const basics = BASIC_TOOLS.map((n, i) => `<button type="button" class="btn" data-itemgain="${i}">${esc(n)} ＋1</button>`).join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 소지품 얻기</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-actline"><b class="small">닌구</b>${basics}</div><div class="sgb-actline"><b class="small">특수닌구 · 프라이즈</b><input type="text" data-f="itemname" placeholder="이름" style="flex:1;min-width:140px"><button type="button" class="btn pri" data-f="itemgo">얻기</button></div></div>`
    );
    const gainNamed = () => {
      const name = modal.querySelector('[data-f="itemname"]').value.trim();
      if (!name) return A().toast('이름을 적어 주세요');
      A().closeModal();
      A().set(path(id, 'items'), withBasics(c.items).concat({ n: name, c: 1 }));
      A().sysLog(`${c.name} — 「${name}」 획득`, 'battle');
    };
    modal.querySelector('[data-f="itemname"]').onkeydown = e => e.key === 'Enter' && gainNamed();
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.f === 'itemgo') return gainNamed();
      if (b.dataset.itemgain == null) return;
      A().closeModal();
      changeItem(id, b.dataset.itemgain, 1);
    });
  }
