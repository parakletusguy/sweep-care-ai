create table private.sweep_rsu_action_sponsor_decisions (
  tenant_id uuid not null,
  action_id uuid not null,
  sponsor_id uuid not null,
  decision text not null check (decision in ('APPROVE', 'REQUEST_CHANGES')),
  note text not null check (length(note) <= 2000 and (decision <> 'REQUEST_CHANGES' or length(btrim(note)) > 0)),
  decided_at timestamptz not null default now(),
  primary key (tenant_id, action_id),
  foreign key (tenant_id, action_id) references private.sweep_rsu_action_plans (tenant_id, id) on delete cascade
);

alter table private.sweep_rsu_action_sponsor_decisions enable row level security;
alter table private.sweep_rsu_action_sponsor_decisions force row level security;
revoke all on private.sweep_rsu_action_sponsor_decisions from public, anon, authenticated, service_role;
create trigger sweep_rsu_action_sponsor_decision_immutable before update on private.sweep_rsu_action_sponsor_decisions
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_read_rsu_action_plan(p_tenant uuid, p_action uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_plan jsonb;
begin
  if v_actor is null then return null; end if;

  select jsonb_build_object(
    'actionId', plan.id, 'proposedChange', plan.proposed_change, 'ownerUserId', plan.owner_id,
    'budget', jsonb_build_object('currency', plan.budget_currency, 'amountMinorUnits', plan.budget_minor_units),
    'targetValue', plan.target_value, 'reviewOn', to_char(plan.review_on, 'YYYY-MM-DD'),
    'finding', jsonb_build_object(
      'state', 'RELEASED', 'tenantId', plan.tenant_id, 'reportReleaseId', finding.snapshot_id,
      'findingId', finding.finding_code, 'affectedGroup', finding.affected_group,
      'evidenceReference', finding.evidence_reference, 'methodNote', finding.method_note,
      'validSubmissions', finding.valid_submissions,
      'measure', jsonb_build_object('code', finding.measure_code, 'version', finding.measure_version,
        'unit', finding.measure_unit, 'baselineValue', finding.baseline_value)
    ),
    'milestones', (
      select jsonb_agg(jsonb_build_object('position', position, 'title', title,
        'dueOn', to_char(due_on, 'YYYY-MM-DD')) order by position)
      from private.sweep_rsu_action_milestones where tenant_id = plan.tenant_id and action_id = plan.id
    ),
    'sponsorDecision', case when signoff.decision is not null then jsonb_build_object(
      'decision', signoff.decision, 'note', signoff.note, 'decidedAt', signoff.decided_at
    ) end
  ) into v_plan
  from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_released_findings as finding using (tenant_id, snapshot_id, finding_code)
  join private.sweep_rsu_report_release_audience as audience
    on audience.tenant_id = plan.tenant_id and audience.snapshot_id = plan.snapshot_id and audience.user_id = v_actor
  join public.sweep_memberships as member on member.tenant_id = audience.tenant_id and member.user_id = audience.user_id
  join public.sweep_tenants as tenant on tenant.id = plan.tenant_id and tenant.is_active
  left join private.sweep_rsu_action_sponsor_decisions as signoff on signoff.tenant_id = plan.tenant_id and signoff.action_id = plan.id
  where plan.tenant_id = p_tenant and plan.id = p_action and member.is_active
    and (plan.owner_id = v_actor or (plan.created_by = v_actor and audience.can_plan_actions) or exists (
      select 1 from private.sweep_rsu_report_reviewers as reviewer
      where reviewer.tenant_id = plan.tenant_id and reviewer.user_id = v_actor and reviewer.review_role = 'VICE_CHANCELLOR'
    ));

  if not found then return null; end if;
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_ACTION_PLAN_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_action_plan', p_action::text);
  return v_plan;
end;
$$;

create function private.sweep_decide_rsu_action_plan(p_tenant uuid, p_action uuid, p_decision text, p_note text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_plan private.sweep_rsu_action_plans%rowtype;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_actor is null then return 'unavailable'; end if;

  select plan.* into v_plan
  from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id = plan.tenant_id
    and reviewer.user_id = v_actor and reviewer.review_role = 'VICE_CHANCELLOR'
  join private.sweep_rsu_report_release_audience as audience on audience.tenant_id = plan.tenant_id
    and audience.snapshot_id = plan.snapshot_id and audience.user_id = v_actor
  join public.sweep_memberships as member on member.tenant_id = audience.tenant_id and member.user_id = audience.user_id
  join public.sweep_tenants as tenant on tenant.id = plan.tenant_id and tenant.is_active
  where plan.tenant_id = p_tenant and plan.id = p_action and member.is_active
  for share of reviewer, audience, member, tenant;
  if not found then return 'unavailable'; end if;

  if coalesce(p_decision, '') not in ('APPROVE', 'REQUEST_CHANGES') or length(v_note) > 2000
    or (p_decision = 'REQUEST_CHANGES' and v_note = '') then return 'invalid_decision'; end if;

  if p_decision = 'APPROVE' then
    perform 1 from private.sweep_rsu_report_release_audience as audience
    join public.sweep_memberships as member using (tenant_id, user_id)
    where audience.tenant_id = v_plan.tenant_id and audience.snapshot_id = v_plan.snapshot_id
      and audience.user_id = v_plan.owner_id and member.is_active
    for share of audience, member;
    if not found then return 'owner_unavailable'; end if;
  end if;

  insert into private.sweep_rsu_action_sponsor_decisions (tenant_id, action_id, sponsor_id, decision, note)
  values (p_tenant, p_action, v_actor, p_decision, v_note)
  on conflict (tenant_id, action_id) do nothing;
  if not found then
    if exists (select 1 from private.sweep_rsu_action_sponsor_decisions where tenant_id = p_tenant
      and action_id = p_action and sponsor_id = v_actor and decision = p_decision and note = v_note) then
      return 'already_decided';
    end if;
    return 'conflict';
  end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (p_tenant, v_actor, 'RSU_ACTION_SPONSOR_DECISION', 'CLASS_B_ORGANIZATIONAL', 'rsu_action_plan',
    p_action::text, jsonb_build_object('decision', p_decision));
  return 'decided';
end;
$$;

revoke all on function private.sweep_read_rsu_action_plan(uuid, uuid),
  private.sweep_decide_rsu_action_plan(uuid, uuid, text, text) from public, anon, authenticated, service_role;
