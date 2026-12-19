  /* ── 조각 10_sum.js — 참전 줄 · 한 장 요약 ── */
  /* 12-01 15:16 망령 「참전 인원의 상태를 플롯 아래쪽에 가로 1렬로 … UI도 좀 더 꾸며」 → 15:30 「요약은 아래쪽 카드가 아니라 왼쪽 자기 정보를 보는 용도 · 아래는 끝까지 공간을 쓰게 해서 정보를 더」:
     참전 줄 = 닌자마다 패(얼굴 · 이름 · 속도 · 생명력 여섯 칸 · 상태이상 이름 · 맺은 감정). 화면 너비를 다 쓴다. 내가 다루는 닌자의 패를 누르면 왼쪽 칸에 뜨고, 이미 떠 있는 패를 또 누르면 한 장 요약(15:55 망령 「본인 캐릭터는 클릭하면 한장 요약」) — 남의 패는 눌러도 아무 일 없음.
     그 닌자가 지금 눌러야 할 것(회피 · 사격전 분야 · 간파)이 있으면 패에 붉은 점. 한 장 요약은 왼쪽 칸의 「📜 한 장 요약」 — 내가 다루는 닌자만 */
  function miniHtml(c, nowId) {
    const able = canEdit(c.id);
    const state = c.dead
      ? '사망'
      : c.out
        ? '탈락'
        : phase() === 'plot'
          ? ready(c.id)
            ? '플롯 냄'
            : '플롯 중'
          : c.pos == null
            ? '대기'
            : `속도 ${c.pos}${c.acted ? ' · 행동 끝' : ''}`;
    const hens = (c.hencho || []).map(henChipHtml).join('');
    const feels = Object.entries(c.emo || {})
      .filter(([otherId]) => charOf(otherId))
      .map(([otherId, name]) => `<span class="sgb-emo">→ ${esc(charOf(otherId).name)} · ${esc(name)}</span>`)
      .join('');
    const urgent = able && panelHtml(c).includes('sgb-evade') ? '<i class="sgb-dot" title="눌러야 할 것이 있어요"></i>' : '';
    const head = `${faceHtml(c)}<span class="sgb-mininame"><b>${esc(c.name)}</b><small>${state}</small></span>${urgent}`;
    const main = able
      ? `<button type="button" class="sgb-minimain" ${c.id === nowId ? `data-sum="${esc(c.id)}" title="한 장 요약"` : `data-dock="${esc(c.id)}" title="왼쪽 칸에 띄워요"`}>${head}</button>`
      : `<div class="sgb-minimain">${head}</div>`;
    return `<div class="sgb-mini ${c.id === nowId ? 'on' : ''} ${c.out ? 'out' : ''} ${mine(c.id) ? 'mine' : ''} ${c.kind !== '닌자' ? 'npc' : ''}" ${able && c.id === nowId ? `data-cardsum="${esc(c.id)}"` : ''}>${main}${pipsHtml(c)}<div class="sgb-minilines">${hens}${feels}</div></div>`;
  }
  const sumBlock = (title, body) => (body ? `<h4 class="sgb-sumh">${title}</h4>${body}` : '');
  function sumCardHtml(kind, name, tag, metas, text, useButton, deco) {
    return `<div class="sgb-nin ${kind}" ${deco ? decoStyle(deco) : ''}><div class="sgb-ninhead">${deco ? decoLeadHtml(deco) : ''}<b>${esc(name || '')}</b>${deco ? decoSubHtml(deco) : ''}${tag ? `<span class="sgb-tag">${esc(tag)}</span>` : ''}${metas.filter(Boolean).map(metaHtml).join('')}${useButton ? `<span class="sgb-sp"></span>${useButton}` : ''}</div>${text ? `<div class="sgb-ninfx">${text}</div>` : ''}</div>`;
  }
  /* 한 장 요약은 내가 다루는 닌자만 연다(openSummary 가 막는다). 시트 자료도 서버가 내가 읽을 수 있는 문서만 준다(loadSheets) */
  /* 12-01 15:52 망령 「여기서 특기에 특기표를 보여줘야 하지 않을까 … 특기 / 인법+오의 / 배경은 탭을 따로」: 요약 아래쪽은 탭 셋(SUM_TABS) —
     특기 = 특기표(가진 특기 칠함 · 칸마다 목표값), 인법 · 오의, 배경. 사명은 탭 위에 늘 보인다 */
  const SUM_TABS = [
    ['skills', '특기'],
    ['arts', '인법 · 오의'],
    ['bg', '감정 · 배경']
  ];
  /* 12-01 16:38 망령 「배경탭은 감정/배경 합치자」: 맺은 · 받은 감정은 위 칸이 아니라 셋째 탭에 배경과 함께 */
  function sumSheetHtml(id, sheet, feels) {
    const useButton = tab =>
      `<button type="button" class="btn xs pri" data-act="${esc(id)}|${tab}" title="행동 창을 열어 상대 · 보정을 골라 써요">쓰기</button>`;
    const ninpoMetas = n => [`《${n.skill || '없음'}》`, `간격 ${n.range || '없음'}`, `코스트 ${n.cost || '없음'}`];
    const ninpo = (sheet.ninpo || [])
      .map(n => sumCardHtml(NINPO_KIND[n.type] || '', n.n, n.type, ninpoMetas(n), esc(n.fx || ''), useButton('ninpo')))
      .join('');
    const ougiMetas = o => [`《${o.skill || ''}》`, o.insight ? '간파 판정 필요' : ''];
    const ougi = (sheet.ougi || [])
      .map(o => sumCardHtml('ougi', `『${o.n}』`, o.fx, ougiMetas(o), ougiInfoHtml(o), useButton('ougi'), ougiDeco(o)))
      .join('');
    const background = (sheet.bg || []).map(b => sumCardHtml('', b.n, b.type, [], esc(b.fx || ''))).join('');
    const none = '<div class="sgb-note">읽을 수 있는 것이 없어요.</div>';
    const panes = { skills: skillTableHtml(id, ''), arts: ninpo + ougi || none, bg: sumBlock('감정', feels) + sumBlock('배경', background) || none };
    const mission = sheet.mission ? `<div class="sgb-ninfx pre">${esc(sheet.mission)}</div>` : '';
    const tabs = SUM_TABS.map(([key, label], i) => `<button type="button" class="${i ? '' : 'on'}" data-sumtab="${key}">${label}</button>`).join('');
    return `${sumBlock('사명', mission)}<div class="sgb-tabs sgb-sumtabs">${tabs}</div>${SUM_TABS.map(([key], i) => `<div class="sgb-pane" data-sumpane="${key}" ${i ? 'hidden' : ''}>${panes[key]}</div>`).join('')}`;
  }
  /* 12-01 16:42 망령 「감정 지우기는 아래쪽 카드에선 따로 필요 없지 싶고 대신 감정/배경 칸에서 감정의 종류 바꾸기는 있는 편이」:
     맺은 감정(→)은 요약의 「감정 · 배경」 탭에서 펼쳐 종류를 바꾸거나 지운다. 받은 감정(←)은 상대의 것이라 보기만 */
  function feelEditHtml(c, otherId, name) {
    const choices = EMOTIONS.map(pair =>
      pair
        .map(kind => `<button type="button" class="btn xs ${kind === name ? 'pri' : ''}" data-emoset="${esc(otherId)}|${kind}">${kind}</button>`)
        .join('')
    ).join('<i class="sgb-brk"></i>');
    return `<details class="sgb-emoedit"><summary class="sgb-emo">→ ${esc(charOf(otherId).name)} · ${esc(name)} <small>바꾸기</small></summary><div class="sgb-actline">${choices}<i class="sgb-brk"></i><button type="button" class="btn xs ghost" data-emoset="${esc(otherId)}|">감정 지우기</button></div></details>`;
  }
  /* 12-19 시노비 피드백 「감정을 추가하거나 바꾸는 건 세션노트에서만 … 웹툴에서도」: 판정 없이 감정을 바로 적는 칸 — 아직 감정이 없는 상대를 고르고 종류를 누른다(setFeel 과 같은 길).
     이미 맺은 감정은 위의 「바꾸기」로 */
  function feelAddHtml(c) {
    const others = chars().filter(t => t.id !== c.id && !(c.emo || {})[t.id]);
    if (!others.length) return '';
    const options = others.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
    const choices = EMOTIONS.map(pair =>
      pair.map(kind => `<button type="button" class="btn xs" data-emoadd="${kind}">${kind}</button>`).join('')
    ).join('<i class="sgb-brk"></i>');
    return `<details class="sgb-emoedit"><summary class="sgb-emo">＋ 감정 적기 <small>판정 없이</small></summary><div class="sgb-actline"><select data-emotarget>${options}</select><i class="sgb-brk"></i>${choices}</div></details>`;
  }
  /* 시트 인물란에만 있는 감정(이 방에 없는 인물) — 보기만, 고치는 곳은 세션 노트 */
  function sheetFeelsHtml(c) {
    const names = chars().map(t => t.name);
    return ((sheetOf(c.id) || {}).persons || [])
      .filter(p => p.emo && p.n && !names.includes(p.n))
      .map(p => `<span class="sgb-emo note" title="세션 노트 시트 인물란">→ ${esc(p.n)} · ${esc(p.emo)} <small>시트</small></span>`);
  }
  function sumFeelHtml(c) {
    const gave = Object.entries(c.emo || {})
      .filter(([otherId]) => charOf(otherId))
      .map(([otherId, name]) => feelEditHtml(c, otherId, name));
    const got = chars()
      .filter(t => t.id !== c.id && (t.emo || {})[c.id])
      .map(t => `<span class="sgb-emo from">← ${esc(t.name)} · ${esc(t.emo[c.id])}</span>`);
    const body = gave.concat(sheetFeelsHtml(c), got).join('') + feelAddHtml(c);
    return body ? `<div class="sgb-emos">${body}</div>` : '';
  }
  async function setFeel(id, otherId, kind) {
    const c = charOf(id);
    const was = (c.emo || {})[otherId] || '없음';
    await A().set(path(id, 'emo', otherId), kind || null);
    noteFeel(id, charOf(otherId).name, kind);
    A().sysLog(`${c.name} — ${charOf(otherId).name}에 대한 감정: ${was} → ${kind || '지움'}`, 'battle');
    openSummary(id, 'bg');
  }
  /* 12-19 시노비 피드백 「세션노트에서 감정 추가해도 웹툴에서 확인되지 않는」: 시트를 읽으면 인물란의 감정을 방의 맺은 감정(emo)에 맞춘다 — 인물 이름이 방의 닌자 이름과 같을 때만.
     웹툴에서 맺거나 바꾼 감정은 시트에도 적히므로(noteFeel) 시트와 다르면 노트에서 고친 것 — 시트를 따른다. 시트 칸이 비어 있으면 방의 감정을 지우지 않는다. 고칠 수 있는 닌자만 */
  function feelsFromSheets() {
    return chars()
      .filter(c => canEdit(c.id))
      .flatMap(c =>
        ((sheetOf(c.id) || {}).persons || [])
          .map(p => [p, p.emo && chars().find(t => t.id !== c.id && t.name === (p.n || '').trim())])
          .filter(([p, other]) => other && (c.emo || {})[other.id] !== p.emo)
          .map(([p, other]) => [path(c.id, 'emo', other.id), p.emo])
      );
  }
  async function syncFeels() {
    const ops = feelsFromSheets();
    if (!ops.length) return;
    await A().setMany(ops);
    A().toast(`세션 노트 시트의 감정 ${ops.length}개를 받았어요`);
  }
  /* 12-01 16:42 망령 (요약 그림) 「여기서 회복 기능이나 소지품 소모도 있긴 해야 할듯」 · 16:43 「여기서도 인법 쓸 수 있게」:
     요약 머리 아래에 상태 패널(panelHtml — 생명력 칸 · 상태이상 · 소지품)을 그대로 두고, 인법 · 오의 카드마다 「쓰기」(행동 창을 그 탭으로 연다).
     단추는 플롯 화면과 같은 onClick 이 처리하고, 요약이 그대로 떠 있으면 바뀐 값으로 다시 그린다 */
  function openSummary(id, tabKey) {
    if (!canEdit(id)) return;
    const c = charOf(id);
    const sheet = sheetOf(id) || {};
    const head = [sheet.school, sheet.sub, sheet.rank, sheet.cover, sheet.belief].filter(Boolean).map(metaHtml).join('');
    const face = `<span class="sgb-sumface" style="${c.image ? `background-image:url('${cssu(c.image)}')` : ''}">${c.image ? '' : esc(initialOf(c))}</span>`;
    const modal = A().openModal(
      `<div class="sgb-sum"><div class="sgb-sumhead">${face}<div><h2>${esc(c.name)}</h2><div class="sgb-ninhead">${head}</div></div><span class="sgb-sp"></span><button class="btn ghost" data-x>닫기</button></div>${panelHtml(c)}${infoHtml(c)}${sumSheetHtml(id, sheet, sumFeelHtml(c))}</div>`
    );
    const showTab = key => {
      modal.querySelectorAll('[data-sumtab]').forEach(b => b.classList.toggle('on', b.dataset.sumtab === key));
      modal.querySelectorAll('[data-sumpane]').forEach(pane => (pane.hidden = pane.dataset.sumpane !== key));
    };
    let tabNow = tabKey || SUM_TABS[0][0];
    showTab(tabNow);
    if (!tabKey) refreshSummary(id, modal, () => tabNow);
    modal.addEventListener('click', e => {
      const feel = e.target.closest('[data-emoset]');
      if (feel) return setFeel(id, ...feel.dataset.emoset.split('|'));
      const add = e.target.closest('[data-emoadd]');
      if (add) return setFeel(id, modal.querySelector('[data-emotarget]').value, add.dataset.emoadd);
      const tab = e.target.closest('[data-sumtab]');
      if (tab) return showTab((tabNow = tab.dataset.sumtab));
      if (!e.target.closest('button') || e.target.closest('[data-x]')) return;
      onClick(e);
      setTimeout(() => modal.isConnected && modal.querySelector('.sgb-sum') && openSummary(id, tabNow), 400);
    });
  }
  /* 12-19 시노비 피드백: 한 장 요약을 열 때 시트를 다시 읽는다 — 노트에서 고친 감정 · 인물란이 페이지를 새로 열지 않아도 보이게. 바뀐 것이 있을 때만 다시 그린다 */
  async function refreshSummary(id, modal, tabOf) {
    const before = JSON.stringify([sheetOf(id), charOf(id).emo]);
    await loadSheets(true);
    const after = JSON.stringify([sheetOf(id), (charOf(id) || {}).emo]);
    if (before !== after && modal.isConnected && modal.querySelector('.sgb-sum')) openSummary(id, tabOf());
  }
