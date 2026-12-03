-- The manifest freezes release scope, audience and findings before the three release decisions.
create table private.sweep_rsu_release_manifests (
  tenant_id uuid not null,
  id uuid not null,
  snapshot_id uuid not null,
  opened_on date not null check (isfinite(opened_on)),
  closed_on date not null check (isfinite(closed_on) and closed_on > opened_on),
  population_version text not null check (private.sweep_rsu_report_code(to_jsonb(population_version))),
  expires_at timestamptz not null check (isfinite(expires_at)),
  audience jsonb not null check (jsonb_typeof(audience) = 'object' and audience <> '{}'::jsonb),
  findings jsonb not null check (jsonb_typeof(findings) = 'array'),
  primary key (tenant_id, id),
  unique (tenant_id, snapshot_id, id),
  foreign key (tenant_id, snapshot_id) references private.sweep_rsu_report_signoffs (tenant_id, snapshot_id)
);

create table private.sweep_rsu_release_manifest_decisions (
  tenant_id uuid not null,
  manifest_id uuid not null,
  reviewer_id uuid not null,
  review_role text not null check (review_role in ('PRIVACY_LEAD', 'METHODS_REVIEWER')),
  decision text not null check (decision in ('APPROVE', 'REQUEST_CHANGES')),
  decided_at timestamptz not null default now(),
  primary key (tenant_id, manifest_id, review_role),
  unique (tenant_id, manifest_id, reviewer_id),
  foreign key (tenant_id, manifest_id) references private.sweep_rsu_release_manifests (tenant_id, id) on delete cascade
);

create table private.sweep_rsu_report_distributions (
  tenant_id uuid not null,
  snapshot_id uuid not null,
  manifest_id uuid not null,
  released_by uuid not null,
  released_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  primary key (tenant_id, snapshot_id),
  foreign key (tenant_id, snapshot_id, manifest_id) references private.sweep_rsu_release_manifests (tenant_id, snapshot_id, id)
);

alter table private.sweep_rsu_release_manifests enable row level security;
alter table private.sweep_rsu_release_manifests force row level security;
alter table private.sweep_rsu_release_manifest_decisions enable row level security;
alter table private.sweep_rsu_release_manifest_decisions force row level security;
alter table private.sweep_rsu_report_distributions enable row level security;
alter table private.sweep_rsu_report_distributions force row level security;
revoke all on private.sweep_rsu_release_manifests, private.sweep_rsu_release_manifest_decisions, private.sweep_rsu_report_distributions
  from public, anon, authenticated, service_role;

create trigger sweep_rsu_release_manifest_immutable before update on private.sweep_rsu_release_manifests
  for each row execute function private.sweep_reject_immutable_row();
create trigger sweep_rsu_release_manifest_decision_immutable before update on private.sweep_rsu_release_manifest_decisions
  for each row execute function private.sweep_reject_immutable_row();

-- Use safe, visible cells from the exact aggregate approved by the sponsor. A selector cannot supply
-- its own count, calculated value, unit, or population identity.
create function private.sweep_rsu_distribution_findings(p_body jsonb, p_findings jsonb)
returns table (finding_code text, group_label text, evidence text, method_note text, population_code text,
  valid_submissions bigint, measure_code text, measure_version text, measure_value double precision)
