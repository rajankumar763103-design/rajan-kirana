begin;

-- These decisions are loaded only by a trusted maintainer from reviewed evidence.
-- Applying this migration creates the mapping tools; it does not copy catalogue data.
create table private.diary_approved_packs (
  sale_id uuid primary key references public.variant_selling_units(id),
  unit_label text not null check (length(unit_label)<=120 and private.diary_unit_key(unit_label)<>''),
  evidence_ref text not null check (btrim(evidence_ref)<>'')
);
create table private.diary_approved_rates (
  variant_id uuid primary key references public.purchase_rates(variant_id),
  source_updated_at timestamptz not null,
  evidence_ref text not null check (btrim(evidence_ref)<>'')
);
create table private.diary_approved_rakesh (
  source_key text primary key,
  evidence_ref text not null check (btrim(evidence_ref)<>'')
);

create table private.diary_legacy_map (
  source_key text primary key,
  entry_id uuid unique not null references public.diary_entries(id),
  product_id uuid not null references public.products(id),
  variant_id uuid references public.variants(id),
  sale_id uuid references public.variant_selling_units(id),
  source_category_id uuid not null references public.categories(id),
  source_subcategory_id uuid references public.subcategories(id),
  source_fingerprint text not null,
  source_rate jsonb,
  review_reasons text[] not null,
  pack_candidates uuid[] not null,
  mapped_at timestamptz not null default statement_timestamp()
);

alter table private.diary_approved_packs enable row level security;
alter table private.diary_approved_rates enable row level security;
alter table private.diary_approved_rakesh enable row level security;
alter table private.diary_legacy_map enable row level security;
revoke all on private.diary_approved_packs,private.diary_approved_rates,private.diary_approved_rakesh,
  private.diary_legacy_map from public,anon,authenticated;

create view private.diary_legacy_candidates with (security_invoker=true) as
with sources as (
  select 'variant:'||v.id as source_key,v.product_id,v.id as variant_id,null::uuid as sale_id
  from public.variants v
  union all
  select 'product-only:'||p.id,p.id,null,null from public.products p
  where not exists(select 1 from public.variants v where v.product_id=p.id)
  union all
  select 'confirmed-pack:'||s.id,v.product_id,v.id,s.id
  from private.diary_approved_packs a join public.variant_selling_units s on s.id=a.sale_id
  join public.variants v on v.id=s.variant_id
)
select t.source_key,t.product_id,t.variant_id,t.sale_id,p.category_id,p.subcategory_id,
  case when p.name_en is not null then
    concat_ws(' ',p.name_en,case when t.sale_id is null and v.label_en is distinct from p.name_en then v.label_en end)
  end as display_name,
  case when t.sale_id is null then base.name_en else pack.unit_label end as unit_label,
  array(select distinct a from unnest(array[p.name_en,p.name_hi,p.brand_en,p.brand_hi,v.label_en,v.label_hi] ||
    coalesce(aliases.names,'{}'::text[])) a where a is not null order by a) as aliases,
  case when t.sale_id is null then v.size_value end as size_value,
  case when t.sale_id is null then size_unit.name_en end as size_unit,
  price.mrp as verified_mrp,
  case when reliable.basis_matches then rate.amount end as legacy_amount,
  case when reliable.basis_matches then rate.mode end as legacy_mode,
  case when reliable.basis_matches then rate.mrp end as legacy_mrp,
  rate.rate_at as legacy_rate_at,
  rate.variant_id is not null and not reliable.basis_matches as needs_rate_review,
  coalesce(p.archived_at,v.archived_at,sale.archived_at) as archived_at,
  location.root_key,location.folder_id,confirmed.source_key is not null as confirmed_rakesh,
  to_jsonb(rate)-'mahajan' as source_rate,
  array_remove(array[
    case when p.name_en is null then 'roman_name_review' end,
    case when v.id is null then 'unknown_unit' end,
    case when rate.variant_id is not null and not reliable.basis_matches then 'uncertain_purchase_basis' end,
    case when location.root_key is null then 'legacy_location_review' end,
    case when cardinality(options.ids)>0 then 'unconfirmed_pack_options' end
  ],null) as review_reasons,
  coalesce(options.ids,'{}'::uuid[]) as pack_candidates,
  encode(sha256(convert_to(jsonb_build_array(to_jsonb(p),to_jsonb(v),to_jsonb(sale),to_jsonb(price),
    to_jsonb(rate),to_jsonb(base),to_jsonb(size_unit),to_jsonb(c),to_jsonb(sc),aliases.names,options.payload,location.root_key,
    location.folder_id,to_jsonb(pack),to_jsonb(rate_approval),to_jsonb(confirmed))::text,'UTF8')),'hex') as fingerprint
