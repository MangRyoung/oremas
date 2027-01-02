  /* ── 조각 14_attack.js — 공격 창 ── */
  /* ---------- 공격 ---------- */
  /* 「기술 방어」 기술 (방어 · 판별 · 니들가드 · 킹실드 …): 효과 글로 알아본다. 무시하는 기술: 「방어」 상태를 무시 (해제면 'clear') */
  /* 속임수 (10-26): 「대상의 「공격」으로 대미지 계산」 — 공격 쪽 능력치 · 랭크 · 배율을 대상 것으로 */
  const FOUL_RE = /대상의\s*「공격」으로\s*대미지\s*계산/;
  /* 11-03 망령: 「기술 X 를 내보낸다. 이때, 자신의 「공격」을 가장 높은 종족치와 같은 랭크로」 — 그 기술 한 번만. 공격 창의 대미지 계산에만 쓰는 그림자 (저장되는 포켓몬은 그대로) */
  /* 11-23 저녁 (254번 검수): 「「환희의노래」 상태일 때 「소리」 기술이 「물 안」「하늘 위」인 상대에게도 명중한다」(IA) · 「「지진」이 「물 안」「어둠 안」인 상대에게도 명중한다」(켄라) — 포텐셜 · 특성 글. 앞 낫표 = 기술 이름 · 기술 태그 · 타입, 뒤 낫표들 = 그 상태(반무적)인 상대. 【보급】 횟수는 세지 않는다 */
  const SEMIPASS_RE =
    /(?:「([^」:]+)」\s*상태일\s*때\s*,?\s*)?「([^」:]+)」\s*(?:기술)?(?:이|가|은|는)\s*((?:「[^」:]+」\s*(?:[,·]|과|와)?\s*)+)(?:\s*상태)?인\s*(?:상대|대상|포켓몬)에게도\s*명중/g;
  /* 11-23 저녁 감우 256 (255번 「조건이 붙은 기술 타입 변경」): 구문 `기술타입`은 조건을 못 받으므로 글로 읽는다 — 「X」이 「날씨 : Y」일 때 「T」 기술이 된다 (여우구슬 · 날씨는 쉼표 · / 로 여럿) · 「X」이 자신의 「소지품 : 쥬얼」과 같은 「타입」의 기술이 된다 (광물성 안료 — 지금 든 「○○쥬얼」의 타입). 조건 없는 꼴(「X」이 「T」 기술이 된다)은 구문 몫이라 여기서 읽지 않는다 */
  const MVT_WX_RE = /「([^」:]+)」\s*(?:이|가|은|는)\s*「날씨\s*:\s*([^」]+)」\s*일\s*때\s*「([^」:]+)」\s*기술이\s*된다/g;
  const MVT_JW_RE = /「([^」:]+)」\s*(?:이|가|은|는)\s*자신의\s*「소지품\s*:\s*쥬얼」\s*과\s*같은\s*「타입」\s*의?\s*기술이\s*된다/g;
  /* 12-05 망령 「만들어」 (밧다 쿤달라케사 『추락여승의 반마』 「【1/시】【자동】/「타입 : 고스트」에게 「카운터」가 「특수기」에도 발동한다」):
     카운터 꼴(물리기 · 특수기만 되돌림)이 다른 분류로 받은 공격에도 — 되돌릴 상대가 그 타입이고 횟수가 남았을 때. 쓰면 【N/시】 −1 (potUses). 발동하면 알릴 줄, 아니면 null */
  const COUNTER_CAT_RE = /((?:「\s*타입\s*[:：]\s*[^」]+」\s*(?:,|·)?\s*)+)에게\s*「([^」]+)」\s*(?:이|가)\s*「\s*(물리기|특수기)\s*」\s*에도\s*발동/;
  /* 12-05 망령 「기술 머신 소모 안됨은 자동화」 (히에다노 아큐 전용 ① 「필드 위에 있는 한 아군 전체의 「소지품 : 기술머신」이 소모되지 않는다」):
     필드 위 같은 편(자신 포함)의 포텐셜 · 전용 글에 이 꼴이 있으면 기능 확장으로 쓴 소모품(이름이 그 말로 시작)이 칸에서 빠지지 않는다. 찾으면 {who, name} */
  const ITEM_KEEP_RE = /필드\s*위에\s*있는\s*한\s*아군\s*전체의\s*「\s*소지품\s*[:：]\s*([^」]+?)\s*」\s*(?:이|가)\s*소모되지\s*않는다/;
  function itemKeepBy(b, am, item) {
    const nm = String(item || '').replace(/\s/g, '');
    for (const x of Object.values(b.mons || {})) {
      if (!x || !x.entry || !(x.hp && x.hp.cur > 0) || !sameT(x, am, b)) continue;
      for (const p of potSrc(x)) {
        if (!p || (p.ph && !p.apt)) continue;
        const q = String(p.eff || '').match(ITEM_KEEP_RE);
        if (q && nm.startsWith(q[1].replace(/\s/g, ''))) return { who: x.name, name: String(p.name || '').replace(/[『』]/g, '') };
      }
    }
    return null;
  }
  function counterCatPot(a, k, mvName, cat) {
    for (const p of potSrc(a)) {
      if (!p || (p.ph && !p.apt)) continue;
      const q = String(p.eff || '').match(COUNTER_CAT_RE);
      if (!q || q[2].trim() !== String(mvName || '').trim() || q[3].replace('기', '') !== cat) continue;
      const tys = [...q[1].matchAll(/「\s*타입\s*[:：]\s*([^」]+)」/g)].flatMap(x => x[1].split(/[,·\/]/).map(t => S().typeEn(t.trim())));
      if (!tys.some(t => t && (k.types || []).includes(t))) continue;
      const lim = +((String(p.eff).match(/【\s*(\d+)\s*\/\s*시\s*】/) || [])[1] || 0);
      const left = lim ? (a.potUses && a.potUses[p.name] != null ? +a.potUses[p.name] : lim) : 1;
      if (left <= 0) continue;
      if (lim) a.potUses = Object.assign({}, a.potUses || {}, { [p.name]: left - 1 });
      return `${a.name} 『${p.name}』 — 「${mvName}」이(가) ${cat}기에도 발동${lim ? ` (남은 ${left - 1}/${lim})` : ''}`;
    }
    return null;
  }
  function mvTypeTxt(atk, mv, b) {
    try {
      if (!atk || !mv) return '';
      const nq = x => String(x || '').replace(/\s/g, '');
      const tx = [atk.ability ? slotEff(atk, 'trait', atk.ability) : '', ...potSrc(atk).map(p => p && p.eff)];
      const W = nq(wxNow(b));
      for (const t of tx) {
        const T = String(t || '');
        for (const r of T.matchAll(MVT_WX_RE)) {
          if (nq(r[1]) !== nq(mv.name)) continue;
          if (
            !W ||
            !r[2]
              .split(/[,\/·]/)
              .map(nq)
              .includes(W)
          )
            continue;
          const ty = tyEnStrict(r[3]);
          if (ty) return ty;
        }
        for (const r of T.matchAll(MVT_JW_RE)) {
          if (nq(r[1]) !== nq(mv.name)) continue;
          for (const it of [atk.item, ...(atk.items2 || []).map(q => q && q.item)]) {
            const q = nq(it).match(/^(.+?)의?쥬얼$/);
            const ty = q ? tyEnStrict(q[1]) : '';
            if (ty) return ty;
          }
        }
      }
      return '';
    } catch (_) {
      return '';
    }
  }
  function semiPass(atk, mv, smKo) {
    try {
      if (!atk || !mv || !smKo) return false;
      const nq = x => String(x || '').replace(/\s/g, '');
      const tags = String(mv.tag || '')
        .split(/[,\s#]+/)
        .map(nq);
      const tx = [atk.ability ? slotEff(atk, 'trait', atk.ability) : '', ...potSrc(atk).map(p => p && p.eff)];
      for (const t of tx)
        for (const r of String(t || '').matchAll(SEMIPASS_RE)) {
          if (r[1]) {
            const k = FX().stEn ? FX().stEn(r[1]) : '';
            if (!k || !(atk.states || {})[k]) continue;
          }
          const w = nq(r[2]);
          if (!(w === nq(mv.name) || tags.includes(w) || w === nq(mv.type) || w === nq(S().typeKo(mv.typeEn)))) continue;
          if ([...r[3].matchAll(/「([^」]+)」/g)].some(x => nq(x[1]) === nq(smKo))) return true;
        }
      return false;
    } catch (_) {
      return false;
    }
  }
  function topMvOf(atk, def, mv) {
    const out = [];
    if (!atk || !mv || mv.cat === '변화') return out;
    const nq = x => String(x || '').replace(/\s/g, '');
    for (const e of spL(atk, 'topmv')) {
      if ((e.mv || []).length && !e.mv.some(n => nq(n) === nq(mv.name))) continue;
      let ok = true;
      try {
        ok = !FX().dynOk || FX().dynOk(Object.assign({}, e, { mv: [] }), atk, def || null, {});
      } catch (_) {
        ok = false;
      }
      if (!ok) continue;
      for (const k of e.stats || []) if (!out.includes(k)) out.push(k);
    }
    return out;
  }
  function topShadow(m, top) {
    if (!m || !top || !top.length || !Array.isArray(m.base)) return m;
    const St = S();
    const G = (DB().maker || {}).grade || [];
    const IDX = ['hp', 'attack', 'defense', 'specialattack', 'specialdefense', 'speed'],
      KO = ['HP', '공격', '방어', '특공', '특방', '스피드'];
    const base = m.base.map(v => +v || 0);
    const nb = base.slice();
    const notes = [];
    for (const k of top) {
      const i = IDX.indexOf(k);
      if (i < 1) continue;
      let mx = -1;
      base.forEach((v, j) => {
        if (j !== i && v > mx) mx = v;
      });
      const g = St.gradeOf(mx);
      if (mx <= base[i] || g === St.gradeOf(base[i])) continue;
      const row = G.find(r => r[1] === g);
      if (!row) continue;
      nb[i] = +row[0];
      notes.push(`${KO[i]} 종족치 ${base[i]}→${nb[i]} (${g})`);
    }
    if (!notes.length) return m;
    const s0 = St.statsOf(base, m.iv, m.ev, m.lv),
      s1 = St.statsOf(nb, m.iv, m.ev, m.lv);
    const x = Object.assign({}, m);
    x.stats = (m.stats || []).slice();
    for (let i = 1; i < 6; i++) if (nb[i] !== base[i]) x.stats[i] = Math.max(1, (+x.stats[i] || 0) + s1[i] - s0[i]);
    x.topNote = notes.join(' · ');
    return x;
  }
  /* 11-15 망령 「에이스 방호 뚫게 해」: 「①이 발동했을 때 대상의 『에이스』 포텐셜의 【방호】 효과를 무시」(킬러 · 디스럽터 ②) — 맞는 쪽의 『에이스』 배율(방어 · 특방 · 회피)을 빼고 계산한 사본 */
  const ACE_HO_RE = /대상의\s*『\s*에이스\s*』\s*포텐셜의\s*【\s*방호\s*】\s*효과를\s*무시/;
  /* 12-21 망령 「(다음 기술에 포켓몬 【방호】 무시) 이게 에이스 강화를 못 뚫었데」: 포켓몬 【방호】 무시(구문 방호무시 — 때리는 쪽에 걸린 줄)는 완화 줄만 건너뛰고
     【방호】 포텐셜이 건 배율(『에이스』 · 『와일드』 … 의 방어 · 특방 · 회피)은 그대로였다 — 그 배율도 같이 뺀다. 트레이너 고유의 【방호】는 따로라 삼각(트레이너방호무시)일 때만 */
  const HO_TAG_RE = /【\s*방호\s*】/;
  const potNameOf = n =>
    String(n || '')
      .replace(/『|』/g, '')
      .trim();
  /* 때리는 쪽에 살아 있는 방호 무시 줄: p = 포켓몬 【방호】(방호무시) · t = 트레이너 고유의 【방호】(트레이너방호무시 — 삼각).
     12-21 망령 「삼각은 이것(트레이너 고유의 【방호】)도 뚫어」 */
  function hoOn(atk) {
    const mods =
      FX() && FX().liveMods
        ? FX()
            .liveMods(atk)
            .filter(e => e && e.kind === 'boost')
        : [];
    return { p: mods.some(e => e.hoi), t: mods.some(e => e.hot) };
  }
  /* 이름이 name 인 맞는 쪽 포텐셜이 【방호】인가 — 'p' 포켓몬 것(공용 포텐셜 표 포함) · 't' 트레이너 고유 · '' 아님 */
  function hoPotKind(def, name) {
    const own = potSrc(def, true).find(p => potNameOf(p.name) === name);
    if (own) return HO_TAG_RE.test(String(own.eff || '')) ? 'p' : '';
    const uniq = ((((ctx().b || {}).trainers || {})[def.tid] || {}).unique || []).find(u => u && potNameOf(u.name) === name);
    if (uniq) return HO_TAG_RE.test(String(uniq.eff || '')) ? 't' : '';
    return HO_TAG_RE.test(String((potRowOf(name) || [])[2] || '')) ? 'p' : '';
  }
  function aceDef(atk, def) {
    try {
      if (!atk || !def || atk.id === def.id) return def;
      const aceOnly = potSrc(atk).some(p => p && ACE_HO_RE.test(String(p.eff || '')));
      const on = hoOn(atk);
      if (!aceOnly && !on.p && !on.t) return def;
      const es = ((def.fx || {}).mults || []).filter(e => {
        const name = e ? potNameOf(e.name) : '';
        return name && ((aceOnly && name === '에이스') || on[hoPotKind(def, name)]);
      });
      if (!es.length) return def;
      const x = Object.assign({}, def);
      x.mod = Object.assign({}, def.mod || {});
      for (const e of es)
        for (const k of ['defense', 'specialdefense', 'evasion']) {
          const v = +(e.stats || {})[k] || 1;
          if (v > 1 && x.mod[k]) x.mod[k] = Math.round((+x.mod[k] / v) * 1000) / 1000;
        }
      x._aceHo = 1;
      return x;
    } catch (e) {
      return def;
    }
  }
  /* 「계산:능력치」 · 「상대계산:능력치」가 바꿔 넣는 자리 — to 자리에 from 의 실수치 · 랭크 · 배율 */
  const CALC_STAT_IX = { attack: 1, defense: 2, specialattack: 3, specialdefense: 4, speed: 5 };
  function calcStatSwap(m, to, from) {
    if (!from || !CALC_STAT_IX[from] || to === from) return m;
    const x = Object.assign({}, m);
    x.stats = (m.stats || []).slice();
    x.stats[CALC_STAT_IX[to]] = (m.stats || [])[CALC_STAT_IX[from]] || x.stats[CALC_STAT_IX[to]];
    x.rank = Object.assign({}, m.rank || {}, { [to]: +((m.rank || {})[from] || 0) });
    x.mod = Object.assign({}, m.mod || {}, { [to]: +((m.mod || {})[from] || 1) });
    return x;
  }
  /* 12-17 망령 (에에카틀 『풍신뱀의 질주』 「서로의 「스피드」로 대미지 계산」): 구문 상대계산:스피드 — 받는 쪽 방어(특수기는 특방) 자리에 그 능력치 · 랭크 · 배율. 에이스 방호 무시(aceDef)도 여기서 */
  function calcDef(atk, def, mv) {
    const d = aceDef(atk, def);
    try {
      if (!mv || mv.cat === '변화' || !FX() || !FX().dasOf) return d;
      const dk = FX().dasOf(atk, def, moveQuery(atk, def, mv, [mv.typeEn].filter(Boolean), 1, true));
      return calcStatSwap(d, mv.cat === '특수' ? 'specialdefense' : 'defense', dk);
    } catch (e) {
      console.warn('상대계산:능력치', e);
      return d;
    }
  }
  function foulAtk(atk, def, mv) {
    try {
      if (mv && mv.cat !== '변화' && FX() && FX().asOf) {
        const ak = FX().asOf(atk, def, moveQuery(atk, def, mv, [mv.typeEn].filter(Boolean), 1, true));
        atk = calcStatSwap(atk, mv.cat === '특수' ? 'specialattack' : 'attack', ak);
      }
    } catch (e) {
      console.warn('계산:능력치', e);
    }
    /* 11-23 10:49 「자신의 「스피드」로 대미지 계산」(구문 위력 ×1 계산:스피드) — 공격(특수기는 특공) 자리에 그 능력치 · 랭크 · 배율 */ {
      const md = mv && mv.mvmod;
      const SI = { 공격: 1, 방어: 2, 특공: 3, 특방: 4, 스피드: 5 };
      if (md && md.to && md.from && SI[md.to] && SI[md.from]) {
        const x = Object.assign({}, atk);
        x.stats = (atk.stats || []).slice();
        x.stats[SI[md.to]] = (atk.stats || [])[SI[md.from]] || x.stats[SI[md.to]];
        atk = x;
      }
    }
    /* 11-15: 「이 때 자신의 「공격」을 「특방」과 같게」 — 그 판 대미지부터 (mvModApply) */ if (!def || !FOUL_RE.test(String((mv || {}).eff || '')))
      return atk;
    const x = Object.assign({}, atk);
    x.stats = (atk.stats || []).slice();
    x.stats[1] = (def.stats || [])[1] || x.stats[1];
    x.rank = Object.assign({}, atk.rank || {}, { attack: +((def.rank || {}).attack || 0) });
    x.mod = Object.assign({}, atk.mod || {}, { attack: +((def.mod || {}).attack || 1) });
    return x;
  }
  /* 이제 창이 알아서 하는 「손으로」 문장 (속임수 · 날씨 차지 생략 · 날씨 위력 반감 · 난동부리기) */
  const autoNote = t =>
    FOUL_RE.test(String(t)) ||
    powNote(String(t).trim()) ||
    /「날씨\s*:[^」]*」일 때 「차지」를 생략|「날씨\s*:[^」]*」일 때 「필중기」|「날씨\s*:[^」]*」일 때 「명중\s*:\s*\d+」|「날씨\s*:[^」]*」일 때 위력을 반감|「기술 방어」\s*상태가 된다|^「난동부리기\s*\(혼란\)\s*:\s*\d+~\d+회」$/.test(
      String(t).trim()
    );
  /* 11-15 망령 「방어 기술의 추가 효과 왜 자동화 안 돼 있는데」: 기술 방어 기술의 덤 — 「(비)접촉기」를 무효화/방어했을 때 · 기술을 무효화했을 때 + 그 뒤 글.
    대상 · 상대(의 · 에게 · 을) → 때린 쪽, 없으면 → 막은 쪽 자신. 1/8 비례 대미지 · 1/8 드레인 · 임의 교대 · 강제 교대는 따로. (토치카 · 니들가드 · 킹실드 · 블로킹 · 버블가드 · 정신으로방어 · 드래곤가드 · 체인가드 …) */
  function protRider(mv) {
    const e = String((mv || {}).eff || '');
    const m = e.match(/(「비접촉기」를|「접촉기」를|기술을)\s*(?:무효화|방어)했을\s*때,?\s*([^.]+)/);
    if (!m) return null;
    const R = { when: m[1].includes('비접촉') ? 'nc' : m[1].includes('접촉') ? 'c' : 'any', ops: [], extra: '', text: m[0].trim() };
    let body = m[2].trim();
    if (/1\/8의\s*비례\s*대미지/.test(body)) {
      R.extra = 'pct8';
      return R;
    }
    if (/「HP」를\s*1\/8만큼\s*드레인/.test(body)) {
      R.extra = 'drain8';
      return R;
    }
    if (/임의\s*교대/.test(body)) {
      R.extra = 'selfsw';
      return R;
    }
    if (/강제\s*교대/.test(body)) {
      R.extra = 'force';
      return R;
    }
    const TP = /^(?:상대|대상)(?:의|에게|을|를)\s*/;
    const toT = TP.test(body);
    body = body.replace(TP, '');
    let P = null;
    try {
      P = window.OM_MOVEAUTO.parse({ name: '방어 덤', cat: '변화', range: toT ? '1체' : '자신', eff: body + '.' });
    } catch (x) {}
    R.ops = ((P && P.groups) || []).flatMap(g => g.ops || []).map(op => Object.assign({}, op, { tgt: toT ? 'target' : 'self' }));
    return R.ops.length ? R : null;
  }
  async function protRiderFire(atkId, defId, contact, mvName) {
    if (!FX()) return;
    const c = ctx();
    const b = c.b;
    const def = b.mons[defId],
      atk = b.mons[atkId];
    if (!def || !atk) return;
    const lm = def.lastMove;
    const nm = typeof lm === 'string' ? lm : lm && lm.name;
    if (!nm || (lm && typeof lm === 'object' && +lm.turn !== (+b.turn || 0))) return;
    const pm = MVS(def).find(x => x && x.name === nm) || Object.assign({ name: nm }, (DB().moves || {})[nm] || {});
    if (!protMove(pm)) return;
    const R = protRider(pm);
    if (!R) return;
    if (R.when === 'c' && !contact) return;
    if (R.when === 'nc' && contact) return;
    const head = `【방어 덤】 ${def.name} 『${nm}』 — 「${mvName || '기술'}」을(를) 막아서`;
    if (R.extra === 'selfsw') {
      A().sysLog(`${head}\n${def.name} 임의 교대할 수 있다 — 교대 창에서`, 'battle');
      return;
    }
    if (R.extra === 'force') {
      if (atk.entry && atk.hp.cur > 0 && !(await switchGuard(atk))) {
        A().sysLog(`${head}\n${atk.name} 강제 교대`, 'battle');
        await forcedSwitch(atk.id, { sys: true });
      }
      return;
    }
    const nb0 = snap(b),
      nb = snap(nb0);
    const d = nb.mons[defId],
      a = nb.mons[atkId];
    const lines = [];
    if (R.extra === 'pct8' || R.extra === 'drain8') {
      if (a.hp.cur <= 0) return;
      const hurt = barrierHurt(a, Math.max(1, Math.floor(a.hp.max / 8)));
      const v = hurt.d;
      lines.push(`${a.name} −${v} (1/8)${hurt.stop} → ${a.hp.cur}/${a.hp.max}${hurt.broke}`);
      if (R.extra === 'drain8' && d.hp.cur > 0) {
        const [hv, hx] = HEALCUT(d, v, '드레인');
        const h = Math.min(hv, d.hp.max - d.hp.cur);
        d.hp.cur += h;
        lines.push(`${d.name} +${h} 회복${hx}`);
      }
      if (a.hp.cur <= 0) lines.push(`${a.name}은(는) 쓰러졌다!`);
    } else {
      const r = await FX().run(R.ops.map(tgtFor(d, a)), Object.assign({}, uiCtx(nb, d, nm), { pick: list => list.find(q => q.id === a.id) || null }));
      lines.push(...r.lines);
    }
    if (!lines.length) return;
    if (await saveBattle(nb0, nb)) A().sysLog([head, ...lines].join('\n'), 'battle', { mid: defId });
    if (nb.mons[atkId] && nb.mons[atkId].hp.cur <= 0)
      try {
        await faintOff(atkId);
      } catch (e) {}
  }
  function consecFail(atk, mv, T) {
    const cm = String((mv && mv.eff) || '').match(/「연속\s*제한\s*:\s*(실패\s*확률\s*증가|확정\s*실패)」/);
    if (!cm || protMove(mv)) return '';
    const lm = atk && atk.lastMove;
    if (!lm || lm.name !== mv.name || +lm.turn !== T - 1) return '';
    if (/확정/.test(cm[1])) return '연속으로 내보내';
    const k = Math.max(1, +(atk.consec && atk.consec.name === mv.name ? atk.consec.n : 1));
    const ch = Math.pow(1 / 3, k);
    return Math.random() < ch ? '' : `연속으로 내보내 (성공 ${Math.round(ch * 1000) / 10}% 판정 실패)`;
  }
  /* 12-01 망령 「정신으로 방어가 변화기에도 터지는 오류 — 비슷한 계통 기술들 다시 점검해」: 방어 기술은 두 갈래다.
    「기술 방어」(방어 · 판별 · 토치카 · 니들가드) = 모든 기술을 막는다 · 「공격 방어」와 「자신에 대한 공격을 방어한다」(킹실드 · 블로킹 · 버블가드 · 정신으로방어 · 살금살금막기 · 팬텀가드 · 마룻바닥세워막기 …) = 공격기만 막고 변화기는 통과.
    공격 방어로 건 「방어」 상태는 flags.protectAtk(= 건 턴)로 표시해 두고, 막을지 볼 때 변화기면 건너뛴다 (상태 창에서 손으로 건 「방어」는 표시가 없으니 모든 기술을 막는다) */
  const PROT_ATK_RE = /「공격 방어」\s*상태|자신에 대한 공격을 방어한다/;
  const protAtkOnly = mv => PROT_ATK_RE.test(String((mv || {}).eff || ''));
  const protStops = (def, mv) => !(mv.cat === '변화' && ((def && def.flags) || {}).protectAtk === (+(ctx().b || {}).turn || 0));
  function protMark(m, turn, atkOnly) {
    const flags = Object.assign({}, m.flags || {}, { protect: turn });
    if (atkOnly) flags.protectAtk = turn;
    else delete flags.protectAtk;
    m.flags = flags;
    m.states = Object.assign({}, m.states || {}, { Protect: 1 });
  }
  /* 마룻바닥세워막기 「아군 전체를 「공격 방어」 상태로 만든다」: 자기 편 필드 포켓몬 모두(자신 포함)에게 공격 방어 */
  const PROT_TEAM_RE = /아군 전체를\s*「공격 방어」\s*상태로 만든다/;
  function protTeamApply(nb, user, mv, lines) {
    if (!PROT_TEAM_RE.test(String((mv || {}).eff || ''))) return;
    const turn = +nb.turn || 0;
    for (const m of Object.values(nb.mons || {})) {
      if (!m || !m.entry || !(m.hp && m.hp.cur > 0) || !sameT(m, user, nb)) continue;
      protMark(m, turn, true);
      lines.push(`${m.name} 「공격 방어」 — 이번 턴 상대의 공격기를 막는다`);
    }
  }
  const protMove = mv =>
    /「(기술|공격) 방어」\s*상태가 된다|자신에 대한 공격을 방어한다/.test(
      String((mv || {}).eff || '')
    ); /* 11-15: 정신으로방어 「자신에 대한 공격을 방어한다」도 */
  /* 11-07 망령 「저주는 방어 관통이야」: 효과 글에 「방어」 무시가 없어도 이름으로 관통하는 기술 */
  const PROT_PASS = ['저주'];
  function noPierce(m) {
    if (!m) return false;
    try {
      if (
        FX() &&
        FX().liveMods &&
        FX()
          .liveMods(m)
          .some(e => e && e.np)
      )
        return true;
    } catch (e) {}
    const T = [m.abilityEff || '', ...potSrc(m).map(p => p.eff || '')].join('\n');
    return /「?방어」?[^.\n]{0,30}관통(?:\s*\(?\s*해제\s*\)?)?\s*(?:당하지|되지)\s*않는다/.test(T);
  } /* 11-11 「관통(해제) 당하지 않는다」 */
  const protBypass = mv => {
    const e = String((mv || {}).eff || '');
    if (
      PROT_PASS.includes(
        String((mv || {}).name || '')
          .replace(/[『』]/g, '')
          .trim()
      )
    )
      return 'pass';
    if (!/「방어」(?:「[^」]*」)*\s*상태를\s*무시/.test(e)) return '';
    return /무시\(해제\)|「방어」[^.\n]{0,30}해제/.test(e) ? 'clear' : 'pass';
  }; /* 11-14 망령 「방어 상태 무시는 그 기술만 무시 — 해제한다고 적힌 것만 해제」: 글의 다른 「해제한다」(랭크 · 장벽 …)로는 해제가 되지 않게 「방어」 가까이의 해제만 본다 */
  /* 10-26 망령: 숙달 지령 ② 는 정해진 때에 【임의】로 쓸 수 있다 — 명중굴림 전(공격 창)에 쓸 수 있는 것을 알려 준다.
    아군(공격하는 쪽): 숙달 공격 · 특공 · 저격 / 상대(맞는 쪽): 숙달 방어 · 특방 · 회피. 【공유 (『지령』)】 이라 그 턴에 지령을 이미 썼으면 못 쓴다 */
  function masterUsable(b, tid, re) {
    const t = (b.trainers || {})[tid];
    if (!t) return [];
    const fired = ((b.cmds || {})[tid] || {}).fired || {};
    if (Object.values(fired).some(x => x && x.command)) return [];
    return OO()
      .commandKeys(t)
      .map(k => ({ k, n: OO().commandName(t, k) }))
      .filter(x => re.test(x.n) && pN(b, tid, 'command_' + x.k) > 0);
  }
  function masterHint(b, atk) {
    if (!b || !atk) return '';
    const T = b.trainers || {};
    const rows = [];
    const mine = masterUsable(b, atk.tid, /^숙달(공격|특공|저격)지령$/);
    if (mine.length) rows.push({ tid: atk.tid, who: (T[atk.tid] || {}).name || '', list: mine });
    for (const [tid, t] of Object.entries(T)) {
      if (tid === atk.tid || t.side === (T[atk.tid] || {}).side) continue;
      const l = masterUsable(b, tid, /^숙달(방어|특방|회피)지령$/);
      if (l.length) rows.push({ tid, who: t.name || '', list: l });
    }
    if (!rows.length) return '';
    return `<div class="small amaster" style="margin:6px 0;padding:6px 8px;border:1px dashed var(--line,#888);border-radius:8px">💡 명중굴림 전 — 【임의】로 쓸 수 있는 숙달 지령: ${rows.map(r => `<b>${esc(r.who)}</b> ${r.list.map(x => `『${esc(x.n)}』`).join(' ')} <button type="button" class="btn xs" data-amfire="${esc(r.tid)}">발동 창</button>`).join(' · ')}<br><span class="dim">쓰면 이 창은 닫힌다 — 발동한 뒤 공격을 다시 연다.</span></div>`;
  }
  /* 효과 엔진의 확률 보정(「발동 확률 +N%p」 · 「확률 효과 반드시」)을 부가효과 칸 기본값으로 — 횟수가 있는 것은 알림만(손으로 넣고 「발동」 버튼으로 횟수를 쓴다) */
  function chanceLive(m) {
    const t = +(ctx().b || {}).turn || 0;
    return ((m && m.fx && m.fx.chance) || []).filter(e => !(e.until >= 0 && t > e.until) && e.uses !== 0);
  }
  function secAdd0(m) {
    return chanceLive(m)
      .filter(e => e.uses < 0 && !e.sure)
      .reduce((a, e) => a + (+e.v || 0), 0);
  }
  function secSure0(m) {
    return chanceLive(m).some(e => e.uses < 0 && e.sure);
  }
  function secNote(m) {
    const L = chanceLive(m);
    if (!L.length) return '1할 = 10%p';
    return L.map(
      e => `「${esc(e.name)}」 ${e.sure ? '반드시' : (e.v > 0 ? '+' : '') + e.v + '%p'}${e.uses > 0 ? ` (${e.uses}회 — 손으로)` : ''}`
    ).join(' · ');
  }
  /* 11-04 망령 「개선할거 다 개선」 (관사 시험 탐사): 카드의 「공격」을 누르면 공격 창 앞에서 두 가지를 먼저 본다 (GM 화면)
    ① 2턴(「차지」) 기술 — 지시한 기술이 「차지」인데 아직 안 모았으면 이번 턴은 모으기: 효과 글의 「반무적 : ○○」 상태(어둠 안 · 하늘 위 …)를 걸고
       기술 · 대상을 m.charge 에 적는다. 다음 턴에 「공격」을 누르면 그 기술 · 대상으로 창이 열리고, 적용하면 상태 · charge 를 지운다. 날씨로 생략되면 그냥 공격.
    ② 선행 입력한 방어 4식 — 지시 대상 중 『버텨라!』(늘) · 『물러나!』(물리기) · 『피해라!』(특수기)를 선행 입력하고 아직 안 쓴 포켓몬이 있으면 먼저 선행 발동한다
       (예전에는 턴 개시 때 횟수만 빠지고 효과는 GM 이 「포텐셜 발동」에서 따로 눌러야 해서, 버텨라가 빠진 채 대미지가 들어갔다) */
  /* 11-22 망령 「【자동】【보급】/「로켓펀치」로 상승하는 능력을 임의로 변경할 수 있다 — 이런 건?」: 모으는 턴에 기술 글의 「「차지」할 때 「방어 : +1」」을 건다 (예전엔 손으로).
    이 포켓몬 포텐셜에 「「기술」로 상승하는 능력을 임의로 변경」이 있으면 올릴 능력을 주인 화면에 묻는다 — 【보급】이면 바꾼 뒤 이번 등장엔 다시 묻지 않는다 (『변환술』과 같은 길) */
  const CRISE_RE = /((?:「[^」]+」\s*(?:[,·]|과|와)?\s*)+)\s*(?:으로|로)\s*상승하는\s*능력(?:치)?\s*(?:을|를)?\s*임의로\s*변경/;
  async function chargeRise(mid, mv) {
    try {
      const b = ctx().b;
      const m = (b.mons || {})[mid];
      if (!m || !mv || !FX()) return;
      const s = String(mv.eff || '').match(/「차지」\s*(?:할|하는)\s*때\s*,?\s*((?:「[^」]+?\s*[:：]\s*[+-]\d+」\s*(?:[,·]|과|와)?\s*)+)/);
      if (!s) return;
      const KO = ['공격', '방어', '특공', '특방', '스피드', '명중', '회피'];
      const ups = [...s[1].matchAll(/「([^」:：]+?)\s*[:：]\s*([+-]\d+)」/g)]
        .flatMap(x => x[1].split('/').map(k => [k.trim(), +x[2]]))
        .filter(([k]) => KO.includes(k));
      if (!ups.length) return;
      const nm = String(mv.name || '').trim();
      const conv = potSrc(m).find(p => {
        const r = String((p && p.eff) || '')
          .replace(/<br\s*\/?>/g, '\n')
          .match(CRISE_RE);
        return !!r && [...r[1].matchAll(/「([^」]+)」/g)].some(x => x[1].trim() === nm);
      });
      const parts = [],
        notes = [];
      let changed = false;
      for (const [k, v] of ups) {
        let k2 = k;
        if (conv && v > 0) {
          const ord = [k, ...KO.filter(x => x !== k)];
          const r = await uiCtx(b, m, String(conv.name).replace(/[『』]/g, '')).choose(
            ord.map((x, i) => `${x} +${v}` + (i === 0 ? ' (그대로)' : ''))
          );
          k2 = ord[Array.isArray(r) && r.length ? +r[0] : 0] || k;
          if (k2 !== k) {
            changed = true;
            notes.push(`『${String(conv.name).replace(/[『』]/g, '')}』 — ${k} 대신 ${k2}`);
          }
        }
        parts.push(`${k2}${v > 0 ? '+' : ''}${v}`);
      }
      if (changed && useTag(conv.eff, '보급')) await A().set(['battle', 'mons', mid, 'potTurn', '_sup', conv.name], 1);
      const ops = FX().parse('랭크 ' + parts.join(' ')).ops || [];
      if (!ops.length) return;
      await fireAuto(mid, 'move', nm, {
        auto: { name: nm, src: 'dyn', ops, text: '' },
        quiet: true,
        noRoll: true,
        force: true,
        noEv: 1,
        head: `【차지】 ${m.name} 『${nm}』 — 모으면서 ${parts.map(x => '「' + x.replace(/([+-]\d+)$/, ' : $1') + '」').join(' ')}${notes.length ? '\n' + notes.join('\n') : ''}`
      });
    } catch (e) {
      console.warn('chargeRise', e);
    }
  }
  function chargeVanish(mv) {
    const e = String((mv || {}).eff || '');
    const g = ((DB().states || {}).groups || []).find(x => x.l === '반무적');
    const db = (DB().states || {}).st || {};
    const m = e.match(/「반무적\s*:\s*([^」]+)」/);
    if (!m) return '';
    const ko = m[1].trim();
    return ((g && g.s) || Object.keys(db)).find(k => db[k] && db[k].ko === ko) || '';
  }
  /* 11-17 망령 「공중날기 · 다이브류가 충전하는 턴에 기술 공개할 때 물러나! 같은 게 발동해 버린다」: 모으는 턴은 공격이 아니니 방어 4식(버텨라! · 물러나! · 피해라!)을 걸지 않는다.
    차지 기술인데 아직 안 모았고 · 날씨로 생략되지 않고 · 파워풀허브도 없으면 = 모으는 턴. 모은 다음 턴(내보내는 턴)에는 그 기술 · 대상으로 방어 4식을 건다 (예전엔 GM 화면이 이 턴에 4식을 거치지 않았다) */
  /* 11-23 22:38 구문 「차지생략 [기술:X] [이번턴]」(fx nocharge → m.noCharge=[{by,mv,t}]) — 그 기술의 「차지」를 건너뛴다. 돌려주는 값 = 건 효과 이름 */
  function ncSkip(b, atk, mv) {
    try {
      const T = +(b || {}).turn || 0;
      for (const e of atk && Array.isArray(atk.noCharge) ? atk.noCharge : []) {
        if (!e || (+e.t && +e.t !== T)) continue;
        if ((e.mv || []).length && !e.mv.some(n => mvNameEq(n, mv.name))) continue;
        return e.by || '차지 생략';
      }
    } catch (e) {}
    return '';
  }
  function chargeTurnNow(b, atk, mv) {
    if (!mv || !/「차지」/.test(String(mv.eff || ''))) return false;
    const CH = atk.charge;
    if (CH && +CH.turn < (+b.turn || 0)) return false;
    if (ncSkip(b, atk, mv)) return false;
    const W = wxNow(b);
    const sk = String(mv.eff).match(/「날씨\s*:\s*([^」]+)」일 때 「차지」를 생략/);
    if (
      sk &&
      W &&
      sk[1]
        .split(/[,，]\s*/)
        .map(q => q.trim())
        .includes(W)
    )
      return false;
    if (HAS(atk, '파워풀허브')) return false;
    return true;
  }
  /* 11-23 망령 (카르멜리타 『스카르의 노래 여왕』 「「최후의 1체」일 때 「특성 : 반주」가 자신에게 적용된다」): 등장 뒤에 아군이 쓰러져 최후의 1체가 됐으면 공격 창을 열기 전에 특성을 자신에게 다시 건다 */
  async function selfAuraSync(mid) {
    try {
      const m = (ctx().b.mons || {})[mid];
      if (!m || !m.entry || !FX() || !FX().traitMods) return;
      const tm = FX().traitMods(m);
      if (!tm.selfGate || !tm.selfOn) return;
      const ab = abNm(m);
      if (!ab) return;
      const has = ((m.fx || {}).mods || []).some(
        x => x && x.kind === 'boost' && String(x.key || '').includes(ab) && String(x.key || '').includes('← ' + m.name)
      );
      if (has) return;
      await fireAuto(mid, 'trait', ab, {
        force: true,
        quiet: true,
        head: `【포텐셜】 ${m.name} 『${tm.selfOn}』 — 최후의 1체 · 「${ab}」가 자신에게 적용`
      });
    } catch (e) {
      console.warn('selfAuraSync', e);
    }
  }
  /* 12-14 고침: 은열쇠 「행동 판정 다시」 · 「명중 다시」가 없는 함수 click 을 불러 다시 굴리지 못했다 → 창 안의 단추를 누르는 도우미(단축키와 한 벌) */
  function clickIn(md, sel) {
    const e = md && md.querySelector(sel);
    if (e && !e.disabled) {
      e.click();
      return true;
    }
    return false;
  }
  async function openAttackPre(mid) {
    await selfAuraSync(mid);
    const c = ctx();
    const b = c.b;
    const atk = (b.mons || {})[mid];
    if (!atk || !canEdit(c, atk)) return openAttack(mid);
    {
      const XO = (+b.phase || 0) >= 2 ? (b.order || [])[+b.orderIdx || 0] : null;
      if (XO && XO.xact && XO.mid === mid) return openAttack(mid);
    }
    /* 11-11 추가 행동 차례: 원래 지시(기술 · 차지 · 방어 4식)를 거치지 않고 그 기술로 바로 */ if (
      atk.reflPend &&
      +atk.reflPend.turn === (+b.turn || 0)
    )
      return openAttack(mid); /* 11-23 반사 공격 대기 */
    if (!c.gm) {
      /* 11-07: PL 화면 — 차지 처리는 GM 몫 그대로, 방어 4식만 (상대의 숨은 지시 대신 순서 열쇠 g4) */
      let x1 = (((b.cmds || {})[atk.tid] || {}).mons || {})[mid] || {};
      if (x1.move == null || x1.move === '') {
        try {
          const cm = await myCmd(c, atk.tid, true);
          const y = ((cm || {}).mons || {})[mid];
          if (y) x1 = Object.assign({}, y, { tm: y.tm || tmOf(b, y.targets) });
        } catch (e) {}
      }
      const mv1 = x1.move !== '' && x1.move != null && x1.move !== 'switch' ? MVS(atk)[+x1.move] : null;
      const CH1 = atk.charge;
      if (CH1 && +CH1.turn < (+b.turn || 0)) {
        const mvF = MVS(atk).find(q => q && q.name === CH1.mv);
        if (mvF && mvF.cat !== '변화') await guard4Pre(c, atk, mvF, { targets: CH1.targets || [] }, {});
      } else if (mv1 && mv1.cat !== '변화' && !atk.charge && !chargeTurnNow(b, atk, mv1)) await guard4Pre(c, atk, mv1, x1, {});
      return openAttack(mid);
    }
    let x0 = (((b.cmds || {})[atk.tid] || {}).mons || {})[mid] || {};
    const T = +b.turn || 0;
    let SECO = null;
    await secCmdRefresh(c, b); /* 11-07: 【수세】 · 【공세】 판정용 — 숨은 지시를 이 창 동안 기억 */
    /* 11-04 감우 (봉인 서고: 이요 「문포스」 지시가 「미스트볼」로 열림 ×2): 「다음 행동 ▶」의 지시 공개(b.cmds)가 저장되기 전에 공격 창을 열면 지시가 비어 1번 기술로 열렸다 — GM 은 숨은 지시(secret cmd)를 바로 읽어 그 기술 · 대상으로 연다 */
    if ((x0.move == null || x0.move === '') && !x0.switch && c.ST && c.ST.secret) {
      try {
        const rows = await DBS().secretGet(c.ST.room, c.ST.secret, 'cmd');
        for (const r of rows || []) {
          if (!cmdFresh(r, b)) continue;
          const y = ((r.data || {}).mons || {})[mid];
          if (y && y.move != null && y.move !== '' && y.move !== 'switch') {
            x0 = Object.assign({}, y, { tm: y.tm || tmOf(b, y.targets) });
            SECO = { mvIdx: +y.move, targets: tgNow(b, x0, atk) };
            break;
          }
        }
      } catch (e) {
        console.warn('숨은 지시 읽기', e);
      }
    }
    /* ①-2 모은 다음 턴: 그 기술 · 대상으로 */
    const CH = atk.charge;
    if (CH && +CH.turn < T) {
      const mi = MVS(atk).findIndex(q => q && q.name === CH.mv);
      const slots = allEntered(b);
      const tg = (CH.targets || []).filter(sl => slots.some(z => z.slot === sl));
      const mvF = mi >= 0 ? MVS(atk)[mi] : null;
      if (mvF && mvF.cat !== '변화') {
        let SEC = {};
        try {
          const rows = await DBS().secretGet(c.ST.room, c.ST.secret, 'cmd');
          for (const r of rows || []) {
            if (!cmdFresh(r, b)) continue;
            for (const k in (r.data || {}).mons || {}) SEC[k] = r.data.mons[k];
          }
        } catch (e) {}
        await guard4Pre(c, atk, mvF, { targets: tg }, SEC);
      } /* 11-17 내보내는 턴에 방어 4식 */
      return openAttack(mid, mi >= 0 ? { mvIdx: mi, targets: tg.length ? tg : undefined, chargeFire: 1 } : {});
    }
    const mv = x0.move !== '' && x0.move != null && x0.move !== 'switch' ? MVS(atk)[+x0.move] : null;
    if (mv && /「차지」/.test(String(mv.eff || '')) && !(CH && +CH.turn === T)) {
      const W = wxNow(b);
      const sk = String(mv.eff).match(/「날씨\s*:\s*([^」]+)」일 때 「차지」를 생략/);
      const NC = ncSkip(b, atk, mv);
      if (NC)
        A().sysLog(
          `【포텐셜】 ${atk.name} 『${String(NC).replace(/[『』]/g, '')}』 — 『${mv.name}』의 「차지」를 생략한다 (차지 때의 효과는 손으로)`,
          'battle',
          { mid, img: atk.image || '' }
        );
      const skip =
        !!NC ||
        (sk &&
          W &&
          sk[1]
            .split(/[,，]\s*/)
            .map(q => q.trim())
            .includes(W));
      const herb = !skip && HAS(atk, '파워풀허브');
      if (herb) {
        await itemConsume(mid, false, '파워풀허브');
        A().sysLog(`【소지품】 ${atk.name} 「파워풀허브」 — 『${mv.name}』의 「차지」를 생략한다 (차지 때의 효과는 손으로)`, 'battle', {
          mid,
          img: atk.image || ''
        });
      } /* 11-08 51-2 ⑨ */
      if (!skip && !herb) {
        const vk = chargeVanish(mv);
        const vko = vk ? (((DB().states || {}).st || {})[vk] || {}).ko || vk : '';
        const tg = x0.tm ? tgNow(b, x0, atk) : x0.targets || [];
        if (
          await askYes(
            `「${mv.name}」은 「차지」 기술 — 이번 턴은 모으기만 한다.${vko ? `\n${atk.name} 은(는) 「${vko}」 상태가 되어 상대의 기술을 받지 않는다.` : ''}\n다음 턴에 「공격」을 누르면 이 기술과 지시한 대상으로 창이 열린다.`,
            '모으기',
            '그냥 공격 창'
          )
        ) {
          const st = Object.assign({}, atk.states || {});
          if (vk) st[vk] = 2;
          await A().setMany([
            [['battle', 'mons', mid, 'states'], st],
            [['battle', 'mons', mid, 'charge'], { mv: mv.name, turn: T, targets: tg }]
          ]);
          A().sysLog(`【차지】 ${atk.name} 『${mv.name}』 — 모으기${vko ? ` · 「${vko}」` : ''} (다음 턴에 내보낸다)`, 'battle');
          await chargeRise(mid, mv);
          return;
        }
      }
    }
    /* ② 선행 입력한 방어 4식 */
    if (mv && mv.cat !== '변화') {
      let SEC = {};
      try {
        const rows = await DBS().secretGet(c.ST.room, c.ST.secret, 'cmd');
        for (const r of rows || []) {
          if (!cmdFresh(r, b)) continue;
          for (const k in (r.data || {}).mons || {}) SEC[k] = r.data.mons[k];
        }
      } catch (e) {}
      await guard4Pre(c, atk, mv, x0, SEC);
      await bondCover(atk, x0);
    }
    return openAttack(mid, SECO || undefined);
  }
  /* 맞을 때 쓰는 방어 4식 선행 발동 — SEC: 읽을 수 있는 숨은 지시(GM), 없으면 그 트레이너가 올린 순서 열쇠의 g4 */
  /* 11-27 20:28 망령 『바꿔라!』 「【1/시】【선행】/아군이 공격의 대상이 되었을 때 이하의 효과 중 하나를 선택한다. ①「방어」 상태가 아닌 아군과 에리어를 이동한다. ②공격 받은 후 임의 교대 한다」:
    공격 창을 열기 전 선행 발동(guard4Pre)에서 주인에게 고르게 한다 — ① 자리를 바꾸면 단일기는 그 자리에 온 아군이 맞는다(자리로 노린다) · ② flags.swapOut 를 달고 그 공격을 적용한 뒤 임의 교대 창(swapOutAfter) */
  async function swapPick(mid, nm) {
    const b = ctx().b;
    const m = (b.mons || {})[mid];
    if (!m || !m.entry) return;
    const mates = Object.values(entered(b, m.side)).filter(x => x && x.id !== mid && x.hp.cur > 0 && !(x.states || {}).Protect);
    const bench = Object.values(b.mons || {}).some(x => x.tid === m.tid && !x.entry && !x.pend && x.hp.cur > 0);
    const L = [];
    if (mates.length) L.push('① 「방어」 상태가 아닌 아군과 에리어를 이동한다');
    if (bench) L.push('② 공격받은 뒤 임의 교대한다');
    if (!L.length) {
      A().sysLog(`${m.name} 『${nm}』 — 자리를 바꿀 아군도, 교대해 들어올 포켓몬도 없다`, 'battle', { mid });
      return;
    }
    const r = await uiCtx(b, m, nm).choose(L);
    if (!r || !r.length) {
      A().sysLog(`${m.name} 『${nm}』 — 효과를 고르지 않았다`, 'battle', { mid });
      return;
    }
    if (L[+r[0]].startsWith('①')) {
      const to = mates.length === 1 ? mates[0] : await uiCtx(b, m, nm).pick(mates, '자리를 바꿀 아군');
      if (to) await areaSwap(mid, to.entry, { force: true });
      return;
    }
    await A().set(['battle', 'mons', mid, 'flags', 'swapOut'], 1);
    A().sysLog(`${m.name} 『${nm}』 — 이 공격을 받은 뒤 임의 교대한다`, 'battle', { mid });
  }
  async function swapOutAfter() {
    for (const m of Object.values(ctx().b.mons || {})) {
      if (!m || !(m.flags || {}).swapOut) continue;
      await A().set(['battle', 'mons', m.id, 'flags', 'swapOut'], null);
      if (m.entry && m.hp.cur > 0) await freeSwitchUI(m.id, '바꿔라!');
    }
  }
  /* 12-25 망령 「아우로라 쪽 자동화 전체적으로 검토」 (시스터즈 『미사카 네트워크』 「「특성 : 여장부기질」인 아군이 「단일기」로 공격받을 때 저확률로 공격의 대상을 「특성 : 동생뻘 」인 자신으로 변경할 수 있다」):
    동생뻘의 거울 — 대상이 하나뿐인 공격이 그 특성의 아군을 노리면, 같은 편 필드에서 이 글을 가진 포켓몬이 확률을 굴려 대신 맞는다. 굴림은 이 턴 · 이 공격자 · 이 기술마다 한 번.
    「변경할 수 있다」라 창의 대상 칸에서 되돌릴 수 있게 안내를 붙인다 */
  const NET_COVER_RE =
    /「\s*특성\s*:\s*([^」]+?)\s*」\s*인\s*아군이\s*「\s*단일기\s*」\s*(?:로|으로)\s*공격받을\s*때\s*(저|중|고)확률로\s*공격의\s*대상을[^.\n]*자신으로\s*변경/;
  function netCover(T0, slots, atk, mv, mid, b, note) {
    if (T0.length !== 1 || !/1체/.test(String(mv.range || ''))) return T0;
    const z = slots.find(q => q.slot === T0[0]);
    const d = z && z.mon;
    if (!d || d.id === atk.id || sameT(d, atk, b)) return T0;
    for (const q of slots) {
      const c = q.mon;
      if (!c || c.id === d.id || c.id === atk.id || !sameT(c, d, b) || !(c.hp && c.hp.cur > 0)) continue;
      const p = potSrc(c).find(x => x && !potOffWhy(c, x.name) && NET_COVER_RE.test(String(x.eff || '')));
      const mm = p && String(p.eff || '').match(NET_COVER_RE);
      if (!mm || abNm(d) !== mm[1].replace(/\s/g, '')) continue;
      const tk = 'net:' + mid + ':' + (+b.turn || 0) + ':' + c.id + ':' + (mv.name || '');
      if (SIS_ROLL[tk] == null) SIS_ROLL[tk] = 1 + Math.floor(Math.random() * 100);
      const pc = FX() && FX().percentOf ? Math.round(FX().percentOf(mm[2] + '확률')) : { 저: 20, 중: 50, 고: 60 }[mm[2]];
      const nm = String(p.name || '').replace(/[『』]/g, '');
      if (SIS_ROLL[tk] > pc) {
        note(`<div class="small dim" style="margin:2px 0 4px">${esc(c.name)} 『${esc(nm)}』 실패 (${SIS_ROLL[tk]}/${pc})</div>`);
        continue;
      }
      note(
        `<div class="small" style="color:var(--yel2);margin:2px 0 4px">${esc(c.name)} 『${esc(nm)}』 (${SIS_ROLL[tk]}/${pc}) — 대상을 ${esc(d.name)}에서 자신으로 바꿨다 (원치 않으면 대상 칸에서 다시 고른다)</div>`
      );
      return [q.slot];
    }
    return T0;
  }
  /* 12-10 망령 「클로이 둘 도 자동화 검토」 (라게르타 『스캴드보르그의 발키리』 「①【1/시】【지원】/『유대』를 가진 아군이 공격의 대상이 되었을 때 임의 교대하여 필드에 나올 수 있다」):
    공격 창을 열기 전, 맞을 자리의 『유대』 아군마다 같은 편 볼 안에 이 글을 가진 포켓몬이 있으면 주인에게 묻고 — 그 아군과 임의 교대해 그 자리로 나온다(자리로 노리니 이 공격을 대신 받는다) */
  const BOND_COVER_RE = /『\s*유대\s*』\s*(?:를|을)\s*가진\s*아군이\s*공격의\s*대상이\s*되었을\s*때\s*임의\s*교대하여\s*필드에\s*나올\s*수\s*있다/;
  function bondCoverOf(b, dm, used) {
    for (const bm of Object.values(b.mons || {})) {
      if (!bm || used.has(bm.id) || bm.entry || bm.pend || !(bm.hp && bm.hp.cur > 0) || !sameT(bm, dm, b)) continue;
      const p = potSrc(bm).find(q => q && BOND_COVER_RE.test(String(q.eff || '')));
      if (!p) continue;
      const L = limOf(p, bm.potUses || {}, bm.potTurn || {});
      if (L.left !== null && L.left <= 0) continue;
      return { bm, p, L };
    }
    return null;
  }
  async function bondCover(atk, x0) {
    const b = ctx().b;
    const tg = x0.tm ? tgNow(b, x0, atk) : x0.targets || [];
    const slots = allEntered(b);
    const used = new Set();
    for (const sl of tg) {
      const z = slots.find(q => q.slot === sl);
      const dm = z && z.mon;
      if (!dm || sameT(dm, atk, b) || !(FX() && FX().bondOf && FX().bondOf(dm))) continue;
      const hit = bondCoverOf(ctx().b, dm, used);
      if (!hit) continue;
      const { bm, p, L } = hit;
      const q = `『${p.name}』 — ${dm.name}이(가) ${atk.name}의 공격 대상이 되었다.\n${bm.name}이(가) 임의 교대하여 대신 필드에 나올까?`;
      if (!(await remoteAsk(bm, 'confirm', { name: p.name, q }, () => askYes(q, '나온다', '그대로')))) continue;
      used.add(bm.id);
      const area = dm.entry;
      await exitMon(dm.id, { noAsk: true, sys: true, how: '임의 교대' });
      await enterMon(bm.id, area, { sys: true, how: '임의 교대' });
      if (L.mmax != null) await A().set(['battle', 'mons', bm.id, 'potUses', p.name], Math.max(0, (L.ml == null ? L.mmax : +L.ml) - 1));
      A().sysLog(`【지원】 ${bm.name} 『${p.name}』 — ${dm.name} 대신 필드에 나와 공격을 받는다`, 'battle', { mid: bm.id });
    }
  }
  async function guard4Pre(c, atk, mv, x0, SEC) {
    const b = ctx().b;
    /* 11-20 제보 「풀죽음 상태인 상대의 지시에 대응해서 선행 입력한 피해라가 자동 발동된다」: 공격하는 쪽이 이번 턴 움직이지 못하면(풀죽음 · 각성체 대가 A-1 행동 불능) 공격이 나오지 않으니 방어 4식을 걸지 않는다 — 횟수도 안 쓴다 */
    if ((atk.states || {}).Flinch || misagA1(b, atk)) return;
    const slots = allEntered(b);
    const tg = x0.tm ? tgNow(b, x0, atk) : x0.targets || [];
    const fired = [];
    const tk = turnKey(b);
    for (const sl of tg) {
      const z = slots.find(q => q.slot === sl);
      if (!z || sameT(z.mon, atk, b)) continue;
      const dm = z.mon;
      const t = (b.trainers || {})[dm.tid];
      if (!t) continue;
      const ok = ((b.cmds || {})[dm.tid] || {}).ok;
      const g4 = ok && ok.key === tk && ok.m && ok.m[dm.id] && ok.m[dm.id].g4;
      const okey = ((SEC || {})[dm.id] || {}).order || g4;
      if (!okey) continue;
      const done = ((((ctx().b.cmds || {})[dm.tid] || {}).fired || {})[dm.id] || {}).order;
      if (done) continue;
      const nm = OO().orderName(t, okey);
      const fit = nm === '버텨라!' || nm === '바꿔라!' || (nm === '물러나!' && mv.cat === '물리') || (nm === '피해라!' && mv.cat === '특수');
      if (!fit) continue;
      try {
        await fireOrder(dm.tid, dm.id, 'order', okey, 'pre');
        if (((((ctx().b.cmds || {})[dm.tid] || {}).fired || {})[dm.id] || {}).order) {
          fired.push(`${dm.name} 『${nm}』`);
          if (nm === '바꿔라!') await swapPick(dm.id, nm);
        }
      } catch (e) {
        console.warn('방어 4식 선행 발동', e);
      }
    }
    if (fired.length) A().toast('선행 발동 — ' + fired.join(' · '));
  }
  /* 12-25 피뢰침 · 날따름 …의 「대상을 끌어왔다」 줄 — 공격 창에서 기술을 바꾸면 그 기술에 맞게 숨기거나 다시 적는다 */
  const lureTxt = rd => `${esc(rd.mon.name)} 「${esc(rd.e.name)}」 — 대상을 끌어왔다`;
  function lureSync(md, rd) {
    const el = md.querySelector('[data-lure]');
    if (!el) return;
    el.hidden = !rd;
    if (rd) el.innerHTML = lureTxt(rd);
  }
  /* 11-10 망령 「벌레침략(미래예지 계열) 공격에 버텨라 반감」: 예고 공격은 공격 창을 거치지 않아 선행 입력한 『버텨라!』가 안 걸렸다 —
    턴 종료 처리 전에, 이번 턴 끝에 예고 공격을 맞을 포켓몬이 『버텨라!』를 선행 입력하고 아직 안 썼으면 먼저 선행 발동한다 (물러나! · 피해라! 는 명중 판정이 없는 공격이라 안 건다) */
  async function guard4Future() {
    const c = ctx();
    const b = c.b;
    const db = (DB().states || {}).st || {};
    const tk = turnKey(b);
    let SEC = null;
    const fired = [];
    for (const mid in b.mons || {}) {
      const m = b.mons[mid];
      const r = m && m.futRsv;
      if (!r || !m.entry || !(m.hp && m.hp.cur > 0)) continue;
      const v = +(m.states || {})[r.st];
      const def = db[r.st] || {};
      if (!((def.prog === 'turn' || def.prog === 'once') && !movesDown(r.st, def) && v > 0 && v < 1000 && v - 1 <= 0)) continue;
      if ((m.flags || {}).endure) continue;
      const t = (b.trainers || {})[m.tid];
      if (!t) continue;
      if (SEC == null) {
        SEC = {};
        if (c.ST && c.ST.secret) {
          try {
            const rows = await DBS().secretGet(c.ST.room, c.ST.secret, 'cmd');
            for (const x of rows || []) {
              if (!cmdFresh(x, b)) continue;
              for (const k in (x.data || {}).mons || {}) SEC[k] = x.data.mons[k];
            }
          } catch (e) {}
        }
      }
      const ok = ((b.cmds || {})[m.tid] || {}).ok;
      const g4 = ok && ok.key === tk && ok.m && ok.m[mid] && ok.m[mid].g4;
      const okey = (SEC[mid] || {}).order || g4;
      if (!okey) continue;
      if (((((ctx().b.cmds || {})[m.tid] || {}).fired || {})[mid] || {}).order) continue;
      if (OO().orderName(t, okey) !== '버텨라!') continue;
      try {
        await fireOrder(m.tid, mid, 'order', okey, 'pre');
        if (((((ctx().b.cmds || {})[m.tid] || {}).fired || {})[mid] || {}).order) fired.push(`${m.name} 『버텨라!』`);
      } catch (e) {
        console.warn('예고 공격 버텨라 선행 발동', e);
      }
    }
    if (fired.length) A().toast('선행 발동 (예고 공격) — ' + fired.join(' · '));
  }
  /* ===== 11-05 은열쇠 배틀 카드 (세 칸 · 노트 32 3차): 공격 창 결과에서 조건이 맞으면 「🗝 카드」 단추 — 자기 포켓몬에게만 · 쓰면 버림 =====
    명중다시 아군(실타래 되감기) · 명중다시 상대(요정의 장난) · 급소무효 1(안개의 환영) · 난수다시(위기일발!) · 부가무시 30(약간 은밀한 망토) · 행동다시(다시 일어서) */
  /* 함께 지시로 합친 팀이면 m.tid 는 맨 앞 사람이다 — 카드는 데려온 사람(otid) 것을 본다 */
  const s3tid = (b, m) => {
    const id = (m && (m.otid || m.tid)) || '';
    return ((b.trainers || {})[id] || {}).srcTid || id;
  };
  const s3b = tid => {
    const h = ((A().ST.state.sk3 || {}).h || {})[tid];
    const x = h && h.b;
    return x && x.on && x.n ? x : null;
  };
  const s3e = n => {
    try {
      return window.OM_SK3FX ? window.OM_SK3FX.of(n) : null;
    } catch (e) {
      return null;
    }
  };
  const s3mine = (c, tid) => !!(c.gm || (c.seat && tid === c.seat));
  const s3card = (c, tid, code, argRe) => {
    const x = s3b(tid);
    const e = x && s3e(x.n);
    return e && e.code === code && (!argRe || argRe.test(e.arg || '')) && s3mine(c, tid) ? x : null;
  };
  /* 구문의 숫자 (급소무효 1 · 부가무시 30) */
  const s3num = x => +(s3e(x.n) || {}).arg || 0;
  async function s3use(tid, why) {
    const R = window.OM_SK3R;
    if (R && R.run) await R.run({ op: 'use', tid, k: 'b', quiet: 1, why });
  }
  /* 11-15 망령 「만들 후보 만들고」: 「턴 종료 시까지 아군을 「유사 방어」 상태로 만들어 받는 대미지를 반감」(감싸기) — 상태 DB 에 「유사 방어」가 없어, 맞은 아군에게 이번 턴 받는 대미지 ×0.5(완화 · 이번턴)를 건다. 연속 제한은 방어 태그로 웹툴이 이미 본다 */
  /* 11-15 망령 「아지 다하카 사슬묶기 줄기 구현」:
    ① 「「특성 : X」가 발동한 턴 「얼음/독/악」 대미지를 무효화한다」 — 특성 X 가 발동하면 그 턴 그 타입 대미지 ×0 (chainT = 그 턴)
    ② 「①의 효과를 발동한 턴 행동 후 「사슬묶기」 상태가 된다」 — 그 턴 행동한 뒤 사슬묶기
    ③ 「「사슬묶기」 상태가 되었을 때 턴 종료 시까지 행동불능」 — 아직 행동 안 했으면 이번 턴 행동 못 함(noActT)
    ④ 「「사슬묶기」 상태가 턴 경과에 의해 해제되었을 때 「모든 능력치 : +N」」 — 턴 종료에서 사슬묶기가 저절로 풀리면
    ⑤ 「조건 상태:X + 배율」 같은 상태 조건 상시(『멸망룡의 삼두』)는 상태가 있을 때만 걸리는 배율로 (등장 때 상태가 없어 안 걸리던 것) */
  const CHAIN_IMM_RE = /「\s*특성\s*:\s*([^」]+)」\s*(?:이|가)\s*발동한\s*턴\s*「([^」]+)」\s*대미지를\s*무효화/;
  async function traitFired(mid, name) {
    try {
      const b = ctx().b;
      const m = b.mons[mid];
      if (!m) return;
      const T = +b.turn || 0;
      for (const q of potSrc(m)) {
        if (!q || q.ph) continue;
        const mm = String(q.eff || '').match(CHAIN_IMM_RE);
        if (!mm || mm[1].replace(/\s/g, '') !== String(name).replace(/\s/g, '')) continue;
        const types = mm[2]
          .split(/[\/,·]/)
          .map(z => S().typeEn(z.trim()))
          .filter(Boolean);
        if (!types.length) continue;
        await A().set(['battle', 'mons', mid, 'chainT'], T);
        await fireAuto(mid, 'pot', q.name, {
          auto: {
            name: q.name,
            src: 'dyn',
            ops: [
              { k: 'guard', tgt: 'self', v: 0, types, cat: 'all', eff: 'all', rng: 'all', uses: -1, turn: 1, tl: 0, ro: [], st: '', tg: [], sb: '' }
            ]
          },
          quiet: true,
          noRoll: true,
          force: true,
          head: `【포텐셜】 ${m.name} 『${q.name}』 — 「특성 : ${name}」 발동 · 이번 턴 「${mm[2]}」 대미지 무효`
        });
      }
    } catch (e) {
      console.warn('traitFired', e);
    }
  }
  async function chainAfterAct(mid) {
    try {
      const b = ctx().b;
      const m = b.mons[mid];
      if (!m || !m.entry || m.hp.cur <= 0) return;
      const T = +b.turn || 0;
      if (+m.chainT !== T || (m.states || {}).Disable) return;
      const q = potSrc(m).find(
        z => z && !z.ph && /①\s*의\s*효과를\s*발동한\s*턴\s*행동\s*후\s*「\s*사슬묶기\s*」\s*상태가\s*된다/.test(String(z.eff || ''))
      );
      if (!q) return;
      await fireAuto(mid, 'pot', q.name, {
        auto: { name: q.name, src: 'dyn', ops: FX().parse('상태 사슬묶기 자신').ops },
        quiet: true,
        noRoll: true,
        force: true,
        head: `【포텐셜】 ${m.name} 『${q.name}』 ② — 행동 후 「사슬묶기」`
      });
      await chainBound(mid);
    } catch (e) {
      console.warn('chainAfterAct', e);
    }
  }
  async function chainBound(mid) {
    const b = ctx().b;
    const m = b.mons[mid];
    if (!m || !(m.states || {}).Disable) return;
    const T = +b.turn || 0;
    const q = potSrc(m).find(
      z => z && !z.ph && /「\s*사슬묶기\s*」\s*상태가\s*되었을\s*때\s*턴\s*종료\s*시?까지\s*행동\s*불능/.test(String(z.eff || ''))
    );
    if (!q) return;
    const acted = m.lastMove && +m.lastMove.turn === T;
    await A().set(['battle', 'mons', mid, 'noActT'], T);
    A().sysLog(`【포텐셜】 ${m.name} 『${q.name}』 ① — 「사슬묶기」 · 턴 종료까지 행동불능${acted ? ' (이미 행동함)' : ''}`, 'battle', { mid });
  }
  /* ④ 사슬묶기가 턴 경과로 풀렸을 때 (턴 종료 상태 감소에서) */
  function chainFree(m, lines) {
    try {
      if (!m || !m.entry || m.hp.cur <= 0) return;
      const q = potSrc(m).find(
        z =>
          z &&
          !z.ph &&
          /「\s*사슬묶기\s*」\s*상태가\s*턴\s*경과에\s*의해\s*해제되었을\s*때\s*「\s*모든\s*능력치\s*:\s*\+\s*\d/.test(String(z.eff || ''))
      );
      if (!q) return;
      const n = +String(q.eff).match(/모든\s*능력치\s*:\s*\+\s*(\d)/)[1];
      m.rank = m.rank || {};
      for (const k of ['attack', 'defense', 'specialattack', 'specialdefense', 'speed']) m.rank[k] = Math.min(6, (+m.rank[k] || 0) + n);
      lines.push(`${m.name} 『${q.name}』 ② — 「사슬묶기」가 풀렸다 · 모든 능력치 +${n}`);
    } catch (e) {}
  }
  function csFromCond(ops) {
    if (!Array.isArray(ops)) return null;
    const cs = ops.filter(o => o && o.k === 'cond');
    if (cs.length !== 1 || cs[0].c !== 'self_state' || !cs[0].st) return null;
    const rest = ops.filter(o => o && o.k !== 'cond');
    if (!rest.length || !rest.every(o => ['boost', 'guard', 'mult'].includes(o.k))) return null;
    return rest.map(o => Object.assign({}, o, { cs: cs[0].st }));
  }
  const DYN_TYPE_RE =
    /아군의\s*「\s*타입\s*2\s*」\s*와\s*같은\s*타입이\s*된다|아군을\s*대상의\s*「\s*타입\s*1\s*」\s*로\s*만든다|턴\s*개시\s*시\s*『\s*[^』]+\s*』\s*인\s*아군이\s*에리어를\s*이동한다/; /* 11-15: 이대도강 (에리어 이동 고유)도 */
  async function coverFire(mid, R) {
    try {
      if (!R || R.check || !R.mv || !/「\s*유사\s*방어\s*」\s*상태로/.test(String(R.mv.eff || ''))) return;
      const b = ctx().b;
      for (const r of R.targets || []) {
        const id = r && r.def && r.def.id;
        const t = id && b.mons[id];
        if (!t || !t.entry || t.hp.cur <= 0) continue;
        if (r.acc && r.acc.hit === false) continue;
        /* 12-07 망령 「실로 감싸기 자동화」: 누가 어느 기술로 이번 턴 감싸 주는지 적어 둔다 — 「「X」의 효과를 받는 아군이 … 받았을 때」 계기(EVM.hit)가 본다 */
        await A().set(['battle', 'mons', id, 'coverBy'], { mid, mv: R.mv.name, t: +b.turn || 0 });
        await fireAuto(id, 'pot', R.mv.name, {
          auto: {
            name: R.mv.name,
            src: 'move',
            ops: [
              {
                k: 'guard',
                tgt: 'self',
                v: 0.5,
                types: [],
                cat: 'all',
                eff: 'all',
                rng: 'all',
                uses: -1,
                turn: 1,
                tl: 0,
                ro: [],
                st: '',
                tg: [],
                sb: ''
              }
            ]
          },
          quiet: true,
          noRoll: true,
          force: true,
          head: `【기술】 ${(b.mons[mid] || {}).name || ''} 『${R.mv.name}』 → ${t.name} 「유사 방어」 — 이번 턴 받는 대미지 ×0.5`
        });
      }
    } catch (e) {}
  }
  /* 12-01 망령 「쉬프트업 자동화 안되있네 해둬」: 기술 글 「턴 종료 시까지 아군의 「스피드」를 강화(1.5배)한다」 — 맞은 아군에게 이번 턴 스피드 배율을 건다 (감싸기 coverFire 와 같은 길 · 행동 순서는 스피드가 바뀌면 저절로 다시 선다) */
  const SHIFT_UP_RE = /턴\s*종료\s*시까지\s*아군의\s*「\s*스피드\s*」\s*를\s*강화\s*\(\s*(\d+(?:\.\d+)?)\s*배\s*\)/;
  async function shiftUpFire(mid, R) {
    try {
      const hit = R && !R.check && R.mv ? String(R.mv.eff || '').match(SHIFT_UP_RE) : null;
      if (!hit) return;
      const b = ctx().b;
      for (const r of R.targets || []) {
        const id = r && r.def && r.def.id;
        const t = id && b.mons[id];
        if (!t || !t.entry || t.hp.cur <= 0) continue;
        if (r.acc && r.acc.hit === false) continue;
        await fireAuto(id, 'pot', R.mv.name, {
          auto: { name: R.mv.name, src: 'move', ops: [{ k: 'mult', tgt: 'self', stats: { speed: +hit[1] }, temp: 1 }] },
          quiet: true,
          noRoll: true,
          force: true,
          head: `【기술】 ${(b.mons[mid] || {}).name || ''} 『${R.mv.name}』 → ${t.name} — 이번 턴 스피드 ×${hit[1]}`
        });
      }
    } catch (e) {
      console.warn('쉬프트업', e);
    }
  }
  const ACTFX = {}; /* 11-07 「행동한 뒤」 자동 — mid|포텐셜 → 건 턴 */
  /* 12-10 망령 (애니 오클리 『버펄로 빌의 명사수』 · 『곡예 사격』): 「다음 기술」 거르개(fx nextFit)에 넘기는 이번 기술 — 이름 · 필중기인가(「필중기」 글 · 명중 0) · 맞는 포켓몬 */
  function nextQ(mv, defs) {
    const eff = String((mv && mv.eff) || '');
    return {
      mv: String((mv && mv.name) || ''),
      sure: !!mv && (/「필중기」/.test(eff) || (mv.cat !== '변화' && String(mv.acc) !== '' && !+mv.acc)),
      tgts: (defs || []).filter(Boolean).map(d => d.id)
    };
  }
  function tgtMon(b, k) {
    const [sd, ar] = String(k || '').split('_');
    return (entered(b, sd) || {})[ar] || null;
  }
  /* 12-14 공격 창(openAttack)에서 떼어 낸 한 단계 — 소지품 기술(효과 글로 고른 것): 무엇을 하는지 미리 적고, 내던지기는 지닌 소지품으로 위력을 넣는다 */
  function noteItemMove(mv, atk, md) {
    const IK = OI() && OI().moveKind ? OI().moveKind(mv) : '';
    if (IK) {
      const FI = IK === 'fling' ? OI().flingInfo(atk) : null;
      if (FI)
        $('#apow', md).value = FI.ok
          ? FI.pow
          : 0; /* 11-06 망령 「소지품 기술 전부」: 효과 글로 고른 소지품 기술 — 무엇을 하는지 미리 적고, 내던지기는 지닌 소지품으로 위력 */
      const tip =
        IK === 'fling'
          ? FI.ok
            ? `내던지기 — 「${FI.name}」 위력 ${FI.pow} · 적용하면 소지품을 쓴다`
            : `내던지기 — ${FI.why} 실패한다`
          : {
              eat: '맞은 대상의 나무열매를 먹는다 — 효과는 이쪽에 (적용 때 자동)',
              knock: '소지품을 지닌 대상은 위력 ×1.5 (대상마다 자동) · 적용하면 소지품을 떨어뜨린다',
              steal: '1번 칸이 비어 있으면 맞은 대상의 소지품을 빼앗는다 (적용 때 자동)',
              swap: '1번 칸 소지품을 서로 맞바꾼다 (적용 때 자동)',
              burn: '맞은 대상의 소지품 한 칸을 파괴한다 — 배틀 한정 (적용 때 자동)',
              burnall: '맞은 대상의 소지품을 모두 파괴한다 — 배틀 한정 (적용 때 자동)',
              give: '자신의 1번 칸 소지품을 빈손인 대상에게 건네준다 (적용 때 자동)'
            }[IK];
      setTimeout(() => {
        const e2 = $('#amef', md);
        if (e2) e2.textContent = '【' + tip + '】 ' + e2.textContent;
      }, 0);
    }
  }
  /* 12-14 공격 창(openAttack)에서 떼어 낸 한 단계 — 날씨에 따라 달라지는 기술(차지 생략 · 위력 · 명중 등)을 공격 창 칸에 맞춘다 */
  function syncWeatherCharge(mv, UMA, f, md, b, atk) {
    const e = String(mv.eff || ''),
      W = UMA ? '' : String(f.weather.type || '');
    const wl = re => {
      const r = e.match(re);
      return r ? r[1].split(/[,，]\s*/).map(x => x.trim()) : null;
    };
    const skip = wl(/「날씨\s*:\s*([^」]+)」일 때 「차지」를 생략/),
      half = wl(/「날씨\s*:\s*([^」]+)」일 때 위력을 반감/);
    const nt = [];
    /* 11-01 망령 「날씨 부가 효과」: 「날씨 : X」일 때 「필중기」 · 「명중 : N」도 창이 맞춘다 (번개 · 폭풍 · 눈보라 · 코멧펀치 …) */ const wsure =
        wl(/「날씨\s*:\s*([^」]+)」일 때 「필중기」/),
      wacm = e.match(/「날씨\s*:\s*([^」]+)」일 때 「명중\s*:\s*(\d+)」/);
    md.dataset.wsure = wsure && W && wsure.some(x => wxSame(x, W)) ? '1' : '';
    md.dataset.wacc = wacm && W && wacm[1].split(/[,，]\s*/).some(x => wxSame(x.trim(), W)) ? wacm[2] : '';
    if (md.dataset.wsure) nt.push('「' + W + '」 — 필중');
    if (md.dataset.wacc) nt.push('「' + W + '」 — 명중 ' + md.dataset.wacc);
    {
      const NC = /「차지」/.test(e) ? ncSkip(b, atk, mv) : '';
      if (NC) nt.push('『' + String(NC).replace(/[『』]/g, '') + '』 — 차지 없이 바로');
      else if (skip && W && skip.includes(W)) nt.push('「' + W + '」 — 차지 없이 바로');
      else if (/「차지」/.test(e)) nt.push('「차지」 기술 — 첫 턴은 모으기');
    }
    if (half && W && half.includes(W)) {
      $('#apow', md).value = Math.floor((+mv.pow || 0) / 2);
      nt.push('「' + W + '」 — 위력 반감');
    }
    {
      const q = wxTerrPow(b, atk, mv);
      const own = ownPow(b, atk, mv);
      const was = +$('#apow', md).value || 0;
      const now = Math.floor(withPow(was, own) * q.mul);
      if (now !== was) $('#apow', md).value = now;
      nt.push(...q.why, ...own.why);
    } /* 11-04: 날씨 · 필드 위력 · 타입 · 범위 (wxTerrPow) */
    if (nt.length)
      setTimeout(() => {
        const e2 = $('#amef', md);
        if (e2) e2.textContent = '【' + nt.join(' · ') + '】 ' + e2.textContent;
      }, 0);
  }
  /* 12-14 공격 창(openAttack)에서 떼어 낸 한 단계 — 날씨 강화율이 달라지는 기술을 공격 창 칸에 맞춘다 */
  function syncWeatherBoost(mv, UMA, b, md, wm) {
    const e = String(mv.eff || ''),
      W = UMA ? '' : wxNow(b);
    const hit = x =>
      !!W &&
      String(x || '')
        .split(/[,，]\s*/)
        .some(q => {
          q = q.trim();
          return wxSame(q, W) || (q.length >= 1 && W.endsWith(q));
        });
    const say = t =>
      setTimeout(() => {
        const e2 = $('#amef', md);
        if (e2) e2.textContent = '【' + t + '】 ' + e2.textContent;
      }, 0);
    const r = e.match(/「날씨\s*:\s*([^」]+)」에 의한 대미지 강화율이\s*강화\(\s*[\d.]+\s*배?\s*→\s*([\d.]+)\s*배\)/);
    if (r && hit(r[1]) && +$('#aweather', md).value > 1) {
      $('#aweather', md).value = +r[2];
      say(`「${W}」 강화 ×${r[2]}`);
    }
    /* 01-03 하이드로스팀 「「날씨 : 맑음」일 때 오히려 위력을 강화(1.5배)한다」: 반감 대신 그 배율 */
    const over = e.match(/「날씨\s*:\s*([^」]+)」일 때 오히려 위력을 강화\((\d+(?:\.\d+)?)배\)/);
    if (over && hit(over[1])) {
      $('#aweather', md).value = +over[2];
      say(`「${W}」 오히려 강화 ×${over[2]}`);
    }
    const r2 = e.match(/「(?:날씨\s*:\s*)?([^」]+)」의 위력 보정을 받는다/);
    if (r2 && hit(r2[1])) {
      const mx = Math.max(1, ...Object.values(wm).map(Number));
      if (mx > 1 && +$('#aweather', md).value < mx) {
        $('#aweather', md).value = mx;
        say(`「${W}」 위력 보정 ×${mx}`);
      }
    }
  }
  /* 12-28 제보 「애슈열매가 효과가 적용되어도 소모가 안 된다」: 우선도를 주는 소모품이 칸에서 빠지는 때 — 제작기 비고의 「소모하는 것은 …」을 읽는다.
    start = 턴 개시에 발동하자마자(spendAtStart) · move = 기술을 내보낼 때(spendPrioItems). 비고는 제작기 DB 에서 바뀔 수 있으니 둘 다 둔다 */
  const SPEND_AT = [
    ['start', /소모하는\s*것은\s*턴\s*개시/],
    ['move', /기술을\s*내보낼\s*때/]
  ];
  function spendAtOf(sl, name) {
    const own = OI().sheetOwn(sl, name);
    const row = own ? { note: own.eff, eff: (own.cons ? '소모품/' : '') + own.eff } : (DB().items || {})[name] || {};
    if (!/소모/.test(String(row.eff || sl.itemEff || ''))) return '';
    return (SPEND_AT.find(([, re]) => re.test(String(row.note || ''))) || [''])[0];
  }
  const itemNameOf = v =>
    String(v || '')
      .replace(/[『』]/g, '')
      .trim();
  /* 그 소지품이 건 이번 턴 우선도가 걸려 있나 */
  const prioItemOn = (m, name, turn) => ((m.fx || {}).prio || []).some(e => itemNameOf(e.name) === name && (e.turn < 0 || e.turn >= turn));
  /* 턴 개시에 발동한 소모품을 바로 칸에서 뺀다 — 이번 턴 우선도는 남긴다 */
  async function spendAtStart(mid, name) {
    const b = ctx().b;
    const m = (b.mons || {})[mid];
    const n = itemNameOf(name);
    const sl = m && [m, ...(m.items2 || [])].find(x => x && itemNameOf(x.item) === n);
    if (!sl || spendAtOf(sl, n) !== 'start' || !prioItemOn(m, n, +b.turn || 0)) return;
    await itemConsume(mid, false, name, true);
  }
  /* 12-14 공격 창(openAttack)에서 떼어 낸 한 단계 — 선공을 준 소지품의 소모 */
  function spendPrioItems(RF, nb, mid, lines) {
    const am = RF ? null : nb.mons[mid];
    if (!am) return;
    const tn = +nb.turn || 0;
    const slots = [[0, am], ...(am.items2 || []).map((x, i) => [i + 1, x])];
    for (const [k, sl] of slots) {
      const n = sl && itemNameOf(sl.item);
      if (!n || spendAtOf(sl, n) !== 'move' || !prioItemOn(am, n, tn)) continue;
      am.itemUsed = Object.assign({ name: sl.item, eff: sl.itemEff || '', turn: tn }, k ? { k } : {});
      if (FX()) FX().removeByName(am, sl.item);
      sl.item = '';
      sl.itemEff = '';
      if (k) delete sl.itemOwn;
      lines.push(`${am.name}의 「${n}」 — 기술을 내보내서 다 썼다`);
    }
  }
  /* 12-14 공격 창(openAttack)에서 떼어 낸 한 단계 — 「자신이 행동한 뒤 …」 포텐셜을 공격 적용 뒤 저절로 건다 */
  async function fireAfterActPots(RF, mid) {
    const a2 = RF ? null : ctx().b.mons[mid];
    const T = +ctx().b.turn || 0;
    if (a2 && a2.entry && a2.hp.cur > 0 && FX())
      for (const p of potSrc(a2)) {
        if (!p || !p.name || (p.ph && !p.apt) || !/자신이\s*행동한\s*(?:뒤|후)/.test(String(p.eff || ''))) continue;
        const k = mid + '|' + p.name;
        if (ACTFX[k] === T) continue;
        const au = FX().autoOf(a2, 'pot', p.name);
        if (!au || !au.ops || !au.ops.length || au.manual || limManual(a2, 'pot', p.name, p.eff)) continue;
        ACTFX[k] = T;
        const okN = await fireAuto(mid, 'pot', p.name, {
          quiet: true,
          noRoll: true,
          head: `【포텐셜】 ${a2.name} 『${p.name}』 — 행동한 뒤 자동`
        });
        /* 11-15 「『닌자』가 발동했을 때 「자세」 기술에 의한 추가 행동」(울트라드래곤 『궁극의 사두룡』 【보급】) — 행동 순서 바로 다음 칸에 추가 행동 */ if (
          okN
        ) {
          const X = await stanceXact(mid, p.name);
          if (X) {
            const b2 = ctx().b;
            const ord = (b2.order || []).slice();
            const idx = +b2.orderIdx || 0;
            ord.splice(idx + 1, 0, {
              slot: slotOf(a2.side, a2.entry),
              mid,
              name: a2.name,
              side: a2.side,
              change: false,
              started: false,
              order: -1000,
              prio: 0,
              speed: 0,
              dice: 0,
              move: X.mv.name,
              targets: [],
              pursuit: false,
              xact: X.p
            });
            await A().set(['battle', 'order'], ord);
            A().sysLog(`【포텐셜】 ${a2.name} 『${X.p}』 — 『${p.name}』 발동 · 「${X.mv.name}」로 추가 행동 (다음 차례)`, 'battle', {
              mid,
              img: a2.image || ''
            });
          }
        }
      }
  }
  function openAttack(mid, opt) {
    opt = opt || {};
    const c = ctx();
    const b = c.b;
    const atk = b.mons[mid];
    if (!atk || !canEdit(c, atk)) return;
    {
      const XO = (+b.phase || 0) >= 2 ? (b.order || [])[+b.orderIdx || 0] : null;
      if (XO && XO.xact && XO.mid === mid && !opt.mvName)
        opt = Object.assign({}, opt, {
          mvName: XO.move,
          targets: (XO.targets || []).slice(),
          by: XO.xact,
          preT: 1,
          skipSt: XO.skipSt || '',
          ...(XO.refl ? { refl: XO.refl, rangeDone: 1 } : {})
        });
    } /* 11-09 선행 추가 행동 차례 */
    /* 11-23 망령 「기술의 반사」: RF = 반사 공격(반사한 포켓몬이 공격자 · 대상은 원래 쓴 포켓몬). 대미지는 반사한 쪽 능력치로, 반동 · 추가 효과는 원래 쓴 포켓몬(RF.from)에게. 4식 타이밍 · 『맞춰라!』 · 「등장 후 첫 기술」 · 「다음 기술」 효과는 붙지 않는다 */ if (
      !opt.refl &&
      !opt.mvName &&
      !opt.extra &&
      atk.reflPend &&
      +atk.reflPend.turn === (+b.turn || 0) &&
      (b.mons || {})[atk.reflPend.from]
    ) {
      const P = atk.reflPend;
      opt = Object.assign({}, opt, {
        mvName: (P.mv || {}).name,
        targets: (P.targets || []).slice(),
        by: P.xact || '반사',
        preT: 1,
        refl: { from: P.from, by: P.by, mv: P.mv },
        rangeDone: 1
      });
    }
    /* 11-23 순서 없이 반사된 것(reflPend) — 카드 「공격」으로 */ const RF = opt.refl && (b.mons || {})[opt.refl.from] ? opt.refl : null;
    const RNDT = {};
    const rndOf = mv => (isRndMove(mv) ? RNDT[mv.name] || (RNDT[mv.name] = rndType()) : '');
    /* 11-04 망령: 「무작위」 타입 기술 — 이 공격 창을 열 때 기술마다 한 번 굴린다 (미리보기 · 판정 · 로그가 같은 타입) */ const f = fieldOf(b);
    const atkD = topShadow(atk, opt.baseTop);
    /* 11-23 18시 망령 「데이터가 해석된 상대에게 「스타브레이커」를 내보낼 때 「특공」을 가장 높은 종족치와 같은 랭크로」: 구문 「기술최고 특공 기술:스타브레이커 상대해석됨」(sp topmv) — 기술 · 대상마다 조건을 보고 그 계산에서만 */ const ATKD =
      (def, mv) => {
        try {
          const tp = topMvOf(atk, def, mv);
          if (!tp.length) return atkD;
          return topShadow(atk, [...new Set([...(opt.baseTop || []), ...tp])]);
        } catch (_) {
          return atkD;
        }
      };
    const UMA = UMB(atk); /* 51-2 ⑫ 만능우산: 공격 쪽이 지니면 날씨 배율 · 필중 · 명중 · 차지 생략 · 타입 변화 없음 */
    /* 11-03 「기술사용」 · 「추가공격」: opt.mvName(기술 이름 — 목록에 없으면 기술 DB 에서 잠시 붙인다) · opt.targets · opt.extra {pw, sure, left, name} */
    if (opt.mvName && !opt.rangeDone) {
      const R = mvRange(atk, opt.mvName);
      if (R) {
        const lab = `『${String(opt.by || '추가 행동').replace(/[『』]/g, '')}』 「${opt.mvName}」`;
        if (!R.length) {
          A().toast(`${atk.name} — 「${opt.mvName}」에 맞는 기술이 없다`);
          return;
        }
        if (R.length === 1) {
          opt = Object.assign({}, opt, { mvName: MVS(atk)[R[0]].name, rangeDone: 1 });
        } else {
          mvRangePick(
            atk,
            lab,
            R.map(i => {
              const q = MVS(atk)[i];
              return `${q.name} (${q.type || ''} · ${q.cat || ''}${q.pow ? ' · 위력 ' + q.pow : ''})`;
            })
          ).then(k => {
            if (k < 0) return;
            openAttack(mid, Object.assign({}, opt, { mvName: MVS(atk)[R[k]].name, rangeDone: 1 }));
          });
          return;
        }
      }
    } /* 11-09 범위 기술 고르기 */
    delete XMV[mid];
    let OPI = -1;
    if (RF && RF.mv && RF.mv.name) {
      XMV[mid] = Object.assign({}, RF.mv, { fromFx: opt.by || '' });
      delete XMV[mid].ext;
      OPI = MVS(atk).length - 1;
    } else if (opt.mvName) {
      OPI = MVS(atk).findIndex(q => q && q.name === opt.mvName);
      if (OPI < 0) {
        const nm2 = String(opt.mvName).trim();
        const mv = window.OM_IMPORT && window.OM_IMPORT.move ? window.OM_IMPORT.move(nm2, false) : null;
        if (!mv || !mv.name) {
          A().toast(`기술 「${nm2}」를 기술 DB 에서 못 찾았다`);
          return;
        }
        XMV[mid] = Object.assign({}, mv, { fromFx: opt.by || '' });
        OPI = MVS(atk).length - 1;
      }
    }
    const MVT = mv => {
      if (!mv) return '';
      const L = spL(atk, 'mvtype');
      const e =
        L.find(x => x.mv && x.mv === mv.name) || L.find(x => !x.mv && x.from && mvTysRaw(mv).includes(x.from)) || L.find(x => !x.mv && !x.from);
      return e ? e.to : mvTypeTxt(atk, mv, b);
    };
    /* 11-05 망령 「자연의은혜 — 실기 기준」: 지닌 나무열매로 타입 · 위력 (OM_ITEMRULE.natGift 표 · 소지품 구문 「자연의은혜 타입 위력」), 열매가 없으면 실패, 적용하면 열매를 쓴다 */
    const NGL = ['자연의은혜', '배의돌팔매'];
    const NG = (() => {
      const n = IT(atk);
      const IR = window.OM_ITEMRULE;
      if (!n || !IR || !IR.natGift) return null;
      const g = IR.natGift(n, Object.assign({}, (DB().items || {})[n], OI().sheetOwn(atk, n)));
      return g ? { name: n, ty: S().typeEn(g.type), ko: g.type, pow: +g.pow || 0 } : null;
    })();
    const isNG = mv => !!mv && NGL.includes(String(mv.name || '').trim());
    const ngT = mv => (isNG(mv) && NG ? NG.ty : '');
    const RM = k => +((f.rooms || {})[k] || 0) > 0;
    /* 10-25 망령: 송전 · 침수 · 악인 상태면 다음 기술이 전기 · 물 · 악 타입 (여럿이면 맨 끝 것 — 손으로 바꿀 수 있다) */ const TYS0 = [
      ['Electrify', 'Electric'],
      ['Flooding', 'Water'],
      ['Knave', 'Dark']
    ].filter(([k]) => +((atk.states || {})[k] || 0) > 0);
    let ATY = TYS0.length ? TYS0[TYS0.length - 1][1] : '';
    let ATX = [];
    const ATXOFF = new Set();
    /* 11-07 망령 「복합기」: 더한 타입 [{t, src(자동이면 특성 · 포텐셜 이름)}] · 손으로 뺀 자동 (src|t) */ const IAI = mv =>
      atk.iai && mv && /(^|[,\s])거합($|[,\s])/.test(String(mv.tag || '')) ? atk.iai : '';
    /* 11-09 감우 55: 「자세」 → 다음 「거합」 기술 타입 */ const tyOf = mv =>
      ATY ||
      MVT(mv) ||
      IAI(mv) ||
      wxMoveTy(b, mv, atk) ||
      (RM('블랙룸') && mv.cat !== '변화' ? 'Ghost' : (skinOf(atk, mv) || {}).ty || ngT(mv) || rndOf(mv) || mv.typeEn);
    /* 10-24 제안: 공격 창에서 기술 타입을 바꾼다 (타입을 바꾸는 특성 · 포텐셜 · 웨더볼 등) — 고르면 그 한 타입으로 상성 · 자속 · 날씨 · 소지품을 다시 본다 */
    const mtys0 = mv =>
      ATY
        ? [ATY]
        : MVT(mv)
          ? [MVT(mv)]
          : IAI(mv)
            ? [IAI(mv)]
            : wxMoveTy(b, mv, atk)
              ? [wxMoveTy(b, mv, atk)]
              : RM('블랙룸') && mv.cat !== '변화'
                ? ['Ghost']
                : skinOf(atk, mv)
                  ? [skinOf(atk, mv).ty]
                  : ngT(mv)
                    ? [ngT(mv)]
                    : rndOf(mv)
                      ? [rndOf(mv)]
                      : String(mv.type || '')
                          .split(/[()/,]/)
                          .map(t => t.trim())
                          .filter(Boolean)
                          .map(S().typeEn);
    /* 11-07 망령 「복합기는 타입 고르는 창에서도 여러 개」: 「복합기 +」로 더한 타입(ATX)을 기술 타입 뒤에 붙인다 — 상성은 engine effectiveness 가 「복합 상성」(#amulti)대로 하나를 고른다 */
    const mtys = mv => {
      const a = mtys0(mv).slice();
      if (mv && mv.cat !== '변화') for (const x of ATX) if (x && x.t && !a.includes(x.t)) a.push(x.t);
      return a;
    };
    const TYS = [
      'Normal',
      'Fire',
      'Water',
      'Grass',
      'Electric',
      'Ice',
      'Fighting',
      'Poison',
      'Ground',
      'Flying',
      'Psychic',
      'Bug',
      'Rock',
      'Ghost',
      'Dragon',
      'Dark',
      'Steel',
      'Fairy'
    ]; /* 블랙룸: 모든 공격 기술이 고스트 */
    const x0 = (((b.cmds || {})[atk.tid] || {}).mons || {})[mid] || {};
    const x = x0.tm ? Object.assign({}, x0, { targets: tgNow(b, x0, atk) }) : x0;
    const slots = allEntered(b);
    /* 10-26 망령: 따라가때리기(교대 전 선제)처럼 지시가 아직 공개되지 않은 채 창을 열면 순서 칸에 적힌 기술 · 대상으로 */
    const OE = (b.order || []).find(o => o.mid === mid && o.move);
    const oeIdx = OE ? MVS(atk).findIndex(q => String(q.name) === String(OE.move)) : -1;
    const defMoveIdx =
      OPI >= 0
        ? OPI
        : opt.mvIdx != null
          ? +opt.mvIdx
          : x.move !== '' && x.move !== 'switch' && x.move != null
            ? +x.move
            : oeIdx >= 0
              ? oeIdx
              : (atk.states || {}).Oblivion
                ? MVS(atk).findIndex(q => q.name === '발버둥')
                : 0;
    let T0 = (x.targets && x.targets.length ? x.targets : (OE && OE.targets) || []).filter(s => slots.some(z => z.slot === s));
    let lostNote = '';
    {
      const lost = (x.targets || []).filter(s => !slots.some(z => z.slot === s));
      const mv0 = MVS(atk)[defMoveIdx];
      if (lost.length && !T0.length) {
        const foes = slots.filter(z => !sameT(z.mon, atk, b));
        const nm = lost
          .map(s => {
            const [sd, ar] = s.split('_');
            const q = Object.values(b.mons || {}).find(o => o.side === sd && o.entry === ar);
            return q ? q.name : s.replace('_', ' ').toUpperCase();
          })
          .join(', ');
        if (mv0 && (mv0.cat !== '변화' || String(mv0.range || '') === '1체') && foes.length === 1) {
          T0 = [foes[0].slot];
          lostNote = `<div class="small" style="color:var(--yel2);margin:2px 0 4px">지시한 대상(${esc(nm)})이 쓰러져 있어 남은 상대 ${esc(foes[0].mon.name)}(으)로 바꿨다</div>`;
        } else
          lostNote = `<div class="small" style="color:var(--yel2);margin:2px 0 4px">지시한 대상(${esc(nm)})이 쓰러져 있다 — 다른 대상을 골라 줘</div>`;
      }
    }
    /* 10-23 망령: 「난동부리기」 — 대상은 적진에서 랜덤 (지시에서 손으로 고른 대상이 있으면 그대로). 같은 턴에 창을 다시 열어도 같은 대상 · 12-01 「착란」은 자신을 뺀 전체에서(randTgtState) */
    let thrNote = '';
    const rts = randTgtState(atk, x);
    if (rts) {
      const mv0 = MVS(atk)[defMoveIdx];
      const foes = slots.filter(z => (rts.all ? z.mon.id !== atk.id : !sameT(z.mon, atk, b)));
      const multi = /전체|적진|자진|자신/.test(String((mv0 || {}).range || ''));
      if (mv0 && mv0.cat !== '변화' && !multi && foes.length) {
        const tk = mid + ':' + (+b.turn || 0);
        let pick = foes.find(z => z.slot === THR_PICK[tk]);
        if (!pick) {
          pick = foes[Math.floor(Math.random() * foes.length)];
          THR_PICK[tk] = pick.slot;
        }
        T0 = [pick.slot];
        lostNote = '';
        thrNote = `<div class="small" style="color:var(--yel2);margin:2px 0 4px">「${rts.ko}」 — ${rts.all ? '자신을 뺀 필드 위 전체' : '적진'}에서 랜덤으로 ${esc(pick.mon.name)}(을)를 골랐다 · 눌러서 바꿀 수 있다</div>`;
      }
    }
    if (opt.targets && opt.targets.length) T0 = opt.targets.filter(sl => slots.some(z => z.slot === sl));
    {
      const rd = redirectOf(b, atk, MVS(atk)[defMoveIdx]);
      if (rd && (!opt.targets || opt.preT) && !(T0.length === 1 && T0[0] === rd.slot)) {
        T0 = [rd.slot];
        lostNote += `<div class="small" data-lure style="color:var(--yel2);margin:2px 0 4px">${lureTxt(rd)}</div>`;
      } else lostNote += '<div class="small" data-lure hidden style="color:var(--yel2);margin:2px 0 4px"></div>';
    }
    /* 11-22 망령 「특성 엔진 처리」 — 동생뻘: 공격을 받을 때 3할로 기술의 대상을 「특성 : 여장부기질」(같은 편 필드 위)로 바꾼다. 굴림은 이 턴 · 이 공격자 · 이 기술마다 한 번 (창을 다시 열어도 같다) */
    {
      const mv0 = MVS(atk)[defMoveIdx];
      if (mv0 && mv0.cat !== '변화' && !moldOn(atk, mv0, mtys(mv0))) {
        const nT = T0.slice();
        for (let i = 0; i < nT.length; i++) {
          const z = slots.find(q => q.slot === nT[i]);
          const d = z && z.mon;
          if (!d || d.id === atk.id || abNm(d) !== '동생뻘') continue;
          const sis = slots.find(
            q =>
              q.mon &&
              q.mon.id !== d.id &&
              q.mon.id !== atk.id &&
              sameT(q.mon, d, b) &&
              q.mon.hp &&
              q.mon.hp.cur > 0 &&
              abNm(q.mon) === '여장부기질' &&
              !nT.includes(q.slot)
          );
          if (!sis) continue;
          const tk = mid + ':' + (+b.turn || 0) + ':' + d.id + ':' + (mv0.name || '');
          let rl = SIS_ROLL[tk];
          if (rl == null) rl = SIS_ROLL[tk] = 1 + Math.floor(Math.random() * 100);
          /* 11-23 확률을 바꾸는 포텐셜 (엘리자 『쌍동생의 응석』 「상성 : 2~8배」인 기술에 3할→5할) */ let SP = 30;
          try {
            for (const x of abTune(d)) {
              if (x.n !== '동생뻘' || x.k !== 'p') continue;
              if (x.se) {
                const ev = B().effectiveness(mvTysRaw(mv0), d, {});
                if (!(ev && +ev.value >= 2)) continue;
              }
              SP = x.u === '%' ? +x.to : +x.to * 10;
            }
          } catch (e) {}
          if (rl <= SP) {
            nT[i] = sis.slot;
            lostNote += `<div class="small" style="color:var(--yel2);margin:2px 0 4px">${esc(d.name)} 「동생뻘」 (${rl}/${SP}) — 대상이 ${esc(sis.mon.name)}(「여장부기질」)로 바뀌었다</div>`;
          } else lostNote += `<div class="small dim" style="margin:2px 0 4px">${esc(d.name)} 「동생뻘」 실패 (${rl}/${SP})</div>`;
        }
        /* 동생뻘이 이미 대상을 옮겼으면 거기서 끝 — 미사카 네트워크가 도로 가져오지 않는다 */
        T0 = nT.some((s, i) => s !== T0[i]) ? nT : netCover(nT, slots, atk, mv0, mid, b, s => (lostNote += s));
      }
    }
    if (RF)
      lostNote += `<div class="small" style="color:var(--yel2);margin:2px 0 4px">반사 공격 — 대미지는 ${esc(atk.name)}의 능력치로 · 반동 · 추가 효과는 ${esc(((b.mons || {})[RF.from] || {}).name || '')}에게 · 드레인은 ${esc(atk.name)}</div>`; /* 11-23 모바일: 제목이 길어 잘려서 안내는 대상 칸 위로 */
    const md = A()
      .openModal(`<div class="mhead"><h2>${opt.extra ? '추가 공격' : RF ? '반사 공격' : opt.mvName ? '기술 사용' : '공격'} — ${esc(atk.name)}${RF ? ` <small style="color:var(--yel2)">→ ${esc(((b.mons || {})[RF.from] || {}).name || '')}</small>` : ''}${opt.extra ? ` <small class="dim">「${esc(opt.extra.name || '')}」 위력 ×${esc(String(opt.extra.pw))}${opt.extra.sure ? ' · 필중' : ''}</small>` : opt.by ? ` <small class="dim">「${esc(opt.by)}」${atkD.topNote ? ' · 이 기술만 ' + esc(atkD.topNote) : ''}</small>` : ''}</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
   <select id="amove" hidden>${MVS(atk)
     .map((mv, i) => `<option value="${i}" ${i === defMoveIdx ? 'selected' : ''}>${esc(mv.name)}</option>`)
     .join('')}</select>
   <div class="sec">기술</div><div class="mvg" id="amvg">${sealMark(atk, MVS(atk))
     .map((mv, i) => moveCard(mv, i, i === defMoveIdx, `data-amv="${i}"`))
     .join('')}</div>
   <div class="amefw"><div class="amhd" id="amhd"></div><div class="mef amef" id="amef"></div></div><div class="row small" style="margin-top:6px"><label>위력 <input type="number" class="n" id="apow"></label><label title="이번 공격만 기술 타입을 바꾼다 (타입을 바꾸는 특성 · 포텐셜 등)">타입 <select id="atype"><option value="">기술 그대로</option>${TYS.map(t => `<option value="${t}">${esc(S().typeKo(t))}</option>`).join('')}</select></label><label title="이번 공격에 타입을 더한다 (복합기 — 여러 개 가능). 상성은 「상성」의 「복합 상성」대로 하나를 고른다">복합기 + <select id="atxadd"><option value="">타입 더하기</option>${TYS.map(t => `<option value="${t}">${esc(S().typeKo(t))}</option>`).join('')}</select></label><span class="atxl" id="atxl"></span><label title="트레이너 「통솔」 A 이상이면 기본값에 명중 보정이 들어 있다">명중 배율 <input type="number" step="0.01" class="n" id="aacc" value="${leadAcc(atk)}">${leadAcc(atk) !== 1 ? ` <span class="small dim">통솔 ×${leadAcc(atk)}</span>` : ''}</label><label class="tgc asurel" title="이 공격은 명중 판정 없이 맞는다 (필중화 · 록온 · 마음의눈 등)"><input type="checkbox" id="asure"> 필중화</label></div>
   ${masterHint(b, atk)}<div class="sec">대상 <span class="note">누르면 고르고 푼다</span></div>${lostNote}${thrNote}<div id="aboard">${board(
     b,
     atk.side,
     slot => T0.includes(slot),
     slot => `data-at="${slot}"`,
     false,
     atk
   )}</div>
   <div id="aprev" class="aprev"></div>
   <div hidden>${slots.map(s => `<input type="checkbox" data-t="${s.slot}" ${T0.includes(s.slot) ? 'checked' : ''}>`).join('')}</div>
   <div class="sec">보정 <span class="note">바꾼 것만 위에 모인다 · ✕ 로 되돌림</span></div><div class="achg" id="achg"></div>
   <details class="agrp" data-ag0="crit"><summary>급소<span class="asum" data-asum="crit"></span></summary><div class="agrid"><label>급소 +<input type="number" class="n" id="acrit" value="0" title="입력 보정"></label><label title="「지시」 랭크 보정은 대상마다 자동으로 들어간다. 이 칸은 그 위에 더한다">급소 지시 추가 <input type="number" class="n" id="acritord" value="0"> <span class="small dim aordh" id="aordh"></span></label><label>급소 표 <select id="acrittype"><option value="">포켓몬 설정대로</option><option value="0">기본 (6.25 → 12.5 → 25 → 50 → 100%)</option><option value="2">5세대 (6.25 → 12.5 → 25 → 33.3 → 50%)</option><option value="1">6세대 (6.25 → 12.5 → 50 → 100%)</option><option value="3">7세대 이후 (4.17 → 12.5 → 50 → 100%)</option></select></label><label>급소 대미지 <select id="acritmul"><option value="">포켓몬 설정대로</option><option value="1.5">×1.5 (6세대 이후)</option><option value="2">×2 (5세대까지)</option><option value="2.25">×2.25</option><option value="2.5">×2.5</option><option value="3">×3</option></select></label><label class="tgc"><input type="checkbox" id="acritforce"> 급소 확정</label></div></details><details class="agrp" data-ag0="mul"><summary>배율<span class="asum" data-asum="mul"></span></summary><div class="agrid"><label>자유 1 <input type="number" step="0.01" class="n" id="afree1" value="1"></label><label>자유 2 <input type="number" step="0.01" class="n" id="afree2" value="1"></label><label>아이템 1 <input type="number" step="0.01" class="n" id="aitem1" value="1"></label><label>아이템 2 <input type="number" step="0.01" class="n" id="aitem2" value="1"></label><label>특성 <input type="number" step="0.01" class="n" id="atrait" value="1"></label><label>날씨 <input type="number" step="0.01" class="n" id="aweather" value="1"></label><label>필드 <input type="number" step="0.01" class="n" id="afield" value="1"></label></div></details><details class="agrp" data-ag0="stat"><summary>능력 · 무시<span class="asum" data-asum="stat"></span></summary><div class="agrid"><label>분류 <select id="acat" title="물리기 · 특수기 판정 — 리플렉터 · 빛의장막, 「물리기」/「특수기」 조건이 이걸 따른다"><option value="">기술대로</option><option value="물리">물리기</option><option value="특수">특수기</option></select></label><label>공격 능력 <select id="aatk"><option value="">기본</option>${['attack', 'specialattack', 'defense', 'specialdefense', 'speed'].map(k => `<option value="${k}">${STAT_KO[k]}</option>`).join('')}</select></label><label>방어 능력 <select id="adef"><option value="">기본</option>${['defense', 'specialdefense', 'attack', 'specialattack', 'speed'].map(k => `<option value="${k}">${STAT_KO[k]}</option>`).join('')}</select></label><label>공격 측 무시 <select id="aigatk"><option value="-1">없음</option><option value="0">상승·강화 (랭크+ · 배율×)</option><option value="2">상승만 (랭크+)</option><option value="3">강화만 (배율×)</option><option value="1">감소·저하</option><option value="4">감소만 (랭크−)</option><option value="5">저하만 (배율)</option><option value="6">랭크 변화 모두</option><option value="7">변화 모두</option></select></label><label>방어 측 무시 <select id="aigdef"><option value="-1">없음</option><option value="0">상승·강화 (랭크+ · 배율×)</option><option value="2">상승만 (랭크+)</option><option value="3">강화만 (배율×)</option><option value="1">감소·저하</option><option value="4">감소만 (랭크−)</option><option value="5">저하만 (배율)</option><option value="6">랭크 변화 모두</option><option value="7">변화 모두</option></select></label></div></details><details class="agrp" data-ag0="eff"><summary>상성<span class="asum" data-asum="eff"></span></summary><div class="agrid"><label>복합 상성 <select id="amulti"><option value="0">첫 타입</option><option value="1">공격자에게 유리 (최고 배율)</option><option value="2">공격자에게 불리 (최저 배율)</option></select></label><label>상성 강제 <select id="aforce"><option value="">없음</option><option value="4">4</option><option value="2">2</option><option value="1">1</option><option value="0.5">½</option><option value="0.25">¼</option><option value="0">무효</option></select></label></div></details><details class="agrp" data-ag0="etc"><summary>기타<span class="asum" data-asum="etc"></span></summary><div class="agrid"><label>연속 <input type="number" class="n" id="ahits" placeholder="자동"></label><span class="small dim amhint" id="amhint"></span><label class="tgc"><input type="checkbox" id="ahelp" ${(atk.states || {}).HelpingHand ? 'checked' : ''}> 도우미 ${helpMul(atk)}${(+atk.helpN || 1) > 1 && (atk.states || {}).HelpingHand ? ` (${+atk.helpN}번)` : ''}</label><label class="tgc"><input type="checkbox" id="acharge"> 충전계 ×2</label><label class="tgc"><input type="checkbox" id="alife" ${HAS(atk, '생명의구슬') ? 'checked' : ''}> 생명의구슬 1.3</label><label class="tgc"><input type="checkbox" id="aadapt"> 적응력 (자속 2배)</label><label class="tgc"><input type="checkbox" id="abelt" ${HAS(atk, '달인의띠') ? 'checked' : ''}> 달인의띠 1.2</label><label class="tgc"><input type="checkbox" id="askill" ${atk.ability === '스킬링크' ? 'checked' : ''}> 스킬링크</label></div></details>
   <details class="agrp" data-ag0="sec"><summary>부가효과<span class="asum" data-asum="sec"></span></summary><div class="agrid"><label title="기술의 부가효과(N할) 발동 확률에 더한다. 1할 = 10%p">확률 +<input type="number" class="n" id="asecadd" value="${secAdd0(atk)}" step="10">%p</label><label class="tgc"><input type="checkbox" id="asecsure" ${secSure0(atk) ? 'checked' : ''}> 반드시 발동</label><span class="small dim">${secNote(atk)}</span></div></details>
   <div id="ares"></div>
   <div class="row afoot"><label class="small tgc" title="풀죽음 → 잠듦 → 마비 → 얼음 → 헤롱헤롱 → 혼란 순서로 판정 (맵툴 check_attack)"><input type="checkbox" id="achk" checked> 행동 판정 먼저</label><span class="sp"></span><button class="btn" id="aroll">굴리기</button><button class="btn pri" id="aapply" disabled>적용</button></div>`);
    md.querySelectorAll('[data-amfire]').forEach(
      bt =>
        (bt.onclick = () => {
          A().closeModal();
          openFire(bt.dataset.amfire);
        })
    );
    const mvSel = $('#amove', md);
    let T0KEEP = !!(opt.targets && opt.targets.length && T0.length);
    const syncBoard = () => {
      md.querySelectorAll('[data-at]').forEach(t => {
        const cb = md.querySelector(`[data-t="${t.dataset.at}"]`);
        t.classList.toggle('on', !!(cb && cb.checked));
        const tk = t.querySelector('.tk');
        if (tk) tk.textContent = cb && cb.checked ? '✓' : '';
      });
    };
    md.querySelectorAll('[data-at]').forEach(
      t =>
        (t.onclick = () => {
          const cb = md.querySelector(`[data-t="${t.dataset.at}"]`);
          if (cb) {
            cb.checked = !cb.checked;
            syncBoard();
          }
        })
    );
    md.querySelectorAll('[data-amv]').forEach(
      cd =>
        (cd.onclick = () => {
          if (extGone(MVS(atk)[+cd.dataset.amv])) A().toast('이 기능 확장은 이번 시합에서 다 썼다 — 판정을 바로잡을 때만 쓴다');
          mvSel.value = cd.dataset.amv;
          md.querySelectorAll('[data-amv]').forEach(q => q.classList.toggle('on', q === cd));
          syncMove();
        })
    );
    /* 11-07 망령 「복합기」 자동 채움: 공격자 특성 · 포텐셜 글 — 「자신의 공격에 「복합기 : X, Y」를 부여」 · 「자신의 공격에 「X」 타입을 부여」 · 「자신의 「A」 기술에 「X」 타입을 추가」(기술이 A 타입일 때만). 같은 글에 「유리한 상성」이 있으면 「복합 상성」을 「상대에게 유리」로. 칩 ✕ 로 끈다 */
    const atxSrcs = () => {
      const out = [];
      const add = (n, e) => {
        if (n && e)
          out.push([
            String(n)
              .replace(/[『』]/g, '')
              .trim(),
            String(e).replace(/<br\s*\/?>/g, '\n')
          ]);
      };
      add(atk.ability, atk.abilityEff);
      for (const p of potSrc(atk)) if (p && p.name && !p.ph) add(p.name, p.eff);
      return out;
    };
    const drawATX = () => {
      const el = $('#atxl', md);
      if (!el) return;
      el.innerHTML = ATX.map(
        (x, i) =>
          `<button type="button" class="btn xs${x.src ? ' ghost' : ''}" data-atxi="${i}" title="눌러서 뺀다">+${esc(S().typeKo(x.t))}${x.src ? ' · 자동: ' + esc(x.src) : ''} ✕</button>`
      ).join('');
    };
    const atxAuto = mv => {
      const keep = ATX.filter(x => !x.src);
      const au = [];
      let fav = '';
      if (mv && mv.cat && mv.cat !== '변화') {
        const own = String(mv.type || '')
          .split(/[()/,]/)
          .map(t => t.trim())
          .filter(Boolean)
          .map(S().typeEn);
        for (const [n, e] of atxSrcs()) {
          let got = [],
            r;
          if ((r = e.match(/자신의\s*공격에\s*「복합기\s*[:：]\s*([^」]+)」/))) got = r[1].split(/[,，·\/]\s*/);
          else if ((r = e.match(/자신의\s*공격에\s*「([^」:：]+)」\s*타입을\s*(?:부여|추가)/))) got = [r[1]];
          else if (
            (r = e.match(/자신의\s*「([^」:：]+)」\s*기술에\s*「([^」:：]+)」\s*타입을\s*(?:부여|추가)/)) &&
            own.includes(S().typeEn(r[1].trim()))
          )
            got = [r[2]];
          got = got.map(x => S().typeEn(String(x).trim())).filter(t => t && TYS.includes(t));
          for (const t of got) {
            if (ATXOFF.has(n + '|' + t) || keep.some(x => x.t === t) || au.some(x => x.t === t)) continue;
            au.push({ t, src: n });
            if (/유리한\s*상성/.test(e)) fav = fav || n;
          }
        }
      }
      ATX = keep.concat(au);
      /* 11-09 망령 「복합기는 유리한 상성 — 자동이든 손이든 기본값 유리」: 더한 타입이 하나라도 있으면 「복합 상성」 = 공격자에게 유리. 손으로 고르거나 ✕ 로 되돌리면(dataset.man) 그대로 둔다 */ /* 11-10 망령 「복합기는 상성이 양쪽 같으면 자속 보정을 받는 쪽?」: DB 기술 자체가 복합기(타입 칸 「격투(비행)」 · 플라잉프레스 · 하드론포 …)인데 더한 타입이 없으면 「첫 타입」으로 남던 것 → 이것도 유리한 상성(같으면 자속 쪽) */ const nat =
        !!(mv && mv.cat && mv.cat !== '변화' && mtys0(mv).length > 1);
      if (!fav && (ATX.length || nat)) fav = (au.find(x => x.src) || {}).src || (ATX.length ? '복합기 +' : '기술 「복합기」');
      const am = $('#amulti', md);
      if (am && !am.dataset.man) {
        if (fav && (am.value === '0' || am.dataset.auto)) {
          am.value = '1';
          am.dataset.auto = fav;
          am.title = '자동: ' + fav + ' (복합기 — 유리한 상성으로 판정)';
        } else if (am.dataset.auto && !fav) {
          if (am.value === '1') am.value = '0';
          delete am.dataset.auto;
          am.title = '';
        }
      }
      drawATX();
    };
    let PLG = null,
      PLGTY = false;
    let APOWM = false;
    const SPRND = ['mag', 'present', 'psywave'];
    const syncMove = () => {
      const mv = MVS(atk)[+mvSel.value] || {};
      atxAuto(mv);
      {
        const k = SPMAP[String(mv.name || '').trim()];
        const pe = $('#apow', md);
        if (pe) pe.title = k && k !== 'psywave' ? '변칙 위력 — 그대로 두면 대상마다 자동. 숫자를 고치면 그 위력으로 친다' : '';
        if (k && k !== 'psywave')
          setTimeout(() => {
            const e2 = $('#amef', md);
            if (e2 && !/^【변칙 위력/.test(e2.textContent))
              e2.textContent =
                (SPRND.includes(k)
                  ? '【변칙 위력 — 굴릴 때 무작위 · 위력 칸을 고치면 그 값으로】 '
                  : '【변칙 위력 — 대상마다 자동 · 위력 칸을 고치면 그 값으로】 ') + e2.textContent;
          }, 0);
      }
      {
        PLG = plSecond(b, atk, mv);
        if (PLG) {
          ATY = PLG.ty;
          PLGTY = true;
          const ts = $('#atype', md);
          if (ts) {
            ts.value = PLG.ty;
            ts.closest('label') && ts.closest('label').classList.add('chgd');
          }
          setTimeout(() => {
            const pw = $('#apow', md);
            if (pw && PLG) pw.value = 150;
            const e2 = $('#amef', md);
            if (e2 && PLG)
              e2.textContent =
                `【합체 — 「${PLG.mv}」+「${plNm(mv)}」: 위력 150 · ${S().typeKo(PLG.ty)} 타입 · ${PLG.who === 'self' ? '자진' : '적진'} 「${PLG.o}」 4턴】 ` +
                e2.textContent;
          }, 0);
        } else if (PLGTY) {
          ATY = '';
          PLGTY = false;
          const ts = $('#atype', md);
          if (ts) {
            ts.value = '';
            ts.closest('label') && ts.closest('label').classList.remove('chgd');
          }
        }
      }
      /* 11-07 맹세 합체: 두 번째 */ {
        const el = $('#aadapt', md);
        if (el) {
          const on = teraSame(atk) && mtys(mv).includes(atk.teraEn);
          if (on || el.dataset.tera === '1') {
            el.checked = on;
            el.dataset.tera = on ? '1' : '';
          }
          el.parentNode.title = on ? '테라스탈 — 원래 타입과 같은 테라 타입 기술이라 자동으로 켬' : '';
        }
      }
      /* 11-02 망령: 같은 타입 테라스탈 = 적응력 자동 */ const pst = powStepOf(mv);
      $('#apow', md).value = mv.pow || pst || 0;
      if (isNG(mv)) {
        $('#apow', md).value = NG ? NG.pow : 0;
        setTimeout(() => {
          const e2 = $('#amef', md);
          if (e2)
            e2.textContent =
              (NG
                ? `【${mv.name} — 「${NG.name}」 → ${NG.ko} 타입 · 위력 ${NG.pow} · 적용하면 열매를 쓴다】 `
                : `【${mv.name} — 지닌 나무열매가 없거나 표에 없는 열매라 실패한다】 `) + e2.textContent;
        }, 0);
      }
      noteItemMove(mv, atk, md);
      {
        const OVK = {
          type: '타입',
          cat: '분류',
          pow: '위력',
          acc: '명중',
          prio: '우선도',
          range: '범위',
          contact: '접촉',
          eff: '효과 글',
          auto: '구문'
        };
        if (mv.ov && mv.ov.length)
          setTimeout(() => {
            const e2 = $('#amef', md);
            if (e2) e2.textContent = '【이 포켓몬만 — ' + mv.ov.map(k => OVK[k] || k).join(' · ') + ' 덮어씀】 ' + e2.textContent;
          }, 0);
      }
      /* 11-08 포켓몬별 기술 덮어쓰기 */ {
        const h = $('#amhint', md),
          mn = +mv.min || 1,
          mx = +mv.max || 1;
        const MH = mx > mn ? minHitOf(atk) : null;
        if (h)
          h.textContent =
            (mx <= 1
              ? ''
              : mn === mx
                ? `${mx}회 연속기 — 매 회 명중 판정`
                : `${MH && MH.n > mn ? `${Math.min(MH.n, mx)}~${mx}회 (「${MH.name}」 · 원래 ${mn}~)` : `${mn}~${mx}회`} 연속기 — 첫 명중 뒤 확정`) +
            (pst ? ` · 맞을 때마다 위력 +${pst} (위력 칸 = 1타)` : '');
      }
      {
        const oe = (b.order || []).find(o => o.mid === mid && o.pursuitHit);
        const pv = oe && b.mons[oe.pursuitHit];
        if (oe && pv && pv.entry && String(mv.name) === String(oe.move)) {
          const x2 = pursuitX2(mv);
          if (x2) $('#apow', md).value = (+mv.pow || 0) * 2;
          setTimeout(() => {
            const e2 = $('#amef', md);
            if (e2) e2.textContent = '【따라가때리기 — 교대하려는 ' + pv.name + '에게 먼저' + (x2 ? ' · 위력 2배' : '') + '】 ' + e2.textContent;
          }, 0);
        }
      }
      {
        const a = moveAuto(mv);
        $('#acritforce', md).checked = !!(a && a.critSure);
      }
      syncWeatherCharge(mv, UMA, f, md, b, atk);
      if (FOUL_RE.test(String(mv.eff || '')))
        setTimeout(() => {
          const e2 = $('#amef', md);
          if (e2) e2.textContent = '【대상의 「공격」으로 계산 — 자동】 ' + e2.textContent;
        }, 0);
      {
        const st = atk.states || {};
        $('#acharge', md).checked = mv.cat !== '변화' && Object.keys(CHARGE_ST).some(k => st[k] && mtys(mv).includes(CHARGE_ST[k]));
      }
      $('#amef', md).textContent =
        (SPMAP[String(mv.name || '').trim()] ? '【변칙 위력 — 대상마다 자동 계산】 ' : '') + String(mv.eff || '').replace(/<br\s*\/?>/gi, '\n');
      {
        const col = S().typeColor(tyOf(mv));
        $('#amhd', md).innerHTML =
          `<span class="amty" style="background:${col.bg};color:${col.fg}">${esc(S().typeKo(tyOf(mv)) || mv.type || '')}</span><b>${esc(mv.name || '')}</b><span class="dim">${esc(mv.cat || '')} · 위력 ${mv.pow || '-'} · 명중 ${mv.acc || '필중'}${mv.prio ? ' · 우선 ' + mv.prio : ''} · ${esc(mv.range || '')}${mv.tag && mv.tag !== '-' ? ' · ' + esc(mv.tag) : ''}</span>`;
      }
      const wm = WEATHER_MUL[UMA ? '' : wxNow(b)] || {};
      /* 11-07 망령 「복합기 날씨는 둘 다 곱하기」: 기술의 모든 타입(같은 타입은 한 번)마다 날씨 배율을 곱한다 — 쾌청 불꽃(물) ×1.5 × ×0.5 = ×0.75 */ {
        const TW = [...new Set(mtys(mv))];
        let wv = TW.reduce((a, t) => a * (wm[t] == null ? 1 : +wm[t]), 1);
        if (wv < 1 && wv > 0 && spL(atk, 'wxdemerit').length) wv = 1;
        /* 11-25 날씨디메리트무시 (익스펜션 : 비행 ②): 자기 기술이 날씨로 약해지지 않는다 (×0 실패는 그대로) */ /* 11-07 망령 「첫째 · 둘째 타입 관계 없다, 복합기라고」: ×0(폭우 불꽃 · 큰가뭄 물 = 실패)도 어느 타입이든 그대로 곱한다 */ $(
          '#aweather',
          md
        ).value = Math.round(wv * 10000) / 10000;
      }
      /* 11-04 19:44 망령 「밤바람 스피드스타 같은 것도」: 「날씨 : X」에 의한 대미지 강화율이 강화(1.33배→1.5배) · 「날씨 : X」의 위력 보정을 받는다(빛의칼 — 그 날씨의 강화 배율) */
      syncWeatherBoost(mv, UMA, b, md, wm);
      {
        const rt = rndOf(mv);
        if (rt && tyOf(mv) === rt)
          setTimeout(() => {
            const e2 = $('#amef', md);
            if (e2 && !/^【무작위/.test(e2.textContent)) e2.textContent = '【무작위 타입 → ' + S().typeKo(rt) + '】 ' + e2.textContent;
          }, 0);
      }
      {
        const sk = !ATY && skinOf(atk, mv);
        $('#atrait', md).value = sk ? sk.mul : 1;
        if (sk)
          setTimeout(() => {
            const e2 = $('#amef', md);
            if (e2) e2.textContent = '【특성 「' + sk.name + '」 ' + S().typeKo(sk.ty) + ' 기술 · 위력 ×' + sk.mul + '】 ' + e2.textContent;
          }, 0);
      }
      /* 필드 강화는 땅 위의 공격자만 (미스트필드의 드래곤 반감은 대상마다 따로) */
      let fm = 1;
      const ft = f.terrain.type;
      if (grd(atk)) {
        const TA = mtys(mv);
        /* 11-07 망령: 복합기는 어느 한 타입이라도 맞으면 필드 강화 */ if (ft === '그래스필드' && TA.includes('Grass')) fm = 1.3;
        if (ft === '일렉트릭필드' && TA.includes('Electric')) fm = 1.3;
        if (ft === '사이코필드' && TA.includes('Psychic')) fm = 1.3;
      }
      $('#afield', md).value = fm;
      /* 소지품 위력 (검은띠 · 쥬얼 · 구애머리띠 …): 기술을 고를 때 「아이템 1」 칸에 넣는다 */
      {
        const tys = mtys(mv);
        const im = OI() ? OI().atkMul(atk, { types: tys, cat: mv.cat, single: String(mv.range || '') === '1체' }) : null;
        $('#aitem1', md).value = im ? im.v : 1;
        md.dataset.it1 = im && im.txt ? String(im.txt) : '';
        md.dataset.jewel = im && im.jewel ? String(im.name || '1') : '';
        if (im)
          setTimeout(() => {
            const e2 = $('#amef', md);
            if (e2) e2.textContent = '【소지품 ' + im.txt + '】 ' + e2.textContent;
          }, 0);
      }
      {
        const rn = [
          ...(RM('블랙룸') && mv.cat !== '변화' ? ['블랙룸: 고스트 기술로'] : []),
          ...(RM('원더룸') ? ['원더룸: 방어↔특방'] : []),
          ...(RM('매직룸') ? ['매직룸: 소지품 무효'] : []),
          ...(ft && ['그래스필드', '일렉트릭필드', '사이코필드'].includes(ft) && !grd(atk) ? ['떠 있어 ' + ft + ' 강화 없음'] : [])
        ];
        if (rn.length)
          setTimeout(() => {
            const e2 = $('#amef', md);
            if (e2) e2.textContent = '【' + rn.join(' · ') + '】 ' + e2.textContent;
          }, 0);
      }
      /* 12-25 행동 순서의 대상(OE)만 남아 있을 때 동생뻘 · 미사카 네트워크가 옮긴 대상(T0)이 지시 대상으로 도로 덮이던 것 — 처음 고른 기술이면 옮긴 대상을 쓴다 */
      const dflt =
        OE && +mvSel.value === oeIdx && (OE.targets || []).length
          ? +mvSel.value === defMoveIdx && T0.length
            ? T0
            : OE.targets
          : defaultTargets(b, mid, String(mvSel.value));
      /* 11-23 방 시험: 추가 공격 · 기술사용 · 반사 공격처럼 대상을 정해서 연 창(opt.targets)은 처음 한 번은 그 대상 그대로 — 예전엔 지시가 없으면 기본 대상으로 덮여, 둘이함께 「헤드샷」의 반대 에리어 대상이 원래 대상으로 돌아갔다. 기술을 손으로 바꾸면 그때부터는 기본 대상 */ if (
        T0KEEP
      ) {
        T0KEEP = false;
      } else if (x.move == null || x.move === '' || +x.move !== +mvSel.value) {
        md.querySelectorAll('[data-t]').forEach(cb => (cb.checked = dflt.includes(cb.dataset.t)));
      }
      syncBoard();
    };
    mvSel.onchange = () => {
      APOWM = false;
      lureSync(md, redirectOf(b, atk, MVS(atk)[+mvSel.value]));
      syncMove();
    };
    {
      const pe = $('#apow', md);
      if (pe)
        pe.addEventListener('input', () => {
          APOWM = true;
        });
    } /* 11-07 망령 「변칙기가 현재 위력을 임의로 조절하는 게 안 된다」: 위력 칸을 손으로 고치면(APOWM) 변칙 위력 자동 대신 그 값 */
    {
      const ts = $('#atype', md);
      if (ts)
        ts.addEventListener('change', () => {
          const pw = $('#apow', md).value;
          ATY = ts.value;
          syncMove();
          $('#apow', md).value = pw;
          ts.closest('label').classList.toggle('chgd', !!ATY);
        });
    }
    /* 11-07 복합기 +: 더하기 · 칩 ✕ 로 빼기 (자동은 이 창에서 다시 안 채운다) · 「복합 상성」을 손으로 바꾸면 자동 표시를 뗀다 */
    {
      const xa = $('#atxadd', md);
      if (xa)
        xa.addEventListener('change', () => {
          const t = xa.value;
          xa.value = '';
          if (!t || ATX.some(x => x.t === t)) return;
          const pw = $('#apow', md).value;
          ATX.push({ t, src: '' });
          syncMove();
          $('#apow', md).value = pw;
        });
      const xl = $('#atxl', md);
      if (xl)
        xl.addEventListener('click', e => {
          const bt = e.target.closest('[data-atxi]');
          if (!bt) return;
          const x = ATX[+bt.dataset.atxi];
          if (!x) return;
          if (x.src) ATXOFF.add(x.src + '|' + x.t);
          ATX.splice(+bt.dataset.atxi, 1);
          const pw = $('#apow', md).value;
          syncMove();
          $('#apow', md).value = pw;
        });
      const am = $('#amulti', md);
      if (am)
        am.addEventListener('change', () => {
          am.dataset.man = '1';
          delete am.dataset.auto;
          am.title = '';
        });
    }
    {
      const ts = $('#atype', md);
      if (ts && ATY) {
        ts.value = ATY;
        ts.closest('label').classList.add('chgd');
        ts.closest('label').title =
          `「${TYS0.map(([k]) => ({ Electrify: '송전', Flooding: '침수', Knave: '악인' })[k]).join(' · ')}」 상태 — 이 기술은 ${S().typeKo(ATY)} 타입`;
      }
    }
    /* 보정: 바꾼 것만 위로 모아 보여 주고 ✕ 로 기본값 */
    const AF = [
      ['acrit', '급소 +', 0, 'crit'],
      ['acritord', '급소 지시 추가 ', 0, 'crit'],
      ['acrittype', '급소 표 ', '', 'crit'],
      ['acritmul', '급소 대미지 ', '', 'crit'],
      ['acritforce', '급소 확정', false, 'crit'],
      ['afree1', '자유1 ×', 1, 'mul'],
      ['afree2', '자유2 ×', 1, 'mul'],
      ['aitem1', '아이템1 ×', 1, 'mul'],
      ['aitem2', '아이템2 ×', 1, 'mul'],
      ['atrait', '특성 ×', 1, 'mul'],
      ['aweather', '날씨 ×', 1, 'mul'],
      ['afield', '필드 ×', 1, 'mul'],
      ['acat', '분류 ', ''],
      ['aatk', '공격 능력 ', ''],
      ['adef', '방어 능력 ', ''],
      ['aigatk', '공격 측 무시 ', '-1'],
      ['aigdef', '방어 측 무시 ', '-1'],
      ['amulti', '복합 상성 ', '0'],
      ['aforce', '상성 강제 ', ''],
      ['ahits', '연속 ', ''],
      ['ahelp', '도우미', false],
      ['acharge', '충전계', false],
      ['alife', '생명의구슬', false],
      ['aadapt', '적응력', false],
      ['abelt', '달인의띠', false],
      ['askill', '스킬링크', false],
      ['asure', '필중', false],
      ['asecadd', '부가효과 확률 +', 0, 'sec'],
      ['asecsure', '부가효과 확정', false, 'sec']
    ];
    const grpOf = {
      aatk: 'stat',
      adef: 'stat',
      aigatk: 'stat',
      aigdef: 'stat',
      amulti: 'eff',
      aforce: 'eff',
      ahits: 'etc',
      ahelp: 'etc',
      acharge: 'etc',
      alife: 'etc',
      aadapt: 'etc',
      abelt: 'etc',
      askill: 'etc',
      asure: 'etc'
    };
    const chgList = () =>
      AF.filter(([id, , d]) => {
        const e = $('#' + id, md);
        if (!e) return false;
        return typeof d === 'boolean'
          ? e.checked !== d
          : String(e.value) !== String(d) && !(typeof d === 'number' && +e.value === d && e.value !== '');
      }).map(([id, l]) => {
        const e = $('#' + id, md);
        const v = e.type === 'checkbox' ? '' : e.tagName === 'SELECT' ? e.options[e.selectedIndex].text : e.value;
        return { id, t: l + v, g: grpOf[id] || AF.find(x => x[0] === id)[3] };
      });
    const updChg = () => {
      const L = chgList();
      $('#achg', md).innerHTML = L.length
        ? L.map(x => `<span class="chip chg" data-ax="${x.id}">${esc(x.t)} <b>✕</b></span>`).join('')
        : '<span class="small dim">기본값 그대로</span>';
      md.querySelectorAll('[data-asum]').forEach(e => {
        const gl = L.filter(x => x.g === e.dataset.asum);
        e.textContent = gl.length ? gl.map(x => x.t).join(' · ') : '기본';
      });
      md.querySelectorAll('[data-ax]').forEach(
        ch =>
          (ch.onclick = () => {
            const d = AF.find(x => x[0] === ch.dataset.ax);
            const e = $('#' + d[0], md);
            if (typeof d[2] === 'boolean') e.checked = d[2];
            else e.value = d[2];
            if (d[0] === 'amulti') {
              e.dataset.man = '1';
              delete e.dataset.auto;
              e.title = '';
            }
            updChg();
            prev();
          })
      );
    };
    /* 굴리기 전 예상 대미지 (난수 85~100%, 급소·연속 횟수 빼고 1회 기준) */
    const prev = () => {
      const box = $('#aprev', md);
      if (!box) return;
      const mv = MVS(atk)[+mvSel.value];
      const g = id => $('#' + id, md);
      const n = id => +g(id).value;
      {
        const oh = g('aordh');
        if (oh) {
          const tg = [...md.querySelectorAll('[data-t]:checked')].map(cb => cb.dataset.t);
          const L = tg
            .map(sl => {
              const [sd, ar] = sl.split('_');
              const d = entered(b, sd)[ar];
              return d ? [d, orderCrit(atk, d)] : null;
            })
            .filter(x => x && x[1].v);
          oh.textContent = L.length ? '자동 지시 ' + L.map(([d, o]) => (tg.length > 1 ? d.name + ' ' : '') + '+' + o.v).join(' · ') : '자동 지시 +0';
        }
      }
      const SPK = SPMAP[String((mv || {}).name || '').trim()];
      const spAuto = !APOWM && SPK && !SPRND.includes(SPK);
      const spF = spAuto ? specialPowFor(mv.name, atk) : null;
      if (!mv || mv.cat === '변화' || (!spAuto && !+g('apow').value)) {
        box.innerHTML = '';
        return;
      }
      const tg = [...md.querySelectorAll('[data-t]:checked')].map(cb => cb.dataset.t);
      const out = [];
      const mvO = mv;
      try {
        const moveTypes = mtys(mv);
        const atkTypes = proteanTys(atk, mv, mtys(mv)) || (atk.teraActive && atk.teraEn !== '-' ? [...atk.types, atk.teraEn] : atk.types);
        for (const slot of tg) {
          const [side, area] = slot.split('_');
          const def = V(c, entered(b, side)[area]);
          if (!def) continue;
          const mv = catFix(
            md,
            atk,
            def,
            mvO
          ).mv; /* 11-11 분류 (손 · 셸암즈 꼴) */ /* 11-05 일루젼: 변장한 상대는 변장한 모습(타입)으로 미리보기 — 굴리면 진짜로 */
          const tyK = !seenTypes(c, def).rest;
          const eff0 = B().effectiveness(moveTypes, def, {
            scrappy: scrL(atk, def),
            multiMode: +g('amulti').value,
            atkTypes,
            force: g('aforce').value === '' ? null : +g('aforce').value,
            ironBall: HAS(def, '검은철구'),
            ringTarget: HAS(def, '겨냥표적'),
            vsOver: vsOf(atk, def, mv, moveTypes),
            floating: (def.states || {}).MagnetRise || (def.states || {}).Telekinesis || (FX() && FX().floating(def)) || HAS(def, '풍선')
          });
          const eff = tyK || g('aforce').value !== '' ? eff0 : Object.assign({}, eff0, { value: 1 });
          {
            let nu = '';
            try {
              nu =
                FX() && FX().nullOf
                  ? FX().nullOf(
                      roleV(atk),
                      roleV(def),
                      Object.assign(moveQuery(atk, def, mv, moveTypes, eff.value, tg.length < 2), { stab: !!eff.stab })
                    )
                  : '';
              nu = nu || traitNul(b, atk, def, mv, moveTypes);
            } catch (e) {}
            if (nu) {
              out.push(
                `<div class="apv"><div class="apvh"><b>${esc(def.name)}</b></div><div><span class="apn">0</span> <span class="small dim">효과가 없다 — 「${esc(nu)}」</span></div></div>`
              );
              continue;
            }
          } /* 11-09 완화 ×0 */
          let mods = { boost: 1, guard: 1 };
          try {
            if (FX())
              mods = FX().attackMods(
                roleV(atk),
                roleV(def),
                Object.assign(moveQuery(atk, def, mv, moveTypes, eff.value, tg.length < 2), { stab: !!eff.stab })
              );
          } catch (e) {}
          const AIGP = areaBoostIgn(b, atk, def, mv);
          if (AIGP) mods = boostOff(mods, atk, AIGP, def);
          {
            const TBI = defBoostIgn(b, atk, def);
            if (TBI) mods = boostOff(mods, atk, TBI, def);
          }
          {
            const ig = OI() && OI().defGuard(def, mv.cat);
            if (ig) mods = Object.assign({}, mods, { guard: (mods.guard || 1) * ig.v });
          }
          const objs = (fieldOf(b).objects || {})[side] || {};
          const wall = {};
          const WIG = wallIgn(atk, mv, mtys(mv)) && Object.keys(WALLS).some(k => objs[k] > 0);
          if (!WIG) for (const k in WALLS) if (objs[k] > 0 && !(k === '얼음의장벽' && mtys(mv).includes('Fire'))) wall[WALLS[k]] = 1;
          const pw0 = spF ? +(spF(def) || {}).pow || 0 : +g('apow').value;
          if (!pw0) continue;
          const tgP = APOWM ? pw0 : withPow(pw0, tgtPow(b, atk, def, mv, eff.value, { see: k => dexSees(c, def, k) }));
          const koP =
            OI() && OI().moveKind && OI().moveKind(mv) === 'knock' && dexSees(c, def, 'item') && OI().knockable(def)
              ? Math.floor(tgP * 1.5)
              : tgP; /* 11-06 탁쳐서떨구기 미리보기: 소지품을 볼 수 있는 대상만 ×1.5 (굴리면 대상마다 자동) */
          const d = B().damage(foulAtk(ATKD(def, mv), def, mv), calcDef(atk, def, mv), Object.assign({}, mv, { pow: koP || +g('apow').value }), {
            critMul: +g('acritmul').value || critMulOf(atk),
            hits: [1],
            free1: n('afree1') * (mods.boost || 1),
            free2: n('afree2'),
            item1: AIGP ? Math.min(1, n('aitem1')) : n('aitem1'),
            item2: AIGP ? Math.min(1, n('aitem2')) : n('aitem2'),
            trait: AIGP ? Math.min(1, n('atrait')) : n('atrait'),
            weather: n('aweather'),
            fieldMul:
              n('afield') * (fieldOf(b).terrain && fieldOf(b).terrain.type === '미스트필드' && moveTypes.includes('Dragon') && grd(def) ? 0.5 : 1),
            defMul: wxDefMul(b, def, g('adef').value || (mv.cat === '특수' ? 'specialdefense' : 'defense')).v,
            wonder: RM('원더룸') && !(window.OM_FIELD && window.OM_FIELD.roomImm && window.OM_FIELD.roomImm(def)),
            helping: g('ahelp').checked ? helpMul(atk) : 0,
            charge: g('acharge').checked,
            lifeOrb: AIGP ? false : g('alife').checked,
            burnGuts: BURN_FREE.test(String(mv.eff || '')),
            multiTarget: tg.length > 1,
            wall,
            wallSize: mode(b) >= 2 ? 2 : 1,
            atkStat: g('aatk').value || undefined,
            defStat: g('adef').value || undefined,
            ignoreAtk: +g('aigatk').value,
            ignoreDef: +g('aigdef').value,
            scarf: HAS(atk, '구애스카프')
          });
          const o = {
            stab: eff.stab,
            adaptability: g('aadapt').checked,
            expertBelt: g('abelt').checked,
            guard: (mods.guard || 1) * (endHalf(def) ? 0.5 : 1)
          };
          const lo = Math.max(eff.value > 0 ? 1 : 0, B().hpDamage(def, d.min, eff.value, o).raw),
            hi = Math.max(lo, B().hpDamage(def, d.max, eff.value, o).raw);
          const cur = def.hp.cur,
            mx = def.hp.max || 1;
          const pc = v => Math.round((v / mx) * 100);
          const nk = lo > 0 ? Math.ceil(cur / lo) : 0;
          out.push(
            `<div class="apv"><div class="apvh"><b>${esc(def.name)}</b> <span class="small dim">${
              seenTypesKo(c, def).length ? esc(seenTypesKo(c, def).join(' · ')) : '타입 ?'
            }</span></div><div class="apbar"><i style="width:${pc(Math.max(0, cur - hi))}%"></i><b style="left:${pc(Math.max(0, cur - hi))}%;width:${Math.max(0, pc(cur) - pc(Math.max(0, cur - hi)))}%"></b><u style="left:${pc(Math.max(0, cur - lo))}%"></u></div><div><span class="apn">${lo} ~ ${hi}</span> <span class="small dim">/ 남은 HP ${cur}</span></div><div class="small dim">HP의 ${pc(lo)}~${pc(hi)}% · ${tyK || g('aforce').value !== '' ? '상성 ×' + eff.value : '상성 ? (×1 가정)'}${eff.stab ? ' · 자속' : ''}${d && d.wall < 1 ? ` · <span style="color:var(--yel2)">${esc(wallNames(objs, catEn(mv.cat), tyOf(mv)).join('·'))} ×${d.wall}</span>` : ''}${nk === 1 ? ' · <b style="color:var(--red)">확정 1타</b>' : nk ? ' · 확정 ' + nk + '타' : ''}${mv.max > 1 ? ' · 1회 기준' : ''}</div></div>`
          );
        }
      } catch (e) {
        out.length = 0;
      }
      box.innerHTML = out.length
        ? `<div class="sec">예상 대미지 <span class="note">급소·명중 빼고 · 받는 쪽 완화는 HP 창에서</span></div><div class="apvs">${out.join('')}</div>`
        : '';
    };
    md.addEventListener('input', e => {
      if (e.target.closest('#ares')) return;
      updChg();
      prev();
    });
    md.addEventListener('change', e => {
      if (e.target.closest('#ares')) return;
      updChg();
      prev();
    });
    md.querySelectorAll('[data-at],[data-amv]').forEach(t =>
      t.addEventListener('click', () => {
        updChg();
        prev();
      })
    );
    syncMove();
    if (opt.extra) {
      const mv = MVS(atk)[+mvSel.value] || {};
      const pe = $('#apow', md);
      if (pe) pe.value = Math.max(1, Math.floor((+pe.value || +mv.pow || 0) * (+opt.extra.pw || 1)));
      const se = $('#asure', md);
      if (se && opt.extra.sure) se.checked = true;
    }
    if (XMV[mid]) {
      const iv = setInterval(() => {
        if (!md.isConnected) {
          delete XMV[mid];
          clearInterval(iv);
        }
      }, 700);
    }
    updChg();
    prev();
    let RESULT = null;
    let ACCKEEP = null,
      ACCNOTE = '';
    /* 12-14: 굴리기 · 적용 본체는 attackRoll · attackApply(조각 141 · 142) — 도중에 바뀌는 값은 atkLive 로 건넨다 */
    const atkLive = {
      ACCWAS: null,
      get ACCKEEP() {
        return ACCKEEP;
      },
      set ACCKEEP(v) {
        ACCKEEP = v;
      },
      get RESULT() {
        return RESULT;
      },
      set RESULT(v) {
        RESULT = v;
      },
      get opt() {
        return opt;
      },
      set opt(v) {
        opt = v;
      },
      get APOWM() {
        return APOWM;
      },
      set APOWM(v) {
        APOWM = v;
      },
      get ATY() {
        return ATY;
      },
      set ATY(v) {
        ATY = v;
      },
      get ACCNOTE() {
        return ACCNOTE;
      },
      set ACCNOTE(v) {
        ACCNOTE = v;
      }
    };
    $('#aroll', md).onclick = () =>
      attackRoll({ atk, mvSel, mtys, md, b, mid, RF, isNG, NG, c, f, UMA, ATKD, rndOf, RM, tyOf, chgList, ALIVE: atkLive });
    $('#aapply', md).onclick = () => attackApply({ mid, atk, RF, tyOf, md, rndOf, mtys, isNG, NG, b, ALIVE: atkLive });
  }

  /* 상세 창용: 지금 걸린 것 (읽기 전용) */
