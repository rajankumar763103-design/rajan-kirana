-- Run on a disposable local Supabase database after applying the migrations.
-- All records below are fictional. The transaction rolls them back.
begin;

do $$
begin
  if (select array_agg(name_en order by sort_order) from public.categories) is distinct from
     array['Rasan','Daily Use','Tobacco','Snacks & Toffee','Cosmetics','Pooja Samagri','General Items','Rakesh Masala'] then
    raise exception 'The seeded categories or their order differ';
  end if;
  if exists (select 1 from public.products) or exists (select 1 from public.subcategories) then
    raise exception 'The migration should seed only the approved categories';
  end if;
end;
$$;

insert into auth.users (id) values
  ('91000000-0000-4000-8000-000000000001'),
  ('91000000-0000-4000-8000-000000000002'),
  ('91000000-0000-4000-8000-000000000003'),
  ('91000000-0000-4000-8000-000000000004'),
  ('91000000-0000-4000-8000-000000000005'),
  ('91000000-0000-4000-8000-000000000006'),
  ('91000000-0000-4000-8000-000000000007'),
  ('91000000-0000-4000-8000-000000000008');

insert into public.shop_members (
  user_id, role, can_manage_catalogue, can_manage_prices, can_view_price_history, disabled_at
) values
  ('91000000-0000-4000-8000-000000000001', 'owner', false, false, false, null),
  ('91000000-0000-4000-8000-000000000002', 'admin', false, false, false, null),
  ('91000000-0000-4000-8000-000000000003', 'staff', false, false, false, null),
  ('91000000-0000-4000-8000-000000000004', 'staff', false, true, false, null),
  ('91000000-0000-4000-8000-000000000005', 'staff', true, false, false, null),
  ('91000000-0000-4000-8000-000000000006', 'staff', true, true, true, now()),
  ('91000000-0000-4000-8000-000000000008', 'staff', false, false, true, null);

set local role authenticated;
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000002';

insert into public.selling_units (id, code, name_en, name_hi) values
  ('92000000-0000-4000-8000-000000000001', 'demo-packet', 'Demo packet', 'नमूना पैकेट'),
  ('92000000-0000-4000-8000-000000000002', 'demo-carton', 'Demo carton', 'नमूना कार्टन'),
  ('92000000-0000-4000-8000-000000000003', 'demo-box', 'Demo box', 'नमूना डिब्बा'),
  ('92000000-0000-4000-8000-000000000004', 'demo-bag', 'Demo bag', 'नमूना बोरी');
insert into public.subcategories (id, category_id, slug, name_en, name_hi)
select '93000000-0000-4000-8000-000000000001', id, 'fictional-subcategory', 'Example subcategory', 'नमूना उपश्रेणी'
from public.categories where slug = 'rasan';
insert into public.products (id, category_id, subcategory_id, slug, name_en, name_hi, brand_en, brand_hi)
select '94000000-0000-4000-8000-000000000001', id, '93000000-0000-4000-8000-000000000001',
  'fictional-product', 'Fictional example', 'काल्पनिक नमूना', 'Demo Brand', 'नमूना ब्रांड'
from public.categories where slug = 'rasan';
insert into public.product_aliases (product_id, alias)
values ('94000000-0000-4000-8000-000000000001', 'demo alias');
insert into public.variants (id, product_id, code, base_unit_id)
values (
  '95000000-0000-4000-8000-000000000001', '94000000-0000-4000-8000-000000000001',
  'fictional-variant', '92000000-0000-4000-8000-000000000001'
);
insert into public.variant_selling_units (id, variant_id, base_unit_id, unit_id, base_quantity) values
  ('96000000-0000-4000-8000-000000000002', '95000000-0000-4000-8000-000000000001',
   '92000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000002', 12),
  ('96000000-0000-4000-8000-000000000003', '95000000-0000-4000-8000-000000000001',
   '92000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000003', null);