language sql stable security invoker set search_path = '' as $$
  select selector.value ->> 'findingCode', selector.value ->> 'groupLabel', selector.value ->> 'evidence',
    selector.value ->> 'methodNote',
    encode(sha256(convert_to((cell.value - 'counts')::text, 'UTF8')), 'hex'),
    valid.base, metric.value ->> 'metricCode', selector.value ->> 'categoryCode',
    ((cell.value -> 'counts' -> (category.position::integer - 1))::text::numeric * 100 / valid.base)::double precision
  from jsonb_array_elements(p_findings) as selector(value)
  cross join jsonb_array_elements(p_body -> 'metricDistributions') as metric(value)
  cross join lateral jsonb_array_elements_text(metric.value -> 'categoryCodes') with ordinality as category(code, position)
  cross join lateral jsonb_array_elements(metric.value -> 'cells') as cell(value)
  cross join lateral (select sum(count.value::text::bigint)::bigint as base
    from jsonb_array_elements(case when jsonb_typeof(cell.value -> 'counts') = 'array' then cell.value -> 'counts' else '[]'::jsonb end) as count(value)
  ) as valid
  where jsonb_typeof(selector.value) = 'object'
    and selector.value - array['findingCode','metricCode','categoryCode','scope','groupLabel','evidence','methodNote'] = '{}'::jsonb
    and private.sweep_rsu_report_code(selector.value -> 'findingCode')
    and length(btrim(selector.value ->> 'groupLabel')) between 1 and 300
    and length(btrim(selector.value ->> 'evidence')) between 1 and 1000
    and length(btrim(selector.value ->> 'methodNote')) between 1 and 2000
    and jsonb_typeof(selector.value -> 'groupLabel') = 'string'
    and jsonb_typeof(selector.value -> 'evidence') = 'string'
    and jsonb_typeof(selector.value -> 'methodNote') = 'string'
    and metric.value -> 'metricCode' = selector.value -> 'metricCode'
    and category.code = selector.value ->> 'categoryCode'
    and cell.value - 'counts' = selector.value -> 'scope'
    and valid.base between 15 and 9007199254740991
$$;

create function private.sweep_decide_rsu_report_distribution(p_tenant uuid, p_manifest uuid, p_decision text)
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
  for share of reviewer, member, tenant;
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

create function private.sweep_publish_rsu_report_distribution(p_tenant uuid, p_manifest uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_manifest private.sweep_rsu_release_manifests%rowtype;
  v_body jsonb;
  v_count integer;
  v_existing uuid;
begin
  if v_actor is null then return 'unavailable'; end if;
  perform 1 from private.sweep_rsu_report_reviewers as reviewer join public.sweep_memberships as member using (tenant_id, user_id)
  join public.sweep_tenants as tenant on tenant.id = reviewer.tenant_id and tenant.is_active
  where reviewer.tenant_id = p_tenant and reviewer.user_id = v_actor and member.is_active and reviewer.review_role = 'VICE_CHANCELLOR'
  for share of reviewer, member, tenant;
  if not found then return 'unavailable'; end if;

  select * into v_manifest from private.sweep_rsu_release_manifests where tenant_id = p_tenant and id = p_manifest;
  if not found then return 'unavailable'; end if;
  perform 1 from private.sweep_rsu_report_signoffs where tenant_id = p_tenant and snapshot_id = v_manifest.snapshot_id for no key update;
  if not found then return 'unavailable'; end if;
  select manifest_id into v_existing from private.sweep_rsu_report_distributions
  where tenant_id = p_tenant and snapshot_id = v_manifest.snapshot_id;
  if found then
    if v_existing = p_manifest then return 'already_released'; end if;
    return 'conflict';
  end if;

  perform 1 from private.sweep_rsu_release_manifest_decisions as decision
  join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id = decision.tenant_id
    and reviewer.user_id = decision.reviewer_id and reviewer.review_role = decision.review_role
  join public.sweep_memberships as member on member.tenant_id = reviewer.tenant_id and member.user_id = reviewer.user_id and member.is_active
  where decision.tenant_id = p_tenant and decision.manifest_id = p_manifest and decision.decision = 'APPROVE'
  order by decision.review_role for share of reviewer, member;
  get diagnostics v_count = row_count;
  if v_count <> 2 then return 'review_pending'; end if;

  if v_manifest.expires_at <= statement_timestamp()
    or v_manifest.closed_on > (statement_timestamp() at time zone 'Africa/Lagos')::date
    or exists (select 1 from jsonb_each(v_manifest.audience) as entry(id, grant_value)
      where id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or jsonb_typeof(grant_value) <> 'boolean') then
    return 'invalid_manifest';
  end if;
  perform 1 from jsonb_each(v_manifest.audience) as entry(id, grant_value)
  join public.sweep_memberships as member on member.tenant_id = p_tenant and member.user_id = entry.id::uuid and member.is_active
  order by member.user_id for share of member;
  get diagnostics v_count = row_count;
  if v_count <> (select count(*) from jsonb_each(v_manifest.audience)) then return 'audience_unavailable'; end if;

  select body into v_body from private.sweep_rsu_report_candidates where tenant_id = p_tenant and id = v_manifest.snapshot_id;
  select count(distinct finding_code) into v_count from private.sweep_rsu_distribution_findings(v_body, v_manifest.findings);
  if v_count <> jsonb_array_length(v_manifest.findings) then return 'invalid_findings'; end if;

  insert into private.sweep_rsu_report_distributions (tenant_id, snapshot_id, manifest_id, released_by)
  values (p_tenant, v_manifest.snapshot_id, p_manifest, v_actor);
  insert into private.sweep_rsu_release_waves (tenant_id, snapshot_id, opened_on, closed_on, population_version)
  values (p_tenant, v_manifest.snapshot_id, v_manifest.opened_on, v_manifest.closed_on, v_manifest.population_version);
  insert into private.sweep_rsu_report_release_audience (tenant_id, snapshot_id, user_id, can_plan_actions)
  select p_tenant, v_manifest.snapshot_id, id::uuid, grant_value::text::boolean from jsonb_each(v_manifest.audience) as entry(id, grant_value);
  insert into private.sweep_rsu_released_findings (tenant_id, snapshot_id, finding_code, affected_group, evidence_reference,
    method_note, population_code, valid_submissions, measure_code, measure_version, measure_unit, baseline_value)
  select p_tenant, v_manifest.snapshot_id, finding_code, group_label, evidence, method_note, population_code,
    valid_submissions, measure_code, measure_version, 'percent', measure_value
  from private.sweep_rsu_distribution_findings(v_body, v_manifest.findings);

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_REPORT_DISTRIBUTED', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate', v_manifest.snapshot_id::text);
  return 'released';
