/* 공격 한 번 — 웹툴 공격 창(openAttack)과 받는 쪽 HP 창(openHp)을 화면 없이 그대로 돌린다 (12-15 — 그전엔 「굴리기 → 적용」을 손으로 옮겨 적었다).
   창은 lib/formdom.js 의 가짜 창(칸 값만 든다)으로 받고, 시뮬은 단추(굴리기 · 적용)만 누른다. 창의 칸은 웹툴이 채운 기본값 그대로 — 사람이 손으로 바꾸던 칸은 건드리지 않는다.
   시뮬이 하는 것: 대상 고르기(창이 못 정했을 때) · 은열쇠 카드(H.cards) · 웹툴이 뒤로 미뤄 연 공격 창 이어 내기(useQDrain).
   지시가 보는 기대 대미지(estimate) · 변화기 고르기(statusPick)는 굴리지 않는 어림이라 아직 손으로 옮긴 것이다. */
'use strict';
/* 11-01 은열쇠(시뮬): 보험형 배틀 카드 — H.cards = {list:[{tid,eff:'reroll'|'noCrit',used}], turn:{tid:턴}} · 트레이너마다 한 턴 1장 */
/* 11-04 망령 「아군에겐 못써야 의미있지」: 세 칸 방식(H.cards.own)이면 그 포켓몬의 트레이너 카드만 (ownTid) */
function cardTake(H, eff, turn, ownTid) {
  const C = H && H.cards;
  if (!C) return null;
  C.turn = C.turn || {};
  const c = (C.list || []).find(
    x => !x.used && x.eff === eff && C.turn[x.tid] !== turn && (!C.own || !ownTid || x.tid === ownTid) && (!x.pay || x.pay())
  );
  /* 11-01 코스트: 낼 수 있을 때만 */ if (!c) return null;
  c.used = true;
  C.turn[c.tid] = turn;
  return c;
}
/* 창 안의 타이머(효과 글 덧붙이기)와 웹툴이 뒤로 미뤄 부른 것(다음 공격 창 · 폼체인지)이 돌게 한다 */
const tick = async n => {
  for (let i = 0; i < (n || 3); i++) await new Promise(r => setImmediate(r));
};
/* 웹툴 공격 창(openAttack)에 넘길 인자.
   o.open = 웹툴이 스스로 열려던 창(기술사용 · 반사 · 추가 공격 · 행동 순서의 추가 행동)의 인자 그대로 · o.mvObj = 기술 목록에 없는 기술(이름으로 — 창이 기술 DB 에서 붙인다) ·
   그 밖 = 지시로 고른 기술(웹툴 목록의 번호 — numberedMoves). 지시한 뒤에 못 내게 됐으면(도발 · 사슬묶기 …) 열지 않는다 */
function openArgs(H, atk, idx, targets, o) {
  const tg = (targets || []).slice();
  const withTargets = opt => (tg.length ? Object.assign({}, opt, { targets: tg, preT: 1 }) : opt);
  if (o.open) return o.open.targets && o.open.targets.length ? o.open : withTargets(o.open);
  if (o.mvObj) return withTargets({ mvName: o.mvObj.name, by: o.by || '추가 행동', rangeDone: 1, skipSt: o.skipSt || '' });
  if (!H.fn.numberedMoves(atk).some(mv => mv._i === idx)) return null;
  return withTargets({ mvIdx: idx, skipSt: o.skipSt || '' });
}
/* 「굴리기」를 누른다 — 창이 쥔 값 묶음(RESULT · ACCKEEP)을 돌려준다. 굴리지 못했으면(실패 조건 · 못 내는 기술) null */
function pressRoll(W, md) {
  W.__SIM.aenv = null;
  md.querySelector('#aroll').onclick();
  const env = W.__SIM.aenv;
  /* 행동 판정은 통과했지만 그 뒤에 멈췄으면(대상 없음 · 실패 조건) RESULT 는 판정 줄만 든다(mv 없음) — 굴리지 못한 것으로 */
  const R = env && env.ALIVE && env.ALIVE.RESULT;
  return R && (R.mv || R.check) ? env.ALIVE : null;
}
/* 은열쇠 「명중 다시」: 웹툴 단추와 같은 길 — 다른 대상의 결과는 그대로 두고(ACCKEEP) 다시 굴린다. accOnly = 명중만 다시(요정의 장난 — 맞으면 급소 · 부가효과 그대로) */
function rerollTarget(W, md, live, at, accOnly) {
  const keep = {};
  live.RESULT.targets.forEach((r, j) => {
    if (j !== at && r.slot) keep[r.slot] = r;
  });
  live.ACCKEEP = keep;
  if (accOnly) live.ACCWAS = { r: live.RESULT.targets[at], once: live.RESULT.once };
  try {
    md.querySelector('#aroll').onclick();
  } finally {
    live.ACCKEEP = null;
    live.ACCWAS = null;
  }
}
/* 굴림 결과의 칸(급소 · 부가효과)을 끈다 — 웹툴이 칸에 걸어 둔 다시 계산이 돈다 */
function uncheck(W, md, sel) {
  const box = md.querySelector(sel);
  if (!box || !box.checked) return;
  box.checked = false;
  box.dispatchEvent(new W.Event('change'));
}
/* 은열쇠 「난수 다시」(dmgReroll): 난수 차이로 쓰러질 때만 대미지를 다시 굴린다 — 웹툴 단추와 같은 조건 · 같은 계산, 버텨라/수동 칸에 걸린 다시 계산으로 예상 HP 를 맞춘다 */
function rerollDamage(H, W, md, live, at, atk) {
  const FN = H.fn;
  const r = live.RESULT.targets[at];
  const def = r.def;
  if (!(atk.side !== 'left' && def.side === 'left' && r.acc.hit && r.dmg && r._mv && r.hp && r.hp.after <= 0 && def.hp.cur > 0 && r.dmg.total > 0))
    return;
  if (Math.floor(r.hp.final * (r.dmg.min / r.dmg.total)) >= def.hp.cur) return;
  if (!cardTake(H, 'dmgReroll', +FN.ctx().b.turn || 0, def.tid)) return;
  const env = W.__SIM.aenv;
  r.dmg = W.OM_BATTLE.damage(FN.foulAtk(env.ATKD(def, r._mv), def, r._mv), def, r._mv, r._opt);
  const guard = md.querySelector(`[data-guard="${at}"]`);
  if (guard) guard.dispatchEvent(new W.Event('input'));
}
/* 11-01 ~ 11-05 시뮬 은열쇠(H.cards — 좌측 = 일행만): 행동 판정 다시 · 명중 다시(실타래 되감기 · 빗나가라! · 요정의 장난) · 급소 막기(안개의 환영 · 급소 털어내기) · 부가효과 무시(약간 은밀한 망토).
   웹툴 은열쇠 단추가 하는 일을 같은 길(다시 굴리기 · 칸 끄기)로 한다 */
