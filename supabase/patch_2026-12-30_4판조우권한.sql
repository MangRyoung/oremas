-- 4판 제작기 조우 · 몬스터를 「볼 사람」에게만 준다
-- 2026-12-30 망령 「4판 조우제작기 폴더 분류 기능 만들어서 아마조나 릴리랑 운명의 대투기장 따로 나누고 거기도 권한 따라 안보이게 해」
--            망령 「대경기장쪽은 비단화살 외엔 못보게. 나 포함.」 · 망령 「아르마도 구분해둬」
-- 화면에서만 감추지 않고 DB 가 막는다. 부르는 쪽: js/dcauth.js 가 읽기 요청에도 로그인 표(x-om-token)를 붙인다.
--   · 보는 사람 = 로그인한 계정에 붙은 4판 서명(om_sign) 가운데 제작기 GM 목록(docs dnd4e_cfg/gm)에 든 것. 관리자라고 더 보이지 않는다.
--   · 폴더 문서(dnd4e_encfold)의 see = [서명 해시 …]. '*' 가 들어 있으면 GM 모두. 안의 폴더 · 조우 · 맵 · 몬스터(fold)는 윗폴더를 모두 지나야 보인다.
--   · 폴더 밖에 둔 조우 · 몬스터와 see 를 안 정한 맨 위 폴더는 own(만든 사람 · 꺼낸 사람)만 본다. own 도 없으면(옛것) GM 모두.
--   · 아르마(하우스룰 문서 dnd4e_house 의 ID_HOUSE_ARMA_…)는 「보상 전용」만 가린다. 폴더의 set = 그 캠페인의 세팅이고, 그 세팅의 보상 아르마는 폴더의 볼 사람만 본다.
--     캐릭터가 가졌거나(eq.arma · armaBag) 세션 노트에서 도안을 공개하면 모두에게 보인다. 그 밖의 아르마는 PL 이 시트에서 고르는 장비라 전처럼 보인다.
--   · own · see 를 채우는 것은 트리거 하나가 맡는다(제작기 · 세션 노트가 같은 규칙이 되게).
-- 여러 번 돌려도 된다. 급히 되돌리려면: alter policy "docs read" on docs using (true); (나머지 셋도 true)

create or replace function d4e_me() returns text language sql stable security definer set search_path to 'public' as $$
  select s.hash
    from om_sess x join om_sign s on s.uid = x.uid and s.tool = 'd4e'
   where x.hash = om_hash(nullif(current_setting('request.headers', true), '')::json ->> 'x-om-token')
     and x.last_at > now() - interval '30 days'
     and exists (select 1 from docs g where g.kind = 'dnd4e_cfg' and g.id = 'gm' and g.data -> 'hashes' ? s.hash)
$$;

create or replace function d4e_fold(p_id text) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select data from docs where kind = 'dnd4e_encfold' and id = p_id
$$;

create or replace function d4e_has_see(p_fold jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(p_fold -> 'see') = 'array' and p_fold -> 'see' <> '[]'::jsonb
$$;

-- 이 문서를 p_me(서명 해시)가 봐도 되나. 맵 그림은 같은 id 의 조우를 따른다(p_data 는 안 본다)
create or replace function d4e_sees(p_kind text, p_id text, p_data jsonb, p_me text) returns boolean
language plpgsql stable security definer set search_path to 'public' as $$
declare item jsonb := p_data; f jsonb; up jsonb; step int := 0;
begin
  if p_me is null then return false; end if;
  if p_kind = 'dnd4e_encmap' then
    select data into item from docs where kind = 'dnd4e_enc' and id = p_id;
    if not found then return true; end if;
  end if;
  f := case when p_kind = 'dnd4e_encfold' then item else d4e_fold(item ->> 'fold') end;
  if f is null then return coalesce(item ->> 'own', p_me) = p_me; end if;
  while step < 20 loop
    if coalesce(d4e_has_see(f), false) and not (f -> 'see' ?| array[p_me, '*']) then return false; end if;
    up := d4e_fold(f ->> 'p');
    if up is null then return coalesce(d4e_has_see(f), false) or coalesce(f ->> 'own', p_me) = p_me; end if;
    f := up;
    step := step + 1;
  end loop;
  return false;
end $$;

-- 이 폴더가 지금 따르는 see (자기 것이 없으면 윗폴더 것). 폴더를 맨 위로 꺼낼 때 그대로 물려준다
create or replace function d4e_see_of(p_fold jsonb) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare f jsonb := p_fold; step int := 0;
begin
  while f is not null and step < 20 loop
    if d4e_has_see(f) then return f -> 'see'; end if;
    f := d4e_fold(f ->> 'p');
    step := step + 1;
  end loop;
  return null;
end $$;

create or replace function d4e_stamp() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare me text := d4e_me(); old_d jsonb; k text; at_key text := case when new.kind = 'dnd4e_encfold' then 'p' else 'fold' end; was text; now_at text; kept jsonb;
begin
  select data into old_d from docs where kind = new.kind and id = new.id;
  -- 옛 화면이 이 칸들을 모르고 저장해도 잃지 않게
  foreach k in array case when new.kind = 'dnd4e_encfold' then array['own', 'see', 'set'] else array['own', 'fold'] end loop
    if old_d ? k and not new.data ? k then new.data := new.data || jsonb_build_object(k, old_d -> k); end if;
  end loop;
  was := coalesce(old_d ->> at_key, '');
  now_at := case when d4e_fold(new.data ->> at_key) is null then '' else new.data ->> at_key end;
  if me is null or now_at <> '' or (old_d is not null and was = '') then return new; end if;
  -- 여기부터: 폴더 밖(맨 위)에 새로 만들었거나 폴더에서 꺼낸 것
  if new.kind = 'dnd4e_encfold' and not coalesce(d4e_has_see(new.data), false) then
    kept := d4e_see_of(d4e_fold(was));
    if kept is not null then new.data := new.data || jsonb_build_object('see', kept); end if;
  end if;
  new.data := new.data || jsonb_build_object('own', me);
  return new;
end $$;

drop trigger if exists d4e_stamp on docs;
create trigger d4e_stamp before insert on docs for each row
  when (new.kind in ('dnd4e_enc', 'dnd4e_encfold', 'dnd4e_mon')) execute function d4e_stamp();

-- 안에 남은 것이 있는 폴더는 지워지지 않는다. 지우면 볼 사람을 잃고 GM 모두에게 보이게 된다(화면은 안의 것을 먼저 옮기고 지운다)
create or replace function d4e_fold_del() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from docs where (kind in ('dnd4e_enc', 'dnd4e_mon') and data ->> 'fold' = old.id) or (kind = 'dnd4e_encfold' and data ->> 'p' = old.id)) then
    raise exception '폴더 안에 조우나 몬스터가 남아 있어서 지울 수 없어요';
  end if;
  return old;
