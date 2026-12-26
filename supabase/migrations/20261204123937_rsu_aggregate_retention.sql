-- Keep the release and approval keys so action delivery and audit history stay
-- intact. The maintenance transaction clears the report payload and its copies.
create function private.sweep_rsu_aggregate_deadline(p_released_at timestamptz, p_expires_at timestamptz)
returns timestamptz language sql immutable strict set search_path = '' as $$
  select least(p_expires_at, ((p_released_at at time zone 'Africa/Lagos') + interval '12 months') at time zone 'Africa/Lagos')
$$;

create table private.sweep_rsu_aggregate_deletions (
  tenant_id uuid not null,
  snapshot_id uuid not null,
  due_at timestamptz not null,
  completed_at timestamptz not null check (completed_at >= due_at),
  primary key (tenant_id, snapshot_id),
  foreign key (tenant_id, snapshot_id) references private.sweep_rsu_report_distributions(tenant_id, snapshot_id)
);

create table private.sweep_rsu_aggregate_retention_workers (
  worker_login name not null,
  tenant_id uuid not null references public.sweep_tenants(id),
  primary key (worker_login, tenant_id)
);
create index sweep_rsu_aggregate_retention_workers_tenant_idx on private.sweep_rsu_aggregate_retention_workers(tenant_id);
alter table private.sweep_rsu_aggregate_deletions enable row level security;
alter table private.sweep_rsu_aggregate_deletions force row level security;
alter table private.sweep_rsu_aggregate_retention_workers enable row level security;
alter table private.sweep_rsu_aggregate_retention_workers force row level security;
revoke all on private.sweep_rsu_aggregate_deletions, private.sweep_rsu_aggregate_retention_workers from public, anon, authenticated, service_role;
create trigger sweep_rsu_aggregate_deletion_immutable before update on private.sweep_rsu_aggregate_deletions
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_rsu_aggregate_is_expired(p_tenant uuid, p_snapshot uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from private.sweep_rsu_report_distributions as distribution
    join private.sweep_rsu_release_manifests as manifest on manifest.tenant_id = distribution.tenant_id
      and manifest.snapshot_id = distribution.snapshot_id and manifest.id = distribution.manifest_id
    where distribution.tenant_id = p_tenant and distribution.snapshot_id = p_snapshot
      and private.sweep_rsu_aggregate_deadline(distribution.released_at, manifest.expires_at) <= statement_timestamp()
  ) or exists (select 1 from private.sweep_rsu_aggregate_deletions where tenant_id = p_tenant and snapshot_id = p_snapshot)
$$;

create or replace function private.sweep_rsu_distribution_is_current(p_tenant uuid, p_snapshot uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from private.sweep_rsu_report_distributions
    where tenant_id = p_tenant and snapshot_id = p_snapshot and withdrawn_at is null)
    and not private.sweep_rsu_aggregate_is_expired(p_tenant, p_snapshot)
$$;

alter table private.sweep_rsu_report_candidates
  alter column body drop not null,
  drop constraint sweep_rsu_report_candidates_body_check,
  add constraint sweep_rsu_report_candidates_body_check check (body is null or private.sweep_rsu_report_candidate_body(body));

alter table private.sweep_rsu_release_manifests alter column audience drop not null;
alter table private.sweep_rsu_released_findings
  alter column affected_group drop not null,
  alter column evidence_reference drop not null,
  alter column method_note drop not null,
  alter column valid_submissions drop not null,
  alter column measure_code drop not null,
  alter column measure_version drop not null,
  alter column measure_unit drop not null,
  alter column baseline_value drop not null,
  drop constraint sweep_rsu_released_findings_measure_code_check,
  drop constraint sweep_rsu_released_findings_measure_version_check,
  add constraint sweep_rsu_released_findings_payload_shape_check check (
    num_nonnulls(affected_group, evidence_reference, method_note, valid_submissions, measure_code, measure_version, measure_unit, baseline_value) in (0, 8)
  ),
  add constraint sweep_rsu_released_findings_measure_code_check check (measure_code is null or private.sweep_rsu_report_code(to_jsonb(measure_code))),
  add constraint sweep_rsu_released_findings_measure_version_check check (measure_version is null or private.sweep_rsu_report_code(to_jsonb(measure_version)));

