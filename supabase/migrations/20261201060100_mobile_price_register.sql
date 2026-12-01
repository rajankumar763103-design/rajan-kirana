begin;

-- Keep existing sale identities and price/history rows. Additional wholesale
-- configurations can share a packaging unit while regular sale options stay unique.
alter table public.variant_selling_units
  add column pack_slot uuid,
  add column packing_quantity public.catalogue_quantity,
  add column packing_unit_id uuid references public.selling_units(id),
  add column packing_explicit boolean not null default false,
  add constraint sale_packing_pair check ((packing_quantity is null) = (packing_unit_id is null)),
  drop constraint variant_selling_units_variant_id_unit_id_key,
  drop constraint variant_selling_units_check,
  add constraint sale_base_option check (
    pack_slot is not null or unit_id <> base_unit_id or (base_quantity is not distinct from 1 and archived_at is null)
  ),
  add constraint sale_pack_conversion check (
    pack_slot is null or (base_quantity is null and packing_explicit)
  ),
  add constraint sale_pack_explicit_quantity check (packing_explicit or packing_quantity is null),
  add constraint sale_variant_unit_slot_key unique nulls not distinct (variant_id, unit_id, pack_slot);

create unique index sale_active_pack_unique
  on public.variant_selling_units (variant_id, unit_id, packing_quantity, packing_unit_id) nulls not distinct
  where pack_slot is not null and archived_at is null;

alter table public.price_history
  add column packing_quantity_at_change public.catalogue_quantity,
  add column packing_unit_id_at_change uuid references public.selling_units(id);

grant update (packing_quantity, packing_unit_id, packing_explicit)
  on public.variant_selling_units to authenticated;

-- Reference vocabulary. Existing shop unit names and definitions are kept.
insert into public.selling_units (code, name_en, name_hi) values
  ('kg', 'kg', 'kg'), ('g', 'g', 'g'), ('ml', 'ml', 'ml'), ('l', 'L', 'L'),
  ('piece', 'Piece', 'Piece'), ('packet', 'Packet', 'Packet'),
  ('bori', 'Bori', 'Bori'), ('katta', 'Katta', 'Katta'), ('peti', 'Peti', 'Peti'),
  ('carton', 'Carton', 'Carton'), ('box', 'Box', 'Box'), ('dozen', 'Dozen', 'Dozen'),
  ('bottle', 'Bottle', 'Bottle'), ('jar', 'Jar', 'Jar'), ('strip', 'Strip', 'Strip'),
  ('sachet', 'Sachet', 'Sachet'), ('pouch', 'Pouch', 'Pouch'), ('bag', 'Bag', 'Bag')
on conflict (code) do nothing;

create or replace function private.record_price_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.price_history (
    variant_selling_unit_id, changed_by, base_quantity_at_change,
    packing_quantity_at_change, packing_unit_id_at_change,
    previous_mrp, new_mrp, previous_retail_price, new_retail_price,
    previous_wholesale_price, new_wholesale_price
  )
  select new.variant_selling_unit_id, auth.uid(), sale.base_quantity,
    sale.packing_quantity, sale.packing_unit_id,
    old.mrp, new.mrp, old.retail_price, new.retail_price,
    old.wholesale_price, new.wholesale_price
  from public.variant_selling_units sale
  where sale.id = new.variant_selling_unit_id;
  return new;
end;
$$;

create function private.save_register_price(variant uuid, change jsonb)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  kind text := change->>'kind';
  previous_id uuid := (change->>'saleId')::uuid;
  chosen_unit uuid := (change->>'unitId')::uuid;
  expected public.inr_amount := (change->>'expected')::public.inr_amount;
  amount public.inr_amount := (change->>'amount')::public.inr_amount;
  source public.variant_selling_units%rowtype;
  target uuid;
  base uuid;
  current_amount numeric;
  pack_quantity public.catalogue_quantity := (change->>'quantity')::public.catalogue_quantity;
  pack_unit uuid := (change->>'quantityUnitId')::uuid;
  pack_change boolean := coalesce((change->>'packing')::boolean, false);
