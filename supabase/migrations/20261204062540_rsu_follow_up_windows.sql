-- Keep release-wave dates compatible with the signed manifest and collection provenance.
alter table private.sweep_rsu_release_waves
  drop constraint sweep_rsu_release_waves_check,
  add constraint sweep_rsu_release_wave_date_order check (isfinite(closed_on) and closed_on >= opened_on);

create table private.sweep_rsu_follow_up_windows (
  tenant_id uuid not null,
  action_id uuid not null,
  revision integer not null check (revision > 0),
  opens_on date not null check (isfinite(opens_on)),
  closes_on date not null check (isfinite(closes_on) and closes_on > opens_on),
  proposed_by uuid not null,
  proposed_at timestamptz not null default statement_timestamp(),
  primary key (tenant_id, action_id, revision),
  foreign key (tenant_id, action_id) references private.sweep_rsu_action_plans(tenant_id,id) on delete cascade
);

create table private.sweep_rsu_follow_up_window_decisions (
  tenant_id uuid not null,
  action_id uuid not null,
  revision integer not null,
  decision text not null check (decision in ('APPROVE','REQUEST_CHANGES')),
  decided_by uuid not null,
  decided_at timestamptz not null default statement_timestamp(),
  primary key (tenant_id, action_id, revision),
  foreign key (tenant_id, action_id, revision) references private.sweep_rsu_follow_up_windows(tenant_id,action_id,revision) on delete cascade
);

alter table private.sweep_rsu_follow_up_windows enable row level security;
alter table private.sweep_rsu_follow_up_windows force row level security;
alter table private.sweep_rsu_follow_up_window_decisions enable row level security;
alter table private.sweep_rsu_follow_up_window_decisions force row level security;
revoke all on private.sweep_rsu_follow_up_windows, private.sweep_rsu_follow_up_window_decisions from public, anon, authenticated, service_role;
create trigger sweep_rsu_follow_up_window_immutable before update on private.sweep_rsu_follow_up_windows
  for each row execute function private.sweep_reject_immutable_row();
create trigger sweep_rsu_follow_up_window_decision_immutable before update on private.sweep_rsu_follow_up_window_decisions
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_rsu_follow_up_window_scope(p_tenant uuid, p_action uuid)
returns table (completed_on date, may_propose boolean, may_decide boolean)
language sql stable security invoker set search_path = '' as $$
  select (access.completed_at at time zone 'Africa/Lagos')::date,
    plan.owner_id = audience.user_id or (plan.created_by = audience.user_id and audience.can_plan_actions),
    reviewer.user_id is not null
  from private.sweep_rsu_follow_up_access(p_tenant,p_action) as access
  join private.sweep_rsu_action_plans as plan on plan.tenant_id=p_tenant and plan.id=p_action
  join private.sweep_rsu_report_release_audience as audience on audience.tenant_id=plan.tenant_id
    and audience.snapshot_id=access.baseline_snapshot and audience.user_id=(select auth.uid())
  join private.sweep_rsu_release_waves as wave on wave.tenant_id=plan.tenant_id and wave.snapshot_id=plan.snapshot_id
  join private.sweep_rsu_action_delivery as delivery on delivery.tenant_id=plan.tenant_id and delivery.action_id=plan.id
  left join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id=plan.tenant_id
    and reviewer.user_id=audience.user_id and reviewer.review_role='VICE_CHANCELLOR'
  where wave.closed_on <= (delivery.started_at at time zone 'Africa/Lagos')::date
$$;

create function private.sweep_lock_rsu_follow_up_window(p_tenant uuid,p_action uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from private.sweep_rsu_follow_up_window_scope(p_tenant,p_action)) then return false; end if;
  perform 1 from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_action_delivery as delivery on delivery.tenant_id=plan.tenant_id and delivery.action_id=plan.id
  join private.sweep_rsu_report_release_grants as grant_row on grant_row.tenant_id=plan.tenant_id
    and grant_row.snapshot_id=plan.snapshot_id and grant_row.user_id=(select auth.uid())
  join private.sweep_rsu_report_distributions as distribution on distribution.tenant_id=plan.tenant_id
    and distribution.snapshot_id=plan.snapshot_id and distribution.withdrawn_at is null
  join public.sweep_memberships as member on member.tenant_id=grant_row.tenant_id and member.user_id=grant_row.user_id and member.is_active
  join public.sweep_tenants as tenant on tenant.id=plan.tenant_id and tenant.is_active
  where plan.tenant_id=p_tenant and plan.id=p_action and delivery.completed_at is not null
  for no key update of plan
  for share of distribution, grant_row, delivery, member, tenant;
  return found;
