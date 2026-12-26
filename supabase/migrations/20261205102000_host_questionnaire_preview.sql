-- Preview the same bound anonymous definition that participant intake uses.
create function private.sweep_read_host_questionnaire_preview(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_review jsonb := private.sweep_read_host_publication_review(p_tenant, p_draft, p_revision);
  v_definition jsonb;
  v_presentation jsonb;
begin
  if v_review #>> '{copy,privacy_mode}' is distinct from 'anonymous'
    or v_review #> '{tool,current}' is distinct from 'true'::jsonb then
    return null;
  end if;

  v_definition := private.sweep_host_collection_questionnaire(p_tenant, p_draft, p_revision);
  v_presentation := private.sweep_host_collection_presentation(p_tenant, p_draft, p_revision);
  if v_definition is null or v_presentation is null then return null; end if;
  return jsonb_build_object('definition', v_definition, 'presentation', v_presentation);
end;
$$;

create function public.sweep_read_host_questionnaire_preview(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_read_host_questionnaire_preview(p_tenant, p_draft, p_revision)
$$;

revoke all on function private.sweep_read_host_questionnaire_preview(uuid,uuid,integer),
  public.sweep_read_host_questionnaire_preview(uuid,uuid,integer) from public, anon, authenticated, service_role;
grant execute on function private.sweep_read_host_questionnaire_preview(uuid,uuid,integer),
  public.sweep_read_host_questionnaire_preview(uuid,uuid,integer) to authenticated;
