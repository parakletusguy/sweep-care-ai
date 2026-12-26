-- The planning assistant reads a bounded projection of one released finding.
-- The RPC accepts a fixed task and has no individual, case, or search input.
create function private.sweep_read_rsu_planning_assistant(
  p_tenant uuid, p_snapshot uuid, p_finding text, p_task text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_finding jsonb;
  v_measure text;
  v_options jsonb := '[]'::jsonb;
begin
  if v_actor is null or p_task is null or p_task not in ('CHECK_ACCESS', 'FINDING', 'OPTIONS', 'DRAFT') then return null; end if;

  select finding.measure_code, jsonb_build_object(
    'group', finding.affected_group, 'measure', finding.measure_code, 'measureVersion', finding.measure_version,
    'unit', finding.measure_unit, 'baseline', finding.baseline_value, 'validSubmissions', finding.valid_submissions
  ) into v_measure, v_finding
  from private.sweep_rsu_released_findings as finding
  join private.sweep_rsu_report_release_audience as audience using (tenant_id, snapshot_id)
  join public.sweep_memberships as member on member.tenant_id = audience.tenant_id and member.user_id = audience.user_id
  join public.sweep_tenants as tenant on tenant.id = finding.tenant_id and tenant.is_active
  where finding.tenant_id = p_tenant and finding.snapshot_id = p_snapshot and finding.finding_code = p_finding
    and audience.user_id = v_actor and audience.can_plan_actions and member.is_active
    and finding.valid_submissions >= 15
  for share of audience, member, tenant;
  if not found then return null; end if;
  if p_task = 'CHECK_ACCESS' then return jsonb_build_object('kind', 'CHECK_ACCESS'); end if;

  if p_task in ('OPTIONS', 'DRAFT') then
    select coalesce(jsonb_agg(option.body order by option.title, option.id), '[]'::jsonb) into v_options
    from (
      select source.id, source.title, private.sweep_rsu_programme_option_json(source) as body
      from public.sweep_knowledge_resources as source
      where source.tenant_id = p_tenant and source.programme_measure = v_measure
        and source.audience = array['RSU_PROGRAMME'] and source.is_active and source.review_due_on >= current_date
      order by source.title, source.id
      limit 5 for share of source
    ) as option;
  end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (p_tenant, v_actor, 'RSU_PLANNING_ASSISTANT_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_released_finding', p_snapshot::text,
    jsonb_build_object('findingCode', p_finding, 'task', p_task, 'sourceIds',
      (select coalesce(jsonb_agg(item -> 'id'), '[]'::jsonb) from jsonb_array_elements(v_options) as items(item)),
      'version', 'reviewed-planning-v1'));

  if p_task = 'FINDING' then return jsonb_build_object('kind', p_task, 'finding', v_finding); end if;
  if p_task = 'OPTIONS' then return jsonb_build_object('kind', p_task, 'options', v_options); end if;
  if v_options = '[]'::jsonb then return jsonb_build_object('kind', 'NO_SOURCE'); end if;
  return jsonb_build_object('kind', p_task, 'finding', v_finding, 'options', v_options);
end;
$$;

create function public.sweep_read_rsu_planning_assistant(p_tenant uuid, p_snapshot uuid, p_finding text, p_task text)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_read_rsu_planning_assistant(p_tenant, p_snapshot, p_finding, p_task)
$$;

revoke all on function private.sweep_read_rsu_planning_assistant(uuid,uuid,text,text),
  public.sweep_read_rsu_planning_assistant(uuid,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function private.sweep_read_rsu_planning_assistant(uuid,uuid,text,text),
  public.sweep_read_rsu_planning_assistant(uuid,uuid,text,text) to authenticated;
