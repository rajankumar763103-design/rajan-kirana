begin;

create function public.search_catalogue(terms text[], category_slug text, page_offset integer)
returns table (slug text, name_en text, name_hi text, brand_en text, brand_hi text)
language sql stable security invoker set search_path = ''
as $$
  select p.slug, p.name_en, p.name_hi, p.brand_en, p.brand_hi
  from public.products p
  join public.categories c on c.id = p.category_id and c.archived_at is null
  where p.archived_at is null
    and (category_slug is null or c.slug = category_slug)
    and (p.subcategory_id is null or exists (
      select 1 from public.subcategories s where s.id = p.subcategory_id and s.archived_at is null
    ))
    and cardinality(terms) <= 20
    and not exists (
      select 1 from unnest(terms) term
      where term is null or length(term) not between 1 and 120 or (
        strpos(lower(normalize(concat_ws(' ', p.name_en, p.name_hi, p.brand_en, p.brand_hi))), lower(normalize(term))) = 0
        and not exists (
          select 1 from public.product_aliases a
          where a.product_id = p.id and a.archived_at is null
            and strpos(lower(normalize(a.alias)), lower(normalize(term))) > 0
        )
      )
    )
  order by lower(coalesce(p.name_en, p.name_hi)), p.id
  limit 41 offset greatest(0, least(page_offset, 40000));
$$;

revoke all on function public.search_catalogue(text[], text, integer) from public, anon, authenticated;
grant execute on function public.search_catalogue(text[], text, integer) to authenticated;

create function public.catalogue_counts()
returns table (products bigint, variants bigint)
language sql stable security invoker set search_path = ''
as $$
  with active_products as (
    select p.id from public.products p
    join public.categories c on c.id = p.category_id and c.archived_at is null
    where p.archived_at is null and (p.subcategory_id is null or exists (
      select 1 from public.subcategories s where s.id = p.subcategory_id and s.archived_at is null
    ))
  )
  select (select count(*) from active_products),
         (select count(*) from public.variants v
          join active_products p on p.id = v.product_id
          join public.selling_units u on u.id = v.base_unit_id and u.archived_at is null
          where v.archived_at is null);
$$;

revoke all on function public.catalogue_counts() from public, anon, authenticated;
grant execute on function public.catalogue_counts() to authenticated;

commit;
