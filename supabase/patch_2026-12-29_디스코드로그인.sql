-- 디스코드 로그인 (2026-12-29 망령 「디코 인증으로 바꿔서 관리하지?」 · 「다들 옮긴 뒤에 닫기」)
-- 계정(om_users)과 로그인 표(om_sess)는 그대로 두고 들어오는 문만 더한다. 방 자리 · GM/PL 권한 · 기록은 uid 에 붙어 있어 그대로 이어진다.
-- 차례: 브라우저 js/dcauth.js → 디스코드 → login/ 페이지 → Edge Function discord-login 이 디스코드에 물어 확인 → 입장권(om_dc_ticket) → 아래 함수들.
-- 켜고 끄는 것은 om_dc_conf 한 줄: client 가 비어 있으면 모든 도구에서 디스코드 단추가 안 보인다.
-- 디스코드가 털렸을 때(12-29 망령 「최소한의 보안조치는 따로 해둬야 할 것 같긴 하네요」): 관리자는 비밀번호까지 · 새 계정은 승인 · 내 기기 목록과 내보내기 ·
-- 디스코드 풀기(그 계정의 로그인도 모두 끊김) · 그 계정이 고친 제작기 자료 되돌리기(제작기자료잠금 패치의 om_docs_undo).
-- 여러 번 돌려도 된다.

create table if not exists public.om_dc_conf (
  one       boolean primary key default true check (one),
  client    text not null default '',         -- 디스코드 앱 번호(공개해도 되는 값)
  redirect  text not null default 'https://mangryoung.github.io/oremas/login/',
  signup_pw boolean not null default true,    -- 아이디 · 비밀번호로 새로 가입
  login_pw  boolean not null default true,    -- 아이디 · 비밀번호로 로그인
  pw_keep   text[] not null default '{ganyu_ai}', -- login_pw 를 꺼도 비밀번호로 들어오는 계정 (디스코드가 없는 감우)
  docs_lock boolean not null default false,   -- 제작기 자료(docs)는 로그인한 계정만 저장 · 삭제 (patch_2026-12-29_제작기자료잠금.sql)
  wait_new  boolean not null default false    -- 디스코드로 새로 만든 계정은 관리자가 승인해야 제작기 자료를 저장한다
);
insert into public.om_dc_conf(one) values (true) on conflict do nothing;

-- 승인받은 계정인가. 이미 있던 계정은 모두 승인된 것으로 본다
alter table public.om_users add column if not exists ok boolean not null default true;

-- 디스코드 하나에 계정 여럿을 이을 수 있다. 계정 하나에는 디스코드 하나.
create table if not exists public.om_discord (
  uid   text primary key references public.om_users(uid) on delete cascade,
  did   text not null,
  dname text not null default '',
  at    timestamptz not null default now()
);
create index if not exists om_discord_did on public.om_discord(did);

create table if not exists public.om_dc_ticket (
  hash  text primary key,
  did   text not null,
  dname text not null default '',
  uname text not null default '',
  tries integer not null default 0,           -- 비밀번호를 틀린 횟수. 다섯 번이면 입장권을 버린다
  at    timestamptz not null default now()
);

-- 제작기 둘의 「서명」을 계정에 붙인 것. hash 는 시트의 owner · ownerHash 와 같은 값.
create table if not exists public.om_sign (
  uid  text not null references public.om_users(uid) on delete cascade,
  tool text not null check (tool in ('mkm', 'd4e')),
  hash text not null,
  name text not null default '',
  at   timestamptz not null default now(),
  primary key (uid, tool)
);

alter table public.om_dc_conf enable row level security;
alter table public.om_discord enable row level security;
alter table public.om_dc_ticket enable row level security;
alter table public.om_sign enable row level security;
revoke all on public.om_dc_conf, public.om_discord, public.om_dc_ticket, public.om_sign from anon, authenticated;

create or replace function public.om_dc_conf() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('client', client, 'redirect', redirect, 'signup_pw', signup_pw, 'login_pw', login_pw, 'docs_lock', docs_lock) from om_dc_conf $$;

-- 로그인 표 하나를 만든다 (om_login 과 같은 꼴)
create or replace function public.om_sess_new(p_uid text, p_device text) returns text
language plpgsql security definer set search_path = public as $$
declare tok text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into om_sess(hash, uid, device) values (om_hash(tok), p_uid, left(coalesce(p_device, ''), 80));
  update om_users set last_at = now() where uid = p_uid;
  return tok;
end $$;

