  /* ── 조각 05_ninpo.js — 인법 쓰기 · 대미지 · 회피 ── */
  const costOf = n => (/^\d+$/.test(String(n.cost)) ? +n.cost : 0);
  const rangeOf = n => (/^\d+$/.test(String(n.range)) ? +n.range : null);
  /* 인법 쓰기: 코스트(이번 라운드 합계 ≤ 내 플롯) · 간격을 보고, 지정특기가 있으면 판정. 공격이 맞으면 상대에게 회피 판정을 넘긴다 */
  async function useNinpo(id, index, targetId) {
    const c = charOf(id);
    const n = (sheetOf(id).ninpo || [])[index];
    const t = targetId ? charOf(targetId) : null;
    const cost = costOf(n);
    if (cost && c.pos != null && (+c.cost || 0) + cost > c.pos)
      return A().toast(`코스트가 모자라요 — 이번 라운드 ${+c.cost || 0} 썼고 플롯은 ${c.pos}`);
    A().closeModal();
    if (cost) await A().set(path(id, 'cost'), (+c.cost || 0) + cost);
    A().sysLog(
      `【인법】 ${c.name}${t ? ' → ' + t.name : ''} 「${n.n}」 (${n.type} · 간격 ${n.range || '없음'} · 코스트 ${n.cost || '없음'})\n${n.fx || ''}${n.memo ? '\n「' + n.memo + '」' : ''}`,
      'battle'
    );
    await A().set(['battle', 'sg', 'fx'], { t: Date.now(), kind: 'ninpo', id, to: t ? [t.id] : [], n: n.n, tag: n.type || '', line: n.memo || '' });
    if (!X() || !X().POS[n.skill]) return;
    const auto = X().ninpoAuto(n);
    const r = await judge(id, n.skill, { kind: n.type === '공격' ? 'hit' : 'etc', mod: auto.hitMod, label: n.type === '공격' ? '명중' : '' });
    if (r && r.ok && t && n.type === '공격')
      await A().set(path(t.id, 'pend'), { skill: n.skill, from: c.name, n: n.n, dmg: auto.dmg, hencho: auto.hencho, mod: auto.evadeMod });
  }
  /* 12-01 망령 「개선할건 개선 하도록」: 인법 효과 글에서 대미지를 읽어 회피 실패 때 생명력 칸까지 처리한다.
     무엇을 읽을지는 세션 노트 sg_db.js 의 ninpoAuto(자동화 구문 · 없으면 효과 글)가 정한다 — 대미지 · 변조 · 회피/명중 보정.
     접근전 = 1D6 으로 분야(이미 잃은 분야면 남은 것 중 무작위 · 없으면 추가 생명력), 집단전 = 변조표 굴림, 사격전 = 공격한 쪽이 고르므로 줄만 띄운다 */
  async function rollHencho(id, table) {
    const roll = d6();
    const h = (meta().hen || []).find(x => x.table === table && +x.no === roll);
    await A().sysLog(`🎲 ${table} 1D6 = ${roll}${h ? ` → ${h.icon} ${h.n}` : ''}`, 'battle');
    if (h) addHencho(id, h.n);
  }
  async function meleeDamage(id, points) {
    for (let k = 0; k < points; k++) {
      const c = charOf(id);
      const alive = FIELDS.filter(f => (c.life || {})[f] !== false);
      const rolled = FIELDS[d6() - 1];
      const field = alive.includes(rolled) ? rolled : alive[Math.floor(Math.random() * alive.length)];
      if (field) await A().set(path(id, 'life', field), false);
      else if ((+c.ex || 0) - (+c.exLost || 0) > 0) await A().set(path(id, 'exLost'), (+c.exLost || 0) + 1);
      A().sysLog(
        `${c.name} — 접근전 대미지: 1D6 → ${rolled}${field && field !== rolled ? `(이미 잃음) → ${field}` : ''}${field ? ' 생명력 잃음' : ' · 남은 분야 없음'}`,
        'battle'
      );
    }
  }
  async function applyDamage(id, list) {
    for (const d of list || []) {
      if (d.kind === '접근전') await meleeDamage(id, d.n);
      else if (d.kind === '집단전') for (let k = 0; k < d.n; k++) await rollHencho(id, '변조표');
      else A().sysLog(`${charOf(id).name} — 사격전 대미지 ${d.n}점: 공격한 쪽이 고른 분야 칸을 눌러 주세요`, 'battle');
    }
  }
  async function evade(id) {
    const c = charOf(id);
    const r = await judge(id, c.pend.skill, { kind: 'etc', mod: c.pend.mod, label: `회피 (${c.pend.from} 「${c.pend.n}」)` });
    if (!r) return;
    await A().set(path(id, 'pend'), null);
    if (r.ok) return;
    A().sysLog(`${c.name} — 회피 실패. 「${c.pend.n}」의 효과를 받아요`, 'battle');
    await applyDamage(id, c.pend.dmg);
    for (const name of c.pend.hencho || []) if (henOf(name).n) addHencho(id, name);
  }
