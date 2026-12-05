/* ---------- 휴면 보관함 (2026-12-05 감우) ----------
   12-05 망령 「배틀로 세팅해둔 것 외엔 어차피 휴면으로 둬도 되는 거 아니야? 제작기에서 갱신만 잘 되면」:
   쉬는 트레이너와 그 포켓몬을 방 상태(roster)에서 빼 배틀 저장 표(om_snap · kind save · id rest_<트레이너 id>)에 그대로 맡긴다.
   방을 통째로 읽는 양(입장 · 새로고침 · 따라잡기)이 그만큼 준다. 세션 중 주고받는 바뀐 칸에는 영향이 없다.
   깨우면 맡긴 것을 그대로 되돌리고(방에서만 쓰던 덱 · 지시 횟수 · 레벨업 기록까지) 제작기 동기화 창을 띄운다.
   배틀에 세팅된 트레이너 · 던전 야생은 재우지 않는다. PL 자리 트레이너는 그 PL 이 방에 들어오면 저절로 깨어난다 */
'use strict';
window.OM_REST = (() => {
  const A = () => window.OM_APP;
  const DBS = () => window.OM_STORE;
  const REST_PREFIX = 'rest_';
  const restId = tid => REST_PREFIX + tid;
  const isRestId = id => String(id || '').startsWith(REST_PREFIX);
  const kb = n => Math.max(1, Math.round((+n || 0) / 1024)) + 'KB';
  const roster = () => (A().ST.state || {}).roster || { trainers: {}, mons: {} };
  /* 12-05 망령 「화자 폴더들이 이상해졌는데」: 자는 트레이너 표시 roster.rest[tid] = 이름 — GM 화면의 reconcileNodes 가 「시트가 지워졌다」로 읽어
    화자 폴더 · 관계도 노드를 걷지 않게(isResting). PL 이 깨우면 표시가 남을 수 있는데, GM 이 보관함을 열 때 치운다 */
  const restMark = () => roster().rest || {};
  const isResting = tid => restMark()[tid] != null;

  function monIdsOf(r, t) {
    const ids = new Set((t.pids || []).filter(id => (r.mons || {})[id]));
    for (const m of Object.values(r.mons || {})) if (m && m.tid === t.id) ids.add(m.id);
    return [...ids];
  }

  function keepAwakeWhy(t) {
    const S = A().ST.state || {};
    if (((S.battle || {}).trainers || {})[t.id]) return '배틀에 세팅됨';
    if (t.wild) return '던전 야생';
    return '';
  }

  async function list() {
    const ST = A().ST;
    const L = await DBS().snap.list(ST.room, ST.secret, 'save');
    return (L || [])
      .filter(x => isRestId(x.id))
      .map(x => ({ id: x.id, tid: x.id.slice(REST_PREFIX.length), name: x.name, bytes: +x.bytes || 0, at: x.at }));
  }

  async function sleepOne(tid) {
    const ST = A().ST;
    const r = roster();
    const t = (r.trainers || {})[tid];
    if (!t || keepAwakeWhy(t)) return false;
    const mons = {};
    for (const id of monIdsOf(r, t)) mons[id] = r.mons[id];
    await DBS().snap.put(ST.room, ST.secret, restId(tid), 'save', t.name || tid, 0, { rest: 1, trainer: t, mons });
    const ops = Object.keys(mons).map(id => [['roster', 'mons', id], null]);
    ops.push([['roster', 'rest', tid], t.name || tid]);
    ops.push([['roster', 'trainers', tid], null]);
    await A().setMany(ops);
    return true;
  }

  /* 보관함 칸 지우기 — 서버는 GM 이나 맡긴 사람만 지우게 한다. PL 이 제 자리를 깨운 뒤엔 칸이 남는데, 다음에 GM 이 보관함을 열 때 치운다(cleanAwake) */
  async function dropRow(tid) {
    const ST = A().ST;
    try {
      await DBS().snap.del(ST.room, ST.secret, restId(tid));
    } catch (e) {
      console.warn('[오레마스] 휴면 칸은 GM 이 치운다', tid, e.message);
    }
  }
  async function cleanAwake(L) {
    const awake = L.filter(x => (roster().trainers || {})[x.tid]);
    for (const x of awake) await dropRow(x.tid);
    const stale = Object.keys(restMark()).filter(tid => (roster().trainers || {})[tid] || !L.some(x => x.tid === tid));
    if (stale.length) await A().setMany(stale.map(tid => [['roster', 'rest', tid], null]));
    return L.filter(x => !awake.includes(x));
  }

  /* 되돌린 트레이너를 돌려준다. 그 사이 같은 id 로 다시 불러온 시트가 있으면 덮지 않고 보관함도 그대로 둔다 */
  async function wakeOne(tid) {
    const ST = A().ST;
    const row = await DBS().snap.get(ST.room, ST.secret, restId(tid));
    const d = row && row.data;
    if (!d || !d.trainer) return null;
    if ((roster().trainers || {})[tid]) throw new Error(`${d.trainer.name || tid} — 방에 같은 시트가 이미 있어 깨우지 않았다 (보관함은 그대로)`);
    const ops = Object.entries(d.mons || {}).map(([id, m]) => [['roster', 'mons', id], m]);
    ops.push([['roster', 'trainers', tid], d.trainer]);
    if (restMark()[tid] != null) ops.push([['roster', 'rest', tid], null]);
    await A().setMany(ops);
    await dropRow(tid);
    return d.trainer;
  }

  /* PL 이 들어왔는데 제 자리 트레이너가 자고 있으면 깨운다 (동기화 창은 띄우지 않는다) */
  async function wakeSeat() {
    const ST = A().ST;
    const seat = ST.role === 'seat' ? ST.seat : '';
    if (!seat || (roster().trainers || {})[seat]) return;
    const t = await wakeOne(seat);
    if (t) A().toast(`${t.name || seat} — 휴면 보관함에서 깨웠다`);
  }

  function stateBytes() {
    try {
      return JSON.stringify(A().ST.state || {}).length;
    } catch (e) {
      return 0;
    }
  }

  function awakeRowsHTML(trs) {
    const esc = A().esc;
    return trs
      .map(t => {
        const why = keepAwakeWhy(t);
        const size = kb(JSON.stringify(t).length + monIdsOf(roster(), t).reduce((s, id) => s + JSON.stringify(roster().mons[id]).length, 0));
        return `<label class="row" style="gap:8px;padding:3px 0"><input type="checkbox" data-rest-tid="${esc(t.id)}" ${why ? 'disabled' : 'checked'}>
          <span>${esc(t.name || t.id)}</span><span class="small muted">${esc(t.kind === 'npc' ? 'NPC' : 'PC')} · ${size}${why ? ' · ' + esc(why) : ''}</span></label>`;
      })
      .join('');
  }

  function sleptRowsHTML(L) {
    const esc = A().esc;
    if (!L.length) return '<div class="small muted">비어 있다</div>';
    return L.map(
      x => `<div class="row" style="gap:8px;padding:3px 0"><span>${esc(x.name || x.tid)}</span>
        <span class="small muted">${kb(x.bytes)} · ${esc(new Date(x.at).toLocaleString())}</span><span class="sp"></span>
        <button class="btn xs" data-rest-wake="${esc(x.tid)}">깨우기</button></div>`
    ).join('');
  }

  async function openDialog() {
    const ST = A().ST;
    if (ST.role !== 'gm') return A().toast('GM 만 쓸 수 있다');
    let L = [];
    try {
      L = await cleanAwake(await list());
    } catch (e) {
      return A().toast('휴면 보관함을 못 읽었다: ' + e.message);
    }
    const trs = Object.values(roster().trainers || {}).sort((a, b) => (+a.ord || 0) - (+b.ord || 0));
    const md = A()
      .openModal(`<div class="mhead"><h2>휴면 보관함</h2><span class="small muted">방 상태 ${kb(stateBytes())}</span><span class="sp"></span><button class="btn ghost" data-x>닫기</button></div>
      <p class="small muted">재운 트레이너와 포켓몬은 방 상태에서 빠져 입장 · 새로고침이 가벼워진다. 깨우면 방에서만 쓰던 기록까지 그대로 돌아오고 제작기 동기화 창이 뜬다. PL 자리 트레이너는 그 PL 이 들어오면 저절로 깨어난다.</p>
      <h3>깨어 있음 (${trs.length})</h3><div id="restAwake" style="max-height:40vh;overflow:auto">${awakeRowsHTML(trs)}</div>
      <div class="row" style="margin:8px 0"><button class="btn sm ghost" id="restNone">모두 풀기</button><span class="sp"></span><button class="btn pri" id="restGo">고른 트레이너 재우기</button></div>
      <h3>자는 중 (${L.length})</h3><div style="max-height:30vh;overflow:auto">${sleptRowsHTML(L)}</div>`);
    md.querySelector('#restNone').onclick = () => md.querySelectorAll('[data-rest-tid]:not(:disabled)').forEach(b => (b.checked = false));
    md.querySelector('#restGo').onclick = () => sleepPicked(md);
    md.querySelectorAll('[data-rest-wake]').forEach(b => (b.onclick = () => wakePicked(b.dataset.restWake)));
  }

  async function sleepPicked(md) {
    const ids = [...md.querySelectorAll('[data-rest-tid]:checked')].map(b => b.dataset.restTid);
    if (!ids.length) return A().toast('고른 트레이너가 없다');
    if (!confirm(`${ids.length}명을 재울까? (깨우기로 되돌릴 수 있다)`)) return;
    const before = stateBytes();
    let n = 0;
    for (const tid of ids) {
      try {
        if (await sleepOne(tid)) n++;
      } catch (e) {
        A().toast(`${(roster().trainers[tid] || {}).name || tid} — 재우지 못했다: ${e.message}`);
        break;
      }
    }
    A().toast(`${n}명 재움 · 방 상태 ${kb(before)} → ${kb(stateBytes())}`);
    openDialog();
  }

  async function wakePicked(tid) {
    let t = null;
    try {
      t = await wakeOne(tid);
    } catch (e) {
      return A().toast(e.message);
    }
    if (!t) return A().toast('보관함에 없다');
    A().closeModal();
    A().toast(`${t.name || tid} — 깨웠다`);
    const SU = window.OM_SHEET_UI;
    if ((t.src === 'maker' || t.mkId) && SU && SU.refreshFromMaker) setTimeout(() => SU.refreshFromMaker(tid), 600);
  }

  return { isRestId, isResting, list, sleepOne, wakeOne, wakeSeat, openDialog };
})();
