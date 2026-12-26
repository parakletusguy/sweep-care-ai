begin;

do $$
declare
  v_tenant uuid := gen_random_uuid(); v_other_tenant uuid := gen_random_uuid();
  v_planner uuid := gen_random_uuid(); v_sponsor uuid := gen_random_uuid(); v_privacy uuid := gen_random_uuid();
  v_methods uuid := gen_random_uuid(); v_recipient uuid := gen_random_uuid(); v_outside uuid := gen_random_uuid();
  v_baseline uuid := gen_random_uuid(); v_follow_up uuid := gen_random_uuid(); v_option uuid := gen_random_uuid();
  v_action uuid := gen_random_uuid(); v_subgroup_action uuid := gen_random_uuid(); v_pair uuid := gen_random_uuid();
  v_summary uuid; v_user uuid; v_kind text; v_body text; v_hash text; v_review jsonb; v_download jsonb;
  v_leadership uuid := gen_random_uuid(); v_donor uuid := gen_random_uuid(); v_implementation uuid := gen_random_uuid();
  v_participant uuid := gen_random_uuid(); v_invalid_recipient uuid := gen_random_uuid(); v_subgroup_summary uuid := gen_random_uuid();
  v_whole_group text := encode(sha256(convert_to('{"scope":"rsu"}'::jsonb::text,'UTF8')),'hex');
  v_expiry timestamptz := now() + interval '1 day';
