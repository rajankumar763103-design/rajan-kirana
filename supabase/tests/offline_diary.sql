-- Fictional rollback-only assertions for the Phase 08 schema.
begin;
insert into auth.users(id) values ('98000000-0000-4000-8000-000000000001'),('98000000-0000-4000-8000-000000000002');
insert into public.shop_members(user_id,role) values ('98000000-0000-4000-8000-000000000001','staff');

insert into public.products(category_id,slug,name_en,name_hi,brand_en)
select id,'offline-fixture','Fictional diary','काल्पनिक डायरी','Fictional'
from public.categories where slug='rasan';
insert into public.product_aliases(product_id,alias)
select id,'Fictional alias' from public.products where slug='offline-fixture';
insert into public.variants(product_id,code,base_unit_id)
select p.id,'fixture',u.id from public.products p cross join public.selling_units u
where p.slug='offline-fixture' and u.code='piece';

set local role authenticated;
set local request.jwt.claim.sub='98000000-0000-4000-8000-000000000001';
do $$
declare
  target uuid := (select v.id from public.variants v join public.products p on p.id=v.product_id where p.slug='offline-fixture');
  piece uuid := (select id from public.selling_units where code='piece');
  current_version timestamptz;
  snapshot jsonb;
begin
  perform public.save_purchase_diary(jsonb_build_object('rates',jsonb_build_array(
    jsonb_build_object('variantId',target,'mode','discount','mrp','200','discount','25',
    'quantity','5','quantityUnitId',piece,'mahajan','Fictional Mahajan'))));
  select updated_at into current_version from public.purchase_rates where variant_id=target;
  perform public.save_purchase_diary(jsonb_build_object('rates',jsonb_build_array(
    jsonb_build_object('variantId',target,'expected',current_version,'discount','30'))));
  select public.diary_snapshot() into snapshot;
  if (snapshot->'counts'->>'categories')::int <> 9 or
    (snapshot->'counts'->>'products')::int <> 1 or (snapshot->'counts'->>'rates')::int <> 1 or
    not (snapshot->'products'->0->'aliases' @> '["Fictional alias"]'::jsonb) or
    (snapshot->'rates'->0->>'amount')::numeric <> 140 or
    (snapshot->'rates'->0->>'unit_cost')::numeric <> 28 or
    (snapshot->'rates'->0->'previous'->>'amount')::numeric <> 150 or
    snapshot->'rates'->0->>'mahajan' <> 'Fictional Mahajan'
  then raise exception 'Snapshot contents were incomplete'; end if;
  if not exists(select 1 from public.categories where slug='rakesh-masala' and purchase_mode='discount'
      and name_en='MRP & Discount' and name_hi='MRP और छूट')
    or not exists(select 1 from public.categories where slug='oil-refine' and purchase_mode='direct'
      and name_en='Oil & Refine' and name_hi='तेल और रिफाइन')
  then raise exception 'Category labels or pricing defaults differed'; end if;

  perform set_config('request.jwt.claim.sub','98000000-0000-4000-8000-000000000002',true);
  if public.diary_snapshot() is not null then raise exception 'Signed-in outsider obtained snapshot'; end if;
end;
$$;
reset role;
set local role anon;
do $$ begin
  if has_function_privilege('anon','public.diary_snapshot()','execute') then
    raise exception 'Anonymous execution grant';
  end if;
end $$;
rollback;
