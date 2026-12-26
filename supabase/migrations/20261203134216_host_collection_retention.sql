alter table private.sweep_host_collections
  add column raw_purge_due_on date,
  add column raw_purged_at timestamptz,
  add constraint sweep_host_collection_purge_evidence_check check (
    (raw_purge_due_on is null and raw_purged_at is null)
    or (raw_purge_due_on is not null and raw_purged_at is not null
      and (raw_purged_at at time zone 'Africa/Lagos')::date >= raw_purge_due_on)
  );

create index sweep_host_collection_unpurged_idx on private.sweep_host_collections(tenant_id, draft_id, revision)
  where raw_purged_at is null;

-- An early closure moves the deadline by the same number of days as the
-- closure. A late manual closure cannot extend the approved deadline.
create function private.sweep_host_collection_deletion_date(p_window_end date, p_closed_at timestamptz, p_approved_date date)
returns date language sql immutable security invoker set search_path = '' as $$
  select case when p_closed_at is null then p_approved_date
    else least(p_approved_date, (p_closed_at at time zone 'Africa/Lagos')::date + (p_approved_date - p_window_end))
  end
$$;

create or replace function private.sweep_read_host_collection_status(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('canPublish', coalesce((review.data ->> 'canDecide')::boolean
    and review.data ->> 'decision' = 'approved' and review.data #>> '{copy,privacy_mode}' = 'anonymous'
    and (review.data ->> 'ready')::boolean and clearance.answer_delete_on > timing.window_end
    and private.sweep_host_collection_questionnaire(p_tenant, p_draft, p_revision) is not null
    and private.sweep_host_collection_presentation(p_tenant, p_draft, p_revision) is not null
    and collection.reference is null, false),
    'canClose', collection.reference is not null and not timing.closed and
      (coalesce((review.data ->> 'canDecide')::boolean, false) or coalesce((review.data ->> 'canSubmit')::boolean, false)),
    'reference', collection.reference, 'closed', timing.closed,
    'rawDeleteOn', coalesce(collection.raw_purge_due_on,
      private.sweep_host_collection_deletion_date(timing.window_end, collection.closed_at, clearance.answer_delete_on)),
    'rawDeletedAt', collection.raw_purged_at)
  from (select private.sweep_read_host_publication_review(p_tenant,p_draft,p_revision) as data) as review
  left join private.sweep_host_collection_clearances as clearance on clearance.tenant_id = p_tenant
    and clearance.draft_id = p_draft and clearance.revision = p_revision
  left join private.sweep_host_collections as collection on collection.tenant_id = clearance.tenant_id
    and collection.draft_id = clearance.draft_id and collection.revision = clearance.revision
  cross join lateral (
    select (review.data #>> '{copy,closes_on}')::date as window_end,
      collection.reference is not null and (collection.closed_at is not null or coalesce(
        (statement_timestamp() at time zone 'Africa/Lagos')::date > (review.data #>> '{copy,closes_on}')::date, false)) as closed
  ) as timing
  where review.data is not null
$$;

-- Retention has no caller-controlled dates or identifiers. The same row lock
-- that protects writes and closure also makes two maintenance runs safe.
create function private.sweep_run_host_collection_retention()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  v_processed integer := 0;
  v_collection record;
begin
  for v_collection in
    select collection.tenant_id, collection.draft_id, collection.revision, collection.reference, retention.due_on
    from private.sweep_host_collections as collection
    join private.sweep_host_collection_clearances as clearance using (tenant_id,draft_id,revision)
    join public.sweep_host_campaign_review_copies as copy using (tenant_id,draft_id,revision)
    cross join lateral (
      select private.sweep_host_collection_deletion_date(copy.closes_on, collection.closed_at, clearance.answer_delete_on) as due_on
    ) as retention
    where collection.raw_purged_at is null and clearance.answer_delete_on > copy.closes_on
      and (collection.closed_at is not null or copy.closes_on < v_today)
      and retention.due_on <= v_today
    order by retention.due_on, collection.tenant_id, collection.draft_id, collection.revision
    limit 50
    for update of collection skip locked
  loop
    delete from private.sweep_host_collection_receipts
    where tenant_id = v_collection.tenant_id and campaign_id = v_collection.reference;
    delete from private.sweep_host_collection_answers
    where tenant_id = v_collection.tenant_id and campaign_id = v_collection.reference;

    update private.sweep_host_collections
    set raw_purge_due_on = v_collection.due_on, raw_purged_at = clock_timestamp()
    where tenant_id = v_collection.tenant_id and reference = v_collection.reference;
    insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
    values(v_collection.tenant_id,null,'HOST_COLLECTION_RAW_DATA_DELETED','CLASS_B_ORGANIZATIONAL',
      'host_campaign_draft',v_collection.draft_id::text,
      jsonb_build_object('revision',v_collection.revision,'dueOn',v_collection.due_on));
    v_processed := v_processed + 1;
  end loop;
  return v_processed;
end;
$$;

-- Verification returns evidence only after the worker recorded deletion.
-- The operator does not need access to row contents or participation counts.
create function private.sweep_read_host_collection_retention(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('dueOn', collection.raw_purge_due_on, 'completedAt', collection.raw_purged_at,
    'answersCleared', not exists (select 1 from private.sweep_host_collection_answers as answer
      where answer.tenant_id = collection.tenant_id and answer.campaign_id = collection.reference),
    'receiptsCleared', not exists (select 1 from private.sweep_host_collection_receipts as receipt
      where receipt.tenant_id = collection.tenant_id and receipt.campaign_id = collection.reference))
  from private.sweep_host_collections as collection
  where collection.tenant_id = p_tenant and collection.draft_id = p_draft and collection.revision = p_revision
    and collection.raw_purged_at is not null
$$;

create or replace function private.sweep_write_host_collection_answer(
  p_reference uuid, p_notice_version text, p_questionnaire_version text, p_locator bytea, p_comparison bytea, p_answers jsonb
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_tenant uuid;
  v_opens_on date;
  v_closes_on date;
  v_today date;
  v_definition jsonb;
  v_existing bytea;
begin
  select collection.tenant_id, copy.opens_on, copy.closes_on into v_tenant, v_opens_on, v_closes_on
  from private.sweep_host_collections as collection
  join public.sweep_host_campaign_review_copies as copy using (tenant_id,draft_id,revision)
  where collection.reference = p_reference and collection.closed_at is null and collection.raw_purged_at is null
  for share of collection;
  if not found then return 'campaign_unavailable'; end if;
  v_today := (clock_timestamp() at time zone 'Africa/Lagos')::date;
  if (v_today between v_opens_on and v_closes_on) is not true then return 'campaign_unavailable'; end if;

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
    values(v_tenant,p_reference,v_today,p_answers);
    return 'accepted';
  end if;
  select comparison into strict v_existing from private.sweep_host_collection_receipts
  where tenant_id = v_tenant and campaign_id = p_reference and locator = p_locator;
  if v_existing = p_comparison then return 'replayed'; end if;
  return 'attempt_conflict';
end;
$$;

create role sweep_survey_retention nologin;
grant usage on schema private to sweep_survey_retention;
revoke all on function private.sweep_host_collection_deletion_date(date,timestamptz,date),
  private.sweep_run_host_collection_retention(), private.sweep_read_host_collection_retention(uuid,uuid,integer)
  from public, anon, authenticated, service_role, sweep_survey_intake;
grant execute on function private.sweep_run_host_collection_retention(),
  private.sweep_read_host_collection_retention(uuid,uuid,integer) to sweep_survey_retention;
