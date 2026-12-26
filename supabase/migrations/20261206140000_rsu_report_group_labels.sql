-- Only project labels for groups already present in the protected report.
create function private.sweep_rsu_report_group_labels(
  p_tenant uuid, p_campaign uuid, p_instrument text, p_cells jsonb
) returns jsonb language sql stable security invoker set search_path = '' as $$
  with approved_items as (
    select version.definition #> '{anonymousQuestionnaire,presentation,items}' as items
    from private.sweep_host_collections as collection
    join private.sweep_host_review_tool_bindings as binding using (tenant_id, draft_id, revision)
    join private.sweep_host_tool_approvals as approval on approval.tenant_id = binding.tenant_id and approval.id = binding.approval_id
    join public.sweep_assessment_versions as version on version.tenant_id = approval.tenant_id and version.id = approval.version_id
    where collection.tenant_id = p_tenant and collection.reference = p_campaign and version.id::text = p_instrument
      and version.definition #>> '{rsuStaffInstrument,classificationReview}' ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'
      and approval.instrument_digest = private.sweep_host_instrument_digest(version.definition, version.scoring_rules)
  ), labels as (
    select cell ->> 'scope' as scope, cell ->> 'facultyCode' as faculty, cell ->> 'departmentCode' as department,
      min(option ->> 'label') as label
    from approved_items
    cross join lateral jsonb_array_elements(case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end) as item
    cross join lateral jsonb_array_elements(case when jsonb_typeof(item -> 'options') = 'array' then item -> 'options' else '[]'::jsonb end) as option
    join jsonb_array_elements(case when jsonb_typeof(p_cells) = 'array' then p_cells else '[]'::jsonb end) as cell on (
      (cell ->> 'scope' = 'faculty' and item ->> 'code' = 'rsu-faculty' and option ->> 'code' = cell ->> 'facultyCode')
      or (cell ->> 'scope' = 'department' and item ->> 'code' = 'rsu-dept-' || (cell ->> 'facultyCode')
        and option ->> 'code' = cell ->> 'departmentCode')
    )
    group by 1, 2, 3
    having count(*) = 1 and bool_and(jsonb_typeof(option -> 'label') = 'string'
      and char_length(btrim(option ->> 'label')) between 1 and 500)
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('scope', scope, 'facultyCode', faculty,
    'departmentCode', department, 'label', label)) order by faculty, department nulls first), '[]'::jsonb)
  from labels
$$;

revoke all on function private.sweep_rsu_report_group_labels(uuid,uuid,text,jsonb) from public, anon, authenticated, service_role;

create or replace function private.sweep_read_rsu_report_candidate(p_tenant uuid, p_snapshot uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_candidate private.sweep_rsu_report_candidates%rowtype;
begin
  if v_actor is null then return null; end if;
  select candidate.* into v_candidate from private.sweep_rsu_report_candidates as candidate
    where candidate.tenant_id = p_tenant and candidate.id = p_snapshot
      and not private.sweep_rsu_aggregate_is_expired(candidate.tenant_id, candidate.id) and exists (
      select 1 from private.sweep_rsu_report_reviewers as reviewer
      join public.sweep_memberships as membership using (tenant_id, user_id)
      where reviewer.tenant_id = candidate.tenant_id and reviewer.user_id = v_actor and membership.is_active
    );
  if not found then return null; end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_REPORT_CANDIDATE_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate', p_snapshot::text);

  return jsonb_build_object(
    'status', 'REQUIRES_DISCLOSURE_REVIEW', 'snapshotId', v_candidate.id,
    'reviewRevision', v_candidate.review_revision, 'campaignId', v_candidate.campaign_id,
    'noticeVersion', v_candidate.notice_version, 'questionnaireVersion', v_candidate.questionnaire_version,
    'policyVersion', v_candidate.policy_version, 'createdAt', v_candidate.created_at, 'body', v_candidate.body,
    'groupLabels', private.sweep_rsu_report_group_labels(v_candidate.tenant_id, v_candidate.campaign_id,
      v_candidate.questionnaire_version, v_candidate.body -> 'submissionCounts')
  );
end;
$$;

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
      'populationVersion', manifest.population_version),
    'groupLabels', private.sweep_rsu_report_group_labels(candidate.tenant_id, candidate.campaign_id,
      candidate.questionnaire_version, candidate.body -> 'submissionCounts')) into v_report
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
