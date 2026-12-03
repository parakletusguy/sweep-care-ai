create table private.sweep_rsu_action_delivery (
  tenant_id uuid not null,
  action_id uuid not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  spent_minor_units bigint check (spent_minor_units between 0 and 9007199254740991),
  check ((completed_at is null and spent_minor_units is null)
    or (completed_at >= started_at and completed_at is not null and spent_minor_units is not null)),
  primary key (tenant_id, action_id),
  foreign key (tenant_id, action_id) references private.sweep_rsu_action_plans (tenant_id, id) on delete cascade
);

create table private.sweep_rsu_action_milestone_completions (
  tenant_id uuid not null,
  action_id uuid not null,
  position integer not null,
  completed_at timestamptz not null default now(),
  completed_by uuid not null,
  note text not null check (length(note) between 1 and 2000),
  primary key (tenant_id, action_id, position),
  foreign key (tenant_id, action_id, position)
    references private.sweep_rsu_action_milestones (tenant_id, action_id, position) on delete cascade
);

alter table private.sweep_rsu_action_delivery enable row level security;
alter table private.sweep_rsu_action_delivery force row level security;
alter table private.sweep_rsu_action_milestone_completions enable row level security;
alter table private.sweep_rsu_action_milestone_completions force row level security;
revoke all on private.sweep_rsu_action_delivery, private.sweep_rsu_action_milestone_completions
  from public, anon, authenticated, service_role;

create trigger sweep_rsu_action_milestone_completion_immutable before update
  on private.sweep_rsu_action_milestone_completions
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_record_rsu_action_delivery(
  p_tenant uuid, p_action uuid, p_transition text,
  p_position integer default null, p_note text default null, p_spent_minor_units bigint default null
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_delivery private.sweep_rsu_action_delivery%rowtype;
  v_old_note text;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if v_actor is null then return 'unavailable'; end if;

  perform 1 from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_action_sponsor_decisions as signoff on signoff.tenant_id = plan.tenant_id
    and signoff.action_id = plan.id and signoff.decision = 'APPROVE'
  join private.sweep_rsu_report_release_audience as audience on audience.tenant_id = plan.tenant_id
    and audience.snapshot_id = plan.snapshot_id and audience.user_id = v_actor
  join public.sweep_memberships as member on member.tenant_id = audience.tenant_id and member.user_id = audience.user_id
  join public.sweep_tenants as tenant on tenant.id = plan.tenant_id and tenant.is_active
  where plan.tenant_id = p_tenant and plan.id = p_action and plan.owner_id = v_actor and member.is_active
  for no key update of plan for share of audience, member, tenant;
  if not found then return 'unavailable'; end if;

  select * into v_delivery from private.sweep_rsu_action_delivery where tenant_id = p_tenant and action_id = p_action;
  case p_transition
    when 'START' then
      if p_position is not null or v_note <> '' or p_spent_minor_units is not null then return 'invalid_transition'; end if;
      if v_delivery.started_at is not null then return 'already_recorded'; end if;
      insert into private.sweep_rsu_action_delivery (tenant_id, action_id, started_at)
      values (p_tenant, p_action, clock_timestamp());
    when 'COMPLETE_MILESTONE' then
      if p_position is null or length(v_note) not between 1 and 2000 or p_spent_minor_units is not null then
        return 'invalid_transition';
      end if;
      if v_delivery.started_at is null then return 'not_started'; end if;
      select note into v_old_note from private.sweep_rsu_action_milestone_completions
      where tenant_id = p_tenant and action_id = p_action and position = p_position;
      if found then
        if v_note = v_old_note then return 'already_recorded'; end if;
        return 'conflict';
      end if;
      if v_delivery.completed_at is not null then return 'conflict'; end if;
      insert into private.sweep_rsu_action_milestone_completions (tenant_id, action_id, position, completed_at, completed_by, note)
      select tenant_id, action_id, position, clock_timestamp(), v_actor, v_note
      from private.sweep_rsu_action_milestones where tenant_id = p_tenant and action_id = p_action and position = p_position;
      if not found then return 'milestone_unavailable'; end if;
    when 'COMPLETE' then
      if p_position is not null or v_note <> '' or p_spent_minor_units is null
        or p_spent_minor_units not between 0 and 9007199254740991 then return 'invalid_transition'; end if;
      if v_delivery.started_at is null then return 'not_started'; end if;
      if v_delivery.completed_at is not null then
        if v_delivery.spent_minor_units = p_spent_minor_units then return 'already_recorded'; end if;
        return 'conflict';
      end if;
      if exists (
        select 1 from private.sweep_rsu_action_milestones as milestone
        left join private.sweep_rsu_action_milestone_completions as recorded using (tenant_id, action_id, position)
        where milestone.tenant_id = p_tenant and milestone.action_id = p_action and recorded.position is null
      ) then return 'milestones_pending'; end if;
      update private.sweep_rsu_action_delivery set completed_at = greatest(clock_timestamp(), started_at),
        spent_minor_units = p_spent_minor_units where tenant_id = p_tenant and action_id = p_action;
    else return 'invalid_transition';
  end case;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (p_tenant, v_actor, 'RSU_ACTION_DELIVERY_RECORDED', 'CLASS_B_ORGANIZATIONAL', 'rsu_action_plan',
    p_action::text, jsonb_strip_nulls(jsonb_build_object('transition', p_transition, 'milestonePosition', p_position)));
  return 'recorded';
end;
$$;

revoke all on function private.sweep_record_rsu_action_delivery(uuid, uuid, text, integer, text, bigint)
  from public, anon, authenticated, service_role;
