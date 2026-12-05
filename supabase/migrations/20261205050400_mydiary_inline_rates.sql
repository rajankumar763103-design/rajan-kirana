begin;

create or replace view public.diary_catalogue with (security_invoker=true) as
select e.id,e.display_name,e.unit_label,e.aliases,e.size_value,e.size_unit,e.revision,
  exists(select 1 from public.diary_active_locations l
    where l.entry_id=e.id and l.root_key='mrp') as mrp_enabled,
  e.verified_mrp,coalesce(p.mrp,e.legacy_mrp,e.verified_mrp) as remembered_mrp,
  coalesce(p.amount,e.legacy_amount) as amount,p.purchase_date,
  coalesce(p.mode,e.legacy_mode) as mode,
  e.legacy_rate_at,e.needs_rate_review,p.id as purchase_id,
  coalesce(p.recorded_at,e.legacy_rate_at) as rate_updated_at
from public.diary_entries e
left join lateral (
  select q.id,q.amount,q.purchase_date,q.mode,q.mrp,q.recorded_at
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
    where l.entry_id=c.id and l.root_key=root and l.folder_id is not distinct from folder)
  end
  order by lower(normalize(c.display_name)) nulls last,(c.amount is null),c.rate_updated_at desc nulls last,c.id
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
      remembered_mrp::text,amount::text,purchase_date,mode,legacy_rate_at,needs_rate_review,rate_updated_at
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

-- Save all drafts or none. The existing per-entry RPC enforces permission, revision,
-- idempotency, pricing and the shop's calendar date for each purchase.
create function public.diary_save_rates(changes jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  draft record;
  count_changes integer;
begin
  if jsonb_typeof(changes) is distinct from 'array' then
    raise exception using errcode='22023',message='Invalid rate batch';
  end if;
  count_changes := jsonb_array_length(changes);
  if count_changes not between 1 and 100 or count_changes <> (
    select count(distinct item->>'entry') from jsonb_array_elements(changes) item
  ) then
    raise exception using errcode='22023',message='Invalid rate batch';
  end if;
  for draft in
    select * from jsonb_to_recordset(changes) as d(
      entry uuid,expected bigint,request uuid,rate_mode text,direct_price numeric,
      entered_mrp numeric,entered_discount numeric,confirm_newer_than_legacy boolean
    ) order by entry
  loop
    perform public.diary_record_purchase(draft.entry,draft.expected,draft.request,
      rate_mode=>draft.rate_mode,direct_price=>draft.direct_price,entered_mrp=>draft.entered_mrp,
      entered_discount=>draft.entered_discount,
      confirm_newer_than_legacy=>draft.confirm_newer_than_legacy);
  end loop;
  return count_changes;
end $$;

revoke all on function public.diary_save_rates(jsonb) from public,anon,authenticated;
grant execute on function public.diary_save_rates(jsonb) to authenticated;

commit;
