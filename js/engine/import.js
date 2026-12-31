/* ---------- 제작기 시트(docs: trainers / pokemon) → 배틀용 트레이너·포켓몬 ---------- */
'use strict';
window.OM_IMPORT = (() => {
  const S = () => window.OM_STATS;
  const DB = () => window.OM_DB || {};
  const brN = s => String(s ?? '').replace(/<br\s*\/?>/gi, '\n');
  const nz = v => (v === '' || v == null ? 0 : +v);
  /* 제작기 템플릿의 빈 칸 이름(역할 포텐셜, 종족 포텐셜①, 익스펜션 : ○○ …)은 아직 안 정한 자리 */
  const isPh = n => /(포텐셜[①-④]?$)|○○/.test(String(n || ''));
  /* 스탠딩 [{label,src,point,kind?}] — 트레이너·포켓몬 같은 모양 */
  /* 필드 전개 [{type,name,loc,img,eff,count,color}] — 트레이너·포켓몬 같은 모양 (stage_ui) */
  const fieldsOf = a =>
    (Array.isArray(a) ? a : [])
      .filter(x => x && x.name)
      .map(x =>
        Object.assign(
          {
            type: [0, 1, 2].includes(+x.type) ? +x.type : 0,
            name: String(x.name),
            loc: x.loc || '',
            img: x.img || '',
            eff: brN(x.eff || ''),
            count: +x.count > 0 ? +x.count : -1,
            color: x.color || ''
          },
          x.auto && typeof x.auto === 'object' ? { auto: JSON.parse(JSON.stringify(x.auto)) } : {}
        )
      ); /* 11-09: 필드 구문(auto) 도 */
  /* 해석 차단 (oremas dex_ui 의 mon.dexFw): 0 없음 · 1 1회 · 2 완전 · 3 일부 · 4 노이즈. '' = 정하지 않음 */
  const dexFwOf = v => (v === '' || v == null || !isFinite(+v) ? '' : Math.max(0, Math.min(4, Math.round(+v))));
  const dexPartsOf = o => {
    const r = {};
    if (o && typeof o === 'object') for (const k of ['move', 'type', 'trait']) if (o[k]) r[k] = 1;
    return r;
  };
  /* 12-13 망령 「제작기에서도 보구 컷씬 — 서로 연동」: 제작기 포켓몬의 보구 일러스트 p.np(그림 주소)를 방 포켓몬의 np = {src} 로.
     보구 이름은 따로 옮기지 않는다 — 웹툴이 전용 포텐셜(excl) 이름을 쓴다 (rp_ui nobleExcl) */
  const nobleOf = v => {
    const src = String((v && typeof v === 'object' ? v.src : v) || '');
    return /^https?:\/\//.test(src) ? { src } : null;
  };
  const standsOf = a =>
    (Array.isArray(a) ? a : [])
      .filter(x => x && x.src)
      .map(x =>
        Object.assign(
          { label: x.label || '기본', src: x.src, point: +x.point || 0 },
          x.kind === 'stand' || x.kind === 'portrait' ? { kind: x.kind } : {},
          window.OM_STANDS ? window.OM_STANDS.extra(x) : {} /* 순서 번호 · 복장 (시뮬에는 이 파일이 없다) */
        )
      );

  /* 12-06 망령 「마술의장」: 제작기 t.mcode(이름) → 제작기 fx 의 MCODES 에서 그 의장을 찾아 고유 포텐셜 끝에 붙인다 (mc:1 — 지시창에서 고유 포텐셜처럼 발동) */
  function mcodeUnique(name) {
    const L = (window.OM_FX && window.OM_FX.MCODES) || [];
    const c = name ? L.find(x => x.name === name) : null;
    return c ? { name: c.name, eff: c.eff, auto: c.auto, mc: 1 } : null;
  }
  /* 제작기 트레이너 문서 → 배틀 트레이너 */
  function trainer(doc) {
    const d = (doc.data && doc.data.data) || doc.data || doc;
    return {
      deck: (Array.isArray(d.deck) ? d.deck : [])
        .filter(x => x && x.n)
        .map(x => ({ n: String(x.n).slice(0, 60), q: Math.max(0, Math.min(99, Math.floor(+x.q || 1))) })),
      deckName: String(d.deckName || '').slice(0, 40),
      sk3: (() => {
        const o = {};
        const s = d.sk3 && typeof d.sk3 === 'object' ? d.sk3 : {};
        for (const k of ['c', 'd', 'b', 'r']) if (s[k]) o[k] = String(s[k]).slice(0, 60);
        return o;
      })(),
      vault: (Array.isArray(d.vault) ? d.vault : [])
        .filter(x => x && x.n)
        .slice(0, 40)
        .map(x => ({ n: String(x.n).slice(0, 60), src: String(x.src || '').slice(0, 80), at: String(x.at || '').slice(0, 10) })),
      id: doc.id || d.id,
      name: d.name || '트레이너',
      kind: d.kind === 'npc' ? 'npc' : 'pc',
      image: d.image || '',
      stands: standsOf(d.stands),
      standActive: +d.standActive || 0,
      ranks: Object.assign({ 육성: '', 지시: '', 통솔: '', 능력: '' }, d.ranks || {}),
      base: d.base || {},
      detail: d.detail || {},
      unique: [...(d.unique || []), mcodeUnique(d.mcode)]
        .filter(u => u && u.name)
        .map(u => {
          const o = { name: u.name, eff: brN(u.eff || '') };
          if (u.mc) o.mc = 1;
          for (const k of ['color', 'icon', 'sub']) if (u[k]) o[k] = String(u[k]).slice(0, 40);
          if (u.line) o.line = String(u.line).slice(0, 80);
          const dsl = String(u.auto || '').trim();
          if (dsl) {
            const r = window.OM_FX ? window.OM_FX.parse(dsl) : { ops: [] };
            o.auto = { dsl, ops: r.ops };
          }
          return o;
        }),
      pids: d.pids || [],
      solo: d.solo == 3 || d.solo === '3' ? 3 : !!d.solo,
      isockAdj: isFinite(+d.isockAdj) && +d.isockAdj ? +d.isockAdj : 0,
      isockNote: String(d.isockNote || ''),
      folder: d.folder || '',
      fields: fieldsOf(d.fields),
      /* 10-27 망령: 트레이너가 주는 「기능 확장 : 기술」 [{mv, lim(【N/시】, 0 = 제한 없음), kind:'act'(행동 대신)|'extra'(추가 행동), who(포켓몬 id, 비면 PT 전원), src(출처 포텐셜)}] */
      /* 11-14 망령 「고유로 기능 확장처럼 아군 전원에게 공유시키는 폼체인지」: 제작기 t.sforms(폼 원본 그대로) — 배틀에서 포켓몬마다 그 종족치에 맞춰 풀어 폼 목록 뒤에 붙인다 (battle_ui formsOf) */
      sforms: (Array.isArray(d.sforms) ? d.sforms : [])
        .filter(f => f && typeof f === 'object')
        .slice(0, 6)
        .map(f => JSON.parse(JSON.stringify(f))),
      ext: (Array.isArray(d.ext) ? d.ext : [])
        .filter(x => x && String(x.mv || '').trim())
        .slice(0, 12)
        .map(x => ({
          mv: String(x.mv).trim().slice(0, 60),
          lim: Math.max(0, Math.min(9, Math.round(+x.lim) || 0)),
          kind: x.kind === 'extra' ? 'extra' : 'act',
          who: String(x.who || '').slice(0, 40),
          src: String(x.src || '').slice(0, 60)
        })),
      /* 10-27 망령: 해석 차단 기본값 (포켓몬마다 따로 정하지 않았으면 이 값) */
      dexFw: dexFwOf(d.dexFw),
      dexFwParts: dexPartsOf(d.dexFwParts),
      /* 10-26 망령: 제작기 프로필 「상세」 — 백스토리 · 성격 · 말투 · 선호하는 전법 … [{k,v}] */
      bio: (Array.isArray(d.bio) ? d.bio : [])
        .filter(x => x && String(x.v || '').trim())
        .map(x => ({ k: String(x.k || '메모').slice(0, 40), v: String(x.v || '').slice(0, 8000) })),
      /* 10-25 망령: SP · 서포터 — 제작기 「포인트」 칸 아래에서 적는다. 자동화 구문은 고유 포텐셜과 같은 꼴로 */
      sps: (Array.isArray(d.sps) ? d.sps : [])
        .filter(x => x && x.name)
        .map(x => {
          const o = {
            name: String(x.name),
            prob: x.prob === '' || x.prob == null ? 100 : Math.max(0, Math.min(100, Math.round(+x.prob) || 0)),
            theme: String(x.theme || ''),
            eff: brN(x.eff || ''),
            img: String(x.img || ''),
            line: String(x.line || ''),
            color: String(x.color || '')
          };
          const dsl = String(x.auto || '').trim();
          if (dsl) {
            const r = window.OM_FX ? window.OM_FX.parse(dsl) : { ops: [] };
            o.auto = { dsl, ops: r.ops };
          }
          if (x.tg === 'party') o.tg = 'party';
          if (+x.tn > 0) o.tn = Math.min(6, Math.round(+x.tn));
          return o;
        }) /* 11-09 tg · tn: SP 구문 대상(소지) */,
      /* 10-23 망령: 제작기 시트의 지시 체계 {preset:assoc|ten|wild|jam|manual, tc, base} */
      mkOrders:
        d.orders && d.orders.preset
          ? Object.assign(
              { preset: String(d.orders.preset), tc: +d.orders.tc || 0, base: d.orders.base == null ? 1 : Math.max(0, +d.orders.base || 0) },
              (() => {
                const ty = {};
                const src = d.orders.type || {};
                for (const k in src) if (/^[oc]_[a-z]+$/.test(k) && isFinite(+src[k])) ty[k] = Math.max(0, Math.min(8, Math.round(+src[k])));
                return Object.keys(ty).length ? { type: ty } : {};
              })(),
              (() => {
                /* 10-26 1인 기준(2체): 제작기에서 고른 ORDER · COMMAND 만 횟수, 나머지 0 */ const pk = d.orders.pick;
                if (!d.solo || !pk || typeof pk !== 'object') return {};
                return { pick: { o: ordKeys(pk.o), c: ordKeys(pk.c) } };
              })(),
              (() => {
                /* 10-30 망령: 미사그 대학 — 제작기 지시 체계 「2체 기준」에서 고른 ORDER · COMMAND (웹툴 2체 기준으로 들어갈 때만 씀) */ const pk =
                  d.orders.pick;
                if (d.solo || !d.misag || !pk || typeof pk !== 'object') return {};
                const o = ordKeys(pk.o),
                  c = ordKeys(pk.c);
                return o.length || c.length ? { two: { o, c } } : {};
              })(),
              (() => {
                /* 10-28 미사그 대학: 각성체 대가(지시)로 뺀 ORDER · COMMAND 는 0 회 */ const M = misagOf(d);
                if (!M || !M.pen.지시) return {};
                const o = M.ordOff.o,
                  c = M.ordOff.c;
                return o.length || c.length ? { off: { o, c } } : {};
              })()
            )
          : null,
      /* 12-31 휴대폰 「내 편성」에서 3체를 고르면: 제작기 「3체 때 추가로 들고 갈 것」(orders.pick3) */
      pick3: d.misag && d.orders && d.orders.pick3 ? { o: ordKeys(d.orders.pick3.o), c: ordKeys(d.orders.pick3.c) } : null,
      /* 10-28 망령: 미사그 대학 (4+2) — 제작기가 저장할 때 남긴 각성체 대가 요약 (misagOut). 통솔 B-2 · A-1 · A-2 는 배틀의 포텐셜 발동에서 막는다 */
      misag: misagOf(d)
    };
  }
  const ordKeys = a => (Array.isArray(a) ? a : []).filter(k => /^[a-z]+$/.test(k));
  function misagOf(d) {
    const M = d && d.misag && d.misagOut;
    if (!M || typeof M !== 'object') return null;
    const f = a => (Array.isArray(a) ? a : []).filter(k => /^[a-z]+$/.test(k));
    const pen = {};
    for (const k of ['지시', '육성', '통솔', '능력']) if (M.pen && (M.pen[k] === 'B' || M.pen[k] === 'A')) pen[k] = M.pen[k];
    return {
      grade: String(M.grade || '').slice(0, 4),
      pen,
      ordOff: { o: f((M.ordOff || {}).o), c: f((M.ordOff || {}).c) },
      items: (Array.isArray(M.items) ? M.items : [])
        .filter(x => x && x.key)
        .slice(0, 4)
        .map(x => ({
          key: String(x.key).slice(0, 8),
          grade: String(x.grade || '').slice(0, 2),
          desc: String(x.desc || '').slice(0, 120),
          need: x.need === 'type' || x.need === 'role' ? x.need : ''
        })),
      type: String(M.type || '').slice(0, 12),
      role: String(M.role || '').slice(0, 20)
    };
  }

  /* 기술 이름 → 배틀용 기술 (기술 DB 복사) */
  function move(name, half) {
    const m = (DB().moves || {})[name];
    if (!m)
      return {
        name,
        type: '-',
        typeEn: '-',
        cat: '',
        pow: 0,
        acc: 0,
        range: '1체',
        contact: '-',
        prio: 0,
        eff: '(DB에 없는 기술)',
        half: !!half,
        missing: true
      };
    return {
      name,
      type: m.type,
      typeEn: m.typeEn || S().typeEn(m.type),
      cat: m.cat,
      pow: nz(m.pow),
      acc: nz(m.acc),
      range: m.range,
      contact: m.contact,
      prio: nz(m.prio),
      tag: m.tag,
      eff: brN(m.eff),
      atk: m.atk,
      def: m.def,
      note: m.note,
      min: nz(m.min) || 1,
      max: nz(m.max) || 1,
      sock: m.sock || '',
      tags: m.tags || [],
      half: !!half
    };
  }

  /* 11-08 망령 「포켓몬마다 기술을 따로 · 웹툴에서도 그대로」: 제작기 p.moves[i].ov = {type,cat,pow,acc,prio,range,contact,eff,auto} — DB 기술 위에 이 포켓몬 몫만 덮는다.
    DB 가 나중에 바뀌어도 덮은 칸은 그대로 · 안 덮은 칸은 DB 를 따른다. auto = 이 포켓몬만의 기술 구문 (moveauto 가 레디메이드보다 먼저 읽는다) */
  function withOv(o, ov) {
    if (!ov || typeof ov !== 'object') return o;
    const x = Object.assign({}, o);
    const keys = [];
    const str = k => {
      const v = ov[k];
      if (v == null || String(v).trim() === '') return;
      x[k] = k === 'eff' ? brN(String(v)).slice(0, 1500) : String(v).trim().slice(0, 20);
      keys.push(k);
    };
    const num = k => {
      const v = ov[k];
      if (v == null || String(v).trim() === '' || isNaN(+v)) return;
      x[k] = +v;
      keys.push(k);
    };
    str('type');
    if (keys.includes('type')) x.typeEn = S().typeEn(x.type) || x.type;
    str('cat');
    num('pow');
    num('acc');
    num('prio');
    str('range');
    str('contact');
    str('eff');
    if (keys.includes('cat') && x.cat !== o.cat) {
      if (x.cat === '물리') {
        x.atk = '공격';
        x.def = '방어';
      } else if (x.cat === '특수') {
        x.atk = '특공';
        x.def = '특방';
      } else {
        x.atk = '-';
        x.def = '-';
      }
    }
    const au = String(ov.auto || '')
      .trim()
      .slice(0, 1500);
    if (au) {
      x.auto = au;
      keys.push('auto');
    }
    if (keys.length) {
      x.ov = keys;
      delete x.missing;
    }
    return x;
  }

  /* 제작기 포켓몬 문서 → 배틀 포켓몬. 개체값은 제작기 시트의 알까기 값(ivs), 없으면 0 (10-23 망령) */
  function pokemon(doc, tr, iv) {
    const d = (doc.data && doc.data.data) || doc.data || doc;
    const L = S().levelOf(tr, d);
    /* 10-22 망령: 제작기가 특성 · 포텐셜의 「종족치 N랭크 상승」을 반영해 둔 값(baseUp)이 있으면 그걸로 실수치를 낸다 (원래 값은 base0) */
    const base0 = Array.from({ length: 6 }, (_, i) => nz((d.base || [])[i]));
    const BU = d.baseUp && Array.isArray(d.baseUp.base) && d.baseUp.base.length === 6 ? d.baseUp : null;
    const base = BU ? BU.base.map((v, i) => (v === '' || v == null ? base0[i] : nz(v))) : base0;
    const ev = [0, 0, 0, 0, 0, 0]; /* 개체값·노력치는 쓰지 않는다 */
    const mkIv = Array.isArray(d.ivs) && d.ivs.length === 6 ? S().ivNorm(d.ivs, d) : null; /* 11-26 분류 고정(천부 · 금관)도 여기서 */
    iv = mkIv || [0, 0, 0, 0, 0, 0];
    const stats = S().statsOf(base, iv, ev, L);
    /* 11-02 망령: 제작기 시트 실수치 보정(구문 「실수치 스피드 +20」 · 「실수치 공격 =특공」) — 제작기가 저장해 둔 statAdd · statCp */
    const SA = Array.isArray(d.statAdd) && d.statAdd.length === 6 ? d.statAdd.map(v => +v || 0) : null,
      SC = Array.isArray(d.statCp) && d.statCp.length === 6 ? d.statCp : null;
    if (SC) {
      const raw = stats.slice();
      SC.forEach((j, i) => {
        if (j != null && j !== '' && raw[+j] != null && i > 0) stats[i] = raw[+j];
      });
    }
    if (SA)
      SA.forEach((v, i) => {
        if (v) stats[i] = Math.max(1, stats[i] + v);
      });
    const tko = [d.t1, d.t2, d.t3].map(x => (x && x !== '-' ? x : '-'));
    const pots = [];
    /* 효과 글: 시트에 직접 적은 글 → 제작기가 시트에 남긴 사본(effTxt, 제작기 DB·새로 만든 항목 포함) → 오레마스 DB (10-21 망령: DB 에 없어도 시트에 있으면 가져온다) */
    const ET = d.effTxt || {};
    (d.pots || []).forEach((n, i) => {
      if (!n || n === '-') return;
      const row = ((DB().maker || {}).pots || []).find(r => r[1] === n);
      pots.push({
        slot: i,
        name: String(n).replace(/『|』/g, ''),
        kind: (d.potKind || [])[i] || (ET.kinds || [])[i] || (row ? row[0] : ''),
        eff: brN((d.potEff || [])[i] || (ET.pots || [])[i] || (row ? row[2] : '')),
        ph: isPh(n)
      });
    });
    /* 11-15 망령 「역할 칸의 닌자 외엔 고유로 임명하려고 임시로 넣어 둔 것」: 역할 칸이 『바닐라』인데 다른 칸에 역할 포텐셜(제작기 표 분류 「역할」)이 있으면 임명 자리표(apt) — 꺼 두고(ph), 임명(fx appoint → m.apt)된 동안만 켠다 (battle_ui potSrc) */
    {
      const isRoleN = n => {
        const r = ((DB().maker || {}).pots || []).find(x => x[1] === n);
        return !!r && /역할/.test(String(r[0] || ''));
      };
      const rp = pots.find(p => p.slot === 0) || pots.find(p => /역할/.test(String(p.kind || '')));
      if (rp && rp.name === '바닐라')
        for (const p of pots)
          if (p !== rp && p.name !== '바닐라' && isRoleN(p.name)) {
            p.ph = true;
            p.apt = 1;
          }
    } /* 역할 칸 = 첫 칸(#1) — 다른 칸의 역할 포텐셜(분류 표시가 「역할」이어도)이 자리표 */
    const abil0 = (DB().traits || {})[d.ability] || {};
    const abil = ET.ab ? { multi: ET.ab } : abil0;
    /* 소지품: 오레마스 DB → 없으면 제작기 시트의 오리지널 소지품(itemOwn, DB 에 안 넣은 것) · 시트 사본(effTxt.it) (10-24 망령) */
    const item0 = (DB().items || {})[d.item];
    const own = sheetItem(d);
    const item = (!(own && (own.eff || own.auto)) && item0) || (own ? { eff: own.eff || ET.it || '' } : ET.it ? { eff: ET.it } : {});
    /* 10-30 망령 「종 이름과 별개로 닉네임」: 제작기 별명(nick)이 있으면 그 이름으로 부르고, 종 이름은 species 로 남긴다 */
    return {
      ...(d.priv
        ? { priv: true }
        : {}) /* 11-12 망령 「포켓몬 1체만 숨기기」: 제작기 포켓몬 문서 priv — 주인 · GM 만 시트 · 벤치에서 본다 (필드에 나오면 공개) */,
      id: doc.id || d.id,
      tid: tr ? tr.id : (doc.data && doc.data.tid) || '',
      name: String(d.nick || '').trim() || d.name || '',
      species: d.name || '',
      nick: String(d.nick || '').trim(),
      gender: d.gender || '-',
      ...(d.size === '대형' || d.size === '거대' ? { size: d.size } : {}) /* 11-30 제작기 포켓몬 크기 — 배틀 카드 모양 */,
      lv: L,
      dist: nz(d.dist),
      mkDist: nz(d.dist),
      lvUp:
        d.lvUp && +d.lvUp.n ? { n: +d.lvUp.n, by: (Array.isArray(d.lvUp.by) ? d.lvUp.by : []).slice(0, 6).map(x => String(x).slice(0, 40)) } : null,
      typesKo: tko,
      types: tko.map(S().typeEn),
      tera: d.tera && d.tera !== '-' ? d.tera : '-',
      teraEn: d.tera && d.tera !== '-' ? S().typeEn(d.tera) : '-',
      ability: d.ability || '',
      abilityEff: brN(abil.multi || abil.single || ''),
      item: d.item || '',
      itemEff: brN(item.eff || ''),
      items2: itemsX(d, ET),
      base,
      ranks: base.map(S().gradeOf),
      iv,
      ev,
      stats,
      ...(SA ? { statAdd: SA } : {}),
      ...(SC ? { statCp: SC } : {}),
      ...(mkIv ? { mkIvSig: mkIv.join('/') } : {}),
      ...(d.ivRolls && Array.isArray(d.ivRolls.rolls) && d.ivRolls.rolls.length
        ? {
            ivRolls: {
              rolls: d.ivRolls.rolls.filter(r => Array.isArray(r) && r.length === 6).map(r => S().ivNorm(r, d)),
              x: +d.ivRolls.x || 0,
              r: +d.ivRolls.r || 0
            }
          }
        : {}),
      /* 10-24: 제작기에서 굴려 둔 알까기 후보 */ ...(BU
        ? { base0, baseUp: (BU.up || []).map(u => ({ i: +u.i, from: +u.from, to: +u.to, by: (u.by || []).slice(0, 4) })) }
        : {}),
      hp: { max: stats[0], cur: stats[0] },
      moves: (() => {
        const mv = (d.moves || [])
          .filter(m => m && m.name)
          .map(m => {
            const o = withOv(move(m.name, m.half), m.ov);
            if (m.hide) o.hide = true;
            return o;
          });
        /* hide: 한 장 요약 · 도감에 안 보이는 기술 (10-22) */ return mv.length ? mv : [move('발버둥', false)];
      })(),
      pots,
      excl:
        d.excl && d.excl.name && d.excl.name !== '전용 포텐셜'
          ? Object.assign({ name: d.excl.name, eff: brN(d.excl.eff || '') }, d.excl.ty ? { ty: String(d.excl.ty).slice(0, 12) } : {})
          : null /* 11-25 ty = 제작기에서 고른 전용 타입 색 */,
      exclX: (d.exclX || [])
        .filter(x => x && x.name)
        .map(x => Object.assign({ name: x.name, eff: brN(x.eff || '') }, x.ty ? { ty: String(x.ty).slice(0, 12) } : {})),
      role: roleOf(d),
      pride: d.pride || '',
      egg: [d.egg1 || '-', d.egg2 || '-'],
      partner: !!d.partner,
      ...(d.sub && tr && tr.misag && !(d.awaken === 'free' || d.awaken === 'c')
        ? { sub: true }
        : {}) /* 12-21 미사그 서브 (서브 각성체 대신 데려갈 수 있는 PL 포켓몬) */,
      awaken: tr && tr.misag && (d.awaken === 'free' || d.awaken === 'c') ? d.awaken : '',
      image: d.image || '',
      stands: standsOf(d.stands),
      standActive: +d.standActive || 0,
      np: nobleOf(d.np),
      memo: d.memo || '',
      cutLine: (() => {
        const out = {};
        const src = d.cutLine || {};
        for (const k in src) {
          const v = String(src[k] || '').trim();
          if (v) out[String(k).replace(/『|』/g, '').trim()] = v.slice(0, 80);
        }
        return out;
      })(),
      auto: (() => {
        const out = {};
        const src = d.auto || {};
        for (const k in src) {
          const dsl = String(src[k] || '').trim();
          if (!dsl) continue;
          const r = window.OM_FX ? window.OM_FX.parse(dsl) : { ops: [] };
          out[String(k).replace(/『|』/g, '')] = { dsl, ops: r.ops };
        }
        /* 제작기 「상세 조정」 탭: 상태 변화 사양 → 「상태수정」 줄 (OM_FX.stMod 가 읽는다) */
        const tst = ((d.tune || {}).st || [])
          .filter(x => x && x.st && /^\d+\/\d+$/.test(String(x.v || '').replace(/\s+/g, '')))
          .map(x => `상태수정 ${x.st} ${String(x.v).replace(/\s+/g, '')}`)
          .join('\n');
        if (tst) {
          const r = window.OM_FX ? window.OM_FX.parse(tst) : { ops: [] };
          out['상세 조정'] = { dsl: tst, ops: r.ops };
        }
        return out;
      })(),
      ...(d.item && (own || (!item0 && ET.it))
        ? {
            itemOwn: {
              name: String(d.item),
              eff: brN(item.eff || ''),
              auto: String(own ? own.auto || '' : ET.itAuto || ''),
              cons: !!(own ? own.cons : ET.itCons),
              sock: own ? String(own.sock || '') : ''
            }
          }
        : {}) /* 10-28 망령: 1번 칸도 소켓을 넘긴다 (찌르호크나이트 코스트 누락) */,
      ...(() => {
        const tu = d.tune || {};
        const dsl = String(tu.item || '').trim();
        return dsl ? { itemTune: { item: String(tu.itemName || d.item || ''), dsl } } : {};
      })(),
      ...(() => {
        const c = (d.tune || {}).crit;
        if (!c || typeof c !== 'object') return {};
        const r = {};
        if (c.tbl != null && c.tbl !== '') r.tbl = +c.tbl;
        if (+c.add) r.add = +c.add;
        if (+c.guard) r.guard = +c.guard;
        if (+c.dmg) r.dmg = +c.dmg;
        if (c.sure) r.sure = 1;
        if (c.never) r.never = 1;
        return Object.keys(r).length ? { critRule: r } : {};
      })() /* 제작기 상세 조정 「급소 규칙」 (10-23 망령) */,
      ...(() => {
        /* 10-27 망령: 제작기에서 정한 해석 차단 — 포켓몬 값, 없으면 트레이너 기본값 */ const own = dexFwOf(d.dexFw);
        const fw = own !== '' ? own : tr && tr.dexFw !== '' && tr.dexFw != null ? +tr.dexFw : 0;
        if (!fw) return {};
        const parts = own !== '' ? dexPartsOf(d.dexFwParts) : Object.assign({}, (tr && tr.dexFwParts) || {});
        return { dexFw: fw, ...(fw === 3 ? { dexFwParts: parts } : {}) };
      })(),
      fields: fieldsOf(d.fields),
      rank: { attack: 0, defense: 0, specialattack: 0, specialdefense: 0, speed: 0, accuracy: 0, evasion: 0, critical: 0 },
      states: {},
      forms: formsOf(d, base, L)
    };
  }

  /* 시트에만 적은 소지품 (제작기 itemOwn) — 12-25 부터 DB 에 같은 이름이 있어도 이쪽이 먼저 */
  const sheetItem = x => (x.itemOwn && x.itemOwn.name && x.itemOwn.name === x.item ? x.itemOwn : null);
  /* 소지품 2 · 3번 칸 (제작기 items2, 10-24 망령): DB → 오리지널(itemOwn) → 시트 사본(effTxt.its2) 순으로 글을 찾는다 */
  function itemsX(d, ET) {
    return (Array.isArray(d.items2) ? d.items2 : []).slice(0, 2).map((x, k) => {
      const n = String((x && x.item) || '');
      if (!n) return { item: '', itemEff: '' };
      const r = (DB().items || {})[n];
      const own = sheetItem(x);
      const et = (ET.its2 || [])[k] || {};
      const eff = brN((own && own.eff) || (r ? r.eff || '' : et.it || ''));
      return Object.assign(
        { item: n, itemEff: eff },
        own || (!r && et.it)
          ? {
              itemOwn: {
                name: n,
                eff,
                auto: String(own ? own.auto || '' : et.itAuto || ''),
                cons: !!(own ? own.cons : et.itCons),
                sock: own ? String(own.sock || '') : ''
              }
            }
          : {}
      );
    });
  }
  /* 폼체인지·메가진화 (제작기 시트 forms): 비운 칸은 원래 값 */
  /* 11-03 감우: 제작기 effSnap 이 폼마다 {ab, pots[], kinds[]} 를 effTxt.forms[k] 에 남긴다(d.forms 와 같은 차례 · pots/kinds 는 f.pots 와 같은 차례) — 제작기에서 새로 만든 특성 · 포텐셜도 글이 비지 않게 DB 보다 먼저 거기서 쓴다 */
  function formsOf(d, base0, L) {
    const EF = (d.effTxt || {}).forms || [];
    const out = (d.forms || [])
      .map((f, k) => [f, EF[k] || null])
      .filter(
        ([f]) =>
          f &&
          (f.name ||
            f.ability ||
            (f.base || []).some(v => v !== '') ||
            (f.pots || []).some(x => x && x.name) ||
            (f.mvs || []).some(x => x && x.to) ||
            f.mvRep ||
            (f.exs || []).some(x => x && x.name) ||
            f.exRep)
      )
      .map(([f, ef]) => {
        const base = Array.from({ length: 6 }, (_, i) => {
          const v = (f.base || [])[i];
          return v === '' || v == null ? base0[i] : nz(v);
        });
        const tko = [f.t1, f.t2].map(x => (x && x !== '-' ? x : '-'));
        const keepT = tko.every(x => x === '-');
        const ab = f.ability || '';
        const abil0 = ab ? (DB().traits || {})[ab] || {} : null;
        const abil = ab ? (ef && ef.ab ? { multi: ef.ab } : abil0) : null;
        return {
          name: f.name || '',
          kind: f.kind || '폼체인지',
          typesKo: keepT ? null : [...tko, '-'],
          types: keepT ? null : [...tko, '-'].map(S().typeEn),
          ability: ab,
          abilityEff: abil ? brN(abil.multi || abil.single || '') : null,
          base,
          image: f.image || '',
          cond: f.cond || '',
          revert: !!f.revert,
          pots: (f.pots || [])
            .map((x, i) => [x, i])
            .filter(([x]) => x && x.name)
            .map(([x, i]) => {
              const row = ((DB().maker || {}).pots || []).find(r => r[1] === x.name);
              const ep = ef ? (ef.pots || [])[i] : '',
                ek = ef ? (ef.kinds || [])[i] : '';
              return Object.assign(
                {
                  slot: +x.slot || 0,
                  name: String(x.name).replace(/『|』/g, ''),
                  kind: ek || (row ? row[0] : ''),
                  eff: brN(x.eff || ep || (row ? row[2] : ''))
                },
                x.auto ? { auto: String(x.auto).slice(0, 1500) } : {}
              );
            }) /* 11-26 폼 포텐셜 구문 */,
          /* 11-14 망령 「폼체인지 때 기술이 바뀌는 케이스 — 변동이 있으면 그쪽 기술이 되게」: 제작기 f.mvs [{from,to}] → 배틀용 기술로 */
          moves: (f.mvs || []).filter(x => x && x.to).map(x => ({ from: String(x.from || ''), mv: move(String(x.to), false) })),
          mvRep: !!f.mvRep /* 11-26 망령 「아예 교체」: 원래 기술은 다 빼고 이 폼 기술만 */,
          /* 11-14 망령 「공용 폼체인지에 전용 넣을 칸」: 이 폼일 때만 생기는 전용 · exRep = 원래 전용은 쓰지 않음 */
          exs: (f.exs || [])
            .filter(x => x && x.name)
            .slice(0, 6)
            .map(x =>
              Object.assign(
                { name: String(x.name).replace(/『|』/g, ''), eff: brN(x.eff || '') },
                x.auto ? { auto: String(x.auto).slice(0, 1500) } : {}
              )
            ),
          exRep: !!f.exRep,
          mk: true /* 12-21 제작기에서 온 폼 표시 — 제작기에서 지우면 방에서도 사라지게 (sheet_ui roomForms) */
        };
      });
    return out.length ? out : null;
  }

  /* 역할 포텐셜(00.x. 역할)에서 역할 이름 */
  function roleOf(d) {
    const P = (DB().maker || {}).pots || [];
    for (const n of d.pots || []) {
      if (!n || isPh(n)) continue;
      const r = P.find(x => x[1] === n);
      if (r && /^00\./.test(r[0]) && n !== '바닐라') return String(n).replace(/『|』/g, '');
    }
    return '';
  }

  /* 트레이너 하나와 그 파티 */
  function party(trDoc, pokeDocs) {
    const tr = trainer(trDoc);
    const byId = new Map(pokeDocs.map(x => [x.id, x]));
    /* 10-23 망령: pids 에 빠진 포켓몬도 그 트레이너 것(tid)이면 뒤에 붙인다 */
    for (const x of pokeDocs) if (x && x.data && x.data.tid === tr.id && !tr.pids.includes(x.id)) tr.pids.push(x.id);
    const mons = tr.pids
      .map(id => byId.get(id))
      .filter(Boolean)
      .map(x => pokemon(x, tr));
    /* 10-30 망령 「감우 학생 웹툴로 점검」: 제작기 프라이드가 「자동」(빈 칸)이면 제작기가 저장 때 남긴 계산값(ptUse.mons[id].pride)을 쓴다 */
    const pu = ((trDoc.data && trDoc.data.data) || trDoc.data || trDoc || {}).ptUse;
    if (pu && pu.mons)
      for (const m of mons) {
        const u = pu.mons[m.id];
        if (!m.pride && u && u.pride) m.pride = String(u.pride).slice(0, 4);
      }
    return { trainer: tr, mons };
  }

  return { trainer, pokemon, move, party, roleOf, formsOf };
})();