function cardsOnRoll(H, W, md, live, atk) {
  const B = W.OM_BATTLE,
    FN = H.fn;
  const T = +FN.ctx().b.turn || 0;
  const st = atk.states || {};
  if (live.RESULT.check) {
    const again =
      atk.side === 'left' &&
      ['Paralysis', 'Freeze', 'Confusion'].some(k => st[k]) &&
      !st.Flinch &&
      (cardTake(H, 'actReroll', T, atk.tid) || (['Paralysis', 'Confusion'].some(k => st[k]) && cardTake(H, 'actReroll2', T, atk.tid)));
    if (again) md.querySelector('#aroll').onclick();
    if (!live.RESULT || live.RESULT.check) return;
  }
  /* 다시 굴린 판이 대상까지 못 가고 끝났으면(행동 판정만 통과) 카드로 할 것이 없다 */
  if (!live.RESULT || !live.RESULT.targets) return;
  const mv = live.RESULT.mv;
  for (let at = 0; at < live.RESULT.targets.length; at++) {
    const cur = () => live.RESULT.targets[at];
    const def = cur().def;
    const foeHit = atk.side !== 'left' && def.side === 'left';
    if (!cur().acc.hit && !cur().acc.prot && !cur().acc.note && atk.side === 'left' && cardTake(H, 'reroll', T, atk.tid))
      rerollTarget(W, md, live, at);
    if (cur().acc.hit && !cur().acc.sure && foeHit) {
      if (mv.cat !== '변화' && (+mv.acc || 100) < 100 && cardTake(H, 'dodgeReroll', T, def.tid)) rerollTarget(W, md, live, at);
      else if ((+cur().acc.target || 0) < 10000 && cardTake(H, 'fairyReroll', T, def.tid)) rerollTarget(W, md, live, at, true);
    }
    const r = cur();
    const crits = (r.hits || []).map((h, k) => (h.v === 2 ? k : -1)).filter(k => k >= 0);
    if (foeHit && r.acc.hit && r.dmg && crits.length) {
      const off = ks => ks.forEach(k => uncheck(W, md, `[data-crk="${at}.${k}"]`));
      const low = crits.filter(k => (+r.hits[k].stage || 0) <= 1);
      if (H.cards && H.cards.shield && H.cards.shield[def.id] === T) off(crits);
      else if (cardTake(H, 'noCrit', T, def.tid)) {
        off(crits);
        H.cards.shield = H.cards.shield || {};
        H.cards.shield[def.id] = T;
      } else if (low.length && cardTake(H, 'noCritC1', T, def.tid)) off(low);
      else if (cardTake(H, 'critReroll', T, def.tid))
        off(crits.filter(k => !B.critical(+r.hits[k].stage || 0, { type: +FN.CRR(atk).tbl || 0, rng: () => W.Math.random() }).crit));
    }
    rerollDamage(H, W, md, live, at, atk);
    if (foeHit && r.acc.hit)
      (r.sec || []).forEach((y, j) => {
        if (y && y.ok && y.g && y.g.sec && (+y.g.n || 10) <= 3 && cardTake(H, 'secIgnore', T, def.tid)) uncheck(W, md, `[data-ag="t${at}_${j}"]`);
      });
  }
}
/* 받는 쪽 「HP」 창을 그대로 열어 「적용」을 누른다 — { final 받은 대미지, ko 쓰러졌나 }.
   반감열매 · 버티기 · 기합의띠 · 피격 반응 · 미뤄 둔 강제 교대(lastHit.fsw)는 창이 한다 */
async function takeHit(H, defId) {
  const FN = H.fn;
  const before = FN.ctx().b.mons[defId];
  if (!before || !before.lastHit) return null;
  const hp0 = before.hp.cur;
  const md = H.openReal('openHp', defId, 'dmg');
  const press = md && md.querySelector('[data-hp="apply"]');
  if (!press) return null;
  await press.onclick();
  await tick(1);
  const after = FN.ctx().b.mons[defId];
  const hp1 = after ? after.hp.cur : 0;
  return { final: Math.max(0, hp0 - hp1), ko: hp1 <= 0 };
}
/* 받는 쪽 HP 적용(대상마다) */
async function takeHits(H, mid, res, out) {
  const FN = H.fn;
  let dealt = 0;
  for (const r of res) {
    if (!r.acc.hit) {
      out.hits.push({
        to: r.def.name,
        miss: true,
        note: r.acc.prot ? '기술 방어' : r.acc.refl ? '반사' : r.acc.nul ? '무효' : r.acc.note || '빗나감'
      });
      continue;
    }
    if (!r.dmg) {
      out.hits.push({ to: r.def.name, status: true });
      continue;
    }
    const hv = await takeHit(H, r.def.id);
    if (!hv) continue;
    out.hits.push({ to: r.def.name, dmg: hv.final, eff: r.eff.value, crit: r.hits.some(h => h.v === 2), ko: hv.ko, n: r.hits.length });
    dealt += hv.final;
  }
  const a = FN.ctx().b.mons[mid];
  if (a) a.lastDealt = { total: dealt };
  return dealt;
}
const hitText = h =>
  '→ ' +
  h.to +
  ' ' +
  (h.miss
    ? '✗ ' + h.note
    : h.status
      ? '(변화)'
      : '−' + h.dmg + (h.eff !== 1 ? ' ×' + h.eff : '') + (h.crit ? ' 급소' : '') + (h.n > 1 ? ' ' + h.n + '타' : '') + (h.ko ? ' 쓰러짐' : ''));
/* 12-15 망령 「(웹툴과 시뮬을) 다 맞춰서」: 공격 한 번 = 웹툴 공격 창을 그대로 연다 → 「굴리기」 → 「적용」 → 받는 쪽 HP 적용.
   전에는 굴리기 · 적용을 손으로 옮겨 적어 웹툴이 바뀔 때마다 뒤처졌다(필중 조건 · 무효 · 급소 보정 · 부가효과 규칙 …). 이제 창의 칸 기본값 · 판정 · 적용 뒤 계기는
   웹툴 코드가 하고, 시뮬은 대상과 은열쇠 카드만 고른다. 사람이 손으로 바꾸던 칸은 창이 채운 기본값 그대로 */
