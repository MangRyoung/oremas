  /* ── 조각 07_act.js — 정보 넘기기 · 행동 창 ── */
  /* 정보 넘기기: 비밀 · 거처 · 오의를 모두에게(채팅) 또는 한 사람에게(귓속말). 귓속말일 때는 「넘겼다」는 사실만 모두에게 보인다 */
  async function giveInfo(id, what, to) {
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const art = (sheet.ougi || []).find(o => what === '오의:' + o.n);
    const text = art
      ? `오의 『${art.n}』 — ${art.fx || ''} · 지정특기 《${art.skill || ''}》${art.str ? ' · 강점 ' + art.str : ''}${art.weak ? ' · 약점 ' + art.weak : ''}${art.desc ? '\n' + art.desc : ''}`
      : what === '비밀'
        ? `비밀 — ${sheet.secret || '(시트에 비밀이 비어 있어요)'}`
        : '거처를 알려 줬어요';
    const label = art ? '오의 정보' : what;
    if (art)
      await A().setMany(
        (to ? [to] : chars().map(t => t.id)).filter(t => t !== id && t !== 'gm').map(t => [['battle', 'sg', 'know', id + '|' + art.n, t], true])
      );
    if (!to) return A().sysLog(`【정보 공개】 ${c.name}의 ${label}\n${text}`, 'battle');
    const toName = to === 'gm' ? 'GM' : (charOf(to) || {}).name || to;
    await S().addLog(A().ST.room, A().ST.secret, 'whisper', c.name, { t: `【${c.name}의 ${label}】\n${text}`, to, toName });
    A().sysLog(`${c.name} → ${toName} : ${label}을(를) 넘겼어요`, 'battle');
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
     12-01 망령 「범위계가 아닌 인법은 한 명만」: 자동화 구문에 범위가 없으면 한 명만(동그라미 고르기), 범위N 이면 N명까지 · 범위면 원하는 만큼(체크) */
  const faceHtml = c => `<span class="sgb-face" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}"></span>`;
  function ninpoUseHtml(c, n, index, foes, locked) {
    if (n.type === '장비') return '<small class="muted">장비 — 늘 적용</small>';
    const attack = n.type === '공격';
    if (attack && !foes.length) return '<small class="muted">간격 안에 상대가 없어요</small>';
    const auto = X() ? X().ninpoAuto(n) : {};
    const cap = +auto.many || 1;
    const rolls = X() && X().POS[n.skill];
    const checked = foes.length === 1 || cap >= foes.length;
    const picks = attack
      ? foes
          .map(
            t =>
              `<label class="sgb-pill"><input type="${cap > 1 ? 'checkbox' : 'radio'}" name="sgbNin${index}" data-ninpick="${index}" value="${esc(t.id)}" ${checked ? 'checked' : ''}>${faceHtml(t)}${esc(t.name)}</label>`
          )
          .join('')
      : '';
    const modBox = (key, label, value) =>
      `<label class="sgb-mod">${label} <input type="number" data-ninmod="${index}|${key}" value="${+value || 0}"></label>`;
    const modRow = rolls
      ? `<span class="sgb-mods">${modBox('hit', attack ? '명중' : '판정', auto.hitMod)}${attack ? modBox('evade', '회피', auto.evadeMod) : ''}${modBox('special', '스페셜치', ninpoSpecial(c, auto))}</span>`
      : '';
    const label = !attack ? '쓰기' : cap > 1 ? `고른 상대에게 쓰기${cap < 99 ? ` (${cap}명까지)` : ''}` : '이 상대에게 쓰기';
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
     머리(얼굴 · 속도 · 코스트 · 펌블치 · 스페셜치) + 탭 넷(판정 · 교류 / 인법 / 오의 / 정보 넘기기). 창(openAct)으로도 띄우고, 플롯이 공개되면 배틀 화면 아래(drawDock)에 붙는다.
     ACT_VIEW = 고른 탭 · 아래 칸에 띄운 닌자 · 마지막으로 그린 내용(같으면 다시 그리지 않아 고르던 값이 안 날아간다) */
  const ACT_VIEW = { tab: '', dockId: '', drawn: '' };
  const ACT_TABS = [
    ['judge', '🎲 판정 · 교류'],
    ['ninpo', '인법'],
    ['ougi', '오의'],
    ['give', '정보 넘기기']
  ];
  const JUDGE_KINDS = [
    ['etc', '그 밖'],
    ['hit', '명중'],
    ['info', '정보'],
    ['emo', '감정']
  ];
  const statHtml = (label, value) => `<span class="sgb-stat"><small>${label}</small>${value}</span>`;
  function actHeadHtml(c) {
    const special = `<label class="sgb-stat" title="이 닌자의 모든 판정에 쓰는 스페셜치 — 장비 인법 등으로 바뀌면 여기서 고쳐요"><small>스페셜치</small><input type="number" data-f="special" min="2" max="12" value="${specialOf(c)}"></label>`;
    return `<div class="sgb-acthead">${faceHtml(c)}<b>${esc(c.name)}</b>${statHtml('속도', c.pos == null ? '대기' : c.pos)}${statHtml('코스트', `${+c.cost || 0}${c.pos != null ? ' / ' + c.pos : ''}`)}${statHtml('펌블치', fumbleOf(c))}${special}</div>`;
  }
  function judgePaneHtml(c, skills, others) {
    const kinds = JUDGE_KINDS.map(
      ([value, label], i) =>
        `<label><input type="radio" name="sgbKind_${esc(c.id)}" data-f="kind" value="${value}" ${i ? '' : 'checked'}><span>${label}</span></label>`
    ).join('');
    const roll = `<div class="sgb-actline"><select data-f="skill" title="판정할 특기">${skills.map(k => `<option>${esc(k)}</option>`).join('')}</select><span class="sgb-seg" title="판정 종류">${kinds}</span><label class="sgb-mod">보정 <input type="number" data-f="mod" value="0"></label><span class="sgb-tag ok" data-f="goal"></span><span class="sgb-sp"></span><button type="button" class="btn pri" data-f="roll">🎲 판정 굴리기</button></div>`;
    const people = others
      .map(
        (t, i) =>
          `<label class="sgb-pill"><input type="radio" name="sgbTo_${esc(c.id)}" data-f="to" value="${esc(t.id)}" ${i ? '' : 'checked'}>${faceHtml(t)}${esc(t.name)}</label>`
      )
      .join('');
    const social = others.length
      ? `<div class="sgb-actline"><b class="small">상대에게</b>${people}<span class="sgb-sp"></span><button type="button" class="btn sm" data-social="emo" title="위에서 고른 특기 · 보정으로 굴려요. 성공하면 감정표를 굴려요">감정 맺기</button>${INFO_KINDS.map(what => `<button type="button" class="btn sm" data-social="${what}" title="위에서 고른 특기 · 보정으로 정보 판정 — 성공하면 그 상대의 ${what}을(를) 얻은 것으로 적어요">${what} 얻기</button>`).join('')}</div>`
      : '';
    return `${roll}${bonusRowHtml(c)}${social}`;
  }
  const metaHtml = text => `<span class="sgb-meta">${esc(text)}</span>`;
  function ninpoCardHtml(c, n, index, foes, locked) {
    const goal = X() && X().POS[n.skill] ? targetOf(c.id, n.skill) : null;
    const metas = [`《${n.skill || '없음'}》`, `간격 ${n.range || '없음'}`, `코스트 ${n.cost || '없음'}`].map(metaHtml).join('');
    return `<div class="sgb-nin ${n.type === '공격' ? 'attack' : ''} ${locked ? 'locked' : ''}"><div class="sgb-ninhead"><b>${esc(n.n)}</b><span class="sgb-tag">${esc(n.type || '')}</span>${metas}${goal ? `<span class="sgb-meta goal">목표 ${goal.value}</span>` : ''}${locked ? '<span class="sgb-meta">🧿 저주로 봉인</span>' : ''}</div><div class="sgb-ninfx">${esc(n.fx || '')}</div><div class="sgb-ninuse">${ninpoUseHtml(c, n, index, foes, locked)}</div></div>`;
  }
  function ougiUseHtml(c, o, index, others) {
    const base = OUGI_FX[o.fx] || {};
    const foes = ougiFoes(c, o, others);
    const cap = modHas(o, 'maxTargets');
    const stop = ougiBlock(c, o, c.id + '|' + o.n);
    const none = '<small class="muted">사거리 안에 고를 수 있는 상대가 없어요</small>';
    if (stop) return `<small class="muted">${esc(stop)}</small>`;
    if (!base.target) return `<span class="sgb-sp"></span><button type="button" class="btn sm pri" data-ougi="${index}|">오의 쓰기</button>`;
    if (!foes.length) return none;
    if (!base.many) {
      return foes
        .map(t => `<button type="button" class="sgb-pill go" data-ougi="${index}|${esc(t.id)}">${faceHtml(t)}${esc(t.name)}에게</button>`)
        .join('');
    }
    const picks = foes
      .map(
        t =>
          `<label class="sgb-pill"><input type="checkbox" data-ougipick="${index}" value="${esc(t.id)}" checked>${faceHtml(t)}${esc(t.name)}</label>`
      )
      .join('');
    return `${picks}<span class="sgb-sp"></span><button type="button" class="btn sm pri" data-ougimany="${index}|${cap ? MOD_AUTO[cap].maxTargets : 99}">고른 상대에게 쓰기${cap ? ` (${MOD_AUTO[cap].maxTargets}명까지)` : ''}</button>`;
  }
  function ougiCardHtml(c, o, index, others) {
    const key = c.id + '|' + o.n;
    const known =
      knowers(key)
        .map(t => t.name)
        .join(' · ') || '없음';
    const metas = [
      `《${o.skill || ''}》`,
      ...(o.insight ? ['간파 판정 필요'] : []),
      ...modsOf(o).map(m => `개조 ${m}`),
      `${usesOf(key)}번 씀`,
      `아는 닌자 ${known}`
    ]
      .map(metaHtml)
      .join('');
    return `<div class="sgb-nin ougi"><div class="sgb-ninhead"><b>『${esc(o.n)}』</b><span class="sgb-tag">${esc(o.fx || '')}</span>${metas}</div><div class="sgb-ninfx">${ougiInfoHtml(o)}</div><div class="sgb-ninuse">${ougiUseHtml(c, o, index, others)}</div></div>`;
  }
  function givePaneHtml(sheet, others) {
    return `<div class="sgb-actline"><select data-f="info">${INFO_KINDS.map(what => `<option>${what}</option>`)
      .reverse()
      .join(
        ''
      )}${(sheet.ougi || []).map(o => `<option value="오의:${esc(o.n)}">오의 『${esc(o.n)}』</option>`).join('')}</select><span class="small">을(를)</span><select data-f="giveto"><option value="">모두에게 공개</option>${others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}에게만</option>`).join('')}<option value="gm">GM 에게만</option></select><span class="sgb-sp"></span><button type="button" class="btn sm pri" data-f="give">넘기기</button></div><div class="small muted">한 사람에게만 넘기면 내용은 귓속말로 가고, 「넘겼다」는 사실만 모두에게 보여요.</div>`;
  }
  function actHtml(id) {
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const skills = X() ? X().SKILLS.flat() : [];
    const curse = lockedOf(c, 'ninpo_lock');
    const others = chars().filter(t => t.id !== id && !t.out);
    const foes = n => {
      const range = rangeOf(n);
      return others.filter(t => c.pos == null || t.pos == null || range == null || Math.abs(t.pos - c.pos) <= range);
    };
    const ninpo = (sheet.ninpo || []).map((n, i) => ninpoCardHtml(c, n, i, foes(n), curse.includes(n.n))).join('');
    const ougi = (sheet.ougi || []).map((o, i) => ougiCardHtml(c, o, i, others)).join('');
    const panes = {
      judge: judgePaneHtml(c, skills, others),
      ninpo: ninpo || '<div class="sgb-note">읽을 수 있는 인법이 없어요 — 시트에서 비공개로 둔 인법은 본인과 GM 화면에만 나와요.</div>',
      ougi: ougi || '<div class="sgb-note">읽을 수 있는 오의가 없어요.</div>',
      give: givePaneHtml(sheet, others)
    };
    const count = { ninpo: (sheet.ninpo || []).length, ougi: (sheet.ougi || []).length };
    const tabs = ACT_TABS.map(
      ([key, label]) => `<button type="button" data-acttab="${key}">${label}${count[key] ? ` <small>${count[key]}</small>` : ''}</button>`
    ).join('');
    return `${actHeadHtml(c)}<div class="sgb-tabs">${tabs}</div>${ACT_TABS.map(([key]) => `<div class="sgb-pane" data-actpane="${key}">${panes[key]}</div>`).join('')}`;
  }
  /* 고른 탭만 보이게 — 고른 적이 없으면 전투 중에는 인법, 아니면 판정 */
  function showActTab(root, picked) {
    if (picked) ACT_VIEW.tab = picked;
    const tab = ACT_VIEW.tab || (phase() === 'open' ? 'ninpo' : 'judge');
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
    useNinpo(id, +index, picked, { hit: modOf('hit'), evade: modOf('evade'), special: modOf('special') || null });
  }
  function clickOugi(root, id, button) {
    if (button.dataset.ougi != null) {
      const [index, targetId] = button.dataset.ougi.split('|');
      return useOugi(id, +index, targetId ? [targetId] : []);
    }
    const [index, cap] = button.dataset.ougimany.split('|');
    const picked = [...root.querySelectorAll(`[data-ougipick="${index}"]:checked`)].map(x => x.value);
    if (!picked.length) return A().toast('상대를 한 명 이상 골라 주세요');
    if (picked.length > +cap) return A().toast(`【인원한정】 — ${cap}명까지만 고를 수 있어요`);
    useOugi(id, +index, picked);
  }
  /* 행동 칸에 누르기를 단다. done = 교류 · 정보 넘기기를 한 뒤 부르는 것(창이면 닫기, 아래 칸이면 아무것도 안 함) */
  function bindAct(root, id, done) {
    const field = name => root.querySelector(`[data-f="${name}"]`);
    const picked = name => (root.querySelector(`[data-f="${name}"]:checked`) || {}).value;
    const rollWith = () => ({ skill: field('skill').value, mod: +field('mod').value || 0 });
    const showGoal = () => {
      const goal = X() && X().POS[field('skill').value] ? targetOf(id, field('skill').value) : null;
      field('goal').textContent = goal ? `목표 ${goal.value}` : '목표 직접 입력';
    };
    showActTab(root, '');
    showGoal();
    field('skill').onchange = showGoal;
    field('special').onchange = e => {
      const value = Math.min(12, Math.max(2, +e.target.value || 12));
      A().set(path(id, 'special'), value === 12 ? null : value);
      A().sysLog(`${charOf(id).name} — 스페셜치 ${value}`, 'battle');
    };
    root.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const D = b.dataset;
      if (D.acttab) return showActTab(root, D.acttab);
      if (D.f === 'roll') return judge(id, rollWith().skill, { kind: picked('kind'), mod: rollWith().mod });
      if (D.f === 'give') {
        giveInfo(id, field('info').value, field('giveto').value);
        return done();
      }
      if (D.social) {
        const { skill, mod } = rollWith();
        const targetId = picked('to');
        done();
        return D.social === 'emo' ? emoJudge(id, targetId, skill, mod) : infoJudge(id, targetId, D.social, skill, mod);
      }
      if (D.bonusemo != null || D.bonusstage != null) return addBonus(root, id, b);
      if (D.ninpo != null) return clickNinpo(root, id, b);
      if (D.ougi != null || D.ougimany != null) return clickOugi(root, id, b);
    });
  }
  function openAct(id) {
    const modal = A().openModal(
      `<div class="sgb-actwin">${actHtml(id)}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-x>닫기</button></div>`
    );
    modal.querySelector('[data-x]').onclick = () => A().closeModal();
    bindAct(modal.querySelector('.sgb-actwin'), id, () => A().closeModal());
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
