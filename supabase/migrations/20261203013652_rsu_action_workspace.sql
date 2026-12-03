create function private.sweep_list_rsu_action_workspace(p_tenant uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_actions jsonb;
  v_findings jsonb;
begin
  if v_actor is null or not exists (
    select 1 from public.sweep_memberships as member join public.sweep_tenants as tenant on tenant.id = member.tenant_id
    where member.tenant_id = p_tenant and member.user_id = v_actor and member.is_active and tenant.is_active
  ) then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', item.id, 'group', item.affected_group,
    'proposal', item.proposed_change, 'state', item.state) order by item.created_at desc, item.id), '[]'::jsonb) into v_actions
  from (
    select plan.id, finding.affected_group, plan.proposed_change, plan.created_at,
      case when delivery.completed_at is not null then 'COMPLETED' when delivery.started_at is not null then 'ACTIVE'
        when decision.decision = 'APPROVE' then 'APPROVED' when decision.decision = 'REQUEST_CHANGES' then 'CHANGES_REQUESTED'
        else 'DRAFT' end as state
    from private.sweep_rsu_action_plans as plan
    join private.sweep_rsu_report_release_audience as audience on audience.tenant_id = plan.tenant_id
      and audience.snapshot_id = plan.snapshot_id and audience.user_id = v_actor
    join private.sweep_rsu_released_findings as finding on finding.tenant_id = plan.tenant_id
      and finding.snapshot_id = plan.snapshot_id and finding.finding_code = plan.finding_code
    left join private.sweep_rsu_action_sponsor_decisions as decision on decision.tenant_id = plan.tenant_id and decision.action_id = plan.id
    left join private.sweep_rsu_action_delivery as delivery on delivery.tenant_id = plan.tenant_id and delivery.action_id = plan.id
    where plan.tenant_id = p_tenant and (plan.owner_id = v_actor or (plan.created_by = v_actor and audience.can_plan_actions) or exists (
      select 1 from private.sweep_rsu_report_reviewers as reviewer where reviewer.tenant_id = plan.tenant_id
        and reviewer.user_id = v_actor and reviewer.review_role = 'VICE_CHANCELLOR'
    ))
  ) as item;

  select coalesce(jsonb_agg(jsonb_build_object('snapshotId', item.snapshot_id, 'code', item.finding_code,
    'group', item.affected_group, 'measure', item.measure_code) order by item.signed_at desc, item.snapshot_id, item.finding_code), '[]'::jsonb)
    into v_findings
  from (
    select finding.*, signoff.approved_at as signed_at from private.sweep_rsu_released_findings as finding
    join private.sweep_rsu_report_signoffs as signoff using (tenant_id, snapshot_id)
    join private.sweep_rsu_report_release_audience as audience using (tenant_id, snapshot_id)
    where finding.tenant_id = p_tenant and audience.user_id = v_actor and audience.can_plan_actions
  ) as item;

  if v_actions <> '[]'::jsonb or v_findings <> '[]'::jsonb then
    insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
    values (p_tenant, v_actor, 'RSU_ACTION_WORKSPACE_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_action_workspace', p_tenant::text);
  end if;
  return jsonb_build_object('actions', v_actions, 'findings', v_findings);
end;
$$;