async function attackRun(H, W, mid, idx, targets, o) {
  const FN = H.fn;
  const atk = FN.ctx().b.mons[mid];
  if (!atk || !atk.entry || atk.hp.cur <= 0) return { skip: '없음' };
  const opt = openArgs(H, atk, idx, targets, o);
  if (!opt) return { skip: '기술 없음' };
  const out = { mv: '', lines: [], hits: [], fail: '' };
  const md = H.openReal('openAttack', mid, opt);
  if (!md) {
    out.fail = H.lastToast || '공격 창이 열리지 않았다';
    return out;
  }
  await tick(2);
  /* 창이 대상을 못 정했으면(지시한 대상이 쓰러짐 · 대상 없이 고른 변화기): 시뮬이 고른 대상 → 공격기는 가장 크게 들어갈 상대 → 웹툴 기본 대상(사이드체인지 같은 1체 변화기) */
  if (!md.querySelectorAll('[data-t]:checked').length) {
    const at = md.querySelector('#amove').value;
    const best = useTargets(H, W, atk, H.get('MVS')(atk)[+at], targets);
    const want = best.length ? best : FN.defaultTargets(FN.ctx().b, mid, String(at));
    for (const box of md.querySelectorAll('[data-t]')) box.checked = want.includes(box.dataset.t);
  }
  /* 아군 무효를 묻는 창(anulAsk)은 답한 뒤 다시 눌러야 굴린다 — 한 번 더 */
  const live = pressRoll(W, md) || (!md.closed && !H.lastToast ? pressRoll(W, md) : null);
  if (!live) {
    out.fail = H.lastToast || '굴리지 못했다';
    return out;
  }
  cardsOnRoll(H, W, md, live, atk);
  const R = live.RESULT;
  out.mv = R.mv.name;
  const apply = md.querySelector('#aapply');
  await apply.onclick();
  await tick(2);
  if (R.check) {
    out.fail = (R.lines || []).join(' / ') || '행동 실패';
    out.lines.push(...(R.lines || []));
    await useQDrain(H, W, o);
    return out;
  }
  const res = R.targets || [];
  out.dealt = await takeHits(H, mid, res, out);
  out.anyHit = res.some(r => r.acc.hit);
  if (opt.refl) out.refl = opt.refl;
  if (H.logOn)
    W.OM_APP.sysLog(
      `【공격】 ${atk.name} 『${R.mv.name}』${R.protect ? (R.protect.ok ? ' (기술 방어 성공)' : ' (기술 방어 실패)') : ''} ${out.hits.map(hitText).join(' ')}`,
      'battle'
    );
  await useQDrain(H, W, o);
  return out;
}
/* 웹툴 코드가 던진 오류 · 가짜 창이 모르는 찾기는 한 번씩만 알린다(수천 판을 돌리는 중에도 보이게) — 그 공격은 실패로 치고 배틀은 이어 간다 */
const warned = new Set();
function warnOnce(text) {
  if (warned.has(text)) return;
  warned.add(text);
  console.warn('[시뮬 공격 창] ' + text);
}
async function attack(H, W, mid, idx, targets, o) {
  try {
    const out = await attackRun(H, W, mid, idx, targets, o || {});
    for (const sel of (H.md && H.md.miss) || []) warnOnce('가짜 창이 모르는 찾기: ' + sel);
    return out;
  } catch (e) {
    warnOnce('오류: ' + ((e && e.stack) || e));
    if (H.logOn) W.OM_APP.sysLog('공격 오류: ' + (e && e.message), 'battle');
    return { mv: '', lines: [], hits: [], fail: '오류: ' + (e && e.message) };
  }
}

/* 12-07 망령 「시뮬레이터 업데이트」: 웹툴이 「이 기술로 공격 창을 연다」고 한 것(H.useQ — 기술사용 · 잠꼬대 · 추가 공격 · 순서 밖 반사 공격)을 지금 공격이 끝난 뒤 바로 낸다.
   12-15: 웹툴이 넘긴 인자(u.opt) 그대로 공격 창을 연다. 대상이 안 정해졌으면 공격기는 가장 크게 들어갈 상대. 이어 낸 기술이 또 부르면 세 겹까지 */
const USE_DEPTH = 3;
function useTargets(H, W, m, mv, given) {
  const FN = H.fn,
    b = FN.ctx().b;
  const slots = FN.allEntered(b);
  const ok = (given || []).filter(s => slots.some(z => z.slot === s));
  if (ok.length || !mv || mv.cat === '변화') return ok;
  const foes = slots.filter(z => z.mon && z.mon.hp.cur > 0 && !FN.sameT(z.mon, m, b));
  let best = null,
    bv = -1;
  for (const z of foes) {
    const v = estimate(H, W, m, z.mon, mv) / Math.max(1, z.mon.hp.cur);
    if (v > bv) {
      bv = v;
      best = z;
    }
  }
  return best ? [best.slot] : [];
}
/* 이름으로 기술 찾기: 그 포켓몬의 기술 목록 → 없으면 기술 DB (대상 고르기에 쓸 기술 글) */
function moveByName(H, W, m, name) {
  const FN = H.fn;
  const eq = (a, b) => (FN.mvNameEq ? FN.mvNameEq(a, b) : a === b);
  const own = H.get('MVS')(m).find(x => x && eq(x.name, name));
  if (own) return own;
  const mv = W.OM_IMPORT && W.OM_IMPORT.move ? W.OM_IMPORT.move(name, false) : null;
  return mv && mv.cat ? mv : null;
}
async function useQDrain(H, W, o) {
  const Q = H.useQ;
  if (!Q) return;
  await tick(3); /* 웹툴이 setTimeout 으로 미뤄 연 공격 창(잠꼬대 · 반사)이 먼저 쌓이게 */
  if (!Q.length) return;
  const depth = ((o && o.useDepth) || 0) + 1;
  if (depth > USE_DEPTH) {
    Q.length = 0;
    return;
  }
  const FN = H.fn;
  while (Q.length) {
    const u = Q.shift();
    const m = FN.ctx().b.mons[u.mid];
    if (!m || !m.entry || m.hp.cur <= 0) continue;
    const mv = moveByName(H, W, m, u.mv);
    if (!mv) {
      if (H.logOn) W.OM_APP.sysLog(`【추가 공격】 ${m.name} 「${u.mv}」 — 기술을 찾지 못했다`, 'battle');
      continue;
    }
    if (H.logOn) W.OM_APP.sysLog(`【추가 공격】 ${m.name} 『${mv.name}』${u.by ? ' — ' + u.by : ''}`, 'battle');
    try {
      await attack(H, W, m.id, -1, useTargets(H, W, m, mv, u.targets), { open: u.opt, useDepth: depth });
    } catch (e) {
      if (H.logOn) W.OM_APP.sysLog('추가 공격 오류: ' + (e && e.message), 'battle');
    }
  }
}
/* ===== 지시용 기대 대미지 (굴리지 않고 공격 창과 같은 보정으로, 주사위 중간값 · 급소 없음 · 명중 확률 곱) ===== */
/* 반무적(하늘 위 · 구멍 안 · 어둠 안 …)인 대상은 못 맞힌다 — 록온 · 마음의눈 · 노가드 · 그 반무적을 맞히는 기술은 예외 (웹툴 semiMiss).
   지시 때 쓴다(battle3 expect): 숨은 대상은 기술을 내며 나온 뒤에만 맞으므로, 그보다 먼저 움직이는 공격은 값이 없다 */
