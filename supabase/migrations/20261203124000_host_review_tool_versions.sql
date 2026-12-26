-- Administratively verified, adult-only use of an exact instrument in a specified host scenario.
create table private.sweep_host_tool_approvals (
  tenant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  version_id uuid not null,
  scenario text not null check (scenario in ('classroom','centre','training','recovery')),
  label text not null check (char_length(btrim(label)) between 1 and 160),
  purpose text not null check (char_length(btrim(purpose)) between 1 and 1000),
  interpretation_limits text not null check (char_length(btrim(interpretation_limits)) between 1 and 1000),
  estimated_seconds integer not null check (estimated_seconds > 0),
  approved_by uuid not null references auth.users(id),
  approved_at timestamptz not null default statement_timestamp(),
  withdrawn_at timestamptz,
  instrument_digest bytea not null check (octet_length(instrument_digest) = 32),
  primary key (tenant_id, id),
  foreign key (version_id, tenant_id) references public.sweep_assessment_versions(id, tenant_id)
);
create index sweep_host_tool_approval_instrument_idx on private.sweep_host_tool_approvals(version_id, tenant_id);
create index sweep_host_tool_approval_reviewer_idx on private.sweep_host_tool_approvals(approved_by);
create index sweep_host_tool_approval_scenario_idx on private.sweep_host_tool_approvals(tenant_id, scenario) where withdrawn_at is null;

create table private.sweep_host_review_tool_bindings (
  tenant_id uuid not null,
  draft_id uuid not null,
  revision integer not null,
  approval_id uuid not null,
  bound_at timestamptz not null default statement_timestamp(),
  primary key (tenant_id, draft_id, revision),
  foreign key (tenant_id, draft_id, revision) references public.sweep_host_campaign_review_copies(tenant_id, draft_id, revision),
  foreign key (tenant_id, approval_id) references private.sweep_host_tool_approvals(tenant_id, id)
);
create index sweep_host_review_tool_approval_idx on private.sweep_host_review_tool_bindings(tenant_id, approval_id);
alter table private.sweep_host_tool_approvals enable row level security;
alter table private.sweep_host_tool_approvals force row level security;
alter table private.sweep_host_review_tool_bindings enable row level security;
alter table private.sweep_host_review_tool_bindings force row level security;
revoke all on private.sweep_host_tool_approvals, private.sweep_host_review_tool_bindings from public, anon, authenticated, service_role;
create trigger sweep_host_review_tool_binding_immutable before update on private.sweep_host_review_tool_bindings
  for each row execute function private.sweep_reject_immutable_row();

-- Retain prior approvals. Withdraw one and record a new approval if evidence changes.
create function private.sweep_guard_host_tool_approval()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.withdrawn_at is not null or new.withdrawn_at is null
    or (to_jsonb(new) - 'withdrawn_at') is distinct from (to_jsonb(old) - 'withdrawn_at') then
    raise exception 'An approved host tool can only be withdrawn' using errcode = '55000';
  end if;
  return new;
end;
$$;
create trigger sweep_guard_host_tool_approval before update on private.sweep_host_tool_approvals
  for each row execute function private.sweep_guard_host_tool_approval();

create function private.sweep_host_instrument_digest(p_definition jsonb, p_scoring jsonb)
returns bytea language sql immutable strict set search_path = '' as $$
  select sha256(convert_to(jsonb_build_array(p_definition, p_scoring)::text, 'UTF8'))
$$;

-- Scenario and membership come from the saved copy and database, never from the browser.
create function private.sweep_host_review_tool_scope(p_tenant uuid, p_draft uuid, p_revision integer)
returns text language sql stable security invoker set search_path = '' as $$
  select copy.scenario from public.sweep_host_campaign_review_copies as copy
  join public.sweep_host_campaign_drafts as draft on draft.tenant_id = copy.tenant_id and draft.id = copy.draft_id
  join public.sweep_tenants as tenant on tenant.id = draft.tenant_id and tenant.is_active
  join public.sweep_memberships as member on member.tenant_id = tenant.id and member.user_id = (select auth.uid()) and member.is_active
  where copy.tenant_id = p_tenant and copy.draft_id = p_draft and copy.revision = p_revision
    and (member.role = 'ORG_ADMIN' or (draft.created_by = member.user_id and member.role in ('WELLBEING_PROFESSIONAL', 'TRAINER_FACILITATOR')))
$$;

