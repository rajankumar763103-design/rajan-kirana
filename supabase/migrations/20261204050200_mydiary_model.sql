begin;

-- Keep v1 catalogue tables, labels, functions and grants in service during expansion.
create table public.diary_roots (
  id uuid primary key references public.categories(id),
  root_key text unique not null check (root_key in ('rashan','general','pooja','snacks','tobacco','mrp')),
  name text not null check (length(btrim(name)) between 1 and 160),
  sort_order integer not null check (sort_order >= 0),
  revision bigint not null default 1
);

insert into public.diary_roots (id,root_key,name,sort_order)
select c.id,s.root_key,s.name,s.ordering
from (values
  ('rasan','rashan','Rashan',1),
  ('general-items','general','General Items',2),
  ('pooja-samagri','pooja','Pooja Samagri',3),
  ('snacks-toffee','snacks','Snacks & Biscuits',4),
  ('tobacco','tobacco','Tobacco Products',5),
  ('rakesh-masala','mrp','MRP Based Products',6)
) s(slug,root_key,name,ordering)
join public.categories c on c.slug=s.slug and c.archived_at is null;

do $$ begin
  if (select count(*) from public.diary_roots) <> 6 or
    (select count(*) from public.categories
     where slug in ('daily-use','cosmetics','oil-refine') and archived_at is null) <> 3
  then raise exception 'Expected active legacy categories are missing'; end if;
end $$;

create table public.diary_folders (
  id uuid primary key default gen_random_uuid(),
  root_key text not null references public.diary_roots(root_key),
  name text not null check (btrim(name)<>''),
  sort_order integer not null default 0 check (sort_order >= 0),
  seed_key text unique check (seed_key in ('daily-use','cosmetics','oil-refine','rakesh')),
  revision bigint not null default 1,
  archived_at timestamptz,
  unique (root_key,id)
);

insert into public.diary_folders (root_key,name,sort_order,seed_key) values
  ('general','Daily Use',1,'daily-use'),('general','Cosmetics',2,'cosmetics'),
  ('rashan','Oil & Refine',1,'oil-refine'),('mrp','Rakesh Masala',1,'rakesh');

create function private.diary_unit_key(label text)
returns text language sql immutable strict set search_path = '' as $$
  select lower(btrim(regexp_replace(normalize(label), '[[:space:]]+', ' ', 'g')));
$$;
revoke all on function private.diary_unit_key(text) from public,anon,authenticated;

create table public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  display_name text check (btrim(display_name)<>''),
  unit_label text check (private.diary_unit_key(unit_label)<>''),
  unit_key text generated always as (private.diary_unit_key(unit_label)) stored,
  aliases text[] not null default '{}',
  size_value public.catalogue_quantity,
  size_unit text,
  verified_mrp public.inr_amount,
  legacy_amount numeric check (legacy_amount >= 0),
  legacy_mode text check (legacy_mode in ('direct','discount')),
  legacy_mrp public.inr_amount,
  legacy_rate_at timestamptz,
  needs_rate_review boolean not null default false,
  revision bigint not null default 1,
  created_at timestamptz not null default statement_timestamp(),
  archived_at timestamptz,
  archived_by uuid,
  check ((size_value is null)=(size_unit is null))
);

create table public.diary_locations (
  id bigint generated always as identity primary key,
  entry_id uuid not null references public.diary_entries(id),
  root_key text not null references public.diary_roots(root_key),
  folder_id uuid,
  archived_at timestamptz,
  foreign key (root_key,folder_id) references public.diary_folders(root_key,id)
);

create unique index diary_locations_active_unique on public.diary_locations(entry_id,root_key,folder_id)
  nulls not distinct where archived_at is null;
create index diary_locations_active_folder on public.diary_locations(folder_id,entry_id)
  where archived_at is null and folder_id is not null;

