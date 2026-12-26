-- Programme options are reviewed source editions. Their audience is distinct
-- from the participant Guide and the climate library.
alter table public.sweep_knowledge_resources
  add column programme_measure text,
  add column programme_responsible_role text,
  add column programme_requirements text,
  add column programme_success_criterion text,
  add constraint sweep_programme_option_metadata_check check (
    ((audience @> array['RSU_PROGRAMME']) = (programme_measure is not null))
    and case when programme_measure is not null then
      audience = array['RSU_PROGRAMME']
      and programme_measure ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$'
      and programme_responsible_role is not null and length(btrim(programme_responsible_role)) between 1 and 200
      and programme_requirements is not null and length(btrim(programme_requirements)) between 1 and 2000
      and programme_success_criterion is not null and length(btrim(programme_success_criterion)) between 1 and 1000
    else programme_responsible_role is null and programme_requirements is null and programme_success_criterion is null end
  );

grant select (programme_measure, programme_responsible_role, programme_requirements, programme_success_criterion)
  on public.sweep_knowledge_resources to authenticated;

create index sweep_programme_options_measure_idx
  on public.sweep_knowledge_resources (tenant_id, programme_measure, review_due_on)
  where is_active and programme_measure is not null;

create function private.sweep_stamp_programme_option_review()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.programme_measure is not null then new.approved_at := now(); end if;
  return new;
end;
$$;

revoke all on function private.sweep_stamp_programme_option_review() from public, anon, authenticated, service_role;
create trigger sweep_resources_stamp_programme_review before insert on public.sweep_knowledge_resources
  for each row execute function private.sweep_stamp_programme_option_review();

create table private.sweep_rsu_action_programmes (
  tenant_id uuid not null,
  action_id uuid not null,
  option_id uuid not null,
  partners text not null check (length(btrim(partners)) between 1 and 2000),
  delivery_plan text not null check (length(btrim(delivery_plan)) between 1 and 4000),
  primary key (tenant_id, action_id),
  foreign key (tenant_id, action_id) references private.sweep_rsu_action_plans(tenant_id, id) on delete cascade,
  foreign key (option_id, tenant_id) references public.sweep_knowledge_resources(id, tenant_id)
);
create index sweep_rsu_action_programmes_option_idx on private.sweep_rsu_action_programmes (option_id, tenant_id);
alter table private.sweep_rsu_action_programmes enable row level security;
alter table private.sweep_rsu_action_programmes force row level security;
revoke all on private.sweep_rsu_action_programmes from public, anon, authenticated, service_role;
create trigger sweep_rsu_action_programmes_immutable before update on private.sweep_rsu_action_programmes
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_rsu_programme_option_json(p_source public.sweep_knowledge_resources)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p_source.id, 'title', p_source.title, 'url', p_source.url,
    'description', p_source.excerpt, 'responsibleRole', p_source.programme_responsible_role,
    'requirements', p_source.programme_requirements, 'successCriterion', p_source.programme_success_criterion,
    'reviewDueOn', p_source.review_due_on, 'current', p_source.is_active and p_source.review_due_on >= current_date)
$$;

