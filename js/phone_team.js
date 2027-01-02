/* ---------- 휴대폰 「파티 → 내 편성」 (12-31 망령 「폰의 파티 기능에서 능동적으로 파티원의 멤버 구성(2체, 3체, 6체, 또는 0체로 미참여 설정)이 가능하면 좋을 듯?
   지령의 설정/변경 도 ㅇㅇ 본인의 부상 상태 회복이나 덱의 카드 변경도」 → 「카드 세팅이겠네 정확히는」 · 「8체까지 되게 해」) ----------
   네 묶음: 데려갈 포켓몬(0 ~ 8체) · 4식과 6령 · 내 상태(부상 회복) · 은열쇠 카드 네 칸.
   4식 · 6령은 2체용 · 3체용을 따로 정해 둔다(「4식 6령은 2체 배틀 3체 배틀일 때의 세팅도 가능한거지?」). 포켓몬과 고른 4식 · 6령은 고르는 동안 이 창 안의 초안(D)에만 있고 「이대로 정하기」로 한 번에 쓴다(OM_APP.setTeam). 나머지는 누르면 바로 쓴다.
   화면 틀(html) · 누르는 것(bind)만 여기 있고 규칙은 app.js(편성) · engine/orders.js(지시 체계) · skill_ui.js(상태 단계) · sk3_ui.js(카드 칸)의 것을 쓴다. */
