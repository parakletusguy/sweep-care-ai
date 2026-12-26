begin;

-- PostgreSQL 17 gives the migration role ADMIN but no SET permission on a role it creates.
-- Enable role switching for this fixture transaction only.
grant sweep_survey_intake to current_user with set true;

insert into auth.users(id,email) values
  ('361c4c43-464a-4b61-a317-be85eafa2c01','host-draft-author@example.invalid'),
  ('361c4c43-464a-4b61-a317-be85eafa2c02','host-draft-admin@example.invalid'),
  ('361c4c43-464a-4b61-a317-be85eafa2c03','host-draft-participant@example.invalid'),
  ('361c4c43-464a-4b61-a317-be85eafa2c04','host-draft-other@example.invalid'),
  ('361c4c43-464a-4b61-a317-be85eafa2c05','host-draft-approver@example.invalid');
insert into public.sweep_tenants(id,slug,name,sector) values
  ('361c4c43-464a-4b61-a317-be85eafa2c11','host-draft-tenant-fixture','Host draft fixture','training'),
  ('361c4c43-464a-4b61-a317-be85eafa2c12','host-draft-other-fixture','Other fixture','training');
insert into public.sweep_memberships(tenant_id,user_id,role) values
  ('361c4c43-464a-4b61-a317-be85eafa2c11','361c4c43-464a-4b61-a317-be85eafa2c01','TRAINER_FACILITATOR'),
  ('361c4c43-464a-4b61-a317-be85eafa2c11','361c4c43-464a-4b61-a317-be85eafa2c02','ORG_ADMIN'),
  ('361c4c43-464a-4b61-a317-be85eafa2c11','361c4c43-464a-4b61-a317-be85eafa2c03','PARTICIPANT'),
  ('361c4c43-464a-4b61-a317-be85eafa2c12','361c4c43-464a-4b61-a317-be85eafa2c04','ORG_ADMIN'),
  ('361c4c43-464a-4b61-a317-be85eafa2c11','361c4c43-464a-4b61-a317-be85eafa2c05','HR_MANAGER');
insert into private.sweep_host_publication_approvers(tenant_id,user_id)
values ('361c4c43-464a-4b61-a317-be85eafa2c11','361c4c43-464a-4b61-a317-be85eafa2c05');
insert into public.sweep_rsu_pilot_drafts(tenant_id,title)
  values ('361c4c43-464a-4b61-a317-be85eafa2c11','Existing synthetic staff draft');
insert into public.sweep_assessments(id,tenant_id,title,status,created_by_id) values
  ('361c4c43-464a-4b61-a317-be85eafa2c31','361c4c43-464a-4b61-a317-be85eafa2c11','Synthetic host tool','PUBLISHED','361c4c43-464a-4b61-a317-be85eafa2c02');
insert into public.sweep_assessment_versions(id,tenant_id,assessment_id,version,definition,scoring_rules,published_at,created_by_id) values
  ('361c4c43-464a-4b61-a317-be85eafa2c32','361c4c43-464a-4b61-a317-be85eafa2c11','361c4c43-464a-4b61-a317-be85eafa2c31',1,
   '{"items":["synthetic-private-definition"]}','{}',now(),'361c4c43-464a-4b61-a317-be85eafa2c02'),
  ('361c4c43-464a-4b61-a317-be85eafa2c33','361c4c43-464a-4b61-a317-be85eafa2c11','361c4c43-464a-4b61-a317-be85eafa2c31',2,
   '{"items":["synthetic-different-definition"],"anonymousQuestionnaire":{"items":[
     {"code":"pulse","optionCodes":["fixture_a","fixture_b"],"maxSelections":1,"required":true,"allowedNonAnswers":[]},
     {"code":"followup","optionCodes":["fixture_c"],"maxSelections":1,"required":true,"allowedNonAnswers":["prefer_not_to_answer"],
      "when":{"itemCode":"pulse","anyOf":["fixture_b"]}}
   ],"presentation":{"language":"en","items":[
     {"code":"pulse","prompt":"Select a fictional answer.","options":[{"code":"fixture_a","label":"Alpha"},{"code":"fixture_b","label":"Beta"}]},
     {"code":"followup","prompt":"Select a fictional follow-up.","options":[{"code":"fixture_c","label":"Gamma"}]}
   ]}}}','{}',now(),'361c4c43-464a-4b61-a317-be85eafa2c02');
insert into private.sweep_host_tool_approvals(tenant_id,id,version_id,scenario,label,purpose,interpretation_limits,estimated_seconds,approved_by,instrument_digest)
select version.tenant_id, chosen.approval_id, version.id, chosen.scenario, 'Synthetic training tool', 'Fixture purpose', 'Fixture limits', 90,
  version.created_by_id, case when chosen.matching then private.sweep_host_instrument_digest(version.definition,version.scoring_rules)
    else sha256(convert_to('Separate reviewed instrument','UTF8')) end
from public.sweep_assessment_versions as version
join (values
  ('361c4c43-464a-4b61-a317-be85eafa2c32'::uuid,'361c4c43-464a-4b61-a317-be85eafa2c41'::uuid,'training',true),
  ('361c4c43-464a-4b61-a317-be85eafa2c32'::uuid,'361c4c43-464a-4b61-a317-be85eafa2c42'::uuid,'classroom',true),
  ('361c4c43-464a-4b61-a317-be85eafa2c33'::uuid,'361c4c43-464a-4b61-a317-be85eafa2c43'::uuid,'training',true),
  ('361c4c43-464a-4b61-a317-be85eafa2c33'::uuid,'361c4c43-464a-4b61-a317-be85eafa2c44'::uuid,'training',false)
) as chosen(version_id,approval_id,scenario,matching) on chosen.version_id = version.id;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c01","role":"authenticated"}',true);
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  d uuid := '361c4c43-464a-4b61-a317-be85eafa2c21';
  first_tool uuid := '361c4c43-464a-4b61-a317-be85eafa2c41';
  wrong_scenario uuid := '361c4c43-464a-4b61-a317-be85eafa2c42';
  second_tool uuid := '361c4c43-464a-4b61-a317-be85eafa2c43';
  pending_draft uuid := '361c4c43-464a-4b61-a317-be85eafa2c22';
  n integer;
  service_id uuid;
  evidence jsonb;
