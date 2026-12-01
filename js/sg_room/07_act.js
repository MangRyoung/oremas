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
              `<label class="sgb-many"><input type="${cap > 1 ? 'checkbox' : 'radio'}" name="sgbNin${index}" data-ninpick="${index}" value="${esc(t.id)}" ${checked ? 'checked' : ''}> ${esc(t.name)}</label>`
          )
          .join('')
      : '';
    const modBox = (key, label, value) =>
      `<label class="sgb-mod">${label} <input type="number" data-ninmod="${index}|${key}" value="${+value || 0}"></label>`;
    const modRow = rolls
      ? modBox('hit', attack ? '명중 보정' : '판정 보정', auto.hitMod) +
        (attack ? modBox('evade', '회피 보정', auto.evadeMod) : '') +
        modBox('special', '스페셜치', ninpoSpecial(c, auto))
      : '';
    const label = !attack ? '쓰기' : cap > 1 ? `고른 상대에게 쓰기${cap < 99 ? ` (${cap}명까지)` : ''}` : '이 상대에게 쓰기';
    return `${picks}${modRow}<button type="button" class="btn xs pri" data-ninpo="${index}|${cap}" ${locked ? 'disabled' : ''}>${label}</button>`;
  }
  /* 12-01 망령 「감정 수정이나 연출 수정 넣기도 · 좀 편하게 할 수 있도록」: 행동 창의 「받는 수정」 줄 — 이 닌자에게 감정을 가진 닌자마다 단추(플러스 감정 +1 · 마이너스 감정 −1),
     GM 에게는 「연출 ＋1」. 누르면 다음 판정에 얹힐 값(emoMod · stageMod)에 바로 쌓이고 줄 끝의 합계가 바뀐다 — 이 창에서 굴리는 판정 · 인법 모두에 들어간다 */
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
    return `<div class="row sgb-give" style="gap:6px;margin-bottom:10px;flex-wrap:wrap"><b class="small">받는 수정</b>${emoBtns}${stageBtn}<span class="sgb-tag ok" id="sgbBonusNow" data-now="${now}">다음 판정 ${now > 0 ? '+' : ''}${now}</span></div>`;
  }
  function openAct(id) {
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const skills = X() ? X().SKILLS.flat() : [];
    const curse = lockedOf(c, 'ninpo_lock');
    const foes = n => {
      const range = rangeOf(n);
      return chars().filter(t => t.id !== id && !t.out && (c.pos == null || t.pos == null || range == null || Math.abs(t.pos - c.pos) <= range));
    };
    const ninpo = (sheet.ninpo || [])
      .map((n, i) => {
        const locked = curse.includes(n.n);
        const goal = X() && X().POS[n.skill] ? targetOf(id, n.skill) : null;
        const who = ninpoUseHtml(c, n, i, foes(n), locked);
        return `<div class="sgb-nin ${locked ? 'locked' : ''}"><div><b>${esc(n.n)}</b> <span class="sgb-tag">${esc(n.type || '')}</span> <small class="muted">《${esc(n.skill || '없음')}》 · 간격 ${esc(n.range || '없음')} · 코스트 ${esc(n.cost || '없음')}${goal ? ` · 목표 ${goal.value}` : ''}${locked ? ' · 🧿 저주로 봉인' : ''}</small></div><div class="small">${esc(n.fx || '')}</div><div class="row" style="gap:4px;margin-top:3px;flex-wrap:wrap;align-items:center">${who}</div></div>`;
      })
      .join('');
    const others = chars().filter(t => t.id !== id && !t.out);
    const ougi = (sheet.ougi || [])
      .map((o, i) => {
        const base = OUGI_FX[o.fx] || {};
        const foes = ougiFoes(c, o, others);
        const cap = modHas(o, 'maxTargets');
        const stop = ougiBlock(c, o, id + '|' + o.n);
        const none = '<small class="muted">사거리 안에 고를 수 있는 상대가 없어요</small>';
        const single = () =>
          foes.map(t => `<button type="button" class="btn xs pri" data-ougi="${i}|${esc(t.id)}">→ ${esc(t.name)}</button>`).join('') || none;
        const many = () =>
          foes.length
            ? `${foes.map(t => `<label class="sgb-many"><input type="checkbox" data-ougipick="${i}" value="${esc(t.id)}" checked> ${esc(t.name)}</label>`).join('')}<button type="button" class="btn xs pri" data-ougimany="${i}|${cap ? MOD_AUTO[cap].maxTargets : 99}">고른 상대에게 쓰기${cap ? ` (${MOD_AUTO[cap].maxTargets}명까지)` : ''}</button>`
            : none;
        const btns = stop
          ? `<small class="muted">${esc(stop)}</small>`
          : !base.target
            ? `<button type="button" class="btn xs pri" data-ougi="${i}|">오의 쓰기</button>`
            : base.many
              ? many()
              : single();
        return `<div class="sgb-nin"><b>『${esc(o.n)}』</b> <span class="sgb-tag">${esc(o.fx || '')}</span> <small class="muted">《${esc(o.skill || '')}》${modsOf(o).length ? ' · 개조 ' + esc(modsOf(o).join(' · ')) : ''} · ${usesOf(id + '|' + o.n)}번 씀 · 아는 닌자 ${esc(
          knowers(id + '|' + o.n)
            .map(t => t.name)
            .join(' · ') || '없음'
        )}</small>${ougiInfoHtml(o)}<div class="row" style="gap:4px;margin-top:3px">${btns}</div></div>`;
      })
      .join('');
    const infoRow = `<div class="row sgb-give" style="gap:6px;margin-top:10px"><b class="small">정보 넘기기</b><select id="sgbInfo"><option>비밀</option><option>거처</option>${(sheet.ougi || []).map(o => `<option value="오의:${esc(o.n)}">오의 『${esc(o.n)}』</option>`).join('')}</select><select id="sgbTo"><option value="">모두에게 공개</option>${others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}에게만</option>`).join('')}<option value="gm">GM 에게만</option></select><button class="btn sm" id="sgbGive">넘기기</button></div>`;
    const emoRow = others.length
      ? `<div class="row sgb-give" style="gap:6px;margin-bottom:10px"><b class="small">상대에게</b><select id="sgbEmoTo">${others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select><button class="btn sm" id="sgbEmoGo" title="위에서 고른 특기 · 보정으로 굴려요. 성공하면 감정표를 굴려요">감정 맺기</button><select id="sgbInfoWhat">${INFO_KINDS.map(what => `<option>${what}</option>`).join('')}</select><button class="btn sm" id="sgbInfoGo" title="위에서 고른 특기 · 보정으로 정보 판정 — 성공하면 그 상대의 거처나 비밀을 얻은 것으로 적어요">정보 얻기</button></div>`
      : '';
    const m = A().openModal(
      `<h3>${esc(c.name)} — 행동</h3><div class="small muted" style="margin-bottom:8px">속도 ${c.pos == null ? '대기' : c.pos} · 이번 라운드 코스트 ${+c.cost || 0}${c.pos != null ? ' / ' + c.pos : ''} · 펌블치 ${fumbleOf(c)} · <label class="sgb-mod">스페셜치 <input type="number" id="sgbSpecial" min="2" max="12" value="${specialOf(c)}" title="이 닌자의 모든 판정에 쓰는 스페셜치 — 장비 인법 등으로 바뀌면 여기서 고쳐요"></label></div>
      <div class="row" style="gap:6px;margin-bottom:10px"><select id="sgbSkill">${skills.map(k => `<option>${esc(k)}</option>`).join('')}</select><select id="sgbKind"><option value="etc">그 밖의 판정</option><option value="hit">명중 판정</option><option value="info">정보 판정</option><option value="emo">감정 판정</option></select><input type="number" id="sgbMod" value="0" style="width:64px" title="보정"><button class="btn sm pri" id="sgbRoll">판정 굴리기</button></div>
      ${bonusRowHtml(c)}
      ${emoRow}
      <div class="sgb-acts">${ninpo || '<div class="small muted">읽을 수 있는 인법이 없어요 — 시트에서 비공개로 둔 인법은 본인과 GM 화면에만 나와요.</div>'}${ougi}</div>
      ${infoRow}
      <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn ghost" data-x>닫기</button></div>`
    );
    m.querySelector('#sgbGive').onclick = () => {
      giveInfo(id, m.querySelector('#sgbInfo').value, m.querySelector('#sgbTo').value);
      A().closeModal();
    };
    m.querySelector('[data-x]').onclick = () => A().closeModal();
    m.querySelector('#sgbSpecial').onchange = e => {
      const value = Math.min(12, Math.max(2, +e.target.value || 12));
      A().set(path(id, 'special'), value === 12 ? null : value);
      A().sysLog(`${c.name} — 스페셜치 ${value}`, 'battle');
    };
    if (emoRow)
      m.querySelector('#sgbEmoGo').onclick = () => {
        const targetId = m.querySelector('#sgbEmoTo').value;
        const skill = m.querySelector('#sgbSkill').value;
        const mod = +m.querySelector('#sgbMod').value || 0;
        A().closeModal();
        emoJudge(id, targetId, skill, mod);
      };
    if (emoRow)
      m.querySelector('#sgbInfoGo').onclick = () => {
        const targetId = m.querySelector('#sgbEmoTo').value;
        const what = m.querySelector('#sgbInfoWhat').value;
        const skill = m.querySelector('#sgbSkill').value;
        const mod = +m.querySelector('#sgbMod').value || 0;
        A().closeModal();
        infoJudge(id, targetId, what, skill, mod);
      };
    m.querySelector('#sgbRoll').onclick = () =>
      judge(id, m.querySelector('#sgbSkill').value, { kind: m.querySelector('#sgbKind').value, mod: +m.querySelector('#sgbMod').value || 0 });
    m.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.bonusemo != null || b.dataset.bonusstage != null) {
        const step = b.dataset.bonusemo != null ? +b.dataset.bonusemo.split('|')[1] : 1;
        const label = m.querySelector('#sgbBonusNow');
        const now = +label.dataset.now + step;
        label.dataset.now = now;
        label.textContent = `다음 판정 ${now > 0 ? '+' : ''}${now}`;
        if (b.dataset.bonusemo != null) sendEmoMod(b.dataset.bonusemo.split('|')[0], id);
        else giveStageMod(id, 1);
      } else if (b.dataset.ninpo != null) {
        const [index, cap] = b.dataset.ninpo.split('|');
        const picked = [...m.querySelectorAll(`[data-ninpick="${index}"]:checked`)].map(x => x.value);
        if (!picked.length && m.querySelector(`[data-ninpick="${index}"]`)) return A().toast('상대를 한 명 이상 골라 주세요');
        if (picked.length > +cap) return A().toast(`이 인법은 ${cap}명까지만 고를 수 있어요`);
        const modOf = key => +(m.querySelector(`[data-ninmod="${index}|${key}"]`) || {}).value || 0;
        useNinpo(id, +index, picked, { hit: modOf('hit'), evade: modOf('evade'), special: modOf('special') || null });
      } else if (b.dataset.ougi != null) {
        const [index, targetId] = b.dataset.ougi.split('|');
        useOugi(id, +index, targetId ? [targetId] : []);
      } else if (b.dataset.ougimany != null) {
        const [index, cap] = b.dataset.ougimany.split('|');
        const picked = [...m.querySelectorAll(`[data-ougipick="${index}"]:checked`)].map(x => x.value);
        if (!picked.length) return A().toast('상대를 한 명 이상 골라 주세요');
        if (picked.length > +cap) return A().toast(`【인원한정】 — ${cap}명까지만 고를 수 있어요`);
        useOugi(id, +index, picked);
      }
    });
  }
