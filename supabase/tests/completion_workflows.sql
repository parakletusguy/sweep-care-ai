-- Read/write integration tests with disposable records, always rolled back.
-- Run in the isolated test stack through scripts/run-browser-tests.mjs.
begin;
do $$
declare v_tenant uuid:=gen_random_uuid();v_other uuid:=gen_random_uuid();v_admin uuid:=gen_random_uuid();v_participant uuid:=gen_random_uuid();v_hr uuid:=gen_random_uuid();v_pro uuid:=gen_random_uuid();v_officer uuid:=gen_random_uuid();v_trainer uuid:=gen_random_uuid();v_outsider uuid:=gen_random_uuid();v_id uuid;
begin
  perform set_config('sweep_test.tenant',v_tenant::text,true);perform set_config('sweep_test.other',v_other::text,true);
  perform set_config('sweep_test.admin',v_admin::text,true);perform set_config('sweep_test.participant',v_participant::text,true);perform set_config('sweep_test.hr',v_hr::text,true);perform set_config('sweep_test.pro',v_pro::text,true);perform set_config('sweep_test.officer',v_officer::text,true);perform set_config('sweep_test.trainer',v_trainer::text,true);perform set_config('sweep_test.outsider',v_outsider::text,true);
  foreach v_id in array array[v_admin,v_participant,v_hr,v_pro,v_officer,v_trainer,v_outsider] loop
    insert into auth.users(id,email,email_confirmed_at) values(v_id,v_id::text||'@example.invalid',now());
  end loop;
  insert into public.sweep_tenants(id,slug,name,sector) values(v_tenant,'integration-'||v_tenant,'Integration test','corporate'),(v_other,'integration-'||v_other,'Isolation test','corporate');
  insert into public.sweep_memberships(tenant_id,user_id,role) values(v_tenant,v_admin,'ORG_ADMIN'),(v_tenant,v_participant,'PARTICIPANT'),(v_tenant,v_hr,'HR_MANAGER'),(v_tenant,v_pro,'WELLBEING_PROFESSIONAL'),(v_tenant,v_officer,'SAFEGUARDING_OFFICER'),(v_tenant,v_trainer,'TRAINER_FACILITATOR'),(v_other,v_outsider,'PARTICIPANT');
  insert into public.sweep_memberships(tenant_id,user_id,role) values(v_other,v_hr,'ORG_ADMIN');
  insert into public.sweep_profiles(id,full_name,adult_confirmed) values(v_participant,'Integration participant',true);
  insert into public.sweep_cases(tenant_id,participant_id,title,description,opened_by_id,classification) values(v_tenant,v_participant,'Wellbeing test','Confidential record test',v_pro,'CLASS_D_SENSITIVE_WELLBEING'),(v_tenant,v_participant,'Safeguarding test','Restricted record test',v_officer,'CLASS_F_SAFEGUARDING');
end $$;

set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.admin'),'role','authenticated')::text,true);
do $$declare v_campaign uuid;v_resource uuid;v_support uuid;v_public_directory uuid;v_refused boolean:=false;
begin
  v_campaign:=public.sweep_publish_checkin(current_setting('sweep_test.tenant')::uuid,'Test instrument','Test only',
    '[{"id":"q1","label":"Question one","min":1,"max":5},{"id":"q2","label":"Question two","min":1,"max":5}]',
    '[{"questionId":"q1","domainId":"energy","minScaleVal":1,"maxScaleVal":5},{"questionId":"q2","domainId":"energy","minScaleVal":1,"maxScaleVal":5,"reverseScore":true}]',now()+interval '1 day');
  perform set_config('sweep_test.campaign',v_campaign::text,true);
  v_refused:=false;
  begin
    insert into public.sweep_knowledge_resources(tenant_id,title,url,excerpt,tags,approved_by)
      values(current_setting('sweep_test.tenant')::uuid,'Incomplete source','https://example.invalid/incomplete','Synthetic source content for a database constraint check.','sleep',auth.uid());
  exception when check_violation then v_refused:=true;end;
  if not v_refused then raise exception 'FAIL: incomplete guide review metadata accepted';end if;
  insert into public.sweep_knowledge_resources(tenant_id,title,url,excerpt,tags,query_variants,audience,language_code,jurisdiction_code,review_due_on,approved_by)
    values(current_setting('sweep_test.tenant')::uuid,'Reviewed sleep source','https://example.invalid/reviewed','Synthetic source content for a database constraint check.','sleep rest',array['trouble sleeping'],array['PARTICIPANT'],'en','GLOBAL',current_date+30,auth.uid()) returning id into v_resource;
  perform set_config('sweep_test.resource',v_resource::text,true);
  insert into public.sweep_support_directory(tenant_id,service_name,service_type,coverage,eligibility,operating_hours,contact_instructions,contact_url,languages,accessibility,cost_information,jurisdiction_code,source_url,last_verified_on,review_due_on)
    values(current_setting('sweep_test.tenant')::uuid,'Synthetic integration listing','INTERNAL','Integration cohort only','Test participant','Test hours','Use synthetic test route','https://example.invalid/contact',array['en'],'Test accessibility','Synthetic cost field','NG','https://example.invalid/source',current_date,current_date+30) returning id into v_support;
  perform set_config('sweep_test.support_listing',v_support::text,true);
  if exists(select 1 from public.sweep_support_public_pages where tenant_id=current_setting('sweep_test.tenant')::uuid) then
    raise exception 'FAIL: verifying a support listing automatically created a public directory';
  end if;
  if not public.sweep_set_support_listing_public(current_setting('sweep_test.tenant')::uuid, v_support, true) then
    raise exception 'FAIL: administrator could not approve public display';
  end if;
  select public_id into v_public_directory from public.sweep_support_public_pages
    where tenant_id=current_setting('sweep_test.tenant')::uuid;
  perform set_config('sweep_test.public_directory',v_public_directory::text,true);
  if exists(select 1 from public.sweep_read_public_support_directory(current_setting('sweep_test.tenant')::uuid)) or
     not exists(select 1 from public.sweep_read_public_support_directory(v_public_directory) as listing
       where service_name='Synthetic integration listing'
         and not (to_jsonb(listing) ?| array['id','tenant_id','is_active','is_public'])) then
    raise exception 'FAIL: public directory returned an unexpected projection';
  end if;
  if (select count(*) from public.sweep_cases where tenant_id=current_setting('sweep_test.tenant')::uuid)<>0 then raise exception 'FAIL: administrator sees sensitive cases';end if;
  begin perform public.sweep_manage_member(current_setting('sweep_test.tenant')::uuid,auth.uid(),'PARTICIPANT',true);exception when others then v_refused:=true;end;
  if not v_refused then raise exception 'FAIL: last administrator demoted';end if;
