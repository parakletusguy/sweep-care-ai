alter table private.sweep_rsu_action_comparisons alter column created_at set default clock_timestamp();

create function private.sweep_rsu_follow_up_access(p_tenant uuid, p_action uuid)
returns table (baseline_snapshot uuid, review_role text, completed_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select plan.snapshot_id,
    case when reviewer.review_role in ('PRIVACY_LEAD', 'METHODS_REVIEWER') then reviewer.review_role end,
    delivery.completed_at
  from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_action_delivery as delivery on delivery.tenant_id = plan.tenant_id and delivery.action_id = plan.id
  join private.sweep_rsu_report_release_audience as audience on audience.tenant_id = plan.tenant_id
    and audience.snapshot_id = plan.snapshot_id and audience.user_id = (select auth.uid())
  join public.sweep_memberships as member on member.tenant_id = audience.tenant_id and member.user_id = audience.user_id and member.is_active
  join public.sweep_tenants as tenant on tenant.id = plan.tenant_id and tenant.is_active
  left join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id = audience.tenant_id and reviewer.user_id = audience.user_id
  where plan.tenant_id = p_tenant and plan.id = p_action and delivery.completed_at is not null
    and (plan.owner_id = audience.user_id or (plan.created_by = audience.user_id and audience.can_plan_actions)
      or reviewer.review_role in ('VICE_CHANCELLOR', 'PRIVACY_LEAD', 'METHODS_REVIEWER'))
$$;

create function private.sweep_rsu_follow_up_decisions(p_tenant uuid, p_comparison uuid)
returns table (review_role text, decision text, current_assignment boolean)
language sql stable security invoker set search_path = '' as $$
  select recorded.review_role, recorded.decision, reviewer.user_id is not null and member.is_active is true
    and baseline.user_id is not null and follow_up.user_id is not null
  from private.sweep_rsu_action_comparisons as comparison
  join private.sweep_rsu_action_comparison_decisions as recorded on recorded.tenant_id = comparison.tenant_id
    and recorded.comparison_id = comparison.id
  left join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id = recorded.tenant_id
    and reviewer.user_id = recorded.reviewer_id and reviewer.review_role = recorded.review_role
  left join public.sweep_memberships as member on member.tenant_id = recorded.tenant_id and member.user_id = recorded.reviewer_id
  left join private.sweep_rsu_report_release_audience as baseline on baseline.tenant_id = recorded.tenant_id
    and baseline.snapshot_id = comparison.baseline_snapshot_id and baseline.user_id = recorded.reviewer_id
  left join private.sweep_rsu_report_release_audience as follow_up on follow_up.tenant_id = recorded.tenant_id
    and follow_up.snapshot_id = comparison.follow_up_snapshot_id and follow_up.user_id = recorded.reviewer_id
  where comparison.tenant_id = p_tenant and comparison.id = p_comparison
$$;

create function private.sweep_list_rsu_follow_up_reviews(p_tenant uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('actionId', plan.id, 'group', finding.affected_group,
    'measure', finding.measure_code, 'completedAt', access.completed_at) order by access.completed_at desc, plan.id), '[]'::jsonb)
  from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_released_findings as finding using (tenant_id, snapshot_id, finding_code)
  cross join lateral private.sweep_rsu_follow_up_access(plan.tenant_id, plan.id) as access
  where plan.tenant_id = p_tenant and access.review_role is not null
$$;

create function private.sweep_read_rsu_follow_up_workspace(p_tenant uuid, p_action uuid, p_snapshot uuid, p_finding text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_access record;
  v_choices jsonb := '[]'::jsonb;
  v_approved jsonb;
  v_review jsonb;
  v_preview jsonb;
  v_comparison uuid;
begin
  if v_actor is null then return null; end if;
  select * into v_access from private.sweep_rsu_follow_up_access(p_tenant, p_action);
  if not found then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', comparison.id, 'closedOn', to_char(wave.closed_on, 'YYYY-MM-DD'))
    order by wave.closed_on desc, comparison.created_at desc, comparison.id), '[]'::jsonb) into v_approved
  from private.sweep_rsu_action_comparisons as comparison
  join private.sweep_rsu_report_release_audience as audience on audience.tenant_id = comparison.tenant_id
    and audience.snapshot_id = comparison.follow_up_snapshot_id and audience.user_id = v_actor
  join private.sweep_rsu_release_waves as wave on wave.tenant_id = comparison.tenant_id and wave.snapshot_id = comparison.follow_up_snapshot_id
  where comparison.tenant_id = p_tenant and comparison.action_id = p_action
    and comparison.baseline_snapshot_id = v_access.baseline_snapshot
    and (select count(*) = 2 from private.sweep_rsu_follow_up_decisions(p_tenant, comparison.id)
      where current_assignment and decision = 'APPROVE');

  if v_access.review_role is not null then
    select coalesce(jsonb_agg(jsonb_build_object('snapshotId', finding.snapshot_id, 'finding', finding.finding_code,
      'group', finding.affected_group, 'measure', finding.measure_code, 'closedOn', to_char(wave.closed_on, 'YYYY-MM-DD'))
      order by wave.closed_on desc, finding.snapshot_id, finding.finding_code), '[]'::jsonb) into v_choices
    from private.sweep_rsu_report_release_audience as audience
    join private.sweep_rsu_release_waves as wave using (tenant_id, snapshot_id)
    join private.sweep_rsu_released_findings as finding using (tenant_id, snapshot_id)
    cross join lateral private.sweep_comparable_rsu_action_pair(p_tenant, p_action, finding.snapshot_id, finding.finding_code) as pair
    where audience.tenant_id = p_tenant and audience.user_id = v_actor and audience.snapshot_id <> v_access.baseline_snapshot;

    if v_choices @> jsonb_build_array(jsonb_build_object('snapshotId', p_snapshot, 'finding', p_finding)) then
      select pair.outcome into v_preview from private.sweep_comparable_rsu_action_pair(p_tenant, p_action, p_snapshot, p_finding) as pair;
      select id into v_comparison from private.sweep_rsu_action_comparisons
      where tenant_id = p_tenant and action_id = p_action and baseline_snapshot_id = v_access.baseline_snapshot
        and follow_up_snapshot_id = p_snapshot and follow_up_finding_code = p_finding
      order by created_at desc, id desc limit 1;

      select jsonb_build_object('id', v_comparison, 'preview', v_preview, 'decisions', coalesce(jsonb_agg(jsonb_build_object(
        'role', review_role, 'decision', decision, 'current', current_assignment) order by review_role), '[]'::jsonb))
        into v_review from private.sweep_rsu_follow_up_decisions(p_tenant, v_comparison);

      insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
      values (p_tenant, v_actor, 'RSU_FOLLOW_UP_PAIR_REVIEWED', 'CLASS_B_ORGANIZATIONAL', 'rsu_action_plan', p_action::text,
        jsonb_build_object('followUpSnapshotId', p_snapshot, 'findingCode', p_finding));
    end if;
  end if;
  return jsonb_build_object('role', v_access.review_role, 'choices', v_choices, 'approved', v_approved, 'review', v_review);