-- 입장권: Edge Function 만 만든다. 10분 동안, 한 번 쓰면 끝.
create or replace function public.om_dc_ticket_new(p_did text, p_uname text, p_dname text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tok text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if coalesce(p_did, '') !~ '^[0-9]{5,25}$' then raise exception '디스코드 번호가 이상합니다'; end if;
  delete from om_dc_ticket where at < now() - interval '10 minutes';
  insert into om_dc_ticket(hash, did, uname, dname)
    values (om_hash(tok), p_did, left(coalesce(p_uname, ''), 40), left(coalesce(nullif(trim(p_dname), ''), p_uname, ''), 40));
  return jsonb_build_object('ticket', tok, 'name', left(coalesce(nullif(trim(p_dname), ''), p_uname, ''), 40),
    'accounts', (select coalesce(jsonb_agg(jsonb_build_object('uid', u.uid, 'name', u.name, 'admin', u.admin) order by u.last_at desc nulls last), '[]'::jsonb)
                 from om_discord d join om_users u on u.uid = d.uid where d.did = p_did));
end $$;

create or replace function public.om_dc_ticket_get(p_ticket text) returns public.om_dc_ticket
language plpgsql security definer set search_path = public as $$
declare t om_dc_ticket;
begin
  select * into t from om_dc_ticket where hash = om_hash(p_ticket) and at > now() - interval '10 minutes' for update;
  if not found then raise exception '디스코드 확인이 끝났습니다. 처음부터 다시 눌러 주세요'; end if;
  return t;
end $$;

-- 입장권을 든 사람이 넣은 비밀번호가 맞는지. 다섯 번 틀리면 그 입장권은 끝난다
create or replace function public.om_dc_pw(p_ticket public.om_dc_ticket, p_uid text, p_pw text) returns boolean
language plpgsql security definer set search_path = public as $$
declare h text;
begin
  select pw into h from om_users where uid = p_uid;
  if h is not null and h = extensions.crypt(coalesce(p_pw, ''), h) then return true; end if;
  perform pg_sleep(0.4);
  if p_ticket.tries >= 4 then delete from om_dc_ticket where hash = p_ticket.hash;
  else update om_dc_ticket set tries = tries + 1 where hash = p_ticket.hash; end if;
  return false;
end $$;

-- 이어 둔 계정으로 들어가기. 관리자 계정은 비밀번호까지 맞아야 한다(디스코드가 털려도 관리자 자리는 안 넘어가게). 틀리면 null
create or replace function public.om_dc_login(p_ticket text, p_uid text, p_device text, p_pw text default null) returns text
language plpgsql security definer set search_path = public as $$
declare t om_dc_ticket;
begin
  t := om_dc_ticket_get(p_ticket);
  if not exists (select 1 from om_discord where uid = p_uid and did = t.did) then raise exception '이 디스코드에 이어 둔 계정이 아닙니다'; end if;
  if (select admin from om_users where uid = p_uid) and not om_dc_pw(t, p_uid, p_pw) then return null; end if;
  delete from om_dc_ticket where hash = t.hash;
  return om_sess_new(p_uid, p_device);
end $$;

create or replace function public.om_dc_attach(p_uid text, p_ticket public.om_dc_ticket) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from om_discord where uid = p_uid and did <> p_ticket.did) then
    raise exception '이미 다른 디스코드에 이어진 계정입니다. 관리자에게 풀어 달라고 해 주세요';
  end if;
  insert into om_discord(uid, did, dname) values (p_uid, p_ticket.did, p_ticket.dname)
    on conflict (uid) do update set dname = excluded.dname;
  delete from om_dc_ticket where hash = p_ticket.hash;
end $$;

-- 쓰던 계정 잇기 ①: 아이디 · 비밀번호로 확인하고 바로 들어간다. 비밀번호가 틀리면 null
create or replace function public.om_dc_link_pw(p_ticket text, p_id text, p_pw text, p_device text) returns text
language plpgsql security definer set search_path = public as $$
declare t om_dc_ticket; id text := lower(trim(coalesce(p_id, '')));
begin
  t := om_dc_ticket_get(p_ticket);
  if not om_dc_pw(t, id, p_pw) then return null; end if;
  perform om_dc_attach(id, t);
  return om_sess_new(id, p_device);
end $$;

-- 쓰던 계정 잇기 ②: 이미 로그인해 있는 계정에
create or replace function public.om_dc_link(p_token text, p_ticket text) returns text
language plpgsql security definer set search_path = public as $$
declare t om_dc_ticket; u text;
begin
  u := om_uid(p_token);
  if u is null then raise exception '로그인이 끝났습니다'; end if;
  t := om_dc_ticket_get(p_ticket);
  perform om_dc_attach(u, t);
  return u;
end $$;