end $$;

do $$
declare
  v_tenant uuid := current_setting('sweep_test.tenant')::uuid;
  v_closes date;
  v_revision integer;
begin
  insert into public.sweep_rsu_pilot_drafts(tenant_id, title, opens_on, eligibility_text, privacy_notice)
    values(v_tenant, 'Synthetic RSU pilot', date '2028-02-23', 'Synthetic staff eligibility', 'Synthetic original notice')
    returning closes_on, revision into v_closes, v_revision;
  if v_closes is distinct from date '2028-03-08' or v_revision is distinct from 1 then
    raise exception 'FAIL: pilot draft closing date or first revision is wrong';
  end if;
  if public.sweep_save_rsu_pilot_review_copy(v_tenant, 1) is distinct from 'saved' then
    raise exception 'FAIL: pilot review copy save failed';
  end if;
  if not exists (select 1 from public.sweep_rsu_pilot_review_copies where tenant_id = v_tenant and revision = 1 and closes_on = v_closes) then
    raise exception 'FAIL: pilot review copy was not saved';
  end if;
  if public.sweep_save_rsu_pilot_review_copy(v_tenant, 1) is distinct from 'already_saved' then
    raise exception 'FAIL: repeated pilot review copy did not reuse the copy';
  end if;

  update public.sweep_rsu_pilot_drafts set title = 'Revised synthetic RSU pilot', description = 'Revised pilot description',
    eligibility_text = 'Revised eligibility', privacy_notice = 'Revised notice'
    where tenant_id = v_tenant and revision = 1 returning revision into v_revision;
  if v_revision is distinct from 2 then raise exception 'FAIL: pilot revision did not advance'; end if;
  if public.sweep_save_rsu_pilot_review_copy(v_tenant, 1) is distinct from 'conflict' then
    raise exception 'FAIL: stale revision accepted for review';
  end if;
  if not exists(select 1 from public.sweep_rsu_pilot_review_copies
    where tenant_id = v_tenant and revision = 1 and title = 'Synthetic RSU pilot'
      and eligibility_text = 'Synthetic staff eligibility' and privacy_notice = 'Synthetic original notice') then
    raise exception 'FAIL: draft editing changed the saved review copy';
  end if;
  update public.sweep_rsu_pilot_drafts set title = 'Stale pilot title'
    where tenant_id = v_tenant and revision = 1;
  if found then raise exception 'FAIL: stale pilot revision was updated'; end if;
  begin
    update public.sweep_rsu_pilot_drafts set revision = 100 where tenant_id = v_tenant;
    raise exception 'FAIL: the caller can set the pilot revision';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.sweep_rsu_pilot_review_copies(tenant_id, revision, title, description)
      values(v_tenant, 2, 'Unverified review copy', '');
    raise exception 'FAIL: direct review copy insertion allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.participant'),'role','authenticated')::text,true);
