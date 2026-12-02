alter table private.sweep_rsu_report_reviewers
  add column review_role text check (review_role in ('PRIVACY_LEAD', 'METHODS_REVIEWER')),
  add constraint sweep_rsu_report_reviewers_one_per_role unique (tenant_id, review_role);

create table private.sweep_rsu_disclosure_decisions (
  tenant_id uuid not null,
  snapshot_id uuid not null,
  review_role text not null check (review_role in ('PRIVACY_LEAD', 'METHODS_REVIEWER')),
  reviewer_id uuid not null,
  decision text not null check (decision in ('APPROVE', 'REQUEST_CHANGES')),
  decided_at timestamptz not null default now(),
  primary key (tenant_id, snapshot_id, review_role),
  unique (tenant_id, snapshot_id, reviewer_id),
  foreign key (tenant_id, snapshot_id) references private.sweep_rsu_report_candidates(tenant_id, id) on delete cascade
);

alter table private.sweep_rsu_disclosure_decisions enable row level security;
alter table private.sweep_rsu_disclosure_decisions force row level security;
revoke all on private.sweep_rsu_disclosure_decisions from public, anon, authenticated, service_role;
create trigger sweep_rsu_disclosure_decision_immutable before update on private.sweep_rsu_disclosure_decisions
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_rsu_disclosure_status(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'reviewRole', reviewer.review_role,
    'privacyDecision', privacy.decision,
    'methodsDecision', methods.decision,
    'hasDecided', exists (
      select 1 from private.sweep_rsu_disclosure_decisions as prior
      where prior.tenant_id = p_tenant and prior.snapshot_id = p_snapshot and prior.reviewer_id = reviewer.user_id
    )
  )
  from private.sweep_rsu_report_reviewers as reviewer
  join public.sweep_memberships as membership using (tenant_id, user_id)
  join private.sweep_rsu_report_candidates as candidate
    on candidate.tenant_id = reviewer.tenant_id and candidate.id = p_snapshot
  left join private.sweep_rsu_disclosure_decisions as privacy
    on privacy.tenant_id = candidate.tenant_id and privacy.snapshot_id = candidate.id and privacy.review_role = 'PRIVACY_LEAD'
  left join private.sweep_rsu_disclosure_decisions as methods
    on methods.tenant_id = candidate.tenant_id and methods.snapshot_id = candidate.id and methods.review_role = 'METHODS_REVIEWER'
  where reviewer.tenant_id = p_tenant and reviewer.user_id = (select auth.uid()) and membership.is_active
$$;

create function private.sweep_record_rsu_disclosure_decision(
  p_tenant uuid, p_snapshot uuid, p_review_role text, p_decision text
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_role text;
begin
  if v_actor is null or p_review_role is null or p_decision is null or p_decision not in ('APPROVE', 'REQUEST_CHANGES') then
    return 'unavailable';
  end if;

  select reviewer.review_role into v_role
  from private.sweep_rsu_report_reviewers as reviewer
  join public.sweep_memberships as membership using (tenant_id, user_id)
  where reviewer.tenant_id = p_tenant and reviewer.user_id = v_actor and membership.is_active
  for share of reviewer, membership;
  if v_role is null or v_role <> p_review_role then return 'unavailable'; end if;

  perform 1 from private.sweep_rsu_report_candidates where tenant_id = p_tenant and id = p_snapshot for key share;
  if not found then return 'unavailable'; end if;

  insert into private.sweep_rsu_disclosure_decisions (tenant_id, snapshot_id, review_role, reviewer_id, decision)
  values (p_tenant, p_snapshot, v_role, v_actor, p_decision) on conflict do nothing;
  if not found then
    if exists (
      select 1 from private.sweep_rsu_disclosure_decisions
      where tenant_id = p_tenant and snapshot_id = p_snapshot and review_role = v_role
        and reviewer_id = v_actor and decision = p_decision
    ) then return 'already_recorded'; end if;
    return 'conflict';
  end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id, details)
  values (p_tenant, v_actor, 'RSU_DISCLOSURE_DECISION_RECORDED', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate',
    p_snapshot::text, jsonb_build_object('reviewRole', v_role, 'decision', p_decision));
  return 'recorded';
end;
$$;

create function public.sweep_rsu_disclosure_status(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_rsu_disclosure_status(p_tenant, p_snapshot)
$$;

create function public.sweep_record_rsu_disclosure_decision(
  p_tenant uuid, p_snapshot uuid, p_review_role text, p_decision text
)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_record_rsu_disclosure_decision(p_tenant, p_snapshot, p_review_role, p_decision)
$$;

revoke all on function private.sweep_rsu_disclosure_status(uuid,uuid), public.sweep_rsu_disclosure_status(uuid,uuid),
  private.sweep_record_rsu_disclosure_decision(uuid,uuid,text,text), public.sweep_record_rsu_disclosure_decision(uuid,uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_rsu_disclosure_status(uuid,uuid), public.sweep_rsu_disclosure_status(uuid,uuid),
  private.sweep_record_rsu_disclosure_decision(uuid,uuid,text,text), public.sweep_record_rsu_disclosure_decision(uuid,uuid,text,text)
  to authenticated;
