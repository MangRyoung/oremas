  /* ── 조각 05_map.js — 전투지대: 마스 · 토큰 · 이동 ── */
  const MAP_BASE = { w: 12, h: 8 };
  const mapOf = () => Object.assign({}, MAP_BASE, meta().map);
  const cellName = pos => String.fromCharCode(65 + pos.y) + (pos.x + 1);
  const gap = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const sameCell = (a, b) => a && b && a.x === b.x && a.y === b.y;
  const isRock = pos => !!(mapOf().rocks || {})[`${pos.x}_${pos.y}`];
  const holderOf = pos => chars().find(c => sameCell(c.pos, pos));
  const engaged = c => chars().some(o => o.foe !== c.foe && standing(o) && c.pos && gap(o.pos, c.pos) === 1);
  /* 처음 서는 자리: 카미가카리는 왼쪽, 모노노케는 오른쪽부터 빈 칸 */
  function freeSpot(foe, taken = []) {
    const { w, h } = mapOf();
    const middle = (h - 1) / 2;
    /* 가운데 줄부터, 한 줄씩 건너 서서 이름이 겹치지 않게 */
    const rows = Array.from({ length: h }, (unused, y) => y).sort((a, b) => (a % 2) - (b % 2) || Math.abs(a - middle) - Math.abs(b - middle));
    for (let i = 0; i < w; i++) {
      const x = foe ? w - 2 - i : 1 + i;
      for (const y of rows) {
        const pos = { x, y };
        if (x >= 0 && x < w && !isRock(pos) && !holderOf(pos) && !taken.some(one => sameCell(one, pos))) return pos;
      }
    }
    return { x: 0, y: 0 };
  }
  /* 그 칸까지 가려면 무슨 이동인가 → {n: 이름, need: 쓰는 타이밍, text} · 못 가면 null */
  function moveKind(c, pos) {
    const half = (c.cond || []).some(one => (X().CONDITIONS[one.n] || {}).half);
    const [step, fight, run] = (c.move || [1, 1, 1]).map((n, i) => (half && i ? Math.ceil(n / 2) : n));
    const far = gap(c.pos, pos);
    if (!far) return null;
    if (engaged(c) && far <= fight) return { n: '이탈', far, text: '이탈하며 전투이동력만큼. 능동판정 주사위 −1' };
    if (far <= step) return { n: '간이이동', far, text: '행동을 쓰지 않아요' };
    if (far <= fight) return { n: '전투이동', far, text: '이 뒤로 사격 · 마법은 못 써요' };
    if (far <= run && (c.pos.x === pos.x || c.pos.y === pos.y)) return { n: '전력이동', far, text: '곧게만. 능동판정 주사위 −1' };
    return null;
  }
  const BAND = { 간이이동: 'step', 전투이동: 'fight', 전력이동: 'run', 이탈: 'leave' };
  function cellHtml(pos, c) {
    const kind = c && !holderOf(pos) && !isRock(pos) ? moveKind(c, pos) : null;
    const aim = VIEW.aim && charOf(VIEW.aim.by);
    const range = aim && aim.pos && VIEW.aim.range && gap(aim.pos, pos) <= VIEW.aim.range.n ? 'reach' : '';
    return `<button type="button" class="kgr-cell ${isRock(pos) ? 'rock' : ''} ${kind ? 'go ' + BAND[kind.n] : ''} ${range}" ${act('cell', pos.x, pos.y)} ${kind ? `title="${kind.n} ${kind.far}마스 — ${kind.text}"` : ''} aria-label="${cellName(pos)}"></button>`;
  }
  const inRange = (aim, from, to) => !aim.range || aim.range.all || (from.pos && to.pos && gap(from.pos, to.pos) <= (aim.range.n || 99));
  function tokenHtml(c) {
    const { w, h } = mapOf();
    const aim = VIEW.aim;
    const from = aim && charOf(aim.by);
    const targeted = aim ? aim.to.includes(c.id) : !!((meta().act || {}).to || {})[c.id];
    const state = [
      c.foe ? 'foe' : '',
      c.down ? 'down' : '',
      meta().active === c.id ? 'now' : '',
      (handOwner() || {}).id === c.id ? 'on' : '',
      targeted ? 'target' : '',
      aim && from && c.id !== aim.by ? (inRange(aim, from, c) ? 'can' : 'far') : ''
    ].join(' ');
    const face = Object.assign({}, c, { hp: hpOf(c), mark: markOf(c) }, known(c) ? {} : { markMax: 0 });
    const conds = (c.cond || []).map(one => `<i class="${(X().CONDITIONS[one.n] || {}).good ? 'good' : ''}">${esc(one.n.slice(0, 1))}</i>`).join('');
    return `<button type="button" class="kgr-tk ${state}" style="left:${((c.pos.x + 0.5) / w) * 100}%;top:${((c.pos.y + 0.5) / h) * 100}%" ${act('token', c.id)} title="${esc(c.name)}">${ART().ring(face)}<span>${esc(c.name)}</span>${conds ? `<em>${conds}</em>` : ''}</button>`;
  }
  /* 겨루는 공격이 있으면 쏜 쪽에서 맞는 쪽으로 빛줄기를 긋는다 */
  function beamHtml() {
    const now = meta().act;
    const from = now && charOf(now.by);
    if (!from || !from.pos) return '';
    const { w, h } = mapOf();
    const point = pos => [((pos.x + 0.5) / w) * 100, ((pos.y + 0.5) / h) * 100];
    const [x, y] = point(from.pos);
    const lines = Object.keys(now.to)
      .map(charOf)
      .filter(c => c && c.pos && c.id !== from.id)
      .map(c => {
        const [tx, ty] = point(c.pos);
        return `<line x1="${x}" y1="${y}" x2="${tx}" y2="${ty}"/>`;
      })
      .join('');
    return `<svg class="kgr-beam k-${now.kind}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>`;
  }
  function mapHtml() {
    const map = mapOf();
    const mover = handOwner();
    const walker = !VIEW.aim && !VIEW.rocks && mover && mover.pos && !mover.down && canEdit(mover.id) && meta().turn ? mover : null;
    const cells = Array.from({ length: map.w * map.h }, (unused, i) => cellHtml({ x: i % map.w, y: Math.floor(i / map.w) }, walker)).join('');
    const bg = map.bg ? `<i class="kgr-bg" style="background-image:url('${ART().cssu(map.bg)}')"></i>` : ART().seal('엘리멘탈 어뎁트', 'kgr-floor');
    const cols = Array.from({ length: map.w }, (unused, i) => `<span>${i + 1}</span>`).join('');
    const rows = Array.from({ length: map.h }, (unused, i) => `<span>${String.fromCharCode(65 + i)}</span>`).join('');
    return `<div class="kgr-map ${map.bg ? 'hasbg' : ''} ${VIEW.rocks ? 'rocks' : ''}" style="--w:${map.w};--h:${map.h}"><div class="kgr-cols">${cols}</div><div class="kgr-rows">${rows}</div><div class="kgr-board">${bg}<div class="kgr-grid">${cells}</div>${beamHtml()}${chars().filter(fighting).map(tokenHtml).join('')}</div></div>`;
  }

  /* ----- 누르기 ----- */
  function clickCell(x, y) {
    const pos = { x: +x, y: +y };
    if (VIEW.rocks) return A().set(at('map', 'rocks', `${pos.x}_${pos.y}`), isRock(pos) ? null : 1);
    const c = handOwner();
    if (VIEW.aim || !c || !c.pos || !canEdit(c.id) || isRock(pos)) return;
    const kind = moveKind(c, pos);
    /* GM 은 어디로든 옮길 수 있다(강제이동 · 배치). PL 은 이동력 안에서만 */
    if (!kind && !isGm()) return A().toast('이동력이 닿지 않는 마스예요');
    A().setMany([
      [path(c.id, 'pos'), pos],
      [path(c.id, 'moved'), kind ? kind.n : null]
    ]);
    if (meta().turn) log(`${c.name} — ${cellName(c.pos)} → ${cellName(pos)} ${kind ? `${kind.n} ${kind.far}마스` : '옮김'}`);
  }
  function clickToken(id) {
    if (VIEW.aim) return toggleTarget(id);
    VIEW.pick = VIEW.pick === id ? '' : id;
    draw();
  }
  function openMap() {
    const map = mapOf();
    const modal = A().openModal(
      `<div class="kgr-win"><h3>전투지대</h3><div class="kgr-form"><label><small>가로</small><input type="number" min="6" max="20" value="${map.w}" data-k="w"></label><label><small>세로</small><input type="number" min="4" max="14" value="${map.h}" data-k="h"></label><label class="wide"><small>배경 그림 주소</small><input type="text" value="${esc(map.bg || '')}" data-k="bg" placeholder="비우면 영문 바닥"></label></div><div class="kgr-foot"><label class="btn ghost">배경 그림 올리기<input type="file" accept="image/*" hidden data-file></label><button class="btn ghost" data-rock>장애물 놓기</button><span class="kgr-sp"></span><button class="btn ghost" data-x>닫기</button><button class="btn pri" data-go>바꾸기</button></div></div>`
    );
    const field = key => modal.querySelector(`[data-k="${key}"]`);
    modal.querySelector('[data-file]').onchange = async e => {
      try {
        A().toast('배경을 올리는 중이에요…');
        field('bg').value = await S().uploadImage(`rooms/${A().ST.room}/kgmap`, e.target.files[0]);
        A().toast('올렸어요. 「바꾸기」를 누르면 깔려요');
      } catch (error) {
        A().toast('배경을 못 올렸어요: ' + error.message);
      }
    };
    modal.querySelector('[data-rock]').onclick = () => {
      VIEW.rocks = true;
      A().closeModal();
      draw();
    };
    modal.querySelector('[data-go]').onclick = () => {
      const next = {
        w: clamp(+field('w').value || 12, 6, 20),
        h: clamp(+field('h').value || 8, 4, 14),
        bg: field('bg').value.trim(),
        rocks: map.rocks || {}
      };
      /* 판이 줄면 밖으로 나간 사람을 안으로 당긴다 */
      const pulled = chars()
        .filter(c => c.pos && (c.pos.x >= next.w || c.pos.y >= next.h))
        .map(c => [path(c.id, 'pos'), { x: Math.min(c.pos.x, next.w - 1), y: Math.min(c.pos.y, next.h - 1) }]);
      A().setMany([[at('map'), next], ...pulled]);
      A().closeModal();
    };
  }

