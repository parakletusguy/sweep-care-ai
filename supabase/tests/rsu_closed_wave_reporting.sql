begin;

grant sweep_rsu_reporting_worker, sweep_rsu_manifest_preparer to current_user with set true;

insert into auth.users(id,email) values ('58d8f6d2-c2c6-44e1-a115-4cf05840a101','closed-wave-fixture@example.invalid');
insert into public.sweep_tenants(id,slug,name,sector) values
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a111','closed-wave-fixture','Closed wave fixture','training'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a112','closed-wave-other-fixture','Other closed wave fixture','training');
insert into public.sweep_rsu_pilot_drafts(tenant_id,title)
select id,'Synthetic reporting pilot' from public.sweep_tenants where slug in ('closed-wave-fixture','closed-wave-other-fixture');

create temporary table closed_wave_fixture on commit drop as
select label, tenant_id::uuid, draft_id::uuid, campaign_id::uuid, snapshot_id::uuid, revision,
  today + end_offset - 14 as opens_on, today + end_offset as closes_on, today + deletion_offset as delete_on,
  today, pilot_notice
from (values
  ('closed','58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a121','58d8f6d2-c2c6-44e1-a115-4cf05840a131','58d8f6d2-c2c6-44e1-a115-4cf05840a141',1,0,7,'Synthetic approved notice'),
  ('open','58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a122','58d8f6d2-c2c6-44e1-a115-4cf05840a132','58d8f6d2-c2c6-44e1-a115-4cf05840a142',2,1,12,'Synthetic approved notice'),
  ('due','58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a123','58d8f6d2-c2c6-44e1-a115-4cf05840a133','58d8f6d2-c2c6-44e1-a115-4cf05840a143',3,-4,0,'Synthetic approved notice'),
  ('notice mismatch','58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a124','58d8f6d2-c2c6-44e1-a115-4cf05840a134','58d8f6d2-c2c6-44e1-a115-4cf05840a144',4,-2,7,'Different synthetic notice'),
  ('other tenant','58d8f6d2-c2c6-44e1-a115-4cf05840a112','58d8f6d2-c2c6-44e1-a115-4cf05840a125','58d8f6d2-c2c6-44e1-a115-4cf05840a135','58d8f6d2-c2c6-44e1-a115-4cf05840a145',1,-2,7,'Synthetic approved notice'),
  ('extra day','58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a127','58d8f6d2-c2c6-44e1-a115-4cf05840a137','58d8f6d2-c2c6-44e1-a115-4cf05840a147',5,-2,7,'Synthetic approved notice')
) as waves(label,tenant_id,draft_id,campaign_id,snapshot_id,revision,end_offset,deletion_offset,pilot_notice)
cross join lateral (select (statement_timestamp() at time zone 'Africa/Lagos')::date as today) as instant;

insert into public.sweep_rsu_pilot_review_copies(tenant_id,revision,title,description,opens_on,closes_on,privacy_notice)
select tenant_id,revision,'Synthetic review copy','',opens_on,closes_on,pilot_notice from closed_wave_fixture;
insert into public.sweep_host_campaign_drafts(tenant_id,id,created_by,scenario,title,audience_label,privacy_mode,opens_on,closes_on)
select tenant_id,draft_id,'58d8f6d2-c2c6-44e1-a115-4cf05840a101','training','Synthetic reporting wave','Synthetic group',
  'anonymous',opens_on,case when label = 'extra day' then closes_on else closes_on - 1 end from closed_wave_fixture;
