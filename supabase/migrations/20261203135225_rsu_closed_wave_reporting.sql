-- The approved reporting source binds a published host collection to one
-- exact RSU review copy and versioned disclosure policy.
create table private.sweep_rsu_closed_wave_sources (
  tenant_id uuid not null,
  snapshot_id uuid not null,
  campaign_id uuid not null,
  review_revision integer not null,
  population_version text not null check (private.sweep_rsu_report_code(to_jsonb(population_version))),
  policy jsonb not null check (
    jsonb_typeof(policy) = 'object' and private.sweep_rsu_report_code(policy -> 'version')
  ),
  primary key (tenant_id, snapshot_id),
  foreign key (tenant_id, campaign_id) references private.sweep_host_collections(tenant_id, reference),
  foreign key (tenant_id, review_revision) references public.sweep_rsu_pilot_review_copies(tenant_id, revision)
);

create table private.sweep_rsu_report_worker_tenants (
  worker_login name not null,
  tenant_id uuid not null references public.sweep_tenants(id),
  primary key (worker_login, tenant_id)
);

-- Capture the source dates independently of the raw-answer retention window.
create table private.sweep_rsu_report_wave_provenance (
  tenant_id uuid not null,
  snapshot_id uuid not null,
  opened_on date not null,
  closed_on date not null check (closed_on >= opened_on),
  population_version text not null,
  primary key (tenant_id, snapshot_id),
  foreign key (tenant_id, snapshot_id) references private.sweep_rsu_report_candidates(tenant_id,id) on delete cascade
);

create index sweep_rsu_closed_wave_source_campaign_idx on private.sweep_rsu_closed_wave_sources(tenant_id,campaign_id);
create index sweep_rsu_closed_wave_source_review_idx on private.sweep_rsu_closed_wave_sources(tenant_id,review_revision);
create index sweep_rsu_report_worker_tenant_idx on private.sweep_rsu_report_worker_tenants(tenant_id);
alter table private.sweep_rsu_closed_wave_sources enable row level security;
alter table private.sweep_rsu_closed_wave_sources force row level security;
alter table private.sweep_rsu_report_worker_tenants enable row level security;
alter table private.sweep_rsu_report_worker_tenants force row level security;
alter table private.sweep_rsu_report_wave_provenance enable row level security;
alter table private.sweep_rsu_report_wave_provenance force row level security;
revoke all on private.sweep_rsu_closed_wave_sources, private.sweep_rsu_report_worker_tenants,
  private.sweep_rsu_report_wave_provenance from public, anon, authenticated, service_role;
create trigger sweep_rsu_closed_wave_source_immutable before update on private.sweep_rsu_closed_wave_sources
  for each row execute function private.sweep_reject_immutable_row();
create trigger sweep_rsu_report_wave_provenance_immutable before update on private.sweep_rsu_report_wave_provenance
  for each row execute function private.sweep_reject_immutable_row();

-- Use the connection login, which a SECURITY DEFINER function does not change.
-- Sharing the collection row lock prevents a retention run from deleting the
-- records between the read and the candidate write in the worker transaction.
create function private.sweep_lock_rsu_closed_wave_source(p_tenant uuid, p_snapshot uuid)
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
    and pilot.opens_on = copy.opens_on and pilot.closes_on = copy.closes_on
    and pilot.privacy_notice = submission.privacy_notice and btrim(pilot.privacy_notice) <> ''
    and evidence.questionnaire is not null and evidence.material #> '{tool,current}' = 'true'::jsonb
  for share of source, assignment, collection, tenant;
  v_today := (clock_timestamp() at time zone 'Africa/Lagos')::date;
  if not found or (v_today < v_deadline) is not true then return null; end if;
  return v_source;
end;
$$;

create function private.sweep_load_rsu_closed_wave_source(p_tenant uuid, p_snapshot uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_context jsonb := private.sweep_lock_rsu_closed_wave_source(p_tenant,p_snapshot);
  v_answers jsonb;
begin
  if v_context is null then return null; end if;
  select coalesce(jsonb_agg(answer.payload order by answer.id), '[]'::jsonb) into v_answers
  from private.sweep_host_collection_answers as answer
  where answer.tenant_id = p_tenant and answer.campaign_id = (v_context ->> 'campaignId')::uuid;

  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values(p_tenant,null,'RSU_CLOSED_WAVE_SOURCE_READ','CLASS_B_ORGANIZATIONAL','rsu_report_candidate',p_snapshot::text,
    jsonb_build_object('workerLogin',session_user));
  return jsonb_build_object('wave', v_context - 'policy', 'policy', v_context -> 'policy', 'answers', v_answers);
end;
$$;

create function private.sweep_save_rsu_closed_wave_candidate(
  p_tenant uuid, p_snapshot uuid, p_review_revision integer, p_campaign uuid,
  p_notice_version text, p_questionnaire_version text, p_policy_version text, p_body jsonb
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_context jsonb := private.sweep_lock_rsu_closed_wave_source(p_tenant,p_snapshot);
  v_outcome text;
begin
  if v_context is null then return 'unavailable'; end if;
  if (v_context ->> 'reviewRevision')::integer is distinct from p_review_revision
    or (v_context ->> 'campaignId')::uuid is distinct from p_campaign
    or v_context #>> '{questionnaire,noticeVersion}' is distinct from p_notice_version
    or v_context #>> '{questionnaire,questionnaireVersion}' is distinct from p_questionnaire_version
    or v_context #>> '{policy,version}' is distinct from p_policy_version then return 'conflict'; end if;

  v_outcome := private.sweep_save_rsu_report_candidate(p_tenant,p_snapshot,p_review_revision,p_campaign,
    p_notice_version,p_questionnaire_version,p_policy_version,p_body);
  if v_outcome = 'saved' then
    insert into private.sweep_rsu_report_wave_provenance(tenant_id,snapshot_id,opened_on,closed_on,population_version)
    values(p_tenant,p_snapshot,(v_context ->> 'openedOn')::date,(v_context ->> 'closedOn')::date,v_context ->> 'populationVersion');
    insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
    values(p_tenant,null,'RSU_CLOSED_WAVE_CANDIDATE_SAVED','CLASS_B_ORGANIZATIONAL','rsu_report_candidate',p_snapshot::text,
      jsonb_build_object('workerLogin',session_user));
  elsif v_outcome = 'already_saved' and not exists (
    select 1 from private.sweep_rsu_report_wave_provenance where tenant_id = p_tenant and snapshot_id = p_snapshot
  ) then return 'conflict';
  end if;
  return v_outcome;
end;
$$;

create role sweep_rsu_reporting_worker nologin;
grant usage on schema private to sweep_rsu_reporting_worker;
revoke all on function private.sweep_lock_rsu_closed_wave_source(uuid,uuid),
  private.sweep_load_rsu_closed_wave_source(uuid,uuid),
  private.sweep_save_rsu_closed_wave_candidate(uuid,uuid,integer,uuid,text,text,text,jsonb)
  from public, anon, authenticated, service_role, sweep_survey_intake, sweep_survey_retention;
grant execute on function private.sweep_load_rsu_closed_wave_source(uuid,uuid),
  private.sweep_save_rsu_closed_wave_candidate(uuid,uuid,integer,uuid,text,text,text,jsonb) to sweep_rsu_reporting_worker;
