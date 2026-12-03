-- A signed candidate remains private until a separate release records the exact finding and audience.
create table private.sweep_rsu_released_findings (
  tenant_id uuid not null,
  snapshot_id uuid not null,
  finding_code text not null check (private.sweep_rsu_report_code(to_jsonb(finding_code))),
  affected_group text not null check (length(btrim(affected_group)) > 0),
  evidence_reference text not null check (length(btrim(evidence_reference)) > 0),
  method_note text not null check (length(btrim(method_note)) > 0),
  valid_submissions bigint not null check (valid_submissions between 15 and 9007199254740991),
  measure_code text not null check (private.sweep_rsu_report_code(to_jsonb(measure_code))),
  measure_version text not null check (private.sweep_rsu_report_code(to_jsonb(measure_version))),
  measure_unit text not null check (length(btrim(measure_unit)) > 0),
  baseline_value double precision not null check (baseline_value > '-Infinity' and baseline_value < 'Infinity'),
  primary key (tenant_id, snapshot_id, finding_code),
  foreign key (tenant_id, snapshot_id) references private.sweep_rsu_report_signoffs (tenant_id, snapshot_id)
);

create trigger sweep_rsu_released_finding_immutable before update on private.sweep_rsu_released_findings
  for each row execute function private.sweep_reject_immutable_row();

create table private.sweep_rsu_report_release_audience (
  tenant_id uuid not null,
  snapshot_id uuid not null,
  user_id uuid not null,
  can_plan_actions boolean not null default false,
  primary key (tenant_id, snapshot_id, user_id),
  foreign key (tenant_id, snapshot_id) references private.sweep_rsu_report_signoffs (tenant_id, snapshot_id) on delete cascade,
  foreign key (tenant_id, user_id) references public.sweep_memberships (tenant_id, user_id) on delete cascade
);
create index sweep_rsu_report_release_audience_member_idx on private.sweep_rsu_report_release_audience (tenant_id, user_id);

create table private.sweep_rsu_action_plans (
  tenant_id uuid not null,
  id uuid not null,
  snapshot_id uuid not null,
  finding_code text not null,
  proposed_change text not null check (length(proposed_change) between 1 and 4000),
  owner_id uuid not null,
  budget_currency text not null check (budget_currency ~ '^[A-Z]{3}$'),
  budget_minor_units bigint not null check (budget_minor_units between 0 and 9007199254740991),
  target_value double precision not null check (target_value > '-Infinity' and target_value < 'Infinity'),
  review_on date not null check (isfinite(review_on)),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, id),
  foreign key (tenant_id, snapshot_id, finding_code)
    references private.sweep_rsu_released_findings (tenant_id, snapshot_id, finding_code)
);
create index sweep_rsu_action_plans_finding_idx on private.sweep_rsu_action_plans (tenant_id, snapshot_id, finding_code);

create table private.sweep_rsu_action_milestones (
  tenant_id uuid not null,
  action_id uuid not null,
  position integer not null check (position between 1 and 50),
  title text not null check (length(title) between 1 and 300),
  due_on date not null check (isfinite(due_on)),
  primary key (tenant_id, action_id, position),
  foreign key (tenant_id, action_id) references private.sweep_rsu_action_plans (tenant_id, id) on delete cascade
);

alter table private.sweep_rsu_released_findings enable row level security;
alter table private.sweep_rsu_released_findings force row level security;
alter table private.sweep_rsu_report_release_audience enable row level security;
alter table private.sweep_rsu_report_release_audience force row level security;
alter table private.sweep_rsu_action_plans enable row level security;
alter table private.sweep_rsu_action_plans force row level security;
alter table private.sweep_rsu_action_milestones enable row level security;
alter table private.sweep_rsu_action_milestones force row level security;
revoke all on private.sweep_rsu_released_findings, private.sweep_rsu_report_release_audience,
  private.sweep_rsu_action_plans, private.sweep_rsu_action_milestones from public, anon, authenticated, service_role;