create table public.diary_purchases (
  id bigint generated always as identity primary key,
  entry_id uuid not null references public.diary_entries(id),
  kind text not null check (kind in ('purchase','correction','void')),
  replaces_id bigint,
  purchase_date date,
  recorded_at timestamptz not null default clock_timestamp(),
  recorded_by uuid not null,
  unit_label text not null,
  mode text check (mode in ('direct','discount')),
  direct_amount public.inr_amount,
  mrp public.inr_amount,
  discount public.purchase_discount,
  amount numeric generated always as (
    case when mode='discount' then mrp*(100-discount)*0.01
         when mode='direct' then direct_amount end
  ) stored,
  eligible boolean not null,
  reason text check (length(btrim(reason)) between 1 and 250),
  request_id uuid not null,
  request_fields jsonb not null,
  unique (entry_id,id),
  unique (entry_id,request_id),
  unique (replaces_id),
  foreign key (entry_id,replaces_id) references public.diary_purchases(entry_id,id),
  check ((kind='purchase' and replaces_id is null and reason is null) or
    (kind in ('correction','void') and replaces_id is not null and reason is not null)),
  check (
    (kind='void' and purchase_date is null and mode is null and direct_amount is null and mrp is null
      and discount is null and not eligible)
    or (kind<>'void' and purchase_date is not null and mode is not null and
      ((mode='direct' and direct_amount is not null and discount is null)
        or (mode='discount' and direct_amount is null and mrp is not null and discount is not null)))
  )
);
create index diary_purchases_effective_order on public.diary_purchases(entry_id,purchase_date desc,id desc)
  where eligible;

alter table public.diary_roots enable row level security;
alter table public.diary_folders enable row level security;
alter table public.diary_entries enable row level security;
alter table public.diary_locations enable row level security;
alter table public.diary_purchases enable row level security;
revoke all on public.diary_roots,public.diary_folders,public.diary_entries,public.diary_locations,
  public.diary_purchases from public,anon,authenticated;
revoke all on sequence public.diary_purchases_id_seq,public.diary_locations_id_seq from public,anon,authenticated;
grant select on public.diary_roots,public.diary_folders,public.diary_entries,public.diary_locations to authenticated;
grant select (id,entry_id,kind,replaces_id,purchase_date,recorded_at,unit_label,mode,direct_amount,mrp,
  discount,amount,eligible,reason) on public.diary_purchases to authenticated;

