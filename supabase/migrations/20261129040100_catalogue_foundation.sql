begin;

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- Unconstrained numeric with explicit checks rejects excess decimals without rounding.
create domain public.inr_amount as numeric
  check (value between 0 and 9999999999.99 and scale(value) <= 2);
create domain public.catalogue_quantity as numeric
  check (value > 0 and value <= 999999999999 and scale(value) <= 6);

create table public.shop_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'staff')),
  can_manage_catalogue boolean not null default false,
  can_manage_prices boolean not null default false,
  can_view_price_history boolean not null default false,
  disabled_at timestamptz
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text not null check (btrim(name_en) <> ''),
  name_hi text not null check (btrim(name_hi) <> ''),
  sort_order integer not null default 0 check (sort_order >= 0),
  archived_at timestamptz
);

create table public.subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text not null check (btrim(name_en) <> ''),
  name_hi text not null check (btrim(name_hi) <> ''),
  sort_order integer not null default 0 check (sort_order >= 0),
  archived_at timestamptz,
  unique (category_id, slug),
  unique (category_id, id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id),
  subcategory_id uuid,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text check (btrim(name_en) <> ''),
  name_hi text check (btrim(name_hi) <> ''),
  brand_en text check (btrim(brand_en) <> ''),
  brand_hi text check (btrim(brand_hi) <> ''),
  archived_at timestamptz,
  check (name_en is not null or name_hi is not null),
  foreign key (category_id, subcategory_id)
    references public.subcategories (category_id, id)
);

create table public.product_aliases (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  alias text not null check (btrim(alias) <> ''),
  archived_at timestamptz
);

create table public.selling_units (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en text not null check (btrim(name_en) <> ''),
  name_hi text not null check (btrim(name_hi) <> ''),
  archived_at timestamptz
);

create table public.variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  code text not null check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label_en text check (btrim(label_en) <> ''),
  label_hi text check (btrim(label_hi) <> ''),
  size_value public.catalogue_quantity,
  size_unit_id uuid references public.selling_units (id),
  base_unit_id uuid not null references public.selling_units (id),
  archived_at timestamptz,
  check ((size_value is null) = (size_unit_id is null)),
  unique (product_id, code),
  unique (id, base_unit_id)
);

create table public.variant_selling_units (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null,
  base_unit_id uuid not null,
  unit_id uuid not null references public.selling_units (id),
  base_quantity public.catalogue_quantity,
  archived_at timestamptz,
  foreign key (variant_id, base_unit_id) references public.variants (id, base_unit_id),
  unique (variant_id, unit_id),
  check (unit_id <> base_unit_id or (base_quantity is not distinct from 1 and archived_at is null))
);

create table public.unit_prices (
  variant_selling_unit_id uuid primary key references public.variant_selling_units (id),
  mrp public.inr_amount,
  retail_price public.inr_amount,
  wholesale_price public.inr_amount
);

create table public.price_history (
  id bigint generated always as identity primary key,
  variant_selling_unit_id uuid not null references public.variant_selling_units (id),
  changed_at timestamptz not null default clock_timestamp(),
  changed_by uuid,
  base_quantity_at_change public.catalogue_quantity,
  previous_mrp public.inr_amount,
  new_mrp public.inr_amount,
  previous_retail_price public.inr_amount,
  new_retail_price public.inr_amount,
  previous_wholesale_price public.inr_amount,
  new_wholesale_price public.inr_amount
);

create index categories_active_sort_idx on public.categories (sort_order, id) where archived_at is null;
create index subcategories_active_sort_idx on public.subcategories (category_id, sort_order, id) where archived_at is null;
create index products_category_subcategory_idx on public.products (category_id, subcategory_id);
create index variants_size_unit_idx on public.variants (size_unit_id);
create index variants_base_unit_idx on public.variants (base_unit_id);
create index variant_selling_units_unit_idx on public.variant_selling_units (unit_id);
create index price_history_unit_time_idx on public.price_history (variant_selling_unit_id, changed_at desc, id desc);

create unique index product_aliases_product_name_idx
  on public.product_aliases (product_id, lower(btrim(alias)));
create index product_aliases_search_idx on public.product_aliases using gin (lower(alias) extensions.gin_trgm_ops);
create index products_search_idx on public.products using gin (
  lower(coalesce(name_en, '') || ' ' || coalesce(name_hi, '') || ' ' ||
    coalesce(brand_en, '') || ' ' || coalesce(brand_hi, '')) extensions.gin_trgm_ops
);