end;
$$;

create function private.sweep_read_rsu_distributed_report(p_tenant uuid, p_snapshot uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_report jsonb;
begin
  if v_actor is null then return null; end if;
  select jsonb_build_object('snapshotId', candidate.id, 'reviewRevision', candidate.review_revision,
    'campaignId', candidate.campaign_id, 'noticeVersion', candidate.notice_version,
    'questionnaireVersion', candidate.questionnaire_version, 'policyVersion', candidate.policy_version,
    'releasedAt', distribution.released_at, 'body', candidate.body) into v_report
  from private.sweep_rsu_report_distributions as distribution
  join private.sweep_rsu_release_manifests as manifest on manifest.tenant_id = distribution.tenant_id and manifest.id = distribution.manifest_id
  join private.sweep_rsu_report_candidates as candidate on candidate.tenant_id = distribution.tenant_id and candidate.id = distribution.snapshot_id
  join private.sweep_rsu_report_release_audience as audience on audience.tenant_id = distribution.tenant_id
    and audience.snapshot_id = distribution.snapshot_id and audience.user_id = v_actor
  join public.sweep_memberships as member on member.tenant_id = audience.tenant_id and member.user_id = audience.user_id and member.is_active
  join public.sweep_tenants as tenant on tenant.id = distribution.tenant_id and tenant.is_active
  where distribution.tenant_id = p_tenant and distribution.snapshot_id = p_snapshot and distribution.withdrawn_at is null
    and manifest.expires_at > statement_timestamp();
  if not found then return null; end if;
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_DISTRIBUTED_REPORT_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate', p_snapshot::text);
  return v_report;
end;
$$;

create function private.sweep_withdraw_rsu_report_distribution(p_tenant uuid, p_snapshot uuid)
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
  delete from private.sweep_rsu_report_release_audience where tenant_id = p_tenant and snapshot_id = p_snapshot;
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_REPORT_DISTRIBUTION_WITHDRAWN', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate', p_snapshot::text);
  return 'withdrawn';
end;
$$;

revoke all on function private.sweep_rsu_distribution_findings(jsonb,jsonb), private.sweep_decide_rsu_report_distribution(uuid,uuid,text),
  private.sweep_publish_rsu_report_distribution(uuid,uuid), private.sweep_read_rsu_distributed_report(uuid,uuid),
  private.sweep_withdraw_rsu_report_distribution(uuid,uuid) from public, anon, authenticated, service_role;
