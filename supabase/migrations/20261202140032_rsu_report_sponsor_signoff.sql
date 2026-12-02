alter table private.sweep_rsu_report_reviewers
  drop constraint sweep_rsu_report_reviewers_review_role_check,
  add constraint sweep_rsu_report_reviewers_review_role_check
    check (review_role in ('PRIVACY_LEAD', 'METHODS_REVIEWER', 'VICE_CHANCELLOR'));

create table private.sweep_rsu_report_signoffs (
  tenant_id uuid not null,
  snapshot_id uuid not null,
  sponsor_id uuid not null,
  approved_at timestamptz not null default now(),
  primary key (tenant_id, snapshot_id),
  foreign key (tenant_id, snapshot_id) references private.sweep_rsu_report_candidates(tenant_id, id) on delete cascade
);

alter table private.sweep_rsu_report_signoffs enable row level security;
alter table private.sweep_rsu_report_signoffs force row level security;
revoke all on private.sweep_rsu_report_signoffs from public, anon, authenticated, service_role;
create trigger sweep_rsu_report_signoff_immutable before update on private.sweep_rsu_report_signoffs
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_rsu_sponsor_status(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'isSponsor', reviewer.review_role is not distinct from 'VICE_CHANCELLOR',
    'approvedAt', signoff.approved_at,
    'hasCurrentApprovals', (
      select count(*) = 2 from private.sweep_rsu_disclosure_decisions as decision
      join private.sweep_rsu_report_reviewers as appointee
        on appointee.tenant_id = decision.tenant_id and appointee.user_id = decision.reviewer_id
        and appointee.review_role = decision.review_role
      join public.sweep_memberships as active_member on active_member.tenant_id = appointee.tenant_id
        and active_member.user_id = appointee.user_id and active_member.is_active
      where decision.tenant_id = candidate.tenant_id and decision.snapshot_id = candidate.id and decision.decision = 'APPROVE'
    )
  )
  from private.sweep_rsu_report_reviewers as reviewer
  join public.sweep_memberships as membership using (tenant_id, user_id)
  join private.sweep_rsu_report_candidates as candidate on candidate.tenant_id = reviewer.tenant_id and candidate.id = p_snapshot
  left join private.sweep_rsu_report_signoffs as signoff on signoff.tenant_id = candidate.tenant_id and signoff.snapshot_id = candidate.id
  where reviewer.tenant_id = p_tenant and reviewer.user_id = (select auth.uid()) and membership.is_active
$$;

create function private.sweep_record_rsu_report_signoff(p_tenant uuid, p_snapshot uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_signoffs integer;
begin
  if v_actor is null then return 'unavailable'; end if;

  perform 1 from private.sweep_rsu_report_reviewers as reviewer
  join public.sweep_memberships as membership using (tenant_id, user_id)
  where reviewer.tenant_id = p_tenant and reviewer.user_id = v_actor
    and reviewer.review_role = 'VICE_CHANCELLOR' and membership.is_active
  for share of reviewer, membership;
  if not found then return 'unavailable'; end if;

  perform 1 from private.sweep_rsu_report_candidates
  where tenant_id = p_tenant and id = p_snapshot for key share;
  if not found then return 'unavailable'; end if;

  -- Keep the eligible assignments active until the sign-off commits.
  perform 1 from private.sweep_rsu_disclosure_decisions as decision
  join private.sweep_rsu_report_reviewers as reviewer
    on reviewer.tenant_id = decision.tenant_id and reviewer.user_id = decision.reviewer_id
    and reviewer.review_role = decision.review_role
  join public.sweep_memberships as membership on membership.tenant_id = reviewer.tenant_id
    and membership.user_id = reviewer.user_id and membership.is_active
  where decision.tenant_id = p_tenant and decision.snapshot_id = p_snapshot and decision.decision = 'APPROVE'
  order by decision.review_role
  for share of reviewer, membership;
  get diagnostics v_signoffs = row_count;
  if v_signoffs <> 2 then return 'disclosure_pending'; end if;

  insert into private.sweep_rsu_report_signoffs (tenant_id, snapshot_id, sponsor_id)
  values (p_tenant, p_snapshot, v_actor)
  on conflict (tenant_id, snapshot_id) do nothing;
  if not found then return 'already_signed'; end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_REPORT_SPONSOR_SIGNOFF', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate', p_snapshot::text);
  return 'signed';
end;
$$;

create function public.sweep_rsu_sponsor_status(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_rsu_sponsor_status(p_tenant, p_snapshot)
$$;

create function public.sweep_record_rsu_report_signoff(p_tenant uuid, p_snapshot uuid)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_record_rsu_report_signoff(p_tenant, p_snapshot)
$$;

revoke all on function private.sweep_rsu_sponsor_status(uuid,uuid), public.sweep_rsu_sponsor_status(uuid,uuid),
  private.sweep_record_rsu_report_signoff(uuid,uuid), public.sweep_record_rsu_report_signoff(uuid,uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_rsu_sponsor_status(uuid,uuid), public.sweep_rsu_sponsor_status(uuid,uuid),
  private.sweep_record_rsu_report_signoff(uuid,uuid), public.sweep_record_rsu_report_signoff(uuid,uuid)
  to authenticated;