'use strict';
window.OM_PHTEAM = (() => {
  const A = () => window.OM_APP;
  const OD = () => window.OM_ORDERS;
  const PP = () => window.OM_PPOOL;
  const K3 = () => window.OM_SK3;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const roster = () => A().ST.state.roster || {};
  const trainer = tid => (roster().trainers || {})[tid] || null;
  const mon = id => (roster().mons || {})[id];
  const monsIn = t => (t.pids || []).filter(mon);
  const KIND = { o: 'order_', c: 'command_' };
  /* 지시 A 이상이 고를 6령 가운데 하나는 회피나 명중 (제작기 SOLO_A_MUST 와 같은 규칙) */
  const MUST = ['evasion', 'accuracy'];

  /* ---------- 초안 ---------- */
  /* picks = 2체용 · 3체용 고른 것, tab = 보고 있는 것(0 지금 편성 · 2 · 3), teamDirty · pickDirty = 아직 안 쓴 것, edited = 손댄 것이 몇 체용인지 */
  const D = { tid: '', team: [], picks: {}, tab: 0, teamDirty: false, pickDirty: false, edited: [], kind: '', arm: false };
  function sync(tid) {
    if (D.tid === tid && (D.teamDirty || D.pickDirty)) {
      D.team = D.team.filter(mon);
      return;
    }
    if (D.tid !== tid) {
      D.kind = '';
      D.tab = 0;
    }
    const t = trainer(tid);
    D.tid = tid;
    D.team = A().twoPids(t).filter(mon);
    D.picks = startPicks(t, keepPick);
  }
  /* 2체용 · 3체용의 첫 값: 전에 정해 둔 것 → 제작기 「2체 기준」 것(3체용은 keepPick 이 추가 몫을 얹는다). fit = 개수를 맞추는 법(keepPick · fillPick) */
  function startPicks(t, fit) {
    const saved = t.pickN || {};
    const base = t.twoPick0 || t.twoPick;
    return { 2: fit(t, 2, saved[2] || base), 3: fit(t, 3, saved[3] || base) };
  }
  /* 지금 보고 있는 4식 · 6령이 몇 체용인가 (0 = 전부 들고 가는 편성) */
  function slotNow(t) {
    if (D.tab) return D.tab;
    return A().teamPicks(t, D.team.length) ? A().pickSlot(t, D.team.length) : 0;
  }
  /* 들고 갈 개수: 2체까지 4식 1 · 6령 2, 3체는 4식 2 · 6령 3, 지시 A 이상은 6령 하나 더 (제작기 soloOrdN · misag3OrdN) */
  function pickMax(t, n) {
    const three = n === 3 || t.solo === 3;
    const more = OD().rankLv(OD().ordRank(t)) >= 3 ? 1 : 0;
    return { o: three ? 2 : 1, c: (three ? 3 : 2) + more };
  }
  /* 지금 계열에서 쓸 수 있는 항목 */
  function avail(t, kind) {
    const full = PP().fullOf(t);
    return (kind === 'o' ? OD().LO : OD().LC).filter(k => +full[KIND[kind] + k] > 0);
  }
  const wanted = (t, n, kind) => Math.min(pickMax(t, n)[kind], avail(t, kind).length);
  /* 고른 것을 쓸 수 있는 항목 · 개수에 맞춘다. 3체면 제작기의 「3체 때 추가로 들고 갈 것」도 얹는다 */
  function keepPick(t, n, base) {
    const out = {};
    for (const kind of ['o', 'c']) {
      const ok = avail(t, kind);
      const extra = n === 3 && t.pick3 ? t.pick3[kind] || [] : [];
      const L = [...new Set([...((base || {})[kind] || []), ...extra])].filter(k => ok.includes(k));
      out[kind] = L.slice(0, pickMax(t, n)[kind]);
    }
    return out;
  }
  /* 모자란 자리를 앞에서부터 채운다 (지령 종류를 바꿔 고른 것이 사라졌을 때) */
  function fillPick(t, n, base) {
    const out = keepPick(t, n, base);
    for (const kind of ['o', 'c']) {
      const L = out[kind];
      const rest = avail(t, kind).filter(k => !L.includes(k));
      if (kind === 'c' && needMust(t, L)) rest.sort((a, b) => MUST.includes(b) - MUST.includes(a));
      while (L.length < wanted(t, n, kind)) L.push(rest.shift());
    }
    return out;
  }
  const needMust = (t, L) => pickMax(t, 0).c > 2 && avail(t, 'c').some(k => MUST.includes(k)) && !L.some(k => MUST.includes(k));
  /* 이대로 정할 수 없는 까닭 (없으면 빈 글): 지금 나가는 편성의 것과, 손댄 2체용 · 3체용이 다 차야 한다 */
  function blockWhy(t) {
    const L = new Set(D.pickDirty ? D.edited : []);
    if (A().teamPicks(t, D.team.length)) L.add(A().pickSlot(t, D.team.length));
    for (const n of L) {
      const why = shortWhy(t, n);
      if (why) return L.size > 1 || D.tab ? `${n}체용 ${why}` : why;
    }
    return '';
  }
  function shortWhy(t, n) {
    const pick = D.picks[n];
    for (const [kind, name] of [
      ['o', '4식'],
      ['c', '6령']
    ]) {
      const left = wanted(t, n, kind) - pick[kind].length;
      if (left > 0) return `${name}을 ${left}개 더 고른다`;
    }
    return needMust(t, pick.c) ? '6령 가운데 하나는 회피나 명중' : '';
  }

  /* ---------- 화면 ---------- */
  const sizes = n => [0, 2, 3, 6].filter(x => x < n).concat(n ? [n] : []);
  const sizeName = (x, n) => (!x ? '미참여' : x === n && x !== 6 ? `전부 ${x}` : `${x}체`);
  function monsHtml(t) {
    const ids = monsIn(t);
    const st = Object.fromEntries(
      PP()
        .monStats(ids)
        .map(x => [x.id, x])
    );
    const tile = id => {
      const m = mon(id);
      const x = st[id];
      const r = x.max ? Math.round((x.hp / x.max) * 100) : 0;
      const tag = x.dead ? '빈사' : m.awaken ? '각성체' : m.sub ? '서브' : '';
      return `<button type="button" class="pht-mon${D.team.includes(id) ? ' on' : ''}${x.dead ? ' ko' : ''}" data-pht="mon" data-id="${esc(id)}" aria-pressed="${D.team.includes(id)}"><i style="${x.img ? `background-image:url('${cssu(x.img)}')` : ''}">${tag ? `<em>${tag}</em>` : ''}</i><b>${esc(x.name)}</b><span class="pht-hp ${r <= 25 ? 'low' : r <= 50 ? 'mid' : ''}"><u style="width:${r}%"></u></span></button>`;
    };
    const quick = sizes(ids.length)
      .map(x => `<button type="button" class="${D.team.length === x ? 'on' : ''}" data-pht="size" data-n="${x}">${sizeName(x, ids.length)}</button>`)
      .join('');
    return `<section class="pht-sec"><h4>데려갈 포켓몬 <b>${D.team.length}<small> / ${ids.length}체</small></b></h4>
   ${ids.length ? `<div class="pht-seg">${quick}</div><div class="pht-mons">${ids.map(tile).join('')}</div>` : '<p class="pht-none">시트에 포켓몬이 없다</p>'}
   ${D.team.length ? '' : '<p class="pht-note">아무도 안 데려간다. 배틀 불러오기와 던전 조우에서 빠지고, 파티 공용 4식 · 6령에도 안 낀다.</p>'}${mainNote(t)}${battleNote(t)}</section>`;
  }
  function mainNote(t) {
    const out = A().mainOut(t, D.team);
    return out ? `<p class="pht-note warn">⚠ ${esc(A().mainOutText(out))}</p>` : '';
  }
  /* 배틀에는 불러올 때의 사본이 올라가 있어 편성을 바꿔도 그대로다 */
  function battleNote(t) {
    const b = A().ST.state.battle || {};
    if (b.done || !Object.values(b.trainers || {}).some(x => x && (x.id === t.id || x.srcTid === t.id))) return '';
    return '<p class="pht-note">지금 배틀에 올라가 있는 파티는 그대로다. 다음에 불러올 때부터 이 편성으로 나간다.</p>';
  }
  /* 남은 횟수: 안 고른 항목의 것은 twoSave 에 접혀 있다. 1인 기준 시트에서 아직 안 고른 것은 가득 */
  function leftOf(t, key, max) {
    if (t.twoSave && key in t.twoSave) return Math.min(max, +t.twoSave[key] || 0);
    const pk = A().twoPickOf(t);
    const [kind, k] = key.split('_');
    const fresh = t.solo && !t.two && pk && !((kind === 'order' ? pk.o : pk.c) || []).includes(k);
    return fresh ? max : Math.min(max, +(t.orderCount || {})[key] || 0);
  }
  function ordRow(t, kind, n) {
    const picks = n > 0;
    const full = PP().fullOf(t);
    const L = avail(t, kind);
    const name = k => (kind === 'o' ? OD().orderName(t, k) : OD().commandName(t, k));
    const chip = k => {
      const key = KIND[kind] + k;
      const body = `${esc(name(k))}<small>${leftOf(t, key, full[key])}/${full[key]}</small>`;
      const on = picks && D.picks[n][kind].includes(k);
      return picks
        ? `<button type="button" class="pht-ord${on ? ' on' : ''}" data-pht="pick" data-kind="${kind}" data-k="${k}" aria-pressed="${on}">${body}</button>`
        : `<span class="pht-ord on">${body}</span>`;
    };
    const cnt = picks ? `<b>${D.picks[n][kind].length}<small> / ${wanted(t, n, kind)}개</small></b>` : '';
    return `<h5>${OD().kindName(t, kind === 'o' ? 'order' : 'command')} ${cnt}</h5><div class="pht-ords">${L.map(chip).join('') || '<span class="pht-none">이 종류에는 없다</span>'}</div>`;
  }
  /* 야생은 던전 야생 시트의 것이라 지금 쓰는 중일 때만 보인다 */
  const kindsFor = t => OD().PRESETS.filter(([p]) => p !== 'wild' || t.orderPreset === 'wild');
  function ordersHtml(t) {
    const now = t.orderPreset || '';
    const seg = kindsFor(t)
      .map(([p, n]) => `<button type="button" class="${(D.kind || now) === p ? 'on' : ''}" data-pht="kind" data-v="${p}">${n}</button>`)
      .join('');
    const st = OD().commandStyles()[OD().styles(t).tc] || '';
    const n = slotNow(t);
    const hint = n
      ? `적은 편성이라 고른 것만 들고 간다${needMust(t, []) ? '. 지시 A 이상은 6령 하나가 회피나 명중' : ''}`
      : '이 편성은 전부 들고 간다';
    return `<section class="pht-sec"><h4>4식 · 6령 <span>${esc(String(st).replace(/^\d+\.\s*/, ''))}</span></h4><div class="pht-seg">${seg}</div>
   ${D.kind && D.kind !== now ? kindAsk(t) : `${tabsHtml(t)}<p class="pht-note">${hint}</p>${ordRow(t, 'o', n)}${ordRow(t, 'c', n)}`}</section>`;
  }
  /* 지금 편성과 상관없이 2체용 · 3체용을 미리 정해 두는 칸 (1인 기준 시트는 몇 체든 한 벌이라 없다) */
  function tabsHtml(t) {
    if (t.solo || !A().teamPicks(t, 2)) return '';
    const all = monsIn(t).length;
    const L = [
      [0, '지금 편성'],
      [2, '2체용'],
      [3, '3체용']
    ].filter(([n]) => n <= all);
    return `<div class="pht-seg sub">${L.map(([n, s]) => `<button type="button" class="${D.tab === n ? 'on' : ''}" data-pht="tab" data-n="${n}">${s}</button>`).join('')}</div>`;
  }
  /* 지령 종류를 바꾸기 전에 무엇이 되는지 보여 주고 한 번 더 누르게 한다 */
  function kindAsk(t) {
    const nt = Object.assign({}, t, OD().auto(t, D.kind));
    const names = kind =>
      avail(nt, kind)
        .map(k => (kind === 'o' ? OD().orderName(nt, k) : OD().commandName(nt, k)))
        .join(' · ') || '없음';
    return `<div class="pht-ask"><p><b>4식</b> ${esc(names('o'))}</p><p><b>6령</b> ${esc(names('c'))}</p><p class="pht-note">항목마다 따로 바꿔 둔 계열은 지워진다. 전에도 있던 항목은 남은 횟수가 이어진다.</p>
   <div class="pht-go"><button type="button" class="pht-btn" data-pht="kindx">그만두기</button><button type="button" class="pht-btn pri" data-pht="kindok">「${esc(OD().presetName(D.kind))}」(으)로 바꾸기</button></div></div>`;
  }
  function injuryHtml(t) {
    const SK = window.OM_SKILL_UI;
    const n = SK.tsk(t.id).inj;
    const step = SK.STEP;
    return `<section class="pht-sec"><h4>내 상태</h4><div class="pht-steps">${step.map((s, i) => `<span class="${i === n ? 'on i' + i : ''}">${s}</span>`).join('')}</div>
   ${n ? `<button type="button" class="pht-btn wide${D.arm ? ' pri' : ''}" data-pht="heal">${D.arm ? `한 번 더 누르면 「${step[n - 1]}」(으)로` : '한 단계 회복'}</button>` : '<p class="pht-note">회복할 것이 없다</p>'}</section>`;
  }
  function cardsHtml(t) {
    const set = t.sk3 || {};
    const hand = ((A().ST.state.sk3 || {}).h || {})[t.id] || {};
    const slot = ([k, lab]) => {
      const n = set[k];
      const used = hand[k] && !hand[k].on;
      return `<button type="button" class="pht-slot${used ? ' used' : ''}" data-pht="slot" data-k="${k}"><small>${lab}${used ? ' · 씀' : ''}</small>${n ? K3().cardHtml(n, { cls: 'skc-mini' }) : '<i>＋</i><b>비어 있음</b>'}</button>`;
    };
    const held = Object.keys(hand).length ? '<p class="pht-note">바꾸면 손에 든 카드도 따라 바뀐다. 이미 쓴 칸은 다음에 채울 때부터.</p>' : '';
    return `<section class="pht-sec"><h4>은열쇠 카드 <span>칸을 눌러 바꾼다</span></h4><div class="pht-slots">${K3().SLOTS.map(slot).join('')}</div>${held}</section>`;
  }
  function barHtml(t) {
    if (!D.teamDirty && !D.pickDirty) return '';
    const why = blockWhy(t);
    return `<div class="pht-bar"><span>${why ? esc(why) : !D.teamDirty ? '고른 4식 · 6령으로 바꾼다' : D.team.length ? `${D.team.length}체로 바꾼다` : '미참여로 바꾼다'}</span><button type="button" class="pht-btn" data-pht="undo">되돌리기</button><button type="button" class="pht-btn pri" data-pht="save" ${why ? 'disabled' : ''}>이대로 정하기</button></div>`;
  }
  function html(tid) {
    const t = trainer(tid);
    if (!t)
      return '<div class="ph-empty">아직 내 파티가 없다<br><span class="small">시트 탭에서 「내 파티 불러오기」를 하면 여기서 편성한다</span></div>';
    sync(tid);
    return `<div class="pht">${monsHtml(t)}${ordersHtml(t)}${injuryHtml(t)}${cardsHtml(t)}${barHtml(t)}</div>`;
  }

  /* ---------- 누르는 것 ---------- */
  function setDraft(t, ids) {
    D.team = monsIn(t).filter(id => ids.includes(id));
    D.tab = 0;
    D.teamDirty = true;
  }
  /* 빠른 단추: 지금 고른 것에서 줄이거나 늘린다. 미사그의 2체는 각성체 둘이 기본 */
  function sized(t, n) {
    const ids = monsIn(t);
    const aw = ids.filter(id => mon(id).awaken);
    const first = n <= 3 && aw.length ? aw : D.team;
    const alive = PP()
      .monStats(ids)
      .filter(x => !x.dead)
      .map(x => x.id);
    return [...new Set([...first, ...ids.filter(id => mon(id).sub), ...alive, ...ids])].slice(0, n);
  }
  function togglePick(t, kind, k) {
    const n = slotNow(t);
    const was = D.picks[n][kind];
    const L = was.filter(x => x !== k);
    if (L.length === was.length) L.push(k);
    D.picks[n][kind] = L.slice(-wanted(t, n, kind));
    D.edited = D.pickDirty ? D.edited : [];
    D.pickDirty = true;
    D.edited.push(n);
  }
  /* 카드 고르기 판: 그 칸에 들어갈 수 있는 카드만. 다른 칸에 있는 카드를 고르면 이쪽으로 옮겨 온다 */
  function pickCard(t, k, ui) {
    const lab = K3().SLOTS.find(x => x[0] === k)[1];
    const set = t.sk3 || {};
    const at = n => (K3().SLOTS.find(([kk]) => kk !== k && set[kk] === n) || [])[1];
    const L = K3().choices(t, k);
    const tile = x => {
      const badge = at(x.n) ? `${at(x.n)} 칸` : x.v ? '보관소' : '';
      return `<button type="button" class="pht-card${set[k] === x.n ? ' on' : ''}" data-card="${esc(x.n)}">${K3().cardHtml(x.n, { badge })}</button>`;
    };
    const sh = ui.sheet(
      `${lab} 칸 카드`,
      `<div class="pht-cards">${L.map(tile).join('') || '<p class="pht-none">넣을 수 있는 카드가 없다</p>'}</div>${set[k] ? '<button type="button" class="pht-btn wide" data-card="">칸 비우기</button>' : ''}`
    );
    sh.querySelectorAll('[data-card]').forEach(
      b =>
        (b.onclick = async () => {
          ui.closeSheet();
          if (b.dataset.card !== (set[k] || '')) await K3().setSlot(t.id, k, b.dataset.card);
          ui.re();
        })
    );
  }
  function settled() {
    D.teamDirty = false;
    D.pickDirty = false;
  }
  /* 다 찬 것만 남긴다 — 덜 고른 3체용이 2체 저장에 딸려 가지 않게 */
  function picksToSave(t) {
    const out = {};
    for (const n of [2, 3]) if (!shortWhy(t, n)) out[n] = D.picks[n];
    return out;
  }
  const ACTS = {
    tab: (t, b) => {
      D.tab = +b.dataset.n;
    },
    size: (t, b) => setDraft(t, sized(t, +b.dataset.n)),
    mon: (t, b) => setDraft(t, D.team.includes(b.dataset.id) ? D.team.filter(x => x !== b.dataset.id) : [...D.team, b.dataset.id]),
    pick: (t, b) => togglePick(t, b.dataset.kind, b.dataset.k),
    undo: settled,
    save: async t => {
      const ok = await (D.teamDirty ? A().setTeam(t.id, D.team, picksToSave(t)) : A().setPicks(t.id, picksToSave(t)));
      if (ok) settled();
    },
    kind: (t, b) => {
      D.kind = b.dataset.v === t.orderPreset ? '' : b.dataset.v;
    },
    kindx: () => {
      D.kind = '';
    },
    kindok: async t => {
      const nt = Object.assign({}, t, OD().auto(t, D.kind));
      if (!(await A().setOrderKind(t.id, D.kind, startPicks(nt, fillPick)))) return;
      D.kind = '';
      D.pickDirty = false;
      D.picks = startPicks(trainer(t.id), keepPick);
    },
    heal: async t => {
      if (!D.arm) {
        D.arm = true;
        setTimeout(() => (D.arm = false), 4000);
        return;
      }
      D.arm = false;
      await window.OM_SKILL_UI.healStep([t.id]);
    },
    slot: async (t, b, ui) => {
      await K3().ready();
      pickCard(t, b.dataset.k, ui);
      return true;
    }
  };
  /* 카드 DB 가 아직이면 다 읽은 뒤 한 번 다시 그린다 (못 읽었을 때 되풀이하지 않게 한 번만) */
  let cardsAsked = false;
  /* ui = 휴대폰이 내주는 것 { can 쓸 수 있나, re 다시 그리기, sheet · closeSheet 아래에서 올라오는 판 } */
  function bind(root, tid, ui) {
    root.querySelectorAll('[data-pht]').forEach(
      b =>
        (b.onclick = async e => {
          e.stopPropagation();
          const t = trainer(tid);
          if (!t || !ui.can) return;
          if (!(await ACTS[b.dataset.pht](t, b, ui))) ui.re();
        })
    );
    if (!cardsAsked && !K3().db()) {
      cardsAsked = true;
      K3().ready().then(ui.re);
    }
  }
  return { html, bind };
})();