begin
  if not private.has_shop_permission('manage_prices') or
      kind is null or kind not in ('mrp', 'retail_price', 'wholesale_price') then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(variant::text, 600));
  select v.base_unit_id into strict base
  from public.variants v
  join public.products p on p.id = v.product_id and p.archived_at is null
  join public.categories c on c.id = p.category_id and c.archived_at is null
  join public.selling_units u on u.id = v.base_unit_id and u.archived_at is null
  left join public.subcategories sc on sc.id = p.subcategory_id
  where v.id = variant and v.archived_at is null
    and (p.subcategory_id is null or (sc.id is not null and sc.archived_at is null));

  if previous_id is not null then
    select s.* into strict source
    from public.variant_selling_units s join public.selling_units u
      on u.id = s.unit_id and u.archived_at is null
    where s.id = previous_id and s.variant_id = variant and s.archived_at is null;
    execute format('select %I from public.unit_prices where variant_selling_unit_id = $1 for update', kind)
      into strict current_amount using previous_id;
    if current_amount is distinct from expected then
      raise exception using errcode = '40001', message = 'Price changed';
    end if;
  elsif expected is not null then
    raise exception using errcode = '22023', message = 'Missing original price option';
  end if;

  chosen_unit := coalesce(chosen_unit, source.unit_id, base);
  if not exists (select 1 from public.selling_units where id = chosen_unit and archived_at is null) then
    raise exception using errcode = '22023', message = 'Invalid selling unit';
  end if;

  if kind <> 'wholesale_price' and expected is null and amount is not null and exists (
    select 1 from public.unit_prices p
    join public.variant_selling_units s on s.id = p.variant_selling_unit_id and s.archived_at is null
    join public.selling_units u on u.id = s.unit_id and u.archived_at is null
    where s.variant_id = variant and s.id is distinct from previous_id
      and (case kind when 'mrp' then p.mrp else p.retail_price end) is not null
  ) then
    raise exception using errcode = '40001', message = 'Price already exists';
  end if;

  if pack_change then
    if kind <> 'wholesale_price' or not private.has_shop_permission('manage_catalogue') then
      raise insufficient_privilege;
    end if;
    if (pack_quantity is null) <> (pack_unit is null) or
        (pack_unit is not null and not exists (
          select 1 from public.selling_units where id = pack_unit and archived_at is null
        )) then
      raise exception using errcode = '22023', message = 'Invalid packing quantity';
    end if;
    if previous_id is not null and (
      source.unit_id is distinct from (change->>'expectedUnitId')::uuid or
      source.packing_explicit is distinct from (change->>'expectedPacking')::boolean or
      source.packing_quantity is distinct from (change->>'expectedQuantity')::numeric or
      source.packing_unit_id is distinct from (change->>'expectedQuantityUnitId')::uuid or
      source.base_quantity is distinct from (change->>'expectedBaseQuantity')::numeric
    ) then
      raise exception using errcode = '40001', message = 'Packaging changed';
    end if;
  end if;

  if kind = 'wholesale_price' and pack_change and previous_id is not null
    and source.unit_id = chosen_unit and (source.pack_slot is not null or chosen_unit <> base) then
    update public.variant_selling_units
    set packing_quantity = pack_quantity, packing_unit_id = pack_unit, packing_explicit = true
    where id = previous_id returning id into strict target;
  elsif kind = 'wholesale_price' and pack_change and (amount is not null or pack_quantity is not null) then
    insert into public.variant_selling_units
      (variant_id, base_unit_id, unit_id, pack_slot, base_quantity,
       packing_quantity, packing_unit_id, packing_explicit)
    values (variant, base, chosen_unit, gen_random_uuid(), null,
            pack_quantity, pack_unit, true)
    returning id into target;
  elsif previous_id is not null and source.unit_id = chosen_unit then
    target := previous_id;
  elsif amount is not null then
    select id into target from public.variant_selling_units
    where variant_id = variant and unit_id = chosen_unit and pack_slot is null and archived_at is null;
    if target is null then
      insert into public.variant_selling_units (variant_id, base_unit_id, unit_id)
      values (variant, base, chosen_unit)
      returning id into target;
    end if;
  end if;

  if target is distinct from previous_id and previous_id is not null then
    execute format('update public.unit_prices set %I = null where variant_selling_unit_id = $1 and %I is not null', kind, kind)
      using previous_id;
    if source.pack_slot is not null and not exists (
      select 1 from public.unit_prices where variant_selling_unit_id = previous_id
        and (mrp is not null or retail_price is not null or wholesale_price is not null)
    ) then
      update public.variant_selling_units set archived_at = clock_timestamp() where id = previous_id;
    end if;
  end if;
  if target is not null then
    if target is distinct from previous_id then
      execute format('select %I from public.unit_prices where variant_selling_unit_id = $1 for update', kind)
        into strict current_amount using target;
      if current_amount is not null then
        raise exception using errcode = '40001', message = 'Destination already has a price';
      end if;
    end if;
    execute format('update public.unit_prices set %I = $1 where variant_selling_unit_id = $2 and %I is distinct from $1', kind, kind)
      using amount, target;
  end if;
