-- Use 80 random bits from the v4 reference. Exclude the version and variant.
-- Storing the generated value keeps lookups indexed and invitations stable.
create function private.sweep_host_collection_entry_code(p_reference uuid)
returns text language sql immutable strict security invoker set search_path = '' as $$
  select left(replace(p_reference::text, '-', ''), 12) || right(p_reference::text, 8)
$$;

alter table private.sweep_host_collections
  add column entry_code text generated always as (private.sweep_host_collection_entry_code(reference)) stored,
  add constraint sweep_host_collection_entry_code_unique unique (entry_code);

create or replace function public.sweep_read_host_collection_status(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select status.value || jsonb_build_object('entryCode', private.sweep_host_collection_entry_code((status.value ->> 'reference')::uuid))
  from private.sweep_read_host_collection_status(p_tenant,p_draft,p_revision) as status(value)
$$;

-- Return only the route reference. Opening dates, current support and the
-- approved instrument are checked through the ordinary shared-link reader.
create function private.sweep_resolve_open_host_collection_code(p_code text)
returns uuid language sql stable strict security definer set search_path = '' as $$
  select collection.reference from private.sweep_host_collections as collection
  where collection.entry_code = p_code
    and private.sweep_load_open_host_collection(collection.reference) ->> 'id' is not null
$$;

revoke all on function private.sweep_host_collection_entry_code(uuid),
  private.sweep_resolve_open_host_collection_code(text) from public, anon, authenticated, service_role;
grant execute on function private.sweep_host_collection_entry_code(uuid) to authenticated;
grant execute on function private.sweep_resolve_open_host_collection_code(text) to sweep_survey_intake;
