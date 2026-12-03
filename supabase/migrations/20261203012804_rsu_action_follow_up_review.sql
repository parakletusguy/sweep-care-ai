-- The release writer supplies actual collection dates and the approved population version.
create table private.sweep_rsu_release_waves (
  tenant_id uuid not null,
  snapshot_id uuid not null,
  opened_on date not null check (isfinite(opened_on)),
  closed_on date not null check (isfinite(closed_on) and closed_on > opened_on),
  population_version text not null check (private.sweep_rsu_report_code(to_jsonb(population_version))),
  primary key (tenant_id, snapshot_id),
  foreign key (tenant_id, snapshot_id) references private.sweep_rsu_report_signoffs (tenant_id, snapshot_id)
);
alter table private.sweep_rsu_released_findings add column population_code text
  check (population_code is null or private.sweep_rsu_report_code(to_jsonb(population_code)));

create table private.sweep_rsu_action_comparisons (
  tenant_id uuid not null,
  id uuid not null,
  action_id uuid not null,
  baseline_snapshot_id uuid not null,
  baseline_finding_code text not null,
  follow_up_snapshot_id uuid not null,
  follow_up_finding_code text not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id),
  foreign key (tenant_id, action_id) references private.sweep_rsu_action_plans (tenant_id, id) on delete cascade,
  foreign key (tenant_id, baseline_snapshot_id, baseline_finding_code)
    references private.sweep_rsu_released_findings (tenant_id, snapshot_id, finding_code),
  foreign key (tenant_id, follow_up_snapshot_id, follow_up_finding_code)
    references private.sweep_rsu_released_findings (tenant_id, snapshot_id, finding_code),
  check (baseline_snapshot_id <> follow_up_snapshot_id)
);
create index sweep_rsu_action_comparisons_action_idx on private.sweep_rsu_action_comparisons (tenant_id, action_id);
create index sweep_rsu_action_comparisons_baseline_idx
  on private.sweep_rsu_action_comparisons (tenant_id, baseline_snapshot_id, baseline_finding_code);
create index sweep_rsu_action_comparisons_follow_up_idx
  on private.sweep_rsu_action_comparisons (tenant_id, follow_up_snapshot_id, follow_up_finding_code);

create table private.sweep_rsu_action_comparison_decisions (
  tenant_id uuid not null,
  comparison_id uuid not null,
  review_role text not null check (review_role in ('PRIVACY_LEAD', 'METHODS_REVIEWER')),
  reviewer_id uuid not null,
  decision text not null check (decision in ('APPROVE', 'REQUEST_CHANGES')),
  decided_at timestamptz not null default now(),
  primary key (tenant_id, comparison_id, review_role),
  unique (tenant_id, comparison_id, reviewer_id),
  foreign key (tenant_id, comparison_id) references private.sweep_rsu_action_comparisons (tenant_id, id) on delete cascade
);

alter table private.sweep_rsu_release_waves enable row level security;
alter table private.sweep_rsu_release_waves force row level security;
alter table private.sweep_rsu_action_comparisons enable row level security;
alter table private.sweep_rsu_action_comparisons force row level security;
alter table private.sweep_rsu_action_comparison_decisions enable row level security;
alter table private.sweep_rsu_action_comparison_decisions force row level security;
revoke all on private.sweep_rsu_release_waves, private.sweep_rsu_action_comparisons,
  private.sweep_rsu_action_comparison_decisions from public, anon, authenticated, service_role;

create trigger sweep_rsu_release_wave_immutable before update on private.sweep_rsu_release_waves
  for each row execute function private.sweep_reject_immutable_row();
create trigger sweep_rsu_action_comparison_immutable before update on private.sweep_rsu_action_comparisons
  for each row execute function private.sweep_reject_immutable_row();
create trigger sweep_rsu_action_comparison_decision_immutable before update on private.sweep_rsu_action_comparison_decisions
  for each row execute function private.sweep_reject_immutable_row();

