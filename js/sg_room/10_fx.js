  /* ── 조각 10_fx.js — 연출: 수리검 · 인법 줄 · 오의 컷인 · 상태 보고 울리기 ── */
  /* 12-01 망령 「이펙트나 효과음은?」: 상태가 바뀐 것을 보고 이 화면에서 울린다 — 플롯 공개(번쩍 + 쾅) · 생명력을 잃음(패널 흔들림 + 타격음) */
  /* 12-01 망령 「플롯 공개 때 수리검 연출」: 에리어를 가로지르는 수리검 여섯 개 — 1초 뒤에 치운다 */
  function shuriken(area) {
    area.querySelectorAll('.sgb-shu').forEach(x => x.remove());
    for (let k = 0; k < 6; k++) {
      const star = document.createElement('i');
      star.className = 'sgb-shu';
      star.style.top = 8 + k * 14 + '%';
      star.style.animationDelay = k * 0.07 + 's';
      area.appendChild(star);
      setTimeout(() => star.remove(), 1400);
    }
  }
  /* 12-01 망령 「오의랑 인법 사용은 연출」: 인법 · 오의를 쓰면 battle.sg.fx 에 한 줄을 적고, 모두의 화면이 그것을 보고 에리어 위에 그린다.
     이름 띠 + 쓴 닌자에서 상대에게 긋는 먹 줄 + 상대 둘레 고리. 오의는 붉은 해가 번지고 화면이 잠깐 가라앉는다 (컷인이 지난 뒤에 나오게 늦춘다) */
  const FX_TIME = { ninpo: [0, 1700], ougi: [1500, 2600], judge: [0, 1700] };
  function tokenAt(area, id) {
    const token = area.querySelector(`.sgb-tk[data-id="${CSS.escape(id)}"]`);
    if (!token) return null;
    const box = token.getBoundingClientRect();
    const base = area.getBoundingClientRect();
    return { x: box.left - base.left + box.width / 2, y: box.top - base.top + box.height / 2 };
  }
  function fxStroke(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    return `<i class="sgb-fxline" style="left:${from.x}px;top:${from.y}px;width:${Math.hypot(dx, dy)}px;transform:rotate(${Math.atan2(dy, dx)}rad)"></i><i class="sgb-fxring" style="left:${to.x}px;top:${to.y}px"></i>`;
  }
  /* 오의 컷인: 화면 가득 — 붓 띠 · 쓴 닌자의 얼굴 · 오의 이름 · 연출 대사. 포켓몬 쪽 컷인(OM_CUTIN.fire)은 쓰지 않는다.
     12-01 17:26 꾸밈(fx.deco): 띠 빛깔 · 뒤에 큰 문양 · 부제 · 전용 그림(있으면 둥근 초상 대신 네모 그림) */
  function ougiCut(fx) {
    const c = charOf(fx.id) || {};
    const deco = fx.deco || {};
    const image = deco.cut || c.image || '';
    const cut = document.createElement('div');
    cut.className = 'sgb-cut';
    if (deco.tint) cut.style.setProperty('--oc', deco.tint);
    const face = `<span class="sgb-cutface ${deco.cut ? 'art' : ''}" style="${image ? `background-image:url('${cssu(image)}')` : ''}">${image ? '' : esc((c.name || '').slice(0, 1))}</span>`;
    const mark = deco.mark ? `<i class="sgb-cutmark">${esc(deco.mark)}</i>` : '';
    const sub = deco.sub ? `<small class="sgb-cutsub">${esc(deco.sub)}</small>` : '';
    cut.innerHTML = `<i class="sgb-cutband"></i>${mark}<div class="sgb-cutin">${face}<div class="sgb-cuttext"><small>${esc(c.name || '')} · 오의 · ${esc(fx.tag)}</small><b>『${esc(fx.n)}』</b>${sub}${fx.line ? `<em>${esc(fx.line)}</em>` : ''}</div></div>`;
    document.body.appendChild(cut);
    sound('ougi', deco.se);
    setTimeout(() => cut.remove(), FX_TIME.ougi[0] + 300);
  }
  /* 12-01 망령 「응 시노비 전용 모양 가자」: 판정 결과 띠 — 화면 위쪽에 먹 붓 자국, 그 위에 주사위 두 눈 · 누구의 무슨 판정 · 결과 · 달성치/목표.
     결과마다 먹 빛이 다르다 (JUDGE_TONE): 성공 먹빛 · 스페셜 금빛 · 실패 흐린 먹 · 펌블 주홍 */
  const JUDGE_TONE = { 성공: 'ok', 스페셜: 'special', 실패: 'fail', 펌블: 'fumble' };
  const DICE_FACE = '⚀⚁⚂⚃⚄⚅';
  function judgeBand(fx) {
    document.querySelectorAll('.sgb-jb').forEach(x => x.remove());
    const band = document.createElement('div');
    band.className = `sgb-jb ${JUDGE_TONE[fx.n] || 'ok'}`;
    const dice = (fx.dice || []).map(n => DICE_FACE[n - 1] || '').join('');
    band.innerHTML = `<div class="sgb-jbin"><i class="sgb-jbink"></i><i class="sgb-jbdot d1"></i><i class="sgb-jbdot d2"></i><i class="sgb-jbdot d3"></i><span class="sgb-jbdice">${dice}</span><div class="sgb-jbtext"><small>${esc(fx.tag || '')}</small><b>${esc(fx.n)}</b><em>${esc(fx.line || '')}</em></div></div>`;
    document.body.appendChild(band);
    sound('dice');
    if (fx.n === '펌블') setTimeout(() => sound('fumble'), 600);
    setTimeout(() => band.remove(), FX_TIME.judge[1]);
  }
  function stageFx(fx) {
    if (fx.kind === 'judge') return judgeBand(fx);
    if (fx.kind === 'ougi') ougiCut(fx);
    if (!ROOT || !ROOT.isConnected) return;
    const area = ROOT.querySelector('.sgb-area');
    const from = tokenAt(area, fx.id);
    if (!from) return;
    const [wait, length] = FX_TIME[fx.kind] || FX_TIME.ninpo;
    setTimeout(() => {
      if (!area.isConnected) return;
      const targets = (fx.to || []).map(id => tokenAt(area, id)).filter(Boolean);
      const layer = document.createElement('div');
      layer.className = `sgb-fx ${fx.kind} ${fx.tag === '공격' || fx.kind === 'ougi' ? 'hit' : 'aid'}`;
      layer.innerHTML = `${fx.kind === 'ougi' ? `<i class="sgb-fxsun" style="left:${from.x}px;top:${from.y}px"></i>` : ''}${targets.map(to => fxStroke(from, to)).join('') || `<i class="sgb-fxring self" style="left:${from.x}px;top:${from.y}px"></i>`}<div class="sgb-fxname"><small>${esc(fx.kind === 'ougi' ? '오의 · ' + fx.tag : '인법 · ' + fx.tag)}</small><b>${esc(fx.n)}</b>${fx.line ? `<em>${esc(String(fx.line).split('\n')[0].slice(0, 60))}</em>` : ''}</div>`;
      area.appendChild(layer);
      if (fx.kind !== 'ougi') sound(fx.tag === '공격' ? 'swing' : 'support');
      setTimeout(() => layer.remove(), length);
    }, wait);
  }
  /* 12-01 망령 「공격과 타격 좀 더 괜찮은 효과음이랑, 이펙트도 넣어」: 생명력을 잃으면 토큰이 흔들리고, 그 위에 붉은 칼자국 두 줄 · 번쩍 · 잃은 점수(−n)가 떠오른다 */
  function hurtMark(token, lost) {
    if (!token) return;
    token.classList.remove('hurt');
    void token.offsetWidth;
    token.classList.add('hurt');
    const mark = document.createElement('i');
    mark.className = 'sgb-slash';
    mark.style.left = token.style.left;
    mark.style.top = token.style.top;
    mark.innerHTML = `<b>−${lost}</b>`;
    token.parentElement.appendChild(mark);
    setTimeout(() => mark.remove(), 1000);
  }
  const SEEN = { phase: '', life: {}, fx: null };
  const lifeLeft = c => FIELDS.filter(f => (c.life || {})[f] !== false).length + (+c.ex || 0) - (+c.exLost || 0);
  /* 12-01 15:25 망령 「RP 에선 다이스 굴림 이펙트가 안보이는 것 같기도?」: 연출 줄(battle.sg.fx)을 보는 일을 따로 떼어, 배틀 탭(effects)과 RP 띠(drawRpBar) 둘 다에서 부른다 —
     판정 띠 · 오의 컷인은 화면 전체에 뜨는 것이라 RP 탭에서도 나오고, 속도 에리어 위에 그리는 줄 · 고리만 배틀 탭에서 */
  function watchFx() {
    const fx = meta().fx;
    if (fx && SEEN.fx != null && fx.t !== SEEN.fx) stageFx(fx);
    SEEN.fx = fx ? fx.t : 0;
  }
  function effects(L) {
    if (SEEN.phase === 'plot' && phase() === 'open') {
      const area = ROOT.querySelector('.sgb-area');
      area.classList.remove('flash');
      void area.offsetWidth;
      area.classList.add('flash');
      setTimeout(() => area.classList.remove('flash'), 600);
      sound('reveal');
      shuriken(area);
    }
    SEEN.phase = phase();
    watchFx();
    for (const c of L) {
      const now = lifeLeft(c);
      if (SEEN.life[c.id] != null && now < SEEN.life[c.id]) {
        hurtMark(ROOT.querySelector(`.sgb-tk[data-id="${CSS.escape(c.id)}"]`), SEEN.life[c.id] - now);
        sound('hit');
      }
      SEEN.life[c.id] = now;
    }
  }
