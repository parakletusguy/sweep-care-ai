-- Reconcile raw records restored after a recorded purge. Keep the original
-- deadline and completion evidence and record a separate repair event.
create or replace function private.sweep_run_host_collection_retention()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  v_processed integer := 0;
  v_collection record;
  v_receipts_removed boolean;
begin
  for v_collection in
    select collection.tenant_id, collection.draft_id, collection.revision, collection.reference,
      collection.raw_purged_at is not null as repair, retention.due_on
    from private.sweep_host_collections as collection
    join private.sweep_host_collection_clearances as clearance using (tenant_id,draft_id,revision)
    join public.sweep_host_campaign_review_copies as copy using (tenant_id,draft_id,revision)
    cross join lateral (
      select coalesce(collection.raw_purge_due_on,
        private.sweep_host_collection_deletion_date(copy.closes_on, collection.closed_at, clearance.answer_delete_on)) as due_on
    ) as retention
    where clearance.answer_delete_on > copy.closes_on
      and (collection.closed_at is not null or copy.closes_on < v_today)
      and retention.due_on <= v_today
      and (collection.raw_purged_at is null
        or exists (select 1 from private.sweep_host_collection_receipts as receipt
          where receipt.tenant_id = collection.tenant_id and receipt.campaign_id = collection.reference)
        or exists (select 1 from private.sweep_host_collection_answers as answer
          where answer.tenant_id = collection.tenant_id and answer.campaign_id = collection.reference))
    order by retention.due_on, collection.tenant_id, collection.draft_id, collection.revision
    limit 50
    for update of collection skip locked
  loop
    delete from private.sweep_host_collection_receipts
    where tenant_id = v_collection.tenant_id and campaign_id = v_collection.reference;
    v_receipts_removed := found;
    delete from private.sweep_host_collection_answers
    where tenant_id = v_collection.tenant_id and campaign_id = v_collection.reference;

    if v_collection.repair then
      -- Another committed run may have already cleared the rows seen by this
      -- statement's snapshot. Only record a repair when a row was removed.
      if not (v_receipts_removed or found) then continue; end if;
    else
      update private.sweep_host_collections
      set raw_purge_due_on = v_collection.due_on, raw_purged_at = clock_timestamp()
      where tenant_id = v_collection.tenant_id and reference = v_collection.reference;
    end if;
    insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
    values(v_collection.tenant_id,null,
      case when v_collection.repair then 'HOST_COLLECTION_RESTORED_RAW_DATA_DELETED' else 'HOST_COLLECTION_RAW_DATA_DELETED' end,
      'CLASS_B_ORGANIZATIONAL','host_campaign_draft',v_collection.draft_id::text,
      jsonb_build_object('revision',v_collection.revision,'dueOn',v_collection.due_on));
    v_processed := v_processed + 1;
  end loop;
  return v_processed;
end;
$$;
