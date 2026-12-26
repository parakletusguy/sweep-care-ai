-- A known closed invitation can still reach its approved public support route.
-- The lookup exposes only the directory identifier, with no collection payload.
create function private.sweep_closed_host_support_directory(p_reference uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select page.public_id
  from private.sweep_host_collections as collection
  join public.sweep_tenants as tenant on tenant.id = collection.tenant_id and tenant.is_active
  join public.sweep_host_campaign_review_copies as copy using (tenant_id, draft_id, revision)
  join private.sweep_host_review_support_routes as route using (tenant_id, draft_id, revision)
  join public.sweep_support_public_pages as page on page.tenant_id = collection.tenant_id and page.public_id = route.directory_id
  where collection.reference = p_reference and copy.privacy_mode = 'anonymous'
    and (collection.closed_at is not null or copy.closes_on < (statement_timestamp() at time zone 'Africa/Lagos')::date)
    and exists (select 1 from sweep_guest.read_support_directory(page.public_id))
$$;

revoke all on function private.sweep_closed_host_support_directory(uuid) from public, anon, authenticated, service_role;
grant execute on function private.sweep_closed_host_support_directory(uuid) to sweep_survey_intake;
