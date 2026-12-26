-- Host planning stays separate from the staff pilot revision and participant responses.
create table public.sweep_host_campaign_drafts (
  tenant_id uuid not null references public.sweep_tenants(id),
  id uuid not null,
  created_by uuid not null default auth.uid(),
  scenario text not null check (scenario in ('classroom', 'centre', 'training', 'recovery')),
  title text not null check (char_length(btrim(title)) between 3 and 160 and title !~ '[[:cntrl:]]'),
  audience_label text not null check (char_length(btrim(audience_label)) between 2 and 160 and audience_label !~ '[[:cntrl:]]'),
  privacy_mode text not null check (privacy_mode in ('identified', 'anonymous')),
  opens_on date check (opens_on between date '0001-01-01' and date '9999-12-31'),
  closes_on date check (closes_on between date '0001-01-01' and date '9999-12-31'),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default statement_timestamp(),
  primary key (tenant_id, id),
  check ((opens_on is null and closes_on is null)
    or (opens_on is not null and closes_on is not null and opens_on < closes_on))
);

create index sweep_host_campaign_drafts_review_idx
  on public.sweep_host_campaign_drafts (tenant_id, updated_at desc, id);

alter table public.sweep_host_campaign_drafts enable row level security;
alter table public.sweep_host_campaign_drafts force row level security;
revoke all on public.sweep_host_campaign_drafts from public, anon, authenticated, service_role;
grant select on public.sweep_host_campaign_drafts to authenticated;
grant insert (tenant_id, id, scenario, title, audience_label, privacy_mode, opens_on, closes_on),
  update (title, audience_label, privacy_mode, opens_on, closes_on)
  on public.sweep_host_campaign_drafts to authenticated;

create policy sweep_host_campaign_draft_read on public.sweep_host_campaign_drafts
  for select to authenticated using (
    exists (select 1 from public.sweep_tenants where id = tenant_id and is_active)
    and (private.sweep_has_role(tenant_id, array['ORG_ADMIN']) or (
      created_by = (select auth.uid()) and private.sweep_has_role(tenant_id, array['WELLBEING_PROFESSIONAL', 'TRAINER_FACILITATOR'])
    ))
  );

create policy sweep_host_campaign_draft_insert on public.sweep_host_campaign_drafts
  for insert to authenticated with check (
    created_by = (select auth.uid())
    and exists (select 1 from public.sweep_tenants where id = tenant_id and is_active)
    and private.sweep_has_role(tenant_id, array['ORG_ADMIN', 'WELLBEING_PROFESSIONAL', 'TRAINER_FACILITATOR'])
  );

create policy sweep_host_campaign_draft_update on public.sweep_host_campaign_drafts
  for update to authenticated using (
    created_by = (select auth.uid())
    and exists (select 1 from public.sweep_tenants where id = tenant_id and is_active)
    and private.sweep_has_role(tenant_id, array['ORG_ADMIN', 'WELLBEING_PROFESSIONAL', 'TRAINER_FACILITATOR'])
  ) with check (
    created_by = (select auth.uid())
    and exists (select 1 from public.sweep_tenants where id = tenant_id and is_active)
    and private.sweep_has_role(tenant_id, array['ORG_ADMIN', 'WELLBEING_PROFESSIONAL', 'TRAINER_FACILITATOR'])
  );

create function private.sweep_host_campaign_next_revision()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

create function private.sweep_audit_host_campaign_draft()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (new.tenant_id, auth.uid(), 'HOST_CAMPAIGN_DRAFT_SAVED', 'CLASS_B_ORGANIZATIONAL',
    'host_campaign_draft', new.id::text, jsonb_build_object('revision', new.revision));
  return new;
end;
$$;

revoke all on function private.sweep_host_campaign_next_revision(), private.sweep_audit_host_campaign_draft()
  from public, anon, authenticated, service_role;
create trigger sweep_host_campaign_next_revision before update on public.sweep_host_campaign_drafts
  for each row execute function private.sweep_host_campaign_next_revision();
create trigger sweep_audit_host_campaign_draft after insert or update on public.sweep_host_campaign_drafts
  for each row execute function private.sweep_audit_host_campaign_draft();
