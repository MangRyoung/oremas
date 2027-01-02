/* ---------- 던전 야생 한눈에 (01-02 망령 「던전쪽 소지품 소켓 같은 것도 볼 수 있나? 통솔점 총합이랑 프라이드도?」) ----------
   던전 관리 창의 방 편집 칸(roomHTML)과 「야생」 탭(dungeonHTML)이 쓴다. 포켓몬마다 프라이드 · 통솔점 · 소지품, 무리마다 합.
   보여 주기만 한다 — 고치는 곳은 시트(「시트에서 고치기」 → openSheet), 칙령 · 호령 횟수만 여기서(OM_APP.wildUsesHTML). 소켓은 시트 탭과 같은 셈(OM_SHEET_UI.itemSock). */
'use strict';
window.OM_DGWILD = (() => {
  const A = () => window.OM_APP;
  const roster = () => A().ST.state.roster || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cssu = s => String(s ?? '').replace(/[\s"'()\\<>]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase());
  const round = v => Math.round(v * 100) / 100;
  /* 프라이드 → 통솔점 (제작기 dungen.js 와 같은 표. 비어 있으면 C) */
  const PRIDE_COST = { D: 0.5, C: 1, 'C+': 1.5, B: 2, 'B+': 2.5, A: 3, EX: 4 };
  const prideOf = m => m.pride || 'C';
  const costOf = m => PRIDE_COST[prideOf(m)] ?? 1;
  const costSum = mons => round(mons.reduce((n, m) => n + costOf(m), 0));
  const itemsOf = m => [m, ...(m.items2 || [])].map(x => x.item).filter(n => n && n !== '-');

  function wildOf(tid) {
    const t = (roster().trainers || {})[tid];
    const M = roster().mons || {};
    return t ? { t, mons: (t.pids || []).map(id => M[id]).filter(Boolean) } : null;
  }
  function monRow(m) {
    const items = itemsOf(m);
    const held = items.length
      ? items.map(n => `<span>${window.MK_ITEMICON.html(n)}${esc(n)}</span>`).join('')
      : '<span class="none">소지품 없음</span>';
    const face = m.image ? `style="background-image:url('${cssu(m.image)}')"` : '';
    return `<li><i ${face}></i><div><b>${esc(m.name)}${m.boss ? '<em>보스</em>' : ''}</b><small>프라이드 ${esc(prideOf(m))} · 통솔점 ${costOf(m)}</small></div><p>${held}</p></li>`;
  }
  /* 합 두 칸: 통솔점 · 소지품 소켓 (상한은 그 트레이너의 지시 랭크) */
  function sums({ t, mons }) {
    const k = window.OM_SHEET_UI.itemSock(t, mons);
    return `<span>통솔점 <b>${costSum(mons)}</b></span><span class="${k.over ? 'over' : ''}" title="${esc(k.tip)}">소지품 소켓 <b>${k.used}${k.cap != null ? ` / ${k.cap}` : ''}</b></span>`;
  }
  function packHTML(tid, wild, room) {
    const name = room
      ? `<button type="button" data-e="selroom" data-v="${esc(room.id)}">${esc(room.n || '이름 없는 방')}</button>`
      : '<b>놓인 야생</b>';
    return `<section class="dgwl"><header>${name}<div>${sums(wild)}</div></header>${A().wildUsesHTML(wild.t)}<ul>${wild.mons.map(monRow).join('')}</ul><button type="button" class="btn sm" data-e="wsheet" data-v="${esc(tid)}">시트에서 고치기</button></section>`;
  }
  function roomHTML(tid) {
    const wild = wildOf(tid);
    return wild && wild.mons.length ? packHTML(tid, wild) : '';
  }
  /* 「야생」 탭: 조우 방마다 한 묶음 + 던전 전체 통솔점 합(보스 빼고 · 넣고 — 제작기 「던전 생성」의 검사와 같은 두 값) */
  function dungeonHTML(d) {
    const packs = Object.entries(d.r || {})
      .map(([id, r]) => ({ room: { id, n: r.n }, tid: r.e, wild: r.e ? wildOf(r.e) : null }))
      .filter(x => x.wild && x.wild.mons.length);
    if (!packs.length) return '<p class="dgwl-none">야생을 놓은 방이 없다. 「지도 · 방」에서 방을 고르고 「야생 포켓몬 배치」로 놓는다.</p>';
    const all = packs.flatMap(x => x.wild.mons);
    const total = `<div class="dgwl-sum"><span>야생 <b>${all.length}체</b></span><span>통솔점 합 <b>${costSum(all)}</b></span><span>보스 빼고 <b>${costSum(all.filter(m => !m.boss))}</b></span></div>`;
    return `${total}<div class="dgwl-all">${packs.map(x => packHTML(x.tid, x.wild, x.room)).join('')}</div>`;
  }
  function openSheet(tid) {
    const SU = window.OM_SHEET_UI;
    SU.UI.tid = tid;
    SU.UI.mid = '';
    A().closeModal();
    A().goView('sheet');
  }
  return { roomHTML, dungeonHTML, openSheet };
})();
