alter table private.sweep_host_collections
  add column paused boolean not null default false,
  add column pause_version integer not null default 0 check (pause_version >= 0);

-- Resume uses the current public eligibility checks on the already published
-- revision. Only the private resume operation can inspect a paused collection.
create function private.sweep_host_collection_payload(p_reference uuid, p_include_paused boolean)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id', collection.reference, 'title', copy.title, 'notice', submission.privacy_notice,
    'supportDirectoryId', evidence.material -> 'supportDirectoryId',
    'definition', private.sweep_host_collection_questionnaire(copy.tenant_id, copy.draft_id, copy.revision),
    'presentation', private.sweep_host_collection_presentation(copy.tenant_id, copy.draft_id, copy.revision))
  from private.sweep_host_collections as collection
  join public.sweep_tenants as tenant on tenant.id = collection.tenant_id and tenant.is_active
  join public.sweep_host_campaign_review_copies as copy using (tenant_id, draft_id, revision)
  join private.sweep_host_publication_submissions as submission using (tenant_id, draft_id, revision)
  left join private.sweep_rsu_follow_up_campaigns as follow_up on follow_up.tenant_id = collection.tenant_id
    and follow_up.published_campaign_id = collection.reference
  cross join lateral (select private.sweep_host_publication_material(copy.tenant_id, copy.draft_id, copy.revision) as material) as evidence
  where collection.reference = p_reference and collection.closed_at is null and collection.raw_purged_at is null
    and (not collection.paused or p_include_paused) and copy.privacy_mode = 'anonymous'
    and (statement_timestamp() at time zone 'Africa/Lagos')::date between copy.opens_on and copy.closes_on
    and evidence.material #> '{tool,current}' = 'true'::jsonb and evidence.material ->> 'supportDirectoryId' is not null
    and (follow_up.action_id is null or private.sweep_rsu_follow_up_campaign_is_current(copy.tenant_id, copy.draft_id, copy.revision))
$$;

create or replace function private.sweep_load_open_host_collection(p_reference uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.sweep_host_collection_payload(p_reference, false)
$$;

create or replace function private.sweep_read_host_collection_status(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('canPublish', coalesce((review.data ->> 'canDecide')::boolean
    and review.data ->> 'decision' = 'approved' and review.data #>> '{copy,privacy_mode}' = 'anonymous'
    and (review.data ->> 'ready')::boolean and clearance.answer_delete_on > timing.window_end
    and private.sweep_host_collection_questionnaire(p_tenant, p_draft, p_revision) is not null
    and private.sweep_host_collection_presentation(p_tenant, p_draft, p_revision) is not null
    and collection.reference is null, false),
    'canClose', collection.reference is not null and not timing.closed and authority.can_stop,
    'canPause', collection.reference is not null and not timing.closed and not collection.paused and authority.can_stop,
    'canResume', case when collection.paused and not timing.closed and authority.can_decide
      and review.data ->> 'decision' = 'approved' then private.sweep_host_collection_payload(collection.reference, true) is not null
      else false end,
    'paused', coalesce(collection.paused, false), 'pauseVersion', coalesce(collection.pause_version, 0),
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
    select review.data -> 'canDecide' = 'true'::jsonb as can_decide,
      review.data -> 'canDecide' = 'true'::jsonb or review.data -> 'canSubmit' = 'true'::jsonb as can_stop
  ) as authority
  cross join lateral (
    select (review.data #>> '{copy,closes_on}')::date as window_end,
      collection.reference is not null and (collection.closed_at is not null or coalesce(
        (statement_timestamp() at time zone 'Africa/Lagos')::date > (review.data #>> '{copy,closes_on}')::date, false)) as closed
  ) as timing
  where review.data is not null
$$;

create function private.sweep_set_host_collection_pause(
  p_tenant uuid, p_draft uuid, p_revision integer, p_expected_version integer, p_pause boolean
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_review jsonb;
  v_collection private.sweep_host_collections%rowtype;
begin
  if p_expected_version is null or p_expected_version < 0 or p_pause is null then return 'unavailable'; end if;

  perform 1 from public.sweep_memberships as member
  join public.sweep_tenants as tenant on tenant.id = member.tenant_id and tenant.is_active
  join public.sweep_host_campaign_drafts as draft on draft.tenant_id = tenant.id and draft.id = p_draft
  where member.tenant_id = p_tenant and member.user_id = v_actor and member.is_active
  for share of member, tenant for update of draft;
  if not found then return 'unavailable'; end if;

  v_review := private.sweep_read_host_publication_review(p_tenant, p_draft, p_revision);
  if v_review -> 'canDecide' is distinct from 'true'::jsonb
    and (not p_pause or v_review -> 'canSubmit' is distinct from 'true'::jsonb) then return 'unavailable'; end if;

  -- Intake takes a share lock on the same row before checking eligibility and writing.
  select * into v_collection from private.sweep_host_collections
  where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision for update;
  if not found or v_collection.closed_at is not null or v_collection.raw_purged_at is not null
    or (clock_timestamp() at time zone 'Africa/Lagos')::date > (v_review #>> '{copy,closes_on}')::date then return 'unavailable'; end if;

  if v_collection.pause_version <> p_expected_version then
    if v_collection.pause_version - 1 = p_expected_version and v_collection.paused = p_pause then return 'already_set'; end if;
    return 'conflict';
  end if;
  if v_collection.paused = p_pause then return 'already_set'; end if;
  if not p_pause and (v_review ->> 'decision' is distinct from 'approved'
    or private.sweep_host_collection_payload(v_collection.reference, true) is null) then return 'not_ready'; end if;

  update private.sweep_host_collections set paused = p_pause, pause_version = pause_version + 1
  where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision;
  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values(p_tenant,v_actor,case when p_pause then 'HOST_COLLECTION_PAUSED' else 'HOST_COLLECTION_RESUMED' end,
    'CLASS_B_ORGANIZATIONAL','host_campaign_draft',p_draft::text,
    jsonb_build_object('revision',p_revision,'pauseVersion',p_expected_version+1));
  return case when p_pause then 'paused' else 'resumed' end;
end;
$$;

create function public.sweep_set_host_collection_pause(
  p_tenant uuid, p_draft uuid, p_revision integer, p_expected_version integer, p_pause boolean
)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_set_host_collection_pause(p_tenant, p_draft, p_revision, p_expected_version, p_pause)
$$;

revoke all on function private.sweep_host_collection_payload(uuid,boolean),
  private.sweep_set_host_collection_pause(uuid,uuid,integer,integer,boolean),
  public.sweep_set_host_collection_pause(uuid,uuid,integer,integer,boolean)
  from public, anon, authenticated, service_role, sweep_survey_intake, sweep_survey_retention;
grant execute on function private.sweep_set_host_collection_pause(uuid,uuid,integer,integer,boolean),
  public.sweep_set_host_collection_pause(uuid,uuid,integer,integer,boolean) to authenticated;