end;
$$;

create function public.save_shop_register(entry jsonb)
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
  if product is not null or pack is not null then
    if not private.has_shop_permission('manage_catalogue') then raise insufficient_privilege; end if;
  end if;
  if product is not null then
    if not exists (select 1 from public.categories where id = category and archived_at is null) or
       greatest(length(product->>'nameEn'), length(product->>'nameHi')) > 250 then
      raise exception using errcode = '22023', message = 'Invalid product';
    end if;
    if target_product_id is null then
      insert into public.products (category_id, slug, name_en, name_hi)
      values (category, 'product-' || gen_random_uuid(), product->>'nameEn', product->>'nameHi')
      returning id, slug into target_product_id, product_slug;
    else
      update public.products
        set category_id = category, subcategory_id = case when category_id = category then subcategory_id end,
            name_en = product->>'nameEn', name_hi = product->>'nameHi'
      where id = target_product_id and archived_at is null and category_id = category_before
        and name_en is not distinct from product->>'expectedNameEn'
        and name_hi is not distinct from product->>'expectedNameHi'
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
      insert into public.variants (product_id, code, label_en, label_hi, size_value, size_unit_id, base_unit_id)
      values (target_product_id, 'pack-' || gen_random_uuid(), pack->>'labelEn', pack->>'labelHi',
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

revoke all on function private.save_register_price(uuid, jsonb),
  public.save_shop_register(jsonb) from public, anon, authenticated;
grant execute on function private.save_register_price(uuid, jsonb),
  public.save_shop_register(jsonb) to authenticated;

-- Pure similarity only. Keep the extensions schema outside the API grants.
create function private.register_word_similarity(a text, b text)
returns real
language sql immutable strict security definer set search_path = ''
as 'select extensions.similarity(a, b)';
revoke all on function private.register_word_similarity(text, text) from public, anon, authenticated;
grant execute on function private.register_word_similarity(text, text) to authenticated;

-- Query-time spelling equivalence without changing or creating catalogue records.
create or replace function public.search_catalogue(terms text[], category_slug text, page_offset integer)
returns table (slug text, name_en text, name_hi text, brand_en text, brand_hi text)
language sql stable security invoker set search_path = ''
as $$
  with vocabulary(words) as (values
    (array['chini','chhini','cheeni','sugar','चीनी']),
    (array['chawal','chaawal','rice','चावल']),
    (array['aata','atta','wheatflour','आटा']),
    (array['sarsotel','sarsontel','mustardoil','सरसोंतेल','सरसोंकातेल']),
    (array['dal','daal','दाल'])
  ), input as (
    select array_agg(lower(normalize(x)) order by n) as tokens,
           string_agg(lower(normalize(x)), '' order by n) as phrase
    from unnest(terms) with ordinality a(x,n)
  ), query as (
    select tokens, phrase, words
    from input left join vocabulary on phrase = any(words)
  )
  select p.slug,p.name_en,p.name_hi,p.brand_en,p.brand_hi
  from public.products p
  join public.categories c on c.id = p.category_id and c.archived_at is null
  cross join query
  cross join lateral (
    select array_agg(lower(normalize(txt))) fields,
      array_agg(regexp_replace(lower(normalize(txt)), '[[:space:][:punct:]]+', '', 'g')) compact
    from (
      select unnest(array[p.name_en,p.name_hi,p.brand_en,p.brand_hi]) txt
      union all
      select alias from public.product_aliases where product_id = p.id and archived_at is null
    ) names where txt is not null
  ) names
  cross join lateral (
    select case
      when phrase is null or phrase = any(compact) then 0
      when exists (select 1 from unnest(compact) f where strpos(f, phrase) > 0) then 1
      when exists (select 1 from unnest(words) synonym cross join unnest(compact) f where strpos(f, synonym) > 0) then 1
      when not exists (
        select 1 from unnest(tokens) term where not exists (
          select 1 from unnest(fields) f where strpos(f, term) > 0
        )
      ) then 2
      when not exists (
        select 1 from unnest(tokens) term where not exists (
          select 1 from unnest(fields) f
          cross join lateral regexp_split_to_table(f, '[[:space:][:punct:]]+') token
          where strpos(token, term) > 0 or (
            term ~ '^[a-z]{5,}$' and abs(length(token) - length(term)) <= 1
            and private.register_word_similarity(token, term) >= 0.43
          )
        )
      ) then 3
    end rank
  ) relevance
  where p.archived_at is null and (category_slug is null or c.slug = category_slug)
    and (p.subcategory_id is null or exists (
      select 1 from public.subcategories s where s.id = p.subcategory_id and s.archived_at is null
    ))
    and cardinality(terms) <= 20
    and not exists (select 1 from unnest(terms) t where t is null or length(t) not between 1 and 120)
    and relevance.rank is not null
  order by relevance.rank, lower(coalesce(p.name_en,p.name_hi)), p.id
  limit 41 offset greatest(0,least(page_offset,40000));
$$;

create function public.shop_price_page(category_slug text, price_kind text, only_missing boolean, page_offset integer)
returns table (
  variant_id uuid, product_slug text, name_en text, name_hi text,
  label_en text, label_hi text, size_value numeric, size_unit text,
  sale_id uuid, unit_id uuid, unit_name text, amount numeric,
  packing_quantity numeric, packing_unit text
)
language sql stable security invoker set search_path = ''
as $$
  select v.id, p.slug, p.name_en, p.name_hi,
    v.label_en, v.label_hi, v.size_value, sz.name_en,
    options.id, options.unit_id, options.unit_name, options.amount,
    options.quantity, options.quantity_unit
  from public.products p
  join public.categories c on c.id = p.category_id and c.archived_at is null
  join public.variants v on v.product_id = p.id and v.archived_at is null
  join public.selling_units b on b.id = v.base_unit_id and b.archived_at is null
  left join public.selling_units sz on sz.id = v.size_unit_id
  cross join lateral (
    select ranked.*
    from (
      select s.id,s.unit_id,u.name_en as unit_name,
        case price_kind when 'mrp' then q.mrp when 'retail_price' then q.retail_price
          when 'wholesale_price' then q.wholesale_price end as amount,
        case when s.packing_explicit then s.packing_quantity
          when s.unit_id <> s.base_unit_id then s.base_quantity end as quantity,
        case when s.packing_explicit then pu.name_en
          when s.unit_id <> s.base_unit_id and s.base_quantity is not null then b.name_en end as quantity_unit,
        s.pack_slot,
        s.packing_explicit
      from public.variant_selling_units s
      join public.selling_units u on u.id = s.unit_id and u.archived_at is null
      join public.unit_prices q on q.variant_selling_unit_id = s.id
      left join public.selling_units pu on pu.id = s.packing_unit_id
      where s.variant_id = v.id and s.archived_at is null
    ) ranked
    where case when price_kind = 'wholesale_price' then
      ranked.amount is not null or ranked.pack_slot is not null or ranked.packing_explicit
      or ranked.quantity is not null or (
        not exists (
          select 1 from public.variant_selling_units s
          join public.selling_units u on u.id = s.unit_id and u.archived_at is null
          join public.unit_prices q on q.variant_selling_unit_id = s.id
          where s.variant_id = v.id and s.archived_at is null
            and (s.pack_slot is not null or s.packing_explicit or q.wholesale_price is not null
              or (s.unit_id <> v.base_unit_id and s.base_quantity is not null))
        ) and (ranked.unit_id <> v.base_unit_id or not exists (
          select 1 from public.variant_selling_units s
          join public.selling_units u on u.id = s.unit_id and u.archived_at is null
          where s.variant_id = v.id and s.archived_at is null and s.unit_id <> v.base_unit_id
        ))
      )
      else ranked.amount is not null or (ranked.unit_id = v.base_unit_id and ranked.pack_slot is null) end
    order by ranked.amount is null, ranked.unit_id <> v.base_unit_id, ranked.pack_slot is not null,
      ranked.unit_name, ranked.id
    limit case when price_kind = 'wholesale_price' then null else 1 end
  ) options
  where private.has_shop_permission('manage_prices')
    and p.archived_at is null and c.slug = category_slug
    and price_kind in ('mrp','retail_price','wholesale_price')
    and (not only_missing or options.amount is null)
    and (p.subcategory_id is null or exists (
      select 1 from public.subcategories s where s.id = p.subcategory_id and s.archived_at is null
    ))
  order by lower(coalesce(p.name_en,p.name_hi)),p.id,v.id,options.unit_name,options.id
  limit 31 offset greatest(0,least(page_offset,30000));
$$;

revoke all on function public.shop_price_page(text, text, boolean, integer) from public, anon, authenticated;
grant execute on function public.shop_price_page(text, text, boolean, integer) to authenticated;

commit;