from sources t
join public.products p on p.id=t.product_id
join public.categories c on c.id=p.category_id
left join public.subcategories sc on sc.id=p.subcategory_id
left join public.variants v on v.id=t.variant_id
left join public.selling_units base on base.id=v.base_unit_id
left join public.selling_units size_unit on size_unit.id=v.size_unit_id
left join private.diary_approved_packs pack on pack.sale_id=t.sale_id
left join private.diary_approved_rakesh confirmed on confirmed.source_key=t.source_key
left join public.variant_selling_units sale on sale.id=t.sale_id or
  (t.sale_id is null and sale.variant_id=v.id and sale.unit_id=v.base_unit_id and sale.pack_slot is null)
left join public.unit_prices price on price.variant_selling_unit_id=sale.id
left join public.purchase_rates rate on rate.variant_id=v.id and t.sale_id is null
left join private.diary_approved_rates rate_approval on rate_approval.variant_id=rate.variant_id
cross join lateral (
  select rate.variant_id is not null and (
    (rate.quantity is not distinct from 1 and rate.quantity_unit_id=v.base_unit_id and rate.packing_id is null)
    or (rate_approval.variant_id is not null and rate.updated_at=rate_approval.source_updated_at)
  ) is true as basis_matches
) reliable
left join lateral (
  select array_agg(a.alias order by a.id) as names
  from public.product_aliases a where a.product_id=p.id and a.archived_at is null
) aliases on true
left join lateral (
  select array_agg(s.id order by s.id) as ids,
    jsonb_agg(jsonb_build_array(to_jsonb(s),to_jsonb(q)) order by s.id) as payload
  from public.variant_selling_units s
  join public.unit_prices q on q.variant_selling_unit_id=s.id
  where t.sale_id is null and s.variant_id=v.id and (s.unit_id<>v.base_unit_id or s.pack_slot is not null)
    and (s.packing_explicit or s.base_quantity is not null or q.mrp is not null
      or q.retail_price is not null or q.wholesale_price is not null)
    and not exists(select 1 from private.diary_approved_packs a where a.sale_id=s.id)
) options on true
left join lateral (
  select r.root_key,f.id as folder_id from public.diary_roots r
  left join public.diary_folders f on f.id=sc.id and f.root_key=r.root_key and f.archived_at is null
  where r.id=c.id and c.archived_at is null and
    (p.subcategory_id is null or (sc.archived_at is null and f.id is not null))
  union all
  select f.root_key,f.id from public.diary_folders f
  where p.subcategory_id is null and c.archived_at is null and f.archived_at is null
    and f.seed_key=c.slug and c.slug in ('daily-use','cosmetics','oil-refine')
) location on true;

revoke all on private.diary_legacy_candidates from public,anon,authenticated;

create function private.diary_backfill()
returns jsonb language plpgsql security invoker set search_path = '' set timezone = 'UTC' as $$
declare
  source private.diary_legacy_candidates;
  known private.diary_legacy_map;
  destination uuid;
  identity_hex text;
  rakesh_folder uuid;
  created integer := 0;
  checked integer := 0;
