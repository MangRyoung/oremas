  /* ── 조각 02_tone.js — 말풍선 모양 (보통 · 외침 · 속삭임 · 생각) ── */
  /* 12-23 망령(일행 의견) 「말풍선 택해서 내보내기 · 소리지르면 삐죽빼죽한 형태로」 「이 말풍선은 웹툴에도 넣어보자」: 대사마다 모양을 고른다. 맵툴 코코챗(tone)과 같은 이름 · 같은 규칙.
    고른 줄에는 data.tone 이 남는다. 그림은 img/bubble/<모양>_<l|m>.svg (tools/bubble_tone.js 가 만든다) */
  const TONES = {
    '': { lb: '보통', tip: '아래 기호로 치면 저절로 바뀐다', key: '"대사"' },
    shout: { lb: '외침', tip: '느낌표 둘 이상이 들어가면', key: '"대사!!"' },
    soft: { lb: '속삭임', tip: '따옴표 안을 괄호로 · 모두에게 보인다(귓속말은 /w)', key: '"(대사)"' },
    think: { lb: '생각', tip: '작은따옴표로 · 지문 뒤에는 마침표 찍고', key: "'대사'" }
  };
  /* 12-23 망령 「' ' 로 치면 생각 말풍선이 된다던가 · !! 가 포함되면 뾰족 말풍선이 된다던가」: 친 글만 보고 모양을 정하는 표. 위에서부터 먼저 맞는 것 */
  const TONE_SIGNS = [
    ['think', t => window.OM_THOUGHT.test(t)],
    ['soft', t => /^["“「『]\s*[(（].+[)）]\s*["”」』]$/s.test(t)],
    ['shout', t => /[!！]{2,}/.test(t)]
  ];
  let tonePick = '';
  function toneOf(d) {
    if (!d) return '';
    if (d.tone && TONES[d.tone]) return d.tone;
    if (toneSignOff()) return '';
    const t = String(d.t || '').trim();
    const hit = TONE_SIGNS.find(([, test]) => test(t));
    return hit ? hit[0] : '';
  }
  /* 12-23 망령 「여기도 자동 말풍선 끌 수 있게 해둬 혹시 모르니까」: 방 설정 rp.bubble.signOff — 켜 두면 기호로는 안 바뀌고 단추로 고른 줄만 모양이 난다.
    GM 콘솔 「무대」 탭의 「대사 상자 모양」 아래 줄 */
  function toneSignOff() {
    return !!(R().bubble || {}).signOff;
  }
  function toneSignRowHtml() {
    const off = toneSignOff();
    const btn = (v, label) => `<button class="btn sm ${!!v === off ? 'pri' : 'ghost'}" data-gc="tonesign" data-v="${v}">${label}</button>`;
    return `<div class="row gbm">${btn('', '기호로 말풍선 바꾸기 켬')}${btn('1', '끔')}<span class="small dim">'생각' · "외침!!" · "(속삭임)" — 꺼도 입력줄 단추로 고른 대사는 모양이 난다</span></div>`;
  }
  async function toneSignSet(off) {
    await A().set(['rp', 'bubble', 'signOff'], off ? true : null);
  }
  function toneSrc(tone, tail) {
    return new URL(`img/bubble/${tone}_${tail}.svg?v=1`, location.href).href;
  }
  /* 고른 모양의 그림으로 바꿔 끼운다. 자리(왼쪽 · 가운데 · 오른쪽)는 그대로 */
  function toneSkin(skin, tone) {
    if (!skin || !tone || skin.v === 'c') return skin;
    return Object.assign({}, skin, { src: toneSrc(tone, skin.v === 'm' ? 'm' : 'l'), flip: skin.v === 'r' ? 1 : 0 });
  }
  /* 배틀 탭 대사창(battleSay)에 붙일 모양 이름표 — 지문에는 없다 */
  function toneClass(d, narr) {
    const tone = narr ? '' : toneOf(d);
    return tone ? ' tone-' + tone : '';
  }
  function toneMark(dlg, tone) {
    for (const k of Object.keys(TONES)) if (k) dlg.classList.toggle('tone-' + k, k === tone);
  }
  /* 모양을 골랐으면 말로 본다: 자동 모드에서 따옴표 없이 쳐도 대사로 나간다 (지문 모드 · *지문* 은 그대로 지문). 생각은 작은따옴표로 감싼다 */
  function toneText(t, tone) {
    if (!tone || SPK.mode === 'narr' || isSaid(t) || /^\*.+\*$/s.test(t)) return t;
    return tone === 'think' && !/['‘’]/.test(t) ? "'" + t + "'" : '"' + t + '"';
  }
  /* 한 번 보내면 보통으로 돌아온다 */
  function toneTake() {
    const tone = tonePick;
    tonePick = '';
    tonePaint();
    return tone;
  }
  function toneIcon(tone) {
    const src = tone ? toneSrc(tone, 'm') : bubbleDefault('m');
    return `<i class="tone-ic" style="background-image:url('${cssu(src)}')"></i>`;
  }
  function toneBtnHtml() {
    return '<button type="button" class="btn rptone" id="rptone"></button>';
  }
  /* 지금 입력줄 글이 나갈 모양 — 치는 동안 단추에 미리 보여 준다 */
  function toneAhead() {
    if (tonePick) return tonePick;
    const said = splitMixed((SPK.draft || '').trim())
      .map(modeText)
      .filter(t => t && !window.OM_LINE({ t, nf: 1 }).narr);
    return said.map(t => toneOf({ t })).find(Boolean) || '';
  }
  function tonePaint() {
    const b = $('#rptone');
    if (!b) return;
    const tone = toneAhead();
    if (b.dataset.tone === tone) return;
    b.dataset.tone = tone;
    const lb = TONES[tone].lb;
    b.classList.toggle('on', !!tone);
    b.innerHTML = `${toneIcon(tone)}<span>${lb}</span>`;
    b.title = `말풍선 모양: ${lb} — 눌러서 고르기 (다음 대사 한 번)`;
  }
  function toneBind(btn) {
    if (!btn || btn._tone) return;
    btn._tone = 1;
    tonePaint();
    btn.onclick = () => toneOpen(btn);
  }
  function toneOpen(btn) {
    const old = $('#tonepop');
    if (old) return old.remove();
    const pop = document.createElement('div');
    pop.id = 'tonepop';
    pop.className = 'emopop tonepop';
    const signOff = toneSignOff();
    pop.innerHTML = `<div class="emopop-h"><b>말풍선 모양</b><span>누르면 다음 대사 한 번${signOff ? '' : ' · 기호로 쳐도 된다'}</span></div><div class="tonegrid">${Object.entries(
      TONES
    )
      .map(
        ([k, x]) =>
          `<button type="button" class="tonec ${k === tonePick ? 'on' : ''}" data-tone="${k}">${toneIcon(k)}<b>${x.lb}</b>${signOff ? '' : `<code>${esc(x.key)}</code><small>${x.tip}</small>`}</button>`
      )
      .join('')}</div>`;
    document.body.appendChild(pop);
    const r = btn.getBoundingClientRect();
    const w = Math.min(380, innerWidth - 16);
    pop.style.width = w + 'px';
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    pop.style.bottom = innerHeight - r.top + 8 + 'px';
    const close = () => {
      pop.remove();
      document.removeEventListener('pointerdown', outside, true);
    };
    const outside = e => {
      if (!pop.contains(e.target) && !btn.contains(e.target)) close();
    };
    document.addEventListener('pointerdown', outside, true);
    pop.tabIndex = -1;
    pop.onkeydown = e => {
      if (e.key !== 'Escape') return;
      close();
      btn.focus();
    };
    pop.focus({ preventScroll: true });
    pop.querySelectorAll('[data-tone]').forEach(b => {
      b.onclick = () => {
        tonePick = b.dataset.tone;
        close();
        tonePaint();
        const inp = $('#rpline');
        if (inp) inp.focus();
      };
    });
  }
