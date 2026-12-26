-- Project the collection scope from the exact approved release manifest.
-- The existing audience view continues to enforce expiry and withdrawal.
create or replace function private.sweep_read_rsu_distributed_report(p_tenant uuid, p_snapshot uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_report jsonb;
begin
  if v_actor is null then return null; end if;
  select jsonb_build_object('snapshotId', candidate.id, 'reviewRevision', candidate.review_revision,
    'campaignId', candidate.campaign_id, 'noticeVersion', candidate.notice_version,
    'questionnaireVersion', candidate.questionnaire_version, 'policyVersion', candidate.policy_version,
    'releasedAt', distribution.released_at, 'body', candidate.body,
    'collection', jsonb_build_object('openedOn', manifest.opened_on, 'closedOn', manifest.closed_on,
      'populationVersion', manifest.population_version)) into v_report
  from private.sweep_rsu_report_distributions as distribution
  join private.sweep_rsu_release_manifests as manifest on manifest.tenant_id = distribution.tenant_id
    and manifest.id = distribution.manifest_id and manifest.snapshot_id = distribution.snapshot_id
  join private.sweep_rsu_report_candidates as candidate on candidate.tenant_id = distribution.tenant_id and candidate.id = distribution.snapshot_id
  join private.sweep_rsu_report_release_audience as audience on audience.tenant_id = distribution.tenant_id
    and audience.snapshot_id = distribution.snapshot_id and audience.user_id = v_actor
  join public.sweep_memberships as member on member.tenant_id = audience.tenant_id and member.user_id = audience.user_id and member.is_active
  join public.sweep_tenants as tenant on tenant.id = distribution.tenant_id and tenant.is_active
  where distribution.tenant_id = p_tenant and distribution.snapshot_id = p_snapshot and candidate.body is not null;
  if not found then return null; end if;
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_DISTRIBUTED_REPORT_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate', p_snapshot::text);
  return v_report;
end;
$$;
