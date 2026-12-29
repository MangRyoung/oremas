-- 2026-12-29 망령 (카드) 「승인한 뒤에만 들어오기」 + 「승인 기록은 나한테는 제대로 새로온거 알림오고 확인할 수 있게 해주고」 「요청/기록/현황」
-- ① 승인 전 계정(om_users.ok = false)은 방 · 캠페인의 멤버가 되지 못한다 → 구경만. 이미 승인된 계정에는 아무 영향이 없다.
-- ② 가입 요청 · 승인 · 거절 · 계정 지우기를 om_ok_log 에 남기고, 새 요청은 관리자 화면(OM_DC 띠)과 디스코드 웹후크로 알린다.
-- 여러 번 돌려도 된다. patch_2026-12-29_디스코드로그인.sql 을 다시 돌렸으면 이 파일도 다시(om_admin_ok 를 덮어쓴다).

-- ── ① 들어오는 길 막기 ──
-- 멤버를 넣는 함수가 여럿이라(om_room_join · om_claim_seat · nt_join · nt_camp_new · nt_claim_decide …) 표에서 한 번에 막는다. 새 함수가 생겨도 여기서 걸린다.
create or replace function public.om_member_ok() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from om_users where uid = new.uid and not ok) then
    raise exception '관리자 승인을 기다리는 계정입니다 — 승인된 뒤에 들어올 수 있습니다';
  end if;
  return new;
end $$;
drop trigger if exists om_member_ok on public.om_members;
create trigger om_member_ok before insert on public.om_members for each row execute function public.om_member_ok();
drop trigger if exists om_member_ok on public.nt_members;
create trigger om_member_ok before insert on public.nt_members for each row execute function public.om_member_ok();

-- ── ② 기록 ──  what: ask 가입 요청 · in 승인 없이 가입 · ok 승인 · no 거절 · del 계정 지움
create table if not exists public.om_ok_log (
  id bigint generated always as identity primary key,
  uid text not null, name text not null default '', dname text not null default '',
  what text not null check (what in ('ask', 'in', 'ok', 'no', 'del')),
  by_uid text not null default '', by_name text not null default '',
  at timestamptz not null default now()
);
create index if not exists om_ok_log_uid on public.om_ok_log (uid, id desc);
alter table public.om_ok_log enable row level security;
revoke all on public.om_ok_log from anon, authenticated;

create or replace function public.om_ok_note(p_uid text, p_what text, p_by text) returns void
language sql security definer set search_path to 'public' as $$
  insert into om_ok_log(uid, name, dname, what, by_uid, by_name)
    select u.uid, u.name, coalesce(d.dname, ''), p_what, coalesce(p_by, ''), coalesce((select name from om_users where uid = p_by), '')
    from om_users u left join om_discord d on d.uid = u.uid where u.uid = p_uid
$$;

-- 승인을 기다리는 계정: 승인 전이고, 마지막 기록이 거절이 아닌 것
create or replace function public.om_ok_waiting() returns table (uid text, name text, dname text, at timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select u.uid, u.name, coalesce(d.dname, ''), u.created_at from om_users u left join om_discord d on d.uid = u.uid
  where not u.ok and coalesce((select l.what from om_ok_log l where l.uid = u.uid order by l.id desc limit 1), 'ask') <> 'no'
  order by u.created_at
$$;

-- 디스코드 웹후크로 한 줄. 주소는 om_config 의 ok_hook 에 있고 화면에는 돌려주지 않는다. 받은 답은 net._http_response 에서 본다
create or replace function public.om_ok_send(p_text text) returns bigint
language plpgsql security definer set search_path to 'public' as $$
declare u text;
begin
  select v->>'url' into u from om_config where k = 'ok_hook';
  if coalesce(u, '') = '' then return null; end if;
  return net.http_post(url := u, timeout_milliseconds := 8000, params := jsonb_build_object('wait', 'true'),
    body := jsonb_build_object('username', '가입 승인', 'content', p_text, 'allowed_mentions', jsonb_build_object('parse', '[]'::jsonb)));
end $$;

-- 이름에 든 디스코드 꾸밈 글자 · 주소 · 멘션이 알림에서 살아나지 않게
create or replace function public.om_ok_plain(p text) returns text
language sql immutable set search_path to 'public' as $$ select regexp_replace(coalesce(p, ''), '[][()<>@#`*_~|:/\\]|[[:cntrl:]]', '', 'g') $$;

-- 새 계정: 디스코드 이름까지 붙은 뒤에 적으려고 트랜잭션 끝에서 돈다(deferred). 알림이 안 가도 가입은 된다. 10분에 10번까지만 보낸다
create or replace function public.om_ok_new() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare l om_ok_log; n int;
begin
  perform om_ok_note(new.uid, case when new.ok then 'in' else 'ask' end, '');
  if new.ok then return null; end if;
  begin
    if (select count(*) from om_ok_log where what = 'ask' and at > now() - interval '10 minutes') > 10 then return null; end if;
    select * into l from om_ok_log where uid = new.uid order by id desc limit 1;
    select count(*) into n from om_ok_waiting();
    perform om_ok_send('새 가입 요청 — **' || om_ok_plain(l.name) || '**' || case when l.dname <> '' then ' (디스코드 ' || om_ok_plain(l.dname) || ')' else '' end
      || E'\n' || '승인을 기다리는 사람 ' || n || '명 · <https://mangryoung.github.io/oremas/#approve>');
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists om_ok_new on public.om_users;
create constraint trigger om_ok_new after insert on public.om_users deferrable initially deferred for each row execute function public.om_ok_new();

-- 계정 지우기: 이은 디스코드가 같이 지워지기 앞에 적는다. 누가 지웠는지는 om_admin_user 가 om.by 에 남긴다
create or replace function public.om_ok_del() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  perform om_ok_note(old.uid, 'del', current_setting('om.by', true));
  return old;
end $$;
drop trigger if exists om_ok_del on public.om_users;
create trigger om_ok_del before delete on public.om_users for each row execute function public.om_ok_del();

-- 있던 함수 둘은 한 줄씩만 바꾼다(나머지는 그대로): 지운 사람 남기기 · 방 기본 멤버에서 승인 전 계정 빼기
do $do$
declare c record; src text;
begin
  for c in select * from (values
    ('om_admin_user(text,text,boolean,text,boolean)', 'delete from om_users where uid = p_uid; return true;',
     'perform set_config(''om.by'', me, true); delete from om_users where uid = p_uid; return true;'),
    ('om_room_new(text,text)', 'from om_users where uid = m->>''uid'')', 'from om_users where uid = m->>''uid'' and ok)')
  ) as x(fn, a, b) loop
    src := pg_get_functiondef(('public.' || c.fn)::regprocedure);
    if position(c.b in src) > 0 then continue; end if;
    if position(c.a in src) = 0 then raise exception '% 에서 바꿀 자리를 못 찾았다', c.fn; end if;
    execute replace(src, c.a, c.b);
  end loop;
end $do$;

-- ── 관리자 화면 ──
create or replace function public.om_admin_ok(p_token text, p_uid text, p_ok boolean) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare was boolean; go boolean := coalesce(p_ok, false);
begin
  if not om_is_admin(p_token) then raise exception '관리자만'; end if;
  select ok into was from om_users where uid = p_uid for update;
  if not found then return false; end if;
  if was and go then return true; end if;
  if was then raise exception '이미 승인된 계정입니다'; end if;
  update om_users set ok = go where uid = p_uid;
  perform om_ok_note(p_uid, case when go then 'ok' else 'no' end, om_uid(p_token));
  return true;
end $$;

-- 띠에 쓸 것: 기다리는 사람. 관리자가 아니면 null
create or replace function public.om_ok_wait(p_token text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  if not om_is_admin(p_token) then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('uid', w.uid, 'name', w.name, 'dname', w.dname, 'at', w.at)), '[]'::jsonb) from om_ok_waiting() w);
end $$;

