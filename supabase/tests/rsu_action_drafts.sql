-- Exercise the action draft transaction on the isolated migrated stack. Roll back all test data.
begin;

do $$
declare
  v_tenant uuid := gen_random_uuid();
  v_other_tenant uuid := gen_random_uuid();
  v_planner uuid := gen_random_uuid();
  v_owner uuid := gen_random_uuid();
  v_sponsor uuid := gen_random_uuid();
  v_privacy uuid := gen_random_uuid();
  v_methods uuid := gen_random_uuid();
  v_other_user uuid := gen_random_uuid();
  v_snapshot uuid := gen_random_uuid();
  v_follow_up uuid := gen_random_uuid();
  v_overlap uuid := gen_random_uuid();
  v_other_policy uuid := gen_random_uuid();
  v_expired_follow_up_manifest uuid := gen_random_uuid();
  v_comparison uuid := gen_random_uuid();
  v_changes_requested uuid := gen_random_uuid();
  v_action uuid := gen_random_uuid();
  v_programme uuid := gen_random_uuid();
  v_pending_programme uuid := gen_random_uuid();
  v_option uuid := gen_random_uuid();
  v_unrelated_option uuid := gen_random_uuid();
  v_review date := date '2028-06-01';
  v_today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  v_milestones jsonb := '[{"title":"Agree changes","dueOn":"2028-05-14"},{"title":"Review progress","dueOn":"2028-05-30"}]';
  v_signature text := 'private.sweep_save_rsu_action_draft(uuid,uuid,uuid,text,text,uuid,text,bigint,double precision,date,jsonb)';
  v_scope text := encode(sha256(convert_to('{"scope":"faculty","facultyCode":"example"}'::jsonb::text,'UTF8')),'hex');
  v_context_body jsonb := '{"submissionCounts":[{"scope":"rsu","validSubmissions":100},
    {"scope":"faculty","facultyCode":"example","validSubmissions":45},
    {"scope":"faculty","facultyCode":"withheld","validSubmissions":null}],
    "metricCounts":[{"metricCode":"workload","cells":[{"scope":"rsu","validSubmissions":60},
    {"scope":"faculty","facultyCode":"example","validSubmissions":30},
    {"scope":"faculty","facultyCode":"withheld","validSubmissions":null}]}],"metricDistributions":[]}';
  v_read jsonb;
