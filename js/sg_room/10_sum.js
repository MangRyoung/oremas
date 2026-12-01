  /* ── 조각 10_sum.js — 참전 줄 · 한 장 요약 ── */
  /* 12-01 15:16 망령 「참전 인원의 상태를 플롯 아래쪽에 가로 1렬로 … 클릭해서 한장 요약도 볼 수 있도록 하고 UI도 좀 더 꾸며」:
     참전 줄 = 닌자마다 작은 패(얼굴 · 이름 · 속도 · 생명력 여섯 칸 · 변조 그림). 내가 다루는 닌자의 패를 누르면 왼쪽 칸에 뜨고, 📜 는 한 장 요약.
     남의 패는 누르면 바로 한 장 요약. 그 닌자가 지금 눌러야 할 것(회피 · 사격전 분야 · 간파)이 있으면 패에 붉은 점 */
  function miniHtml(c, nowId) {
    const able = canEdit(c.id);
    const state = c.out ? '탈락' : phase() === 'plot' ? (ready(c.id) ? '플롯 냄' : '플롯 중') : c.pos == null ? '대기' : `속도 ${c.pos}`;
    const hens = (c.hencho || []).map(h => `<i title="${esc(h)}">${henOf(h).icon || '◆'}</i>`).join('');
    const urgent = able && panelHtml(c).includes('sgb-evade') ? '<i class="sgb-dot" title="눌러야 할 것이 있어요"></i>' : '';
    const pick = able ? `data-dock="${esc(c.id)}"` : `data-sum="${esc(c.id)}"`;
    return `<div class="sgb-mini ${c.id === nowId ? 'on' : ''} ${c.out ? 'out' : ''} ${mine(c.id) ? 'mine' : ''} ${c.kind !== '닌자' ? 'npc' : ''}"><button type="button" class="sgb-minimain" ${pick} title="${able ? '왼쪽 칸에 띄워요' : '한 장 요약'}">${faceHtml(c)}<span class="sgb-mininame"><b>${esc(c.name)}</b><small>${state}</small></span>${urgent}</button>${pipsHtml(c)}<div class="sgb-minifoot"><span class="sgb-minihen">${hens}</span><button type="button" class="sgb-minisum" data-sum="${esc(c.id)}" title="한 장 요약">📜 요약</button></div></div>`;
  }
  const sumBlock = (title, body) => (body ? `<h4 class="sgb-sumh">${title}</h4>${body}` : '');
  function sumCardHtml(kind, name, tag, metas, text) {
    return `<div class="sgb-nin ${kind}"><div class="sgb-ninhead"><b>${esc(name || '')}</b>${tag ? `<span class="sgb-tag">${esc(tag)}</span>` : ''}${metas.filter(Boolean).map(metaHtml).join('')}</div>${text ? `<div class="sgb-ninfx">${text}</div>` : ''}</div>`;
  }
  /* 시트 쪽은 내가 읽을 수 있는 만큼만 온다(남의 닌자는 공개 칸만 — loadSheets) */
  function sumSheetHtml(sheet) {
    const skills = Array.isArray(sheet.skills) ? sheet.skills : Object.keys(sheet.skills || {}).filter(k => sheet.skills[k]);
    const ninpoMetas = n => [`《${n.skill || '없음'}》`, `간격 ${n.range || '없음'}`, `코스트 ${n.cost || '없음'}`];
    const ninpo = (sheet.ninpo || []).map(n => sumCardHtml(n.type === '공격' ? 'attack' : '', n.n, n.type, ninpoMetas(n), esc(n.fx || ''))).join('');
    const ougiMetas = o => [`《${o.skill || ''}》`, o.insight ? '간파 판정 필요' : ''];
    const ougi = (sheet.ougi || []).map(o => sumCardHtml('ougi', `『${o.n}』`, o.fx, ougiMetas(o), ougiInfoHtml(o))).join('');
    const background = (sheet.bg || []).map(b => sumCardHtml('', b.n, b.type, [], esc(b.fx || ''))).join('');
    const mission = sheet.mission ? `<div class="sgb-ninfx pre">${esc(sheet.mission)}</div>` : '';
    const skillChips = skills.length ? `<div class="sgb-ninhead">${skills.map(metaHtml).join('')}</div>` : '';
    return `${sumBlock('사명', mission)}${sumBlock('특기', skillChips)}${sumBlock('인법', ninpo)}${sumBlock('오의', ougi)}${sumBlock('배경', background)}`;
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
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const head = [sheet.school, sheet.sub, sheet.rank, sheet.cover, sheet.belief].filter(Boolean).map(metaHtml).join('');
    const hens = (c.hencho || [])
      .map(h => `<span class="sgb-meta" title="${esc(henOf(h).fx || '')}">${henOf(h).icon || ''} ${esc(h)}</span>`)
      .join('');
    const face = `<span class="sgb-sumface" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}">${c.image ? '' : esc((c.name || '').slice(0, 1))}</span>`;
    A().openModal(
      `<div class="sgb-sum"><div class="sgb-sumhead">${face}<div><h2>${esc(c.name)}</h2><div class="sgb-ninhead">${head}${hens}</div>${pipsHtml(c)}</div><span class="sgb-sp"></span><button class="btn ghost" data-x>닫기</button></div>${sumBlock('감정', sumFeelHtml(c))}${infoHtml(c)}${sumSheetHtml(sheet)}</div>`
    );
  }
