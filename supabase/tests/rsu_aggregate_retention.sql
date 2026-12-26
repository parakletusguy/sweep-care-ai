begin;

grant sweep_rsu_aggregate_retention to current_user with set true;

do $$
declare
  v_tenant uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
  v_review_user uuid := gen_random_uuid();
  v_due uuid := gen_random_uuid();
  v_cap uuid := gen_random_uuid();
  v_future uuid := gen_random_uuid();
  v_other_due uuid := gen_random_uuid();
  v_unreleased uuid := gen_random_uuid();
  v_action uuid := gen_random_uuid();
  v_comparison uuid := gen_random_uuid();
  v_selector jsonb := '[{"findingCode":"workload","metricCode":"workload","categoryCode":"high","scope":{"scope":"rsu"},"groupLabel":"All staff","evidence":"Synthetic evidence","methodNote":"Synthetic method"}]';
  v_body jsonb := '{"submissionCounts":[{"scope":"rsu","validSubmissions":35}],"metricCounts":[{"metricCode":"workload","cells":[{"scope":"rsu","validSubmissions":35}]}],"metricDistributions":[{"metricCode":"workload","categoryCodes":["high","low"],"cells":[{"scope":"rsu","counts":[20,15]}]}]}';
begin
  if has_function_privilege('authenticated', 'private.sweep_run_rsu_aggregate_retention()', 'execute')
    or has_function_privilege('service_role', 'private.sweep_read_rsu_aggregate_retention(uuid,uuid)', 'execute')
    or has_function_privilege('sweep_rsu_reporting_worker', 'private.sweep_run_rsu_aggregate_retention()', 'execute')
    or has_table_privilege('sweep_rsu_aggregate_retention', 'private.sweep_rsu_report_candidates', 'select')
    or has_table_privilege('sweep_rsu_aggregate_retention', 'private.sweep_rsu_released_findings', 'update') then
    raise exception 'Aggregate retention granted access outside its maintenance functions';
  end if;

  if private.sweep_rsu_aggregate_deadline(timestamptz '2024-02-29 00:15+01', timestamptz '2026-01-01 00:00+01')
    is distinct from timestamptz '2025-02-28 00:15+01' then
    raise exception 'The calendar-year cap did not preserve the Lagos release time';
  end if;

  perform set_config('test.retention_tenant', v_tenant::text, true);
  perform set_config('test.retention_other', v_other::text, true);
  perform set_config('test.retention_due', v_due::text, true);
  perform set_config('test.retention_cap', v_cap::text, true);
  perform set_config('test.retention_future', v_future::text, true);
  perform set_config('test.retention_other_due', v_other_due::text, true);
  perform set_config('test.retention_unreleased', v_unreleased::text, true);
  perform set_config('test.retention_action', v_action::text, true);
  perform set_config('test.retention_comparison', v_comparison::text, true);
  insert into auth.users(id,email,email_confirmed_at) values (v_review_user, v_review_user || '@example.invalid', now());
  insert into public.sweep_tenants(id,slug,name,sector) values
    (v_tenant, 'retention-' || v_tenant, 'Assigned retention fixture', 'school'),
    (v_other, 'retention-' || v_other, 'Unassigned retention fixture', 'school');
  insert into public.sweep_memberships(tenant_id,user_id,role) values (v_tenant,v_review_user,'ORG_ADMIN'), (v_other,v_review_user,'ORG_ADMIN');
  insert into private.sweep_rsu_report_reviewers(tenant_id,user_id,review_role) values (v_tenant,v_review_user,'PRIVACY_LEAD');
  insert into public.sweep_rsu_pilot_drafts(tenant_id,title) values (v_tenant,'Retention fixture'), (v_other,'Retention fixture');
  insert into public.sweep_rsu_pilot_review_copies(tenant_id,revision,title,description)
  values (v_tenant,1,'Retention fixture',''), (v_other,1,'Retention fixture','');

  insert into private.sweep_rsu_report_candidates(tenant_id,id,review_revision,campaign_id,notice_version,questionnaire_version,policy_version,body)
  select tenant_id,snapshot_id,1,gen_random_uuid(),'notice','questionnaire','policy',v_body
  from (values (v_tenant,v_due), (v_tenant,v_cap), (v_tenant,v_future), (v_other,v_other_due), (v_tenant,v_unreleased)) as fixture(tenant_id,snapshot_id);
  insert into private.sweep_rsu_report_signoffs(tenant_id,snapshot_id,sponsor_id)
  select tenant_id,id,v_review_user from private.sweep_rsu_report_candidates where tenant_id in (v_tenant,v_other);
  insert into private.sweep_rsu_report_wave_provenance(tenant_id,snapshot_id,opened_on,closed_on,population_version)
  select tenant_id,id,current_date-50,current_date-30,'fixture-staff' from private.sweep_rsu_report_candidates where tenant_id in (v_tenant,v_other);
  insert into private.sweep_rsu_release_manifests(tenant_id,id,snapshot_id,opened_on,closed_on,population_version,expires_at,audience,findings)
  select tenant_id,snapshot_id,snapshot_id,current_date-50,current_date-30,'fixture-staff',deadline,jsonb_build_object(v_review_user::text,true),v_selector
  from (values (v_tenant,v_due,now()-interval '1 day'), (v_tenant,v_cap,now()+interval '10 years'),
    (v_tenant,v_future,now()+interval '1 day'), (v_other,v_other_due,now()-interval '1 day')) as fixture(tenant_id,snapshot_id,deadline);
  insert into private.sweep_rsu_release_manifest_plans(tenant_id,manifest_id,snapshot_id,delegate_login,expires_at,audience,findings)
  select tenant_id,id,snapshot_id,session_user,expires_at,audience,findings
  from private.sweep_rsu_release_manifests where tenant_id in (v_tenant,v_other);
  insert into private.sweep_rsu_release_manifest_decisions(tenant_id,manifest_id,reviewer_id,review_role,decision)
  values (v_tenant,v_due,v_review_user,'PRIVACY_LEAD','APPROVE');
  insert into private.sweep_rsu_report_distributions(tenant_id,snapshot_id,manifest_id,released_by,released_at,withdrawn_at)
  select tenant_id,snapshot_id,id,v_review_user,case when snapshot_id = v_cap then now()-interval '13 months' else now()-interval '2 days' end,
    case when snapshot_id = v_due then now()-interval '23 hours' end
  from private.sweep_rsu_release_manifests where tenant_id in (v_tenant,v_other);
  insert into private.sweep_rsu_report_release_grants(tenant_id,snapshot_id,user_id,can_plan_actions)
  select tenant_id,snapshot_id,v_review_user,true from private.sweep_rsu_report_distributions where tenant_id in (v_tenant,v_other);
  insert into private.sweep_rsu_released_findings(tenant_id,snapshot_id,finding_code,affected_group,evidence_reference,method_note,
    valid_submissions,measure_code,measure_version,measure_unit,baseline_value,population_code)
  select tenant_id,snapshot_id,'workload','All staff','Synthetic evidence', 'Synthetic method',35,'workload','high','percent',57,'fixture-staff'
  from private.sweep_rsu_report_distributions where tenant_id in (v_tenant,v_other);
  insert into private.sweep_rsu_action_plans(tenant_id,id,snapshot_id,finding_code,proposed_change,owner_id,budget_currency,budget_minor_units,target_value,review_on,created_by)
  values (v_tenant,v_action,v_due,'workload','Review workload',v_review_user,'NGN',500,40,current_date+60,v_review_user);
  insert into private.sweep_rsu_action_comparisons(tenant_id,id,action_id,baseline_snapshot_id,baseline_finding_code,follow_up_snapshot_id,follow_up_finding_code)
  values (v_tenant,v_comparison,v_action,v_due,'workload',v_future,'workload');
  insert into private.sweep_rsu_aggregate_retention_workers(worker_login,tenant_id) values (session_user,v_tenant);

  perform set_config('request.jwt.claims', jsonb_build_object('sub',v_review_user)::text, true);
  if public.sweep_read_rsu_report_candidate(v_tenant,v_cap) is not null
    or public.sweep_read_rsu_release_manifest(v_tenant,v_cap) is not null
    or public.sweep_read_rsu_distributed_report(v_tenant,v_cap) is not null
    or public.sweep_rsu_programme_context(v_tenant,v_cap,'workload') is not null
    or public.sweep_read_rsu_planning_assistant(v_tenant,v_cap,'workload','FINDING') is not null
    or exists (select 1 from public.sweep_list_rsu_report_candidates(v_tenant) where snapshot_id in (v_due,v_cap))
    or public.sweep_read_rsu_report_candidate(v_tenant,v_unreleased) is null
    or public.sweep_read_rsu_distributed_report(v_tenant,v_future) is null then
    raise exception 'The retention deadline left an expired read open or closed another report early';
  end if;
  begin
    update private.sweep_rsu_report_candidates set body = null where tenant_id = v_tenant and id = v_future;
    raise exception 'The original payload could be changed outside retention';
  exception when sqlstate '55000' then null;
  end;
