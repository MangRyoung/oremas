-- 2026-12-29 보안 다지기 — 망령 「우리도 슬슬 제작물들 보안조치를 전체적으로 검토하자고」 「개선할거 있으면 바로 해놓고」
-- 로그인한 사람이 쓰는 기능은 그대로 두고, 계정 없이 바깥에서 되던 것만 막는다. 여러 번 돌려도 된다.
-- 로그인(om_users · om_sess · om_login)과 제작기 표 docs 의 잠금은 …디스코드로그인.sql · …제작기자료잠금.sql 이 맡는다.

/* ── 1) 표에 직접 쓰는 권한 걷기 — 쓰기는 모두 함수(security definer)가 하고, 제작기 표 docs 만 직접 쓴다 */
do $do$
declare t text;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and c.relname <> 'docs' loop
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from anon, authenticated', t);
  end loop;
end $do$;
revoke truncate, references, trigger on public.docs from anon, authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;

/* ── 2) 계정 없이 캠페인 만들기 막기 — 캠페인은 로그인한 계정이 nt_camp_new 로 만든다(안에서 nt_create 를 부른다) */
revoke execute on function public.nt_create(text, text) from public, anon, authenticated;

/* ── 3) 계정 없이 새 자리에 앉기 막기 — 예전에 앉아 둔 자리와 GM 이 준 좌석 링크는 그대로 쓴다 */
/* 세션 노트: 빈 자리를 아무 비밀구로나 차지하면 그 자리의 비공개 칸(pcp · pl:좌석)까지 보였다 */
create or replace function public.nt_claim(p_camp text, p_seat text, p_secret text, p_name text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $fn$
declare cur nt_auth%rowtype; u text; mem record;
begin
  if left(coalesce(p_secret, ''), 2) = 'u:' then
    u := om_uid(substr(p_secret, 3));
    if u is null then raise exception '로그인이 끝났습니다 — 다시 로그인해 주세요'; end if;
    select role, seat into mem from nt_members where camp = p_camp and uid = u;
    if not found then raise exception '이 캠페인 권한이 없습니다 — 캠페인을 다시 열어 주세요'; end if;
    if mem.role = 'gm' then raise exception 'GM 계정은 자리에 앉지 않습니다'; end if;
    if coalesce(p_seat, '') = '' then update nt_members set seat = '' where camp = p_camp and uid = u; return true; end if;
    if lower(p_seat) = 'gm' then raise exception '좌석 id 가 잘못되었습니다'; end if;
    if not exists (select 1 from nt_docs where camp = p_camp and kind = 'pc' and id = p_seat and vis = 'pub') then raise exception '공개된 PC 시트가 아니에요 — GM 이 「모두」로 공개하면 앉을 수 있어요'; end if;
    if exists (select 1 from nt_members where camp = p_camp and seat = p_seat and uid <> u) then return false; end if;
    if exists (select 1 from nt_auth where camp = p_camp and role = 'pl' and seat = p_seat) then return false; end if;
    if coalesce((select data->>'claimMode' from nt_camp where id = p_camp), 'pub') = 'approve' then raise exception '이 캠페인은 GM 승인 뒤에 앉아요 — 노트를 새로 고쳐 주세요'; end if;
    update nt_members set seat = p_seat where camp = p_camp and uid = u;
    return true;
  end if;
  if p_seat is null or p_seat = '' or lower(p_seat) = 'gm' then raise exception '좌석 id 가 잘못되었습니다'; end if;
  if length(coalesce(p_secret,'')) < 4 then raise exception '비밀구가 너무 짧습니다 (4자 이상)'; end if;
  select * into cur from nt_auth where camp = p_camp and role = 'pl' and seat = p_seat;
  if found then
    if cur.hash = nt_hash(p_secret) then update nt_auth set name = coalesce(p_name, name) where camp = p_camp and role = 'pl' and seat = p_seat; return true; end if;
    return false;
  end if;
  if exists (select 1 from nt_members where camp = p_camp and seat = p_seat) then return false; end if;
  raise exception '계정으로 로그인해야 앉을 수 있어요';
end 
$fn$;

/* 웹툴: 방 번호만 알면 계정 없이 앉아 게시판 → 디스코드로 글을 보낼 수 있었다 */
create or replace function public.om_claim_seat(p_room text, p_seat text, p_secret text, p_name text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $fn$
declare cur om_auth%rowtype; w text; u text; mem record;
begin
  if p_seat is null or p_seat = '' then raise exception '좌석 id 가 없습니다'; end if;
  if lower(p_seat) = 'gm' then raise exception '이 좌석 id 는 쓸 수 없습니다'; end if;
  w := om_who(p_room, p_secret);
  if w = 'gm' then
    if p_name is null then
      delete from om_auth where room = p_room and role = 'seat' and seat = p_seat;
      update om_members set seats = array_remove(seats, p_seat),
          seat = case when seat = p_seat then coalesce((array_remove(seats, p_seat))[1], '') else seat end
        where room = p_room and (seat = p_seat or p_seat = any(seats));
      update om_state set data = data #- array['seats', p_seat], v = v + 1, updated_at = now() where room = p_room;
    end if;
    return true;
  end if;
  if left(coalesce(p_secret,''), 2) = 'u:' then
    u := om_uid(substr(p_secret, 3));
    if u is null then raise exception '로그인이 끝났습니다 — 다시 로그인해 주세요'; end if;
    if om_seat_taken(p_room, p_seat, u) then return false; end if;
    if exists (select 1 from om_members where room = p_room and uid = u and role = 'gm') then raise exception 'GM 계정은 자리에 앉지 않습니다'; end if;
    if coalesce((select (settings->>'accountOnly')::boolean from om_rooms where id = p_room), false)
       and not exists (select 1 from om_members where room = p_room and uid = u and role = 'pl') then
      raise exception '계정 전용 방이라 PL 권한을 받은 계정만 앉을 수 있습니다 — 관리자에게 부탁해 주세요';
    end if;
    -- 옮기기: 지금 자리만 새 자리로 바꾼다 (다른 내 자리는 그대로)
    insert into om_members(room, uid, role, seat, seats) values (p_room, u, 'pl', p_seat, array[p_seat])
      on conflict (room, uid) do update set seat = excluded.seat,
        seats = om_uniq(array_remove(om_members.seats, om_members.seat) || array[p_seat]);
  else
    select * into cur from om_auth where room = p_room and role = 'seat' and seat = p_seat;
    if exists (select 1 from om_members where room = p_room and (seat = p_seat or p_seat = any(seats))) then return false; end if;
    if not found then
      raise exception '계정으로 로그인해야 앉을 수 있습니다';
    elsif cur.hash = om_hash(p_secret) then
      update om_auth set name = coalesce(p_name, name) where room = p_room and role = 'seat' and seat = p_seat;
    else
      return false;
    end if;
  end if;
  update om_state set data = jsonb_set(data, array['seats', p_seat], jsonb_build_object('name', coalesce(p_name,''), 'at', now()), true), v = v + 1 where room = p_room;
  insert into om_log(room, kind, who, data)
    select p_room, 'sys', '', jsonb_build_object('t', coalesce(p_name,'누군가') || ' 님이 「' || coalesce((select p.data#>>array['trainers',p_seat,'name'] from om_part p where p.room = p_room and p.k = 'battle'), s.data#>>array['battle','trainers',p_seat,'name'], p_seat) || '」 자리에 앉았다.')
    from om_state s where s.room = p_room;
  return true;
end 
$fn$;

/* ── 4) 디스코드로 나가는 길 */
/* 모든 캠페인의 로그방을 바꾸는 것은 관리자만 — 아무 계정이나 캠페인을 하나 만들면 그 GM 으로서 바꿀 수 있었다 */
create or replace function public.nt_log_hook_put(p_camp text, p_secret text, p_url text, p_thread text, p_on boolean, p_all boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $fn$
declare u text; t text; k text;
begin
  if nt_who(p_camp, p_secret) is distinct from 'gm' then raise exception 'GM 만 바꿀 수 있습니다'; end if;
  if p_all and not (left(p_secret, 2) = 'u:' and om_is_admin(substr(p_secret, 3))) then
    raise exception '「다른 캠페인도」 는 관리자만 켤 수 있어요 — 끄고 저장하면 이 캠페인에만 적용돼요';
  end if;
  u := btrim(coalesce(p_url, nt_log_hook_for(p_camp)->>'url'));
  if u <> '' and u !~ '^https://((ptb|canary)\.)?discord(app)?\.com/api(/v\d+)?/webhooks/\d+/[A-Za-z0-9_-]+/?$' then
    raise exception '디스코드 웹후크 주소가 아닙니다 (discord.com/api/webhooks/… 꼴이어야 해요)';
  end if;
  t := coalesce(substring(btrim(coalesce(p_thread, '')) from '(\d{15,25})/?$'), '');
  k := case when p_all then '*' else p_camp end;
  insert into nt_log_hook(camp, url, thread, "on", by) values (k, u, t, coalesce(p_on, true), p_camp)
  on conflict (camp) do update set url = excluded.url, thread = excluded.thread, "on" = excluded."on", by = excluded.by, at = now();
  if p_all then delete from nt_log_hook where camp = p_camp; end if;
  return nt_log_hook_get(p_camp, p_secret);
end 
$fn$;

/* 한 사람이 1분에 10줄까지 — 계정이 털려도 게시판과 디스코드가 도배되지 않게 (지금까지 가장 많았던 때가 방 하나에 1분 3줄) */
create or replace function public.om_bbs_post(p_room text, p_secret text, p_board text, p_parent bigint, p_who jsonb, p_anon boolean, p_body text, p_img text)
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public'
as $fn$
declare me text; nid bigint; hb boolean;
begin
  me := om_who(p_room, p_secret);
  p_room := om_bbs_main(p_room);   -- 11-07 따라가는 방은 주 방의 게시판
  if me is null then raise exception '방에 앉은 사람만 글을 쓸 수 있습니다'; end if;
  if (p_body is null or btrim(p_body) = '') and coalesce(p_img, '') = '' then raise exception '빈 글'; end if;
  if length(coalesce(p_body, '')) > 4000 then raise exception '글이 너무 깁니다 (4000자)'; end if;
  if length(coalesce(p_img, '')) > 1000 then raise exception '그림 주소가 너무 깁니다'; end if;
  if p_who is null or jsonb_typeof(p_who) <> 'object' or length(p_who::text) > 2048 then raise exception '잘못된 글쓴이'; end if;
  if (select count(*) from om_bbs where room = p_room and w = me and at > now() - interval '1 minute') >= 10 then
    raise exception '글을 너무 빨리 올리고 있어요 — 1분 뒤에 다시 올려 주세요';
  end if;
  if p_board = 'free' and not exists (select 1 from om_bbs_board where room = p_room and id = 'free') then
    insert into om_bbs_board(room, id, name, descr, w, ord) values (p_room, 'free', '자유게시판', '아무 이야기나', 'gm', 0) on conflict do nothing;
  end if;
  select hidden into hb from om_bbs_board where room = p_room and id = p_board;
  if not found then raise exception '그 게시판이 없습니다'; end if;
  if hb and me <> 'gm' then raise exception '숨긴 게시판입니다'; end if;
  if p_parent is not null and not exists (select 1 from om_bbs where room = p_room and id = p_parent and board = p_board and parent is null and not del) then
    raise exception '댓글을 달 글이 없습니다';
  end if;
  if (select count(*) from om_bbs where room = p_room) >= 5000 then raise exception '게시판이 가득 찼습니다 (5000줄) — GM 이 오래된 글을 정리해 주세요'; end if;
  insert into om_bbs(room, board, parent, w, who, anon, body, img)
    values (p_room, p_board, p_parent, me, p_who, coalesce(p_anon, false), coalesce(p_body, ''), coalesce(p_img, ''))
    returning id into nid;
  return nid;
end 
$fn$;

/* 디스코드로는 방마다 1분에 12줄까지만 보낸다 */
create or replace function public.om_bbs_dc_fire()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $fn$
declare h record; hid boolean;
begin
  begin
    select * into h from om_bbs_hook where room = new.room;
    if not found or not h."on" or h.url = '' then return new; end if;
    if new.parent is not null and not h.cm then return new; end if;
    select hidden into hid from om_bbs_board where room = new.room and id = new.board;
    if coalesce(hid, false) then return new; end if;
    if jsonb_array_length(h.boards) > 0 and not (h.boards ? new.board) then return new; end if;
    if (select count(*) from om_bbs where room = new.room and at > now() - interval '1 minute') > 12 then return new; end if;
    perform net.http_post(url := h.url, body := om_bbs_dc_payload(new),
      params := case when h.thread <> '' then jsonb_build_object('thread_id', h.thread) else '{}'::jsonb end,
      timeout_milliseconds := 5000);
  exception when others then null;
  end;
  return new;
end 
$fn$;

/* ── 5) 한 번에 밀어 넣는 양 */
/* 로그 한 줄 64KB 까지 (지금까지 가장 긴 줄이 1.8KB) */
create or replace function public.om_log_add(p_room text, p_secret text, p_kind text, p_who text, p_data jsonb)
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public'
as $fn$
declare w text; nid bigint;
begin
  w := om_who(p_room, p_secret);
  if w is null then raise exception '권한이 없습니다'; end if;
  if w <> 'gm' and p_kind not in ('chat','whisper','dice','battle') then raise exception '좌석은 이 종류의 로그를 쓸 수 없습니다'; end if;  -- battle: 플레이어가 발동한 효과 · 공격 · 포텐셜 카드
  if octet_length(coalesce(p_data, '{}'::jsonb)::text) > 65536 or length(coalesce(p_who, '')) > 200 then raise exception '로그 한 줄이 너무 큽니다'; end if;
  insert into om_log(room, kind, who, data) values (p_room, coalesce(p_kind,'chat'), coalesce(p_who,''), coalesce(p_data,'{}'::jsonb) || jsonb_build_object('from', w))
  returning id into nid;
  return nid;
end 
$fn$;

/* 그림 올리기: 로그인 없이 쓰는 제작기도 올리므로 문은 열어 두되, 한 시간에 300장 · 300MB 까지만 (지금까지 가장 많았던 때가 113장 · 16MB) */
create or replace function public.om_img_room()
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public'
as $fn$
  select count(*) < 300 and coalesce(sum((metadata->>'size')::bigint), 0) < 300000000
    from storage.objects where bucket_id = 'oremas' and created_at > now() - interval '1 hour'
$fn$;
drop policy if exists "oremas img insert" on storage.objects;
create policy "oremas img insert" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'oremas' and public.om_img_room());
