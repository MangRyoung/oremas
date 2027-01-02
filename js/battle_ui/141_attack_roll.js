  /* ── 조각 141_attack_roll.js — 공격 창 「굴리기」 (openAttack 에서 떼어 냄) ── */
  /* 12-14 망령 「공격창 1~5 해봐」: openAttack 안의 「굴리기」 처리기를 통째로 옮긴 것 — 동작 그대로. 창이 쥔 값은 AENV(누른 순간의 것) · 도중에 바뀌는 값(RESULT 등)은 ALIVE 로 읽고 쓴다 */
  function attackRoll(AENV) {
    const { atk, mvSel, mtys, md, b, mid, RF, isNG, NG, c, f, UMA, ATKD, rndOf, RM, tyOf, chgList, ALIVE } = AENV;
    let mv = MVS(atk)[+mvSel.value];
    if (!mv) return;
    try {
      if (
        anulAsk(
          atk,
          mv,
          mtys(mv),
          [...md.querySelectorAll('[data-t]:checked')]
            .map(cb => {
              const [sd, ar] = String(cb.dataset.t).split('_');
              return (entered(b, sd) || {})[ar];
            })
            .filter(Boolean),
          () => {
            /* 11-23 실전 방 시험: 고르는 창이 공격 창을 덮어 닫는다 → 같은 기술 · 같은 대상으로 공격 창을 다시 열고 판정을 이어서 누른다 */ const sl =
              [...md.querySelectorAll('[data-t]:checked')].map(cb => cb.dataset.t);
            const mi = +mvSel.value;
            openAttack(mid, { mvIdx: mi, targets: sl, preT: 1 });
            setTimeout(() => {
              try {
                const m2 = document.querySelector('#aroll');
                if (m2 && !m2.disabled) m2.click();
              } catch (_) {}
            }, 700);
          }
        )
      )
        return;
    } catch (e) {
      console.warn('anulAsk', e);
    }
    if (!RF && sealed(atk, mv)) {
      if (!ctx().mgr) {
        A().toast('「봉인」 — 이 기술은 내보낼 수 없다');
        return;
      }
      A().toast('「봉인」된 기술 — GM 이라 판정은 한다 (바로잡을 때만)');
    }
    if (!RF && taunted(atk, mv)) {
      if (!ctx().mgr) {
        A().toast('「도발」 — 변화기는 내보낼 수 없다');
        return;
      }
      A().toast('「도발」 중 변화기 — GM 이라 판정은 한다 (도발 턴은 줄지 않는다)');
    }
    if (!RF) {
      const w = mvBan(atk, mv);
      if (w) {
        if (!ctx().mgr) {
          A().toast(w);
          return;
        }
        A().toast(w + ' — GM 이라 판정은 한다');
      }
    }
    if (!RF) {
      const w = mvSoft(atk, mv);
      if (w) A().toast(w);
    }
    if (isNG(mv) && !NG) {
      A().toast(`나무열매를 지니고 있지 않아 「${mv.name}」는 실패한다`);
      A().sysLog(
        `【공격】 ${atk.name} 『${mv.name}』 — ${IT(atk) ? '「' + IT(atk) + '」는 이 기술에 쓸 수 없는 소지품이라' : '나무열매를 지니고 있지 않아'} 실패했다`,
        'battle',
        { mid, img: atk.image || '' }
      );
      A().closeModal();
      return;
    }
    {
      const FI = OI() && OI().moveKind && OI().moveKind(mv) === 'fling' ? OI().flingInfo(atk) : null;
      if (FI && !FI.ok) {
        A().toast(`${FI.why} 「${mv.name}」는 실패한다`);
        A().sysLog(`【공격】 ${atk.name} 『${mv.name}』 — ${FI.why} 실패했다`, 'battle', { mid, img: atk.image || '' });
        A().closeModal();
        return;
      }
    } /* 11-06 내던지기: 빈손 · 못 던지는 소지품 · 서투름 · 금제 */
    {
      const PP = plPartner(b, atk, mv);
      if (
        PP &&
        confirm(
          `아군 ${PP.m.name}이(가) 「${PP.mv}」를 골라 두었다 — 합체한다?\n\n확인: ${atk.name}은(는) 기다리고(공격 없음) ${PP.m.name}의 차례를 바로 다음으로 당긴다\n취소: 따로 공격한다`
        )
      ) {
        const O = (b.order || []).slice();
        const cur = +b.orderIdx || 0;
        const ai = O.findIndex(o => o.mid === atk.id);
        const at = ai >= 0 ? ai : cur;
        const it = PP.oi >= 0 ? O.splice(PP.oi, 1)[0] : null;
        if (it) O.splice(at + 1, 0, it);
        const ops = [[['battle', 'pledgeW'], { turn: +b.turn || 0, side: atk.side, mv: plNm(mv), by: atk.id, for: PP.m.id }]];
        if (it && O.length) ops.push([['battle', 'order'], O]);
        A().closeModal();
        A()
          .setMany(ops)
          .then(() =>
            A().sysLog(
              `【공격】 ${atk.name} 『${mv.name}』 — ${PP.m.name}의 기술을 기다리고 있다 (합체 · ${PP.m.name}의 차례를 바로 다음으로)`,
              'battle',
              { mid, img: atk.image || '' }
            )
          );
        return;
      }
    } /* 11-07 맹세 합체: 첫 번째 */
    {
      const TD = tdeclOf(b, atk);
      if (
        TD &&
        TD.mv &&
        mvNameEq(TD.mv, mv.name) &&
        !(
          ctx().mgr &&
          confirm(
            `『${TD.src || '고유'}』 — 「${mv.name}」은(는) 「타임」으로 선언된 기술이라 실패한다.\n\n확인: 그래도 굴린다 (GM 판정)\n취소: 실패로 끝낸다`
          )
        )
      ) {
        A().toast(`선언된 기술 「${mv.name}」 — 실패한다`);
        A().sysLog(`【공격】 ${atk.name} 『${mv.name}』 — 『${TD.src || '고유'}』(으)로 선언된 기술이라 실패했다`, 'battle', {
          mid,
          img: atk.image || ''
        });
        A().closeModal();
        return;
      }
    } /* 11-24 아스트라이아 고유 ② 기술 선언 */
    if (/「날씨」가 전개되어 있지 않으면 실패/.test(String(mv.eff || '')) && !String((fieldOf(b).weather || {}).type || '')) {
      A().toast(`「날씨」가 없어 「${mv.name}」는 실패한다`);
      A().sysLog(`【공격】 ${atk.name} 『${mv.name}』 — 「날씨」가 전개되어 있지 않아 실패했다`, 'battle', { mid, img: atk.image || '' });
      A().closeModal();
      return;
    } /* 11-07 천지를먹기 */
    const keepCK =
      ALIVE.ACCKEEP && ALIVE.RESULT && ALIVE.RESULT.checkOnly ? { checkOnly: ALIVE.RESULT.checkOnly, lines: ALIVE.RESULT.lines || [] } : null;
    ALIVE.RESULT = null;
    SECADJ = { add: +($('#asecadd', md) || {}).value || 0, sure: !!($('#asecsure', md) || {}).checked };
    /* 행동 판정: 상태 변화로 못 움직이면 여기서 끝. 적용하면 상태 변화(잠듦 남은 턴·얼음 해제 등)와 로그만 남는다 */
    if (keepCK) ALIVE.RESULT = keepCK;
    if (
      !RF &&
      !ALIVE.ACCKEEP &&
      $('#achk', md).checked &&
      F() &&
      ['Flinch', 'Sleep', 'Paralysis', 'Freeze', 'Attract', 'Confusion'].some(k => (atk.states || {})[k] && k !== ALIVE.opt.skipSt)
    ) {
      const am = JSON.parse(JSON.stringify(atk));
      const r = F().actionCheck(am, {
        skip: ALIVE.opt.skipSt ? [ALIVE.opt.skipSt] : [],
        keep: keepSt(atk),
        sleepOk: /^\s*「\s*잠듦\s*」\s*상태일\s*때/.test(String((mv && mv.eff) || ''))
      });
      if (!r.ok) {
        let self = 0;
        if (r.selfHit) {
          const h = barrierHurt(am, F().confusionHit(am));
          self = h.d;
          r.lines.push(`${am.name} 자작 대미지 −${self}${h.stop} → HP ${am.hp.cur}/${am.hp.max}${am.hp.cur <= 0 ? ' 빈사!' : ''}${h.broke}`);
        }
        ALIVE.RESULT = { check: am, lines: r.lines, mv };
        const rT = s3tid(b, atk);
        const rc = ['Paralysis', 'Confusion'].includes(r.by) ? s3card(c, rT, '행동다시') : null;
        $('#ares', md).innerHTML =
          `<div class="card" style="border-color:var(--red)"><b>행동 실패</b><div class="small" style="white-space:pre-wrap;margin-top:4px">${esc(r.lines.join('\n'))}</div>${rc ? `<div class="row" style="margin-top:6px"><button class="btn sm pri" id="a3rise">🗝 「${esc(rc.n)}」 — 마비 · 혼란 판정 다시</button></div>` : ''}</div>`;
        $('#aapply', md).disabled = false;
        {
          const bt = $('#a3rise', md);
          if (bt)
            bt.onclick = async () => {
              bt.disabled = true;
              await s3use(rT, `${atk.name} 행동 판정 다시`);
              A().sysLog(
                `【은열쇠】 ${(((A().ST.state.roster || {}).trainers || {})[rT] || {}).name || ''} 『${rc.n}』 — ${atk.name} 행동 판정 다시`,
                'battle'
              );
              clickIn(md, '#aroll');
            };
        }
        aSum(md, `<em>행동 실패</em> ${esc(String(r.lines[0] || '').slice(0, 40))}`);
        aScroll(md);
        return;
      }
      ALIVE.RESULT = { checkOnly: am, lines: r.lines };
      if (r.lines.length) $('#ares', md).innerHTML = `<div class="small dim" style="white-space:pre-wrap">${esc(r.lines.join('\n'))}</div>`;
    }
    const targets = [...md.querySelectorAll('[data-t]:checked')].map(cb => cb.dataset.t);
    if (!targets.length) return A().toast('대상을 골라 줘');
    let BCN = '';
    {
      const [sd0, ar0] = String(targets[0] || '').split('_');
      const d0 = (entered(b, sd0) || {})[ar0];
      const CF = catFix(md, atk, d0, mv);
      BCN = CF.note;
      mv = CF.mv;
    } /* 11-11 셸암즈 꼴: 첫 대상 기준으로 한 번 고른다 */
    /* 11-09 감우 55: 기술 효과 글의 실패 조건 — 나온 뒤 첫 기술 · 이번 턴 공격을 받음 · 대상이 공격하지 않음 · 대상보다 늦음 · 「타입 : X」 이외 (GM 은 그래도 굴릴 수 있다) */
    {
      const au = moveAuto(mv) || {};
      const T = +b.turn || 0;
      const d0 = (() => {
        const [sd, ar] = String(targets[0] || '').split('_');
        return (entered(b, sd) || {})[ar] || null;
      })();
      let why = '';
      if (RF) {
      } else if (au.firstOnly && atk.lastMove && !nofailOk(atk, mv, d0)) why = '필드에 나와 처음 내보낸 기술이 아니라';
      else if (au.failHit && (+atk.hitT === T || (atk.lastTaken && atk.lastTaken.hit && +atk.lastTaken.turn === T))) why = '이번 턴 공격을 받아';
      else if (au.failNoAtk && d0 && d0 !== atk && !ordAtk(b, d0)) why = `${d0.name}이(가) 공격하지 않아`;
      else if (au.failLate && d0 && d0 !== atk && actedB4(b, d0)) why = `${d0.name}이(가) 먼저 행동해서`;
      /* 11-23 망령 「응」: 「트림」(나무열매를 소모한 상태가 아니면) · 「추월」(대상이 「미래예지」 상태가 아니면)의 실패를 판정 — 구문 「실패무시 기술:X」가 걸려 있으면 넘긴다 */ else if (
        (au.failNoBerry || au.failNoSt) &&
        (() => {
          if (nofailOk(atk, mv, d0)) return false;
          if (au.failNoBerry && !(atk.ateBerry || (atk.itemUsed && /열매$/.test(String(atk.itemUsed.name || '').trim())))) {
            why = '「나무열매」를 소모한 상태가 아니라';
            return true;
          }
          if (au.failNoSt && d0 && d0 !== atk && !(d0.states || {})[au.failNoSt]) {
            why = `${d0.name}이(가) 「${au.failNoStKo || au.failNoSt}」 상태가 아니라`;
            return true;
          }
          return false;
        })()
      ) {
      } else if (au.onlyVs && d0 && !(au.onlyVsL || [au.onlyVs]).some(t => tysOf(d0).includes(t)))
        why = `${d0.name}이(가) 「${(au.onlyVsL || [au.onlyVs]).map(t => S().typeKo(t)).join(' · ')}」 타입이 아니라`;
      /* 11-25 망령 「불꽃특공 화상은 불꽃도 걸려야」: 「반동 : 화상」 기술은 자신이 「화상」이 될 수 없으면 실패 — 기술 글(비고)에 「「타입 : 불꽃」이라도 「화상」」이면 불꽃 타입 면역만 넘긴다 */ else if (
        RCB_RE.test(String(mv.eff || '')) &&
        FX() &&
        FX().canState &&
        (() => {
          const r = FX().canState(atk, 'Burn', atk, rcbFire(mv) ? { fireOk: 1 } : null);
          if (r) {
            why = `${atk.name}이(가) 「화상」 상태가 될 수 없어 (${r.replace(/^\S+\s/, '')})`;
            return true;
          }
          return false;
        })()
      ) {
      } else {
        /* 11-15 망령 「메이링 승률이 실제보다 높다」 → 썬더랜스 「연속 제한 : 실패 확률 증가」가 방어 기술에만 걸려 있었음: 바로 전 턴에 같은 기술을 냈으면 1/3 · 1/9 … , 「확정 실패」면 실패 */ const nc =
          (atk.fx || {}).noConsec;
        const ncOk = nc && +nc.t === T && (!(nc.mv || []).length || nc.mv.includes(mv.name)) && (!nc.ally || !d0 || d0 === atk || sameT(d0, atk));
        /* 11-18 쌀공주의 경단: 연속무시 */ const why2 = ncOk ? '' : consecFail(atk, mv, T);
        if (why2) why = why2;
      }
      if (why && !(ctx().mgr && confirm(`${why} 「${mv.name}」 — 실패한다.\n\n확인: 그래도 굴린다 (GM 판정)\n취소: 실패로 끝낸다`))) {
        A().toast(`${why} 「${mv.name}」 — 실패한다`);
        A().sysLog(`【공격】 ${atk.name} 『${mv.name}』 — ${why} 실패했다`, 'battle', { mid, img: atk.image || '' });
        A().closeModal();
        return;
      }
    }
    /* 10-26 망령: 「기술 방어」(방어 · 판별 · 니들가드 …) — 성공하면 턴 종료까지 상대 기술을 막는다. 「연속 제한 (방어)」: 바로 전 턴에 성공했으면 1/3, 1/9 … */
    const PROT = protMove(mv);
    let PR = null;
    if (PROT) {
      const t0 = +b.turn || 0;
      const k = atk.protectLast === t0 - 1 ? +atk.protectN || 0 : 0;
      const ch = Math.pow(1 / 3, k);
      const rl = Math.random();
      PR = { ok: rl < ch, chance: Math.round(ch * 1000) / 10, k, atkOnly: protAtkOnly(mv) };
    }
    const PBY = protBypass(mv);
    const NXD = targets.map(k => tgtMon(b, k));
    const NXQ = nextQ(mv, NXD);
    const NX = !RF && FX() && FX().nextOf ? FX().nextOf(atk, NXQ) : [];
    const g = id => $('#' + id, md);
    const n = id => +g(id).value;
    const ck = id => g(id).checked;
    const moveTypes = mtys(mv);
    SECX = spL(atk, 'secx')
      .filter(e => spHit(e, mv, moveTypes) && !e.mode && !(FX() && FX().hasCond && FX().hasCond(Object.assign({}, e, { types: [], tg: [] }))))
      .reduce((a, e) => a * (+e.v || 1), 1);
    SECXM = {};
    const atkTypes = proteanTys(atk, mv, mtys(mv)) || (atk.teraActive && atk.teraEn !== '-' ? [...atk.types, atk.teraEn] : atk.types);
    const res = [];
    const multiTarget = targets.length > 1;
    const SPW = specialPowFor(mv.name, atk);
    /* 12-21 망령 「전파잭 같이 특정 타입일 때 명중률 바뀌는 것들」: accIs = 내보내는 쪽이 그 타입이면 그 명중 (제작기 moveauto) */
    /* 12-21 망령 「일격기는 내보내는 쪽 기준」: accNot(「타입 : X」가 아니라면 명중 N)도 맞는 쪽이 아니라 내보내는 쪽 타입으로 */
    const ACCX = () => {
      const au = moveAuto(mv);
      if (au && au.accIs && atkTypes.includes(au.accIs.ty)) return au.accIs.acc;
      return au && au.accNot && !atkTypes.includes(au.accNot.ty) ? au.accNot.acc : mv.acc;
    };
    const MAU0 = MA() && MA().forUser(moveAuto(mv), atkTypes),
      MAU1 =
        MA() && MA().auto(MAU0)
          ? MAU0
          : null; /* 11-22 망령 카밀라 특성 『흡정』 「자신의 「단일기」에 「드레인 : 1/2」의 추가 효과를 부여한다」: 특성 · 포텐셜 글에 그 꼴이 있으면 「단일기」(범위 1체 · 변화 아님)에 드레인을 붙인다 — 기술에 이미 드레인이 있으면 그대로 */
    const MAU2 = (() => {
      if (mv.cat === '변화' || String(mv.range || '') !== '1체' || (MAU1 && MAU1.drain)) return MAU1;
      const SRC = [[atk.ability, abTxt(atk)], ...(atk.pots || []).map(p => [p && p.name, p && p.eff])];
      for (const [nm, tx] of SRC) {
        const mm = String(tx || '').match(
          /자신의\s*「\s*단일기\s*」\s*에\s*「\s*드레인\s*[:：]\s*(\d+\s*\/\s*\d+)\s*」\s*의?\s*추가\s*효과를\s*부여/
        );
        if (mm)
          return Object.assign({ groups: [], notes: [], src: 'grant' }, MAU1 || {}, {
            drain: mm[1].replace(/\s/g, ''),
            drainBy: String(nm || '').replace(/[『』]/g, '')
          });
      }
      return MAU1;
    })();
    const MAU = drainUp(
      atk,
      mv,
      MAU2,
      targets,
      b
    ); /* 11-26 376 「X」의 「드레인」을 강화(a/b→c/d) */ /* 변칙 위력 기술: 대상마다 위력 자동 (매그니튜드 같은 무작위는 한 번만 굴림) */
    /* 11-04 망령 (관사 · 도모에 『활솜씨』): 「N할로 자신의 기술이 필중한다」 특성 · 포텐셜은 굴릴 때 한 번 굴려 필중으로 */
    let abSure = false,
      abNote = '';
    if (mv.cat !== '변화' && !ck('asure')) {
      const SRC = [[atk.ability, abTxt(atk)], ...(atk.pots || []).map(p => [p && p.name, p && p.eff])];
      for (const [nm, tx] of SRC) {
        const mm = String(tx || '').match(/(\d+)할(?:의 확률)?로\s*자신의\s*기술이\s*필중/);
        if (!mm) continue;
        const N = +mm[1];
        const r0 = 1 + Math.floor(Math.random() * 10);
        abSure = r0 <= N;
        abNote = `『${nm || '특성'}』 ${N}할 필중 — 굴림 ${r0}/${N} ${abSure ? '발동! 이번 기술은 필중' : '불발'}`;
        break;
      }
    }
    let MCLU = false;
    /* 12-14 망령 「인자 28개 — 마저 하고」: 대상을 하나씩 굴리는 동안 바뀌지 않는 값은 rollCtx 한 묶음으로 건넨다(대상 자리 · 깃발만 따로) */
    const rollCtx = {
      ALIVE,
      res,
      b,
      atk,
      mv,
      g,
      abSure,
      ck,
      md,
      RF,
      moveTypes,
      multiTarget,
      n,
      f,
      atkTypes,
      mtys,
      PBY,
      ACCX,
      BCN,
      UMA,
      SPW,
      MAU,
      ATKD,
      rndOf,
      RM,
      tyOf
    };
    for (const slot of targets)
      MCLU = atkRollTarget(rollCtx, slot, MCLU); /* 11-04 망령 (관사): 상성 ×0 으로 안 맞은 대상(비행에게 땅고르기)에게는 부가효과도 없다 */
    const anyHit = res.some(r => r.acc.hit);
    const once =
      ALIVE.ACCWAS && anyHit
        ? ALIVE.ACCWAS.once
        : MAU
          ? MAU.groups.filter(g => g.who !== 'target' && (anyHit || g.when === 'use')).map(g => rollGroup(atk, null, g))
          : [];
    /* 10-22 망령: 행동 판정을 통과했으면(혼란 · 마비 …) 그 결과(남은 턴)를 「적용」 때까지 들고 간다 — 예전엔 여기서 덮어써서 혼란 턴이 안 줄었다 */
    const CK = ALIVE.RESULT && ALIVE.RESULT.checkOnly ? ALIVE.RESULT : null;
    ALIVE.RESULT = {
      mv,
      targets: res,
      moveTypes,
      auto: MAU || (res.some(r => (r.sec || []).some(x => x && x.g && x.ok)) ? { groups: [], notes: [], src: 'secx' } : null),
      /* 11-09 감우 55 방 시험: 기술 자동화가 없는 기술(총애)도 부여된 추가 효과(매료실 「10할 : 헤롱헤롱」)는 적용 때 건다 */ micle: MCLU,
      once,
      checkOnly: CK ? CK.checkOnly : null,
      lines: CK ? CK.lines : [],
      abNote,
      protect: PR,
      bypass: PBY,
      nextKeys: (!RF && FX() && FX().nextAll ? FX().nextAll(atk) : NX).map(e => e.key),
      nextHit: NX.map(e => e.key),
      nextU: NX.some(e => e.uturn)
    };
    atkRollLog({ res, c, md, atk, b, mid, mv, ALIVE, RF, rndOf, g, PR, once });
    const agRow = (x, key, who) =>
      x.g && x.ok
        ? `<label class="small agr"><input type="checkbox" data-ag="${key}" checked> ${who ? esc(who) + ' · ' : ''}${esc(x.line)}</label>`
        : `<div class="small" style="color:${x.ok ? 'var(--ok)' : 'var(--mute)'}">${who ? esc(who) + ' · ' : ''}${esc(x.line)}</div>`;
    const extra = MAU
      ? [
          ...(MAU.recoil
            ? [
                `반동 ${MAU.recoil.basis === 'max' ? '최대 HP' : '가한 대미지'} ${MAU.recoil.frac}${MAU.recoil.when === 'miss' ? ' (모두 빗나갔을 때)' : ''}${MAU.recoil.hard ? ' · 무시 불가' : ''}`
              ]
            : []),
          ...(MAU.drain ? [`드레인 ${MAU.drain}${MAU.drainBy ? ' · 『' + MAU.drainBy + '』' : ''}`] : []),
          ...(MAU.selfFaint ? ['사용 후 자신 빈사'] : []),
          ...(MAU.forceSwitch ? ['맞은 대상 강제 교대 (흡반·뿌리박기 등은 막힘)'] : []),
          ...(MAU.selfSwitch ? [MAU.selfSwitch === 'batton' ? '배턴터치로 교대' : '명중 후 임의 교대'] : [])
        ]
      : [];
    const nxNote =
      NX.some(e => e.uturn) && !(MAU && MAU.selfSwitch)
        ? '<div class="small" style="color:var(--ok)">「다음 기술」 유턴 — 명중하면 교대할 포켓몬을 고른다</div>'
        : '';
    /* 10-27 제보: 자동으로 들어간 보정(타입 위력 강화 · 피해 완화 · 소지품 · 날씨 …)이 잘 안 보였다 — 결과 위에 「적용된 보정」 카드 + 굴린 사람에게 나만 보는 로그로 */
    const aplGlob = chgList().map(x => x.t);
    const aplPer = res.map(r => ({
      n: V(c, r.def).name,
      hit: r.acc.hit,
      L: [
        ...((r.mods && r.mods.names) || []).map(x => x.txt),
        ...(r.eff ? ['상성 ×' + r.eff.value] : []),
        ...(r.stab ? ['자속 ×' + (ck('aadapt') ? 2 : 1.5)] : [])
      ]
    }));
    const aplHtml = `<div class="card aapl" style="margin:0 0 6px;padding:6px 10px;border-color:var(--yel2)"><b class="small" style="color:var(--yel2)">적용된 보정</b><label class="small dim" style="float:right;cursor:pointer" title="이 브라우저에만 — 끄면 【보정】 줄을 채팅에 남기지 않는다"><input type="checkbox" data-aplog ${APLOG() ? 'checked' : ''}> 나만 보는 로그에 남기기</label><div class="small"><span class="dim">창 전체</span> ${aplGlob.length ? aplGlob.map(t => `<span class="chip chg" style="cursor:default">${esc(t)}</span>`).join(' ') : '<span class="dim">기본값 그대로</span>'}</div>${aplPer.map(p => `<div class="small"><b>→ ${esc(p.n)}</b> ${p.L.length ? p.L.map(t => `<span class="chip" style="cursor:default">${esc(t)}</span>`).join(' ') : '<span class="dim">없음</span>'}${p.hit ? '' : ' <span class="dim">(빗나감)</span>'}</div>`).join('')}</div>`;
    /* 10-28 망령: 【보정】 줄이 공격마다 쌓여 너무 많다 — 한 줄로, 상성(【공격】 줄에 이미 있음)은 빼고, 남길 보정이 없으면 안 남긴다. 카드의 체크로 끈다 */
    try {
      const per = aplPer
        .filter(p => p.hit)
        .map(p => ({ n: p.n, L: p.L.filter(t => !/^상성 ×/.test(t)) }))
        .filter(p => p.L.length);
      if (APLOG() && (aplGlob.length || per.length))
        A().selfLog(
          `【보정】 ${atk.name} 『${mv.name}』 — ${[...(aplGlob.length ? ['창: ' + aplGlob.join(' · ')] : []), ...per.map(p => `${p.n}: ${p.L.join(' · ')}`)].join(' / ')}`
        );
    } catch (e) {}
    {
      const ar = $('#ares', md);
      if (!ar._apl) {
        ar._apl = 1;
        ar.addEventListener('change', e => {
          if (e.target.matches('[data-aplog]'))
            try {
              localStorage.setItem('om_aplog', e.target.checked ? '1' : '0');
            } catch (x) {}
        });
      }
    }
    $('#ares', md).innerHTML =
      `${aplHtml}${nxNote}${abNote ? `<div class="small" style="color:var(--yel2);margin:0 0 6px">${esc(abNote)}</div>` : ''}${PR ? `<div class="card" style="margin:0 0 6px;padding:6px 10px;border-color:${PR.ok ? 'var(--ok)' : 'var(--red)'}"><b>「기술 방어」 ${PR.ok ? '성공' : '실패'}</b> <span class="small dim">${PR.k ? `연속 ${PR.k + 1}번째 — 성공 확률 ${PR.chance}%` : '첫 사용 — 반드시 성공'}</span></div>` : ''}${CK && CK.lines.length ? `<div class="small" style="white-space:pre-wrap;margin:0 0 6px;color:var(--ok)">${esc(CK.lines.join('\n'))}</div>` : ''}${
        res.some(r => (r.sec || []).length) || once.length || extra.length || (MAU0 && MAU0.notes.filter(t => !autoNote(t)).length)
          ? `<div class="card agc" style="margin:0 0 6px;padding:6px 10px"><b class="small">판정 · 부가효과</b> <span class="small dim">${MAU || res.some(r => (r.sec || []).some(x => x && x.g && x.ok)) ? '(체크된 것은 「적용」 때 자동으로 들어간다)' : '(부가효과 발동은 손으로 적용)'}</span>${res.map((r, i) => (r.sec || []).map((x, j) => agRow(x, 't' + i + '_' + j, V(c, r.def).name)).join('')).join('')}${once.map((x, j) => agRow(x, 'o' + j, RF ? ((b.mons || {})[RF.from] || atk).name : atk.name)).join('')}${extra.map((t, j) => `<label class="small agr"><input type="checkbox" data-agx="${j}" checked> ${esc(RF && !/^드레인/.test(t) ? ((b.mons || {})[RF.from] || atk).name : atk.name)} · ${esc(t)}</label>`).join('')}${
              MAU0 && MAU0.notes.filter(t => !autoNote(t)).length
                ? `<div class="small" style="color:var(--yel2);margin-top:3px">손으로: ${MAU0.notes
                    .filter(t => !autoNote(t))
                    .map(t => esc(String(t).replace(/<br\s*\/?>/gi, ' ')))
                    .join(' · ')}</div>`
                : ''
            }</div>`
          : ''
      }<table class="t"><tr><th>대상</th><th>명중</th><th>급소</th><th>대미지(상성 전)</th><th>상성</th><th>보정</th><th>최종</th></tr>${res
        .map(
          (r, i) => `<tr>
    <td class="nw"><div class="row" style="gap:6px;flex-wrap:nowrap"><div class="ti sm" style="${V(c, r.def).image ? `background-image:url('${cssu(V(c, r.def).image)}')` : ''}"></div><div><b>${esc(V(c, r.def).name)}</b><div class="small dim">HP ${r.def.hp.cur}/${r.def.hp.max}</div>${r.mods && r.mods.names.length ? `<div class="small" style="color:var(--yel2)">${r.mods.names.map(x => esc(x.txt)).join('<br>')}</div>` : ''}</div></div></td>
    <td class="nw">${r.acc.sure ? '필중' : (r.acc.hit ? '<b style="color:var(--ok)">명중</b>' : r.acc.refl ? '<b style="color:var(--yel2)">반사</b>' : '<b style="color:var(--red)">빗나감</b>') + `<div class="small dim">${r.acc.note ? esc(r.acc.note) : r.acc.roll + ' / ' + r.acc.target}</div>`}</td>
    <td class="nw crkc">${r.hits.map((h, k) => `<div class="crk1">${r.dmg && r._mv ? `<label class="small crk" title="눌러서 급소를 직접 켜고 끈다"><input type="checkbox" data-crk="${i}.${k}" ${h.v === 2 ? 'checked' : ''}> <b style="color:${h.v === 2 ? 'var(--red)' : 'var(--mute)'}">급소</b>${r.hits.length > 1 ? ' ' + (k + 1) + '타' : ''}</label>` : h.v === 2 ? `<b style="color:var(--red)">급소</b>` : '-'} <span class="small dim mono">${h.cr.roll}/${h.cr.chance}</span></div>`).join('')}</td>
    <td id="dmgc_${i}">${r.dmg ? `<b class="mono">${r.dmg.total}</b> <span class="small dim">(${r.dmg.min}~${r.dmg.max}${r.hits.length > 1 ? ' · ' + r.hits.length + '회' : ''})</span>` : '-'}</td>
    <td>${r.eff ? `<b>×${r.eff.value}</b> <span class="small dim">${esc(S().typeKo(r.eff.type))}${r.stab ? ' · 자속' : ''}</span>` : '-'}</td>
    <td>${r.dmg ? `<label class="small">버텨라/방호 <input type="number" step="0.01" class="n xs" data-guard="${i}" value="${r.guard}"></label> <label class="small">수동 <input type="text" class="n xs" data-manual="${i}" value="1" title="곱셈으로도 적는다 (1.2*1.5 · ×1.5)"></label> <label class="small"><input type="checkbox" data-berry="${i}" ${OI() && OI().resist(r.def, { mt: moveTypes, cat: mv.cat, eff: r.eff.value, multi: multiTarget }) ? 'checked' : ''}> 반감열매</label> <label class="small"><input type="checkbox" data-endure="${i}" ${r.endure ? 'checked' : ''}> 버티기</label>${raidFloor(r.def) ? `<div class="small" style="color:var(--yel)">레이드 배리어 하한 ${raidFloor(r.def)}</div>` : ''}` : ''}</td>
    <td><b class="mono" id="fin_${i}">${r.hp && r.acc.hit ? r.hp.final : 0}</b><div class="small dim" id="aft_${i}">→ ${r.hp && r.acc.hit ? r.hp.after : r.def.hp.cur}</div></td></tr>`
        )
        .join('')}</table>
    <div class="small dim" style="margin-top:4px">${esc(mv.name)} · L${atk.lv} 위력 ${g('apow').value} · ${res[0] && res[0].dmg ? `공격 ${Math.round(res[0].dmg.hits[0] ? res[0].dmg.hits[0].A : 0)} / 방어 ${Math.round(res[0].dmg.hits[0] ? res[0].dmg.hits[0].D : 0)} · M ${res[0].dmg.M}${multiTarget ? ` (전체기 ×0.75 · 대상 ${res.length})` : ''} · 벽 ${res[0].dmg.wall}` : ''}</div>`;
    {
      const ar = $('#ares', md);
      if (ar && res.some(r => illuOf(b, r.def) && !illuTrue(c, r.def))) ar.innerHTML = illuMask(ar.innerHTML, b);
    } /* 11-05 일루젼: 맞은 쪽 보정 글 등에 진짜 이름이 새지 않게 */
    const recompute = () => {
      res.forEach((r, i) => {
        if (!r.dmg) return;
        const gd = md.querySelector(`[data-guard="${i}"]`),
          mn = md.querySelector(`[data-manual="${i}"]`),
          br = md.querySelector(`[data-berry="${i}"]`),
          en = md.querySelector(`[data-endure="${i}"]`);
        r.hp = B().hpDamageHits(r.def, perOf(r.dmg), r.eff.value, {
          ...hsOpt(r.def, mv.cat, r.mods),
          stab: r.stab,
          adaptability: ck('aadapt'),
          expertBelt: ck('abelt'),
          guard: +gd.value || 1,
          guardCrit: (+gd.value || 1) === r.guard ? r.guardCrit : undefined,
          crit: r.hits.map(h => h.v === 2),
          manual: mulOf(mn.value, 1) || 1,
          berryHalf: br.checked,
          endure: en.checked,
          hpFloor: raidFloor(r.def)
        });
        /* 11-04 망령 (관사 보스방): 여기서 고친 버텨라/방호 · 수동 · 반감열매 · 버티기를 받는 쪽 HP 창으로 넘긴다 — 원래 대미지로 깎여 둘이 쓰러진 것 */
        r.guardU = +gd.value || 1;
        r.guardCritU = (+gd.value || 1) === r.guard ? r.guardCrit : +gd.value || 1;
        r.manU = mulOf(mn.value, 1) || 1;
        r.berryU = br.checked;
        r.endU = en.checked;
        $('#fin_' + i, md).textContent = r.acc.hit ? r.hp.final : 0;
        $('#aft_' + i, md).textContent = '→ ' + (r.acc.hit ? r.hp.after : r.def.hp.cur);
      });
    };
    md.querySelectorAll('[data-guard],[data-manual],[data-berry],[data-endure]').forEach(el => el.addEventListener('input', recompute));
    md.querySelectorAll('[data-crk]').forEach(el =>
      el.addEventListener('change', () => {
        const [i, k] = el.dataset.crk.split('.').map(Number);
        const r = res[i];
        if (!r || !r.dmg || !r._mv || !r.hits[k]) return;
        r.hits[k].v = el.checked ? 2 : 1;
        r.hits[k].hand = 1;
        const hv = r.hits.map(h => h.v);
        try {
          r.dmg = B().damage(foulAtk(ATKD(r.def, r._mv), r.def, r._mv), calcDef(atk, r.def, r._mv), r._mv, Object.assign({}, r._opt, { hits: hv }));
          const anyC = hv.includes(2);
          r.dmgAlt = B().damage(
            foulAtk(ATKD(r.def, r._mv), r.def, r._mv),
            calcDef(atk, r.def, r._mv),
            r._mv,
            Object.assign({}, r._opt, { hits: hv.map(v => (v === 0 ? 0 : anyC ? 1 : 2)) })
          );
        } catch (e) {
          return;
        }
        const cc = $('#dmgc_' + i, md);
        if (cc)
          cc.innerHTML = `<b class="mono">${r.dmg.total}</b> <span class="small dim">(${r.dmg.min}~${r.dmg.max}${r.hits.length > 1 ? ' · ' + r.hits.length + '회' : ''}) · 급소 손으로</span>`;
        const lb = el.parentNode.querySelector('b');
        if (lb) lb.style.color = el.checked ? 'var(--red)' : 'var(--mute)';
        recompute();
      })
    );
    atkRollSilverKeys({ res, b, atk, c, md, ALIVE, ATKD, recompute });
    $('#aapply', md).disabled = false;
    /* 11-03 감우 (검토 16): 굴린 뒤 결과 표로 부드럽게 내려가고, 휴대폰은 창 위에 붙는 요약 한 줄(명중 · 급소 · 대미지) */
    aSum(
      md,
      res
        .map(
          r =>
            `<b>${esc(V(c, r.def).name)}</b> ${r.acc.prot ? '막힘' : r.acc.refl ? '<em>반사</em>' : r.acc.sure ? '필중' : r.acc.hit ? '명중' : '<em>빗나감</em>'}${r.acc.hit && r.hits.some(h => h.v === 2) ? ' · <em>급소</em>' : ''}${r.dmg && r.acc.hit ? ` · ${r.hp ? r.hp.final : 0}<small> ×${r.eff.value}</small>` : ''}${noEffect(r) ? ' · 효과 없음' : ''}`
        )
        .join('<span class="asep">|</span>')
    );
    aScroll(md);
  }
  /* 12-27 망령 「비례딜 공격기술이 상성 안 따지고 그대로 박힌다」: 위력이 없는 공격기(비례 · 고정 대미지 · 일격필살 · 되돌려주기)도 상성 ×0 이면 효과가 없다.
    약점 · 반감 배율은 곱하지 않는다(맵툴 hp_damage 와 같게). 지연 공격은 거는 턴이라 보지 않는다 */
  function noPowImmune(mv, auto, effPre) {
    if (mv.cat === '변화' || (auto && auto.delay)) return null;
    return effPre && +effPre.value === 0 ? effPre : null;
  }
  const noEffect = r => !!(r.acc.hit && !r.dmg && r.eff && +r.eff.value === 0);
  /* 대미지 계산이 없는 기술의 로그 꼬리 */
  function noDmgText(mv, r) {
    if (noEffect(r)) return ' · 상성 ×0 — 효과가 없다';
    return mv.cat === '변화' ? ' (변화기)' : '';
  }
  /* 12-28 망령 「집중 상태는 … 없네요」 「예민해지기를 물리 한정으로 바꾸자」: 다음 기술이 반드시 급소에 맞는 상태 표 — [상태 열쇠, 그 분류의 기술만, 이름].
    「예민해지기」 = 물리기 · 「집중」 = 특수기. 친 뒤 턴 종료에 풀리는 것(142 atkApply)도 이 표를 본다 */
  const SURE_CRIT_STATES = [
    ['LaserFocus', '물리', '예민해지기'],
    ['Concentrate', '특수', '집중']
  ];
  /* 12-14 attackRoll 에서 떼어 냄 — 동작 그대로 */
  function atkRollTarget(rollCtx, slot, MCLU) {
    const {
      ALIVE,
      res,
      b,
      atk,
      mv,
      g,
      abSure,
      ck,
      md,
      RF,
      moveTypes,
      multiTarget,
      n,
      f,
      atkTypes,
      mtys,
      PBY,
      ACCX,
      BCN,
      UMA,
      SPW,
      MAU,
      ATKD,
      rndOf,
      RM,
      tyOf
    } = rollCtx;
    if (ALIVE.ACCKEEP && ALIVE.ACCKEEP[slot]) {
      res.push(ALIVE.ACCKEEP[slot]);
      return MCLU;
    }
    /* 11-05 은열쇠 명중 다시: 다른 대상 결과는 그대로 */ const [side, area] = slot.split('_');
    const def = entered(b, side)[area];
    if (!def) return MCLU;
    const AF = atk.flags || {},
      DF = def.flags || {};
    const phys = mv.cat === '물리',
      spec = mv.cat === '특수';
    /* 11-08 20:55 망령 「버텨라 ① 턴 종료 시까지 아군을 「회피율 : 0」 — 자동화 안 돼 있다」 → 「회피 랭크 · 보정 무시」로 (물러나! · 피해라! ② 「그 기술에 대해 회피율 : 0」도 같이 — 필중기로 회피가 막혔을 때) */ const EVA0 =
      def !== atk && (!!DF.endure || (phys && !!DF.dodgePhys) || (spec && !!DF.dodgeSpec));
    /* 11-08 23:4x 망령 「버텨라 자동화 한거 아니었냐? 왜 빗나간거임」(최북 『빙산바람』 7410/6800 빗나감): 『버텨라!』 ① 「회피율 : 0」 → 망령 11-08 「필중이랑은 좀 다르고. 명중률이 반드시 100이 된다에 가까워」: 명중 굴림의 목표를 100% 로 (필중 아님). 「회피 N할」 추가 굴림도 끈다 (망령 「버텨라 중에는 그것도 꺼」). 기술 방어 · 와이드가드 · 무효 · 「맞출 수 없다!」는 그대로 */ const ENDSURE =
      def !== atk && !!DF.endure && !AF.acc0;
    const tySure = (() => {
      const m = String(mv.eff || '').match(/「타입\s*:\s*([^」]+)」(?:이|가)\s*(?:내보내면|사용하면)[^.]*「필중기」/);
      return !!m && tysOf(atk).includes(S().typeEn(m[1].trim()));
    })(); /* 11-05 맹독: 「타입 : 독」이 사용하면 「필중기」 */
    /* 11-08 51-2 ⑯~⑳ · ④ · ⑤ · ⑬: 받는 쪽 상태(록온 · 마음의눈 = 필중 · 반무적 무시, 대검돌격 · 작아지기 = 필중 · 위력 2배, 반무적 = 자동 빗나감) · 미클열매 · 포커스렌즈 · 메트로놈 */
    const DST = def.states || {};
    const LKO = def !== atk && !!(DST.LockOn || DST.Gaze) && (!def.lockFrom || def.lockFrom === atk.id);
    /* 건 포켓몬의 기술만 */ const GRS = def !== atk && !!DST.GlaiveRush;
    const MINI =
      def !== atk &&
      !!DST.Minimize &&
      (/다이브/.test(String(mv.tag || '')) || /「작아지기」/.test(String(mv.eff || ''))); /* 상태 DB: 상대의 「다이브」 기술이 2배 위력으로 필중 */
    const SM =
      def !== atk
        ? (() => {
            const st = (def && def.states) || {};
            const g = (((DB().states || {}).groups || []).find(x => x.l === '반무적') || {}).s || SEMI0;
            return g.find(k => k !== 'Protect' && st[k]) || '';
          })()
        : '';
    /* 11-26 05:51 망령 「방어 관통 — 표기는 되는데 안 뚫린다」: 상태 DB 반무적 묶음에 「방어」(Protect)도 들어 있어 반무적 자동 빗나감(0/0)이 관통보다 먼저 막았다 — 「방어」는 아래 protBlock(관통 · 해제 반영)에만 맡긴다 */ const smKo =
      SM ? stKoU(SM) : '';
    const semiMiss =
      !!SM &&
      !LKO &&
      !noGuard(atk) &&
      !noGuard(def) &&
      !String(mv.eff || '').includes(smKo) &&
      !(SM === 'Fly' && /하늘에\s*(?:떠\s*)?있는\s*대상/.test(String(mv.eff || ''))) &&
      !semiPass(atk, mv, smKo);
    const MCL =
      def !== atk &&
      +mv.acc > 0 &&
      HAS(atk, '미클열매') &&
      atk.hp.cur <= Math.floor(atk.hp.max / 4) &&
      !/일격기/.test(String(mv.eff || '') + String(mv.tag || ''));
    if (MCL) MCLU = true;
    const FCL = def !== atk && +mv.acc > 0 && HAS(atk, '포커스렌즈') && actedB4(b, def);
    const MTR =
      mv.cat !== '변화' && HAS(atk, '메트로놈') && atk.metro && nmMv(atk.metro.name) === nmMv(mv.name)
        ? Math.min(2, Math.round((1 + 0.1 * (+atk.metro.n || 0)) * 100) / 100)
        : 1;
    const SMX = !!SM && !semiMiss && new RegExp('「' + smKo + '」[^.]{0,24}2배의 위력').test(String(mv.eff || ''));
    const XP = (GRS ? 2 : 1) * (MINI ? 2 : 1) * (SMX ? 2 : 1) * MTR; /* 지진 → 구멍 안 · 파도타기 → 물 안 · 회오리 → 하늘 위 = 2배 */
    /* 11-23 글 「(「X」 상태인 상대에게 내보내는) 「기술」이 【필중】 한다」(디케 『아버지의 위광』) */ let txSure = '';
    try {
      const nq = x => String(x || '').replace(/\s/g, '');
      for (const p of potSrc(atk)) {
        {
          const L0 = limOf(p, atk.potUses || {}, atk.potTurn || {});
          if (L0.left !== null && L0.left <= 0) continue;
        }
        /* 11-23 【보급】 · 【N/시】 · 【탈진】을 다 썼으면 안 걸린다 */ for (const q of String((p && p.eff) || '').matchAll(
          /(?:「([^」]+)」\s*상태인\s*상대에게\s*(?:내보내는\s*)?)?「([^」:]+)」(?:이|가)\s*(?:【\s*필중\s*】|필중)\s*(?:한다|된다)/g
        )) {
          if (nq(q[2]) !== nq(mv.name)) continue;
          /* 12-10 「… 때 대상에게 다음 내보내는 「X」가 필중한다」(애니 오클리 『버펄로 빌의 명사수』)는 계기로 거는 「다음 기술」 — 늘 필중이 아니다 */
          if (/다음\s*내보내는\s*$/.test(String(p.eff || '').slice(Math.max(0, q.index - 12), q.index))) continue;
          if (q[1]) {
            const k = FX() && FX().stEn(q[1]);
            if (!k || !(def.states || {})[k]) continue;
          }
          txSure = p.name;
          break;
        }
        if (txSure) break;
      }
    } catch (e) {}
    const sure =
      !!txSure ||
      LKO ||
      GRS ||
      MINI ||
      tySure ||
      abSure ||
      ck('asure') ||
      md.dataset.wsure === '1' ||
      (!RF &&
        (AF.surehit ||
          (phys && AF.hitPhys) ||
          (spec && AF.hitSpec) ||
          !!(
            FX() &&
            FX().nextOf &&
            FX()
              .nextOf(atk, nextQ(mv, [def]))
              .some(e => e.sure)
          ) ||
          (() => {
            try {
              return !!(def !== atk && FX() && FX().attackMods(roleV(atk), roleV(def), moveQuery(atk, def, mv, moveTypes, 1, !multiTarget)).sh);
            } catch (e) {
              return false;
            }
          })()));
    /* 11-23 구문 「필중화」 */ const PCR = {};
    const CQ = (() => {
      try {
        return B().critStage(atk, def, {
          input: n('acrit'),
          order: n('acritord') + orderCrit(atk, def).v + moveCritOf(mv) + keenCritOf(atk) + itemCrit(atk, def) + crAdj(atk, def)
        });
      } catch (e) {
        return 0;
      }
    })();
    const PQ = x => Object.assign(x, { pcr: PCR, crit: CQ, sureMv: x.sureMv || sure });
    /* 11-09 감우 54-B: 판정마다 굴리는 확률(대상 한 명마다 같은 PCR) · 급소 랭크 · 필중기 조건 */ const IG = FX()
      ? iuIgnore(roleV(atk), roleV(def), PQ(moveQuery(atk, def, mv, moveTypes, 1, !multiTarget)))
      : {};
    const sureMv = sure || !+mv.acc;
    /* 10-26 망령 판정: 「필중기」는 『피해라!』『물러나!』로 피할 수 없다 */ const autoMiss =
      (!RF && ((phys && DF.dodgePhys) || (spec && DF.dodgeSpec)) && !sureMv) ||
      AF.acc0; /* 11-23 반사 공격에는 『물러나!』『피해라!』 타이밍이 없다 */
    /* 12-22 『주인의 칙령』도 4식 회피처럼 「필중기」 · 반사 공격은 못 피한다 */
    const edictMiss = !RF && (phys || spec) && !sameT(def, atk) && edictUp(def) && !sureMv;
    /* 사이코필드: 땅 위의 포켓몬은 상대의 선공 기술(우선도 +1 이상)을 받지 않는다 */
    const psyBlock =
      f.terrain.type === '사이코필드' &&
      !sameT(def, atk) &&
      grd(def) &&
      (FX() ? FX().prioOf(atk, mv) : +mv.prio || 0) >= 1; /* 11-07 망령: 우선도 +0.5 같은 소수는 막지 않는다 — +1 이상만 */
    const itImm = OI() && mv.cat !== '변화' ? OI().immune(def, moveTypes) : '';
    /* 11-09 망령 「A·B·E 다 고치기」: 「완화 ×0」 = 효과가 없다 (방탄 · 방진 · 텔레파시 · 조건부 무효) — 상성 · 조건을 보고 명중 판정 전에 막는다 */ let NUL =
      '';
    try {
      if (FX() && FX().nullOf && def !== atk) {
        const e0 =
          mv.cat === '변화'
            ? null
            : B().effectiveness(moveTypes, def, {
                scrappy: scrL(atk, def),
                multiMode: +g('amulti').value,
                atkTypes,
                force: g('aforce').value === '' ? null : +g('aforce').value
              });
        NUL = FX().nullOf(
          roleV(atk),
          roleV(def),
          PQ(Object.assign(moveQuery(atk, def, mv, moveTypes, e0 ? e0.value : 1, !multiTarget), { stab: !!(e0 && e0.stab) }))
        );
      }
    } catch (e) {
      NUL = '';
    }
    /* 11-23 망령 (오렐리오 고유 『성화를 받드는 손』 「【소진】【방호】/아군이 「불꽃」 기술(대미지)을 받으면 무효화하고 「특공 : +1」한다」) */ if (
      !NUL &&
      def !== atk &&
      mv.cat !== '변화'
    ) {
      const an = allyNul(b, def, moveTypes, anulKey(atk, mv));
      if (an) NUL = an.name;
    }
    /* 11-23 망령 「특성 만트라 룬 자동화 되어 있음?」: 룬 = 【방호】/자신의 「타입1」과 같은 기술을 무효화 (변화기 포함 · 같은 편 기술 · 특성 무시는 빼고). 만트라(같은 타입 공격 회피)는 아래 mantraH */ if (
      !NUL &&
      def !== atk &&
      abNm(def) === '룬' &&
      def.hp &&
      def.hp.cur > 0 &&
      !sameT(def, atk, b) &&
      !moldOn(atk, mv, mtys(mv))
    ) {
      const t1 = (tysOf(def) || [])[0];
      if (t1 && t1 !== '-' && (moveTypes || []).includes(t1)) NUL = '룬';
    }
    if (!NUL) NUL = traitNul(b, atk, def, mv, moveTypes);
    /* 와이드가드(「전체기 방어」): 그 진영이 받는 전체기(대상 2체 이상 · 범위가 전체인 기술)를 막는다 — 같은 편 전체기도 */ const wideBlock =
      def !== atk && +(((f.objects || {})[def.side] || {})['와이드가드'] || 0) > 0 && spreadMove(mv, multiTarget);
    /* 11-22 망령 「특성 엔진 처리」: 너럭바위 = 【방호】/아군이 「타입 : 바위」일 때 아군 전체에 대한 「전체기」를 무효화 (그 편 필드에 너럭바위 + 다른 바위 타입 아군) · 프렌드쉽 = 아군에 대한 「전체기」가 반드시 빗나간다 (같은 편끼리 맞는 전체기) */
    const SPRD = spreadMove(mv, multiTarget);
    const rockH =
      def !== atk && SPRD && !moldOn(atk, mv, mtys(mv))
        ? abOnField(b, '너럭바위', def, true).find(h =>
            Object.values(b.mons || {}).some(
              x => x && x.entry && x.hp && x.hp.cur > 0 && x.id !== h.id && sameT(x, h, b) && tysOf(x).includes('Rock')
            )
          )
        : null;
    const friendH = def !== atk && SPRD && sameT(def, atk, b) ? abOnField(b, '프렌드쉽', def, true)[0] : null;
    /* 11-23 망령 「「특성 : 만트라」로 기술을 회피했을 때 … 자동화 안 돼 있어?」: 만트라 = 자신과 같은 타입의 공격을 회피 (기술 타입 중 하나라도 자신의 타입이면 · 변화기 · 특성 무시는 빼고). 회피로 처리하고 적용 때 「특성 : 만트라」 발동 계기(trFire)를 남긴다 */
    /* 11-23 망령 「포켓몬 이름을 직접 지정」(메리 『샴언니의 우애』 「「엘리자 철허스트」에 대한 「지진」이 반드시 빗나간다」): 맞는 쪽 편(자신 포함) 필드 위 포켓몬의 포텐셜 글 */ let nameMissH =
      null;
    try {
      const nq = x => String(x || '').replace(/\s/g, '');
      for (const x of Object.values(b.mons || {})) {
        if (!x || !x.entry || !(x.hp && x.hp.cur > 0) || !sameT(x, def, b)) continue;
        for (const p of potSrc(x)) {
          const q = String((p && p.eff) || '').match(/「([^」:]+)」에\s*대한\s*「([^」:]+)」(?:이|가)\s*반드시\s*빗나간다/);
          /* 이름은 낱말마다 앞부분만 맞아도 (「엘리 철허스트」 = 엘리자 철허스트) */ const nmEq = (w, n) => {
            if (nq(w) === nq(n)) return true;
            const A = String(w).trim().split(/\s+/),
              B2 = String(n).trim().split(/\s+/);
            return A.length === B2.length && A.every((x, i) => x.length >= 2 && B2[i].startsWith(x));
          };
          if (q && nmEq(q[1], def.name) && nq(q[2]) === nq(mv.name)) {
            nameMissH = { name: x.name, pot: p.name };
            break;
          }
        }
        if (nameMissH) break;
      }
    } catch (e) {}
    const mantraH =
      def !== atk &&
      mv.cat !== '변화' &&
      abNm(def) === '만트라' &&
      def.hp &&
      def.hp.cur > 0 &&
      !moldOn(atk, mv, mtys(mv)) &&
      (moveTypes || []).some(t => t && t !== '-' && tysOf(def).includes(t));
    /* 11-24 망령 (묘선공주 『속세를 벗어나다』 「【1/시】【자동】/「특성 : 만트라」가 「따라가때리기」「유턴」 기술에도 발동한다」 · 「효과가 부여된 것도」): 태그 · 효과 글 · 부여(추격 · 다음기술 유턴/추격)로 그런 기술이면 만트라로 회피 — 횟수는 적용 때 깎는다(evPot) */ let mantraX =
      '';
    if (!mantraH && def !== atk && mv.cat !== '변화' && abNm(def) === '만트라' && def.hp && def.hp.cur > 0 && !moldOn(atk, mv, mtys(mv))) {
      try {
        const pp = potSrc(def).find(
          p => p && /「\s*특성\s*:\s*만트라\s*」\s*(?:이|가)[^.\n]*(?:따라가때리기|유턴)[^.\n]*기술에도\s*발동/.test(String(p.eff || ''))
        );
        if (pp) {
          const L = limOf(pp, def.potUses || {}, def.potTurn || {});
          const NXa = (FX() && FX().nextOf ? FX().nextOf(atk, nextQ(mv, [def])) : []) || [];
          if (!(L.left !== null && L.left <= 0) && (isPursuit(mv, atk) || isUturn(mv, atk) || NXa.some(e => e && (e.uturn || e.pursuit))))
            mantraX = String(pp.name || '');
        }
      } catch (e) {}
    }
    /* 11-15 망령 「지원 기술 다 개선」: 트릭가드(「변화기 방어」) = 그 진영이 상대에게서 받는 변화기를 막는다 · 에임가드(「필중기 방어」) = 그 진영이 상대에게서 받는 필중기를 막는다 (둘 다 턴 종료까지) */
    const objOn = k => +(((f.objects || {})[def.side] || {})[k] || 0) > 0;
    /* 12-18 망령 (결정 카드 「적진 · 필드 전체 기술이 방어 · 트릭가드도 뚫게」): 범위 적진 · 필드 전체(fieldMove)는 그 편 · 필드에 거는 기술이라 트릭가드 · 「방어」에 막히지 않는다 */
    const craftyBlock = def !== atk && def.side !== atk.side && mv.cat === '변화' && !fieldMove(mv) && objOn('트릭가드');
    const aimBlock =
      def !== atk && def.side !== atk.side && objOn('에임가드') && (/「필중기」/.test(String(mv.eff || '')) || (mv.cat !== '변화' && !+mv.acc));
    const effPre =
      mv.cat === '변화'
        ? null
        : B().effectiveness(moveTypes, def, {
            scrappy: scrL(atk, def),
            multiMode: +g('amulti').value,
            atkTypes,
            force: g('aforce').value === '' ? null : +g('aforce').value,
            ironBall: HAS(def, '검은철구'),
            ringTarget: HAS(def, '겨냥표적'),
            vsOver: vsOf(atk, def, mv, moveTypes),
            floating: (def.states || {}).MagnetRise || (def.states || {}).Telekinesis || (FX() && FX().floating(def)) || HAS(def, '풍선')
          });
    /* 11-05 망령: 조건부 회피 강화(약점회피 「회피 ×1.1 굉장」) — 상성을 명중 판정 전에 본다 */ const EVM =
      FX() && FX().evaMods && def !== atk
        ? FX().evaMods(
            roleV(atk),
            roleV(def),
            PQ(Object.assign(moveQuery(atk, def, mv, moveTypes, effPre ? effPre.value : 1, !multiTarget), { stab: !!(effPre && effPre.stab) }))
          )
        : { v: 1, names: [] };
    /* 11-08: 때리는 쪽 「명중×N」 줄(기술 · 태그 조건) */ const ACM =
      FX() && FX().accMods && def !== atk
        ? FX().accMods(
            roleV(atk),
            roleV(def),
            PQ(Object.assign(moveQuery(atk, def, mv, moveTypes, effPre ? effPre.value : 1, !multiTarget), { stab: !!(effPre && effPre.stab) }))
          )
        : { v: 1, names: [] };
    /* 11-11 망령 「【1/시】【선행】/자신의 「전체기」가 상대의 「방어」 등의 기술을 관통한다 — 관통 · 해제 자동화, 관통(해제) 당하지 않는다도」:
       공격하는 쪽 지속 줄 「위력 ×1 방어관통|방어해제 [전체기 …] [이번턴]」(FX attackMods pp · pb) + 기술 글(protBypass) · 맞는 쪽 「완화 ×1 관통무시」(np)나 글 「관통(해제) 당하지 않는다」면 둘 다 안 통한다 */
    const PPM = (() => {
      try {
        return FX() && def !== atk
          ? FX().attackMods(
              roleV(atk),
              roleV(def),
              PQ(Object.assign(moveQuery(atk, def, mv, moveTypes, effPre ? effPre.value : 1, !multiTarget), { stab: !!(effPre && effPre.stab) }))
            )
          : {};
      } catch (e) {
        return {};
      }
    })();
    /* 11-26 05:51 망령 「방어 관통 — 표기는 되는데 방어가 안 뚫린다」: 관통 판정이 상성을 1(보통) · 자속 없음으로 물어서 「굉장」 · 자속 · 급소 같은 조건이 붙은 관통 줄이 여기선 안 맞고, 대미지 쪽(진짜 상성)에서만 맞아 「관통」 글만 떴다 — 대미지 쪽과 같은 물음으로 */ const NPX =
      def !== atk && noPierce(def);
    const BYP = NPX ? '' : PBY === 'clear' || PPM.pb ? 'clear' : PBY || (PPM.pp ? 'pass' : '');
    /* 11-11 망령 「방어 상태를 해제해도 기술 방어가 여전히 유지」: 「방어」 상태(states.Protect)만 본다 — 기술 방어를 쓰면 상태와 flags.protect 를 같이 걸고, 상태 창에서 풀면 막기도 풀린다 */
    /* 11-23 망령 「기술의 반사」: 공격 기술을 반사하는 상대 — 이미 반사된 기술 · 「반무적」일 때 받은 기술은 반사하지 않는다. 적용하면 반사한 쪽의 추가 행동(반사 공격)이 다음 칸에 선다 */ const reflH =
      def !== atk && !RF && mv.cat !== '변화' && !sameT(def, atk, b) && def.hp.cur > 0 && !SM ? bncOf(def, mv, moveTypes) : null;
    const protBlock = def !== atk && !BYP && !fieldMove(mv) && !!(def.states || {}).Protect && def.hp.cur > 0 && protStops(def, mv);
    /* 11-07: 상태 DB 「방어」(Protect)도 같은 막기 */ const accRoll0 = () =>
      protBlock
        ? { prot: 1, sure: false, hit: false, target: 0, roll: 0, acc: 0, eva: 0, note: `${def.name} 「기술 방어」 — 기술을 막았다` }
        : reflH
          ? {
              sure: false,
              hit: false,
              target: 0,
              roll: 0,
              acc: 0,
              eva: 0,
              refl: String(reflH.name || '반사'),
              note: `${def.name} 「${String(reflH.name || '반사')}」 — 「${mv.name}」을(를) 반사했다`
            }
          : wideBlock && !BYP
            ? { sure: false, hit: false, target: 0, roll: 0, acc: 0, eva: 0, note: `${SIDE_KO[def.side]} 「와이드가드」 — 전체기를 막았다` }
            : rockH
              ? { sure: false, hit: false, target: 0, roll: 0, acc: 0, eva: 0, note: `${rockH.name} 「너럭바위」 — 전체기를 무효화했다` }
              : friendH
                ? {
                    sure: false,
                    hit: false,
                    target: 0,
                    roll: 0,
                    acc: 0,
                    eva: 0,
                    note: `${friendH.name} 「프렌드쉽」 — 아군에 대한 전체기가 빗나갔다`
                  }
                : nameMissH
                  ? {
                      sure: false,
                      hit: false,
                      target: 0,
                      roll: 0,
                      acc: 0,
                      eva: 0,
                      note: `${nameMissH.name} 『${nameMissH.pot}』 — ${def.name}에 대한 「${mv.name}」이(가) 빗나갔다`
                    }
                  : mantraH
                    ? {
                        sure: false,
                        hit: false,
                        target: 0,
                        roll: 0,
                        acc: 0,
                        eva: 0,
                        evTrait: '만트라',
                        note: `${def.name} 「만트라」 — 자신과 같은 타입의 공격을 회피했다`
                      }
                    : mantraX
                      ? {
                          sure: false,
                          hit: false,
                          target: 0,
                          roll: 0,
                          acc: 0,
                          eva: 0,
                          evTrait: '만트라',
                          evPot: mantraX,
                          note: `${def.name} 『${mantraX.replace(/[『』]/g, '')}』 — 「만트라」가 추격 · 유턴 기술에도 발동해 회피했다`
                        }
                      : craftyBlock
                        ? {
                            sure: false,
                            hit: false,
                            target: 0,
                            roll: 0,
                            acc: 0,
                            eva: 0,
                            note: `${SIDE_KO[def.side]} 「트릭가드」 — 변화기를 막았다`
                          }
                        : aimBlock
                          ? {
                              sure: false,
                              hit: false,
                              target: 0,
                              roll: 0,
                              acc: 0,
                              eva: 0,
                              note: `${SIDE_KO[def.side]} 「에임가드」 — 필중기를 막았다`
                            }
                          : itImm
                            ? { sure: false, hit: false, target: 0, roll: 0, acc: 0, eva: 0, note: `${def.name}의 「${itImm}」 — 효과가 없다` }
                            : NUL
                              ? {
                                  sure: false,
                                  hit: false,
                                  target: 0,
                                  roll: 0,
                                  acc: 0,
                                  eva: 0,
                                  nul: NUL,
                                  note: `${def.name}의 「${NUL}」 — 효과가 없다`
                                }
                              : psyBlock
                                ? { sure: false, hit: false, target: 0, roll: 0, acc: 0, eva: 0, note: '사이코필드 — 땅 위라 선공 기술 무효' }
                                : semiMiss
                                  ? {
                                      sure: false,
                                      hit: false,
                                      target: 0,
                                      roll: 0,
                                      acc: 0,
                                      eva: 0,
                                      note: `${def.name} 「${smKo}」 — 기술을 받지 않는다`
                                    }
                                  : autoMiss
                                    ? { sure: false, hit: false, target: 0, roll: 0, acc: 0, eva: 0, note: '지령으로 회피/명중 0' }
                                    : edictMiss
                                      ? { sure: false, hit: false, target: 0, roll: 0, acc: 0, eva: 0, edict: 1, note: '『주인의 칙령』으로 회피' }
                                      : B().accuracy(
                                          atk,
                                          def,
                                          {
                                            acc:
                                              (md.dataset.wacc ? +md.dataset.wacc : ACCX(def)) &&
                                              (md.dataset.wacc ? +md.dataset.wacc : +ACCX(def)) + (MCL ? 20 : 0)
                                          },
                                          {
                                            accMult: n('aacc') * ACM.v * (FCL ? 1.2 : 1),
                                            sureHit: sure,
                                            starry: f.weather.type === '별하늘',
                                            fog: f.weather.type === '짙은안개',
                                            fogImmune: tysOf(atk).some(
                                              t => t === 'Poison' || t === 'Fairy'
                                            ) /* 11-01 망령: 독 · 페어리 「타입」 포켓몬만 면제 (맵툴 캠페인 calculate_attack) */,
                                            gravity: (f.etc || {})['중력'] > 0,
                                            wideLens: HAS(atk, '광각렌즈'),
                                            ignoreAcc: IG.acc,
                                            ignoreEva: EVA0 ? 7 : IG.eva,
                                            evaMult: EVA0 ? 1 : EVM.v
                                          }
                                        );
    /* 11-03 「회피 N할」: 맞은 쪽의 회피 효과 — 필중이 아니면 한 번 더 굴린다 */ const accRoll = () => {
      let r = accRoll0();
      if (ENDSURE && r && !r.sure && +r.acc > 0 && !r.hit) r = Object.assign({}, r, { hit: true, target: 10000, end100: 1 });
      else if (ENDSURE && r && !r.sure && +r.acc > 0) r = Object.assign({}, r, { target: 10000, end100: 1 });
      if (r && r.hit && !r.sure && !ENDSURE && def !== atk && !sameT(def, atk, b)) {
        const ev = spL(def, 'evade').find(
          e =>
            spHit(e, mv, moveTypes) &&
            (!(e.it && e.it.length) || e.it.some(n => HAS(def, n))) &&
            (() => {
              try {
                return !FX().dynOk || FX().dynOk(e, def, atk, moveQuery(atk, def, mv, moveTypes, 1, !multiTarget));
              } catch (_) {
                return true;
              }
            })()
        );
        /* 11-23 10:32 회피 N할 · 중확률 … 자세:X 상태:Y (조건 낱말) */ /* 11-23 회피 N할 … 소지품:X */ if (ev) {
          const rl = 1 + Math.floor(Math.random() * 100);
          const pc = ev.pcl && FX().percentOf ? FX().percentOf(ev.pcl) : +ev.pct;
          if (rl <= pc)
            return Object.assign({}, r, {
              hit: false,
              evTrait: String(ev.name || '')
                .replace(/^특성\s*:\s*/, '')
                .trim(),
              note: `${def.name} 「${ev.name}」 ${pc}% 회피 (${rl})`
            });
        }
      }
      return r;
    };
    const acc = accRoll();
    if (txSure && acc) acc.txSure = txSure;
    /* 「요정의 장난」: 명중만 다시 굴린다 — 그래도 맞으면 급소 · 대미지 · 부가효과는 먼저 굴린 그대로 */
    if (ALIVE.ACCWAS && ALIVE.ACCWAS.r.slot === slot && acc.hit) {
      const was = ALIVE.ACCWAS.r;
      res.push(Object.assign({}, was, { acc: Object.assign({}, acc, { multi: was.acc.multi }) }));
      return MCLU;
    }
    /* 효과 엔진: 상성을 먼저 보고 강화·완화·급소 조건을 맞춘다 */
    let mods = FX()
      ? FX().attackMods(
          roleV(atk),
          roleV(def),
          PQ(Object.assign(moveQuery(atk, def, mv, moveTypes, effPre ? effPre.value : 1, !multiTarget), { stab: !!(effPre && effPre.stab) }))
        )
      : { boost: 1, guard: 1, cg: 0, cr: 0, cx: '', names: [] };
    const AIG = areaBoostIgn(b, atk, def, mv);
    if (AIG) mods = boostOff(mods, atk, AIG, def);
    {
      const TBI = defBoostIgn(b, atk, def);
      if (TBI) mods = boostOff(mods, atk, TBI, def);
    } /* 11-26 타입이 내보낸 기술의 위력 강화 무시 */ /* 11-14 에리어 이동 턴 · 상대 전체기 위력 강화 무시 */
    {
      const ig = OI() && OI().defGuard(def, mv.cat);
      if (ig) {
        mods.guard = (mods.guard || 1) * ig.v;
        mods.names = (mods.names || []).concat([{ key: '_i', who: def.id, txt: ig.txt }]);
      }
    }
    /* 11-23 방 시험(219번 2-10): 특성 둘이함께 ③ 「「전체기」로 받을 대미지가 2배」 — 글에 「명중했을 때」가 있어 등장 때 저절로 안 걸리던 것. 전체기(대상 2체 이상 · 범위 전체)면 받는 쪽 ×2 (손으로 이미 걸어 둔 완화 줄이 있으면 겹치지 않는다 · 특성 무시는 빼고) */
    if (
      def !== atk &&
      mv.cat !== '변화' &&
      abNm(def) === '둘이함께' &&
      spreadMove(mv, multiTarget) &&
      !moldOn(atk, mv, mtys(mv)) &&
      !((def.fx || {}).mods || []).some(e => e && e.kind === 'guard' && +e.v === 2 && /둘이함께/.test(String(e.name || '')))
    ) {
      mods.guard = (mods.guard || 1) * 2;
      mods.names = (mods.names || []).concat([{ key: '_two', who: def.id, txt: `${def.name} 「둘이함께」 전체기로 받는 대미지 ×2` }]);
    }
    /* 11-09 감우 54-D: 이 대상에 대한 추가 효과 규칙 (기술 · 상대 상태 · 소지품 · 해석 … 조건) */ try {
      const SI = secInfo(
        atk,
        def,
        mv,
        moveTypes,
        PQ(Object.assign(moveQuery(atk, def, mv, moveTypes, effPre ? effPre.value : 1, !multiTarget), { stab: !!(effPre && effPre.stab) }))
      );
      SECXM[def.id] = SI;
      if (!SECXM._) SECXM._ = SI;
      if (SI.nm.length) mods.names = (mods.names || []).concat(SI.nm.map((t, i) => ({ key: '_sx' + i, who: atk.id, txt: `${atk.name} ${t}` })));
      if (SI.imm) mods.names = (mods.names || []).concat([{ key: '_sxi', who: def.id, txt: `${def.name} 「${SI.imm}」 추가 효과를 받지 않는다` }]);
    } catch (e) {}
    if (EVM.names.length && +mv.acc && !sure) mods.names = (mods.names || []).concat(EVM.names);
    if (ACM.names.length && +mv.acc && !sure) mods.names = (mods.names || []).concat(ACM.names);
    const iu = (atk.fx || {}).ignoreUp,
      iuD = (def.fx || {}).ignoreUp;
    let igDef = +g('aigdef').value,
      igAtk = +g('aigatk').value;
    const igW = c =>
      ({
        0: '상승·강화',
        1: '감소·저하',
        2: '상승(랭크)',
        3: '강화(배율)',
        4: '감소(랭크)',
        5: '저하(배율)',
        6: '랭크 변화',
        7: '변화 모두',
        8: '배율 변화'
      })[c] || '상승';
    const IGN = k => (IG.nm && IG.nm[k]) || (k === 'def' || k === 'eva' ? iu && iu.name : iuD && iuD.name) || '';
    if (IG.def != null && igDef === -1) {
      igDef = IG.def;
      mods.names = (mods.names || []).concat([{ key: '_iu', who: atk.id, txt: `${atk.name} 「${IGN('def')}」 상대의 방어 ${igW(IG.def)} 무시` }]);
    }
    if (IG.atk != null && igAtk === -1) {
      igAtk = IG.atk;
      mods.names = (mods.names || []).concat([{ key: '_iuD', who: def.id, txt: `${def.name} 「${IGN('atk')}」 공격 쪽 ${igW(IG.atk)} 무시` }]);
    }
    if (IG.eva != null && +mv.acc)
      mods.names = (mods.names || []).concat([{ key: '_iuE', who: atk.id, txt: `${atk.name} 「${IGN('eva')}」 상대의 회피 ${igW(IG.eva)} 무시` }]);
    if (IG.acc != null && +mv.acc)
      mods.names = (mods.names || []).concat([{ key: '_iuA', who: def.id, txt: `${def.name} 「${IGN('acc')}」 공격 쪽 명중 ${igW(IG.acc)} 무시` }]);
    /* 기술 글 「대상의 랭크 변화를 무시한다」(성스러운칼 · 야금야금 …): 방어 쪽 랭크를 위아래 모두 무시 */ if (
      igDef === -1 &&
      /대상의\s*랭크\s*변화를\s*무시/.test(String(mv.eff || ''))
    ) {
      igDef = 6;
      mods.names = (mods.names || []).concat([{ key: '_mvig', who: atk.id, txt: `「${mv.name}」 대상의 랭크 변화 무시` }]);
    }
    const OC = orderCrit(atk, def);
    if (OC.v) mods.names = (mods.names || []).concat([{ key: '_ord', who: atk.id, txt: OC.txt }]);
    if (BCN) mods.names = (mods.names || []).concat([{ key: '_bc', who: atk.id, txt: BCN }]);
    try {
      if (def !== atk && (def.states || {}).Protect && (PBY || PPM.pp || PPM.pb))
        mods.names = (mods.names || []).concat([
          {
            key: '_pp',
            who: atk.id,
            txt: NPX
              ? `${def.name} — 「방어」 관통(해제)을 받지 않는다`
              : `「방어」 ${BYP === 'clear' ? '해제' : '관통'}${PPM.pb || PPM.pp ? ' — ' + atk.name + ' 「' + (PPM.pb || PPM.pp) + '」' : ' — 「' + mv.name + '」'}`
          }
        ]);
    } catch (e) {}
    try {
      const DT = tysOf(def);
      const VE = (FX() && FX().effOver ? FX().effOver(roleV(atk), def, moveQuery(atk, def, mv, moveTypes, 1, !multiTarget)) : []).filter(x =>
        DT.includes(x.ty)
      );
      if (VE.length)
        mods.names = (mods.names || []).concat(
          VE.map(x => ({
            key: '_vs' + x.name + x.ty,
            who: atk.id,
            txt: `${atk.name} 「${x.name}」 「타입 : ${S().typeKo(x.ty)}」에게 상성 ×${x.v}`
          }))
        );
    } catch (e) {}
    const MVC = moveCritOf(mv),
      KNC = keenCritOf(atk);
    if (MVC) mods.names = (mods.names || []).concat([{ key: '_mvc', who: atk.id, txt: `「${mv.name}」 급소 +${MVC}` }]);
    if (KNC) mods.names = (mods.names || []).concat([{ key: '_knc', who: atk.id, txt: `${atk.name} 「예리${KNC}」 급소 +${KNC}` }]);
    {
      /* 11-11 망령 「거북손데스 C+4 여야 되는데 C+2 — 최종 급소율 확인이 안 된다」: 소지품 · 랭크 몫의 급소도 배율 줄에 (예전엔 계산엔 들어가도 줄에 안 보였다) */ const ICV =
        itemCrit(atk, def);
      if (ICV)
        mods.names = (mods.names || []).concat([
          { key: '_icr', who: atk.id, txt: `${atk.name} 소지품 「${IT(atk) || '?'}」 급소 ${ICV > 0 ? '+' : ''}${ICV}` }
        ]);
      const RCV = +((atk.rank || {}).critical || 0);
      if (RCV) mods.names = (mods.names || []).concat([{ key: '_rcr', who: atk.id, txt: `${atk.name} 급소 랭크 ${RCV > 0 ? '+' : ''}${RCV}` }]);
    }
    {
      const NT = [];
      const A1 = t => NT.push({ key: '_51a' + NT.length, who: atk.id, txt: t }),
        D1 = t => NT.push({ key: '_51d' + NT.length, who: def.id, txt: t });
      if (LKO) D1(`${def.name} 「${stKoU(DST.LockOn ? 'LockOn' : 'Gaze')}」 — 이 기술은 필중`);
      if (GRS) D1(`${def.name} 「대검돌격」 — 필중 · 위력 ×2`);
      if (MINI) D1(`${def.name} 「작아지기」 — 필중 · 위력 ×2`);
      if (SM && !semiMiss)
        D1(
          `${def.name} 「${smKo}」 — ${LKO ? '록온 · 마음의눈으로' : noGuard(atk) || noGuard(def) ? '「노가드」로' : '이 기술은'} 맞는다${SMX ? ' · 위력 ×2' : ''}`
        );
      if (MCL) A1(`${atk.name} 「미클열매」 — 명중 +20 (적용하면 다 쓴다)`);
      if (FCL) A1(`${atk.name} 「포커스렌즈」 — 먼저 행동한 ${def.name}에게 명중 ×1.2`);
      if (MTR > 1) A1(`${atk.name} 「메트로놈」 — 같은 기술 ${(+atk.metro.n || 0) + 1}번째 · 위력 ×${MTR}`);
      if (UMB(def) && n('aweather') !== 1 && mv.cat !== '변화') D1(`${def.name} 「만능우산」 — 날씨 배율 없음`);
      if (UMA && wxNow(b)) A1(`${atk.name} 「만능우산」 — 날씨의 효과를 받지 않는다`);
      if (HAS(def, '가벼운돌')) D1(`${def.name} 「가벼운돌」 — 기술 효과에 의한 위력 강화를 무시 (손으로)`);
      if (HAS(atk, '가벼운돌')) A1(`${atk.name} 「가벼운돌」 — 「일렉트릭볼」 등의 효과가 반드시 발동 (손으로)`);
      if (NT.length) mods.names = (mods.names || []).concat(NT);
    }
    if (mods.cx !== 'none' && CRR(def).never) {
      mods.cx = 'none';
      mods.names = (mods.names || []).concat([{ key: '_crn', who: def.id, txt: `${def.name} 급소에 맞지 않는다 (급소 규칙)` }]);
    }
    /* 12-19 망령 「주술이 자동화가 안 되어 있다」: 「주술」(자진 설치물 · 5턴)이 깔린 진영의 포켓몬은 급소에 맞지 않는다 — 예민해지기보다 먼저 */
    if (mods.cx !== 'none' && objOn('주술')) {
      mods.cx = 'none';
      mods.names = (mods.names || []).concat([{ key: '_lc', who: def.id, txt: `${def.name} 「주술」 — 급소에 맞지 않는다` }]);
    }
    /* 특성 · 포텐셜 글 「기술이 자신의 급소에 맞지 않는다」 (조가비갑옷 · 전투무장 · 가시갑옷 …): 구문 없이도 급소 없음 */ if (mods.cx !== 'none') {
      const nc = [[def.ability, def.abilityEff], ...potSrc(def).map(p => [p.name, p.eff])].find(
        ([n, e]) => n && /자신의\s*급소에\s*맞지\s*않는다/.test(String(e || ''))
      );
      if (nc) {
        mods.cx = 'none';
        mods.names = (mods.names || []).concat([{ key: '_nc', who: def.id, txt: `${def.name} 「${nc[0]}」 급소에 맞지 않는다` }]);
      }
    }
    /* 11-07 망령 「예민해지기 확급 자동화가 안 되어 있다」: 공격 쪽이 「예민해지기」(물리기) · 「집중」(특수기) 상태면 반드시 급소 — 급소에 맞지 않는 쪽(조가비갑옷 · 급소 규칙)이 이긴다 */
    const sureSt = mods.cx !== 'none' && SURE_CRIT_STATES.find(([k, cat]) => (atk.states || {})[k] && mv.cat === cat);
    if (sureSt) {
      mods.cx = 'sure';
      mods.names = (mods.names || []).concat([{ key: '_lf', who: atk.id, txt: `${atk.name} 「${sureSt[2]}」 — 반드시 급소` }]);
    }
    /* 연속기 (맵툴 attack_target): 2~5회처럼 횟수가 범위면 첫 명중 뒤로는 확정, 2회·3회처럼 고정이면 매 회 명중 판정 (스킬링크면 첫 명중 뒤 확정) · 빗나가면 거기서 멈춘다 */
    let hits = [];
    if (acc.hit) {
      const sl = ck('askill');
      const mx = +mv.max || 1,
        mn = +mv.min || 1;
      const MH = mx > mn ? minHitOf(atk) : null;
      if (MH && !n('ahits') && !sl && mods.names)
        mods.names = (mods.names || []).concat([{ key: '_mh', who: atk.id, txt: `${atk.name} 「${MH.name}」 최소 ${Math.min(MH.n, mx)}회` }]);
      const cnt = n('ahits') || B().multiHits(mv, { skillLink: sl, min: MH ? MH.n : 0 });
      const fixedN = mx > 1 && mn === mx && !sl && !acc.sure;
      const stage = B().critStage(atk, def, {
        input: n('acrit'),
        order: n('acritord') + OC.v + MVC + KNC + (mods.cr || 0) - (mods.cg || 0) + itemCrit(atk, def) + crAdj(atk, def)
      });
      if (cnt > 1) acc.multi = { cnt, kind: mx > 1 && mn === mx ? 'fixed' : 'range', sl, more: [] };
      for (let i = 0; i < cnt; i++) {
        if (i > 0 && fixedN) {
          const a2 = accRoll();
          acc.multi.more.push(a2);
          if (!a2.hit) {
            acc.multi.stop = i + 1;
            break;
          }
        }
        const cr =
          mods.cx === 'none'
            ? { crit: false, roll: 0, chance: 0 }
            : B().critical(stage, {
                type: g('acrittype').value !== '' ? +g('acrittype').value : +CRR(atk).tbl || 0,
                forced: ck('acritforce') || mods.cx === 'sure' || !!CRR(atk).sure
              });
        hits.push({ v: cr.crit ? 2 : 1, cr, stage });
      }
    }
    const objs = (f.objects || {})[side] || {};
    const wall = {};
    const WIG = wallIgn(atk, mv, mtys(mv)) && Object.keys(WALLS).some(k => objs[k] > 0);
    if (!WIG) for (const k in WALLS) if (objs[k] > 0 && !(k === '얼음의장벽' && mtys(mv).includes('Fire'))) wall[WALLS[k]] = 1;
    if (objs['얼음의장벽'] > 0 && mtys(mv).includes('Fire') && mv.cat !== '변화') {
      delete objs['얼음의장벽'];
      A()
        .set(['battle', 'field', 'objects', side, '얼음의장벽'], null)
        .then(ok => {
          if (ok) A().sysLog(`「불꽃」 기술 『${mv.name}』 — ${SIDE_KO[side]} 「얼음의장벽」이 녹아 철거됐다`, 'battle');
        });
    } /* 10-25: 대미지 계산 전에 철거 */
    const spw = SPW && !(ALIVE.APOWM && SPMAP[String(mv.name || '').trim()] !== 'psywave') ? SPW(def) : null;
    let powT = spw && spw.pow != null ? spw.pow : +g('apow').value;
    if (mods.pset && mv.cat !== '변화' && !ALIVE.APOWM) powT = +mods.pset;
    /* 11-09 감우 54-C: 「위력 =N」 (연단염소의 주조 — 방어 +2 이상이면 히트스탬프 위력 100) */ if (SPW && !spw && mods.names)
      mods.names.push({ key: '_spm', who: atk.id, txt: `변칙 위력 ${mv.name}: 손으로 위력 ${powT}` });
    if (!ALIVE.APOWM && !mods.pset && !spw) {
      const tp = tgtPow(b, atk, def, mv, (effPre || {}).value, { roll: 1 });
      powT = withPow(powT, tp);
      if (tp.why.length) mods.names = (mods.names || []).concat([{ key: '_tp', who: atk.id, txt: `「${mv.name}」 ${tp.why.join(' · ')}` }]);
    } /* 01-03 대상마다 달라지는 위력 (TGT_POW) */
    if (!spw && powT > 0 && mv.cat !== '변화' && OI() && OI().moveKind && OI().moveKind(mv) === 'knock' && OI().knockable(def)) {
      powT = Math.floor(powT * 1.5);
      mods.names = (mods.names || []).concat([{ key: '_ko', who: atk.id, txt: `「${mv.name}」 ${def.name} 소지품 있음 — 위력 ×1.5 (${powT})` }]);
    } /* 11-06 탁쳐서떨구기: 뺄 수 있는 소지품을 지닌 대상만 (점착이어도) */
    /* 미스트필드: 땅 위 대상이 받는 드래곤 반감 · 눈(싸라기눈) 얼음 타입 방어 1.5 · 모래바람 바위 타입 특방 1.5 · 원더룸 방어↔특방 실수치 */
    const dS = g('adef').value || (mv.cat === '특수' ? 'specialdefense' : 'defense');
    const fieldT = n('afield') * (f.terrain.type === '미스트필드' && moveTypes.includes('Dragon') && grd(def) ? 0.5 : 1);
    const { v: defMul, wt } = UMB(def) ? { v: 1, wt: '' } : wxDefMul(b, def, dS); /* 51-2 ⑫ 만능우산 */
    if (defMul !== 1 && mods.names)
      mods.names.push({ key: '_w', who: def.id, txt: `${def.name} 「${wt}」 ${dS === 'defense' ? '방어' : '특방'} ×${defMul}` });
    if (fieldT !== n('afield') && mods.names) mods.names.push({ key: '_t', who: def.id, txt: `${def.name} 「미스트필드」 드래곤 ×0.5` });
    /* 11-18 망령 제보 「급소가 상대 방호를 무시 못 해 — 방호 포텐셜 효과가 급소에 맞았는데도 그대로」(잔다르크 『거짓된 성녀』 공격 쪽 상승·강화 무시): 급소면 받는 쪽 【방호】 포텐셜의 「공격 쪽 상승 · 강화 무시」를 끈다 (완화 배율은 원래 급소면 1 이하를 버림) */
    let igAtkC;
    {
      if (IG.atk != null && +g('aigatk').value === -1) {
        const nm = String(IGN('atk') || '')
          .replace(/[『』]/g, '')
          .trim();
        const pp =
          nm &&
          potSrc(def).find(
            q =>
              q &&
              String(q.name || '')
                .replace(/[『』]/g, '')
                .trim() === nm
          );
        if (pp && /【\s*방호\s*】/.test(String(pp.eff || ''))) {
          igAtkC = -1;
          if (hits.some(h => h.v === 2))
            mods.names = (mods.names || []).concat([{ key: '_iuC', who: def.id, txt: `급소 — ${def.name} 「${nm}」(【방호】) 무시` }]);
        }
      }
    }
    let MVP = null,
      DOPT = null;
    const dmg =
      mv.cat === '변화' || !powT || (spw && spw.fixed) || (MAU && MAU.delay)
        ? null
        : B().damage(
            foulAtk(ATKD(def, mv), def, mv),
            calcDef(atk, def, mv),
            (MVP = Object.assign(
              {},
              mv,
              { pow: powT },
              ALIVE.ATY
                ? { typeEn: ALIVE.ATY, type: S().typeKo(ALIVE.ATY) }
                : skinOf(atk, mv)
                  ? { typeEn: skinOf(atk, mv).ty, type: S().typeKo(skinOf(atk, mv).ty) }
                  : rndOf(mv)
                    ? { typeEn: rndOf(mv), type: S().typeKo(rndOf(mv)) }
                    : wxMoveTy(b, mv, atk)
                      ? { typeEn: wxMoveTy(b, mv, atk), type: S().typeKo(wxMoveTy(b, mv, atk)) }
                      : {}
            )),
            (DOPT = {
              critMul: +g('acritmul').value || critMulOf(atk),
              hits: hits.map(h => h.v),
              powStep: spw ? 0 : powStepOf(mv),
              free1: n('afree1') * (mods.boost || 1),
              free2: n('afree2') * XP,
              item1: AIG ? Math.min(1, n('aitem1')) : n('aitem1'),
              item2: AIG ? Math.min(1, n('aitem2')) : n('aitem2'),
              trait: AIG ? Math.min(1, n('atrait')) : n('atrait'),
              weather: UMB(def) ? 1 : n('aweather'),
              fieldMul: fieldT,
              defMul,
              wonder: RM('원더룸') && !(window.OM_FIELD && window.OM_FIELD.roomImm && window.OM_FIELD.roomImm(def)),
              helping: ck('ahelp') ? helpMul(atk) : 0,
              charge: ck('acharge'),
              lifeOrb: AIG ? false : ck('alife'),
              burnGuts: BURN_FREE.test(String(mv.eff || '')),
              multiTarget,
              wall,
              wallSize: mode(b) >= 2 ? 2 : 1,
              atkStat: g('aatk').value || undefined,
              defStat: g('adef').value || undefined,
              ignoreAtk: igAtk,
              ignoreAtkC: igAtkC,
              ignoreDef: igDef,
              watersport: (f.etc || {})['물놀이'] > 0,
              mudsport: (f.etc || {})['흙놀이'] > 0,
              scarf: HAS(atk, '구애스카프'),
              choiceDef: false,
              tailwindDef: ((f.objects || {})[side] || {})['순풍'] > 0,
              swampDef: ((f.objects || {})[side] || {})['습원'] > 0
            })
          );
    const eff = dmg
      ? B().effectiveness(moveTypes, def, {
          scrappy: scrL(atk, def),
          multiMode: +g('amulti').value,
          atkTypes,
          force: g('aforce').value === '' ? null : +g('aforce').value,
          ironBall: HAS(def, '검은철구'),
          ringTarget: HAS(def, '겨냥표적'),
          vsOver: vsOf(atk, def, mv, moveTypes),
          floating: (def.states || {}).MagnetRise || (def.states || {}).Telekinesis || (FX() && FX().floating(def)) || HAS(def, '풍선')
        })
      : noPowImmune(mv, MAU, effPre);
    const stab = eff ? eff.stab : false;
    if (WIG) {
      mods.names = mods.names || [];
      mods.names.push({ key: '_wig', who: atk.id, txt: `${atk.name} 『익스펜션 : 격투』 — 「장벽」 무시` });
    }
    if (dmg && dmg.wall < 1) {
      mods.names = mods.names || [];
      mods.names.push({
        key: '_wall',
        who: def.id,
        txt: `${def.name} 「${wallNames(objs, catEn(mv.cat), tyOf(mv)).join('·') || '벽'}」 피해 ×${dmg.wall}${mode(b) >= 2 ? ' (더블)' : ''} · 급소면 무시`
      });
    }
    const guard0 = (endHalf(def) ? 0.5 : 1) * (mods.guard || 1),
      guardC0 = (endHalf(def) ? 0.5 : 1) * Math.max(1, mods.guard || 1);
    const endure0 = ((!!DF.endure && !DF.endureUsed) || !!mods.endure) && !AF.noEndure;
    /* 11-17 시노비 「강철의도끼 반동이 보코열매 적용 전 대미지 기준」: 반감열매 칸은 처음부터 켜져 보이는데 첫 계산(이 줄)에는 안 들어가 예상 대미지 · 반동 · 드레인이 열매 전 값이었다 — 처음부터 같이 건다 */ const berry0 =
      !!(dmg && OI() && OI().resist(def, { mt: moveTypes, cat: mv.cat, eff: eff.value, multi: multiTarget }));
    const hp = dmg
      ? B().hpDamageHits(def, perOf(dmg), eff.value, {
          ...hsOpt(def, mv.cat, mods),
          stab,
          adaptability: ck('aadapt'),
          expertBelt: ck('abelt'),
          guard: guard0,
          guardCrit: guardC0,
          crit: hits.map(h => h.v === 2),
          berryHalf: berry0,
          endHalf: endHalf(def),
          endure: endure0,
          hpFloor: raidFloor(def)
        })
      : null;
    /* 급소를 뒤집은 대미지 (10-24 망령): HP 창에서 피해 적용 전에 급소 여부를 바꿀 수 있게 — 맞은 타마다 전부 급소 / 전부 급소 아님 */
    const dmgAlt =
      dmg && DOPT.hits.some(v => v > 0)
        ? (() => {
            const anyC = DOPT.hits.includes(2);
            try {
              return B().damage(
                foulAtk(ATKD(def, mv), def, mv),
                calcDef(atk, def, mv),
                MVP,
                Object.assign({}, DOPT, { hits: DOPT.hits.map(v => (v === 0 ? 0 : anyC ? 1 : 2)) })
              );
            } catch (e) {
              return null;
            }
          })()
        : null;
    res.push({
      pclear: BYP === 'clear' && !!(def.states || {}).Protect,
      pnote:
        NPX && (PBY || PPM.pp || PPM.pb)
          ? `${def.name} — 「방어」 관통(해제)을 받지 않는다`
          : BYP && (def.states || {}).Protect && def !== atk
            ? `「방어」 ${BYP === 'clear' ? '해제' : '관통'}${PPM.pb || PPM.pp ? ' — 「' + (PPM.pb || PPM.pp) + '」' : ''}`
            : '',
      _mv: MVP,
      _opt: DOPT,
      slot,
      def,
      acc,
      hits,
      dmg,
      dmgAlt,
      eff,
      stab,
      hp,
      guard: guard0,
      guardCrit: guardC0,
      endHalf: endHalf(def),
      endure: endure0,
      berryU: berry0,
      manual: 1,
      mods,
      spw,
      sec: [
        ...(spw && acc.hit && !noEffect({ acc, dmg, eff }) ? [{ ok: true, line: spw.note }] : []),
        ...(acc.hit && !(mv.cat !== '변화' && eff && +eff.value === 0)
          ? secGroups(atk, def, MAU ? MAU.groups.filter(g => g.who === 'target') : null, mv)
          : [])
      ]
    });

    return MCLU;
  }
  /* 12-14 attackRoll 에서 떼어 냄 — 동작 그대로 */
  function atkRollLog({ res, c, md, atk, b, mid, mv, ALIVE, RF, rndOf, g, PR, once }) {
    /* 굴린 시점에 로그로 (자속·보정 같은 공격 쪽 내부 정보는 빼고) */
    const L = res.map(r => {
      const hit = r.acc.prot
        ? '「기술 방어」로 막힘'
        : r.acc.refl
          ? `「${r.acc.refl}」로 반사`
          : r.acc.sure
            ? '필중'
            : r.acc.hit
              ? `명중 ${r.acc.roll}/${r.acc.target}${r.acc.end100 ? ' (『버텨라!』 회피율 0 — 명중률 100)' : ''}`
              : `빗나감 ${r.acc.roll}/${r.acc.target}${!r.acc.target && r.acc.note ? ` (${r.acc.note})` : ''}`;
      if (!r.acc.hit) return `→ ${V(c, r.def).name}: ${hit}`;
      /* 10-27 제보: 급소 아님도 굴림 숫자를 남긴다 (오류 확인용) — 터지면 「급소!」, 아니면 「급소 ✗」. 변화기는 적지 않는다 */ const cr = r.dmg
        ? r.hits
            .map((h, k) => {
              const n = r.hits.length > 1 ? k + 1 + '타 ' : '';
              const rc = h.cr && h.cr.chance ? `${h.cr.roll}/${h.cr.chance}` : '없음';
              const cs = h.stage != null ? `C+${Math.max(0, Math.floor(+h.stage || 0))} · ` : '';
              return h.v === 2 ? `급소!(${n}${cs}${rc})` : `급소 ✗(${n}${cs}${rc})`;
            })
            .join(' · ')
        : '';
      const am = atkMul(r);
      const mu = r.acc.multi;
      const mh = mu
        ? ` · ${mu.kind === 'fixed' ? mu.cnt + '회 연속기' : '연속기 ' + mu.cnt + '회'}${mu.sl ? '「스킬링크」' : ''}${mu.more.length ? ' (이후 명중 ' + mu.more.map(a => (a.hit ? a.roll + '/' + a.target : '빗나감 ' + a.roll + '/' + a.target)).join(' · ') + ')' : ''} → ${r.hits.length}번 맞았다!${r._opt && r._opt.powStep && r.hits.length > 1 ? ' (위력 ' + r.hits.map((h, k) => +r._mv.pow + r._opt.powStep * k).join('→') + ')' : ''}`
        : '';
      return `→ ${V(c, r.def).name}: ${hit}${mh}${cr ? ' · ' + cr : ''}${r.dmg ? ` · 대미지 ${Math.floor(r.dmg.total * am)}${r.hits.length > 1 ? ' (' + r.hits.length + '회)' : ''} · 상성 ×${r.eff.value}` : noDmgText(mv, r)}${
        r.dmg
          ? (() => {
              const P = mulParts(r, md, atk);
              const all = [...P.pub, ...P.dst.map(t => '받는 쪽 ' + t)];
              return all.length ? '\n   ✦ 배율  ' + all.join(' · ') : '';
            })()
          : ''
      }${(r.sec || []).map(x => '\n   ' + x.line).join('')}`;
    });
    const PO = (b.order || []).find(o => o.mid === mid && o.pursuitHit && String(o.move) === String(mv.name));
    const PV = PO && b.mons[PO.pursuitHit];
    if (PV && res.some(r => r.def.id === PV.id))
      cutFire('m:' + atk.id, atk.image, `${atk.name}의 따라가때리기!`, `『${mv.name}』 → ${PV.name}`, atk.side === 'left' ? '#1f6fd1' : '#e3101f');
    A().sysLog(
      `${ALIVE.ACCNOTE ? ALIVE.ACCNOTE + '\n' : ''}【공격】 ${atk.name} 『${mv.name}』${RF ? ' · 반사 공격(「' + String(RF.by || '반사') + '」)' : ''}${PV && res.some(r => r.def.id === PV.id) ? (pursuitX2(mv) ? ' · 따라가때리기 ×2' : ' · 따라가때리기') : ''} ${ALIVE.ATY ? esc(S().typeKo(ALIVE.ATY)) + '(타입 변경)' : skinOf(atk, mv) ? esc(S().typeKo(skinOf(atk, mv).ty)) + '(' + esc(skinOf(atk, mv).name) + ')' : rndOf(mv) ? esc(S().typeKo(rndOf(mv))) + '(무작위)' : esc(mv.type || '')} ${mv.cat || ''}${+g('apow').value ? ' 위력 ' + g('apow').value : ''}
${(() => {
  const t = (($('#amef', md) || {}).textContent || '').match(/^(?:【(?:[^【】]|【[^【】]*】)*】\s*)+/);
  const parts = [
    ...(t
      ? t[0]
          .trim()
          .replace(/】\s*【/g, ' · ')
          .replace(/^【|】$/g, '')
          .split(' · ')
      : []
    ).filter(x => !/^(소지품|특성)\s/.test(x))
  ];
  return parts.length ? '✦ 기술  ' + [...new Set(parts)].join(' · ') + '\n' : '';
})()}${PR ? `「기술 방어」 ${PR.ok ? '성공' : '실패'}${PR.k ? ` (연속 ${PR.k + 1}번째 · 성공 확률 ${PR.chance}%)` : ''}\n` : ''}${L.join('\n')}${once.length ? '\n' + once.map(x => '· ' + x.line).join('\n') : ''}`,
      'battle',
      { mid: atk.id, img: atk.image || '' }
    );
  }
  /* 11-05 은열쇠 배틀 카드 단추 */
  /* 12-14 attackRoll 에서 떼어 냄 — 동작 그대로 */
  function atkRollSilverKeys({ res, b, atk, c, md, ALIVE, ATKD, recompute }) {
    const LST = [];
    res.forEach((r, i) => {
      const def = r.def;
      const aT = s3tid(b, atk),
        dT = s3tid(b, def);
      const foe = def.side !== atk.side;
      /* 01-03 망령 「변화기도 된다」: 두 명중 다시 카드는 공격 기술 · 변화기를 가리지 않는다 */
      if (!r.acc.hit && !r.acc.prot && !r.acc.note && !r.acc.sure) {
        const x = s3card(c, aT, '명중다시', /아군/);
        if (x) LST.push({ i, t: aT, x, act: 'acc', lab: `${def.name} — 빗나감 · 명중 다시` });
      }
      if (foe && r.acc.hit && !r.acc.sure && (+r.acc.target || 0) > 0 && (+r.acc.target || 0) < 10000) {
        const x = s3card(c, dT, '명중다시', /상대/);
        if (x) LST.push({ i, t: dT, x, act: 'acc', was: r, lab: `${def.name} 가 맞음 — 명중 다시` });
      }
      if (foe && r.acc.hit && r.dmg && r._mv) {
        const x = s3card(c, dT, '급소무효');
        const soft = h => h.v === 2 && (+h.stage || 0) <= s3num(x);
        if (x && r.hits.some(soft)) LST.push({ i, t: dT, x, act: 'crit', soft, lab: `${def.name} — 급소(C+${s3num(x)} 이하)를 일반 명중으로` });
      }
      if (
        foe &&
        r.acc.hit &&
        r.dmg &&
        r.hp &&
        r.hp.after <= 0 &&
        def.hp.cur > 0 &&
        r.dmg.total > 0 &&
        Math.floor(r.hp.final * (r.dmg.min / r.dmg.total)) < def.hp.cur
      ) {
        const x = s3card(c, dT, '난수다시');
        if (x) LST.push({ i, t: dT, x, act: 'dmg', lab: `${def.name} — 난수 차이로 쓰러짐 · 난수 다시` });
      }
      if (foe && r.acc.hit)
        (r.sec || []).forEach((y, j) => {
          if (y && y.ok && y.g && y.g.sec) {
            const x = s3card(c, dT, '부가무시');
            if (x && (+y.g.n || 10) * 10 <= s3num(x)) LST.push({ i, j, t: dT, x, act: 'sec', lab: `${def.name} — ${y.line} 무시` });
          }
        });
    });
    if (LST.length) {
      const ar = $('#ares', md);
      ar.insertAdjacentHTML(
        'afterbegin',
        `<div class="card" style="margin:0 0 6px;padding:6px 10px;border-color:#b48cff"><b class="small" style="color:#b48cff">🗝 은열쇠 배틀 카드</b> <span class="small dim">자기 포켓몬에게만 · 쓰면 버림</span><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">${LST.map((o, q) => `<button class="btn sm" data-a3="${q}">「${esc(o.x.n)}」 ${esc(o.lab)}</button>`).join('')}</div></div>`
      );
      ar.querySelectorAll('[data-a3]').forEach(
        bt =>
          (bt.onclick = async () => {
            const o = LST[+bt.dataset.a3];
            if (!o) return;
            ar.querySelectorAll('[data-a3]').forEach(z => (z.disabled = true));
            const r = res[o.i];
            const tn = (((A().ST.state.roster || {}).trainers || {})[o.t] || {}).name || '';
            await s3use(o.t, o.lab);
            if (o.act === 'acc') {
              ALIVE.ACCKEEP = {};
              if (o.was) ALIVE.ACCWAS = { r: o.was, once: ALIVE.RESULT.once };
              res.forEach((rr, j) => {
                if (j !== o.i && rr.slot) ALIVE.ACCKEEP[rr.slot] = rr;
              });
              ALIVE.ACCNOTE = `【은열쇠】 ${tn} 『${o.x.n}』 — ${o.lab}`;
              try {
                clickIn(md, '#aroll');
              } finally {
                ALIVE.ACCKEEP = null;
                ALIVE.ACCWAS = null;
                ALIVE.ACCNOTE = '';
              }
              return;
            }
            if (o.act === 'crit') {
              r.hits.forEach((h, k) => {
                if (o.soft(h)) {
                  const cb = md.querySelector(`[data-crk="${o.i}.${k}"]`);
                  if (cb) {
                    cb.checked = false;
                    cb.dispatchEvent(new Event('change'));
                  }
                }
              });
              A().sysLog(`【은열쇠】 ${tn} 『${o.x.n}』 — ${V(c, r.def).name} 의 급소를 일반 명중으로`, 'battle');
              return;
            }
            if (o.act === 'dmg') {
              const was = r.hp.final;
              try {
                r.dmg = B().damage(foulAtk(ATKD(r.def, r._mv), r.def, r._mv), calcDef(atk, r.def, r._mv), r._mv, r._opt);
              } catch (e) {}
              const cc = $('#dmgc_' + o.i, md);
              if (cc) cc.innerHTML = `<b class="mono">${r.dmg.total}</b> <span class="small dim">(${r.dmg.min}~${r.dmg.max}) · 난수 다시</span>`;
              recompute();
              A().sysLog(
                `【은열쇠】 ${tn} 『${o.x.n}』 — ${V(c, r.def).name} 대미지 난수 다시 (${was} → ${r.hp.final}${r.hp.after > 0 ? ' · 버텼다' : ''})`,
                'battle'
              );
              return;
            }
            if (o.act === 'sec') {
              const cb = md.querySelector(`[data-ag="t${o.i}_${o.j}"]`);
              if (cb) cb.checked = false;
              A().sysLog(`【은열쇠】 ${tn} 『${o.x.n}』 — ${V(c, r.def).name} : ${(r.sec[o.j] || {}).line || '추가 효과'} 무시`, 'battle');
              return;
            }
          })
      );
    }
  }
