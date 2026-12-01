  /* ── 조각 08_hencho.js — 변조 걸기 · 풀기 · 라운드/사이클 끝 ── */
  /* 변조를 걸 때: 특기 · 인법 · 감정 하나를 무작위로 막는 변조는 막을 것을 뽑아 locks 에 적는다 */
  const LOCK_POOL = {
    skill_lock: sheet => sheet.skills || [],
    ninpo_lock: sheet => (sheet.ninpo || []).map(n => n.n),
    emo_lock: sheet => (sheet.persons || []).filter(p => p.emo).map(p => `${p.n}에게 ${p.emo}`)
  };
  function addHencho(id, name) {
    const c = charOf(id);
    const pool = LOCK_POOL[henOf(name).auto];
    const taken = (c.locks || []).map(l => l.what);
    const left = pool ? pool(sheetOf(id) || {}).filter(x => !taken.includes(x)) : [];
    const what = left.length ? left[Math.floor(Math.random() * left.length)] : '';
    const ops = [[path(id, 'hencho'), (c.hencho || []).concat(name)]];
    if (what) ops.push([path(id, 'locks'), (c.locks || []).concat({ h: name, what })]);
    A().setMany(ops);
    A().sysLog(`${c.name} — 변조 「${name}」${what ? ` → ${what} 봉인` : pool ? ' (막을 것은 시트를 보고 정해 주세요)' : ''}`, 'battle');
  }
  function removeHencho(id, index) {
    const c = charOf(id);
    const name = (c.hencho || [])[index];
    const lockAt = (c.locks || []).findIndex(l => l.h === name);
    A().setMany([
      [path(id, 'hencho'), (c.hencho || []).filter((_, k) => k !== index)],
      [path(id, 'locks'), (c.locks || []).filter((_, k) => k !== lockAt)]
    ]);
  }
  /* 라운드 끝: 맹독(홀수) · 기아(짝수) — 걸린 수만큼 1D6 */
  function roundEndRolls() {
    const lines = [];
    for (const c of chars().filter(x => !x.out)) {
      for (const [auto, odd, label] of [
        ['round_odd', 1, '☠ 맹독'],
        ['round_even', 0, '🍚 기아']
      ]) {
        for (let k = 0; k < henCount(c, auto); k++) {
          const roll = d6();
          lines.push(`${label} — ${c.name} 1D6 = ${roll} → ${roll % 2 === odd ? '생명력 1점 감소 (칸을 눌러 주세요)' : '무사'}`);
        }
      }
    }
    if (lines.length) A().sysLog(lines.join('\n'), 'battle');
  }
  /* 라운드 끝: 전장 위험지대 — 1D6 이 지난 라운드 수 이하면 남아 있는 모두가 접근전 대미지 1 */
  async function fieldRoundRoll() {
    if (!FIELD_FX[meta().field || '평지'].roundRoll) return;
    const roll = d6();
    const hit = roll <= round();
    await A().sysLog(`전장 위험지대 — 1D6 = ${roll} / 지난 라운드 ${round()} → ${hit ? '모두 접근전 대미지 1' : '무사'}`, 'battle');
    if (hit) for (const c of chars().filter(x => !x.out && x.pos != null)) await meleeDamage(c.id, 1);
  }
  /* 사이클 끝(GM): 회복 특기가 있는 변조마다 회복 판정 — 성공하면 그 변조가 풀린다 */
  async function cycleEnd() {
    for (const c of chars()) {
      for (const name of [...new Set(c.hencho || [])]) {
        const h = henOf(name);
        if (h.when === 'scene' || !h.cure) continue;
        const r = await judge(c.id, h.cure, { kind: 'etc', calm: true, label: `${h.icon || ''} ${name} 회복` });
        if (r && r.ok) {
          const cur = charOf(c.id);
          await A().setMany([
            [path(c.id, 'hencho'), (cur.hencho || []).filter(x => x !== name)],
            [path(c.id, 'locks'), (cur.locks || []).filter(l => l.h !== name)]
          ]);
        }
      }
    }
  }

