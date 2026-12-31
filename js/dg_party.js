/* ---------- 던전 일행 고르기 창 (12-31 망령 「누가 들어가나 ui는 왜 한~~~참전 구식을 쓰는데 ㅋㅋ」) ----------
   던전에 들어갈 때(dungeon_ui ptEnter)와 「일행 편성」(ptSet)이 같이 쓴다. 이름만 늘어놓은 체크 목록 대신 얼굴 카드를 눌러 고른다.
   저장은 부르는 쪽이 한다 — 여기서는 고른 id 목록만 돌려준다. */
'use strict';
window.OM_DGPARTY = (() => {
  const A = () => window.OM_APP;
  const PP = () => window.OM_PPOOL;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const trainers = () => (A().ST.state.roster || {}).trainers || {};
  const seated = id => !!(A().ST.state.seats || {})[id];
  const out = id => A().sitsOut(trainers()[id]);

  const face = t => {
    const src = A().portraitOf(t.name, t.image);
    return src ? `<img src="${esc(src)}" alt="" loading="lazy">` : `<i class="dgp-noface">${esc((t.name || '?').slice(0, 1))}</i>`;
  };
  /* 카드 아랫줄 한마디: 미참여가 먼저, 다음은 휴대폰 파티 */
  const noteOf = id => (out(id) ? '미참여' : PP().codeOf(id));
  function cardHTML(id, on) {
    const t = trainers()[id];
    const live = A().online(id);
    return `<button type="button" class="dgp-card${on ? ' on' : ''}${out(id) ? ' out' : ''}" data-dgp="${esc(id)}" aria-pressed="${on}">${face(t)}${live ? '<em class="dgp-live">접속 중</em>' : ''}<span class="dgp-check" aria-hidden="true">✓</span><span class="dgp-name"><b>${esc(t.name || id)}</b><small>${esc(noteOf(id))}</small></span></button>`;
  }

  /* 플레이어(접속 중 → 자리 있음 → 나머지, 미참여는 뒤로)와 NPC 두 묶음. 야생 무리는 이미 일행일 때만 보인다 */
  function groups(on) {
    const T = trainers();
    const rank = id => (out(id) ? 3 : A().online(id) ? 0 : seated(id) ? 1 : 2);
    const ids = Object.keys(T)
      .filter(id => !T[id].wild || on.includes(id))
      .sort((a, b) => rank(a) - rank(b) || (T[a].ord || 0) - (T[b].ord || 0));
    const isPl = id => seated(id) || (T[id].kind || 'pc') === 'pc';
    return { pl: ids.filter(isPl), npc: ids.filter(id => !isPl(id)) };
  }
  /* 한 번에 고르기: 접속 중인 사람 · 휴대폰 파티 (미참여는 빼고) */
  function quickSets(ids) {
    const go = ids.filter(id => !out(id));
    const live = go.filter(id => A().online(id));
    const codes = PP()
      .codesOf(go)
      .map(code => ({ name: code, ids: go.filter(id => PP().codeOf(id) === code) }));
    return [...(live.length ? [{ name: '접속 중', ids: live }] : []), ...codes];
  }

  /* count: 'max' = 가득 채운 수(던전에 들어가면 채운다) · 'left' = 지금 남은 수 */
  function footHTML(on, count) {
    if (!on.length) return '<span class="dgp-sum"><b>아직 아무도 없다</b><small>얼굴을 눌러 고른다</small></span>';
    const items = on.flatMap(PP().itemsOf);
    const sum = kind => items.filter(x => x.kind === kind).reduce((n, x) => n + x[count], 0);
    const T = trainers();
    return `<span class="dgp-stack">${on
      .slice(0, 5)
      .map(id => face(T[id]))
      .join('')}</span><span class="dgp-sum"><b>${on.length}명</b><small>4식 ${sum('order')} · 6령 ${sum('command')}</small></span>`;
  }

  /* o = { kicker, title, help, on: [id], ok, count } → 고른 id 목록, 그냥 닫으면 undefined */
  function pick(o) {
    let on = o.on.slice();
    const G = groups(on);
    const all = [...G.pl, ...G.npc];
    const quick = quickSets(all);
    const grid = ids => `<div class="dgp-grid">${ids.map(id => cardHTML(id, on.includes(id))).join('')}</div>`;
    const md = A().openModal(
      `<div class="dgp"><header class="dgp-top"><div><small>${esc(o.kicker)}</small><h2>${esc(o.title)}</h2></div><button type="button" class="dgp-x" data-x aria-label="닫기">✕</button></header>
   <p class="dgp-help">${esc(o.help)}</p>
   <div class="dgp-quick">${quick.map((q, i) => `<button type="button" data-dgpq="${i}">${esc(q.name)} <b>${q.ids.length}</b></button>`).join('')}<button type="button" class="clear" data-dgpq="none">비우기</button></div>
   ${grid(G.pl)}
   ${G.npc.length ? `<details class="dgp-npc"${G.npc.some(id => on.includes(id)) ? ' open' : ''}><summary>NPC <b>${G.npc.length}</b></summary>${grid(G.npc)}</details>` : ''}
   <footer class="dgp-foot"><div class="dgp-who"></div><button type="button" class="dgp-go">${esc(o.ok)}</button></footer></div>`
    );
    md.classList.add('dgp-modal');
    const paint = () => {
      md.querySelectorAll('[data-dgp]').forEach(b => {
        const yes = on.includes(b.dataset.dgp);
        b.classList.toggle('on', yes);
        b.setAttribute('aria-pressed', yes);
      });
      const same = q => q.ids.length === on.length && q.ids.every(id => on.includes(id));
      md.querySelectorAll('[data-dgpq]').forEach(b => b.classList.toggle('on', !!quick[b.dataset.dgpq] && same(quick[b.dataset.dgpq])));
      md.querySelector('.dgp-who').innerHTML = footHTML(on, o.count);
      md.querySelector('.dgp-go').disabled = !on.length;
    };
    paint();
    return new Promise(res => {
      md.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        const d = b.dataset;
        if (d.dgp) on = on.includes(d.dgp) ? on.filter(id => id !== d.dgp) : all.filter(id => id === d.dgp || on.includes(id));
        else if (d.dgpq) on = d.dgpq === 'none' ? [] : quick[d.dgpq].ids.slice();
        else {
          A().closeModal();
          return res(b.classList.contains('dgp-go') ? on : undefined);
        }
        paint();
      });
    });
  }
  return { pick };
})();
