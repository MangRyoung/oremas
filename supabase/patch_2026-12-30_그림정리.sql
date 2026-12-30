-- 12-30 망령 「이미지 쌓이거나 잘못 넣은 것도 아마 현재 삭제 안 되고 유지되는 상태일 거 같은데, 이렇게 이미지 관리 시스템 만들어두면」 · 「세션노트 제작기 4판 모두」
-- 화면은 js/imgbox.js(업로더 장의 「내 이미지」 탭). 여러 번 돌려도 된다. 쓰는 것은 관리자 계정뿐이다.
--   om_img       그림마다의 이름 · 탭 · 휴지통에 넣은 때
--   om_img_go    지금 지워도 된다고 확인이 끝난 그림(10분만 산다). 저장소의 삭제 정책이 이 표만 본다 — 그래서 화면이 틀려도 쓰는 그림은 못 지운다
-- 되돌리기: drop policy "oremas img go select" on storage.objects; drop policy "oremas img go delete" on storage.objects; 그러면 전처럼 아무도 못 지운다.

create table if not exists om_img (name text primary key, label text not null default '', tab text not null default '', trash_at timestamptz, trash_by text);
create table if not exists om_img_go (name text primary key, by_uid text, at timestamptz not null default now());
-- keep = 지우지 않기로 한 까닭. 이 DB 밖(다른 사이트에 올린 로그 페이지 · 내려받은 파일)에서 쓰는 그림은 여기서 셀 수 없어 손으로 적어 둔다
alter table om_img add column if not exists keep text not null default '';
alter table om_img enable row level security;
alter table om_img_go enable row level security;
revoke all on om_img, om_img_go from public, anon, authenticated;

-- 글 속의 저장소 그림 주소 → 파일 경로. 로그 정리기는 줄마다 붙는 스탠딩 주소를 '~stands/…' 로 줄여 적는다(logtool 의 MTL_ST_URL) → 그것도 읽는다
create or replace function om_img_paths(t text) returns setof text language sql immutable as $$
  select distinct m[1] from regexp_matches(t, '(?:/public/oremas/|~)([A-Za-z0-9_/.-]+\.(?:webp|png|jpe?g|gif|svg))', 'g') m
$$;

create or replace function om_img_admin(p_token text) returns text language plpgsql security definer set search_path to 'public' as $$
begin
  if not om_is_admin(p_token) then raise exception '관리자 계정만 쓸 수 있어요'; end if;
  return om_uid(p_token);
end $$;