create function private.sweep_rsu_action_draft_context(p_tenant uuid, p_snapshot uuid, p_finding text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_context jsonb;
begin
  if v_actor is null then return null; end if;
  select jsonb_build_object('group', finding.affected_group, 'measure', finding.measure_code,
    'unit', finding.measure_unit, 'baseline', finding.baseline_value, 'validSubmissions', finding.valid_submissions,
    'evidence', finding.evidence_reference, 'method', finding.method_note, 'owners', (
      select coalesce(jsonb_agg(jsonb_build_object('id', eligible.user_id,
        'name', nullif(btrim(profile.full_name), '')) order by profile.full_name, eligible.user_id), '[]'::jsonb)
      from private.sweep_rsu_report_release_audience as eligible
      join public.sweep_memberships as active_member using (tenant_id, user_id)
      left join public.sweep_profiles as profile on profile.id = eligible.user_id
      where eligible.tenant_id = finding.tenant_id and eligible.snapshot_id = finding.snapshot_id and active_member.is_active
    )) into v_context
  from private.sweep_rsu_released_findings as finding
  join private.sweep_rsu_report_release_audience as audience using (tenant_id, snapshot_id)
  join public.sweep_memberships as member on member.tenant_id = audience.tenant_id and member.user_id = audience.user_id
  join public.sweep_tenants as tenant on tenant.id = finding.tenant_id and tenant.is_active
  where finding.tenant_id = p_tenant and finding.snapshot_id = p_snapshot and finding.finding_code = p_finding
    and audience.user_id = v_actor and audience.can_plan_actions and member.is_active;
  if not found then return null; end if;
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (p_tenant, v_actor, 'RSU_ACTION_BASELINE_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_released_finding',
    p_snapshot::text, jsonb_build_object('findingCode', p_finding));
  return v_context;
end;
$$;

create function private.sweep_rsu_action_workspace_detail(p_tenant uuid, p_action uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_plan jsonb;
  v_detail jsonb;
begin
  v_plan := private.sweep_read_rsu_action_plan(p_tenant, p_action);
  if v_plan is null then return null; end if;

  select jsonb_build_object(
    'plan', v_plan, 'canDecide', exists (select 1 from private.sweep_rsu_report_reviewers
      where tenant_id = p_tenant and user_id = v_actor and review_role = 'VICE_CHANCELLOR'),
    'isOwner', plan.owner_id = v_actor, 'ownerName', nullif(btrim(profile.full_name), ''),
    'startedAt', delivery.started_at, 'completedAt', delivery.completed_at, 'spentMinorUnits', delivery.spent_minor_units,
    'completedMilestones', (select coalesce(jsonb_agg(jsonb_build_object('position', position,
      'completedAt', completed_at, 'note', note) order by position), '[]'::jsonb)
      from private.sweep_rsu_action_milestone_completions where tenant_id = p_tenant and action_id = p_action)
  ) into v_detail
  from private.sweep_rsu_action_plans as plan
  left join public.sweep_profiles as profile on profile.id = plan.owner_id
  left join private.sweep_rsu_action_delivery as delivery on delivery.tenant_id = plan.tenant_id and delivery.action_id = plan.id
  where plan.tenant_id = p_tenant and plan.id = p_action;
  return v_detail;
end;
$$;

create function public.sweep_list_rsu_action_workspace(p_tenant uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_list_rsu_action_workspace(p_tenant)
$$;

create function public.sweep_rsu_action_draft_context(p_tenant uuid, p_snapshot uuid, p_finding text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_rsu_action_draft_context(p_tenant, p_snapshot, p_finding)
$$;

create function public.sweep_rsu_action_workspace_detail(p_tenant uuid, p_action uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_rsu_action_workspace_detail(p_tenant, p_action)
$$;

create function public.sweep_save_rsu_action_draft(
  p_tenant uuid, p_action uuid, p_snapshot uuid, p_finding text, p_proposed_change text,
  p_owner uuid, p_currency text, p_minor_units bigint, p_target double precision, p_review_on date, p_milestones jsonb
)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_save_rsu_action_draft(p_tenant, p_action, p_snapshot, p_finding, p_proposed_change,
    p_owner, p_currency, p_minor_units, p_target, p_review_on, p_milestones)
$$;

create function public.sweep_decide_rsu_action_plan(p_tenant uuid, p_action uuid, p_decision text, p_note text)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_decide_rsu_action_plan(p_tenant, p_action, p_decision, p_note)
$$;

create function public.sweep_record_rsu_action_delivery(
  p_tenant uuid, p_action uuid, p_transition text, p_position integer default null,
  p_note text default null, p_spent_minor_units bigint default null
)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_record_rsu_action_delivery(p_tenant, p_action, p_transition, p_position, p_note, p_spent_minor_units)
$$;

revoke all on function private.sweep_list_rsu_action_workspace(uuid), public.sweep_list_rsu_action_workspace(uuid),
  private.sweep_rsu_action_draft_context(uuid,uuid,text), public.sweep_rsu_action_draft_context(uuid,uuid,text),
  private.sweep_rsu_action_workspace_detail(uuid,uuid), public.sweep_rsu_action_workspace_detail(uuid,uuid),
  public.sweep_save_rsu_action_draft(uuid,uuid,uuid,text,text,uuid,text,bigint,double precision,date,jsonb),
  public.sweep_decide_rsu_action_plan(uuid,uuid,text,text), public.sweep_record_rsu_action_delivery(uuid,uuid,text,integer,text,bigint)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_list_rsu_action_workspace(uuid), public.sweep_list_rsu_action_workspace(uuid),
  private.sweep_rsu_action_draft_context(uuid,uuid,text), public.sweep_rsu_action_draft_context(uuid,uuid,text),
  private.sweep_rsu_action_workspace_detail(uuid,uuid), public.sweep_rsu_action_workspace_detail(uuid,uuid),
  private.sweep_save_rsu_action_draft(uuid,uuid,uuid,text,text,uuid,text,bigint,double precision,date,jsonb),
  public.sweep_save_rsu_action_draft(uuid,uuid,uuid,text,text,uuid,text,bigint,double precision,date,jsonb),
  private.sweep_decide_rsu_action_plan(uuid,uuid,text,text), public.sweep_decide_rsu_action_plan(uuid,uuid,text,text),
  private.sweep_record_rsu_action_delivery(uuid,uuid,text,integer,text,bigint),
  public.sweep_record_rsu_action_delivery(uuid,uuid,text,integer,text,bigint) to authenticated;
