begin;

alter table public.diary_entries add column legacy_discount public.purchase_discount;

create table private.diary_csv_keys (
  key text primary key,
  entry_id uuid not null unique references public.diary_entries(id)
);
alter table private.diary_csv_keys enable row level security;
revoke all on private.diary_csv_keys from public,anon,authenticated;

-- This fence is inert during expansion. A maintainer controls it at cutover.
create table private.diary_legacy_write_control (
  singleton boolean primary key check (singleton),
  fenced boolean not null default false
);
insert into private.diary_legacy_write_control(singleton) values (true);
alter table private.diary_legacy_write_control enable row level security;
revoke all on private.diary_legacy_write_control from public,anon,authenticated;

create function private.diary_guard_legacy_writes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select fenced from private.diary_legacy_write_control where singleton for share),true) then
    raise exception using errcode='55000',message='Legacy catalogue is read-only';
  end if;
  return null;
end $$;
revoke all on function private.diary_guard_legacy_writes() from public,anon,authenticated;
do $$
declare old_table text;
begin
  foreach old_table in array array['categories','subcategories','products','product_aliases',
    'selling_units','variants','variant_selling_units','unit_prices','price_history',
    'brand_purchase_defaults','purchase_rates']
  loop
    execute format('create trigger diary_legacy_write_fence before insert or update or delete or truncate on public.%I
      for each statement execute function private.diary_guard_legacy_writes()',old_table);
  end loop;
end $$;

create function public.diary_csv_export()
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
        when e.legacy_amount is not null and e.legacy_mode='discount'
        then coalesce(e.legacy_discount,(m.source_rate->>'discount')::numeric) end)::text as discount,
      c.amount::text as current_rate,
      case when c.purchase_id is null and e.legacy_rate_at is not null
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

create function public.diary_csv_import(batch jsonb, file_hash text, confirmation text default null)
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
      or (item.current_rate is not null and (item.current_rate not between 0 and 9999999999.99 or scale(item.current_rate)>8 or item.unit is null))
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

revoke all on function public.diary_csv_import(jsonb,text,text),public.diary_csv_export() from public,anon,authenticated;
grant execute on function public.diary_csv_import(jsonb,text,text),public.diary_csv_export() to authenticated;
commit;
