  /* ── 조각 042_ord_seats.js — 4식 · 지령을 사람별(얼굴 · 이름)로 나눠 보이기: 지시 창 · 발동 창 · 「지시」 말풍선 ── */
  /* 01-02 망령 「여러명일 땐 각자 이미지에 뭐 들고 있는지로 나눠줘야지」 · 「지령창이 … 셰리 거 지령이 아직도 섞여있는 느낌」:
     함께 지시로 묶인 사람은 저마다 제 얼굴 칸에 제 이름의 4식 · 지령만 보인다. 여기서는 보이기만 한다 — 쓰는 열쇠와 깎는 법은 그대로다 */
  function seatPeople(t) {
    const mates = (t.mates || []).filter(Boolean);
    if (!mates.length) return [{ name: t.name, img: trainerImg(t) }];
    const first = t.name0 || String(t.name || '').split(' & ')[0];
    return [first, ...mates.map(x => x.name)].map(name => firerOf(t, name));
  }
  /* 묶을 때 들고 온 것: 열쇠(order_endure · command_speed@1) → [{ who 사람 차례, left 그 사람 몫으로 남은 수 }]. 같은 이름이라 한데 센 것도 사람별로 가른다 */
  function seatShares(t, people) {
    const shares = new Map();
    const from = t.coFrom || [];
    if (from.length !== people.length) return shares;
    const left = OO().unmerge(t);
    from.forEach((x, who) => {
      for (const own of Object.keys(x.had || {})) {
        const ck = x.from ? x.from[own] : own;
        if (!ck || own.includes('@') || !(+x.had[own] > 0)) continue;
        if (!shares.has(ck)) shares.set(ck, []);
        shares.get(ck).push({ who, left: +(left[x.id] || {})[own] || 0 });
      }
    });
    return shares;
  }
  /* 그 열쇠의 남은 수를 사람별로 — 들고 온 사람이 없거나 더 얹어 준 몫은 열쇠의 주인(@ 가 없으면 맨 처음 사람) 것 */
  function seatSplit(t, people, held, key, count) {
    const owner = Math.max(
      0,
      people.findIndex(p => p.name === ordOwner(t, key))
    );
    const out = new Map();
    let rest = count;
    for (const x of held || []) {
      const n = Math.min(rest, x.left);
      out.set(x.who, n);
      rest -= n;
    }
    if (rest > 0 || !out.size) out.set(owner, (out.get(owner) || 0) + rest);
    return out;
  }
  /* 한 트레이너 칸의 사람들 [{ name, img, order: [{ key, name, left, shared }], command: […] }] */
  function seatsOf(t) {
    const people = seatPeople(t).map(p => ({ name: p.name, img: p.img, order: [], command: [] }));
    const shares = seatShares(t, people);
    const keys = { order: OO().orderKeys(t), command: OO().commandKeys(t) };
    const nameOf = { order: OO().orderName, command: OO().commandName };
    for (const kind of ['order', 'command'])
      for (const key of keys[kind]) {
        const ck = `${kind}_${key}`;
        const count = Math.max(0, +(t.orderCount || {})[ck] || 0);
        const split = seatSplit(t, people, shares.get(ck), key, count);
        for (const [who, left] of split) people[who][kind].push({ key, name: nameOf[kind](t, key), left, shared: split.size > 1 });
      }
    return people;
  }
  /* 지시 창 · 발동 창에 늘어놓을 사람들. 한 팀으로 안 묶인 던전 일행은 뒤에 붙인다 — 제 이름으로 보이고, 내 것과 같은 이름일 때만 바로 빌려 쓴다(lock 이면 묶어야 쓴다) */
  function ordSeats(b, tid) {
    const mine = seatsOf((b.trainers || {})[tid] || {});
    const ownName = (kind, key) => (kind === 'order' ? OO().orderName : OO().commandName)(b.trainers[tid], key);
    for (const mate of pMates(b, tid))
      for (const seat of seatsOf(b.trainers[mate])) {
        for (const kind of ['order', 'command'])
          seat[kind] = seat[kind]
            .filter(x => x.left > 0)
            .map(x => Object.assign(x, { lock: x.key.includes('@') || ownName(kind, x.key) !== x.name }));
        mine.push(Object.assign(seat, { apart: true }));
      }
    return mine;
  }
  const seatFace = seat => `<i class="oseat-f" style="${seat.img ? `background-image:url('${cssu(seat.img)}')` : ''}"></i>`;
  const LOCK_WHY = '「👥 함께」에서 한 팀으로 묶으면 쓸 수 있다';
  const sharedTag = x => (x.shared ? '<i class="oown" title="같은 이름이라 여럿의 몫을 함께 센다">공용</i>' : '');
  /* 남은 것과 다 쓴 것 · 없는 것을 가른다. 고른 것(on)은 다 썼어도 남은 쪽에 둔다 */
  function seatSort(items, on) {
    const live = items.filter(x => x.left > 0 || (on && x.key === on));
    return { live, gone: items.filter(x => !live.includes(x)) };
  }
  /* 지시 창의 한 갈래(명령 · 지령): 사람마다 얼굴 + 칩. on = 고른 열쇠 */
  function seatPool(b, tid, kind, on) {
    const attr = kind === 'order' ? 'data-ord' : 'data-cmd';
    const chip = x => {
      const off = x.lock || x.left <= 0;
      if (!off && preTag(x.name)) return preOrderChip(b, tid, kind, x);
      const mark = x.lock ? '' : ` ${attr}="${x.key}"`;
      return `<div class="oc ${!x.lock && on === x.key ? 'mine' : ''} ${off ? 'dis' : ''}"${mark}${orderTip(x.name)}><b>${esc(x.name)}</b>${orderUniqTag(x.name)}${sharedTag(x)}<small>${x.lock ? '묶으면 쓸 수 있음' : `남은 ${x.left}`}</small></div>`;
    };
    const seats = ordSeats(b, tid);
    const rows = seats.map(seat => {
      const { live, gone } = seatSort(seat[kind], on);
      const pool = live.map(chip).join('') || '<span class="dim small">남은 것이 없다</span>';
      const used = gone.length ? `<small class="oseat-gone">다 썼거나 안 고른 것: ${gone.map(x => esc(x.name)).join(' · ')}</small>` : '';
      const head = seats.length > 1 ? `<div class="oseat-h">${seatFace(seat)}<b>${esc(seat.name)}</b></div>` : '';
      return `<div class="oseat">${head}<div class="oseat-b"><div class="pool">${pool}</div>${used}</div></div>`;
    });
    return `<div class="oseats">${rows.join('')}</div>`;
  }
  /* 발동 창의 한 줄: 이름 · 남은 수 · 단추 · 효과 글 */
  function seatFireRow(W, kind, x) {
    const { b, tid, gm, ph, fired } = W;
    const again = !x.lock && rinneOK(b, tid, x.key, kind);
    const open = !x.lock && x.left > 0 && (ph >= 1 || preTag(x.name) || again);
    const why = x.lock
      ? LOCK_WHY
      : `남은 횟수 1을 써서 바로 발동${preTag(x.name) ? ' · 【사전】 — 지시 준비 중에도' : ''}${again ? ' · ② — 지난 턴 종료에 【임의】' : ''}`;
    const at = `data-kind="${kind}" data-k="${x.key}"`;
    const cls = `${x.left > 0 ? 'has' : 'zero'} ${!x.lock && fired[kind] === x.key ? 'done' : ''}`;
    const buttons = x.lock
      ? `<small class="dim" title="${LOCK_WHY}">묶으면 쓸 수 있음</small>`
      : `<button class="btn sm pri" data-fire="pre" ${at} hidden>선행 발동</button><button class="btn sm" data-fire="free" ${at} ${open ? '' : 'disabled'} title="${why}">${again ? '임의 발동 ②' : '임의 발동'}</button>${gm ? `<button class="btn sm ghost" data-fire="force" ${at} title="횟수·입력과 상관없이 발동">강제</button>` : ''}`;
    return `<div class="oseat-it"><div class="firerow ${cls}" ${x.lock ? '' : `data-fk="${x.key}" data-kind="${kind}"`}${orderTip(x.name)}><b class="fnm">『${esc(x.name)}』</b>${orderUniqTag(x.name)}${sharedTag(x)}<span class="fcnt">남은 <b>${x.left}</b></span><span class="sp"></span>${buttons}</div><div class="small dim fireff">${esc(plainEff(orderEff(x.name)))}</div></div>`;
  }
  /* 발동 창: 사람마다 한 칸 — 얼굴 · 이름 아래에 그 사람의 명령 · 지령. 다 쓴 것은 접어 둔다 */
  function seatFireCards(W) {
    const KINDS = ['order', 'command'].map(kind => [kind, OO().kindHead(W.b.trainers[W.tid], kind)]);
    const cards = ordSeats(W.b, W.tid).map(seat => {
      const gone = [];
      const secs = KINDS.map(([kind, title]) => {
        const S = seatSort(seat[kind], W.fired[kind]);
        gone.push(...S.gone.map(x => seatFireRow(W, kind, x)));
        return S.live.length ? `<div class="sec">${title}</div><div class="firelist">${S.live.map(x => seatFireRow(W, kind, x)).join('')}</div>` : '';
      });
      const body = secs.join('') || '<p class="dim small">남은 명령 · 지령이 없다</p>';
      const fold = gone.length
        ? `<details class="oseat-old"><summary>다 썼거나 안 고른 것 ${gone.length}</summary><div class="firelist">${gone.join('')}</div></details>`
        : '';
      const total = [...seat.order, ...seat.command].reduce((n, x) => n + x.left, 0);
      return `<section class="oseat-card"><header>${seatFace(seat)}<div><b>${esc(seat.name)}</b><small>남은 명령 · 지령 ${total}${seat.apart ? ' · 아직 한 팀으로 안 묶임' : ''}</small></div></header>${body}${fold}</section>`;
    });
    return `<div class="oseat-cards">${cards.join('')}</div>`;
  }
  /* 선행 입력한 줄이 접힌 칸에 있으면(턴 개시에 횟수를 깎아 0 이 된 것) 접힌 칸 앞으로 꺼낸다 */
  function seatPreUp(row) {
    row.classList.add('pre');
    const fold = row.closest('.oseat-old');
    if (fold) fold.before(row.closest('.oseat-it'));
  }
  /* 「지시」 말풍선의 줄: 사람마다 남은 것만 */
  function seatTipLines(b, tid) {
    return ordSeats(b, tid).map(seat => {
      const left = [...seat.order, ...seat.command].filter(x => x.left > 0);
      return `${seat.name} — ${left.map(x => `『${x.name}』 ${x.left}`).join(' · ') || '남은 것 없음'}`;
    });
  }
