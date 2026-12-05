/* 공유 DB 설정. 제작기(mangketmon-maker)와 같은 Supabase 프로젝트를 쓴다.
   공개 키(anon / sb_publishable_…)는 공개해도 되는 키다. 실제 권한은 supabase/schema.sql 의 정책과 함수가 정한다. */
window.OM_CONFIG={
  supabaseUrl:"https://jsnvqcvwspxzfnhdethl.supabase.co",
  supabaseKey:"sb_publishable_HDcgWnb1QS1P6GOiBPqdAA_yBJNhU7R",
  makerTable:"docs",   /* 제작기 시트 테이블 (읽기만) */
  notesUrl:"https://mangryoung.github.io/mangketmon-notes/",   /* 세션 노트 (지도 · 관계도 가져오기) */
  organizerUrl:"https://mangryoung.github.io/mangketmon-maker/logtool/index.html"   /* 12-05 망령 「제작기 정리기 말고 따로 만든 정리기로」: 제작기 탭이 아니라 로그 정리기 단독 화면(같은 logtool) — 10-25 의 제작기 ?tab=log 를 대신 */
};
