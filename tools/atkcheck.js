/* 공격 창 대조 도구 (2026-12-14) — 브라우저 콘솔에서 돌린다. `js/battle_ui/14_attack.js` 의 openAttack(굴리기 → 적용)은 시뮬이 돌리지 않으므로
   (`sim/lib/fight.js` 는 손으로 옮겨 쓴 것), 그 코드를 정리한 뒤 「전과 같다」를 이것으로 본다.
   쓰는 법: ① 감우 것 시험 방에서 양쪽 진영에 포켓몬을 한 체씩 등장시킨다(망령 님 방에서 하지 않는다)
           ② 콘솔에 이 파일을 붙여 넣고  await ATKCHECK.run({ seed: 7 })  → 결과(JSON 글)를 적어 둔다
           ③ 고친 판을 띄워 같은 방 · 같은 씨앗으로 다시 돌려 글이 같은지 본다 — ATKCHECK.same(앞, 뒤)
   경우 넓히기(12-14): ATKCHECK.variant(기준 배틀, 'double' | 'protect' | 'paralysis') 로 만든 판을 방에 넣고 돌리거나, run({ tweak: { check: ['#acritforce', '#asure'] } }) 로 급소 강제 · 필중.
   하는 일: 등장한 포켓몬마다 기술마다 — 씨앗 고정 → 공격 창 → 굴리기 → 적용 → (확인 창은 「예」, 이어 뜨는 창은 닫음) → 새 로그 줄 · 배틀 상태의 바뀐 칸을 적고 → 배틀을 원래대로 되돌린다.
   시각 · 무작위 id 처럼 돌릴 때마다 달라지는 값은 지우고 견준다. 로그 줄은 방에 남는다(시험 방에서만). */
