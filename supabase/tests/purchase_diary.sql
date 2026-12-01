-- Fictional data only. Run on a disposable database after all migrations.
begin;

insert into auth.users(id) values ('97000000-0000-4000-8000-000000000001'),
  ('97000000-0000-4000-8000-000000000002'), ('97000000-0000-4000-8000-000000000003'),
  ('97000000-0000-4000-8000-000000000004');
insert into public.shop_members(user_id,role,can_manage_catalogue,disabled_at) values
  ('97000000-0000-4000-8000-000000000001','owner',false,null),
  ('97000000-0000-4000-8000-000000000002','staff',true,null),
  ('97000000-0000-4000-8000-000000000003','staff',false,now());

set local role authenticated;
set local request.jwt.claim.sub = '97000000-0000-4000-8000-000000000001';
insert into public.brand_purchase_defaults(brand,discount) values ('Fictional Brand',12.34);

set local request.jwt.claim.sub = '97000000-0000-4000-8000-000000000002';
do $$
<<fixture>>
declare
  category uuid := (select id from public.categories where slug='rasan');
  tin uuid := (select id from public.selling_units where code='tin');
  litre uuid := (select id from public.selling_units where code='l');
  piece uuid := (select id from public.selling_units where code='piece');
  peti uuid := (select id from public.selling_units where code='peti');
  slug text;
  product uuid;
  variant uuid;
  other_variant uuid;
  version timestamptz;
  old_version timestamptz;
  newest timestamptz;
begin
  slug := public.save_purchase_diary(jsonb_build_object('catalogue',jsonb_build_object(
    'product',jsonb_build_object('categoryId',category,'nameEn','Fictional Tin','brandEn','Fictional Brand'),
    'variant',jsonb_build_object('baseUnitId',tin,'size','15','sizeUnitId',litre)),
    'rates',jsonb_build_array(jsonb_build_object('mode','direct','directAmount','3200','quantity','1',
      'quantityUnitId',tin,'packingId',tin,'mahajan','Fictional Supplier A'))));
  select id into product from public.products p where p.slug=fixture.slug;
  select v.id,r.updated_at into variant,version from public.variants v
  join public.purchase_rates r on r.variant_id=v.id where v.product_id=fixture.product;

  if not exists (select 1 from public.purchase_rate_details d where d.variant_id=variant
    and d.amount=3200 and d.unit_cost=3200 and round(d.litre_cost,2)=213.33 and d.previous is null)
  then raise exception 'Direct Tin and litres calculation failed'; end if;

  perform public.save_purchase_diary(jsonb_build_object('catalogue',jsonb_build_object(
    'productId',product,'variant',jsonb_build_object('baseUnitId',piece,'labelEn','Fictional second pack')),
    'rates',jsonb_build_array(jsonb_build_object('mode','discount','mrp','99.99','discount','12.34',
      'quantity','144','quantityUnitId',piece,'packingId',peti))));
  select id into other_variant from public.variants v where v.product_id=fixture.product and v.id<>variant;
  if not exists (select 1 from public.purchase_rate_details d where d.variant_id=other_variant
    and d.amount=87.651234 and d.discount=12.34 and d.unit_cost=d.amount/144)
  then raise exception 'Exact MRP calculation failed'; end if;

  perform public.save_purchase_diary(jsonb_build_object('rates',jsonb_build_array(
    jsonb_build_object('variantId',variant,'expected',version,'mahajan','Fictional Supplier B'))));
  if exists (select 1 from public.price_history where new_purchase is not null)
    or not exists (select 1 from public.purchase_rates r where r.variant_id=variant and r.mahajan='Fictional Supplier B')
  then raise exception 'Supplier-only edit affected history'; end if;
  old_version:=version;
  select updated_at into version from public.purchase_rates r where r.variant_id=variant;
  perform public.save_purchase_diary(jsonb_build_object('rates',jsonb_build_array(
    jsonb_build_object('variantId',variant,'expected',version,'directAmount','3300'))));
  select updated_at into newest from public.purchase_rates r where r.variant_id=variant;
  if not exists (select 1 from public.purchase_rate_details d where d.variant_id=variant and d.amount=3300
    and d.litre_cost=220 and d.quantity=1 and d.previous->>'amount'='3200'
    and (d.previous->>'date')::timestamptz=old_version and not (d.previous ? 'mahajan'))
  then raise exception 'Quick edit history or packing changed'; end if;

  begin
    perform public.save_purchase_diary(jsonb_build_object('rates',jsonb_build_array(
      jsonb_build_object('variantId',variant,'expected',newest,'directAmount','3400'),
      jsonb_build_object('variantId',other_variant,'expected',old_version,'discount','20'))));
    raise exception 'Stale batch was accepted';
  exception when serialization_failure then null;
  end;
  if (select amount from public.purchase_rates r where r.variant_id=variant)<>3300 then
    raise exception 'Stale batch left a partial edit';
  end if;

  begin
    update public.products set archived_at=now() where id=product;
    raise exception 'Staff archived product';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.variants set archived_at=now() where id=variant;
    raise exception 'Staff archived variant';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.brand_purchase_defaults(brand,discount) values ('Disallowed brand',5);
    raise exception 'Staff administered brand defaults';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','97000000-0000-4000-8000-000000000001',true);
  update public.brand_purchase_defaults set discount=20 where brand_key='fictional brand';
  if (select r.discount from public.purchase_rates r where r.variant_id=other_variant)<>12.34
  then raise exception 'Brand default changed saved purchase discount'; end if;
  if exists (select 1 from public.unit_prices where mrp is not null or retail_price is not null or wholesale_price is not null)
  then raise exception 'Purchase edits changed legacy prices'; end if;

  perform public.save_purchase_diary(jsonb_build_object('rates',jsonb_build_array(
    jsonb_build_object('variantId',variant,'expected',newest,'directAmount','0','quantity',null,'quantityUnitId',null))));
  if not exists (select 1 from public.purchase_rate_details d where d.variant_id=variant and d.amount=0
    and d.unit_cost is null and d.litre_cost is null and d.previous->>'amount'='3300')
  then raise exception 'Zero rate or unknown quantities failed'; end if;
  begin
    insert into public.purchase_rates (variant_id,mode,direct_amount,quantity,quantity_unit_id)
    values (variant,'direct',4,0,tin);
    raise exception 'Invalid quantity was accepted';
  exception when check_violation then null;
  end;
  update public.products set archived_at=now() where id=product;
  if exists (select 1 from public.purchase_rate_details d where d.variant_id=variant) then
    raise exception 'Archived product remained in the purchase diary';
  end if;

  perform set_config('request.jwt.claim.sub','97000000-0000-4000-8000-000000000003',true);
  if exists (select 1 from public.purchase_rate_details) or exists (select 1 from public.brand_purchase_defaults) then
    raise exception 'Disabled member accessed diary data';
  end if;
  perform set_config('request.jwt.claim.sub','97000000-0000-4000-8000-000000000004',true);
  if exists (select 1 from public.purchase_rate_details) then raise exception 'Outsider reached diary'; end if;
end;
$$;

reset role;
set local role anon;
do $$
begin
  if has_table_privilege('anon','public.purchase_rate_details','select')
    or has_function_privilege('anon','public.save_purchase_diary(jsonb)','execute') then
    raise exception 'Anonymous purchase permissions were opened';
  end if;
end;
$$;

rollback;