-- 그림이 쓰이는 곳. grade 1 = 지금 쓰는 자료 · 2 = 지난 채팅 · 전당 · 저장본 · 3 = 변경 이력 · 옛 백업(지워도 화면에는 안 보인다)
-- 한 번에 다 훑으면 몇 초가 걸려 갈래(p_part)로 나눠 부른다. 볼 권한이 없는 문서는 이름 대신 「볼 수 없는 …」 으로만 적는다
create or replace function om_img_refs(p_token text, p_part text) returns table(path text, tool text, place text, grade int)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare me4 text := case when p_part = 'maker' then d4e_me() end;
begin
  if p_part = 'maker' then
    return query
      select x.p, case when d.kind like 'dnd4e%' then 'd4e' else 'maker' end,
        case
          when d.kind = 'pokemon' then coalesce(nullif(t.data -> 'data' ->> 'name', ''), '이름 없음') || ' · ' || coalesce(nullif(d.data -> 'data' ->> 'name', ''), '이름 없는 포켓몬')
          when d.kind = 'trainers' then coalesce(nullif(d.data -> 'data' ->> 'name', ''), '이름 없는 트레이너')
          when d.kind = 'dbedit' then 'DB · ' || coalesce(d.data ->> 'key', d.id)
          when d.kind in ('dnd4e_enc', 'dnd4e_mon', 'dnd4e_house') and not (case when d.kind = 'dnd4e_house' then d4e_arma_ok(d.id, d.data, me4, d4e_given()) else d4e_sees(d.kind, d.id, d.data, me4) end) then '볼 수 없는 4판 자료'
          else d.kind || ' · ' || coalesce(d.data ->> 'name', d.data ->> 'n', d.id)
        end, 1
      from docs d cross join lateral om_img_paths(d.data::text) x(p)
      left join docs t on d.kind = 'pokemon' and t.kind = 'trainers' and t.id = d.data ->> 'tid'
      where d.kind not like 'mtlog%' and d.kind not like 'sgdb\_%' and d.kind <> 'dnd4e_encmap';
  elsif p_part = 'logs' then
    return query
      select x.p, 'notes', '로그 · ' || coalesce(d.data ->> 'title', d.id), 2 from docs d cross join lateral om_img_paths(d.data::text) x(p) where d.kind like 'mtlog%'
      union all
      select i.name, 'out', i.keep, 2 from om_img i where i.keep <> ''
      union all
      select x.p, 'maker', '옛 백업', 3 from docs d cross join lateral om_img_paths(d.data::text) x(p) where d.kind like 'sgdb\_%'
      union all
      select x.p, 'd4e', '4판 조우 맵', 1 from docs d cross join lateral om_img_paths(d.data::text) x(p) where d.kind = 'dnd4e_encmap';
  elsif p_part = 'notes' then
    return query
      with who as materialized (select c.id, c.name, nt_who(c.id, 'u:' || p_token) as w from nt_camp c)
      select x.p, 'notes', c.name || ' · ' || case when nt_can_see2(c.w, d.vis, d.kind, d.id)
          then d.kind || ' · ' || coalesce(nullif(d.data ->> 'name', ''), nullif(d.data ->> 'title', ''), d.id) else '볼 수 없는 문서' end, 1
      from nt_docs d join who c on c.id = d.camp cross join lateral om_img_paths(d.data::text) x(p)
      union all
      select x.p, 'notes', c.name || ' · 캠페인 설정', 1 from nt_camp c cross join lateral om_img_paths(c.data::text) x(p)
      union all
      select x.p, 'notes', '그림 부탁 · ' || coalesce(q.title, q.id), 1 from nt_art_req q cross join lateral om_img_paths(concat_ws(' ', q.targets::text, q.url, q.text, q.note)) x(p);
  elsif p_part = 'rooms' then
    return query
      select distinct x.p, 'room', coalesce(r.name, s.room), 1 from (
        select room, data::text t from om_state union all select room, data::text from om_part union all select room, data::text from om_secret
        union all select id, settings::text from om_rooms) s
      left join om_rooms r on r.id = s.room cross join lateral om_img_paths(s.t) x(p)
      union all
      select distinct x.p, 'room', coalesce(r.name, b.room) || ' · 게시판', 1 from om_bbs b left join om_rooms r on r.id = b.room
        cross join lateral om_img_paths(concat_ws(' ', b.img, b.body, b.who::text)) x(p)
      union all
      select x.p, 'room', '웹툴 설정', 1 from om_config f cross join lateral om_img_paths(f.v::text) x(p)
      union all
      -- 주소가 자료가 아니라 코드 · 디스코드 글 · 내보낸 맵툴 토큰에 있는 것. 코드에 새로 박으면 여기에 줄을 더한다
      select o.name, 'room', k.what, k.g from storage.objects o
        join (values ('sg/%', '웹툴 코드 · 시노비 필드', 1), ('dc/%', '디스코드로 보낸 카드', 2), ('cards/silverkey\_v3\_%', '시뮬레이터 작업 기록', 2), ('d4e/%', '4판 맵툴 토큰(내보낸 아르마)', 2)) k(pat, what, g) on o.name like k.pat
      where o.bucket_id = 'oremas';
  elsif p_part = 'past' then
    return query
      select distinct x.p, 'room', coalesce(r.name, s.room) || ' · ' || s.what, 2 from (
        select room, '저장본' what, data::text t from om_snap
        union all select room, '전당', concat_ws(' ', head::text, log, cm::text) from om_hall
        union all select room, '지난 채팅', data::text from om_log where data::text like '%/public/oremas/%'
        union all select room, '방 변경 기록', msg::text from om_patch where msg::text like '%/public/oremas/%') s
      left join om_rooms r on r.id = s.room cross join lateral om_img_paths(s.t) x(p);
  elsif p_part = 'history' then
    return query
      select distinct x.p, 'maker', '제작기 변경 이력', 3 from docs_history h cross join lateral om_img_paths(h.data::text) x(p) where h.kind in ('pokemon', 'trainers', 'dbedit', 'dungeon', 'meta')
      union all
      select distinct x.p, 'notes', '노트 변경 이력', 3 from nt_docs_history h cross join lateral om_img_paths(h.data::text) x(p)
      union all
      select distinct x.p, 'room', '10월 옛 백업', 3 from om_bak_20261026 b cross join lateral om_img_paths(b.data::text) x(p);
  end if;
