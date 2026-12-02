create index sweep_rsu_report_candidates_recent_idx
  on private.sweep_rsu_report_candidates (tenant_id, created_at desc, id desc);

create function private.sweep_list_rsu_report_candidates(p_tenant uuid)
returns table (snapshot_id uuid, review_revision integer, policy_version text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select candidate.id, candidate.review_revision, candidate.policy_version, candidate.created_at
  from private.sweep_rsu_report_candidates as candidate
  where candidate.tenant_id = p_tenant and exists (
    select 1 from private.sweep_rsu_report_reviewers as reviewer
    join public.sweep_memberships as membership using (tenant_id, user_id)
    where reviewer.tenant_id = candidate.tenant_id
      and reviewer.user_id = (select auth.uid()) and membership.is_active
  )
  order by candidate.created_at desc, candidate.id desc
  limit 20
$$;

create function public.sweep_list_rsu_report_candidates(p_tenant uuid)
returns table (snapshot_id uuid, review_revision integer, policy_version text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from private.sweep_list_rsu_report_candidates(p_tenant)
$$;

revoke all on function private.sweep_list_rsu_report_candidates(uuid), public.sweep_list_rsu_report_candidates(uuid)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_list_rsu_report_candidates(uuid), public.sweep_list_rsu_report_candidates(uuid)
  to authenticated;