end;
$$;

create function private.sweep_rsu_latest_follow_up_window(p_tenant uuid,p_action uuid)
returns table (revision integer, opens_on date, closes_on date, proposed_by uuid, decision text, decided_by uuid, current_decision boolean)
language sql stable security invoker set search_path = '' as $$
  select proposal.revision, proposal.opens_on, proposal.closes_on, proposal.proposed_by,
    decision.decision, decision.decided_by, exists (
      select 1 from private.sweep_rsu_report_reviewers as reviewer
      join public.sweep_memberships as member using (tenant_id,user_id)
      join private.sweep_rsu_action_plans as plan on plan.tenant_id=reviewer.tenant_id and plan.id=p_action
      join private.sweep_rsu_report_release_audience as audience on audience.tenant_id=plan.tenant_id
        and audience.snapshot_id=plan.snapshot_id and audience.user_id=reviewer.user_id
      where reviewer.tenant_id=p_tenant and reviewer.user_id=decision.decided_by
        and reviewer.review_role='VICE_CHANCELLOR' and member.is_active
    )
  from private.sweep_rsu_follow_up_windows as proposal
  left join private.sweep_rsu_follow_up_window_decisions as decision using (tenant_id,action_id,revision)
  where proposal.tenant_id=p_tenant and proposal.action_id=p_action
  order by proposal.revision desc limit 1
$$;

create function private.sweep_read_rsu_follow_up_window(p_tenant uuid,p_action uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'earliestOpening', greatest(scope.completed_on+1, clock.today),
    'canPropose', scope.may_propose and not coalesce(
      latest.current_decision and latest.decision='APPROVE' and latest.closes_on>=clock.today, false),
    'canDecide', scope.may_decide and latest.decision is null and coalesce(latest.opens_on>=clock.today,false),
    'window', case when latest.revision is not null then jsonb_build_object('revision',latest.revision,
      'opensOn',latest.opens_on,'closesOn',latest.closes_on,'decision',latest.decision,
      'currentDecision',latest.current_decision,'ended',latest.closes_on<clock.today) end)
  from private.sweep_rsu_follow_up_window_scope(p_tenant,p_action) as scope
  left join lateral private.sweep_rsu_latest_follow_up_window(p_tenant,p_action) as latest on true
  cross join lateral (select (statement_timestamp() at time zone 'Africa/Lagos')::date as today) as clock
$$;

create function private.sweep_propose_rsu_follow_up_window(p_tenant uuid,p_action uuid,p_expected integer,p_opens date,p_closes date)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_today date;
  v_scope record;
  v_latest record;
  v_revision integer;
begin
  if not private.sweep_lock_rsu_follow_up_window(p_tenant,p_action) then return 'unavailable'; end if;
  select * into v_scope from private.sweep_rsu_follow_up_window_scope(p_tenant,p_action);
  if not found or not v_scope.may_propose then return 'unavailable'; end if;
  if p_expected is null or p_expected < 0 or p_expected = 2147483647
    or p_opens is null or p_closes is null or not isfinite(p_opens) or not isfinite(p_closes)
    or p_closes > date '9999-12-31' or p_opens >= p_closes then return 'invalid_window'; end if;
  select * into v_latest from private.sweep_rsu_latest_follow_up_window(p_tenant,p_action);
  v_revision := coalesce(v_latest.revision,0);
  if v_revision=p_expected+1 and v_latest.proposed_by=v_actor
    and v_latest.opens_on=p_opens and v_latest.closes_on=p_closes then return 'already_saved'; end if;

  v_today := (clock_timestamp() at time zone 'Africa/Lagos')::date;
  if v_revision<>p_expected or (v_latest.current_decision and v_latest.decision='APPROVE' and v_latest.closes_on>=v_today)
    then return 'conflict'; end if;
  if p_opens < greatest(v_scope.completed_on+1,v_today) then return 'invalid_window'; end if;

  insert into private.sweep_rsu_follow_up_windows(tenant_id,action_id,revision,opens_on,closes_on,proposed_by)
  values(p_tenant,p_action,p_expected+1,p_opens,p_closes,v_actor);
  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values(p_tenant,v_actor,'RSU_FOLLOW_UP_WINDOW_PROPOSED','CLASS_B_ORGANIZATIONAL','rsu_action_plan',p_action::text,
    jsonb_build_object('revision',p_expected+1));
  return 'saved';