begin
  insert into public.sweep_host_campaign_drafts(tenant_id,id,scenario,title,audience_label,privacy_mode)
    values(t,d,'training','Training pulse','Adult training group','anonymous');
  if public.sweep_save_host_campaign_review_copy(t,d,1) <> 'saved' then raise exception 'Author could not save the first review copy'; end if;
  evidence := public.sweep_read_host_review_tools(t,d,1);
  if jsonb_array_length(evidence -> 'available') is distinct from 2 or evidence::text like '%synthetic-private-definition%' then
    raise exception 'Tool selection leaked definition content or included the wrong scenario';
  end if;
  if public.sweep_bind_host_review_tool(t,d,1,wrong_scenario) is distinct from 'tool_unavailable' then
    raise exception 'An approval for another scenario was accepted';
  end if;
  if public.sweep_bind_host_review_tool(t,d,1,'361c4c43-464a-4b61-a317-be85eafa2c44') is distinct from 'tool_unavailable' then
    raise exception 'An approval whose instrument digest did not match was accepted';
  end if;
  if public.sweep_bind_host_review_tool(t,d,1,first_tool) is distinct from 'bound' then raise exception 'The approved tool could not be bound'; end if;
  if public.sweep_bind_host_review_tool(t,d,1,first_tool) is distinct from 'already_bound' then raise exception 'Tool retries are not idempotent'; end if;
  if public.sweep_bind_host_review_tool(t,d,1,second_tool) is distinct from 'conflict' then raise exception 'The selected instrument could be replaced'; end if;
  if public.sweep_record_host_review_support(t,d,1) is distinct from 'no_listings' then raise exception 'An empty public directory was recorded'; end if;
  update public.sweep_host_campaign_drafts set privacy_mode='identified', opens_on=current_date+1, closes_on=current_date+8
  where tenant_id=t and id=d and revision=1;
  get diagnostics n = row_count;
  if n <> 1 or not exists(select 1 from public.sweep_host_campaign_drafts where tenant_id=t and id=d and revision=2
    and privacy_mode='identified' and created_by=auth.uid()) then raise exception 'Host revision or ownership was lost'; end if;
  if public.sweep_save_host_campaign_review_copy(t,d,1) <> 'already_saved'
    or public.sweep_save_host_campaign_review_copy(t,d,3) <> 'conflict'
    or not exists(select 1 from public.sweep_host_campaign_review_copies where tenant_id=t and draft_id=d and revision=1 and privacy_mode='anonymous') then
    raise exception 'Retry or revision checks did not preserve the original review copy';
  end if;
  update public.sweep_host_campaign_drafts set title='Stale proposal' where tenant_id=t and id=d and revision=1;
  if found then raise exception 'An old revision replaced the draft'; end if;
  begin
    update public.sweep_host_campaign_drafts set opens_on=null where tenant_id=t and id=d;
    raise exception 'An incomplete collection window was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.sweep_host_campaign_drafts set scenario='classroom' where tenant_id=t and id=d;
    raise exception 'The scenario was changed outside its draft';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
  if not exists(select 1 from public.sweep_host_campaign_drafts where tenant_id=t and id=d) then raise exception 'An administrator could not review the draft'; end if;
  if public.sweep_save_host_campaign_review_copy(t,d,2) <> 'saved' then raise exception 'An administrator could not save a review copy for a tenant draft'; end if;
  if public.sweep_read_host_review_tools(t,d,2) -> 'selected' is distinct from 'null'::jsonb then
    raise exception 'The tool approval carried into a new review revision';
  end if;
  if not exists(select 1 from public.sweep_host_campaign_review_copies where tenant_id=t and draft_id=d and revision=2 and privacy_mode='identified') then
    raise exception 'The new review copy did not retain the second revision';
  end if;
  insert into public.sweep_support_directory(tenant_id,service_name,service_type,coverage,eligibility,operating_hours,contact_instructions,
    contact_url,languages,accessibility,cost_information,jurisdiction_code,source_url,last_verified_on,review_due_on)
  values(t,'Synthetic support route','INTERNAL','Adults in fixture','Adults in fixture','Synthetic hours','Synthetic contact route',
    'https://example.invalid/support',array['en'],'Fixture accessibility','Fixture cost','NG','https://example.invalid/source',current_date-1,current_date+1)
  returning id into service_id;
  if public.sweep_record_host_review_support(t,d,1) is distinct from 'no_listings' then raise exception 'A private listing was used as a public route'; end if;
  if not public.sweep_set_support_listing_public(t,service_id,true) then raise exception 'Fixture could not approve public display'; end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c01","role":"authenticated"}',true);
  evidence := public.sweep_read_host_review_support(t,d,1);
  if evidence ->> 'currentListings' is distinct from '1' or evidence ->> 'directoryId' is null
    or (evidence - array['currentListings','directoryId','recordedAt','recordedRouteAvailable']) <> '{}'::jsonb then
    raise exception 'Host could not read only the public directory summary';
  end if;
  if public.sweep_record_host_review_support(t,d,1) is distinct from 'recorded' then raise exception 'Host could not record a current public route'; end if;
  if public.sweep_record_host_review_support(t,d,1) is distinct from 'already_recorded' then raise exception 'Repeating the support review created another record'; end if;
  if public.sweep_read_host_review_support(t,d,1) ->> 'recordedRouteAvailable' is distinct from 'true'
    or public.sweep_read_host_review_support(t,d,2) ->> 'recordedAt' is not null then
    raise exception 'Support evidence did not stay bound to its exact revision';
  end if;
  if public.sweep_submit_host_publication_review(t,d,1,'Synthetic notice') is distinct from 'not_ready'
    or public.sweep_submit_host_publication_review(t,d,2,'Synthetic notice') is distinct from 'not_ready' then
    raise exception 'A stale revision or a revision without its own evidence reached publication review';
  end if;
  if public.sweep_bind_host_review_tool(t,d,2,second_tool) is distinct from 'bound'
    or public.sweep_record_host_review_support(t,d,2) is distinct from 'recorded' then
    raise exception 'Failed to prepare the current revision';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c05","role":"authenticated"}',true);
  if public.sweep_read_host_publication_review(t,d,2) is not null then
    raise exception 'The approver accessed an unsubmitted draft';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c01","role":"authenticated"}',true);
  if public.sweep_submit_host_publication_review(t,d,2,E' \r\n\t ') is distinct from 'invalid_notice'
    or public.sweep_submit_host_publication_review(t,d,2,'Synthetic notice') is distinct from 'submitted'
    or public.sweep_submit_host_publication_review(t,d,2,' Synthetic notice ') is distinct from 'already_submitted'
    or public.sweep_submit_host_publication_review(t,d,2,'Silently edited notice') is distinct from 'conflict' then
    raise exception 'Notice validation or immutable submission failed';
  end if;

  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
  if public.sweep_decide_host_publication_review(t,d,2,'approved') is distinct from 'unavailable' then
    raise exception 'Ordinary admin access granted publication approval authority';
  end if;
  insert into public.sweep_host_campaign_drafts(tenant_id,id,scenario,title,audience_label,privacy_mode,opens_on,closes_on)
  values(t,pending_draft,'training','Second training pulse','Adult training group','anonymous',current_date+1,current_date+8);
  if public.sweep_save_host_campaign_review_copy(t,pending_draft,1) is distinct from 'saved'
    or public.sweep_bind_host_review_tool(t,pending_draft,1,second_tool) is distinct from 'bound'
    or public.sweep_record_host_review_support(t,pending_draft,1) is distinct from 'recorded' then
    raise exception 'Could not set up a second review awaiting decision';
  end if;
  evidence := public.sweep_read_host_questionnaire_preview(t,pending_draft,1);
  if evidence #>> '{definition,questionnaireVersion}' is distinct from '361c4c43-464a-4b61-a317-be85eafa2c33'
    or evidence #>> '{presentation,items,0,prompt}' is distinct from 'Select a fictional answer.'
    or evidence #>> '{definition,items,1,when,anyOf,0}' is distinct from 'fixture_b'
    or evidence::text like '%synthetic-different-definition%'
    or public.sweep_read_host_questionnaire_preview(t,d,2) is not null then
    raise exception 'The review preview returned the wrong questionnaire or included identified-only content';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c05","role":"authenticated"}',true);
  if public.sweep_read_host_questionnaire_preview(t,pending_draft,1) is not null then
    raise exception 'The designated approver previewed an unsubmitted revision';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
  if public.sweep_submit_host_publication_review(t,pending_draft,1,'Second synthetic notice') is distinct from 'submitted' then
    raise exception 'Could not submit the second review';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c05","role":"authenticated"}',true);
  if public.sweep_read_host_questionnaire_preview(t,pending_draft,1) is distinct from evidence
    or public.sweep_read_host_questionnaire_preview(t,pending_draft,2) is not null then
    raise exception 'The designated approver did not receive only the submitted questionnaire';
  end if;
  evidence := public.sweep_read_host_publication_review(t,d,2);
  if evidence ->> 'notice' is distinct from 'Synthetic notice' or evidence ->> 'ready' is distinct from 'true'
    or evidence ->> 'canDecide' is distinct from 'true' or evidence ->> 'canSubmit' is distinct from 'false'
    or evidence #>> '{tool,version}' is distinct from '2'
    or evidence::text like '%synthetic-different-definition%' then
    raise exception 'The designated approver received the wrong material or permissions';
  end if;
  if public.sweep_decide_host_publication_review(t,d,2,'publish_now') is distinct from 'invalid_decision'
    or public.sweep_decide_host_publication_review(t,d,2,'approved') is distinct from 'decided'
    or public.sweep_decide_host_publication_review(t,d,2,'approved') is distinct from 'already_decided'
    or public.sweep_decide_host_publication_review(t,d,2,'changes_requested') is distinct from 'conflict' then
    raise exception 'Decision scope or idempotency failed';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
  if not public.sweep_set_support_listing_public(t,service_id,false) then raise exception 'Fixture could not withdraw the public listing'; end if;
  evidence := public.sweep_read_host_publication_review(t,d,2);
  if evidence ->> 'decision' is distinct from 'approved' or evidence ->> 'ready' is distinct from 'false'
    or evidence ->> 'supportDirectoryId' is not null then
    raise exception 'A recorded approval hid the loss of the public support route';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c05","role":"authenticated"}',true);
  if public.sweep_decide_host_publication_review(t,pending_draft,1,'approved') is distinct from 'not_ready' then
    raise exception 'The appointment could approve outdated evidence';
  end if;
  if public.sweep_decide_host_publication_review(t,pending_draft,1,'changes_requested') is distinct from 'decided' then
    raise exception 'The appointment could not request changes';
  end if;
  if public.sweep_read_host_publication_review(t,pending_draft,1) ->> 'decision' is distinct from 'changes_requested' then
    raise exception 'The request for changes did not persist';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
  evidence := public.sweep_read_host_review_support(t,d,1);
  if evidence ->> 'directoryId' is not null or evidence ->> 'currentListings' is distinct from '0'
    or evidence ->> 'recordedRouteAvailable' is distinct from 'false' or evidence ->> 'recordedAt' is null then
    raise exception 'Withdrawal did not remove the live route while preserving the original check';
  end if;
  update public.sweep_host_campaign_drafts set title='Someone else’s update' where tenant_id=t and id=d;
  if found then raise exception 'An administrator replaced the author’s draft'; end if;

  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c03","role":"authenticated"}',true);
  if exists(select 1 from public.sweep_host_campaign_drafts where tenant_id=t and id=d) then raise exception 'Participant can read private drafts'; end if;
  if public.sweep_save_host_campaign_review_copy(t,d,2) <> 'unavailable'
    or exists(select 1 from public.sweep_host_campaign_review_copies where tenant_id=t and draft_id=d) then
    raise exception 'Participant can save or read private review copies';
  end if;
  if public.sweep_read_host_review_support(t,d,1) is not null
    or public.sweep_record_host_review_support(t,d,1) is distinct from 'unavailable' then raise exception 'Participant can access support review evidence'; end if;
  if public.sweep_read_host_review_tools(t,d,1) is not null
    or public.sweep_bind_host_review_tool(t,d,1,first_tool) is distinct from 'unavailable' then raise exception 'Participant can access host tool review'; end if;
  if public.sweep_read_host_publication_review(t,d,2) is not null
    or public.sweep_read_host_questionnaire_preview(t,pending_draft,1) is not null
    or public.sweep_decide_host_publication_review(t,d,2,'approved') is distinct from 'unavailable' then
    raise exception 'Participant accessed publication review';
  end if;
  begin
    insert into public.sweep_host_campaign_drafts(tenant_id,id,scenario,title,audience_label,privacy_mode)
      values(t,gen_random_uuid(),'training','Unauthorized draft','Adult group','anonymous');
    raise exception 'Participant saved a private draft';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c04","role":"authenticated"}',true);
  if exists(select 1 from public.sweep_host_campaign_drafts where tenant_id=t) then raise exception 'Another organisation can read private drafts'; end if;
  if public.sweep_save_host_campaign_review_copy(t,d,2) <> 'unavailable'
    or exists(select 1 from public.sweep_host_campaign_review_copies where tenant_id=t) then
    raise exception 'Another organisation can save or read private review copies';
  end if;
  if public.sweep_read_host_review_support(t,d,1) is not null then raise exception 'Support evidence crossed the tenant boundary'; end if;
  if public.sweep_read_host_review_tools(t,d,1) is not null then raise exception 'Tool evidence crossed the tenant boundary'; end if;
  if public.sweep_read_host_publication_review(t,d,2) is not null
    or public.sweep_read_host_questionnaire_preview(t,pending_draft,1) is not null
    or public.sweep_submit_host_publication_review(t,d,2,'Other notice') is distinct from 'unavailable' then
    raise exception 'Publication review crossed the tenant boundary';
  end if;
