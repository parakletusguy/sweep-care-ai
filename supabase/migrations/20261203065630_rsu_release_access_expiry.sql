-- Keep the audience grants and their row locks. The shared access view checks the
-- exact distribution and its deadline for every report, action and follow-up request.
alter table private.sweep_rsu_report_release_audience rename to sweep_rsu_report_release_grants;

create function private.sweep_rsu_distribution_is_current(p_tenant uuid, p_snapshot uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from private.sweep_rsu_report_distributions as distribution
    join private.sweep_rsu_release_manifests as manifest on manifest.tenant_id = distribution.tenant_id
      and manifest.snapshot_id = distribution.snapshot_id and manifest.id = distribution.manifest_id
    where distribution.tenant_id = p_tenant and distribution.snapshot_id = p_snapshot
      and distribution.withdrawn_at is null and manifest.expires_at > statement_timestamp()
  )
$$;

create view private.sweep_rsu_report_release_audience with (security_invoker = true) as
  select tenant_id, snapshot_id, user_id, can_plan_actions
  from private.sweep_rsu_report_release_grants
  where private.sweep_rsu_distribution_is_current(tenant_id, snapshot_id)
  with local check option;

revoke all on private.sweep_rsu_report_release_audience from public, anon, authenticated, service_role;
revoke all on function private.sweep_rsu_distribution_is_current(uuid,uuid) from public, anon, authenticated, service_role;

create or replace function private.sweep_withdraw_rsu_report_distribution(p_tenant uuid, p_snapshot uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then return 'unavailable'; end if;
  perform 1 from private.sweep_rsu_report_reviewers as reviewer join public.sweep_memberships as member using (tenant_id, user_id)
  join public.sweep_tenants as tenant on tenant.id = reviewer.tenant_id and tenant.is_active
  where reviewer.tenant_id = p_tenant and reviewer.user_id = v_actor and member.is_active
    and reviewer.review_role in ('VICE_CHANCELLOR', 'PRIVACY_LEAD')
  for share of reviewer, member, tenant;
  if not found then return 'unavailable'; end if;

  update private.sweep_rsu_report_distributions set withdrawn_at = clock_timestamp()
  where tenant_id = p_tenant and snapshot_id = p_snapshot and withdrawn_at is null;
  if not found then
    if exists (select 1 from private.sweep_rsu_report_distributions where tenant_id = p_tenant and snapshot_id = p_snapshot)
      then return 'already_withdrawn'; end if;
    return 'unavailable';
  end if;
  delete from private.sweep_rsu_report_release_grants where tenant_id = p_tenant and snapshot_id = p_snapshot;
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_REPORT_DISTRIBUTION_WITHDRAWN', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate', p_snapshot::text);
  return 'withdrawn';
end;
$$;
