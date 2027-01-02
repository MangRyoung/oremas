  /* ── 조각 11_scene.js — RP 화면의 씬 띠 · 사람 카드 ── */
  let RP_BAR = null;
  let RP_CARDS = null;
  const scene = () => meta().scene || {};
  function sceneBarHtml() {
    const { n, title } = scene();
    const here = scene().in || {};
    const pcs = chars().filter(c => !c.foe);
    const faces = pcs
      .map(
        c =>
          `<button type="button" class="kgr-here ${here[c.id] ? 'on' : ''}" ${isGm() ? act('sceneput', c.id) : 'disabled'} title="${esc(c.name)} — ${here[c.id] ? '등장' : '미등장'}${isGm() ? ' (누르면 바꿔요)' : ''}">${ART().ring(Object.assign({}, c, { hp: hpOf(c), markMax: 0 }))}</button>`
      )
      .join('');
    const me = charOf(A().ST.seat);
    const mineBtns =
      me && n && !me.foe ? (here[me.id] ? button('퇴장', ['leave', me.id], 'btn sm ghost') : button('등장판정', ['enter', me.id], 'btn sm pri')) : '';
    const gm = isGm()
      ? `${button(n ? '다음 씬' : '첫 씬 열기', ['scene'], 'btn sm pri')}${button('법칙장해', ['law'], 'btn sm ghost')}${button('불러오기', ['load'], 'btn sm ghost')}${button('정산', ['settle-all'], 'btn sm ghost')}`
      : '';
    return `<div class="kgr-scenen"><small>씬</small><b>${n || '–'}</b></div><strong>${esc(title || (n ? '' : '아직 씬을 열지 않았어요'))}</strong><div class="kgr-heres">${faces}</div><span class="kgr-sp"></span>${mineBtns}${gm}`;
  }
  /* RP 에서는 내 카드(GM 은 PC 모두)를 가로로 */
  function rpCardHtml(c) {
    const face = Object.assign({}, c, { hp: hpOf(c), mark: markOf(c) });
    return `<article class="kgr-rpcard ${c.down ? 'down' : ''}">${ART().ring(face)}<div><header><b>${esc(c.name)}</b>${vitals(c)}</header>${bankBar(c)}<div class="kgr-hb">${button('판정', ['judge', c.id], 'btn xs pri')}${button('영문연소', ['burn', c.id], 'btn xs')}${button(`감정 ${feelsOf(c).length}`, ['feel', c.id], 'btn xs')}${button('⋯', ['menu', c.id], 'btn xs ghost', '생명력 · 상태')}</div></div>${trayHtml(c)}</article>`;
  }
  function drawRp() {
    if (!isReady()) return;
    if (RP_BAR && RP_BAR.isConnected) RP_BAR.innerHTML = `<div class="kgr-scenebar">${sceneBarHtml()}</div>${meta().turn ? '' : lawHtml()}`;
    if (!RP_CARDS || !RP_CARDS.isConnected) return;
    const list = chars().filter(c => !c.foe && canEdit(c.id));
    RP_CARDS.innerHTML = list.map(rpCardHtml).join('');
  }
  /* 띠 · 카드 줄 자리: 이미 있으면 그대로 쓰고, 없으면 만들어 누르기를 단다 */
  function rpSlot(parent, className, place) {
    let slot = parent.querySelector(`:scope > .${className}`);
    if (!slot) {
      slot = document.createElement('div');
      slot.className = `${className} sys-rp`;
      slot.addEventListener('click', onClick);
      place(slot);
    }
    return slot;
  }
  function rpBar(el) {
    RP_BAR = rpSlot(el, 'kgr-rpbar', slot => el.prepend(slot));
    const under = el.querySelector('#rpu_me');
    if (under) RP_CARDS = rpSlot(under.parentElement, 'kgr-rpcards', slot => under.before(slot));
    boot().then(drawRp);
    drawRp();
  }

  /* ----- 씬 진행 ----- */
  function openScene() {
    const { n } = scene();
    const pcs = chars().filter(c => !c.foe);
    const faces = pcs
      .map(
        c =>
          `<label class="kgr-load"><input type="checkbox" value="${esc(c.id)}" ${(scene().in || {})[c.id] ? 'checked' : ''}>${ART().ring(Object.assign({}, c, { hp: hpOf(c), markMax: 0 }))}<span><b>${esc(c.name)}</b></span></label>`
      )
      .join('');
    const modal = A().openModal(
      `<div class="kgr-win"><h3>${n ? `씬 ${n} 닫고 다음 씬` : '첫 씬'}</h3><div class="kgr-form"><label class="wide"><small>씬 이름</small><input type="text" data-title placeholder="예: 오프닝 · 폐신사의 밤"></label></div><section><small>처음부터 나오는 사람 <i>나머지는 등장판정(행운 8)으로 들어와요</i></small><div class="kgr-loads">${faces}</div></section>${n ? '<p class="kgr-hint">나왔던 사람은 쓴 영력이 돌아오고, 나오지 않았던 사람은 소휴식이나 매매를 할 수 있어요.</p>' : ''}<div class="kgr-foot"><button class="btn ghost" data-x>닫기</button><button class="btn pri" data-go>씬 열기</button></div></div>`
    );
    modal.querySelector('[data-go]').onclick = () => {
      const here = Object.fromEntries([...modal.querySelectorAll('.kgr-load input:checked')].map(box => [box.value, true]));
      nextScene(modal.querySelector('[data-title]').value.trim(), here);
      A().closeModal();
    };
  }
  function nextScene(title, here) {
    const { n = 0 } = scene();
    const was = scene().in || {};
    const pcs = chars().filter(c => !c.foe);
    const ops = pcs.flatMap(c => [...(was[c.id] ? refillOps(c) : []), [path(c.id, 'uses'), dropUses(c, ['씬', '턴'])]]);
    A().setMany([...ops, [at('scene'), { n: n + 1, title, in: here }]]);
    const rested = pcs.filter(c => n && !was[c.id]).map(c => c.name);
    log(
      `씬 ${n + 1}${title ? ` 「${title}」` : ''}${rested.length ? `\n지난 씬에 없던 ${rested.join(', ')} — 소휴식이나 매매를 할 수 있어요` : ''}`,
      { t: 'scene', n: n + 1, title, who: pcs.filter(c => here[c.id]).map(c => c.name) }
    );
  }
  /* 등장판정: 행운 8. 그 씬에 감정을 맺은 사람이 있으면 +2 */
  function enterScene(id) {
    const c = charOf(id);
    const here = chars().filter(o => (scene().in || {})[o.id]);
    const bond = feelsOf(c).some(one => here.some(o => o.name === one.who));
    openJudge(id, { key: 's:행운', label: '등장판정', goal: 8, mod: bond ? 2 : 0, tag: 'enter' });
  }

