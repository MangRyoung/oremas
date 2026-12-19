-- 2026-12-19 감우: 시노비가미 방(rp.sys = 'sg')에서는 PL 자리도 배경(rp.bg) · BGM(rp.bgm · rp.recentBgm)을 바꿀 수 있게.
-- 망령 「PL도 바꿀 수 있게 해 배경/BGM」 — 자기 장면에서 장면표를 굴린 PL 이 배경 · BGM 을 바로 바꾼다(전에는 GM 화면이 대신 옮겼다).
-- Supabase 대시보드 → SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 여러 번 실행해도 된다. 데이터는 지우지 않는다.
--
-- 저장 함수 om_put_slow · om_put_fast 를 통째로 다시 쓰지 않는다 — DB 에 있는 지금 판(pg_get_functiondef)을 읽어
-- 좌석 허용 조건의 rp 줄 앞에 시노비 방 조건 한 줄만 끼워 넣고 다시 만든다(저장소에 없는 손질이 DB 에 있어도 그대로 남는다).
-- 이미 끼워 넣었으면 건너뛴다. 끼울 자리를 못 찾으면 바꾸지 않고 알린다(NOTICE).

do $$
declare
  fn record;
  src text;
  hook text;
  addon text;
  done int := 0;
begin
  for fn in
    select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('om_put_slow', 'om_put_fast')
  loop
    src := pg_get_functiondef(fn.oid);
    if position('{rp,sys}' in src) > 0 then
      raise notice '% — 이미 들어가 있어요', fn.proname;
      continue;
    end if;
    if fn.proname = 'om_put_slow' then
      hook := 'or (p_path[1] = ''rp'' and p_path[2] in (''bgm'',''recentBgm'')';
      addon := 'or (p_path[1] = ''rp'' and p_path[2] in (''bg'',''bgm'',''recentBg'',''recentBgm'') and coalesce(cur #>> ''{rp,sys}'','''') = ''sg'')' || chr(10) || '            ';
    else
      hook := 'or (pth[1] = ''rp'' and pth[2] in (''bgm'',''recentBgm'')';
      addon := 'or (pth[1] = ''rp'' and pth[2] in (''bg'',''bgm'',''recentBg'',''recentBgm'') and coalesce(rest #>> ''{rp,sys}'','''') = ''sg'')' || chr(10) || '              ';
    end if;
    if position(hook in src) = 0 then
      raise notice '% — 끼울 자리를 못 찾아 그대로 두었어요', fn.proname;
      continue;
    end if;
    execute replace(src, hook, addon || hook);
    done := done + 1;
    raise notice '% — 시노비 방 PL 배경 · BGM 허용을 넣었어요', fn.proname;
  end loop;
  raise notice '바꾼 함수 %개', done;
end $$;