insert into public.sweep_host_campaign_review_copies(tenant_id,draft_id,revision,scenario,title,audience_label,privacy_mode,opens_on,closes_on)
select host.tenant_id,host.id,1,host.scenario,host.title,host.audience_label,host.privacy_mode,host.opens_on,host.closes_on
from public.sweep_host_campaign_drafts as host join closed_wave_fixture as fixture on fixture.tenant_id=host.tenant_id and fixture.draft_id=host.id;
insert into private.sweep_host_publication_submissions(tenant_id,draft_id,revision,privacy_notice,submitted_by)
select tenant_id,draft_id,1,'Synthetic approved notice','58d8f6d2-c2c6-44e1-a115-4cf05840a101' from closed_wave_fixture;
insert into private.sweep_host_publication_decisions(tenant_id,draft_id,revision,decision,decided_by)
select tenant_id,draft_id,1,'approved','58d8f6d2-c2c6-44e1-a115-4cf05840a101' from closed_wave_fixture;
insert into private.sweep_host_collection_clearances(tenant_id,draft_id,revision,answer_delete_on)
select tenant_id,draft_id,1,delete_on from closed_wave_fixture;
insert into private.sweep_host_collections(tenant_id,draft_id,revision,reference,published_by,published_at)
select tenant_id,draft_id,1,campaign_id,'58d8f6d2-c2c6-44e1-a115-4cf05840a101',
  (opens_on+1)::timestamp at time zone 'Africa/Lagos' from closed_wave_fixture;

insert into public.sweep_assessments(tenant_id,title,status,created_by_id)
select distinct tenant_id,'Synthetic reporting instrument','PUBLISHED','58d8f6d2-c2c6-44e1-a115-4cf05840a101'::uuid from closed_wave_fixture;
insert into public.sweep_assessment_versions(tenant_id,assessment_id,version,definition,scoring_rules,published_at,created_by_id)
select tenant_id,id,1,'{"anonymousQuestionnaire":{"items":[
  {"code":"pulse","optionCodes":["first","second"],"maxSelections":1,"required":true,"allowedNonAnswers":[]},
  {"code":"rsu-faculty","optionCodes":["large","small"],"maxSelections":1,"required":true,"allowedNonAnswers":[]},
  {"code":"rsu-dept-small","optionCodes":["shared","unused"],"maxSelections":1,"required":false,"allowedNonAnswers":["skipped"],"when":{"itemCode":"rsu-faculty","anyOf":["small"]}}
],"presentation":{"language":"en","items":[
  {"code":"pulse","prompt":"Synthetic question","options":[{"code":"first","label":"First"},{"code":"second","label":"Second"}]},
  {"code":"rsu-faculty","prompt":"Synthetic faculty","options":[{"code":"large","label":"Large Faculty"},{"code":"small","label":"Small Faculty"}]},
  {"code":"rsu-dept-small","prompt":"Synthetic department","options":[{"code":"shared","label":"Department of Practice"},{"code":"unused","label":"Unreported Department"}]}
],"feedback":{"method":"complete-sum-v1","measure":"Synthetic scale","multiplier":2,
  "items":[{"code":"pulse","options":[{"code":"first","points":0},{"code":"second","points":10}]}],
  "interpretation":"Synthetic interpretation","nextStep":"Synthetic next step"}}},
  "rsuStaffInstrument":{"classificationReview":"synthetic-classification-v1"}}','{}',now(),'58d8f6d2-c2c6-44e1-a115-4cf05840a101'
from public.sweep_assessments where title='Synthetic reporting instrument';
insert into private.sweep_host_tool_approvals(tenant_id,version_id,scenario,label,purpose,interpretation_limits,estimated_seconds,approved_by,instrument_digest)
select tenant_id,id,'training','Fixture reporting instrument','Synthetic purpose','Synthetic limits',60,
  '58d8f6d2-c2c6-44e1-a115-4cf05840a101',private.sweep_host_instrument_digest(definition,scoring_rules)
from public.sweep_assessment_versions where created_by_id='58d8f6d2-c2c6-44e1-a115-4cf05840a101';
insert into private.sweep_host_review_tool_bindings(tenant_id,draft_id,revision,approval_id)
select fixture.tenant_id,fixture.draft_id,1,approval.id from closed_wave_fixture as fixture
join private.sweep_host_tool_approvals as approval on approval.tenant_id=fixture.tenant_id;

