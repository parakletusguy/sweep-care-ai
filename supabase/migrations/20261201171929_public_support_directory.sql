-- A member listing is private unless separately approved for public display.
create table public.sweep_support_public_pages (
  tenant_id uuid primary key references public.sweep_tenants(id),
  public_id uuid not null unique default gen_random_uuid()
);
create table public.sweep_support_public_approvals (
  tenant_id uuid not null references public.sweep_support_public_pages(tenant_id),
  listing_id uuid not null,
  is_public boolean not null,
  primary key (tenant_id, listing_id),
  foreign key (listing_id, tenant_id) references public.sweep_support_directory(id, tenant_id)
);

alter table public.sweep_support_public_pages enable row level security;
alter table public.sweep_support_public_pages force row level security;
alter table public.sweep_support_public_approvals enable row level security;
alter table public.sweep_support_public_approvals force row level security;
revoke all on public.sweep_support_public_pages, public.sweep_support_public_approvals from public, anon, authenticated;
grant select on public.sweep_support_public_pages, public.sweep_support_public_approvals to authenticated;

create policy sweep_support_public_page_admin_read on public.sweep_support_public_pages
  for select to authenticated using (private.sweep_has_role(tenant_id, array['ORG_ADMIN']));
create policy sweep_support_public_approval_admin_read on public.sweep_support_public_approvals
  for select to authenticated using (private.sweep_has_role(tenant_id, array['ORG_ADMIN']));

create function private.sweep_set_support_listing_public(p_tenant uuid, p_listing uuid, p_show boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Africa/Lagos')::date;
begin
  if not private.sweep_has_role(p_tenant, array['ORG_ADMIN']) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  if p_show then
    perform 1 from public.sweep_support_directory as listing
      where listing.tenant_id = p_tenant and listing.id = p_listing
        and listing.is_active and listing.last_verified_on <= v_today and listing.review_due_on >= v_today
      for share;
    if not found then return false; end if;

    insert into public.sweep_support_public_pages (tenant_id)
      values (p_tenant) on conflict (tenant_id) do nothing;
    insert into public.sweep_support_public_approvals (tenant_id, listing_id, is_public)
      values (p_tenant, p_listing, true)
      on conflict (tenant_id, listing_id) do update set is_public = true
      where not sweep_support_public_approvals.is_public;
    if not found then return true; end if;
  elsif p_show is false then
    update public.sweep_support_public_approvals set is_public = false
      where tenant_id = p_tenant and listing_id = p_listing and is_public;
    if not found then return false; end if;
  else
    return false;
  end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (
    p_tenant, auth.uid(), case when p_show then 'SUPPORT_PUBLIC_APPROVED' else 'SUPPORT_PUBLIC_WITHDRAWN' end,
    'CLASS_B_ORGANIZATIONAL', 'support_directory', p_listing::text
  );
  return true;
end;
$$;

create function public.sweep_set_support_listing_public(p_tenant uuid, p_listing uuid, p_show boolean)
returns boolean language sql security invoker set search_path = '' as $$
  select private.sweep_set_support_listing_public(p_tenant, p_listing, p_show);
$$;
revoke all on function private.sweep_set_support_listing_public(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.sweep_set_support_listing_public(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function private.sweep_set_support_listing_public(uuid, uuid, boolean) to authenticated;
grant execute on function public.sweep_set_support_listing_public(uuid, uuid, boolean) to authenticated;

-- The public reader accepts only a directory reference and projects display
-- fields. Raw records, publication metadata and organization IDs stay private.
create schema sweep_guest;
revoke all on schema sweep_guest from public, anon, authenticated;
grant usage on schema sweep_guest to anon, authenticated;

create function sweep_guest.read_support_directory(p_directory uuid)
returns table (
  service_name text, service_type text, coverage text, eligibility text,
  operating_hours text, contact_instructions text, contact_url text, phone text, email text,
  languages text[], accessibility text, cost_information text, jurisdiction_code text,
  source_url text, last_verified_on date, review_due_on date
) language sql stable security definer set search_path = '' as $$
  select listing.service_name, listing.service_type, listing.coverage, listing.eligibility,
         listing.operating_hours, listing.contact_instructions, listing.contact_url, listing.phone,
         listing.email, listing.languages, listing.accessibility, listing.cost_information,
         listing.jurisdiction_code, listing.source_url, listing.last_verified_on, listing.review_due_on
  from public.sweep_support_public_pages as page
  join public.sweep_support_public_approvals as approval on approval.tenant_id = page.tenant_id
  join public.sweep_support_directory as listing on listing.tenant_id = approval.tenant_id and listing.id = approval.listing_id
  where page.public_id = p_directory
    and approval.is_public and listing.is_active
    and listing.last_verified_on <= (now() at time zone 'Africa/Lagos')::date
    and listing.review_due_on >= (now() at time zone 'Africa/Lagos')::date
  order by listing.service_name, listing.id;
$$;

create function public.sweep_read_public_support_directory(p_directory uuid)
returns table (
  service_name text, service_type text, coverage text, eligibility text,
  operating_hours text, contact_instructions text, contact_url text, phone text, email text,
  languages text[], accessibility text, cost_information text, jurisdiction_code text,
  source_url text, last_verified_on date, review_due_on date
) language sql stable security invoker set search_path = '' as $$
  select * from sweep_guest.read_support_directory(p_directory);
$$;
revoke all on function sweep_guest.read_support_directory(uuid) from public, anon, authenticated;
revoke all on function public.sweep_read_public_support_directory(uuid) from public, anon, authenticated;
grant execute on function sweep_guest.read_support_directory(uuid) to anon, authenticated;
grant execute on function public.sweep_read_public_support_directory(uuid) to anon, authenticated;
