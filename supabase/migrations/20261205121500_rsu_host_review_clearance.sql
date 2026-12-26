-- Bind an RSU pilot clearance to the exact saved institutional review. Other
-- host campaigns use the existing clearance without this pilot-specific link.
alter table private.sweep_host_collection_clearances
  add column rsu_review_revision integer,
  add constraint sweep_host_collection_rsu_review_fk foreign key (tenant_id, rsu_review_revision)
    references public.sweep_rsu_pilot_review_copies(tenant_id, revision);

create index sweep_host_collection_rsu_review_idx
  on private.sweep_host_collection_clearances(tenant_id, rsu_review_revision)
  where rsu_review_revision is not null;

create function private.sweep_validate_host_rsu_clearance()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (
    select 1
    from public.sweep_rsu_pilot_review_copies as pilot
    join public.sweep_host_campaign_review_copies as host on host.tenant_id = pilot.tenant_id
      and host.draft_id = new.draft_id and host.revision = new.revision
    join private.sweep_host_publication_submissions as notice
      on (notice.tenant_id, notice.draft_id, notice.revision) = (host.tenant_id, host.draft_id, host.revision)
    join private.sweep_host_publication_decisions as decision
      on (decision.tenant_id, decision.draft_id, decision.revision) = (host.tenant_id, host.draft_id, host.revision)
    where pilot.tenant_id = new.tenant_id and pilot.revision = new.rsu_review_revision
      and decision.decision = 'approved' and host.privacy_mode = 'anonymous'
      and pilot.opens_on = host.opens_on and pilot.closes_on - 1 = host.closes_on
      and btrim(pilot.eligibility_text) <> '' and btrim(pilot.privacy_notice) <> ''
      and pilot.privacy_notice = notice.privacy_notice
      and new.answer_delete_on > host.closes_on and new.answer_delete_on <= host.closes_on + 90
  ) then
    raise exception 'The RSU clearance must match the saved pilot dates and notice, include eligibility wording, and record an approved deletion date'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.sweep_validate_host_rsu_clearance() from public, anon, authenticated, service_role;

create trigger sweep_host_collection_rsu_clearance_guard
before insert on private.sweep_host_collection_clearances for each row
when (new.rsu_review_revision is not null) execute function private.sweep_validate_host_rsu_clearance();

-- A report cannot substitute a different copy after an exact clearance was saved.
create function private.sweep_validate_rsu_report_clearance()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if exists (
    select 1 from private.sweep_host_collections as collection
    join private.sweep_host_collection_clearances as clearance using (tenant_id,draft_id,revision)
    where collection.tenant_id = new.tenant_id and collection.reference = new.campaign_id
      and clearance.rsu_review_revision is not null and clearance.rsu_review_revision <> new.review_revision
  ) then
    raise exception 'The reporting source must use the RSU review revision recorded in the collection clearance'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.sweep_validate_rsu_report_clearance() from public, anon, authenticated, service_role;

create trigger sweep_rsu_report_clearance_guard
before insert on private.sweep_rsu_closed_wave_sources for each row
execute function private.sweep_validate_rsu_report_clearance();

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
    'rawDeletedAt', collection.raw_purged_at, 'rsuReviewRevision', clearance.rsu_review_revision)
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
