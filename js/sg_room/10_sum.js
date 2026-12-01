  /* ── 조각 10_sum.js — 참전 줄 · 한 장 요약 ── */
  /* 12-01 15:16 망령 「참전 인원의 상태를 플롯 아래쪽에 가로 1렬로 … UI도 좀 더 꾸며」 → 15:30 「요약은 아래쪽 카드가 아니라 왼쪽 자기 정보를 보는 용도 · 아래는 끝까지 공간을 쓰게 해서 정보를 더」:
     참전 줄 = 닌자마다 패(얼굴 · 이름 · 속도 · 생명력 여섯 칸 · 변조 이름 · 맺은 감정). 화면 너비를 다 쓴다. 내가 다루는 닌자의 패를 누르면 왼쪽 칸에 뜨고, 이미 떠 있는 패를 또 누르면 한 장 요약(15:55 망령 「본인 캐릭터는 클릭하면 한장 요약」) — 남의 패는 눌러도 아무 일 없음.
     그 닌자가 지금 눌러야 할 것(회피 · 사격전 분야 · 간파)이 있으면 패에 붉은 점. 한 장 요약은 왼쪽 칸의 「📜 한 장 요약」 — 내가 다루는 닌자만 */
  function miniHtml(c, nowId) {
    const able = canEdit(c.id);
    const state = c.out ? '탈락' : phase() === 'plot' ? (ready(c.id) ? '플롯 냄' : '플롯 중') : c.pos == null ? '대기' : `속도 ${c.pos}`;
    const hens = (c.hencho || [])
      .map(h => `<span class="sgb-meta" title="${esc(henOf(h).fx || '')}">${henOf(h).icon || ''} ${esc(h)}</span>`)
      .join('');
    const feels = Object.entries(c.emo || {})
      .filter(([otherId]) => charOf(otherId))
      .map(([otherId, name]) => `<span class="sgb-emo">→ ${esc(charOf(otherId).name)} · ${esc(name)}</span>`)
      .join('');
    const urgent = able && panelHtml(c).includes('sgb-evade') ? '<i class="sgb-dot" title="눌러야 할 것이 있어요"></i>' : '';
    const head = `${faceHtml(c)}<span class="sgb-mininame"><b>${esc(c.name)}</b><small>${state}</small></span>${urgent}`;
    const main = able
      ? `<button type="button" class="sgb-minimain" ${c.id === nowId ? `data-sum="${esc(c.id)}" title="한 장 요약"` : `data-dock="${esc(c.id)}" title="왼쪽 칸에 띄워요"`}>${head}</button>`
      : `<div class="sgb-minimain">${head}</div>`;
    return `<div class="sgb-mini ${c.id === nowId ? 'on' : ''} ${c.out ? 'out' : ''} ${mine(c.id) ? 'mine' : ''} ${c.kind !== '닌자' ? 'npc' : ''}">${main}${pipsHtml(c)}<div class="sgb-minilines">${hens}${feels}</div></div>`;
  }
  const sumBlock = (title, body) => (body ? `<h4 class="sgb-sumh">${title}</h4>${body}` : '');
  function sumCardHtml(kind, name, tag, metas, text) {
    return `<div class="sgb-nin ${kind}"><div class="sgb-ninhead"><b>${esc(name || '')}</b>${tag ? `<span class="sgb-tag">${esc(tag)}</span>` : ''}${metas.filter(Boolean).map(metaHtml).join('')}</div>${text ? `<div class="sgb-ninfx">${text}</div>` : ''}</div>`;
  }
  /* 한 장 요약은 내가 다루는 닌자만 연다(openSummary 가 막는다). 시트 자료도 서버가 내가 읽을 수 있는 문서만 준다(loadSheets) */
  /* 12-01 15:52 망령 「여기서 특기에 특기표를 보여줘야 하지 않을까 … 특기 / 인법+오의 / 배경은 탭을 따로」: 요약 아래쪽은 탭 셋(SUM_TABS) —
     특기 = 특기표(가진 특기 칠함 · 칸마다 목표값), 인법 · 오의, 배경. 사명은 탭 위에 늘 보인다 */
  const SUM_TABS = [
    ['skills', '특기'],
    ['arts', '인법 · 오의'],
    ['bg', '배경']
  ];
  function sumSheetHtml(id, sheet) {
    const ninpoMetas = n => [`《${n.skill || '없음'}》`, `간격 ${n.range || '없음'}`, `코스트 ${n.cost || '없음'}`];
    const ninpo = (sheet.ninpo || []).map(n => sumCardHtml(n.type === '공격' ? 'attack' : '', n.n, n.type, ninpoMetas(n), esc(n.fx || ''))).join('');
    const ougiMetas = o => [`《${o.skill || ''}》`, o.insight ? '간파 판정 필요' : ''];
    const ougi = (sheet.ougi || []).map(o => sumCardHtml('ougi', `『${o.n}』`, o.fx, ougiMetas(o), ougiInfoHtml(o))).join('');
    const background = (sheet.bg || []).map(b => sumCardHtml('', b.n, b.type, [], esc(b.fx || ''))).join('');
    const none = '<div class="sgb-note">읽을 수 있는 것이 없어요.</div>';
    const panes = { skills: skillTableHtml(id, ''), arts: ninpo + ougi || none, bg: background || none };
    const mission = sheet.mission ? `<div class="sgb-ninfx pre">${esc(sheet.mission)}</div>` : '';
    const tabs = SUM_TABS.map(([key, label], i) => `<button type="button" class="${i ? '' : 'on'}" data-sumtab="${key}">${label}</button>`).join('');
    return `${sumBlock('사명', mission)}<div class="sgb-tabs sgb-sumtabs">${tabs}</div>${SUM_TABS.map(([key], i) => `<div class="sgb-pane" data-sumpane="${key}" ${i ? 'hidden' : ''}>${panes[key]}</div>`).join('')}`;
  }
  function sumFeelHtml(c) {
    const gave = Object.entries(c.emo || {})
      .filter(([otherId]) => charOf(otherId))
      .map(([otherId, name]) => `<span class="sgb-emo">→ ${esc(charOf(otherId).name)} · ${esc(name)}</span>`);
    const got = chars()
      .filter(t => t.id !== c.id && (t.emo || {})[c.id])
      .map(t => `<span class="sgb-emo from">← ${esc(t.name)} · ${esc(t.emo[c.id])}</span>`);
    return gave.concat(got).length ? `<div class="sgb-emos">${gave.concat(got).join('')}</div>` : '';
  }
  function openSummary(id) {
    if (!canEdit(id)) return;
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const head = [sheet.school, sheet.sub, sheet.rank, sheet.cover, sheet.belief].filter(Boolean).map(metaHtml).join('');
    const hens = (c.hencho || [])
      .map(h => `<span class="sgb-meta" title="${esc(henOf(h).fx || '')}">${henOf(h).icon || ''} ${esc(h)}</span>`)
      .join('');
    const face = `<span class="sgb-sumface" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}">${c.image ? '' : esc((c.name || '').slice(0, 1))}</span>`;
    const modal = A().openModal(
      `<div class="sgb-sum"><div class="sgb-sumhead">${face}<div><h2>${esc(c.name)}</h2><div class="sgb-ninhead">${head}${hens}</div>${pipsHtml(c)}</div><span class="sgb-sp"></span><button class="btn ghost" data-x>닫기</button></div>${sumBlock('감정', sumFeelHtml(c))}${infoHtml(c)}${sumSheetHtml(id, sheet)}</div>`
    );
    modal.addEventListener('click', e => {
      const tab = e.target.closest('[data-sumtab]');
      if (!tab) return;
      modal.querySelectorAll('[data-sumtab]').forEach(b => b.classList.toggle('on', b === tab));
      modal.querySelectorAll('[data-sumpane]').forEach(pane => (pane.hidden = pane.dataset.sumpane !== tab.dataset.sumtab));
    });
  }