-- 관리자 패널 「가입 승인」: 요청 · 기록(최근 200) · 디스코드 알림을 이었는지
create or replace function public.om_ok_board(p_token text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  if not om_is_admin(p_token) then raise exception '관리자만'; end if;
  return jsonb_build_object('wait', om_ok_wait(p_token),
    'log', (select coalesce(jsonb_agg(to_jsonb(l) order by l.id desc), '[]'::jsonb) from (select * from om_ok_log order by id desc limit 200) l),
    'hook', exists (select 1 from om_config where k = 'ok_hook' and coalesce(v->>'url', '') <> ''));
end $$;

-- 디스코드 알림 주소 넣기(빈 글 = 끄기). 넣으면 시험 글을 하나 보내고 요청 번호를 돌려준다
create or replace function public.om_ok_hook(p_token text, p_url text) returns bigint
language plpgsql security definer set search_path to 'public' as $$
declare u text := btrim(coalesce(p_url, '')); rid bigint;
begin
  if not om_is_admin(p_token) then raise exception '관리자만'; end if;
  if u = '' then delete from om_config where k = 'ok_hook'; return null; end if;
  if u !~ '^https://((ptb|canary)\.)?discord(app)?\.com/api(/v\d+)?/webhooks/\d+/[A-Za-z0-9_-]+/?$' then
    raise exception '디스코드 웹후크 주소가 아닙니다 (https://discord.com/api/webhooks/… )';
  end if;
  insert into om_config(k, v, updated_at) values ('ok_hook', jsonb_build_object('url', u), now()) on conflict (k) do update set v = excluded.v, updated_at = now();
  rid := om_ok_send('가입 알림이 여기로 이어졌어요. 새 계정이 승인을 기다리면 이곳에 알려 드려요.');
  update om_config set v = v || jsonb_build_object('req', rid) where k = 'ok_hook';
  return rid;
end $$;

-- 시험 글이 갔는지: null = 아직 답 없음, 200대면 갔다
create or replace function public.om_ok_hook_sent(p_token text) returns int
language plpgsql security definer set search_path to 'public' as $$
begin
  if not om_is_admin(p_token) then raise exception '관리자만'; end if;
  return (select case when r.timed_out or r.status_code is null then 0 else r.status_code end
    from om_config c join net._http_response r on r.id = (c.v->>'req')::bigint where c.k = 'ok_hook');
end $$;

revoke all on function public.om_member_ok(), public.om_ok_new(), public.om_ok_del(), public.om_ok_note(text, text, text), public.om_ok_waiting(),
  public.om_ok_send(text), public.om_ok_plain(text) from public, anon, authenticated;
grant execute on function public.om_admin_ok(text, text, boolean), public.om_ok_wait(text), public.om_ok_board(text), public.om_ok_hook(text, text),
  public.om_ok_hook_sent(text) to anon, authenticated;