-- Query membership without re-entering its own RLS policy.
create function private.has_shop_permission(permission text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.shop_members as member
    where member.user_id = (select auth.uid())
      and member.disabled_at is null
      and case permission
        when 'browse' then true
        when 'manage_catalogue' then member.role in ('owner', 'admin') or member.can_manage_catalogue
        when 'manage_prices' then member.role in ('owner', 'admin') or member.can_manage_prices
        when 'view_price_history' then member.role in ('owner', 'admin') or member.can_view_price_history
        when 'manage_staff' then member.role = 'owner'
        else false
      end
  );
$$;

create function private.create_base_sale_unit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.variant_selling_units (variant_id, base_unit_id, unit_id, base_quantity)
  values (new.id, new.base_unit_id, new.base_unit_id, 1);
  return new;
end;
$$;

create function private.create_blank_prices()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.unit_prices (variant_selling_unit_id) values (new.id);
  return new;
end;
$$;

create function private.record_price_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.price_history (
    variant_selling_unit_id, changed_by, base_quantity_at_change,
    previous_mrp, new_mrp, previous_retail_price, new_retail_price,
    previous_wholesale_price, new_wholesale_price
  )
  select
    new.variant_selling_unit_id, auth.uid(), sale.base_quantity,
    old.mrp, new.mrp, old.retail_price, new.retail_price,
    old.wholesale_price, new.wholesale_price
  from public.variant_selling_units as sale
  where sale.id = new.variant_selling_unit_id;
  return new;
end;
$$;

revoke all on function private.has_shop_permission(text), private.create_base_sale_unit(),
  private.create_blank_prices(), private.record_price_change() from public, anon, authenticated;
grant execute on function private.has_shop_permission(text) to authenticated;

create trigger variant_create_base_unit after insert on public.variants
  for each row execute function private.create_base_sale_unit();
create trigger sale_unit_create_prices after insert on public.variant_selling_units
  for each row execute function private.create_blank_prices();
create trigger unit_prices_record_change after update of mrp, retail_price, wholesale_price
  on public.unit_prices for each row
  when ((old.mrp, old.retail_price, old.wholesale_price)
    is distinct from (new.mrp, new.retail_price, new.wholesale_price))
  execute function private.record_price_change();

-- Explicit ACLs override Supabase projects that grant access to new public tables by default.
revoke all on table public.shop_members, public.categories, public.subcategories,
  public.products, public.product_aliases, public.selling_units, public.variants,
  public.variant_selling_units, public.unit_prices, public.price_history
  from public, anon, authenticated;
revoke all on sequence public.price_history_id_seq from public, anon, authenticated;
grant select on table public.shop_members, public.categories, public.subcategories,
  public.products, public.product_aliases, public.selling_units, public.variants,
  public.variant_selling_units, public.unit_prices, public.price_history to authenticated;
grant insert on table public.shop_members, public.categories, public.subcategories,
  public.products, public.product_aliases, public.selling_units, public.variants,
  public.variant_selling_units to authenticated;
grant update (role, can_manage_catalogue, can_manage_prices, can_view_price_history, disabled_at)
  on public.shop_members to authenticated;
grant update (slug, name_en, name_hi, sort_order, archived_at) on public.categories to authenticated;
grant update (slug, name_en, name_hi, sort_order, archived_at) on public.subcategories to authenticated;
grant update (category_id, subcategory_id, slug, name_en, name_hi, brand_en, brand_hi, archived_at)
  on public.products to authenticated;
grant update (alias, archived_at) on public.product_aliases to authenticated;
grant update (name_en, name_hi, archived_at) on public.selling_units to authenticated;
grant update (label_en, label_hi, size_value, size_unit_id, archived_at) on public.variants to authenticated;
grant update (base_quantity, archived_at) on public.variant_selling_units to authenticated;
grant update (mrp, retail_price, wholesale_price) on public.unit_prices to authenticated;

alter table public.shop_members enable row level security;
alter table public.categories enable row level security;
alter table public.subcategories enable row level security;
alter table public.products enable row level security;
alter table public.product_aliases enable row level security;
alter table public.selling_units enable row level security;
alter table public.variants enable row level security;
alter table public.variant_selling_units enable row level security;
alter table public.unit_prices enable row level security;
alter table public.price_history enable row level security;

create policy member_read on public.shop_members for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_shop_permission('manage_staff')));
create policy member_add on public.shop_members for insert to authenticated
  with check (role <> 'owner' and (select private.has_shop_permission('manage_staff')));
