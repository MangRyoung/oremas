  /* ── 조각 09_draw.js — 그리기: 패널 · 플롯 띠 · 토큰 ── */
  /* ----- 그리기 ----- */
  /* 12-01 망령 「변조도 단순 리스트업 해두니까 효과도 잘 모르겠고」: 걸린 상태이상마다 효과 글 · 회복 특기를 패널에 한 줄씩 */
  function henLineHtml(name) {
    const d = henOf(name);
    return `<div><b>${esc((d.icon || '') + ' ' + name)}</b> ${esc(d.fx || '효과 글이 없어요')}${d.cure ? ` <i>회복 《${esc(d.cure)}》</i>` : ''}</div>`;
  }
  /* 12-01 망령 「변조는 커서 올리면 효과 뜨게」: 카드 · 요약의 상태이상 칩 한 벌 — 커서를 올리면(누르면) 효과 글 · 회복 특기가 말풍선으로 뜬다(showHenTip) */
  function henChipHtml(name) {
    const d = henOf(name);
    const tip = `${d.fx || '효과 글이 없어요'}${d.cure ? ` — 회복 《${d.cure}》` : ''}`;
    return `<span class="sgb-meta sgb-hen" tabindex="0" data-hentip="${esc(tip)}">${d.icon || ''} ${esc(name)}</span>`;
  }
  function showHenTip(chip) {
    document.querySelectorAll('.sgb-tip').forEach(tip => tip.remove());
    if (!chip) return;
    const tip = document.createElement('div');
    tip.className = 'sgb-tip';
    tip.textContent = chip.dataset.hentip;
    document.body.appendChild(tip);
    const at = chip.getBoundingClientRect();
    const size = tip.getBoundingClientRect();
    tip.style.left = Math.max(6, Math.min(window.innerWidth - size.width - 6, at.left)) + 'px';
    tip.style.top = (at.top - size.height - 6 < 6 ? at.bottom + 6 : at.top - size.height - 6) + 'px';
  }
  let henTipOn = false;
  function watchHenTip() {
    if (henTipOn) return;
    henTipOn = true;
    const chipOf = e => (e.target.closest ? e.target.closest('.sgb-hen') : null);
    document.addEventListener('mouseover', e => showHenTip(chipOf(e)));
    document.addEventListener('focusin', e => showHenTip(chipOf(e)));
    document.addEventListener('click', e => showHenTip(chipOf(e)));
  }
  function panelHtml(c) {
    const E = canEdit(c.id);
    const boxes = FIELDS.map(
      f =>
        `<button type="button" class="sgb-life ${(c.life || {})[f] === false ? 'off' : ''}" ${E ? `data-life="${esc(c.id)}|${f}"` : 'disabled'}>${f}</button>`
    ).join('');
    const extra = Array.from({ length: +c.ex || 0 }, (_, i) => {
      const lost = i >= (+c.ex || 0) - (+c.exLost || 0);
      return `<button type="button" class="sgb-life ex ${lost ? 'off' : ''}" ${E ? `data-exlost="${esc(c.id)}|${i}"` : 'disabled'}>추가</button>`;
    }).join('');
    const hens = (c.hencho || [])
      .map((h, i) => {
        const d = henOf(h);
        return `<span class="sgb-hen" title="${esc(d.fx || '')}"><button type="button" data-heninfo="${esc(h)}">${esc(d.icon || '')} ${esc(h)}</button>${E ? `<button type="button" data-hdel="${esc(c.id)}|${i}" aria-label="상태이상 빼기">×</button>` : ''}</span>`;
      })
      .join('');
    const henAdd = E
      ? `<button type="button" class="sgb-item add" data-henpick="${esc(c.id)}" title="상태이상 걸기 — 효과를 보고 골라요">＋ 상태이상</button>`
      : '';
    const modAdd = E
      ? `<button type="button" class="sgb-item add" data-modpick="${esc(c.id)}" title="판정 보정 걸기 — 펌블 표 사이클 −1 · 감정 · 연출 수정">＋ 보정</button>`
      : '';
    const speed =
      E && phase() === 'open' && !c.bench
        ? `<select data-pos="${esc(c.id)}" title="플롯(속도 칸) 옮기기 — 인법 · 오의 효과로 공개 뒤에 옮길 때 (0 · 7 은 효과일 때만)"><option value="">대기</option>${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<option ${c.pos === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`
        : c.pos != null
          ? `<span class="sgb-spd">속도 ${c.pos}</span>`
          : '';
    const extraPos = extraList(c.extraPlot).length
      ? `<span class="sgb-spd" title="인법으로 더 정해 둔 플롯치">추가 ${esc(extraText(c.extraPlot))}</span>`
      : '';
    const items = withBasics(c.items)
      .map(
        (it, i) =>
          `<span class="sgb-item ${+it.c ? '' : 'none'}">${E && +it.c ? `<button type="button" class="sgb-itemuse" data-itemuse="${esc(c.id)}|${i}" title="누르면 하나 써요${ITEM_NOTES[it.n] ? ' — ' + ITEM_NOTES[it.n] : ''}">${esc(it.n)}</button>` : esc(it.n)} <b>${+it.c || 0}</b>${E ? `<button type="button" data-item="${esc(c.id)}|${i}|-1" aria-label="하나 쓰기">−</button><button type="button" data-item="${esc(c.id)}|${i}|1" aria-label="하나 더">＋</button>` : ''}</span>`
      )
      .join('');
    const itemAdd = E
      ? `<button type="button" class="sgb-item add" data-itemadd="${esc(c.id)}" title="닌자도구 · 프라이즈 얻기">＋ 소지품</button>`
      : '';
    const state = c.out
      ? `<span class="sgb-tag out">${c.dead ? '사망' : '탈락'}</span>`
      : c.bench
        ? '<span class="sgb-tag">전투 밖</span>'
        : phase() === 'plot' && ready(c.id)
          ? '<span class="sgb-tag ok">플롯 냄</span>'
          : sceneDone(c.id)
            ? '<span class="sgb-tag">장면 가짐</span>'
            : '';
    const henLines = (c.hencho || []).length ? `<div class="sgb-henfx">${[...new Set(c.hencho)].map(henLineHtml).join('')}</div>` : '';
    const fallBtn =
      (fallen(c) || c.lastStrike) && E
        ? `<button type="button" class="btn xs sgb-evade" data-fall="${esc(c.id)}">생명력 0 — ${c.lastStrike ? '최후의 일격 쓰기' : '행동불능 · 유언 · 최후의 일격'}</button>`
        : '';
    const cancelBtn = kind =>
      `<button type="button" class="btn xs ghost" data-hurtcancel="${esc(c.id)}|${kind}" title="걸린 대미지 취소 — 대신 받기 · 무효 효과 등">취소</button>`;
    const hurtBtn =
      +c.hurt && !c.out && E
        ? `<button type="button" class="btn xs sgb-evade" data-hurt="${esc(c.id)}">접근전 ${+c.hurt}점 — 굴리기</button>${cancelBtn('hurt')}`
        : '';
    const shot =
      c.shot && !c.out && (isGm() || mine(c.shot.by) || E)
        ? `${isGm() || mine(c.shot.by) ? `<button type="button" class="btn xs sgb-evade" data-shot="${esc(c.id)}">${shotKind(c)} ${+c.shot.n}점 — 분야 고르기</button>` : `<span class="sgb-tag">${shotKind(c)} ${+c.shot.n}점 대기</span>`}${cancelBtn('shot')}`
        : '';
    const selfHurt =
      E && !c.out
        ? `<button type="button" class="sgb-item add" data-selfhurt="${esc(c.id)}" title="스스로 대미지 받기 — 접근전 · 사격전">＋ 피해</button>`
        : '';
    const locks = (c.locks || []).length
      ? `<div class="sgb-locks">봉인 · ${c.locks.map(l => esc(l.what)).join(' · ')}${E ? ` <button type="button" data-hand="${esc(c.id)}" title="봉인한 것 바꾸기 · 풀기">고치기</button>` : ''}</div>`
      : '';
    const act = E && (!c.out || (c.fell && !c.dead)) ? `<button type="button" class="btn xs pri" data-act="${esc(c.id)}">행동</button>` : '';
    const hand = E
      ? `<button type="button" class="btn xs ghost" data-hand="${esc(c.id)}" title="손보기 — 속도 · 추가 생명력 · 코스트 · 봉인 · 얻은 정보${isGm() ? ' · 아는 오의 · 장면 가짐' : ''}을 판정 없이 고쳐요">✎ 손보기</button>`
      : '';
    const pend =
      c.pend && E
        ? `<span class="sgb-evwrap"><button type="button" class="btn xs sgb-evade" data-evade="${esc(c.id)}">회피 판정 《${esc(c.pend.skill)}》</button><label class="small" title="회피하는 쪽이 얹는 수정치 — 공격한 쪽이 넣은 회피 보정 · 전장 효과에 더해져요">내 수정 <input type="number" data-evademod="${esc(c.id)}" value="0" step="1"></label></span>`
        : '';
    const now = meta().ougiNow;
    const breaker =
      now && now.id !== c.id && E && !c.out && knows(now.id + '|' + now.n, c.id) && !(now.tried || {})[c.id]
        ? `<button type="button" class="btn xs sgb-evade" data-break="${esc(c.id)}">오의 파훼 《${esc(now.skill)}》</button>`
        : '';
    const peek = meta().peek;
    const peekBtn =
      peek && peek.id !== c.id && E && !c.out && !knows(peek.key, c.id) && !(peek.tried || {})[c.id]
        ? `<button type="button" class="btn xs sgb-evade" data-insight="${esc(c.id)}">간파 판정 《${esc(peek.skill)}》</button>`
        : '';
    const applyNow = now && now.id === c.id && E ? `<button type="button" class="btn xs pri" data-ougigo>오의 효과 적용</button>` : '';
    const gmBtn = isGm()
      ? `<button type="button" class="btn xs ghost" data-stagemod="${esc(c.id)}|1" title="연출 수정 — 이 닌자의 다음 판정에 +1">연출 ＋1</button>${+c.stageMod ? `<button type="button" class="btn xs ghost" data-stagemod="${esc(c.id)}|-1" aria-label="연출 수정 하나 빼기">−</button>` : ''}<button type="button" class="btn xs ghost" data-size="${esc(c.id)}" title="토큰 크기 — 누를 때마다 보통 → 대형 → 거대">${c.size || '크기'}</button><button type="button" class="btn xs ghost" data-cardshow="${esc(c.id)}" title="RP 화면 아래 닌자 카드 줄에 보일지 — 누를 때마다 기본(PC 는 모두 · NPC 는 GM) → 모두 → GM만 → 숨김">${CARD_LABEL[c.card || ''] || CARD_LABEL['']}</button><button type="button" class="btn xs ${c.bench ? 'pri' : 'ghost'}" data-bench="${esc(c.id)}" title="전투에 넣거나 빼기 — 전투 밖이면 플롯 · 속도 칸 · 공격 상대에서 빠져요(탈락과 달라요)">${c.bench ? '전투 참가' : '전투 제외'}</button><button type="button" class="btn xs ghost" data-out="${esc(c.id)}">${c.out ? '복귀' : '탈락'}</button><button type="button" class="btn xs ghost danger" data-rm="${esc(c.id)}" title="이 방에서 빼기">×</button>`
      : '';
    return `<div class="sgb-panel ${c.out || c.bench ? 'out' : ''} ${mine(c.id) ? 'mine' : ''} ${c.kind !== '닌자' ? 'npc' : ''}"><div class="sgb-ph"><span class="sgb-face" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}">${c.image ? '' : esc(initialOf(c))}</span><b>${esc(c.name)}</b>${state}<span class="sgb-sp"></span>${speed}${extraPos}${gmBtn}</div><div class="sgb-lifes">${boxes}${extra}</div><div class="sgb-hens">${hens}${henAdd}${modAdd}${selfHurt}${waveHtml(c)}${kindTagsHtml(c)}${recallHtml(c)}</div>${henLines}${locks}${emoHtml(c)}${infoHtml(c)}<div class="row sgb-actrow">${act}${hand}${pend}${hurtBtn}${shot}${fallBtn}${breaker}${peekBtn}${applyNow}</div><div class="sgb-items">${items}${itemAdd}</div></div>`;
  }
  /* 12-21 시노비 피드백 「추가플롯은 최대 1개만 추가되는데 여러개 할수도 있는거라서」: 숫자 단추는 누를 때마다 하나씩 더한다(같은 값도 여러 번) —
     고른 것은 칩으로 늘어놓고 × 로 하나씩 뺀다 */
  /* 12-21 「뭐가 어느 인법에 의한건지 텍스트」: 칩마다 메모 칸 — 공개 때 패널 · 공개 줄 · 표시 토큰에 같이 나온다 */
  function extraPlotHtml(c, done) {
    const picked = extraList(MY.extra[c.id]);
    const buttons = [1, 2, 3, 4, 5, 6]
      .map(
        n =>
          `<button type="button" class="sgb-pb" data-plotx="${esc(c.id)}|${n}" ${done ? 'disabled' : ''} aria-label="추가 플롯 ${n} 더하기">${n}</button>`
      )
      .join('');
    const chips = picked
      .map(
        (x, i) =>
          `<span class="sgb-hen sgb-xplot"><b>${x.n}</b><input type="text" maxlength="40" data-plotxnote="${esc(c.id)}|${i}" value="${esc(x.note)}" placeholder="어느 인법?" ${done ? 'disabled' : ''} aria-label="추가 플롯 ${x.n} — 어느 인법 때문인지">${done ? '' : `<button type="button" data-plotxdel="${esc(c.id)}|${i}" aria-label="추가 플롯 ${x.n} 빼기">×</button>`}</span>`
      )
      .join('');
    const list = picked.length
      ? `<div class="sgb-hens">${chips}</div>`
      : '<div class="sgb-note">누를 때마다 하나씩 더해요 (같은 값도 여러 번) — 칸마다 어느 인법 때문인지 적을 수 있어요</div>';
    const summary = picked.length ? ` ${picked.length}개 · ${esc(picked.map(x => x.n).join('·'))}` : '';
    return `<details class="sgb-mods" ${picked.length ? 'open' : ''}><summary title="그림자분신 · 나락처럼 플롯치를 더 정해 두는 인법 — 본 플롯과 함께 공개돼요">추가 플롯${summary}</summary>${buttons}${list}</details>`;
  }
  /* 추가 플롯 메모를 적는 중이면 플롯 줄은 다시 그리지 않는다(남이 플롯을 내서 화면이 다시 그려져도 적던 글이 날아가지 않게) */
  function drawPlotBar() {
    const box = ROOT.querySelector('.sgb-plots');
    const typing = document.activeElement;
    if (typing && typing.dataset && typing.dataset.plotxnote != null && box.contains(typing)) return;
    box.innerHTML = plotBarHtml();
  }
  function plotBarHtml() {
    const L = chars().filter(c => fighting(c) && plotter(c.id));
    if (phase() === 'end') return `<div class="sgb-note">라운드 끝 — 라운드 끝 효과를 처리하고 GM 이 「다음 라운드」를 눌러요.</div>`;
    if (phase() !== 'plot')
      return `<div class="sgb-note">플롯이 공개됐어요 — 속도가 높은 쪽부터 행동해요. 같은 칸은 동시 행동이에요. 내 행동은 왼쪽 칸에서 해요.</div>`;
    if (!L.length) return `<div class="sgb-note">${chars().length ? '플롯을 정할 내 닌자가 없어요 — 「자리」에서 내 닌자에 앉아 주세요.' : ''}</div>`;
    return L.map(c => {
      const done = ready(c.id);
      return `<div class="sgb-plot"><b>${esc(c.name)}</b>${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="sgb-pb ${+MY.plots[c.id] === n ? 'sel' : ''}" data-plot="${esc(c.id)}|${n}" ${done ? 'disabled' : ''}>${n}</button>`).join('')}${extraPlotHtml(c, done)}<button type="button" class="btn sm ${done ? 'ghost' : 'pri'}" data-plotgo="${esc(c.id)}">${done ? '다시 정하기' : '플롯 정하기'}</button><small class="muted">공개 전까지 나와 GM 만 봐요</small></div>`;
    }).join('');
  }
  /* 12-19 「라운드 종료 타이밍」: GM 단추는 차례대로 한꺼번에 공개 → 라운드 끝 → 다음 라운드 */
  const GM_STEP = {
    plot: `<button class="btn sm pri" data-reveal>한꺼번에 공개</button>`,
    open: `<button class="btn sm pri" data-rend title="이번 라운드 행동이 다 끝났으면 — 라운드 끝 처리(전장 · 맹독/기아 · 라운드 끝 효과)를 해요">라운드 끝</button>`,
    end: `<button class="btn sm pri" data-next>다음 라운드</button>`
  };
  /* 12-19 시노비 피드백 「오의 실험하다가 파훼 판정 기다리기로 막힌 상태」: 파훼를 기다리는 오의가 있으면 위 띠에 늘 보이고, GM 은 거기서 효과 적용 · 대기 취소를 할 수 있다 */
  function ougiWaitHtml() {
    const now = meta().ougiNow;
    if (!now) return '';
    const queued = (meta().ougiWait || []).length;
    const gm = isGm()
      ? `<button class="btn sm pri" data-ougigo title="아무도 파훼하지 않았으면 — 오의 효과를 적용해요">효과 적용</button><button class="btn sm ghost" data-ougidrop title="효과 없이 파훼 대기만 지워요(잘못 쓴 오의 등)">대기 취소</button>`
      : '';
    return `<span class="sgb-tag sgb-evade" title="오의 정보를 가진 닌자는 패널의 「오의 파훼」로 판정해요">⏳ ${esc(now.from)} 『${esc(now.n || '오의')}』 파훼 대기${queued ? ` · 뒤에 ${queued}개` : ''}</span>${gm}`;
  }
  const PHASE_TAG = { open: ['ok', '공개됨'], end: ['', '라운드 끝'] };
  function toolbarHtml() {
    const L = chars().filter(fighting);
    const n = L.filter(c => ready(c.id)).length;
    const gm = isGm()
      ? `<button class="btn sm" data-load>닌자 불러오기</button>${GM_STEP[phase()] || GM_STEP.end}<button class="btn sm ghost" data-end>전투 끝</button>`
      : '';
    const held = (meta().held || []).length;
    const heldBtn =
      held && isGm()
        ? `<button class="btn sm pri sgb-evade" data-heldgo title="같은 속도의 행동이 다 끝났으면 눌러요 — 미뤄 둔 대미지가 한꺼번에 들어가요">동시 행동 끝 · 대미지 ${held}건</button><button class="btn sm ghost" data-heldlist title="미뤄 둔 대미지를 한 건씩 보고 고치거나 빼요">목록</button>`
        : '';
    /* 12-01 19:21 망령 「도안 싸이클 장면을 차라리 오른쪽에 놓자」: 왼쪽에 라운드 · 전장 · 플롯, 오른쪽에 도안 · 사이클 · 장면(도안은 GM 에게만 보인다 — mainBarHtml) 그 뒤에 단추들 */
    const roundHtml = isGm()
      ? `<button type="button" class="sgb-round" data-roundpick title="라운드 번호 · 단계를 손으로 맞춰요">라운드 ${round()}</button>`
      : `<b class="sgb-round">라운드 ${round()}</b>`;
    return `${roundHtml}${fieldChipHtml()}${regChipHtml()}<span class="sgb-tag ${(PHASE_TAG[phase()] || [''])[0]}">${(PHASE_TAG[phase()] || [])[1] || `플롯 ${n} / ${L.length}`}</span><span class="sgb-sp"></span>${mainBarHtml()}<i class="sgb-brk"></i>${ougiWaitHtml()}${heldBtn}${window.OM_RP_UI.bsayToggleHtml()}${gm}`;
  }
  /* 토큰은 지우지 않고 자리만 옮긴다 — 그래야 대기선에서 속도 칸으로 걸어가는 것이 보인다 */
  /* 12-01 망령 「배틀 토큰 사이즈는 대형/거대 가 있으면」: 닌자마다 토큰 크기(sg.size) — 보이는 것만 · 룰은 그대로 */
  const TOKEN_SIZES = { 대형: { cls: 'szl', px: 100 }, 거대: { cls: 'szg', px: 132 } };
  const SIZE_ORDER = ['', '대형', '거대'];
  /* 16:31 망령 「토큰들이 좀 작으니까 대형을 기본 사이즈로 하고 거대를 대형 사이즈로」: 보통 72 · 대형 100 · 거대 132 */
  const sizeOf = c => TOKEN_SIZES[c.size] || { cls: '', px: 72 };
  /* 12-01 망령 「지형에 따라 배경이 바뀌면」 → 16:18 「반칸을 RP쪽의 스탠딩 대사 나오게」: 플롯 칸 뒤에 옅은 배경(만든 전장의 그림 → 없으면 RP 배경)과 전장 빛깔.
     스탠딩 · 대사는 배틀 대사창(rp_ui battleSay)이 플롯 칸 아래 절반(.sgb-saybox)에 띄운다 — 여기서 따로 그리지 않는다 */
  function drawStage(area) {
    let stage = area.querySelector('.sgb-stage');
    if (!stage) {
      stage = document.createElement('div');
      stage.className = 'sgb-stage';
      area.prepend(stage);
    }
    const image = fieldOf(fieldNow()).bg || ((A().ST.state.rp || {}).bg || {}).src || '';
    stage.style.backgroundImage = image ? `url('${cssu(image)}')` : '';
    area.dataset.field = fieldNow();
  }
  function placeTokens(area) {
    const L = chars().filter(c => !c.bench);
    const keep = new Set(L.map(c => c.id));
    area.querySelectorAll('.sgb-tk').forEach(t => {
      if (!keep.has(t.dataset.id)) t.remove();
    });
    const stack = {};
    const waiting = L.filter(c => c.pos == null);
    L.forEach(c => {
      let tk = area.querySelector(`.sgb-tk[data-id="${CSS.escape(c.id)}"]`);
      if (!tk) {
        tk = document.createElement('div');
        tk.dataset.id = c.id;
        area.appendChild(tk);
      }
      tk.title = c.name;
      tk.textContent = c.image ? '' : initialOf(c);
      tk.style.backgroundImage = c.image ? `url('${cssu(c.image)}')` : '';
      tk.className = `sgb-tk ${c.pos == null ? 'wait' : sizeOf(c).cls} ${c.out ? 'out' : ''} ${c.dead ? 'dead' : ''} ${c.kind !== '닌자' ? 'npc' : ''} ${mine(c.id) ? 'mine' : ''}`;
      if (c.pos == null) {
        tk.style.left = ((waiting.indexOf(c) + 0.5) / Math.max(waiting.length, 4)) * 100 + '%';
        tk.style.top = 'calc(100% - 58px)';
      } else {
        const top = stack[c.pos] || 40;
        stack[c.pos] = top + sizeOf(c).px + 8;
        tk.style.left = (c.pos + 0.5) * 12.5 + '%';
        tk.style.top = top + 'px';
      }
    });
    placeGhosts(area, L, stack);
    drawStage(area);
  }
  /* 12-20 망령 「추가 플롯 표시용 아이콘 토큰은 띄워두는게 어때? 지울 수도 있게」: 공개된 추가 플롯(extraPlot)마다 그 속도 칸에 흐린 표시 토큰 —
     표시일 뿐(간격 · 동시 행동은 본 토큰만 센다). 다루는 사람(본인 · GM)에게는 × 로 지우기 */
  function placeGhosts(area, L, stack) {
    const want = L.filter(c => !c.out).flatMap(c => extraList(c.extraPlot).map((x, i) => ({ c, n: x.n, note: x.note, key: c.id + '|' + i })));
    const keep = new Set(want.map(g => g.key));
    area.querySelectorAll('.sgb-ghost').forEach(g => keep.has(g.dataset.ghost) || g.remove());
    want.forEach(({ c, n, note, key }) => {
      let g = [...area.querySelectorAll('.sgb-ghost')].find(x => x.dataset.ghost === key);
      if (!g) {
        g = document.createElement('div');
        g.dataset.ghost = key;
        area.appendChild(g);
      }
      g.className = `sgb-ghost ${mine(c.id) ? 'mine' : ''}`;
      g.title = `${c.name} — 추가 플롯 ${n}${note ? ' · ' + note : ''}`;
      g.style.backgroundImage = c.image ? `url('${cssu(c.image)}')` : '';
      g.innerHTML = `${c.image ? '' : esc(initialOf(c))}${note ? `<span class="sgb-ghostnote">${esc(note)}</span>` : ''}${canEdit(c.id) ? `<button type="button" data-ghostdel="${esc(key)}" aria-label="추가 플롯 표시 지우기">×</button>` : ''}`;
      const top = stack[n] || 40;
      stack[n] = top + 56;
      g.style.left = (n + 0.5) * 12.5 + '%';
      g.style.top = top + 'px';
    });
  }
  /* 12-01 망령 「조우 가시성을 올려줄 요소」 → 16:16 「안한거 다 해봐」: 간격 자 — 내 닌자의 공격 인법 · 상대를 고르는 오의(16:30 「오의가 안나오는 듯」)가 닿는 속도 칸을 간격마다 띠 하나로(대기 띠 바로 위).
     내가 다루는 닌자의 것만 그린다(인법은 시트에서 읽으므로 남의 것은 애초에 안 나온다) */
  function rulerHtml(c) {
    const byRange = {};
    ((sheetOf(c.id) || {}).ninpo || [])
      .filter(n => n.type === '공격' && rangeOf(n, c) != null)
      .forEach(n => (byRange[rangeOf(n, c)] = (byRange[rangeOf(n, c)] || []).concat(n.n)));
    ((sheetOf(c.id) || {}).ougi || [])
      .filter(o => (OUGI_FX[o.fx] || {}).target)
      .forEach(o => (byRange[ougiRange(o)] = (byRange[ougiRange(o)] || []).concat(`『${o.n}』`)));
    const reach = range => chars().filter(t => t.id !== c.id && fighting(t) && t.pos != null && Math.abs(t.pos - c.pos) <= range);
    return Object.keys(byRange)
      .map(Number)
      .sort((a, b) => a - b)
      .map(range => {
        const from = Math.max(0, c.pos - range);
        const to = Math.min(7, c.pos + range);
        const names = reach(range).map(t => t.name);
        return `<div class="sgb-rule" style="margin-left:${from * 12.5}%;width:${(to - from + 1) * 12.5}%" title="간격 ${range} — ${esc(byRange[range].join(' · '))} / 닿는 상대: ${esc(names.join(' · ') || '없음')}"><b>간격 ${range}</b><span>${esc(byRange[range].join(' · '))}</span><i>${names.length}명</i></div>`;
      })
      .join('');
  }
  function placeRuler(area, now) {
    let ruler = area.querySelector('.sgb-ruler');
    if (!ruler) {
      ruler = document.createElement('div');
      ruler.className = 'sgb-ruler';
      area.appendChild(ruler);
    }
    const html = now && canEdit(now.id) && phase() === 'open' && now.pos != null && !now.out ? rulerHtml(now) : '';
    if (ruler.innerHTML !== html) ruler.innerHTML = html;
  }
  /* 12-01 16:55 망령 「포켓몬 쪽 처럼 화자 기능이 있어야 GM이 RP하기 편할 것」: 위 띠 아래에 배틀 화자 줄(rp_ui bspkHtml — 화자 칩 · 인물 추가 · 스탠딩 크기)을 그대로. GM 만.
     내용이 같으면 다시 그리지 않는다(펼친 창 · 고르던 것이 안 날아가게) */
  function drawSpeakers() {
    const slot = ROOT.querySelector('.sgb-spk');
    const html = isGm() ? window.OM_RP_UI.bspkHtml() : '';
    if (slot.dataset.html !== html) {
      slot.dataset.html = html;
      slot.innerHTML = html;
    }
    window.OM_RP_UI.bspkBind(ROOT);
  }
  let ROOT = null;
  /* 12-13 (웹툴 피드백) 「재굴림 확인 창이 다른 탭으로 이동해야 표시되거나, 넘기기를 눌러도 다른 탭으로 이동해야 사라지네요」:
     다시 굴림 카드 · 되돌림 청 받기는 플롯 화면이 없어도 돈다 — 웹툴이 탭마다 다시 그릴 때 부르는 watchAsks(app.js renderScene) 하나로 */
  function watchAsks() {
    drawReroll();
    watchRedo();
    watchPlots();
  }
  function draw() {
    drawRpBar();
    watchAsks();
    if (!ROOT || !ROOT.isConnected) return;
    const L = chars();
    ROOT.querySelector('.sgb-bar').innerHTML = toolbarHtml();
    drawSpeakers();
    const now = sideChar(L);
    drawSide(now);
    ROOT.querySelector('.sgb-row').innerHTML = L.map(c => miniHtml(c, now && now.id)).join('');
    drawPlotBar();
    placeTokens(ROOT.querySelector('.sgb-area'));
    placeRuler(ROOT.querySelector('.sgb-area'), now);
    effects(L);
    askShots(L);
    loadSheets();
  }
