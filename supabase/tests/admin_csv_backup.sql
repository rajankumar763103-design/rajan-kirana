-- Isolated test only. A failed batch must roll back all new rows.
begin;
insert into auth.users(id) values ('99000000-0000-4000-8000-000000000001'),
  ('99000000-0000-4000-8000-000000000002'),('99000000-0000-4000-8000-000000000003'),
  ('99000000-0000-4000-8000-000000000004');
insert into public.shop_members(user_id,role) values
  ('99000000-0000-4000-8000-000000000001','owner'),('99000000-0000-4000-8000-000000000002','staff'),
  ('99000000-0000-4000-8000-000000000003','admin');
set local role authenticated;
set local request.jwt.claim.sub='99000000-0000-4000-8000-000000000001';

do $$
declare
  batch jsonb := '[{"key":"p-one","line":2,"category":"rasan","nameEn":"Fictional CSV Tin","nameHi":"काल्पनिक डिब्बा",
    "variants":[{"key":"pack-one","line":2,"labelEn":"Tin","size":"15","sizeUnit":"l","baseUnit":"tin",
      "verifiedMrp":"4000.00","verifiedUnit":"tin",
      "rate":{"mode":"discount","mrp":"99.99","discount":"12.34","quantity":"1",
        "quantityUnit":"tin","packing":"tin","mahajan":"Fictional Supplier"}}]},
    {"key":"p-two","line":3,"category":"oil-refine","nameEn":"Fictional CSV Blank","variants":[]}]'::jsonb;
  preview jsonb;
  exported jsonb;
  bad jsonb;
  original_count bigint := (select count(*) from public.products);
  existing_id uuid;
begin
  preview:=public.catalogue_csv_import(batch,false);
  if preview->'problems'<>'[]'::jsonb or (preview->>'applied')::boolean
    or (select count(*) from public.products)<>original_count then raise exception 'Preview changed data'; end if;

  bad:=jsonb_set(batch,'{0,variants,0,baseUnit}','"missing-unit"');
  if public.catalogue_csv_import(bad,false)->'problems'='[]'::jsonb then raise exception 'Unknown unit passed'; end if;

  bad:=batch||'[{"key":"p-bad","line":4,"category":"rasan","nameEn":"Fictional CSV Invalid",
    "variants":[{"key":"bad-pack","line":4,"baseUnit":"tin","rate":{"mode":"direct","directAmount":"-1"}}]}]';
  begin
    perform public.catalogue_csv_import(bad,true);
    raise exception 'Negative money accepted';
  exception when check_violation then null;
  end;
  if (select count(*) from public.products)<>original_count then raise exception 'Partial import committed'; end if;

  if not (public.catalogue_csv_import(batch,true)->>'applied')::boolean then raise exception 'Valid import rejected'; end if;
  exported:=public.catalogue_csv_export();
  if not exported @> '[{"name_en":"Fictional CSV Tin","verified_mrp":"4000.00","mode":"discount",
    "discount":"12.34","quantity":"1","quantity_unit":"tin","packing":"tin","mahajan":"Fictional Supplier"}]'
    or not exported @> '[{"name_en":"Fictional CSV Blank","variant_key":null,"purchase_amount":null}]'
    or not exists(select 1 from public.purchase_rates where amount=87.651234)
  then raise exception 'Export omitted verified fields or exact amount'; end if;

  if (public.catalogue_csv_import(batch,true)->>'applied')::boolean
    or (select count(*) from public.products)<>original_count+2 then raise exception 'Repeat import overwrote records'; end if;
  select id into existing_id from public.products where name_en='Fictional CSV Tin';
  update public.products set archived_at=now() where id=existing_id;
  if public.catalogue_csv_import(batch,false)->'problems'='[]'::jsonb then raise exception 'Archived duplicate passed'; end if;
  update public.products set archived_at=null where id=existing_id;
  if not exists(select 1 from public.products where id=existing_id and archived_at is null) then
    raise exception 'Owner could not restore an archived product';
  end if;
  update public.categories set name_en='Fictional Rename',sort_order=29 where slug='rasan';

  perform set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000003',true);
  if public.catalogue_csv_export() is null then raise exception 'Admin export denied'; end if;
  perform set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000002',true);
  if public.catalogue_csv_export() is not null then raise exception 'Staff export exposed data'; end if;
  update public.categories set name_en='Rejected Staff Rename' where slug='rasan';
  if found or not exists(select 1 from public.categories where slug='rasan'
    and name_en='Fictional Rename' and sort_order=29) then
    raise exception 'Category rename or sort order was improperly accessible';
  end if;
  begin
    perform public.catalogue_csv_import(batch,true);
    raise exception 'Staff import allowed';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000004',true);
  if public.catalogue_csv_export() is not null then raise exception 'Outsider export exposed data'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
  if has_function_privilege('anon','public.catalogue_csv_export()','execute')
    or has_function_privilege('anon','public.catalogue_csv_import(jsonb,boolean)','execute')
  then raise exception 'Anonymous CSV access'; end if;
end $$;
rollback;