-- Used internally by the review and outcome transactions. It reads only released aggregates.
create function private.sweep_comparable_rsu_action_pair(
  p_tenant uuid, p_action uuid, p_follow_up_snapshot uuid, p_follow_up_finding text
)
returns table (baseline_snapshot_id uuid, baseline_finding_code text, outcome jsonb)
language sql stable security invoker set search_path = '' as $$
  select baseline.snapshot_id, baseline.finding_code, jsonb_build_object(
    'actionId', plan.id, 'measureCode', baseline.measure_code, 'measureVersion', baseline.measure_version,
    'unit', baseline.measure_unit, 'targetValue', plan.target_value, 'difference', comparison.difference,
    'baseline', jsonb_build_object(
      'reportReleaseId', baseline.snapshot_id, 'findingId', baseline.finding_code,
      'campaignId', baseline_report.campaign_id, 'value', baseline.baseline_value, 'validSubmissions', baseline.valid_submissions
    ),
    'followUp', jsonb_build_object(
      'reportReleaseId', follow_up.snapshot_id, 'findingId', follow_up.finding_code,
      'campaignId', follow_up_report.campaign_id, 'value', follow_up.baseline_value, 'validSubmissions', follow_up.valid_submissions
    ),
    'interpretation', 'Observed difference between survey waves. Staff participation and other circumstances may vary between waves.'
  )
  from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_action_delivery as delivery on delivery.tenant_id = plan.tenant_id and delivery.action_id = plan.id
  join private.sweep_rsu_released_findings as baseline on baseline.tenant_id = plan.tenant_id
    and baseline.snapshot_id = plan.snapshot_id and baseline.finding_code = plan.finding_code
  join private.sweep_rsu_release_waves as baseline_wave
    on baseline_wave.tenant_id = plan.tenant_id and baseline_wave.snapshot_id = baseline.snapshot_id
  join private.sweep_rsu_report_candidates as baseline_report
    on baseline_report.tenant_id = plan.tenant_id and baseline_report.id = baseline.snapshot_id
  join private.sweep_rsu_released_findings as follow_up
    on follow_up.tenant_id = plan.tenant_id and follow_up.snapshot_id = p_follow_up_snapshot and follow_up.finding_code = p_follow_up_finding
  join private.sweep_rsu_release_waves as follow_up_wave
    on follow_up_wave.tenant_id = plan.tenant_id and follow_up_wave.snapshot_id = follow_up.snapshot_id
  join private.sweep_rsu_report_candidates as follow_up_report
    on follow_up_report.tenant_id = plan.tenant_id and follow_up_report.id = follow_up.snapshot_id
  cross join lateral (select follow_up.baseline_value::numeric - baseline.baseline_value::numeric as difference) as comparison
  where plan.tenant_id = p_tenant and plan.id = p_action and delivery.completed_at is not null
    and baseline.snapshot_id <> follow_up.snapshot_id and baseline_report.campaign_id <> follow_up_report.campaign_id
    and baseline_wave.closed_on <= (delivery.started_at at time zone 'Africa/Lagos')::date
    and (delivery.completed_at at time zone 'Africa/Lagos')::date < follow_up_wave.opened_on
    and follow_up_wave.closed_on <= (statement_timestamp() at time zone 'Africa/Lagos')::date
    and baseline.population_code = follow_up.population_code and baseline_wave.population_version = follow_up_wave.population_version
    and baseline_report.questionnaire_version = follow_up_report.questionnaire_version
    and baseline_report.policy_version = follow_up_report.policy_version
    and (baseline.measure_code, baseline.measure_version, baseline.measure_unit) =
      (follow_up.measure_code, follow_up.measure_version, follow_up.measure_unit)
    and abs(comparison.difference) <= '1.7976931348623157e308'::numeric
$$;