end $$;

create or replace function om_img_list(p_token text) returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  perform om_img_admin(p_token);
  return jsonb_build_object(
    'objs', (select coalesce(jsonb_agg(jsonb_build_array(o.name, coalesce((o.metadata ->> 'size')::bigint, 0), extract(epoch from o.created_at)::bigint) order by o.created_at desc), '[]') from storage.objects o where o.bucket_id = 'oremas'),
    'meta', (select coalesce(jsonb_agg(jsonb_build_array(i.name, i.label, i.tab, extract(epoch from i.trash_at)::bigint, i.keep)), '[]') from om_img i));
end $$;

create or replace function om_img_uses(p_token text, p_part text) returns jsonb language plpgsql security definer set search_path to 'public' set statement_timeout to '25s' as $$
begin
  perform om_img_admin(p_token);
  return (select coalesce(jsonb_agg(distinct jsonb_build_array(r.path, r.tool, r.place, r.grade)), '[]') from om_img_refs(p_token, p_part) r);
end $$;

-- 이름 · 탭 · 지우지 않기 · 휴지통. p_patch 에 든 칸만 바꾼다 {label, tab, keep, trash: true|false}
create or replace function om_img_set(p_token text, p_names text[], p_patch jsonb) returns int language plpgsql security definer set search_path to 'public' as $$
declare me text := om_img_admin(p_token); n int;
begin
  if coalesce(array_length(p_names, 1), 0) > 2000 then raise exception '한 번에 2000장까지예요'; end if;
  insert into om_img as i (name, label, tab, keep, trash_at, trash_by)
    select o.name, left(coalesce(p_patch ->> 'label', ''), 80), left(coalesce(p_patch ->> 'tab', ''), 30), left(coalesce(p_patch ->> 'keep', ''), 80),
      case when (p_patch ->> 'trash')::boolean then now() end, case when (p_patch ->> 'trash')::boolean then me end
    from storage.objects o where o.bucket_id = 'oremas' and o.name = any(p_names)
  on conflict (name) do update set
    label = case when p_patch ? 'label' then excluded.label else i.label end,
    tab = case when p_patch ? 'tab' then excluded.tab else i.tab end,
    keep = case when p_patch ? 'keep' then excluded.keep else i.keep end,
    trash_at = case when p_patch ? 'trash' then excluded.trash_at else i.trash_at end,
    trash_by = case when p_patch ? 'trash' then excluded.trash_by else i.trash_by end;
  get diagnostics n = row_count;
  return n;
end $$;