end;
$$;

reset role;
update private.sweep_host_tool_approvals set withdrawn_at = now() where id = '361c4c43-464a-4b61-a317-be85eafa2c41';
update public.sweep_memberships set is_active = false
where tenant_id = '361c4c43-464a-4b61-a317-be85eafa2c11' and user_id = '361c4c43-464a-4b61-a317-be85eafa2c05';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c05","role":"authenticated"}',true);
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  d uuid := '361c4c43-464a-4b61-a317-be85eafa2c21';
begin
  if public.sweep_read_host_publication_review(t,d,2) is not null
    or public.sweep_read_host_questionnaire_preview(t,'361c4c43-464a-4b61-a317-be85eafa2c22',1) is not null
    or public.sweep_decide_host_publication_review(t,d,2,'approved') is distinct from 'unavailable' then
    raise exception 'An inactive appointee retained publication access';
  end if;
end;
$$;
select set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c01","role":"authenticated"}',true);
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  d uuid := '361c4c43-464a-4b61-a317-be85eafa2c21';
  first_tool uuid := '361c4c43-464a-4b61-a317-be85eafa2c41';
  evidence jsonb := public.sweep_read_host_review_tools(t,d,1);
begin
  if evidence #>> '{selected,current}' is distinct from 'false'
    or evidence #>> '{selected,approvalId}' is distinct from first_tool::text
    or jsonb_array_length(evidence -> 'available') is distinct from 1
    or public.sweep_bind_host_review_tool(t,d,2,first_tool) is distinct from 'tool_unavailable' then
    raise exception 'Withdrawal failed to preserve the record and close its use';
  end if;
