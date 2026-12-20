  /* ── 조각 07_act.js — 정보 넘기기 · 행동 창 ── */
  /* 12-01 19:20 망령 「자기 비밀/거처/오의 는 못 넘겨요. 자기가 가지고 있는 비밀/거처/오의 정보를 넘길 수 있고. 넘기기에 닌구, 프라이즈도 가능하게」:
     넘길 수 있는 것(giveOptions) = 내가 얻은 남의 거처 · 비밀(sg.info) · 내가 아는 남의 오의 정보(battle.sg.know) · 내 소지품(닌구 · 프라이즈 — 한 개씩, 닌자 한 명에게).
     받은 쪽에도 「얻은 정보」가 적힌다. 비밀 · 오의의 내용 글은 이 화면이 그 시트를 읽을 수 있을 때(GM 등)만 같이 가고, 못 읽으면 GM 이 전해 달라고 적는다.
     본인 것(own:)은 GM 화면에만 뜬다 — 정보 판정에 성공한 사람에게 내용을 전해 주는 용도. 값은 「종류:나머지」, 처리는 GIVE 표 */
  const givers = (id, to) => (to ? [to] : chars().map(t => t.id)).filter(t => t !== id && t !== 'gm');
  const ougiText = art =>
    `오의 『${art.n}』 — ${art.fx || ''} · 지정특기 《${art.skill || ''}》${art.str ? ' · 강점 ' + art.str : ''}${art.weak ? ' · 결점 ' + art.weak : ''}${art.desc ? '\n' + art.desc : ''}`;
  async function tellInfo(c, to, label, text) {
    const body = text || '(내용은 GM 이 전해 주세요)';
    if (!to) return A().sysLog(`【정보 공개】 ${c.name} — ${label}\n${body}`, 'battle');
    const toName = to === 'gm' ? 'GM' : (charOf(to) || {}).name || to;
    await S().addLog(A().ST.room, A().ST.secret, 'whisper', c.name, { t: `【${c.name} → ${label}】\n${body}`, to, toName });
    A().sysLog(`${c.name} → ${toName} : ${label}을(를) 넘겼어요`, 'battle');
  }
  const GIVE = {
    async info(c, rest, to) {
      const [targetId, what] = rest.split('|');
      const target = charOf(targetId) || { name: targetId };
      await A().setMany(
        givers(c.id, to)
          .filter(t => t !== targetId)
          .map(t => [path(t, 'info', targetId, what), true])
      );
      const secret = what === '비밀' ? secretOf(sheetOf(targetId)) : '거처를 알려 줬어요';
      return tellInfo(c, to, `${target.name}의 ${what}`, what === '비밀' && secret ? `비밀 — ${secret}` : secret);
    },
    async ougi(c, rest, to) {
      const [ownerId, name] = rest.split('|');
      const owner = charOf(ownerId) || { name: ownerId };
      const art = ((sheetOf(ownerId) || {}).ougi || []).find(o => o.n === name);
      await A().setMany(
        givers(c.id, to)
          .filter(t => t !== ownerId)
          .map(t => [['battle', 'sg', 'know', rest, t], true])
      );
      return tellInfo(c, to, `${owner.name}의 오의 『${name}』 정보`, art ? ougiText(art) : '');
    },
    item(c, name, to) {
      if (!to || to === 'gm') return A().toast('소지품은 닌자 한 명을 골라 넘겨요');
      return handOver(c.id, name, to, 1, '넘기기');
    },
    async own(c, what, to) {
      const sheet = sheetOf(c.id) || {};
      const art = (sheet.ougi || []).find(o => what === '오의|' + o.n);
      if (art) await A().setMany(givers(c.id, to).map(t => [['battle', 'sg', 'know', c.id + '|' + art.n, t], true]));
      const text = art ? ougiText(art) : what === '비밀' ? `비밀 — ${secretOf(sheet) || '(시트에 비밀이 비어 있어요)'}` : '거처를 알려 줬어요';
      return tellInfo(c, to, art ? `${c.name}의 오의 『${art.n}』 정보` : `${c.name}의 ${what}`, text);
    }
  };
  function giveInfo(id, value, to) {
    const cut = value.indexOf(':');
    if (cut < 0) return A().toast('넘길 것을 골라 주세요');
    return GIVE[value.slice(0, cut)](charOf(id), value.slice(cut + 1), to);
  }
  function giveOptions(c, sheet, noItems) {
    const name = id => (charOf(id) || {}).name || id;
    const infos = Object.entries(c.info || {}).flatMap(([targetId, got]) =>
      INFO_KINDS.filter(what => (got || {})[what]).map(what => [`info:${targetId}|${what}`, `${name(targetId)}의 ${what}`])
    );
    const ougis = Object.entries(meta().know || {})
      .filter(([key, who]) => (who || {})[c.id] && !key.startsWith(c.id + '|'))
      .map(([key]) => [`ougi:${key}`, `${name(key.split('|')[0])}의 오의 『${key.split('|').slice(1).join('|')}』 정보`]);
    const items = noItems
      ? []
      : withBasics(c.items)
          .filter(it => +it.c > 0)
          .map(it => [`item:${it.n}`, `소지품 「${it.n}」 1개`]);
    const own = isGm()
      ? INFO_KINDS.map(what => [`own:${what}`, `(GM 전달) 본인의 ${what}`]).concat(
          (sheet.ougi || []).map(o => [`own:오의|${o.n}`, `(GM 전달) 본인의 오의 『${o.n}』`])
        )
      : [];
    return infos.concat(ougis, items, own);
  }
  /* 12-01 망령 「오의 … 각각의 효과도 보여줘야」: 행동 창 오의 줄에 효과 풀이(sg_db OUGI_INFO)와 개조마다의 효과 글 */
  function ougiInfoHtml(o) {
    const info = ((X() && X().OUGI_INFO) || []).find(row => row[0] === o.fx);
    const mods = modsOf(o).map(m => {
      const row = (MODS.rows || []).find(x => x.n === m);
      return `<div>【${esc(m)}】 ${esc(row ? row.fx : '')}</div>`;
    });
    return `<div class="small">${esc(info ? info[1] : '')}</div>${mods.length ? `<div class="small muted">${mods.join('')}</div>` : ''}`;
  }
  /* 12-01 망령 「범위계 인법들은 여러 타겟 지정 … 명중 보정과 회피 보정도 넣을 수 있어야」: 인법 줄의 쓰기 칸 —
     공격 인법은 간격 안 상대를 고르고, 지정특기가 있으면 명중(판정) 보정 · 공격이면 회피 보정 · 스페셜치 칸. 처음 값은 자동화 구문이 읽은 것.
     12-01 망령 「범위계가 아닌 인법은 한 명만」: 자동화 구문에 범위가 없으면 한 명만(동그라미 고르기), 범위N 이면 N명까지 · 범위면 원하는 만큼(체크).
     12-01 15:40 망령 「인법도 대상지정 칸을 저런 식으로 하지 말고 좀 더 압축 … 줄을 넘기지 않고」: 상대는 이름 알약 대신 얼굴 동그라미(그림이 없으면 이름 두 글자 · 이름은 풍선말),
     보정 칸은 「보정」을 눌러야 펼쳐진다(자동화 구문이 읽은 값이 있으면 펼친 채) — 상대 · 보정 · 쓰기가 한 줄 */
  const faceHtml = c =>
    `<span class="sgb-face" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}">${c.image || !c.id ? '' : esc(initialOf(c))}</span>`;
  const targetChipHtml = (t, input) =>
    `<label class="sgb-tgt" title="${esc(t.name)}"><input ${input} value="${esc(t.id)}"><span style="${t.image ? `background-image:url('${cssu(t.image)}')` : ''}">${t.image ? '' : esc(initialOf(t))}</span></label>`;
  function ninpoUseHtml(c, n, index, foes, locked) {
    if (n.type === '장비') return '<small class="muted">장비 — 늘 적용</small>';
    const attack = n.type === '공격';
    if (attack && !foes.length) return '<small class="muted">간격 안에 상대가 없어요</small>';
    const auto = X() ? X().ninpoAuto(n) : {};
    const cap = +auto.many || 1;
    const rolls = X() && (X().POS[n.skill] || variableSkill(n));
    const checked = foes.length === 1 || cap >= foes.length;
    const input = `type="${cap > 1 ? 'checkbox' : 'radio'}" name="sgbNin${index}" data-ninpick="${index}" ${checked ? 'checked' : ''}`;
    const picks = attack ? foes.map(t => targetChipHtml(t, input)).join('') : '';
    const modBox = (key, label, value) =>
      `<label class="sgb-mod">${label} <input type="number" data-ninmod="${index}|${key}" value="${+value || 0}"></label>`;
    const preset = +auto.hitMod || +auto.evadeMod || ninpoSpecial(c, auto) !== 12;
    const rollMods = rolls
      ? `${modBox('hit', attack ? '명중' : '판정', auto.hitMod)}${attack ? modBox('evade', '회피', auto.evadeMod) : ''}${modBox('special', '스페셜치', ninpoSpecial(c, auto))}`
      : '';
    const costMod = costOf(n) ? modBox('cost', '코스트 감소', 0) : '';
    /* 12-14 망령 「추가 대미지 자체는 붙일 수 있는거지?」: 【위광】의 계급 차 +1 처럼 조건이 붙은 추가 대미지는 사람이 판단한다 — 쓰기 전에 보정의 「대미지 +」에 적으면 회피 실패 때 함께 들어간다 */
    const dmgMod = attack ? modBox('dmg', '대미지 +', 0) : '';
    const modRow =
      rollMods || costMod || dmgMod
        ? `<details class="sgb-mods" ${preset ? 'open' : ''}><summary>보정</summary>${rollMods}${dmgMod}${costMod}</details>`
        : '';
    const label = !attack ? '쓰기' : cap > 1 && cap < 99 ? `쓰기 (${cap}명까지)` : '쓰기';
    return `${picks}<span class="sgb-sp"></span>${modRow}<button type="button" class="btn sm pri" data-ninpo="${index}|${cap}" ${locked ? 'disabled' : ''}>${label}</button>`;
  }
  /* 12-01 망령 「감정 수정이나 연출 수정 넣기도 · 좀 편하게 할 수 있도록」: 행동 칸의 「받는 수정」 줄 — 이 닌자에게 감정을 가진 닌자마다 단추(플러스 감정 +1 · 마이너스 감정 −1),
     GM 에게는 「연출 ＋1」. 누르면 다음 판정에 얹힐 값(emoMod · stageMod)에 바로 쌓이고 줄 끝의 합계가 바뀐다 — 이 칸에서 굴리는 판정 · 인법 모두에 들어간다 */
  function bonusRowHtml(c) {
    const givers = chars().filter(t => t.id !== c.id && !t.out && (t.emo || {})[c.id] && (isGm() || mine(t.id)));
    const emoBtns = givers
      .map(t => {
        const sign = emoSign(t.emo[c.id]);
        return `<button type="button" class="btn xs" data-bonusemo="${esc(t.id)}|${sign}">${esc(t.name)} · ${esc(t.emo[c.id])} ${sign > 0 ? '＋1' : '−1'}</button>`;
      })
      .join('');
    const stageBtn = isGm() ? '<button type="button" class="btn xs" data-bonusstage>연출 ＋1</button>' : '';
    if (!emoBtns && !stageBtn) return '';
    const now = (+c.emoMod || 0) + (+c.stageMod || 0);
    return `<div class="sgb-actline"><b class="small">받는 수정</b>${emoBtns}${stageBtn}<span class="sgb-tag ok" data-f="bonus" data-now="${now}">다음 판정 ${now > 0 ? '+' : ''}${now}</span></div>`;
  }
  /* 12-01 망령 「이거 UI는 무조건 개선해야겠다」「플롯 공개 끝난 이후엔 아래쪽에 자기 행동창이 있는게 나을 듯」: 행동 칸을 한 벌(actHtml · bindAct)로 —
     머리(얼굴 · 속도 · 코스트 · 펌블치 · 스페셜치) + 탭 넷(판정 / 인법 / 오의 / 정보 넘기기). 창(openAct)으로도 띄우고, 배틀 화면 왼쪽 내 칸(drawSide)에 붙는다.
     ACT_VIEW = 고른 탭 · 왼쪽 칸에 띄운 닌자 · 마지막으로 그린 내용(같으면 다시 그리지 않아 고르던 값이 안 날아간다) */
  const ACT_VIEW = { tab: '', dockId: '', drawn: '' };
  const ACT_TABS = [
    ['judge', '🎲 판정'],
    ['ninpo', '인법'],
    ['ougi', '오의'],
    ['give', '넘기기']
  ];
  /* 12-01 15:40 망령 「감정 맺기 거처 얻기 비밀 얻기는 그냥 판정으로 묶어서 고를 수 있게」: 판정 종류 = [값, 이름, 상대를 고르는가].
     판정 · 명중은 그냥 굴리고(judge), 감정 맺기는 emoJudge, 거처 · 비밀 얻기는 infoJudge */
  const JUDGE_MODES = [
    ['etc', '판정', false],
    ['hit', '명중', false],
    ['emo', '감정 맺기', true],
    ['거처', '거처 얻기', true],
    ['비밀', '비밀 얻기', true],
    [MUNDANE_MODE, '일반인 공격', true]
  ];
  const statHtml = (label, value) => `<span class="sgb-stat"><small>${label}</small>${value}</span>`;
  /* 12-01 15:40 망령 「위에 줄을 제대로 줄여. 늘어나지 않게 해」: 머리 줄은 한 줄 — 이름은 넘치면 말줄임, 수치 칸은 옆으로 나란히 */
  /* 12-01 16:59 망령 「코스트 펌블 스페셜치 같은 경우는 클릭해서 바꿀 수 있게」: 머리의 세 값은 눌러서 고치는 칸 — 코스트 = 이번 라운드에 쓴 양,
     펌블 = 지금 펌블치(고친 만큼이 fumbleMod 로 남아 속도 · 전장이 바뀌어도 따라간다), 스페셜 = 이 닌자의 스페셜치 */
  function actHeadHtml(c) {
    const cost = `<label class="sgb-stat" title="이번 라운드에 쓴 코스트 — 눌러서 고쳐요"><small>코스트</small><input type="number" data-f="cost" min="0" max="99" value="${+c.cost || 0}">${costLimit(c) != null ? '/' + costLimit(c) : ''}<span title="코스트 상한을 올리는 효과의 합 — 여러 효과는 모두 더해요">＋<input type="number" data-f="costUp" min="0" max="20" value="${+c.costUp || 0}"></span></label>`;
    const fumble = `<label class="sgb-stat" title="펌블치 — 눌러서 고쳐요(인법 · 배경 효과 등)"><small>펌블</small><input type="number" data-f="fumble" min="2" max="12" value="${fumbleOf(c)}"></label>`;
    const special = `<label class="sgb-stat" title="이 닌자의 모든 판정에 쓰는 스페셜치 — 장비 인법 등으로 바뀌면 여기서 고쳐요"><small>스페셜</small><input type="number" data-f="special" min="2" max="12" value="${specialOf(c)}"></label>`;
    const range = `<label class="sgb-stat" title="공격 인법의 간격을 늘리는 효과의 합(비행 우산 등) — 라운드가 넘어가도 남으니 효과가 끝나면 0 으로"><small>간격</small>＋<input type="number" data-f="rangeUp" min="-6" max="6" value="${+c.rangeUp || 0}"></label>`;
    return `<div class="sgb-acthead">${faceHtml(c)}<b>${esc(c.name)}</b><span class="sgb-sp"></span>${statHtml('속도', c.pos == null ? '대기' : c.pos)}${cost}${range}${fumble}${special}</div>`;
  }
  /* 12-01 15:40 망령 「판정 표를 첨부시키고 좀 더 시각적으로 … 특기는 특기표 칸 칠해둔걸 보여줘야 … 판정 값은 어떻게 편하게 보라고?」:
     특기표(여섯 분야 × 열한 줄)를 그대로 그린다 — 가진 특기는 칠하고, 칸마다 그 닌자의 목표값을 적는다(가진 특기 5 · 멀수록 큼 · 마비로 막힌 특기는 빼고 셈).
     칸을 누르면 그 특기로 고른다(숨은 칸 data-f="skill" 에 적는다).
     12-01 15:59 망령 「특기분야 사이의 공백 갭은 있는편이 판정난이도 눈으로 볼 때 좋지 않나?」: 분야 사이(와 양 끝)에 갭 줄을 둔다 — 메운 갭(특기분야의 양옆 · 시트에서 더 메운 것)은 칠한다.
     12-01 16:02 망령 「피해 입음에도 특기표 나오게」: 잃은 분야의 줄은 흐리게 · 줄 긋기(lost). 사격전 분야 고르기 창(openShot)에도 맞은 닌자의 특기표를 같이 보여 준다.
     skillGaps = 갭 여섯 칸(0 = 기술 왼쪽이자 요술 오른쪽, n = n번째 분야의 왼쪽) */
  function skillGaps(sheet) {
    const gaps = X().fieldGaps(sheet.field);
    (sheet.gapsX || []).forEach((filled, i) => {
      if (filled) gaps[i] = true;
    });
    return gaps;
  }
  function skillTableHtml(id, picked) {
    if (!X()) return '<div class="sgb-note">특기표를 읽는 중이에요…</div>';
    const sheet = sheetOf(id) || {};
    const owned = new Set(sheet.skills || []);
    const gaps = skillGaps(sheet);
    const life = (charOf(id) || {}).life || {};
    const lost = column => (life[FIELDS[column]] === false ? 'lost' : '');
    const gap = at => `<i class="gap ${gaps[at % 6] ? 'fill' : ''}"></i>`;
    const cell = (name, column) => {
      const goal = targetOf(id, name);
      return `<button type="button" class="${owned.has(name) && !lost(column) ? 'own' : ''} ${name === picked ? 'on' : ''} ${lost(column)}" data-skill="${esc(name)}" title="${esc(glossOf('특기', name))}"><span>${esc(name)}</span>${goal ? `<b>${goal.value}</b>` : ''}</button>`;
    };
    const line = cells => cells.map((html, i) => gap(i) + html).join('') + gap(6);
    return `<div class="sgb-skills">${line(FIELDS.map((f, i) => `<b class="${lost(i)}" data-field="${f}" title="${esc(glossOf('분야', f))}">${f}</b>`))}${X()
      .SKILLS.map(row => line(row.map(cell)))
      .join('')}</div>`;
  }
  function judgePaneHtml(c, others) {
    const first = ((sheetOf(c.id) || {}).skills || [])[0] || (X() ? X().SKILLS[0][0] : '');
    const modes = JUDGE_MODES.filter(row => row[0] !== MUNDANE_MODE || isMundane(c))
      .map(
        ([value, label], i) =>
          `<label><input type="radio" name="sgbMode_${esc(c.id)}" data-f="mode" value="${value}" ${i ? '' : 'checked'}><span>${label}</span></label>`
      )
      .join('');
    const people = others.map((t, i) => targetChipHtml(t, `type="radio" name="sgbTo_${esc(c.id)}" data-f="to" ${i ? '' : 'checked'}`)).join('');
    return `<div class="sgb-actline"><span class="sgb-seg">${modes}</span><span class="sgb-to" data-f="torow" hidden><b class="small">상대</b>${people || '<small class="muted">없음</small>'}</span></div><input type="hidden" data-f="skill" value="${esc(first)}">${skillTableHtml(c.id, first)}<div class="sgb-actline sgb-rollbar"><b data-f="skillname">《${esc(first)}》</b><span class="sgb-tag ok" data-f="goal"></span><label class="sgb-mod">보정 <input type="number" data-f="mod" value="0"></label><span class="sgb-sp"></span><button type="button" class="btn pri" data-f="roll">🎲 굴리기</button></div>${bonusRowHtml(c)}`;
  }
  const metaHtml = text => `<span class="sgb-meta">${esc(text)}</span>`;
  function ninpoCardHtml(c, n, index, foes, locked) {
    const goal = X() && X().POS[n.skill] ? targetOf(c.id, n.skill) : null;
    const metas = [
      `《${n.skill || '없음'}》`,
      `간격 ${n.range || '없음'}${rangeOf(n, c) != null && rangeOf(n, c) !== +n.range ? ` → ${rangeOf(n, c)}` : ''}`,
      `코스트 ${n.cost || '없음'}`,
      usedThisRound(c, n) ? '이번 라운드 사용함' : ''
    ]
      .filter(Boolean)
      .map(metaHtml)
      .join('');
    return `<div class="sgb-nin ${NINPO_KIND[n.type] || ''} ${locked ? 'locked' : ''}"><div class="sgb-ninhead"><b>${esc(n.n)}</b><span class="sgb-tag">${esc(n.type || '')}</span>${metas}${goal ? `<span class="sgb-meta goal">목표 ${goal.value}</span>` : ''}${locked ? '<span class="sgb-meta">🧿 저주로 봉인</span>' : ''}</div><div class="sgb-ninfx clamp" title="눌러서 펼쳐요">${esc(n.fx || '')}</div><div class="sgb-ninuse">${ninpoUseHtml(c, n, index, foes, locked)}</div></div>`;
  }
  function ougiUseHtml(c, o, index, others) {
    const base = OUGI_FX[o.fx] || {};
    const foes = ougiFoes(c, o, others);
    const cap = modHas(o, 'maxTargets');
    const stop = ougiBlock(c, o, c.id + '|' + o.n);
    if (stop) return `<small class="muted">${esc(stop)}</small>`;
    if (!base.target) return `<span class="sgb-sp"></span><button type="button" class="btn sm pri" data-ougi="${index}|">오의 쓰기</button>`;
    if (!foes.length) return '<small class="muted">사거리 안에 고를 수 있는 상대가 없어요</small>';
    /* 12-14 전체 검토: 범위공격은 사거리 안 모두가 처음부터 골라져 있어 내 종자(와 내 주인)까지 맞았다 — 그 둘은 꺼 둔 채로 시작한다(눌러서 넣을 수는 있다) */
    const mineSide = t => t.master === c.name || (c.master && c.master === t.name);
    const input = t =>
      base.many
        ? `type="checkbox" data-ougipick="${index}" ${mineSide(t) ? '' : 'checked'}`
        : `type="radio" name="sgbOugi${index}" data-ougipick="${index}"`;
    const limit = base.many ? (cap ? MOD_AUTO[cap].maxTargets : 99) : 1;
    return `${foes.map(t => targetChipHtml(t, input(t))).join('')}<span class="sgb-sp"></span><button type="button" class="btn sm pri" data-ougimany="${index}|${limit}">오의 쓰기${base.many && cap ? ` (${limit}명까지)` : ''}</button>`;
  }
  function ougiCardHtml(c, o, index, others) {
    const key = c.id + '|' + o.n;
    const known =
      knowers(key)
        .map(t => t.name)
        .join(' · ') || '없음';
    const metas = [`《${o.skill || ''}》`, ...(o.insight ? ['간파 판정 필요'] : []), ...modsOf(o).map(m => `개조 ${m}`), `아는 닌자 ${known}`]
      .map(metaHtml)
      .join('');
    /* 12-19 시노비 피드백 「불사신 오의 사용이력을 수동조정도 가능하게」: 쓴 횟수는 눌러서 고치는 칸(battle.sg.used) — 잘못 쓴 오의를 되돌릴 때 */
    const uses = `<label class="sgb-meta" title="이 오의를 쓴 횟수 — 잘못 썼으면 고쳐요(불사신 회복 · 횟수 제한이 이 값을 봐요)"><input type="number" data-ougiuses="${esc(key)}" min="0" max="20" value="${usesOf(key)}" style="width:40px">번 씀</label>`;
    return `<div class="sgb-nin ougi" ${decoStyle(ougiDeco(o))}><div class="sgb-ninhead">${decoLeadHtml(ougiDeco(o))}<b>『${esc(o.n)}』</b>${decoSubHtml(ougiDeco(o))}<span class="sgb-tag">${esc(o.fx || '')}</span>${metas}${uses}</div><div class="sgb-ninfx clamp" title="눌러서 펼쳐요">${ougiInfoHtml(o)}</div><div class="sgb-ninuse">${ougiUseHtml(c, o, index, others)}</div></div>`;
  }
  function givePaneHtml(c, sheet, others, noItems) {
    const options = giveOptions(c, sheet, noItems);
    if (!options.length)
      return '<div class="sgb-note">넘길 것이 아직 없어요 — 얻은 거처 · 비밀 · 오의 정보와 소지품을 넘길 수 있어요(내 비밀 · 거처 · 오의는 넘길 수 없어요).</div>';
    return `<div class="sgb-actline"><select data-f="info">${options.map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join('')}</select><span class="small">을(를)</span><select data-f="giveto"><option value="">모두에게 공개</option>${others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}에게만</option>`).join('')}<option value="gm">GM 에게만</option></select><span class="sgb-sp"></span><button type="button" class="btn sm pri" data-f="give">넘기기</button></div><div class="sgb-note">한 사람에게만 넘기면 내용은 귓속말로 가고, 「넘겼다」는 사실만 모두에게 보여요. 소지품은 닌자 한 명을 골라 넘겨요.</div>`;
  }
  /* 「행동 끝」 단추 — 머리 줄이 넘치지 않게 탭 줄 오른쪽 끝에 둔다(18:11 넓은 화면에서 머리 줄이 밀리는 것을 보고 옮김) */
  const actedHtml = c =>
    phase() === 'open' && c.pos != null
      ? `<span class="sgb-sp"></span><button type="button" class="btn xs sgb-actedbtn ${c.acted ? 'pri' : ''}" data-acted="${esc(c.id)}" title="이번 라운드 행동을 끝냈는지 — 같은 속도가 모두 끝나면 모아 둔 대미지가 들어가요">${c.acted ? '행동 끝 ✓' : '행동 끝'}</button>`
      : '';
  function actHtml(id) {
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const curse = lockedOf(c, 'ninpo_lock');
    const others = chars().filter(t => t.id !== id && !t.out);
    const foesIn = others.filter(fighting);
    const foes = n => {
      const range = rangeOf(n, c);
      return foesIn.filter(t => c.pos == null || t.pos == null || canReach(c, t, range));
    };
    const ninpo = (sheet.ninpo || []).map((n, i) => ninpoCardHtml(c, n, i, foes(n), curse.includes(n.n))).join('') + ritesHtml(c, sheet);
    const ougi = (sheet.ougi || []).map((o, i) => ougiCardHtml(c, o, i, others)).join('');
    const panes = {
      judge: judgePaneHtml(c, others),
      ninpo: ninpo || '<div class="sgb-note">읽을 수 있는 인법이 없어요 — 시트에서 비공개로 둔 인법은 본인과 GM 화면에만 나와요.</div>',
      ougi: ougi || '<div class="sgb-note">읽을 수 있는 오의가 없어요.</div>',
      give: givePaneHtml(c, sheet, others)
    };
    const count = { ninpo: (sheet.ninpo || []).length, ougi: (sheet.ougi || []).length };
    const tabs = ACT_TABS.map(
      ([key, label]) => `<button type="button" data-acttab="${key}">${label}${count[key] ? ` <small>${count[key]}</small>` : ''}</button>`
    ).join('');
    return `${actHeadHtml(c)}<div class="sgb-tabs">${tabs}${actedHtml(c)}</div>${ACT_TABS.map(([key]) => `<div class="sgb-pane" data-actpane="${key}">${panes[key]}</div>`).join('')}`;
  }
  /* 고른 탭만 보이게 — 고른 적이 없으면 전투 중에는 인법, 아니면 판정. only 를 주면 그 탭으로(창을 그 탭으로 열 때 — 고른 탭 기억은 안 바꾼다) */
  function showActTab(root, picked, only) {
    if (picked) ACT_VIEW.tab = picked;
    const tab = only || ACT_VIEW.tab || (phase() === 'open' ? 'ninpo' : 'judge');
    root.querySelectorAll('[data-acttab]').forEach(b => b.classList.toggle('on', b.dataset.acttab === tab));
    root.querySelectorAll('[data-actpane]').forEach(pane => (pane.hidden = pane.dataset.actpane !== tab));
  }
  function addBonus(root, id, button) {
    const step = button.dataset.bonusemo != null ? +button.dataset.bonusemo.split('|')[1] : 1;
    const label = root.querySelector('[data-f="bonus"]');
    const now = +label.dataset.now + step;
    label.dataset.now = now;
    label.textContent = `다음 판정 ${now > 0 ? '+' : ''}${now}`;
    if (button.dataset.bonusemo != null) sendEmoMod(button.dataset.bonusemo.split('|')[0], id);
    else giveStageMod(id, 1);
  }
  function clickNinpo(root, id, button) {
    const [index, cap] = button.dataset.ninpo.split('|');
    const picked = [...root.querySelectorAll(`[data-ninpick="${index}"]:checked`)].map(x => x.value);
    if (!picked.length && root.querySelector(`[data-ninpick="${index}"]`)) return A().toast('상대를 한 명 이상 골라 주세요');
    if (picked.length > +cap) return A().toast(`이 인법은 ${cap}명까지만 고를 수 있어요`);
    const modOf = key => +(root.querySelector(`[data-ninmod="${index}|${key}"]`) || {}).value || 0;
    /* 12-01 17:19 망령 「최후의 일격은 서포트+공격 인법 조합 가능해」: 서포트 인법은 써도 이어지고, 공격 인법을 쓰면 그 뒤 사망 */
    const last = !!charOf(id).lastStrike && ((sheetOf(id) || {}).ninpo || [])[+index].type === '공격';
    useNinpoAct(id, +index, picked, {
      hit: modOf('hit'),
      evade: modOf('evade'),
      special: modOf('special') || null,
      cost: modOf('cost'),
      dmg: modOf('dmg')
    }).then(used => used && last && die(id, '최후의 일격을 날렸어요'));
  }
  function clickOugi(root, id, button) {
    if (button.dataset.ougi != null) return useOugi(id, +button.dataset.ougi.split('|')[0], []);
    const [index, cap] = button.dataset.ougimany.split('|');
    const picked = [...root.querySelectorAll(`[data-ougipick="${index}"]:checked`)].map(x => x.value);
    if (!picked.length) return A().toast('상대를 한 명 이상 골라 주세요');
    if (picked.length > +cap) return A().toast(`【인원한정】 — ${cap}명까지만 고를 수 있어요`);
    useOugi(id, +index, picked);
  }
  /* 판정 칸(judgePaneHtml)에 누르기를 단다 — 행동 칸과 RP 의 판정 창(openJudge)이 같이 쓴다. done = 굴린 뒤 부르는 것(창이면 닫기) */
  function bindJudge(root, id, done) {
    const field = name => root.querySelector(`[data-f="${name}"]`);
    const picked = name => (root.querySelector(`[data-f="${name}"]:checked`) || {}).value;
    const pickSkill = name => {
      field('skill').value = name;
      field('skillname').textContent = `《${name}》`;
      const goal = X() && X().POS[name] ? targetOf(id, name) : null;
      field('goal').textContent = goal ? `목표 ${goal.value}` : '목표 직접 입력';
      root.querySelectorAll('[data-skill]').forEach(b => b.classList.toggle('on', b.dataset.skill === name));
    };
    const showMode = () => {
      field('torow').hidden = !JUDGE_MODES.find(row => row[0] === picked('mode'))[2];
    };
    pickSkill(field('skill').value);
    showMode();
    root.querySelectorAll('[data-f="mode"]').forEach(input => (input.onchange = showMode));
    root.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.skill) return pickSkill(b.dataset.skill);
      if (b.dataset.bonusemo != null || b.dataset.bonusstage != null) return addBonus(root, id, b);
      if (b.dataset.f !== 'roll') return;
      const mode = picked('mode');
      const skill = field('skill').value;
      const mod = +field('mod').value || 0;
      const targetId = picked('to');
      if (JUDGE_MODES.find(row => row[0] === mode)[2] && !targetId) return A().toast('상대를 골라 주세요');
      done();
      if (mode === 'emo') return emoJudge(id, targetId, skill, mod);
      if (mode === MUNDANE_MODE) return mundaneAttack(id, targetId, skill, mod);
      if (mode === 'etc' || mode === 'hit') return judge(id, skill, { kind: mode, mod });
      return infoJudge(id, targetId, mode, skill, mod);
    });
  }
  /* 행동 칸에 누르기를 단다. done = 굴린 뒤 · 정보를 넘긴 뒤 부르는 것(창이면 닫기, 왼쪽 칸이면 아무것도 안 함) */
  function bindAct(root, id, done, onlyTab) {
    const field = name => root.querySelector(`[data-f="${name}"]`);
    showActTab(root, '', onlyTab);
    bindJudge(root.querySelector('[data-actpane="judge"]'), id, done);
    field('cost').onchange = e => {
      const value = Math.max(0, +e.target.value || 0);
      A().set(path(id, 'cost'), value || null);
      A().sysLog(`${charOf(id).name} — 이번 라운드 코스트 ${value}`, 'battle');
    };
    field('costUp').onchange = e => {
      const value = Math.max(0, +e.target.value || 0);
      A().set(path(id, 'costUp'), value || null);
      A().sysLog(`${charOf(id).name} — 코스트 상한 +${value}`, 'battle');
    };
    field('rangeUp').onchange = e => {
      const value = Math.max(-6, Math.min(6, +e.target.value || 0));
      A().set(path(id, 'rangeUp'), value || null);
      A().sysLog(`${charOf(id).name} — 공격 인법 간격 ${value >= 0 ? '+' : ''}${value}`, 'battle');
    };
    field('fumble').onchange = e => {
      const c = charOf(id);
      const value = Math.min(12, Math.max(2, +e.target.value || 2));
      A().set(path(id, 'fumbleMod'), value - (fumbleOf(c) - (+c.fumbleMod || 0)) || null);
      A().sysLog(`${c.name} — 펌블치 ${value}`, 'battle');
    };
    field('special').onchange = e => {
      const value = Math.min(12, Math.max(2, +e.target.value || 12));
      A().set(path(id, 'special'), value === 12 ? null : value);
      A().sysLog(`${charOf(id).name} — 스페셜치 ${value}`, 'battle');
    };
    root.addEventListener('change', e => {
      const key = e.target.dataset.ougiuses;
      if (key) setOugiUses(key, e.target.value);
    });
    root.addEventListener('click', e => {
      const fx = e.target.closest('.sgb-ninfx.clamp');
      if (fx) return fx.classList.toggle('open');
      const b = e.target.closest('button');
      if (!b) return;
      const D = b.dataset;
      if (D.acttab) return showActTab(root, D.acttab);
      if (D.f === 'give') {
        giveInfo(id, field('info').value, field('giveto').value);
        return done();
      }
      if (D.ritestep) {
        riteStep(id, D.ritestep);
        return done();
      }
      if (D.ninpo != null) return clickNinpo(root, id, b);
      if (D.ougi != null || D.ougimany != null) return clickOugi(root, id, b);
    });
  }
  /* tab 을 주면 그 탭으로 연다(RP 카드의 「인법」) */
  function openAct(id, tab) {
    const modal = A().openModal(
      `<div class="sgb-actwin">${actHtml(id)}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-x>닫기</button></div>`
    );
    modal.querySelector('[data-x]').onclick = () => A().closeModal();
    bindAct(modal.querySelector('.sgb-actwin'), id, () => A().closeModal(), tab);
  }
  /* RP 카드의 「판정」: 판정 칸만 있는 창 — 종류(판정 · 명중 · 감정 맺기 · 거처 얻기 · 비밀 얻기) · 상대 · 특기표 · 보정 */
  function openJudge(id) {
    const c = charOf(id);
    const others = chars().filter(t => t.id !== id && !t.out);
    const modal = A().openModal(
      `<div class="mhead"><h2>${esc(c.name)} — 판정</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="sgb-pane sgb-judgewin">${judgePaneHtml(c, others)}</div>`
    );
    bindJudge(modal.querySelector('.sgb-judgewin'), id, () => A().closeModal());
  }
  /* 12-01 15:16 망령 「참전 인원의 상태를 플롯 아래쪽에 가로 1렬로 세우고 본인의 행동 요소나 상태 등을 지금의 인원 상태 위치에」:
     왼쪽 칸 = 내가 다루는 닌자 한 명의 상태 패널 + 행동 칸(늘 떠 있다 — 15:05 의 「아래 행동 칸」을 여기로 옮김). PL 은 자기 닌자, GM 은 아래 참전 줄에서 누른 닌자.
     그린 내용이 같으면 다시 그리지 않는다(고르던 값이 안 날아가게) */
  function sideChar(list) {
    const able = list.filter(c => canEdit(c.id));
    return able.find(c => c.id === ACT_VIEW.dockId) || able.find(c => mine(c.id)) || able.find(c => !seated(c.id)) || able[0] || null;
  }
  function drawSide(now) {
    const side = ROOT.querySelector('.sgb-side');
    const empty = `<div class="sgb-note">${isGm() ? '「닌자 불러오기」로 세션 노트의 닌자 시트를 받아요.' : '내 닌자가 없어요 — 「자리」에서 내 닌자에 앉으면 여기에 상태와 행동 칸이 나와요.'}</div>`;
    const bar = now
      ? `<div class="sgb-sidebar"><b>${isGm() ? '아래 참전 줄에서 닌자를 눌러 바꿔요' : '내 닌자'}</b><span class="sgb-sp"></span><button type="button" class="btn xs" data-sum="${esc(now.id)}">📜 한 장 요약</button></div>`
      : '';
    const html = now ? `${bar}${panelHtml(now)}<div class="sgb-actwin">${actHtml(now.id)}</div>` : empty;
    if (html === ACT_VIEW.drawn && side.firstChild) return;
    ACT_VIEW.drawn = html;
    side.innerHTML = html;
    if (now) bindAct(side.querySelector('.sgb-actwin'), now.id, () => {});
  }