function semiBlocked(H, atk, def, mv) {
  const FN = H.fn;
  const semi = def !== atk && FN.semiOf ? FN.semiOf(def) : '';
  if (!semi) return false;
  const st = def.states || {};
  const ko = FN.stKoU ? FN.stKoU(semi) : '';
  const noGuard = H.get('noGuard'),
    semiPass = H.get('semiPass');
  if ((st.LockOn || st.Gaze) && (!def.lockFrom || def.lockFrom === atk.id)) return false;
  if (noGuard && (noGuard(atk) || noGuard(def))) return false;
  if (ko && String(mv.eff || '').includes(ko)) return false;
  if (semi === 'Fly' && /하늘에\s*(?:떠\s*)?있는\s*대상/.test(String(mv.eff || ''))) return false;
  return !(semiPass && semiPass(atk, mv, ko));
}
/* 01-03 조건에 따라 달라지는 위력 (웹툴 101_move_power.js · wxTerrPow) — 지시를 고를 때 아는 만큼만 본다 */
function knownPow(H, atk, def, mv, eff) {
  const { ownPow, tgtPow, withPow, wxTerrPow, ctx } = H.fn;
  const b = ctx().b;
  const own = Math.floor(withPow(+mv.pow || 0, ownPow(b, atk, mv)) * wxTerrPow(b, atk, mv).mul);
  return def ? withPow(own, tgtPow(b, atk, def, mv, eff)) : own;
}
function estimate(H, W, atk, def, mv, o) {
  o = o || {};
  const FN = H.fn,
    B = W.OM_BATTLE,
    FX = W.OM_FX,
    OI = W.OM_ITEMS,
    S = W.OM_STATS;
  if (!mv || mv.cat === '변화' || (!(+mv.pow > 0) && !H.fn.specialPowFor(mv.name, atk) && !knownPow(H, atk, def, mv))) return 0;
  {
    const au = (H.fn.moveAuto && H.fn.moveAuto(mv)) || {};
    if (au.onlyVs && def && !(au.onlyVsL || [au.onlyVs]).some(t => (H.fn.tysOf(def) || []).includes(t))) return 0;
  } /* 11-15 「타입 : X」 이외면 실패 — 예측도 0 */ /* 11-15: 위력이 정해지지 않는 기술(헤비봄버 · 자이로볼 …)은 specialPowFor 로 — 전엔 0 으로 보고 한 번도 안 골랐다 */
  const b = FN.ctx().b;
  const f = FN.fieldOf(b);
  const RM = k => +((f.rooms || {})[k] || 0) > 0;
  const sk = FN.skinOf(atk, mv);
  const T0 = RM('블랙룸') ? 'Ghost' : (sk || {}).ty || mv.typeEn;
  const moveTypes = RM('블랙룸')
    ? ['Ghost']
    : sk
      ? [sk.ty]
      : String(mv.type || '')
          .split(/[()/,]/)
          .map(t => t.trim())
          .filter(Boolean)
          .map(S.typeEn);
  if (OI && OI.immune(def, moveTypes)) return 0;
  const atkTypes = atk.teraActive && atk.teraEn !== '-' ? [...atk.types, atk.teraEn] : atk.types;
  const floating = (def.states || {}).MagnetRise || (def.states || {}).Telekinesis || (FX && FX.floating(def)) || FN.IT(def) === '풍선';
  const eff = B.effectiveness(moveTypes, def, { multiMode: 0, atkTypes, floating });
  if (!eff.value) return 0;
  /* 「완화 ×0」(방탄 · 방진 · 조건부 무효 포텐셜): 공격 창 미리보기에 「효과가 없다」로 보이는 것 (웹툴 nullOf) */
  if (FX && FX.nullOf && def !== atk) {
    const query = Object.assign(FN.moveQuery(atk, def, mv, moveTypes, eff.value, !o.multi), { stab: !!eff.stab });
    try {
      if (FX.nullOf(atk, def, query)) return 0;
    } catch (e) {
      /* 구문을 못 읽은 무효는 굴림에서 드러난다 */
    }
  }
  const mods = FX
    ? FX.attackMods(atk, def, Object.assign(FN.moveQuery(atk, def, mv, moveTypes, eff.value, !o.multi), { stab: !!eff.stab }))
    : { boost: 1, guard: 1 };
  const ig = OI && OI.defGuard(def, mv.cat);
  if (ig) mods.guard = (mods.guard || 1) * ig.v;
  if (
    def !== atk &&
    mv.cat !== '변화' &&
    String((def && def.ability) || '')
      .replace(/^특성\s*:\s*/, '')
      .trim() === '둘이함께' &&
    (o.multi || /전체|자신\s*이외/.test(String(mv.range || '')))
  )
    mods.guard = (mods.guard || 1) * 2; /* 11-23 기대 대미지에도 둘이함께 ×2 */
  const wm = FN.WEATHER_MUL[f.weather.type] || {};
  const wMul = wm[T0] != null ? wm[T0] : 1;
  let fm = 1;
  const ft = f.terrain.type;
  if (FN.grd(atk)) {
    if (ft === '그래스필드' && T0 === 'Grass') fm = 1.3;
    if (ft === '일렉트릭필드' && T0 === 'Electric') fm = 1.3;
    if (ft === '사이코필드' && T0 === 'Psychic') fm = 1.3;
  }
  if (ft === '미스트필드' && moveTypes.includes('Dragon') && FN.grd(def)) fm *= 0.5;
  const im = OI ? OI.atkMul(atk, { types: moveTypes, cat: mv.cat, single: String(mv.range || '') === '1체' }) : null;
  const dTy = FN.tysOf(def),
    dS = mv.cat === '특수' ? 'specialdefense' : 'defense';
  const wt = f.weather.type;
  const defMul =
    wt === '극한' && dTy.includes('Ice') && dS === 'defense'
      ? 2
      : ['눈', '싸라기눈'].includes(wt) && dTy.includes('Ice') && dS === 'defense'
        ? 1.5
        : wt === '모래바람' && dTy.includes('Rock') && dS === 'specialdefense'
          ? 1.5
          : 1;
  const objs = (f.objects || {})[def.side] || {};
  const wall = {};
  for (const k in FN.WALLS) if (objs[k] > 0 && !(k === '얼음의장벽' && T0 === 'Fire')) wall[FN.WALLS[k]] = 1;
  const spw = FN.specialPowFor(mv.name, atk);
  const sp = spw ? spw(def) : null;
  const pow = sp && sp.pow != null ? sp.pow : knownPow(H, atk, def, mv, eff.value);
  if (!pow) return 0;
  const n = Math.max(1, (+mv.min || 1) + (+mv.max || 1)) / 2;
  let d;
  try {
    d = B.damage(
      FN.foulAtk(atk, def, mv),
      FN.calcDef && !process.env.NOACE ? FN.calcDef(atk, def, mv) : def,
      Object.assign({}, mv, { pow }, sk ? { typeEn: sk.ty } : {}),
      {
        critMul: FN.critMulOf(atk),
        hits: [1],
        free1: mods.boost || 1,
        free2: 1,
        item1: im ? im.v : 1,
        item2: 1,
        trait: sk ? sk.mul : 1,
        weather: wMul,
        fieldMul: fm,
        defMul,
        wonder: RM('원더룸'),
        multiTarget: !!o.multi,
        wall,
        wallSize: FN.mode(b) >= 2 ? 2 : 1,
        ignoreAtk: -1,
        ignoreDef: -1,
        rng: () => 0.5
      }
    );
  } catch (e) {
    return 0;
  }
  const am = (eff.stab ? 1.5 : 1) * (FN.IT(atk) === '달인의띠' && eff.value > 1 ? 1.2 : 1);
  const hp = B.hpDamage(def, Math.floor(d.total * am * n), eff.value, {
    stab: false,
    guard: (mods.guard || 1) * ((def.flags || {}).endure ? 0.5 : 1)
  });
  let acc = 1;
  if (+mv.acc) {
    try {
      acc = Math.min(1, ((+mv.acc / 100) * FN.leadAcc(atk) * B.statValue(atk, 'accuracy').rankMult) / B.statValue(def, 'evasion').rankMult);
    } catch (e) {}
  }
  return Math.max(0, hp.raw) * acc;
}

