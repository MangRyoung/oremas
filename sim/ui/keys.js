/* 자판: Esc = 맨 위 창 닫기 · Ctrl+S = 이 탭 저장 · Ctrl+Enter = 이 탭 돌리기 */
'use strict';
const SAVE_KEYS = { dg: '#dgSave', wild: '#wildSave', fb: '#fbSave' };
const RUN_KEYS = { run: '#btnRun', duel: '#duGo', auto: '#agGen', gen: '#gGo' };
function pressOf(table) {
  const button = table[document.body.dataset.tab] && $(table[document.body.dataset.tab]);
  if (!button || button.disabled) return false;
  button.click();
  return true;
}
function initKeys() {
  addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      const open = $$('.ovl').filter(box => !box.hidden);
      if (!open.length) return;
      const close = $('[data-close]', open[open.length - 1]);
      if (close) close.click();
      return;
    }
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (e.key.toLowerCase() === 's') {
      /* 고치던 칸의 change 가 먼저 돌게 */
      if (document.activeElement) document.activeElement.blur();
      pressOf(SAVE_KEYS);
      e.preventDefault();
    }
    if (e.key === 'Enter' && pressOf(RUN_KEYS)) e.preventDefault();
  });
}
