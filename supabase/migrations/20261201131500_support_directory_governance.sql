-- Tenant-scoped service directory. Records are created only after a human
-- verifies the source; no provider/contact data is seeded by this migration.
create table public.sweep_support_directory (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.sweep_tenants(id),
  service_name text not null check (length(trim(service_name)) between 2 and 200),
  service_type text not null check (service_type in ('INTERNAL','EXTERNAL','COMMUNITY','EMERGENCY')),
  coverage text not null check (length(trim(coverage)) between 2 and 1500),
  eligibility text not null check (length(trim(eligibility)) between 2 and 1500),
  operating_hours text not null check (length(trim(operating_hours)) between 2 and 1000),
  contact_instructions text not null check (length(trim(contact_instructions)) between 2 and 2000),
  contact_url text check (contact_url is null or contact_url like 'https://%'),
  phone text check (phone is null or length(trim(phone)) between 3 and 80),
  email text check (email is null or (email=lower(trim(email)) and email like '%@%')),
  languages text[] not null check (cardinality(languages)>0 and array_position(languages,'') is null),
  accessibility text not null check (length(trim(accessibility)) between 2 and 1500),
  cost_information text not null check (length(trim(cost_information)) between 2 and 1000),
  jurisdiction_code text not null check (jurisdiction_code ~ '^[A-Z]{2}$'),
  source_url text not null check (source_url like 'https://%'),
  last_verified_on date not null,
  review_due_on date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (contact_url is not null or phone is not null or email is not null),
  check (review_due_on >= last_verified_on),
  unique (id, tenant_id)
);
create index sweep_support_directory_tenant_active_idx
  on public.sweep_support_directory(tenant_id, service_type, review_due_on)
  where is_active;
alter table public.sweep_support_directory enable row level security;
alter table public.sweep_support_directory force row level security;
revoke all on public.sweep_support_directory from public, anon, authenticated;
grant select, insert, update on public.sweep_support_directory to authenticated;
create policy sweep_support_directory_member_read
  on public.sweep_support_directory for select to authenticated
  using (
    private.sweep_has_role(tenant_id,array['PARTICIPANT','ORG_ADMIN','WELLBEING_PROFESSIONAL','TRAINER_FACILITATOR','SAFEGUARDING_OFFICER','HR_MANAGER'])
    and (
      (is_active and last_verified_on<=current_date and review_due_on>=current_date)
      or private.sweep_has_role(tenant_id,array['ORG_ADMIN','WELLBEING_PROFESSIONAL'])
    )
  );
create policy sweep_support_directory_reviewer_insert
  on public.sweep_support_directory for insert to authenticated
  with check (
    last_verified_on <= current_date
    and review_due_on >= current_date
    and private.sweep_has_role(tenant_id,array['ORG_ADMIN','WELLBEING_PROFESSIONAL'])
  );
create policy sweep_support_directory_reviewer_withdraw
  on public.sweep_support_directory for update to authenticated
  using (private.sweep_has_role(tenant_id,array['ORG_ADMIN','WELLBEING_PROFESSIONAL']))
  with check (not is_active and private.sweep_has_role(tenant_id,array['ORG_ADMIN','WELLBEING_PROFESSIONAL']));

create function private.sweep_validate_support_directory()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.last_verified_on>current_date
      or new.review_due_on<current_date
      or not private.sweep_has_role(new.tenant_id,array['ORG_ADMIN','WELLBEING_PROFESSIONAL']) then
      raise exception 'A qualified organization reviewer must verify a current service listing' using errcode='42501';
    end if;
    insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id)
      values(new.tenant_id,auth.uid(),'SUPPORT_DIRECTORY_VERIFIED','CLASS_B_ORGANIZATIONAL','support_directory',new.id::text);
    return new;
  end if;
  -- Contact and verification details are immutable. A reviewer may only
  -- withdraw an active record; a replacement must be independently reviewed.
  if old.is_active and not new.is_active
    and (to_jsonb(new)-'is_active')=(to_jsonb(old)-'is_active')
    and private.sweep_has_role(old.tenant_id,array['ORG_ADMIN','WELLBEING_PROFESSIONAL']) then
    insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id)
      values(old.tenant_id,auth.uid(),'SUPPORT_DIRECTORY_WITHDRAWN','CLASS_B_ORGANIZATIONAL','support_directory',old.id::text);
    return new;
  end if;
  raise exception 'Service listings are immutable; withdraw and add a reviewed replacement' using errcode='55000';
end; $$;
revoke all on function private.sweep_validate_support_directory() from public,anon,authenticated;
create trigger sweep_support_directory_validate
  before insert or update on public.sweep_support_directory
  for each row execute function private.sweep_validate_support_directory();