do $$declare v_refused boolean:=false;v_result jsonb;v_column_denied boolean:=false;
begin
  if exists(select 1 from public.sweep_rsu_pilot_drafts) then raise exception 'FAIL: participant can read pilot drafts'; end if;
  if exists(select 1 from public.sweep_rsu_pilot_review_copies) then raise exception 'FAIL: participant can read pilot review copies'; end if;
  begin
    perform public.sweep_set_support_listing_public(current_setting('sweep_test.tenant')::uuid, current_setting('sweep_test.support_listing')::uuid, true);
    raise exception 'FAIL: participant could change public support approval';
  exception when insufficient_privilege then null;
  end;
  if not exists(select 1 from public.sweep_knowledge_resources where id=current_setting('sweep_test.resource')::uuid and query_variants @> array['trouble sleeping'] and audience @> array['PARTICIPANT']) then raise exception 'FAIL: participant cannot read approved guide metadata';end if;
  begin execute 'select approved_by from public.sweep_knowledge_resources limit 1';exception when insufficient_privilege then v_column_denied:=true;end;
  if not v_column_denied then raise exception 'FAIL: participant can read internal guide reviewer identity';end if;
  update public.sweep_knowledge_resources set is_active=false where id=current_setting('sweep_test.resource')::uuid;
  if found then raise exception 'FAIL: participant withdrew guide entry';end if;
  if not exists(select 1 from public.sweep_support_directory where id=current_setting('sweep_test.support_listing')::uuid and is_active and review_due_on>=current_date) then raise exception 'FAIL: participant cannot read current verified directory listing';end if;
  begin perform public.sweep_submit_checkin(current_setting('sweep_test.campaign')::uuid,'{"q1":4,"q2":2}');exception when insufficient_privilege then v_refused:=true;end;
  if not v_refused then raise exception 'FAIL: submission without consent';end if;
  insert into public.sweep_consents(tenant_id,participant_id,category,granted,policy_version) values(current_setting('sweep_test.tenant')::uuid,auth.uid(),'CORE_ASSESSMENT',true,'integration');
  insert into public.sweep_assessment_drafts(tenant_id,campaign_id,participant_id,responses) values(current_setting('sweep_test.tenant')::uuid,current_setting('sweep_test.campaign')::uuid,auth.uid(),'{"q1":4}');
  insert into public.sweep_consents(tenant_id,participant_id,category,granted,policy_version) values(current_setting('sweep_test.tenant')::uuid,auth.uid(),'CORE_ASSESSMENT',false,'integration');
  if exists(select 1 from public.sweep_assessment_drafts) then raise exception 'FAIL: draft survived consent withdrawal';end if;
  insert into public.sweep_consents(tenant_id,participant_id,category,granted,policy_version) values(current_setting('sweep_test.tenant')::uuid,auth.uid(),'CORE_ASSESSMENT',true,'integration');
  v_refused:=false;
  begin perform public.sweep_submit_checkin(current_setting('sweep_test.campaign')::uuid,'{"q1":9,"q2":2}');exception when others then v_refused:=true;end;
  if not v_refused then raise exception 'FAIL: invalid scale accepted';end if;
  v_result:=public.sweep_submit_checkin(current_setting('sweep_test.campaign')::uuid,'{"q1":4,"q2":2}');
  if (v_result->>'score')::numeric<>80 then raise exception 'FAIL: deterministic reversed score mismatch';end if;
  if (select count(*) from public.sweep_assessment_drafts)<>0 then raise exception 'FAIL: submitted draft retained';end if;
  v_refused:=false;
  begin perform public.sweep_submit_checkin(current_setting('sweep_test.campaign')::uuid,'{"q1":4,"q2":2}');exception when unique_violation then v_refused:=true;end;
  if not v_refused then raise exception 'FAIL: duplicate submission';end if;
  v_refused:=false;
  begin perform public.sweep_invite(current_setting('sweep_test.tenant')::uuid,'intruder@example.invalid','ORG_ADMIN');exception when insufficient_privilege then v_refused:=true;end;
  if not v_refused then raise exception 'FAIL: participant created privileged invitation';end if;
  if (select count(*) from public.sweep_assessment_submissions)<>1 then raise exception 'FAIL: own result invisible';end if;
end $$;

-- Having a reviewer role in a different tenant does not permit withdrawal.
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.hr'),'role','authenticated')::text,true);
do $$begin
  if exists (select 1 from public.sweep_rsu_pilot_drafts) then raise exception 'FAIL: another tenant administrator can read a pilot draft'; end if;
  if exists (select 1 from public.sweep_rsu_pilot_review_copies) then raise exception 'FAIL: another tenant administrator can read a review copy'; end if;
  if public.sweep_set_support_listing_public(current_setting('sweep_test.other')::uuid,
    current_setting('sweep_test.support_listing')::uuid, true) then
    raise exception 'FAIL: an administrator can publish a listing from another tenant';
  end if;
  begin
    perform public.sweep_save_rsu_pilot_review_copy(current_setting('sweep_test.tenant')::uuid, 2);
    raise exception 'FAIL: another tenant administrator can save a review copy';
  exception when insufficient_privilege then null;
  end;
  update public.sweep_rsu_pilot_drafts set title='Other tenant edit'
    where tenant_id=current_setting('sweep_test.tenant')::uuid;
  if found then raise exception 'FAIL: another tenant administrator can edit a pilot draft'; end if;
  update public.sweep_knowledge_resources set is_active=false where id=current_setting('sweep_test.resource')::uuid;
  if found then raise exception 'FAIL: another tenant reviewer withdrew guide entry';end if;
end $$;

