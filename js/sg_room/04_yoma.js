  /* ── 조각 04_yoma.js — 종자 · 일반인 · 요마화 ── */
  /* 12-01 21:13 망령 「안한 것 계속 계속 해」 — 종자(규칙 23): 시트의 「주인」 칸(master — 주인 이름)으로 잇는다. 주인이 탈락하면 종자도 탈락하고,
     주인의 통솔력(세션 노트 sg_db leadOf — 계급으로 정해짐)보다 많은 종자가 나와 있으면 알린다. 종자는 닌자도구를 갖지 않는다(02_load fromSheet) */
  const followersOf = c => chars().filter(t => t.master && t.master === c.name && t.id !== c.id);
  const followerOutOps = id =>
    followersOf(charOf(id))
      .filter(t => !t.out)
      .map(t => [path(t.id, 'out'), true]);
  function leadWarning() {
    for (const c of chars()) {
      const here = followersOf(c).filter(t => !t.out).length;
      const lead = X() && X().leadOf ? X().leadOf((sheetOf(c.id) || {}).rank) : null;
      if (here && lead != null && here > lead) A().toast(`${c.name}의 종자가 ${here}명 — 통솔력 ${lead}을(를) 넘어요`);
    }
  }
  /* 일반인(규칙 19.03): 플롯치는 늘 0 이고 고른 수는 예측치(guess) — 예측치와 같은 속도이거나 속도 0 인 상대만 노릴 수 있다.
     닌자 쪽은 간격과 상관없이 일반인을 노린다. 전투 중 펌블치는 2(속도 0 이라 fumbleOf 가 그대로 2 를 낸다) */
  const isMundane = c => c.kind === '일반인';
  const plotOps = (c, plot) =>
    isMundane(c)
      ? [
          [path(c.id, 'pos'), 0],
          [path(c.id, 'guess'), plot]
        ]
      : [[path(c.id, 'pos'), plot]];
  function canReach(c, t, range) {
    if (isMundane(t)) return true;
    if (isMundane(c)) return t.pos === 0 || t.pos === c.guess;
    return range == null || Math.abs(t.pos - c.pos) <= range;
  }
  /* 요마화(규칙 24.04): 생명력 칸 하나를 「부정」으로 — 잃은 것으로 치고 taint 에 적어 둔다. 그 장면 동안 요마화(yoma)이고, 요마화 중에는 생명력과 상관없이 특기를 모두 쓴다(targetOf).
     요마화할 때마다 이형 표 1D6(이미 가진 이형이면 다시 굴린다) — 가진 이형(forms)은 요마화할 때마다 모두 발현한다. 전투가 끝나면 요마화는 풀리고 부정 · 이형은 남는다.
     자동으로 들어가는 이형: 4 코스트 상한 +3 · 5 【접근전 공격】 대미지 2 · 6 이 닌자의 공격에 대한 회피 · 오의 파훼 −1. 1~3 의 요마 인법은 이름만 알린다(시트에 직접 넣는다).
     세션 끝의 제어 판정 · 부정 회복은 자동화하지 않았다 */
  const FORM_TABLE = [
    { ninpo: ['부루부루', '카미가쿠시', '요스즈메', '사냥개', '오우마가토키', '쿄고츠'] },
    { ninpo: ['노부스마', '츠쿠모가미', '미코시', '코다마', '누에', '나마하게'] },
    { ninpo: ['햐쿠메', '돈코우', '아라하바키', '원령', '오니비', '히루코'] },
    { text: '코스트 상한 = 플롯치 + 3 · 장비 인법 【뒤흔드는 소리】 습득', costUp: 3 },
    { text: '【접근전 공격】의 접근전 대미지가 2점', melee: 2 },
    { text: '이 닌자의 공격에 대한 회피 판정 · 오의 파훼 판정에 −1', evade: -1 }
  ];
  const YOMA_BG = '마인';
  const MELEE_BASIC = '접근전공격';
  const formText = f => (f.n ? `요마 인법 【${f.n}】` : FORM_TABLE[f.no - 1].text);
  const formKey = f => f.no + ':' + (f.n || '');
  const formSum = (c, key) => (c.yoma ? (c.forms || []).reduce((sum, f) => sum + (+FORM_TABLE[f.no - 1][key] || 0), 0) : 0);
  /* 요마화한 닌자가 【접근전 공격】을 쓰면 대미지를 이형 5 의 값으로 */
  function yomaDmg(c, n, dmg) {
    const melee = formSum(c, 'melee');
    if (!melee || String(n.n || '').replace(/\s/g, '') !== MELEE_BASIC) return dmg;
    return [{ kind: '접근전', n: melee }];
  }
  function rollForm(have) {
    for (let tries = 0; tries < 60; tries++) {
      const no = d6();
      const row = FORM_TABLE[no - 1];
      const made = row.ninpo ? { no, n: row.ninpo[d6() - 1] } : { no };
      if (!have.some(f => formKey(f) === formKey(made))) return made;
    }
    return null;
  }
  const canYoma = c => !c.yoma && !c.out && canEdit(c.id) && (isGm() || ((sheetOf(c.id) || {}).bg || []).some(b => b.n === YOMA_BG));
  /* 패널 이름 옆 꼬리표: 종자의 주인 · 일반인의 예측치 · 요마화(누르면 이형 목록이 풍선으로) · 요마화 단추 */
  function kindTagsHtml(c) {
    const tags = [];
    if (c.master) tags.push(`<span class="sgb-tag" title="종자 — 주인이 탈락하면 함께 탈락해요">종자 · ${esc(c.master)}</span>`);
    if (isMundane(c) && c.guess != null)
      tags.push(`<span class="sgb-tag" title="예측치 — 이 속도의 상대와 속도 0 의 상대만 노릴 수 있어요">예측 ${c.guess}</span>`);
    const forms = (c.forms || []).map(formText).join('\n');
    const taint = (c.taint || []).length ? `부정: ${c.taint.join(' · ')}\n` : '';
    if (c.yoma) tags.push(`<span class="sgb-tag out" title="${esc(taint + forms)}">👹 요마화 · 이형 ${(c.forms || []).length}</span>`);
    if (!c.yoma && (c.forms || []).length && canEdit(c.id))
      tags.push(
        `<button type="button" class="sgb-tag" data-control="${esc(c.id)}" title="제어 판정 — 요마화를 한 세션의 끝에 굴려요">제어 판정</button>`
      );
    if (!c.yoma && canYoma(c))
      tags.push(
        `<button type="button" class="sgb-tag" data-yoma="${esc(c.id)}" title="${esc(taint + (forms || '요마화 — 생명력 칸 하나를 부정으로 바꾸고 이형 표를 굴려요'))}">요마화</button>`
      );
    tags.push(bossTagHtml(c));
    return tags.join('');
  }
  function openYoma(id) {
    const c = charOf(id);
    const free = FIELDS.filter(f => (c.life || {})[f] !== false);
    if (!free.length) return A().toast('부정으로 바꿀 생명력 칸이 없어요');
    const modal = A().openModal(
      `<h3>요마화 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">부정으로 바꿀 생명력 칸을 골라요. 부정은 잃은 것으로 치고 세션 동안 회복되지 않아요. 요마화는 이 장면 동안 이어지고, 그동안에는 생명력과 상관없이 특기를 모두 써요.</div><div class="row" style="gap:6px;flex-wrap:wrap">${free.map(f => `<button type="button" class="btn sm" data-yomafield="${f}">${f}</button>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><button type="button" class="btn" data-x>닫기</button></div>`
    );
    modal.addEventListener('click', e => {
      const b = e.target.closest('[data-yomafield]');
      if (!b) return;
      A().closeModal();
      becomeYoma(id, b.dataset.yomafield);
    });
  }
  async function becomeYoma(id, field) {
    const c = charOf(id);
    const made = rollForm(c.forms || []);
    const forms = (c.forms || []).concat(made ? [made] : []);
    await A().setMany([
      [path(id, 'life', field), false],
      [path(id, 'taint'), (c.taint || []).concat(field)],
      [path(id, 'yoma'), true],
      [path(id, 'forms'), forms]
    ]);
    const lines = [`👹 【요마화】 ${c.name} — 「${field}」 생명력이 부정이 됐어요`];
    if (made) lines.push(`🎲 이형 표 ${made.no} → ${formText(made)}`);
    if (forms.length > 1) lines.push(`발현한 이형: ${forms.map(formText).join(' / ')}`);
    A().sysLog(lines.join('\n'), 'battle');
  }
  /* 12-01 21:33 망령 「계속 계속 해~~」 — 일반인의 공격(규칙 19.03.01): 판정 종류 「일반인 공격」 — 아무 특기로 명중 판정, 맞으면 상대가 같은 특기로 회피,
     실패하면 접근전 대미지 1점(명중이 스페셜이면 1D6점). 공개된 전투에서는 예측치와 같은 속도 · 속도 0 의 상대만 */
  const MUNDANE_MODE = 'mundane';
  async function mundaneAttack(id, targetId, skill, mod) {
    const c = charOf(id);
    const t = charOf(targetId);
    if (phase() === 'open' && t.pos != null && !canReach(c, t, null))
      return A().toast(`${t.name}은(는) 예측치(${c.guess})와 속도가 달라 노릴 수 없어요`);
    await judge(id, skill, {
      kind: 'hit',
      mod,
      label: `명중 (일반인의 공격 → ${t.name})`,
      then: r =>
        r.ok
          ? A().set(path(t.id, 'pend'), {
              skill,
              from: c.name,
              by: id,
              n: '일반인의 공격',
              dmg: [{ kind: '접근전', n: r.special ? d6() : 1 }],
              hencho: [],
              mod: 0
            })
          : null
    });
  }
  /* 일반인의 【비밀】을 얻었을 때(규칙 19.02.01): 【비밀】과 아직 안 밝혀진 페르소나의 【진실】 가운데 무작위 — 【진실】이 나오면 확산 정보라 방에 알리고, 【비밀】은 얻지 못한다.
     돌려줌 = 밝혀진 페르소나 줄(온 시트를 가진 화면) · true(내용을 모르는 화면 — 숨은 수만 안다) · null(【비밀】 쪽) */
  function mundaneTruth(t) {
    const sheet = sheetOf(t.id) || {};
    const rows = (sheet.persona || []).filter(p => !p.pub);
    const hidden = rows.length || +(sheet.hid || {}).persona || 0;
    if (!isMundane(t) || !hidden) return null;
    const pick = Math.floor(Math.random() * (hidden + 1));
    return pick ? rows[pick - 1] || true : null;
  }
  function truthOut(c, t, truth) {
    const what = truth.n ? `「${truth.n}」${truth.type ? ` (${truth.type})` : ''}\n${truth.fx || ''}` : '페르소나의 【진실】 하나';
    A().sysLog(
      `【진실 공개】 ${c.name} → ${t.name}: ${what}\n확산 정보예요 — GM 이 세션 노트 시트에서 그 페르소나를 공개로 바꿔 주세요. 【비밀】은 얻지 못했어요`,
      'battle'
    );
  }
  /* 제어 판정(규칙 24.04.02): 요마화를 한 PC 가 세션 끝에 — 2D6 으로 요술 분야의 특기를 무작위로 정해 판정. 가진 이형 수만큼 −, 쓴 공적점만큼 +.
     성공하면 부정을 원하는 만큼 회복(남긴 부정 수만큼 이형을 남김), 실패하면 요마가 된다 — 결과는 알리기만 하고 시트는 사람이 고친다 */
  const SORCERY_COL = 5;
  function openControl(id) {
    const c = charOf(id);
    const forms = (c.forms || []).length;
    const modal = A().openModal(
      `<h3>제어 판정 — ${esc(c.name)}</h3><div class="small muted" style="margin-bottom:8px">요술 분야에서 2D6 으로 고른 특기로 판정해요. 이형 ${forms}개 → −${forms}. 판정 전에 쓴 공적점 1점마다 +1.</div><label class="row" style="gap:8px;align-items:center">쓸 공적점 <input type="number" data-controlmerit min="0" max="99" value="0" style="width:70px"></label><div class="row" style="justify-content:flex-end;gap:6px;margin-top:10px"><button type="button" class="btn" data-x>닫기</button><button type="button" class="btn pri" data-controlgo>굴리기</button></div>`
    );
    modal.querySelector('[data-controlgo]').onclick = () => {
      const merit = Math.max(0, +modal.querySelector('[data-controlmerit]').value || 0);
      A().closeModal();
      controlJudge(id, merit);
    };
  }
  async function controlJudge(id, merit) {
    const c = charOf(id);
    const forms = (c.forms || []).length;
    const pick = d6() + d6();
    const skill = X().SKILLS[pick - 2][SORCERY_COL];
    A().sysLog(
      `【제어 판정】 ${c.name} — 2D6 = ${pick} → 《${skill}》 · 이형 ${forms}개 −${forms}${merit ? ` · 공적점 ${merit}점 +${merit}` : ''}`,
      'battle'
    );
    await judge(id, skill, {
      kind: 'etc',
      calm: true,
      mod: merit - forms,
      label: '제어 판정',
      then: r =>
        A().sysLog(
          r.ok
            ? `${c.name} — 제어 성공: 부정을 원하는 만큼 회복할 수 있어요(남긴 부정 수만큼 이형이 남아요)`
            : `${c.name} — 제어 실패: 완전히 요마로 변해요(이후 NPC 요마)`,
          'battle'
        )
    });
  }
  /* 12-01 21:45 망령 「남은거 계속 계 속 해」 — 보스 요마(규칙 24.02): GM 이 상태이상 줄의 꼬리표를 누를 때마다 없음 → 폭위 1 → 폭위 2 → 군세(boss).
     폭위 n = 속도 0 처리가 끝난 뒤의 추가 공격 n회(중급요마 1 · 상급요마 2)를 플롯 공개 때 알리고, 라운드가 끝날 때도 상태이상 회복 판정을 한다(08_hencho cureRolls).
     군세 = 라운드 끝에 원군을 알린다. 추가 공격 자체와 원군 · 친위대를 내보내는 것은 GM 이 한다 */
  const BOSS_MODES = ['', '폭위 1', '폭위 2', '군세'];
  const bossRage = c => (/^폭위/.test(c.boss || '') ? +c.boss.split(' ')[1] : 0);
  const bossTagHtml = c => {
    if (!isGm()) return c.boss ? `<span class="sgb-tag out">보스 · ${esc(c.boss)}</span>` : '';
    if (!c.boss && c.kind !== '요마') return '';
    return `<button type="button" class="sgb-tag ${c.boss ? 'out' : ''}" data-boss="${esc(c.id)}" title="보스 요마 — 누를 때마다 없음 → 폭위 1(중급요마) → 폭위 2(상급요마) → 군세">${c.boss ? '보스 · ' + esc(c.boss) : '보스 아님'}</button>`;
  };
  async function nextBoss(id) {
    const c = charOf(id);
    const next = BOSS_MODES[(BOSS_MODES.indexOf(c.boss || '') + 1) % BOSS_MODES.length];
    await A().set(path(id, 'boss'), next || null);
    A().sysLog(`${c.name} — ${next ? '보스 요마: ' + next : '보스 표시를 뗐어요'}`, 'battle');
  }
  function bossRevealLog() {
    const lines = chars()
      .filter(c => !c.out && bossRage(c))
      .map(c => `폭위 — ${c.name}: 속도 0 처리가 끝난 뒤 추가 공격 ${bossRage(c)}회 (코스트 · 같은 이름 제한은 그대로 · 오의는 못 써요)`);
    if (lines.length) A().sysLog(lines.join('\n'), 'battle');
  }
  async function bossRoundEnd() {
    for (const c of chars().filter(x => !x.out && x.boss)) {
      if (bossRage(c)) await cureRolls(c);
      else A().sysLog(`군세 — ${c.name}: 자신 말고 동료가 3명 이하면 정해 둔 저급요마 1명을 원군으로 참가시킬 수 있어요`, 'battle');
    }
  }