end;
$$;

create function private.sweep_decide_rsu_follow_up_window(p_tenant uuid,p_action uuid,p_expected integer,p_decision text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_latest record;
begin
  if not private.sweep_lock_rsu_follow_up_window(p_tenant,p_action) then return 'unavailable'; end if;
  perform 1 from private.sweep_rsu_report_reviewers as reviewer
  where reviewer.tenant_id=p_tenant and reviewer.user_id=v_actor and reviewer.review_role='VICE_CHANCELLOR'
  for share;
  if not found or not exists (select 1 from private.sweep_rsu_follow_up_window_scope(p_tenant,p_action) where may_decide) then return 'unavailable'; end if;
  if p_decision is null or p_decision not in ('APPROVE','REQUEST_CHANGES') then return 'invalid_decision'; end if;
  select * into v_latest from private.sweep_rsu_latest_follow_up_window(p_tenant,p_action);
  if not found or v_latest.revision is distinct from p_expected then return 'conflict'; end if;
  if v_latest.decision is not null then
    if v_latest.decision=p_decision and v_latest.decided_by=v_actor then return 'already_decided'; end if;
    return 'conflict';
  end if;
  if v_latest.opens_on < (clock_timestamp() at time zone 'Africa/Lagos')::date then return 'invalid_window'; end if;

  insert into private.sweep_rsu_follow_up_window_decisions(tenant_id,action_id,revision,decision,decided_by)
  values(p_tenant,p_action,p_expected,p_decision,v_actor);
  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values(p_tenant,v_actor,'RSU_FOLLOW_UP_WINDOW_DECIDED','CLASS_B_ORGANIZATIONAL','rsu_action_plan',p_action::text,
    jsonb_build_object('revision',p_expected,'decision',p_decision));
  return 'decided';
end;
$$;

create function public.sweep_read_rsu_follow_up_window(p_tenant uuid,p_action uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_read_rsu_follow_up_window(p_tenant,p_action)
$$;
create function public.sweep_propose_rsu_follow_up_window(p_tenant uuid,p_action uuid,p_expected integer,p_opens date,p_closes date)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_propose_rsu_follow_up_window(p_tenant,p_action,p_expected,p_opens,p_closes)
$$;
create function public.sweep_decide_rsu_follow_up_window(p_tenant uuid,p_action uuid,p_expected integer,p_decision text)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_decide_rsu_follow_up_window(p_tenant,p_action,p_expected,p_decision)
$$;

revoke all on function private.sweep_rsu_follow_up_window_scope(uuid,uuid), private.sweep_lock_rsu_follow_up_window(uuid,uuid),
  private.sweep_rsu_latest_follow_up_window(uuid,uuid), private.sweep_read_rsu_follow_up_window(uuid,uuid),
  public.sweep_read_rsu_follow_up_window(uuid,uuid), private.sweep_propose_rsu_follow_up_window(uuid,uuid,integer,date,date),
  public.sweep_propose_rsu_follow_up_window(uuid,uuid,integer,date,date), private.sweep_decide_rsu_follow_up_window(uuid,uuid,integer,text),
  public.sweep_decide_rsu_follow_up_window(uuid,uuid,integer,text) from public, anon, authenticated, service_role;
grant execute on function private.sweep_read_rsu_follow_up_window(uuid,uuid), public.sweep_read_rsu_follow_up_window(uuid,uuid),
  private.sweep_propose_rsu_follow_up_window(uuid,uuid,integer,date,date), public.sweep_propose_rsu_follow_up_window(uuid,uuid,integer,date,date),
  private.sweep_decide_rsu_follow_up_window(uuid,uuid,integer,text), public.sweep_decide_rsu_follow_up_window(uuid,uuid,integer,text)
  to authenticated;