-- Avoid recursive entry/location policies, and share the existing membership check.
create function private.diary_can_read(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_shop_permission('browse') and exists (
    select 1 from public.diary_entries e where e.id=target and (
      private.has_shop_permission('manage_catalogue') or
      (e.archived_at is null and exists (
        select 1 from public.diary_locations l left join public.diary_folders f on f.id=l.folder_id
        where l.entry_id=e.id and l.archived_at is null and (f.id is null or f.archived_at is null)
      ))
    )
  );
$$;
revoke all on function private.diary_can_read(uuid) from public,anon,authenticated;
grant execute on function private.diary_can_read(uuid) to authenticated;
create policy diary_roots_read on public.diary_roots for select to authenticated
  using ((select private.has_shop_permission('browse')));
create policy diary_folders_read on public.diary_folders for select to authenticated
  using ((select private.has_shop_permission('browse')) and
    (archived_at is null or (select private.has_shop_permission('manage_catalogue'))));
create policy diary_entries_read on public.diary_entries for select to authenticated using (private.diary_can_read(id));
create policy diary_locations_read on public.diary_locations for select to authenticated
  using (private.diary_can_read(entry_id) and
    (archived_at is null or (select private.has_shop_permission('manage_catalogue'))));
create policy diary_purchases_read on public.diary_purchases for select to authenticated
  using (private.diary_can_read(entry_id));

-- Expansion ships read-only. Only a database maintainer can open the v2 write gate.
create table private.diary_write_control (
  singleton boolean primary key check (singleton),
  enabled boolean not null default false
);
insert into private.diary_write_control(singleton) values (true);
alter table private.diary_write_control enable row level security;
revoke all on private.diary_write_control from public,anon,authenticated;

create function private.diary_require_write(permission text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not private.has_shop_permission(permission) then raise insufficient_privilege; end if;
  if not coalesce((select c.enabled from private.diary_write_control c where c.singleton for share),false)
  then raise exception using errcode='55000',message='myDiary is read-only'; end if;
end $$;
revoke all on function private.diary_require_write(text) from public,anon,authenticated;

create view public.diary_active_locations with (security_invoker=true) as
select l.entry_id,l.root_key,l.folder_id
from public.diary_locations l join public.diary_entries e on e.id=l.entry_id
where l.archived_at is null and e.archived_at is null and (l.folder_id is null or exists (
  select 1 from public.diary_folders f where f.id=l.folder_id and f.archived_at is null
));

create view public.diary_catalogue with (security_invoker=true) as
select e.id,e.display_name,e.unit_label,e.aliases,e.size_value,e.size_unit,e.revision,
  exists(select 1 from public.diary_active_locations l
    where l.entry_id=e.id and l.root_key='mrp') as mrp_enabled,
  e.verified_mrp,coalesce(p.mrp,e.legacy_mrp,e.verified_mrp) as remembered_mrp,
  coalesce(p.amount,e.legacy_amount) as amount,p.purchase_date,
  coalesce(p.mode,e.legacy_mode) as mode,
  e.legacy_rate_at,e.needs_rate_review,p.id as purchase_id
from public.diary_entries e
left join lateral (
  select q.id,q.amount,q.purchase_date,q.mode,q.mrp
  from public.diary_purchases q
  where q.entry_id=e.id and q.eligible and not exists (
    select 1 from public.diary_purchases next_event where next_event.replaces_id=q.id
  )
  order by q.purchase_date desc,q.id desc limit 1
) p on true
where exists (select 1 from public.diary_active_locations l where l.entry_id=e.id);

revoke all on public.diary_active_locations,public.diary_catalogue from public,anon,authenticated;
grant select on public.diary_active_locations,public.diary_catalogue to authenticated;

create function public.diary_search(term text default '', page_size integer default 50, page_offset integer default 0)
returns setof public.diary_catalogue
language sql stable security invoker set search_path = '' as $$
  select c.* from public.diary_catalogue c
  where strpos(lower(normalize(coalesce(c.display_name,''))),lower(normalize(btrim(coalesce(term,''))))) > 0
    or exists(select 1 from unnest(c.aliases) a
      where strpos(lower(normalize(a)),lower(normalize(btrim(coalesce(term,''))))) > 0)
  order by lower(c.display_name) nulls last,c.display_name,c.id
  limit greatest(0,least(100,coalesce(page_size,50))) offset greatest(0,coalesce(page_offset,0));
$$;

create function public.diary_unit_suggestions()
returns table (unit_label text)
language sql stable security invoker set search_path = '' as $$
  select distinct on (e.unit_key) e.unit_label from public.diary_entries e
  where e.unit_key is not null and exists(select 1 from public.diary_active_locations l where l.entry_id=e.id)
  order by e.unit_key,e.created_at desc,e.id;
$$;

-- This is a database payload only. HTTP scope and cache policy belong to the future route.
create function public.diary_snapshot_v2()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with roots as materialized (
    select id,root_key,name,sort_order from public.diary_roots
  ), folders as materialized (
    select id,root_key,name,sort_order from public.diary_folders where archived_at is null
  ), entries as materialized (
    select id,display_name,unit_label,aliases,size_value::text,size_unit,revision::text,mrp_enabled,
      remembered_mrp::text,amount::text,purchase_date,mode,legacy_rate_at,needs_rate_review
    from public.diary_catalogue
  ), locations as materialized (select * from public.diary_active_locations)
  select jsonb_build_object('version',2,'generatedAt',statement_timestamp(),
    'counts',jsonb_build_object('roots',(select count(*) from roots),'folders',(select count(*) from folders),
      'entries',(select count(*) from entries),'locations',(select count(*) from locations)),
    'roots',coalesce((select jsonb_agg(to_jsonb(r) order by sort_order,id) from roots r),'[]'::jsonb),
    'folders',coalesce((select jsonb_agg(to_jsonb(f) order by root_key,sort_order,id) from folders f),'[]'::jsonb),
    'entries',coalesce((select jsonb_agg(to_jsonb(e) order by lower(display_name),display_name,id) from entries e),'[]'::jsonb),
    'locations',coalesce((select jsonb_agg(to_jsonb(l) order by entry_id,root_key,folder_id) from locations l),'[]'::jsonb))
  where private.has_shop_permission('browse');
$$;

-- Revision NULL creates a client-chosen entry ID. An existing entry never changes identity.
-- A NULL locations argument keeps existing placements on update.
create function public.diary_save_entry(
  entry uuid, expected bigint, name text, unit text, locations jsonb,
  confirm_rakesh boolean default false
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  current_entry public.diary_entries;
  next_revision bigint;
begin
  perform private.diary_require_write('browse');
  if entry is null or name is null or length(btrim(name)) not between 1 and 250
    or unit is null or length(unit)>120 or private.diary_unit_key(unit)=''
    or (expected is null and locations is null)
  then raise exception using errcode='22023',message='Invalid entry fields'; end if;

  -- Folder removal takes the conflicting lock before touching any affected entries.
  if locations is not null then lock table public.diary_folders in share mode; end if;
  select * into current_entry from public.diary_entries e where e.id=entry for update;
  if found then
    if current_entry.archived_at is not null or current_entry.revision is distinct from expected
    then raise exception using errcode='40001',message='Entry changed'; end if;
    if current_entry.unit_key is distinct from private.diary_unit_key(unit) and (
      current_entry.legacy_amount is not null or current_entry.verified_mrp is not null
      or exists(select 1 from public.diary_purchases p where p.entry_id=entry)
    ) then raise exception using errcode='22023',message='Use a separate entry for a different purchasing unit'; end if;
  elsif expected is not null then
    raise exception using errcode='40001',message='Entry changed';
  end if;

  if locations is not null then
    if jsonb_typeof(locations)<>'array' or jsonb_array_length(locations) not between 1 and 20
    then raise exception using errcode='22023',message='Invalid placements'; end if;
    if exists (
      select 1 from jsonb_to_recordset(locations) as l(root text,folder uuid)
      left join public.diary_roots r on r.root_key=l.root
      left join public.diary_folders f on f.root_key=l.root and f.id=l.folder and f.archived_at is null
      where r.root_key is null or (l.folder is not null and f.id is null)
    ) or exists (
      select 1 from jsonb_to_recordset(locations) as l(root text,folder uuid)
      group by l.root,l.folder having count(*)>1
    ) then raise exception using errcode='22023',message='Invalid or duplicate placements'; end if;
    if exists (
      select 1 from jsonb_to_recordset(locations) as l(root text,folder uuid)
      join public.diary_folders f on f.id=l.folder and f.seed_key='rakesh'
      where not exists(select 1 from public.diary_locations a
        where a.entry_id=entry and a.folder_id=f.id and a.archived_at is null)
    ) and (confirm_rakesh is distinct from true or
      (current_entry.id is not null and not private.has_shop_permission('manage_catalogue')))
    then raise exception using errcode='42501',message='Confirmed identity is required for Rakesh placement'; end if;
  elsif not exists(select 1 from public.diary_active_locations l where l.entry_id=entry) then
    raise exception using errcode='22023',message='An active placement is required';
  end if;

  if expected is null then
    insert into public.diary_entries(id,display_name,unit_label) values (entry,name,unit)
    on conflict (id) do nothing returning revision into next_revision;
    if next_revision is null then raise exception using errcode='40001',message='Entry already exists'; end if;
  else
    update public.diary_entries e set display_name=name,unit_label=unit,revision=e.revision+1
    where e.id=entry returning e.revision into next_revision;
  end if;

  if locations is not null then
    update public.diary_locations a set archived_at=statement_timestamp()
    where a.entry_id=entry and a.archived_at is null and not exists (
      select 1 from jsonb_to_recordset(locations) l(root text,folder uuid)
      where l.root=a.root_key and l.folder is not distinct from a.folder_id
    );
    insert into public.diary_locations(entry_id,root_key,folder_id)
    select entry,l.root,l.folder from jsonb_to_recordset(locations) l(root text,folder uuid)
    on conflict (entry_id,root_key,folder_id) where archived_at is null do nothing;
  end if;
  return next_revision;
end $$;

create function public.diary_record_purchase(
  entry uuid, expected bigint, request uuid, actual_date date default null,
  rate_mode text default 'direct', direct_price numeric default null,
  entered_mrp numeric default null, entered_discount numeric default null,
  event_kind text default 'purchase', target_event bigint default null,
  note text default null, confirm_newer_than_legacy boolean default false
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  current_entry public.diary_entries;
  current_rate public.diary_catalogue;
  target public.diary_purchases;
  previous_request public.diary_purchases;
  caller uuid := auth.uid();
  today date := (statement_timestamp() at time zone 'Asia/Kolkata')::date;
  effective_date date := coalesce(actual_date,today);
  use_mrp numeric := entered_mrp;
  eligible_for_current boolean := false;
  saved_id bigint;
  fields jsonb := jsonb_build_array(expected,actual_date,rate_mode,direct_price,entered_mrp,
    entered_discount,event_kind,target_event,note,confirm_newer_than_legacy);
begin
  perform private.diary_require_write('browse');
  if request is null or expected is null or event_kind is null or event_kind not in ('purchase','correction','void')
    or (event_kind='purchase' and (target_event is not null or note is not null))
    or (event_kind<>'purchase' and (target_event is null or note is null or length(btrim(note)) not between 1 and 250))
  then raise exception using errcode='22023',message='Invalid purchase request'; end if;

  select * into current_entry from public.diary_entries e where e.id=entry for update;
  select * into current_rate from public.diary_catalogue c where c.id=entry;
  if not found then raise insufficient_privilege; end if;
  select * into previous_request from public.diary_purchases p where p.entry_id=entry and p.request_id=request;
  if found then
    if previous_request.request_fields=fields and previous_request.recorded_by=caller then return previous_request.id; end if;
    raise exception using errcode='22023',message='Purchase request key already used';
  end if;
  if current_entry.revision<>expected then raise exception using errcode='40001',message='Entry changed'; end if;
  if target_event is not null then
    select * into target from public.diary_purchases p where p.id=target_event and p.entry_id=entry and p.kind<>'void';
    if not found or exists(select 1 from public.diary_purchases p where p.replaces_id=target_event)
    then raise exception using errcode='40001',message='Purchase is no longer correctable'; end if;
    if target.recorded_by<>caller and not private.has_shop_permission('manage_catalogue')
    then raise insufficient_privilege; end if;
  end if;

  if event_kind='void' then
    if actual_date is not null or direct_price is not null or entered_mrp is not null or entered_discount is not null
      or coalesce(confirm_newer_than_legacy,false) or (rate_mode is not null and rate_mode<>'direct')
    then raise exception using errcode='22023',message='Void accepts no price or date'; end if;
    rate_mode := null;
    effective_date := null;
  else
    if current_entry.unit_label is null or not isfinite(effective_date) or effective_date>today
      or rate_mode is null or rate_mode not in ('direct','discount')
      or (rate_mode='direct' and (direct_price is null or entered_discount is not null))
      or (rate_mode='discount' and (direct_price is not null or entered_discount is null))
      or (not current_rate.mrp_enabled and (entered_mrp is not null or rate_mode='discount'))
    then raise exception using errcode='22023',message='Invalid purchase date, unit, or pricing mode'; end if;
    if current_rate.mrp_enabled then
      use_mrp := coalesce(use_mrp,case when target.id is not null then target.mrp else current_rate.remembered_mrp end);
    end if;
    if rate_mode='discount' and use_mrp is null
    then raise exception using errcode='22023',message='Discount requires an MRP'; end if;
    perform direct_price::public.inr_amount,use_mrp::public.inr_amount,entered_discount::public.purchase_discount;
    eligible_for_current := current_entry.legacy_amount is null or coalesce(confirm_newer_than_legacy,false)
      or (case when target.id is null then current_rate.purchase_id is not null
          when target.eligible then effective_date=target.purchase_date or exists (
            select 1 from public.diary_purchases p where p.entry_id=entry and p.eligible and p.id<>target.id
              and not exists(select 1 from public.diary_purchases q where q.replaces_id=p.id)
          ) else false end);
    if target.id is not null and
      (target.purchase_date,target.mode,target.direct_amount,target.mrp,target.discount,target.eligible)
      is not distinct from (effective_date,rate_mode,direct_price,use_mrp,entered_discount,eligible_for_current)
    then return target.id; end if;
    if event_kind='purchase' and current_rate.purchase_id is not null then
      select * into target from public.diary_purchases p where p.id=current_rate.purchase_id;
      if (target.purchase_date,target.mode,target.direct_amount,target.mrp,target.discount,target.eligible)
        is not distinct from (effective_date,rate_mode,direct_price,use_mrp,entered_discount,eligible_for_current)
      then return target.id; end if;
      target := null;
    end if;
  end if;

  insert into public.diary_purchases(entry_id,kind,replaces_id,purchase_date,recorded_by,unit_label,
    mode,direct_amount,mrp,discount,eligible,reason,request_id,request_fields)
  values (entry,event_kind,target_event,effective_date,caller,coalesce(target.unit_label,current_entry.unit_label),
    rate_mode,direct_price,use_mrp,entered_discount,eligible_for_current,note,request,fields)
  returning id into saved_id;
  update public.diary_entries e set revision=e.revision+1 where e.id=entry;
  return saved_id;
end $$;

-- Bulk archive/restore verifies the entire set, then changes it under ordered entry locks.
create function public.diary_set_archived(entries uuid[], revisions bigint[], archive boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  matched integer;
begin
  perform private.diary_require_write('manage_catalogue');
  if cardinality(entries) is null or cardinality(entries) not between 1 and 100
    or cardinality(entries) is distinct from cardinality(revisions) or archive is null
    or exists(select 1 from unnest(entries,revisions) a(id,revision) where a.id is null or a.revision is null)
    or (select count(distinct id) from unnest(entries) a(id))<>cardinality(entries)
  then raise exception using errcode='22023',message='Invalid archive selection'; end if;
  perform e.id from public.diary_entries e where e.id=any(entries) order by e.id for update;
  select count(*) into matched from public.diary_entries e join unnest(entries,revisions) p(id,revision)
    on e.id=p.id and e.revision=p.revision
  where (e.archived_at is null)=archive;
  if matched<>cardinality(entries) then raise exception using errcode='40001',message='Archive selection changed'; end if;
  update public.diary_entries e set
    archived_at=case when archive then statement_timestamp() end,
    archived_by=case when archive then auth.uid() end,
    revision=e.revision+1 where e.id=any(entries);
  return matched;
end $$;

-- A null folder and null revision create a folder. A supplied revision edits the requested node.
create function public.diary_save_category(root text, folder uuid, expected bigint, label text, ordering integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
begin
  perform private.diary_require_write('manage_catalogue');
  if label is null or length(btrim(label)) not between 1 and 160 or ordering is null or ordering<0
    or (folder is not null and expected is null)
  then raise exception using errcode='22023',message='Invalid category fields'; end if;
  if folder is null and expected is null then
    insert into public.diary_folders(root_key,name,sort_order) values (root,label,ordering) returning id into saved;
  elsif folder is null then
    update public.diary_roots r set name=label,sort_order=ordering,revision=r.revision+1
    where r.root_key=root and r.revision=expected returning r.id into saved;
  else
    update public.diary_folders f set name=label,sort_order=ordering,revision=f.revision+1
    where f.id=folder and f.root_key=root and f.archived_at is null and f.revision=expected returning f.id into saved;
  end if;
  if saved is null then raise exception using errcode='40001',message='Category changed'; end if;
  return saved;
end $$;

create function public.diary_preview_folder_removal(folders uuid[])
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  preview jsonb;
begin
  if not private.has_shop_permission('manage_catalogue') then raise insufficient_privilege; end if;
  if cardinality(folders) is null or cardinality(folders) not between 1 and 50 or
    (select count(*) from public.diary_folders f where f.id=any(folders) and f.archived_at is null)<>cardinality(folders)
  then raise exception using errcode='22023',message='Invalid or unavailable folders'; end if;
  select jsonb_build_object(
    'folders',(select jsonb_agg(jsonb_build_array(f.id,f.revision) order by f.id)
      from public.diary_folders f where f.id=any(folders)),
    'entries',coalesce(jsonb_agg(jsonb_build_array(l.id,e.id,e.revision,l.root_key) order by l.id),'[]'::jsonb),
    'activeEntryCount',count(distinct e.id) filter (where e.archived_at is null))
  into preview from public.diary_locations l join public.diary_entries e on e.id=l.entry_id
  where l.archived_at is null and l.folder_id=any(folders);
  return jsonb_build_object('token',encode(sha256(convert_to(preview::text,'UTF8')),'hex'),
    'activeEntryCount',preview->'activeEntryCount');
end $$;

create function public.diary_remove_folders(folders uuid[], preview_token text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  affected uuid[];
begin
  perform private.diary_require_write('manage_catalogue');
  lock table public.diary_folders in share row exclusive mode;
  select array_agg(distinct l.entry_id) into affected from public.diary_locations l
  where l.folder_id=any(folders) and l.archived_at is null;
  perform e.id from public.diary_entries e where e.id=any(affected) order by e.id for update;
  if public.diary_preview_folder_removal(folders)->>'token' is distinct from preview_token
  then raise exception using errcode='40001',message='Folder selection changed'; end if;

  -- Promote even an archived entry's placement so restoring it does not lose its last parent.
  insert into public.diary_locations(entry_id,root_key)
  select distinct l.entry_id,l.root_key from public.diary_locations l
  where l.folder_id=any(folders) and l.archived_at is null
  on conflict (entry_id,root_key,folder_id) where archived_at is null do nothing;
  update public.diary_locations l set archived_at=statement_timestamp()
  where l.folder_id=any(folders) and l.archived_at is null;
  update public.diary_folders f set archived_at=statement_timestamp(),revision=f.revision+1 where f.id=any(folders);
  update public.diary_entries e set revision=e.revision+1 where e.id=any(affected);
  return cardinality(folders);
end $$;

revoke all on function public.diary_search(text,integer,integer),public.diary_unit_suggestions(),
  public.diary_snapshot_v2(),public.diary_save_entry(uuid,bigint,text,text,jsonb,boolean),
  public.diary_record_purchase(uuid,bigint,uuid,date,text,numeric,numeric,numeric,text,bigint,text,boolean),
  public.diary_set_archived(uuid[],bigint[],boolean),public.diary_save_category(text,uuid,bigint,text,integer),
  public.diary_preview_folder_removal(uuid[]),public.diary_remove_folders(uuid[],text) from public,anon,authenticated;
grant execute on function public.diary_search(text,integer,integer),public.diary_unit_suggestions(),
  public.diary_snapshot_v2(),public.diary_save_entry(uuid,bigint,text,text,jsonb,boolean),
  public.diary_record_purchase(uuid,bigint,uuid,date,text,numeric,numeric,numeric,text,bigint,text,boolean),
  public.diary_set_archived(uuid[],bigint[],boolean),public.diary_save_category(text,uuid,bigint,text,integer),
  public.diary_preview_folder_removal(uuid[]),public.diary_remove_folders(uuid[],text) to authenticated;

commit;