begin
  if has_function_privilege('anon', v_signature, 'execute')
    or has_function_privilege('service_role', v_signature, 'execute')
    or has_table_privilege('authenticated', 'private.sweep_rsu_action_plans', 'select')
    or has_table_privilege('authenticated', 'private.sweep_rsu_released_findings', 'insert')
    or has_function_privilege('authenticated', 'private.sweep_read_rsu_action_plan(uuid,uuid)', 'execute')
    or has_function_privilege('anon', 'public.sweep_decide_rsu_action_plan(uuid,uuid,text,text)', 'execute')
    or has_function_privilege('anon', 'public.sweep_record_rsu_action_delivery(uuid,uuid,text,integer,text,bigint)', 'execute')
    or has_function_privilege('anon', 'public.sweep_rsu_action_workspace_detail(uuid,uuid)', 'execute')
    or has_function_privilege('authenticated', 'private.sweep_comparable_rsu_action_pair(uuid,uuid,uuid,text)', 'execute')
    or has_function_privilege('authenticated', 'private.sweep_rsu_follow_up_submission_context(jsonb,text,text,bigint,jsonb)', 'execute')
    or has_function_privilege('authenticated', 'private.sweep_decide_rsu_action_follow_up(uuid,uuid,uuid,uuid,text,text)', 'execute')
    or has_function_privilege('anon', 'public.sweep_read_rsu_action_outcome(uuid,uuid)', 'execute')
    or has_function_privilege('anon', 'public.sweep_submit_rsu_follow_up_review(uuid,uuid,uuid,text,uuid,boolean,text)', 'execute')
    or has_function_privilege('anon', 'public.sweep_read_rsu_follow_up_window(uuid,uuid)', 'execute')
    or has_function_privilege('anon', 'public.sweep_rsu_programme_context(uuid,uuid,text)', 'execute')
    or has_function_privilege('anon', 'public.sweep_read_rsu_planning_assistant(uuid,uuid,text,text)', 'execute')
    or has_function_privilege('service_role', 'public.sweep_read_rsu_planning_assistant(uuid,uuid,text,text)', 'execute')
    or has_table_privilege('authenticated', 'private.sweep_rsu_action_programmes', 'select')
    or has_table_privilege('authenticated', 'private.sweep_rsu_follow_up_windows', 'insert')
    or has_table_privilege('authenticated', 'private.sweep_rsu_follow_up_window_decisions', 'update') then
    raise exception 'Action draft storage or its private transaction is exposed';
  end if;

  if private.sweep_rsu_follow_up_submission_context(v_context_body, v_scope, 'workload', 30, null)
      is distinct from '{"submissions":45,"outsideValidBase":15}'::jsonb
    or private.sweep_rsu_follow_up_submission_context(v_context_body, v_scope, 'workload', 30, '{"minimumValidSubmissions":20}') is not null
    or private.sweep_rsu_follow_up_submission_context(v_context_body, v_scope, 'different-measure', 30, null) is not null
    or private.sweep_rsu_follow_up_submission_context(v_context_body, v_scope, 'workload', 31, null) is not null
    or private.sweep_rsu_follow_up_submission_context(v_context_body, 'old-population-code', 'workload', 30, null) is not null
    or private.sweep_rsu_follow_up_submission_context(v_context_body,
      encode(sha256(convert_to('{"scope":"faculty","facultyCode":"withheld"}'::jsonb::text,'UTF8')),'hex'),
      'workload', 30, null) is not null
    or private.sweep_rsu_follow_up_submission_context(
      jsonb_set(v_context_body, '{submissionCounts,1,validSubmissions}', '30'), v_scope, 'workload', 30, null)
      is distinct from '{"submissions":30,"outsideValidBase":0}'::jsonb then
    raise exception 'Follow-up context combined scopes, substituted an unreviewed base or revealed a small remainder';
  end if;

  insert into auth.users (id, email, email_confirmed_at) values
    (v_planner, v_planner::text || '@example.invalid', now()),
    (v_owner, v_owner::text || '@example.invalid', now()),
    (v_sponsor, v_sponsor::text || '@example.invalid', now()),
    (v_privacy, v_privacy::text || '@example.invalid', now()),
    (v_methods, v_methods::text || '@example.invalid', now()),
    (v_other_user, v_other_user::text || '@example.invalid', now());
  insert into public.sweep_tenants (id, slug, name, sector) values
    (v_tenant, 'actions-' || v_tenant, 'Action test organization', 'school'),
    (v_other_tenant, 'actions-' || v_other_tenant, 'Other test organization', 'school');
  insert into public.sweep_memberships (tenant_id, user_id, role) values
    (v_tenant, v_planner, 'ORG_ADMIN'), (v_tenant, v_owner, 'HR_MANAGER'),
    (v_tenant, v_sponsor, 'ORG_ADMIN'), (v_tenant, v_privacy, 'WELLBEING_PROFESSIONAL'),
    (v_tenant, v_methods, 'ORG_ADMIN'), (v_other_tenant, v_other_user, 'ORG_ADMIN');
  insert into public.sweep_rsu_pilot_drafts (tenant_id, title) values (v_tenant, 'Synthetic pilot');
  insert into public.sweep_rsu_pilot_review_copies (tenant_id, revision, title, description)
    values (v_tenant, 1, 'Synthetic pilot', '');
  insert into private.sweep_rsu_report_candidates (tenant_id, id, review_revision, campaign_id, notice_version,
    questionnaire_version, policy_version, body) values (v_tenant, v_snapshot, 1, gen_random_uuid(),
    'test-notice', 'test-measure', 'test-policy',
    '{"submissionCounts":[{"scope":"rsu","validSubmissions":30}],"metricCounts":[],"metricDistributions":[]}');
  insert into private.sweep_rsu_report_signoffs (tenant_id, snapshot_id, sponsor_id)
    values (v_tenant, v_snapshot, v_sponsor);
  insert into private.sweep_rsu_release_manifests (tenant_id, id, snapshot_id, opened_on, closed_on, population_version, expires_at, audience, findings)
    values (v_tenant, v_snapshot, v_snapshot, date '2020-01-01', date '2020-02-03', 'test-staff-policy', now() + interval '1 day',
      jsonb_build_object(v_planner::text, true, v_owner::text, false, v_sponsor::text, false, v_privacy::text, false, v_methods::text, false), '[]');
  insert into private.sweep_rsu_report_distributions (tenant_id, snapshot_id, manifest_id, released_by)
    values (v_tenant, v_snapshot, v_snapshot, v_sponsor);
  insert into private.sweep_rsu_report_reviewers (tenant_id, user_id, review_role)
    values (v_tenant, v_sponsor, 'VICE_CHANCELLOR'), (v_tenant, v_privacy, 'PRIVACY_LEAD'), (v_tenant, v_methods, 'METHODS_REVIEWER');
  insert into private.sweep_rsu_report_release_audience (tenant_id, snapshot_id, user_id, can_plan_actions) values
    (v_tenant, v_snapshot, v_planner, true), (v_tenant, v_snapshot, v_owner, false);

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_planner)::text, true);
  if private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_owner, 'NGN', 20000, 25, v_review, v_milestones) is distinct from 'unavailable' then
    raise exception 'A signed candidate was accepted without an explicit released finding';
  end if;
  insert into private.sweep_rsu_released_findings (tenant_id, snapshot_id, finding_code, affected_group,
    evidence_reference, method_note, valid_submissions, measure_code, measure_version, measure_unit, baseline_value, population_code)
    values (v_tenant, v_snapshot, 'workload', 'Synthetic RSU-wide result', 'Synthetic release evidence',
    'Synthetic method note', 30, 'workload', 'test-measure', 'percent', 50, 'all-staff');

  if private.sweep_save_rsu_action_draft(v_other_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_other_user, 'NGN', 20000, 25, v_review, v_milestones) is distinct from 'unavailable'
    or private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_other_user, 'NGN', 20000, 25, v_review, v_milestones) is distinct from 'unavailable' then
    raise exception 'An action or its owner crossed the organization boundary';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner)::text, true);
  if private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_owner, 'NGN', 20000, 25, v_review, v_milestones) is distinct from 'unavailable' then
    raise exception 'Report access alone granted action planning permission';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_planner)::text, true);
  if private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_owner, 'NGN', 20000, 25, date '2028-05-20', v_milestones) is distinct from 'invalid_proposal'
    or private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_owner, 'NGN', 20000, 25, v_review,
    '[{"title":"Invalid date","dueOn":"2028-02-30"}]') is distinct from 'invalid_proposal' then
    raise exception 'An invalid milestone was accepted';
  end if;

  if private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_owner, 'NGN', 20000, 25, v_review, v_milestones) is distinct from 'saved' then
    raise exception 'The eligible draft could not be saved';
  end if;
  if private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_owner, 'NGN', 20000, 25, v_review, v_milestones) is distinct from 'already_saved' then
    raise exception 'An identical retry did not return the saved draft status';
  end if;
  if private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_owner, 'NGN', 20001, 25, v_review, v_milestones) is distinct from 'conflict' then
    raise exception 'A changed draft did not return a conflict';
  end if;

  if not exists (select 1 from private.sweep_rsu_action_plans where tenant_id = v_tenant and id = v_action
    and snapshot_id = v_snapshot and finding_code = 'workload' and budget_minor_units = 20000
    and target_value = 25 and review_on = v_review and owner_id = v_owner and created_by = v_planner)
    or (select array_agg(title order by position) from private.sweep_rsu_action_milestones
      where tenant_id = v_tenant and action_id = v_action) is distinct from array['Agree changes', 'Review progress']
    or (select count(*) from public.sweep_audit_events where tenant_id = v_tenant and actor_id = v_planner
      and resource_id = v_action::text and action = 'RSU_ACTION_DRAFT_SAVED') <> 1 then
    raise exception 'The stored action, milestones, or audit event did not match the approved input';
  end if;

  if private.sweep_decide_rsu_action_plan(v_tenant, v_action, 'APPROVE', '') is distinct from 'unavailable' then
    raise exception 'The planner could decide a draft without a sponsor assignment';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner)::text, true);
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'START') is distinct from 'unavailable' then
    raise exception 'Delivery started before sponsor approval';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_other_user)::text, true);
  if private.sweep_read_rsu_action_plan(v_tenant, v_action) is not null then
    raise exception 'Another organization could read the draft';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_sponsor)::text, true);
  if private.sweep_read_rsu_action_plan(v_tenant, v_action) is not null
    or private.sweep_decide_rsu_action_plan(v_tenant, v_action, 'APPROVE', '') is distinct from 'unavailable' then
    raise exception 'The sponsor assignment bypassed release audience permission';
  end if;
  insert into private.sweep_rsu_report_release_audience (tenant_id, snapshot_id, user_id)
    values (v_tenant, v_snapshot, v_sponsor);

  update public.sweep_memberships set is_active = false where tenant_id = v_tenant and user_id = v_owner;
  if private.sweep_decide_rsu_action_plan(v_tenant, v_action, 'APPROVE', '') is distinct from 'owner_unavailable' then
    raise exception 'The sponsor could approve an action with an inactive owner';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_planner)::text, true);
  if private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
    'Review workload', v_owner, 'NGN', 20000, 25, v_review, v_milestones) is distinct from 'unavailable' then
    raise exception 'A retry bypassed the current owner eligibility check';
  end if;
  update public.sweep_memberships set is_active = true where tenant_id = v_tenant and user_id = v_owner;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_sponsor)::text, true);
  if private.sweep_decide_rsu_action_plan(v_tenant, v_action, 'REQUEST_CHANGES', '') is distinct from 'invalid_decision' then
    raise exception 'The sponsor could return a draft without a note';
  end if;
  if private.sweep_decide_rsu_action_plan(v_tenant, v_action, 'APPROVE', 'Approved synthetic action') is distinct from 'decided' then
    raise exception 'The designated sponsor could not approve the draft';
  end if;
  if private.sweep_decide_rsu_action_plan(v_tenant, v_action, 'APPROVE', 'Approved synthetic action') is distinct from 'already_decided' then
    raise exception 'An identical sponsor retry did not return the saved decision';
  end if;
  if private.sweep_decide_rsu_action_plan(v_tenant, v_action, 'REQUEST_CHANGES', 'Reconsider scope') is distinct from 'conflict' then
    raise exception 'The draft decision was replaceable';
  end if;
  if (select count(*) from public.sweep_audit_events where tenant_id = v_tenant and actor_id = v_sponsor
    and resource_id = v_action::text and action = 'RSU_ACTION_SPONSOR_DECISION') <> 1 then
    raise exception 'The sponsor decision was not audited exactly once';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'START') is distinct from 'unavailable' then
    raise exception 'The sponsor could deliver a plan assigned to another owner';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_planner)::text, true);
  execute 'set local role authenticated';
  insert into public.sweep_knowledge_resources (id,tenant_id,approved_by,title,url,excerpt,tags,audience,language_code,
    jurisdiction_code,review_due_on,programme_measure,programme_responsible_role,programme_requirements,programme_success_criterion)
  select source.id,v_tenant,v_planner,'Reviewed option','https://example.invalid/workload','Synthetic reviewed option edition.',
    'programme',array['RSU_PROGRAMME'],'en','NG',current_date+30,source.measure,'Programme coordinator',
    'Arrange facilitators and accessible rooms','Review the matching measure'
  from (values (v_option,'workload'), (v_unrelated_option,'unrelated')) as source(id,measure);
  v_read := public.sweep_rsu_programme_context(v_tenant, v_snapshot, 'workload');
  if jsonb_array_length(v_read -> 'programmeOptions') is distinct from 1
    or v_read #>> '{programmeOptions,0,id}' is distinct from v_option::text
    or public.sweep_rsu_programme_context(v_other_tenant, v_snapshot, 'workload') is not null
    or public.sweep_rsu_programme_context(v_tenant, v_snapshot, 'withheld') is not null then
    raise exception 'Programme options were not restricted to the eligible finding and exact measure';
  end if;
  v_read := public.sweep_read_rsu_planning_assistant(v_tenant, v_snapshot, 'workload', 'DRAFT');
  if v_read #>> '{finding,validSubmissions}' is distinct from '30'
    or v_read #>> '{finding,measureVersion}' is distinct from 'test-measure'
    or v_read #>> '{options,0,id}' is distinct from v_option::text
    or jsonb_array_length(v_read -> 'options') is distinct from 1
    or (v_read -> 'finding') - array['group','measure','measureVersion','unit','baseline','validSubmissions'] is distinct from '{}'::jsonb
    or public.sweep_read_rsu_planning_assistant(v_tenant, v_snapshot, 'workload', 'CASE_NOTES') is not null
    or public.sweep_read_rsu_planning_assistant(v_tenant, v_snapshot, 'workload', 'INDIVIDUAL_ANSWERS') is not null
    or public.sweep_read_rsu_planning_assistant(v_other_tenant, v_snapshot, 'workload', 'DRAFT') is not null
    or public.sweep_read_rsu_planning_assistant(v_tenant, v_snapshot, 'withheld', 'DRAFT') is not null then
    raise exception 'Planning assistant returned data beyond its projected finding and exact reviewed option';
  end if;
  if public.sweep_save_rsu_programme_draft(v_tenant, v_programme, v_snapshot, 'workload', 'Pilot workload support',
    v_owner, 'NGN', 22000, 40, v_review, v_milestones, v_unrelated_option, 'Planning team', 'Accessible sessions') is distinct from 'option_unavailable'
    or public.sweep_save_rsu_programme_draft(v_tenant, v_programme, v_snapshot, 'workload', 'Pilot workload support',
    v_owner, 'NGN', 22000, 40, v_review, v_milestones, v_option, 'Planning team', 'Accessible sessions') is distinct from 'saved'
    or public.sweep_save_rsu_programme_draft(v_tenant, v_programme, v_snapshot, 'workload', 'Pilot workload support',
    v_owner, 'NGN', 22000, 40, v_review, v_milestones, v_option, 'Planning team', 'Accessible sessions') is distinct from 'already_saved'
    or public.sweep_save_rsu_programme_draft(v_tenant, v_programme, v_snapshot, 'workload', 'Pilot workload support',
    v_owner, 'NGN', 22000, 40, v_review, v_milestones, v_option, 'Replacement', 'Accessible sessions') is distinct from 'conflict'
    or public.sweep_save_rsu_programme_draft(v_tenant, v_pending_programme, v_snapshot, 'workload', 'Pilot workload support',
    v_owner, 'NGN', 22000, 40, v_review, v_milestones, v_option, 'Planning team', 'Accessible sessions') is distinct from 'saved' then
    raise exception 'Programme draft did not atomically preserve the exact approved option, partners and delivery plan';
  end if;
  v_read := public.sweep_rsu_action_workspace_detail(v_tenant, v_programme);
  if v_read #>> '{programme,partners}' is distinct from 'Planning team'
    or v_read #>> '{programme,deliveryPlan}' is distinct from 'Accessible sessions'
    or v_read #>> '{programme,option,url}' is distinct from 'https://example.invalid/workload'
    or v_read #>> '{plan,finding,measure,version}' is distinct from 'test-measure'
    or public.sweep_decide_rsu_action_plan(v_tenant, v_programme, 'APPROVE', '') is distinct from 'unavailable' then
    raise exception 'The exact programme details or sponsor authority were lost';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner)::text, true);
  if public.sweep_rsu_programme_context(v_tenant, v_snapshot, 'workload') is not null
    or public.sweep_read_rsu_planning_assistant(v_tenant, v_snapshot, 'workload', 'FINDING') is not null
    or exists (select 1 from public.sweep_knowledge_resources where id = v_option)
    or public.sweep_record_rsu_action_delivery(v_tenant, v_programme, 'START', null, null, null) is distinct from 'unavailable' then
    raise exception 'A report reader could select an option or begin unapproved delivery';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_sponsor)::text, true);
  if public.sweep_decide_rsu_action_plan(v_tenant, v_programme, 'APPROVE', '') is distinct from 'decided' then
    raise exception 'The sponsor could not approve the exact programme';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_planner)::text, true);
  update public.sweep_knowledge_resources set is_active = false where id = v_option;
  if not found or public.sweep_rsu_programme_context(v_tenant, v_snapshot, 'workload') -> 'programmeOptions' is distinct from '[]'::jsonb then
    raise exception 'A withdrawn option remained available for new draft selection';
  end if;
  if public.sweep_read_rsu_planning_assistant(v_tenant, v_snapshot, 'workload', 'DRAFT') is distinct from '{"kind":"NO_SOURCE"}'::jsonb then
    raise exception 'The planning assistant drafted without an eligible source';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_sponsor)::text, true);
  begin
    perform public.sweep_decide_rsu_action_plan(v_tenant, v_pending_programme, 'APPROVE', '');
    raise exception 'A withdrawn option received a new sponsor approval';
  exception when sqlstate 'PPR01' then null;
  end;
  if public.sweep_decide_rsu_action_plan(v_tenant, v_programme, 'APPROVE', '') is distinct from 'already_decided' then
    raise exception 'A saved sponsor approval changed after source withdrawal';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner)::text, true);
  begin
    perform public.sweep_record_rsu_action_delivery(v_tenant, v_programme, 'START', null, null, null);
    raise exception 'A withdrawn option allowed a new delivery start';
  exception when sqlstate 'PPR01' then null;
  end;
  if public.sweep_rsu_action_workspace_detail(v_tenant, v_programme) #>> '{programme,option,current}' is distinct from 'false' then
    raise exception 'Source withdrawal removed the original programme record';
  end if;
  execute 'reset role';
  if not exists (select 1 from public.sweep_audit_events where tenant_id = v_tenant and actor_id = v_planner
    and action = 'RSU_PLANNING_ASSISTANT_READ' and resource_id = v_snapshot::text
    and details = jsonb_build_object('findingCode','workload','task','DRAFT','sourceIds',jsonb_build_array(v_option),'version','reviewed-planning-v1')) then
    raise exception 'Planning provenance does not link to the exact finding and reviewed source';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner)::text, true);
  v_read := private.sweep_read_rsu_action_plan(v_tenant, v_action);
  if v_read #>> '{sponsorDecision,decision}' is distinct from 'APPROVE'
    or v_read #>> '{finding,reportReleaseId}' is distinct from v_snapshot::text
    or v_read #>> '{budget,amountMinorUnits}' is distinct from '20000'
    or v_read #>> '{milestones,1,title}' is distinct from 'Review progress' then
    raise exception 'The owner could not reopen the exact draft and its recorded decision';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE_MILESTONE', 1, 'Meeting held') is distinct from 'not_started' then
    raise exception 'A milestone was accepted before delivery started';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'START') is distinct from 'recorded' then
    raise exception 'The owner could not start an approved plan';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'START') is distinct from 'already_recorded' then
    raise exception 'A start retry did not return the existing state';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE', p_spent_minor_units => 22000) is distinct from 'milestones_pending' then
    raise exception 'The action completed before milestone delivery';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE_MILESTONE', 3, 'Unknown milestone') is distinct from 'milestone_unavailable' then
    raise exception 'A milestone from outside the saved plan was accepted';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE_MILESTONE', 1, 'Meeting held') is distinct from 'recorded' then
    raise exception 'The first milestone could not be recorded';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE_MILESTONE', 1, 'Meeting held') is distinct from 'already_recorded' then
    raise exception 'An identical milestone retry did not return the saved state';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE_MILESTONE', 1, 'Changed note') is distinct from 'conflict' then
    raise exception 'A retry replaced the milestone note';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE_MILESTONE', 2, 'Changes reviewed') is distinct from 'recorded' then
    raise exception 'The second milestone could not be recorded';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE', p_spent_minor_units => 22000) is distinct from 'recorded' then
    raise exception 'The owner could not complete the delivered action';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE', p_spent_minor_units => 22000) is distinct from 'already_recorded' then
    raise exception 'An identical completion retry did not return the recorded state';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'COMPLETE', p_spent_minor_units => 20000) is distinct from 'conflict' then
    raise exception 'A completion retry changed the recorded spend';
  end if;
  if not exists (select 1 from private.sweep_rsu_action_delivery as delivery
    join private.sweep_rsu_action_plans as plan on plan.tenant_id = delivery.tenant_id and plan.id = delivery.action_id
    where delivery.tenant_id = v_tenant and delivery.action_id = v_action and delivery.completed_at >= delivery.started_at
      and plan.budget_currency = 'NGN' and plan.budget_minor_units = 20000 and delivery.spent_minor_units = 22000)
    or (select count(*) from public.sweep_audit_events where tenant_id = v_tenant and actor_id = v_owner
      and resource_id = v_action::text and action = 'RSU_ACTION_DELIVERY_RECORDED') <> 4 then
    raise exception 'Delivery failed to preserve the approved budget, actual spend, and audit trail';
  end if;

  -- Fix the dates of this synthetic historical action after exercising the actual delivery entry point.
  update private.sweep_rsu_action_delivery set started_at = timestamptz '2020-02-03 00:10+01',
    completed_at = timestamptz '2020-03-04 00:10+01' where tenant_id = v_tenant and action_id = v_action;
  insert into private.sweep_rsu_report_candidates (tenant_id, id, review_revision, campaign_id, notice_version,
    questionnaire_version, policy_version, body)
  select v_tenant, sample.snapshot, 1, gen_random_uuid(), 'test-notice', 'test-measure', sample.policy_version,
    '{"submissionCounts":[{"scope":"rsu","validSubmissions":22}],"metricCounts":[],"metricDistributions":[]}'::jsonb
  from (values (v_follow_up, 'test-policy'), (v_overlap, 'test-policy'), (v_other_policy, 'test-policy-2')) as sample(snapshot, policy_version);
  insert into private.sweep_rsu_report_signoffs (tenant_id, snapshot_id, sponsor_id) values
    (v_tenant, v_follow_up, v_sponsor), (v_tenant, v_overlap, v_sponsor), (v_tenant, v_other_policy, v_sponsor);
  insert into private.sweep_rsu_release_manifests (tenant_id, id, snapshot_id, opened_on, closed_on, population_version, expires_at, audience, findings)
  select v_tenant, fixture.manifest_id, fixture.snapshot_id, date '2020-03-05', date '2020-04-01', 'test-staff-policy', fixture.expires_at,
    jsonb_build_object(v_privacy::text, false, v_methods::text, false, v_owner::text, false), '[]'
  from (values (v_follow_up, v_follow_up, now() + interval '1 day'), (v_overlap, v_overlap, now() + interval '1 day'),
    (v_other_policy, v_other_policy, now() + interval '1 day'), (v_expired_follow_up_manifest, v_follow_up, statement_timestamp()))
    as fixture(manifest_id, snapshot_id, expires_at);
  insert into private.sweep_rsu_report_distributions (tenant_id, snapshot_id, manifest_id, released_by) values
    (v_tenant, v_follow_up, v_follow_up, v_sponsor), (v_tenant, v_overlap, v_overlap, v_sponsor), (v_tenant, v_other_policy, v_other_policy, v_sponsor);
  insert into private.sweep_rsu_release_waves (tenant_id, snapshot_id, opened_on, closed_on, population_version) values
    (v_tenant, v_snapshot, date '2020-01-01', date '2020-02-03', 'test-staff-policy'),
    (v_tenant, v_follow_up, date '2020-03-05', date '2020-04-01', 'test-staff-policy'),
    (v_tenant, v_overlap, date '2020-03-04', date '2020-04-01', 'test-staff-policy'),
    (v_tenant, v_other_policy, date '2020-03-05', date '2020-04-01', 'test-staff-policy');
  insert into private.sweep_rsu_released_findings (tenant_id, snapshot_id, finding_code, affected_group,
    evidence_reference, method_note, valid_submissions, measure_code, measure_version, measure_unit, baseline_value, population_code)
  select v_tenant, sample.snapshot, sample.finding, 'Synthetic group', 'Synthetic release evidence',
    'Synthetic method note', 22, 'workload', 'test-measure', 'percent', 40, sample.population
  from (values (v_follow_up, 'workload', 'all-staff'), (v_follow_up, 'another-finding', 'all-staff'),
    (v_follow_up, 'staff-subgroup', 'faculty-a'), (v_overlap, 'workload', 'all-staff'),
    (v_other_policy, 'workload', 'all-staff')) as sample(snapshot, finding, population);
  insert into private.sweep_rsu_report_release_audience (tenant_id, snapshot_id, user_id) values
    (v_tenant, v_snapshot, v_privacy), (v_tenant, v_snapshot, v_methods),
    (v_tenant, v_follow_up, v_methods), (v_tenant, v_overlap, v_methods), (v_tenant, v_other_policy, v_methods);

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner)::text, true);
  update private.sweep_rsu_action_delivery set completed_at=statement_timestamp()
  where tenant_id=v_tenant and action_id=v_action;
  if public.sweep_read_rsu_follow_up_window(v_tenant,v_action) ->> 'earliestOpening' is distinct from (v_today+1)::text
    or public.sweep_propose_rsu_follow_up_window(v_tenant,v_action,0,v_today,v_today+9) is distinct from 'invalid_window' then
    raise exception 'The follow-up could open on the same Lagos day as action completion';
  end if;
  update private.sweep_rsu_action_delivery set completed_at=timestamptz '2020-03-04 00:10+01'
  where tenant_id=v_tenant and action_id=v_action;
  if public.sweep_read_rsu_follow_up_window(v_tenant,v_action) ->> 'canPropose' is distinct from 'true'
    or public.sweep_propose_rsu_follow_up_window(v_tenant,v_action,0,date '2020-03-04',v_today+9) is distinct from 'invalid_window'
    or public.sweep_propose_rsu_follow_up_window(v_tenant,v_action,0,v_today+4,v_today+9) is distinct from 'saved'
    or public.sweep_propose_rsu_follow_up_window(v_tenant,v_action,0,v_today+4,v_today+9) is distinct from 'already_saved'
    or public.sweep_decide_rsu_follow_up_window(v_tenant,v_action,1,'APPROVE') is distinct from 'unavailable' then
    raise exception 'Follow-up proposal validation, retries or owner permissions failed';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_privacy)::text, true);
  if public.sweep_decide_rsu_follow_up_window(v_tenant,v_action,1,'APPROVE') is distinct from 'unavailable'
    or public.sweep_propose_rsu_follow_up_window(v_tenant,v_action,1,v_today+6,v_today+12) is distinct from 'unavailable' then
    raise exception 'Disclosure-review access granted scheduling authority';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_sponsor)::text, true);
  if public.sweep_read_rsu_follow_up_window(v_tenant,v_action) ->> 'canDecide' is distinct from 'true'
    or public.sweep_decide_rsu_follow_up_window(v_tenant,v_action,1,'REQUEST_CHANGES') is distinct from 'decided' then
    raise exception 'The Vice-Chancellor could not request revised dates';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_planner)::text, true);
  if public.sweep_propose_rsu_follow_up_window(v_tenant,v_action,1,v_today+6,v_today+12) is distinct from 'saved' then
    raise exception 'The authorised planner could not revise the dates';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_sponsor)::text, true);
  if public.sweep_decide_rsu_follow_up_window(v_tenant,v_action,1,'APPROVE') is distinct from 'conflict'
    or public.sweep_decide_rsu_follow_up_window(v_tenant,v_action,2,'APPROVE') is distinct from 'decided'
    or public.sweep_decide_rsu_follow_up_window(v_tenant,v_action,2,'APPROVE') is distinct from 'already_decided' then
    raise exception 'The approval did not bind to the revised dates';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner)::text, true);
  v_read := public.sweep_read_rsu_follow_up_window(v_tenant,v_action);
  if v_read #>> '{window,decision}' is distinct from 'APPROVE' or v_read ->> 'canPropose' is distinct from 'false'
    or public.sweep_propose_rsu_follow_up_window(v_tenant,v_action,2,v_today+7,v_today+15) is distinct from 'conflict'
    or (select count(*) from private.sweep_rsu_follow_up_window_decisions where tenant_id=v_tenant and action_id=v_action) <> 2
    or (select count(*) from public.sweep_audit_events where tenant_id=v_tenant and resource_id=v_action::text
      and action in ('RSU_FOLLOW_UP_WINDOW_PROPOSED','RSU_FOLLOW_UP_WINDOW_DECIDED')) <> 4 then
    raise exception 'The approved dates or history changed across retries';
  end if;
  update public.sweep_memberships set is_active=false where tenant_id=v_tenant and user_id=v_sponsor;
  v_read := public.sweep_read_rsu_follow_up_window(v_tenant,v_action);
  if v_read #>> '{window,currentDecision}' is distinct from 'false' or v_read ->> 'canPropose' is distinct from 'true' then
    raise exception 'An inactive sponsor blocked the owner from seeking a current decision';
  end if;
  update public.sweep_memberships set is_active=true where tenant_id=v_tenant and user_id=v_sponsor;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_other_user)::text, true);
  if public.sweep_read_rsu_follow_up_window(v_tenant,v_action) is not null then
    raise exception 'Follow-up dates crossed an organisation boundary';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_privacy)::text, true);
  if private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_follow_up, 'workload', 'APPROVE') is distinct from 'unavailable' then
    raise exception 'A reviewer with access to only the baseline could approve the comparison';
  end if;
  insert into private.sweep_rsu_report_release_audience (tenant_id, snapshot_id, user_id)
    values (v_tenant, v_follow_up, v_privacy);

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_methods)::text, true);
  if private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_follow_up, 'withheld', 'APPROVE') is distinct from 'pair_unavailable'
    or private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_follow_up, 'staff-subgroup', 'APPROVE') is distinct from 'pair_unavailable'
    or private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_overlap, 'workload', 'APPROVE') is distinct from 'pair_unavailable'
    or private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_other_policy, 'workload', 'APPROVE') is distinct from 'pair_unavailable' then
    raise exception 'The comparison accepted a missing finding, different population, overlapping window or different report policy';
  end if;
  if private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_follow_up, 'workload', 'APPROVE') is distinct from 'decided' then
    raise exception 'The methods reviewer could not approve the exact comparable pair';
  end if;
  if private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_follow_up, 'workload', 'APPROVE') is distinct from 'already_decided' then
    raise exception 'The methods approval retry did not resolve to the existing decision';
  end if;
  if private.sweep_read_rsu_action_outcome(v_tenant, v_comparison) is not null then
    raise exception 'A single approval revealed the outcome';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_privacy)::text, true);
  if private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_follow_up, 'another-finding', 'APPROVE') is distinct from 'conflict' then
    raise exception 'A decision about another finding was counted toward the same comparison';
  end if;
  if private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_follow_up, 'workload', 'APPROVE') is distinct from 'decided' then
    raise exception 'The privacy lead could not independently approve the fixed pair';
  end if;
  if private.sweep_decide_rsu_action_follow_up(v_tenant, v_changes_requested, v_action, v_follow_up, 'workload', 'REQUEST_CHANGES') is distinct from 'decided' then
    raise exception 'The privacy lead could not request changes on a separate review';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_methods)::text, true);
  if private.sweep_decide_rsu_action_follow_up(v_tenant, v_changes_requested, v_action, v_follow_up, 'workload', 'APPROVE') is distinct from 'decided'
    or private.sweep_read_rsu_action_outcome(v_tenant, v_changes_requested) is not null then
    raise exception 'A request for changes revealed a comparison outcome';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner)::text, true);
  if private.sweep_read_rsu_action_outcome(v_tenant, v_comparison) is not null then
    raise exception 'The owner received the comparison without access to both reports';
  end if;
  insert into private.sweep_rsu_report_release_audience (tenant_id, snapshot_id, user_id)
    values (v_tenant, v_follow_up, v_owner);
  v_read := private.sweep_read_rsu_action_outcome(v_tenant, v_comparison);
  if v_read ->> 'comparisonReviewId' is distinct from v_comparison::text
    or v_read #>> '{baseline,validSubmissions}' is distinct from '30'
    or v_read #>> '{followUp,validSubmissions}' is distinct from '22'
    or v_read #> '{baseline,submissionContext}' is distinct from 'null'::jsonb
    or v_read #> '{followUp,submissionContext}' is distinct from 'null'::jsonb
    or v_read -> 'delivery' is distinct from '{"completedOn":"2020-03-04","recordedMilestones":2}'::jsonb
    or (v_read ->> 'difference')::numeric is distinct from -10::numeric
    or v_read ->> 'targetValue' is distinct from '25'
    or v_read ->> 'unit' is distinct from 'percent'
    or (select count(*) from public.sweep_audit_events where tenant_id = v_tenant and resource_id = v_comparison::text
      and action = 'RSU_ACTION_COMPARISON_DECIDED') <> 2
    or (select count(*) from public.sweep_audit_events where tenant_id = v_tenant and resource_id = v_comparison::text
      and actor_id = v_owner and action = 'RSU_ACTION_OUTCOME_READ') <> 1 then
    raise exception 'The authorized reader did not receive the exact approved comparison and two valid bases';
  end if;
  delete from private.sweep_rsu_report_release_audience
    where tenant_id = v_tenant and snapshot_id = v_follow_up and user_id = v_privacy;
  if private.sweep_read_rsu_action_outcome(v_tenant, v_comparison) is not null then
    raise exception 'A previous decision stayed eligible after reviewer release access was withdrawn';
  end if;

  -- Keep all grants in storage while simulating a released report at its expiry boundary.
  insert into private.sweep_rsu_report_release_audience (tenant_id, snapshot_id, user_id) values (v_tenant, v_follow_up, v_privacy);
  update private.sweep_rsu_report_distributions set manifest_id = v_expired_follow_up_manifest
    where tenant_id = v_tenant and snapshot_id = v_follow_up;
  if not exists (select 1 from private.sweep_rsu_report_release_grants where tenant_id = v_tenant and snapshot_id = v_follow_up and user_id = v_owner)
    or private.sweep_read_rsu_distributed_report(v_tenant, v_follow_up) is not null
    or private.sweep_read_rsu_action_outcome(v_tenant, v_comparison) is not null
    or private.sweep_read_rsu_follow_up_workspace(v_tenant, v_action, v_follow_up, 'workload') -> 'approved' is distinct from '[]'::jsonb
    or private.sweep_read_rsu_action_plan(v_tenant, v_action) is null then
    raise exception 'Follow-up expiry did not close only the paths to the expired release';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_methods)::text, true);
  if private.sweep_decide_rsu_action_follow_up(v_tenant, v_comparison, v_action, v_follow_up, 'workload', 'APPROVE') is distinct from 'unavailable'
    or private.sweep_read_rsu_follow_up_workspace(v_tenant, v_action, v_follow_up, 'workload') -> 'review' is distinct from 'null'::jsonb then
    raise exception 'A reviewer could inspect or act on an expired follow-up pair';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner)::text, true);

  delete from private.sweep_rsu_report_release_audience
    where tenant_id = v_tenant and snapshot_id = v_snapshot and user_id = v_owner;
  if private.sweep_read_rsu_action_plan(v_tenant, v_action) is not null then
    raise exception 'Revoking the release audience still allowed draft reads';
  end if;
  if private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'START') is distinct from 'unavailable' then
    raise exception 'Revoking the release audience still allowed delivery writes';
  end if;

  insert into private.sweep_rsu_report_release_audience (tenant_id, snapshot_id, user_id) values (v_tenant, v_snapshot, v_owner);

  insert into private.sweep_rsu_release_manifests (tenant_id, id, snapshot_id, opened_on, closed_on, population_version, expires_at, audience, findings)
    select tenant_id, gen_random_uuid(), snapshot_id, opened_on, closed_on, population_version, statement_timestamp(), audience, findings
    from private.sweep_rsu_release_manifests where tenant_id = v_tenant and id = v_snapshot
    returning id into v_expired_follow_up_manifest;
  update private.sweep_rsu_report_distributions set manifest_id = v_expired_follow_up_manifest
    where tenant_id = v_tenant and snapshot_id = v_snapshot;
  if private.sweep_read_rsu_action_plan(v_tenant, v_action) is not null
    or private.sweep_record_rsu_action_delivery(v_tenant, v_action, 'START') is distinct from 'unavailable'
    or public.sweep_read_rsu_follow_up_window(v_tenant,v_action) is not null
    or public.sweep_propose_rsu_follow_up_window(v_tenant,v_action,2,v_today+7,v_today+15) is distinct from 'unavailable' then
    raise exception 'Baseline expiry left owner reads or delivery writes open';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_planner)::text, true);
  if private.sweep_list_rsu_action_workspace(v_tenant) is distinct from '{"actions":[],"findings":[]}'::jsonb
    or private.sweep_read_rsu_action_plan(v_tenant, v_action) is not null
    or public.sweep_rsu_action_workspace_detail(v_tenant, v_programme) is not null
    or public.sweep_rsu_programme_context(v_tenant, v_snapshot, 'workload') is not null
    or public.sweep_read_rsu_planning_assistant(v_tenant, v_snapshot, 'workload', 'CHECK_ACCESS') is not null
    or private.sweep_rsu_action_draft_context(v_tenant, v_snapshot, 'workload') is not null
    or private.sweep_save_rsu_action_draft(v_tenant, v_action, v_snapshot, 'workload',
      'Review workload', v_planner, 'NGN', 20000, 25, v_review, v_milestones) is distinct from 'unavailable' then
    raise exception 'Baseline expiry left a planner path open';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_sponsor)::text, true);
  if private.sweep_decide_rsu_action_plan(v_tenant, v_action, 'APPROVE', 'Approved synthetic action') is distinct from 'unavailable' then
    raise exception 'Baseline expiry left sponsor decisions open';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_privacy)::text, true);
  if private.sweep_withdraw_rsu_report_distribution(v_tenant, v_snapshot) is distinct from 'withdrawn' then
    raise exception 'An expired report could not be withdrawn';
  end if;
  if exists (select 1 from private.sweep_rsu_report_release_grants where tenant_id = v_tenant and snapshot_id = v_snapshot) then
    raise exception 'Withdrawal retained expired grants in storage';
  end if;
end;
$$;

rollback;