insert into private.sweep_rsu_closed_wave_sources(tenant_id,snapshot_id,campaign_id,review_revision,population_version,policy)
select tenant_id,snapshot_id,campaign_id,revision,'fixture-population-v1','{
  "version":"fixture-report-v1","minimumValidSubmissions":15,
  "faculties":[{"code":"large","departmentCodes":[]},{"code":"small","departmentCodes":["shared","unused"]}],
  "classificationItems":{"faculty":"rsu-faculty","departmentByFaculty":[{"facultyCode":"small","itemCode":"rsu-dept-small"}]},
  "metrics":[{"code":"pulse","allOf":[{"itemCode":"pulse"}],"distribution":{"itemCode":"pulse","categories":[
    {"code":"first","optionCodes":["first"]},{"code":"second","optionCodes":["second"]}
  ]}}]
}' from closed_wave_fixture;
insert into private.sweep_rsu_closed_wave_sources(tenant_id,snapshot_id,campaign_id,review_revision,population_version,policy)
select tenant_id,'58d8f6d2-c2c6-44e1-a115-4cf05840a146',campaign_id,revision,'fixture-population-v1','{
  "version":"fixture-score-report-v1","minimumValidSubmissions":15,
  "faculties":[{"code":"large","departmentCodes":[]},{"code":"small","departmentCodes":[]}],
  "classificationItems":{"faculty":"rsu-faculty"},"metrics":[],
  "scoreDistribution":{"code":"synthetic-score","ranges":[{"minimum":0,"maximum":9},{"minimum":10,"maximum":20}]}
}' from closed_wave_fixture where label = 'closed';
insert into private.sweep_rsu_report_worker_tenants(worker_login,tenant_id)
values (session_user,'58d8f6d2-c2c6-44e1-a115-4cf05840a111');
insert into private.sweep_host_collection_answers(tenant_id,campaign_id,submitted_on,payload)
select fixture.tenant_id,fixture.campaign_id,fixture.opens_on+2,jsonb_build_array(
  jsonb_build_object('itemCode','pulse','response',jsonb_build_object('status','answered','optionCodes',jsonb_build_array(
    case when answer.seq <= 15 then 'first' else 'second' end))),
  jsonb_build_object('itemCode','rsu-faculty','response',jsonb_build_object('status','answered','optionCodes',jsonb_build_array(
    case when answer.seq = 31 then 'small' else 'large' end)))
) || case when answer.seq = 31 then '[{"itemCode":"rsu-dept-small","response":{"status":"answered","optionCodes":["shared"]}}]'::jsonb else '[]'::jsonb end
from closed_wave_fixture as fixture cross join generate_series(1,31) as answer(seq)
where fixture.label in ('closed','other tenant');

-- Stop here to use the same fixtures in the isolated command-line rehearsal.
set local role sweep_rsu_reporting_worker;
do $$
declare
  t uuid := '58d8f6d2-c2c6-44e1-a115-4cf05840a111';
  snapshot uuid := '58d8f6d2-c2c6-44e1-a115-4cf05840a141';
  campaign uuid := '58d8f6d2-c2c6-44e1-a115-4cf05840a131';
  source jsonb := private.sweep_load_rsu_closed_wave_source(t,snapshot);
  notice text := source #>> '{wave,questionnaire,noticeVersion}';
  instrument text := source #>> '{wave,questionnaire,questionnaireVersion}';
  body jsonb := '{
    "submissionCounts":[{"scope":"rsu","validSubmissions":31},{"scope":"faculty","facultyCode":"small","validSubmissions":null},
      {"scope":"department","facultyCode":"small","departmentCode":"shared","validSubmissions":null}],
    "metricCounts":[{"metricCode":"pulse","cells":[{"scope":"rsu","validSubmissions":31},{"scope":"faculty","facultyCode":"small","validSubmissions":null},
      {"scope":"department","facultyCode":"small","departmentCode":"shared","validSubmissions":null}]}],
    "metricDistributions":[{"metricCode":"pulse","categoryCodes":["first","second"],
      "cells":[{"scope":"rsu","counts":[15,16]},{"scope":"faculty","facultyCode":"small","counts":null},
        {"scope":"department","facultyCode":"small","departmentCode":"shared","counts":null}]}]
  }';