do $$
begin
  if (select count(*) from public.unit_prices
      where mrp is null and retail_price is null and wholesale_price is null) <> 3
      or not exists (select 1 from public.variant_selling_units where unit_id = base_unit_id and base_quantity = 1)
      or not exists (select 1 from public.variant_selling_units
                     where id = '96000000-0000-4000-8000-000000000003' and base_quantity is null) then
    raise exception 'Base sale, alternate conversions and blank prices must persist';
  end if;
  if (select count(*) from public.search_catalogue(array['काल्पनिक','alias','brand'],'rasan',0)) <> 1
     or (select count(*) from public.search_catalogue(array['alias'],'daily-use',0)) <> 0
     or not exists (select 1 from public.catalogue_counts() c where c.products=1 and c.variants=1)
  then raise exception 'Search or separate product/variant counts differ'; end if;
  if not exists (
    select 1 from public.products p join public.product_aliases a on a.product_id = p.id
    where lower(coalesce(p.name_en, '') || ' ' || coalesce(p.name_hi, '') || ' ' ||
          coalesce(p.brand_en, '') || ' ' || coalesce(p.brand_hi, '')) like '%काल्पनिक%'
      and lower(p.brand_en) like '%demo%' and lower(a.alias) like '%alias%'
  ) then raise exception 'Expected searchable names, brand and alias'; end if;

  begin
    update public.products set category_id = (select id from public.categories where slug = 'daily-use');
    raise exception 'A subcategory from another parent was accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.variant_selling_units (variant_id, base_unit_id, unit_id, base_quantity)
    values ('95000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000003',
            '92000000-0000-4000-8000-000000000004', 12);
    raise exception 'An unrelated base unit was accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    update public.variant_selling_units set base_quantity = 0 where unit_id <> base_unit_id;
    raise exception 'A zero conversion was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.variant_selling_units set archived_at = now() where unit_id = base_unit_id;
    raise exception 'The base selling unit could be archived independently';
  exception when check_violation then null;
  end;
  begin
    update public.variants set size_value = 1;
    raise exception 'A size without a unit was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.unit_prices set retail_price = 1.234;
    raise exception 'A price with excess decimals was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.unit_prices set retail_price = -1;
    raise exception 'A negative price was accepted';
  exception when check_violation then null;
  end;

  begin
    insert into public.variant_selling_units (variant_id, base_unit_id, unit_id, base_quantity)
    values ('95000000-0000-4000-8000-000000000001', '92000000-0000-4000-8000-000000000001',
            '92000000-0000-4000-8000-000000000002', 10);
    raise exception 'A duplicate selling unit was accepted';
  exception when unique_violation then null;
  end;
  begin
    update public.unit_prices set wholesale_price = 'NaN'::numeric;
    raise exception 'A non-finite price was accepted';
  exception when check_violation then null;
  end;

  update public.shop_members set role = 'admin' where role = 'staff';
  if found then raise exception 'An admin could grant staff access'; end if;
end;
$$;

update public.unit_prices set mrp = 100, retail_price = 0, wholesale_price = null
where variant_selling_unit_id = (select id from public.variant_selling_units where unit_id = base_unit_id);
update public.unit_prices set mrp = 1000, retail_price = 750.25, wholesale_price = 700
where variant_selling_unit_id = '96000000-0000-4000-8000-000000000002';
update public.unit_prices set mrp = mrp;

set local role anon;
set local request.jwt.claim.sub = '';
do $$
begin
  begin
    perform 1 from public.unit_prices;
    raise exception 'Anonymous price read was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.products;
    raise exception 'Anonymous catalogue read was allowed';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000007';
do $$
begin
  if exists (select 1 from public.categories) or exists (select 1 from public.unit_prices)
     or exists (select 1 from public.search_catalogue(array[]::text[],null,0)) then
    raise exception 'An authenticated non-member could browse';
  end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000006';
do $$
begin
  if exists (select 1 from public.products) or exists (select 1 from public.price_history) then
    raise exception 'A disabled member retained catalogue permissions';
  end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000003';
do $$
begin
  if (select count(*) from public.unit_prices) <> 3
      or (select count(*) from public.shop_members) <> 1
      or exists (select 1 from public.price_history) then
    raise exception 'Read-only staff access was incorrect';
  end if;
  update public.unit_prices set retail_price = 1;
  if found then raise exception 'Read-only staff changed a price'; end if;
  update public.shop_members set can_manage_prices = true;
  if found then raise exception 'Staff elevated their own permissions'; end if;
  begin
    insert into public.shop_members (user_id, role)
    values ('91000000-0000-4000-8000-000000000007', 'owner');
    raise exception 'Staff created an owner membership';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.categories (slug, name_en, name_hi) values ('unauthorized', 'Example', 'नमूना');
    raise exception 'Read-only staff created a category';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000004';