begin
  if coalesce((select c.enabled from private.diary_write_control c where c.singleton for update),true)
  then raise exception using errcode='55000',message='Freeze myDiary writes before backfill'; end if;

  -- Hold the input steady while creating the traceable, independent projection.
  lock table public.categories,public.subcategories,public.products,public.variants,
    public.selling_units,public.variant_selling_units,public.unit_prices,public.purchase_rates,
    public.product_aliases,private.diary_approved_packs,private.diary_approved_rates,
    private.diary_approved_rakesh in share mode;
  lock table public.diary_folders,private.diary_legacy_map in share row exclusive mode;
  if exists(select 1 from private.diary_approved_packs a
    join public.variant_selling_units s on s.id=a.sale_id
    where s.pack_slot is null and s.unit_id=s.base_unit_id)
    or exists(select 1 from private.diary_approved_rates a join public.purchase_rates p on p.variant_id=a.variant_id
      where a.source_updated_at<>p.updated_at)
  then raise exception using errcode='22023',message='Invalid or stale legacy basis approval'; end if;

  insert into public.diary_folders(id,root_key,name,sort_order)
  select s.id,r.root_key,s.name_en,s.sort_order from public.subcategories s
  join public.diary_roots r on r.id=s.category_id
  join public.categories c on c.id=r.id
  where s.archived_at is null and c.archived_at is null
  on conflict (id) do nothing;

  select id into rakesh_folder from public.diary_folders where seed_key='rakesh' and archived_at is null;
  if exists(select 1 from private.diary_approved_rakesh a
    where rakesh_folder is null or not exists (
      select 1 from private.diary_legacy_candidates c where c.source_key=a.source_key))
  then raise exception using errcode='22023',message='Unresolvable Rakesh approval'; end if;

  for source in select * from private.diary_legacy_candidates order by source_key loop
    checked := checked+1;
    select * into known from private.diary_legacy_map m where m.source_key=source.source_key;
    if found then
      if known.source_fingerprint <> source.fingerprint
      then raise exception using errcode='40001',message='Legacy mapping source changed'; end if;
      continue;
    end if;

    -- Rehearsals with the same source IDs produce the same UUIDv8 identifiers.
    identity_hex := left(encode(sha256(convert_to('rajan-kirana:mydiary:legacy:v1:'||source.source_key,'UTF8')),'hex'),32);
    destination := overlay(overlay(identity_hex placing '8' from 13 for 1) placing '8' from 17 for 1)::uuid;
    insert into public.diary_entries(id,display_name,unit_label,aliases,size_value,size_unit,verified_mrp,
      legacy_amount,legacy_mode,legacy_mrp,legacy_rate_at,needs_rate_review,archived_at)
    values (destination,source.display_name,source.unit_label,source.aliases,source.size_value,source.size_unit,source.verified_mrp,
      source.legacy_amount,source.legacy_mode,source.legacy_mrp,source.legacy_rate_at,source.needs_rate_review,source.archived_at);
    insert into private.diary_legacy_map(source_key,entry_id,product_id,variant_id,sale_id,
      source_category_id,source_subcategory_id,source_fingerprint,source_rate,review_reasons,pack_candidates)
    values (source.source_key,destination,source.product_id,source.variant_id,source.sale_id,
      source.category_id,source.subcategory_id,source.fingerprint,source.source_rate,source.review_reasons,source.pack_candidates);
    if source.root_key is not null then
      insert into public.diary_locations(entry_id,root_key,folder_id)
      values (destination,source.root_key,source.folder_id);
    end if;
    if source.confirmed_rakesh then
      insert into public.diary_locations(entry_id,root_key,folder_id) values (destination,'mrp',rakesh_folder)
      on conflict (entry_id,root_key,folder_id) where archived_at is null do nothing;
    end if;
    created := created+1;
  end loop;

  if checked<>(select count(*) from private.diary_legacy_map)
  then raise exception using errcode='40001',message='Legacy mapping source is missing'; end if;
  return jsonb_build_object('checked',checked,'created',created,'review',
    (select count(*) from private.diary_legacy_map m where cardinality(m.review_reasons)>0));
end $$;

revoke all on function private.diary_backfill() from public,anon,authenticated;

