/* 일행 묶음 — 자주 쓰는 일행을 이름 붙여 두고 한 번에 부른다. 고른 일행 · 설정 칸이 새로고침 뒤에도 남게 하는 것도 여기.
   묶음은 시뮬 폴더의 파일(lib/groups.js)에, 고른 일행 · 설정 칸은 이 브라우저(localStorage)에 남는다 */
'use strict';
const Keep = {
  read(key, base) {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? base;
    } catch (e) {
      return base;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }
};
const PartyBox = {
  list: () => S.groups || [],
  async save(name, ids, wn) {
    S.groups = await api('groupSave', { name, ids, wn, subs: SubPick.pickedOf(ids) });
  },
  async drop(name) {
    S.groups = await api('groupDrop', { name });
  },
  /* 전에 이 브라우저에만 남겨 둔 묶음을 파일로 옮긴다 (같은 이름이 이미 있으면 파일 쪽을 둔다) */
  async moveOld() {
    const old = Keep.read('sim_groups', []);
    for (const g of old) if (!this.list().some(x => x.name === g.name)) await this.save(g.name, g.ids, g.wn);
    if (old.length) localStorage.removeItem('sim_groups');
  },
  html(ids) {
    const subs = SubPick.pickedOf(ids);
    const same = g => g.ids.length === ids.length && g.ids.every(id => ids.includes(id) && (subs[id] || '') === ((g.subs || {})[id] || ''));
    const chips = this.list().map(
      g =>
        `<span class="chip ${same(g) ? 'on' : ''}" data-grp="${esc(g.name)}" title="${esc(g.ids.map(id => (trById(id) || { name: '(없는 사람)' }).name).join(' · '))}">${esc(g.name)} <span class="rks">${g.ids.length}명</span> <span data-grpdel="${esc(g.name)}" role="button" aria-label="묶음 지우기" class="chip-x">✕</span></span>`
    );
    return `<span class="small">묶음</span>${chips.join('') || '<span class="small">아직 없어요</span>'}<button class="b xs" data-grpadd ${ids.length ? '' : 'disabled'} title="지금 고른 일행에 이름을 붙여 남겨요">＋ 지금 일행</button>`;
  },
  /* 묶음 줄을 그린다. ids = 지금 고른 사람, take(묶음) = 묶음을 눌렀을 때, redraw = 묶음이 바뀌었을 때 */
  draw(box, ids, take, redraw) {
    box.innerHTML = this.html(ids);
    box.onclick = async e => {
      const del = e.target.closest('[data-grpdel]');
      const chip = e.target.closest('[data-grp]');
      if (del) {
        if (!confirm(`묶음 「${del.dataset.grpdel}」 을 지울까요? (트레이너는 그대로예요)`)) return;
        await this.drop(del.dataset.grpdel);
        return redraw();
      }
      if (chip) return take(this.list().find(g => g.name === chip.dataset.grp));
      if (e.target.closest('[data-grpadd]')) {
        const name = (prompt('묶음 이름', ids.map(id => (trById(id) || {}).name).join(' · ')) || '').trim();
        if (!name) return;
        await this.save(name, ids, +$('#wn').value);
        redraw();
      }
    };
  }
};
/* 설정 칸들의 값을 남기고 되살린다 (칸 id 목록) */
const KeepFields = {
  bind(key, ids, onChange) {
    const saved = Keep.read(key, {});
    for (const id of ids) {
      const el = document.getElementById(id);
      if (saved[id] != null) this.put(el, saved[id]);
      el.addEventListener('change', () => {
        this.store(key, ids);
        if (onChange) onChange();
      });
    }
  },
  put(el, value) {
    if (el.type === 'checkbox') el.checked = !!value;
    else if (el.tagName !== 'SELECT' || [...el.options].some(o => o.value === String(value))) el.value = value;
  },
  store(key, ids) {
    const now = {};
    for (const id of ids) {
      const el = document.getElementById(id);
      now[id] = el.type === 'checkbox' ? el.checked : el.value;
    }
    Keep.write(key, now);
  }
};
