  /* ── 조각 07_hand.js — 손패: 영력 · 탤런트 · 무기 · 소지품 ── */
  /* 방에는 탤런트의 번호만 있고 글은 자료집에서 읽는다. 직접 만든 탤런트는 통째로 들어 있다 */
  const talentsIn = c => (c.tal || []).map(one => (typeof one === 'string' ? X().find('talents', one) : one)).filter(Boolean);
  const usesLeft = (c, t) => {
    const limit = X().limitOf(t);
    return limit ? limit.n - (((c.uses || {})[t.n] || {}).n || 0) : Infinity;
  };
  const openFaces = c => (c.bank || []).map((one, i) => ({ v: one.v, i, used: one.used })).filter(one => !one.used);
  /* 지금 낼 수 있는 영력 묶음(자리 번호) — 없으면 null */
  function payPick(c, t) {
    const open = openFaces(c);
    const found = X().costPick(
      X().costOf(t.c),
      open.map(one => one.v),
      +c.extra || 0
    );
    return found && { idx: found.idx.map(i => open[i].i), extra: found.extra };
  }
  /* 지금 쓸 수 있는 타이밍: 단계가 개시 · 종료면 그것만, 행동이면 내 차례에 준비 · 공격. 방어 · 특수는 늘 */
  function timely(c, t) {
    const when = String(t.t || '상시').split('/');
    if (when.includes('상시')) return false;
    if (!meta().turn || when.some(one => one === '특수' || one === '방어')) return true;
    const phase = { open: '개시', end: '종료' }[meta().phase];
    if (phase) return when.includes(phase);
    const done = c.done || {};
    return meta().active === c.id && ((when.includes('준비') && !done.prep) || (when.includes('공격') && !done.atk));
  }
  function whyNot(c, t) {
    if (usesLeft(c, t) <= 0) return '쓸 수 있는 횟수를 다 썼어요';
    if (!payPick(c, t)) return '영력이 모자라요';
    return timely(c, t) ? '' : '지금은 쓰는 때가 아니에요';
  }
  const TABS = ['지금', '개시', '준비', '공격', '방어', '특수', '종료', '상시'];
  function tabOf(c) {
    return VIEW.tab || (meta().turn && !c.foe ? '지금' : '공격');
  }
  function talentHand(c, tab) {
    const rows = talentsIn(c)
      .map(t => ({ t, why: whyNot(c, t) }))
      .filter(({ t, why }) =>
        tab === '지금'
          ? !why
          : String(t.t || '상시')
              .split('/')
              .includes(tab)
      );
    return rows
      .map(({ t, why }) => {
        const passive = tab === '상시';
        const left = usesLeft(c, t);
        const note = why && !passive ? `<small class="why">${why}</small>` : left < Infinity ? `<small>${left}번 남음</small>` : '';
        return ART().talent(t, {
          attr: act('card', c.id, t.id || t.n),
          cls: `kgr-tal ${why && !passive ? 'dim' : ''}`,
          short: true,
          foot: `${note}${canEdit(c.id) && !passive ? button('쓰기', ['use', c.id, t.id || t.n], 'btn xs ' + (why ? 'ghost' : 'pri')) : ''}`
        });
      })
      .join('');
  }
  /* 무기로 그냥 때리기 (무기공격) */
  function weaponHand(c) {
    return (c.weapons || [])
      .map((w, i) => {
        const spent = (c.done || {}).atk || (meta().turn && meta().active !== c.id);
        return `<article class="kgr-weapon ${spent ? 'dim' : ''}"><i>${esc(w.form)}</i><div><b>${esc(w.n)}</b><small>${esc(w.range.text)} · ${esc(w.tg)}${w.el ? ` · ${esc(w.el)}` : ''}</small><p><span>${w.kind === '마법' ? '발동' : '명중'} ${X().signed(w.hit)}</span><span>데미지 ${w.rank > 1 ? w.rank + '랭크 ' : ''}${X().signed(w.dmg)}</span></p></div>${canEdit(c.id) ? button('공격', ['weapon', c.id, i], 'btn xs pri') : ''}</article>`;
      })
      .join('');
  }
  function foeHand(c) {
    return (c.atk || [])
      .map((one, i) => {
        const read = X().monAttack(one);
        const can = !!read.dice;
        const limit = read.limit;
        const used = limit ? (((c.uses || {})[one.n] || {}).n || 0) >= limit.n : false;
        return `<article class="kgr-weapon foe ${used ? 'dim' : ''}"><div><b>${esc(one.n)}</b><small>${esc(String(one.h || '').replace(/\//g, ' · '))}${limit ? ` · ${limit.per}마다 ${limit.n}번` : ''}</small><p class="fx">${ART().rich(one.fx || '')}</p></div>${canEdit(c.id) ? button(can ? '공격' : '쓰기', [can ? 'foeatk' : 'foeuse', c.id, i], 'btn xs ' + (can ? 'pri' : 'ghost')) : ''}</article>`;
      })
      .join('');
  }
  function itemHand(c) {
    return (c.items || [])
      .map(
        (item, i) =>
          `<article class="kgr-item ${item.c ? '' : 'dim'}"><b>${esc(item.n)}<i>×${item.c}</i></b><p>${ART().rich(item.fx || '')}</p>${canEdit(c.id) && item.c ? button('쓰기', ['item', c.id, i], 'btn xs ghost') : ''}</article>`
      )
      .join('');
  }
  function bankBar(c) {
    if (!c.bank) return '';
    const E = canEdit(c.id);
    const dice = c.bank
      .map(
        (one, i) =>
          `<button type="button" class="kgr-spirit ${one.used ? 'used' : ''} ${+c.gift ? 'gift' : ''}" ${E && +c.gift && !one.used ? act('gift', c.id, i) : 'disabled'} title="${one.used ? '썼어요. 턴이 끝나면 돌아와요' : `눈 ${one.v}`}">${ART().die(one.v)}</button>`
      )
      .join('');
    const wild = Array.from({ length: +c.extra || 0 }, () => `<span class="kgr-spirit">${ART().die(0)}</span>`).join('');
    const extra = E
      ? `<span class="kgr-wild">${button('−', ['extra', c.id, -1], 'kgr-mini', '초과영력 빼기')}<small>초과영력</small>${button('+', ['extra', c.id, 1], 'kgr-mini', '초과영력 얻기')}</span>`
      : '';
    return `<div class="kgr-bank"><small>영력</small>${dice}${wild}${extra}${+c.gift ? '<em>크리티컬! 원하는 눈으로 바꿀 영력을 누르세요</em>' : ''}</div>`;
  }
  function handButtons(c) {
    if (!canEdit(c.id)) return '';
    const acting = meta().phase === 'act' && meta().active === c.id;
    const done = c.done || {};
    return `<div class="kgr-hb">${button('판정', ['judge', c.id], 'btn sm')}${c.foe ? '' : button('영문연소', ['burn', c.id], 'btn sm')}${acting ? `<span class="kgr-acts"><i class="${done.prep ? 'off' : ''}">준비</i><i class="${done.atk ? 'off' : ''}">공격</i></span>${c.foe || done.wait ? '' : button('대기', ['wait', c.id], 'btn sm ghost')}${button('차례 끝', ['endturn', c.id], 'btn sm pri')}` : ''}</div>`;
  }
  function handHtml() {
    const c = handOwner();
    if (!c)
      return `<div class="kgr-hand none"><span>${isGm() ? '불러오기에서 캐릭터와 모노노케를 들여요' : '자리에 앉으면 내 손패가 여기에 펼쳐져요'}</span></div>`;
    const face = Object.assign({}, c, { hp: hpOf(c), mark: markOf(c) }, known(c) ? {} : { markMax: 0 });
    const head = `<div class="kgr-me">${ART().ring(face)}<div><b>${esc(c.name)}</b>${vitals(c)}</div></div>`;
    if (!known(c))
      return `<div class="kgr-hand"><div class="kgr-left">${head}</div><div class="kgr-cards"><p class="kgr-hint">아직 정체를 몰라요. 식별에 성공하면 GM 이 열어 줘요.</p></div></div>`;
    const tab = tabOf(c);
    const tabs = (c.foe ? [] : TABS)
      .concat(c.foe ? [] : '소지품')
      .map(name => `<button type="button" class="${name === tab ? 'on' : ''}" ${act('handtab', name)}>${name}</button>`)
      .join('');
    const cards = c.foe
      ? foeHand(c)
      : tab === '소지품'
        ? itemHand(c)
        : (tab === '공격' || (tab === '지금' && timely(c, { t: '공격' })) ? weaponHand(c) : '') + talentHand(c, tab);
    return `<div class="kgr-hand"><div class="kgr-left">${head}${bankBar(c)}${handButtons(c)}</div><div class="kgr-right">${tabs ? `<nav class="kgr-tabs">${tabs}</nav>` : ''}<div class="kgr-cards">${cards || '<p class="kgr-hint">지금 낼 수 있는 카드가 없어요.</p>'}</div></div>${trayHtml(c)}</div>`;
  }

  /* 카드를 누르면 글을 다 편 큰 카드로 */
  function openCard(id, key) {
    const c = charOf(id);
    const t = talentsIn(c).find(one => (one.id || one.n) === key);
    const use = canEdit(id) && !/^상시$/.test(t.t || '상시') ? '<button class="btn pri" data-go>쓰기</button>' : '';
    const modal = A().openModal(
      `<div class="kgr-win"><div class="kgr-cards big">${ART().talent(t)}</div><div class="kgr-foot"><button class="btn ghost" data-x>닫기</button>${use}</div></div>`
    );
    const go = modal.querySelector('[data-go]');
    if (go)
      go.onclick = () => {
        A().closeModal();
        useTalent(id, key);
      };
  }

  /* ----- 쓰기 ----- */
  const payOps = (c, pay) => [
    ...(pay.idx.length ? [[path(c.id, 'bank'), c.bank.map((one, i) => (pay.idx.includes(i) ? { v: one.v, used: true } : one))]] : []),
    ...(pay.extra ? [[path(c.id, 'extra'), (+c.extra || 0) - pay.extra || null]] : [])
  ];
  function useOps(c, name, limit) {
    if (!limit) return [];
    const had = ((c.uses || {})[name] || {}).n || 0;
    return [[path(c.id, 'uses'), Object.assign({}, c.uses, { [name]: { per: limit.per, n: had + 1 } })]];
  }
  const spendTiming = (c, when) => {
    const key = { 준비: 'prep', 공격: 'atk' }[String(when || '').split('/')[0]];
    return key && meta().turn ? [[path(c.id, 'done', key), true]] : [];
  };
  const costWords = (c, pay) =>
    pay.idx
      .map(i => c.bank[i].v)
      .concat(Array(pay.extra).fill('초과'))
      .join(' · ') || '없음';
  async function useTalent(id, key) {
    const c = charOf(id);
    const t = talentsIn(c).find(one => (one.id || one.n) === key);
    if (!t) return;
    const why = whyNot(c, t);
    if (why && !(await A().askOk(`${why}. 그래도 《${t.n}》를 쓸까요?`, '쓰기', '그만'))) return;
    const modes = X().attackRead(t);
    if (modes.length) return startAim(c, talentAim(c, t, modes));
    const pay = payPick(c, t) || { idx: [], extra: 0 };
    A().setMany([...payOps(c, pay), ...useOps(c, t.n, X().limitOf(t)), ...spendTiming(c, t.t)]);
    log(`${c.name} — 《${t.n}》 (영력 ${costWords(c, pay)})`, {
      t: 'talent',
      name: c.name,
      img: c.img,
      tal: t,
      pay: pay.idx.map(i => c.bank[i].v).concat(Array(pay.extra).fill(0))
    });
  }
  function useItem(id, index) {
    const c = charOf(id);
    const item = c.items[+index];
    A().set(
      path(id, 'items'),
      c.items.map((one, i) => (i === +index ? Object.assign({}, one, { c: Math.max(0, one.c - 1) }) : one))
    );
    log(`${c.name} — ${item.n} 사용 (남은 수 ${item.c - 1})\n${item.fx || ''}`, {
      t: 'item',
      name: c.name,
      img: c.img,
      item: { n: item.n, fx: item.fx, left: item.c - 1 }
    });
  }
  function useFoeSkill(id, index) {
    const c = charOf(id);
    const one = c.atk[+index];
    const read = X().monAttack(one);
    A().setMany([...useOps(c, one.n, read.limit), ...spendTiming(c, read.when)]);
    log(`${c.name} — 《${one.n}》`, c.open === 'all' ? { t: 'foe', name: c.name, img: c.img, skill: one } : undefined);
  }
  function openGift(id, index) {
    const modal = A().openModal(
      `<div class="kgr-win small"><h3>어떤 눈으로 바꿀까요</h3><div class="kgr-row">${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="kgr-pick" data-v="${n}">${ART().die(n)}</button>`).join('')}</div></div>`
    );
    modal.addEventListener('click', e => {
      const pick = e.target.closest('[data-v]');
      if (!pick) return;
      const c = charOf(id);
      A().setMany([
        [path(id, 'bank'), c.bank.map((one, i) => (i === +index ? { v: +pick.dataset.v, used: false } : one))],
        [path(id, 'gift'), (+c.gift || 1) - 1 || null]
      ]);
      A().closeModal();
    });
  }

