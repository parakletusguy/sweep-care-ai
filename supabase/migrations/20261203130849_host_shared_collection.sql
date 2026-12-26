-- Verified host and retention decisions for an approved revision. The deployment
-- operator records this clearance after receiving the institutional decision.
create table private.sweep_host_collection_clearances (
  tenant_id uuid not null,
  draft_id uuid not null,
  revision integer not null,
  answer_delete_on date not null,
  primary key (tenant_id, draft_id, revision),
  foreign key (tenant_id, draft_id, revision)
    references private.sweep_host_publication_decisions(tenant_id, draft_id, revision)
);

create table private.sweep_host_collections (
  tenant_id uuid not null,
  draft_id uuid not null,
  revision integer not null,
  reference uuid not null unique default gen_random_uuid(),
  published_by uuid not null references auth.users(id),
  published_at timestamptz not null default statement_timestamp(),
  closed_by uuid references auth.users(id),
  closed_at timestamptz,
  primary key (tenant_id, draft_id, revision),
  unique (tenant_id, reference),
  foreign key (tenant_id, draft_id, revision)
    references private.sweep_host_collection_clearances(tenant_id, draft_id, revision),
  check ((closed_by is null) = (closed_at is null))
);

create table private.sweep_host_collection_receipts (
  tenant_id uuid not null,
  campaign_id uuid not null,
  locator bytea not null check (octet_length(locator) = 32),
  comparison bytea not null check (octet_length(comparison) = 32),
  primary key (tenant_id, campaign_id, locator),
  foreign key (tenant_id, campaign_id) references private.sweep_host_collections(tenant_id, reference)
);

-- Approved versions are resolved through the immutable collection reference.
-- No respondent, receipt locator or fine-grained time is stored with an answer.
create table private.sweep_host_collection_answers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  campaign_id uuid not null,
  submitted_on date not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'array'),
  foreign key (tenant_id, campaign_id) references private.sweep_host_collections(tenant_id, reference)
);

create index sweep_host_collection_publisher_idx on private.sweep_host_collections(published_by);
create index sweep_host_collection_closer_idx on private.sweep_host_collections(closed_by);
create index sweep_host_collection_answers_campaign_idx on private.sweep_host_collection_answers(tenant_id, campaign_id);
alter table private.sweep_host_collection_clearances enable row level security;
alter table private.sweep_host_collections enable row level security;
alter table private.sweep_host_collection_receipts enable row level security;
alter table private.sweep_host_collection_answers enable row level security;
alter table private.sweep_host_collection_clearances force row level security;
alter table private.sweep_host_collections force row level security;
alter table private.sweep_host_collection_receipts force row level security;
alter table private.sweep_host_collection_answers force row level security;
revoke all on private.sweep_host_collection_clearances, private.sweep_host_collections,
  private.sweep_host_collection_receipts, private.sweep_host_collection_answers from public, anon, authenticated, service_role;
create trigger sweep_host_collection_clearance_immutable before update on private.sweep_host_collection_clearances
  for each row execute function private.sweep_reject_immutable_row();
create trigger sweep_host_collection_answer_immutable before update on private.sweep_host_collection_answers
  for each row execute function private.sweep_reject_immutable_row();