do $$
begin
  update public.unit_prices set retail_price = null
  where variant_selling_unit_id = '96000000-0000-4000-8000-000000000002';
  if not found then raise exception 'Authorised price editor could not clear a price'; end if;
  update public.products set name_en = 'Unauthorised';
  if found then raise exception 'Price editor changed a product'; end if;
  if exists (select 1 from public.price_history) then
    raise exception 'Price editor inherited history access';
  end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000005';
do $$
begin
  update public.subcategories set archived_at = now() where slug = 'fictional-subcategory';
  if not found then raise exception 'Authorised catalogue editor could not archive a subcategory'; end if;
  update public.unit_prices set mrp = 1;
  if found then raise exception 'Catalogue editor inherited price write access'; end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000004';
do $$
begin
  if exists (select 1 from public.search_catalogue(array[]::text[],null,0))
     or exists (select 1 from public.products) or exists (select 1 from public.product_aliases)
     or exists (select 1 from public.variants) or exists (select 1 from public.variant_selling_units)
     or exists (select 1 from public.unit_prices) then
    raise exception 'Archived parents leaked dependent rows to staff';
  end if;
  update public.unit_prices set retail_price = 2;
  if found then raise exception 'An archived price was editable by price-only staff'; end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000008';
do $$
begin
  if (select count(*) from public.price_history) <> 3 or not exists (
    select 1 from public.price_history
    where variant_selling_unit_id = '96000000-0000-4000-8000-000000000002'
      and changed_by = '91000000-0000-4000-8000-000000000004'
      and previous_retail_price = 750.25 and new_retail_price is null
      and previous_mrp = 1000 and new_mrp = 1000 and base_quantity_at_change = 12
  ) then raise exception 'Missing or duplicate audit entries, actor, or conversion snapshot'; end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';
do $$
begin
  update public.subcategories set archived_at = null where slug = 'fictional-subcategory';
  update public.categories set archived_at = now() where slug = 'rasan';
  update public.shop_members set can_manage_prices = true
  where user_id = '91000000-0000-4000-8000-000000000003';
  if not found then raise exception 'Owner could not configure staff'; end if;
  update public.shop_members set role = 'staff' where role = 'owner';
  if found then raise exception 'Owner row was editable through the API'; end if;
  begin
    update public.price_history set new_mrp = 1;
    raise exception 'Owner could alter the audit history through the API';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.products;
    raise exception 'Owner could hard delete catalogue records through the API';
  exception when insufficient_privilege then null;
  end;
  begin
    perform nextval('public.price_history_id_seq');
    raise exception 'An API member could advance the audit sequence';
  exception when insufficient_privilege then null;
  end;
  if not exists (select 1 from public.unit_prices
                 where retail_price = 0 and mrp = 100 and wholesale_price is null) then
    raise exception 'Changing a carton price altered its base packet, zero or unknown wholesale price';
  end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000003';
do $$
begin
  if exists (select 1 from public.products) or exists (select 1 from public.subcategories)
      or exists (select 1 from public.unit_prices) then
    raise exception 'Archiving a main category did not hide dependent records from staff';
  end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';
update public.categories set archived_at = null where slug = 'rasan';
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000003';
do $$
begin
  update public.unit_prices set retail_price = 710
  where variant_selling_unit_id = '96000000-0000-4000-8000-000000000002';
  if not found then raise exception 'Restored category or owner-configured price access did not take effect'; end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000005';
update public.products set archived_at = now() where slug = 'fictional-product';
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000003';
do $$
begin
  if exists (select 1 from public.products) or exists (select 1 from public.unit_prices) then
    raise exception 'An archived product leaked to staff';
  end if;
end;
$$;

set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000005';
update public.products set archived_at = null where slug = 'fictional-product';
update public.variant_selling_units set archived_at = now()
where id = '96000000-0000-4000-8000-000000000002';
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000003';
do $$
begin
  if (select count(*) from public.unit_prices) <> 2 or not exists (
    select 1 from public.variant_selling_units where unit_id = base_unit_id
  ) then raise exception 'Archiving an alternate pack did not preserve the other sale options'; end if;
end;
$$;

reset role;
rollback;
