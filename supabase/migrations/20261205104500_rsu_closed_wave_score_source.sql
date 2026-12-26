-- The assigned reporting worker can use the bound score configuration when the
-- immutable wave policy requests a score distribution. Keep existing grants.
create or replace function private.sweep_load_rsu_closed_wave_source(p_tenant uuid, p_snapshot uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_context jsonb := private.sweep_lock_rsu_closed_wave_source(p_tenant,p_snapshot);
  v_wave jsonb;
  v_score jsonb;
  v_answers jsonb;
begin
  if v_context is null then return null; end if;
  v_wave := v_context - 'policy';

  if v_context #> '{policy,scoreDistribution}' is not null then
    select private.sweep_host_collection_presentation(collection.tenant_id, collection.draft_id, collection.revision) -> 'feedback'
      into v_score
    from private.sweep_host_collections as collection
    where collection.tenant_id = p_tenant and collection.reference = (v_context ->> 'campaignId')::uuid;
    if jsonb_typeof(v_score) is distinct from 'object' then return null; end if;
    v_wave := v_wave || jsonb_build_object('scoreConfiguration', v_score);
  end if;

  select coalesce(jsonb_agg(answer.payload order by answer.id), '[]'::jsonb) into v_answers
  from private.sweep_host_collection_answers as answer
  where answer.tenant_id = p_tenant and answer.campaign_id = (v_context ->> 'campaignId')::uuid;

  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values(p_tenant,null,'RSU_CLOSED_WAVE_SOURCE_READ','CLASS_B_ORGANIZATIONAL','rsu_report_candidate',p_snapshot::text,
    jsonb_build_object('workerLogin',session_user));
  return jsonb_build_object('wave', v_wave, 'policy', v_context -> 'policy', 'answers', v_answers);
end;
$$;