create function private.sweep_decide_rsu_action_follow_up(
  p_tenant uuid, p_comparison uuid, p_action uuid, p_follow_up_snapshot uuid, p_follow_up_finding text, p_decision text
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_baseline_snapshot uuid;
  v_baseline_finding text;
begin
  if v_actor is null or p_comparison is null or coalesce(p_decision, '') not in ('APPROVE', 'REQUEST_CHANGES') then
    return 'unavailable';
  end if;

  select reviewer.review_role into v_role
  from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id = plan.tenant_id
    and reviewer.user_id = v_actor and reviewer.review_role in ('PRIVACY_LEAD', 'METHODS_REVIEWER')
  join public.sweep_memberships as member on member.tenant_id = reviewer.tenant_id and member.user_id = reviewer.user_id
  join public.sweep_tenants as tenant on tenant.id = plan.tenant_id and tenant.is_active
  join private.sweep_rsu_report_release_audience as baseline_audience on baseline_audience.tenant_id = plan.tenant_id
    and baseline_audience.snapshot_id = plan.snapshot_id and baseline_audience.user_id = v_actor
  join private.sweep_rsu_report_release_audience as follow_up_audience on follow_up_audience.tenant_id = plan.tenant_id
    and follow_up_audience.snapshot_id = p_follow_up_snapshot and follow_up_audience.user_id = v_actor
  where plan.tenant_id = p_tenant and plan.id = p_action and member.is_active
  for share of reviewer, member, tenant, baseline_audience, follow_up_audience;
  if not found then return 'unavailable'; end if;

  select baseline_snapshot_id, baseline_finding_code into v_baseline_snapshot, v_baseline_finding
  from private.sweep_comparable_rsu_action_pair(p_tenant, p_action, p_follow_up_snapshot, p_follow_up_finding);
  if not found then return 'pair_unavailable'; end if;

  insert into private.sweep_rsu_action_comparisons (
    tenant_id, id, action_id, baseline_snapshot_id, baseline_finding_code, follow_up_snapshot_id, follow_up_finding_code
  ) values (p_tenant, p_comparison, p_action, v_baseline_snapshot, v_baseline_finding, p_follow_up_snapshot, p_follow_up_finding)
  on conflict (tenant_id, id) do nothing;
  if not found and not exists (
    select 1 from private.sweep_rsu_action_comparisons where tenant_id = p_tenant and id = p_comparison
      and action_id = p_action and baseline_snapshot_id = v_baseline_snapshot and baseline_finding_code = v_baseline_finding
      and follow_up_snapshot_id = p_follow_up_snapshot and follow_up_finding_code = p_follow_up_finding
  ) then return 'conflict'; end if;

  insert into private.sweep_rsu_action_comparison_decisions (tenant_id, comparison_id, review_role, reviewer_id, decision)
  values (p_tenant, p_comparison, v_role, v_actor, p_decision) on conflict do nothing;
  if not found then
    if exists (select 1 from private.sweep_rsu_action_comparison_decisions where tenant_id = p_tenant
      and comparison_id = p_comparison and review_role = v_role and reviewer_id = v_actor and decision = p_decision) then
      return 'already_decided';
    end if;
    return 'conflict';
  end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (p_tenant, v_actor, 'RSU_ACTION_COMPARISON_DECIDED', 'CLASS_B_ORGANIZATIONAL', 'rsu_action_comparison',
    p_comparison::text, jsonb_build_object('reviewRole', v_role, 'decision', p_decision));
  return 'decided';
end;
$$;

create function private.sweep_read_rsu_action_outcome(p_tenant uuid, p_comparison uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_outcome jsonb;
begin
  if v_actor is null then return null; end if;

  select pair.outcome || jsonb_build_object('comparisonReviewId', comparison.id) into v_outcome
  from private.sweep_rsu_action_comparisons as comparison
  join private.sweep_rsu_action_plans as plan on plan.tenant_id = comparison.tenant_id and plan.id = comparison.action_id
  join public.sweep_tenants as tenant on tenant.id = plan.tenant_id and tenant.is_active
  join public.sweep_memberships as member on member.tenant_id = plan.tenant_id and member.user_id = v_actor and member.is_active
  join private.sweep_rsu_report_release_audience as baseline_audience on baseline_audience.tenant_id = plan.tenant_id
    and baseline_audience.snapshot_id = comparison.baseline_snapshot_id and baseline_audience.user_id = v_actor
  join private.sweep_rsu_report_release_audience as follow_up_audience on follow_up_audience.tenant_id = plan.tenant_id
    and follow_up_audience.snapshot_id = comparison.follow_up_snapshot_id and follow_up_audience.user_id = v_actor
  cross join lateral private.sweep_comparable_rsu_action_pair(
    comparison.tenant_id, comparison.action_id, comparison.follow_up_snapshot_id, comparison.follow_up_finding_code
  ) as pair
  where comparison.tenant_id = p_tenant and comparison.id = p_comparison
    and pair.baseline_snapshot_id = comparison.baseline_snapshot_id and pair.baseline_finding_code = comparison.baseline_finding_code
    and (plan.owner_id = v_actor or (plan.created_by = v_actor and baseline_audience.can_plan_actions) or exists (
      select 1 from private.sweep_rsu_report_reviewers as reviewer where reviewer.tenant_id = plan.tenant_id
        and reviewer.user_id = v_actor and reviewer.review_role in ('VICE_CHANCELLOR', 'PRIVACY_LEAD', 'METHODS_REVIEWER')
    ))
    and (select count(*) = 2 from private.sweep_rsu_action_comparison_decisions as decision
      join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id = decision.tenant_id
        and reviewer.user_id = decision.reviewer_id and reviewer.review_role = decision.review_role
      join public.sweep_memberships as reviewer_member on reviewer_member.tenant_id = reviewer.tenant_id
        and reviewer_member.user_id = reviewer.user_id and reviewer_member.is_active
      join private.sweep_rsu_report_release_audience as reviewer_baseline on reviewer_baseline.tenant_id = reviewer.tenant_id
        and reviewer_baseline.snapshot_id = comparison.baseline_snapshot_id and reviewer_baseline.user_id = reviewer.user_id
      join private.sweep_rsu_report_release_audience as reviewer_follow_up on reviewer_follow_up.tenant_id = reviewer.tenant_id
        and reviewer_follow_up.snapshot_id = comparison.follow_up_snapshot_id and reviewer_follow_up.user_id = reviewer.user_id
      where decision.tenant_id = comparison.tenant_id and decision.comparison_id = comparison.id and decision.decision = 'APPROVE');

  if not found then return null; end if;
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_ACTION_OUTCOME_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_action_comparison', p_comparison::text);
  return v_outcome;
end;
$$;

revoke all on function private.sweep_comparable_rsu_action_pair(uuid, uuid, uuid, text),
  private.sweep_decide_rsu_action_follow_up(uuid, uuid, uuid, uuid, text, text),
  private.sweep_read_rsu_action_outcome(uuid, uuid) from public, anon, authenticated, service_role;