end;
$$;
reset role;
savepoint preview_withdrawal;
update private.sweep_host_tool_approvals set withdrawn_at = now() where id = '361c4c43-464a-4b61-a317-be85eafa2c43';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
do $$
begin
  if public.sweep_read_host_questionnaire_preview('361c4c43-464a-4b61-a317-be85eafa2c11',
    '361c4c43-464a-4b61-a317-be85eafa2c22',1) is not null then
    raise exception 'A withdrawn tool was still available in the questionnaire preview';
  end if;
end;
$$;
rollback to savepoint preview_withdrawal;
release savepoint preview_withdrawal;
do $$
begin
  if has_table_privilege('anon','public.sweep_host_campaign_drafts','select')
    or has_table_privilege('service_role','public.sweep_host_campaign_drafts','select')
    or has_function_privilege('anon','public.sweep_save_host_campaign_review_copy(uuid,uuid,integer)','execute')
    or has_table_privilege('service_role','public.sweep_host_campaign_review_copies','select')
    or has_function_privilege('anon','public.sweep_read_host_publication_review(uuid,uuid,integer)','execute')
    or has_function_privilege('anon','public.sweep_read_host_questionnaire_preview(uuid,uuid,integer)','execute')
    or has_function_privilege('service_role','public.sweep_read_host_questionnaire_preview(uuid,uuid,integer)','execute')
    or has_function_privilege('sweep_survey_intake','private.sweep_read_host_questionnaire_preview(uuid,uuid,integer)','execute')
    or has_table_privilege('authenticated','private.sweep_host_publication_decisions','update') then
    raise exception 'Unauthorised role has access to private host drafts';
  end if;
  if not exists(select 1 from public.sweep_rsu_pilot_drafts where tenant_id='361c4c43-464a-4b61-a317-be85eafa2c11'
    and title='Existing synthetic staff draft' and revision=1) then raise exception 'Host planning changed the staff draft'; end if;
  if (select count(*) from public.sweep_audit_events where action='HOST_CAMPAIGN_DRAFT_SAVED' and resource_id='361c4c43-464a-4b61-a317-be85eafa2c21') <> 2 then
    raise exception 'The audit trail did not match the saved revisions';
  end if;
  if (select count(*) from public.sweep_audit_events where action='HOST_CAMPAIGN_REVIEW_COPY_SAVED' and resource_id='361c4c43-464a-4b61-a317-be85eafa2c21') <> 2 then
    raise exception 'The audit trail did not match the two review copies';
  end if;
  if (select count(*) from public.sweep_audit_events where action='HOST_REVIEW_SUPPORT_RECORDED' and resource_id='361c4c43-464a-4b61-a317-be85eafa2c21') <> 2 then
    raise exception 'The support audit event was missing or duplicated';
  end if;
  if (select count(*) from public.sweep_audit_events where action='HOST_REVIEW_TOOL_BOUND' and resource_id='361c4c43-464a-4b61-a317-be85eafa2c21') <> 2 then
    raise exception 'The tool binding audit event was missing or duplicated';
  end if;
  if (select count(*) from public.sweep_audit_events where action in ('HOST_PUBLICATION_REVIEW_SUBMITTED','HOST_PUBLICATION_REVIEW_DECIDED')
    and resource_id='361c4c43-464a-4b61-a317-be85eafa2c21' and details ->> 'revision' = '2') <> 2
    or exists (select 1 from public.sweep_campaigns where tenant_id='361c4c43-464a-4b61-a317-be85eafa2c11') then
    raise exception 'Publication review produced unexpected audit or live campaign state';
  end if;
end;
$$;

-- Exercise the real shared collection functions on a separate synthetic wave.
update public.sweep_memberships set is_active = true
where tenant_id='361c4c43-464a-4b61-a317-be85eafa2c11' and user_id='361c4c43-464a-4b61-a317-be85eafa2c05';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  d uuid := '361c4c43-464a-4b61-a317-be85eafa2c23';
  route uuid := (select id from public.sweep_support_directory where tenant_id=t and service_name='Synthetic support route');
begin
  if not public.sweep_set_support_listing_public(t,route,true) then raise exception 'Could not restore the fixture support route'; end if;
  insert into public.sweep_host_campaign_drafts(tenant_id,id,scenario,title,audience_label,privacy_mode,opens_on,closes_on)
  values(t,d,'training','Anonymous collection fixture','Adult group','anonymous',current_date-1,current_date+7);
  if public.sweep_save_host_campaign_review_copy(t,d,1) is distinct from 'saved'
    or public.sweep_bind_host_review_tool(t,d,1,'361c4c43-464a-4b61-a317-be85eafa2c43') is distinct from 'bound'
    or public.sweep_record_host_review_support(t,d,1) is distinct from 'recorded'
    or public.sweep_submit_host_publication_review(t,d,1,'Shared collection fixture notice') is distinct from 'submitted' then
    raise exception 'Could not submit the collection review fixture';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c05","role":"authenticated"}',true);
  if public.sweep_decide_host_publication_review(t,d,1,'approved') is distinct from 'decided' then raise exception 'Could not approve the collection review fixture'; end if;
  if public.sweep_read_host_collection_status(t,d,1) ->> 'canPublish' is distinct from 'false'
    or public.sweep_publish_host_collection(t,d,1) is distinct from 'not_ready' then raise exception 'Review approval alone allowed publication'; end if;
end;
$$;
reset role;
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  d uuid := '361c4c43-464a-4b61-a317-be85eafa2c23';
  invalid_review integer;
begin
  insert into public.sweep_rsu_pilot_review_copies(tenant_id,revision,title,description,opens_on,closes_on,eligibility_text,privacy_notice)
  select t,revision,'Synthetic RSU collection','',current_date-1,current_date+closing,eligibility,notice
  from (values
    (21,8,'Eligible adult staff','Shared collection fixture notice'),
    (22,7,'Eligible adult staff','Shared collection fixture notice'),
    (23,8,'Eligible adult staff','A different notice'),
    (24,8,'','Shared collection fixture notice'),
    (25,8,'Eligible adult staff','Shared collection fixture notice')
  ) as fixture(revision,closing,eligibility,notice);
  foreach invalid_review in array array[22,23,24] loop
    begin
      insert into private.sweep_host_collection_clearances(tenant_id,draft_id,revision,answer_delete_on,rsu_review_revision)
      values(t,d,1,current_date+30,invalid_review);
      raise exception 'A mismatched RSU review was cleared for collection';
    exception when check_violation then null;
    end;
  end loop;
  begin
    insert into private.sweep_host_collection_clearances(tenant_id,draft_id,revision,answer_delete_on,rsu_review_revision)
    values(t,d,1,current_date+98,21);
    raise exception 'An out-of-policy retention date was cleared for collection';
  exception when check_violation then null;
  end;
  insert into private.sweep_host_collection_clearances(tenant_id,draft_id,revision,answer_delete_on,rsu_review_revision)
  values(t,d,1,current_date+30,21);
end;
$$;
set local role authenticated;
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  d uuid := '361c4c43-464a-4b61-a317-be85eafa2c23';
  status jsonb;
