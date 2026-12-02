begin;

create function public.catalogue_csv_export()
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'product_key',p.id::text,'category',c.slug,'name_en',p.name_en,'name_hi',p.name_hi,
    'brand_en',p.brand_en,'brand_hi',p.brand_hi,
    'variant_key',v.id::text,'variant_en',v.label_en,'variant_hi',v.label_hi,
    'size',v.size_value::text,'size_unit',sz.code,'base_unit',b.code,
    'verified_mrp',offered.mrp::text,'verified_mrp_unit',offered.code,
    'mode',r.mode,'purchase_amount',r.direct_amount::text,'purchase_mrp',r.mrp::text,
    'discount',r.discount::text,'quantity',r.quantity::text,'quantity_unit',qu.code,
    'packing',pu.code,'mahajan',r.mahajan,'calculated_rate',r.amount::text
  ) order by p.slug,v.id),'[]'::jsonb)
  from public.products p
  join public.categories c on c.id=p.category_id and c.archived_at is null
  left join public.subcategories sc on sc.id=p.subcategory_id and sc.archived_at is null
  left join (
    select v0.* from public.variants v0
    join public.selling_units u on u.id=v0.base_unit_id and u.archived_at is null
    where v0.archived_at is null
  ) v on v.product_id=p.id
  left join public.selling_units sz on sz.id=v.size_unit_id
  left join public.selling_units b on b.id=v.base_unit_id
  left join public.purchase_rates r on r.variant_id=v.id
  left join public.selling_units qu on qu.id=r.quantity_unit_id
  left join public.selling_units pu on pu.id=r.packing_id
  left join lateral (
    select q.mrp,u.code from public.variant_selling_units s
    join public.unit_prices q on q.variant_selling_unit_id=s.id
    join public.selling_units u on u.id=s.unit_id
    where s.variant_id=v.id and s.archived_at is null and q.mrp is not null
    order by (s.unit_id<>s.base_unit_id),s.id limit 1
  ) offered on true
  where private.has_shop_permission('manage_catalogue')
    and p.archived_at is null and (p.subcategory_id is null or sc.id is not null)
  having private.has_shop_permission('manage_catalogue');
$$;

-- Serialize confirmation with all catalogue inserts/updates, including normal editors.
-- Keep the lock helper narrow. The import still runs under the caller's RLS permissions.
create function private.lock_catalogue_csv()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.has_shop_permission('manage_catalogue') then raise insufficient_privilege; end if;
  lock table public.products in share row exclusive mode;
end;
$$;

create function public.catalogue_csv_import(batch jsonb, confirm boolean default false)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  product jsonb;
  pack jsonb;
  rate jsonb;
  cats jsonb;
  units jsonb;
  category_id uuid;
  product_id uuid;
  variant_id uuid;
  reasons jsonb := '[]'::jsonb;
  seen_names text[] := '{}';
  seen_keys text[] := '{}';
  pack_keys text[];
  pack_signatures jsonb;
  signature jsonb;
  incoming text[];
  unit_code text;
  variant_count integer := 0;