create trigger sweep_host_collection_receipt_immutable before update on private.sweep_host_collection_receipts
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_host_collection_questionnaire(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('noticeVersion', 'notice-' || p_draft || '-' || p_revision,
    'questionnaireVersion', version.id, 'items', version.definition #> '{anonymousQuestionnaire,items}')
  from private.sweep_host_review_tool_bindings as binding
  join private.sweep_host_tool_approvals as approval on approval.tenant_id = binding.tenant_id and approval.id = binding.approval_id
  join public.sweep_assessment_versions as version on version.tenant_id = approval.tenant_id and version.id = approval.version_id
  where binding.tenant_id = p_tenant and binding.draft_id = p_draft and binding.revision = p_revision
    and case when jsonb_typeof(version.definition #> '{anonymousQuestionnaire,items}') = 'array'
      then jsonb_array_length(version.definition #> '{anonymousQuestionnaire,items}') > 0 else false end
$$;

create function private.sweep_host_collection_presentation(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select version.definition #> '{anonymousQuestionnaire,presentation}'
  from private.sweep_host_review_tool_bindings as binding
  join private.sweep_host_tool_approvals as approval on approval.tenant_id = binding.tenant_id and approval.id = binding.approval_id
  join public.sweep_assessment_versions as version on version.tenant_id = approval.tenant_id and version.id = approval.version_id
  where binding.tenant_id = p_tenant and binding.draft_id = p_draft and binding.revision = p_revision
    and jsonb_typeof(version.definition #> '{anonymousQuestionnaire,presentation}') = 'object'
$$;

create function private.sweep_read_host_collection_status(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('canPublish', coalesce((review.data ->> 'canDecide')::boolean
    and review.data ->> 'decision' = 'approved' and review.data #>> '{copy,privacy_mode}' = 'anonymous'
    and (review.data ->> 'ready')::boolean and clearance.answer_delete_on > (review.data #>> '{copy,closes_on}')::date
    and private.sweep_host_collection_questionnaire(p_tenant, p_draft, p_revision) is not null
    and private.sweep_host_collection_presentation(p_tenant, p_draft, p_revision) is not null
    and collection.reference is null, false),
    'canClose', collection.reference is not null and collection.closed_at is null and
      (coalesce((review.data ->> 'canDecide')::boolean, false) or coalesce((review.data ->> 'canSubmit')::boolean, false)),
    'reference', collection.reference, 'closed', collection.closed_at is not null)
  from (select private.sweep_read_host_publication_review(p_tenant, p_draft, p_revision) as data) as review
  left join private.sweep_host_collection_clearances as clearance on clearance.tenant_id = p_tenant
    and clearance.draft_id = p_draft and clearance.revision = p_revision
  left join private.sweep_host_collections as collection on collection.tenant_id = clearance.tenant_id
    and collection.draft_id = clearance.draft_id and collection.revision = clearance.revision
  where review.data is not null
$$;

create function private.sweep_publish_host_collection(p_tenant uuid, p_draft uuid, p_revision integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
begin
  perform 1 from private.sweep_host_publication_approvers as appointment
  join public.sweep_memberships as member on member.tenant_id = appointment.tenant_id and member.user_id = appointment.user_id and member.is_active
  join public.sweep_tenants as tenant on tenant.id = member.tenant_id and tenant.is_active
  join public.sweep_host_campaign_drafts as draft on draft.tenant_id = tenant.id and draft.id = p_draft
  where appointment.tenant_id = p_tenant and appointment.user_id = v_actor
  for share of appointment, member, tenant for update of draft;
  if not found then return 'unavailable'; end if;
  if exists (select 1 from private.sweep_host_collections where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision) then
    return 'already_published';
  end if;
  if private.sweep_read_host_collection_status(p_tenant, p_draft, p_revision) -> 'canPublish' is distinct from 'true'::jsonb then
    return 'not_ready';
  end if;
  if exists (
    select 1 from private.sweep_host_collections as collection
    join public.sweep_host_campaign_review_copies as copy using (tenant_id, draft_id, revision)
    where collection.tenant_id = p_tenant and collection.draft_id = p_draft
      and collection.closed_at is null and copy.closes_on >= v_today
  ) then return 'existing_collection'; end if;

  insert into private.sweep_host_collections(tenant_id,draft_id,revision,published_by)
  values (p_tenant,p_draft,p_revision,v_actor);
  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values(p_tenant,v_actor,'HOST_COLLECTION_PUBLISHED','CLASS_B_ORGANIZATIONAL','host_campaign_draft',p_draft::text,
    jsonb_build_object('revision',p_revision));
  return 'published';
end;
$$;

create function private.sweep_close_host_collection(p_tenant uuid, p_draft uuid, p_revision integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_review jsonb;
begin
  perform 1 from public.sweep_memberships as member
  join public.sweep_tenants as tenant on tenant.id = member.tenant_id and tenant.is_active
  join public.sweep_host_campaign_drafts as draft on draft.tenant_id = tenant.id and draft.id = p_draft
  where member.tenant_id = p_tenant and member.user_id = v_actor and member.is_active
  for share of member, tenant for update of draft;
  if not found then return 'unavailable'; end if;
  v_review := private.sweep_read_host_publication_review(p_tenant, p_draft, p_revision);
  if (v_review -> 'canDecide' is distinct from 'true'::jsonb and v_review -> 'canSubmit' is distinct from 'true'::jsonb) then
    return 'unavailable';
  end if;

  update private.sweep_host_collections set closed_at = statement_timestamp(), closed_by = v_actor
  where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision and closed_at is null;
  if not found then
    if exists (select 1 from private.sweep_host_collections where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision) then
      return 'already_closed';
    end if;
    return 'unavailable';
  end if;
  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values(p_tenant,v_actor,'HOST_COLLECTION_CLOSED','CLASS_B_ORGANIZATIONAL','host_campaign_draft',p_draft::text,
    jsonb_build_object('revision',p_revision));
  return 'closed';
end;
$$;

-- Only the dedicated server role may resolve a shared link or place an answer.
-- An immutable released revision can continue collecting while the host drafts
-- revisions for a later wave. Withdrawn evidence still closes the public path.
create function private.sweep_load_open_host_collection(p_reference uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', collection.reference, 'title', copy.title, 'notice', submission.privacy_notice,
    'supportDirectoryId', evidence.material -> 'supportDirectoryId',
    'definition', private.sweep_host_collection_questionnaire(copy.tenant_id, copy.draft_id, copy.revision),
    'presentation', private.sweep_host_collection_presentation(copy.tenant_id, copy.draft_id, copy.revision))
  from private.sweep_host_collections as collection
  join public.sweep_tenants as tenant on tenant.id = collection.tenant_id and tenant.is_active
  join public.sweep_host_campaign_review_copies as copy using (tenant_id, draft_id, revision)
  join private.sweep_host_publication_submissions as submission using (tenant_id, draft_id, revision)
  cross join lateral (select private.sweep_host_publication_material(copy.tenant_id, copy.draft_id, copy.revision) as material) as evidence
  where collection.reference = p_reference and collection.closed_at is null and copy.privacy_mode = 'anonymous'
    and (statement_timestamp() at time zone 'Africa/Lagos')::date between copy.opens_on and copy.closes_on
    and evidence.material #> '{tool,current}' = 'true'::jsonb and evidence.material ->> 'supportDirectoryId' is not null
$$;

-- Enforce structured response codes at storage too. The request validator
-- separately checks consent, normalizes option order and bounds the input stream.
create function private.sweep_host_collection_allows_answers(p_definition jsonb, p_answers jsonb)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare
  v_answers jsonb;
  v_item jsonb;
  v_response jsonb;
  v_options jsonb;
  v_applies boolean;
begin
  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_typeof(p_definition -> 'items') is distinct from 'array'
    or octet_length(p_answers::text) > 65536 then return false; end if;
  if exists (select 1 from jsonb_array_elements(p_answers) as answer(value)
    where jsonb_typeof(answer.value) is distinct from 'object'
      or jsonb_typeof(answer.value -> 'itemCode') is distinct from 'string'
      or jsonb_typeof(answer.value -> 'response') is distinct from 'object'
      or answer.value - array['itemCode','response'] <> '{}'::jsonb
      or answer.value ->> 'itemCode' !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$') then return false; end if;
  select coalesce(jsonb_object_agg(answer.value ->> 'itemCode', answer.value -> 'response'), '{}'::jsonb) into v_answers
  from jsonb_array_elements(p_answers) as answer(value);
  if jsonb_array_length(p_answers) <> (select count(*) from jsonb_object_keys(v_answers)) then return false; end if;

  for v_item in select value from jsonb_array_elements(p_definition -> 'items') loop
    v_response := v_answers -> (v_item ->> 'code');
    v_applies := not (v_item ? 'when') or coalesce(
      (v_answers -> (v_item #>> '{when,itemCode}') -> 'optionCodes')
        ?| array(select jsonb_array_elements_text(v_item #> '{when,anyOf}')), false);
    if (not v_applies and v_response is not null)
      or (v_applies and v_item -> 'required' = 'true'::jsonb and v_response is null) then return false; end if;
    if v_response is null then continue; end if;
    if v_response ->> 'status' = 'answered' then
      v_options := v_response -> 'optionCodes';
      if v_response - array['status','optionCodes'] <> '{}'::jsonb
        or jsonb_typeof(v_options) is distinct from 'array' then return false; end if;
      if (v_options <@ (v_item -> 'optionCodes')) is not true or jsonb_array_length(v_options) not between 1 and (v_item ->> 'maxSelections')::integer
        or jsonb_array_length(v_options) <> (select count(distinct value) from jsonb_array_elements(v_options)) then return false; end if;
    elsif v_response - 'status' <> '{}'::jsonb
      or ((v_item -> 'allowedNonAnswers') ? (v_response ->> 'status')) is not true then return false;
    end if;
  end loop;
  return not exists (select 1 from jsonb_object_keys(v_answers) as answer(code)
    where not exists (select 1 from jsonb_array_elements(p_definition -> 'items') as item(value) where item.value ->> 'code' = answer.code));
end;
$$;

create function private.sweep_write_host_collection_answer(
  p_reference uuid, p_notice_version text, p_questionnaire_version text, p_locator bytea, p_comparison bytea, p_answers jsonb
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
  v_definition jsonb;
  v_existing bytea;
begin
  select tenant_id into v_tenant from private.sweep_host_collections where reference = p_reference and closed_at is null for share;
  if not found then return 'campaign_unavailable'; end if;
  v_definition := private.sweep_load_open_host_collection(p_reference) -> 'definition';
  if v_definition is null or v_definition = 'null'::jsonb then return 'campaign_unavailable'; end if;
  if v_definition ->> 'noticeVersion' is distinct from p_notice_version
    or v_definition ->> 'questionnaireVersion' is distinct from p_questionnaire_version then return 'version_mismatch'; end if;
  if p_locator is null or octet_length(p_locator) <> 32 or p_comparison is null or octet_length(p_comparison) <> 32
    or not private.sweep_host_collection_allows_answers(v_definition, p_answers) then
    raise exception 'Invalid canonical submission' using errcode = '22023';
  end if;

  insert into private.sweep_host_collection_receipts(tenant_id,campaign_id,locator,comparison)
  values(v_tenant,p_reference,p_locator,p_comparison) on conflict do nothing;
  if found then
    insert into private.sweep_host_collection_answers(tenant_id,campaign_id,submitted_on,payload)
    values(v_tenant,p_reference,(statement_timestamp() at time zone 'Africa/Lagos')::date,p_answers);
    return 'accepted';
  end if;
  select comparison into strict v_existing from private.sweep_host_collection_receipts
  where tenant_id = v_tenant and campaign_id = p_reference and locator = p_locator;
  if v_existing = p_comparison then return 'replayed'; end if;
  return 'attempt_conflict';
end;
$$;

create function public.sweep_read_host_collection_status(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_read_host_collection_status(p_tenant,p_draft,p_revision)
$$;
create function public.sweep_publish_host_collection(p_tenant uuid, p_draft uuid, p_revision integer)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_publish_host_collection(p_tenant,p_draft,p_revision)
$$;
create function public.sweep_close_host_collection(p_tenant uuid, p_draft uuid, p_revision integer)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_close_host_collection(p_tenant,p_draft,p_revision)
$$;

create role sweep_survey_intake nologin;
grant usage on schema private to sweep_survey_intake;
revoke all on function private.sweep_host_collection_questionnaire(uuid,uuid,integer),
  private.sweep_host_collection_presentation(uuid,uuid,integer),
  private.sweep_read_host_collection_status(uuid,uuid,integer), public.sweep_read_host_collection_status(uuid,uuid,integer),
  private.sweep_publish_host_collection(uuid,uuid,integer), public.sweep_publish_host_collection(uuid,uuid,integer),
  private.sweep_close_host_collection(uuid,uuid,integer), public.sweep_close_host_collection(uuid,uuid,integer),
  private.sweep_load_open_host_collection(uuid), private.sweep_host_collection_allows_answers(jsonb,jsonb),
  private.sweep_write_host_collection_answer(uuid,text,text,bytea,bytea,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_read_host_collection_status(uuid,uuid,integer), public.sweep_read_host_collection_status(uuid,uuid,integer),
  private.sweep_publish_host_collection(uuid,uuid,integer), public.sweep_publish_host_collection(uuid,uuid,integer),
  private.sweep_close_host_collection(uuid,uuid,integer), public.sweep_close_host_collection(uuid,uuid,integer)
  to authenticated;
grant execute on function private.sweep_load_open_host_collection(uuid),
  private.sweep_write_host_collection_answer(uuid,text,text,bytea,bytea,jsonb) to sweep_survey_intake;