window.ATKCHECK = (() => {
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const app = () => window.OM_APP;
  const battle = () => app().ST.state.battle;
  const clone = value => JSON.parse(JSON.stringify(value === undefined ? null : value));
  const modal = () => {
    const el = document.querySelector('.modal');
    return el && el.offsetParent ? el : null;
  };
  /* 같은 씨앗이면 같은 굴림 */
  function seeded(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* 돌릴 때마다 달라지는 값(시각 · 긴 무작위 글)을 지운다 */
  function steady(value) {
    if (typeof value === 'number') return value > 1.6e12 ? '(시각)' : value;
    if (typeof value === 'string') return value.replace(/\b1[6-9]\d{11}\b/g, '(시각)');
    if (Array.isArray(value)) return value.map(steady);
    if (value && typeof value === 'object') {
      const out = {};
      for (const key of Object.keys(value).sort()) out[key] = steady(value[key]);
      return out;
    }
    return value;
  }
  const logRows = () => app().ST.log || [];
  const lastLogId = () => logRows().reduce((max, row) => Math.max(max, +row.id || 0), 0);
  function newLogs(afterId) {
    return logRows()
      .filter(row => (+row.id || 0) > afterId)
      .map(row => steady({ kind: row.kind, name: row.name, text: row.text, data: row.data }));
  }
  /* 적용 뒤 이어 뜨는 창들을 정리한다: 확인 창은 「예」, 그 밖의 창은 제목만 적고 닫는다 */
  async function settle(notes) {
    let quiet = 0;
    let seenLog = lastLogId();
    for (let tick = 0; tick < 80 && quiet < 8; tick++) {
      await wait(300);
      const el = modal();
      const nowLog = lastLogId();
      if (!el && nowLog === seenLog) {
        quiet++;
        continue;
      }
      seenLog = nowLog;
      quiet = 0;
      if (!el) continue;
      const yes = el.querySelector('[data-ay="1"]');
      const title = ((el.querySelector('h2') || {}).textContent || '').trim();
      if (yes) {
        notes.push('확인: ' + (el.innerText || '').replace(/\s+/g, ' ').slice(0, 120));
        yes.click();
      } else if (el.querySelector('#aapply')) {
        notes.push('공격 창이 남음 — 닫음');
        app().closeModal();
      } else {
        notes.push('창: ' + title);
        const close = el.querySelector('[data-x]');
        if (close) close.click();
        else app().closeModal();
      }
    }
  }
  /* 12-14: 되돌린 뒤 늦게 온 신호가 다시 얹히는 일이 있어, 배틀이 기준과 같아질 때까지 세 번까지 다시 되돌린다 */
  async function restore(before) {
    const want = JSON.stringify(steady(before));
    for (let tries = 0; tries < 3; tries++) {
      await app().setMany([[['battle'], before]]);
      await wait(1200);
      if (JSON.stringify(steady(clone(battle()))) === want) return;
    }
  }
  /* 12-14 망령 「대조 경우 넓히기 — 더블 · 보호 · 급소 강제」: 굴리기 전에 공격 창 칸을 바꾼다. tweak = { check: ['#acritforce'], set: { '#ahits': '3' } } */
  function applyTweak(el, tweak) {
    if (!tweak) return;
    for (const selector of tweak.check || []) {
      const box = el.querySelector(selector);
      if (!box || box.checked) continue;
      box.checked = true;
      box.dispatchEvent(new Event('change', { bubbles: true }));
    }
    for (const [selector, value] of Object.entries(tweak.set || {})) {
      const field = el.querySelector(selector);
      if (!field) continue;
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }
  /* 기준 배틀에서 한 가지를 바꾼 판을 만든다(방에 쓰지는 않는다 — 부르는 쪽이 setMany 로 넣고 run 을 돌린다).
     protect: 등장한 포켓몬 전부 「방어」 상태 · double: 더블로 바꾸고 진영마다 볼 안의 한 체를 B 에 등장 · paralysis: 전부 「마비」 */
  function variant(base, name) {
    const next = clone(base);
    const fielded = Object.values(next.mons || {}).filter(mon => mon && mon.entry);
    if (name === 'protect' || name === 'paralysis') {
      const key = name === 'protect' ? 'Protect' : 'Paralysis';
      for (const mon of fielded) mon.states = Object.assign({}, mon.states || {}, { [key]: 3 });
    }
    if (name === 'double') {
      next.mode = 2;
      for (const side of ['left', 'right']) {
        const used = fielded.filter(mon => mon.side === side).map(mon => mon.entry);
        const bench = Object.values(next.mons || {}).find(mon => mon && mon.side === side && !mon.entry && mon.hp && mon.hp.cur > 0);
        const area = ['a', 'b'].find(letter => !used.includes(letter));
        if (bench && area) bench.entry = area;
      }
    }
    return next;
  }
  /* 12-14: 되돌린 직후에는 무대를 다시 그리는 중이라 단추가 잠깐 없다(가려 둔 창은 더 느리다) — 나올 때까지 6초까지 기다린다 */
  async function waitFor(find) {
    for (let tries = 0; tries < 20; tries++) {
      const el = find();
      if (el) return el;
      await wait(300);
    }
    return null;
  }
  async function oneCase(mid, moveIndex, seed, tweak) {
    const before = clone(battle());
    const afterId = lastLogId();
    const notes = [];
    const realRandom = Math.random;
    Math.random = seeded(seed);
    let rolled = '';
    try {
      const button = await waitFor(() => document.querySelector(`#scene [data-act="attack"][data-mid="${mid}"]`));
      if (!button) return { mid, moveIndex, error: '공격 단추 없음' };
      button.click();
      await wait(900);
      const el = modal();
      const select = el && el.querySelector('#amove');
      if (!select) return { mid, moveIndex, error: '공격 창이 안 열림' };
      if (moveIndex >= select.options.length) {
        app().closeModal();
        return null;
      }
      select.selectedIndex = moveIndex;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(500);
      const move = select.options[moveIndex].textContent.trim();
      applyTweak(el, tweak);
      if (tweak) await wait(300);
      el.querySelector('#aroll').click();
      await wait(900);
      rolled = ((modal() || {}).innerText || '').replace(/\s+/g, ' ');
      const apply = modal() && modal().querySelector('#aapply');
      if (apply) apply.click();
      await settle(notes);
      const diff = app()
        .diffOps(['battle'], before, clone(battle()), 6)
        .map(([path, value]) => [path.join('/'), steady(value)]);
      return { mid, move, rolled: steady(rolled), notes, diff, logs: newLogs(afterId) };
    } finally {
      Math.random = realRandom;
      if (modal()) app().closeModal();
      await restore(before);
    }
  }
  /* 등장해 있는 포켓몬마다 기술마다 한 번씩. opt.mids 로 포켓몬을, opt.moves 로 기술 번호를 좁힐 수 있다 */
  async function run(opt) {
    opt = opt || {};
    const seed = opt.seed || 7;
    const mids = opt.mids || [...document.querySelectorAll('#scene [data-act="attack"][data-mid]')].map(button => button.dataset.mid);
    const cases = [];
    for (const mid of [...new Set(mids)]) {
      for (let moveIndex = 0; moveIndex < 12; moveIndex++) {
        if (opt.moves && !opt.moves.includes(moveIndex)) continue;
        const result = await oneCase(mid, moveIndex, seed + moveIndex, opt.tweak);
        if (!result) break;
        cases.push(result);
      }
    }
    return JSON.stringify(cases);
  }
  /* 두 결과 글을 견줘 다른 경우만 돌려준다 */
  function same(first, second) {
    const one = JSON.parse(first);
    const two = JSON.parse(second);
    const differ = [];
    for (let index = 0; index < Math.max(one.length, two.length); index++) {
      if (JSON.stringify(one[index]) !== JSON.stringify(two[index])) differ.push({ index, was: one[index], now: two[index] });
    }
    return differ;
  }
  return { run, same, oneCase, variant };
})();
