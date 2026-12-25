  /* ── 조각 031_count_chips.js — 【지연】 몇 턴째 · 【중첩】 몇 번째 꼬리표 ── */
  /* 12-25 망령 「지연도 현재 몇 턴인지 체크하는 기능 있으면 좋을 듯. 저 중첩, 지연은 고유나 전용도」:
     포텐셜 · 전용 · 고유 이름 옆에 「지연 1/2턴」 · 「중첩 3/5」. 세는 기준은 자동 처리와 같다(지연 = m.inT 와 DLY_RE, 중첩 = fx.js stackCap · stackNow).
     고유는 트레이너가 필드에 나와 있지 않으므로 그 트레이너의 포켓몬이 나온 턴으로 센다 — 여럿이면 가장 앞선 포켓몬, 나머지는 꼬리표 설명에 */
  function turnsOut(b, m) {
    return b.started && m && m.entry && m.hp && m.hp.cur > 0 && +m.inT ? (+b.turn || 0) - +m.inT + 1 : 0;
  }
  function delayTag(b, mm, mons) {
    const need = +mm[2];
    const list = mons.map(m => ({ n: m.name, k: turnsOut(b, m) })).filter(x => x.k > 0);
    if (!list.length) return '';
    const during = !!mm[3];
    const best = during ? Math.min(...list.map(x => x.k)) : Math.max(...list.map(x => x.k));
    const open = during ? best <= need : best >= need;
    const text = during ? (open ? `지연 ${best}/${need}턴` : '지연 지남') : open ? `지연 ✓ ${best}턴째` : `지연 ${best}/${need}턴`;
    const why = during ? (open ? `${need}턴째까지 된다` : `${need}턴이 지났다`) : open ? '이제 쓸 수 있다' : `${need}턴째부터 쓸 수 있다`;
    return `<small class="cntc ${open ? 'on' : ''}" title="${esc(`${mm[0]} ${list.map(x => `${x.n} 나온 지 ${x.k}턴째`).join(' · ')} — ${why}`)}">${text}</small>`;
  }
  function delayTags(b, eff, mons) {
    const allies = Object.values(b.mons || {}).filter(x => mons.some(m => m.id !== x.id && sameT(m, x, b)));
    return String(eff || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .split(/\n|(?=[②③④⑤])/)
      .map(ln => ln.match(DLY_RE))
      .filter(Boolean)
      .map(mm => delayTag(b, mm, mm[1] ? allies : mons))
      .join('');
  }
  /* 구문이 없고 쌓인 것도 없으면 셀 수가 없으니 안 보인다 */
  function stackTag(b, name, mons, auto) {
    const cap = mons.length && FX() && FX().stackCap ? FX().stackCap(mons[0], name) : 0;
    if (!cap) return '';
    const from = mons.map(m => m.name);
    const now = Math.max(0, ...Object.values(b.mons || {}).map(x => FX().stackNow(x, name, from)));
    if (!now && !(auto && auto.ops && auto.ops.length && !auto.manual)) return '';
    return `<small class="cntc ${now >= cap ? 'on' : ''}" title="【중첩】 지금 ${now}번 · 최대 ${cap}번">중첩 ${now}/${cap}</small>`;
  }
  function potCount(m, kind, name, eff) {
    const b = ctx().b;
    return delayTags(b, eff, [m]) + stackTag(b, name, [m], FX() && FX().autoOf(m, kind, name));
  }
  const uniqMons = (b, tid) => Object.values(b.mons || {}).filter(m => m.tid === tid);
  function uniqCount(tid, p) {
    const b = ctx().b;
    const mons = uniqMons(b, tid);
    return delayTags(b, p.eff, mons) + stackTag(b, p.name, mons, p.auto);
  }
  /* 고유의 【지연】이 풀렸는가: 그 트레이너의 필드 포켓몬 하나라도 그 턴이 됐으면 된다 */
  function uniqDelayOpen(b, tid, eff, T) {
    return uniqMons(b, tid).some(m => m.entry && m.hp && m.hp.cur > 0 && dlyOpen(m, eff, T));
  }
