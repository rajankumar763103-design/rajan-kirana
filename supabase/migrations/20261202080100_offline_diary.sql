begin;

alter table public.categories add column purchase_mode text not null default 'direct'
  check (purchase_mode in ('direct','discount'));

do $$
begin
  update public.categories set name_en='MRP & Discount',name_hi='MRP और छूट',purchase_mode='discount'
  where slug='rakesh-masala';
  if not found then raise exception 'Expected Rakesh category is missing'; end if;
end;
$$;

insert into public.categories(slug,name_en,name_hi,sort_order)
values ('oil-refine','Oil & Refine','तेल और रिफाइन',9);

-- One consistent PostgreSQL statement. No REST pagination limit or separate reads
-- can divide the category, product and variant data across different updates.
create function public.diary_snapshot()
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with categories as materialized (
    select id,slug,name_en,name_hi,sort_order,purchase_mode
    from public.categories where archived_at is null
  ), products as materialized (
    select p.id,p.slug,p.category_id,p.name_en,p.name_hi,p.brand_en,p.brand_hi,
      coalesce((select jsonb_agg(a.alias order by a.id) from public.product_aliases a
        where a.product_id=p.id and a.archived_at is null),'[]'::jsonb) aliases
    from public.products p join categories c on c.id=p.category_id
    where p.archived_at is null and (p.subcategory_id is null or exists (
      select 1 from public.subcategories sc where sc.id=p.subcategory_id and sc.archived_at is null
    ))
  ), rates as materialized (
    select d.variant_id,d.product_slug,d.label_en,d.label_hi,d.size_value,d.size_unit,d.mode,
      d.mrp,d.discount,d.amount,d.quantity,d.unit,d.packing,d.mahajan,d.updated_at,d.previous,
      d.unit_cost,d.litre_cost
    from public.purchase_rate_details d join products p on p.slug=d.product_slug
  )
  select jsonb_build_object('version',1,'generatedAt',statement_timestamp(),
    'counts',jsonb_build_object('categories',(select count(*) from categories),
      'products',(select count(*) from products),'rates',(select count(*) from rates)),
    'categories',coalesce((select jsonb_agg(to_jsonb(c) order by sort_order,id) from categories c),'[]'::jsonb),
    'products',coalesce((select jsonb_agg(to_jsonb(p) order by slug) from products p),'[]'::jsonb),
    'rates',coalesce((select jsonb_agg(to_jsonb(r) order by variant_id) from rates r),'[]'::jsonb))
  where private.has_shop_permission('browse');
$$;

revoke all on function public.diary_snapshot() from public,anon,authenticated;
grant execute on function public.diary_snapshot() to authenticated;

commit;
