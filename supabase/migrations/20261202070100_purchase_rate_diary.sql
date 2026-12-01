begin;

-- Keep legacy amounts, purchase-independent MRPs and historic selling rates intact.
insert into public.selling_units (code,name_en,name_hi)
values ('tin','Tin','Tin') on conflict (code) do nothing;

create or replace function private.has_shop_permission(permission text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.shop_members m
    where m.user_id = (select auth.uid()) and m.disabled_at is null
      and case permission
        when 'browse' then true
        when 'manage_catalogue' then m.role in ('owner','admin')
        when 'manage_prices' then m.role in ('owner','admin') or m.can_manage_prices
        when 'view_price_history' then m.role in ('owner','admin') or m.can_view_price_history
        when 'manage_staff' then m.role = 'owner'
        else false
      end
  );
$$;

alter policy product_add on public.products with check (
  (select private.has_shop_permission('manage_catalogue')) or
  (archived_at is null and (select private.has_shop_permission('browse')) and exists (
    select 1 from public.categories c where c.id=category_id and c.archived_at is null
  ) and (subcategory_id is null or exists (
    select 1 from public.subcategories sc where sc.id=subcategory_id and sc.archived_at is null
  )))
);
alter policy product_edit on public.products using (
  (select private.has_shop_permission('manage_catalogue')) or
  (archived_at is null and (select private.has_shop_permission('browse')))
) with check (
  (select private.has_shop_permission('manage_catalogue')) or
  (archived_at is null and (select private.has_shop_permission('browse')) and exists (
    select 1 from public.categories c where c.id=category_id and c.archived_at is null
  ) and (subcategory_id is null or exists (
    select 1 from public.subcategories sc where sc.id=subcategory_id and sc.archived_at is null
  )))
);
alter policy variant_add on public.variants with check (
  (select private.has_shop_permission('manage_catalogue')) or
  (archived_at is null and (select private.has_shop_permission('browse')) and exists (
    select 1 from public.products p where p.id = product_id and p.archived_at is null
  ) and exists (
    select 1 from public.selling_units u where u.id=base_unit_id and u.archived_at is null
  ))
);
alter policy variant_edit on public.variants using (
  (select private.has_shop_permission('manage_catalogue')) or
  (archived_at is null and (select private.has_shop_permission('browse')) and exists (
    select 1 from public.products p where p.id = product_id and p.archived_at is null
  ))
) with check (
  (select private.has_shop_permission('manage_catalogue')) or
  (archived_at is null and (select private.has_shop_permission('browse')) and exists (
    select 1 from public.products p where p.id = product_id and p.archived_at is null
  ))
);

create domain public.purchase_discount as numeric
  check (value between 0 and 100 and scale(value) <= 4);

create table public.brand_purchase_defaults (
  brand text not null check (length(btrim(brand)) between 1 and 120),
  brand_key text generated always as (lower(normalize(btrim(brand)))) stored primary key,
  discount public.purchase_discount
);
alter table public.brand_purchase_defaults enable row level security;
revoke all on public.brand_purchase_defaults from public, anon, authenticated;
grant select, insert on public.brand_purchase_defaults to authenticated;
grant update (brand, discount) on public.brand_purchase_defaults to authenticated;
create policy brand_default_read on public.brand_purchase_defaults for select to authenticated
  using ((select private.has_shop_permission('browse')));
create policy brand_default_add on public.brand_purchase_defaults for insert to authenticated
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy brand_default_edit on public.brand_purchase_defaults for update to authenticated
  using ((select private.has_shop_permission('manage_catalogue')))
  with check ((select private.has_shop_permission('manage_catalogue')));

create table public.purchase_rates (
  variant_id uuid primary key references public.variants(id),
  mode text not null check (mode in ('direct','discount')),
  direct_amount public.inr_amount,
  mrp public.inr_amount,
  discount public.purchase_discount,
  amount numeric generated always as (
    case when mode = 'direct' then direct_amount else mrp * (100 - discount) * 0.01 end
  ) stored,
  quantity public.catalogue_quantity,
  quantity_unit_id uuid references public.selling_units(id),
  packing_id uuid references public.selling_units(id),
  mahajan text check (length(btrim(mahajan)) between 1 and 150),
  updated_at timestamptz not null default clock_timestamp(),
  rate_at timestamptz not null default clock_timestamp(),
  check ((quantity is null) = (quantity_unit_id is null)),
  check ((mode = 'direct' and direct_amount is not null and mrp is null and discount is null)
    or (mode = 'discount' and direct_amount is null and mrp is not null and discount is not null))
);
alter table public.purchase_rates enable row level security;
revoke all on public.purchase_rates from public, anon, authenticated;
grant select, insert (variant_id,mode,direct_amount,mrp,discount,quantity,quantity_unit_id,packing_id,mahajan)
  on public.purchase_rates to authenticated;