-- 영구 삭제 앞의 마지막 확인: 휴지통에 있고 · 올린 지 하루가 넘었고 · 지금 자료와 지난 기록 어디에서도 안 쓰는 것만 om_img_go 에 적는다. 돌려주는 것은 지워도 되는 이름
create or replace function om_img_ready(p_token text, p_names text[]) returns jsonb language plpgsql security definer set search_path to 'public' set statement_timeout to '40s' as $$
declare me text := om_img_admin(p_token); used text[]; good text[];
begin
  if coalesce(array_length(p_names, 1), 0) > 500 then raise exception '한 번에 500장까지예요'; end if;
  select coalesce(array_agg(distinct r.path), '{}') into used
    from unnest(array['maker', 'logs', 'notes', 'rooms', 'past']) part cross join lateral om_img_refs(p_token, part) r where r.grade < 3 and r.path = any(p_names);
  select coalesce(array_agg(o.name), '{}') into good from storage.objects o join om_img i on i.name = o.name
    where o.bucket_id = 'oremas' and o.name = any(p_names) and i.trash_at is not null and o.created_at < now() - interval '1 day' and not o.name = any(used);
  delete from om_img_go where at < now() - interval '10 minutes';
  insert into om_img_go(name, by_uid) select g, me from unnest(good) g on conflict (name) do update set at = now(), by_uid = excluded.by_uid;
  return jsonb_build_object('ok', to_jsonb(good), 'used', to_jsonb(used));
end $$;

-- 파일이 사라진 그림의 줄 걷기
create or replace function om_img_sweep(p_token text) returns int language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  perform om_img_admin(p_token);
  delete from om_img_go g where not exists (select 1 from storage.objects o where o.bucket_id = 'oremas' and o.name = g.name);
  delete from om_img i where not exists (select 1 from storage.objects o where o.bucket_id = 'oremas' and o.name = i.name);
  get diagnostics n = row_count;
  return n;
end $$;

-- 그림 바꾸기: 제작기 · 세션 노트 자료의 주소를 새 그림으로. 그 앞 판은 변경 이력에 남는다. 웹툴 방은 방 상태의 순서 번호가 따로 있어 건드리지 않는다(방에서 시트를 다시 불러오면 바뀐다)
create or replace function om_img_swap(p_token text, p_old text, p_new text) returns jsonb language plpgsql security definer set search_path to 'public' set statement_timeout to '25s' as $$
declare a text := '/public/oremas/' || p_old; b text := '/public/oremas/' || p_new; d record; n_docs int := 0; n_notes int := 0;
begin
  perform om_img_admin(p_token);
  if p_old = p_new or (select count(*) from storage.objects where bucket_id = 'oremas' and name in (p_old, p_new)) <> 2 then raise exception '그림을 찾지 못했어요'; end if;
  for d in select kind, id from docs where kind in ('pokemon', 'trainers', 'dbedit') and strpos(data::text, a) > 0 for update loop
    update docs set data = replace(data::text, a, b)::jsonb where kind = d.kind and id = d.id;
    n_docs := n_docs + 1;
  end loop;
  for d in select n.camp, n.kind, n.id from nt_docs n where strpos(n.data::text, a) > 0 and nt_who(n.camp, 'u:' || p_token) = 'gm' for update loop
    update nt_docs set data = replace(data::text, a, b)::jsonb, updated_at = now() where camp = d.camp and kind = d.kind and id = d.id;
    update nt_camp set updated_at = now() where id = d.camp;
    n_notes := n_notes + 1;
  end loop;
  insert into om_img(name, label, tab) select p_new, label, tab from om_img where name = p_old on conflict (name) do nothing;
  return jsonb_build_object('maker', n_docs, 'notes', n_notes);
end $$;

create or replace function om_img_may(p_name text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from om_img_go where name = p_name and at > now() - interval '10 minutes')
$$;

revoke all on function om_img_admin(text), om_img_refs(text, text), om_img_paths(text) from public, anon, authenticated;
grant execute on function om_img_list(text), om_img_uses(text, text), om_img_set(text, text[], jsonb), om_img_ready(text, text[]), om_img_sweep(text), om_img_swap(text, text, text), om_img_may(text) to anon, authenticated;

-- 저장소: 확인이 끝난 그림만 지울 수 있다(지우기 API 는 보기 권한도 같이 본다)
drop policy if exists "oremas img go select" on storage.objects;
drop policy if exists "oremas img go delete" on storage.objects;
create policy "oremas img go select" on storage.objects for select to anon, authenticated using (bucket_id = 'oremas' and public.om_img_may(name));
create policy "oremas img go delete" on storage.objects for delete to anon, authenticated using (bucket_id = 'oremas' and public.om_img_may(name));