end $$;

drop trigger if exists d4e_fold_del on docs;
create trigger d4e_fold_del before delete on docs for each row when (old.kind = 'dnd4e_encfold') execute function d4e_fold_del();

-- 이미 PL 에게 간 아르마 id: 캐릭터가 끼거나 가방에 든 것 · 세션 노트에서 공개한 도안의 것
create or replace function d4e_given() returns text[] language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(distinct g.id), '{}') from (
    select jsonb_array_elements_text(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) as id
      from docs c cross join lateral (values (c.data -> 'eq' -> 'arma'), (c.data -> 'eq' -> 'armaBag')) v(l)
     where c.kind = 'dnd4e_char'
    union all
    select unnest(array[n.data ->> 'res', n.data ->> 'from']) from nt_docs n where n.kind = 'd4recipe' and n.vis is distinct from 'gm'
  ) g where g.id is not null
$$;

-- 이 하우스룰 문서를 봐도 되나. 어느 폴더에도 잇지 않은 세팅이면 GM 모두
create or replace function d4e_arma_ok(p_id text, p_data jsonb, p_me text, p_given text[]) returns boolean
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if p_id not like 'ID\_HOUSE\_ARMA\_%' or p_data -> 'el' -> 'sp' ->> '얻는 길' is distinct from '보상' or p_id = any(p_given) then return true; end if;
  if p_me is null then return false; end if;
  return not exists (select 1 from docs f where f.kind = 'dnd4e_encfold' and f.data ->> 'set' = p_data ->> 'set')
      or exists (select 1 from docs f where f.kind = 'dnd4e_encfold' and f.data ->> 'set' = p_data ->> 'set' and d4e_sees(f.kind, f.id, f.data, p_me));
end $$;

-- 정책: 다섯 갈래만 가린다. 나머지 제작기 자료는 전과 같다. d4e_me() · d4e_given() 은 요청마다 한 번만 센다
do $$
declare rule text := $r$ (case
  when kind in ('dnd4e_enc', 'dnd4e_encmap', 'dnd4e_encfold', 'dnd4e_mon') then d4e_sees(kind, id, case when kind = 'dnd4e_encmap' then null else data end, (select d4e_me()))
  when kind = 'dnd4e_house' then d4e_arma_ok(id, data, (select d4e_me()), (select d4e_given()))
  else true end) $r$;
begin
  execute 'alter policy "docs read" on docs using ' || rule;
  execute 'alter policy "docs insert" on docs with check ' || rule;
  execute 'alter policy "docs update" on docs using ' || rule || ' with check ' || rule;
  execute 'alter policy "docs delete" on docs using ' || rule;
end $$;

revoke all on function d4e_fold(text), d4e_see_of(jsonb), d4e_stamp(), d4e_fold_del() from public, anon, authenticated;
grant execute on function d4e_me(), d4e_given(), d4e_sees(text, text, jsonb, text), d4e_arma_ok(text, jsonb, text, text[]), d4e_has_see(jsonb) to anon, authenticated;

-- 지운 것 되살리기 목록도 같은 규칙으로
create or replace function mk_deleted(doc_kind text, since timestamp with time zone default (now() - '30 days'::interval))
returns table(id text, at timestamp with time zone, data jsonb, who text)
language sql stable security definer set search_path to 'public' as $$
  select d.id, d.at, d.data, coalesce(u.name, d.by_uid, '')
    from (
      select distinct on (h.id) h.id, h.at, h.data, h.by_uid
        from public.docs_history h
       where h.kind = doc_kind and h.op = 'DELETE' and h.at >= coalesce(since, now() - interval '30 days')
       order by h.id, h.at desc, h.hid desc
    ) d left join public.om_users u on u.uid = d.by_uid
   where not exists (select 1 from public.docs x where x.kind = doc_kind and x.id = d.id)
     and (doc_kind not in ('dnd4e_enc', 'dnd4e_encfold', 'dnd4e_mon') or d4e_sees(doc_kind, d.id, d.data, (select d4e_me())))
     and (doc_kind <> 'dnd4e_house' or d4e_arma_ok(d.id, d.data, (select d4e_me()), (select d4e_given())))
     and doc_kind <> 'dnd4e_encmap'
   order by d.at desc
   limit 300 $$;