-- 처음 온 사람: 디스코드 이름으로 아이디를 만든다. 비밀번호는 아무도 모르는 값
create or replace function public.om_dc_signup(p_ticket text, p_name text, p_device text) returns text
language plpgsql security definer set search_path = public as $$
declare t om_dc_ticket; base text; id text; n int := 1;
begin
  t := om_dc_ticket_get(p_ticket);
  base := left(regexp_replace(lower(t.uname), '[^a-z0-9_.-]', '', 'g'), 16);
  if length(base) < 3 then base := 'dc' || right(t.did, 6); end if;
  id := base;
  while exists (select 1 from om_users where uid = id) loop
    n := n + 1;
    id := base || n;
  end loop;
  insert into om_users(uid, pw, name, admin, ok)
    values (id, extensions.crypt(encode(extensions.gen_random_bytes(24), 'hex'), extensions.gen_salt('bf')),
            left(coalesce(nullif(trim(p_name), ''), nullif(t.dname, ''), id), 30), false, not (select wait_new from om_dc_conf));
  perform om_dc_attach(id, t);
  return om_sess_new(id, p_device);
end $$;

-- 지금 로그인한 계정의 디스코드 (로그인이 끝났으면 null)
create or replace function public.om_dc_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u text;
begin
  u := om_uid(p_token);
  if u is null then return null; end if;
  return (select jsonb_build_object('uid', x.uid, 'name', x.name, 'admin', x.admin, 'ok', x.ok, 'linked', d.uid is not null, 'dname', coalesce(d.dname, ''))
          from om_users x left join om_discord d on d.uid = x.uid where x.uid = u);
end $$;

-- 관리자: 잘못 이은 디스코드 풀기 (그 계정의 로그인도 모두 끊는다)
create or replace function public.om_dc_unlink(p_token text, p_uid text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not om_is_admin(p_token) then raise exception '관리자만'; end if;
  delete from om_discord where uid = p_uid;
  delete from om_sess where uid = p_uid and hash <> om_hash(p_token);
  return true;
end $$;

-- 관리자: 새 계정 승인 (p_ok 를 끄면 그 계정은 제작기 자료를 저장하지 못한다)
create or replace function public.om_admin_ok(p_token text, p_uid text, p_ok boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not om_is_admin(p_token) then raise exception '관리자만'; end if;
  update om_users set ok = coalesce(p_ok, false) where uid = p_uid;
  return found;
end $$;

-- 내 계정이 들어가 있는 기기들. id 는 끊을 때 쓰는 번호일 뿐 로그인 표가 아니다
create or replace function public.om_sess_list(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u text := om_uid(p_token);
begin
  if u is null then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', left(s.hash, 16), 'device', s.device, 'created_at', s.created_at, 'last_at', s.last_at,
            'me', s.hash = om_hash(p_token)) order by s.hash = om_hash(p_token) desc, s.last_at desc), '[]'::jsonb)
          from om_sess s where s.uid = u and s.last_at > now() - interval '30 days');
end $$;

-- 내 다른 기기를 로그아웃시킨다. p_id 가 없으면 지금 기기만 남기고 모두. 끊은 수를 준다
create or replace function public.om_sess_out(p_token text, p_id text) returns integer
language plpgsql security definer set search_path = public as $$
declare u text := om_uid(p_token); n integer;
begin
  if u is null then raise exception '로그인이 끝났습니다'; end if;
  delete from om_sess where uid = u and hash <> om_hash(p_token) and (p_id is null or left(hash, 16) = p_id);
  get diagnostics n = row_count;
  return n;
end $$;

