  /* ── 조각 11_events.js — render · 누르기 ── */
  function render(el) {
    if (!el.querySelector(':scope > .sgb')) {
      el.innerHTML = `<div class="sgb"><div class="sgb-bar"></div><div class="sgb-main"><div class="sgb-side"></div><div class="sgb-area"><div class="sgb-cols">${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<div class="sgb-col sgc${n}"><b>${n}</b></div>`).join('')}</div><div class="sgb-wait">플롯 전 대기</div></div></div><div class="sgb-plots"></div><div class="sgb-dock"></div></div>`;
      ROOT = el.querySelector('.sgb');
      ROOT.addEventListener('click', onClick);
      ROOT.addEventListener('change', onChange);
    }
    draw();
    loadMine();
    if (isGm()) loadSceneTables(false);
    if (!X())
      A()
        .ensure('sgdb')
        .then(draw, () => {});
  }

  /* ----- 누르기 ----- */
  function onClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const D = b.dataset;
    if (D.load != null) return openLoad();
    if (D.reveal != null) return reveal();
    if (D.next != null) return nextRound(false);
    if (D.cycle != null) return nextCycle();
    if (D.sceneend != null) return endScene();
    if (D.scenepick != null) return openScenePicker();
    if (D.dock) {
      ACT_VIEW.dockId = D.dock;
      return draw();
    }
    if (D.fieldpick != null) return openFieldPicker();
    if (D.cyclestep) return stepCycle(+D.cyclestep);
    if (D.emopick) {
      const [id, name] = D.emopick.split('|');
      return pickEmotion(id, name);
    }
    if (D.stagemod) {
      const [id, step] = D.stagemod.split('|');
      return giveStageMod(id, +step);
    }
    if (D.emomod) {
      const [id, otherId] = D.emomod.split('|');
      return sendEmoMod(id, otherId);
    }
    if (D.emodel) {
      const [id, otherId] = D.emodel.split('|');
      return A().set(path(id, 'emo', otherId), null);
    }
    if (D.act) return loadMods().then(() => openAct(D.act));
    if (D.evade) return evade(D.evade);
    if (D.shot) return openShot(D.shot);
    if (D.break) return breakOugi(D.break);
    if (D.insight) return insight(D.insight);
    if (D.ougigo != null) {
      const now = meta().ougiNow;
      return A()
        .set(['battle', 'sg', 'ougiNow'], null)
        .then(() => ougiEffect(now));
    }
    if (D.end != null) return confirm('전투를 끝낼까요? 라운드와 속도 칸이 처음으로 돌아가요.') && nextRound(true);
    if (D.plot) {
      const [id, n] = D.plot.split('|');
      MY.plots[id] = +n;
      return draw();
    }
    if (D.plotgo) return ready(D.plotgo) ? A().set(['ready', D.plotgo], null) : submitPlot(D.plotgo);
    if (D.life) {
      const [id, f] = D.life.split('|');
      const c = chars().find(x => x.id === id);
      return A().set(path(id, 'life', f), (c.life || {})[f] === false ? null : false);
    }
    if (D.exlost) {
      const [id, i] = D.exlost.split('|');
      const c = chars().find(x => x.id === id);
      const lost = +c.exLost || 0;
      return A().set(path(id, 'exLost'), +i >= (+c.ex || 0) - lost ? lost - 1 : lost + 1);
    }
    if (D.heninfo != null) {
      const d = henOf(D.heninfo);
      return A().toast(`${d.icon || ''} ${D.heninfo} — ${d.fx || '효과 글이 없어요'}${d.cure ? ` (회복 《${d.cure}》)` : ''}`);
    }
    if (D.hdel) {
      const [id, index] = D.hdel.split('|');
      return removeHencho(id, +index);
    }
    if (D.item) {
      const [id, i, d] = D.item.split('|');
      const c = chars().find(x => x.id === id);
      const next = (c.items || []).map((it, k) => (k === +i ? { n: it.n, c: (+it.c || 0) + +d } : it)).filter(it => it.c > 0);
      A().set(path(id, 'items'), next);
      return A().sysLog(`${c.name} — ${c.items[+i].n} ${+d > 0 ? '+1' : '−1'}`, 'battle');
    }
    if (D.itemadd) {
      const c = chars().find(x => x.id === D.itemadd);
      const name = (prompt('얻은 소지품 · 프라이즈 이름') || '').trim();
      if (!name) return;
      A().set(path(c.id, 'items'), (c.items || []).concat({ n: name, c: 1 }));
      return A().sysLog(`${c.name} — 「${name}」 획득`, 'battle');
    }
    if (D.out) {
      const c = chars().find(x => x.id === D.out);
      A().set(path(D.out, 'out'), !c.out);
      return A().sysLog(`${c.name} — ${c.out ? '전투에 복귀' : '탈락'}`, 'battle');
    }
    if (D.rm && confirm('이 닌자를 방에서 뺄까요?')) return A().set(['battle', 'trainers', D.rm], null);
  }
  function onChange(e) {
    const t = e.target;
    const D = t.dataset;
    if (D.scene != null) return t.value ? startScene(t.value) : null;
    if (D.scenechange != null) return changeScene(t.value);
    if (D.cyclemax != null) return A().set(['battle', 'sg', 'cycleMax'], +t.value);
    if (D.insightmode != null) return A().set(['battle', 'sg', 'insight'], t.checked || null);
    if (D.pos != null) return A().set(path(D.pos, 'pos'), t.value === '' ? null : +t.value);
    if (D.hadd && t.value) return t.value[0] === '@' ? rollHencho(D.hadd, t.value.slice(1)) : addHencho(D.hadd, t.value);
  }

  return { render, rpBar };
})();
