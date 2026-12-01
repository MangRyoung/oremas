  /* ── 조각 09_draw.js — 그리기: 패널 · 플롯 띠 · 토큰 ── */
  /* ----- 그리기 ----- */
  /* 12-01 망령 「변조도 단순 리스트업 해두니까 효과도 잘 모르겠고」: 걸린 변조마다 효과 글 · 회복 특기를 패널에 한 줄씩 */
  function henLineHtml(name) {
    const d = henOf(name);
    return `<div><b>${esc((d.icon || '') + ' ' + name)}</b> ${esc(d.fx || '효과 글이 없어요')}${d.cure ? ` <i>회복 《${esc(d.cure)}》</i>` : ''}</div>`;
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
        return `<span class="sgb-hen" title="${esc(d.fx || '')}"><button type="button" data-heninfo="${esc(h)}">${esc(d.icon || '')} ${esc(h)}</button>${E ? `<button type="button" data-hdel="${esc(c.id)}|${i}" aria-label="변조 빼기">×</button>` : ''}</span>`;
      })
      .join('');
    const henAdd = E
      ? `<select data-hadd="${esc(c.id)}"><option value="">＋ 변조</option><option value="@변조표">🎲 변조표 굴리기</option><option value="@전국변조표">🎲 전국변조표 굴리기</option>${(meta().hen || []).map(h => `<option value="${esc(h.n)}">${esc(h.icon + ' ' + h.n)}</option>`).join('')}</select>`
      : '';
    const speed =
      isGm() && phase() === 'open'
        ? `<select data-pos="${esc(c.id)}" title="속도 칸 옮기기 (0 · 7 은 인법 · 오의 효과일 때)"><option value="">대기</option>${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<option ${c.pos === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`
        : c.pos != null
          ? `<span class="sgb-spd">속도 ${c.pos}</span>`
          : '';
    const items = (c.items || [])
      .map(
        (it, i) =>
          `<span class="sgb-item">${esc(it.n)} <b>${+it.c || 0}</b>${E ? `<button type="button" data-item="${esc(c.id)}|${i}|-1" aria-label="하나 쓰기">−</button><button type="button" data-item="${esc(c.id)}|${i}|1" aria-label="하나 더">＋</button>` : ''}</span>`
      )
      .join('');
    const itemAdd = E
      ? `<button type="button" class="sgb-item add" data-itemadd="${esc(c.id)}" title="닌자도구 · 프라이즈 얻기">＋ 소지품</button>`
      : '';
    const state = c.out
      ? '<span class="sgb-tag out">탈락</span>'
      : phase() === 'plot' && ready(c.id)
        ? '<span class="sgb-tag ok">플롯 냄</span>'
        : sceneDone(c.id)
          ? '<span class="sgb-tag">장면 가짐</span>'
          : '';
    const henLines = (c.hencho || []).length ? `<div class="sgb-henfx">${[...new Set(c.hencho)].map(henLineHtml).join('')}</div>` : '';
    const shot =
      c.shot && !c.out && (isGm() || mine(c.shot.by))
        ? `<button type="button" class="btn xs sgb-evade" data-shot="${esc(c.id)}">사격전 ${+c.shot.n}점 — 분야 고르기</button>`
        : '';
    const locks = (c.locks || []).length ? `<div class="sgb-locks">봉인 · ${c.locks.map(l => esc(l.what)).join(' · ')}</div>` : '';
    const act = E && !c.out ? `<button type="button" class="btn xs pri" data-act="${esc(c.id)}">행동</button>` : '';
    const pend =
      c.pend && E ? `<button type="button" class="btn xs sgb-evade" data-evade="${esc(c.id)}">회피 판정 《${esc(c.pend.skill)}》</button>` : '';
    const now = meta().ougiNow;
    const breaker =
      now && now.id !== c.id && E && !c.out && knows(now.id + '|' + now.n, c.id)
        ? `<button type="button" class="btn xs sgb-evade" data-break="${esc(c.id)}">오의 깨기 《${esc(now.skill)}》</button>`
        : '';
    const peek = meta().peek;
    const peekBtn =
      peek && peek.id !== c.id && E && !c.out && !knows(peek.key, c.id) && !(peek.tried || {})[c.id]
        ? `<button type="button" class="btn xs sgb-evade" data-insight="${esc(c.id)}">간파 판정 《${esc(peek.skill)}》</button>`
        : '';
    const applyNow = now && now.id === c.id && E ? `<button type="button" class="btn xs pri" data-ougigo>오의 효과 적용</button>` : '';
    const gmBtn = isGm()
      ? `<button type="button" class="btn xs ghost" data-stagemod="${esc(c.id)}|1" title="연출 수정 — 이 닌자의 다음 판정에 +1">연출 ＋1</button>${+c.stageMod ? `<button type="button" class="btn xs ghost" data-stagemod="${esc(c.id)}|-1" aria-label="연출 수정 하나 빼기">−</button>` : ''}<button type="button" class="btn xs ghost" data-out="${esc(c.id)}">${c.out ? '복귀' : '탈락'}</button><button type="button" class="btn xs ghost danger" data-rm="${esc(c.id)}" title="이 방에서 빼기">×</button>`
      : '';
    return `<div class="sgb-panel ${c.out ? 'out' : ''} ${mine(c.id) ? 'mine' : ''} ${c.kind !== '닌자' ? 'npc' : ''}"><div class="sgb-ph"><span class="sgb-face" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}"></span><b>${esc(c.name)}</b>${state}<span class="sgb-sp"></span>${speed}${gmBtn}</div><div class="sgb-lifes">${boxes}${extra}</div><div class="sgb-hens">${hens}${henAdd}</div>${henLines}${locks}${emoHtml(c)}${infoHtml(c)}<div class="row sgb-actrow">${act}${pend}${shot}${breaker}${peekBtn}${applyNow}</div><div class="sgb-items">${items}${itemAdd}</div></div>`;
  }
  function plotBarHtml() {
    const L = chars().filter(c => !c.out && plotter(c.id));
    if (phase() !== 'plot') return `<div class="sgb-note">플롯이 공개됐어요 — 속도가 높은 쪽부터 행동해요. 같은 칸은 동시 행동이에요.</div>`;
    if (!L.length) return `<div class="sgb-note">${chars().length ? '플롯을 정할 내 닌자가 없어요 — 「자리」에서 내 닌자에 앉아 주세요.' : ''}</div>`;
    return L.map(c => {
      const done = ready(c.id);
      return `<div class="sgb-plot"><b>${esc(c.name)}</b>${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="sgb-pb ${+MY.plots[c.id] === n ? 'sel' : ''}" data-plot="${esc(c.id)}|${n}" ${done ? 'disabled' : ''}>${n}</button>`).join('')}<button type="button" class="btn sm ${done ? 'ghost' : 'pri'}" data-plotgo="${esc(c.id)}">${done ? '다시 정하기' : '플롯 정하기'}</button><small class="muted">공개 전까지 나와 GM 만 봐요</small></div>`;
    }).join('');
  }
  function toolbarHtml() {
    const L = chars().filter(c => !c.out);
    const n = L.filter(c => ready(c.id)).length;
    const gm = isGm()
      ? `<button class="btn sm" data-load>닌자 불러오기</button>${phase() === 'plot' ? `<button class="btn sm pri" data-reveal>한꺼번에 공개</button>` : `<button class="btn sm pri" data-next>다음 라운드</button>`}<label class="sgb-many" title="켜면 오의를 보는 것만으로는 정보를 못 얻고, 간파 판정에 성공해야 얻어요"><input type="checkbox" data-insightmode ${meta().insight ? 'checked' : ''}> 오의는 간파 판정으로</label><button class="btn sm ghost" data-end>전투 끝</button>`
      : '';
    const field = isGm()
      ? `<select data-field title="전장">${BATTLEFIELDS.map(f => `<option ${f === (meta().field || '평지') ? 'selected' : ''}>${f}</option>`).join('')}</select>`
      : `<span class="sgb-tag">전장 · ${esc(meta().field || '평지')}</span>`;
    const fieldNote =
      (meta().field || '평지') !== '평지' ? `<span class="sgb-tag" title="전투 중에만 들어요">${esc(FIELD_FX[meta().field].note)}</span>` : '';
    return `${mainBarHtml()}${isGm() ? '' : '<i class="sgb-brk"></i>'}<b class="sgb-round">라운드 ${round()}</b>${field}${fieldNote}<span class="sgb-tag ${phase() === 'open' ? 'ok' : ''}">${phase() === 'open' ? '공개됨' : `플롯 ${n} / ${L.length}`}</span><span class="sgb-sp"></span>${gm}`;
  }
  /* 토큰은 지우지 않고 자리만 옮긴다 — 그래야 대기선에서 속도 칸으로 걸어가는 것이 보인다 */
  function placeTokens(area) {
    const L = chars();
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
        tk.className = 'sgb-tk';
        tk.dataset.id = c.id;
        area.appendChild(tk);
      }
      tk.title = c.name;
      tk.textContent = c.image ? '' : c.name.slice(0, 1);
      tk.style.backgroundImage = c.image ? `url('${cssu(c.image)}')` : '';
      tk.classList.toggle('out', !!c.out);
      tk.classList.toggle('npc', c.kind !== '닌자');
      tk.classList.toggle('mine', mine(c.id));
      if (c.pos == null) {
        tk.style.left = ((waiting.indexOf(c) + 0.5) / Math.max(waiting.length, 4)) * 100 + '%';
        tk.style.top = 'calc(100% - 58px)';
      } else {
        const row = stack[c.pos] || 0;
        stack[c.pos] = row + 1;
        tk.style.left = (c.pos + 0.5) * 12.5 + '%';
        tk.style.top = 40 + row * 58 + 'px';
      }
    });
  }
  let ROOT = null;
  function draw() {
    if (!ROOT || !ROOT.isConnected) return;
    const L = chars();
    ROOT.querySelector('.sgb-bar').innerHTML = toolbarHtml();
    ROOT.querySelector('.sgb-side').innerHTML =
      L.map(panelHtml).join('') ||
      `<div class="sgb-note">${isGm() ? '「닌자 불러오기」로 세션 노트의 닌자 시트를 받아요.' : 'GM 이 닌자를 불러오면 여기에 나와요.'}</div>`;
    ROOT.querySelector('.sgb-plots').innerHTML = plotBarHtml();
    placeTokens(ROOT.querySelector('.sgb-area'));
    effects(L);
    loadSheets();
  }
