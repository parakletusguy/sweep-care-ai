-- The RSU copy closes at the start of its closing date in Africa/Lagos.
-- The host accepts responses through the end of its last collection day.
-- Compare the equivalent calendar boundaries without altering either record.
create or replace function private.sweep_lock_rsu_closed_wave_source(p_tenant uuid, p_snapshot uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_source jsonb;
  v_today date;
  v_deadline date;
begin
  select jsonb_build_object('tenantId', source.tenant_id, 'campaignId', source.campaign_id,
    'reviewRevision', source.review_revision, 'state', 'closed', 'questionnaire', evidence.questionnaire,
    'openedOn', timing.opened_on, 'closedOn', timing.closed_on, 'populationVersion', source.population_version,
    'policy', source.policy), retention.due_on
  into v_source, v_deadline
  from private.sweep_rsu_closed_wave_sources as source
  join private.sweep_rsu_report_worker_tenants as assignment on assignment.tenant_id = source.tenant_id and assignment.worker_login = session_user
  join public.sweep_tenants as tenant on tenant.id = source.tenant_id and tenant.is_active
  join public.sweep_rsu_pilot_review_copies as pilot on pilot.tenant_id = source.tenant_id and pilot.revision = source.review_revision
  join private.sweep_host_collections as collection on collection.tenant_id = source.tenant_id and collection.reference = source.campaign_id
  join public.sweep_host_campaign_review_copies as copy on copy.tenant_id = collection.tenant_id
    and copy.draft_id = collection.draft_id and copy.revision = collection.revision
  join private.sweep_host_publication_submissions as submission on submission.tenant_id = copy.tenant_id
    and submission.draft_id = copy.draft_id and submission.revision = copy.revision
  join private.sweep_host_collection_clearances as clearance on clearance.tenant_id = copy.tenant_id
    and clearance.draft_id = copy.draft_id and clearance.revision = copy.revision
  cross join lateral (
    select greatest(copy.opens_on, (collection.published_at at time zone 'Africa/Lagos')::date) as opened_on,
      least(copy.closes_on, (collection.closed_at at time zone 'Africa/Lagos')::date) as closed_on
  ) as timing
  cross join lateral (
    select private.sweep_host_collection_deletion_date(copy.closes_on, collection.closed_at, clearance.answer_delete_on) as due_on
  ) as retention
  cross join lateral (
    select private.sweep_host_collection_questionnaire(copy.tenant_id,copy.draft_id,copy.revision) as questionnaire,
      private.sweep_host_publication_material(copy.tenant_id,copy.draft_id,copy.revision) as material
  ) as evidence
  where source.tenant_id = p_tenant and source.snapshot_id = p_snapshot
    and collection.raw_purged_at is null and copy.privacy_mode = 'anonymous'
    and (collection.closed_at is not null or copy.closes_on < (statement_timestamp() at time zone 'Africa/Lagos')::date)
    and timing.opened_on <= timing.closed_on
    and pilot.opens_on = copy.opens_on and pilot.closes_on - 1 = copy.closes_on
    and pilot.privacy_notice = submission.privacy_notice and btrim(pilot.privacy_notice) <> ''
    and evidence.questionnaire is not null and evidence.material #> '{tool,current}' = 'true'::jsonb
  for share of source, assignment, collection, tenant;
  v_today := (clock_timestamp() at time zone 'Africa/Lagos')::date;
  if not found or (v_today < v_deadline) is not true then return null; end if;
  return v_source;
end;
$$;
