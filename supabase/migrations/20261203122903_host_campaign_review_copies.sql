create table public.sweep_host_campaign_review_copies (
  tenant_id uuid not null,
  draft_id uuid not null,
  revision integer not null check (revision > 0),
  scenario text not null,
  title text not null,
  audience_label text not null,
  privacy_mode text not null,
  opens_on date,
  closes_on date,
  saved_at timestamptz not null default statement_timestamp(),
  primary key (tenant_id, draft_id, revision),
  foreign key (tenant_id, draft_id) references public.sweep_host_campaign_drafts (tenant_id, id)
);

alter table public.sweep_host_campaign_review_copies enable row level security;
alter table public.sweep_host_campaign_review_copies force row level security;
revoke all on public.sweep_host_campaign_review_copies from public, anon, authenticated, service_role;
grant select on public.sweep_host_campaign_review_copies to authenticated;

-- The draft's RLS policy determines who can see any copy, including older revisions.
create policy sweep_host_campaign_review_copy_read on public.sweep_host_campaign_review_copies
  for select to authenticated using (exists (
    select 1 from public.sweep_host_campaign_drafts as draft
    where draft.tenant_id = sweep_host_campaign_review_copies.tenant_id and draft.id = sweep_host_campaign_review_copies.draft_id
  ));

create trigger sweep_host_campaign_review_copy_immutable before update
  on public.sweep_host_campaign_review_copies for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_save_host_campaign_review_copy(p_tenant uuid, p_draft uuid, p_revision integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_draft public.sweep_host_campaign_drafts%rowtype;
  v_role text;
begin
  if v_actor is null or p_revision is null or p_revision < 1 then return 'unavailable'; end if;
  select member.role into v_role from public.sweep_memberships as member
  join public.sweep_tenants as tenant on tenant.id = member.tenant_id and tenant.is_active
  where member.tenant_id = p_tenant and member.user_id = v_actor and member.is_active
    and member.role in ('ORG_ADMIN', 'WELLBEING_PROFESSIONAL', 'TRAINER_FACILITATOR')
  for share of member, tenant;
  if not found then return 'unavailable'; end if;

  select * into v_draft from public.sweep_host_campaign_drafts
  where tenant_id = p_tenant and id = p_draft and (created_by = v_actor or v_role = 'ORG_ADMIN')
  for share;
  if not found then return 'unavailable'; end if;

  if exists (select 1 from public.sweep_host_campaign_review_copies
    where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision) then return 'already_saved'; end if;
  if v_draft.revision <> p_revision then return 'conflict'; end if;

  insert into public.sweep_host_campaign_review_copies (
    tenant_id, draft_id, revision, scenario, title, audience_label, privacy_mode, opens_on, closes_on
  ) values (
    p_tenant, p_draft, p_revision, v_draft.scenario, v_draft.title, v_draft.audience_label,
    v_draft.privacy_mode, v_draft.opens_on, v_draft.closes_on
  ) on conflict (tenant_id, draft_id, revision) do nothing;
  if not found then return 'already_saved'; end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (p_tenant, v_actor, 'HOST_CAMPAIGN_REVIEW_COPY_SAVED', 'CLASS_B_ORGANIZATIONAL',
    'host_campaign_draft', p_draft::text, jsonb_build_object('revision', p_revision));
  return 'saved';
end;
$$;

create function public.sweep_save_host_campaign_review_copy(p_tenant uuid, p_draft uuid, p_revision integer)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_save_host_campaign_review_copy(p_tenant, p_draft, p_revision)
$$;

revoke all on function private.sweep_save_host_campaign_review_copy(uuid,uuid,integer),
  public.sweep_save_host_campaign_review_copy(uuid,uuid,integer) from public, anon, authenticated, service_role;
grant execute on function private.sweep_save_host_campaign_review_copy(uuid,uuid,integer),
  public.sweep_save_host_campaign_review_copy(uuid,uuid,integer) to authenticated;
