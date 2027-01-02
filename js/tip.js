/* 배틀맵 말풍선 — 마우스를 올리면 title 글을 꾸며서 바로 띄운다 (OM_TIP).
   12-29 망령(PL 의견) 「마우스 올리면 툴팁 뜨는건 배틀맵 여기저기 있었으면」 · 「유일인거 모르는 사람들 은근 있기도」:
   · 글은 화면 쪽이 title 에 넣는다 (배틀 화면은 js/battle_ui/032_tips.js). data-th = 제목 · data-tk = 갈래 는 있으면 머리에 보인다.
   · 글 속의 【유일】 · 【선행】 같은 태그는 뜻을 아래에 붙인다. 뜻은 제작기의 태그 사전(공유 DB meta/set.tags) 한 벌이고, 사전만으로 모자란 것만 TAG_SAY 에 둔다.
   · 손가락으로 누를 때는 띄우지 않는다 (휴대폰은 눌러서 여는 창과 지시 창의 글이 대신한다). */
'use strict';
window.OM_TIP = (() => {
  const WAIT = 130;
  const AREA = '#scene, .modalbg';
  const DUNGEON = '.rpstage .dgrp';
  const esc = s =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  /* ---------- 태그 뜻 ---------- */
  /* 【…】 하나. 안에 『』 · () 가 들 수 있다 */
  const TAG_RE = /【([^【】]+)】/g;
  /* 사전보다 먼저 보는 것: [태그 꼴, 뜻] */
  const TAG_SAY = [
    [/^유일\s*\((.*』.*『.*)\)$/, m => `${m[1]} 가운데 한 진영에 하나만. 하나가 펼쳐져 있는 동안 다른 것은 쓸 수 없다.`],
    /* 11-21 망령: 볼 안에 있을 때만 — 공유 사전에는 옛 뜻이 남아 있다 */
    [/^지원\s*\(상위\)$/, () => '볼 안(벤치)에 있을 때도, 필드 위에 있을 때도 작동한다.'],
    [
      /^지원(?:\s*\(빈사\))?$/,
      m => `볼 안(벤치)에 있을 때만 작동한다. ${/빈사/.test(m[0]) ? '「빈사」여도 작동한다.' : '「빈사」면 작동하지 않는다.'}`
    ],
    [/^(\d+)\/시$/, m => `시합에 ${m[1]}번까지 쓸 수 있다. 무효가 되어도 횟수를 쓴다.`],
    [/^(지시|육성|통솔|능력)\s*[:：]\s*(\S+)(\s*이하)?$/, m => `트레이너의 「${m[1]}」 랭크가 ${m[2]} ${m[3] ? '이하' : '이상'}일 때만 작동한다.`]
  ];
  let dict = null;
  let asked = false;
  function loadDict() {
    if (asked || !window.OM_STORE) return;
    asked = true;
    window.OM_STORE.makerOne('meta', 'set.tags')
      .then(row => {
        dict = new Map(((row && row.data && row.data.tags) || []).map(([name, say]) => [name, String(say || '')]));
        if (now) show(now.el);
      })
      .catch(e => console.warn('태그 사전을 읽지 못했다', e));
  }
  /* 사전 글의 「(11-01 망령 …)」 같은 작업 메모는 떼고 보인다 */
  const cleanSay = say => say.replace(/\s*\([^()]*\d+-\d+[^()]*\)/g, '');
  function sayOf(tag) {
    for (const [re, say] of TAG_SAY) {
      const hit = tag.match(re);
      if (hit) return say(hit);
    }
    const base = tag.replace(/\s*[(:：].*$/, '');
    return cleanSay((dict && (dict.get(tag) || dict.get(base))) || '');
  }
  function tagRows(text) {
    const tags = [...new Set([...text.matchAll(TAG_RE)].map(m => m[1].trim()))];
    const rows = tags.map(tag => [tag, sayOf(tag)]).filter(([, say]) => say);
    return rows.length ? `<dl>${rows.map(([tag, say]) => `<dt>${esc(tag)}</dt><dd>${esc(say)}</dd>`).join('')}</dl>` : '';
  }

  /* ---------- 글 → 모양 ---------- */
  const lineHtml = line => `<p${/^자동: /.test(line) ? ' class="auto"' : ''}>${esc(line).replace(TAG_RE, '<b>【$1】</b>')}</p>`;
  function bodyHtml(text) {
    return text
      .replace(/<br\s*\/?>/g, '\n')
      .replace(/\s*([②-⑨])/g, '\n$1')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
      .map(lineHtml)
      .join('');
  }
  function html(el, text) {
    const { th, tk } = el.dataset;
    const head = th ? `<header><strong>${esc(th)}</strong>${tk ? `<small>${esc(tk)}</small>` : ''}</header>` : '';
    return head + bodyHtml(text) + tagRows(text);
  }

  /* ---------- 띄우기 · 숨기기 ---------- */
  let now = null; /* { el, text } — 떠 있는 동안 el 의 title 은 비워 둔다 (브라우저 기본 말풍선이 겹치지 않게) */
  let timer = 0;
  let box = null;
  function place(el) {
    const at = el.getBoundingClientRect();
    const size = box.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - size.width - 8, at.left));
    const above = at.top - size.height - 8;
    const below = Math.min(at.bottom + 8, window.innerHeight - size.height - 8);
    box.style.left = left + 'px';
    box.style.top = (above >= 8 ? above : Math.max(8, below)) + 'px';
  }
  /* 가리킨 칸의 title 을 비워 들고 있는다 (hide 가 되돌린다) */
  function hold(el) {
    hide();
    now = { el, text: el.getAttribute('title') || '' };
    el.setAttribute('title', '');
  }
  function show(el) {
    const text = now && now.el === el ? now.text : el.getAttribute('title') || '';
    if (!el.isConnected || (!text && !el.dataset.th)) return hide();
    if (!now || now.el !== el) hold(el);
    if (text.includes('【')) loadDict();
    if (!box) {
      box = document.createElement('div');
      box.id = 'omTip';
      box.setAttribute('role', 'tooltip');
    }
    box.innerHTML = html(el, text);
    document.body.appendChild(box);
    place(el);
    gone.observe(document.documentElement, { childList: true, subtree: true });
  }
  /* 화면을 다시 그려 가리키던 칸이 사라지면 말풍선도 걷는다 */
  const gone = new MutationObserver(() => {
    if (now && !now.el.isConnected) hide();
  });
  function hide() {
    clearTimeout(timer);
    gone.disconnect();
    if (box) box.remove();
    if (now) now.el.setAttribute('title', now.text);
    now = null;
  }
  /* 배틀맵이 떠 있을 때의 화면과 그 위에 뜬 창 · RP 무대의 던전 칸(01-02 망령 「커서 올리면 설명」)에서만 */
  function targetOf(e) {
    if (e.pointerType !== 'mouse' || !e.target.closest) return null;
    const el = e.target.closest('[title], [data-th]');
    return el && el.closest(document.querySelector('#scene .fgrid') ? AREA : DUNGEON) ? el : null;
  }
  /* 12-29 망령 「툴팁이 싫을 수도 있으니 토글로 끄고 킬 수 있게 하자」: 내 설정 「배틀맵 툴팁」 (js/prefs_ui.js, 이 브라우저에만).
     끄면 설명 칸(data-th)은 브라우저 기본 말풍선도 안 뜬다. 단추의 짧은 title 은 예전처럼 브라우저가 띄운다 */
  const isOn = () => !window.OM_PREFS || !!window.OM_PREFS.get().tip;
  function onOver(e) {
    const el = targetOf(e);
    if (now && el === now.el) return;
    hide();
    if (!el) return;
    if (isOn()) timer = setTimeout(() => show(el), WAIT);
    else if (el.dataset.th) hold(el);
  }
  window.addEventListener('pointerover', onOver, true);
  window.addEventListener('pointerdown', hide, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('keydown', hide, true);

  return { show, hide };
})();
