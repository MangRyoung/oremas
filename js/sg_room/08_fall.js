  /* ── 조각 08_fall.js — 생명력 0: 행동불능 · 유언 · 최후의 일격 ── */
  /* 12-01 17:13 망령 「(유언 · 최후의 일격 · 사망 처리) 자동화 추가 해두자구」: 생명력(추가 생명력까지)이 0 이 되면 그 닌자를 다루는 사람 화면에 창이 뜬다 —
     행동불능(전투 탈락) / 사망 · 유언(정보 넘기기 · 소지품 넘기기 · 말 남기기 가운데 하나) / 사망 · 최후의 일격(코스트 없이 서포트 인법 + 공격 인법 한 번 — 공격 인법을 쓰면 사망. 17:19 망령 「서포트+공격 인법 조합 가능」).
     사망은 sg.dead(탈락도 같이 켠다 — 전투가 끝나도 돌아오지 않는다). 룰 글은 감우 기억값 — 망령 확인 필요 */
  const FALL_CHOICES = [
    ['out', '🩹', '행동불능', '이 전투에서 탈락해요. 죽지는 않아요.'],
    ['will', '📜', '사망 · 유언', '죽으면서 하나를 남겨요 — 정보 넘기기 · 소지품 넘기기 · 남기는 말.'],
    ['strike', '⚔', '사망 · 최후의 일격', '코스트 없이 서포트 인법을 곁들여 공격 인법을 한 번 쓰고 죽어요.']
  ];
  async function die(id, how) {
    const c = charOf(id);
    await A().setMany([[path(id, 'dead'), true], [path(id, 'out'), true], [path(id, 'lastStrike'), null], ...followerOutOps(id)]);
    A().sysLog(`【사망】 ${c.name} — ${how}`, 'battle');
  }
  function openFall(id) {
    const c = charOf(id);
    const cards = FALL_CHOICES.map(
      ([key, icon, name, note]) =>
        `<button type="button" class="sgb-card field" data-fallpick="${key}"><i class="sgb-cardart none">${icon}</i><b>${name}</b><span>${note}</span></button>`
    ).join('');
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 생명력 0</h2><span class="sp"></span><button class="btn ghost" data-x>나중에</button></div><div class="sgb-note">어떻게 할지 골라 주세요. 닫아도 내 칸의 단추로 다시 열 수 있어요.</div><div class="sgb-cards">${cards}</div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('button[data-fallpick]');
      if (!b) return;
      A().closeModal();
      if (b.dataset.fallpick === 'will') return openWill(id);
      if (b.dataset.fallpick === 'strike') return startLastStrike(id);
      A().setMany([[path(id, 'out'), true], [path(id, 'fell'), true], ...followerOutOps(id)]);
      A().sysLog(`${c.name} — 생명력 0: 행동불능(전투 탈락)`, 'battle');
    });
  }
  async function startLastStrike(id) {
    await A().set(path(id, 'lastStrike'), true);
    A().sysLog(`【최후의 일격】 ${charOf(id).name} — 코스트 없이 서포트 인법을 곁들일 수 있고, 공격 인법을 쓰면 끝나요`, 'battle');
    await loadMods();
    openAct(id, 'ninpo');
  }
  /* 유언: 셋 가운데 하나를 하면 사망 처리까지 한 번에 */
  function openWill(id) {
    const c = charOf(id);
    const others = chars().filter(t => t.id !== id && !t.dead);
    const toOptions = others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
    const items = withBasics(c.items).filter(it => +it.c > 0);
    const itemLine = items.length
      ? `<div class="sgb-actline"><b class="small">소지품 넘기기</b><select data-f="willitem">${items.map(it => `<option value="${esc(it.n)}">${esc(it.n)} ${+it.c}개</option>`).join('')}</select><span class="small">을(를)</span><select data-f="willto">${toOptions}</select><button type="button" class="btn pri" data-will="item">넘기고 사망</button></div>`
      : '';
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 유언</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane"><div class="sgb-note">하나만 남길 수 있어요. 누르면 바로 사망 처리돼요.</div><div class="sgb-actline"><b class="small">정보 넘기기</b></div>${givePaneHtml(c, sheetOf(id) || {}, others, true).replace('data-f="give"', 'data-will="info"')}${itemLine}<div class="sgb-actline"><b class="small">남기는 말</b><input type="text" data-f="willtext" placeholder="마지막으로 남기는 말" style="flex:1;min-width:160px"><button type="button" class="btn pri" data-will="text">남기고 사망</button></div></div>`
    );
    const field = name => modal.querySelector(`[data-f="${name}"]`);
    modal.addEventListener('click', async e => {
      const b = e.target.closest('button[data-will]');
      if (!b) return;
      const kind = b.dataset.will;
      if (kind === 'text' && !field('willtext').value.trim()) return A().toast('남길 말을 적어 주세요');
      const picked = {
        info: (field('info') || {}).value || '',
        giveto: (field('giveto') || {}).value || '',
        item: (field('willitem') || {}).value,
        to: (field('willto') || {}).value,
        text: field('willtext').value.trim()
      };
      if (kind === 'info' && !picked.info) return A().toast('넘길 정보가 없어요');
      A().closeModal();
      if (kind === 'info') await giveInfo(id, picked.info, picked.giveto);
      if (kind === 'item') await handOver(id, picked.item, picked.to);
      if (kind === 'text') await A().sysLog(`【유언】 ${c.name}: 「${picked.text}」`, 'battle');
      die(id, '유언을 남겼어요');
    });
  }
  /* count 를 주면 그만큼만(평소 넘기기는 1개), 안 주면 가진 것 전부(유언). tag 는 기록 머리말 */
  async function handOver(id, itemName, toId, count, tag) {
    const c = charOf(id);
    const to = charOf(toId);
    const giverItems = withBasics(c.items);
    const have = +(giverItems.find(it => it.n === itemName) || {}).c || 0;
    const moved = Math.min(have, count || have);
    if (!to || !moved) return;
    const theirs = withBasics(to.items);
    const merged = theirs.some(it => it.n === itemName)
      ? theirs.map(it => (it.n === itemName ? { n: it.n, c: (+it.c || 0) + moved } : it))
      : theirs.concat({ n: itemName, c: moved });
    await A().setMany([
      [
        path(id, 'items'),
        giverItems.map(it => (it.n === itemName ? { n: it.n, c: have - moved } : it)).filter(it => it.c > 0 || BASIC_TOOLS.includes(it.n))
      ],
      [path(toId, 'items'), merged]
    ]);
    A().sysLog(`【${tag || '유언'}】 ${c.name} → ${to.name}: 「${itemName}」 ${moved}개를 넘겼어요`, 'battle');
  }
