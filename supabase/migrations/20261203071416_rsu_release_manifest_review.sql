create function private.sweep_rsu_release_review_role(p_tenant uuid)
returns text language sql stable security invoker set search_path = '' as $$
  select reviewer.review_role from private.sweep_rsu_report_reviewers as reviewer
  join public.sweep_memberships as member using (tenant_id, user_id)
  join public.sweep_tenants as tenant on tenant.id = reviewer.tenant_id and tenant.is_active
  where reviewer.tenant_id = p_tenant and reviewer.user_id = (select auth.uid()) and member.is_active
    and reviewer.review_role in ('VICE_CHANCELLOR', 'PRIVACY_LEAD', 'METHODS_REVIEWER')
$$;

create function private.sweep_list_rsu_release_manifests(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', manifest.id, 'expiresAt', manifest.expires_at)
    order by manifest.expires_at desc, manifest.id), '[]'::jsonb)
  from private.sweep_rsu_release_manifests as manifest
  where manifest.tenant_id = p_tenant and manifest.snapshot_id = p_snapshot
    and private.sweep_rsu_release_review_role(p_tenant) is not null
$$;

create function private.sweep_read_rsu_release_manifest(p_tenant uuid, p_manifest uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.sweep_rsu_release_review_role(p_tenant);
  v_report jsonb;
begin
  if v_role is null then return null; end if;
  select jsonb_build_object(
    'manifestId', manifest.id, 'snapshotId', manifest.snapshot_id, 'role', v_role,
    'openedOn', to_char(manifest.opened_on, 'YYYY-MM-DD'), 'closedOn', to_char(manifest.closed_on, 'YYYY-MM-DD'),
    'populationVersion', manifest.population_version, 'expiresAt', manifest.expires_at,
    'expired', manifest.expires_at <= statement_timestamp(), 'releasedAt', release.released_at, 'withdrawnAt', release.withdrawn_at,
    'anotherManifestReleased', release.manifest_id is not null and release.manifest_id <> manifest.id,
    'audience', entries.audience, 'findings', findings.summary,
    'configurationValid', entries.valid and findings.valid,
    'decisions', (select coalesce(jsonb_agg(jsonb_build_object('role', decision.review_role, 'decision', decision.decision,
      'current', assignee.user_id is not null and member.is_active is true) order by decision.review_role), '[]'::jsonb)
      from private.sweep_rsu_release_manifest_decisions as decision
      left join private.sweep_rsu_report_reviewers as assignee on assignee.tenant_id = decision.tenant_id
        and assignee.user_id = decision.reviewer_id and assignee.review_role = decision.review_role
      left join public.sweep_memberships as member on member.tenant_id = decision.tenant_id and member.user_id = decision.reviewer_id
      where decision.tenant_id = manifest.tenant_id and decision.manifest_id = manifest.id)
  ) into v_report
  from private.sweep_rsu_release_manifests as manifest
  join private.sweep_rsu_report_candidates as candidate on candidate.tenant_id = manifest.tenant_id and candidate.id = manifest.snapshot_id
  left join private.sweep_rsu_report_distributions as release on release.tenant_id = manifest.tenant_id and release.snapshot_id = manifest.snapshot_id
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object('id', entry.account, 'name', nullif(btrim(profile.full_name), ''),
      'canPlan', entry.permission = 'true'::jsonb, 'active', coalesce(member.is_active, false)) order by profile.full_name, entry.account), '[]'::jsonb) as audience,
      coalesce(bool_and(member.is_active is true and jsonb_typeof(entry.permission) = 'boolean'), false) as valid
    from jsonb_each(manifest.audience) as entry(account, permission)
    left join public.sweep_memberships as member on member.tenant_id = manifest.tenant_id and member.user_id =
      case when entry.account ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then entry.account::uuid end
    left join public.sweep_profiles as profile on profile.id = member.user_id
  ) as entries
  cross join lateral (
    select jsonb_array_length(manifest.findings) = count(distinct finding_code) as valid,
      coalesce(jsonb_agg(jsonb_build_object('code', finding_code, 'group', group_label, 'evidence', evidence,
        'method', method_note, 'validSubmissions', valid_submissions, 'metric', measure_code,
        'category', measure_version, 'value', measure_value) order by finding_code), '[]'::jsonb) as summary
    from private.sweep_rsu_distribution_findings(candidate.body, manifest.findings)
  ) as findings
  where manifest.tenant_id = p_tenant and manifest.id = p_manifest;
  if not found then return null; end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, auth.uid(), 'RSU_REPORT_RELEASE_MANIFEST_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_release_manifest', p_manifest::text);
  return v_report;
end;
$$;

create function public.sweep_list_rsu_release_manifests(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_list_rsu_release_manifests(p_tenant, p_snapshot)
$$;
create function public.sweep_read_rsu_release_manifest(p_tenant uuid, p_manifest uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_read_rsu_release_manifest(p_tenant, p_manifest)
$$;
create function public.sweep_decide_rsu_report_distribution(p_tenant uuid, p_manifest uuid, p_decision text)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_decide_rsu_report_distribution(p_tenant, p_manifest, p_decision)
$$;
create function public.sweep_publish_rsu_report_distribution(p_tenant uuid, p_manifest uuid)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_publish_rsu_report_distribution(p_tenant, p_manifest)
$$;
create function public.sweep_withdraw_rsu_report_distribution(p_tenant uuid, p_snapshot uuid)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_withdraw_rsu_report_distribution(p_tenant, p_snapshot)
$$;

revoke all on function private.sweep_rsu_release_review_role(uuid), private.sweep_list_rsu_release_manifests(uuid,uuid),
  private.sweep_read_rsu_release_manifest(uuid,uuid), public.sweep_list_rsu_release_manifests(uuid,uuid),
  public.sweep_read_rsu_release_manifest(uuid,uuid), public.sweep_decide_rsu_report_distribution(uuid,uuid,text),
  public.sweep_publish_rsu_report_distribution(uuid,uuid), public.sweep_withdraw_rsu_report_distribution(uuid,uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_list_rsu_release_manifests(uuid,uuid), private.sweep_read_rsu_release_manifest(uuid,uuid),
  public.sweep_list_rsu_release_manifests(uuid,uuid), public.sweep_read_rsu_release_manifest(uuid,uuid),
  private.sweep_decide_rsu_report_distribution(uuid,uuid,text), public.sweep_decide_rsu_report_distribution(uuid,uuid,text),
  private.sweep_publish_rsu_report_distribution(uuid,uuid), public.sweep_publish_rsu_report_distribution(uuid,uuid),
  private.sweep_withdraw_rsu_report_distribution(uuid,uuid), public.sweep_withdraw_rsu_report_distribution(uuid,uuid) to authenticated;