create function private.sweep_guard_rsu_aggregate_payload()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(new);
  v_prior jsonb := to_jsonb(old);
  v_snapshot uuid := coalesce(v_row ->> 'snapshot_id', v_row ->> 'id')::uuid;
  v_columns text[];
  v_replacement jsonb;
begin
  case tg_table_name
    when 'sweep_rsu_report_candidates' then
      v_columns := array['body'];
      v_replacement := '{"body":null}';
    when 'sweep_rsu_release_manifests' then
      v_columns := array['audience','findings'];
      v_replacement := '{"audience":null,"findings":[]}';
    when 'sweep_rsu_released_findings' then
      v_columns := array['affected_group','evidence_reference','method_note','valid_submissions','measure_code','measure_version','measure_unit','baseline_value','population_code'];
      v_replacement := '{"affected_group":null,"evidence_reference":null,"method_note":null,"valid_submissions":null,"measure_code":null,"measure_version":null,"measure_unit":null,"baseline_value":null,"population_code":null}';
  end case;
  if (tg_op = 'UPDATE' and (v_row is distinct from (v_prior - v_columns || v_replacement)
        or (v_prior -> v_columns[1]) = 'null'::jsonb))
    or (tg_op = 'INSERT' and (v_row -> v_columns[1]) = 'null'::jsonb)
    or ((tg_op = 'UPDATE') is distinct from exists (
      select 1 from private.sweep_rsu_aggregate_deletions where tenant_id = new.tenant_id and snapshot_id = v_snapshot
    )) then
    raise exception 'RSU aggregate payloads can only be cleared through approved retention' using errcode = '55000';
  end if;
  return new;
end;
$$;

drop trigger sweep_rsu_report_candidate_immutable on private.sweep_rsu_report_candidates;
drop trigger sweep_rsu_release_manifest_immutable on private.sweep_rsu_release_manifests;
drop trigger sweep_rsu_released_finding_immutable on private.sweep_rsu_released_findings;
create trigger sweep_rsu_report_candidate_payload_guard before insert or update on private.sweep_rsu_report_candidates
  for each row execute function private.sweep_guard_rsu_aggregate_payload();
create trigger sweep_rsu_release_manifest_payload_guard before insert or update on private.sweep_rsu_release_manifests
  for each row execute function private.sweep_guard_rsu_aggregate_payload();
create trigger sweep_rsu_released_finding_payload_guard before insert or update on private.sweep_rsu_released_findings
  for each row execute function private.sweep_guard_rsu_aggregate_payload();

create function private.sweep_guard_rsu_retained_manifest_plan()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.sweep_rsu_aggregate_is_expired(new.tenant_id, new.snapshot_id) then
    raise exception 'This report can no longer accept a release plan' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger sweep_rsu_retained_manifest_plan_guard before insert on private.sweep_rsu_release_manifest_plans
  for each row execute function private.sweep_guard_rsu_retained_manifest_plan();

create function private.sweep_run_rsu_aggregate_retention()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_release record;
  v_processed integer := 0;
