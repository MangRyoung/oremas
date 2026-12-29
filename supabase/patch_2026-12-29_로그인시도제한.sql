-- 2026-12-29 망령 「제작물들 보안조치를 전체적으로 검토하자고」 「개선할거 있으면 바로 해놓고」
-- 비밀번호를 마구 넣어 보는 것 막기: 한 아이디에 15분 동안 10번 틀리면 15분 쉬어야 한다(맞으면 셈이 지워진다). 디스코드 로그인에는 상관없다.
-- 여러 번 돌려도 된다. om_login 의 나머지는 patch_2026-12-29_디스코드로그인.sql 과 같다 — 그 파일을 다시 돌렸으면 이 파일도 다시.
create table if not exists public.om_login_try (uid text not null, at timestamptz not null default now());
create index if not exists om_login_try_uid on public.om_login_try (uid, at);
alter table public.om_login_try enable row level security;
revoke all on public.om_login_try from anon, authenticated;

create or replace function public.om_login(p_id text, p_pw text, p_device text)
returns text language plpgsql security definer set search_path to 'public' as $$
declare id text := lower(trim(coalesce(p_id, ''))); h text;
begin
  -- 비밀번호를 보기 전에 막는다 (뒤에 막으면 맞는 비밀번호인지 떠보는 데 쓰인다)
  if not (select login_pw or id = any(pw_keep) from om_dc_conf) then raise exception '이제 디스코드로 로그인해 주세요'; end if;
  -- 한 아이디는 한 번에 하나씩만 본다 (한꺼번에 수백 개를 던져 셈을 앞지르지 못하게)
  if not pg_try_advisory_xact_lock(hashtext('om_login'), hashtext(id)) then raise exception '잠시 뒤에 다시 해 주세요'; end if;
  if (select count(*) from om_login_try t where t.uid = id and t.at > now() - interval '15 minutes') >= 10 then
    raise exception '비밀번호를 여러 번 틀려서 잠깐 막았습니다 — 15분 뒤에 다시 해 주세요';
  end if;
  select pw into h from om_users where uid = id;
  if h is null or h <> extensions.crypt(coalesce(p_pw, ''), h) then
    if h is not null then insert into om_login_try(uid) values (id); end if;
    perform pg_sleep(0.4);
    return null;
  end if;
  delete from om_login_try t where t.uid = id or t.at < now() - interval '1 day';
  return om_sess_new(id, p_device);
end $$;
