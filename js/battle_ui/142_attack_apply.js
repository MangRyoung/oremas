  /* ── 조각 142_attack_apply.js — 공격 창 「적용」 (openAttack 에서 떼어 냄) ── */
  /* 12-14 망령 「공격창 1~5 해봐」: openAttack 안의 「적용」 처리기를 통째로 옮긴 것 — 동작 그대로. 창이 쥔 값은 AENV(누른 순간의 것) · 도중에 바뀌는 값(RESULT 등)은 ALIVE 로 읽고 쓴다 */
  async function attackApply(AENV) {
    const { mid, atk, RF, tyOf, md, rndOf, mtys, isNG, NG, NGN, b, ALIVE } = AENV;
    if (!ALIVE.RESULT) return;
    const nb0 = snap(),
      nb = snap(nb0);
    const lines = [];
    if (ALIVE.RESULT.check) {
      /* 창을 연 때의 공격자 사본(am)으로 덮지 않는다 (점검 3-6): 상태 변화와 자작 대미지만 지금 모습에 옮긴다 */ const am = ALIVE.RESULT.check;
      const x = nb.mons[mid];
      if (!x) return;
      const self = Math.max(0, (+atk.hp.cur || 0) - (+am.hp.cur || 0));
      x.states = am.states;
      if (am.wakeT != null) x.wakeT = am.wakeT;
      else delete x.wakeT;
      if (self) {
        x.hp.latest = x.hp.cur;
        x.hp.cur = Math.max(0, x.hp.cur - self);
      }
      if (x.hp.cur <= 0) x.entry = '';
      A().closeModal();
      if (await saveBattle(nb0, nb)) {
        A().sysLog(`${atk.name}의 ${ALIVE.RESULT.mv.name}…\n${ALIVE.RESULT.lines.join('\n')}`, 'battle');
      }
      return;
    }
    if (ALIVE.RESULT.checkOnly) {
      const am = ALIVE.RESULT.checkOnly;
      nb.mons[mid].states = am.states;
      if (am.wakeT != null) nb.mons[mid].wakeT = am.wakeT;
      else delete nb.mons[mid].wakeT;
      if (ALIVE.RESULT.lines.length) lines.push(...ALIVE.RESULT.lines);
    }
    if (ALIVE.RESULT.abNote) lines.push(ALIVE.RESULT.abNote);
    {
      const a = nb.mons[mid];
      if (a && a.charge && ALIVE.RESULT.mv && a.charge.mv === ALIVE.RESULT.mv.name && +a.charge.turn < (+nb.turn || 0)) {
        const vk = chargeVanish(ALIVE.RESULT.mv);
        if (vk && a.states && a.states[vk]) {
          delete a.states[vk];
        }
        delete a.charge;
        lines.push(
          `${a.name} 모은 힘을 내보냈다 — 『${ALIVE.RESULT.mv.name}』${vk ? ' · 「' + ((((DB().states || {}).st || {})[vk] || {}).ko || vk) + '」 해제' : ''}`
        );
      }
    }
    atkApplyClearOnUse({ nb, mid, ALIVE, RF, atk, lines });
    /* 11-07: 「예민해지기」로 친 공격 — 이번 턴 종료에 풀리게 (상태 DB: 발생 후 행동했다면 턴 종료 시 해제) */ {
      const a = nb.mons[mid];
      if (a && ALIVE.RESULT.mv && ALIVE.RESULT.mv.cat !== '변화' && +(a.states || {}).LaserFocus > 1) a.states.LaserFocus = 1;
    }
    /* 10-27 망령: 트레이너 「기능 확장」 기술 — 적용하면 횟수 1 */
    {
      const XO = (nb.order || [])[+nb.orderIdx || 0];
      if ((+nb.phase || 0) >= 2 && XO && XO.xact && XO.mid === mid) XO.doneX = 1;
    }
    if (RF && nb.mons[mid]) delete nb.mons[mid].reflPend; /* 11-11 추가 행동을 했다 (넘길 때 묻지 않게) */
    {
      const X = (ALIVE.RESULT.mv || {}).ext;
      const am = nb.mons[mid];
      if (X && X.pot && am) {
        lines.push(`【기능 확장】 ${am.name} 『${X.pot}』 → 「${ALIVE.RESULT.mv.name}」${X.lim ? ` 【${Math.max(0, (+X.left || 0) - 1)}/시】` : ''}`);
        if (X.lim && X.potRaw) {
          const ow = nb.mons[X.own] || am; /* 12-25 『항법술』처럼 PT 전원이 쓰는 것은 가진 포켓몬의 횟수를 깎는다 */
          ow.potUses = Object.assign({}, ow.potUses || {}, { [X.potRaw]: Math.max(0, (+X.left || 0) - 1) });
        }
      }
    }
    {
      const X = (ALIVE.RESULT.mv || {}).ext;
      const am = nb.mons[mid];
      if (X && X.item && am) {
        const sl = X.k ? (am.items2 || [])[X.k - 1] : am;
        const nI = v =>
          String(v || '')
            .replace(/[『』]/g, '')
            .trim();
        const keep = X.once && sl && nI(sl.item) === X.item ? itemKeepBy(nb, am, X.item) : null;
        if (keep)
          lines.push(`【기능 확장】 ${am.name} 「${X.item}」 → 「${ALIVE.RESULT.mv.name}」 — ${keep.who} 『${keep.name}』: 소지품이 소모되지 않는다`);
        else if (X.once && sl && nI(sl.item) === X.item) {
          am.itemUsed = Object.assign({ name: sl.item, eff: sl.itemEff || '', turn: +nb.turn || 0 }, X.k ? { k: X.k } : {});
          if (FX()) FX().removeByName(am, sl.item);
          sl.item = '';
          sl.itemEff = '';
          if (X.k) delete sl.itemOwn;
          lines.push(`【기능 확장】 ${am.name} 「${X.item}」 → 「${ALIVE.RESULT.mv.name}」 — 소지품을 다 썼다`);
        } else lines.push(`【기능 확장】 ${am.name} 「${X.item}」 → 「${ALIVE.RESULT.mv.name}」`);
      }
    }
    /* 11-07 망령 「애슈열매는 발동하고 나서 안 사라진다」: 턴 개시 자동 발동(autoTurnStart → fireAuto quiet)은 소모를 묻지 않았다. 비고가 「소모하는 것은 기술을 내보낼 때」인 소모품은 그 이름으로 건 이번 턴 우선도가 걸린 채 기술을 내보내면(이 적용) 그때 소모 */
    spendPrioItems(RF, nb, mid, lines);
    {
      const X = (ALIVE.RESULT.mv || {}).ext;
      const tt = X && (nb.trainers || {})[X.tid];
      if (tt) {
        const U = Object.assign({}, tt.extUse || {});
        U[X.i] = (+U[X.i] || 0) + 1;
        tt.extUse = U;
        lines.push(
          `【기능 확장】 ${tt.name}${X.src ? ' 『' + X.src.replace(/[『』]/g, '') + '』' : ''} → ${atk.name} 「${ALIVE.RESULT.mv.name}」${X.kind === 'extra' ? ' (추가 행동)' : ''}${X.lim ? ` 【${Math.max(0, X.lim - U[X.i])}/${X.lim}】` : ''}`
        );
      }
    }
    /* 「기술을 내보낼 때마다」 줄어드는 상태 (prog:'move' — 도발·앙코르·사슬묶기·침묵·소란피기·난동부리기 … + 얼음). 잠듦·혼란·얼음은 행동 판정을 돌렸으면 거기서 이미 줄었다 */
    /* 충전·가열·냉각·장전: 그 타입 기술로 대미지를 줬으면 상태를 쓴다 */
    {
      const a = nb.mons[mid];
      const ty = tyOf(ALIVE.RESULT.mv || {});
      if (a && a.states && ALIVE.RESULT.targets.some(r => r.acc.hit && r.dmg))
        for (const k in CHARGE_ST)
          if (a.states[k] && CHARGE_ST[k] === ty) {
            delete a.states[k];
            lines.push(`${a.name} 「${(((DB().states || {}).st || {})[k] || {}).ko || k}」 사용 — 대미지 2배`);
          }
    }
    {
      const a = nb.mons[mid];
      const sdb = (DB().states || {}).st || {};
      const st = (a && a.states) || {};
      const KS = keepSt(a);
      for (const k of RF ? [] : Object.keys(st)) {
        const d = sdb[k] || {};
        const v = +st[k];
        if (!movesDown(k, d) || !(v > 0 && v < 1000)) continue;
        if (KS.includes(k) || k === ALIVE.opt.skipSt) continue;
        /* 11-22 ② 턴 경과로 해제되지 않음 · ① 잠든 채 뒤이은 기술 */ if (k === 'Taunt' && ALIVE.RESULT.mv && ALIVE.RESULT.mv.cat === '변화')
          continue;
        if (ALIVE.RESULT.checkOnly && (k === 'Sleep' || k === 'Confusion' || k === 'Freeze')) continue;
        if (v <= 1) {
          delete st[k];
          lines.push(`${a.name} 「${d.ko || k}」 해제`);
        } else {
          st[k] = v - 1;
          lines.push(`${a.name} 「${d.ko || k}」 남은 ${v - 1}`);
        }
      }
    }
    if (ALIVE.RESULT.protect) {
      const a = nb.mons[mid];
      const t0 = +nb.turn || 0;
      if (ALIVE.RESULT.protect.ok) {
        protMark(a, t0, ALIVE.RESULT.protect.atkOnly);
        a.protectLast = t0;
        a.protectN = ALIVE.RESULT.protect.k + 1;
        lines.push(
          ALIVE.RESULT.protect.atkOnly
            ? `${a.name} 「공격 방어」 — 이번 턴 상대의 공격기를 막는다 (변화기는 통과)`
            : `${a.name} 「기술 방어」 — 이번 턴 상대의 기술을 막는다`
        );
      } else {
        if (a.flags) delete a.flags.protect;
        a.protectLast = null;
        a.protectN = 0;
        lines.push(`${a.name} 「기술 방어」 실패 (연속 사용)`);
      }
    }
    protTeamApply(nb, nb.mons[mid], ALIVE.RESULT.mv, lines);
    for (const r of ALIVE.RESULT.targets) {
      if (!(r.pclear || (ALIVE.RESULT.bypass === 'clear' && !noPierce(r.def)))) continue;
      const d = nb.mons[r.def.id];
      if (r.acc.hit && d && ((d.flags && d.flags.protect != null) || (d.states || {}).Protect)) {
        if (d.flags) delete d.flags.protect;
        if (d.flags) delete d.flags.protectAtk;
        if (d.states) delete d.states.Protect;
        lines.push(`${d.name} 「기술 방어」 해제 — 『${ALIVE.RESULT.mv.name}』`);
      }
    }
    /* 맵툴처럼 공격 쪽은 판정만 한다. 피해는 받는 쪽이 「HP」 창에서 완화 배율을 넣고 적용한다 (lastHit 에 기록) */
    let dealtAny = false;
    const sumL =
      []; /* 11-03 감우 (검토 11): 【전달】 카드는 【공격】 카드와 같은 판정을 되풀이하지 않고 「누구 → 누구 ≈ 대미지」 한 줄 요약만 — 나머지 줄(반동 · 드레인 · 상태 · 기능 확장 …)은 새 정보라 남긴다 */
    for (const r of ALIVE.RESULT.targets) dealtAny = atkApplyTarget({ nb, sumL, ALIVE, atk, lines, dealtAny, md, rndOf, r });
    if ($('#alife', md).checked && dealtAny && !RF) {
      const a = nb.mons[mid];
      const rec = Math.max(1, Math.floor(a.hp.max / 10));
      a.hp.latest = a.hp.cur;
      a.hp.cur = Math.max(0, a.hp.cur - rec);
      lines.push(`${atk.name} 생명의구슬 반동 −${rec} → ${a.hp.cur}`);
      if (a.hp.cur <= 0) {
        a.entry = '';
        lines.push(`${a.name}은(는) 쓰러졌다!`);
      }
    }
    await atkApplyMoveAuto({ ALIVE, RF, nb, mid, md, lines, atk, mtys });
    atkApplyAnalyze({ ALIVE, nb, mid, lines });
    if (OI() && !RF) {
      const a = nb.mons[mid];
      const tags = String(ALIVE.RESULT.mv.tag || '')
        .split(/[,/·\s]+/)
        .filter(Boolean);
      const dealt = ALIVE.RESULT.targets.filter(r => r.acc.hit && r.dmg).map(r => r.def.id);
      try {
        lines.push(
          ...OI().afterAttack(nb, a, {
            jewel: md.dataset.jewel && +$('#aitem1', md).value > 1 ? (md.dataset.jewel === '1' ? true : md.dataset.jewel) : false,
            dealt,
            missAll: ALIVE.RESULT.targets.length > 0 && !ALIVE.RESULT.targets.some(r => r.acc.hit),
            tags
          })
        );
      } catch (e) {
        console.warn(e);
      }
    }
    if (isNG(ALIVE.RESULT.mv) && NG) {
      const am = nb.mons[mid];
      if (am && am.item === NG.name) {
        am.itemUsed = { name: am.item, eff: am.itemEff || '', turn: +nb.turn || 0 };
        if (FX()) FX().removeByName(am, am.item);
        am.item = '';
        am.itemEff = '';
        lines.push(`${am.name}의 「${NG.name}」 — 「${NGN}」로 써서 없어졌다`);
      }
    } /* 11-05 자연의은혜: 열매 소비 */
    /* 11-06 망령 「스케치 — 배틀 중 다른 기술로 바뀌는 것」: 마지막으로 쓴 기술(lastMove)을 남기고, 스케치가 맞으면 그 칸을 대상의 마지막 기술로 (시합 중 유지 · 시트는 그대로) */
    atkApplySketch({ RF, nb, mid, ALIVE, lines });
    if (
      ALIVE.RESULT.targets.some(r => r.acc && r.acc.hit && r.def && r.def.id !== mid) &&
      HAS(atk, '방호패드') &&
      A().contactOf &&
      A().contactOf(ALIVE.RESULT.mv) === 'O'
    )
      lines.push(`${atk.name} 「방호패드」 — 대상의 「접촉기」 계기를 무시한다`);
    await atkApplyItemMove({ ALIVE, nb, mid, lines });
    /* 11-08 망령 「1~3」: 소지품을 건드리는 특성 — 공격 쪽 매지션 · 파괴의논리, 맞은 쪽 나쁜손버릇 (대미지로 맞은 것만) */
    if (OI() && OI().traitFx && !RF && nb.mons[mid] && ALIVE.RESULT.mv.cat !== '변화' && !ALIVE.RESULT.check) {
      const hits = ALIVE.RESULT.targets.map(r => ({
        id: r.def.id,
        hit: !!r.acc.hit,
        dmg: !!(r.acc.hit && r.dmg && !(r.eff && +r.eff.value === 0)),
        final: r.hp ? r.hp.final : 0
      }));
      try {
        const R3 = OI().traitFx(nb, mid, hits, {
          name: ALIVE.RESULT.mv.name,
          mt: ALIVE.RESULT.moveTypes || [],
          cat: ALIVE.RESULT.mv.cat,
          eff: Object.fromEntries(ALIVE.RESULT.targets.map(r => [r.def.id, r.eff ? +r.eff.value : 1])),
          multi: ALIVE.RESULT.targets.length > 1,
          turn: +nb.turn || 0
        });
        lines.push(...R3.lines);
      } catch (e) {
        console.warn(e);
      }
    }
    atkApplyClearField({ ALIVE, nb, atk, lines });
    /* 11-04 19:50: 『대타출동』(「HP」를 1/4만큼 소비하여 … 「대역인형」을 소환) — HP 1/4 를 깎고 「대타출동」 상태 · 인형 HP = 최대 HP 1/4 · 「조이기」 해제. HP 가 1/4 이하이거나 이미 인형이 있으면 실패 */
    {
      const a = nb.mons[mid];
      if (a && !ALIVE.RESULT.check && /「대역인형」을\s*소환/.test(String(ALIVE.RESULT.mv.eff || ''))) {
        const q = Math.max(1, Math.floor(a.hp.max / 4));
        a.states = a.states || {};
        if (a.states.Substitute) lines.push(`${a.name} 이미 대역인형이 있다 — 실패`);
        else if (a.hp.cur <= q) lines.push(`${a.name} 「HP」가 모자라 대역인형을 부르지 못했다 — 실패`);
        else {
          a.hp.cur -= q;
          a.states.Substitute = 1000;
          a.subHp = q;
          const bnd = !!a.states.Bind;
          delete a.states.Bind;
          lines.push(`${a.name} 「HP」 −${q} (${a.hp.cur}/${a.hp.max}) — 대역인형을 불렀다 (인형 ${q})${bnd ? ' · 「조이기」 해제' : ''}`);
        }
      }
    }
    /* 11-04: 『도우미』를 이미 「도우미」인 아군에게 또 걸면 helpN +1 (배율 ×1.5 씩 겹친다) · 새로 걸리면 1 */
    if (!ALIVE.RESULT.check && /「도우미」\s*상태로/.test(String(ALIVE.RESULT.mv.eff || ''))) {
      for (const r of ALIVE.RESULT.targets || []) {
        const id = r.def && r.def.id;
        const t1 = id && nb.mons[id],
          t0 = id && (nb0.mons || {})[id];
        if (!t1 || !(t1.states || {}).HelpingHand) continue;
        const had = !!(t0 && (t0.states || {}).HelpingHand);
        t1.helpN = had ? Math.max(1, +t0.helpN || 1) + 1 : 1;
        if (had) lines.push(`${t1.name} 「도우미」 겹침 — ${t1.helpN}번 · 대미지 ×${helpMul(t1)}`);
      }
    }
    atkApplyThrash({ ALIVE, nb, mid, RF, lines });
    await atkApplyRecharge({ RF, nb, mid, ALIVE, lines, atk });
    /* 10-26 망령: 「다음 기술」 효과는 기술을 내보내면 (변화기 · 빗나감이어도) 다 쓴다 */
    if ((ALIVE.RESULT.nextKeys || []).length) {
      const a = nb.mons[mid];
      const F = a.fx || {};
      const nk = ALIVE.RESULT.nextKeys;
      const had = (F.mods || []).some(e => e.next && nk.includes(e.key));
      F.mods = (F.mods || []).filter(e => !(e.next && nk.includes(e.key)));
      F.prio = (F.prio || []).filter(e => !(e.next && nk.includes(e.key)));
      if (had) lines.push(`${a.name} 「다음 기술」 효과를 ${(ALIVE.RESULT.nextHit || []).length ? '썼다' : '쓰지 못하고 잃었다'}`);
    } /* 11-22 「추가효과 부여 … 1회」(다음 단일기 1회 — 크로노스 『시간정지』): 맞는 기술을 내보내면 그 부여를 뗀다 */
    {
      const a = RF ? null : nb.mons[mid];
      const F = a && a.fx;
      if (F && Array.isArray(F.sp) && F.sp.some(e => e && e.sp === 'secx' && e.once)) {
        const mv = ALIVE.RESULT.mv || {};
        const mt = ALIVE.RESULT.moveTypes || [];
        const one = String(mv.range || '') === '1체';
        const used = F.sp.filter(
          e => e && e.sp === 'secx' && e.once && spHit(e, mv, mt) && !(e.rng === 'single' && !one) && !(e.rng === 'multi' && one)
        );
        if (used.length) {
          F.sp = F.sp.filter(e => !used.includes(e));
          lines.push(`${a.name} 「${used.map(e => e.name).join('」「')}」 — 다음 기술 1회 효과를 썼다`);
        }
      }
    }
    /* 11-23 특성으로 기술을 회피했을 때(만트라 · 회피 구문 특성) → 「특성 : X」 발동 계기 — 「「특성 : X」로 기술을 회피했을 때」 포텐셜이 잇는다 */
    /* 11-23 글 필중(디케 『아버지의 위광』)을 쓴 공격을 적용하면 그 포텐셜의 【보급】 · 【N/시】 · 【탈진】을 센다 */ try {
      const used = [...new Set((ALIVE.RESULT.targets || []).map(r => r && r.acc && r.acc.txSure).filter(Boolean))];
      const am = nb.mons[mid];
      for (const n of used) {
        const p = am && potSrc(am, 1).find(q => q && q.name === n);
        if (!p) continue;
        const e = String(p.eff || '');
        am.potTurn = am.potTurn || {};
        if (useTag(e, '보급')) {
          am.potTurn._sup = Object.assign({}, am.potTurn._sup || {});
          am.potTurn._sup[n] = 1;
        }
        if (useTag(e, '소진', '탈진')) am.potTurn[n] = +nb.turn || 0;
        const mx = e.match(/【(\d+)\/시】/);
        if (mx) {
          am.potUses = am.potUses || {};
          const u = am.potUses[n];
          am.potUses[n] = Math.max(0, (u == null ? +mx[1] : +u) - 1);
        }
        lines.push(`${am.name} 『${n}』 — 「${ALIVE.RESULT.mv.name}」 필중`);
      }
    } catch (e) {
      console.warn('글 필중', e);
    }
    try {
      for (const r of ALIVE.RESULT.targets || []) {
        const ac = r && r.acc;
        if (!ac || ac.hit || !ac.evTrait || !r.def) continue;
        const d = nb.mons[r.def.id];
        if (d && abNm(d) === ac.evTrait) d.trFire = { n: ac.evTrait, k: Date.now(), opp: mid };
        if (d && ac.evPot) {
          const pp = potSrc(d).find(p => p && p.name === ac.evPot);
          const L = pp ? limOf(pp, d.potUses || {}, d.potTurn || {}) : null;
          if (L && L.mmax != null) {
            d.potUses = Object.assign({}, d.potUses || {});
            d.potUses[ac.evPot] = Math.max(0, (d.potUses[ac.evPot] == null ? L.mmax : +d.potUses[ac.evPot]) - 1);
          }
        }
      }
    } catch (e) {
      console.warn('회피 계기', e);
    }
    await atkApplyProtean({ RF, nb, mid, ALIVE, mtys, lines });
    nb.mons[mid].lastDealt = {
      total: ALIVE.RESULT.targets.filter(r => r.acc.hit && r.dmg).reduce((a, r) => a + (r.hp ? r.hp.final : 0), 0),
      targets: ALIVE.RESULT.targets
        .filter(r => r.acc.hit && r.dmg)
        .map(r => r.def.name)
        .join(', '),
      per: ALIVE.RESULT.targets.filter(r => r.acc.hit && r.dmg).map(r => ({ id: r.def.id, n: r.def.name, v: r.hp ? r.hp.final : 0 })),
      at: Date.now()
    }; /* 11-17 시노비: 전체기에서 반동 · 드레인을 한 대상 몫으로 고를 수 있게 대상별 값도 */
    const AU2 = ALIVE.RESULT.auto;
    const xck = t => {
      if (!AU2) return false;
      const ex = [
        ...(AU2.recoil ? ['recoil'] : []),
        ...(AU2.drain ? ['drain'] : []),
        ...(AU2.selfFaint ? ['faint'] : []),
        ...(AU2.forceSwitch ? ['fsw'] : []),
        ...(AU2.selfSwitch ? ['ssw'] : [])
      ];
      const el = md.querySelector(`[data-agx="${ex.indexOf(t)}"]`);
      return !!(el && el.checked);
    };
    const HIT2 =
      ALIVE.RESULT.mv.cat === '변화' ||
      (ALIVE.RESULT.targets || []).some(
        r => r && r.acc && r.acc.hit && r.def && r.def.id !== mid
      ); /* 11-15 감우 (나탈리아 분석 — 「잠수」 명중 후 임의 교대가 「판별」에 막혔는데도 교대): 공격기의 교대 · 날려보내기는 하나라도 맞았을 때만 */
    const doF = AU2 && AU2.forceSwitch && HIT2 && xck('fsw'),
      doS = !RF && AU2 && AU2.selfSwitch && HIT2 && xck('ssw');
    const swS = atkUturnBlock(nb, mid, doS ? AU2.selfSwitch : ALIVE.RESULT.nextU ? 'free' : '', lines); /* 선행유턴처럼 「다음 기술」에 붙은 유턴도 */
    {
      const P2 = plSecond(b, atk, ALIVE.RESULT.mv);
      if (P2) {
        const side = P2.who === 'self' ? atk.side : atk.side === 'left' ? 'right' : 'left';
        nb.field = nb.field || {};
        nb.field.objects = nb.field.objects || { left: {}, right: {} };
        const o = (nb.field.objects[side] = nb.field.objects[side] || {});
        o[P2.o] = 4;
        lines.push(`합체 「${P2.mv}」+「${plNm(ALIVE.RESULT.mv)}」 — ${side === 'left' ? '좌측' : '우측'}에 「${P2.o}」 4턴`);
        delete nb.pledgeW;
      }
    } /* 11-07 맹세 합체: 장판 */
    /* 11-23 망령 「기술의 반사」: 반사한 포켓몬마다 행동 순서 바로 다음 칸에 「반사 공격」(추가 행동)을 세운다 — 그 포켓몬의 카드 「공격」을 누르면 같은 기술로, 원래 쓴 포켓몬을 대상으로 열린다. 순서가 없을 때(턴 밖)는 저장 뒤 바로 연다 */
    const RFQ = [];
    atkApplyReflectQueue({ RF, ALIVE, nb, mid, lines, RFQ });
    A().closeModal();
    if (!(await saveBattle(nb0, nb, undefined, { n: atk.name, s: ALIVE.RESULT.mv.name, img: atk.image || '' }))) return;
    A().sysLog(
      `【전달】 ${atk.name} 『${ALIVE.RESULT.mv.name}』${RF ? ' · 반사 공격' : ''} → ${sumL.join(' · ') || '대상 없음'}${dealtAny ? ' — 받는 쪽이 「HP」에서 적용' : ''}${lines.length ? '\n' + lines.join('\n') : ''}`,
      'battle',
      { mid: atk.id, img: atk.image || '' }
    );
    if (RFQ.length)
      RFQ.forEach((e, i) =>
        setTimeout(
          () => {
            try {
              openAttack(e.mid, { mvName: e.move, targets: e.targets, by: e.xact, preT: 1, refl: e.refl, rangeDone: 1 });
            } catch (x) {
              console.warn('반사 공격', x);
            }
          },
          600 + i * 300
        )
      );
    await coverFire(mid, ALIVE.RESULT);
    await shiftUpFire(mid, ALIVE.RESULT);
    if (!RF) {
      await chainAfterAct(mid);
      await mvModAfter(mid, ALIVE.RESULT);
      await comboXact(mid, ALIVE.RESULT);
      await sleepTalkAfter(mid, ALIVE.RESULT);
      await thirdToneAfter(mid, ALIVE.RESULT);
      await uqAfterBoost(mid, ALIVE.RESULT);
      await orderUpAfter(mid, ALIVE.RESULT);
      if (ALIVE.RESULT.auto && ALIVE.RESULT.auto.drainUpPot) await potMark(mid, ALIVE.RESULT.auto.drainUpPot);
      await extraAtkAfter(mid, ALIVE.RESULT);
      await multiTaskAfter(mid, ALIVE.RESULT, atk.hp);
      await swapOutAfter();
    } /* 11-22 「아군의 「소리」 기술에 뒤이어」 */
    /* 11-07 망령 「닌자 자동화가 없어요」: 「자신이 행동한 뒤 …」 포텐셜(닌자 ① 회피 ×1.33 턴 종료까지)은 공격을 적용한 뒤 저절로 건다 — 구문이 있고 횟수(【N/시】) 없는 것만 · 한 턴에 한 번 */
    await fireAfterActPots(RF, mid);
    /* 11-08 「조건 명중」 자동 (돌던지기 → 물 타입 강제 교대 …) */
    try {
      await hitAuto(mid, ALIVE.RESULT);
    } catch (e) {
      console.warn('hitAuto', e);
    }
    /* 11-26 364 「자신의 공격으로 상대가 「HP : 1」이 되었을 때 상대를 「빈사」 상태로 만든다」(제레 발레리 『생사접의 권능』): 맞은 상대의 HP 가 딱 1 로 남으면 0 으로 */
    try {
      if (!ALIVE.RESULT.check)
        for (const r of ALIVE.RESULT.targets || []) {
          if (!r || !r.def || r.def.id === mid || !r.acc || !r.acc.hit) continue;
          await hp1Kill(mid, r.def.id);
        }
    } catch (e) {
      console.warn('hp1', e);
    }
    /* 11-26 07:05 망령 「「아군에게 이 기술을 내보냈을 때」 계기도 만들자」(루파 고무 · 수호 · 선봉): 기술이 같은 편 다른 포켓몬에게 들어갔으면 쓴 쪽의 포텐셜 · 고유가 본다 (대상 = 그 아군) */
    try {
      if (!ALIVE.RESULT.check)
        for (const r of ALIVE.RESULT.targets || []) {
          if (!r || !r.def || r.def.id === mid || (r.acc && r.acc.hit === false)) continue;
          const B1 = ctx().b;
          const a1 = B1.mons[mid],
            d1 = B1.mons[r.def.id];
          if (!a1 || !d1 || !sameT(a1, d1, B1)) continue;
          await evReact('used', {
            mid,
            tgt: d1.id,
            mv: ALIVE.RESULT.mv.name,
            key: 'u' + mid + ':' + d1.id + ':' + ALIVE.RESULT.mv.name + ':' + (+B1.orderIdx || 0)
          });
        }
    } catch (e) {
      console.warn('evReact used', e);
    }
    /* 11-28 망령 「호시미 미야비도 자동화」(『잔설』 「「어스름의자세」가 되었을 때 …」): 「자세」 기술로 자세가 바뀌었으면 그 포켓몬 · 같은 편의 「「X의자세」가 되었을 때」 글이 본다 */
    try {
      const sm = ctx().b.mons[mid];
      if (
        !ALIVE.RESULT.check &&
        sm &&
        ALIVE.RESULT.mv.cat === '변화' &&
        /(^|[,\s])자세($|[,\s])/.test(String(ALIVE.RESULT.mv.tag || '')) &&
        sm.stance &&
        sm.stance === ALIVE.RESULT.mv.name
      )
        await evReact('stance', { mid, tgt: mid, name: sm.stance, key: 's' + mid + ':' + sm.stance + ':' + (+ctx().b.orderIdx || 0) });
    } catch (e) {
      console.warn('evReact stance', e);
    }
    /* 12-07 망령 「감마선 조준」: 이 기술을 적용하는 사이 쓴 포켓몬 자신의 랭크가 오른 능력치가 있으면 「「X」로 「능력치」가 상승했을 때」 계기 (EVM.rankup) */
    try {
      const rk0 = ((nb0.mons || {})[mid] || {}).rank || {},
        rk1 = (ctx().b.mons[mid] || {}).rank || {};
      const ups = Object.keys(rk1).filter(k => (+rk1[k] || 0) > (+rk0[k] || 0));
      if (!ALIVE.RESULT.check && ups.length)
        await evReact('rankup', {
          mid,
          tgt: mid,
          mv: ALIVE.RESULT.mv.name,
          stats: ups,
          key: 'ru' + mid + ':' + ALIVE.RESULT.mv.name + ':' + (+ctx().b.orderIdx || 0)
        });
    } catch (e) {
      console.warn('evReact rankup', e);
    }
    await atkApplyOnHitPots(ALIVE, mid);
    /* 11-22 「상대 기술이 명중하지 않았을 때」 계기 (빗나감 — 「기술 방어」로 막힘 · 무효는 빼고) */ try {
      if (!ALIVE.RESULT.check)
        for (const r of ALIVE.RESULT.targets || []) {
          if (!r || !r.acc || r.acc.hit || r.acc.prot || r.acc.nul || r.acc.refl || !r.def || r.def.id === mid) continue;
          await evReact('miss', { mid, tgt: r.def.id, mv: ALIVE.RESULT.mv.name, key: ALIVE.RESULT.mv.name + '@miss@' + r.def.id + '@' + Date.now() });
        }
    } catch (e) {
      console.warn('evReact miss', e);
    }
    await atkApplyOnProtectPots(ALIVE, mid);
    /* 11-09 감우 54-E: 적용 중 쌓인 계기(드레인 …) · 【함성(기술)】 */ try {
      await evFlush();
      if (ALIVE.RESULT && ALIVE.RESULT.mv && !ALIVE.RESULT.check && !RF)
        await evReact('shout', { mid, mv: ALIVE.RESULT.mv.name, key: ALIVE.RESULT.mv.name + '@' + Date.now() });
    } catch (e) {
      console.warn('evReact', e);
    }
    try {
      if (!ALIVE.RESULT.check && !RF) {
        const mv = ALIVE.RESULT.mv;
        const tags = String(mv.tag || '')
          .split(/[,·#]/)
          .map(x => x.replace(/\s/g, ''))
          .filter(Boolean);
        await evReact('out', { mid, mv: mv.name, tags, key: mv.name + '@out@' + Date.now() });
      }
    } catch (e) {
      console.warn('evReact out', e);
    }
    try {
      await deferFire(mid, '자신의 행동이 끝나서', 'act');
    } catch (e) {
      console.warn('defer', e);
    } /* 11-09 미룬 대미지 */
    /* 11-03 「추가공격」: 포켓몬 하나에게 내보낸 맞는 기술이 명중했으면 1번 더 (위력 · 필중은 구문대로) — 추가 공격 창을 연다 */
    atkApplyExtraAttack(RF, ALIVE, mid);
    /* 교대는 저장 뒤에 (퇴장·등장이 각자 저장한다) */
    if (doF)
      for (const r of ALIVE.RESULT.targets) {
        if (!r.acc.hit || r.def.id === mid) continue;
        const d = ctx().b.mons[r.def.id];
        if (!d || !d.entry || d.hp.cur <= 0) continue;
        /* 11-18 망령 제보 「강제교대기를 맞으면 대미지 판정 이전에 강제교대 당한다」: 받는 쪽이 아직 HP 창에서 대미지를 적용하지 않았으면(lastHit) 강제 교대를 거기에 맡긴다 — 적용하고 살아 있으면 그때 교대 */
        if (d.lastHit && d.lastHit.fromId === mid && d.lastHit.move === ALIVE.RESULT.mv.name && r.dmg) {
          await A().set(['battle', 'mons', d.id, 'lastHit', 'fsw'], { by: atk.name, move: ALIVE.RESULT.mv.name });
          A().sysLog(`${d.name} — 「${ALIVE.RESULT.mv.name}」 대미지를 적용한 뒤 강제 교대`, 'battle');
          continue;
        }
        const g = await switchGuard(d);
        if (g) {
          A().sysLog(`${d.name} 강제 교대를 받지 않는다 (${g})`, 'battle');
          continue;
        }
        const c2 = ctx();
        if (canEdit(c2, d) || c2.mgr) await forcedSwitch(d.id, { sys: true });
        else A().sysLog(`${d.name} 강제 교대 — 상대나 GM 이 「퇴장 → 강제 교대」로 처리`, 'battle');
      }
    /* 11-24 망령 「지휘 자동화」: 「지휘」 = 대상이 쓴 기술을 다시 내보내게 한다 — 대상에 instr={t,by,mv} 를 적고 알린다(그 기술은 공격 창에서 한 번 더 굴린다). 【함성 (아군)】/「지휘」로 내보낸 기술일 때 … 가 이 표시를 본다 */ try {
      if (String(ALIVE.RESULT.mv.name || '').replace(/\s/g, '') === '지휘') {
        for (const r of ALIVE.RESULT.targets || []) {
          if (!r || !r.def || r.def.id === mid) continue;
          const d = ctx().b.mons[r.def.id];
          if (!d || !d.entry || !(d.hp && d.hp.cur > 0)) continue;
          const lm = d.lastMove;
          if (!lm || !lm.name || String(lm.name).replace(/\s/g, '') === '지휘') {
            A().sysLog(`「지휘」 — ${d.name}이(가) 아직 내보낸 기술이 없어 실패`, 'battle', { mid: d.id });
            continue;
          }
          await A().set(['battle', 'mons', d.id, 'instr'], { t: +ctx().b.turn || 0, by: mid, mv: lm.name });
          A().sysLog(`「지휘」 — ${d.name}이(가) 「${lm.name}」을(를) 다시 내보낸다 (공격 창에서 그 기술을 한 번 더 굴린다)`, 'battle', {
            mid: d.id
          });
        }
      }
    } catch (e) {
      console.warn('지휘', e);
    }
    if (swS && ALIVE.RESULT.targets.some(r => r.acc.hit)) {
      const a = ctx().b.mons[mid];
      if (a && a.entry && a.hp.cur > 0) {
        const bench = Object.values(ctx().b.mons).filter(x => x.tid === a.tid && !x.entry && !x.pend && x.hp.cur > 0 && x.id !== mid);
        if (!bench.length) A().sysLog(`${a.name} 교대할 포켓몬이 벤치에 없다`, 'battle');
        else {
          const pk = await uiCtx(ctx().b, a, ALIVE.RESULT.mv.name).pick(bench, '교대해 들어올 포켓몬');
          if (pk) {
            const area = a.entry;
            EXIT_MV = {
              mid,
              mv: ALIVE.RESULT.mv.name,
              hit: ((ALIVE.RESULT.targets || []).find(r => r && r.acc && r.acc.hit && r.def && r.def.id !== mid) || { def: {} }).def.id || ''
            };
            try {
              await exitMon(mid, { noAsk: true, batton: swS === 'batton', sys: true, how: '임의 교대' });
            } finally {
              EXIT_MV = null;
            }
            await enterMon(pk.id, area, { sys: true, how: '임의 교대' });
          }
        }
      }
    }
  }
  /* 12-17 망령 (포로쿠루루 『헌팅 마크』 「「회피 : -1」 이하인 상대가 내보내는 기술의 「유턴」 효과를 무효화한다」): 다른 편 필드 위에 구문 「유턴무효」가 걸린 포켓몬이 있고
    조건(상대랭크 …)이 쓴 쪽에 맞으면 유턴 교대를 하지 않는다 — 배턴터치는 「유턴」 효과가 아니라 그대로 */
  function atkUturnBlock(nb, mid, sw, lines) {
    if (!sw || sw === 'batton' || !FX() || !FX().noUturnBy) return sw;
    const hit = FX().noUturnBy(nb, nb.mons[mid]);
    if (!hit) return sw;
    lines.push(`${hit.m.name} 「${hit.e.name}」 — ${nb.mons[mid].name}의 「유턴」 효과를 무효화했다 (교대하지 않는다)`);
    return '';
  }
  /* 11-03 망령 「악인: 기본 1턴 — 기술을 내보내면 즉시 해제, 아니면 1턴이 지나면 해제」(송전 · 침수도 같은 「다음 기술」 상태): 창을 열 때 이미 걸려 있던 것을 푼다 (12-22 빠져 있던 것) */
  function clearTypeStates(a, atk) {
    const off = ['Electrify', 'Flooding', 'Knave'].filter(k => a.states[k] && (atk.states || {})[k]);
    for (const k of off) delete a.states[k];
    return off.map(stKoU);
  }
  /* 11-08 51-2: 기술을 내보내면 「유리구두」「자세잡기」 · 행동하면 「대검돌격」(창을 열 때 이미 걸려 있던 것) 해제 · 맞은 쪽 「록온」「마음의눈」 해제 · 「미클열매」 소모 */
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  function atkApplyClearOnUse({ nb, mid, ALIVE, RF, atk, lines }) {
    const a = nb.mons[mid];
    if (a && a.states && !ALIVE.RESULT.check && !RF) {
      const off = [];
      if (a.states.GlaiveRush && (atk.states || {}).GlaiveRush) {
        delete a.states.GlaiveRush;
        off.push('대검돌격');
      }
      for (const k of ['GlassShoes', 'Positioning'])
        if (a.states[k]) {
          delete a.states[k];
          off.push(stKoU(k));
        }
      off.push(...clearTypeStates(a, atk));
      if (off.length) lines.push(`${a.name} 「${off.join('」「')}」 해제 — 기술을 내보냈다`);
    }
    if (!ALIVE.RESULT.check)
      for (const r of ALIVE.RESULT.targets) {
        const d = nb.mons[r.def.id];
        if (!d || d.id === mid || !r.acc || !r.acc.hit || !d.states) continue;
        const off = ['LockOn', 'Gaze'].filter(k => d.states[k]);
        for (const k of off) delete d.states[k];
        if (off.length) lines.push(`${d.name} 「${off.map(stKoU).join('」「')}」 — 기술을 받아 해제`);
      }
    if (a && ALIVE.RESULT.micle && !ALIVE.RESULT.check && FX() && FX().useItem) {
      const t = FX().useItem(a, '미클열매');
      if (t) lines.push(t);
    }
  }
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  function atkApplyTarget({ nb, sumL, ALIVE, atk, lines, dealtAny, md, rndOf, r }) {
    const def = nb.mons[r.def.id];
    if (!def) return dealtAny;
    if (!r.acc.hit) {
      sumL.push(`${def.name} ${r.acc.prot ? '막힘' : r.acc.refl ? '반사' : r.acc.nul ? '무효' : '빗나감'}`);
      if (r.acc.edict) {
        def.flags = Object.assign({}, def.flags || {}, { dodgeUsed: 1 });
        lines.push(`${def.name} — 『주인의 칙령』으로 공격을 회피했다 (이번 턴 1번)`);
      }
      /* 11-18 망령 「맥 콘 글린 『환상을 먹다』 【보급】/「페어리」 공격을 받으면 무효화한다」: 횟수가 있는 무효(완화 ×0 … N회)는 막을 때마다 하나 깎는다 · 【보급】 포텐셜이면 이번 등장에 썼다고 적는다 */
      if (r.acc.nul) {
        try {
          const an = allyNul(nb, def, ALIVE.RESULT.moveTypes, anulKey(atk, ALIVE.RESULT.mv));
          if (
            an &&
            an.name ===
              String(r.acc.nul)
                .replace(/[『』]/g, '')
                .trim()
          ) {
            const T = +nb.turn || 0;
            const ow = an.tid ? (nb.trainers || {})[an.tid] : (nb.mons || {})[an.mid];
            if (ow) {
              const tk = an.tid ? 'uTurn' : 'potTurn',
                uk = an.tid ? 'uUses' : 'potUses';
              if (an.per) ow[tk] = Object.assign({}, ow[tk] || {}, { [an.raw]: T });
              if (an.mmax != null) {
                const u = (ow[uk] || {})[an.raw];
                ow[uk] = Object.assign({}, ow[uk] || {}, { [an.raw]: Math.max(0, (u == null ? an.mmax : +u) - 1) });
              }
            }
            const sk = { 공격: 'attack', 방어: 'defense', 특공: 'specialattack', 특방: 'specialdefense', 스피드: 'speed' }[an.stat];
            if (sk) {
              def.rank = def.rank || {};
              def.rank[sk] = Math.max(-6, Math.min(6, (+def.rank[sk] || 0) + an.n));
            }
            lines.push(
              `【${an.tid ? '고유' : '포텐셜'}】 『${an.name}』 — ${def.name}이(가) 받은 기술을 무효화 · 「${an.stat} : ${an.n > 0 ? '+' : ''}${an.n}」`
            );
          }
        } catch (e) {
          console.warn('allyNul apply', e);
        }
      }
      if (r.acc.nul) lines.push(...traitNulGain(nb.mons[atk.id] || atk, def, r.acc.nul));
      if (r.acc.nul && FX()) {
        const e = ((def.fx || {}).mods || []).find(x => x && x.kind === 'guard' && +x.v === 0 && x.name === r.acc.nul && +x.uses > 0);
        if (e) FX().consume(nb, [{ who: def.id, key: e.key, kind: 'guard' }]);
        const pp = potSrc(def).find(q => q && String(q.name || '').replace(/[『』]/g, '') === String(r.acc.nul).replace(/[『』]/g, ''));
        if (pp && useTag(pp.eff, '보급')) {
          def.potTurn = def.potTurn || {};
          def.potTurn._sup = Object.assign({}, def.potTurn._sup || {}, { [pp.name]: 1 });
        }
      }
      return dealtAny;
    }
    if (!r.dmg) {
      sumL.push(`${def.name}${noDmgText(ALIVE.RESULT.mv, r)}`);
      return dealtAny;
    }
    const crit = r.hits.some(h => h.v === 2);
    dealtAny = true;
    const am = atkMul(r, md);
    /* 10-27 제보: HP 창에 감쇄 요소가 다 안 보였다 — 기본 대미지에 이미 들어간 배율을 적어 둔다. pub = 누구나 봐도 되는 것(전체기 · 화상 · 날씨 · 필드 · 벽 · 받는 쪽 완화 …), atk = 공격 쪽 보정(소지품 · 특성 · 자속 …, 공격 쪽을 다룰 수 있는 사람만) */
    const hfx = mulParts(r, md, atk);
    if (ALIVE.RESULT.mv.cat !== '변화') def.hitT = +nb.turn || 0; /* 11-09 감우 55: 이번 턴 공격을 받았다 (힘껏펀치류 실패) */
    {
      const T0 = +ctx().b.turn || 0;
      const HB = def.hitBy && +def.hitBy.t === T0 ? (def.hitBy.by || []).slice() : [];
      if (!HB.includes(atk.id)) HB.push(atk.id);
      def.hitBy = { t: T0, by: HB };
    } /* 11-26 이번 턴 누구에게 맞았나 (drainUp 「대상의 공격을 받으면」) */
    def.lastHit = {
      hfx,
      from: atk.name,
      fromId: atk.id,
      move: ALIVE.RESULT.mv.name,
      moveType: (rndOf(ALIVE.RESULT.mv) ? S().typeKo(rndOf(ALIVE.RESULT.mv)) : ALIVE.RESULT.mv.type) || '',
      eff: r.eff.value,
      effType: r.eff.type || '',
      total: Math.floor(r.dmg.total * am),
      min: Math.floor(r.dmg.min * am),
      max: Math.floor(r.dmg.max * am),
      hits: r.hits.length,
      crit,
      per: perOf(r.dmg, am),
      perCrit: r.hits.map(h => h.v === 2),
      ...(r.dmgAlt
        ? {
            alt: {
              total: Math.floor(r.dmgAlt.total * am),
              min: Math.floor(r.dmgAlt.min * am),
              max: Math.floor(r.dmgAlt.max * am),
              crit: !crit,
              per: perOf(r.dmgAlt, am)
            }
          }
        : {}),
      guard: r.guardU ?? r.guard,
      guardCrit: r.guardCritU ?? r.guardCrit,
      guardNote: [
        (r.mods &&
          r.mods.names
            .filter(x => x.who === def.id)
            .map(x => x.txt)
            .join(' · ')) ||
          '',
        r.guardU != null && r.guardU !== r.guard ? '공격 창에서 ×' + r.guardU : ''
      ]
        .filter(Boolean)
        .join(' · '),
      endure: r.endU ?? r.endure,
      defer: (r.mods && r.mods.defer) || '',
      deferAll: r.mods && r.mods.deferAll ? 1 : 0,
      manual: r.manU || 1,
      berry: !!r.berryU,
      expect: r.hp ? r.hp.final : 0,
      at: Date.now(),
      turn: +nb.turn || 0,
      mt: ALIVE.RESULT.moveTypes || [],
      cat: ALIVE.RESULT.mv.cat || '',
      ct: !!(A().contactOf && A().contactOf(ALIVE.RESULT.mv) === 'O') && !HAS(atk, '방호패드') && !farOf(atk),
      ...(HAS(atk, '방호패드') && A().contactOf && A().contactOf(ALIVE.RESULT.mv) === 'O' ? { pad: 1 } : {}),
      multi: ALIVE.RESULT.targets.length > 1
    };
    if (r.mods) heldSpend(nb, r.mods.names);
    if (FX() && r.mods) lines.push(...(FX().consume(nb, r.mods.names) || []));
    if (def.flags && def.flags.endure) def.flags.endureUsed = 1;
    sumL.push(
      `${def.name} ≈ ${r.hp ? r.hp.final : 0}${r.eff.value !== 1 ? ' ×' + r.eff.value : ''}${crit ? ' 급소' : ''}${r.acc.multi ? ' ' + r.hits.length + '타' : ''}`
    );

    return dealtAny;
  }
  /* 되돌려주기(카운터 류)의 대미지. 12-27 망령(결정 카드 「배리어에 막히게」): 보통 공격처럼 레이드 배리어에서 멈추고 깨진다 */
  function counterStrike(k, name, taken, mul, lines) {
    const v = Math.max(1, Math.floor(+taken * mul));
    const fl = raidFloor(k);
    const d = Math.max(0, Math.min(v, k.hp.cur - fl));
    k.hp.latest = k.hp.cur;
    k.hp.cur -= d;
    if (k.hp.cur <= 0) k.entry = '';
    const stop = d < v && fl ? ` (배리어 ${fl} 에서 멈춤 −${d})` : '';
    lines.push(`「${name}」 — ${k.name}에게 받은 대미지 ${taken} × ${mul} = −${v}${stop} → ${k.hp.cur}/${k.hp.max}${k.hp.cur <= 0 ? ' 빈사!' : ''}`);
    if (fl && k.hp.cur <= fl) lines.push(raidBreak(k, fl));
  }
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  async function atkApplyMoveAuto({ ALIVE, RF, nb, mid, md, lines, atk, mtys }) {
    if (ALIVE.RESULT.auto && FX()) {
      const AU = ALIVE.RESULT.auto,
        a = RF && nb.mons[RF.from] ? nb.mons[RF.from] : nb.mons[mid];
      /* 11-23 반사 공격: 반동 · 추가 효과(자신에게 오는 것 포함)의 주인 = 원래 쓴 포켓몬 */ const ck2 = k => {
        const el = md.querySelector(`[data-ag="${k}"]`);
        return !!(el && el.checked);
      };
      const ckx = t => {
        const ex = [
          ...(AU.recoil ? ['recoil'] : []),
          ...(AU.drain ? ['drain'] : []),
          ...(AU.selfFaint ? ['faint'] : []),
          ...(AU.forceSwitch ? ['fsw'] : []),
          ...(AU.selfSwitch ? ['ssw'] : [])
        ];
        const el = md.querySelector(`[data-agx="${ex.indexOf(t)}"]`);
        return !!(el && el.checked);
      };
      const runOps = async (ops, def) => {
        if (RF) {
          const r = await FX().run(
            ops.map(o => (o && (o.tgt == null || ['target', 'enemy', 'enemy1', 'self'].includes(o.tgt)) ? Object.assign({}, o, { tgt: 'self' }) : o)),
            Object.assign({}, uiCtx(nb, a, ALIVE.RESULT.mv.name), { floor: RAID_FLOOR })
          );
          lines.push(...r.lines);
          return;
        }
        const map = def ? tgtFor(atk, def) : o => o;
        const cx = Object.assign(
          {},
          uiCtx(nb, a, ALIVE.RESULT.mv.name),
          { floor: RAID_FLOOR },
          def ? { pick: list => list.find(x => x.id === def.id) || null } : {}
        );
        const r = await FX().run(ops.map(map), cx);
        lines.push(...r.lines);
      };
      /* 11-07 망령 「은밀망토가 전체기에선 추가 효과를 다 무시하고 있어? 자기만 안 받는 건데」: 상대 전체에 한 번 거는 부가효과(sec · 「상대 전체」)는 은밀망토를 가진 포켓몬만 빼고 건다 (예전엔 은밀망토를 아예 안 봤다) */
      /* 11-09 감우 54-A: 반동 문맥(기술 · 맞은 대상) — 반동 비례 대미지와 「반동 (특공) : -2」 같은 능력 반동 둘 다 「비례무시 반동 …」으로 막는다 */ const RQX =
        (() => {
          let v;
          return () => {
            if (v !== undefined) return v;
            const RT = (ALIVE.RESULT.targets.find(r => r.acc && r.acc.hit) || ALIVE.RESULT.targets[0] || {}).def;
            try {
              v = Object.assign(
                moveQuery(
                  a,
                  RT ? nb.mons[RT.id] || RT : null,
                  ALIVE.RESULT.mv,
                  ALIVE.RESULT.moveTypes || mtys(ALIVE.RESULT.mv),
                  1,
                  ALIVE.RESULT.targets.length < 2
                ),
                { pcr: {} }
              );
            } catch (e) {
              v = null;
            }
            return v;
          };
        })();
      const rcF = x0 => {
        if (!(x0.ops || []).some(o => o && o.recoil) || !FX().noindUse) return x0;
        const nm = FX().noindUse(a, 'recoil', RQX());
        if (!nm) return x0;
        lines.push(`${a.name} 「${nm}」 — 「${ALIVE.RESULT.mv.name}」의 반동(능력 변화)을 받지 않는다`);
        const ops = x0.ops.filter(o => !(o && o.recoil));
        return ops.length ? Object.assign({}, x0, { ops }) : null;
      };
      for (const [j, x0] of (ALIVE.RESULT.once || []).entries())
        if (x0.ok && ck2('o' + j)) {
          const x = rcF(x0);
          if (!x) continue;
          const hitE = ALIVE.RESULT.targets
            .filter(r => r.acc && r.acc.hit && r.def && !sameT(r.def, atk))
            .map(r => nb.mons[r.def.id])
            .filter(Boolean);
          const cov = x.g && x.g.sec && (x.ops || []).some(o => o.tgt === 'enemy') ? hitE.filter(d => covOf(d)) : [];
          if (!cov.length) {
            /* 11-23 『기술』의 회복량을 강화(1/4→1/2) — 글로 읽는다 */ let ops1 = x.ops;
            try {
              const U = RF && nb.mons[RF.by] ? nb.mons[RF.by] : a;
              const fu = FX().fracUp
                ? FX().fracUp(
                    [{ name: '특성 : ' + abNm(U), eff: abTxt(U) || U.abilityEff }, ...potSrc(U).filter(p => p && p.name && !(p.ph && !p.apt))],
                    ALIVE.RESULT.mv.name,
                    [],
                    ops1
                  )
                : null;
              if (fu && !fu.types) {
                ops1 = fu.ops;
                lines.push(`${U.name} 「${fu.name}」 — 「${ALIVE.RESULT.mv.name}」 강화 (${fu.from} → ${fu.to})`);
              }
            } catch (e) {}
            await runOps(ops1, null);
            continue;
          }
          for (const d of cov) lines.push(`${d.name} 「${covOf(d)}」 — 『${ALIVE.RESULT.mv.name}』의 추가 효과를 받지 않았다`);
          const rest = (x.ops || []).filter(o => o.tgt !== 'enemy');
          if (rest.length) await runOps(rest, null);
          for (const d of hitE)
            if (!cov.includes(d))
              await runOps(
                (x.ops || []).filter(o => o.tgt === 'enemy').map(o => Object.assign({}, o, { tgt: 'target' })),
                d
              );
        }
      for (const [i, r] of ALIVE.RESULT.targets.entries())
        for (const [j, x] of (r.sec || []).entries())
          if (x.g && x.ok && ck2('t' + i + '_' + j)) {
            const d = nb.mons[r.def.id];
            if (!d) continue;
            /* 11-03 「반사」: 상대의 변화기를 되받아친다 — 효과가 쓴 쪽에. 12-06 「반무적」일 때 받은 변화기는 반사하지 않는다(매직미러 ②) */ const bo =
              ALIVE.RESULT.mv.cat === '변화' && !RF && d.id !== mid && !sameT(d, a, nb) && !semiOf(d)
                ? bncOf(d, ALIVE.RESULT.mv, ALIVE.RESULT.moveTypes || mtys(ALIVE.RESULT.mv))
                : null;
            if (bo) {
              lines.push(`${d.name} 「${bo.name}」 — 「${ALIVE.RESULT.mv.name}」를 되받아쳤다`);
              {
                const bn = String(bo.name || '')
                  .replace(/^특성\s*:\s*/, '')
                  .trim();
                if (bn && bn === abNm(d) && nb.mons[d.id]) nb.mons[d.id].trFire = { n: bn, k: Date.now(), opp: mid };
              }
              /* 11-22 매직미러 등 반사 특성 → 「특성 : X」 발동 계기 */ await runOps(x.ops, a);
              continue;
            }
            {
              /* 11-23 「「기술」이 「타입 : X」에게 위력이 강화(1/3→1/2)」 — 글로 읽어 비례 대미지 분수를 바꾼다 */ let ops1 = x.ops;
              try {
                const U = RF && nb.mons[RF.by] ? nb.mons[RF.by] : a;
                const fu = FX().fracUp
                  ? FX().fracUp(
                      [{ name: '특성 : ' + abNm(U), eff: abTxt(U) || U.abilityEff }, ...potSrc(U).filter(p => p && p.name && !(p.ph && !p.apt))],
                      ALIVE.RESULT.mv.name,
                      tysOf(d),
                      ops1
                    )
                  : null;
                if (fu) {
                  ops1 = fu.ops;
                  lines.push(`${U.name} 「${fu.name}」 — 「${ALIVE.RESULT.mv.name}」의 위력 강화 (${fu.from} → ${fu.to})`);
                }
              } catch (e) {}
              await runOps(ops1, d);
            }
          }
      const dealt = ALIVE.RESULT.targets.filter(r => r.acc.hit && r.dmg).reduce((s2, r) => s2 + (r.hp ? r.hp.final : 0), 0);
      const anyHit = ALIVE.RESULT.targets.some(r => r.acc.hit);
      if (AU.recoil && ckx('recoil') && a.hp.cur > 0) {
        const R2 = AU.recoil;
        const base = R2.basis === 'max' ? a.hp.max : dealt;
        const ok =
          R2.when === 'miss'
            ? !anyHit && !ALIVE.RESULT.targets.some(r => r.acc && r.acc.refl)
            : anyHit && (R2.basis === 'max' || dealt > 0); /* 반사당한 것은 빗나감 반동이 아니다 */
        /* 11-09 감우 54-A: 기술별 · 조건부 반동 무시(비례무시 반동 기술:X 상대타입:Y …) · 「1회」는 여기서 깎는다 · 「반동빈사」 = 반동으로는 HP 1 */ const RQ =
          RQX();
        if (ok) {
          const NR = R2.hard ? '' : FX().noindUse ? FX().noindUse(a, 'recoil', RQ) : FX().noind(a, 'recoil') || FX().noind(a, '') ? '비례 무시' : '';
          if (NR) lines.push(`${a.name} 반동을 받지 않는다 (「${NR}」)`);
          else {
            const [p, q] = R2.frac.split('/').map(Number);
            const hv = FX().indHalf ? FX().indHalf(a, Math.max(1, Math.floor((base * p) / q))) : null;
            const v = hv ? hv.v : Math.max(1, Math.floor((base * p) / q));
            a.hp.latest = a.hp.cur;
            a.hp.cur = Math.max(0, a.hp.cur - v);
            let ko = '';
            if (a.hp.cur <= 0 && FX().noindUse) {
              ko = FX().noindUse(a, 'recoilko', RQ);
              if (ko) a.hp.cur = 1;
            }
            lines.push(
              `${a.name} 반동 −${v}${R2.basis === 'max' ? '' : ' (예상 대미지 ' + dealt + '의 ' + R2.frac + ')'}${hv ? ` (「${hv.name}」 반감)` : ''} → ${a.hp.cur}${ko ? ' (「' + ko + '」 반동으로는 빈사가 되지 않는다)' : ''}`
            );
          }
        }
      }
      /* 11-09 감우 55: 카운터 · 미러코트 · 메탈버스트 · 앙갚음 — 이번 턴 마지막으로 받은 공격(lastTaken)의 대미지 × 배율을 그 공격을 한 포켓몬에게 */ if (
        AU.counter &&
        a &&
        a.hp.cur > 0
      ) {
        const lt = a.lastTaken;
        const h = lt && lt.hit && lt.hit.lh;
        const T = +nb.turn || 0;
        const k = h && nb.mons[h.fromId];
        const xcat =
          lt && +lt.turn === T && h && k && AU.counter.cat && h.cat !== AU.counter.cat ? counterCatPot(a, k, ALIVE.RESULT.mv.name, h.cat) : null;
        if (xcat) lines.push(xcat);
        if (!lt || +lt.turn !== T || !h || !k || (AU.counter.cat && h.cat !== AU.counter.cat && !xcat))
          lines.push(`「${ALIVE.RESULT.mv.name}」 — 이번 턴 ${AU.counter.cat ? AU.counter.cat + '기로 ' : ''}받은 공격이 없어 실패`);
        else if (!k.entry || k.hp.cur <= 0) lines.push(`「${ALIVE.RESULT.mv.name}」 — ${k.name}이(가) 필드에 없어 실패`);
        else if (ALIVE.RESULT.targets.some(r => r.def.id === k.id && noEffect(r)))
          lines.push(`「${ALIVE.RESULT.mv.name}」 — ${k.name}에게는 효과가 없다 (상성 ×0)`);
        else {
          counterStrike(k, ALIVE.RESULT.mv.name, lt.v, AU.counter.mul, lines);
        }
      }
      /* 11-18 「「타입 : X」에게 N/M의 드레인」(물마름): 그 타입을 맞힌 몫만 — 자신의 「「타입 : Y」에게도 「기술」의 드레인 효과가 발동한다」(맥 콘 글린 『환상을 마시다』)면 Y 도 */
      let dealtD = dealt;
      if (AU.drainVs && AU.drainVs.length) {
        const vs = new Set(AU.drainVs);
        for (const p of potSrc(a)) {
          const r = String((p && p.eff) || '').match(
            /((?:「타입\s*:\s*[^」]+」\s*(?:,|·)?\s*)+)에게도\s*「([^」]+)」의\s*드레인\s*효과가\s*발동한다/
          );
          if (r && r[2].trim() === String(ALIVE.RESULT.mv.name).trim())
            for (const x of r[1].matchAll(/「타입\s*:\s*([^」]+)」/g))
              for (const t of x[1].split(/[,·\/]/)) {
                const en = S().typeEn(t.trim());
                if (en) vs.add(en);
              }
        }
        dealtD = ALIVE.RESULT.targets
          .filter(r => r.acc.hit && r.dmg && tysOf(nb.mons[r.def.id] || r.def).some(t => vs.has(t)))
          .reduce((s2, r) => s2 + (r.hp ? r.hp.final : 0), 0);
        if (!dealtD && dealt > 0)
          lines.push(`「${ALIVE.RESULT.mv.name}」 드레인 — ${[...vs].map(t => S().typeKo(t)).join('·')} 타입을 맞히지 않아 없음`);
      }
      /* 11-23 망령 결정: 반사 공격의 드레인은 반사한 쪽이 회복한다 (반동 · 추가 효과만 원래 쓴 포켓몬) */ {
        const dA = RF ? nb.mons[mid] : a;
        if (AU.drain && ckx('drain') && dealtD > 0 && dA.hp.cur > 0) {
          if ((dA.states || {}).HealBlock) lines.push(`${dA.name} 「회복봉인」이라 드레인 없음`);
          else if (NOHEAL(dA, 'drain')) lines.push(`${dA.name} ${NOHEAL(dA, 'drain')} — 드레인이 발동하지 않는다`);
          else if (HEALINV(dA)) healInvCut(dA, drainAmount(dA, dealtD, AU.drain), lines, `드레인 (예상 대미지 ${dealtD}의 ${AU.drain})`);
          else {
            const v = drainAmount(dA, dealtD, AU.drain);
            const [hv, hx] = HEALCUT(dA, v, '드레인');
            const h = Math.min(hv, dA.hp.max - dA.hp.cur);
            dA.hp.latest = dA.hp.cur;
            dA.hp.cur += h;
            lines.push(`${dA.name} 드레인 +${h} (예상 대미지 ${dealtD}의 ${AU.drain})${hx} → ${dA.hp.cur}`);
            if (h > 0) EVQ.push(['drain', { mid: dA.id, key: 'd' + Date.now() }]);
          }
        }
      }
      if (AU.selfFaint && ckx('faint') && a.hp.cur > 0) {
        a.hp.latest = a.hp.cur;
        a.hp.cur = 0;
        lines.push(`${a.name} 「${ALIVE.RESULT.mv.name}」 사용 후 빈사`);
      }
      for (const id in nb.mons) {
        const x = nb.mons[id];
        if (x.entry && x.hp.cur <= 0) {
          x.entry = '';
          lines.push(`${x.name}은(는) 쓰러졌다!`);
        }
      }
    }
  }
  /* 11-21 망령 「기술 해석도 만들자」: 효과 글에 「대상(상대)의 데이터를 해석한다」가 있는 기술(꿰뚫어보기 · 냄새구별 · 미라클아이 · 간파하기 …)이 맞으면, 쓴 포켓몬의 트레이너가 맞은 상대를 데이터 해석 (강제 · 도감 횟수 없음 · 소지품은 안 보임) */
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  function atkApplyAnalyze({ ALIVE, nb, mid, lines }) {
    const ex = String(ALIVE.RESULT.mv.eff || '');
    const am = nb.mons[mid];
    if (am && window.OM_DEX_UI && /(?:대상|상대)(?:\s*포켓몬)?의\s*데이터를\s*해석/.test(ex)) {
      const tgs = ALIVE.RESULT.targets
        .filter(r => r.acc && r.acc.hit && r.def && !sameT(r.def, am, nb))
        .map(r => r.def.id)
        .filter(id => nb.mons[id]);
      if (tgs.length) {
        lines.push(`「${ALIVE.RESULT.mv.name}」 — ${tgs.map(id => nb.mons[id].name).join(' · ')}의 데이터를 해석한다`);
        const vw = am.tid,
          mvN = ALIVE.RESULT.mv.name;
        /* 11-26 망령 「기술 쪽도 막아」: 기술 해석도 해석 차단에 막힌다 — 기술 글에 「차단을 무시」가 있을 때만 뚫는다 */
        const dexForce = !!(FX() && FX().dexPierce && FX().dexPierce(ex));
        setTimeout(
          () =>
            tgs.forEach((id, i) =>
              setTimeout(() => {
                Promise.resolve(
                  window.OM_DEX_UI.analyze(vw, id, { forced: dexForce, free: true, quiet: tgs.length > 1, via: 'move', by: mvN, byMid: mid })
                ).catch(e => console.warn('기술 해석', e));
              }, i * 250)
            ),
          900
        );
      }
    }
  }
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  function atkApplySketch({ RF, nb, mid, ALIVE, lines }) {
    const am = RF ? null : nb.mons[mid];
    const mvN = String(ALIVE.RESULT.mv.name || '').trim();
    const NOSK = ['스케치', '발버둥', '잡담', '흉내내기'];
    if (am && !ALIVE.RESULT.check && /대상이\s*마지막으로\s*사용한\s*기술이\s*된다/.test(String(ALIVE.RESULT.mv.eff || ''))) {
      const r0 = (ALIVE.RESULT.targets || []).find(r => r.acc && r.acc.hit && r.def && r.def.id !== mid);
      const d = r0 && nb.mons[r0.def.id];
      const lm = d && d.lastMove && d.lastMove.name;
      const k = (am.moves || []).findIndex(x => x && x.name === mvN);
      const IM = window.OM_IMPORT;
      const ok = d && lm && !NOSK.includes(lm) && !(am.moves || []).some(x => x && x.name === lm) && k >= 0 && IM && IM.move;
      if (ok) {
        const nm = IM.move(lm, false);
        nm.sketch = mvN;
        am.moves = am.moves.slice();
        am.moves[k] = nm;
        lines.push(`【스케치】 ${am.name} — ${d.name}의 『${lm}』를 베꼈다 (시합 중 유지)`);
      } else
        lines.push(
          `${am.name} 『${mvN}』 — ${!d ? '맞은 대상이 없다' : !lm ? d.name + '이(가) 아직 기술을 쓰지 않았다' : NOSK.includes(lm) ? '「' + lm + '」는 베낄 수 없다' : k < 0 ? '기술 칸을 찾지 못했다' : '이미 「' + lm + '」를 지니고 있다'} — 기술 검색 창에서 고른다`
        );
      /* 11-06 망령 「기본은 마지막 기술, 검색해서 다른 걸로도」: 저장 뒤 DB 기술 검색 창 (고른 기술로 그 칸을 다시 바꾼다 · 닫으면 그대로) */
      if (k >= 0) setTimeout(() => sketchPick(mid, k, ok ? lm : '', mvN), 700);
    } else if (
      am &&
      !ALIVE.RESULT.check &&
      mvN &&
      mvN !== '발버둥' &&
      !ALIVE.RESULT.mv.ext &&
      ((am.consec = {
        name: mvN,
        n:
          am.lastMove && am.lastMove.name === mvN && +am.lastMove.turn === (+nb.turn || 0) - 1
            ? (am.consec && am.consec.name === mvN ? +am.consec.n : 1) + 1
            : 1
      }),
      true)
    )
      am.lastMove = { name: mvN, turn: +nb.turn || 0, tg: (ALIVE.RESULT.targets || []).map(r => r && r.def && r.def.id).filter(Boolean) };
    /* 11-09 감우 57: tg = 이 기술의 대상 (「지정기술」 — 나에게 내보냈나) */ if (
      am &&
      !ALIVE.RESULT.check &&
      (am.states || {}).DestinyBond &&
      String(mvN || '').replace(/\s/g, '') !== '길동무'
    ) {
      delete am.states.DestinyBond;
      lines.push(`${am.name} 「길동무」 해제 (다음 행동)`);
    }
    /* 11-09 감우 54: 「자세」 기술(날개의자세 · 불길의자세 …)을 쓰면 지금 자세로 남긴다 — 구문 조건 「자세:날개의자세」 (교대하면 풀린다(11-23) · 다른 자세를 쓰면 바뀐다) */ if (
      am &&
      !ALIVE.RESULT.check &&
      ALIVE.RESULT.mv &&
      ALIVE.RESULT.mv.cat === '변화' &&
      /(^|[,\s])자세($|[,\s])/.test(String(ALIVE.RESULT.mv.tag || '')) &&
      /의자세$/.test(mvN || '')
    )
      am.stance = mvN;
    if (am && !ALIVE.RESULT.check && ALIVE.RESULT.mv) {
      const au = ALIVE.RESULT.auto || {};
      if (au.iai) {
        am.iai = au.iai;
        lines.push(`${am.name} 다음 「거합」 기술 → 「${S().typeKo(au.iai)}」`);
      } else if (au.stance || (ALIVE.RESULT.mv.cat === '변화' && /의자세$/.test(mvN || ''))) delete am.iai;
      else if (am.iai && /(^|[,\s])거합($|[,\s])/.test(String(ALIVE.RESULT.mv.tag || ''))) delete am.iai;
    }
    /* 11-08 51-2 ⑬ 메트로놈: 같은 기술을 연속해서 쓴 수 (다른 기술 · 교대면 처음부터) */ if (
      am &&
      !ALIVE.RESULT.check &&
      mvN &&
      !ALIVE.RESULT.mv.ext
    )
      am.metro = { name: mvN, n: am.metro && nmMv(am.metro.name) === mvN ? (+am.metro.n || 0) + 1 : 1 };
    if (am && !ALIVE.RESULT.check && ALIVE.RESULT.mv && am.mvMod) shootOff(am, lines);
  }
  /* 11-06 소지품 기술 (벌레먹기 · 쪼아대기 · 탁쳐서떨구기 · 도둑질 · 탐내기 · 트릭 · 바꿔치기 · 내던지기 — 효과 글로): 맞은 대상마다 소지품을 옮기고 줄을 남긴다. 상태 이상(내던지기 화염구슬 …)은 FX 로 */
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  async function atkApplyItemMove({ ALIVE, nb, mid, lines }) {
    const IK = OI() && OI().moveKind ? OI().moveKind(ALIVE.RESULT.mv) : '';
    if (IK && nb.mons[mid]) {
      const hits = ALIVE.RESULT.targets.map(r => ({
        id: r.def.id,
        hit: !!r.acc.hit,
        dmg: !!(r.acc.hit && r.dmg && !(r.eff && +r.eff.value === 0)),
        final: r.hp ? r.hp.final : 0
      }));
      let R2 = { lines: [], st: [] };
      try {
        R2 = OI().moveFx(nb, mid, IK, hits, {
          name: ALIVE.RESULT.mv.name,
          mt: ALIVE.RESULT.moveTypes || [],
          cat: ALIVE.RESULT.mv.cat,
          eff: Object.fromEntries(ALIVE.RESULT.targets.map(r => [r.def.id, r.eff ? +r.eff.value : 1])),
          multi: ALIVE.RESULT.targets.length > 1,
          turn: +nb.turn || 0
        });
      } catch (e) {
        console.warn(e);
      }
      lines.push(...R2.lines);
      for (const x of R2.st || []) {
        const d = nb.mons[x.id];
        if (!d || !FX()) continue;
        try {
          const rr = await FX().run(
            [{ k: 'state', state: x.en, tgt: 'target' }].map(tgtFor(nb.mons[mid], d)),
            Object.assign({}, uiCtx(nb, nb.mons[mid], ALIVE.RESULT.mv.name), { pick: list => list.find(q => q.id === d.id) || null })
          );
          lines.push(...rr.lines.map(t => `「${x.from}」 ${t}`));
        } catch (e) {
          console.warn(e);
        }
      }
    }
  }
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  function atkApplyClearField({ ALIVE, nb, atk, lines }) {
    const e = String(ALIVE.RESULT.mv.eff || '');
    const hitAny = ALIVE.RESULT.targets.some(r => r.acc.hit);
    const ok = !/명중(\s*후|했을\s*때)/.test(e) || hitAny;
    const f2 = (nb.field = nb.field || {});
    f2.objects = f2.objects || {};
    const foe = atk.side === 'left' ? 'right' : 'left';
    const HZ = [...OBJ_CAT[2][4], ...OBJ_CAT[3][4]],
      WL = ['리플렉터', '빛의장막', '오로라베일'];
    const strip = (side, list) => {
      const o = (f2.objects[side] = Object.assign({}, f2.objects[side] || {}));
      const gone = list.filter(k => +o[k] > 0);
      gone.forEach(k => delete o[k]);
      if (gone.length) lines.push(`${SIDE_KO[side]} ${gone.map(k => '「' + k + '」').join('')} 철거 — 『${ALIVE.RESULT.mv.name}』`);
    };
    if (ok) {
      if (/적진의\s*「장벽」「신비의부적」「흰안개」/.test(e)) {
        strip(foe, [...WL, '신비의부적', '흰안개']);
        if (/필드 전체의\s*「+설치물」+/.test(e)) {
          strip('left', HZ);
          strip('right', HZ);
        }
      } else {
        if (/자진의\s*「설치물」[^.]*철거/.test(e)) strip(atk.side, HZ);
        if (/자진의\s*「장벽」[^.]*철거/.test(e)) strip(atk.side, WL);
        else if (/「장벽」[^.]*철거/.test(e)) {
          const sd = [...new Set(ALIVE.RESULT.targets.filter(r => r.acc.hit && r.def.side !== atk.side).map(r => r.def.side))];
          (sd.length ? sd : [foe]).forEach(s => strip(s, WL));
        }
      }
      if (/「필드」[^.]*철거/.test(e) && f2.terrain && f2.terrain.type) {
        lines.push(`「${f2.terrain.type}」 철거 — 『${ALIVE.RESULT.mv.name}』`);
        f2.terrain = { type: '', count: 0 };
      }
      if (/「전체기 방어」\s*상태로/.test(e)) {
        const o = (f2.objects[atk.side] = Object.assign({}, f2.objects[atk.side] || {}));
        o['와이드가드'] = 1;
        lines.push(`${SIDE_KO[atk.side]} 「와이드가드」 — 턴 종료까지 전체기를 막는다 (연속으로 쓰면 실패 판정은 손으로)`);
      }
      if (/「변화기 방어」\s*상태로/.test(e)) {
        const o = (f2.objects[atk.side] = Object.assign({}, f2.objects[atk.side] || {}));
        o['트릭가드'] = 1;
        lines.push(`${SIDE_KO[atk.side]} 「트릭가드」 — 턴 종료까지 상대의 변화기를 막는다`);
      }
      if (/「필중기 방어」\s*상태로/.test(e)) {
        const o = (f2.objects[atk.side] = Object.assign({}, f2.objects[atk.side] || {}));
        o['에임가드'] = 1;
        lines.push(`${SIDE_KO[atk.side]} 「에임가드」 — 턴 종료까지 상대의 필중기를 막는다`);
      }
      if (/서로의 필드의 상태를 뒤바꾼다/.test(e)) {
        const L0 = f2.objects.left || {},
          R0 = f2.objects.right || {};
        f2.objects = { left: R0, right: L0 };
        lines.push(`좌측 ↔ 우측 설치물을 맞바꿨다 — 『${ALIVE.RESULT.mv.name}』`);
      }
    }
  }
  /* 10-26 망령: 「난동부리기 (혼란) : 2~3회」(역린 · 꽃잎댄스 …) — 처음 쓰면 남은 횟수만큼 「난동부리기」, 끝나면 혼란 */
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  function atkApplyThrash({ ALIVE, nb, mid, RF, lines }) {
    const tm2 = String(ALIVE.RESULT.mv.eff || '').match(/「난동부리기\s*\(혼란\)\s*:\s*(\d+)~(\d+)회」/);
    const a = nb.mons[mid];
    if (tm2 && a && !ALIVE.RESULT.check && !RF) {
      a.states = a.states || {};
      if (!a.states.Thrash && !a.thrashOn) {
        const n = +tm2[1] + Math.floor(Math.random() * (+tm2[2] - +tm2[1] + 1));
        const thIm = FX() && FX().immuneHit ? FX().immuneHit(a, 'Thrash') : '';
        /* 11-18 망령 「맥 콘 글린 『난동 달래기』 — 스위트베일이 아군의 「난동부리기」에도」: 면역이면 난동(과 끝난 뒤 혼란) 없음 */ if (
          thIm &&
          n > 1
        )
          lines.push(`${a.name} 「난동부리기」 면역 (${thIm})`);
        else if (n > 1) {
          a.states.Thrash = n - 1;
          a.thrashOn = 1;
          if (FX() && FX().stOnMark) FX().stOnMark(a, 'Thrash');
          lines.push(`${a.name} 「난동부리기」 — 앞으로 ${n - 1}번 더 (끝나면 혼란)`);
        }
      } else if (!a.states.Thrash && a.thrashOn) {
        delete a.thrashOn;
        const cf = ((DB().states || {}).st || {}).Confusion || {};
        const lo = +cf.min || 1,
          hi = +cf.max || lo;
        a.states.Confusion = lo + Math.floor(Math.random() * (hi - lo + 1));
        lines.push(`${a.name} 난동이 끝나 「혼란」 상태가 됐다`);
      }
    }
  }
  /* 10-26 망령 (서서 VS 마리 시험): 「반동 : 행동불능」 기술이 맞으면 다음 턴 움직일 수 없다 · 『버서커』는 공격하면 2턴 「난동부리기」 */
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  async function atkApplyRecharge({ RF, nb, mid, ALIVE, lines, atk }) {
    const a = RF && nb.mons[RF.from] ? nb.mons[RF.from] : nb.mons[mid];
    const e = String(ALIVE.RESULT.mv.eff || '');
    if (a && !ALIVE.RESULT.check && a.hp.cur > 0) {
      a.states = a.states || {};
      if (RCB_RE.test(e) && ALIVE.RESULT.targets.some(r => r.acc.hit) && FX()) {
        try {
          const rr = await FX().run(
            [{ k: 'state', state: 'Burn', tgt: 'self', fireOk: rcbFire(ALIVE.RESULT.mv) ? 1 : 0 }],
            uiCtx(nb, a, ALIVE.RESULT.mv.name)
          );
          lines.push(...(rr.lines || []).map(x => `「반동 : 화상」 ${x}`));
        } catch (er) {
          console.warn('반동 화상', er);
        }
      }
      if (/「반동\s*:\s*행동불능」/.test(e) && ALIVE.RESULT.targets.some(r => r.acc.hit)) {
        a.states.Recharge = 2;
        lines.push(`${a.name} 「반동 : 행동불능」 — 다음 턴 움직일 수 없다 (무시하는 효과가 있으면 상태에서 지운다)`);
      }
      if (
        !RF &&
        ALIVE.RESULT.mv.cat !== '변화' &&
        !(atk.states || {}).Thrash &&
        !a.states.Thrash &&
        potSrc(a).some(p => String(p.name || '').trim() === '버서커') &&
        !(FX() && FX().immuneHit && FX().immuneHit(a, 'Thrash'))
      ) {
        a.states.Thrash = 2;
        if (FX() && FX().stOnMark) FX().stOnMark(a, 'Thrash');
        lines.push(`${a.name} 『버서커』 — 2턴 동안 「난동부리기」`);
      }
    }
  }
  /* 11-22 망령 「특성 엔진 처리」: 변환자재 · 리베로 = 내보낸 기술 타입으로 (등장당 1번) · 그로기 ② = 「물리기」가 맞으면 「반동 (공격) : -1」 */
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  async function atkApplyProtean({ RF, nb, mid, ALIVE, mtys, lines }) {
    try {
      const a = RF ? null : nb.mons[mid];
      const mv = ALIVE.RESULT.mv || {};
      const CX = nm => ({ b: nb, self: a, name: nm, pick: l => l[0] || null, confirm: async () => true, choose: async () => [0] });
      const pn = a && FX() ? proteanOk(a) : '';
      if (pn) {
        const t = ((ALIVE.RESULT.moveTypes && ALIVE.RESULT.moveTypes.length ? ALIVE.RESULT.moveTypes : mtys(mv)) || []).filter(
          x => x && x !== '-'
        )[0];
        const cur = (a.types || []).filter(x => x && x !== '-');
        if (t && !(cur.length === 1 && cur[0] === t)) {
          const r = await FX().run([{ k: 'type', tgt: 'self', mode: 'set', types: [t] }], CX('특성 : ' + pn));
          a.potTurn = a.potTurn || {};
          a.potTurn._sup = Object.assign({}, a.potTurn._sup || {}, { ['특성 : ' + pn]: 1 });
          lines.push(`${a.name} 「${pn}」 — ${(r.lines || []).join(' · ') || '타입 변경'} (【보급】 — 다시 나올 때까지 1번)`);
          a.trFire = { n: pn, k: Date.now() };
        }
      }
      if (a && FX() && abNm(a) === '그로기' && mv.cat === '물리' && a.hp.cur > 0 && ALIVE.RESULT.targets.some(r => r.acc && r.acc.hit && r.dmg)) {
        const r = await FX().run([{ k: 'rank', tgt: 'self', stats: { attack: -1 } }], CX('특성 : 그로기'));
        lines.push(`${a.name} 「그로기」 반동 — ${(r.lines || []).join(' · ') || '공격 -1'}`);
      }
    } catch (e) {
      console.warn('특성 (변환자재 · 그로기)', e);
    }
  }
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  function atkApplyReflectQueue({ RF, ALIVE, nb, mid, lines, RFQ }) {
    if (!RF && !ALIVE.RESULT.check) {
      const mvC = (() => {
        try {
          const m = JSON.parse(JSON.stringify(ALIVE.RESULT.mv));
          delete m.ext;
          delete m.sketch;
          return m;
        } catch (e) {
          return { name: ALIVE.RESULT.mv.name };
        }
      })();
      const a0 = nb.mons[mid];
      let k = 0;
      for (const r of ALIVE.RESULT.targets) {
        if (!r || !r.acc || !r.acc.refl || !r.def) continue;
        const d = nb.mons[r.def.id];
        if (!d || !d.entry || d.hp.cur <= 0 || !a0) continue;
        const by = String(r.acc.refl);
        {
          const bn = by.replace(/^특성\s*:\s*/, '').trim();
          if (bn && bn === abNm(d)) d.trFire = { n: bn, k: Date.now(), opp: mid };
        }
        const ent = {
          slot: slotOf(d.side, d.entry),
          mid: d.id,
          name: d.name,
          side: d.side,
          change: false,
          started: false,
          order: -1000,
          prio: 0,
          speed: 0,
          dice: 0,
          move: ALIVE.RESULT.mv.name,
          targets: a0.entry ? [slotOf(a0.side, a0.entry)] : [],
          pursuit: false,
          xact: '반사 · ' + by.replace(/[『』「」]/g, ''),
          refl: { from: mid, by, mv: mvC }
        };
        if ((+nb.phase || 0) >= 2 && Array.isArray(nb.order) && nb.order.length) {
          nb.order.splice((+nb.orderIdx || 0) + 1 + k, 0, ent);
          k++;
          lines.push(`${d.name} 「${by}」 — 「${ALIVE.RESULT.mv.name}」을(를) 반사했다 (다음 차례 · 반사 공격 → ${a0.name})`);
        } else {
          RFQ.push(ent);
          /* 11-23 순서가 없을 때: 반사한 포켓몬에 적어 둔다(reflPend) — 적용한 사람이 그 포켓몬을 못 다루면(PL 끼리) 주인이 카드 「공격」을 눌러 반사 공격을 연다 */ d.reflPend =
            { from: mid, by, mv: mvC, targets: ent.targets, xact: ent.xact, turn: +nb.turn || 0 };
          lines.push(
            `${d.name} 「${by}」 — 「${ALIVE.RESULT.mv.name}」을(를) 반사했다 (반사 공격 → ${a0.name} · ${d.name} 카드의 「공격」을 누르면 열린다)`
          );
        }
      }
    }
  }
  /* 11-09 감우 55: 맞은 쪽의 「공격을 받았을 때」 포텐셜 · 고유 */
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  async function atkApplyOnHitPots(ALIVE, mid) {
    try {
      if (!ALIVE.RESULT.check)
        for (const r of ALIVE.RESULT.targets || []) {
          if (!r || !r.acc || !r.acc.hit || !r.def || r.def.id === mid) continue;
          await evReact('hit', {
            mid,
            tgt: r.def.id,
            dmg: (() => {
              try {
                const lh = (ctx().b.mons[r.def.id] || {}).lastHit;
                return lh && lh.fromId === mid ? +lh.total || 0 : Math.floor(+(r.dmg || {}).total || 0);
              } catch (e) {
                return 0;
              }
            })(),
            mv: ALIVE.RESULT.mv.name,
            mt: ALIVE.RESULT.moveTypes || [],
            cat: ALIVE.RESULT.mv.cat || '',
            ct: !!(A().contactOf && A().contactOf(ALIVE.RESULT.mv) === 'O') && !farOf(ctx().b.mons[mid] || {}),
            eff: r.eff ? +r.eff.value : 1,
            crit: !!(r.hits || []).some(h => h && h.v === 2),
            key: ALIVE.RESULT.mv.name + '@' + r.def.id + '@' + Date.now()
          });
        }
    } catch (e) {
      console.warn('evReact hit', e);
    }
  }
  /* 11-10: 「기술 방어」로 막은 쪽의 「「방어」 상태로 무시했을 때」 */
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  async function atkApplyOnProtectPots(ALIVE, mid) {
    try {
      if (!ALIVE.RESULT.check)
        for (const r of ALIVE.RESULT.targets || []) {
          if (!r || !r.acc || !r.acc.prot || !r.def || r.def.id === mid) continue;
          try {
            await protRiderFire(
              mid,
              r.def.id,
              !!(A().contactOf && A().contactOf(ALIVE.RESULT.mv) === 'O') && !farOf(ctx().b.mons[mid] || {}),
              ALIVE.RESULT.mv.name
            );
          } catch (e) {
            console.warn('protRider', e);
          }
          await evReact('guard', {
            mid,
            tgt: r.def.id,
            mv: ALIVE.RESULT.mv.name,
            mt: ALIVE.RESULT.moveTypes || [],
            cat: ALIVE.RESULT.mv.cat || '',
            ct: !!(A().contactOf && A().contactOf(ALIVE.RESULT.mv) === 'O') && !farOf(ctx().b.mons[mid] || {}),
            key: ALIVE.RESULT.mv.name + '@g' + r.def.id + '@' + Date.now()
          });
        }
    } catch (e) {
      console.warn('evReact guard', e);
    }
  }
  /* 12-14 attackApply 에서 떼어 냄 — 동작 그대로 */
  function atkApplyExtraAttack(RF, ALIVE, mid) {
    const hit1 =
      !RF && ALIVE.RESULT.targets.length === 1 && ALIVE.RESULT.targets[0].acc.hit && ALIVE.RESULT.mv.cat !== '변화' ? ALIVE.RESULT.targets[0] : null;
    const left = ALIVE.opt.extra ? +ALIVE.opt.extra.left || 0 : null;
    if (hit1 && (left === null || left > 0)) {
      const a2 = ctx().b.mons[mid];
      const ex =
        a2 && a2.entry && a2.hp.cur > 0
          ? ALIVE.opt.extra
            ? { pw: ALIVE.opt.extra.pw, sure: ALIVE.opt.extra.sure, n: left, name: ALIVE.opt.extra.name }
            : spL(a2, 'extra').find(e => spHit(e, ALIVE.RESULT.mv, ALIVE.RESULT.moveTypes)) ||
              (abNm(a2) === '둘이함께' ? { pw: 0.25, sure: 1, n: 1, name: '둘이함께' } : null)
          : null;
      const d2 = ctx().b.mons[hit1.def.id];
      /* 11-23 망령 「손으로 처리하는 것들도」: 특성 둘이함께 = 포켓몬 하나에게 내보낸 공격이 명중하면 1번 더(같은 대상 · 필중 · 위력 1/4) · 앤 보니&메리 리드 『콤비네이션』 ① 그 추가 공격의 대상을 임의로(대상을 비워 연다) ② 「헤드샷」이면 반드시 반대 에리어의 상대에게 */ let xt =
          [hit1.slot],
        free = false;
      try {
        if (ex && !ALIVE.opt.extra && abNm(a2) === '둘이함께') {
          const ct =
            potSrc(a2)
              .map(q => String((q && q.eff) || ''))
              .find(e => /「특성\s*:\s*둘이함께」로\s*내보내는/.test(e)) || '';
          const hm = ct.match(/둘이함께」로\s*내보내는\s*「([^」]+)」(?:이|가)\s*반드시\s*반대\s*에리어에\s*명중/);
          if (hm && hm[1].trim() === ALIVE.RESULT.mv.name) {
            const o = Object.values(ctx().b.mons || {}).find(
              x => x && x.entry && x.hp && x.hp.cur > 0 && !sameT(x, a2, ctx().b) && d2 && x.entry !== d2.entry
            );
            if (o) {
              xt = [slotOf(o.side, o.entry)];
              free = true;
            }
          } else if (/기술의\s*대상을\s*임의로/.test(ct)) {
            xt = null;
            free = true;
          }
        }
      } catch (e) {
        console.warn('둘이함께', e);
      }
      if (ex && d2 && ((d2.entry && d2.hp.cur > 0) || free)) {
        const mi = MVS(a2).findIndex(q => q && q.name === ALIVE.RESULT.mv.name);
        setTimeout(
          () =>
            openAttack(mid, {
              mvIdx: mi >= 0 ? mi : undefined,
              mvName: mi < 0 ? ALIVE.RESULT.mv.name : undefined,
              ...(xt ? { targets: xt } : {}),
              extra: { pw: +ex.pw || 0.25, sure: !!ex.sure, left: (ALIVE.opt.extra ? left : +ex.n || 1) - 1, name: ex.name }
            }),
          500
        );
      }
    }
  }
