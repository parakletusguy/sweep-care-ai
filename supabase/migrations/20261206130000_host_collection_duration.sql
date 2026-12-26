-- The public consent page receives the estimate from the exact approved tool.
create or replace function private.sweep_host_collection_payload(p_reference uuid, p_include_paused boolean)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id', collection.reference, 'title', copy.title, 'notice', submission.privacy_notice,
    'supportDirectoryId', evidence.material -> 'supportDirectoryId',
    'estimatedSeconds', evidence.material #> '{tool,seconds}',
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
