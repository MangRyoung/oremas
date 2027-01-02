/* 채팅에 남는 던전 줄 · 휴식 줄을 카드로 — 01-03 망령 「이동 경계도 회복 관련 UI도 싹 개선하고」
   line(d) = 던전 탐색 줄(이동 · 경계도 · 그 밖의 알림), rest(d) = 【휴식】 한 장. 그릴 수 없는 줄이면 '' 를 돌려주고 app 이 예전 모양으로 그린다.
   글(data.t)은 예전 모양 그대로라 이미 남은 줄 · 저장한 로그도 읽힌다. 새 줄은 그림에 쓸 자료를 같이 들고 온다:
     data.trip = {ic 방 기호, c 방 빛깔, ty 방 종류, first 처음 온 방} (dungeon_ui notice) · data.rest = skill_ui applyRest 가 남긴 것. 모양은 css/trip_log.css */
window.OM_TRIPLOG = (() => {
  const A = () => window.OM_APP;
  const S = () => A().ST.state || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cssUrl = u => String(u || '').replace(/[\s"'()\\<>]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase());
  const color = c => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : '');
  function face(name, img, cls) {
    const src = A().portraitOf(name, img);
    return `<i class="tl-face${cls ? ' ' + cls : ''}"${src ? ` style="background-image:url('${cssUrl(src)}')"` : ''}>${src ? '' : esc([...String(name || '?')][0])}</i>`;
  }

  /* ---------- 던전 줄 ---------- */
  const HEAD_RE = /^\[([^\]\n]+)\]\s*([\s\S]+)$/;
  const MOVE_RE = /^▶\s*(.+?)(?:으로|로) 이동$/;
  const ALERT_RE = /^(⚠ 들켰다!\s*)?경계도 ([+−-])(\d+)(?:\s*\((.+)\))?\s*→\s*(\d+)%$/;
  const ICON_RE = /^(\p{Extended_Pictographic}|[⛩✦◆▶↶])\uFE0F?\s*/u;
  /* 던전 이름이 앞에 안 붙는 알림 (들어감 · 나옴 · 돌아옴 · 단서) */
  const LOOSE_RE = /^(?:⚔ 던전 진입 —|🏠 던전에서 나왔다|⛩ .+ 돌아왔다|🔍 단서 —|【4식 · 6령】 던전 진입)/u;
  const box = (cls, c, icon, body) =>
    `<div class="tl ${cls}"${color(c) ? ` style="--tl:${color(c)}"` : ''}><i class="tl-ic">${icon}</i><div class="tl-b">${body}</div></div>`;
  const small = list => {
    const words = list.filter(Boolean);
    return words.length ? `<small>${words.map(esc).join(' · ')}</small>` : '';
  };
  function moveCard(where, room, trip) {
    return box(
      'move',
      trip.c,
      esc(trip.ic || '▶'),
      `<span class="tl-k">이동</span><b>${esc(room)}</b>${small([where, trip.ty, trip.first ? '처음 온 방' : ''])}`
    );
  }
  /* 그 던전의 단계 표 (이름으로 찾는다 — 없으면 방의 기본 표) */
  function levels(where) {
    const dg = S().dg || {};
    const d = Object.values(dg.list || {}).find(x => x && x.n === where) || {};
    return window.OM_ALRULE.of(dg.alr, d.alr).lv;
  }
  const levelAt = (lv, pct) => lv.reduce((found, x, i) => (pct >= x.from ? i : found), 0);
  function alertCard(where, found) {
    const [, spotted, sign, amount, why, now] = found;
    const after = +now;
    const up = sign === '+';
    const before = Math.max(0, Math.min(100, after + (up ? -amount : +amount)));
    const lv = levels(where);
    const at = levelAt(lv, after);
    const was = levelAt(lv, before);
    const lo = Math.min(before, after);
    const ticks = lv
      .slice(1, -1)
      .map(x => `<u style="left:${x.from}%"></u>`)
      .join('');
    const step = was === at ? esc(lv[at].name) : `${esc(lv[was].name)} → ${esc(lv[at].name)}`;
    return box(
      `alert ${up ? 'up' : 'down'}${was === at ? '' : ' cross'}`,
      window.OM_ALRULE.COLORS[at],
      `${after}<small>%</small>`,
      `<span class="tl-k">경계도</span><b>${up ? '▲' : '▼'} ${amount}</b><em>${step}</em>${small([spotted ? '야생에게 들켰다!' : '', why])}<span class="tl-g"><i style="width:${lo}%"></i><s style="left:${lo}%;width:${Math.abs(after - before)}%"></s>${ticks}</span>`
    );
  }
  function noteCard(where, text) {
    const icon = (text.match(ICON_RE) || [])[1];
    const [first, ...rest] = text.replace(ICON_RE, '').split('\n');
    const lines = rest.filter(l => l.trim()).map(l => `<p>${esc(l.trim())}</p>`);
    return box('note', '', esc(icon || '◇'), `${small([where])}<b>${esc(first)}</b>${lines.join('')}`);
  }
  function line(d) {
    const t = String(d.t || '').trim();
    const m = t.match(HEAD_RE);
    if (!m) return LOOSE_RE.test(t) ? noteCard('', t) : '';
    const [, where, text] = m;
    const moved = text.match(MOVE_RE);
    if (moved) return moveCard(where, moved[1], d.trip || {});
    const alert = window.OM_ALRULE && text.match(ALERT_RE);
    return alert ? alertCard(where.split(' · ')[0], alert) : noteCard(where, text);
  }

  /* ---------- 휴식 한 장 ---------- */
  /* 자료 없이 글만 남은 예전 줄: 「카렌: 암팰리스 HP +80 · 텔레실라 부활 · …」을 아는 만큼 읽는다 */
  const OLD_MON = [
    [/^(.+) HP \+(\d+)$/, m => ({ n: m[1], up: +m[2] })],
    [/^(.+) 부활$/, m => ({ n: m[1], rev: 1 })],
    [/^(.+) 「(.+)」 해제$/, m => ({ n: m[1], cure: m[2].split('」「') })]
  ];
  function oldRow(text, team) {
    const m = text.match(/^([^:]{1,30}): (.+)$/);
    const t = m && team.find(x => x.name === m[1]);
    if (!t) return null;
    const row = { n: t.name, img: t.image, mons: [], got: [] };
    for (const part of m[2].split(' · ')) {
      const inj = part.match(/^(건강|부상|중상|빈사) → (건강|부상|중상|빈사)$/);
      const hit = OLD_MON.map(([re, read]) => part.match(re) && read(part.match(re))).find(Boolean);
      if (inj) row.inj = inj.slice(1);
      else if (!hit) row.got.push(part);
      else {
        const same = row.mons.find(x => x.n === hit.n);
        if (same) Object.assign(same, hit);
        else
          row.mons.push(
            Object.assign({ cure: [], img: (Object.values((S().roster || {}).mons || {}).find(x => x.name === hit.n) || {}).image }, hit)
          );
      }
    }
    row.got = row.got.filter(x => x !== '변화 없음');
    return row;
  }
  function readOld(t) {
    const [head, ...lines] = t.split('\n');
    const [n, ...by] = head.replace(/^【휴식】\s*/, '').split(' · ');
    const team = Object.values((S().roster || {}).trainers || {});
    const out = { n, by: by.join(' · '), pick: [], rows: [], ord: [], more: [] };
    for (const l of lines.filter(Boolean)) {
      const row = oldRow(l, team);
      if (row) out.rows.push(row);
      else if (/^일행이 고른 것: /.test(l)) out.pick = l.replace(/^일행이 고른 것: /, '').split(' · ');
      else out.more.push(l);
    }
    return out;
  }
  const tag = (txt, cls) => `<em class="${cls || ''}">${esc(txt)}</em>`;
  function monHTML(x) {
    const pct = v => Math.round((Math.max(0, v) / x.mx) * 100);
    const up = x.up || (x.b > x.a ? x.b - x.a : 0);
    const bar = x.mx
      ? `<span class="tl-hp"><i style="width:${pct(x.a)}%"></i><s style="left:${pct(x.a)}%;width:${pct(x.b) - pct(x.a)}%"></s></span>`
      : '<span class="tl-hp none"></span>';
    const tags = [
      x.rev ? tag('부활', 'rev') : '',
      ...(x.cure || []).map(c => tag(c + ' 해제', 'cure')),
      x.item ? tag('「' + x.item + '」 다시 낌', 'item') : ''
    ].join('');
    return `<div class="tl-mon">${face(x.n, x.img, 'sm')}<div><span class="tl-mn"><b>${esc(x.n)}</b>${x.mx ? `<small>${x.b}/${x.mx}</small>` : ''}${up ? `<strong>+${up}</strong>` : ''}</span>${bar}${tags ? `<span class="tl-tags">${tags}</span>` : ''}</div></div>`;
  }
  function rowHTML(row) {
    const inj = row.inj ? `<em class="inj">${esc(row.inj[0])} → ${esc(row.inj[1])}</em>` : '';
    const got = row.got.map(x => `<p>${esc(x)}</p>`).join('');
    const none = !row.mons.length && !got && !inj ? '<p class="none">달라진 것 없음</p>' : '';
    return `<section><header>${face(row.n, row.img)}<b>${esc(row.n)}</b>${inj}</header>${row.mons.map(monHTML).join('')}${got}${none}</section>`;
  }
  const ordHTML = x =>
    `<div class="tl-ord"><b>${esc(x.k)}</b>${x.list.map(o => `<span><small>${esc(o.by)}</small>${esc(o.n)}<strong>+${+o.add}</strong></span>`).join('')}</div>`;
  function rest(d) {
    const t = String(d.t || '');
    if (!/^【휴식】/.test(t)) return '';
    const r = d.rest || readOld(t);
    const pick = r.pick.length ? `<div class="tl-pick"><small>함께 고른 것</small>${r.pick.map(x => tag(x)).join('')}</div>` : '';
    const more = [r.note, ...r.more].filter(Boolean).map(x => `<p>${esc(x)}</p>`);
    return `<div class="tl-rest"><div class="tl-top"><i>휴식</i><b>${esc(r.n)}</b>${small([r.by])}</div>${pick}<div class="tl-who">${r.rows.map(rowHTML).join('')}</div>${r.ord.map(ordHTML).join('')}${more.length ? `<div class="tl-more">${more.join('')}</div>` : ''}</div>`;
  }
  return { line, rest };
})();