create function private.sweep_rsu_programme_context(p_tenant uuid, p_snapshot uuid, p_finding text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_context jsonb;
begin
  v_context := private.sweep_rsu_action_draft_context(p_tenant, p_snapshot, p_finding);
  if v_context is null then return null; end if;
  return v_context || jsonb_build_object('programmeOptions', (
    select coalesce(jsonb_agg(private.sweep_rsu_programme_option_json(source)
      order by source.title, source.id), '[]'::jsonb)
    from public.sweep_knowledge_resources as source
    where source.tenant_id = p_tenant and source.programme_measure = v_context ->> 'measure'
      and source.is_active and source.review_due_on >= current_date
  ));
end;
$$;

create function public.sweep_rsu_programme_context(p_tenant uuid, p_snapshot uuid, p_finding text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_rsu_programme_context(p_tenant, p_snapshot, p_finding)
$$;

create function private.sweep_save_rsu_programme_draft(
  p_tenant uuid, p_action uuid, p_snapshot uuid, p_finding text, p_proposed_change text,
  p_owner uuid, p_currency text, p_minor_units bigint, p_target double precision, p_review_on date, p_milestones jsonb,
  p_option uuid, p_partners text, p_delivery_plan text
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_partners text := btrim(coalesce(p_partners, ''));
  v_delivery_plan text := btrim(coalesce(p_delivery_plan, ''));
  v_option_current boolean;
  v_existing boolean;
  v_result text;
begin
  if v_actor is null then return 'unavailable'; end if;
  if p_option is null or length(v_partners) not between 1 and 2000 or length(v_delivery_plan) not between 1 and 4000 then
    return 'invalid_proposal';
  end if;

  -- Lock the release grant before inspecting the option. A non-planner cannot
  -- infer the existence of a matching option through the save endpoint.
  perform 1 from private.sweep_rsu_report_release_audience as audience
  join public.sweep_memberships as member using (tenant_id, user_id)
  join public.sweep_tenants as tenant on tenant.id = audience.tenant_id and tenant.is_active
  where audience.tenant_id = p_tenant and audience.snapshot_id = p_snapshot and audience.user_id = v_actor
    and audience.can_plan_actions and member.is_active for share of audience, member, tenant;
  if not found then return 'unavailable'; end if;

  select source.is_active and source.review_due_on >= current_date into v_option_current
  from public.sweep_knowledge_resources as source
  join private.sweep_rsu_released_findings as finding on finding.tenant_id = source.tenant_id
    and finding.measure_code = source.programme_measure
  where source.tenant_id = p_tenant and source.id = p_option and finding.snapshot_id = p_snapshot
    and finding.finding_code = p_finding
  for share of source;
  select exists (select 1 from private.sweep_rsu_action_programmes where tenant_id = p_tenant and action_id = p_action
    and option_id = p_option and partners = v_partners and delivery_plan = v_delivery_plan) into v_existing;
  if not coalesce(v_option_current, false) and not v_existing then return 'option_unavailable'; end if;

  v_result := private.sweep_save_rsu_action_draft(p_tenant, p_action, p_snapshot, p_finding, p_proposed_change,
    p_owner, p_currency, p_minor_units, p_target, p_review_on, p_milestones);
  if v_result = 'already_saved' then
    -- Re-read after the unique action insert so a concurrent exact retry also
    -- sees the winning transaction's immutable programme details.
    if exists (select 1 from private.sweep_rsu_action_programmes where tenant_id = p_tenant and action_id = p_action
      and option_id = p_option and partners = v_partners and delivery_plan = v_delivery_plan) then return 'already_saved'; end if;
    return 'conflict';
  end if;
  if v_result <> 'saved' then return v_result; end if;

  insert into private.sweep_rsu_action_programmes (tenant_id, action_id, option_id, partners, delivery_plan)
  values (p_tenant, p_action, p_option, v_partners, v_delivery_plan);
  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_PROGRAMME_DRAFT_SAVED', 'CLASS_B_ORGANIZATIONAL', 'rsu_action_plan', p_action::text);
  return 'saved';
end;
$$;

create function public.sweep_save_rsu_programme_draft(
  p_tenant uuid, p_action uuid, p_snapshot uuid, p_finding text, p_proposed_change text,
  p_owner uuid, p_currency text, p_minor_units bigint, p_target double precision, p_review_on date, p_milestones jsonb,
  p_option uuid, p_partners text, p_delivery_plan text
)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_save_rsu_programme_draft(p_tenant, p_action, p_snapshot, p_finding, p_proposed_change,
    p_owner, p_currency, p_minor_units, p_target, p_review_on, p_milestones, p_option, p_partners, p_delivery_plan)
$$;

create function private.sweep_rsu_programme_workspace_detail(p_tenant uuid, p_action uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_detail jsonb; v_programme jsonb;
begin
  v_detail := private.sweep_rsu_action_workspace_detail(p_tenant, p_action);
  if v_detail is null then return null; end if;
  select jsonb_build_object('option', private.sweep_rsu_programme_option_json(source),
    'partners', programme.partners, 'deliveryPlan', programme.delivery_plan) into v_programme
  from private.sweep_rsu_action_programmes as programme
  join public.sweep_knowledge_resources as source on source.tenant_id = programme.tenant_id and source.id = programme.option_id
  where programme.tenant_id = p_tenant and programme.action_id = p_action;
  if v_programme is null then return v_detail; end if;
  return v_detail || jsonb_build_object('programme', v_programme);
end;
$$;

create or replace function public.sweep_rsu_action_workspace_detail(p_tenant uuid, p_action uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_rsu_programme_workspace_detail(p_tenant, p_action)
$$;

create function private.sweep_require_current_programme_option()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_current boolean;
begin
  if tg_table_name = 'sweep_rsu_action_sponsor_decisions' and exists (
    select 1 from private.sweep_rsu_action_sponsor_decisions where tenant_id = new.tenant_id and action_id = new.action_id
  ) then return new; end if;
  select source.is_active and source.review_due_on >= current_date into v_current
  from private.sweep_rsu_action_programmes as programme
  join public.sweep_knowledge_resources as source on source.tenant_id = programme.tenant_id and source.id = programme.option_id
  where programme.tenant_id = new.tenant_id and programme.action_id = new.action_id for share of source;
  if found and not coalesce(v_current, false) then
    raise exception 'The programme option review is unavailable' using errcode = 'PPR01';
  end if;
  return new;
end;
$$;

create trigger sweep_require_current_option_at_sponsor_approval before insert on private.sweep_rsu_action_sponsor_decisions
  for each row when (new.decision = 'APPROVE') execute function private.sweep_require_current_programme_option();
create trigger sweep_require_current_option_at_delivery_start before insert on private.sweep_rsu_action_delivery
  for each row execute function private.sweep_require_current_programme_option();

revoke all on function private.sweep_rsu_programme_option_json(public.sweep_knowledge_resources),
  private.sweep_require_current_programme_option(), private.sweep_rsu_programme_context(uuid,uuid,text),
  public.sweep_rsu_programme_context(uuid,uuid,text), private.sweep_rsu_programme_workspace_detail(uuid,uuid),
  private.sweep_save_rsu_programme_draft(uuid,uuid,uuid,text,text,uuid,text,bigint,double precision,date,jsonb,uuid,text,text),
  public.sweep_save_rsu_programme_draft(uuid,uuid,uuid,text,text,uuid,text,bigint,double precision,date,jsonb,uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_rsu_programme_context(uuid,uuid,text), public.sweep_rsu_programme_context(uuid,uuid,text),
  private.sweep_rsu_programme_workspace_detail(uuid,uuid),
  private.sweep_save_rsu_programme_draft(uuid,uuid,uuid,text,text,uuid,text,bigint,double precision,date,jsonb,uuid,text,text),
  public.sweep_save_rsu_programme_draft(uuid,uuid,uuid,text,text,uuid,text,bigint,double precision,date,jsonb,uuid,text,text)
  to authenticated;
