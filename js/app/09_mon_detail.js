  /* ── 조각 09_mon_detail.js — 포켓몬 상세 ── */
  /* ---------- 포켓몬 상세 ---------- */
  /* 상성 칩 묶음 (도감과 같은 꼴) */
  /* 상세 창용 큰 상성판: 약점 · 내성 두 칸, 배율 띠 + 큰 타입 칩 */
  function affHtml(m) {
    const TYPES = [
      'Normal',
      'Fire',
      'Water',
      'Electric',
      'Grass',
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
    ];
    const Bt = window.OM_BATTLE;
    if (!Bt) return '';
    const rows = TYPES.map(t => {
      const e = Bt.effectiveness([t], m, {});
      return [t, e && typeof e === 'object' ? +e.value : +e];
    }).filter(x => x[1] !== 1);
    const grp = list =>
      list
        .map(([v, l, c]) => {
          const ch = rows
            .filter(x => (x[1] >= 8 ? 8 : x[1] > 0 && x[1] <= 0.125 ? 0.125 : x[1]) === v)
            .map(x => typeChip(x[0]))
            .join('');
          return ch ? `<div class="afr ${c}"><i>${l}</i><div class="afc">${ch}</div></div>` : '';
        })
        .join('');
    const W = grp([
        [8, '×8', 'w8'],
        [4, '×4', 'w4'],
        [2, '×2', 'w2']
      ]),
      R = grp([
        [0.5, '×½', 'r2'],
        [0.25, '×¼', 'r4'],
        [0.125, '×⅛', 'r8'],
        [0, '×0', 'r0']
      ]); /* 11-07 망령 「실로넨 얼음 8배가 4배로」: 3타입 8배 · 1/8 묶음 */
    return `<div class="aff"><div class="afcol wk"><div class="afh">약점</div>${W || '<div class="afnone">없음</div>'}</div><div class="afcol rs"><div class="afh">내성 · 무효</div>${R || '<div class="afnone">없음</div>'}</div></div>`;
  }
  function openMon(mid) {
    const b = B();
    const m = (b.mons || {})[mid];
    if (!m) return;
    const tr = (b.trainers || {})[m.tid] || { name: '' };
    const full =
      ST.role === 'gm' ||
      ST.seat === m.tid ||
      !!(
        window.OM_BATTLE_UI &&
        window.OM_BATTLE_UI.canEditMon &&
        window.OM_BATTLE_UI.canEditMon(mid)
      ); /* 10-25: 함께 지시(co · 합치기) 중이면 같이 쓰는 포켓몬도 상세 창 */
    /* 내 것이 아니면 상세 창 대신 도감 — 해석한 만큼만 보인다 (같은 편은 도감 규칙대로 전부) */
    if (!full && window.OM_DEX_UI) {
      /* 11-26 PL 제보 「클릭하면 일루젼이 아닌 모습으로 나온다」: 변장 중이면 변장한 모습의 도감 (battle_ui illuDexOf) */
      const v = window.OM_BATTLE_UI && window.OM_BATTLE_UI.illuDex ? window.OM_BATTLE_UI.illuDex(mid) : { mid };
      if (!v.mid) return toast(`「${v.name}」 — 공개된 도감 없음`);
      return window.OM_DEX_UI.open(v.mid, ST.seat || '_view', false, { asField: !!v.asField });
    }
    const K = S().STATS_KO;
    const pct = m.hp.cur > 0 ? Math.max(1, Math.round((m.hp.cur / m.hp.max) * 100)) : 0;
    const stat6 = `<div class="dxst wide">${m.ranks.map((r, i) => `<div><small>${K[i]}</small><b>${esc(r)}</b>${full ? `<em title="종족치 · 실수치">${m.base[i]} · ${m.stats[i]}</em>` : ''}</div>`).join('')}</div>`;
    const an = (kind, name) =>
      full && name && name !== '-'
        ? ` <button class="btn xs ghost anb" data-an="${esc(kind)}" data-ann="${esc(name)}" title="로그에 출력">📢 출력</button>`
        : '';
    const hpRow = full
      ? `<div class="hpq"><span class="k">HP 조작</span><input type="text" id="hpd" placeholder="숫자 · 1/8" title="숫자 또는 분수(최대 HP 기준)"><button class="btn sm hpdmg" id="hpDmg">대미지</button><button class="btn sm hpheal" id="hpHeal">회복</button><button class="btn sm ghost hpheal2" id="hpFull">전부 회복</button>${(() => {
          const l = m.hp.latest;
          const ok = l != null && +l !== +m.hp.cur;
          return `<button class="btn sm ghost hpundo" id="hpUndo" ${ok ? '' : 'disabled'} title="${ok ? `가장 최근의 피해·회복을 취소 — HP ${m.hp.cur} → ${l} (한 번 더 누르면 다시 적용)` : '되돌릴 피해·회복이 없다'}">↶ 되돌리기${ok ? ` <small>${+l > +m.hp.cur ? '+' : '−'}${Math.abs(l - m.hp.cur)}</small>` : ''}</button>`;
        })()}
  <span class="qs">${['1/16', '1/8', '1/4', '1/3', '1/2'].map(f => `<button class="btn xs" data-hpf="${f}" title="최대 HP 의 ${f} 대미지">−${f}</button>`).join('')}</span><span class="qs qh">${['1/16', '1/8', '1/4', '1/3', '1/2'].map(f => `<button class="btn xs" data-hph="${f}" title="최대 HP 의 ${f} 회복">+${f}</button>`).join('')}</span><span class="sp"></span><button class="btn xs ghost" id="hpWin" title="완화 배율·반동·드레인 계산 창">「HP」 창</button></div>`
      : '';
    const effHtml = (kind, name, fallback) => window.OM_DB_UI.effectHtml(kind, name) || `<span class="small dim">${esc(fallback || '')}</span>`;
    /* 10-21 망령: 시트와 같은 카드 — 포텐셜은 분류 꼬리표 · 「」【】 강조 · ① ② 줄 나눔, 기술은 타입 색 띠 카드 */
    const SH = window.OM_SHEET_UI || {};
    const pf = SH.potFmt || (t => esc(t || ''));
    const pk = SH.potKind || (k => ({ no: '', lab: k || '' }));
    const HUE = SH.POT_HUE || {};
    const potCard = (p, kind) => {
      const k = pk(kind || p.kind);
      const hue = kind === '전용' ? '#ffd84a' : HUE[k.lab] || '#3fc7c0';
      return `<div class="potc${p.ph ? ' ph' : ''}${kind === '전용' ? ' ex' : ''}" style="--ph:${hue}"><div class="poth"><span class="potk">${k.no ? `<em>${esc(k.no)}</em>` : ''}${k.lab ? `<span>${esc(k.lab)}</span>` : ''}</span><b class="potn">${esc(p.name)}${p.ph ? ' <small>(미정)</small>' : ''}</b><span class="sp"></span>${p.ph ? '' : an('pot', p.name)}</div>${p.ph ? '' : `<div class="pote">${pf(String(p.eff || '').replace(/<br\s*\/?>/gi, '\n'))}</div>`}</div>`;
    };
    const tcol = en => {
      try {
        return S().typeColor(en).bg;
      } catch (e) {
        return '#666';
      }
    };
    const ctSpan = mv => {
      const c = contactOf(mv);
      return c === 'O'
        ? '<span class="mvct" title="접촉 기술">접촉</span>'
        : c === 'X'
          ? '<span class="mvct no" title="비접촉 기술">비접촉</span>'
          : '';
    };
    const mvCard = mv => {
      const pr = +mv.prio || 0;
      return `<div class="mvc" style="--tc:${tcol(mv.typeEn)}"><div class="mvh">${typeChip(mv.typeEn)}<b class="mvn">${esc(mv.name)}</b>${mv.half ? '<span class="small muted">½</span>' : ''}${mv.missing ? '<span class="small" style="color:var(--red)">DB 없음</span>' : ''}${mv.adj ? '<span class="mvadj" title="이 포켓몬만 조정한 기술">조정됨</span>' : ''}<span class="sp"></span><span class="mvcat c-${{ 물리: 'p', 특수: 's', 변화: 'x' }[mv.cat] || 'x'}">${esc(mv.cat || '-')}</span>${ctSpan(mv)}</div><div class="mvs"><span><small>위력</small><b>${mv.pow || '-'}</b></span><span><small>명중</small><b>${mv.acc || '필중'}</b></span><span><small>범위</small><b>${esc(mv.range || '-')}</b></span><span class="${pr ? 'hot' : ''}"><small>우선</small><b>${pr > 0 ? '+' + pr : pr}</b></span></div>${mv.eff ? `<div class="mve">${pf(mv.eff)}</div>` : ''}</div>`;
    };
    const pots = (m.pots || []).filter(p => p && p.name);
    const md =
      openModal(`<div class="mhead"><h2>${esc(m.name)} <span class="small muted">상세</span></h2><span class="sp"></span>${window.OM_SHEET_UI && window.OM_SHEET_UI.openCard ? '<button class="btn sm" id="dxCard" title="이 포켓몬을 한 장으로 요약해서 본다 · PNG 저장">한 장 요약</button>' : ''}<button class="btn ghost" data-x>닫기</button></div>
  <div class="dxhead"><div class="dxpic" style="${m.image ? `background-image:url('${cssu(m.image)}')` : ''}"></div>
   <div class="dxinfo"><div class="dxname">${esc(m.name)}<span class="lv">Lv.${m.lv}</span><span class="small muted">${esc(tr.name)}</span><span class="row ${full ? 'dxed' : ''}" ${full ? 'data-ed="types" title="눌러서 타입 바꾸기"' : ''} style="gap:4px;display:inline-flex">${m.types
     .filter(t => t !== '-')
     .map(typeChip)
     .join(
       ''
     )}</span>${full ? `<button class="btn xs ghost" data-ed="types" title="18 타입 단추로 타입 바꾸기">타입 변경</button>${m.typesOrig ? '<button class="btn xs ghost" data-ed="types0" title="원래 타입으로">원래대로</button>' : ''}` : ''}${m.tera && m.tera !== '-' ? `<span class="badge">테라 ${esc(m.tera)}</span>` : ''}${m.role ? `<span class="badge">${esc(m.role)}</span>` : ''}${m.pride ? `<span class="badge">프라이드 ${esc(m.pride)}</span>` : ''}</div>
    <div class="dxhp"><div class="hpbar ${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"><i style="width:${pct}%"></i></div><span class="mono">${full ? m.hp.cur + ' / ' + m.hp.max : pct + '%'}</span></div>
    <div class="dxrow"><span class="k">특성</span><span><b class="${full ? 'dxed' : ''}" ${full ? 'data-ed="ability" title="눌러서 특성 바꾸기"' : ''}>${esc(m.ability || '-')}</b>${m.abilityOrig != null ? `<span class="small dim"> (원래 ${esc(m.abilityOrig || '없음')})</span>` : ''}${full ? `<button class="btn xs ghost" data-ed="ability" title="특성 DB 에서 골라 바꾸기">특성 변경</button>${m.abilityOrig != null ? '<button class="btn xs ghost" data-ed="ability0">원래대로</button>' : ''}` : ''}${an('trait', m.ability)}<div class="dbmini">${effHtml('trait', m.ability, m.abilityEff)}</div></span></div>
    <div class="dxrow"><span class="k">소지품</span><span>${MK_ITEMICON.html(m.item)}<b class="${full ? 'dxed' : ''}" ${full ? 'data-ed="item" title="눌러서 소지품 바꾸기"' : ''}>${esc(m.item || '-')}</b>${full ? `<button class="btn xs ghost" data-ed="item" title="소지품 DB 에서 골라 지니게 하기">착용</button>${m.item ? '<button class="btn xs ghost" data-ed="item0" title="소지품 떼기">떼기</button>' : ''}` : ''}${an('item', m.item)}<div class="dbmini">${effHtml('item', m.item, m.itemEff)}</div></span></div>${(m.items2 || []).map((x, k) => (x && (x.item || full) ? `<div class="dxrow"><span class="k">소지품 ${k + 2}</span><span><b class="${full ? 'dxed' : ''}" ${full ? `data-ed="itemx:${k}" title="눌러서 소지품 ${k + 2} 바꾸기"` : ''}>${esc(x.item || '-')}</b>${full ? `<button class="btn xs ghost" data-ed="itemx:${k}" title="소지품 DB 에서 골라 ${k + 2}번 칸에 지니게 하기">착용</button>${x.item ? `<button class="btn xs ghost" data-ed="itemx0:${k}" title="소지품 ${k + 2} 떼기">떼기</button>` : ''}` : ''}${x.item ? an('item', x.item) : ''}<div class="dbmini">${x.item ? effHtml('item', x.item, x.itemEff) : ''}</div></span></div>` : '')).join('')}${full && (m.items2 || []).length < 2 ? `<div class="dxrow"><span class="k"></span><span><button class="btn xs ghost" data-ed="itemadd" title="소지품 칸을 하나 더 만들고 바로 착용 (지금 배틀의 이 포켓몬만)">+ 소지품 칸</button></span></div>` : ''}
   </div><div class="dxside dxaffs"><div class="k">상성</div>${affHtml(m)}</div></div>
  <div class="dxlow"><div class="dxabil ${full ? 'dxed' : ''}" ${full ? 'data-ed="base" title="눌러서 종족치 바꾸기"' : ''}><div class="k">능력${full ? ' <button class="btn xs ghost" data-ed="base" title="랭크 한 단계씩 ▲▼ 또는 수치 입력">종족치 변경</button>' : ''}</div>${stat6}</div><div class="dxnowc">${(() => {
    const U = window.OM_BATTLE_UI;
    if (U && U.nowEditHtml) return U.nowEditHtml(m, full);
    if (!U || !U.nowParts || !m.entry) return '<div class="k">랭크 · 상태</div><div class="small dim">필드에 나와 있지 않다</div>';
    const P = U.nowParts(m);
    const row = (k, h) => `<div class="dxnow"><div class="k">${k}</div><div class="rks">${h || '<span class="small dim">없음</span>'}</div></div>`;
    return row('랭크 · 배율', P.rank) + row('상태', P.state) + row('효과', P.fx);
  })()}</div></div>
  ${hpRow}
  <div class="sec">기술 <span class="note">${m.moves.length}개</span></div>
  <div class="smvg dxmvg">${m.moves.map(mvCard).join('')}</div>
  ${pots.length ? `<div class="sec">포텐셜 <span class="note">${pots.filter(p => !p.ph).length}</span></div><div class="dxpots dxpc">${pots.map(p => potCard(p)).join('')}</div>` : ''}
  <div class="sec">전용 포텐셜 <span class="note">${esc(m.name)}</span></div>${m.excl || (m.exclX || []).length ? `<div class="dxpots dxpc">${[...(m.excl ? [m.excl] : []), ...(m.exclX || [])].map(p => potCard(p, '전용')).join('')}</div>` : '<div class="small dim" style="padding:4px 2px">전용 포텐셜이 없다</div>'}
  ${full && m.memo ? `<div class="sec">메모</div><div class="pre small muted">${esc(m.memo)}</div>` : ''}`);
    md.classList.add('wide');
    {
      const bc = $('#dxCard', md);
      if (bc) bc.onclick = () => window.OM_SHEET_UI.openCard(m, tr.name);
    }
    if (full && window.OM_BATTLE_UI && window.OM_BATTLE_UI.bindNowEdit) window.OM_BATTLE_UI.bindNowEdit($('.dxnowc', md), mid);
    md.querySelectorAll('[data-ed]').forEach(
      el =>
        (el.onclick = e => {
          e.stopPropagation();
          monChange(mid, el.dataset.ed);
        })
    );
    if (ST.role === 'gm' || full) {
      const amt = v => {
        v = String(v || '').trim();
        const f = v.match(/^(\d+)\s*\/\s*(\d+)$/);
        if (f) return Math.max(1, Math.floor((m.hp.max * +f[1]) / +f[2]));
        return Math.max(0, Math.floor(+v || 0));
      };
      const ap = async (cur, msg) => {
        cur = Math.max(0, Math.min(m.hp.max, cur));
        closeModal();
        const nh = Object.assign({}, m.hp, { cur, latest: m.hp.cur });
        const dl = cur - m.hp.cur;
        if (await set(['battle', 'mons', mid, 'hp'], nh))
          sysLog(
            `【${dl < 0 ? '피해' : '회복'}】 ${m.name} ${dl < 0 ? '−' : '+'}${Math.abs(dl)}  ·  HP ${m.hp.cur} → ${cur}/${m.hp.max}\n${msg}${cur <= 0 ? `\n${m.name}은(는) 쓰러졌다!` : ''}`,
            'battle',
            {
              mid,
              img: m.image || '',
              hp: { name: m.name, prev: m.hp.cur, cur, max: m.hp.max, why: String(msg).replace(/^에게 /, ''), faint: cur <= 0 }
            }
          );
      };
      $('#hpDmg', md).onclick = () => {
        const v = $('#hpd', md).value;
        const d = amt(v);
        if (d) ap(m.hp.cur - d, `에게 ${d} 대미지${/\//.test(v) ? ' (' + v.trim() + ')' : ''}`);
      };
      $('#hpHeal', md).onclick = () => {
        const v = $('#hpd', md).value;
        const d = amt(v);
        if (d) ap(m.hp.cur + d, `${d} 회복${/\//.test(v) ? ' (' + v.trim() + ')' : ''}`);
      };
      $('#hpFull', md).onclick = () => ap(m.hp.max, '전부 회복');
      /* 10-21 망령: 되돌리기 — hp.latest(맵툴 HP_latest)로 가장 최근 피해·회복을 취소. 바꾼 값은 다시 latest 에 두어 한 번 더 누르면 다시 적용 */
      const hu = $('#hpUndo', md);
      if (hu)
        hu.onclick = async () => {
          const cm = ((ST.state.battle || {}).mons || {})[mid] || m;
          const l = cm.hp.latest;
          if (l == null || +l === +cm.hp.cur) return;
          const cur = Math.max(0, Math.min(cm.hp.max, +l)),
            was = +cm.hp.cur,
            mx = cm.hp.max,
            nm = cm.name,
            ent = cm.entry;
          closeModal();
          const nh = Object.assign({}, cm.hp, { cur, latest: was });
          if (await set(['battle', 'mons', mid, 'hp'], nh))
            sysLog(
              `${nm} HP 되돌리기 ${was} → ${cur}/${mx}${was <= 0 && cur > 0 && !ent ? ' · 빈사에서 되돌렸다 (필드에 다시 내려면 「등장」)' : ''}${cur <= 0 ? ' · 빈사!' : ''}`,
              'battle'
            );
        };
      md.querySelectorAll('[data-an]').forEach(
        bt =>
          (bt.onclick = () => {
            if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.action) {
              window.OM_BATTLE_UI.action({ act: 'announce', mid, kind: bt.dataset.an, pot: bt.dataset.ann });
              bt.textContent = '📢 출력됨';
              bt.disabled = true;
            }
          })
      );
      md.querySelectorAll('[data-hpf]').forEach(
        bt =>
          (bt.onclick = () => {
            const f = bt.dataset.hpf;
            ap(m.hp.cur - amt(f), `비례 대미지 ${f} (−${amt(f)})`);
          })
      );
      md.querySelectorAll('[data-hph]').forEach(
        bt =>
          (bt.onclick = () => {
            const f = bt.dataset.hph;
            ap(m.hp.cur + amt(f), `비례 회복 ${f} (+${amt(f)})`);
          })
      );
      const hw = $('#hpWin', md);
      if (hw)
        hw.onclick = () => {
          closeModal();
          if (window.OM_BATTLE_UI && window.OM_BATTLE_UI.openHp) window.OM_BATTLE_UI.openHp(mid);
        };
    }
  }

  /* 배틀 중 포켓몬 바꾸기: 타입 · 종족치 · 특성 · 소지품. 타입·특성은 효과(fx)의 「변경」과 같은 꼴(typesOrig · abilityOrig)로 남겨 효과 칸에서 원래대로 돌릴 수 있다 */
  function openMonEdit(mid, focus) {
    const m = (B().mons || {})[mid];
    if (!m) return;
    const D = window.OM_DB || {};
    const kor = ((D.types || {}).kor || []).filter(x => x !== '-');
    const K = S().STATS_KO;
    const ko = t => (t && t !== '-' ? S().typeKo(t) : '-');
    const tk = [0, 1, 2].map(i => ko(m.types[i]));
    const sel = i => `<select data-et="${i}">${['-', ...kor].map(x => `<option ${tk[i] === x ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
    const md =
      openModal(`<div class="mhead"><h2>${esc(m.name)} <span class="small muted">바꾸기</span></h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
  <div class="small dim" style="margin-bottom:8px">지금 배틀의 이 포켓몬만 바뀐다 (시트는 그대로). 타입·특성은 효과 칸에 「변경」으로 남아 원래대로 돌릴 수 있다.</div>
  <table class="t mved">
   <tr><th>타입</th><td><div class="row">${sel(0)}${sel(1)}${sel(2)}${
     m.typesOrig
       ? `<span class="small dim">원래 ${m.typesOrig
           .filter(t => t !== '-')
           .map(ko)
           .join('/')}</span><button class="btn xs ghost" data-er="types">원래대로</button>`
       : ''
   }</div></td></tr>
   <tr><th>종족치</th><td><div class="row mvbase">${m.base.map((v, i) => `<label class="small">${K[i]}<input type="number" class="n" data-eb="${i}" value="${v}"></label>`).join('')}</div></td></tr>
   <tr><th>특성</th><td><div class="row"><input type="text" id="edAb" list="edAbL" value="${esc(m.ability || '')}" style="flex:1"><button class="btn sm" data-edb="trait">DB</button>${m.abilityOrig != null ? `<span class="small dim">원래 ${esc(m.abilityOrig || '없음')}</span><button class="btn xs ghost" data-er="ability">원래대로</button>` : ''}</div><datalist id="edAbL">${Object.keys(
     D.traits || {}
   )
     .map(n => `<option value="${esc(n)}">`)
     .join('')}</datalist></td></tr>
   <tr><th>소지품</th><td><div class="row"><input type="text" id="edIt" list="edItL" value="${esc(m.item || '')}" style="flex:1"><button class="btn sm" data-edb="item">DB</button><button class="btn xs ghost" id="edItClr">비우기</button></div><datalist id="edItL">${Object.keys(
     D.items || {}
   )
     .map(n => `<option value="${esc(n)}">`)
     .join('')}</datalist></td></tr>
  </table>
  <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn pri" id="edOk">적용</button></div>`);
    const ab = $('#edAb', md),
      it = $('#edIt', md);
    md.querySelectorAll('[data-edb]').forEach(
      bt =>
        (bt.onclick = () => {
          const k = bt.dataset.edb;
          const cur = {
            types: [0, 1, 2].map(i => $(`[data-et="${i}"]`, md).value),
            base: [...md.querySelectorAll('[data-eb]')].map(x => x.value),
            ab: ab.value,
            it: it.value
          };
          /* DB 창이 이 창을 덮으니, 고른 뒤 적던 값 그대로 다시 연다 */
          window.OM_DB_UI.open({
            kind: k,
            sel: k === 'trait' ? ab.value : it.value,
            pick: n => {
              openMonEdit(mid);
              const m2 = $('.modal');
              [0, 1, 2].forEach(i => ($(`[data-et="${i}"]`, m2).value = cur.types[i]));
              m2.querySelectorAll('[data-eb]').forEach((x, i) => (x.value = cur.base[i]));
              $('#edAb', m2).value = k === 'trait' ? n : cur.ab;
              $('#edIt', m2).value = k === 'item' ? n : cur.it;
            }
          });
        })
    );
    $('#edItClr', md).onclick = () => {
      it.value = '';
      it.focus();
    };
    const save = async fn => {
      const m0 = JSON.parse(JSON.stringify(B().mons[mid])),
        x = JSON.parse(JSON.stringify(m0));
      const L = fn(x);
      if (!L.length) {
        closeModal();
        return openMon(mid);
      }
      if (await setDiff(['battle', 'mons', mid], m0, x)) {
        splitLog(m0.name, L, 'battle');
        toast('바꿨다');
      }
      closeModal();
      openMon(mid);
    };
    md.querySelectorAll('[data-er]').forEach(
      bt =>
        (bt.onclick = () =>
          save(x => {
            if (bt.dataset.er === 'types' && x.typesOrig) {
              x.types = x.typesOrig;
              x.typesKo = x.types.map(ko);
              delete x.typesOrig;
              delete x.typesBy;
              return ['타입 원래대로'];
            }
            if (bt.dataset.er === 'ability' && x.abilityOrig != null) {
              if (window.OM_FX && x.ability) window.OM_FX.removeByName(x, x.ability);
              x.ability = x.abilityOrig;
              const a = (D.traits || {})[x.ability] || {};
              x.abilityEff = x.abilityEffOrig != null ? x.abilityEffOrig : String(a.multi || a.single || '').replace(/<br\s*\/?>/gi, '\n');
              delete x.abilityOrig;
              delete x.abilityEffOrig;
              delete x.abilityBy;
              return [`특성 원래대로 「${x.ability || '없음'}」`];
            }
            return [];
          }))
    );
    $('#edOk', md).onclick = () =>
      save(x => {
        const L = [];
        const nt = [0, 1, 2].map(i => {
          const v = $(`[data-et="${i}"]`, md).value;
          return v === '-' ? '-' : S().typeEn(v);
        });
        if (nt.join() !== x.types.slice(0, 3).concat(['-', '-', '-']).slice(0, 3).join()) {
          if (!x.typesOrig) {
            x.typesOrig = x.types.slice();
            x.typesBy = '직접 변경';
          }
          x.types = nt;
          x.typesKo = nt.map(ko);
          if (x.typesOrig.join() === nt.join()) {
            delete x.typesOrig;
            delete x.typesBy;
          }
          L.push(
            '타입 → ' +
              (nt
                .filter(t => t !== '-')
                .map(ko)
                .join('/') || '없음')
          );
        }
        const nb = [...md.querySelectorAll('[data-eb]')].map(e => Math.max(1, +e.value || 0));
        if (nb.join() !== x.base.join()) {
          const full = x.hp.cur >= x.hp.max,
            oldMax = x.hp.max;
          x.base = nb;
          x.ranks = nb.map(S().gradeOf);
          x.stats = S().statsOf(nb, x.iv, x.ev, x.lv);
          {
            const raw = x.stats.slice();
            (x.statCp || []).forEach((j, i) => {
              if (j != null && j !== '' && i > 0) x.stats[i] = raw[+j];
            });
            (x.statAdd || []).forEach((v, i) => {
              if (+v) x.stats[i] = Math.max(1, x.stats[i] + +v);
            });
          }
          delete x.statsOrig;
          x.hp.max = x.stats[0];
          x.hp.cur = x.hp.cur <= 0 ? 0 : full ? x.hp.max : Math.max(1, Math.min(x.hp.max, x.hp.cur + x.hp.max - oldMax));
          L.push('종족치 → ' + nb.join('/'));
        }
        const na = ab.value.trim();
        if (na !== (x.ability || '')) {
          const FX = window.OM_FX;
          if (FX && x.ability) FX.removeByName(x, x.ability);
          if (x.abilityOrig == null) {
            x.abilityOrig = x.ability || '';
            x.abilityEffOrig = x.abilityEff || '';
            x.abilityBy = '직접 변경';
          }
          x.ability = na;
          const a = (D.traits || {})[na] || {};
          x.abilityEff = String(a.multi || a.single || '').replace(/<br\s*\/?>/gi, '\n');
          if (x.abilityOrig === na) {
            if (x.abilityEffOrig != null) x.abilityEff = x.abilityEffOrig;
            delete x.abilityOrig;
            delete x.abilityEffOrig;
            delete x.abilityBy;
          }
          L.push(`특성 → 「${na || '없음'}」`);
        }
        const ni = it.value.trim();
        if (ni !== (x.item || '')) {
          const FX = window.OM_FX;
          if (FX && x.item) FX.removeByName(x, x.item);
          x.item = ni;
          x.itemEff = String(((D.items || {})[ni] || {}).eff || '');
          L.push(ni ? `소지품 → 「${ni}」` : '소지품 비움');
        }
        return L;
      });
    const f = { types: '[data-et="0"]', base: '[data-eb="0"]', ability: '#edAb', item: '#edIt' }[focus];
    const fe = f && $(f, md);
    if (fe) {
      fe.focus();
      if (fe.select) fe.select();
    }
  }

  /* 배틀 상세의 바꾸기 (망령 10-21): 타입 = 18 타입 단추 창 · 종족치 = 랭크 ▲▼ 창 · 특성 · 소지품 = DB 창. 지금 배틀의 이 포켓몬만 (시트는 그대로).
   타입 · 특성은 효과(fx)의 「변경」과 같은 꼴(typesOrig · abilityOrig)로 남겨 원래대로 돌릴 수 있다 */
  function monChange(mid, kind) {
    const m = (B().mons || {})[mid];
    if (!m) return;
    const D = window.OM_DB || {};
    const P = window.OM_PICK;
    const ko = t => (t && t !== '-' ? S().typeKo(t) : '-');
    const save = async fn => {
      const m0 = JSON.parse(JSON.stringify(B().mons[mid])),
        x = JSON.parse(JSON.stringify(m0));
      const L = fn(x);
      if (L.length && (await setDiff(['battle', 'mons', mid], m0, x))) {
        splitLog(m0.name, L, 'battle');
        toast('바꿨다');
      }
      openMon(mid);
    };
    const setTypes = (x, nt) => {
      if (!x.typesOrig) {
        x.typesOrig = x.types.slice();
        x.typesBy = '직접 변경';
      }
      x.types = nt;
      x.typesKo = nt.map(ko);
      if (x.typesOrig.join() === nt.join()) {
        delete x.typesOrig;
        delete x.typesBy;
      }
      return (
        '타입 → ' +
        (nt
          .filter(t => t !== '-')
          .map(ko)
          .join('/') || '없음')
      );
    };
    const setAb = (x, na) => {
      const FX = window.OM_FX;
      if (FX && x.ability) FX.removeByName(x, x.ability);
      if (x.abilityOrig == null) {
        x.abilityOrig = x.ability || '';
        x.abilityEffOrig = x.abilityEff || '';
        x.abilityBy = '직접 변경';
      }
      x.ability = na;
      const a = (D.traits || {})[na] || {};
      x.abilityEff = String(a.multi || a.single || '').replace(/<br\s*\/?>/gi, '\n');
      if (x.abilityOrig === na) {
        if (x.abilityEffOrig != null) x.abilityEff = x.abilityEffOrig;
        delete x.abilityOrig;
        delete x.abilityEffOrig;
        delete x.abilityBy;
      }
      return `특성 → 「${na || '없음'}」`;
    };
    const setIt = (x, ni) => {
      const FX = window.OM_FX;
      if (FX && x.item) FX.removeByName(x, x.item);
      x.item = ni;
      x.itemEff = String(((D.items || {})[ni] || {}).eff || '');
      return ni ? `소지품 → 「${ni}」` : '소지품 뗌';
    };
    /* 11-05 망령 「소지품 2 이상부터 떼기 버튼 없어?」: 2 · 3번 칸도 착용 · 떼기 (칸 자체는 그대로 둔다 · 칸 더하기 · 없애기는 상태 창) */
    /* 11-06 망령 「배틀 중 상세 창에서 소지품 칸 추가」: 2 · 3번 칸을 새로 만들며 바로 착용 (배틀 사본만 · 시트는 그대로) */
    if (kind === 'itemadd') {
      if ((m.items2 || []).length >= 2) return toast('소지품 칸은 3칸까지');
      return window.OM_DB_UI.open({
        kind: 'item',
        sel: '',
        pick: n =>
          !n || !itemOk(m, n)
            ? null
            : save(x => {
                x.items2 = Array.isArray(x.items2) ? x.items2.slice() : [];
                if (x.items2.length >= 2) return [];
                x.items2.push({ item: n, itemEff: String(((D.items || {})[n] || {}).eff || '') });
                return [`소지품 ${x.items2.length + 1} 칸 추가 → 「${n}」`];
              })
      });
    }
    {
      const mx = /^itemx(0?):(\d+)$/.exec(kind);
      if (mx) {
        const k = +mx[2];
        const cur = ((m.items2 || [])[k] || {}).item || '';
        const setX = (x, ni) => {
          const FX = window.OM_FX;
          x.items2 = Array.isArray(x.items2) ? x.items2 : [];
          const o = x.items2[k] || {};
          if (FX && o.item) FX.removeByName(x, o.item);
          x.items2[k] = { item: ni, itemEff: String(((D.items || {})[ni] || {}).eff || '') };
          return ni ? `소지품 ${k + 2} → 「${ni}」` : `소지품 ${k + 2} 「${o.item}」 뗌`;
        };
        if (mx[1]) {
          if (!cur || !confirm(`「${cur}」을(를) 뗄까?`)) return;
          return save(x => (((x.items2 || [])[k] || {}).item ? [setX(x, '')] : []));
        }
        return window.OM_DB_UI.open({
          kind: 'item',
          sel: cur,
          pick: n => (n !== cur && !itemOk(m, n) ? null : save(x => (n === (((x.items2 || [])[k] || {}).item || '') ? [] : [setX(x, n)])))
        });
      }
    }
    if (!P) return openMonEdit(mid, kind);
    switch (kind) {
      case 'types':
        return P.types(
          m.types,
          {
            title: m.name + ' — 타입 변경',
            orig: m.typesOrig,
            note: '지금 배틀의 이 포켓몬만 바뀐다 (시트는 그대로). 효과 칸에 「변경」으로 남는다.'
          },
          nt => save(x => (nt.join() === x.types.slice(0, 3).concat(['-', '-', '-']).slice(0, 3).join() ? [] : [setTypes(x, nt)]))
        );
      case 'types0':
        return save(x => {
          if (!x.typesOrig) return [];
          x.types = x.typesOrig;
          x.typesKo = x.types.map(ko);
          delete x.typesOrig;
          delete x.typesBy;
          return ['타입 원래대로'];
        });
      case 'base':
        return P.base(
          m.base,
          {
            title: m.name + ' — 종족치 변경',
            orig: m.baseOrig,
            lv: m.lv,
            iv: m.iv,
            ev: m.ev,
            note: '지금 배틀의 이 포켓몬만 (시트는 그대로). 최대 HP 가 바뀌면 그 차이만큼 지금 HP 도.'
          },
          nb =>
            save(x => {
              if (nb.join() === x.base.join()) return [];
              const full = x.hp.cur >= x.hp.max,
                oldMax = x.hp.max;
              if (!x.baseOrig) x.baseOrig = x.base.slice();
              x.base = nb;
              if (x.baseOrig.join() === nb.join()) delete x.baseOrig;
              x.ranks = nb.map(S().gradeOf);
              x.stats = S().statsOf(nb, x.iv, x.ev, x.lv);
              {
                const raw = x.stats.slice();
                (x.statCp || []).forEach((j, i) => {
                  if (j != null && j !== '' && i > 0) x.stats[i] = raw[+j];
                });
                (x.statAdd || []).forEach((v, i) => {
                  if (+v) x.stats[i] = Math.max(1, x.stats[i] + +v);
                });
              }
              delete x.statsOrig;
              x.hp.max = x.stats[0];
              x.hp.cur = x.hp.cur <= 0 ? 0 : full ? x.hp.max : Math.max(1, Math.min(x.hp.max, x.hp.cur + x.hp.max - oldMax));
              return ['종족치 → ' + nb.join('/')];
            })
        );
      case 'ability':
        return window.OM_DB_UI.open({ kind: 'trait', sel: m.ability || '', pick: n => save(x => (n === (x.ability || '') ? [] : [setAb(x, n)])) });
      case 'ability0':
        return save(x => {
          if (x.abilityOrig == null) return [];
          const o = x.abilityOrig;
          setAb(x, o);
          delete x.abilityOrig;
          delete x.abilityBy;
          return [`특성 원래대로 「${o || '없음'}」`];
        });
      case 'item':
        return window.OM_DB_UI.open({
          kind: 'item',
          sel: m.item || '',
          pick: n => (n !== (m.item || '') && !itemOk(m, n) ? null : save(x => (n === (x.item || '') ? [] : [setIt(x, n)])))
        });
      case 'item0':
        if (!confirm(`「${m.item}」을(를) 뗄까?`)) return;
        return save(x => (x.item ? [setIt(x, '')] : []));
      default:
        return openMonEdit(mid, kind);
    }
  }

