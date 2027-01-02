  /* ── 조각 101_move_power.js — 조건에 따라 위력이 달라지는 기술(글을 읽는 표) · 그 조건에 쓰는 이번 턴 기록 ── */
  /* 01-03 망령 「비슷한 류들 다 자동화 해둬」: 기술 글의 「~면 위력이 2배」 꼴을 표로 읽는다.
     OWN_POW = 쓰는 쪽만 보면 되는 것(공격 창의 위력 칸을 맞춘다) · TGT_POW = 대상마다 달라지는 것(굴릴 때 대상마다).
     줄 하나 = { re: 글의 꼴, when: 맞으면 까닭 글('' = 안 맞음), mul · pow · add: 바꾸는 값(없으면 글에 적힌 배율) } */
  const TERR_TY = { 그래스필드: 'Grass', 일렉트릭필드: 'Electric', 미스트필드: 'Fairy', 사이코필드: 'Psychic' };
  const hpRate = m => (m && m.hp && +m.hp.max > 0 ? +m.hp.cur / +m.hp.max : 0);
  const pwOf = m => (m && m.pw) || {};
  const isAbn = m => {
    const db = (DB().states || {}).st || {};
    return Object.keys((m && m.states) || {}).some(k => m.states[k] && (db[k] || {}).abn);
  };
  /* 랭크의 「+」만 더한 값 */
  const plusRanks = (m, skip) =>
    Object.entries((m && m.rank) || {}).reduce((n, [k, v]) => n + ((skip || []).includes(k) ? 0 : Math.max(0, +v || 0)), 0);
  const handFree = m => ![m.item, ...(m.items2 || []).map(x => x && x.item)].some(n => n && n !== '-');
  /* 「증가한다(40, 50, 60 …)」의 단계 · 비고 「위력 30~960」의 양 끝 */
  const powSteps = mv => {
    const r = String((mv && mv.eff) || '').match(/증가한다\(([\d,\s]+)\)/);
    return r ? r[1].split(',').map(Number) : null;
  };
  const powEnds = mv => {
    const r = String((mv && mv.note) || '').match(/위력\s*(\d+)\s*~\s*(\d+)/);
    return r ? [+r[1], +r[2]] : [0, Infinity];
  };
  /* 바로 앞까지 이 기술을 이어서 맞힌 횟수 (다른 기술을 쓰거나 빗나가면 0) */
  const hitRun = (m, mv) => (m.lastMove && m.lastMove.name === mv.name ? +m.lastMove.run || 0 : 0);
  /* 이번 턴에 이 기술을 이미 쓴 다른 포켓몬 */
  const usedNow = (b, m, name, ally) =>
    Object.values(b.mons || {}).find(
      x => x && x.id !== m.id && x.lastMove && x.lastMove.name === name && +x.lastMove.turn === (+b.turn || 0) && (!ally || sameT(x, m, b))
    );
  const mates = (b, m) => Object.values(b.mons || {}).filter(x => x && x.id !== m.id && sameT(x, m, b));
  const fallen = (b, m) => mates(b, m).filter(x => x.hp && +x.hp.cur <= 0).length;
  const OWN_POW = [
    {
      re: /「빈사」 상태인 아군 하나 당 기술의 위력이 「(\d+)」만큼 상승/,
      add: ({ b, m }, r) => +r[1] * fallen(b, m),
      when: ({ b, m }) => fallen(b, m) && `쓰러진 아군 ${fallen(b, m)}`
    },
    {
      re: /「난동부리기 : (\d+)회」\. 명중할 때마다 위력이 2배/,
      pow: ({ m, mv }, r) => powEnds(mv)[0] * Math.pow(2, hitRun(m, mv) % +r[1]),
      when: ({ m, mv }, r) => `이어서 ${(hitRun(m, mv) % +r[1]) + 1}번째`
    },
    {
      re: /^명중할 때마다 위력이 2배/,
      pow: ({ m, mv }) => Math.min(powEnds(mv)[1], powEnds(mv)[0] * Math.pow(2, hitRun(m, mv))),
      when: ({ m, mv }) => `이어서 ${hitRun(m, mv) + 1}번째`
    },
    { re: /「웅크리기」 상태일 때 위력이 2배/, when: ({ m }) => (m.states || {}).DefenseCurl && '「웅크리기」' },
    {
      re: /(자신이나 아군이 내보내면|사용할 때마다)[^.]*증가한다\(/,
      pow: ({ b, m, mv }, r) => useStep(b, m, mv, /아군/.test(r[1])).pow,
      when: ({ b, m, mv }, r) => `시합 중 ${useStep(b, m, mv, /아군/.test(r[1])).n + 1}번째`
    },
    {
      re: /「([^」]+)」의 직후에 사용 되면 위력이 2배/,
      when: ({ b }, r) => b.lastUse && +b.lastUse.turn === (+b.turn || 0) && b.lastUse.name === r[1] && `『${r[1]}』 직후`
    },
    { re: /「([^」]+)」 뒤에 사용하면 기술의 위력이 2배/, when: ({ b, m }, r) => usedNow(b, m, r[1]) && `『${r[1]}』 뒤` },
    {
      re: /아군이 내보낸 「([^」]+)」에 이어서 내보낸다\. 이때, 위력이 2배/,
      when: ({ b, m }, r) => usedNow(b, m, r[1], true) && `아군의 『${r[1]}』 뒤`
    },
    { re: /무효화하는 「특성」이 발동한 직후에 내보내면 기술의 위력이 2배/, when: ({ m }) => pwOf(m).nul && '특성으로 무효화한 직후' },
    { re: /자신이 상태 이상일 때 위력이 2배/, when: ({ m }) => isAbn(m) && '자신이 상태 이상' },
    {
      re: /1턴 전에 아군이 「빈사」 상태가 되었다면 위력이 2배/,
      when: ({ b, m }) => mates(b, m).some(x => pwOf(x).ko === (+b.turn || 0) - 1) && '1턴 전에 아군이 쓰러졌다'
    },
    { re: /^「소지품」이 없으면 위력이 2배/, when: ({ m }) => handFree(m) && '소지품 없음' },
    { re: /「HP : 가득」일 때 기술의 위력이 2배/, when: ({ m }) => hpRate(m) >= 1 && 'HP 가득' },
    { re: /능력이 감소\(저하\)한 턴 위력이 2배/, when: ({ b, m }) => pwOf(m).drop === (+b.turn || 0) && '이번 턴 능력이 떨어졌다' },
    { re: /이전에 쓴 기술이 빗나갔다면 위력이 2배/, when: ({ m }) => m.lastMove && m.lastMove.miss && '이전 기술이 빗나갔다' },
    {
      re: /공격을 받을 때마다 기술의 위력이 「(\d+)」만큼 상승/,
      add: ({ m }, r) => +r[1] * (+pwOf(m).taken || 0),
      when: ({ m }) => +pwOf(m).taken && `받은 공격 ${pwOf(m).taken}번`
    },
    { re: /^『유대』가 부여되어 있다면 「위력 : (\d+)」로 상승/, pow: (q, r) => +r[1], when: ({ m }) => bonded(m) && '『유대』' },
    {
      re: /자신의 랭크 변화의 「\+」에 비례해서 위력이 (\d+)씩/,
      pow: ({ m }, r) => +r[1] * (1 + plusRanks(m)),
      when: ({ m }) => `랭크 +${plusRanks(m)}`
    },
    { re: /「필드」가 전개되어 있을 때 위력이 2배/, when: ({ b }) => TERR_TY[terrNow(b)] && `「${terrNow(b)}」` },
    { re: /「필드 : 중력」일 때 기술의 위력을 강화/, when: ({ b }) => +((fieldOf(b) || {}).etc || {})['중력'] > 0 && '「중력」' },
    /* 대상을 보고 정하는 기술의 밑값 — 위력 칸이 0 으로 남지 않게 (정확한 값은 대상마다) */
    { re: /^대상의 「C」 이외의 랭크 변화/, pow: ({ mv }) => powEnds(mv)[0], when: () => '대상의 랭크에 따라' }
  ];
  const TGT_POW = [
    {
      re: /통상 교대로 등장한 턴이거나 대상보다 먼저 행동하면 위력이 2배/,
      when: ({ b, def }) => (cameIn(b, def, 1) && '교대로 나온 턴') || (actsLater(b, def) && '대상보다 먼저 행동')
    },
    { re: /^대상보다 먼저 행동하면 위력이 2배/, when: ({ b, def }) => actsLater(b, def) && '대상보다 먼저 행동' },
    { re: /대상보다 느리게 행동하면 위력이 2배/, when: ({ b, def }) => actedB4(b, def) && '대상보다 느리게 행동' },
    { re: /임의 교대로 필드에 등장했을 때 기술의 위력이 2배/, when: ({ b, def }) => cameIn(b, def, 3) && '임의 교대로 나온 턴' },
    {
      re: /대상의 공격을 받(?:으면|은 턴 종료 시까지) 위력이 2배/,
      when: ({ b, m, def }) => m.hitBy && +m.hitBy.t === (+b.turn || 0) && (m.hitBy.by || []).includes(def.id) && '대상의 공격을 받았다'
    },
    {
      re: /대상이 이미 대미지를 입었을 경우 위력이 2배/,
      when: ({ b, def }) => [def.hitT, pwOf(def).loss].includes(+b.turn || 0) && '이번 턴 이미 대미지를 입었다'
    },
    { re: /대상이 「(방어) : ([^」]+)」 (이상)일 때 기술의 위력을 강화/, when: ({ def, see }, r) => see('all') && gradeMeets(def, r) },
    {
      re: /대상이 「독」 상태일 때 기술의 위력이 2배/,
      when: ({ def }) => ((def.states || {}).Poison || (def.states || {}).Toxic) && '대상이 「독」'
    },
    { re: /대상이 상태 이상일 때 기술의 위력이 2배/, when: ({ def }) => isAbn(def) && '대상이 상태 이상' },
    { re: /대상이 「방어」 상태라면 위력이 2배/, when: ({ def }) => (def.states || {}).Protect && '대상이 「방어」' },
    { re: /대상이 「HP : 1\/2 이하」일 때 위력이 2배/, when: ({ def }) => hpRate(def) <= 0.5 && '대상 HP 1/2 이하' },
    { re: /「다이맥스」 상태인 포켓몬에게 위력이 2배/, when: ({ def }) => (def.states || {}).Dynamax && '대상이 「다이맥스」' },
    {
      re: /대상이 「필드 : ([^」]+)」 위에 있을 때 위력이 2배/,
      when: ({ b, def }, r) => terrNow(b) === r[1].trim() && grd(def) && `대상이 「${r[1].trim()}」 위`
    },
    { re: /『유대』가 부여된 대상에게 위력이 2배/, when: ({ def }) => bonded(def) && '대상이 『유대』' },
    { re: /「상성 : 2~8배」일 때 기술의 위력을 강화/, when: ({ eff }) => +eff >= 2 && `상성 ×${eff}` },
    {
      re: /^대상의 「C」 이외의 랭크 변화의 「\+」에 비례해서 기술의 위력이 (\d+)씩/,
      pow: ({ def, mv }, r) => Math.min(powEnds(mv)[1], powEnds(mv)[0] + +r[1] * plusRanks(def, ['critical'])),
      when: ({ def }) => `대상 랭크 +${plusRanks(def, ['critical'])}`
    },
    { re: /^(\d+)할로 위력이 2배/, when: ({ roll }, r) => roll && Math.random() * 10 < +r[1] && `${r[1]}할 발동` }
  ];
  const terrNow = b => String(((fieldOf(b) || {}).terrain || {}).type || '');
  const bonded = m => !!(FX() && FX().bondOf && FX().bondOf(m));
  /* 이번 턴 도중 어떻게 나왔나(m.inSw): 1 통상 교대 · 2 강제 교대 · 3 임의 교대 · 4 쓰러진 자리로 */
  const SW_HOW = { '통상 교대': 1, '강제 교대': 2, '임의 교대': 3, 죽어내밀기: 4 };
  const swHow = (opt, switched) => SW_HOW[opt.how] || (opt.forced ? 2 : switched ? 1 : 4);
  /* 이번 턴에 그 방식(SW_HOW)으로 나왔나 */
  const cameIn = (b, m, how) => +m.inSw === how && +m.inT === (+b.turn || 0);
  /* 이번 턴 행동 순서에서 아직 차례가 오지 않았나 (actedB4 의 반대쪽) */
  function actsLater(b, def) {
    const ph = +b.phase || 0;
    if (!(ph >= 2 && ph < 5)) return false;
    return (b.order || []).findIndex(o => o && o.mid === def.id && !o.change) > (+b.orderIdx || 0);
  }
  function gradeMeets(def, r) {
    const own = (def.ranks || [])[GR_IDX[r[1]]];
    const cur = gradeVal(own),
      lim = gradeVal(r[2]);
    return cur != null && lim != null && cur >= lim ? `대상 「${r[1]} : ${own}」` : '';
  }
  /* 시합 중 몇 번 썼나 → 이번 위력 (에코보이스는 같은 편이 쓴 것도 · 마지막수단은 자기 것만) */
  function useStep(b, m, mv, ally) {
    const L = powSteps(mv);
    const n = [m, ...(ally ? mates(b, m) : [])].reduce((s, x) => s + (+(pwOf(x).use || {})[mv.name] || 0), 0);
    return { n, pow: L ? L[Math.min(n, L.length - 1)] : 0, out: !!L && n >= L.length };
  }
  /* 「「200」의 위력으로 내보내면 더 이상 내보낼 수 없다」 (마지막수단) */
  function spentWhy(b, m, mv) {
    if (!/위력으로 내보내면 더 이상 내보낼 수 없다/.test(String((mv && mv.eff) || ''))) return '';
    return useStep(b, m, mv, false).out ? `『${mv.name}』 — 끝 위력까지 내보내 더 이상 쓸 수 없다` : '';
  }
  /* 맞은 문장에 적힌 배율 — 「위력이 2배」 · 「강화(1.5배)」 */
  const mulIn = (e, r) => (/2배$/.test(r[0]) ? 2 : +(e.slice(r.index).match(/강화\((\d+(?:\.\d+)?)배\)/) || [0, 1])[1]);
  /* 표 하나를 기술 글에 대 본다 → { pow: 정해진 위력(없으면 null), add, mul, why[] } */
  function readPow(rules, q) {
    const out = { pow: null, add: 0, mul: 1, why: [] };
    const e = String((q.mv && q.mv.eff) || '');
    if (!q.mv || q.mv.cat === '변화' || !/위력/.test(e)) return out;
    for (const L of rules) {
      const r = e.match(L.re);
      const why = r && L.when(q, r);
      if (!why) continue;
      const v = L.pow ? L.pow(q, r) : L.add ? L.add(q, r) : mulIn(e, r);
      if (L.pow) out.pow = v;
      else if (L.add) out.add += v;
      else out.mul *= v;
      out.why.push(`${why} — 위력 ${L.pow ? '' : L.add ? '+' : '×'}${v}`);
    }
    return out;
  }
  /* 이 문장은 위의 표 · 위력 칸이 이미 맞춘다 — 결과 창의 「손으로」 줄에서 뺀다 */
  const BURN_FREE = /「화상」의 디메리트를 무시/; /* 객기 — 화상의 공격 반감을 받지 않는다 */
  const POW_DONE =
    /^명중할 때마다 위력이 2배|^빗나가면 원래대로|오히려 위력을 강화|^「?200」?의 위력으로 내보내면|「?나무열매」?를 (?:소모하여|소비하여)|^사용한 「나무열매」에 따라|^「나무열매」를 지니고 있지 않을 경우|^자신의 「현재 HP」에 의해|아군이 내보낸 「[^」]+」에 이어서|^이때, 위력이 2배|「(?:HP|공격|방어|특공|특방|스피드) : [^」]+」 (?:이상|이하)일 때 기술의 위력을 강화|^열매의 종류에 따라|^「(?:날씨|필드)」가 전개되어 있을 때 위력이 2배|^「필드 : [^」]+」(?:일 때| 위에 있을 때) 위력이|에 있는 대상에게 2배의 위력/;
  const powNote = t => POW_DONE.test(t) || BURN_FREE.test(t) || [...OWN_POW, ...TGT_POW].some(L => L.re.test(t));
  const withPow = (base, p) => Math.floor(((p.pow != null ? p.pow : base) + p.add) * p.mul);
  const ownPow = (b, m, mv) => readPow(OWN_POW, { b, m, mv });
  /* see(부분) = 그 부분을 봐도 되나(미리보기) · roll = 굴릴 때(변덕레이저의 3할을 여기서 정한다) */
  const tgtPow = (b, m, def, mv, eff, o) => readPow(TGT_POW, Object.assign({ b, m, def, mv, eff, see: () => true }, o || {}));
  /* 이번 턴 기록 m.pw — 저장할 때마다 앞 모습과 견준다: loss 대미지를 입은 턴 · ko 쓰러진 턴 · drop 능력이 떨어진 턴 */
  function stampPow(m, m0) {
    if (!m0 || !m.hp || !m0.hp) return;
    const T = +ctx().b.turn || 0;
    const set = o => (m.pw = Object.assign({}, m.pw || {}, o));
    if (+m0.hp.cur > 0 && +m.hp.cur < +m0.hp.cur) set(+m.hp.cur <= 0 ? { loss: T, ko: T } : { loss: T });
    if (!m.entry || m.entry !== m0.entry || +m.hp.cur <= 0) return;
    const R = m.rank || {},
      R0 = m0.rank || {};
    if (Object.keys(Object.assign({}, R, R0)).some(k => (+R[k] || 0) < (+R0[k] || 0))) set({ drop: T });
  }
  /* 공격을 받은 횟수(분노의주먹 — 연속기는 맞은 만큼) */
  const stampTaken = (def, n) => (def.pw = Object.assign({}, def.pw || {}, { taken: (+pwOf(def).taken || 0) + Math.max(1, +n || 1) }));
  /* 자기 특성으로 기술을 막은 직후인가 (무지개의심판) */
  function stampNul(def, name) {
    if (
      abNm(def) &&
      abNm(def) ===
        String(name || '')
          .replace(/[『』]/g, '')
          .trim()
    )
      def.pw = Object.assign({}, def.pw || {}, { nul: 1 });
  }
  /* 기술을 쓴 뒤: lastMove 에 이어서 맞힌 횟수(run) · 빗나감(miss — 막히거나 무효가 된 것은 아니다), 시합 중 횟수(pw.use), 배틀에는 가장 최근 기술(lastUse) */
  function stampUse(nb, m, mv, before, targets) {
    const L = (targets || []).filter(r => r && r.acc);
    const hit = L.some(r => r.acc.hit);
    if (hit) m.lastMove.run = (before && before.name === m.lastMove.name ? +before.run || 0 : 0) + 1;
    else if (L.some(r => !(r.acc.prot || r.acc.nul || r.acc.refl))) m.lastMove.miss = 1;
    nb.lastUse = { name: m.lastMove.name, turn: +nb.turn || 0 };
    const pw = Object.assign({}, m.pw || {});
    delete pw.nul;
    if (powSteps(mv)) pw.use = Object.assign({}, pw.use || {}, { [mv.name]: (+(pw.use || {})[mv.name] || 0) + 1 });
    m.pw = pw;
  }