create function public.diary_legacy_reviews(page_size integer default 50, page_offset integer default 0)
returns table (entry_id uuid,source_key text,review_reasons text[],pack_candidates uuid[])
language sql stable security definer set search_path = '' as $$
  select m.entry_id,m.source_key,m.review_reasons,m.pack_candidates
  from private.diary_legacy_map m
  where private.has_shop_permission('manage_catalogue') and cardinality(m.review_reasons)>0
  order by m.source_key
  limit greatest(0,least(100,coalesce(page_size,50))) offset greatest(0,coalesce(page_offset,0));
$$;
revoke all on function public.diary_legacy_reviews(integer,integer) from public,anon,authenticated;
grant execute on function public.diary_legacy_reviews(integer,integer) to authenticated;

-- Legacy changes are shown as recorded evidence, never fabricated into dated events.
-- An independently mapped sale option does not inherit the variant's purchase history.
create function public.diary_purchase_history(entry uuid, page_size integer default 50, page_offset integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $$
  with source as (
    select m.variant_id,m.source_rate from private.diary_legacy_map m
    join public.diary_entries e on e.id=m.entry_id
    where m.entry_id=entry and m.source_key like 'variant:%'
      and (not e.needs_rate_review or private.has_shop_permission('manage_catalogue'))
  ), legacy as (
    select jsonb_build_object('id',h.id::text,'recordedAt',h.changed_at,
      'previous',jsonb_build_object('recordedAt',h.previous_purchase->'date','amount',h.previous_purchase->>'amount',
        'quantity',h.previous_purchase->>'quantity','unit',h.previous_purchase->'unit','packing',h.previous_purchase->'packing'),
      'next',jsonb_build_object('recordedAt',h.new_purchase->'date','amount',h.new_purchase->>'amount',
        'quantity',h.new_purchase->>'quantity','unit',h.new_purchase->'unit','packing',h.new_purchase->'packing')) as item,h.id
    from source m join public.variant_selling_units s on s.variant_id=m.variant_id
      and s.unit_id=s.base_unit_id and s.pack_slot is null
    join public.price_history h on h.variant_selling_unit_id=s.id and h.new_purchase is not null
    order by h.id desc limit greatest(0,least(100,coalesce(page_size,50))) offset greatest(0,coalesce(page_offset,0))
  ), events as (
    select jsonb_build_object('id',p.id::text,'kind',p.kind,'replacesId',p.replaces_id::text,
      'purchaseDate',p.purchase_date,'recordedAt',p.recorded_at,'unit',p.unit_label,'mode',p.mode,
      'amount',p.amount::text,'directAmount',p.direct_amount::text,'mrp',p.mrp::text,'discount',p.discount::text,
      'eligible',p.eligible,'superseded',exists(select 1 from public.diary_purchases q where q.replaces_id=p.id),
      'reason',p.reason) as item,p.id
    from public.diary_purchases p where p.entry_id=entry
    order by p.id desc limit greatest(0,least(100,coalesce(page_size,50))) offset greatest(0,coalesce(page_offset,0))
  )
  select jsonb_build_object(
    'events',coalesce((select jsonb_agg(item order by id desc) from events),'[]'::jsonb),
    'legacyChanges',coalesce((select jsonb_agg(item order by id desc) from legacy),'[]'::jsonb),
    'legacyObservation',(select jsonb_build_object('amount',source_rate->>'amount','mode',source_rate->'mode',
      'directAmount',source_rate->>'direct_amount','mrp',source_rate->>'mrp','discount',source_rate->>'discount',
      'quantity',source_rate->>'quantity','quantityUnitId',source_rate->'quantity_unit_id',
      'packingId',source_rate->'packing_id','rateChangedAt',source_rate->'rate_at','updatedAt',source_rate->'updated_at')
      from source where source_rate is not null))
  where private.diary_can_read(entry);
$$;
revoke all on function public.diary_purchase_history(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.diary_purchase_history(uuid,integer,integer) to authenticated;

commit;