select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.pro'),'role','authenticated')::text,true);
do $$declare v_denied boolean:=false;begin
  begin
    update public.sweep_knowledge_resources set title='Unauthorized edit' where id=current_setting('sweep_test.resource')::uuid;
  exception when insufficient_privilege then v_denied:=true;end;
  if not v_denied then raise exception 'FAIL: reviewer can edit the original guide entry';end if;
  update public.sweep_knowledge_resources set is_active=false where id=current_setting('sweep_test.resource')::uuid and is_active;
  if not found then raise exception 'FAIL: reviewer could not withdraw guide entry';end if;
  update public.sweep_knowledge_resources set is_active=true where id=current_setting('sweep_test.resource')::uuid;
  if found then raise exception 'FAIL: reviewer restored withdrawn guide entry';end if;
  if not exists(select 1 from public.sweep_knowledge_resources where id=current_setting('sweep_test.resource')::uuid and title='Reviewed sleep source' and not is_active) then raise exception 'FAIL: reviewer cannot see original withdrawn entry';end if;
end $$;

select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.admin'),'role','authenticated')::text,true);
do $$begin
  update public.sweep_support_directory set is_active=false where id=current_setting('sweep_test.support_listing')::uuid;
  if exists(select 1 from public.sweep_support_directory where id=current_setting('sweep_test.support_listing')::uuid and is_active) then raise exception 'FAIL: reviewer could not withdraw a support listing';end if;
  if exists(select 1 from public.sweep_read_public_support_directory(current_setting('sweep_test.public_directory')::uuid)) then
    raise exception 'FAIL: withdrawn member listing is still public';
  end if;
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.participant'),'role','authenticated')::text,true);
do $$begin
  if exists(select 1 from public.sweep_knowledge_resources where id=current_setting('sweep_test.resource')::uuid) then raise exception 'FAIL: withdrawn guide entry is visible to participant';end if;
  if exists(select 1 from public.sweep_support_directory where id=current_setting('sweep_test.support_listing')::uuid) then raise exception 'FAIL: withdrawn support listing is visible to participant';end if;
end $$;

select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.hr'),'role','authenticated')::text,true);
do $$begin
  if exists(select 1 from public.sweep_assessment_submissions) or exists(select 1 from public.sweep_cases) then raise exception 'FAIL: HR sees sensitive records';end if;
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.outsider'),'role','authenticated')::text,true);
do $$declare v_denied boolean:=false;begin
  if exists(select 1 from public.sweep_campaigns where tenant_id=current_setting('sweep_test.tenant')::uuid) or exists(select 1 from public.sweep_assessment_submissions) then raise exception 'FAIL: cross-tenant read';end if;
  begin perform public.sweep_directory(current_setting('sweep_test.tenant')::uuid);exception when insufficient_privilege then v_denied:=true;end;
  if not v_denied then raise exception 'FAIL: cross-tenant directory visible';end if;
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.pro'),'role','authenticated')::text,true);
do $$begin if (select count(*) from public.sweep_cases where tenant_id=current_setting('sweep_test.tenant')::uuid)<>1 or exists(select 1 from public.sweep_cases where classification='CLASS_F_SAFEGUARDING') then raise exception 'FAIL: professional class boundary';end if;end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.officer'),'role','authenticated')::text,true);
do $$begin if (select count(*) from public.sweep_cases where tenant_id=current_setting('sweep_test.tenant')::uuid)<>1 or exists(select 1 from public.sweep_cases where classification='CLASS_D_SENSITIVE_WELLBEING') then raise exception 'FAIL: safeguarding class boundary';end if;end $$;

select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.admin'),'role','authenticated')::text,true);
do $$declare v_session uuid;begin
  perform public.sweep_session_command(current_setting('sweep_test.tenant')::uuid,'CREATE',jsonb_build_object('title','Reviewed integration session','materials','Reviewed session notes','facilitatorId',current_setting('sweep_test.trainer'),'scheduledAt',now()+interval '1 day'));
  select id into v_session from public.sweep_delivery_sessions where tenant_id=current_setting('sweep_test.tenant')::uuid;
  perform set_config('sweep_test.session',v_session::text,true);
  perform public.sweep_session_command(current_setting('sweep_test.tenant')::uuid,'ENROLL',jsonb_build_object('sessionId',v_session,'participantId',current_setting('sweep_test.participant')));
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.trainer'),'role','authenticated')::text,true);
do $$declare v_denied boolean:=false;begin
  if exists(select 1 from public.sweep_delivery_sessions) or exists(select 1 from public.sweep_session_roster(current_setting('sweep_test.tenant')::uuid)) then raise exception 'FAIL: unapproved trainer materials visible';end if;
  begin perform public.sweep_session_command(current_setting('sweep_test.tenant')::uuid,'APPROVE',jsonb_build_object('sessionId',current_setting('sweep_test.session')));exception when insufficient_privilege then v_denied:=true;end;
  if not v_denied then raise exception 'FAIL: trainer approved own session';end if;
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.admin'),'role','authenticated')::text,true);
select public.sweep_session_command(current_setting('sweep_test.tenant')::uuid,'APPROVE',jsonb_build_object('sessionId',current_setting('sweep_test.session')));
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.trainer'),'role','authenticated')::text,true);
do $$begin
  if (select count(*) from public.sweep_session_roster(current_setting('sweep_test.tenant')::uuid))<>1 then raise exception 'FAIL: assigned roster missing';end if;
  if exists(select 1 from public.sweep_assessment_submissions) or exists(select 1 from public.sweep_cases) then raise exception 'FAIL: trainer sees sensitive wellbeing';end if;
  perform public.sweep_session_command(current_setting('sweep_test.tenant')::uuid,'ATTENDANCE',jsonb_build_object('sessionId',current_setting('sweep_test.session'),'participantId',current_setting('sweep_test.participant'),'attended',true));
  perform public.sweep_session_command(current_setting('sweep_test.tenant')::uuid,'COMPLETE',jsonb_build_object('sessionId',current_setting('sweep_test.session')));
