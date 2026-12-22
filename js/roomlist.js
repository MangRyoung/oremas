/* 내 방 목록을 거르는 규칙 한 벌: 로비(js/app)와 업로더가 여는 「웹툴로 보내기」 창(js/inbox_page.js)이 같이 쓴다.
   OM_ROOMLIST.fold = 접어 둔 방 · isTest(방) = 시험방 · shown(uid, 방들) = 둘을 뺀 나머지 (12-22 망령 「방에 숨김방 안보이게 하고」) */
window.OM_ROOMLIST = (() => {
  /* 12-09 망령 「방도 슬슬 숨기기 설정 있긴 해야겠다」 — 고른 것: 「내 목록에서만 접기」 · 켜는 곳은 「로비 방 목록, 방 설정 안」.
     안 쓰는 방(시험 방 등)을 내 로비의 「접어 둔 방」으로 내려 둔다. 남에게는 그대로 보이고 방도 그대로다. 이 기기의 이 계정에만 기억한다(localStorage om_fold_<uid>) */
  const FOLD_KEY = 'om_fold_';
  const fold = {
    KEY: FOLD_KEY,
    list(uid) {
      try {
        return JSON.parse(localStorage.getItem(FOLD_KEY + uid)) || [];
      } catch (e) {
        return [];
      }
    },
    has: (uid, id) => fold.list(uid).includes(id),
    set(uid, id, on) {
      const rest = fold.list(uid).filter(x => x !== id);
      try {
        localStorage.setItem(FOLD_KEY + uid, JSON.stringify(on ? rest.concat(id) : rest));
      } catch (e) {}
    }
  };
  /* 12-14 망령 「시험: 방 다섯개는 시험방 탭을 따로 만들어서 숨겨둬」: 이름이 「시험:」으로 시작하는 방은 로비 「내 방」에서 빼고 「시험방」 탭에만 보인다 (이름만 본다 — 저장하는 것 없음) */
  const TEST_ROOM_RE = /^\s*시험\s*[:：]/;
  const isTest = r => TEST_ROOM_RE.test(String((r && r.name) || ''));
  function shown(uid, rooms) {
    const folded = fold.list(uid);
    return rooms.filter(r => !folded.includes(r.id) && !isTest(r));
  }
  return { fold, isTest, shown };
})();