end;
$$;

create function private.sweep_submit_rsu_follow_up_review(
  p_tenant uuid, p_action uuid, p_snapshot uuid, p_finding text, p_expected uuid, p_restart boolean, p_decision text
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_access record;
  v_comparison uuid;
begin
  select * into v_access from private.sweep_rsu_follow_up_access(p_tenant, p_action);
  if not found or v_access.review_role is null or not exists (
    select 1 from private.sweep_rsu_report_release_audience where tenant_id = p_tenant and snapshot_id = p_snapshot and user_id = v_actor
  ) then return 'unavailable'; end if;

  -- Both reviewers who opened the same pair before any decision share the first saved review.
  perform 1 from private.sweep_rsu_action_plans where tenant_id = p_tenant and id = p_action for no key update;
  if not found then return 'unavailable'; end if;
  select comparison.id into v_comparison from private.sweep_rsu_action_comparisons as comparison
  join private.sweep_rsu_action_plans as plan on plan.tenant_id = comparison.tenant_id and plan.id = comparison.action_id
  where comparison.tenant_id = p_tenant and comparison.action_id = p_action and comparison.baseline_snapshot_id = plan.snapshot_id
    and comparison.baseline_finding_code = plan.finding_code and comparison.follow_up_snapshot_id = p_snapshot
    and comparison.follow_up_finding_code = p_finding
  order by comparison.created_at desc, comparison.id desc limit 1;

  if p_expected is not null and p_expected is distinct from v_comparison then return 'conflict'; end if;
  if p_restart then
    if p_expected is null or not exists (
      select 1 from private.sweep_rsu_follow_up_decisions(p_tenant, v_comparison)
      where not current_assignment or decision = 'REQUEST_CHANGES'
    ) then return 'conflict'; end if;
    v_comparison := null;
  end if;

  return private.sweep_decide_rsu_action_follow_up(p_tenant, coalesce(v_comparison, gen_random_uuid()),
    p_action, p_snapshot, p_finding, p_decision);
end;
$$;

create function public.sweep_list_rsu_follow_up_reviews(p_tenant uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_list_rsu_follow_up_reviews(p_tenant)
$$;
create function public.sweep_read_rsu_follow_up_workspace(p_tenant uuid, p_action uuid, p_snapshot uuid default null, p_finding text default null)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_read_rsu_follow_up_workspace(p_tenant, p_action, p_snapshot, p_finding)
$$;
create function public.sweep_submit_rsu_follow_up_review(
  p_tenant uuid, p_action uuid, p_snapshot uuid, p_finding text, p_expected uuid, p_restart boolean, p_decision text
)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_submit_rsu_follow_up_review(p_tenant, p_action, p_snapshot, p_finding, p_expected, p_restart, p_decision)
$$;
create function public.sweep_read_rsu_action_outcome(p_tenant uuid, p_comparison uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_read_rsu_action_outcome(p_tenant, p_comparison)
$$;

revoke all on function private.sweep_rsu_follow_up_access(uuid,uuid), private.sweep_rsu_follow_up_decisions(uuid,uuid),
  private.sweep_list_rsu_follow_up_reviews(uuid), public.sweep_list_rsu_follow_up_reviews(uuid),
  private.sweep_read_rsu_follow_up_workspace(uuid,uuid,uuid,text), public.sweep_read_rsu_follow_up_workspace(uuid,uuid,uuid,text),
  private.sweep_submit_rsu_follow_up_review(uuid,uuid,uuid,text,uuid,boolean,text),
  public.sweep_submit_rsu_follow_up_review(uuid,uuid,uuid,text,uuid,boolean,text), public.sweep_read_rsu_action_outcome(uuid,uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_list_rsu_follow_up_reviews(uuid), public.sweep_list_rsu_follow_up_reviews(uuid),
  private.sweep_read_rsu_follow_up_workspace(uuid,uuid,uuid,text), public.sweep_read_rsu_follow_up_workspace(uuid,uuid,uuid,text),
  private.sweep_submit_rsu_follow_up_review(uuid,uuid,uuid,text,uuid,boolean,text), public.sweep_submit_rsu_follow_up_review(uuid,uuid,uuid,text,uuid,boolean,text),
  private.sweep_read_rsu_action_outcome(uuid,uuid), public.sweep_read_rsu_action_outcome(uuid,uuid) to authenticated;