end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.participant'),'role','authenticated')::text,true);
do $$begin if (select count(*) from public.sweep_delivery_sessions)<>1 then raise exception 'FAIL: enrolled participant session missing';end if;end $$;

-- An invitation is accepted only by its verified recipient; existing roles do
-- not change even when a later invitation or user-editable metadata says admin.
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.admin'),'role','authenticated')::text,true);
select public.sweep_invite(current_setting('sweep_test.tenant')::uuid,current_setting('sweep_test.outsider')||'@example.invalid','PARTICIPANT');
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.hr'),'role','authenticated','user_metadata',jsonb_build_object('role','ORG_ADMIN'))::text,true);
do $$begin if public.sweep_accept_invitations()<>0 then raise exception 'FAIL: another email accepted invitation';end if;end $$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('sweep_test.outsider'),'role','authenticated','user_metadata',jsonb_build_object('role','ORG_ADMIN'))::text,true);
do $$begin
  if public.sweep_accept_invitations()<>1 then raise exception 'FAIL: verified invitee could not accept';end if;
  if public.sweep_accept_invitations()<>0 then raise exception 'FAIL: invitation replay';end if;
  if private.sweep_has_role(current_setting('sweep_test.tenant')::uuid,array['ORG_ADMIN']) then raise exception 'FAIL: metadata granted administrator';end if;
end $$;

reset role;
do $$declare v_blocked boolean:=false;begin
  if has_schema_privilege('anon','private','usage') or
     has_table_privilege('anon','public.sweep_support_directory','select') or
     has_table_privilege('anon','public.sweep_support_public_approvals','select') or
     not has_function_privilege('anon','public.sweep_read_public_support_directory(uuid)','execute') then
    raise exception 'FAIL: public directory read privileges are not confined to the projection';
  end if;
  if not exists(select 1 from public.sweep_audit_events where action='SUPPORT_PUBLIC_APPROVED' and resource_id=current_setting('sweep_test.support_listing')) then
    raise exception 'FAIL: missing public support approval audit event';
  end if;
  if has_table_privilege('anon', 'public.sweep_rsu_pilot_drafts', 'select') then raise exception 'FAIL: anonymous callers have access to pilot drafts'; end if;
  if has_table_privilege('anon', 'public.sweep_rsu_pilot_review_copies', 'select') or
     has_function_privilege('anon', 'public.sweep_save_rsu_pilot_review_copy(uuid, integer)', 'execute') then
    raise exception 'FAIL: anonymous callers have access to pilot review copies';
  end if;
  if (select count(*) from public.sweep_audit_events
    where tenant_id = current_setting('sweep_test.tenant')::uuid
    and actor_id = current_setting('sweep_test.admin')::uuid
    and action = 'RSU_PILOT_REVIEW_COPY_SAVED' and details = '{"revision":1}'::jsonb) <> 1 then
    raise exception 'FAIL: missing or duplicate pilot review audit entry';
  end if;
  begin
    update public.sweep_rsu_pilot_review_copies set title = 'Unapproved rewrite'
      where tenant_id = current_setting('sweep_test.tenant')::uuid;
    raise exception 'FAIL: pilot review copy can be rewritten';
  exception when sqlstate '55000' then null;
  end;
  if (select count(*) from public.sweep_audit_events
    where tenant_id = current_setting('sweep_test.tenant')::uuid
    and actor_id = current_setting('sweep_test.admin')::uuid
    and action = 'RSU_PILOT_DRAFT_SAVED' and resource_type = 'rsu_pilot_draft'
    and details in ('{"revision":1}'::jsonb, '{"revision":2}'::jsonb)) <> 2 then
    raise exception 'FAIL: missing pilot draft revision audit records';
  end if;
  if (select count(*) from public.sweep_audit_events where tenant_id=current_setting('sweep_test.tenant')::uuid and actor_id=current_setting('sweep_test.pro')::uuid and action='GUIDE_RESOURCE_WITHDRAWN' and resource_type='knowledge_resource' and resource_id=current_setting('sweep_test.resource'))<>1 then raise exception 'FAIL: expected exactly one guide withdrawal audit event';end if;
  if not exists(select 1 from public.sweep_audit_events where action='SUPPORT_DIRECTORY_WITHDRAWN' and resource_type='support_directory' and resource_id=current_setting('sweep_test.support_listing')) then raise exception 'FAIL: support listing withdrawal audit missing';end if;
  begin update public.sweep_assessment_submissions set responses='{}' where campaign_id=current_setting('sweep_test.campaign')::uuid;exception when sqlstate '55000' then v_blocked:=true;end;
  if not v_blocked then raise exception 'FAIL: submitted answers mutable';end if;
  if not exists(select 1 from public.sweep_audit_events where resource_type='assessment_submission' and tenant_id=current_setting('sweep_test.tenant')::uuid) then raise exception 'FAIL: submission audit missing';end if;