begin
  if source #>> '{wave,campaignId}' is distinct from campaign::text
    or source #>> '{wave,state}' is distinct from 'closed'
    or jsonb_array_length(source -> 'answers') is distinct from 31
    or jsonb_typeof(source -> 'answers' -> 0) is distinct from 'array'
    or source #> '{wave,scoreConfiguration}' is not null
    or source - array['wave','policy','answers'] <> '{}'::jsonb then raise exception 'The worker loaded the wrong source'; end if;
  if private.sweep_load_rsu_closed_wave_source(t,'58d8f6d2-c2c6-44e1-a115-4cf05840a146')
    #>> '{wave,scoreConfiguration,items,0,options,1,points}' is distinct from '10' then
    raise exception 'The worker did not load the exact bound scale for the reviewed distribution';
  end if;
  if private.sweep_load_rsu_closed_wave_source(t,'58d8f6d2-c2c6-44e1-a115-4cf05840a142') is not null
    or private.sweep_load_rsu_closed_wave_source(t,'58d8f6d2-c2c6-44e1-a115-4cf05840a143') is not null
    or private.sweep_load_rsu_closed_wave_source(t,'58d8f6d2-c2c6-44e1-a115-4cf05840a144') is not null
    or private.sweep_load_rsu_closed_wave_source('58d8f6d2-c2c6-44e1-a115-4cf05840a112','58d8f6d2-c2c6-44e1-a115-4cf05840a145') is not null then
    raise exception 'The worker read an open, expired, mismatched or unauthorized source';
  end if;
  if private.sweep_load_rsu_closed_wave_source(t,'58d8f6d2-c2c6-44e1-a115-4cf05840a147') is not null then
    raise exception 'The worker accepted a host window running through the exclusive RSU closing date';
  end if;
  if private.sweep_save_rsu_closed_wave_candidate(t,snapshot,1,campaign,notice,instrument,'different-policy',body) is distinct from 'conflict'
    or private.sweep_save_rsu_closed_wave_candidate(t,snapshot,1,campaign,notice,instrument,'fixture-report-v1',body) is distinct from 'saved'
    or private.sweep_save_rsu_closed_wave_candidate(t,snapshot,1,campaign,notice,instrument,'fixture-report-v1',body) is distinct from 'already_saved' then
    raise exception 'The worker did not enforce policy identity or idempotent writes';
  end if;
end;
$$;
reset role;

do $$
declare
  reader text := 'private.sweep_load_rsu_closed_wave_source(uuid,uuid)';
  writer text := 'private.sweep_save_rsu_closed_wave_candidate(uuid,uuid,integer,uuid,text,text,text,jsonb)';
begin
  if has_function_privilege('anon',reader,'execute') or has_function_privilege('authenticated',reader,'execute')
    or has_function_privilege('service_role',reader,'execute') or has_function_privilege('sweep_survey_intake',reader,'execute')
    or has_function_privilege('authenticated',writer,'execute')
    or has_function_privilege('authenticated','private.sweep_rsu_report_group_labels(uuid,uuid,text,jsonb)','execute')
    or has_function_privilege('anon','private.sweep_rsu_report_group_labels(uuid,uuid,text,jsonb)','execute')
    or has_function_privilege('sweep_rsu_reporting_worker','private.sweep_save_rsu_report_candidate(uuid,uuid,integer,uuid,text,text,text,jsonb)','execute')
    or has_table_privilege('sweep_rsu_reporting_worker','private.sweep_host_collection_answers','select') then
    raise exception 'A reporting role can bypass the constrained workflow';
  end if;
  if not exists (
    select 1 from private.sweep_rsu_report_wave_provenance as provenance
    join closed_wave_fixture as wave using (tenant_id,snapshot_id)
    where wave.label='closed' and provenance.opened_on=wave.opens_on+1 and provenance.closed_on=wave.closes_on-1
      and provenance.population_version='fixture-population-v1'
  ) then raise exception 'The snapshot did not record the actual collection dates'; end if;
  if (select count(*) from public.sweep_audit_events where action='RSU_CLOSED_WAVE_CANDIDATE_SAVED'
    and resource_id='58d8f6d2-c2c6-44e1-a115-4cf05840a141' and details=jsonb_build_object('workerLogin',session_user)) <> 1 then
    raise exception 'The candidate write created the wrong audit evidence';
  end if;
end;
$$;