begin
  for v_release in
    select distribution.tenant_id, distribution.snapshot_id,
      private.sweep_rsu_aggregate_deadline(distribution.released_at, manifest.expires_at) as due_at
    from private.sweep_rsu_aggregate_retention_workers as worker
    join private.sweep_rsu_report_distributions as distribution using (tenant_id)
    join private.sweep_rsu_release_manifests as manifest on manifest.tenant_id = distribution.tenant_id
      and manifest.snapshot_id = distribution.snapshot_id and manifest.id = distribution.manifest_id
    where worker.worker_login = session_user
      and private.sweep_rsu_aggregate_deadline(distribution.released_at, manifest.expires_at) <= statement_timestamp()
      and not exists (select 1 from private.sweep_rsu_aggregate_deletions as deletion
        where deletion.tenant_id = distribution.tenant_id and deletion.snapshot_id = distribution.snapshot_id)
    order by due_at, distribution.tenant_id, distribution.snapshot_id
    limit 50 for no key update of distribution skip locked for share of worker
  loop
    insert into private.sweep_rsu_aggregate_deletions(tenant_id, snapshot_id, due_at, completed_at)
    values (v_release.tenant_id, v_release.snapshot_id, v_release.due_at, clock_timestamp())
    on conflict (tenant_id, snapshot_id) do nothing;
    if not found then continue; end if;

    update private.sweep_rsu_report_candidates set body = null
    where tenant_id = v_release.tenant_id and id = v_release.snapshot_id;
    update private.sweep_rsu_released_findings set affected_group = null, evidence_reference = null, method_note = null,
      valid_submissions = null, measure_code = null, measure_version = null, measure_unit = null, baseline_value = null, population_code = null
    where tenant_id = v_release.tenant_id and snapshot_id = v_release.snapshot_id;
    update private.sweep_rsu_release_manifests set audience = null, findings = '[]'::jsonb
    where tenant_id = v_release.tenant_id and snapshot_id = v_release.snapshot_id;
    delete from private.sweep_rsu_release_manifest_plans where tenant_id = v_release.tenant_id and snapshot_id = v_release.snapshot_id;
    delete from private.sweep_rsu_report_release_grants where tenant_id = v_release.tenant_id and snapshot_id = v_release.snapshot_id;

    insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
    values (v_release.tenant_id, null, 'RSU_REPORT_AGGREGATE_DELETED', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate',
      v_release.snapshot_id::text, jsonb_build_object('dueAt', v_release.due_at));
    v_processed := v_processed + 1;
  end loop;
  return v_processed;
end;
$$;

