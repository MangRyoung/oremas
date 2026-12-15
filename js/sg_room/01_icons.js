  /* ── 조각 01_icons.js — 닌자 화면 아이콘 (선 그림 SVG) ── */
  /* 12-15 망령 「이런건 이미지도 좀 넣고 아이콘도 넣고 ui 보강 좀 해 … 닌자 테마로 좀 더 꾸미면서」: 사이클 기록 · 전투 기록 · 결산 창이 쓰는 작은 아이콘.
     24 칸 viewBox · 선 색은 currentColor(테마를 따른다) — 이모지 대신 쓰면 테마마다 모양이 흔들리지 않는다 */
  const SG_ICON = {
    moon: '<path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z"/>',
    flame:
      '<path d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-3.6 3-5.4 3.5-9.3 2.4 1.5 3.4 3.6 3.6 5.4.9-.8 1.4-2 1.5-3.2 2.4 2 4.4 4.3 4.4 7.3 0 3.5-2.5 6-6.5 6z"/>',
    sunrise: '<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 6v3M5 9.5l1.8 1.8M19 9.5l-1.8 1.8M8 21h8"/>',
    dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.3" fill="currentColor"/><circle cx="15" cy="15" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
    scroll: '<path d="M7 4h11a2 2 0 0 1 2 2v1H9M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V9M7 4a2 2 0 0 1 2 2v12M12 11h5M12 14.5h5"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    swords: '<path d="M4 4l10 10M20 4L10 14M14 14l-2 2M10 14l2 2M6.5 17.5l-3 3M17.5 17.5l3 3M8 16l-2-2M16 16l2-2"/>',
    mask: '<path d="M5 5c2.5 1 11.5 1 14 0 .6 6.5-1.5 13-7 14-5.5-1-7.6-7.5-7-14z"/><path d="M8.5 10.5c.8-.6 1.9-.6 2.7 0M12.8 10.5c.8-.6 1.9-.6 2.7 0M9.5 15c1.6 1 3.4 1 5 0"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    pin: '<path d="M12 21s-6-6.2-6-11a6 6 0 0 1 12 0c0 4.8-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    brush: '<path d="M18.5 3.5l2 2-9 9-2-2zM9.5 12.5c-2.5-.2-4.5 1.5-4.5 4 0 1.5-1 2.5-2 3 3 .8 7 .2 7.5-3.5z"/>',
    skull:
      '<path d="M12 3.5c-4.4 0-7.5 3-7.5 7 0 2.4 1.2 4 2.5 5v3h10v-3c1.3-1 2.5-2.6 2.5-5 0-4-3.1-7-7.5-7z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10.5 18.5v-2M13.5 18.5v-2"/>',
    shuriken: '<path d="M12 2.5l2 7.5 7.5 2-7.5 2-2 7.5-2-7.5-7.5-2 7.5-2z"/><circle cx="12" cy="12" r="1.6"/>',
    seal: '<rect x="4.5" y="4.5" width="15" height="15" rx="1.5"/><path d="M8.5 9h7M8.5 12h7M8.5 15h4"/>'
  };
  const sgIcon = (name, cls) =>
    SG_ICON[name]
      ? `<svg class="sgi ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SG_ICON[name]}</svg>`
      : '';
  /* 닌자 얼굴 동그라미 — 그림이 없으면 머리글자. size: 'xs' 22 · 'sm' 30 · 기본 44 · 'lg' 64 */
  function sgFace(c, size) {
    const image = c && c.image;
    const initial = c ? esc(initialOf(c)) : '?';
    return `<span class="sgb-ava ${size || ''}" style="${image ? `background-image:url('${cssu(image)}')` : ''}">${image ? '' : initial}</span>`;
  }
  /* 이름으로 방의 닌자 찾기(옛 기록 줄은 이름만 있다) */
  const charByName = name => chars().find(c => c.name === name) || null;
  /* 탭 머리 — 먹 붓 띠 위에 아이콘 · 제목 · 한 줄 안내 */
  function sgTabHeadHtml(icon, title, hint, right) {
    return `<div class="sgb-tabhead"><span class="sgb-tabmark">${sgIcon(icon)}</span><div class="sgb-tabtitle"><h2>${esc(title)}</h2>${hint ? `<p>${esc(hint)}</p>` : ''}</div>${right || ''}</div>`;
  }
  /* 닌자 상태 — 살아 있으면 생명력 마름모 6칸(남은 만큼 채움), 쓰러졌으면 탈락 · 사망 낙관. n = {dead, out, left} */
  function sgStateHtml(n) {
    if (n.dead || n.out) return `<b class="sgb-fallseal">${sgIcon(n.dead ? 'skull' : 'shuriken')}${n.dead ? '사망' : '탈락'}</b>`;
    const left = Math.max(0, Math.min(6, +n.left || 0));
    const pips = Array.from({ length: 6 }, (unused, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('');
    return `<span class="sgb-lifepips" title="생명력 ${left}">${pips}</span>`;
  }
