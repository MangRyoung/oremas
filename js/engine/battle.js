/* ---------- 배틀 계산 엔진 (맵툴 Lib:pokemon 의 get_turn_order / attack_target_once / calculate_damage / damage_target / hp_damage 를 순수 함수로) ----------
   여기엔 화면·저장이 없다. 입력 → 결과만 돌려준다. 주사위는 opts.rng 로 바꿔 끼울 수 있다(시험용). */
'use strict';
window.OM_BATTLE = (() => {
  const S = () => window.OM_STATS;
  const DB = () => window.OM_DB || {};
  const C = () => DB().const || {};
  const STATS = ['hp', 'attack', 'defense', 'specialattack', 'specialdefense', 'speed'];
  const RANKED = ['attack', 'defense', 'specialattack', 'specialdefense', 'speed', 'accuracy', 'evasion'];
  const rng = o => (o && o.rng) || Math.random;
  const d = (o, n) => 1 + Math.floor(rng(o)() * n); /* 1..n */
  const floor = Math.floor;

  /* 능력치 실수치 × 랭크 × mod (get_status_values). ignore: -1 없음 / 0 상승(랭크+)·강화(배율) 무시 / 1 감소·저하 무시 / 2 랭크 상승만 / 3 배율 강화만 / 4 랭크 감소만 / 5 배율 저하만 / 6 랭크 변화 모두 / 7 랭크·배율 변화 모두 / 8 배율 변화 모두 */
  /* 11-08 23:12: 매직룸 · 금제 · 서투름이면 소지품 배율(검은철구 · 반짝가루 …)을 뺀다
    11-10 망령 「상태 · 날씨 토큰으로 자동」: 조건부 배율(근성 · 이상한비늘 · 플라워기프트 …)은 지금 조건이 맞을 때만 곱한다 */
  /* 12-03 망령 「마제망토 특방 1.3배가 카드에 안 뜬다」 → 받는 쪽 능력치를 mod 로 통째 넘기고 있어 조건부 배율(cmod) · 소지품 무효(itemOffMult)가 대미지에서 빠졌다:
    modMul = 그 위에 더 곱할 것(구애 · 순풍 · 습지), modStat = 배율을 읽을 능력(원더룸 — 실수치만 맞바꾸고 배율은 원래 능력 것) */
  function statValue(mon, stat, opt) {
    opt = opt || {};
    const base = stat === 'accuracy' || stat === 'evasion' ? 1 : mon.stats[STATS.indexOf(stat)] || 0;
    const ms = opt.modStat || stat;
    let r = +((mon.rank || {})[stat] || 0),
      m = +((mon.mod || {})[ms] || 1);
    {
      const F = window.OM_FIELD;
      const off = F && F.itemOffMult ? F.itemOffMult(mon, ms) : 1;
      if (off && off !== 1) m = Math.round((m / off) * 1000) / 1000;
    }
    {
      const X = window.OM_FX;
      const cm = X && X.cmod ? X.cmod(mon, ms) : 1;
      if (cm && cm !== 1) m = Math.round(m * cm * 1000) / 1000;
    }
    if (opt.modMul != null && +opt.modMul !== 1) m = Math.round(m * +opt.modMul * 1000) / 1000;
    if (opt.rank != null) r = +opt.rank;
    if (opt.mod != null) m = +opt.mod;
    const ig = opt.ignore == null ? -1 : +opt.ignore;
    if (r > 0 && (ig === 0 || ig === 2 || ig === 6 || ig === 7)) r = 0;
    if (r < 0 && (ig === 1 || ig === 4 || ig === 6 || ig === 7)) r = 0; /* 6 = 랭크 변화 모두 (천진 · 성스러운칼) · 7 = 랭크+배율 모두 */
    if (m > 1 && (ig === 0 || ig === 3 || ig === 7 || ig === 8)) m = 1;
    if (m < 1 && (ig === 1 || ig === 5 || ig === 7 || ig === 8)) m = 1;
    const rv = stat === 'accuracy' || stat === 'evasion' ? S().accMult(r) : S().rankMult(r);
    return { value: base * rv * m, rank: r, rankMult: rv, mod: m };
  }

  const has = (mon, st) => !!(mon.states || {})[st];
  /* 11-14 망령 「근성 · 초근성류처럼 반감 무시 적용하는 것들은 알아서 해당 상태 되게 · 마비 스피드 감소 무시 · 혼란 자해 무시도」:
    계산용 상태 — 토큰(손으로 붙인 것)이 있거나, 특성이 그 효과를 주면(특성 파괴면 꺼짐) 붙은 것으로 본다.
    Guts 화상 반감 무시(근성 · 열폭주 · 초근성) · ParaSpeed 마비 스피드 반감 무시(속보 · 초근성) · NoSelfHit 혼란 자해 무시(초근성) */
  const CALC_AB = { Guts: /^(?:근성|열폭주|초근성)$/, ParaSpeed: /^(?:속보|초근성)$/, NoSelfHit: /^(?:초근성)$/ };
  const ALL_ABN = /상태\s*이상의\s*효과를\s*받지\s*않는다/;
  const CALC_TX = {
    Guts: /「화상」[^.②③④]{0,30}(?:반감|디메리트)[^.②③④]{0,20}무시/,
    ParaSpeed: /「마비」[^.②③④]{0,30}(?:속도|스피드)[^.②③④]{0,20}(?:반감|감소)[^.②③④]{0,15}무시/,
    NoSelfHit: /「혼란」[^.②③④]{0,30}자해[^.②③④]{0,15}(?:무시|받지\s*않)/
  };
  function calcSt(mon, k) {
    if (!mon || !CALC_AB[k]) return '';
    if (has(mon, k)) return '상태';
    if (has(mon, 'TraitBroken')) return '';
    const n = String(mon.ability || '').replace(/[『』「」\s]/g, '');
    if (CALC_AB[k].test(n)) return n;
    const t = String(mon.abilityEff || '');
    if (CALC_TX[k].test(t) || ALL_ABN.test(t)) return n || '특성';
    return '';
  }

  /* ----- 행동 순서 (get_turn_order) -----
    mons: 등장한 포켓몬 배열 [{mon, cmd}], cmd = {change, priorityMap:{slot:n}, orderMap:{slot:n}}  (다른 포켓몬의 지시가 내 칸에 넣은 값도 합산)
    field: {trick:bool}  →  정렬 키: started(턴 도중 등장은 뒤) > change(교대 먼저) > order(20 기준) > priority > speed > dice */
  function turnOrder(entries, field, opts) {
    field = field || {};
    const rows = entries.map(e => {
      const mon = e.mon,
        slot = e.slot;
      let order = 20,
        prio = 0;
      for (const o of entries) {
        const cmd = o.cmd || {};
        const oc = cmd.orderMap && cmd.orderMap[slot];
        if (oc != null && oc !== '') {
          const v = +oc;
          if (v > 20) order = Math.max(order, v);
          else if (v < 20 && order !== 50) order = Math.min(order, v);
        }
        const pc = cmd.priorityMap && cmd.priorityMap[slot];
        if (pc != null && pc !== '') prio += +pc;
      }
      prio += +(e.prioMod || 0);
      let spd = statValue(mon, 'speed', {
        mod: ((mon.mod || {}).speed || 1) * (e.scarf ? 1.5 : 1) * (e.tailwind ? 2 : 1) * (e.swamp ? 0.25 : 1) * (+e.spMul || 1)
      }).value; /* spMul: 날씨 · 필드 조건 스피드 특성 (10-26) */
      if (has(mon, 'Paralysis') && !calcSt(mon, 'ParaSpeed')) spd *= +C().campaign.value_paralysis || 0.5;
      if (field.trick && !(window.OM_FIELD && window.OM_FIELD.roomImm && window.OM_FIELD.roomImm(mon)))
        spd *= -1; /* 11-24 「룸」의 효과를 받지 않는 포켓몬은 뒤집지 않는다 */
      return { slot, mon, started: e.started ? 1 : 0, change: e.cmd && e.cmd.change ? 1 : 0, order, prio, speed: spd, dice: d(opts, 10000) };
    });
    /* 맵툴 json.sort "d" = 내림차순: started 1(턴 개시 때 필드에 있던 포켓몬)이 먼저, 턴 도중 등장(0, 「교대 등장」)은 뒤 */
    rows.sort((a, b) => b.started - a.started || b.change - a.change || b.order - a.order || b.prio - a.prio || b.speed - a.speed || b.dice - a.dice);
    return rows;
  }

  /* ----- 명중 (calculate_attack → attack_target_once) ----- */
  function accuracy(atk, def, move, o) {
    o = o || {};
    if (!move.acc || o.sureHit) return { sure: true, hit: true, target: 0, roll: 0 };
    const env = (o.env || 1) * (o.starry ? 1.1 : 1) * (o.fog && !o.fogImmune ? 0.9 : 1) * (o.wideLens ? 1.1 : 1) * (o.gravity ? 1.67 : 1);
    const av = statValue(atk, 'accuracy', { ignore: o.ignoreAcc });
    const acc = floor(+move.acc * (+o.accMult || 1) * av.rankMult * (av.mod * env) * 100);
    const ev = statValue(def, 'evasion', { ignore: o.ignoreEva });
    const eva = floor(ev.rankMult * ev.mod * (o.evaMult || 1) * 100);
    const target = floor((acc / eva) * 100);
    const roll = d(o, 10000);
    return { sure: false, hit: roll <= target, target, roll, acc, eva };
  }

  /* ----- 급소 (get_target_critical 계열) ----- stage = C랭크+버프+입력+지시보정+아이템+기합 - 방호 */
  const CRIT = {
    0: [625, 1250, 2500, 5000, 10000],
    2: [625, 1250, 2500, 3333, 5000],
    1: [625, 1250, 5000, 10000, 10000],
    3: [417, 1250, 5000, 10000, 10000]
  }; /* 0 기본 · 2 5세대(1/16→1/8→1/4→1/3→1/2) · 1 6세대(1/16→1/8→1/2→1) · 3 7세대 이후(1/24→1/8→1/2→1) */
  function critical(stage, o) {
    o = o || {};
    const tbl = CRIT[o.type || 0] || CRIT[0];
    const s = Math.max(0, Math.min(tbl.length - 1, floor(stage)));
    const p = tbl[s];
    const roll = o.forced ? 0 : d(o, 10000);
    return { stage: s, chance: p, roll, crit: !!o.forced || roll <= p };
  }
  function abName(m) {
    return String((m && m.ability) || '')
      .replace(/^특성\s*:\s*/, '')
      .replace(/[『』]/g, '')
      .trim();
  }
  function critStage(atk, def, o) {
    o = o || {};
    if (def && def !== atk && !o.mold && abName(def) === '간이무장') return -+((def.guard || {}).critical || 0);
    /* 11-22 간이무장: 【방호】/자신을 공격하는 포켓몬을 「C : ±0」으로 취급 */ let s =
      +((atk.rank || {}).critical || 0) +
      (+o.buff || 0) +
      (+o.input || 0) +
      (+o.order || 0) +
      (o.scopeLens ? 1 : 0) +
      Math.max(
        has(atk, 'FocusEnergy') ? 2 : 0,
        has(atk, 'DragonCheer')
          ? (atk.teraActive && atk.teraEn && atk.teraEn !== '-' ? [atk.teraEn] : atk.types || []).includes('Dragon')
            ? 2
            : 1
          : 0
      ); /* 10-27 망령: 드래곤옐 (기충전과 겹치면 큰 쪽) */
    s -= +((def.guard || {}).critical || 0);
    s += +o.cond || 0;
    return s;
  }

  /* ----- 대미지 (calculate_damage + damage_target) : 상성·자속은 제외 -----
    o: {atkStat,defStat (기본 move.cat), accMult, free1, free2, item1, item2, trait, weather, helping, charge, watersport, mudsport, powerBoost,
        multiTarget, wall:{reflector,lightscreen,icewall,aurora}, wallSize(1 싱글/2 더블+), ignoreAtk, ignoreDef, scarf, tailwindDef, swampDef, choiceDef,
        critGen(1.5|2), critDamage(0 기본/1 ×1.5/2 ×2/3 고정 2.5), lifeOrb, burnGuts, hits:[1|2|0 ...] (hit_log), powStep(타마다 위력 증가) } */
  function damage(atk, def, move, o) {
    o = o || {};
    /* 11-15 망령 「이윽고 당신이 되는 이야기는 코유키 핵심」: move.bestCat = 「물리기」와 「특수기」 중 더 높은 대미지를 주는 쪽이 된다 — 둘 다 계산해 큰 쪽(결과 cat 이 바뀐 분류) */
    if (move && move.bestCat && (move.cat === '물리' || move.cat === '특수') && !o._bc && !o.atkStat && !o.defStat) {
      const o2 = Object.assign({}, o, { _bc: 1 });
      const a = damage(atk, def, Object.assign({}, move, { cat: '물리' }), o2),
        b = damage(atk, def, Object.assign({}, move, { cat: '특수' }), o2);
      const pick = (+b.total || 0) > (+a.total || 0) ? b : a;
      pick.bestCat = 1;
      return pick;
    }
    const cat = move.cat === '특수' ? 'special' : 'physical';
    const atkStat = o.atkStat || (cat === 'special' ? 'specialattack' : 'attack');
    const defStat = o.defStat || (cat === 'special' ? 'specialdefense' : 'defense');
    const L = floor((atk.lv * 2) / 5 + 2);
    const free1 = num(o.free1, 1),
      free2 = num(o.free2, 1),
      item1 = num(o.item1, 1),
      item2 = num(o.item2, 1),
      trait = num(o.trait, 1),
      weather = num(o.weather, 1);
    /* 11-14 제보 「물놀이가 불꽃이 아니라 모든 기술을 반감」: 물놀이 = 「불꽃」 기술 · 흙놀이 = 「전기」 기술만 ×0.5 (기술 타입은 스킨 · 테라 · 날씨 바뀐 뒤의 move.typeEn) */
    const MTY = String(move.typeEn || '');
    const WS = !!o.watersport && MTY === 'Fire',
      MS = !!o.mudsport && MTY === 'Electric';
    const P0 = +o.power || +move.pow || 0,
      PM =
        (o.helping ? (+o.helping > 1 ? +o.helping : 1.5) : 1) *
        free1 *
        free2 *
        item1 *
        item2 *
        (o.charge ? 2 : 1) *
        trait *
        (WS ? 0.5 : 1) *
        (MS ? 0.5 : 1) *
        num(o.powerBoost, 1);
    /* 10-27 망령: 「명중할 때 마다 위력이 N 씩 증가」(트리플악셀 · 트리플킥) — powStep: k 번째로 맞은 타의 위력 = 위력 + N×k (빗나가면 멈추니 맞은 순서 = 타 순서) */
    const step = num(o.powStep, 0);
    let P = P0 * PM;
    const burn = cat === 'physical' && has(atk, 'Burn') && !(calcSt(atk, 'Guts') || o.burnGuts) ? 0.5 : 1;
    const M = burn * (o.multiTarget ? 0.75 : 1) * weather * num(o.fieldMul, 1);
    let wall = 1;
    const ws = o.wallSize >= 2 ? 0.667 : 0.5;
    const w = o.wall || {};
    if ((cat === 'physical' && w.reflector) || (cat === 'special' && w.lightscreen) || w.aurora || w.icewall)
      wall = ws; /* 10-25 망령: 얼음의장벽은 「기술로 받을 대미지」 — 물리 · 특수 둘 다 */
    const critMul = (o.critGen === 2 ? 2 : 1.5) * (o.critDamage === 1 ? 1.5 : o.critDamage === 2 ? 2 : 1);
    const critValue = num(o.critMul, 0) > 0 ? +o.critMul : o.critDamage === 3 ? 2.5 : critMul; /* critMul: 포켓몬마다 급소 배율 (제작기 상세 조정) */
    /* 급소 때 1 미만 보정을 1 로 되돌리는 역수 (input_damage_mod_reverse) */
    let rev = 1;
    if (free1 > 0 && free1 < 1) rev /= free1;
    if (free2 > 0 && free2 < 1) rev /= free2;
    if (trait > 0 && trait < 1) rev /= trait;
    const hits = o.hits && o.hits.length ? o.hits : [1];
    const out = [];
    let total = 0,
      minSum = 0,
      maxSum = 0;
    let k = 0;
    for (const h of hits) {
      const crit = h === 2;
      const Pk = step ? (P0 + step * k) * PM : P;
      k++;
      const Pc = crit ? Pk * rev : Pk;
      const av = statValue(atk, atkStat, {
        ignore:
          crit && o.ignoreAtkC !== undefined
            ? o.ignoreAtkC
            : crit && (o.ignoreAtk === 1 || o.ignoreAtk === 4 || o.ignoreAtk === 5)
              ? -1
              : o.ignoreAtk,
        /* 11-18 망령 제보: 받는 쪽 【방호】 포텐셜의 공격 쪽 무시는 급소면 꺼짐 (ignoreAtkC) */ /* 10-26 점검: 급소는 공격 측 하락만 이미 지우므로 하락 코드만 버린다 (전엔 상승 코드를 버려 천진류가 급소에 무력했다) */ rank:
          crit && +((atk.rank || {})[atkStat] || 0) < 0 ? 0 : undefined,
        mod: crit && +((atk.mod || {})[atkStat] || 1) < 1 ? 1 : undefined
      });
      let A = av.value * (o.scarf && atkStat === 'speed' ? 1.5 : 1);
      if (has(atk, 'Paralysis') && atkStat === 'speed' && !calcSt(atk, 'ParaSpeed')) A *= +C().campaign.value_paralysis || 0.5;
      /* 원더룸: 방어·특방 실수치만 맞바꾸고 랭크·배율은 원래 능력 것을 쓴다 */
      const wS =
        o.wonder && (defStat === 'defense' || defStat === 'specialdefense') ? (defStat === 'defense' ? 'specialdefense' : 'defense') : defStat;
      const dv = statValue(def, wS, {
        ignore: crit
          ? o.ignoreDef == null || o.ignoreDef === -1
            ? 0
            : o.ignoreDef === 3
              ? 0
              : o.ignoreDef === 1
                ? 7
                : o.ignoreDef === 4
                  ? 6
                  : o.ignoreDef === 5
                    ? 0
                    : o.ignoreDef === 8
                      ? 7
                      : o.ignoreDef
          : o.ignoreDef,
        /* 급소: 방어 측 상승은 늘 무시 + 호출자가 준 무시를 합친다 */ rank: +((def.rank || {})[defStat] || 0),
        modStat: defStat,
        modMul: (o.choiceDef ? 1.5 : 1) * (o.tailwindDef && defStat === 'speed' ? 2 : 1) * (o.swampDef && defStat === 'speed' ? 0.25 : 1)
      });
      /* 11-07 망령 「급소가 방어강화를 못 뚫는다 — 급소는 열매 반감 빼곤 방호를 다 뚫는다」: 받는 쪽 능력 배율(날씨 · 창에 넣은 방어 배율) ×1 초과도 급소면 버린다 */
      let D = dv.value * (crit ? Math.min(1, num(o.defMul, 1)) : num(o.defMul, 1));
      if (has(def, 'Paralysis') && defStat === 'speed' && !calcSt(def, 'ParaSpeed')) D *= +C().campaign.value_paralysis || 0.5;
      const wallCur = crit ? 1 : wall;
      const base = floor(floor((L * Pc * A) / 50) / D) * (M * wallCur) + 2;
      let m2 = 1;
      if (crit) m2 *= critValue;
      if (o.lifeOrb) m2 *= 1.3;
      const res = base * m2;
      const mn = floor(res * 0.85),
        mx = floor(res);
      const rnd = (d(o, 16) + 84) / 100;
      const val = h > 0 ? floor(res * rnd) : 0;
      out.push({ hit: h, crit, base: res, min: mn, max: mx, rnd, value: val, A, D, L, P: Pc, M, wall: wallCur, am: av.mod, dm: dv.mod });
      if (h > 0) {
        total += val;
        minSum += mn;
        maxSum += mx;
      }
    }
    return { hits: out, total, min: minSum, max: maxSum, cat, atkStat, defStat, L, P, M, wall, critValue, ws: WS, ms: MS };
  }
  function num(v, dflt) {
    return v == null || v === '' || isNaN(+v) ? dflt : +v;
  }

  /* ----- 상성 (get_type_value / get_type_value_multiple) -----
    moveTypes: 기술 타입(영문) 1~3개, def: 포켓몬, o:{multiMode 0 첫타입/1 최고/2 최저, atkTypes:공격자 타입, force:null|2|1|0.5|0, floating, tera} */
  function effectiveness(moveTypes, def, o) {
    o = o || {};
    const defTypes = def.teraActive && def.teraEn && def.teraEn !== '-' ? [def.teraEn] : def.types || [];
    /* 11-03 「명중확장」(o.scrappy = [{types, vs, float}]): 그 기술 타입이 「타입 : vs」에 무효면 그 타입만 빼고 · float 면 땅 기술이 하늘 위에도 */
    const SC = t => (o.scrappy || []).filter(e => !(e.types && e.types.length) || e.types.includes(t));
    /* 11-08 23:01 망령 「검은철구 자동화 돼 있어?」: o.ironBall = 받는 쪽이 검은철구 — 땅으로 떨어진다(뜬 상태 무시) · 「타입 : 비행」이었다면 다른 타입과 관계없이 「땅」 기술 1배 */
    const IB = !!o.ironBall || has(def, 'SmackDown'); /* 11-08 51-2 ㉑ 「떨어뜨리기」도 검은철구처럼 땅으로 */
    /* 11-08 51-2 ⑥ 겨냥표적(o.ringTarget = 받는 쪽이 지님): 「상성 : 0배」인 기술을 1배처럼 · ⑲ 「타르샷」: 「불꽃」 기술 2배 (최종 2배 이상이면 굉장 — value 로 넘어간다) */
    /* 11-09 감우 55: o.vsOver = {ty, v} — 기술 효과 「「타입 : X」에게 「상성 : 2배」가 된다」(프리즈드라이 · 벌레잡기 …): 받는 쪽이 그 타입이면 상성 = v 로 고정 (11-14) */
    const VO = (Array.isArray(o.vsOver) ? o.vsOver : o.vsOver ? [o.vsOver] : []).filter(
      x => x && x.ty
    ); /* 11-11 여럿 (기술 글 「타입 : 악, 고스트」 · 특성 참철 같은 상성 변경 줄) — 받는 쪽 타입마다 그 몫만 v 로 */
    const one = t => {
      let v = one0(t);
      if (VO.length && defTypes.some(d => VO.some(x => x.ty === d)) && t !== 'Shadow' && t !== 'Wild' && t !== 'God') {
        v = Math.max(...VO.filter(x => defTypes.includes(x.ty)).map(x => +x.v || 1));
      }
      /* 11-14 망령 「프리즈드라이 같은 2배화 기술은 상대에게 그 타입이 있으면 2배로 고정」: 다른 타입과 곱하지 않는다 (예전엔 실기처럼 그 타입 몫만 바꿔 곱했다 — 물/풀 4배 · 물/강철 1배) */ if (
        v === 0 &&
        o.ringTarget
      )
        v = 1;
      if (t === 'Fire' && v > 0 && has(def, 'TarShot')) v *= 2;
      return v;
    };
    const one0 = t => {
      if (t === 'Shadow' || t === 'Wild') return 2;
      if (t === 'God') return 1;
      if (t === 'Ground' && IB && defTypes.includes('Flying')) return 1;
      const sc = SC(t);
      if (t === 'Ground' && !IB && (o.floating || has(def, 'MagnetRise') || has(def, 'Telekinesis')) && !sc.some(e => e.float)) return 0;
      /* 11-06 망령 「미라클아이 맞은 쪽 — 에스퍼가 악에 무효」: 받는 쪽 상태 미라클아이 = 에스퍼 기술이 악에 맞는다 · 꿰뚫어보기 = 노말 · 격투가 고스트에 · 냄새구별 = 고스트가 노말에 (그 무효만 뺀다) */
      const SEE = [];
      if (t === 'Psychic' && has(def, 'MiracleEye')) SEE.push('Dark');
      if ((t === 'Normal' || t === 'Fighting') && has(def, 'Foresight')) SEE.push('Ghost');
      if (t === 'Ghost' && has(def, 'OdorSleuth')) SEE.push('Normal');
      if (SEE.length && !sc.length) {
        const dt = defTypes.filter(x => !(SEE.includes(x) && S().effect(t, [x]) === 0));
        return dt.length ? S().effect(t, dt) : 1;
      }
      if (sc.length) {
        const ign = new Set([...sc.flatMap(e => e.vs || []), ...SEE]);
        const dt = defTypes.filter(x => !(ign.has(x) && S().effect(t, [x]) === 0));
        return dt.length ? S().effect(t, dt) : 1;
      }
      return S().effect(t, defTypes);
    };
    const vals = moveTypes.filter(t => t && t !== '-').map(t => ({ type: t, v: one(t), stab: (o.atkTypes || []).includes(t) }));
    if (!vals.length) return { value: 1, type: '-', stab: false, all: vals };
    let pick = vals[0];
    const mode = +o.multiMode || 0;
    if (mode === 1) {
      pick = vals.reduce((a, b) => (b.v > a.v || (b.v === a.v && b.stab && !a.stab) ? b : a));
    } else if (mode === 2) {
      pick = vals.reduce((a, b) => (b.v < a.v || (b.v === a.v && !b.stab && a.stab) ? b : a));
    }
    let value = pick.v;
    if (o.force != null && o.force !== '') value = +o.force;
    /* 11-22 망령 「특성 엔진 처리」 — 역설: 받는 「상성 : 2배~8배」와 「1/2~1/8배」의 최종 상성이 반대 (2↔1/2 · 4↔1/4 · 8↔1/8, 1배 · 0배는 그대로). o.mold(특성 무시)면 안 뒤집는다 */ else if (
      !o.mold &&
      abName(def) === '역설' &&
      value > 0 &&
      value !== 1
    )
      value = 1 / value;
    return { value, type: pick.type, stab: pick.stab, all: vals };
  }

  /* ----- 피격 (hp_damage) : amount(공격 측 합계) × 상성 × 자속 × 수동mod × 달인의띠 × 반감열매 × 버텨라 등 ----- */
  /* 10-27 망령: 급소는 받는 쪽 완화·반감(위력 완화 ×1 미만 · 멀티스케일류 · defMod ×1 미만)을 무시한다. o.crit = true 또는 타별 배열.
    o.guardCrit 를 주면 급소 타는 그 값을 쓴다 (「버텨라!」 처럼 급소로도 못 뚫는 몫만 남긴 값) */
  function critGuard(o) {
    return o.guardCrit != null && o.guardCrit !== '' ? num(o.guardCrit, 1) : Math.max(1, num(o.guard, 1));
  }
  function hpDamage(def, amount, eff, o) {
    o = o || {};
    const stabMul = o.stab ? (o.adaptability ? 2 : 1.5) : 1;
    const gd = o.crit ? critGuard(o) : num(o.guard, 1),
      dm = o.crit ? Math.max(1, num(o.defMod, 1)) : num(o.defMod, 1);
    let v =
      amount *
      eff *
      stabMul *
      (o.crit ? Math.max(1, num(o.manual, 1)) : num(o.manual, 1)) *
      (o.expertBelt && eff > 1 ? 1.2 : 1) *
      (o.berryHalf ? 0.5 : 1) *
      gd *
      dm;
    v = floor(v);
    if (o.applyOdd) {
      v += def.hpOdd ? 1 : 0;
    }
    let final = v;
    if (eff > 0 && amount > 0) final = Math.max(Math.min(v, def.hp.cur), 1);
    else final = Math.min(v, def.hp.cur);
    if (eff === 0) final = 0;
    const floorHp = +(o.hpFloor || 0);
    if (floorHp > 0 && def.hp.cur - final < floorHp) final = Math.max(0, def.hp.cur - floorHp);
    if (o.endure && def.hp.cur - final < 1) final = def.hp.cur - 1;
    return { raw: v, final, after: def.hp.cur - final, eff, stabMul };
  }
  /* 10-27 망령: 연속기는 타마다 따로 깎는다 — per = 타별 대미지(상성 전, 맞은 타만). 쓰러지면 남은 타는 멈춘다(landed).
    반감열매는 첫 타에만 · 버티기는 매 타 · 띠(o.endureFull)는 그 타를 맞기 전 HP 가 가득일 때만 · 확률 띠(o.band {pct, roll})는 쓰러지는 타마다 굴림 · 레이드 하한은 매 타.
    o.fullGuard(배율): 그 타를 맞기 전 HP 가 가득일 때만 곱한다 (멀티스케일 · 스펙터가드) · o.disguise(소비량): 처음 맞은 타를 0 으로, 대신 HP 를 그만큼 쓴다 (탈)
    한 타짜리는 hpDamage 와 같은 값 */
  function hpDamageHits(def, per, eff, o) {
    o = o || {};
    per = (per || []).map(v => +v || 0);
    if (!per.length) per = [0];
    const stabMul = o.stab ? (o.adaptability ? 2 : 1.5) : 1;
    const floorHp = +(o.hpFloor || 0);
    const mx = +def.hp.max || 0;
    let cur = +def.hp.cur || 0,
      raw = 0,
      fin = 0,
      landed = 0,
      berry = !!o.berryHalf;
    const out = [];
    for (let k = 0; k < per.length; k++) {
      if (cur <= 0) break;
      landed++;
      if (o.disguise && k === 0 && eff > 0 && per[k] > 0) {
        const f = Math.min(Math.max(1, +o.disguise || 1), cur);
        raw += f;
        fin += f;
        cur -= f;
        out.push({ raw: f, final: f, after: cur, held: 'disguise', band: null });
        continue;
      }
      const ck = Array.isArray(o.crit) ? !!o.crit[k] : !!o.crit;
      const fg = o.fullGuard && cur >= mx && !ck ? num(o.fullGuard, 1) : 1;
      let v = floor(
        per[k] *
          eff *
          stabMul *
          (ck ? Math.max(1, num(o.manual, 1)) : num(o.manual, 1)) *
          (o.expertBelt && eff > 1 ? 1.2 : 1) *
          (berry ? 0.5 : 1) *
          (ck ? critGuard(o) : num(o.guard, 1)) *
          (ck ? Math.max(1, num(o.defMod, 1)) : num(o.defMod, 1)) *
          fg
      );
      berry = false;
      let f = eff > 0 && per[k] > 0 ? Math.max(Math.min(v, cur), 1) : Math.min(v, cur);
      if (eff === 0) f = 0;
      if (floorHp > 0 && cur - f < floorHp) f = Math.max(0, cur - floorHp);
      let held = '',
        band = null;
      if (cur - f < 1) {
        if (o.endure) {
          f = cur - 1;
          held = 'endure';
        } else if (o.endureFull && cur >= mx && cur > 1) {
          f = cur - 1;
          held = 'full';
        } else if (o.band && +o.band.pct > 0) {
          const rl = +o.band.roll() || 100;
          band = { roll: rl, pct: +o.band.pct, ok: rl <= +o.band.pct };
          if (band.ok) {
            f = cur - 1;
            held = 'band';
          }
        }
      }
      raw += v;
      fin += f;
      cur -= f;
      out.push({ raw: v, final: f, after: cur, held, band, fg: fg !== 1 ? fg : 0 });
    }
    return { raw, final: fin, after: cur, eff, stabMul, per: out, landed };
  }

  /* ----- 비례 대미지·회복 (state_turnend) ----- */
  const FRAC = {
    Poison: -1 / 8,
    Toxic: -1 / 8,
    Burn: -1 / 16,
    Nightmare: -1 / 4,
    Curse: -1 / 4,
    Bind: -1 / 8,
    AquaRing: 1 / 8,
    Ingrain: 1 / 16,
    GrassySong: 1 / 16
  };
  function fraction(mon, f) {
    const v = floor(mon.hp.max * Math.abs(f));
    return Math.max(1, v);
  }
  function turnEnd(mon) {
    const out = [];
    const st = mon.states || {};
    for (const k in FRAC) {
      if (!st[k]) continue;
      const f = FRAC[k];
      const v = fraction(mon, f);
      out.push({ state: k, delta: f < 0 ? -Math.min(v, mon.hp.cur) : Math.min(v, mon.hp.max - mon.hp.cur) });
    }
    return out;
  }

  /* ----- 연속기 횟수 (attack_target_once) ----- */
  function multiHits(move, o) {
    o = o || {};
    const mx = +move.max || 1,
      mn = Math.min(mx, Math.max(+move.min || 1, mx > (+move.min || 1) ? +o.min || 0 : 0));
    if (mx <= 1) return 1;
    if (o.skillLink) return mx;
    return mn + Math.floor(rng(o)() * (mx - mn + 1));
  } /* o.min: 속임수주사위 같은 최소 횟수 (범위 연속기만 · 최대를 넘지 않음) */

  return {
    STATS,
    RANKED,
    calcSt,
    statValue,
    turnOrder,
    accuracy,
    critical,
    critStage,
    damage,
    effectiveness,
    hpDamage,
    hpDamageHits,
    turnEnd,
    multiHits,
    FRAC
  };
})();
