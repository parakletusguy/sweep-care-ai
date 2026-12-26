begin;

do $$
declare
  v_tenant uuid := gen_random_uuid();
  v_other_tenant uuid := gen_random_uuid();
  v_sponsor uuid := gen_random_uuid();
  v_privacy uuid := gen_random_uuid();
  v_methods uuid := gen_random_uuid();
  v_reader uuid := gen_random_uuid();
  v_non_reader uuid := gen_random_uuid();
  v_snapshot uuid := gen_random_uuid();
  v_hidden_manifest uuid := gen_random_uuid();
  v_manifest uuid := gen_random_uuid();
  v_wrong_audience uuid := gen_random_uuid();
  v_expired_manifest uuid := gen_random_uuid();
  v_user uuid;
  v_report jsonb;
  v_body jsonb := '{"submissionCounts":[{"scope":"rsu","validSubmissions":35},{"scope":"faculty","facultyCode":"small","validSubmissions":null}],
    "metricCounts":[{"metricCode":"workload","cells":[{"scope":"rsu","validSubmissions":35},{"scope":"faculty","facultyCode":"small","validSubmissions":null}]}],
    "metricDistributions":[{"metricCode":"workload","categoryCodes":["high","low"],"cells":[{"scope":"rsu","counts":[20,15]},{"scope":"faculty","facultyCode":"small","counts":null}]}]}';
  v_audience jsonb := jsonb_build_object(v_reader::text, true);
  v_visible jsonb := '[{"findingCode":"workload-high","metricCode":"workload","categoryCode":"high","scope":{"scope":"rsu"},
    "groupLabel":"All staff","evidence":"Reviewed workload distribution","methodNote":"High category among valid submissions"}]';