end $$;

-- Candidate artifacts are fixed, tenant-bound aggregates, available only to assigned reviewers.
do $$
declare
  v_tenant uuid := current_setting('sweep_test.tenant')::uuid;
  v_snapshot uuid := gen_random_uuid();
  v_campaign uuid := gen_random_uuid();
  v_body jsonb := '{"submissionCounts":[{"scope":"rsu","validSubmissions":75},{"scope":"faculty","facultyCode":"test-faculty","validSubmissions":null}],"metricCounts":[{"metricCode":"exposure","cells":[{"scope":"rsu","validSubmissions":60},{"scope":"faculty","facultyCode":"test-faculty","validSubmissions":null}]}],"metricDistributions":[{"metricCode":"exposure","categoryCodes":["yes","no"],"cells":[{"scope":"rsu","counts":[30,30]},{"scope":"faculty","facultyCode":"test-faculty","counts":null}]}]}'::jsonb;
  v_invalid jsonb;
begin
  perform set_config('sweep_test.rsu_candidate', v_snapshot::text, true);
  if private.sweep_save_rsu_report_candidate(v_tenant, v_snapshot, 1, v_campaign, 'notice-1', 'instrument-2', 'policy-3', v_body) is distinct from 'saved' then
    raise exception 'FAIL: report candidate unavailable';
  end if;
  if private.sweep_save_rsu_report_candidate(v_tenant, v_snapshot, 1, v_campaign, 'notice-1', 'instrument-2', 'policy-3', v_body) is distinct from 'already_saved' then
    raise exception 'FAIL: report candidate retry failed';
  end if;
  if private.sweep_save_rsu_report_candidate(v_tenant, v_snapshot, 1, v_campaign, 'notice-1', 'instrument-2', 'policy-4', v_body) is distinct from 'conflict' then
    raise exception 'FAIL: report candidate permitted a conflicting retry';
  end if;
  if (select count(*) from private.sweep_rsu_report_candidates where tenant_id = v_tenant and id = v_snapshot) <> 1 then
    raise exception 'FAIL: expected one report candidate';
  end if;
  for v_invalid in select unnest(array[
    v_body || '{"answers":[]}'::jsonb,
    jsonb_set(v_body, '{submissionCounts,0,validSubmissions}', '14'),
    jsonb_set(v_body, '{metricCounts,0,cells,1,validSubmissions}', '15'),
    jsonb_set(v_body, '{metricDistributions,0,cells,0,counts}', '[20,30]'),
    jsonb_set(v_body, '{metricDistributions,0,cells,1}', '{"scope":"faculty","facultyCode":"other-faculty","counts":null}'),
    jsonb_set(v_body, '{submissionCounts,0,participantId}', '"unexpected"')
  ]) loop
    begin
      perform private.sweep_save_rsu_report_candidate(v_tenant, gen_random_uuid(), 1, v_campaign, 'notice-1', 'instrument-2', 'policy-3', v_invalid);
      raise exception 'FAIL: unsuitable candidate body saved';
    exception when check_violation then null;
    end;
  end loop;
  begin
    update private.sweep_rsu_report_candidates set policy_version = 'rewrite' where tenant_id = v_tenant and id = v_snapshot;
    raise exception 'FAIL: saved report candidate can be rewritten';
  exception when sqlstate '55000' then null;
  end;
  insert into private.sweep_rsu_report_reviewers(tenant_id, user_id) values
    (v_tenant, current_setting('sweep_test.pro')::uuid),
    (current_setting('sweep_test.other')::uuid, current_setting('sweep_test.hr')::uuid);
  if has_function_privilege('anon', 'public.sweep_read_rsu_report_candidate(uuid,uuid)', 'execute')
    or has_function_privilege('authenticated', 'private.sweep_save_rsu_report_candidate(uuid,uuid,integer,uuid,text,text,text,jsonb)', 'execute')
    or has_table_privilege('authenticated', 'private.sweep_rsu_report_candidates', 'select')
    or has_table_privilege('authenticated', 'private.sweep_rsu_report_reviewers', 'insert') then
    raise exception 'FAIL: report privileges bypass the review API';
  end if;
end $$;

set local role authenticated;
do $$
declare
  v_actor text;
  v_tenant uuid := current_setting('sweep_test.tenant')::uuid;
  v_snapshot uuid := current_setting('sweep_test.rsu_candidate')::uuid;
  v_copy jsonb;
