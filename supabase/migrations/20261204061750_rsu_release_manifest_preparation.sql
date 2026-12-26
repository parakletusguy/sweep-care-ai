-- A matched collection can open and close on the same Lagos calendar day.
alter table private.sweep_rsu_release_manifests
  drop constraint sweep_rsu_release_manifests_check,
  add constraint sweep_rsu_release_manifests_closed_on_check
    check (isfinite(closed_on) and closed_on >= opened_on);

-- An authorised operator registers the proposed audience, findings and expiry
-- for the exact snapshot and designated delegate. Reviewers approve the saved
-- manifest through the existing independent review and distribution workflow.
create table private.sweep_rsu_release_manifest_plans (
  tenant_id uuid not null,
  manifest_id uuid not null,
  snapshot_id uuid not null,
  delegate_login name not null,
  expires_at timestamptz not null check (isfinite(expires_at)),
  audience jsonb not null check (jsonb_typeof(audience) = 'object' and audience <> '{}'::jsonb),
  findings jsonb not null check (jsonb_typeof(findings) = 'array'),
  primary key (tenant_id, manifest_id),
  foreign key (tenant_id, snapshot_id) references private.sweep_rsu_report_wave_provenance(tenant_id,snapshot_id) on delete cascade
);

create index sweep_rsu_release_manifest_plan_snapshot_idx on private.sweep_rsu_release_manifest_plans(tenant_id,snapshot_id);
alter table private.sweep_rsu_release_manifest_plans enable row level security;
alter table private.sweep_rsu_release_manifest_plans force row level security;
revoke all on private.sweep_rsu_release_manifest_plans from public, anon, authenticated, service_role;
create trigger sweep_rsu_release_manifest_plan_immutable before update on private.sweep_rsu_release_manifest_plans
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_prepare_rsu_release_manifest(p_tenant uuid, p_manifest uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_plan private.sweep_rsu_release_manifest_plans%rowtype;
  v_wave private.sweep_rsu_report_wave_provenance%rowtype;
  v_body jsonb;
  v_audience_count integer;
begin
  select plan.* into v_plan from private.sweep_rsu_release_manifest_plans as plan
  join public.sweep_tenants as tenant on tenant.id = plan.tenant_id and tenant.is_active
  where plan.tenant_id = p_tenant and plan.manifest_id = p_manifest and plan.delegate_login = session_user
  for share of plan, tenant;
  if not found then return 'unavailable'; end if;

  perform 1 from private.sweep_rsu_report_signoffs
  where tenant_id = p_tenant and snapshot_id = v_plan.snapshot_id for no key update;
  if not found then return 'signoff_pending'; end if;
  select * into strict v_wave from private.sweep_rsu_report_wave_provenance
  where tenant_id = p_tenant and snapshot_id = v_plan.snapshot_id;

  if exists (
    select 1 from private.sweep_rsu_release_manifests where tenant_id = p_tenant and id = p_manifest
      and snapshot_id = v_plan.snapshot_id and opened_on = v_wave.opened_on and closed_on = v_wave.closed_on
      and population_version = v_wave.population_version and expires_at = v_plan.expires_at
      and audience = v_plan.audience and findings = v_plan.findings
  ) then return 'already_prepared'; end if;
  if v_plan.expires_at <= clock_timestamp() or exists (
    select 1 from private.sweep_rsu_report_distributions where tenant_id = p_tenant and snapshot_id = v_plan.snapshot_id
  ) then return 'unavailable'; end if;

  if exists (select 1 from jsonb_each(v_plan.audience) as entry(account,permission)
    where account !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(permission) is distinct from 'boolean') then return 'invalid_audience'; end if;
  perform 1 from jsonb_each(v_plan.audience) as entry(account,permission)
  join public.sweep_memberships as member on member.tenant_id = p_tenant and member.user_id = entry.account::uuid and member.is_active
  order by member.user_id for share of member;
  get diagnostics v_audience_count = row_count;
  if v_audience_count <> (select count(*) from jsonb_object_keys(v_plan.audience)) then return 'invalid_audience'; end if;

  select body into strict v_body from private.sweep_rsu_report_candidates where tenant_id = p_tenant and id = v_plan.snapshot_id;
  if (select count(distinct finding_code) from private.sweep_rsu_distribution_findings(v_body,v_plan.findings))
    <> jsonb_array_length(v_plan.findings) then return 'invalid_findings'; end if;

  insert into private.sweep_rsu_release_manifests(tenant_id,id,snapshot_id,opened_on,closed_on,population_version,expires_at,audience,findings)
  values(p_tenant,p_manifest,v_plan.snapshot_id,v_wave.opened_on,v_wave.closed_on,v_wave.population_version,
    v_plan.expires_at,v_plan.audience,v_plan.findings)
  on conflict (tenant_id,id) do nothing;
  if not found then return 'conflict'; end if;
  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values(p_tenant,null,'RSU_RELEASE_MANIFEST_PREPARED','CLASS_B_ORGANIZATIONAL','rsu_report_release_manifest',
    p_manifest::text,jsonb_build_object('snapshotId',v_plan.snapshot_id,'delegateLogin',session_user));
  return 'prepared';
end;
$$;

create role sweep_rsu_manifest_preparer nologin;
grant usage on schema private to sweep_rsu_manifest_preparer;
revoke all on function private.sweep_prepare_rsu_release_manifest(uuid,uuid)
  from public, anon, authenticated, service_role, sweep_rsu_reporting_worker, sweep_survey_intake, sweep_survey_retention;
grant execute on function private.sweep_prepare_rsu_release_manifest(uuid,uuid) to sweep_rsu_manifest_preparer;