begin
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
  if public.sweep_publish_host_collection(t,d,1) is distinct from 'unavailable' then raise exception 'Unappointed administrator could publish'; end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c05","role":"authenticated"}',true);
  if public.sweep_read_host_collection_status(t,d,1) ->> 'canPublish' is distinct from 'true'
    or public.sweep_publish_host_collection(t,d,1) is distinct from 'published' then raise exception 'Valid publication failed'; end if;
  if public.sweep_publish_host_collection(t,d,1) is distinct from 'already_published' then raise exception 'Publication retried with a new link'; end if;
  status := public.sweep_read_host_collection_status(t,d,1);
  if status ->> 'rsuReviewRevision' is distinct from '21' then raise exception 'The clearance lost its exact RSU review copy'; end if;
  if status ->> 'reference' is null or status ->> 'canClose' is distinct from 'true' then raise exception 'Publication state did not include the shared reference'; end if;
  if coalesce(status ->> 'entryCode', '') !~ '^[a-f0-9]{20}$' then raise exception 'Publication state did not include a valid entry code'; end if;
  perform set_config('sweep.test_collection_reference', status ->> 'reference', true);
  perform set_config('sweep.test_collection_code', status ->> 'entryCode', true);
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
  update public.sweep_host_campaign_drafts set title='Later draft title' where tenant_id=t and id=d;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c04","role":"authenticated"}',true);
  if public.sweep_read_host_collection_status(t,d,1) is not null
    or public.sweep_close_host_collection(t,d,1) is distinct from 'unavailable' then raise exception 'Publication state crossed a tenant boundary'; end if;
end;
$$;
reset role;
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  ref uuid := current_setting('sweep.test_collection_reference')::uuid;
  policy jsonb := '{"version":"fixture-policy","minimumValidSubmissions":15,"faculties":[],"metrics":[]}';
begin
  begin
    insert into private.sweep_rsu_closed_wave_sources(tenant_id,snapshot_id,campaign_id,review_revision,population_version,policy)
      values(t,gen_random_uuid(),ref,25,'fixture-population',policy);
    raise exception 'Reporting replaced the saved review with a separate copy';
  exception when check_violation then null;
  end;
  insert into private.sweep_rsu_closed_wave_sources(tenant_id,snapshot_id,campaign_id,review_revision,population_version,policy)
    values(t,gen_random_uuid(),ref,21,'fixture-population',policy);
end;
$$;
set local role sweep_survey_intake;
do $$
declare
  ref uuid := current_setting('sweep.test_collection_reference')::uuid;
  entry_code text := current_setting('sweep.test_collection_code');
  metadata jsonb := private.sweep_load_open_host_collection(ref);
  notice text := metadata #>> '{definition,noticeVersion}';
  questionnaire text := metadata #>> '{definition,questionnaireVersion}';
  locator bytea := decode(repeat('aa',32),'hex');
  comparison bytea := decode(repeat('bb',32),'hex');
  changed bytea := decode(repeat('ab',32),'hex');
  answers jsonb := '[{"itemCode":"pulse","response":{"status":"answered","optionCodes":["fixture_a"]}}]';
begin
  if metadata ->> 'title' is distinct from 'Anonymous collection fixture' or metadata ->> 'notice' is distinct from 'Shared collection fixture notice'
    or metadata ->> 'supportDirectoryId' is null or metadata::text like '%synthetic-different-definition%'
    or metadata -> 'estimatedSeconds' is distinct from '90'::jsonb
    or metadata #>> '{presentation,language}' is distinct from 'en'
    or metadata - array['id','title','notice','supportDirectoryId','estimatedSeconds','definition','presentation'] <> '{}'::jsonb then
    raise exception 'Shared lookup returned the wrong approved material';
  end if;
  if private.sweep_load_open_host_collection(gen_random_uuid()) is not null then raise exception 'An unknown link opened'; end if;
  if private.sweep_resolve_open_host_collection_code(entry_code) is distinct from ref
    or private.sweep_resolve_open_host_collection_code('malformed') is not null then
    raise exception 'Entry code did not resolve exclusively to the open participant link';
  end if;
  if private.sweep_write_host_collection_answer(ref,'stale',questionnaire,locator,comparison,answers) is distinct from 'version_mismatch' then
    raise exception 'Stale notice version was accepted';
  end if;
  begin
    perform private.sweep_write_host_collection_answer(ref,notice,questionnaire,locator,comparison,
      '[{"itemCode":"pulse","response":{"status":"answered","optionCodes":["fixture_b"]}}]');
    raise exception 'A required conditional answer was omitted';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform private.sweep_write_host_collection_answer(ref,notice,questionnaire,locator,comparison,
      '[{"itemCode":"pulse","response":{"status":"answered","optionCodes":["unregistered_value"]}}]');
    raise exception 'An unregistered answer value was accepted';
  exception when invalid_parameter_value then null;
  end;
  if private.sweep_write_host_collection_answer(ref,notice,questionnaire,locator,comparison,answers) is distinct from 'accepted'
    or private.sweep_write_host_collection_answer(ref,notice,questionnaire,locator,comparison,answers) is distinct from 'replayed'
    or private.sweep_write_host_collection_answer(ref,notice,questionnaire,locator,changed,answers) is distinct from 'attempt_conflict' then
    raise exception 'The collection did not protect retry state';
  end if;
end;
$$;
reset role;
set local role authenticated;
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  d uuid := '361c4c43-464a-4b61-a317-be85eafa2c23';
  before_pause jsonb;
  after_pause jsonb;
begin
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c04","role":"authenticated"}',true);
  if public.sweep_set_host_collection_pause(t,d,1,0,true) is distinct from 'unavailable' then
    raise exception 'Another organization paused the collection';
  end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
  before_pause := public.sweep_read_host_collection_status(t,d,1);
  if before_pause ->> 'canPause' is distinct from 'true'
    or public.sweep_set_host_collection_pause(t,d,1,0,true) is distinct from 'paused'
    or public.sweep_set_host_collection_pause(t,d,1,0,true) is distinct from 'already_set'
    or public.sweep_set_host_collection_pause(t,d,1,1,false) is distinct from 'unavailable' then
    raise exception 'The operator pause or its permission and retry checks failed';
  end if;
  after_pause := public.sweep_read_host_collection_status(t,d,1);
  if after_pause ->> 'paused' is distinct from 'true' or after_pause ->> 'canResume' is distinct from 'false'
    or after_pause ->> 'rawDeleteOn' is distinct from before_pause ->> 'rawDeleteOn' then
    raise exception 'Pausing failed to preserve the deadline or the approver boundary';
  end if;
end;
$$;
reset role;
set local role sweep_survey_intake;
do $$
declare
  ref uuid := current_setting('sweep.test_collection_reference')::uuid;
begin
  if private.sweep_load_open_host_collection(ref) is not null
    or private.sweep_resolve_open_host_collection_code(current_setting('sweep.test_collection_code')) is not null
    or private.sweep_write_host_collection_answer(ref,null,null,null,null,null) is distinct from 'campaign_unavailable' then
    raise exception 'Paused collection allowed entry or a write';
  end if;
end;
$$;
reset role;
set local role authenticated;
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  d uuid := '361c4c43-464a-4b61-a317-be85eafa2c23';
begin
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c05","role":"authenticated"}',true);
  if public.sweep_read_host_collection_status(t,d,1) ->> 'canResume' is distinct from 'true'
    or public.sweep_set_host_collection_pause(t,d,1,1,false) is distinct from 'resumed'
    or public.sweep_set_host_collection_pause(t,d,1,1,false) is distinct from 'already_set'
    or public.sweep_set_host_collection_pause(t,d,1,0,true) is distinct from 'conflict' then
    raise exception 'The designated approver could not recover cleanly from stale or duplicate requests';
  end if;
