-- Use the same scope identity as the released finding, and only the bases
-- already approved in its immutable snapshot.
create function private.sweep_rsu_follow_up_submission_context(
  p_body jsonb, p_population text, p_measure text, p_valid bigint, p_policy jsonb
)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select case
    when total.count - p_valid = 0 or total.count - p_valid >= threshold.minimum then
      jsonb_build_object('submissions', total.count, 'outsideValidBase', total.count - p_valid)
    end
  from jsonb_array_elements(p_body -> 'submissionCounts') as submission(cell)
  cross join lateral (select submission.cell - 'validSubmissions' as dimensions,
    case when private.sweep_rsu_report_count(submission.cell -> 'validSubmissions') then
      (submission.cell ->> 'validSubmissions')::bigint end as count) as total
  cross join lateral (select case when private.sweep_rsu_report_count(p_policy -> 'minimumValidSubmissions') then
    (p_policy ->> 'minimumValidSubmissions')::bigint else 15 end as minimum) as threshold
  where encode(sha256(convert_to(total.dimensions::text, 'UTF8')), 'hex') = p_population
    and exists (
      select 1 from jsonb_array_elements(p_body -> 'metricCounts') as metric(report)
      cross join lateral jsonb_array_elements(metric.report -> 'cells') as measure(cell)
      where metric.report ->> 'metricCode' = p_measure and measure.cell - 'validSubmissions' = total.dimensions
        and measure.cell -> 'validSubmissions' = to_jsonb(p_valid)
    )
$$;

revoke all on function private.sweep_rsu_follow_up_submission_context(jsonb,text,text,bigint,jsonb)
  from public, anon, authenticated, service_role;

create or replace function private.sweep_comparable_rsu_action_pair(
  p_tenant uuid, p_action uuid, p_follow_up_snapshot uuid, p_follow_up_finding text
)
returns table (baseline_snapshot_id uuid, baseline_finding_code text, outcome jsonb)
language sql stable security invoker set search_path = '' as $$
  select baseline.snapshot_id, baseline.finding_code, jsonb_build_object(
    'actionId', plan.id, 'measureCode', baseline.measure_code, 'measureVersion', baseline.measure_version,
    'unit', baseline.measure_unit, 'targetValue', plan.target_value, 'difference', comparison.difference,
    'baseline', jsonb_build_object(
      'reportReleaseId', baseline.snapshot_id, 'findingId', baseline.finding_code,
      'campaignId', baseline_report.campaign_id, 'value', baseline.baseline_value, 'validSubmissions', baseline.valid_submissions,
      'submissionContext', private.sweep_rsu_follow_up_submission_context(baseline_report.body,
        baseline.population_code, baseline.measure_code, baseline.valid_submissions, baseline_source.policy)
    ),
    'followUp', jsonb_build_object(
      'reportReleaseId', follow_up.snapshot_id, 'findingId', follow_up.finding_code,
      'campaignId', follow_up_report.campaign_id, 'value', follow_up.baseline_value, 'validSubmissions', follow_up.valid_submissions,
      'submissionContext', private.sweep_rsu_follow_up_submission_context(follow_up_report.body,
        follow_up.population_code, follow_up.measure_code, follow_up.valid_submissions, follow_up_source.policy)
    ),
    'delivery', jsonb_build_object('completedOn', to_char(delivery.completed_at at time zone 'Africa/Lagos', 'YYYY-MM-DD'),
      'recordedMilestones', (select count(*) from private.sweep_rsu_action_milestone_completions as milestone
        where milestone.tenant_id = plan.tenant_id and milestone.action_id = plan.id)),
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
  left join private.sweep_rsu_closed_wave_sources as baseline_source
    on baseline_source.tenant_id = plan.tenant_id and baseline_source.snapshot_id = baseline.snapshot_id
  left join private.sweep_rsu_closed_wave_sources as follow_up_source
    on follow_up_source.tenant_id = plan.tenant_id and follow_up_source.snapshot_id = follow_up.snapshot_id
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
    and not exists (
      select 1 from private.sweep_rsu_follow_up_campaigns as link
      where link.tenant_id=plan.tenant_id and link.published_campaign_id=follow_up_report.campaign_id
        and link.action_id<>plan.id
    )
    and abs(comparison.difference) <= '1.7976931348623157e308'::numeric
$$;
