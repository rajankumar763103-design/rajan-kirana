begin;

create function public.diary_browse(
  term text default '', root text default null, folder uuid default null,
  page_size integer default 41, page_offset integer default 0
) returns setof public.diary_catalogue
language sql stable security invoker set search_path = '' as $$
  select c.* from public.diary_catalogue c
  where case when btrim(coalesce(term,''))<>'' then not exists (
    select 1 from regexp_split_to_table(lower(normalize(btrim(term))), '[[:space:]]+') token
    where strpos(lower(normalize(concat_ws(' ',c.display_name,c.unit_label,array_to_string(c.aliases,' ')))),token)=0
  ) when root is null then folder is null
  else exists(select 1 from public.diary_active_locations l
    where l.entry_id=c.id and l.root_key=root and l.folder_id is not distinct from folder)
  end
  order by lower(c.display_name) nulls last,c.display_name,c.id
  limit greatest(0,least(100,coalesce(page_size,41))) offset greatest(0,coalesce(page_offset,0));
$$;

-- An invalid first purchase rolls back the entire new entry and its placements.
create function public.diary_add_product(
  entry uuid, name text, unit text, locations jsonb, confirm_rakesh boolean default false,
  actual_date date default null, rate_mode text default 'direct', direct_price numeric default null,
  entered_mrp numeric default null, entered_discount numeric default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare saved_revision bigint;
begin
  saved_revision := public.diary_save_entry(entry,null,name,unit,locations,confirm_rakesh);
  if direct_price is not null or entered_mrp is not null or entered_discount is not null or rate_mode is distinct from 'direct'
  then
    perform public.diary_record_purchase(entry,saved_revision,entry,actual_date,rate_mode,direct_price,entered_mrp,entered_discount);
  end if;
  return entry;
end $$;

revoke all on function public.diary_browse(text,text,uuid,integer,integer),
  public.diary_add_product(uuid,text,text,jsonb,boolean,date,text,numeric,numeric,numeric) from public,anon,authenticated;
grant execute on function public.diary_browse(text,text,uuid,integer,integer),
  public.diary_add_product(uuid,text,text,jsonb,boolean,date,text,numeric,numeric,numeric) to authenticated;

commit;
