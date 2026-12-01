  /* ── 조각 08_hencho.js — 변조 걸기 · 풀기 · 라운드/사이클 끝 ── */
  /* 변조를 걸 때: 특기 · 인법 · 감정 하나를 무작위로 막는 변조는 막을 것을 뽑아 locks 에 적는다 */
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
    A().sysLog(`${c.name} — 변조 「${name}」${what ? ` → ${what} 봉인` : pool ? ' (막을 것은 시트를 보고 정해 주세요)' : ''}`, 'battle');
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
  function roundEndRolls() {
    const lines = [];
    for (const c of chars().filter(x => !x.out)) {
      for (const [auto, odd, label] of [
        ['round_odd', 1, '☠ 맹독'],
        ['round_even', 0, '🍚 기아']
      ]) {
        for (let k = 0; k < henCount(c, auto); k++) {
          const roll = d6();
          lines.push(`${label} — ${c.name} 1D6 = ${roll} → ${roll % 2 === odd ? '생명력 1점 감소 (칸을 눌러 주세요)' : '무사'}`);
        }
      }
    }
    if (lines.length) A().sysLog(lines.join('\n'), 'battle');
  }
  /* 라운드 끝: 전장 위험지대(와 같은 효과를 넣은 만든 전장) — 1D6 이 지난 라운드 수 이하면 남아 있는 모두가 접근전 대미지 1 */
  async function fieldRoundRoll() {
    if (!fieldOf(meta().field || '평지').roundRoll) return;
    const roll = d6();
    const hit = roll <= round();
    await A().sysLog(`전장 ${meta().field} — 1D6 = ${roll} / 지난 라운드 ${round()} → ${hit ? '모두 접근전 대미지 1' : '무사'}`, 'battle');
    if (hit) for (const c of chars().filter(x => !x.out && x.pos != null)) await meleeDamage(c.id, 1);
  }
  /* 사이클 끝(GM): 회복 특기가 있는 변조마다 회복 판정 — 성공하면 그 변조가 풀린다 */
  async function cycleEnd() {
    for (const c of chars()) {
      for (const name of [...new Set(c.hencho || [])]) {
        const h = henOf(name);
        if (h.when === 'scene' || !h.cure) continue;
        const r = await judge(c.id, h.cure, { kind: 'etc', calm: true, label: `${h.icon || ''} ${name} 회복` });
        if (r && r.ok) {
          const cur = charOf(c.id);
          await A().setMany([
            [path(c.id, 'hencho'), (cur.hencho || []).filter(x => x !== name)],
            [path(c.id, 'locks'), (cur.locks || []).filter(l => l.h !== name)]
          ]);
        }
      }
    }
  }
  /* 12-01 15:40 망령 「변조는 왜 목록이 안나오게 하고 저딴 리스트 형식으로 … 변조 버튼을 누르면 효과가 생긴 목록들 중에서 누를 수 있게」:
     「＋ 변조」 → 변조 카드 창(그림 · 이름 · 효과 글 · 회복 특기). 위에 변조표 · 전국변조표 굴리기 */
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
      `<div class="mhead"><h2>${esc(c.name)} — 변조 걸기</h2><span class="sp"></span>${rolls}<button class="btn ghost" data-x>닫기</button></div><div class="sgb-cards">${cards || '<div class="sgb-note">변조 자료를 못 읽었어요.</div>'}</div>`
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
     기본 닌구 셋은 효과까지(ITEM_AUTO) — 병량환 = 잃은 분야나 변조 하나를 골라 회복 / 신통환 = 내 마지막 판정 다시 굴림 / 둔갑부 = 고른 상대의 마지막 판정 다시 굴림.
     신통환 · 둔갑부는 보통 판정 직후의 물음(04_reroll)으로 쓴다 — 여기서 누르는 것은 때를 놓쳤을 때(먼저 굴린 결과는 되돌리지 않는다).
     효과 글은 감우 기억값 — 망령 확인 필요 */
  const ITEM_NOTES = {
    병량환: '생명력 1점이나 변조 하나를 회복',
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
    if (!lost.length && !hens.length) return A().toast('회복할 생명력도 변조도 없어요');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 병량환</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-note">생명력 1점이나 변조 하나를 골라 회복해요.</div><div class="sgb-actline">${lost.concat(hens).join('')}</div></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.dataset.x != null) return;
      A().closeModal();
      if (b.dataset.healfield) {
        A().set(path(id, 'life', b.dataset.healfield), null);
        return A().sysLog(`${c.name} — 병량환: ${b.dataset.healfield} 생명력 회복`, 'battle');
      }
      A().sysLog(`${c.name} — 병량환: 변조 ${(c.hencho || [])[+b.dataset.healhen]} 풀림`, 'battle');
      removeHencho(id, +b.dataset.healhen);
    });
  }
  function openRerollPick(id) {
    const foes = chars().filter(t => t.id !== id && !t.out && (meta().last || {})[t.id]);
    if (!foes.length) return A().toast('다시 굴리게 할 상대의 판정이 아직 없어요');
    const cards = foes
      .map(
        t =>
          `<button type="button" class="btn" data-rerollof="${esc(t.id)}">${esc(t.name)} 《${esc(meta().last[t.id].skill)}》${esc(meta().last[t.id].label)}</button>`
      )
      .join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>둔갑부 — 누구의 판정을 다시 굴리게 할까요</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-actline">${cards}</div></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button[data-rerollof]');
      if (!b) return;
      A().closeModal();
      rejudge(b.dataset.rerollof, `${charOf(id).name}의 둔갑부`);
    });
  }
  const ITEM_AUTO = { 병량환: openHealPick, 신통환: id => rejudge(id, '신통환'), 둔갑부: openRerollPick };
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