create function private.sweep_read_rsu_aggregate_retention(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('dueAt', deletion.due_at, 'completedAt', deletion.completed_at,
    'snapshotCleared', exists (select 1 from private.sweep_rsu_report_candidates where tenant_id = p_tenant and id = p_snapshot and body is null),
    'findingsCleared', not exists (select 1 from private.sweep_rsu_released_findings where tenant_id = p_tenant and snapshot_id = p_snapshot
      and num_nonnulls(affected_group, evidence_reference, method_note, valid_submissions, measure_code, measure_version, measure_unit, baseline_value, population_code) <> 0),
    'manifestsCleared', not exists (select 1 from private.sweep_rsu_release_manifests where tenant_id = p_tenant and snapshot_id = p_snapshot
      and (audience is not null or findings <> '[]'::jsonb))
      and not exists (select 1 from private.sweep_rsu_release_manifest_plans where tenant_id = p_tenant and snapshot_id = p_snapshot),
    'grantsCleared', not exists (select 1 from private.sweep_rsu_report_release_grants where tenant_id = p_tenant and snapshot_id = p_snapshot))
  from private.sweep_rsu_aggregate_deletions as deletion
  join private.sweep_rsu_aggregate_retention_workers as worker using (tenant_id)
  where deletion.tenant_id = p_tenant and deletion.snapshot_id = p_snapshot and worker.worker_login = session_user
$$;

create role sweep_rsu_aggregate_retention nologin;
grant usage on schema private to sweep_rsu_aggregate_retention;
revoke all on function private.sweep_rsu_aggregate_deadline(timestamptz,timestamptz),
  private.sweep_rsu_aggregate_is_expired(uuid,uuid), private.sweep_guard_rsu_aggregate_payload(),
  private.sweep_guard_rsu_retained_manifest_plan(),
  private.sweep_run_rsu_aggregate_retention(), private.sweep_read_rsu_aggregate_retention(uuid,uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_run_rsu_aggregate_retention(),
  private.sweep_read_rsu_aggregate_retention(uuid,uuid) to sweep_rsu_aggregate_retention;

-- Review reads and new release decisions close at the same retention boundary,
-- including when the maintenance job has not run yet.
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
    'policyVersion', v_candidate.policy_version, 'createdAt', v_candidate.created_at, 'body', v_candidate.body
  );
end;
$$;

create or replace function private.sweep_list_rsu_report_candidates(p_tenant uuid)
returns table (snapshot_id uuid, review_revision integer, policy_version text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select candidate.id, candidate.review_revision, candidate.policy_version, candidate.created_at
  from private.sweep_rsu_report_candidates as candidate
  where candidate.tenant_id = p_tenant
    and not private.sweep_rsu_aggregate_is_expired(candidate.tenant_id, candidate.id) and exists (
    select 1 from private.sweep_rsu_report_reviewers as reviewer
    join public.sweep_memberships as membership using (tenant_id, user_id)
    where reviewer.tenant_id = candidate.tenant_id
      and reviewer.user_id = (select auth.uid()) and membership.is_active
  )
  order by candidate.created_at desc, candidate.id desc
  limit 20
$$;

create or replace function private.sweep_list_rsu_release_manifests(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', manifest.id, 'expiresAt', timing.deadline)
    order by timing.deadline desc, manifest.id), '[]'::jsonb)
  from private.sweep_rsu_release_manifests as manifest
  left join private.sweep_rsu_report_distributions as release on release.tenant_id = manifest.tenant_id
    and release.snapshot_id = manifest.snapshot_id and release.manifest_id = manifest.id
  cross join lateral (select coalesce(private.sweep_rsu_aggregate_deadline(release.released_at, manifest.expires_at), manifest.expires_at) as deadline) as timing
  where manifest.tenant_id = p_tenant and manifest.snapshot_id = p_snapshot
    and private.sweep_rsu_release_review_role(p_tenant) is not null
    and not private.sweep_rsu_aggregate_is_expired(p_tenant, p_snapshot)
$$;

create or replace function private.sweep_read_rsu_release_manifest(p_tenant uuid, p_manifest uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.sweep_rsu_release_review_role(p_tenant);
  v_report jsonb;
begin
  if v_role is null then return null; end if;
  select jsonb_build_object(
    'manifestId', manifest.id, 'snapshotId', manifest.snapshot_id, 'role', v_role,
    'openedOn', to_char(manifest.opened_on, 'YYYY-MM-DD'), 'closedOn', to_char(manifest.closed_on, 'YYYY-MM-DD'),
    'populationVersion', manifest.population_version, 'expiresAt',
      case when release.manifest_id = manifest.id then private.sweep_rsu_aggregate_deadline(release.released_at, manifest.expires_at)
        else manifest.expires_at end,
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
  where manifest.tenant_id = p_tenant and manifest.id = p_manifest
    and not private.sweep_rsu_aggregate_is_expired(manifest.tenant_id, manifest.snapshot_id);
  if not found then return null; end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, auth.uid(), 'RSU_REPORT_RELEASE_MANIFEST_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_release_manifest', p_manifest::text);
  return v_report;
end;
$$;

create or replace function private.sweep_decide_rsu_report_distribution(p_tenant uuid, p_manifest uuid, p_decision text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
begin
  if v_actor is null or coalesce(p_decision, '') not in ('APPROVE', 'REQUEST_CHANGES') then return 'unavailable'; end if;
  select reviewer.review_role into v_role from private.sweep_rsu_report_reviewers as reviewer
  join public.sweep_memberships as member using (tenant_id, user_id)
  join public.sweep_tenants as tenant on tenant.id = reviewer.tenant_id and tenant.is_active
  join private.sweep_rsu_release_manifests as manifest on manifest.tenant_id = reviewer.tenant_id and manifest.id = p_manifest
  where reviewer.tenant_id = p_tenant and reviewer.user_id = v_actor and member.is_active
    and reviewer.review_role in ('PRIVACY_LEAD', 'METHODS_REVIEWER')
    and not private.sweep_rsu_aggregate_is_expired(manifest.tenant_id, manifest.snapshot_id)
  for share of reviewer, member, tenant, manifest;
  if not found then return 'unavailable'; end if;

  insert into private.sweep_rsu_release_manifest_decisions (tenant_id, manifest_id, reviewer_id, review_role, decision)
  values (p_tenant, p_manifest, v_actor, v_role, p_decision) on conflict do nothing;
  if not found then
    if exists (select 1 from private.sweep_rsu_release_manifest_decisions where tenant_id = p_tenant and manifest_id = p_manifest
      and reviewer_id = v_actor and review_role = v_role and decision = p_decision) then return 'already_decided'; end if;
    return 'conflict';
  end if;
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (p_tenant, v_actor, 'RSU_REPORT_DISTRIBUTION_DECIDED', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_release_manifest',
    p_manifest::text, jsonb_build_object('reviewRole', v_role, 'decision', p_decision));
  return 'decided';
end;
$$;
