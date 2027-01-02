/* 11-05 망령 「카드 DB 에 자동화 구문 넣어서 일단 웹툴에서 다 자동화 되도록」 — 은열쇠 카드 효과 실행기 OM_SK3FX.
   카드 DB(제작기 카드 DB 「자동화 구문」 칸, row[9]) 의 「은열쇠 …」 한 줄을 읽는다 (fx.js 가 k:'sk' 로 알아봄).
   던전 카드와 배틀 선행 카드는 🗝 카드 창 「사용」 으로 바로 적용한다 (GM 화면 · 좌석 요청은 GM 화면이 처리할 때).
     경계도-N · 부활반(숨돌리기 빈사 1체 HP 3/4) · 부상회복(부상 → 건강) · 일행상태회복 · 일행HP 1/4 · 보스Lv-5(보스방 경계도 Lv 한 단계 아래) · 버린카드회수(일행이 버린 카드 1장 되찾기) · 길잡이(다음에 처음 들어가는 방 경계도 안 오름) · 타입공개 · 해석
   스킬 카드는 체크 창(skill_ui), 배틀 대응 카드는 공격 창(battle_ui 141)에서 쓴다 — 여기서는 어디서 쓰는지만 알려 준다 (WHERE). */
window.OM_SK3FX = (() => {
  const A = () => window.OM_APP,
    ST = () => window.OM_APP.ST;
  const DGU = () => window.OM_DG_UI;
  const trs = () => (ST().state.roster || {}).trainers || {};
  const mons = () => (ST().state.roster || {}).mons || {};
  const nm = tid => (trs()[tid] || {}).name || tid;
  const row = n => {
    const D = window.OM_SK3 && window.OM_SK3.db && window.OM_SK3.db();
    return D && D.get(n);
  };
  /* 카드 이름 → {code, arg, raw} (없으면 null) */
  function of(n) {
    const k = String(n || '')
      .replace(/[「」]/g, '')
      .trim();
    const r = row(k);
    const t = String((r || [])[9] || '').trim();
    const m = t.match(/^은열쇠\s+(\S+)\s*(.*)$/m);
    if (!m) return null;
    return { code: m[1], arg: m[2].trim(), raw: t };
  }
  const curDg = () => {
    try {
      const D = DGU();
      return D && D.cur ? D.cur() : null;
    } catch (e) {
      return null;
    }
  };
  const party = () => {
    try {
      const D = DGU();
      const d = curDg();
      const p = d && D.party ? D.party(d) : [];
      if (p && p.length) return p;
    } catch (e) {}
    const S = (ST().state.sk3 || {}).h || {};
    return Object.keys(S).filter(id => trs()[id]);
  };
  const frac = (max, f) => {
    const [a, b] = String(f || '1/4')
      .split('/')
      .map(Number);
    return Math.max(1, Math.floor(((+max || 0) * (a || 1)) / (b || 4)));
  };
  const abnKeys = () => {
    const st = ((window.OM_DB || {}).states || {}).st || {};
    return k => !!(st[k] || {}).abn || ['Poison', 'Toxic', 'Burn', 'Paralysis', 'Freeze', 'Sleep'].includes(k);
  };
  const dgSet = async (key, v) => {
    const d = curDg();
    const D = DGU();
    if (!d || !D || !D.dgUpd) return false;
    return D.dgUpd({ [`list/${d.id}/${key}`]: v });
  };
  const hurt = () => {
    const T = (ST().state.skill || {}).trainers || {};
    return party().filter(id => (+(T[id] || {}).inj || 0) === 1);
  };
  const inBattle = () => !!(ST().state.battle || {}).started && !(ST().state.battle || {}).done;
  const partyMons = () => {
    const ids = party();
    return Object.values(mons()).filter(m => ids.includes(m.tid));
  };
  const abnOf = m => {
    const ab = abnKeys();
    return Object.keys(m.sheetStates || {}).filter(k => k !== 'Dead' && ab(k));
  };
  const hpOf = m => (m.sheetHp == null ? +(m.hp || {}).max || 0 : +m.sheetHp);
  const healable = m => !(m.sheetStates || {}).Dead && hpOf(m) > 0 && hpOf(m) < (+(m.hp || {}).max || 0);
  /* 함께 지시로 합친 배틀이면 포켓몬의 tid 는 맨 앞 사람이다 — 데려온 사람(otid)도 본다 */
  const foesOf = tid => {
    const b = ST().state.battle || {};
    if (b.done) return [];
    const all = Object.values(b.mons || {}).filter(Boolean);
    const mine = all.find(m => m.tid === tid || m.otid === tid || ((b.trainers || {})[m.tid] || {}).srcTid === tid);
    return mine ? all.filter(m => m.side !== mine.side) : [];
  };
  /* 체크 창 · 공격 창에서 쓰는 카드: 어디서 쓰는지 */
  const WHERE = {
    '체크+1': '체크 창에서 효과 카드로 (이번 체크 +1 · 부상 이상이면 +2)',
    '체크+2': '체크 창에서 효과 카드로',
    '동료포켓몬': '체크 창에서 — 일행의 동행 포켓몬 중 하나로 판정',
    '1눈다시': '체크 결과에서 — 1 이 나온 주사위를 다시',
    '종족값바꾸기': '체크 창에서 — 종족값 칸을 바꿔 판정',
    '자동성공': '체크 창에서 — 굴려야 하는 눈이 낮으면 굴리지 않고 성공',
    '대신받기': '동료의 체크 실패에서 — 상태 단계를 이 카드로 대신',
    '명중다시': '공격 창에서 — 명중을 다시',
    '급소무효': '공격 창에서 — 상대 급소를 일반 명중으로',
    '난수다시': '공격 창에서 — 난수 차이로 쓰러졌을 때 다시',
    '행동다시': '행동 판정에서 — 마비 · 혼란으로 못 움직이면 다시',
    '부가무시': '공격 창에서 — 상대 추가 효과 무시'
  };
  /* 01-03 망령 「카드쪽 구문 전체적으로 검토하고 기능도 제대로 확인해」: 🗝 카드 창 「사용」 전에 본다 — 지금 쓰면 아무 일 없이 버려질 때 그 까닭 (쓸 수 있으면 '') */
  function cant(tid, n) {
    const e = of(n);
    if (!e) return '';
    const d = curDg();
    const inDg = k => (!d ? '던전 안에서만 쓴다' : d[k] ? '이미 걸려 있다' : '');
    const resting = list => (inBattle() ? '배틀 밖에서만 쓴다' : list.length ? '' : '지금 고칠 포켓몬이 없다');
    switch (e.code) {
      case '경계도-10':
      case '경계도':
        return !d ? inDg() : d.noal ? '경계도를 쓰지 않는 던전이다' : +d.al > 0 ? '' : '경계도가 이미 0이다';
      case '보스Lv-5':
        return inDg('bossDn');
      case '길잡이':
        return inDg('guide');
      case '부활반':
        return d ? inDg('revHalf') : '';
      case '부상회복':
        return hurt().length ? '' : '「부상」인 트레이너가 없다';
      case '일행상태회복':
        return resting(partyMons().filter(m => abnOf(m).length));
      case '일행HP':
        return resting(partyMons().filter(healable));
      case '타입공개':
      case '해석':
        return foesOf(tid).length ? '' : '배틀 상대가 아직 없다';
      default:
        return WHERE[e.code] ? `여기서는 쓰지 않는다 · ${WHERE[e.code]}` : '';
    }
  }
  /* 한 번 쓰기 — 돌려줌: 로그 줄들. 쓸 수 있는지는 cant 가 먼저 본다 */
  async function onUse(tid, n) {
    const e = of(n);
    if (!e) return { lines: [] };
    const L = [];
    const d = curDg();
    const who = nm(tid);
    switch (e.code) {
      case '경계도-10':
      case '경계도': {
        const v = +(e.code.match(/-?\d+/) || [0])[0] || -(+e.arg.replace(/[^\d]/g, '') || 10);
        await DGU().alAdd(-Math.abs(v), `은열쇠 「${n}」`);
        break;
      }
      case '부활반': {
        const f = e.arg || '3/4';
        if (!d) {
          L.push(`「${n}」 — 던전 밖: 다음 숨돌리기에서 GM 이 빈사 1체를 HP ${f} 로`);
          break;
        }
        await dgSet('revHalf', { tid, f });
        L.push(`「${n}」 — 다음 숨돌리기에서 일어나는 빈사 포켓몬 1체(${who} 몫 먼저)를 HP 1 대신 HP ${f} 로`);
        break;
      }
      case '부상회복': {
        const cand = hurt();
        const pick = cand.includes(tid) ? tid : cand[0];
        await A().set(['skill', 'trainers', pick, 'inj'], 0);
        L.push(
          `「${n}」 — ${nm(pick)} 「부상」 → 「건강」${cand.length > 1 ? ` (부상 ${cand.length}명 중 — 다른 사람이면 GM 이 체크 창에서 고친다)` : ''}`
        );
        break;
      }
      case '일행상태회복': {
        const ops = [];
        const got = [];
        for (const m of partyMons()) {
          const ab = abnOf(m);
          if (!ab.length) continue;
          const left = Object.entries(m.sheetStates).filter(([k]) => !ab.includes(k));
          ops.push([['roster', 'mons', m.id, 'sheetStates'], left.length ? Object.fromEntries(left) : null]);
          got.push(m.name);
        }
        await A().setMany(ops);
        L.push(`「${n}」 — ${got.join(' · ')} 상태 이상 회복`);
        break;
      }
      case '일행HP': {
        const f = e.arg || '1/4';
        const ops = [];
        const got = [];
        for (const m of partyMons().filter(healable)) {
          const mx = +m.hp.max,
            cur = hpOf(m),
            v = Math.min(mx, cur + frac(mx, f));
          ops.push([['roster', 'mons', m.id, 'sheetHp'], v >= mx ? null : v]);
          got.push(`${m.name} +${v - cur}`);
        }
        await A().setMany(ops);
        L.push(`「${n}」 — ${got.join(' · ')}`);
        break;
      }
      case '보스Lv-5': {
        await dgSet('bossDn', 1);
        L.push(`「${n}」 — 이번 던전에서 경계도로 오르는 보스방 Lv 한 단계 아래 (+10 → +5, +5 → 0)`);
        break;
      }
      case '길잡이': {
        await dgSet('guide', 1);
        L.push(
          `「${n}」 — GM: 갈림길에서 고른 다음 방의 내용(체크 · 배틀 · 휴식 · 보물)을 알려 준다 · 그 방에 처음 들어갈 때 경계도가 오르지 않는다`
        );
        break;
      }
      case '타입공개':
      case '해석': {
        const DX = window.OM_DEX_UI;
        const foes = foesOf(tid);
        if (!DX || !DX.analyze) {
          L.push(`「${n}」 — 도감 기능을 불러오지 못했다 · GM 이 손으로 공개`);
          break;
        }
        if (e.code === '타입공개') {
          let k = 0;
          for (const m of foes) {
            try {
              await DX.analyze(tid, m.id, { free: 1, parts: ['type'] });
              k++;
            } catch (er) {}
          }
          L.push(`「${n}」 — 상대 PT ${k}체의 타입 공개`);
          break;
        }
        const go = async m => {
          try {
            await DX.analyze(tid, m.id, { free: 1 });
          } catch (er) {}
          A().sysLog(`🗝 「${n}」 — ${nm(tid)} 이(가) ${m.name} 해석 (타입 · 종족치 · 특성 · 기술)`, 'sys');
        };
        if (foes.length === 1) {
          await go(foes[0]);
          break;
        }
        if (ST().role === 'gm') {
          const md = A().openModal(
            `<div class="mhead"><h2>🗝 ${n} — 해석할 상대 1체</h2><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div><div class="row" style="gap:6px;flex-wrap:wrap">${foes.map(m => `<button class="btn" data-a3m="${m.id}">${String(m.name).replace(/[<>&]/g, '')}</button>`).join('')}</div>`
          );
          md.querySelectorAll('[data-a3m]').forEach(
            bt =>
              (bt.onclick = async () => {
                const m = foes.find(x => x.id === bt.dataset.a3m);
                A().closeModal();
                if (m) await go(m);
              })
          );
        }
        L.push(`「${n}」 — 해석할 상대를 고른다 (GM 화면)`);
        break;
      }
      case '버린카드회수':
        break; /* 11-05 「되찾은 물건」 — 고르기 · 되찾기는 🗝 카드 창(sk3_run pickRecover · use 의 rec)이 한 번에 한다 */
      default:
        L.push(`「${n}」 — (GM 판단)`);
    }
    return { lines: L };
  }
  return { of, onUse, cant };
})();
