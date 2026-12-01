-- A handoff record fixes campaign planning details to a draft revision.
create table public.sweep_rsu_pilot_review_copies (
  tenant_id uuid not null references public.sweep_rsu_pilot_drafts(tenant_id),
  revision integer not null check (revision > 0),
  title text not null,
  description text not null,
  opens_on date,
  closes_on date,
  created_at timestamptz not null default now(),
  primary key (tenant_id, revision)
);

alter table public.sweep_rsu_pilot_review_copies enable row level security;
alter table public.sweep_rsu_pilot_review_copies force row level security;
revoke all on public.sweep_rsu_pilot_review_copies from public, anon, authenticated;
grant select on public.sweep_rsu_pilot_review_copies to authenticated;
create policy sweep_rsu_pilot_review_copy_read on public.sweep_rsu_pilot_review_copies
  for select to authenticated
  using (private.sweep_has_role(tenant_id, array['ORG_ADMIN']));

create trigger sweep_rsu_pilot_review_copy_immutable before update or delete
  on public.sweep_rsu_pilot_review_copies for each row
  execute function private.sweep_reject_immutable_row();

create function private.sweep_save_rsu_pilot_review_copy(p_tenant uuid, p_revision integer)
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
    (tenant_id, revision, title, description, opens_on, closes_on)
  values
    (v_draft.tenant_id, v_draft.revision, v_draft.title,
     v_draft.description, v_draft.opens_on, v_draft.closes_on)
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

create function public.sweep_save_rsu_pilot_review_copy(p_tenant uuid, p_revision integer)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_save_rsu_pilot_review_copy(p_tenant, p_revision);
$$;

revoke all on function private.sweep_save_rsu_pilot_review_copy(uuid, integer) from public, anon, authenticated;
revoke all on function public.sweep_save_rsu_pilot_review_copy(uuid, integer) from public, anon, authenticated;
grant execute on function private.sweep_save_rsu_pilot_review_copy(uuid, integer) to authenticated;
grant execute on function public.sweep_save_rsu_pilot_review_copy(uuid, integer) to authenticated;