grant update (mode,direct_amount,mrp,discount,quantity,quantity_unit_id,packing_id,mahajan)
  on public.purchase_rates to authenticated;

create function private.active_purchase_variant(target uuid)
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from public.variants v
    join public.products p on p.id=v.product_id and p.archived_at is null
    join public.categories c on c.id=p.category_id and c.archived_at is null
    join public.selling_units b on b.id=v.base_unit_id and b.archived_at is null
    left join public.subcategories s on s.id=p.subcategory_id and s.archived_at is null
    where v.id=target and v.archived_at is null and (p.subcategory_id is null or s.id is not null)
  );
$$;
revoke all on function private.active_purchase_variant(uuid) from public, anon, authenticated;
grant execute on function private.active_purchase_variant(uuid) to authenticated;

create policy purchase_read on public.purchase_rates for select to authenticated
  using ((select private.has_shop_permission('browse')) and private.active_purchase_variant(variant_id));
create policy purchase_add on public.purchase_rates for insert to authenticated
  with check ((select private.has_shop_permission('browse')) and private.active_purchase_variant(variant_id));
create policy purchase_edit on public.purchase_rates for update to authenticated
  using ((select private.has_shop_permission('browse')) and private.active_purchase_variant(variant_id))
  with check ((select private.has_shop_permission('browse')) and private.active_purchase_variant(variant_id));

alter table public.price_history add column previous_purchase jsonb, add column new_purchase jsonb;
create index price_history_purchase_latest on public.price_history (variant_selling_unit_id,id desc)
  where new_purchase is not null;
create policy purchase_history_read on public.price_history for select to authenticated
  using (new_purchase is not null and (select private.has_shop_permission('browse'))
    and exists (select 1 from public.variant_selling_units s
      where s.id=variant_selling_unit_id and private.active_purchase_variant(s.variant_id)));

-- Keep the date of the rate when a supplier or an equivalent calculation changes.
create function private.stamp_purchase_rate()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' then new.rate_at := new.updated_at;
  else
    new.updated_at := greatest(new.updated_at,old.updated_at + interval '1 microsecond');
    if (old.amount,old.quantity,old.quantity_unit_id,old.packing_id) is distinct from (
    case when new.mode='direct' then new.direct_amount else new.mrp*(100-new.discount)*0.01 end,
    new.quantity,new.quantity_unit_id,new.packing_id
    ) then new.rate_at := new.updated_at;
    end if;
  end if;
  return new;
end;
$$;

create function private.record_purchase_rate()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.price_history (variant_selling_unit_id,changed_by,changed_at,previous_purchase,new_purchase)
  select s.id,auth.uid(),new.rate_at,
    jsonb_build_object('amount',old.amount,'quantity',old.quantity,'unit',u.name_en,
      'packing',p.name_en,'date',old.rate_at),
    jsonb_build_object('amount',new.amount,'quantity',new.quantity,'unit',nu.name_en,
      'packing',np.name_en,'date',new.rate_at)
  from public.variant_selling_units s
  left join public.selling_units u on u.id=old.quantity_unit_id
  left join public.selling_units p on p.id=old.packing_id
  left join public.selling_units nu on nu.id=new.quantity_unit_id
  left join public.selling_units np on np.id=new.packing_id
  where s.variant_id=new.variant_id and s.unit_id=s.base_unit_id and s.pack_slot is null;
  return new;
end;
$$;
revoke all on function private.stamp_purchase_rate(), private.record_purchase_rate() from public,anon,authenticated;
create trigger stamp_purchase before insert or update on public.purchase_rates
  for each row execute function private.stamp_purchase_rate();
create trigger purchase_rate_history after update on public.purchase_rates
  for each row when ((old.amount,old.quantity,old.quantity_unit_id,old.packing_id)
    is distinct from (new.amount,new.quantity,new.quantity_unit_id,new.packing_id))
  execute function private.record_purchase_rate();

create view public.purchase_rate_details with (security_invoker=true) as
select v.id as variant_id, p.slug as product_slug, c.slug as category_slug, p.name_en,p.name_hi,
  v.label_en,v.label_hi,v.size_value,sz.name_en as size_unit,
  r.mode,r.direct_amount,r.mrp,r.discount,r.amount,r.quantity,r.quantity_unit_id,
  qu.name_en as unit, r.packing_id,pu.name_en as packing,r.mahajan,r.updated_at,
  offered.mrp as verified_mrp, offered.unit as verified_mrp_unit, history.previous_purchase as previous,
  case when r.quantity > 0 then r.amount / r.quantity end as unit_cost,
  case when r.quantity > 0 and v.size_value > 0 and sz.code in ('l','ml')
    and qu.code in ('piece','packet','pouch','tin','bottle','jar')
    then r.amount / (r.quantity * v.size_value * case when sz.code='ml' then 0.001 else 1 end) end as litre_cost
