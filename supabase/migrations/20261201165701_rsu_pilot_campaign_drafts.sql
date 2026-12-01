-- Configuration only. These drafts cannot serve participant traffic.
create table public.sweep_rsu_pilot_drafts (
  tenant_id uuid primary key references public.sweep_tenants(id),
  title text not null check (
    char_length(btrim(title)) between 3 and 160
    and title !~ '[[:cntrl:]]'
  ),
  description text not null default '' check (char_length(description) <= 1000),
  opens_on date check (opens_on between date '0001-01-01' and date '9999-12-17'),
  closes_on date generated always as (opens_on + 14) stored,
  revision integer not null default 1 check (revision > 0)
);

alter table public.sweep_rsu_pilot_drafts enable row level security;
alter table public.sweep_rsu_pilot_drafts force row level security;
revoke all on public.sweep_rsu_pilot_drafts from public, anon, authenticated;
grant select on public.sweep_rsu_pilot_drafts to authenticated;
grant insert (tenant_id, title, description, opens_on), update (title, description, opens_on)
  on public.sweep_rsu_pilot_drafts to authenticated;

create policy sweep_rsu_pilot_draft_read on public.sweep_rsu_pilot_drafts
  for select to authenticated
  using (private.sweep_has_role(tenant_id, array['ORG_ADMIN']));
create policy sweep_rsu_pilot_draft_create on public.sweep_rsu_pilot_drafts
  for insert to authenticated
  with check (private.sweep_has_role(tenant_id, array['ORG_ADMIN']));
create policy sweep_rsu_pilot_draft_update on public.sweep_rsu_pilot_drafts
  for update to authenticated
  using (private.sweep_has_role(tenant_id, array['ORG_ADMIN']))
  with check (private.sweep_has_role(tenant_id, array['ORG_ADMIN']));

create function private.sweep_rsu_pilot_next_revision()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function private.sweep_rsu_pilot_next_revision() from public, anon, authenticated;
create trigger sweep_rsu_pilot_next_revision before update
  on public.sweep_rsu_pilot_drafts for each row
  execute function private.sweep_rsu_pilot_next_revision();

create function private.sweep_audit_rsu_pilot_draft()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sweep_audit_events
    (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values
    (new.tenant_id, auth.uid(), 'RSU_PILOT_DRAFT_SAVED', 'CLASS_B_ORGANIZATIONAL',
      'rsu_pilot_draft', new.tenant_id::text, jsonb_build_object('revision', new.revision));
  return new;
end;
$$;
revoke all on function private.sweep_audit_rsu_pilot_draft() from public, anon, authenticated;
create trigger sweep_audit_rsu_pilot_draft after insert or update
  on public.sweep_rsu_pilot_drafts for each row
  execute function private.sweep_audit_rsu_pilot_draft();
