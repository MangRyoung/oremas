/* 12-15 망령 「(공격 창과 시뮬을) 다 맞춰서」: 웹툴 공격 창(openAttack → 굴리기 → 적용)을 화면 없이 그대로 돌리기 위한 아주 작은 가짜 창.
   창을 만드는 글(html)에서 id · data-* 가 붙은 꼬리표와 입력 칸만 읽어 칸 값(value · checked · dataset)을 들고 있는다 — 웹툴 코드는 진짜 창에서처럼
   $('#aitem1', md).value 를 쓰고 읽는다. 그림 · 배치 · 자식 구조는 없다(안쪽 찾기는 null · 빈 목록).
   지원하는 찾기: #id · [data-x] · [data-x="v"] · .class · 뒤에 :checked · 쉼표로 여럿. 그 밖의 찾기는 못 찾은 것으로 답하고 miss 에 적는다. */
'use strict';

const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const unesc = s =>
  String(s)
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
const stripTags = s => unesc(String(s).replace(/<[^>]*>/g, ''));

/* 꼬리표 하나 읽기: html[at] === '<' — { name, attrs, end(닫는 > 다음 자리) } · 꼬리표가 아니면 null */
function readTag(html, at) {
  const head = /^<([a-zA-Z][a-zA-Z0-9]*)/.exec(html.slice(at, at + 40));
  if (!head) return null;
  const attrs = {};
  let i = at + head[0].length;
  const n = html.length;
  while (i < n) {
    while (i < n && /\s/.test(html[i])) i++;
    if (html[i] === '>') return { name: head[1].toLowerCase(), attrs, end: i + 1 };
    if (html[i] === '/') {
      i++;
      continue;
    }
    let j = i;
    while (j < n && !/[\s=>/]/.test(html[j])) j++;
    const key = html.slice(i, j).toLowerCase();
    if (!key) return null;
    i = j;
    while (i < n && /\s/.test(html[i])) i++;
    if (html[i] !== '=') {
      attrs[key] = '';
      continue;
    }
    i++;
    while (i < n && /\s/.test(html[i])) i++;
    const quote = html[i];
    if (quote === '"' || quote === "'") {
      const close = html.indexOf(quote, i + 1);
      if (close < 0) return null;
      attrs[key] = unesc(html.slice(i + 1, close));
      i = close + 1;
    } else {
      j = i;
      while (j < n && !/[\s>]/.test(html[j])) j++;
      attrs[key] = unesc(html.slice(i, j));
      i = j;
    }
  }
  return null;
}

const FORM_TAGS = new Set(['input', 'select', 'option', 'button', 'textarea']);

class FormEl {
  constructor(root, name, attrs) {
    this.root = root;
    this.tagName = name.toUpperCase();
    this.id = attrs.id || '';
    this.type = name === 'select' ? 'select-one' : attrs.type || (name === 'input' ? 'text' : '');
    this.className = attrs.class || '';
    this.title = attrs.title || '';
    this.dataset = {};
    for (const k in attrs) if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = attrs[k];
    this.checked = 'checked' in attrs;
    this.disabled = 'disabled' in attrs;
    this.hidden = 'hidden' in attrs;
    this.open = 'open' in attrs;
    this.style = {};
    this.options = [];
    this.listeners = {};
    this.owner = null;
    this.textValue = '';
    this.htmlValue = '';
    this.fieldValue = attrs.value == null ? '' : String(attrs.value);
    this.parent = null;
    const self = this;
    this.classList = {
      list: () => self.className.split(/\s+/).filter(Boolean),
      contains: c => self.classList.list().includes(c),
      add: (...cs) => {
        self.className = [...new Set([...self.classList.list(), ...cs])].join(' ');
      },
      remove: (...cs) => {
        self.className = self.classList
          .list()
          .filter(c => !cs.includes(c))
          .join(' ');
      },
      toggle: (c, on) => {
        const want = on === undefined ? !self.classList.contains(c) : !!on;
        if (want) self.classList.add(c);
        else self.classList.remove(c);
        return want;
      }
    };
  }
  get value() {
    return this.fieldValue;
  }
  set value(v) {
    this.fieldValue = v == null ? '' : String(v);
  }
  get selectedIndex() {
    const i = this.options.findIndex(o => o.value === this.fieldValue);
    return i < 0 ? 0 : i;
  }
  get textContent() {
    return this.textValue;
  }
  set textContent(v) {
    this.setInner('', v == null ? '' : String(v));
  }
  get innerHTML() {
    return this.htmlValue;
  }
  set innerHTML(v) {
    const html = v == null ? '' : String(v);
    this.setInner(html, stripTags(html));
  }
  /* 안쪽을 갈아 끼우면 전에 이 칸 안에서 읽어 둔 것은 창에서 빠지고, 새 글에서 다시 읽는다 */
  setInner(html, text) {
    this.root.dropOwned(this);
    this.htmlValue = html;
    this.textValue = text;
    if (html) this.root.scan(html, this);
  }
  insertAdjacentHTML(_where, html) {
    this.htmlValue += String(html);
    this.root.scan(String(html), this);
  }
  get parentNode() {
    return this.parent || (this.parent = new FormEl(this.root, 'div', {}));
  }
  get parentElement() {
    return this.parentNode;
  }
  get isConnected() {
    return !this.root.closed;
  }
  closest(sel) {
    if (this.root.matches(this, sel)) return this;
    let up = this.owner;
    while (up) {
      if (this.root.matches(up, sel)) return up;
      up = up.owner;
    }
    /* 안쪽 구조를 모르는 꼬리표(label 등)는 표시만 받아 주는 빈 칸으로 */
    return /^[a-z]+$/i.test(sel) ? this.parentNode : null;
  }
  matches(sel) {
    return this.root.matches(this, sel);
  }
  /* 이 칸에 글(innerHTML)로 넣은 것 안에서만 찾는다 — 처음 창 글의 안팎 구조는 모른다(빈 목록) */
  querySelectorAll(sel) {
    const inside = e => {
      for (let up = e.owner; up; up = up.owner) if (up === this) return true;
      return false;
    };
    return this.root.querySelectorAll(sel).filter(inside);
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] = this.listeners[type] || []).push(fn);
  }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter(f => f !== fn);
  }
  /* 자기 → 넣어 준 칸(owner) → 창 차례로 알린다 (웹툴은 창에 한 번 걸어 두고 e.target 으로 가려 듣는다) */
  dispatchEvent(ev) {
    const e = Object.assign({ target: this }, ev || {});
    const path = [];
    for (let up = this; up; up = up.owner) path.push(up);
    if (!path.includes(this.root)) path.push(this.root);
    for (const el of path) {
      for (const fn of el.listeners[e.type] || []) fn(e);
      const on = el === this ? el['on' + e.type] : null;
      if (typeof on === 'function') on(e);
    }
    return true;
  }
  click() {
    return this.dispatchEvent({ type: 'click' });
  }
  focus() {}
  blur() {}
  scrollIntoView() {}
  setAttribute(k, v) {
    if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = String(v);
    else this[k] = v;
  }
  getAttribute(k) {
    return k.startsWith('data-') ? this.dataset[camel(k.slice(5))] : this[k];
  }
  removeAttribute(k) {
    if (k.startsWith('data-')) delete this.dataset[camel(k.slice(5))];
  }
  remove() {
    this.root.dropOne(this);
  }
  appendChild(x) {
    return x;
  }
}