insert into auth.users(id,email) values
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a102','closed-wave-foreign-reader@example.invalid'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a103','closed-wave-privacy@example.invalid'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a104','closed-wave-methods@example.invalid');
insert into public.sweep_memberships(tenant_id,user_id,role) values
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a101','ORG_ADMIN'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a112','58d8f6d2-c2c6-44e1-a115-4cf05840a102','ORG_ADMIN'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a103','WELLBEING_PROFESSIONAL'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a104','ORG_ADMIN');
insert into private.sweep_rsu_report_reviewers(tenant_id,user_id,review_role)
values ('58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a101','VICE_CHANCELLOR'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a103','PRIVACY_LEAD'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a104','METHODS_REVIEWER');

insert into private.sweep_rsu_release_manifest_plans(tenant_id,manifest_id,snapshot_id,delegate_login,expires_at,audience,findings)
select '58d8f6d2-c2c6-44e1-a115-4cf05840a111', proposal.manifest_id::uuid,'58d8f6d2-c2c6-44e1-a115-4cf05840a141',
  case when proposal.assigned then session_user else 'different_delegate'::name end, now()+interval '2 days',
  jsonb_build_object(proposal.reader,true),
  jsonb_build_array(jsonb_build_object('findingCode','fixture','metricCode','pulse','categoryCode','first',
    'scope',proposal.scope::jsonb,'groupLabel','Synthetic group','evidence','Synthetic evidence','methodNote','Synthetic method'))
from (values
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a151',true,'58d8f6d2-c2c6-44e1-a115-4cf05840a101','{"scope":"rsu"}'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a152',true,'58d8f6d2-c2c6-44e1-a115-4cf05840a102','{"scope":"rsu"}'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a153',true,'58d8f6d2-c2c6-44e1-a115-4cf05840a101','{"scope":"faculty","facultyCode":"small"}'),
  ('58d8f6d2-c2c6-44e1-a115-4cf05840a154',false,'58d8f6d2-c2c6-44e1-a115-4cf05840a101','{"scope":"rsu"}')
) as proposal(manifest_id,assigned,reader,scope);

set local role sweep_rsu_manifest_preparer;
do $$
begin
  if private.sweep_prepare_rsu_release_manifest('58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a151')
    is distinct from 'signoff_pending' then raise exception 'A manifest could be prepared without sign-off'; end if;
end;
$$;
reset role;
insert into private.sweep_rsu_report_signoffs(tenant_id,snapshot_id,sponsor_id)
values ('58d8f6d2-c2c6-44e1-a115-4cf05840a111','58d8f6d2-c2c6-44e1-a115-4cf05840a141','58d8f6d2-c2c6-44e1-a115-4cf05840a101');

set local role sweep_rsu_manifest_preparer;
do $$
declare
  t uuid := '58d8f6d2-c2c6-44e1-a115-4cf05840a111';
  manifest uuid := '58d8f6d2-c2c6-44e1-a115-4cf05840a151';
begin
  if private.sweep_prepare_rsu_release_manifest(t, '58d8f6d2-c2c6-44e1-a115-4cf05840a152') is distinct from 'invalid_audience'
    or private.sweep_prepare_rsu_release_manifest(t, '58d8f6d2-c2c6-44e1-a115-4cf05840a153') is distinct from 'invalid_findings'
    or private.sweep_prepare_rsu_release_manifest(t, '58d8f6d2-c2c6-44e1-a115-4cf05840a154') is distinct from 'unavailable'
    or private.sweep_prepare_rsu_release_manifest(t,manifest) is distinct from 'prepared'
    or private.sweep_prepare_rsu_release_manifest(t,manifest) is distinct from 'already_prepared' then
    raise exception 'Manifest preparation did not enforce scope or stable retries';
  end if;
end;
$$;
reset role;
do $$
declare
  preparer text := 'private.sweep_prepare_rsu_release_manifest(uuid,uuid)';
