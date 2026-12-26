create table private.sweep_host_review_support_routes (
  tenant_id uuid not null,
  draft_id uuid not null,
  revision integer not null,
  directory_id uuid not null references public.sweep_support_public_pages(public_id),
  recorded_by uuid not null,
  recorded_at timestamptz not null default statement_timestamp(),
  primary key (tenant_id, draft_id, revision),
  foreign key (tenant_id, draft_id, revision)
    references public.sweep_host_campaign_review_copies(tenant_id, draft_id, revision)
);
create index sweep_host_review_support_directory_idx on private.sweep_host_review_support_routes(directory_id);

alter table private.sweep_host_review_support_routes enable row level security;
alter table private.sweep_host_review_support_routes force row level security;
revoke all on private.sweep_host_review_support_routes from public, anon, authenticated, service_role;
create trigger sweep_host_review_support_route_immutable before update on private.sweep_host_review_support_routes
  for each row execute function private.sweep_reject_immutable_row();

-- The scoped projection carries only current public-directory information and recorded verification metadata.
create function private.sweep_read_host_review_support(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('directoryId', case when visible.number > 0 then page.public_id end,
    'currentListings', visible.number, 'recordedAt', record.recorded_at,
    'recordedRouteAvailable', coalesce(record.directory_id = page.public_id and visible.number > 0, false))
  from public.sweep_host_campaign_review_copies as copy
  join public.sweep_host_campaign_drafts as draft on draft.tenant_id = copy.tenant_id and draft.id = copy.draft_id
  join public.sweep_tenants as tenant on tenant.id = draft.tenant_id and tenant.is_active
  join public.sweep_memberships as member on member.tenant_id = tenant.id and member.user_id = (select auth.uid()) and member.is_active
  left join public.sweep_support_public_pages as page on page.tenant_id = tenant.id
  left join private.sweep_host_review_support_routes as record on record.tenant_id = copy.tenant_id
    and record.draft_id = copy.draft_id and record.revision = copy.revision
  cross join lateral (select count(*) as number from sweep_guest.read_support_directory(page.public_id)) as visible
  where copy.tenant_id = p_tenant and copy.draft_id = p_draft and copy.revision = p_revision
    and (member.role = 'ORG_ADMIN' or (draft.created_by = member.user_id and member.role in ('WELLBEING_PROFESSIONAL', 'TRAINER_FACILITATOR')))
$$;

create function private.sweep_record_host_review_support(p_tenant uuid, p_draft uuid, p_revision integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_directory uuid;
  v_recorded uuid;
begin
  if v_actor is null then return 'unavailable'; end if;
  perform 1 from public.sweep_host_campaign_review_copies as copy
  join public.sweep_host_campaign_drafts as draft on draft.tenant_id = copy.tenant_id and draft.id = copy.draft_id
  join public.sweep_tenants as tenant on tenant.id = draft.tenant_id and tenant.is_active
  join public.sweep_memberships as member on member.tenant_id = tenant.id and member.user_id = v_actor and member.is_active
  where copy.tenant_id = p_tenant and copy.draft_id = p_draft and copy.revision = p_revision
    and (member.role = 'ORG_ADMIN' or (draft.created_by = v_actor and member.role in ('WELLBEING_PROFESSIONAL', 'TRAINER_FACILITATOR')))
  for share of member, tenant;
  if not found then return 'unavailable'; end if;

  select public_id into v_directory from public.sweep_support_public_pages where tenant_id = p_tenant;
  if v_directory is null or not exists (select 1 from sweep_guest.read_support_directory(v_directory)) then return 'no_listings'; end if;

  insert into private.sweep_host_review_support_routes (tenant_id, draft_id, revision, directory_id, recorded_by)
  values (p_tenant, p_draft, p_revision, v_directory, v_actor) on conflict do nothing;
  if not found then
    select directory_id into v_recorded from private.sweep_host_review_support_routes
    where tenant_id = p_tenant and draft_id = p_draft and revision = p_revision;
    if v_recorded = v_directory then return 'already_recorded'; end if;
    return 'conflict';
  end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (p_tenant, v_actor, 'HOST_REVIEW_SUPPORT_RECORDED', 'CLASS_B_ORGANIZATIONAL',
    'host_campaign_draft', p_draft::text, jsonb_build_object('revision', p_revision));
  return 'recorded';
end;
$$;

create function public.sweep_read_host_review_support(p_tenant uuid, p_draft uuid, p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_read_host_review_support(p_tenant, p_draft, p_revision)
$$;

create function public.sweep_record_host_review_support(p_tenant uuid, p_draft uuid, p_revision integer)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_record_host_review_support(p_tenant, p_draft, p_revision)
$$;

revoke all on function private.sweep_read_host_review_support(uuid,uuid,integer), public.sweep_read_host_review_support(uuid,uuid,integer),
  private.sweep_record_host_review_support(uuid,uuid,integer), public.sweep_record_host_review_support(uuid,uuid,integer)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_read_host_review_support(uuid,uuid,integer), public.sweep_read_host_review_support(uuid,uuid,integer),
  private.sweep_record_host_review_support(uuid,uuid,integer), public.sweep_record_host_review_support(uuid,uuid,integer) to authenticated;