/* 창 하나: 읽어 둔 칸 목록(all)과 찾기 */
class FormRoot extends FormEl {
  constructor(html) {
    super(null, 'div', {});
    this.root = this;
    this.all = [];
    this.closed = false;
    this.miss = new Set();
    this.htmlValue = String(html || '');
    this.scan(this.htmlValue, null);
  }
  dropOwned(owner) {
    const gone = new Set([owner]);
    /* 그 칸 안에서 읽은 것과, 그것들 안에서 또 읽은 것까지 */
    let grew = true;
    while (grew) {
      grew = false;
      for (const e of this.all)
        if (e.owner && gone.has(e.owner) && !gone.has(e)) {
          gone.add(e);
          grew = true;
        }
    }
    gone.delete(owner);
    if (gone.size) this.all = this.all.filter(e => !gone.has(e));
  }
  dropOne(el) {
    this.dropOwned(el);
    this.all = this.all.filter(e => e !== el);
  }
  scan(html, owner) {
    let select = null;
    let at = html.indexOf('<');
    while (at >= 0) {
      if (html.startsWith('</select', at)) select = null;
      const tag = readTag(html, at);
      if (!tag) {
        at = html.indexOf('<', at + 1);
        continue;
      }
      const hasData = Object.keys(tag.attrs).some(k => k.startsWith('data-'));
      if (tag.attrs.id || hasData || FORM_TAGS.has(tag.name)) {
        const el = new FormEl(this, tag.name, tag.attrs);
        el.owner = owner;
        if (tag.name === 'option' && select) {
          const close = html.indexOf('<', tag.end);
          el.text = stripTags(html.slice(tag.end, close < 0 ? html.length : close)).trim();
          if (tag.attrs.value == null) el.value = el.text;
          select.options.push(el);
          if ('selected' in tag.attrs || select.options.length === 1) select.value = el.value;
        } else {
          if (tag.name === 'select') select = el;
          this.all.push(el);
        }
      }
      at = html.indexOf('<', tag.end);
    }
  }
  /* 찾기 하나(쉼표 없는 것)를 [검사 함수] 로 — 모르는 꼴이면 null */
  compile(one) {
    let s = one.trim();
    const tests = [];
    let m;
    if ((m = /:checked$/.exec(s))) {
      tests.push(e => !!e.checked);
      s = s.slice(0, m.index);
    }
    while (s) {
      if ((m = /^#([\w-]+)/.exec(s))) {
        const id = m[1];
        tests.push(e => e.id === id);
      } else if ((m = /^\.([\w-]+)/.exec(s))) {
        const c = m[1];
        tests.push(e => e.classList.contains(c));
      } else if ((m = /^\[data-([\w-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/.exec(s))) {
        const key = camel(m[1]);
        const want = m[2] != null ? m[2] : m[3] != null ? m[3] : m[4];
        tests.push(e => key in e.dataset && (want == null || e.dataset[key] === want));
      } else if ((m = /^[a-zA-Z][a-zA-Z0-9]*/.exec(s))) {
        const tagName = m[0].toUpperCase();
        tests.push(e => e.tagName === tagName);
      } else return null;
      s = s.slice(m[0].length);
    }
    return tests.length ? tests : null;
  }
  matches(el, sel) {
    return String(sel)
      .split(',')
      .some(one => {
        const tests = this.compile(one);
        return !!tests && tests.every(t => t(el));
      });
  }
  querySelectorAll(sel) {
    const groups = String(sel)
      .split(',')
      .map(one => this.compile(one));
    if (groups.some(g => !g)) {
      this.miss.add(String(sel));
      return [];
    }
    return this.all.filter(e => groups.some(tests => tests.every(t => t(e))));
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
}

module.exports = { formDom: html => new FormRoot(html), readTag };