create function private.sweep_save_rsu_action_draft(
  p_tenant uuid, p_action uuid, p_snapshot uuid, p_finding text, p_proposed_change text,
  p_owner uuid, p_currency text, p_minor_units bigint, p_target double precision, p_review_on date, p_milestones jsonb
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_milestone jsonb;
  v_due_on date;
  v_milestones jsonb := '[]'::jsonb;
  v_eligible_members integer;
begin
  if v_actor is null then return 'unavailable'; end if;

  -- Keep both assignments, both memberships and the approved finding in place until the draft commits.
  perform 1 from private.sweep_rsu_report_release_audience as audience
  join public.sweep_memberships as member using (tenant_id, user_id)
  join public.sweep_tenants as tenant on tenant.id = audience.tenant_id and tenant.is_active
  where audience.tenant_id = p_tenant and audience.snapshot_id = p_snapshot and member.is_active
    and (audience.user_id = p_owner or audience.user_id = v_actor)
    and (audience.user_id <> v_actor or audience.can_plan_actions)
  order by audience.user_id
  for share of audience, member, tenant;
  get diagnostics v_eligible_members = row_count;
  if v_eligible_members <> (case when v_actor = p_owner then 1 else 2 end) then return 'unavailable'; end if;

  perform 1 from private.sweep_rsu_released_findings
  where tenant_id = p_tenant and snapshot_id = p_snapshot and finding_code = p_finding for key share;
  if not found then return 'unavailable'; end if;

  if p_action is null or p_review_on is null or not isfinite(p_review_on)
    or coalesce(length(btrim(p_proposed_change)), 0) not between 1 and 4000
    or coalesce(p_currency, '') !~ '^[A-Z]{3}$'
    or p_minor_units is null or p_minor_units not between 0 and 9007199254740991
    or p_target is null or not (p_target > '-Infinity' and p_target < 'Infinity')
    or jsonb_typeof(p_milestones) is distinct from 'array' then return 'invalid_proposal'; end if;
  if jsonb_array_length(p_milestones) not between 1 and 50 then return 'invalid_proposal'; end if;

  for v_milestone in select value from jsonb_array_elements(p_milestones) loop
    if jsonb_typeof(v_milestone) is distinct from 'object' then return 'invalid_proposal'; end if;
    if v_milestone - array['title', 'dueOn'] <> '{}'::jsonb
      or jsonb_typeof(v_milestone -> 'title') is distinct from 'string'
      or coalesce(length(btrim(v_milestone ->> 'title')), 0) not between 1 and 300
      or coalesce(v_milestone ->> 'dueOn', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      return 'invalid_proposal';
    end if;
    begin
      v_due_on := (v_milestone ->> 'dueOn')::date;
    exception when invalid_datetime_format or datetime_field_overflow then
      return 'invalid_proposal';
    end;
    if v_due_on > p_review_on then return 'invalid_proposal'; end if;
    v_milestones := v_milestones || jsonb_build_array(jsonb_build_object(
      'title', btrim(v_milestone ->> 'title'), 'dueOn', to_char(v_due_on, 'YYYY-MM-DD')
    ));
  end loop;

  insert into private.sweep_rsu_action_plans (
    tenant_id, id, snapshot_id, finding_code, proposed_change, owner_id,
    budget_currency, budget_minor_units, target_value, review_on, created_by
  ) values (
    p_tenant, p_action, p_snapshot, p_finding, btrim(p_proposed_change), p_owner,
    p_currency, p_minor_units, p_target, p_review_on, v_actor
  ) on conflict (tenant_id, id) do nothing;

  if not found then
    if exists (
      select 1 from private.sweep_rsu_action_plans
      where tenant_id = p_tenant and id = p_action and snapshot_id = p_snapshot and finding_code = p_finding
        and proposed_change = btrim(p_proposed_change) and owner_id = p_owner and budget_currency = p_currency
        and budget_minor_units = p_minor_units and target_value = p_target and review_on = p_review_on
        and created_by = v_actor
    ) and v_milestones = (
      select jsonb_agg(jsonb_build_object('title', title, 'dueOn', to_char(due_on, 'YYYY-MM-DD')) order by position)
      from private.sweep_rsu_action_milestones where tenant_id = p_tenant and action_id = p_action
    ) then return 'already_saved'; end if;
    return 'conflict';
  end if;

  insert into private.sweep_rsu_action_milestones (tenant_id, action_id, position, title, due_on)
  select p_tenant, p_action, ordinal, milestone ->> 'title', (milestone ->> 'dueOn')::date
  from jsonb_array_elements(v_milestones) with ordinality as milestones (milestone, ordinal);

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_ACTION_DRAFT_SAVED', 'CLASS_B_ORGANIZATIONAL', 'rsu_action_plan', p_action::text);
  return 'saved';
end;
$$;

-- The action workflow stays private until the authorized reporting and action interfaces are connected.
revoke all on function private.sweep_save_rsu_action_draft(uuid, uuid, uuid, text, text, uuid, text, bigint, double precision, date, jsonb)
  from public, anon, authenticated, service_role;
