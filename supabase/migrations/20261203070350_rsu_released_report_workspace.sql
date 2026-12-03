create function private.sweep_list_rsu_distributed_reports(p_tenant uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('snapshotId', report.snapshot_id,
    'reviewRevision', report.review_revision, 'releasedAt', report.released_at)
    order by report.released_at desc, report.snapshot_id), '[]'::jsonb)
  from (
    select distribution.snapshot_id, distribution.released_at, candidate.review_revision
    from private.sweep_rsu_report_release_audience as audience
    join private.sweep_rsu_report_distributions as distribution using (tenant_id, snapshot_id)
    join private.sweep_rsu_report_candidates as candidate on candidate.tenant_id = distribution.tenant_id
      and candidate.id = distribution.snapshot_id
    join public.sweep_memberships as member on member.tenant_id = audience.tenant_id
      and member.user_id = audience.user_id and member.is_active
    join public.sweep_tenants as tenant on tenant.id = audience.tenant_id and tenant.is_active
    where audience.tenant_id = p_tenant and audience.user_id = (select auth.uid())
  ) as report
$$;

create function public.sweep_list_rsu_distributed_reports(p_tenant uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_list_rsu_distributed_reports(p_tenant)
$$;

create function public.sweep_read_rsu_distributed_report(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_read_rsu_distributed_report(p_tenant, p_snapshot)
$$;

revoke all on function private.sweep_list_rsu_distributed_reports(uuid), public.sweep_list_rsu_distributed_reports(uuid),
  public.sweep_read_rsu_distributed_report(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function private.sweep_list_rsu_distributed_reports(uuid), public.sweep_list_rsu_distributed_reports(uuid),
  private.sweep_read_rsu_distributed_report(uuid, uuid), public.sweep_read_rsu_distributed_report(uuid, uuid) to authenticated;