end;
$$;

-- Force the worker to fail after clearing the candidate and finding payloads.
create function private.sweep_test_fail_rsu_retention() returns trigger language plpgsql as $$
begin
  raise exception 'Synthetic retention failure' using errcode = 'PFR01';
end;
$$;
create trigger sweep_test_fail_rsu_retention before delete on private.sweep_rsu_release_manifest_plans
  for each row execute function private.sweep_test_fail_rsu_retention();

do $$
declare
  v_tenant uuid := current_setting('test.retention_tenant')::uuid;
  v_due uuid := current_setting('test.retention_due')::uuid;
begin
  begin
    perform private.sweep_run_rsu_aggregate_retention();
    raise exception 'The worker did not reach the simulated failure';
  exception when sqlstate 'PFR01' then null;
  end;
  if private.sweep_read_rsu_aggregate_retention(v_tenant,v_due) is not null
    or not exists (select 1 from private.sweep_rsu_report_candidates where tenant_id=v_tenant and id=v_due and body is not null)
    or not exists (select 1 from private.sweep_rsu_released_findings where tenant_id=v_tenant and snapshot_id=v_due and valid_submissions=35)
    or not exists (select 1 from private.sweep_rsu_release_manifests where tenant_id=v_tenant and snapshot_id=v_due and audience is not null) then
    raise exception 'Failed purge left missing data or spurious evidence';
  end if;