from public.variants v
join public.products p on p.id=v.product_id and p.archived_at is null
join public.categories c on c.id=p.category_id and c.archived_at is null
join public.selling_units b on b.id=v.base_unit_id and b.archived_at is null
left join public.subcategories sc on sc.id=p.subcategory_id and sc.archived_at is null
left join public.selling_units sz on sz.id=v.size_unit_id
left join public.purchase_rates r on r.variant_id=v.id
left join public.selling_units qu on qu.id=r.quantity_unit_id
left join public.selling_units pu on pu.id=r.packing_id
left join lateral (
  select q.mrp, u.name_en as unit from public.variant_selling_units s
  join public.unit_prices q on q.variant_selling_unit_id=s.id
  join public.selling_units u on u.id=s.unit_id
  where s.variant_id=v.id and s.archived_at is null and q.mrp is not null
  order by (s.unit_id<>s.base_unit_id),s.id limit 1
) offered on true
left join lateral (
  select h.previous_purchase from public.variant_selling_units s
  join public.price_history h on h.variant_selling_unit_id=s.id
  where s.variant_id=v.id and s.unit_id=s.base_unit_id and s.pack_slot is null and h.new_purchase is not null
  order by h.id desc limit 1
) history on true
where v.archived_at is null and (p.subcategory_id is null or sc.id is not null);
revoke all on public.purchase_rate_details from public,anon,authenticated;
grant select on public.purchase_rate_details to authenticated;

create or replace function public.save_shop_register(entry jsonb)
returns text
language plpgsql security invoker set search_path = ''
as $$
declare
  product jsonb := entry->'product';
  pack jsonb := entry->'variant';
  target_product_id uuid := (entry->>'productId')::uuid;
  variant_id uuid := (entry->>'variantId')::uuid;
  category uuid := (product->>'categoryId')::uuid;
  category_before uuid := (product->>'expectedCategoryId')::uuid;
  product_slug text;
  item jsonb;
  item_variant uuid;
begin
  if not private.has_shop_permission('browse') then raise insufficient_privilege; end if;
  if product is not null then
    if not exists (select 1 from public.categories where id = category and archived_at is null) or
       greatest(length(product->>'nameEn'), length(product->>'nameHi')) > 250 then
      raise exception using errcode = '22023', message = 'Invalid product';
    end if;
    if target_product_id is null then
      insert into public.products (category_id, slug, name_en, name_hi, brand_en, brand_hi)
      values (category, 'product-' || gen_random_uuid(), product->>'nameEn', product->>'nameHi', product->>'brandEn', product->>'brandHi')
      returning id, slug into target_product_id, product_slug;
    else
      update public.products
        set category_id = category, subcategory_id = case when category_id = category then subcategory_id end,
            name_en = product->>'nameEn', name_hi = product->>'nameHi',
            brand_en = case when product ? 'brandEn' then product->>'brandEn' else brand_en end,
            brand_hi = case when product ? 'brandHi' then product->>'brandHi' else brand_hi end
      where id = target_product_id and archived_at is null and category_id = category_before
        and name_en is not distinct from product->>'expectedNameEn'
        and name_hi is not distinct from product->>'expectedNameHi'
        and (not product ? 'brandEn' or brand_en is not distinct from product->>'expectedBrandEn')
        and (not product ? 'brandHi' or brand_hi is not distinct from product->>'expectedBrandHi')
      returning slug into product_slug;
      if not found then raise exception using errcode = '40001', message = 'Product changed'; end if;
    end if;
  elsif target_product_id is not null then
    select slug into strict product_slug from public.products where id = target_product_id and archived_at is null;
  end if;

  if pack is not null then
    if (pack->>'sizeUnitId' is not null and not exists (
      select 1 from public.selling_units where id = (pack->>'sizeUnitId')::uuid and archived_at is null
    )) or (variant_id is null and not exists (
      select 1 from public.selling_units where id = (pack->>'baseUnitId')::uuid and archived_at is null
    )) then
      raise exception using errcode = '22023', message = 'Invalid variant unit';
    end if;
    if variant_id is null then
      insert into public.variants (id, product_id, code, label_en, label_hi, size_value, size_unit_id, base_unit_id)
      values (coalesce((entry->>'newVariantId')::uuid,gen_random_uuid()), target_product_id, 'pack-' || gen_random_uuid(), pack->>'labelEn', pack->>'labelHi',
              (pack->>'size')::public.catalogue_quantity, (pack->>'sizeUnitId')::uuid, (pack->>'baseUnitId')::uuid)
      returning id into variant_id;
    else
      update public.variants set label_en = pack->>'labelEn', label_hi = pack->>'labelHi',
        size_value = (pack->>'size')::public.catalogue_quantity, size_unit_id = (pack->>'sizeUnitId')::uuid
      where id = variant_id and public.variants.product_id = target_product_id and archived_at is null
        and label_en is not distinct from pack->>'expectedLabelEn'
        and label_hi is not distinct from pack->>'expectedLabelHi'
        and size_value is not distinct from (pack->>'expectedSize')::numeric
        and size_unit_id is not distinct from (pack->>'expectedSizeUnitId')::uuid;
      if not found then raise exception using errcode = '40001', message = 'Variant changed'; end if;
    end if;
  end if;

  if coalesce(jsonb_array_length(entry->'prices'), 0) > 120 then
    raise exception using errcode = '22023', message = 'Too many price changes';
  end if;
  -- Stable locking order for concurrent bulk saves affecting overlapping variants.
  for item in select value from jsonb_array_elements(entry->'prices')
    order by coalesce(value->>'variantId', variant_id::text)
  loop
    item_variant := coalesce(variant_id, (item->>'variantId')::uuid);
    perform private.save_register_price(item_variant, item);
  end loop;
  return coalesce(product_slug, 'saved');