begin
  if not private.has_shop_permission('manage_catalogue') then raise insufficient_privilege; end if;
  if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch) not between 1 and 2000 then
    raise exception using errcode='22023', message='Invalid CSV batch';
  end if;
  if confirm then perform private.lock_catalogue_csv(); end if;
  select coalesce(jsonb_object_agg(c.slug,c.id),'{}'::jsonb) into cats
    from public.categories c where c.archived_at is null;
  select coalesce(jsonb_object_agg(u.code,u.id),'{}'::jsonb) into units
    from public.selling_units u where u.archived_at is null;

  for product in select value from jsonb_array_elements(batch)
  loop
    if jsonb_typeof(product) is distinct from 'object'
      or jsonb_typeof(product->'variants') is distinct from 'array'
      or product->>'key' is null then raise exception using errcode='22023',message='Invalid product group'; end if;
    variant_count := variant_count+jsonb_array_length(product->'variants');
    if variant_count>2000 then raise exception using errcode='22023',message='Too many variants'; end if;
    if greatest(length(product->>'nameEn'),length(product->>'nameHi'))>250
        or greatest(length(product->>'brandEn'),length(product->>'brandHi'))>120 then
      raise exception using errcode='22023',message='Invalid product text';
    end if;
    incoming := array_remove(array[
      nullif(lower(normalize(btrim(product->>'nameEn'))),''),
      nullif(lower(normalize(btrim(product->>'nameHi'))),'')
    ],null);
    if cardinality(incoming)=0 then raise exception using errcode='22023',message='Product name required'; end if;
    if not cats ? (product->>'category') or product->>'category' is null then
      reasons := reasons || jsonb_build_array(jsonb_build_object('row',product->'line','code','category'));
    end if;
    if incoming && seen_names or (product->>'key')=any(seen_keys) or exists (
      select 1 from public.products p
      where p.id::text=product->>'key' or p.slug=product->>'key'
        or lower(normalize(btrim(p.name_en)))=any(incoming)
        or lower(normalize(btrim(p.name_hi)))=any(incoming)
    ) then
      reasons := reasons || jsonb_build_array(jsonb_build_object('row',product->'line','code','existing'));
    end if;
    seen_names:=seen_names||incoming;
    seen_keys:=array_append(seen_keys,product->>'key');
    pack_keys:='{}';
    pack_signatures:='[]'::jsonb;
    for pack in select value from jsonb_array_elements(product->'variants')
    loop
      rate:=nullif(pack->'rate','null'::jsonb);
      if pack->>'key' is null or pack->>'baseUnit' is null then
        raise exception using errcode='22023',message='Variant key and base unit required';
      end if;
      signature:=jsonb_build_array(lower(normalize(btrim(pack->>'labelEn'))),
        lower(normalize(btrim(pack->>'labelHi'))),trim_scale((pack->>'size')::numeric),pack->>'sizeUnit',pack->>'baseUnit');
      if (pack->>'key')=any(pack_keys) or pack_signatures @> jsonb_build_array(signature) then
        reasons := reasons || jsonb_build_array(jsonb_build_object('row',pack->'line','code','duplicate'));
      end if;
      pack_keys:=array_append(pack_keys,pack->>'key');
      pack_signatures:=pack_signatures||jsonb_build_array(signature);
      foreach unit_code in array array[pack->>'baseUnit',pack->>'sizeUnit',pack->>'verifiedUnit',rate->>'quantityUnit',rate->>'packing']
      loop
        if unit_code is not null and not units ? unit_code then
          reasons := reasons || jsonb_build_array(jsonb_build_object('row',pack->'line','code','unit'));
          exit;
        end if;
      end loop;
    end loop;
  end loop;

  if not confirm or reasons<>'[]'::jsonb then
    return jsonb_build_object('problems',reasons,'products',jsonb_array_length(batch),'variants',variant_count,'applied',false);
  end if;

  for product in select value from jsonb_array_elements(batch)
  loop
    category_id:=(cats->>(product->>'category'))::uuid;
    insert into public.products(category_id,slug,name_en,name_hi,brand_en,brand_hi)
    values(category_id,'product-'||gen_random_uuid(),product->>'nameEn',product->>'nameHi',
      product->>'brandEn',product->>'brandHi') returning id into product_id;

    for pack in select value from jsonb_array_elements(product->'variants')
    loop
      insert into public.variants(product_id,code,label_en,label_hi,size_value,size_unit_id,base_unit_id)
      values(product_id,'pack-'||gen_random_uuid(),pack->>'labelEn',pack->>'labelHi',
        (pack->>'size')::public.catalogue_quantity,(units->>(pack->>'sizeUnit'))::uuid,
        (units->>(pack->>'baseUnit'))::uuid) returning id into variant_id;
      if pack->>'verifiedMrp' is not null then
        if pack->>'verifiedUnit' is null then raise exception using errcode='22023',message='MRP unit required'; end if;
        perform public.save_shop_register(jsonb_build_object('variantId',variant_id,'prices',jsonb_build_array(
          jsonb_build_object('kind','mrp','unitId',units->>(pack->>'verifiedUnit'),'amount',pack->>'verifiedMrp'))));
      end if;
      rate:=nullif(pack->'rate','null'::jsonb);
      if rate is not null then
        perform public.save_purchase_diary(jsonb_build_object('rates',jsonb_build_array(
          rate-'quantityUnit'-'packing'||jsonb_build_object('variantId',variant_id,'quantityUnitId',units->>(rate->>'quantityUnit'),
            'packingId',units->>(rate->>'packing')))));
      end if;
    end loop;
  end loop;
  return jsonb_build_object('problems','[]'::jsonb,'products',jsonb_array_length(batch),'variants',variant_count,'applied',true);
end;
$$;

revoke all on function public.catalogue_csv_export(), public.catalogue_csv_import(jsonb,boolean),
  private.lock_catalogue_csv() from public,anon,authenticated;
grant execute on function public.catalogue_csv_export(), public.catalogue_csv_import(jsonb,boolean),
  private.lock_catalogue_csv() to authenticated;

commit;
