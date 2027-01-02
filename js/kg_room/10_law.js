  /* ── 조각 10_law.js — 법칙장해: 감지 → 돌파 · 소거 ── */
  /* battle.kg.law = {id(자료집 번호), stage('sense' | 'choose' | 'erase'), seen(0 모름 · 1 소거법만 · 2 전부), tries{사람: {total, win}}} */
  const lawNow = () => {
    const law = meta().law;
    return law ? Object.assign({ tries: {} }, law, { row: X().find('hazards', law.id) || {} }) : null;
  };
  const inScene = () => {
    const pcs = chars().filter(c => !c.foe);
    const here = (meta().scene || {}).in || {};
    return pcs.some(c => here[c.id]) ? pcs.filter(c => here[c.id]) : pcs;
  };
  const senseGoals = row => (String(row.det).match(/\d+/g) || []).map(Number);
  const eraseRule = row => {
    const found = String(row.era).match(/【(.+?)】\s*(\d+)/);
    return found ? { stat: found[1], goal: +found[2] } : null;
  };
  const needCount = row => (row.need === '전원' ? inScene().length : parseInt(row.need, 10) || 1);
  function openLaw() {
    if (meta().law) return A().toast('이미 법칙장해가 놓여 있어요. 먼저 끝내거나 거둬 주세요');
    const rows = X()
      .DB.hazards.map(
        row =>
          `<button type="button" class="kgr-law" data-id="${esc(row.id)}"><b>${esc(row.n)}</b><em>강도 ${esc(row.pow)}</em><span>${esc(row.d)}</span><small>감지 ${esc(row.det)} · 소거 ${esc(row.era)} (${esc(row.need)}) · 데미지 ${esc(row.dmg)}</small></button>`
      )
      .join('');
    const modal = A().openModal(
      `<div class="kgr-win"><h3>법칙장해 놓기</h3><input type="search" class="kgr-text" placeholder="이름 · 설명으로 찾기" aria-label="찾기"><div class="kgr-laws">${rows}</div><div class="kgr-foot"><button class="btn ghost" data-x>닫기</button></div></div>`
    );
    modal.querySelector('input').oninput = e => {
      const word = e.target.value.trim();
      modal.querySelectorAll('.kgr-law').forEach(row => (row.hidden = !!word && !row.textContent.includes(word)));
    };
    modal.querySelector('.kgr-laws').onclick = e => {
      const pick = e.target.closest('.kgr-law');
      if (!pick) return;
      const row = X().find('hazards', pick.dataset.id);
      const open = !senseGoals(row).length;
      A().closeModal();
      A().set(at('law'), { id: row.id, stage: open ? 'choose' : 'sense', seen: open ? 2 : 0 });
      log(open ? `법칙장해 「${row.n}」` : '기이한 일그러짐이 느껴져요 — 법칙장해를 감지해 보세요');
    };
  }
  const lawFact = (label, text) => `<div><small>${label}</small><b>${esc(text)}</b></div>`;
  function lawHtml() {
    const law = lawNow();
    if (!law) return '';
    const { row, stage, tries } = law;
    const seen = isGm() ? 2 : law.seen || 0;
    const erase = eraseRule(row);
    const facts = seen ? [lawFact('소거', row.era), lawFact('필요 인원', row.need)] : [];
    if (seen > 1) facts.unshift(lawFact('강도', row.pow));
    if (seen > 1)
      facts.push(
        lawFact('특수데미지', row.dmg),
        lawFact('패널티', row.pen),
        lawFact('대상', row.tg),
        lawFact('얻는 것', row.ea),
        lawFact('술자', row.eb)
      );
    const people = inScene()
      .map(c => {
        const done = tries[c.id];
        const ask =
          !done && canEdit(c.id) && stage !== 'choose'
            ? button(stage === 'sense' ? '감지' : `${erase ? erase.stat : ''} 판정`, ['lawroll', c.id], 'btn xs pri')
            : '';
        return `<li class="${done ? (done.win ? 'win' : 'lose') : ''}">${ART().ring(Object.assign({}, c, { hp: hpOf(c), markMax: 0 }))}<span>${esc(c.name)}</span>${done ? `<b>${done.total}</b>` : ask}</li>`;
      })
      .join('');
    const wins = Object.values(tries).filter(one => one.win).length;
    const gm = isGm()
      ? {
          sense: button('감지 마치기', ['lawstep'], 'btn sm pri'),
          choose: button('돌파', ['lawbreak'], 'btn sm pri') + (erase ? button('소거', ['lawerase'], 'btn sm') : ''),
          erase: button(`소거 마치기 (${wins}/${needCount(row)})`, ['lawstep'], 'btn sm pri')
        }[stage] + button('거두기', ['lawoff'], 'btn sm ghost')
      : '';
    const hint = {
      sense: '행운으로 감지해요. 한 명만 성공해도 모두가 알아요',
      choose: '다 같이 돌파할지 소거할지 정해요',
      erase: `${needCount(row)}명이 성공해야 지워져요`
    }[stage];
    return `<div class="kgr-lawbox"><div class="kgr-lawh">${ART().seal(row.n || '법칙장해')}<div><small>법칙장해</small><b>${seen > 1 ? esc(row.n) : '정체를 알 수 없는 일그러짐'}</b><span>${seen > 1 ? esc(row.d) : hint}</span></div></div>${facts.length ? `<div class="kgr-facts">${facts.join('')}</div>` : ''}<ul>${people}</ul><footer><small>${seen > 1 ? hint : ''}</small><span class="kgr-sp"></span>${gm}</footer></div>`;
  }

  /* ----- 판정과 결말 ----- */
  function lawRoll(id) {
    const { stage, row } = lawNow();
    if (stage === 'sense') return openJudge(id, { key: 'd:감지', label: '법칙장해 감지', tag: 'law' });
    const rule = eraseRule(row);
    const short = Math.max(0, needCount(row) - inScene().length);
    return openJudge(id, { key: 's:' + rule.stat, label: '법칙장해 소거', goal: rule.goal + short * 2, tag: 'law' });
  }
  /* 꼬리표가 붙은 굴림의 뒷일 (03_roll settleRoll 이 부른다) */
  function tagDone(c, roll, read) {
    if (roll.tag === 'enter') return read.win && A().set(at('scene', 'in', c.id), true);
    const law = roll.tag === 'law' && lawNow();
    if (!law) return;
    const [low] = senseGoals(law.row);
    const win = law.stage === 'sense' ? read.crit || (!read.fumble && read.total >= low) : read.win;
    return A().set(at('law', 'tries', c.id), { total: read.total, win, crit: read.crit || null });
  }
  function lawStep() {
    const law = lawNow();
    const done = Object.values(law.tries);
    if (law.stage === 'erase') return lawEnd(done.filter(one => one.win).length >= needCount(law.row) ? 'erased' : 'failed');
    if (!done.some(one => one.win)) return lawEnd('unseen');
    const high = senseGoals(law.row)[1] || 0;
    const seen = done.some(one => one.win && (one.crit || one.total >= high)) ? 2 : 1;
    A().setMany([
      [at('law', 'stage'), 'choose'],
      [at('law', 'seen'), seen],
      [at('law', 'tries'), null]
    ]);
    return log(seen > 1 ? `법칙장해를 간파했어요 — 「${law.row.n}」` : '법칙장해를 지우는 법을 알아냈어요');
  }
  /* 「【영문】을 [강도]+2만큼」 · 「【생명력】이 20」 · 「영력 2개를 임의의 눈으로」처럼 수로 읽히는 이득만 바로 적용한다 */
  function lawGift(row, c) {
    const text = String(row.ea);
    const power = +row.pow || 0;
    const mark = text.match(/【영문】을.*?\[강도\]\s*(?:([+×-])\s*(\d+))?/);
    if (mark) return { mark: Math.max(0, mark[1] === '×' ? power * +mark[2] : power + (+((mark[1] || '+') + (mark[2] || 0)) || 0)) };
    if (/【생명력】.*최대치/.test(text)) return { hp: c.hpMax };
    const heal = text.match(/【생명력】이\s*(\d+)/);
    if (heal) return { hp: +heal[1] };
    const wild = text.match(/\[영력\]\s*(\d+)개를 임의의 눈/);
    return wild ? { gift: +wild[1] } : {};
  }
  /* 특수데미지 글 → 굴린 값. 「4d」 · 「20(장갑무효)」 · 「강도+2d」 · 「강도d」 */
  function lawDamage(row) {
    const text = String(row.dmg);
    const power = +row.pow || 0;
    const dice = text.match(/(\d+|강도)d/);
    const flat = /강도\+/.test(text) ? power : dice ? 0 : parseInt(text, 10) || 0;
    const faces = dice ? rollDice(dice[1] === '강도' ? power : +dice[1]) : [];
    return { n: sumOf(faces) + flat, faces, pierce: /장갑무효/.test(text), heal: /회복/.test(text) };
  }
  const LAW_END = {
    broken: { word: '돌파', gain: true, mark: 5, hurt: true, caster: true },
    erased: { word: '소거', gain: true, mark: 0, hurt: false, caster: false },
    failed: { word: '소거 실패', gain: false, mark: 0, hurt: true, caster: true },
    unseen: { word: '감지 실패', gain: false, mark: 0, hurt: true, caster: true }
  };
  function lawEnd(how) {
    const { row } = lawNow();
    const end = LAW_END[how];
    const hurt = end.hurt ? lawDamage(row) : { n: 0, faces: [] };
    const hurtAll = how !== 'failed' || !/참가/.test(row.tg);
    const tried = lawNow().tries;
    const ops = inScene().flatMap(c => {
      const gift = end.gain ? lawGift(row, c) : {};
      const taken = (hurtAll || tried[c.id]) && hurt.n ? (hurt.heal ? -hurt.n : Math.max(0, hurt.n - (hurt.pierce ? 0 : c.val.장갑 || 0))) : 0;
      const hp = clamp(hpOf(c) + (gift.hp || 0), 0, c.hpMax);
      const mark = Math.min(c.markMax, markOf(c) + end.mark + (gift.mark || 0));
      return [
        ...hpOps(c, clamp(hp - taken, 0, c.hpMax)),
        [path(c.id, 'mark'), mark],
        ...(gift.gift ? [[path(c.id, 'gift'), (+c.gift || 0) + gift.gift]] : [])
      ];
    });
    A().setMany([...ops, [at('law'), null], [at('tally', 'laws'), (tally().laws || 0) + 1]]);
    const words = [
      end.mark ? `영문 ${end.mark} 회복` : '',
      end.gain && row.ea !== '없음' ? row.ea : '',
      hurt.n ? `특수${hurt.heal ? '회복' : '데미지'} ${hurt.n}${hurt.pierce ? ' (장갑 무시)' : ''}` : '',
      end.hurt && row.pen !== '없음' ? `패널티 ${row.pen}` : '',
      end.caster ? `술자: ${row.eb}` : ''
    ].filter(Boolean);
    log(`법칙장해 「${row.n}」 ${end.word}\n${words.join('\n')}`, {
      t: 'law',
      n: row.n,
      word: end.word,
      good: how === 'erased' || how === 'broken',
      faces: hurt.faces,
      lines: words
    });
  }