begin
  if has_function_privilege('anon', 'public.sweep_publish_rsu_report_distribution(uuid,uuid)', 'execute')
    or has_function_privilege('service_role', 'public.sweep_publish_rsu_report_distribution(uuid,uuid)', 'execute')
    or has_function_privilege('anon', 'private.sweep_read_rsu_distributed_report(uuid,uuid)', 'execute')
    or has_table_privilege('authenticated', 'private.sweep_rsu_release_manifests', 'select') then
    raise exception 'Unapproved role has release management or manifest access';
  end if;

  foreach v_user in array array[v_sponsor,v_privacy,v_methods,v_reader,v_non_reader] loop
    insert into auth.users(id,email,email_confirmed_at) values (v_user,v_user::text || '@example.invalid',now());
  end loop;
  insert into public.sweep_tenants(id,slug,name,sector) values
    (v_tenant,'distribution-' || v_tenant,'Distribution test','school'),
    (v_other_tenant,'other-' || v_other_tenant,'Other organization','school');
  insert into public.sweep_memberships(tenant_id,user_id,role) values (v_tenant,v_sponsor,'ORG_ADMIN'),
    (v_tenant,v_privacy,'WELLBEING_PROFESSIONAL'), (v_tenant,v_methods,'ORG_ADMIN'), (v_tenant,v_reader,'HR_MANAGER'),
    (v_tenant,v_non_reader,'ORG_ADMIN'), (v_other_tenant,v_non_reader,'ORG_ADMIN');
  insert into private.sweep_rsu_report_reviewers(tenant_id,user_id,review_role) values
    (v_tenant,v_sponsor,'VICE_CHANCELLOR'),(v_tenant,v_privacy,'PRIVACY_LEAD'),(v_tenant,v_methods,'METHODS_REVIEWER');
  insert into public.sweep_rsu_pilot_drafts(tenant_id,title) values (v_tenant,'Synthetic release');
  insert into public.sweep_rsu_pilot_review_copies(tenant_id,revision,title,description) values (v_tenant,1,'Synthetic release','');
  insert into private.sweep_rsu_report_candidates(tenant_id,id,review_revision,campaign_id,notice_version,questionnaire_version,policy_version,body)
    values (v_tenant,v_snapshot,1,gen_random_uuid(),'test-notice','test-questionnaire','test-policy',v_body);
  insert into private.sweep_rsu_report_signoffs(tenant_id,snapshot_id,sponsor_id) values (v_tenant,v_snapshot,v_sponsor);
  insert into private.sweep_rsu_release_manifests(tenant_id,id,snapshot_id,opened_on,closed_on,population_version,expires_at,audience,findings)
  select v_tenant, fixture.id, v_snapshot, date '2025-02-01', date '2025-02-01', 'test-staff', fixture.expires_at, fixture.audience, fixture.findings
  from (values
    (v_manifest, now() + interval '1 day', v_audience, v_visible),
    (v_hidden_manifest, now() + interval '1 day', v_audience, jsonb_set(v_visible,'{0,scope}','{"scope":"faculty","facultyCode":"small"}')),
    (v_wrong_audience, now() + interval '1 day', jsonb_build_object(gen_random_uuid()::text, true), v_visible),
    (v_expired_manifest, now() - interval '1 day', v_audience, v_visible)
  ) as fixture(id,expires_at,audience,findings);

  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_sponsor)::text,true);
  if private.sweep_publish_rsu_report_distribution(v_tenant,v_manifest) is distinct from 'review_pending' then
    raise exception 'Snapshot signoff granted distribution before the manifest was reviewed';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_reader)::text,true);
  if private.sweep_read_rsu_distributed_report(v_tenant,v_snapshot) is not null then
    raise exception 'A pending manifest granted report access';
  end if;

  foreach v_user in array array[v_manifest,v_hidden_manifest,v_wrong_audience,v_expired_manifest] loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_privacy)::text,true);
    if private.sweep_decide_rsu_report_distribution(v_tenant,v_user,'APPROVE') is distinct from 'decided' then
      raise exception 'Privacy lead could not record a decision';
    end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_methods)::text,true);
    if private.sweep_decide_rsu_report_distribution(v_tenant,v_user,'APPROVE') is distinct from 'decided' then
      raise exception 'Methods reviewer could not record a decision';
    end if;
  end loop;
  if private.sweep_publish_rsu_report_distribution(v_tenant,v_manifest) is distinct from 'unavailable' then
    raise exception 'A reviewer without the sponsor role distributed a report';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_sponsor)::text,true);
  if private.sweep_publish_rsu_report_distribution(v_tenant,v_hidden_manifest) is distinct from 'invalid_findings'
    or private.sweep_publish_rsu_report_distribution(v_tenant,v_wrong_audience) is distinct from 'audience_unavailable'
    or private.sweep_publish_rsu_report_distribution(v_tenant,v_expired_manifest) is distinct from 'invalid_manifest' then
    raise exception 'Distribution accepted a withheld cell, nonmember, or expired manifest';
  end if;
  if private.sweep_publish_rsu_report_distribution(v_tenant,v_manifest) is distinct from 'released' then
    raise exception 'Sponsor could not distribute a valid reviewed report';
  end if;
  if private.sweep_publish_rsu_report_distribution(v_tenant,v_manifest) is distinct from 'already_released' then
    raise exception 'Release retry did not preserve the published distribution';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_non_reader)::text,true);
  if private.sweep_read_rsu_distributed_report(v_tenant,v_snapshot) is not null
    or private.sweep_read_rsu_distributed_report(v_other_tenant,v_snapshot) is not null then
    raise exception 'Organization membership granted unauthorized distribution access';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_reader)::text,true);
  v_report := private.sweep_read_rsu_distributed_report(v_tenant,v_snapshot);
  if v_report -> 'body' is distinct from v_body or v_report ? 'audience' or v_report ? 'findings'
    or v_report -> 'groupLabels' is distinct from '[]'::jsonb
    or v_report -> 'collection' is distinct from jsonb_build_object('openedOn', '2025-02-01',
      'closedOn', '2025-02-01', 'populationVersion', 'test-staff')
    or not exists (select 1 from private.sweep_rsu_released_findings where tenant_id = v_tenant and snapshot_id = v_snapshot
      and finding_code = 'workload-high' and valid_submissions = 35 and abs(baseline_value - (20.0 / 35 * 100)) < 0.000001)
    or not exists (select 1 from private.sweep_rsu_report_release_audience where tenant_id = v_tenant and snapshot_id = v_snapshot
      and user_id = v_reader and can_plan_actions) then
    raise exception 'The audience or finding projection did not match the reviewed snapshot';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_privacy)::text,true);
  if private.sweep_withdraw_rsu_report_distribution(v_tenant,v_snapshot) is distinct from 'withdrawn' then
    raise exception 'Privacy lead could not withdraw the distribution';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_reader)::text,true);
  if private.sweep_read_rsu_distributed_report(v_tenant,v_snapshot) is not null
    or exists (select 1 from private.sweep_rsu_report_release_audience where tenant_id = v_tenant and snapshot_id = v_snapshot) then
    raise exception 'Report or action access survived distribution withdrawal';
  end if;
end;
$$;

rollback;