create policy member_edit on public.shop_members for update to authenticated
  using (role <> 'owner' and (select private.has_shop_permission('manage_staff')))
  with check (role <> 'owner' and (select private.has_shop_permission('manage_staff')));

-- Staff see active records through the parent tables' own select policies.
create policy category_read on public.categories for select to authenticated
  using ((select private.has_shop_permission('manage_catalogue')) or
    (archived_at is null and (select private.has_shop_permission('browse'))));

create policy subcategory_read on public.subcategories for select to authenticated
  using ((select private.has_shop_permission('manage_catalogue')) or (
    archived_at is null and (select private.has_shop_permission('browse')) and
    exists (select 1 from public.categories as category where category.id = subcategories.category_id)
  ));

create policy product_read on public.products for select to authenticated
  using ((select private.has_shop_permission('manage_catalogue')) or (
    archived_at is null and (select private.has_shop_permission('browse')) and
    exists (select 1 from public.categories as category where category.id = products.category_id) and
    (subcategory_id is null or
      exists (select 1 from public.subcategories as subcategory where subcategory.id = products.subcategory_id))
  ));

create policy alias_read on public.product_aliases for select to authenticated
  using ((select private.has_shop_permission('manage_catalogue')) or (
    archived_at is null and (select private.has_shop_permission('browse')) and
    exists (select 1 from public.products as product where product.id = product_aliases.product_id)
  ));

create policy selling_unit_read on public.selling_units for select to authenticated
  using ((select private.has_shop_permission('manage_catalogue')) or
    (archived_at is null and (select private.has_shop_permission('browse'))));

create policy variant_read on public.variants for select to authenticated
  using ((select private.has_shop_permission('manage_catalogue')) or (
    archived_at is null and (select private.has_shop_permission('browse')) and
    exists (select 1 from public.products as product where product.id = variants.product_id) and
    exists (select 1 from public.selling_units as unit where unit.id = variants.base_unit_id)
  ));

create policy variant_selling_unit_read on public.variant_selling_units for select to authenticated
  using ((select private.has_shop_permission('manage_catalogue')) or (
    archived_at is null and (select private.has_shop_permission('browse')) and
    exists (select 1 from public.variants as variant where variant.id = variant_selling_units.variant_id) and
    exists (select 1 from public.selling_units as unit where unit.id = variant_selling_units.unit_id)
  ));

create policy price_read on public.unit_prices for select to authenticated
  using ((select private.has_shop_permission('browse')) and
    exists (select 1 from public.variant_selling_units as sale where sale.id = unit_prices.variant_selling_unit_id));
create policy price_edit on public.unit_prices for update to authenticated
  using ((select private.has_shop_permission('manage_prices')) and
    exists (select 1 from public.variant_selling_units as sale where sale.id = unit_prices.variant_selling_unit_id))
  with check ((select private.has_shop_permission('manage_prices')) and
    exists (select 1 from public.variant_selling_units as sale where sale.id = unit_prices.variant_selling_unit_id));

create policy price_history_read on public.price_history for select to authenticated
  using ((select private.has_shop_permission('view_price_history')));

-- Catalogue editors may add and update catalogue rows. Archive is an update.
create policy category_add on public.categories for insert to authenticated
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy category_edit on public.categories for update to authenticated
  using ((select private.has_shop_permission('manage_catalogue')))
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy subcategory_add on public.subcategories for insert to authenticated
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy subcategory_edit on public.subcategories for update to authenticated
  using ((select private.has_shop_permission('manage_catalogue')))
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy product_add on public.products for insert to authenticated
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy product_edit on public.products for update to authenticated
  using ((select private.has_shop_permission('manage_catalogue')))
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy alias_add on public.product_aliases for insert to authenticated
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy alias_edit on public.product_aliases for update to authenticated
  using ((select private.has_shop_permission('manage_catalogue')))
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy selling_unit_add on public.selling_units for insert to authenticated
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy selling_unit_edit on public.selling_units for update to authenticated
  using ((select private.has_shop_permission('manage_catalogue')))
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy variant_add on public.variants for insert to authenticated
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy variant_edit on public.variants for update to authenticated
  using ((select private.has_shop_permission('manage_catalogue')))
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy variant_selling_unit_add on public.variant_selling_units for insert to authenticated
  with check ((select private.has_shop_permission('manage_catalogue')));
create policy variant_selling_unit_edit on public.variant_selling_units for update to authenticated
  using ((select private.has_shop_permission('manage_catalogue')))
  with check ((select private.has_shop_permission('manage_catalogue')));

commit;