end;
$$;

drop trigger sweep_test_fail_rsu_retention on private.sweep_rsu_release_manifest_plans;

set local role sweep_rsu_aggregate_retention;
do $$
declare
  v_tenant uuid := current_setting('test.retention_tenant')::uuid;
  v_due uuid := current_setting('test.retention_due')::uuid;
  v_cap uuid := current_setting('test.retention_cap')::uuid;
  v_future uuid := current_setting('test.retention_future')::uuid;
  v_other uuid := current_setting('test.retention_other')::uuid;
  v_other_due uuid := current_setting('test.retention_other_due')::uuid;
  v_evidence jsonb;
begin
  if private.sweep_run_rsu_aggregate_retention() is distinct from 2 then
    raise exception 'Worker did not process the exact two due releases assigned to its login';
  end if;
  foreach v_due in array array[v_due,v_cap] loop
    v_evidence := private.sweep_read_rsu_aggregate_retention(v_tenant,v_due);
    if v_evidence - array['dueAt','completedAt'] is distinct from '{"snapshotCleared":true,"findingsCleared":true,"manifestsCleared":true,"grantsCleared":true}'::jsonb
      or (v_evidence ->> 'completedAt')::timestamptz < (v_evidence ->> 'dueAt')::timestamptz then
      raise exception 'Retention evidence did not verify each cleared store';
    end if;
  end loop;
  if private.sweep_read_rsu_aggregate_retention(v_tenant,v_future) is not null
    or private.sweep_read_rsu_aggregate_retention(v_other,v_other_due) is not null
    or private.sweep_run_rsu_aggregate_retention() is distinct from 0 then
    raise exception 'Retention touched an early or unassigned report, or repeated a successful deletion';
  end if;
end;
$$;
reset role;

do $$
declare
  v_tenant uuid := current_setting('test.retention_tenant')::uuid;
  v_other uuid := current_setting('test.retention_other')::uuid;
  v_due uuid := current_setting('test.retention_due')::uuid;
  v_future uuid := current_setting('test.retention_future')::uuid;
  v_unreleased uuid := current_setting('test.retention_unreleased')::uuid;
begin
  if not exists (select 1 from private.sweep_rsu_release_manifest_decisions where tenant_id=v_tenant and manifest_id=v_due and decision='APPROVE')
    or not exists (select 1 from private.sweep_rsu_action_plans where tenant_id=v_tenant and id=current_setting('test.retention_action')::uuid)
    or not exists (select 1 from private.sweep_rsu_action_comparisons where tenant_id=v_tenant and id=current_setting('test.retention_comparison')::uuid)
    or not exists (select 1 from private.sweep_rsu_report_candidates where tenant_id=v_other and id=current_setting('test.retention_other_due')::uuid and body is not null)
    or (select count(*) from private.sweep_rsu_report_candidates where tenant_id=v_tenant and id in (v_future,v_unreleased) and body is not null) <> 2
    or (select count(*) from public.sweep_audit_events where tenant_id=v_tenant and action='RSU_REPORT_AGGREGATE_DELETED') <> 2 then
    raise exception 'Retention lost approval/action records, crossed its scope or repeated evidence';
  end if;
  begin
    update private.sweep_rsu_report_candidates set body =
      (select body from private.sweep_rsu_report_candidates where tenant_id=v_tenant and id=v_future)
    where tenant_id=v_tenant and id=v_due;
    raise exception 'A purged aggregate body was restored';
  exception when sqlstate '55000' then null;
  end;
end;
$$;

rollback;
