  /* ── 조각 12_settle.js — 정산: 영문체크 · 소재 · 경험치를 시트로 ── */
  const MARK_FULL = 22;
  const priceOf = name => +(String(name).match(/(\d+)\s*G/) || [])[1] || 0;
  /* 소재표는 2d 로 읽는다 */
  function rollLoot(foe) {
    const eyes = sumOf(rollDice(2));
    const row = (foe.loot || []).find(one => eyes >= one.lo && eyes <= one.hi);
    return row && row.n !== '없음' ? { n: row.n, g: priceOf(row.n), eyes } : { n: '없음', g: 0, eyes };
  }
  function settleSum(form) {
    const foes = tally().foes || [];
    const common = (form.goal ? 50 : 0) + (form.boss ? 50 : 0) + foes.reduce((n, foe) => n + foe.lv, 0) + form.laws * 10 + form.bonus;
    const pcs = chars().filter(c => !c.foe);
    const sale = form.mats.filter(mat => mat.sell).reduce((n, mat) => n + mat.g, 0) + form.gold;
    return { pcs, common, each: pcs.length ? Math.floor(sale / pcs.length) : 0 };
  }
  /* 지우는 감정은 첫 번째를 뺀 나머지 */
  const lostFeels = c => Math.max(0, feelsOf(c).length - 1);
  function settleView(form) {
    const { pcs, common, each } = settleSum(form);
    const number = (key, label, unit) =>
      `<label><small>${label}</small><input type="number" data-k="${key}" value="${form[key]}"><i>${unit}</i></label>`;
    const check = (key, label) =>
      `<label class="chk"><input type="checkbox" data-k="${key}" ${form[key] ? 'checked' : ''}>${label}<i>+50</i></label>`;
    const foes = (tally().foes || [])
      .map(
        (foe, i) =>
          `<li><b>${esc(foe.n)}</b><span>레벨 ${foe.lv}</span>${(foe.loot || []).length ? `<button type="button" class="btn xs" data-loot="${i}">소재 굴리기</button>` : ''}</li>`
      )
      .join('');
    const mats = form.mats
      .map(
        (mat, i) =>
          `<li><label><input type="checkbox" data-mat="${i}" ${mat.sell ? 'checked' : ''}>팔기</label><b>${esc(mat.n)}</b><span>${mat.g ? `${mat.g}G` : ''}</span></li>`
      )
      .join('');
    const rows = pcs
      .map(c => {
        const mark = markOf(c);
        const need =
          mark < 0
            ? form.checked[c.id] == null
              ? `<button type="button" class="btn xs pri" data-mark="${esc(c.id)}">영문체크 ${Math.min(4, Math.ceil(feelsOf(c).length / 2))}d</button>`
              : `<em>영문체크 +${form.checked[c.id]}</em>`
            : '';
        const price =
          mark < 0 && form.checked[c.id] != null && mark + form.checked[c.id] < 0
            ? form.price[c.id]
              ? `<em class="bad">${esc(form.price[c.id][2])}</em>`
              : `<button type="button" class="btn xs" data-price="${esc(c.id)}">대가 굴리기</button>`
            : '';
        return `<li>${ART().ring(Object.assign({}, c, { hp: hpOf(c), mark }))}<div><b>${esc(c.name)}</b><small>영문 ${mark} ${need}${price}</small></div><strong>+${common + lostFeels(c) * 2}<i>경험치</i></strong><strong>+${each}<i>G</i></strong></li>`;
      })
      .join('');
    return `<h3>정산</h3><div class="kgr-settle"><section><small>이번 시나리오</small><div class="kgr-form">${check('goal', '목적 달성')}${check('boss', '아라미타마 단편')}${number('laws', '법칙장해', '개')}${number('bonus', '보너스', '점')}${number('gold', '더 나눌 돈', 'G')}${number('kushi', '쿠시미타마', '개')}</div>${foes ? `<small>쓰러뜨린 모노노케</small><ul class="kgr-foes">${foes}</ul>` : ''}${mats ? `<small>얻은 소재</small><ul class="kgr-foes">${mats}</ul>` : ''}</section><section><small>한 사람마다</small><ul class="kgr-shares">${rows}</ul></section></div><p class="kgr-hint">시트에 적으면 경험치 · 돈 · 쿠시미타마가 더해지고, 영문은 ${MARK_FULL}까지 돌아오고, 감정은 첫 번째만 남아요.</p><div class="kgr-foot"><button class="btn ghost" data-x>닫기</button><button class="btn pri" data-go>시트에 적기</button></div>`;
  }
  function openSettle() {
    const form = { goal: true, boss: false, laws: tally().laws || 0, bonus: 0, gold: 0, kushi: 0, mats: [], checked: {}, price: {} };
    const modal = A().openModal('<div class="kgr-win wide"></div>');
    const box = modal.querySelector('.kgr-win');
    const draw = () => (box.innerHTML = settleView(form));
    box.addEventListener('change', e => {
      const { k, mat } = e.target.dataset;
      if (k) form[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value || 0;
      if (k === 'boss') form.kushi = form.boss ? 1 : 0;
      if (mat != null) form.mats[+mat].sell = e.target.checked;
      setTimeout(draw, 150);
    });
    box.addEventListener('click', e => {
      const hit = name => (e.target.closest(`[data-${name}]`) || { dataset: {} }).dataset[name];
      if (hit('x') != null) return A().closeModal();
      if (hit('loot') != null) {
        const foe = tally().foes[+hit('loot')];
        const got = rollLoot(foe);
        if (got.g || got.n !== '없음') form.mats.push(Object.assign(got, { sell: true }));
        log(`${foe.n}의 소재 (2d ${got.eyes}) — ${got.n}`);
      } else if (hit('mark')) markCheck(charOf(hit('mark')), form);
      else if (hit('price')) form.price[hit('price')] = payPrice(charOf(hit('price')));
      else if (hit('go') != null) return saveSettle(form);
      else return;
      draw();
    });
    draw();
  }
  function markCheck(c, form) {
    const dice = rollDice(Math.min(4, Math.ceil(feelsOf(c).length / 2)) || 0);
    form.checked[c.id] = sumOf(dice);
    log(`${c.name} — 영문체크 ${dice.length}d = ${sumOf(dice)} (영문 ${markOf(c)} → ${markOf(c) + sumOf(dice)})`);
  }
  function payPrice(c) {
    const table = X().DB.tables.find(one => one.n === '영문소비의 대가');
    const eyes = rollDie();
    const row = table.rows.find(one => eyes >= one[0] && eyes <= one[1]);
    log(`${c.name} — 영문소비의 대가 ${eyes}: ${row[2]}\n${row[3]}`, { t: 'price', name: c.name, img: c.img, eyes, n: row[2], text: row[3] });
    return row;
  }
  async function saveSettle(form) {
    const { pcs, common, each } = settleSum(form);
    if (!(await A().askOk(`${pcs.length}명의 시트에 경험치와 돈을 적을까요?`, '적기', '그만'))) return;
    const ops = [];
    try {
      for (const c of pcs) {
        const gain = common + lostFeels(c) * 2;
        const price = form.price[c.id];
        const full = price && price[0] <= 4 ? markOf(c) + (form.checked[c.id] || 0) : MARK_FULL;
        await writeBack(c.id, sheet => {
          keepState(sheet, c);
          Object.assign(sheet, {
            xp: (+sheet.xp || 0) + gain,
            money: (+sheet.money || 0) + each,
            kushi: (+sheet.kushi || 0) + form.kushi,
            mark: full,
            hp: null,
            feel: feelsOf(c).slice(0, 1)
          });
        });
        ops.push([path(c.id, 'mark'), full], [path(c.id, 'feel'), feelsOf(c).slice(0, 1)]);
      }
    } catch (error) {
      if (ops.length) A().setMany(ops);
      return A().toast('시트에 적다가 멈췄어요: ' + error.message);
    }
    A().closeModal();
    A().setMany([...ops, [at('tally'), null], [at('scene'), null]]);
    log(`정산 — ${pcs.map(c => `${c.name} 경험치 +${common + lostFeels(c) * 2}`).join(' · ')}${each ? ` · 저마다 ${each}G` : ''}`, {
      t: 'settle',
      rows: pcs.map(c => ({ name: c.name, img: c.img, xp: common + lostFeels(c) * 2, g: each, kushi: form.kushi }))
    });
  }