end;
$$;

create function public.save_purchase_diary(entry jsonb)
returns text language plpgsql security invoker set search_path = ''
as $$
declare
  item jsonb;
  edit jsonb;
  target uuid;
  created uuid;
  product_slug text;
  changed uuid;
begin
  if not private.has_shop_permission('browse') then raise insufficient_privilege; end if;
  if entry ? 'catalogue' then
    edit := (entry->'catalogue') - 'prices' - 'newVariantId';
    if edit ? 'variant' and edit->>'variantId' is null then
      created := gen_random_uuid();
      edit := edit || jsonb_build_object('newVariantId',created);
    end if;
    product_slug := public.save_shop_register(edit);
  end if;
  if coalesce(jsonb_array_length(entry->'rates'),0) > 40 then
    raise exception using errcode='22023',message='Too many rates';
  end if;
  for item in select value from jsonb_array_elements(entry->'rates') order by value->>'variantId'
  loop
    target := coalesce((item->>'variantId')::uuid,created);
    if not private.active_purchase_variant(target) then raise insufficient_privilege; end if;
    if item ? 'packingId' and item->>'packingId' is not null and not exists (
      select 1 from public.selling_units where id=(item->>'packingId')::uuid and archived_at is null
    ) then raise exception using errcode='22023',message='Invalid packing'; end if;
    if item ? 'quantityUnitId' and item->>'quantityUnitId' is not null and not exists (
      select 1 from public.selling_units where id=(item->>'quantityUnitId')::uuid and archived_at is null
    ) then raise exception using errcode='22023',message='Invalid unit'; end if;
    if item->>'expected' is null then
      insert into public.purchase_rates (variant_id,mode,direct_amount,mrp,discount,quantity,quantity_unit_id,packing_id,mahajan)
      values (target,item->>'mode',(item->>'directAmount')::numeric,(item->>'mrp')::numeric,
        (item->>'discount')::numeric,(item->>'quantity')::numeric,(item->>'quantityUnitId')::uuid,
        (item->>'packingId')::uuid,item->>'mahajan')
      on conflict (variant_id) do nothing returning variant_id into changed;
    else
      update public.purchase_rates set
        mode=coalesce(item->>'mode',mode),
        direct_amount=case when item ? 'directAmount' then (item->>'directAmount')::numeric else direct_amount end,
        mrp=case when item ? 'mrp' then (item->>'mrp')::numeric else mrp end,
        discount=case when item ? 'discount' then (item->>'discount')::numeric else discount end,
        quantity=case when item ? 'quantity' then (item->>'quantity')::numeric else quantity end,
        quantity_unit_id=case when item ? 'quantityUnitId' then (item->>'quantityUnitId')::uuid else quantity_unit_id end,
        packing_id=case when item ? 'packingId' then (item->>'packingId')::uuid else packing_id end,
        mahajan=case when item ? 'mahajan' then item->>'mahajan' else mahajan end
      where variant_id=target and updated_at=(item->>'expected')::timestamptz
      returning variant_id into changed;
    end if;
    if changed is null then raise exception using errcode='40001',message='Purchase rate changed'; end if;
  end loop;
  return coalesce(product_slug,'saved');
end;
$$;

revoke all on function public.save_purchase_diary(jsonb) from public,anon,authenticated;
grant execute on function public.save_purchase_diary(jsonb) to authenticated;

commit;