end;
$$;
reset role;
set local role sweep_survey_intake;
do $$
declare
  ref uuid := current_setting('sweep.test_collection_reference')::uuid;
  metadata jsonb := private.sweep_load_open_host_collection(ref);
begin
  if private.sweep_closed_host_support_directory(ref) is not null then
    raise exception 'An open collection returned the closed support projection';
  end if;
  if private.sweep_resolve_open_host_collection_code(current_setting('sweep.test_collection_code')) is distinct from ref
    or private.sweep_write_host_collection_answer(ref,metadata #>> '{definition,noticeVersion}',
      metadata #>> '{definition,questionnaireVersion}',decode(repeat('aa',32),'hex'),decode(repeat('bb',32),'hex'),
      '[{"itemCode":"pulse","response":{"status":"answered","optionCodes":["fixture_a"]}}]') is distinct from 'replayed' then
    raise exception 'Resume did not restore the exact invitation and retry receipt';
  end if;
end;
$$;
reset role;
set local role authenticated;
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  d uuid := '361c4c43-464a-4b61-a317-be85eafa2c23';
begin
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c02","role":"authenticated"}',true);
  if public.sweep_close_host_collection(t,d,1) is distinct from 'closed'
    or public.sweep_close_host_collection(t,d,1) is distinct from 'already_closed' then raise exception 'Closure was not idempotent'; end if;
  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c05","role":"authenticated"}',true);
  if public.sweep_publish_host_collection(t,d,1) is distinct from 'already_published' then raise exception 'An approved revision was republished'; end if;
  if public.sweep_set_host_collection_pause(t,d,1,2,false) is distinct from 'unavailable' then raise exception 'A closed collection could resume'; end if;
end;
$$;
reset role;
select set_config('sweep.test_closed_support_directory',public_id::text,true)
from public.sweep_support_public_pages where tenant_id='361c4c43-464a-4b61-a317-be85eafa2c11';
set local role sweep_survey_intake;
do $$
declare
  ref uuid := current_setting('sweep.test_collection_reference')::uuid;
begin
  if private.sweep_load_open_host_collection(ref) is not null
    or private.sweep_resolve_open_host_collection_code(current_setting('sweep.test_collection_code')) is not null
    or private.sweep_write_host_collection_answer(ref,null,null,null,null,null) is distinct from 'campaign_unavailable' then
    raise exception 'A closed collection continued admitting traffic';
  end if;
  if private.sweep_closed_host_support_directory(ref) is distinct from current_setting('sweep.test_closed_support_directory')::uuid
    or private.sweep_closed_host_support_directory(gen_random_uuid()) is not null then
    raise exception 'Closed support did not return just the recorded public directory for a known invitation';
  end if;
end;
$$;
reset role;
do $$
declare
  ref uuid := current_setting('sweep.test_collection_reference')::uuid;
begin
  if (select count(*) from private.sweep_host_collection_answers where campaign_id=ref) <> 1
    or (select count(*) from private.sweep_host_collection_receipts where campaign_id=ref) <> 1 then
    raise exception 'Acceptance did not write exactly one answer and one receipt';
  end if;
  if (select count(*) from public.sweep_audit_events
    where resource_id='361c4c43-464a-4b61-a317-be85eafa2c23'
      and action in ('HOST_COLLECTION_PAUSED','HOST_COLLECTION_RESUMED')) <> 2 then
    raise exception 'Collection recovery did not audit each actual state change once';
  end if;
  if has_function_privilege('anon','private.sweep_load_open_host_collection(uuid)','execute')
    or has_function_privilege('anon','private.sweep_closed_host_support_directory(uuid)','execute')
    or has_function_privilege('authenticated','private.sweep_closed_host_support_directory(uuid)','execute')
    or has_function_privilege('service_role','private.sweep_closed_host_support_directory(uuid)','execute')
    or has_function_privilege('anon','private.sweep_resolve_open_host_collection_code(text)','execute')
    or has_function_privilege('anon','public.sweep_set_host_collection_pause(uuid,uuid,integer,integer,boolean)','execute')
    or has_function_privilege('sweep_survey_intake','private.sweep_set_host_collection_pause(uuid,uuid,integer,integer,boolean)','execute')
    or has_function_privilege('authenticated','private.sweep_resolve_open_host_collection_code(text)','execute')
    or has_function_privilege('authenticated','private.sweep_write_host_collection_answer(uuid,text,text,bytea,bytea,jsonb)','execute')
    or has_table_privilege('sweep_survey_intake','private.sweep_host_collection_answers','select')
    or has_table_privilege('sweep_survey_intake','private.sweep_host_collection_receipts','select') then
    raise exception 'Collection permissions exceed the constrained reader and writer';
  end if;
end;
$$;

-- The follow-up uses the authorised baseline, then the normal host review and publication.
do $$
declare
  t uuid := '361c4c43-464a-4b61-a317-be85eafa2c11';
  editor uuid := '361c4c43-464a-4b61-a317-be85eafa2c02';
  sponsor uuid := '361c4c43-464a-4b61-a317-be85eafa2c05';
  baseline_draft uuid := gen_random_uuid();
  baseline_campaign uuid := gen_random_uuid();
  baseline_snapshot uuid := gen_random_uuid();
  action_id uuid := gen_random_uuid();
  follow_up uuid := gen_random_uuid();
  follow_up_snapshot uuid := gen_random_uuid();
  other_action uuid := gen_random_uuid();
  parallel_draft uuid := gen_random_uuid();
  wrong_dates uuid := gen_random_uuid();
  wrong_version uuid := gen_random_uuid();
  d uuid;
  ref uuid;
  questionnaire uuid := '361c4c43-464a-4b61-a317-be85eafa2c33';
  tool uuid := '361c4c43-464a-4b61-a317-be85eafa2c43';
  alternate_instrument uuid := gen_random_uuid();
  alternate_tool uuid := gen_random_uuid();
  service_id uuid := (select id from public.sweep_support_directory where tenant_id=t and service_name='Synthetic support route');
  today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  policy jsonb := '{"version":"follow-up-policy","minimumValidSubmissions":15,"faculties":[],"metrics":[]}';
  state jsonb;
  guest jsonb;
