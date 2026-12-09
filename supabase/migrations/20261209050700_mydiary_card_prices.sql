begin;

alter table public.diary_entries add column price_overrides jsonb not null default '{}';
alter table public.diary_purchases alter column unit_label drop not null;

-- Preserve the explicitly recorded discount from mapped legacy purchases.
update public.diary_entries e set legacy_discount=(m.source_rate->>'discount')::public.purchase_discount
from private.diary_legacy_map m
where m.entry_id=e.id and e.legacy_mode='discount' and e.legacy_discount is null
  and m.source_rate->>'discount' is not null;

create or replace view public.diary_catalogue with (security_invoker=true) as
select e.id,e.display_name,e.unit_label,e.aliases,e.size_value,e.size_unit,e.revision,
  exists(select 1 from public.diary_active_locations l
    where l.entry_id=e.id and l.root_key='mrp') as mrp_enabled,
  e.verified_mrp,
  case when e.price_overrides ? 'mrp' then (e.price_overrides->>'mrp')::public.inr_amount
    else coalesce(p.mrp,e.legacy_mrp,e.verified_mrp) end as remembered_mrp,
  case when not (e.price_overrides ? 'clear_rate') then coalesce(p.amount,e.legacy_amount) end as amount,
  case when not (e.price_overrides ? 'clear_rate') then p.purchase_date end as purchase_date,
  case when not (e.price_overrides ? 'clear_rate') then coalesce(p.mode,e.legacy_mode) end as mode,
  e.legacy_rate_at,e.needs_rate_review,
  case when not (e.price_overrides ? 'clear_rate') then p.id end as purchase_id,
  case when not (e.price_overrides ? 'clear_rate') then coalesce(p.recorded_at,e.legacy_rate_at) end as rate_updated_at,
  case when e.price_overrides ? 'discount' then (e.price_overrides->>'discount')::numeric
    when p.id is not null then p.discount else e.legacy_discount end as remembered_discount
from public.diary_entries e
left join lateral (
  select q.id,q.amount,q.purchase_date,q.mode,q.mrp,q.discount,q.recorded_at
  from public.diary_purchases q
  where q.entry_id=e.id and q.eligible and not exists (
    select 1 from public.diary_purchases next_event where next_event.replaces_id=q.id
  )
  order by q.purchase_date desc,q.id desc limit 1
) p on true
where exists (select 1 from public.diary_active_locations l where l.entry_id=e.id);

create or replace function public.diary_browse(
  term text default '', root text default null, folder uuid default null,
  page_size integer default 41, page_offset integer default 0
) returns setof public.diary_catalogue
language sql stable security invoker set search_path = '' as $$
  select c.* from public.diary_catalogue c
  where case when btrim(coalesce(term,''))<>'' then not exists (
    select 1 from regexp_split_to_table(lower(normalize(btrim(term))), '[[:space:]]+') token
    where strpos(lower(normalize(concat_ws(' ',c.display_name,c.unit_label,array_to_string(c.aliases,' ')))),token)=0
  ) when root is null then folder is null
  else exists(select 1 from public.diary_active_locations l
    where l.entry_id=c.id and l.root_key=root and (folder is null or l.folder_id=folder))
  end
  order by case when btrim(coalesce(term,''))='' then 0
    when strpos(lower(normalize(c.display_name)),lower(normalize(btrim(term))))=1 then 0
    when strpos(lower(normalize(c.display_name)),lower(normalize(btrim(term))))>1 then 1
    else 2 end,
    lower(normalize(c.display_name)) nulls last,(c.amount is null),c.rate_updated_at desc nulls last,c.id
  limit greatest(0,least(100,coalesce(page_size,41))) offset greatest(0,coalesce(page_offset,0));
$$;

