-- 제작기 자료(docs) 잠그기 (2026-12-29 망령 「이것도 처리해 오히려 DB가 관리 더 중요해」)
-- 지금까지는 공개 키만 알면 누구나 docs 를 고치고 지울 수 있었다. 이제 om_dc_conf.docs_lock 을 켜면 로그인한 계정만 된다.
-- 계정은 요청 머리글 x-om-token(로그인 표)으로 안다 — 브라우저 쪽은 웹툴 js/dcauth.js 의 OM_DC.fetch 한 곳에서 붙인다.
-- 켜기 전에도 머리글이 오면 누가 고쳤는지(who) 남긴다. 읽기는 그대로 열려 있다(실시간 구독이 머리글을 못 보내서).
-- 먼저 들어가 있어야 하는 것: patch_2026-12-29_디스코드로그인.sql. 여러 번 돌려도 된다.
begin;

-- 이 요청을 보낸 계정 (없으면 null)
create or replace function public.om_req_uid() returns text
language plpgsql security definer set search_path = public as $$
begin
  return om_uid(nullif(current_setting('request.headers', true), '')::json ->> 'x-om-token');
end $$;

create or replace function public.om_docs_locked() returns boolean
language sql stable security definer set search_path = public as $$ select coalesce((select docs_lock from om_dc_conf), false) $$;

alter table public.docs_history add column if not exists who text;      -- 그 판을 쓴 계정
alter table public.docs_history add column if not exists by_uid text;   -- 그 판을 바꾸거나 지운 계정

-- 지금 판을 쓴 계정. docs 는 누구나 읽으므로 아이디가 새지 않게 따로 둔다(함수로만 본다)
create table if not exists public.docs_last (
  kind text not null,
  id   text not null,
  who  text,
  primary key (kind, id)
);
alter table public.docs_last enable row level security;
revoke all on public.docs_last from anon, authenticated;

-- 정책(RLS) 대신 트리거로 막는다: 정책이면 지우기가 「0줄 지움」 으로 조용히 끝나 화면이 지워진 줄 안다.
create or replace function public.docs_gate() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and om_docs_locked() and om_req_uid() is null then
    raise exception '로그인해야 저장하거나 지울 수 있습니다' using errcode = 'PT401';
  end if;
  return null;
end $$;
drop trigger if exists docs_gate on public.docs;
create trigger docs_gate before insert or update or delete on public.docs for each statement execute function public.docs_gate();

create or replace function public.docs_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare me text := om_req_uid(); was text;
begin
  if tg_op = 'INSERT' then
    insert into docs_last(kind, id, who) values (new.kind, new.id, me) on conflict (kind, id) do update set who = excluded.who;
    return null;
  end if;
  if tg_op = 'DELETE' or old.updated_at < now() - interval '5 minutes' then
    select l.who into was from docs_last l where l.kind = old.kind and l.id = old.id;
    insert into docs_history(kind, id, data, op, who, by_uid) values (old.kind, old.id, old.data, tg_op, was, me);
  end if;
  if tg_op = 'DELETE' then
    delete from docs_last where kind = old.kind and id = old.id;
  else
    insert into docs_last(kind, id, who) values (new.kind, new.id, me) on conflict (kind, id) do update set who = excluded.who;
  end if;
  if random() < 0.01 then delete from docs_history where at < now() - interval '30 days'; end if;
  return null;
end $$;
drop trigger if exists docs_audit on public.docs;
create trigger docs_audit after insert or update or delete on public.docs for each row execute function public.docs_audit();

-- 되돌리기 화면에 계정 이름을 같이 준다. 돌려주는 칸이 늘어 지우고 다시 만든다
drop function if exists public.mk_history(text, integer);
create function public.mk_history(doc_path text, lim integer default 30)
returns table(hid bigint, op text, at timestamptz, data jsonb, who text)
language sql stable security definer set search_path = public as $$
  select h.hid, h.op, h.at, h.data, coalesce(u.name, h.who, '')
    from public.docs_history h left join public.om_users u on u.uid = h.who
   where h.kind = split_part(doc_path, '/', 1)
     and h.id   = substr(doc_path, length(split_part(doc_path, '/', 1)) + 2)
   order by h.at desc, h.hid desc
   limit greatest(1, least(coalesce(lim, 30), 200)) $$;

-- 지금 판을 마지막으로 고친 계정 이름 (로그인 안 하고 고친 것 · 12-29 앞의 것은 빈 글)
create or replace function public.mk_who(doc_path text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(u.name, l.who) from public.docs_last l left join public.om_users u on u.uid = l.who
    where l.kind = split_part(doc_path, '/', 1) and l.id = substr(doc_path, length(split_part(doc_path, '/', 1)) + 2)), '') $$;

drop function if exists public.mk_deleted(text, timestamptz);
create function public.mk_deleted(doc_kind text, since timestamptz default (now() - interval '30 days'))
returns table(id text, at timestamptz, data jsonb, who text)
language sql stable security definer set search_path = public as $$
  select d.id, d.at, d.data, coalesce(u.name, d.by_uid, '')
    from (
      select distinct on (h.id) h.id, h.at, h.data, h.by_uid
        from public.docs_history h
       where h.kind = doc_kind and h.op = 'DELETE' and h.at >= coalesce(since, now() - interval '30 days')
       order by h.id, h.at desc, h.hid desc
    ) d left join public.om_users u on u.uid = d.by_uid
   where not exists (select 1 from public.docs x where x.kind = doc_kind and x.id = d.id)
   order by d.at desc
   limit 300 $$;

create or replace function public.mk_snapshot(doc_path text) returns boolean
language plpgsql security definer set search_path = public as $$
declare k text := split_part(doc_path, '/', 1); i text := substr(doc_path, length(split_part(doc_path, '/', 1)) + 2); n int;
begin
  if om_docs_locked() and om_req_uid() is null then
    raise exception '로그인해야 저장하거나 지울 수 있습니다' using errcode = 'PT401';
  end if;
  insert into public.docs_history(kind, id, data, op, who, by_uid)
    select d.kind, d.id, d.data, 'SNAPSHOT', (select l.who from docs_last l where l.kind = d.kind and l.id = d.id), om_req_uid()
      from public.docs d where d.kind = k and d.id = i;
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke truncate, trigger, references on public.docs from anon, authenticated;
revoke all on function public.om_req_uid(), public.om_docs_locked(), public.mk_history(text, integer), public.mk_deleted(text, timestamptz), public.mk_who(text) from public;
grant execute on function public.om_req_uid(), public.om_docs_locked(), public.mk_history(text, integer), public.mk_deleted(text, timestamptz), public.mk_who(text) to anon, authenticated, service_role;
commit;
notify pgrst, 'reload schema';