begin
  if has_function_privilege('authenticated',preparer,'execute') or has_function_privilege('sweep_rsu_reporting_worker',preparer,'execute')
    or has_function_privilege('sweep_rsu_manifest_preparer','private.sweep_load_rsu_closed_wave_source(uuid,uuid)','execute') then
    raise exception 'Manifest preparation grants exceeded their purpose';
  end if;
  if not exists (select 1 from private.sweep_rsu_release_manifests as manifest
    join private.sweep_rsu_report_wave_provenance as wave using (tenant_id,snapshot_id)
    where manifest.id='58d8f6d2-c2c6-44e1-a115-4cf05840a151' and manifest.opened_on=wave.opened_on
      and manifest.closed_on=wave.closed_on and manifest.population_version=wave.population_version)
    or exists (select 1 from private.sweep_rsu_report_distributions where tenant_id='58d8f6d2-c2c6-44e1-a115-4cf05840a111')
    or (select count(*) from public.sweep_audit_events where action='RSU_RELEASE_MANIFEST_PREPARED'
      and tenant_id='58d8f6d2-c2c6-44e1-a115-4cf05840a111') <> 1 then
    raise exception 'Preparation changed provenance, distribution, or its audit history';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"58d8f6d2-c2c6-44e1-a115-4cf05840a101","role":"authenticated"}',true);
do $$
declare
  t uuid := '58d8f6d2-c2c6-44e1-a115-4cf05840a111';
  manifest uuid := '58d8f6d2-c2c6-44e1-a115-4cf05840a151';
  snapshot uuid := '58d8f6d2-c2c6-44e1-a115-4cf05840a141';
  review jsonb := public.sweep_read_rsu_release_manifest(t,manifest);
  candidate jsonb := public.sweep_read_rsu_report_candidate(t,snapshot);
  expected jsonb := '[{"scope":"faculty","facultyCode":"small","label":"Small Faculty"},
    {"scope":"department","facultyCode":"small","departmentCode":"shared","label":"Department of Practice"}]';
  released jsonb;
begin
  if review ->> 'configurationValid' is distinct from 'true'
    or review #>> '{findings,0,validSubmissions}' is distinct from '31'
    or review -> 'decisions' is distinct from '[]'::jsonb or review ->> 'releasedAt' is not null
    or public.sweep_publish_rsu_report_distribution(t,manifest) is distinct from 'review_pending' then
    raise exception 'The prepared manifest bypassed or failed to enter release review';
  end if;
  if candidate -> 'groupLabels' is distinct from expected
    or candidate #> '{body,submissionCounts,2,validSubmissions}' is distinct from 'null'::jsonb then
    raise exception 'Candidate labels included an unrelated group or changed suppression';
  end if;
  perform set_config('request.jwt.claims','{"sub":"58d8f6d2-c2c6-44e1-a115-4cf05840a103","role":"authenticated"}',true);
  if public.sweep_decide_rsu_report_distribution(t,manifest,'APPROVE') is distinct from 'decided' then
    raise exception 'Privacy decision failed';
  end if;
  perform set_config('request.jwt.claims','{"sub":"58d8f6d2-c2c6-44e1-a115-4cf05840a104","role":"authenticated"}',true);
  if public.sweep_decide_rsu_report_distribution(t,manifest,'APPROVE') is distinct from 'decided' then
    raise exception 'Methods decision failed';
  end if;
  perform set_config('request.jwt.claims','{"sub":"58d8f6d2-c2c6-44e1-a115-4cf05840a101","role":"authenticated"}',true);
  if public.sweep_publish_rsu_report_distribution(t,manifest) is distinct from 'released' then
    raise exception 'Report distribution failed';
  end if;
  released := public.sweep_read_rsu_distributed_report(t,snapshot);
  if released -> 'groupLabels' is distinct from expected or released -> 'body' is distinct from candidate -> 'body' then
    raise exception 'Released labels or suppressed values differed from the candidate';
  end if;
  perform set_config('request.jwt.claims','{"sub":"58d8f6d2-c2c6-44e1-a115-4cf05840a102","role":"authenticated"}',true);
  if public.sweep_read_rsu_report_candidate(t,snapshot) is not null or public.sweep_read_rsu_distributed_report(t,snapshot) is not null then
    raise exception 'An outsider could read report labels or aggregates';
  end if;
end;
$$;

rollback;
