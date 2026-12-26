-- Keep retention evidence behind the existing exact-revision review permissions.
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
    'rawDeleteOn', retention.due_on, 'rawDeletedAt', collection.raw_purged_at,
    'rawRetentionStatus', case
      when collection.reference is null or retention.due_on is null then null
      when collection.raw_purged_at is not null then
        case when retention.evidence -> 'answersCleared' = 'true'::jsonb
          and retention.evidence -> 'receiptsCleared' = 'true'::jsonb then 'verified' else 'needs_review' end
      when retention.due_on <= (statement_timestamp() at time zone 'Africa/Lagos')::date then 'due'
      else 'scheduled'
    end, 'rsuReviewRevision', clearance.rsu_review_revision)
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
  cross join lateral (
    select coalesce(collection.raw_purge_due_on,
      private.sweep_host_collection_deletion_date(timing.window_end, collection.closed_at, clearance.answer_delete_on)) as due_on,
      case when collection.raw_purged_at is not null then
        private.sweep_read_host_collection_retention(collection.tenant_id, collection.draft_id, collection.revision) end as evidence
  ) as retention
  where review.data is not null
$$;
