  /* ── 조각 032_tips.js — 배틀맵 말풍선에 담을 글(4식 · 십계 · 포텐셜 · 기술 · 랭크 · 타입 · 필드) ── */
  /* 12-29 망령(PL 의견) 「마우스 올리면 툴팁 뜨는건 배틀맵 여기저기 있었으면」 · 「관이랑 잔을 헷갈렸어」 · 「유일인거 모르는 사람들」 · 「4식이랑 10계 상세를 잘 안띄워줘서」:
     여기서는 글만 만들어 title 에 넣고(제목 data-th · 갈래 data-tk), 꾸며서 띄우는 것은 js/tip.js. 이미 화면에 보이는 것의 설명만 넣는다 — 상대의 숨긴 것은 title 에도 적지 않는다 */
  /* 01-03 망령 「능력 호령에 <b> </b> 같은 설명 그대로 남아있어 · 회복쪽도」: 레디메이드 글의 꾸밈 태그는 걷는다 */
  const plainEff = text =>
    String(text || '')
      .replace(/<br\s*\/?>/g, '\n')
      .replace(/<\/?[a-z]+>/gi, '');
  function tipAt(head, kind, body) {
    return ` data-th="${esc(head)}" data-tk="${esc(kind || '')}" title="${esc(plainEff(body))}"`;
  }
  /* 4식 · 십계 · 지령의 효과 글: 레디메이드 글, 비어 있으면 제작기 포텐셜 표 (발동 로그와 같은 글) */
  const orderRow = name => potRowOf(name) || potRowOf(String(name).replace(/[!！]$/, '')) || potRowOf(name + '!') || [];
  /* 01-03 망령 「효과도 엉망으로 뜨고」: 『주인의 호령』 글은 「아래의 효과 중 하나」라 고르지 않은 줄까지 같이 보였다 — 굵게 표시된 줄이 고른 효과이니 그 줄만 남긴다 */
  function pickedEff(text) {
    const picked = [...String(text || '').matchAll(/<b>\s*(・[\s\S]*?)<\/b>/g)].map(x => x[1].trim());
    if (!picked.length || !/효과 중 하나를/.test(text)) return text;
    const head = text
      .split(/(?:<b>\s*)?・/)[0]
      .trim()
      .replace('효과 중 하나를', '효과를');
    return [head, ...picked].join('\n');
  }
  function orderEff(name) {
    return pickedEff((FX() && FX().rm && (FX().rm(name) || {}).text) || orderRow(name)[2] || '');
  }
  const ORDER_KIND = {
    '4식': '명령 · 4식',
    '5식': '명령 · 4식',
    '6식': '명령 · 4식',
    '5계': '십계 · 결계와 법계',
    영창: '십계 · 영창',
    '6령': '지령 · 6령',
    '8령': '지령 · 6령',
    야생: '야생'
  };
  const orderTip = name => tipAt(name, ORDER_KIND[orderRow(name)[0]] || '', orderEff(name));
  const orderUniq = name => /【\s*유일/.test(orderEff(name));
  const orderUniqTag = name => (orderUniq(name) ? '<i class="oown">유일</i>' : '');
  /* 고른 4식 · 지령의 효과 한 줄 — 마우스가 없는 휴대폰에서도 보이게 지시 창에 글로 */
  function orderLine(name) {
    const eff = name ? orderEff(name) : '';
    return eff ? `<div class="mef ordl"><b>『${esc(name)}』</b> ${esc(plainEff(eff))}</div>` : '';
  }
  /* 포텐셜 · 특성 · 소지품 칩 */
  function slotTip(m, kind, name, label) {
    const a = FX() && FX().autoOf(m, kind, name);
    const auto = a && a.ops && a.ops.length ? '자동: ' + FX().unparse(a.ops).join(' / ') : '';
    return tipAt(name, label, [plainEff(slotEff(m, kind, name)), auto].filter(Boolean).join('\n'));
  }
  /* why: 봉인 · 기능 확장처럼 그 기술에만 붙는 사정 */
  function moveTip(mv, why) {
    const kind = [S().typeKo(mv.typeEn), mv.cat, `위력 ${mv.pow || '-'}`, `명중 ${mv.acc || '필중'}`, mv.range].filter(x => x && x !== '-');
    return tipAt(mv.name, kind.join(' · '), [why, mv.eff === '-' ? '' : mv.eff].filter(Boolean).join('\n'));
  }
  /* 공개된 지시의 기술: 남의 것은 기술 DB 의 글로 — 내 포켓몬만 포텐셜로 달라진 값까지 보여 준다 (숨은 포텐셜이 위력으로 새지 않게) */
  function shownMoveTip(m, mv) {
    const shown = mv && (canEdit(ctx(), m) ? mv : (DB().moves || {})[mv.name]);
    return shown ? moveTip(shown) : '';
  }
  const times = n => '×' + +(+n).toFixed(2);
  function rankTip(k, v) {
    const head = `${STAT_KO[k]} ${v > 0 ? '+' : ''}${v}`;
    if (k === 'critical') return tipAt(head, '랭크 변화', '급소에 맞히기 쉬워진다. 교대하면 사라진다.');
    const mul = k === 'accuracy' || k === 'evasion' ? S().accMult(v) : S().rankMult(v);
    return tipAt(head, '랭크 변화', `${STAT_KO[k]} ${times(mul)}. 교대하면 사라진다.`);
  }
  /* 타입 상성표: 보이는 타입만으로 셈한다 (타입을 아직 해석하지 못했으면 띄우지 않는다) */
  const NOT_MOVE_TYPES = ['-', 'Shadow', 'Wild', 'God'];
  function typeTip(c, m) {
    const seen = seenTypes(c, m);
    if (!m.teraActive && (seen.rest || !seen.types.length)) return '';
    const types = m.teraActive ? [m.teraEn] : seen.types;
    const by = {};
    for (const atk of ((DB().types || {}).eng || []).filter(t => !NOT_MOVE_TYPES.includes(t))) {
      const v = S().effect(atk, types);
      if (v !== 1) (by[v] = by[v] || []).push(S().typeKo(atk));
    }
    const rows = Object.keys(by).sort((x, y) => y - x);
    const lines = rows.map(v => `${times(v)} : ${by[v].join(' · ')}`);
    return tipAt(types.map(S().typeKo).join(' / '), '받는 기술의 상성', [...lines, '특성 · 포텐셜 · 소지품은 셈하지 않은 값'].join('\n'));
  }
  /* 날씨 · 필드 · 룸 · 설치물: 필드 카드와 같은 글(fcInfo) */
  function fieldTip(k, n, count, label) {
    const info = fcInfo({ k, n, c: count }, ctx().b);
    return tipAt(n, label, [...info.L, info.note].filter(Boolean).join('\n'));
  }
  /* 트레이너 칸의 「지시」 랭크: 이 트레이너가 쓰는 4식 · 십계 · 지령과 남은 횟수 (주인 · GM 만) */
  function commandTip(c, tid) {
    const b = c.b;
    const t = (b.trainers || {})[tid];
    if (!t || !(ownT(c, tid) || (c.gm && !fairOff(c, tid)))) return '';
    return tipAt(`지시 ${(t.ranks || {})['지시'] || '-'}`, '쓸 수 있는 명령 · 지령', seatTipLines(b, tid).join('\n'));
  }
