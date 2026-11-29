-- Read-only checks for the initial cloud project after both migrations.
do $$
declare
  table_name text;
  qualified_name text;
  catalogue_tables constant text[] := array[
    'shop_members', 'categories', 'subcategories', 'products', 'product_aliases',
    'selling_units', 'variants', 'variant_selling_units', 'unit_prices', 'price_history'
  ];
begin
  foreach table_name in array catalogue_tables loop
    qualified_name := format('public.%I', table_name);
    if not exists (
      select 1 from pg_class
      where oid = to_regclass(qualified_name) and relrowsecurity
    ) then
      raise exception 'Missing table or RLS: %', qualified_name;
    end if;
    if has_table_privilege('anon', qualified_name, 'DELETE,TRUNCATE')
       or has_any_column_privilege('anon', qualified_name, 'SELECT,INSERT,UPDATE,REFERENCES') then
      raise exception 'Unexpected anonymous privileges: %', qualified_name;
    end if;
    if not has_table_privilege('authenticated', qualified_name, 'SELECT')
       or has_table_privilege('authenticated', qualified_name, 'DELETE,TRUNCATE')
       or not exists (
         select 1 from pg_policy
         where polrelid = to_regclass(qualified_name)
           and polcmd = 'r'
           and (select oid from pg_roles where rolname = 'authenticated') = any(polroles)
       ) then
      raise exception 'Authenticated grants or select policy differ: %', qualified_name;
    end if;
  end loop;

  if not (
    has_column_privilege('authenticated', 'public.unit_prices', 'mrp', 'UPDATE')
    and has_column_privilege('authenticated', 'public.unit_prices', 'retail_price', 'UPDATE')
    and has_column_privilege('authenticated', 'public.unit_prices', 'wholesale_price', 'UPDATE')
  ) or has_column_privilege('authenticated', 'public.unit_prices', 'variant_selling_unit_id', 'UPDATE')
    or has_any_column_privilege('authenticated', 'public.unit_prices', 'INSERT')
    or has_any_column_privilege('authenticated', 'public.price_history', 'INSERT,UPDATE') then
    raise exception 'Current price or history write grants differ';
  end if;

  if (select array_agg(name_en order by sort_order) from public.categories) is distinct from
     array['Rasan','Daily Use','Tobacco','Snacks & Toffee','Cosmetics','Pooja Samagri','General Items','Rakesh Masala'] then
    raise exception 'Initial category names or display order differ';
  end if;
  if exists (select 1 from public.products) or exists (select 1 from public.variants) then
    raise exception 'The initial cloud catalogue must be empty';
  end if;
end;
$$;

select 'Initial category, table grant and RLS checks passed' as result;
