begin;

-- Resolve the same entry visibility once per scan instead of checking membership
-- and locations again for every row in each expanded catalogue view.
create function private.diary_readable_entry_ids()
returns setof uuid
language sql stable security definer set search_path = '' as $$
  select e.id
  from public.diary_entries e
  where (select private.has_shop_permission('browse'))
    and (
      (select private.has_shop_permission('manage_catalogue')) or
      (e.archived_at is null and exists (
        select 1
        from public.diary_locations l
        left join public.diary_folders f on f.id=l.folder_id
        where l.entry_id=e.id and l.archived_at is null
          and (f.id is null or f.archived_at is null)
      ))
    );
$$;
revoke all on function private.diary_readable_entry_ids() from public,anon,authenticated;
grant execute on function private.diary_readable_entry_ids() to authenticated;

alter policy diary_entries_read on public.diary_entries
  using (id in (select private.diary_readable_entry_ids()));
alter policy diary_locations_read on public.diary_locations
  using (entry_id in (select private.diary_readable_entry_ids()) and
    (archived_at is null or (select private.has_shop_permission('manage_catalogue'))));
alter policy diary_purchases_read on public.diary_purchases
  using (entry_id in (select private.diary_readable_entry_ids()));

commit;