/* ===== 변화기 고르기 (지침 2-9 ③ 「지원 · 방어」 후보 · 2-11 랭크별) =====
   점수 = 「상대 HP 몇 할을 깎는 공격과 맞먹나」(공격 후보의 기대 대미지 ÷ 남은 HP 와 견준다). 효과 글을 웹툴이 자동으로 처리하는 기술(OM_MOVEAUTO.auto)과 「기술 방어」만 고른다 — 손으로 처리할 기술은 시뮬에서 효과가 없어서.
   C(단순): 상태 이상 걸기 · 지친 아이 회복 · 1턴 자기 강화 · 자기 타입을 살리는 날씨/필드. B 이상: + 기술 방어 · 벽 · 순풍 · 상대 약화 · 혼란 · 설치기 */
const MAJOR = ['Poison', 'Toxic', 'Burn', 'Paralysis', 'Freeze', 'Sleep'];
function statusPick(H, W, c) {
  const FN = H.fn,
    MA = W.OM_MOVEAUTO,
    B = W.OM_BATTLE;
  const { m, fs } = c;
  let pol = c.pol;
  if (c.ai && pol === 'D') pol = 'C';
  /* 11-15 새 로직: D = C (실수 턴은 battle3 이 옛 고르기로) */ if (pol === 'D' || pol === 'wild') return null;
  const gateC = pol === 'C' && !c.ai;
  /* 새 로직의 C 는 판 깔기(벽 · 순풍 · 오로라베일 · 트릭룸 · 설치기)를 쓴다 — 지침 2-12 ② */ const b = FN.ctx().b;
  const f = FN.fieldOf(b);
  const turn = +b.turn || 1;
  const L = FN.numberedMoves(m).filter(
    mv => mv.cat === '변화' && !mv.virt && (!mv.ext || /^(도우미|쉬프트업|감싸기)$/.test(String(mv.name || '').trim()))
  );
  if (!L.length) return null; /* 11-15 05시: 『어시스트』 기능 확장 도우미 · 쉬프트업도 */
  const hpR = m.hp.cur / m.hp.max;
  const danger = c.dangerOf(m);
  const safe = danger < m.hp.cur * 0.4;
  const main = m.stats[1] >= m.stats[3] ? 'attack' : 'specialattack';
  const mtypes = FN.tysOf(m);
  const best = c.best;
  const bestFrac = best ? Math.min(1, best.v / Math.max(1, best.tg.hp.cur)) : 0;
  const out = [];
  const T = FN.ctx().b.trainers[m.tid] || {};
  const immune = (tg, st) => {
    const ty = FN.tysOf(tg);
    if (st === 'Paralysis' && ty.includes('Electric')) return true;
    if (st === 'Burn' && ty.includes('Fire')) return true;
    if ((st === 'Poison' || st === 'Toxic') && (ty.includes('Poison') || ty.includes('Steel'))) return true;
    if (st === 'Freeze' && ty.includes('Ice')) return true;
    if (st === 'LeechSeed' && ty.includes('Grass')) return true;
    return false;
  };
  const accP = (mv, tg) => {
    if (!+mv.acc) return 1;
    try {
      return Math.min(1, ((+mv.acc / 100) * FN.leadAcc(m)) / B.statValue(tg, 'evasion').rankMult);
    } catch (e) {
      return +mv.acc / 100;
    }
  };
  /* 11-15 망령 「지원 기술 다 개선」(새 로직): 대타출동 · 와이드가드 · 트릭가드 · 에임가드 · 트릭/바꿔치기 · 가드스왑 · 자세 · 지연전이 — 'skip' = 이번엔 안 씀 */
  const lastSame = mv => !!m.lastMove && m.lastMove.name === mv.name && +m.lastMove.turn === turn - 1;
  const thr = fs
    .map(f => {
      let bt = null;
      for (const x of [m, ...c.allies]) {
        const t = c.threatVs(pol, f, x);
        if (t && t.mv) {
          const fr = t.v / Math.max(1, x.hp.cur);
          if (!bt || fr > bt.fr) bt = { f, x, mv: t.mv, fr };
        }
      }
      return bt;
    })
    .filter(Boolean);
  const isSure = q => /「필중기」/.test(String(q.eff || '')) || (q.cat !== '변화' && !+q.acc);
  const foeStatus = f => FN.MVS(f).some(q => q && q.cat === '변화' && !/^(자신|자진|필드|아군)/.test(String(q.range || '')));
  /* 11-15 09시 망령 「순풍 · 벽 · 날씨 · 트릭룸과 약점 찌르기는 기초 택틱 — 그걸 안개제거 · 웨더클리너 · 윈드브레이커로 막는다」: 판의 값을 「남은 턴 × 이번 판에서 바뀌는 몫」으로 센다
    점수 단위는 다른 후보와 같다(상대 HP 몇 할을 깎는 것과 같은가). 남은 턴은 길어야 3턴까지만 친다(교대 · 쓰러짐으로 줄어드니까) */
  const LEFT = n => Math.max(0, Math.min(3, (+n || 0) - 1));
  const WMUL = FN.WEATHER_MUL || {};
  const curW = String((f.weather || {}).type || '');
  const myAct = [m, ...c.allies].filter(x => x && x.hp.cur > 0);
  const foeSide = fs[0] ? fs[0].side : m.side === 'left' ? 'right' : 'left';
  const atkFr = (x, vs, mul) => {
    let bv = 0;
    for (const q of FN.MVS(x)) {
      if (!q || q.cat === '변화' || !(+q.pow > 0)) continue;
      const k = mul ? mul(q) : 1;
      if (!k) continue;
      for (const tg of vs) {
        const v = (c.expect(x, q, tg) * k) / Math.max(1, tg.hp.cur);
        if (v > bv) bv = v;
      }
    }
    return Math.min(1, bv);
  };
  /* 날씨 w 가 지금 날씨 대신이면 한쪽(자기 편 attackers → 상대 vs)의 가장 센 공격이 얼마나 바뀌나 */
  const wxGain = (atks, vs, w) =>
    atks.reduce((a, x) => {
      const now = atkFr(x, vs);
      const nw = atkFr(x, vs, q => {
        const t = q.typeEn;
        const cur = (WMUL[curW] || {})[t] || 1,
          to = (WMUL[w] || {})[t] || 1;
        return to / cur;
      });
      return a + (Math.min(1, nw) - now);
    }, 0);
  /* 벽: 상대가 우리에게 그 분류로 칠 위협 합 × 깎는 몫(1−0.67) */
  const wallGain = cat => thr.reduce((a, t) => a + (t.mv && (cat === 'all' || t.mv.cat === cat) ? Math.min(1, t.fr) * 0.33 : 0), 0);
  /* 지금 판이 상대에게 주는 것 (안개제거 · 날씨 걷어내기의 값) */
  const foeEdge = () => {
    let v = 0;
    const fo = (f.objects || {})[foeSide] || {},
      mo = (f.objects || {})[m.side] || {};
    for (const o of ['리플렉터', '빛의장막', '오로라베일']) {
      const n = +fo[o] || 0;
      if (!n) continue;
      const cat = o === '리플렉터' ? '물리' : o === '빛의장막' ? '특수' : '';
      const g = myAct.reduce((a, x) => a + atkFr(x, fs, q => (cat && q.cat !== cat ? 0 : 1)) * (1 / 0.67 - 1), 0);
      v += g * LEFT(n);
    }
    if (+fo['순풍'] > 0) {
      const flip = myAct.filter(x => fs.some(tg => c.spd(tg) > c.spd(x) && c.spd(tg) / 2 < c.spd(x))).length;
      v += 0.15 * flip * LEFT(+fo['순풍']);
    }
    for (const o of ['리플렉터', '빛의장막', '오로라베일']) {
      const n = +mo[o] || 0;
      if (n) v -= wallGain(o === '리플렉터' ? '물리' : o === '빛의장막' ? '특수' : 'all') * LEFT(n);
    } /* 안개제거는 우리 벽도 걷는다 */
    if (+mo['순풍'] > 0) v -= 0.15 * myAct.length * LEFT(+mo['순풍']);
    if (curW) {
      const n = +(f.weather || {}).count || 5;
      /* 날씨를 걷으면: 우리 공격 변화 − 상대 공격 변화 (지금 날씨가 상대 편이면 +) */ v += (wxGain(myAct, fs, '') - wxGain(fs, myAct, '')) * LEFT(n);
    }
    if (+((f.rooms || {})['트릭룸'] || 0) > 0) {
      const n = +(f.rooms || {})['트릭룸'];
      const myFast = myAct.filter(x => fs.some(tg => c.spd(x) > c.spd(tg))).length;
      v += (0.12 * myFast - 0.12 * (myAct.length - myFast)) * LEFT(n);
    }
    return v;
  };
  const support = (mv, P) => {
    const e = String(mv.eff || '');
    /* 11-15 05시 도우미: 아군의 가장 센 공격이 ×1.5 로 늘어나는 몫(쓰러뜨리기까지) — 내 공격보다 크면 */
    if (/「도우미」\s*상태로/.test(e)) {
      let bt = null;
      for (const al of c.allies) {
        if (!al || !al.entry || al.hp.cur <= 0) continue;
        const ja = c.J && c.J.get ? c.J.get(al.id) : null;
        if (ja && (ja.prot || ja.sw || !ja.mv || ja.mv.cat === '변화')) continue;
        /* 짝이 이번 턴 공격할 때만 · 짝이 고른 기술 · 대상으로 */ for (const q of ja ? [ja.mv] : FN.MVS(al)) {
          if (!q || q.cat === '변화' || !(+q.pow > 0)) continue;
          for (const f of ja && ja.tg && fs.includes(ja.tg) ? [ja.tg] : fs) {
            const v = c.expect(al, q, f);
            const fr = v / Math.max(1, f.hp.cur);
            const g = Math.min(1, 1.5 * fr) - Math.min(1, fr);
            if (!bt || g > bt.g) bt = { al, g };
          }
        }
      }
      return bt && bt.g > 0.15 ? { mv, tg: bt.al, score: bt.g, why: '도우미' } : 'skip';
    }
    /* 11-15 감싸기(「유사 방어」 · 우선도 +3 · 연속 제한): 짝이 이번 턴 쓰러질 것 같은데 반감이면 버틸 때 — 짝이 방어를 고른 턴은 빼고 */
    if (/「\s*유사\s*방어\s*」\s*상태로/.test(e)) {
      if (lastSame(mv)) return 'skip';
      let bt = null;
      for (const t of thr) {
        if (t.x === m) continue;
        const ja = c.J && c.J.get ? c.J.get(t.x.id) : null;
        if (ja && (ja.prot || ja.sw)) continue;
        if (t.fr >= 1 && t.fr * 0.5 < 1) {
          const sc = 0.45 + 0.2 * Math.min(1, t.x.hp.cur / t.x.hp.max);
          if (!bt || sc > bt.sc) bt = { x: t.x, sc };
        }
      }
      return bt ? { mv, tg: bt.x, score: bt.sc, why: '감싸기' } : 'skip';
    }
    /* 쉬프트업: 아군이 이 턴 스피드 ×1.5 면 자기를 크게 노리는 상대보다 먼저 움직일 때 */
    if (/아군의\s*「스피드」를\s*강화\(1\.5배\)/.test(e)) {
      if (lastSame(mv)) return 'skip';
      let bt = null;
      for (const t of thr) {
        if (t.x === m || t.fr < 0.6) continue;
        const ja = c.J && c.J.get ? c.J.get(t.x.id) : null;
        if (ja && (ja.prot || ja.sw || ja.rest)) continue;
        const sx = +c.spd(t.x),
          sf = +c.spd(t.f);
        if (sx < sf && sx * 1.5 > sf) {
          const sc = 0.2 + 0.3 * Math.min(1, t.fr);
          if (!bt || sc > bt.sc) bt = { x: t.x, sc };
        }
      }
      return bt ? { mv, tg: bt.x, score: bt.sc, why: '쉬프트업' } : 'skip';
    }
    if (/「대역인형」을\s*소환/.test(e)) {
      if ((m.states || {}).Substitute || hpR <= 0.5 || danger >= m.hp.cur * 0.7) return 'skip';
      return { mv, tg: m, score: 0.28 + (fs.some(foeStatus) ? 0.12 : 0), why: '대타출동' };
    }
    if (/「전체기 방어」\s*상태로/.test(e)) {
      if (lastSame(mv)) return 'skip';
      const sv = thr.filter(t => /전체|자신\s*이외/.test(String(t.mv.range || ''))).reduce((a, t) => a + Math.min(1, t.fr), 0);
      return sv < 0.35 ? 'skip' : { mv, tg: m, score: 0.25 + 0.4 * Math.min(1.5, sv), why: '와이드가드' };
    }
    if (/「변화기 방어」\s*상태로/.test(e)) {
      if (lastSame(mv)) return 'skip';
      const n = fs.filter(foeStatus).length;
      return n ? { mv, tg: m, score: 0.1 * n, why: '트릭가드' } : 'skip';
    }
    if (/「필중기 방어」\s*상태로/.test(e)) {
      if (lastSame(mv)) return 'skip';
      const sv = thr.filter(t => isSure(t.mv)).reduce((a, t) => a + Math.min(1, t.fr), 0);
      return sv < 0.4 ? 'skip' : { mv, tg: m, score: 0.25 + 0.4 * Math.min(1.5, sv), why: '에임가드' };
    }
    const OIk = W.OM_ITEMS && W.OM_ITEMS.moveKind ? W.OM_ITEMS.moveKind(mv) : '';
    if (OIk === 'swap') {
      const mine = String(FN.IT(m) || '');
      const HARM = /검은철구|불꽃구슬|독구슬|구애|끈적끈적바늘|겨냥표적|늘어진/;
      const guts = /근성|독폭주|열폭주|이상한비늘/.test(String(m.ability || ''));
      if (mine && HARM.test(mine) && !(/구슬/.test(mine) && guts)) {
        const tg = fs.slice().sort((a, x) => Math.max(x.stats[1], x.stats[3]) - Math.max(a.stats[1], a.stats[3]))[0];
        return { mv, tg, score: 0.35 * accP(mv, tg), why: '소지품 떠넘기기' };
      }
      const GOOD = /먹다남은음식|기합의띠|생명의구슬|달인의띠|돌격조끼|진화의휘석|검은오물/;
      const tg = fs.find(f => GOOD.test(String(FN.IT(f) || '')));
      if (!mine && tg) return { mv, tg, score: 0.12 * accP(mv, tg), why: '소지품 빼앗기' };
      return 'skip';
    }
    const ops = P ? (P.groups || []).flatMap(g => g.ops || []) : [];
    const rk = ops.find(o => o.k === 'rkswap');
    if (rk) {
      const r = x => +((x.rank || {})[rk.a] || 0) + (rk.b ? +((x.rank || {})[rk.b] || 0) : 0);
      const tg = fs.slice().sort((a, x) => r(x) - r(a))[0];
      const d = tg ? r(tg) - r(m) : 0;
      return d >= 2 ? { mv, tg, score: 0.12 * d, why: '랭크 맞바꾸기' } : 'skip';
    }
    if (P && P.iai) {
      if (m.stanceT === turn - 1 || m.iai === P.iai) return 'skip';
      const IM = FN.MVS(m).filter(q => q && q.cat !== '변화' && /(^|[,\s])거합($|[,\s])/.test(String(q.tag || '')));
      if (!IM.length) return 'skip';
      let gain = 0;
      for (const f of fs) {
        let cur = 0,
          nw = 0;
        for (const q of IM) {
          cur = Math.max(cur, c.expect(m, q, f, false));
          nw = Math.max(nw, c.expect(m, Object.assign({}, q, { typeEn: P.iai }), f, false));
        }
        gain = Math.max(gain, (nw - cur) / Math.max(1, f.hp.cur));
      }
      return gain < 0.2 ? 'skip' : { mv, tg: m, score: Math.min(0.6, gain * 0.8), why: '자세 → ' + P.iai };
    }
    if (P && P.selfSwitch && mv.cat === '변화' && c.bench && c.matchup) {
      const B2 = c.bench.filter(x => x.tid === m.tid);
      if (!B2.length) return 'skip';
      const cur = fs.reduce((a, f) => a + c.matchup(m, f), 0);
      const best = Math.max(...B2.map(x => fs.reduce((a, f) => a + c.matchup(x, f), 0)));
      return best - cur >= 0.8 && danger >= m.hp.cur * 0.5 ? { mv, tg: m, score: 0.3, why: '지연전이로 교대' } : 'skip';
    }
    return null;
  };
  for (const mv of L) {
    let P = null;
    try {
      P = MA.parse(mv);
    } catch (e) {}
    const prot = FN.protMove(mv);
    if (c.ai && !prot) {
      const sp = support(mv, P);
      if (sp) {
        if (sp !== 'skip') out.push(sp);
        continue;
      }
    }
    if (!prot && !(P && MA.auto(P))) continue;
    if (prot) {
      if (pol === 'C') continue;
      if (m.protectLast === turn - 1) continue;
      if (danger >= m.hp.cur && c.allies.length) out.push({ mv, tg: m, score: 0.6, why: '기술 방어' });
      continue;
    }
    const ops = (P.groups || []).flatMap(g => (g.ops || []).map(op => Object.assign({ who: g.who, n: g.n }, op)));
    /* 11-15: 판 걷어내기(안개제거 = 날씨 · 필드 · 룸 · 벽 · 설치기 전부) — 지금 판이 상대 편이면 */
    if (ops.some(o => o.k === 'clearobj') || (ops.some(o => o.k === 'weather' && !o.w) && mv.cat === '변화')) {
      if (gateC) continue;
      const v = foeEdge();
      if (v > 0.2) out.push({ mv, tg: m, score: Math.min(0.9, v * 0.6), why: '판 걷어내기' });
      continue;
    }
    for (const op of ops) {
      if (op.k === 'state' && op.tgt === 'self' && op.state === 'FollowMe') {
        /* 11-15 망령 「날따름으로 공격을 유도」: 짝이 위험하고 내가 받아낼 수 있으면 */ const pt = c.allies[0];
        if (!pt || (!c.ai && pol === 'C') || lastSame(mv)) continue;
        const pa = c.dangerOf(pt) / Math.max(1, pt.hp.cur);
        const me = danger / Math.max(1, m.hp.cur);
        /* 상대 둘이 다 나를 때리는 최악 = danger 그대로 */ if (pa < 0.5 || me >= pa || me >= 1.6) continue;
        /* 내가 짝보다 덜 위험할 때 — 짝 대신 맞는다 */ out.push({
          mv,
          tg: m,
          score: Math.min(0.75, 0.3 + 0.3 * (pa - me)) * (me < 1 ? 1 : 0.75),
          why: '날따름'
        });
        continue;
      }
      if (op.k === 'state' && op.tgt === 'target') {
        const st = op.state;
        const cand = fs.filter(tg => !immune(tg, st) && !(MAJOR.includes(st) && MAJOR.some(k => (tg.states || {})[k])) && !(tg.states || {})[st]);
        if (!cand.length) continue;
        const tg = cand.map(t => Object.assign(c.threatVs(pol, t, m), { t })).sort((a, x) => x.v - a.v)[0].t;
        const th = Math.min(1, c.threatVs(pol, tg, m).v / Math.max(1, m.hp.cur));
        let s = 0;
        if (st === 'Sleep') s = 0.7;
        else if (st === 'Paralysis') s = 0.35 + (c.spd(tg) > c.spd(m) ? 0.2 : 0);
        else if (st === 'Burn') s = tg.stats[1] > tg.stats[3] ? 0.5 : 0.15;
        else if (st === 'Toxic') s = 0.35;
        else if (st === 'Poison') s = 0.25;
        else if (st === 'Confusion') {
          if (pol === 'C') continue;
          s = 0.25;
        } else if (st === 'LeechSeed') {
          if (pol === 'C') continue;
          s = 0.25;
        } else if (st === 'Taunt' || st === 'Encore') {
          if (pol === 'C') continue;
          s = 0.1;
        } else continue;
        s *= accP(mv, tg) * (0.6 + 0.4 * th);
        if (bestFrac >= 0.5) s *= 0.6;
        out.push({ mv, tg, score: s, why: '상태 ' + st });
      } else if (op.k === 'rank' && op.tgt === 'self') {
        const up = Object.entries(op.stats || {}).filter(([k, v]) => +v > 0);
        if (!up.length) continue;
        let s = 0;
        for (const [k, v] of up) {
          const cur = +((m.rank || {})[k] || 0);
          if (cur >= 2) continue;
          if (k === main) s += 0.3 * Math.min(2, +v);
          else if (k === 'speed') {
            if (fs.some(tg => c.spd(tg) > c.spd(m))) s += 0.2 * Math.min(2, +v);
          } else if (k === 'defense' || k === 'specialdefense') {
            const th = c.topThreat(pol, m);
            if (th.mv && ((k === 'defense' && th.mv.cat === '물리') || (k === 'specialdefense' && th.mv.cat === '특수'))) s += 0.15 * Math.min(2, +v);
          }
        }
        if (!s) continue;
        if (pol === 'C' && turn > 1) continue;
        if (!safe || hpR < 0.6) s *= 0.3;
        out.push({ mv, tg: m, score: s, why: '강화' });
      } else if (op.k === 'rank' && op.tgt === 'target') {
        if (pol === 'C') continue;
        const dn = Object.entries(op.stats || {}).filter(([k, v]) => +v < 0);
        if (!dn.length) continue;
        const tg = fs.slice().sort((a, x) => Math.max(x.stats[1], x.stats[3]) - Math.max(a.stats[1], a.stats[3]))[0];
        const tm = tg.stats[1] >= tg.stats[3] ? 'attack' : 'specialattack';
        let s = 0;
        for (const [k, v] of dn) {
          if (k === tm) s += 0.12 * Math.min(2, -v);
          else if (k === 'speed' && c.spd(tg) > c.spd(m)) s += 0.08 * Math.min(2, -v);
        }
        if (s) out.push({ mv, tg, score: s * accP(mv, tg), why: '약화' });
      } else if (op.k === 'heal' && op.tgt === 'self') {
        if (hpR > 0.5) continue;
        const fr = String(op.value || '1/2').split('/');
        const h = (+fr[0] || 1) / (+fr[1] || 2);
        const s = Math.min(h, 1 - hpR) * (danger < m.hp.cur + m.hp.max * h ? 1.1 : 0.4);
        out.push({ mv, tg: m, score: s, why: '회복' });
      } else if (op.k === 'weather' && op.w) {
        if (f.weather.type === op.w) continue;
        /* 11-15: 날씨 = (우리 공격이 늘어나는 몫 − 상대 공격이 늘어나는 몫) × 남은 턴 · 벤치 아이도 반쯤 */ const benchMine = (c.bench || []).filter(
          x => x.tid === m.tid
        );
        const g = wxGain(myAct, fs, op.w) + 0.5 * wxGain(benchMine, fs, op.w) - wxGain(fs, myAct, op.w);
        const ice = op.w === '눈' || op.w === '싸라기눈' ? 0.15 * myAct.filter(x => FN.tysOf(x).includes('Ice')).length : 0;
        const sand = op.w === '모래바람' ? 0.12 * myAct.filter(x => FN.tysOf(x).includes('Rock')).length : 0;
        const v = (g + ice + sand) * LEFT(+op.count || 5) * 0.6;
        if (v > 0.15) out.push({ mv, tg: m, score: Math.min(0.9, v), why: '날씨 ' + op.w });
      } else if (op.k === 'terrain' && op.room && op.t === '트릭룸') {
        if (gateC) continue;
        if (+((f.rooms || {})['트릭룸'] || 0) > 0) continue;
        const mine = c.allies.concat([m]);
        const sl = x => c.spd(x);
        const mySp = mine.reduce((a, x) => a + sl(x), 0) / mine.length,
          thSp = fs.reduce((a, x) => a + sl(x), 0) / fs.length;
        /* 11-15 망령 「오토나시 트릭룸」: 트릭룸 동안 덕을 볼 우리 편(필드 · 벤치, 상대 평균보다 느린 아이) 수만큼 — 5턴 판을 바꾸는 수 */ const slowAll =
          Object.values(b.mons).filter(x => x.side === m.side && x.hp.cur > 0 && sl(x) < thSp).length;
        if (mySp < thSp * 0.9 && slowAll >= 3) out.push({ mv, tg: m, score: Math.min(0.9, 0.3 + 0.12 * slowAll), why: '트릭룸' });
      } else if (op.k === 'terrain' && !op.room) {
        if (f.terrain.type === op.t) continue;
        const TY = { 그래스필드: 'Grass', 일렉트릭필드: 'Electric', 사이코필드: 'Psychic' }[op.t];
        if (TY && mtypes.includes(TY) && FN.MVS(m).some(q => q && q.cat !== '변화' && q.typeEn === TY))
          out.push({ mv, tg: m, score: 0.25, why: '필드 ' + op.t });
      } else if (op.k === 'object' && op.side === 'self') {
        if (gateC) continue;
        const objs = (f.objects || {})[m.side] || {};
        if (+objs[op.o] > 0) continue;
        const th = c.topThreat(pol, m);
        if (op.o === '리플렉터' || op.o === '빛의장막' || op.o === '오로라베일') {
          if (op.o === '오로라베일' && !/싸라기눈|눈/.test(curW)) continue;
          /* 11-15: 벽 = 상대 위협(그 분류) × 0.33 × 남은 턴 */ const v =
            wallGain(op.o === '리플렉터' ? '물리' : op.o === '빛의장막' ? '특수' : 'all') * LEFT(+op.n || 5) * 0.6;
          if (v > 0.15) out.push({ mv, tg: m, score: Math.min(0.9, v), why: op.o });
        } else if (op.o === '순풍') {
          /* 11-15 망령 「순풍으로 선공권」: 순풍(×2)으로 앞지르게 되는 우리 편 (필드 · 벤치) 수만큼 */ const fast = Math.max(
            ...fs.map(tg => c.spd(tg))
          );
          const mine = [m, ...c.allies];
          const flip = mine.filter(x => c.spd(x) < fast && c.spd(x) * 2 > fast).length;
          const bflip = (c.bench || []).filter(x => x.tid === m.tid && +x.stats[5] < fast && +x.stats[5] * 2 > fast).length;
          if (flip || bflip) out.push({ mv, tg: m, score: Math.min(0.8, 0.3 + 0.18 * flip + 0.06 * bflip), why: '순풍' });
        }
      } else if (op.k === 'object' && op.side === 'enemy') {
        if (gateC) continue;
        const objs = (f.objects || {})[fs[0].side] || {};
        if (+objs[op.o] > 0) continue;
        const benchN = Object.values(b.mons).filter(x => x.side === fs[0].side && !x.entry && x.hp.cur > 0).length;
        if (benchN) out.push({ mv, tg: fs[0], score: 0.08 + 0.07 * benchN, why: op.o });
      }
    }
  }
  if (!out.length) return null;
  out.sort((a, x) => x.score - a.score);
  return out[0];
}
module.exports = { attack, estimate, semiBlocked, statusPick, cardTake };