begin
  insert into public.sweep_assessment_versions(id,tenant_id,assessment_id,version,definition,scoring_rules,published_at,created_by_id)
  select alternate_instrument,tenant_id,assessment_id,3,definition,scoring_rules,now(),editor
  from public.sweep_assessment_versions where id=questionnaire;
  insert into private.sweep_host_tool_approvals(tenant_id,id,version_id,scenario,label,purpose,interpretation_limits,estimated_seconds,approved_by,instrument_digest)
  select t,alternate_tool,id,'training','Different version','Fixture purpose','Fixture limits',90,editor,
    private.sweep_host_instrument_digest(definition,scoring_rules)
  from public.sweep_assessment_versions where id=alternate_instrument;
  insert into public.sweep_host_campaign_drafts(tenant_id,id,created_by,scenario,title,audience_label,privacy_mode,opens_on,closes_on)
  values(t,baseline_draft,editor,'training','Synthetic baseline','Adult group','anonymous',today-35,today-20);
  insert into public.sweep_host_campaign_review_copies(tenant_id,draft_id,revision,scenario,title,audience_label,privacy_mode,opens_on,closes_on)
  values(t,baseline_draft,1,'training','Synthetic baseline','Adult group','anonymous',today-35,today-20);
  insert into private.sweep_host_review_tool_bindings(tenant_id,draft_id,revision,approval_id) values(t,baseline_draft,1,tool);
  insert into private.sweep_host_publication_submissions(tenant_id,draft_id,revision,privacy_notice,submitted_by)
  values(t,baseline_draft,1,'Synthetic baseline notice',editor);
  insert into private.sweep_host_publication_decisions(tenant_id,draft_id,revision,decision,decided_by)
  values(t,baseline_draft,1,'approved',sponsor);
  insert into private.sweep_host_collection_clearances(tenant_id,draft_id,revision,answer_delete_on)
  values(t,baseline_draft,1,today+30);
  insert into private.sweep_host_collections(tenant_id,draft_id,revision,reference,published_by,published_at)
  values(t,baseline_draft,1,baseline_campaign,sponsor,(today-35)::timestamp at time zone 'Africa/Lagos');
  insert into public.sweep_rsu_pilot_review_copies(tenant_id,revision,title,description,opens_on,closes_on,privacy_notice) values
    (t,10,'Synthetic baseline','',today-35,today-19,'Synthetic baseline notice'),
    (t,11,'Synthetic follow-up','',today,today+8,'Synthetic follow-up notice');
  insert into private.sweep_rsu_closed_wave_sources(tenant_id,snapshot_id,campaign_id,review_revision,population_version,policy)
  values(t,baseline_snapshot,baseline_campaign,10,'fixture-population',policy);
  insert into private.sweep_rsu_report_candidates(tenant_id,id,review_revision,campaign_id,notice_version,questionnaire_version,policy_version,body)
  values(t,baseline_snapshot,10,baseline_campaign,'baseline-notice',questionnaire::text,'follow-up-policy',
    '{"submissionCounts":[{"scope":"rsu","validSubmissions":30}],"metricCounts":[],"metricDistributions":[]}');
  insert into private.sweep_rsu_report_signoffs(tenant_id,snapshot_id,sponsor_id) values(t,baseline_snapshot,sponsor);
  insert into private.sweep_rsu_release_manifests(tenant_id,id,snapshot_id,opened_on,closed_on,population_version,expires_at,audience,findings)
  values(t,baseline_snapshot,baseline_snapshot,today-35,today-20,'fixture-population',now()+interval '30 days',
    jsonb_build_object(editor::text,true,sponsor::text,false),'[]');
  insert into private.sweep_rsu_report_distributions(tenant_id,snapshot_id,manifest_id,released_by)
  values(t,baseline_snapshot,baseline_snapshot,sponsor);
  insert into private.sweep_rsu_release_waves(tenant_id,snapshot_id,opened_on,closed_on,population_version)
  values(t,baseline_snapshot,today-35,today-20,'fixture-population');
  insert into private.sweep_rsu_report_release_audience(tenant_id,snapshot_id,user_id,can_plan_actions)
  values(t,baseline_snapshot,editor,true),(t,baseline_snapshot,sponsor,false);
  insert into private.sweep_rsu_report_reviewers(tenant_id,user_id,review_role) values(t,sponsor,'VICE_CHANCELLOR');
  insert into private.sweep_rsu_released_findings(tenant_id,snapshot_id,finding_code,affected_group,evidence_reference,method_note,
    valid_submissions,measure_code,measure_version,measure_unit,baseline_value,population_code)
  values(t,baseline_snapshot,'pulse','Fixture group','Synthetic evidence','Synthetic method',30,'pulse','fixture_a','percent',50,'adult-group');
  insert into private.sweep_rsu_action_plans(tenant_id,id,snapshot_id,finding_code,proposed_change,owner_id,budget_currency,budget_minor_units,target_value,review_on,created_by)
  values(t,action_id,baseline_snapshot,'pulse','Synthetic follow-up action',editor,'NGN',100,45,today+30,editor);
  insert into private.sweep_rsu_action_delivery(tenant_id,action_id,started_at,completed_at,spent_minor_units)
  values(t,action_id,(today-14)::timestamp at time zone 'Africa/Lagos',(today-5)::timestamp at time zone 'Africa/Lagos',100);

  perform set_config('request.jwt.claims',jsonb_build_object('sub',editor)::text,true);
  if not public.sweep_set_support_listing_public(t,service_id,true)
    or public.sweep_propose_rsu_follow_up_window(t,action_id,0,today,today+7) is distinct from 'saved' then
    raise exception 'Could not prepare the follow-up schedule';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',sponsor)::text,true);
  if public.sweep_decide_rsu_follow_up_window(t,action_id,1,'APPROVE') is distinct from 'decided'
    then raise exception 'Could not approve the follow-up dates'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',editor)::text,true);
  foreach d in array array[follow_up,parallel_draft,wrong_dates,wrong_version] loop
    insert into public.sweep_host_campaign_drafts(tenant_id,id,scenario,title,audience_label,privacy_mode,opens_on,closes_on)
    values(t,d,'training','Synthetic follow-up survey','Adult group','anonymous',today,today+case when d=wrong_dates then 8 else 7 end);
    if public.sweep_save_host_campaign_review_copy(t,d,1) is distinct from 'saved'
      or public.sweep_record_host_review_support(t,d,1) is distinct from 'recorded' then raise exception 'Could not prepare host review'; end if;
    if public.sweep_bind_host_review_tool(t,d,1,case when d=wrong_version then alternate_tool else tool end) is distinct from 'bound'
      then raise exception 'Could not bind questionnaire'; end if;
  end loop;
  state := public.sweep_read_host_rsu_follow_up(t,follow_up,1);
  if state #>> '{choices,0,actionId}' is distinct from action_id::text
    or public.sweep_bind_host_rsu_follow_up(t,wrong_dates,1,action_id,1) is distinct from 'not_ready'
    or public.sweep_bind_host_rsu_follow_up(t,wrong_version,1,action_id,1) is distinct from 'not_ready'
    or public.sweep_bind_host_rsu_follow_up(t,follow_up,1,action_id,2) is distinct from 'not_ready'
    or public.sweep_bind_host_rsu_follow_up(t,follow_up,1,action_id,1) is distinct from 'bound'
    or public.sweep_bind_host_rsu_follow_up(t,follow_up,1,action_id,1) is distinct from 'already_bound'
    or public.sweep_bind_host_rsu_follow_up(t,parallel_draft,1,action_id,1) is distinct from 'bound' then
    raise exception 'The follow-up did not enforce exact instrument, dates, and revision';
  end if;

  update public.sweep_host_campaign_drafts set title='Revised parallel follow-up' where tenant_id=t and id=parallel_draft;
  if public.sweep_save_host_campaign_review_copy(t,parallel_draft,2) is distinct from 'saved'
    or public.sweep_bind_host_review_tool(t,parallel_draft,2,tool) is distinct from 'bound'
    or public.sweep_record_host_review_support(t,parallel_draft,2) is distinct from 'recorded' then raise exception 'Could not save a fresh review copy'; end if;
  begin
    perform public.sweep_submit_host_publication_review(t,parallel_draft,2,'Synthetic follow-up notice');
    raise exception 'A new host revision inherited the old follow-up link';
  exception when check_violation then null;
  end;
  if public.sweep_bind_host_rsu_follow_up(t,parallel_draft,2,action_id,1) is distinct from 'bound'
    then raise exception 'The new revision could not explicitly link the same current window'; end if;
  if public.sweep_submit_host_publication_review(t,follow_up,1,'Synthetic follow-up notice') is distinct from 'submitted'
    or public.sweep_submit_host_publication_review(t,parallel_draft,2,'Synthetic follow-up notice') is distinct from 'submitted' then
    raise exception 'The linked host reviews could not be submitted';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',sponsor)::text,true);
  if public.sweep_decide_host_publication_review(t,follow_up,1,'approved') is distinct from 'decided'
    or public.sweep_decide_host_publication_review(t,parallel_draft,2,'approved') is distinct from 'decided' then
    raise exception 'The authorised host approver could not approve the linked host reviews';
  end if;
  insert into private.sweep_host_collection_clearances(tenant_id,draft_id,revision,answer_delete_on) values
    (t,follow_up,1,today+30),(t,parallel_draft,2,today+30);
  if public.sweep_publish_host_collection(t,follow_up,1) is distinct from 'published' then raise exception 'Verified follow-up did not publish'; end if;
  ref := (public.sweep_read_host_collection_status(t,follow_up,1) ->> 'reference')::uuid;
  guest := private.sweep_load_open_host_collection(ref);
  if guest ->> 'title' is distinct from 'Synthetic follow-up survey'
    or guest::text like '%windowRevision%' or guest::text like '%baseline%' then raise exception 'Participant path leaked follow-up governance or failed to open'; end if;
  if private.sweep_write_host_collection_answer(ref,guest #>> '{definition,noticeVersion}',questionnaire::text,
    sha256(convert_to('follow-up-locator','UTF8')),sha256(convert_to('follow-up-comparison','UTF8')),
    '[{"itemCode":"pulse","response":{"status":"answered","optionCodes":["fixture_a"]}}]') is distinct from 'accepted' then
    raise exception 'The linked collection could not accept a structured submission';
  end if;
  begin
    perform public.sweep_publish_host_collection(t,parallel_draft,2);
    raise exception 'More than one campaign used the same approved window';
  exception when unique_violation then null;
  end;
  if exists (select 1 from private.sweep_host_collections where tenant_id=t and draft_id=parallel_draft)
    then raise exception 'A failed follow-up publication left an active collection'; end if;

  begin
    insert into private.sweep_rsu_closed_wave_sources(tenant_id,snapshot_id,campaign_id,review_revision,population_version,policy)
    values(t,gen_random_uuid(),ref,11,'another-population',policy);
    raise exception 'The follow-up accepted a different reporting population';
  exception when check_violation then null;
  end;
  begin
    insert into private.sweep_rsu_closed_wave_sources(tenant_id,snapshot_id,campaign_id,review_revision,population_version,policy)
    values(t,gen_random_uuid(),ref,11,'fixture-population',policy || '{"minimumValidSubmissions":20}');
    raise exception 'The follow-up accepted a different policy with the same version';
  exception when check_violation then null;
  end;
  insert into private.sweep_rsu_closed_wave_sources(tenant_id,snapshot_id,campaign_id,review_revision,population_version,policy)
  values(t,follow_up_snapshot,ref,11,'fixture-population',policy);

  perform set_config('request.jwt.claims','{"sub":"361c4c43-464a-4b61-a317-be85eafa2c04","role":"authenticated"}',true);
  if public.sweep_read_host_rsu_follow_up(t,follow_up,1) is not null
    or public.sweep_bind_host_rsu_follow_up(t,follow_up,1,action_id,1) is distinct from 'unavailable'
    or has_function_privilege('anon','public.sweep_read_host_rsu_follow_up(uuid,uuid,integer)','execute')
    or has_table_privilege('authenticated','private.sweep_rsu_follow_up_campaigns','select') then
    raise exception 'Follow-up binding details escaped the two workspaces';
  end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',sponsor)::text,true);
  if public.sweep_set_host_collection_pause(t,follow_up,1,0,true) is distinct from 'paused' then
    raise exception 'Could not pause the linked follow-up before withdrawing the baseline';
  end if;
  if public.sweep_withdraw_rsu_report_distribution(t,baseline_snapshot) is distinct from 'withdrawn' then
    raise exception 'Could not withdraw the synthetic baseline';
  end if;
  if public.sweep_set_host_collection_pause(t,follow_up,1,1,false) is distinct from 'not_ready'
    or private.sweep_load_open_host_collection(ref) is not null
    or private.sweep_write_host_collection_answer(ref,null,null,null,null,null) is distinct from 'campaign_unavailable' then
    raise exception 'Withdrawing the baseline did not close the linked participant path';
  end if;
  if public.sweep_close_host_collection(t,follow_up,1) is distinct from 'closed' then
    raise exception 'The withdrawn link prevented an explicit host closure';
  end if;

  -- Synthetic released facts isolate the comparison's campaign-to-action check.
  insert into private.sweep_rsu_report_candidates(tenant_id,id,review_revision,campaign_id,notice_version,questionnaire_version,policy_version,body)
  values(t,follow_up_snapshot,11,ref,guest #>> '{definition,noticeVersion}',questionnaire::text,'follow-up-policy',
    '{"submissionCounts":[{"scope":"rsu","validSubmissions":30}],"metricCounts":[],"metricDistributions":[]}');
  insert into private.sweep_rsu_report_signoffs(tenant_id,snapshot_id,sponsor_id) values(t,follow_up_snapshot,sponsor);
  insert into private.sweep_rsu_release_waves(tenant_id,snapshot_id,opened_on,closed_on,population_version)
  values(t,follow_up_snapshot,today,today,'fixture-population');
  insert into private.sweep_rsu_released_findings(tenant_id,snapshot_id,finding_code,affected_group,evidence_reference,method_note,
    valid_submissions,measure_code,measure_version,measure_unit,baseline_value,population_code)
  values(t,follow_up_snapshot,'pulse','Fixture group','Synthetic evidence','Synthetic method',30,'pulse','fixture_a','percent',45,'adult-group');
  insert into private.sweep_rsu_action_plans(tenant_id,id,snapshot_id,finding_code,proposed_change,owner_id,budget_currency,budget_minor_units,target_value,review_on,created_by)
  values(t,other_action,baseline_snapshot,'pulse','Different completed action',editor,'NGN',100,45,today+30,editor);
  insert into private.sweep_rsu_action_delivery(tenant_id,action_id,started_at,completed_at,spent_minor_units)
  values(t,other_action,(today-14)::timestamp at time zone 'Africa/Lagos',(today-5)::timestamp at time zone 'Africa/Lagos',100);
  if not exists (select 1 from private.sweep_comparable_rsu_action_pair(t,action_id,follow_up_snapshot,'pulse'))
    or exists (select 1 from private.sweep_comparable_rsu_action_pair(t,other_action,follow_up_snapshot,'pulse')) then
    raise exception 'A linked wave did not stay with its approved comparison action';
  end if;
end;
$$;

rollback;
