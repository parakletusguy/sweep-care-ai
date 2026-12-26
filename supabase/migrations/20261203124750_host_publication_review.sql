-- Appointments are made through the institution's verified administrative process.
create table private.sweep_host_publication_approvers (
  tenant_id uuid primary key,
  user_id uuid not null,
  foreign key (tenant_id, user_id) references public.sweep_memberships(tenant_id, user_id) on delete cascade
);

create table private.sweep_host_publication_submissions (
  tenant_id uuid not null,
  draft_id uuid not null,
  revision integer not null,
  privacy_notice text not null check (char_length(btrim(privacy_notice, E' \t\n\r')) between 1 and 8000),
  submitted_by uuid not null references auth.users(id),
  submitted_at timestamptz not null default statement_timestamp(),
  primary key (tenant_id, draft_id, revision),
  foreign key (tenant_id, draft_id, revision)
    references public.sweep_host_campaign_review_copies(tenant_id, draft_id, revision)
);

create table private.sweep_host_publication_decisions (
  tenant_id uuid not null,
  draft_id uuid not null,
  revision integer not null,
  decision text not null check (decision in ('approved', 'changes_requested')),
  decided_by uuid not null references auth.users(id),
  decided_at timestamptz not null default statement_timestamp(),
  primary key (tenant_id, draft_id, revision),
  foreign key (tenant_id, draft_id, revision)
    references private.sweep_host_publication_submissions(tenant_id, draft_id, revision)
);

create index sweep_host_publication_submitter_idx on private.sweep_host_publication_submissions(submitted_by);
create index sweep_host_publication_decider_idx on private.sweep_host_publication_decisions(decided_by);
alter table private.sweep_host_publication_approvers enable row level security;
alter table private.sweep_host_publication_approvers force row level security;
alter table private.sweep_host_publication_submissions enable row level security;
alter table private.sweep_host_publication_submissions force row level security;
alter table private.sweep_host_publication_decisions enable row level security;
alter table private.sweep_host_publication_decisions force row level security;
revoke all on private.sweep_host_publication_approvers, private.sweep_host_publication_submissions,
  private.sweep_host_publication_decisions from public, anon, authenticated, service_role;
create trigger sweep_host_publication_submission_immutable before update on private.sweep_host_publication_submissions
  for each row execute function private.sweep_reject_immutable_row();
create trigger sweep_host_publication_decision_immutable before update on private.sweep_host_publication_decisions
  for each row execute function private.sweep_reject_immutable_row();

-- Intended for callers that have independently authorized access to the revision.
create function private.sweep_host_publication_material(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'copy', jsonb_build_object('revision', copy.revision, 'scenario', copy.scenario, 'title', copy.title,
      'audience_label', copy.audience_label, 'privacy_mode', copy.privacy_mode, 'opens_on', copy.opens_on,
      'closes_on', copy.closes_on, 'saved_at', copy.saved_at),
    'currentRevision', draft.revision = copy.revision,
    'datesReady', copy.opens_on is not null and copy.closes_on is not null and copy.opens_on < copy.closes_on
      and copy.closes_on >= (statement_timestamp() at time zone 'Africa/Lagos')::date,
    'tool', case when version.id is not null then jsonb_build_object('approvalId', approval.id, 'version', version.version,
      'label', approval.label, 'purpose', approval.purpose, 'limits', approval.interpretation_limits,
      'seconds', approval.estimated_seconds, 'current', approval.withdrawn_at is null
        and assessment.status = 'PUBLISHED' and version.published_at is not null
        and approval.instrument_digest = private.sweep_host_instrument_digest(version.definition, version.scoring_rules)) end,
    'supportDirectoryId', case when exists (select 1 from sweep_guest.read_support_directory(page.public_id)) then page.public_id end
  )
  from public.sweep_host_campaign_review_copies as copy
  join public.sweep_host_campaign_drafts as draft on draft.tenant_id = copy.tenant_id and draft.id = copy.draft_id
  left join private.sweep_host_review_tool_bindings as binding on binding.tenant_id = copy.tenant_id
    and binding.draft_id = copy.draft_id and binding.revision = copy.revision
  left join private.sweep_host_tool_approvals as approval on approval.tenant_id = binding.tenant_id
    and approval.id = binding.approval_id and approval.scenario = copy.scenario
  left join public.sweep_assessment_versions as version on version.tenant_id = approval.tenant_id and version.id = approval.version_id
  left join public.sweep_assessments as assessment on assessment.tenant_id = version.tenant_id and assessment.id = version.assessment_id
  left join private.sweep_host_review_support_routes as route on route.tenant_id = copy.tenant_id
    and route.draft_id = copy.draft_id and route.revision = copy.revision
  left join public.sweep_support_public_pages as page on page.tenant_id = copy.tenant_id and page.public_id = route.directory_id
  where copy.tenant_id = p_tenant and copy.draft_id = p_draft and copy.revision = p_revision