-- 제작기 서명. 비밀구를 받으면 서버가 해시를 내서 붙인다(해시는 시트에 공개돼 있어 해시만으로는 붙여 주지 않는다).
-- 붙은 것이 있으면 그것을 주고, p_set 이면 새 비밀구 · 이름으로 바꾼다. 아무것도 없으면 새 서명을 만든다.
create or replace function public.om_sign(p_token text, p_tool text, p_secret text, p_name text, p_set boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u text; cur om_sign; h text; nm text;
begin
  u := om_uid(p_token);
  if u is null then return null; end if;
  if p_tool not in ('mkm', 'd4e') then raise exception '모르는 도구입니다'; end if;
  select * into cur from om_sign where uid = u and tool = p_tool;
  if cur.uid is not null and not coalesce(p_set, false) then return jsonb_build_object('uid', u, 'hash', cur.hash, 'name', cur.name); end if;
  h := case when coalesce(p_secret, '') <> '' then left(om_hash(p_tool || ':' || p_secret), 24)
            else coalesce(cur.hash, encode(extensions.gen_random_bytes(12), 'hex')) end;
  nm := left(coalesce(nullif(trim(p_name), ''), nullif(cur.name, ''), (select name from om_users where uid = u)), 24);
  insert into om_sign(uid, tool, hash, name) values (u, p_tool, h, nm)
    on conflict (uid, tool) do update set hash = excluded.hash, name = excluded.name, at = now();
  return jsonb_build_object('uid', u, 'hash', h, 'name', nm);
end $$;

-- 아이디 · 비밀번호 문: om_dc_conf 에서 닫을 수 있게
create or replace function public.om_signup(p_id text, p_pw text, p_name text) returns boolean
language plpgsql security definer set search_path = public as $$
declare id text := lower(trim(coalesce(p_id, '')));
begin
  if not (select signup_pw from om_dc_conf) then raise exception '새 가입은 디스코드로만 받습니다'; end if;
  if id !~ '^[a-z0-9_.-]{3,20}$' then raise exception '아이디는 영문 소문자 · 숫자 · _ . - 로 3~20자'; end if;
  if length(coalesce(p_pw, '')) < 4 then raise exception '비밀번호는 4자 이상'; end if;
  if exists (select 1 from om_users where uid = id) then raise exception '이미 있는 아이디입니다'; end if;
  insert into om_users(uid, pw, name, admin)
    values (id, extensions.crypt(p_pw, extensions.gen_salt('bf')), left(coalesce(nullif(trim(p_name), ''), id), 30), not exists (select 1 from om_users where admin));
  return true;
end $$;

create or replace function public.om_login(p_id text, p_pw text, p_device text) returns text
language plpgsql security definer set search_path = public as $$
declare id text := lower(trim(coalesce(p_id, ''))); h text;
begin
  -- 비밀번호를 보기 전에 막는다 (뒤에 막으면 맞는 비밀번호인지 떠보는 데 쓰인다)
  if not (select login_pw or id = any(pw_keep) from om_dc_conf) then raise exception '이제 디스코드로 로그인해 주세요'; end if;
  select pw into h from om_users where uid = id;
  if h is null or h <> extensions.crypt(coalesce(p_pw, ''), h) then
    perform pg_sleep(0.4);
    return null;
  end if;
  return om_sess_new(id, p_device);
end $$;

-- 관리자 목록에 디스코드 이름(dc)과 승인(ok)을 더한다. 나머지는 patch_2026-10-23_계정.sql 과 같다
create or replace function public.om_admin_list(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not om_is_admin(p_token) then raise exception '관리자만'; end if;
  return jsonb_build_object(
    'users', (select coalesce(jsonb_agg(jsonb_build_object('uid', u.uid, 'name', u.name, 'admin', u.admin, 'created_at', u.created_at, 'last_at', u.last_at, 'ok', u.ok,
                'dc', (select d.dname from om_discord d where d.uid = u.uid),
                'devices', (select count(*) from om_sess s where s.uid = u.uid),
                'rooms', (select coalesce(jsonb_agg(jsonb_build_object('room', m.room, 'name', r.name, 'role', m.role, 'seat', m.seat)), '[]'::jsonb)
                          from om_members m join om_rooms r on r.id = m.room where m.uid = u.uid))
              order by u.created_at), '[]'::jsonb) from om_users u),
    'rooms', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'accountOnly', coalesce((r.settings->>'accountOnly')::boolean, false)) order by r.created_at desc), '[]'::jsonb) from om_rooms r));
end $$;

-- 안에서만 부르는 것은 밖에서 못 부르게, 나머지는 공개 키로 부른다
revoke all on function public.om_sess_new(text, text), public.om_dc_ticket_new(text, text, text), public.om_dc_ticket_get(text), public.om_dc_pw(public.om_dc_ticket, text, text),
  public.om_dc_attach(text, public.om_dc_ticket) from public, anon, authenticated;
grant execute on function public.om_dc_ticket_new(text, text, text) to service_role;
revoke all on function public.om_dc_conf(), public.om_dc_login(text, text, text, text), public.om_dc_link_pw(text, text, text, text), public.om_dc_link(text, text),
  public.om_dc_signup(text, text, text), public.om_dc_me(text), public.om_dc_unlink(text, text), public.om_admin_ok(text, text, boolean),
  public.om_sess_list(text), public.om_sess_out(text, text), public.om_sign(text, text, text, text, boolean) from public;
grant execute on function public.om_dc_conf(), public.om_dc_login(text, text, text, text), public.om_dc_link_pw(text, text, text, text), public.om_dc_link(text, text),
  public.om_dc_signup(text, text, text), public.om_dc_me(text), public.om_dc_unlink(text, text), public.om_admin_ok(text, text, boolean),
  public.om_sess_list(text), public.om_sess_out(text, text), public.om_sign(text, text, text, text, boolean) to anon, authenticated;
notify pgrst, 'reload schema';