create function private.sweep_read_host_review_tools(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_scenario text := private.sweep_host_review_tool_scope(p_tenant, p_draft, p_revision);
begin
  if v_scenario is null then return null; end if;
  return (
    select jsonb_build_object(
      'selected', (jsonb_agg(tool) filter (where bound)) -> 0,
      'available', coalesce(jsonb_agg(tool order by tool ->> 'label', tool ->> 'approvalId') filter (where current_tool), '[]'::jsonb)
    ) from (
      select jsonb_build_object('approvalId', approval.id, 'version', version.version, 'label', approval.label,
        'purpose', approval.purpose, 'limits', approval.interpretation_limits, 'seconds', approval.estimated_seconds,
        'current', ready.current_tool) as tool, ready.current_tool, binding.approval_id is not null as bound
      from private.sweep_host_tool_approvals as approval
      join public.sweep_assessment_versions as version on version.tenant_id = approval.tenant_id and version.id = approval.version_id
      join public.sweep_assessments as assessment on assessment.tenant_id = version.tenant_id and assessment.id = version.assessment_id
      left join private.sweep_host_review_tool_bindings as binding on binding.tenant_id = approval.tenant_id
        and binding.approval_id = approval.id and binding.draft_id = p_draft and binding.revision = p_revision
      cross join lateral (select approval.withdrawn_at is null and assessment.status = 'PUBLISHED' and version.published_at is not null
        and approval.instrument_digest = private.sweep_host_instrument_digest(version.definition, version.scoring_rules) as current_tool) as ready
      where approval.tenant_id = p_tenant and approval.scenario = v_scenario and (ready.current_tool or binding.approval_id is not null)
    ) as tools
  );
end;
$$;

create function private.sweep_bind_host_review_tool(p_tenant uuid, p_draft uuid, p_revision integer, p_approval uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_scenario text := private.sweep_host_review_tool_scope(p_tenant, p_draft, p_revision);
begin
  if v_actor is null or v_scenario is null or p_approval is null then return 'unavailable'; end if;
  perform 1 from public.sweep_memberships as member join public.sweep_tenants as tenant on tenant.id = member.tenant_id
  where member.tenant_id = p_tenant and member.user_id = v_actor and member.is_active and tenant.is_active
  for share of member, tenant;
  if not found or private.sweep_host_review_tool_scope(p_tenant, p_draft, p_revision) is distinct from v_scenario then return 'unavailable'; end if;

  perform 1 from private.sweep_host_tool_approvals as approval
  join public.sweep_assessment_versions as version on version.tenant_id = approval.tenant_id and version.id = approval.version_id
  join public.sweep_assessments as assessment on assessment.tenant_id = version.tenant_id and assessment.id = version.assessment_id
  where approval.tenant_id = p_tenant and approval.id = p_approval and approval.scenario = v_scenario and approval.withdrawn_at is null
    and version.published_at is not null and assessment.status = 'PUBLISHED'
    and approval.instrument_digest = private.sweep_host_instrument_digest(version.definition, version.scoring_rules)
  for share of approval, version, assessment;
  if not found then return 'tool_unavailable'; end if;

  insert into private.sweep_host_review_tool_bindings (tenant_id,draft_id,revision,approval_id)
  values (p_tenant,p_draft,p_revision,p_approval) on conflict do nothing;
  if not found then
    if exists (select 1 from private.sweep_host_review_tool_bindings where tenant_id=p_tenant and draft_id=p_draft
      and revision=p_revision and approval_id=p_approval) then return 'already_bound'; end if;
    return 'conflict';
  end if;
  insert into public.sweep_audit_events (tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values (p_tenant,v_actor,'HOST_REVIEW_TOOL_BOUND','CLASS_B_ORGANIZATIONAL','host_campaign_draft',p_draft::text,
    jsonb_build_object('revision',p_revision,'approvalId',p_approval));
  return 'bound';
end;
$$;

create function public.sweep_read_host_review_tools(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_read_host_review_tools(p_tenant,p_draft,p_revision)
$$;
create function public.sweep_bind_host_review_tool(p_tenant uuid, p_draft uuid, p_revision integer, p_approval uuid)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_bind_host_review_tool(p_tenant,p_draft,p_revision,p_approval)
$$;

revoke all on function private.sweep_guard_host_tool_approval(), private.sweep_host_instrument_digest(jsonb,jsonb),
  private.sweep_host_review_tool_scope(uuid,uuid,integer), private.sweep_read_host_review_tools(uuid,uuid,integer),
  public.sweep_read_host_review_tools(uuid,uuid,integer), private.sweep_bind_host_review_tool(uuid,uuid,integer,uuid),
  public.sweep_bind_host_review_tool(uuid,uuid,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function private.sweep_read_host_review_tools(uuid,uuid,integer), public.sweep_read_host_review_tools(uuid,uuid,integer),
  private.sweep_bind_host_review_tool(uuid,uuid,integer,uuid), public.sweep_bind_host_review_tool(uuid,uuid,integer,uuid) to authenticated;