begin
  foreach v_actor in array array[current_setting('sweep_test.admin'),current_setting('sweep_test.hr')] loop
    perform set_config('request.jwt.claims', jsonb_build_object('sub',v_actor,'role','authenticated')::text, true);
    if public.sweep_read_rsu_report_candidate(v_tenant, v_snapshot) is not null then
      raise exception 'FAIL: unassigned administrator or reviewer from another organization can read';
    end if;
  end loop;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.pro'),'role','authenticated')::text, true);
  v_copy := public.sweep_read_rsu_report_candidate(v_tenant, v_snapshot);
  if (v_copy ->> 'status') is distinct from 'REQUIRES_DISCLOSURE_REVIEW'
    or (v_copy ->> 'snapshotId') is distinct from v_snapshot::text
    or (v_copy #> '{body,metricDistributions,0,cells,0,counts}') is distinct from '[30,30]'::jsonb
    or (v_copy #> '{body,submissionCounts,1,validSubmissions}') is distinct from 'null'::jsonb then
    raise exception 'FAIL: assigned reviewer cannot read the exact candidate and its hidden cells';
  end if;
end $$;

reset role;
update private.sweep_rsu_report_reviewers set review_role = 'PRIVACY_LEAD'
  where tenant_id = current_setting('sweep_test.tenant')::uuid and user_id = current_setting('sweep_test.pro')::uuid;
insert into private.sweep_rsu_report_reviewers(tenant_id, user_id, review_role) values
  (current_setting('sweep_test.tenant')::uuid, current_setting('sweep_test.admin')::uuid, 'METHODS_REVIEWER');

set local role authenticated;
do $$
declare
  v_tenant uuid := current_setting('sweep_test.tenant')::uuid;
  v_snapshot uuid := current_setting('sweep_test.rsu_candidate')::uuid;
  v_status jsonb;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.hr'),'role','authenticated')::text,true);
  if public.sweep_rsu_disclosure_status(v_tenant, v_snapshot) is not null
    or public.sweep_record_rsu_disclosure_decision(v_tenant, v_snapshot, 'PRIVACY_LEAD', 'APPROVE') is distinct from 'unavailable' then
    raise exception 'FAIL: other organization sees or records a disclosure decision';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.pro'),'role','authenticated')::text,true);
  if public.sweep_record_rsu_disclosure_decision(v_tenant, v_snapshot, 'METHODS_REVIEWER', 'APPROVE') is distinct from 'unavailable' then
    raise exception 'FAIL: privacy lead impersonated methods reviewer';
  end if;
  if public.sweep_record_rsu_disclosure_decision(v_tenant, v_snapshot, 'PRIVACY_LEAD', 'APPROVE') is distinct from 'recorded' then
    raise exception 'FAIL: privacy decision unavailable';
  end if;
  if public.sweep_record_rsu_disclosure_decision(v_tenant, v_snapshot, 'PRIVACY_LEAD', 'APPROVE') is distinct from 'already_recorded' then
    raise exception 'FAIL: identical review decision retry failed';
  end if;
  if public.sweep_record_rsu_disclosure_decision(v_tenant, v_snapshot, 'PRIVACY_LEAD', 'REQUEST_CHANGES') is distinct from 'conflict' then
    raise exception 'FAIL: a conflicting decision replaced the original';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.admin'),'role','authenticated')::text,true);
  if public.sweep_record_rsu_disclosure_decision(v_tenant, v_snapshot, 'METHODS_REVIEWER', 'REQUEST_CHANGES') is distinct from 'recorded' then
    raise exception 'FAIL: methods decision unavailable';
  end if;
  v_status := public.sweep_rsu_disclosure_status(v_tenant, v_snapshot);
  if v_status is distinct from '{"reviewRole":"METHODS_REVIEWER","privacyDecision":"APPROVE","methodsDecision":"REQUEST_CHANGES","hasDecided":true}'::jsonb then
    raise exception 'FAIL: status does not preserve both independent decisions';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.pro'),'role','authenticated')::text,true);
end $$;

reset role;
insert into private.sweep_rsu_report_reviewers(tenant_id, user_id, review_role) values
  (current_setting('sweep_test.tenant')::uuid, current_setting('sweep_test.officer')::uuid, 'VICE_CHANCELLOR');
do $$
declare v_new uuid := gen_random_uuid();
begin
  insert into private.sweep_rsu_report_candidates
    (tenant_id, id, review_revision, campaign_id, notice_version, questionnaire_version, policy_version, body)
  select tenant_id, v_new, review_revision, campaign_id, notice_version, questionnaire_version, policy_version, body
    from private.sweep_rsu_report_candidates
    where tenant_id = current_setting('sweep_test.tenant')::uuid and id = current_setting('sweep_test.rsu_candidate')::uuid;
  perform set_config('sweep_test.rsu_sponsor_candidate', v_new::text, true);
end $$;
set local role authenticated;
do $$
declare
  v_tenant uuid := current_setting('sweep_test.tenant')::uuid;
  v_snapshot uuid := current_setting('sweep_test.rsu_sponsor_candidate')::uuid;
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.officer'),'role','authenticated')::text,true);
  if public.sweep_record_rsu_report_signoff(v_tenant, current_setting('sweep_test.rsu_candidate')::uuid) is distinct from 'disclosure_pending'
    or public.sweep_record_rsu_report_signoff(v_tenant, v_snapshot) is distinct from 'disclosure_pending' then
    raise exception 'FAIL: sponsor can sign off with rejected or missing disclosure decisions';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.pro'),'role','authenticated')::text,true);
  if public.sweep_record_rsu_disclosure_decision(v_tenant, v_snapshot, 'PRIVACY_LEAD', 'APPROVE') is distinct from 'recorded' then
    raise exception 'FAIL: privacy approval on revised candidate';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.admin'),'role','authenticated')::text,true);
  if public.sweep_record_rsu_disclosure_decision(v_tenant, v_snapshot, 'METHODS_REVIEWER', 'APPROVE') is distinct from 'recorded'
    or public.sweep_record_rsu_report_signoff(v_tenant, v_snapshot) is distinct from 'unavailable' then
    raise exception 'FAIL: methods approval or sponsor access boundary';
  end if;
end $$;

reset role;
update public.sweep_memberships set is_active = false
  where tenant_id = current_setting('sweep_test.tenant')::uuid and user_id = current_setting('sweep_test.pro')::uuid;
set local role authenticated;
do $$begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.pro'),'role','authenticated')::text,true);
  if public.sweep_read_rsu_report_candidate(current_setting('sweep_test.tenant')::uuid, current_setting('sweep_test.rsu_candidate')::uuid) is not null then
    raise exception 'FAIL: inactive reviewer can still read the candidate';
  end if;
  if public.sweep_rsu_disclosure_status(current_setting('sweep_test.tenant')::uuid, current_setting('sweep_test.rsu_candidate')::uuid) is not null
    or public.sweep_record_rsu_disclosure_decision(current_setting('sweep_test.tenant')::uuid, current_setting('sweep_test.rsu_candidate')::uuid,
      'PRIVACY_LEAD', 'APPROVE') is distinct from 'unavailable' then
    raise exception 'FAIL: inactive reviewer still has decision access';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',current_setting('sweep_test.officer'),'role','authenticated')::text,true);
  if public.sweep_record_rsu_report_signoff(current_setting('sweep_test.tenant')::uuid, current_setting('sweep_test.rsu_sponsor_candidate')::uuid)
    is distinct from 'disclosure_pending' then
    raise exception 'FAIL: a former reviewer approval satisfies sponsor sign-off';
  end if;
end $$;

reset role;
update public.sweep_memberships set is_active = true
  where tenant_id = current_setting('sweep_test.tenant')::uuid and user_id = current_setting('sweep_test.pro')::uuid;
set local role authenticated;
do $$
declare
  v_tenant uuid := current_setting('sweep_test.tenant')::uuid;
  v_snapshot uuid := current_setting('sweep_test.rsu_sponsor_candidate')::uuid;
begin
  if public.sweep_record_rsu_report_signoff(v_tenant, v_snapshot) is distinct from 'signed' then
    raise exception 'FAIL: sponsor could not approve a reviewed snapshot';
  end if;
  if public.sweep_record_rsu_report_signoff(v_tenant, v_snapshot) is distinct from 'already_signed' then
    raise exception 'FAIL: sponsor approval retry was not repeat-safe';
  end if;
  if public.sweep_rsu_sponsor_status(v_tenant, v_snapshot) ->> 'approvedAt' is null then
    raise exception 'FAIL: recorded sponsor approval not visible';
  end if;
end $$;

reset role;
do $$begin
  if (select count(*) from public.sweep_audit_events where action = 'RSU_REPORT_CANDIDATE_READ'
    and tenant_id = current_setting('sweep_test.tenant')::uuid and actor_id = current_setting('sweep_test.pro')::uuid
    and resource_id = current_setting('sweep_test.rsu_candidate') and details = '{}'::jsonb) <> 1 then
    raise exception 'FAIL: expected one candidate access audit without report data';
  end if;
  if (select count(*) from public.sweep_audit_events where action = 'RSU_DISCLOSURE_DECISION_RECORDED'
    and tenant_id = current_setting('sweep_test.tenant')::uuid
    and resource_id = current_setting('sweep_test.rsu_candidate')
    and details in ('{"reviewRole":"PRIVACY_LEAD","decision":"APPROVE"}'::jsonb,'{"reviewRole":"METHODS_REVIEWER","decision":"REQUEST_CHANGES"}'::jsonb)) <> 2 then
    raise exception 'FAIL: missing or duplicate disclosure decision audits';
  end if;
  if (select count(*) from public.sweep_audit_events where action = 'RSU_REPORT_SPONSOR_SIGNOFF'
    and tenant_id = current_setting('sweep_test.tenant')::uuid
    and actor_id = current_setting('sweep_test.officer')::uuid
    and resource_id = current_setting('sweep_test.rsu_sponsor_candidate') and details = '{}'::jsonb) <> 1 then
    raise exception 'FAIL: missing or duplicate sponsor audit';
  end if;
end $$;
rollback;
select 'PASS: consent withdrawal, scoring, duplicate rejection, role boundaries, tenant isolation, immutable results, audits, last-admin protection, trainer review/attendance and verified-email invitations' as result;
