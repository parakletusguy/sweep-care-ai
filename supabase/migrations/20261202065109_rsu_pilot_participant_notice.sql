-- Draft wording is administrative content and is included verbatim in new
-- review copies. Older copies predate these fields and keep empty text.
alter table public.sweep_rsu_pilot_drafts
  add column eligibility_text text not null default '' check (char_length(eligibility_text) <= 1000),
  add column privacy_notice text not null default '' check (char_length(privacy_notice) <= 8000);

alter table public.sweep_rsu_pilot_review_copies
  add column eligibility_text text not null default '' check (char_length(eligibility_text) <= 1000),
  add column privacy_notice text not null default '' check (char_length(privacy_notice) <= 8000);

grant insert (eligibility_text, privacy_notice), update (eligibility_text, privacy_notice)
  on public.sweep_rsu_pilot_drafts to authenticated;

create or replace function private.sweep_save_rsu_pilot_review_copy(p_tenant uuid, p_revision integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_draft public.sweep_rsu_pilot_drafts%rowtype;
begin
  if not private.sweep_has_role(p_tenant, array['ORG_ADMIN']) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  -- Serialize snapshot creation with updates of the source draft.
  select * into v_draft from public.sweep_rsu_pilot_drafts
    where tenant_id = p_tenant and revision = p_revision
    for share;
  if not found then return 'conflict'; end if;

  insert into public.sweep_rsu_pilot_review_copies
    (tenant_id, revision, title, description, opens_on, closes_on, eligibility_text, privacy_notice)
  values
    (v_draft.tenant_id, v_draft.revision, v_draft.title,
     v_draft.description, v_draft.opens_on, v_draft.closes_on, v_draft.eligibility_text, v_draft.privacy_notice)
  on conflict (tenant_id, revision) do nothing;
  if not found then return 'already_saved'; end if;

  insert into public.sweep_audit_events
    (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values
    (v_draft.tenant_id, auth.uid(), 'RSU_PILOT_REVIEW_COPY_SAVED', 'CLASS_B_ORGANIZATIONAL',
      'rsu_pilot_draft', v_draft.tenant_id::text, jsonb_build_object('revision', v_draft.revision));
  return 'saved';
end;
$$;