create or replace function public.diary_snapshot_v2()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with roots as materialized (
    select id,root_key,name,sort_order from public.diary_roots
  ), folders as materialized (
    select id,root_key,name,sort_order from public.diary_folders where archived_at is null
  ), entries as materialized (
    select id,display_name,unit_label,aliases,size_value::text,size_unit,revision::text,mrp_enabled,
      remembered_mrp::text,remembered_discount::text,amount::text,purchase_date,mode,legacy_rate_at,needs_rate_review,rate_updated_at
    from public.diary_catalogue
  ), locations as materialized (select * from public.diary_active_locations)
  select jsonb_build_object('version',2,'generatedAt',statement_timestamp(),
    'counts',jsonb_build_object('roots',(select count(*) from roots),'folders',(select count(*) from folders),
      'entries',(select count(*) from entries),'locations',(select count(*) from locations)),
    'roots',coalesce((select jsonb_agg(to_jsonb(r) order by sort_order,id) from roots r),'[]'::jsonb),
    'folders',coalesce((select jsonb_agg(to_jsonb(f) order by root_key,sort_order,id) from folders f),'[]'::jsonb),
    'entries',coalesce((select jsonb_agg(to_jsonb(e) order by lower(normalize(display_name)) nulls last,(amount is null),rate_updated_at desc nulls last,id) from entries e),'[]'::jsonb),
    'locations',coalesce((select jsonb_agg(to_jsonb(l) order by entry_id,root_key,folder_id) from locations l),'[]'::jsonb))
  where private.has_shop_permission('browse');
$$;