begin
  if has_function_privilege('anon','public.sweep_rsu_programme_summary_read(uuid,uuid,boolean)','execute')
    or has_function_privilege('service_role','public.sweep_rsu_programme_summary_transition(uuid,uuid,text,text)','execute')
    or has_function_privilege('authenticated','private.sweep_rsu_programme_summary_content(uuid,uuid)','execute')
    or has_table_privilege('authenticated','private.sweep_rsu_programme_summary_plans','insert') then
    raise exception 'Programme summary grants bypass the reviewed distribution workflow';
  end if;
  foreach v_user in array array[v_planner,v_sponsor,v_privacy,v_methods,v_recipient,v_outside] loop
    insert into auth.users(id,email,email_confirmed_at) values(v_user,v_user || '@example.invalid',now());
  end loop;
  insert into public.sweep_tenants(id,slug,name,sector) values
    (v_tenant,'brief-' || v_tenant,'Programme fixture','school'),(v_other_tenant,'outside-' || v_other_tenant,'Other fixture','school');
  insert into public.sweep_memberships(tenant_id,user_id,role) values (v_tenant,v_planner,'ORG_ADMIN'),(v_tenant,v_sponsor,'ORG_ADMIN'),
    (v_tenant,v_privacy,'WELLBEING_PROFESSIONAL'),(v_tenant,v_methods,'ORG_ADMIN'),(v_tenant,v_recipient,'PARTICIPANT'),
    (v_other_tenant,v_outside,'ORG_ADMIN');
  insert into private.sweep_rsu_report_reviewers(tenant_id,user_id,review_role) values (v_tenant,v_sponsor,'VICE_CHANCELLOR'),
    (v_tenant,v_privacy,'PRIVACY_LEAD'),(v_tenant,v_methods,'METHODS_REVIEWER');
  insert into public.sweep_rsu_pilot_drafts(tenant_id,title) values(v_tenant,'Synthetic programme summary');
  insert into public.sweep_rsu_pilot_review_copies(tenant_id,revision,title,description) values(v_tenant,1,'Synthetic programme summary','');
  insert into private.sweep_rsu_report_candidates(tenant_id,id,review_revision,campaign_id,notice_version,questionnaire_version,policy_version,body)
  select v_tenant,id,1,gen_random_uuid(),'notice','tool','policy','{"submissionCounts":[{"scope":"rsu","validSubmissions":35}],"metricCounts":[],"metricDistributions":[]}'::jsonb
  from unnest(array[v_baseline,v_follow_up]) as wave(id);
  insert into private.sweep_rsu_report_signoffs(tenant_id,snapshot_id,sponsor_id)
  select v_tenant,id,v_sponsor from unnest(array[v_baseline,v_follow_up]) as wave(id);
  insert into private.sweep_rsu_release_waves(tenant_id,snapshot_id,opened_on,closed_on,population_version) values
    (v_tenant,v_baseline,date '2020-01-01',date '2020-01-14','fixture-staff'),(v_tenant,v_follow_up,date '2020-03-01',date '2020-03-14','fixture-staff');
  insert into private.sweep_rsu_release_manifests(tenant_id,id,snapshot_id,opened_on,closed_on,population_version,expires_at,audience,findings)
  select tenant_id,snapshot_id,snapshot_id,opened_on,closed_on,population_version,v_expiry,jsonb_build_object(v_planner::text,true),'[]'::jsonb
  from private.sweep_rsu_release_waves where tenant_id=v_tenant;
  insert into private.sweep_rsu_report_distributions(tenant_id,snapshot_id,manifest_id,released_by)
  select v_tenant,id,id,v_sponsor from unnest(array[v_baseline,v_follow_up]) as wave(id);
  insert into private.sweep_rsu_report_release_grants(tenant_id,snapshot_id,user_id,can_plan_actions)
  select v_tenant,wave.id,account.id,account.id=v_planner from unnest(array[v_baseline,v_follow_up]) as wave(id)
  cross join unnest(array[v_planner,v_sponsor,v_privacy,v_methods]) as account(id);
  insert into private.sweep_rsu_released_findings(tenant_id,snapshot_id,finding_code,affected_group,evidence_reference,method_note,valid_submissions,
    measure_code,measure_version,measure_unit,baseline_value,population_code) values
    (v_tenant,v_baseline,'workload','All staff','Protected fixture evidence','Protected methods',30,'workload','high','percent',50,v_whole_group),
    (v_tenant,v_follow_up,'workload','All staff','Protected fixture evidence','Protected methods',22,'workload','high','percent',40,v_whole_group),
    (v_tenant,v_baseline,'subgroup','Faculty fixture','Protected fixture evidence','Protected methods',20,'workload','high','percent',40,'subgroup');
  insert into public.sweep_knowledge_resources(id,tenant_id,approved_by,title,url,excerpt,tags,audience,language_code,jurisdiction_code,review_due_on,
    programme_measure,programme_responsible_role,programme_requirements,programme_success_criterion)
  values(v_option,v_tenant,v_planner,'Reviewed programme','https://example.invalid/programme','Synthetic reviewed planning options.','programme',
    array['RSU_PROGRAMME'],'en','NG',current_date+30,'workload','Coordinator','Arrange the sessions','Repeat the comparable item');
  insert into private.sweep_rsu_action_plans(tenant_id,id,snapshot_id,finding_code,proposed_change,owner_id,budget_currency,budget_minor_units,target_value,review_on,created_by) values
    (v_tenant,v_action,v_baseline,'workload','Review workload in planning sessions',v_planner,'NGN',20000,40,date '2020-02-21',v_planner),
    (v_tenant,v_subgroup_action,v_baseline,'subgroup','Review workload in planning sessions',v_planner,'NGN',20000,40,date '2020-02-21',v_planner);
  insert into private.sweep_rsu_action_programmes(tenant_id,action_id,option_id,partners,delivery_plan)
  select v_tenant,id,v_option,'Programme Office','One accessible planning session' from unnest(array[v_action,v_subgroup_action]) as action(id);
  insert into private.sweep_rsu_action_milestones(tenant_id,action_id,position,title,due_on)
  select v_tenant,id,1,'Review workload allocations',date '2020-02-14' from unnest(array[v_action,v_subgroup_action]) as action(id);
  insert into private.sweep_rsu_action_sponsor_decisions(tenant_id,action_id,sponsor_id,decision,note)
  select v_tenant,id,v_sponsor,'APPROVE','' from unnest(array[v_action,v_subgroup_action]) as action(id);
  insert into private.sweep_rsu_action_delivery(tenant_id,action_id,started_at,completed_at,spent_minor_units)
  select v_tenant,id,'2020-01-21 09:00+01'::timestamptz,'2020-02-14 09:00+01'::timestamptz,19000 from unnest(array[v_action,v_subgroup_action]) as action(id);
  insert into private.sweep_rsu_action_milestone_completions(tenant_id,action_id,position,completed_by,note)
  values(v_tenant,v_action,1,v_planner,'Private delivery note from fixture');
  insert into private.sweep_rsu_action_comparisons(tenant_id,id,action_id,baseline_snapshot_id,baseline_finding_code,follow_up_snapshot_id,follow_up_finding_code)
  values(v_tenant,v_pair,v_action,v_baseline,'workload',v_follow_up,'workload');
  insert into private.sweep_rsu_action_comparison_decisions(tenant_id,comparison_id,review_role,reviewer_id,decision) values
    (v_tenant,v_pair,'PRIVACY_LEAD',v_privacy,'APPROVE'),(v_tenant,v_pair,'METHODS_REVIEWER',v_methods,'APPROVE');
  insert into private.sweep_rsu_programme_summary_plans(tenant_id,id,action_id,audience,recipients,comparison_id,expires_at) values
    (v_tenant,v_leadership,v_action,'LEADERSHIP',array[v_planner],v_pair,v_expiry),
    (v_tenant,v_donor,v_action,'DONOR',array[v_recipient],v_pair,v_expiry),
    (v_tenant,v_implementation,v_action,'IMPLEMENTATION',array[v_planner],null,v_expiry),
    (v_tenant,v_participant,v_action,'PARTICIPANT',array[v_recipient],null,v_expiry),
    (v_tenant,v_invalid_recipient,v_action,'LEADERSHIP',array[v_recipient],null,v_expiry),
    (v_tenant,v_subgroup_summary,v_subgroup_action,'PARTICIPANT',array[v_recipient],null,v_expiry);

  execute 'set local role authenticated';
  foreach v_summary in array array[v_leadership,v_donor,v_implementation,v_participant] loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_planner)::text,true);
    v_review := public.sweep_rsu_programme_summary_read(v_tenant,v_summary,false);
    v_body := v_review ->> 'body'; v_hash := v_review ->> 'hash'; v_kind := v_review ->> 'audience';
    if v_body is null or v_hash is null or v_body like '%Private delivery note%'
      or v_body like '%Protected fixture evidence%'
      or (v_kind='IMPLEMENTATION' and (v_body not like '%Delivery partners%' or v_body like '%valid submissions%'))
      or (v_kind='PARTICIPANT' and (v_body not like '%You said, we did%' or v_body like '%20000%' or v_body like '%valid submissions%'))
      or (v_kind in ('DONOR','LEADERSHIP') and (v_body not like '%22 valid submissions%' or v_body not like '%30 valid submissions%'
        or v_body not like '%Observed difference -10 percentage points%' or v_body like '%Private delivery note%'))
      or (v_kind='DONOR' and v_body like '%Affected group%') then
      raise exception 'Wrong content released for audience %', v_kind;
    end if;
    if public.sweep_rsu_programme_summary_read(v_tenant,v_summary,true) is not null
      or public.sweep_rsu_programme_summary_transition(v_tenant,v_summary,'PREPARE',repeat('a',64)) is distinct from 'conflict'
      or public.sweep_rsu_programme_summary_transition(v_tenant,v_summary,'PREPARE',v_hash) is distinct from 'recorded'
      or public.sweep_rsu_programme_summary_transition(v_tenant,v_summary,'PREPARE',v_hash) is distinct from 'already_recorded' then
      raise exception 'Preparation or its retry failed to enforce the exact copy';
    end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_sponsor)::text,true);
    if public.sweep_rsu_programme_summary_transition(v_tenant,v_summary,'RELEASE',v_hash) is distinct from 'unavailable' then
      raise exception 'Summary released before independent review';
    end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_privacy)::text,true);
    if public.sweep_rsu_programme_summary_transition(v_tenant,v_summary,'APPROVE',v_hash) is distinct from 'recorded' then
      raise exception 'The privacy reviewer could not approve the exact copy';
    end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_methods)::text,true);
    if public.sweep_rsu_programme_summary_transition(v_tenant,v_summary,'APPROVE',v_hash) is distinct from 'recorded' then
      raise exception 'The methods reviewer could not approve the exact copy';
    end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_sponsor)::text,true);
    if public.sweep_rsu_programme_summary_transition(v_tenant,v_summary,'RELEASE',v_hash) is distinct from 'recorded'
      or public.sweep_rsu_programme_summary_read(v_tenant,v_summary,true) is not null then
      raise exception 'Sponsor release bypassed recipient-only export';
    end if;
    v_user := case when v_kind in ('LEADERSHIP','IMPLEMENTATION') then v_planner else v_recipient end;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',v_user)::text,true);
    v_download := public.sweep_rsu_programme_summary_read(v_tenant,v_summary,true);
    if v_download is distinct from jsonb_build_object('audience',v_kind,'body',v_body) then
      raise exception 'Recipient download and approved copy are different';
    end if;
  end loop;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_planner)::text,true);
  if public.sweep_rsu_programme_summary_read(v_tenant,v_subgroup_summary,false) ->> 'body' is not null
    or public.sweep_rsu_programme_summary_transition(v_tenant,v_invalid_recipient,'PREPARE',
      public.sweep_rsu_programme_summary_read(v_tenant,v_invalid_recipient,false) ->> 'hash') is distinct from 'recipient_unavailable' then
    raise exception 'Output crossed the overall-only or underlying report audience controls';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_outside)::text,true);
  if public.sweep_rsu_programme_summary_read(v_tenant,v_donor,false) is not null
    or public.sweep_rsu_programme_summary_read(v_other_tenant,v_donor,true) is not null then
    raise exception 'Summary crossed its organization boundary';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_privacy)::text,true);
  if public.sweep_rsu_programme_summary_transition(v_tenant,v_participant,'WITHDRAW',null) is distinct from 'recorded'
    or public.sweep_rsu_programme_summary_transition(v_tenant,v_participant,'WITHDRAW',null) is distinct from 'already_recorded' then
    raise exception 'The designated privacy reviewer could not withdraw the summary';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_recipient)::text,true);
  if public.sweep_rsu_programme_summary_read(v_tenant,v_participant,true) is not null then
    raise exception 'A withdrawn brief still downloaded';
  end if;
  execute 'reset role';
  update private.sweep_rsu_report_distributions set withdrawn_at=now() where tenant_id=v_tenant and snapshot_id=v_follow_up;
  if public.sweep_rsu_programme_summary_read(v_tenant,v_donor,true) is not null then
    raise exception 'A removed follow-up result stayed in a donor brief';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',v_planner)::text,true);
  if public.sweep_rsu_programme_summary_read(v_tenant,v_implementation,true) is null then
    raise exception 'Follow-up withdrawal affected an independently reviewed implementation plan';
  end if;
  if (select count(*) from public.sweep_audit_events where tenant_id=v_tenant and action='RSU_PROGRAMME_SUMMARY_DOWNLOADED') <> 5 then
    raise exception 'There was no audit record for each exact download';
  end if;
end;
$$;

rollback;
