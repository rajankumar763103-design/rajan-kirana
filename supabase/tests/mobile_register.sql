-- Run on a disposable database after the Phase 06 migration.
begin;

insert into auth.users(id) values ('90000000-0000-4000-8000-000000000001'),
  ('90000000-0000-4000-8000-000000000002'), ('90000000-0000-4000-8000-000000000003');
insert into public.shop_members(user_id, role, can_manage_prices) values
  ('90000000-0000-4000-8000-000000000001','owner',false),
  ('90000000-0000-4000-8000-000000000002','staff',true),
  ('90000000-0000-4000-8000-000000000003','staff',false);

set local role authenticated;
set local request.jwt.claim.sub = '90000000-0000-4000-8000-000000000001';

do $$
<<mobile_test>>
declare
  category uuid := (select id from public.categories where slug = 'rasan');
  kg uuid := (select id from public.selling_units where code = 'kg');
  bori uuid := (select id from public.selling_units where code = 'bori');
  packet uuid := (select id from public.selling_units where code = 'packet');
  product_slug text;
  product_id uuid;
  variant_id uuid;
  first_unit uuid;
  pack_a uuid;
  pack_b uuid;
begin
  product_slug := public.save_shop_register(jsonb_build_object(
    'product', jsonb_build_object('nameEn','Fictional Sugar','nameHi','काल्पनिक चीनी','categoryId',category),
    'variant', jsonb_build_object('baseUnitId',kg),
    'prices', jsonb_build_array(
      jsonb_build_object('kind','retail_price','unitId',kg,'amount','0'),
      jsonb_build_object('kind','wholesale_price','unitId',bori,'packing',true,
        'quantity','50','quantityUnitId',kg,'amount','1990'),
      jsonb_build_object('kind','wholesale_price','unitId',bori,'packing',true,'amount','1500')
    )));
  select id into product_id from public.products where slug = product_slug;
  select id into variant_id from public.variants v where v.product_id = mobile_test.product_id;
  select sale_id into first_unit from public.shop_price_page('rasan','retail_price',false,0);
  select sale_id into pack_a from public.shop_price_page('rasan','wholesale_price',false,0) where packing_quantity = 50;
  select sale_id into pack_b from public.shop_price_page('rasan','wholesale_price',false,0) where packing_quantity is null;

  if first_unit is null or pack_a is null or pack_b is null
    or not exists (select 1 from public.unit_prices where variant_selling_unit_id = first_unit and retail_price = 0 and mrp is null)
    or (select count(*) from public.shop_price_page('rasan','wholesale_price',false,0)) <> 2
    or (select count(*) from public.shop_price_page('rasan','mrp',true,0)) <> 1
    or (select count(*) from public.shop_price_page('rasan','retail_price',true,0)) <> 0
    or not exists (select 1 from public.price_history where variant_selling_unit_id = pack_a and packing_quantity_at_change = 50)
  then raise exception 'Price types, optional quantity, zero, grouped packing, history or missing filter failed'; end if;

  if (select count(*) from public.search_catalogue(array['Chhini'],'rasan',0)) <> 1
    or (select count(*) from public.search_catalogue(array['Cheeni'],'rasan',0)) <> 1
    or (select count(*) from public.search_catalogue(array['चीनी'],'rasan',0)) <> 1
    or (select count(*) from public.search_catalogue(array['fictionl'],'rasan',0)) <> 1
    or (select count(*) from public.search_catalogue(array['Sugar'],'daily-use',0)) <> 0
  then raise exception 'Hindi, synonym, typo or category search failed'; end if;

  perform public.save_shop_register(jsonb_build_object('productId', product_id,
    'variantId', variant_id, 'prices', jsonb_build_array(
      jsonb_build_object('kind','retail_price','saleId',first_unit,'unitId',packet,'expected',0,'amount','1.75'))));
  if (select count(*) from public.shop_price_page('rasan','retail_price',false,0) where unit_id=packet and amount=1.75) <> 1
    or (select retail_price from public.unit_prices where variant_selling_unit_id=first_unit) is not null
  then raise exception 'Changing the retail unit failed'; end if;

  perform public.save_shop_register(jsonb_build_object('productId', product_id,
    'product', jsonb_build_object('nameEn','Fictional Sugar','nameHi','काल्पनिक चीनी','categoryId',category,
      'expectedCategoryId',category,'expectedNameEn','Fictional Sugar','expectedNameHi','काल्पनिक चीनी'),
    'variant',jsonb_build_object('baseUnitId',packet,'labelEn','Test Variant')));
  if (select count(*) from public.variants v where v.product_id = mobile_test.product_id) <> 2
  then raise exception 'Adding a variant failed'; end if;
  perform public.save_shop_register(jsonb_build_object('productId',product_id,'variantId',variant_id,
    'variant',jsonb_build_object('labelEn','Test loose')));
  if (select label_en from public.variants where id=variant_id) <> 'Test loose'
  then raise exception 'Editing a variant failed'; end if;

  insert into public.products(category_id,slug,name_en) values (category,'fictional-goodday','Fictional Good Day');
  if (select count(*) from public.search_catalogue(array['Goodday'],null,0)) <> 1
    or (select count(*) from public.search_catalogue(array['Good','Day'],null,0)) <> 1
  then raise exception 'Search spacing normalization failed'; end if;

  perform set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000002',true);
  perform public.save_shop_register(jsonb_build_object('prices',jsonb_build_array(
    jsonb_build_object('variantId',variant_id,'kind','wholesale_price','saleId',pack_a,'expected',1990,'amount','2000'),
    jsonb_build_object('variantId',variant_id,'kind','wholesale_price','saleId',pack_b,'expected',1500,'amount','1510')
  )));
  if (select packing_quantity from public.shop_price_page('rasan','wholesale_price',false,0) where sale_id=pack_a) <> 50
  then raise exception 'Price-only editing overwrote packing quantity'; end if;
  begin
    perform public.save_shop_register(jsonb_build_object('prices',jsonb_build_array(
      jsonb_build_object('variantId',variant_id,'kind','wholesale_price','saleId',pack_a,'expected',2000,'amount','2100'),
      jsonb_build_object('variantId',variant_id,'kind','wholesale_price','saleId',pack_b,'expected',1500,'amount','1590')
    )));
    raise exception 'Stale update was accepted';
  exception when serialization_failure then null;
  end;
  if (select amount from public.shop_price_page('rasan','wholesale_price',false,0) where sale_id=pack_a) <> 2000
  then raise exception 'Failed bulk update committed a partial edit'; end if;
  begin
    perform public.save_shop_register(jsonb_build_object('variantId',variant_id,'prices',jsonb_build_array(
      jsonb_build_object('kind','wholesale_price','saleId',pack_a,'expected',2000,'amount','2000','packing',true))));
    raise exception 'Price-only staff edited pack metadata';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub','90000000-0000-4000-8000-000000000003',true);
  if exists (select 1 from public.shop_price_page('rasan','retail_price',false,0))
  then raise exception 'Read-only staff reached the bulk editor'; end if;
  begin
    perform public.save_shop_register(jsonb_build_object('variantId',variant_id,'prices',jsonb_build_array(
      jsonb_build_object('kind','mrp','saleId',first_unit,'amount','2'))));
    raise exception 'Read-only staff saved a price';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role anon;
do $$
begin
  if has_function_privilege('anon','public.save_shop_register(jsonb)','execute')
    or has_function_privilege('anon','public.shop_price_page(text,text,boolean,integer)','execute')
    or has_function_privilege('anon','public.search_catalogue(text[],text,integer)','execute')
  then raise exception 'Anonymous function grants were opened'; end if;
end;
$$;

rollback;
