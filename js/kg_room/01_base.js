/* ── 조각 01_base.js — 바탕: 상태 읽기 · 권한 · 자리 ── */
/* ---------- 카미가카리 방 (01-03 망령 「시노비/아컴호러처럼 카미가카리 세팅을 새로 만들고 싶어」) ----------
   방 설정 「카미가카리 방」(rp.sys = 'kg')이면 배틀 탭 자리에 이 화면이 뜬다 (늦게 부르는 모듈 OM_LAZY.kg).
   규칙 · 셈은 세션 노트 저장소의 js/kg_db.js, 그림 조각은 js/kg_art.js 를 그대로 불러 쓴다 — 여기서 따로 셈하지 않는다.
   담는 곳 (좌석이 쓸 수 있는 battle.* 안 — SQL 을 안 바꾼다):
     battle.trainers.<id>.kg  한 명: kg_db pcSheet · monSheet 가 준 수치 + hp · mark · bank[{v, used}] · extra(초과영력 수) ·
                              cond[{n, pow}] · uses{이름: {per, n}} · pos{x, y} · done{prep, atk, end, wait} · roll(지금 굴린 판정) · feel · open(모노노케를 어디까지 보였나)
     battle.kg                {turn, phase, active, map{w, h, bg, rocks}, act(겨루는 공격), law(법칙장해), scene{n, title, in}, tally{foes, laws}(정산 장부)} */
'use strict';
window.OM_KG_UI = (() => {
  const A = () => window.OM_APP;
  const S = () => window.OM_STORE;
  const X = () => window.NT_KG_DB;
  const ART = () => window.NT_KG_ART;
  const esc = s => A().esc(s);
  const isGm = () => A().ST.role === 'gm';
  const battle = () => A().ST.state.battle || {};
  const meta = () => battle().kg || {};
  const tally = () => meta().tally || {};
  const path = (id, ...rest) => ['battle', 'trainers', id, 'kg', ...rest];
  const at = (...rest) => ['battle', 'kg', ...rest];
  const chars = () =>
    Object.entries(battle().trainers || {})
      .filter(([, t]) => t && t.kg)
      .map(([id, t]) => Object.assign({ id, name: t.name || id, img: t.image || '', foe: t.side === 'right' }, t.kg));
  const charOf = id => chars().find(c => c.id === id) || null;
  const mine = id => A().ST.seat === id;
  const canEdit = id => isGm() || mine(id);
  /* 모노노케의 수치를 보여도 되나 — GM 이 「능력까지」 보인 것만 PL 에게 */
  const known = c => isGm() || !c.foe || c.open === 'all';
  const fighting = c => !!c.pos;
  const standing = c => fighting(c) && !c.down;
  const hpOf = c => (c.hp == null ? c.hpMax : c.hp);
  const markOf = c => (c.mark == null ? c.markMax || 0 : c.mark);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const log = (text, card) => A().sysLog(text, 'battle', card ? { kgj: card } : undefined);
  /* 화면에만 있는 것: 고른 사람 · 겨누는 중인 공격 · 접은 것. 방에는 안 남는다 */
  const VIEW = { pick: '', aim: null, tab: '', rocks: false };
  let ROOT = null;
  /* 누르는 단추: data-do="이름|값|값" → 11_events 의 DO 표 */
  const act = (...words) => `data-do="${esc(words.join('|'))}"`;
  const button = (label, words, className, title) =>
    `<button type="button" class="${className || 'btn sm'}" ${act(...words)} ${title ? `title="${esc(title)}"` : ''}>${label}</button>`;
  /* 아래 손패에 보이는 사람: 고른 사람 → 내 자리 → (GM) 지금 차례 */
  function handOwner() {
    const list = chars();
    const find = id => list.find(c => c.id === id);
    return find(VIEW.pick) || find(A().ST.seat) || (isGm() && (find(meta().active) || list[0])) || null;
  }