$$;

create function private.sweep_host_publication_is_ready(p_material jsonb)
returns boolean language sql immutable security invoker set search_path = '' as $$
  select coalesce(p_material -> 'currentRevision' = 'true'::jsonb and p_material -> 'datesReady' = 'true'::jsonb
    and p_material #> '{tool,current}' = 'true'::jsonb and p_material ->> 'supportDirectoryId' is not null, false)
$$;

create function private.sweep_read_host_publication_review(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select material.value || jsonb_build_object('ready', private.sweep_host_publication_is_ready(material.value),
    'canSubmit', scope.can_submit, 'canDecide', appointment.user_id is not null,
    'notice', submission.privacy_notice, 'decision', decision.decision)
  from public.sweep_memberships as member
  join public.sweep_tenants as tenant on tenant.id = member.tenant_id and tenant.is_active
  left join private.sweep_host_publication_approvers as appointment on appointment.tenant_id = member.tenant_id and appointment.user_id = member.user_id
  left join private.sweep_host_publication_submissions as submission on submission.tenant_id = tenant.id
    and submission.draft_id = p_draft and submission.revision = p_revision
  left join private.sweep_host_publication_decisions as decision on decision.tenant_id = submission.tenant_id
    and decision.draft_id = submission.draft_id and decision.revision = submission.revision
  cross join lateral (select private.sweep_host_review_tool_scope(p_tenant, p_draft, p_revision) is not null as can_submit) as scope
  cross join lateral (select private.sweep_host_publication_material(p_tenant, p_draft, p_revision) as value) as material
  where member.tenant_id = p_tenant and member.user_id = (select auth.uid()) and member.is_active
    and (scope.can_submit or (appointment.user_id is not null and submission.revision is not null))
$$;

create function private.sweep_submit_host_publication_review(p_tenant uuid, p_draft uuid, p_revision integer, p_notice text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_notice text := btrim(p_notice, E' \t\n\r');
  v_previous text;
begin
  if private.sweep_host_review_tool_scope(p_tenant, p_draft, p_revision) is null then return 'unavailable'; end if;
  perform 1 from public.sweep_memberships as member
  join public.sweep_tenants as tenant on tenant.id = member.tenant_id and tenant.is_active
  join public.sweep_host_campaign_drafts as draft on draft.tenant_id = tenant.id and draft.id = p_draft
  where member.tenant_id = p_tenant and member.user_id = v_actor and member.is_active
  for share of member, tenant for update of draft;
  if not found or private.sweep_host_review_tool_scope(p_tenant, p_draft, p_revision) is null then return 'unavailable'; end if;
  if v_notice is null or char_length(v_notice) not between 1 and 8000 then return 'invalid_notice'; end if;

  select privacy_notice into v_previous from private.sweep_host_publication_submissions
  where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision;
  if found then
    if v_previous = v_notice then return 'already_submitted'; end if;
    return 'conflict';
  end if;
  if not private.sweep_host_publication_is_ready(private.sweep_host_publication_material(p_tenant, p_draft, p_revision)) then
    return 'not_ready';
  end if;

  insert into private.sweep_host_publication_submissions(tenant_id,draft_id,revision,privacy_notice,submitted_by)
  values (p_tenant,p_draft,p_revision,v_notice,v_actor);
  insert into public.sweep_audit_events (tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values (p_tenant,v_actor,'HOST_PUBLICATION_REVIEW_SUBMITTED','CLASS_B_ORGANIZATIONAL','host_campaign_draft',p_draft::text,
    jsonb_build_object('revision',p_revision));
  return 'submitted';
end;
$$;

create function private.sweep_decide_host_publication_review(p_tenant uuid, p_draft uuid, p_revision integer, p_decision text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_material jsonb;
  v_previous text;
begin
  perform 1 from private.sweep_host_publication_approvers as appointment
  join public.sweep_memberships as member on member.tenant_id = appointment.tenant_id and member.user_id = appointment.user_id and member.is_active
  join public.sweep_tenants as tenant on tenant.id = appointment.tenant_id and tenant.is_active
  join public.sweep_host_campaign_drafts as draft on draft.tenant_id = tenant.id and draft.id = p_draft
  where appointment.tenant_id = p_tenant and appointment.user_id = v_actor
  for share of appointment, member, tenant for update of draft;
  if not found or not exists (select 1 from private.sweep_host_publication_submissions
    where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision) then return 'unavailable'; end if;
  if p_decision is null or p_decision not in ('approved', 'changes_requested') then return 'invalid_decision'; end if;

  select decision into v_previous from private.sweep_host_publication_decisions
  where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision;
  if found then
    if v_previous = p_decision then return 'already_decided'; end if;
    return 'conflict';
  end if;
  v_material := private.sweep_host_publication_material(p_tenant, p_draft, p_revision);
  if v_material -> 'currentRevision' is distinct from 'true'::jsonb
    or (p_decision = 'approved' and not private.sweep_host_publication_is_ready(v_material)) then return 'not_ready'; end if;

  insert into private.sweep_host_publication_decisions(tenant_id,draft_id,revision,decision,decided_by)
  values (p_tenant,p_draft,p_revision,p_decision,v_actor);
  insert into public.sweep_audit_events (tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values (p_tenant,v_actor,'HOST_PUBLICATION_REVIEW_DECIDED','CLASS_B_ORGANIZATIONAL','host_campaign_draft',p_draft::text,
    jsonb_build_object('revision',p_revision,'decision',p_decision));
  return 'decided';
end;
$$;

create function public.sweep_read_host_publication_review(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_read_host_publication_review(p_tenant, p_draft, p_revision)
$$;
create function public.sweep_submit_host_publication_review(p_tenant uuid, p_draft uuid, p_revision integer, p_notice text)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_submit_host_publication_review(p_tenant, p_draft, p_revision, p_notice)
$$;
create function public.sweep_decide_host_publication_review(p_tenant uuid, p_draft uuid, p_revision integer, p_decision text)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_decide_host_publication_review(p_tenant, p_draft, p_revision, p_decision)
$$;

revoke all on function private.sweep_host_publication_material(uuid,uuid,integer), private.sweep_host_publication_is_ready(jsonb),
  private.sweep_read_host_publication_review(uuid,uuid,integer), public.sweep_read_host_publication_review(uuid,uuid,integer),
  private.sweep_submit_host_publication_review(uuid,uuid,integer,text), public.sweep_submit_host_publication_review(uuid,uuid,integer,text),
  private.sweep_decide_host_publication_review(uuid,uuid,integer,text), public.sweep_decide_host_publication_review(uuid,uuid,integer,text)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_read_host_publication_review(uuid,uuid,integer), public.sweep_read_host_publication_review(uuid,uuid,integer),
  private.sweep_submit_host_publication_review(uuid,uuid,integer,text), public.sweep_submit_host_publication_review(uuid,uuid,integer,text),
  private.sweep_decide_host_publication_review(uuid,uuid,integer,text), public.sweep_decide_host_publication_review(uuid,uuid,integer,text)
  to authenticated;