create or replace function public.diary_save_entry(
  entry uuid, expected bigint, name text, unit text, locations jsonb,
  confirm_rakesh boolean default false
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  current_entry public.diary_entries;
  next_revision bigint;
begin
  perform private.diary_require_write('browse');
  if entry is null or name is null or length(btrim(name)) not between 1 and 250
    or length(unit)>120 or private.diary_unit_key(unit)=''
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

create or replace function public.diary_record_purchase(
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
  inline_direct boolean := rate_mode='direct-prices';
  price_discount numeric := entered_discount;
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
  -- A price-only edit changes the current card while leaving purchases intact.
  if rate_mode in ('prices','clear') then
    if event_kind<>'purchase' or not current_rate.mrp_enabled
      or direct_price is not null or actual_date is not null
    then raise exception using errcode='22023',message='Invalid price-only change'; end if;
    perform entered_mrp::public.inr_amount,entered_discount::public.purchase_discount;
    update public.diary_entries e set revision=e.revision+1,
      price_overrides=e.price_overrides || jsonb_build_object('mrp',entered_mrp,'discount',entered_discount)
        || case when rate_mode='clear' then '{"clear_rate":true}'::jsonb else '{}'::jsonb end
    where e.id=entry;
    return null;
  end if;
  if inline_direct then
    if event_kind<>'purchase' or not current_rate.mrp_enabled
    then raise exception using errcode='22023',message='Invalid inline price change'; end if;
    perform price_discount::public.purchase_discount;
    rate_mode := 'direct';
    entered_discount := null;
  end if;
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
    if not isfinite(effective_date) or effective_date>today
      or rate_mode is null or rate_mode not in ('direct','discount')
      or (rate_mode='direct' and (direct_price is null or entered_discount is not null))
      or (rate_mode='discount' and (direct_price is not null or entered_discount is null))
      or (not current_rate.mrp_enabled and (entered_mrp is not null or rate_mode='discount'))
    then raise exception using errcode='22023',message='Invalid purchase date, unit, or pricing mode'; end if;
    if current_rate.mrp_enabled and not inline_direct then
      use_mrp := coalesce(use_mrp,case when target.id is not null then target.mrp else current_rate.remembered_mrp end);
    end if;
    if rate_mode='discount' and use_mrp is null
    then raise exception using errcode='22023',message='Discount requires an MRP'; end if;
    perform direct_price::public.inr_amount,use_mrp::public.inr_amount,entered_discount::public.purchase_discount;
    eligible_for_current := current_rate.amount is null or current_entry.legacy_amount is null or coalesce(confirm_newer_than_legacy,false)
      or (case when target.id is null then current_rate.purchase_id is not null
          when target.eligible then effective_date=target.purchase_date or exists (
            select 1 from public.diary_purchases p where p.entry_id=entry and p.eligible and p.id<>target.id
              and not exists(select 1 from public.diary_purchases q where q.replaces_id=p.id)
          ) else false end);
    if target.id is not null and
      (target.purchase_date,target.mode,target.direct_amount,target.mrp,target.discount,target.eligible)
      is not distinct from (effective_date,rate_mode,direct_price,use_mrp,entered_discount,eligible_for_current)
    then return target.id; end if;
    if event_kind='purchase' and not inline_direct and current_rate.purchase_id is not null then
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
  update public.diary_entries e set revision=e.revision+1,
    price_overrides=case when event_kind='purchase' and eligible_for_current
      and not exists (
        select 1 from public.diary_purchases q where q.entry_id=entry and q.eligible
          and q.purchase_date>effective_date
          and not exists(select 1 from public.diary_purchases r where r.replaces_id=q.id)
      ) then case when inline_direct then jsonb_build_object('mrp',use_mrp,'discount',price_discount)
        when use_mrp is null and e.price_overrides ? 'mrp' then '{"mrp":null}'::jsonb
        else '{}'::jsonb end
      else e.price_overrides end
  where e.id=entry;
  return saved_id;
end $$;

create or replace function public.diary_csv_export()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not private.has_shop_permission('manage_catalogue') then raise insufficient_privilege; end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by lower(r.name),r.entry_key),'[]'::jsonb) into result
  from (
    select '2' as version,coalesce(k.key,e.id::text) as entry_key,e.display_name as name,e.unit_label as unit,
      l.locations, to_jsonb(e.aliases)::text as aliases,e.size_value::text as size,e.size_unit,e.verified_mrp::text,
      c.purchase_date::text,c.mode,
      coalesce(p.direct_amount, case when c.purchase_id is null and c.mode='direct'
        and scale(e.legacy_amount)<=2 then e.legacy_amount end)::text as direct_rate,
      (case when c.purchase_id is not null then p.mrp else e.legacy_mrp end)::text as purchase_mrp,
      (case when c.purchase_id is not null then p.discount
        when c.amount is not null and e.legacy_mode='discount'
        then coalesce(e.legacy_discount,(m.source_rate->>'discount')::numeric) end)::text as discount,
      c.amount::text as current_rate,
      case when c.purchase_id is null and c.amount is not null and e.legacy_rate_at is not null
        then to_char(e.legacy_rate_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
      end as legacy_rate_at,
      e.needs_rate_review::text,l.rakesh_confirmed::text,c.remembered_mrp::text
    from public.diary_catalogue c join public.diary_entries e using(id)
    left join public.diary_purchases p on p.id=c.purchase_id
    left join private.diary_csv_keys k on k.entry_id=e.id
    left join private.diary_legacy_map m on m.entry_id=e.id
    cross join lateral (
      select string_agg(a.root_key||coalesce('/'||a.folder_id::text,''),'|' order by a.root_key,a.folder_id) locations,
        coalesce(bool_or(f.seed_key='rakesh'),false) as rakesh_confirmed
      from public.diary_active_locations a
      left join public.diary_folders f on f.id=a.folder_id where a.entry_id=e.id
    ) l
  ) r;
  return result;
end $$;

create or replace function public.diary_csv_import(batch jsonb, file_hash text, confirmation text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  token text;
  item record;
  entry uuid;
  issues jsonb := '[]';
  issue text;
  similar_count integer;
  today date := (statement_timestamp() at time zone 'Asia/Kolkata')::date;
  key_uuid constant text := '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
begin
  if not private.has_shop_permission('manage_catalogue') then raise insufficient_privilege; end if;
  if jsonb_typeof(batch) is distinct from 'array' or octet_length(batch::text)>2000000
    or file_hash is null or file_hash !~ '^[0-9a-f]{64}$'
  then raise exception using errcode='22023',message='Invalid CSV payload'; end if;
  if jsonb_array_length(batch) not between 1 and 2000
    or jsonb_array_length(batch)<>(select count(distinct x->>'entry_key') from jsonb_array_elements(batch) x)
  then raise exception using errcode='22023',message='Repeated or missing CSV keys'; end if;

  if confirmation is not null then
    perform private.diary_require_write('manage_catalogue');
    lock table public.diary_roots,public.diary_folders in share mode;
    lock table private.diary_csv_keys in share row exclusive mode;
  end if;
  select encode(sha256(convert_to(jsonb_build_array(auth.uid(),file_hash,batch,
    (select jsonb_agg(jsonb_build_array(root_key,revision) order by root_key) from public.diary_roots),
    (select jsonb_agg(jsonb_build_array(id,revision,archived_at) order by id) from public.diary_folders)
  )::text,'UTF8')),'hex') into token;
  if confirmation is not null and confirmation<>token then
    return jsonb_build_object('problems',jsonb_build_array(jsonb_build_object('code','changed')));
  end if;

  for item in select * from jsonb_to_recordset(batch) as x(
    entry_key text, line integer, name text, unit text, locations jsonb, aliases text[],
    size public.catalogue_quantity, size_unit text, verified_mrp public.inr_amount,
    purchase_date date, mode text, direct_rate public.inr_amount, purchase_mrp public.inr_amount,
    discount public.purchase_discount, current_rate numeric, legacy_rate_at timestamptz, remembered_mrp public.inr_amount,
    needs_rate_review boolean, rakesh_confirmed boolean, legacy_product uuid, legacy_variant uuid
  ) order by entry_key
  loop
    issue := null;
    if item.entry_key !~ '^[a-z0-9][a-z0-9:_-]{0,199}$'
      or (item.name is not null and length(btrim(item.name)) not between 1 and 250)
      or (item.unit is not null and (length(item.unit)>120 or private.diary_unit_key(item.unit)=''))
      or (item.size is null)<>(item.size_unit is null)
      or (item.size_unit is not null and length(btrim(item.size_unit)) not between 1 and 120)
      or coalesce(cardinality(item.aliases),0)>100
      or exists(select 1 from unnest(item.aliases) a where a is null or length(btrim(a)) not between 1 and 250)
    then issue := 'value';
    elsif exists(select 1 from private.diary_csv_keys k where k.key=item.entry_key)
      or (case when item.entry_key ~ key_uuid then exists(select 1 from public.diary_entries e where e.id=item.entry_key::uuid) else false end)
      or exists(select 1 from public.products p where p.id=item.legacy_product)
      or exists(select 1 from public.variants v where v.id=item.legacy_variant)
    then issue := 'existing';
    elsif jsonb_typeof(item.locations) is distinct from 'array' then issue := 'category';
    elsif jsonb_array_length(item.locations) not between 1 and 20
      or exists(
        select 1 from jsonb_to_recordset(item.locations) as a(root text,folder uuid)
        left join public.diary_roots r on r.root_key=a.root
        left join public.diary_folders f on f.id=a.folder and f.root_key=a.root and f.archived_at is null
        where r.id is null or (a.folder is not null and f.id is null)
          or (f.seed_key='rakesh' and item.rakesh_confirmed is distinct from true)
      ) or exists(select 1 from jsonb_to_recordset(item.locations) as a(root text,folder uuid)
        group by a.root,a.folder having count(*)>1)
    then issue := 'category';
    elsif (item.mode is not null and item.mode not in ('direct','discount'))
      or (item.current_rate is not null and (item.current_rate not between 0 and 9999999999.99 or scale(item.current_rate)>8))
      or (item.current_rate is null and (item.mode is not null or item.direct_rate is not null or item.discount is not null))
      or (item.direct_rate is not null and (item.mode is distinct from 'direct' or item.current_rate is distinct from item.direct_rate))
      or (item.discount is not null and (item.mode is distinct from 'discount' or item.purchase_mrp is null
        or item.current_rate is distinct from item.purchase_mrp*(100-item.discount)*0.01))
      or (item.legacy_rate_at is not null and not isfinite(item.legacy_rate_at))
      or (item.purchase_date is not null and (not isfinite(item.purchase_date) or item.purchase_date>today
        or item.legacy_rate_at is not null or item.current_rate is null or item.mode is null
        or (item.mode='direct' and item.direct_rate is null)
        or (item.mode='discount' and item.discount is null)))
    then issue := 'rate';
    end if;
    if issue is not null then
      issues := issues || jsonb_build_array(jsonb_build_object('row',item.line,'code',issue));
      if jsonb_array_length(issues)>=30 then exit; end if;
    end if;
  end loop;
  if jsonb_array_length(issues)>0 then return jsonb_build_object('problems',issues); end if;
  if confirmation is null then
    with names as (
      select lower(normalize(x.name)) name,private.diary_unit_key(x.unit) unit
      from jsonb_to_recordset(batch) as x(name text,unit text) where x.name is not null
    )
    select count(*) into similar_count from names n
    where (select count(*) from names m where m.name=n.name and m.unit is not distinct from n.unit)>1
      or exists(select 1 from public.diary_entries e where lower(normalize(e.display_name))=n.name
        and e.unit_key is not distinct from n.unit);
    return jsonb_build_object('token',token,'similar',similar_count);
  end if;

  for item in select value from jsonb_array_elements(batch) order by value->>'entry_key'
  loop
    entry := case when item.value->>'entry_key' ~ key_uuid then (item.value->>'entry_key')::uuid else gen_random_uuid() end;
    insert into public.diary_entries(id,display_name,unit_label,aliases,size_value,size_unit,verified_mrp,
      legacy_amount,legacy_mode,legacy_mrp,legacy_discount,legacy_rate_at,needs_rate_review)
    values(entry,item.value->>'name',item.value->>'unit',
      array(select jsonb_array_elements_text(case when jsonb_typeof(item.value->'aliases')='array' then item.value->'aliases' else '[]'::jsonb end)),
      (item.value->>'size')::numeric,item.value->>'size_unit',(item.value->>'verified_mrp')::numeric,
      case when item.value->>'purchase_date' is null then (item.value->>'current_rate')::numeric end,
      case when item.value->>'purchase_date' is null then item.value->>'mode' end,
      (case when item.value->>'purchase_date' is null then coalesce(item.value->>'purchase_mrp',item.value->>'remembered_mrp') else item.value->>'remembered_mrp' end)::numeric,
      case when item.value->>'purchase_date' is null then (item.value->>'discount')::numeric end,
      (item.value->>'legacy_rate_at')::timestamptz,coalesce((item.value->>'needs_rate_review')::boolean,false));
    insert into private.diary_csv_keys values(item.value->>'entry_key',entry);
    insert into public.diary_locations(entry_id,root_key,folder_id)
      select entry,a.root,a.folder from jsonb_to_recordset(item.value->'locations') as a(root text,folder uuid);
    -- A dated opening event preserves historical pricing even if its current category later changed.
    if item.value->>'purchase_date' is not null then
      insert into public.diary_purchases(entry_id,kind,purchase_date,recorded_by,unit_label,mode,direct_amount,
        mrp,discount,eligible,request_id,request_fields)
      values(entry,'purchase',(item.value->>'purchase_date')::date,auth.uid(),item.value->>'unit',item.value->>'mode',
        (item.value->>'direct_rate')::numeric,(item.value->>'purchase_mrp')::numeric,(item.value->>'discount')::numeric,
        true,gen_random_uuid(),jsonb_build_object('csv',item.value->>'entry_key'));
    end if;
  end loop;
  return jsonb_build_object('applied',jsonb_array_length(batch));
end $$;

commit;
