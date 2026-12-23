  /* ── 조각 02_tone.js — 말풍선 모양 (보통 · 외침 · 속삭임 · 생각) ── */
  /* 12-23 망령(일행 의견) 「말풍선 택해서 내보내기 · 소리지르면 삐죽빼죽한 형태로」 「이 말풍선은 웹툴에도 넣어보자」: 대사마다 모양을 고른다. 맵툴 코코챗(tone)과 같은 이름 · 같은 규칙.
    줄에는 data.tone 으로 남는다. 고르지 않아도 느낌표 둘 이상으로 끝나면 외침. 그림은 img/bubble/<모양>_<l|m>.svg (tools/bubble_tone.js 가 만든다) */
  const TONES = {
    '': { lb: '보통', tip: '느낌표 둘 이상으로 끝나면 저절로 외침' },
    shout: { lb: '외침', tip: '성게처럼 뾰족한 판 · 큰 글자' },
    soft: { lb: '속삭임', tip: '점선 테 · 비치는 판 · 작은 글자' },
    think: { lb: '생각', tip: '둥근 판 · 화자에게 이어지는 방울' }
  };
  const SHOUT_END = /[!！]{2,}["'”’」』)\s]*$/;
  let tonePick = '';
  function toneOf(d) {
    if (!d) return '';
    if (d.tone && TONES[d.tone]) return d.tone;
    return SHOUT_END.test(d.t || '') ? 'shout' : '';
  }
  function toneSrc(tone, tail) {
    return new URL(`img/bubble/${tone}_${tail}.svg?v=1`, location.href).href;
  }
  /* 고른 모양의 그림으로 바꿔 끼운다. 자리(왼쪽 · 가운데 · 오른쪽)는 그대로 */
  function toneSkin(skin, tone) {
    if (!skin || !tone || skin.v === 'c') return skin;
    return Object.assign({}, skin, { src: toneSrc(tone, skin.v === 'm' ? 'm' : 'l'), flip: skin.v === 'r' ? 1 : 0 });
  }
  function toneMark(dlg, tone) {
    for (const k of Object.keys(TONES)) if (k) dlg.classList.toggle('tone-' + k, k === tone);
  }
  /* 모양을 골랐으면 말로 본다: 자동 모드에서 따옴표 없이 쳐도 대사로 나간다 (지문 모드 · *지문* 은 그대로 지문) */
  function toneText(t, tone) {
    if (!tone || SPK.mode === 'narr' || QUOTED.test(t) || /^\*.+\*$/s.test(t)) return t;
    return '"' + t + '"';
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
  function tonePaint() {
    const b = $('#rptone');
    if (!b) return;
    const lb = TONES[tonePick].lb;
    b.classList.toggle('on', !!tonePick);
    b.innerHTML = `${toneIcon(tonePick)}<span>${lb}</span>`;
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
    pop.innerHTML = `<div class="emopop-h"><b>말풍선 모양</b><span>다음 대사 한 번</span></div><div class="tonegrid">${Object.entries(TONES)
      .map(
        ([k, x]) =>
          `<button type="button" class="tonec ${k === tonePick ? 'on' : ''}" data-tone="${k}">${toneIcon(k)}<b>${x.lb}</b><small>${x.tip}</small></button>`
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
