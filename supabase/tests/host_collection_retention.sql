begin;

grant sweep_survey_retention, sweep_survey_intake to current_user with set true;

insert into auth.users(id,email) values
  ('7c091600-1e72-4db1-a5bc-7caa1fad3301','retention-owner@example.invalid');
insert into public.sweep_tenants(id,slug,name,sector) values
  ('7c091600-1e72-4db1-a5bc-7caa1fad3311','retention-fixture','Retention fixture','training'),
  ('7c091600-1e72-4db1-a5bc-7caa1fad3312','retention-other-fixture','Other retention fixture','training');
insert into public.sweep_memberships(tenant_id,user_id,role) values
  ('7c091600-1e72-4db1-a5bc-7caa1fad3311','7c091600-1e72-4db1-a5bc-7caa1fad3301','ORG_ADMIN');

create temporary table retention_fixture (
  label text primary key,
  tenant_id uuid not null,
  draft_id uuid not null,
  reference uuid not null,
  closes_on date not null,
  approved_delete_on date not null,
  closed_at timestamptz,
  expected_delete_on date not null
) on commit drop;
insert into retention_fixture
select label, tenant_id::uuid, gen_random_uuid(), gen_random_uuid(), today + end_offset, today + approved_offset,
  ((today + actual_offset)::timestamp at time zone 'Africa/Lagos'), today + expected_offset
from (values
  ('scheduled due','7c091600-1e72-4db1-a5bc-7caa1fad3311', -2, 0, null, 0),
  ('early close due','7c091600-1e72-4db1-a5bc-7caa1fad3311', 5, 7, -2, 0),
  ('closed before due','7c091600-1e72-4db1-a5bc-7caa1fad3311', -1, 3, -1, 3),
  ('other tenant active','7c091600-1e72-4db1-a5bc-7caa1fad3312', 5, 7, null, 7)
) as cases(label,tenant_id,end_offset,approved_offset,actual_offset,expected_offset)
cross join lateral (select (statement_timestamp() at time zone 'Africa/Lagos')::date as today) as clock;

insert into public.sweep_host_campaign_drafts(tenant_id,id,created_by,scenario,title,audience_label,privacy_mode,opens_on,closes_on)
select tenant_id,draft_id,'7c091600-1e72-4db1-a5bc-7caa1fad3301','training','Synthetic retention wave','Adult test group',
  'anonymous',closes_on-14,closes_on from retention_fixture;
insert into public.sweep_host_campaign_review_copies(tenant_id,draft_id,revision,scenario,title,audience_label,privacy_mode,opens_on,closes_on)
select draft.tenant_id,draft.id,draft.revision,draft.scenario,draft.title,draft.audience_label,draft.privacy_mode,draft.opens_on,draft.closes_on
from public.sweep_host_campaign_drafts as draft join retention_fixture as fixture on fixture.tenant_id=draft.tenant_id and fixture.draft_id=draft.id;
insert into private.sweep_host_publication_submissions(tenant_id,draft_id,revision,privacy_notice,submitted_by)
select tenant_id,draft_id,1,'Synthetic retention notice','7c091600-1e72-4db1-a5bc-7caa1fad3301' from retention_fixture;
insert into private.sweep_host_publication_decisions(tenant_id,draft_id,revision,decision,decided_by)
select tenant_id,draft_id,1,'approved','7c091600-1e72-4db1-a5bc-7caa1fad3301' from retention_fixture;
insert into private.sweep_host_collection_clearances(tenant_id,draft_id,revision,answer_delete_on)
select tenant_id,draft_id,1,approved_delete_on from retention_fixture;
insert into private.sweep_host_collections(tenant_id,draft_id,revision,reference,published_by,closed_by,closed_at)
select tenant_id,draft_id,1,reference,'7c091600-1e72-4db1-a5bc-7caa1fad3301',
  case when closed_at is not null then '7c091600-1e72-4db1-a5bc-7caa1fad3301'::uuid end,closed_at
from retention_fixture;
insert into private.sweep_host_collection_answers(tenant_id,campaign_id,submitted_on,payload)
select tenant_id,reference,closes_on-7,'[{"itemCode":"fixture","response":{"status":"answered","optionCodes":["synthetic"]}}]'
from retention_fixture;
insert into private.sweep_host_collection_receipts(tenant_id,campaign_id,locator,comparison)
select tenant_id,reference,sha256(convert_to('locator','UTF8')),sha256(convert_to('comparison','UTF8')) from retention_fixture;

-- Exercise a failure between deleting receipts and deleting answers.
create function pg_temp.reject_test_answer_delete()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise check_violation using message='Synthetic answer deletion failure';
end;
$$;
create trigger sweep_rehearse_retention_failure before delete on private.sweep_host_collection_answers
  for each row execute function pg_temp.reject_test_answer_delete();
set local role sweep_survey_retention;
do $$
begin
  begin
    perform private.sweep_run_host_collection_retention();
    raise exception 'The synthetic failure did not reach answer deletion';
  exception when check_violation then
    if sqlerrm <> 'Synthetic answer deletion failure' then raise; end if;
  end;
end;
$$;
reset role;
drop trigger sweep_rehearse_retention_failure on private.sweep_host_collection_answers;

do $$
declare
  today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  run_function text := 'private.sweep_run_host_collection_retention()';
begin
  if (select count(*) from private.sweep_host_collection_receipts as r join retention_fixture as f on f.reference=r.campaign_id) <> 4
    or (select count(*) from private.sweep_host_collection_answers as a join retention_fixture as f on f.reference=a.campaign_id) <> 4
    or exists (select 1 from public.sweep_audit_events where action='HOST_COLLECTION_RAW_DATA_DELETED') then
    raise exception 'Failed retention deleted rows or published deletion evidence';
  end if;
  if private.sweep_host_collection_deletion_date(today-4,today::timestamp at time zone 'Africa/Lagos',today-1) is distinct from today-1 then
    raise exception 'A late closure extended the approved deletion deadline';
  end if;
  if has_function_privilege('anon',run_function,'execute') or has_function_privilege('authenticated',run_function,'execute')
    or has_function_privilege('service_role',run_function,'execute') or has_function_privilege('sweep_survey_intake',run_function,'execute')
    or has_function_privilege('sweep_survey_intake','private.sweep_read_host_collection_retention(uuid,uuid,integer)','execute')
    or has_function_privilege('authenticated','private.sweep_read_host_collection_retention(uuid,uuid,integer)','execute')
    or has_table_privilege('sweep_survey_retention','private.sweep_host_collection_answers','select')
    or has_table_privilege('sweep_survey_retention','private.sweep_host_collection_receipts','delete') then
    raise exception 'A role can bypass the retention transaction';
  end if;
end;
$$;

set local role sweep_survey_retention;
do $$
begin
  if private.sweep_run_host_collection_retention() is distinct from 2 then raise exception 'Exactly two due waves should be processed'; end if;
  if private.sweep_run_host_collection_retention() is distinct from 0 then raise exception 'A repeat run was not idempotent'; end if;
end;
$$;
reset role;

do $$
declare
  today date := (statement_timestamp() at time zone 'Africa/Lagos')::date;
  fixture record;
  due boolean;
  completed_due_on date;
  expected_audit_rows integer;
begin
  for fixture in select * from retention_fixture loop
    due := fixture.expected_delete_on <= today;
    completed_due_on := case when due then fixture.expected_delete_on end;
    expected_audit_rows := case when due then 1 else 0 end;
    if exists(select 1 from private.sweep_host_collection_answers where tenant_id=fixture.tenant_id and campaign_id=fixture.reference) = due
      or exists(select 1 from private.sweep_host_collection_receipts where tenant_id=fixture.tenant_id and campaign_id=fixture.reference) = due then
      raise exception 'The two raw stores disagree with the due date for %', fixture.label;
    end if;
    if not exists (
      select 1 from private.sweep_host_collections as collection
      join private.sweep_host_collection_clearances as clearance using (tenant_id,draft_id,revision)
      join private.sweep_host_publication_decisions as decision using (tenant_id,draft_id,revision)
      where collection.tenant_id=fixture.tenant_id and collection.reference=fixture.reference and decision.decision='approved'
        and clearance.answer_delete_on=fixture.approved_delete_on
        and (collection.raw_purged_at is not null)=due
        and collection.raw_purge_due_on is not distinct from completed_due_on
    ) then raise exception 'Retention changed the approval or omitted the final deletion date for %', fixture.label; end if;
    if (select count(*) from public.sweep_audit_events
      where tenant_id=fixture.tenant_id and resource_id=fixture.draft_id::text and action='HOST_COLLECTION_RAW_DATA_DELETED'
        and details=jsonb_build_object('revision',1,'dueOn',fixture.expected_delete_on)) <> expected_audit_rows then
      raise exception 'The deletion audit was missing, repeated, or contained extra details for %', fixture.label;
    end if;
  end loop;
  perform set_config('sweep.test_retention_due_draft',(select draft_id::text from retention_fixture where label='scheduled due'),true);
  perform set_config('sweep.test_retention_future_draft',(select draft_id::text from retention_fixture where label='closed before due'),true);
  perform set_config('sweep.test_retention_other_draft',(select draft_id::text from retention_fixture where label='other tenant active'),true);
  perform set_config('sweep.test_retention_reference',(select reference::text from retention_fixture where label='scheduled due'),true);
end;
$$;

set local role sweep_survey_retention;
do $$
declare
  tenant uuid := '7c091600-1e72-4db1-a5bc-7caa1fad3311';
  evidence jsonb := private.sweep_read_host_collection_retention(tenant,current_setting('sweep.test_retention_due_draft')::uuid,1);
begin
  if evidence ->> 'dueOn' is null or evidence ->> 'completedAt' is null
    or evidence ->> 'answersCleared' is distinct from 'true' or evidence ->> 'receiptsCleared' is distinct from 'true'
    or evidence - array['dueOn','completedAt','answersCleared','receiptsCleared'] <> '{}'::jsonb
    or private.sweep_read_host_collection_retention(tenant,current_setting('sweep.test_retention_future_draft')::uuid,1) is not null then
    raise exception 'The maintenance role could not obtain minimal evidence exclusively for completed deletion';
  end if;
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"7c091600-1e72-4db1-a5bc-7caa1fad3301","role":"authenticated"}',true);
do $$
declare
  status jsonb := public.sweep_read_host_collection_status(
    '7c091600-1e72-4db1-a5bc-7caa1fad3311',current_setting('sweep.test_retention_due_draft')::uuid,1
  );
begin
  if status ->> 'closed' is distinct from 'true' or status ->> 'canClose' is distinct from 'false'
    or status ->> 'rawDeleteOn' is null or status ->> 'rawDeletedAt' is null
    or status ->> 'rawRetentionStatus' is distinct from 'verified'
    or status ?| array['answersCleared','receiptsCleared','answers','counts','payload']
    or public.sweep_read_host_collection_status(
      '7c091600-1e72-4db1-a5bc-7caa1fad3311',current_setting('sweep.test_retention_future_draft')::uuid,1
    ) ->> 'rawRetentionStatus' is distinct from 'scheduled'
    or public.sweep_read_host_collection_status(
      '7c091600-1e72-4db1-a5bc-7caa1fad3312',current_setting('sweep.test_retention_other_draft')::uuid,1) is not null then
    raise exception 'Retention status missed the closed wave or crossed a tenant boundary';
  end if;
end;
$$;
reset role;

-- Reintroduce synthetic rows through the trusted test setup.
select set_config('sweep.test_retention_original_completion',collection.raw_purged_at::text,true)
from private.sweep_host_collections as collection
where collection.tenant_id='7c091600-1e72-4db1-a5bc-7caa1fad3311'
  and collection.reference=current_setting('sweep.test_retention_reference')::uuid;
insert into private.sweep_host_collection_receipts(tenant_id,campaign_id,locator,comparison)
values('7c091600-1e72-4db1-a5bc-7caa1fad3311',current_setting('sweep.test_retention_reference')::uuid,
  sha256(convert_to('fixture restored receipt','UTF8')),sha256(convert_to('fixture comparison','UTF8')));
insert into private.sweep_host_collection_answers(tenant_id,campaign_id,submitted_on,payload)
values('7c091600-1e72-4db1-a5bc-7caa1fad3311',current_setting('sweep.test_retention_reference')::uuid,
  (statement_timestamp() at time zone 'Africa/Lagos')::date-14,'[]'::jsonb);
set local role authenticated;
do $$
begin
  if public.sweep_read_host_collection_status('7c091600-1e72-4db1-a5bc-7caa1fad3311',
    current_setting('sweep.test_retention_due_draft')::uuid,1) ->> 'rawRetentionStatus' is distinct from 'needs_review' then
    raise exception 'Retention status claimed verification after a synthetic receipt was restored';
  end if;
end;
$$;
reset role;
set local role sweep_survey_retention;
do $$
declare
  evidence jsonb;
begin
  if private.sweep_run_host_collection_retention() is distinct from 1 then
    raise exception 'Recovery did not process the restored data';
  end if;
  if private.sweep_run_host_collection_retention() is distinct from 0 then
    raise exception 'Recovery processed the same restored data twice';
  end if;
  evidence := private.sweep_read_host_collection_retention(
    '7c091600-1e72-4db1-a5bc-7caa1fad3311',current_setting('sweep.test_retention_due_draft')::uuid,1);
  if (evidence ->> 'completedAt')::timestamptz is distinct from current_setting('sweep.test_retention_original_completion')::timestamptz
    or evidence ->> 'answersCleared' is distinct from 'true' or evidence ->> 'receiptsCleared' is distinct from 'true' then
    raise exception 'Recovery lost original evidence or left restored rows';
  end if;
end;
$$;
reset role;
do $$
begin
  if (select count(*) from public.sweep_audit_events
    where tenant_id='7c091600-1e72-4db1-a5bc-7caa1fad3311'
      and resource_id=current_setting('sweep.test_retention_due_draft')
      and action='HOST_COLLECTION_RAW_DATA_DELETED') <> 1
    or (select count(*) from public.sweep_audit_events
      where tenant_id='7c091600-1e72-4db1-a5bc-7caa1fad3311'
        and resource_id=current_setting('sweep.test_retention_due_draft')
        and action='HOST_COLLECTION_RESTORED_RAW_DATA_DELETED'
        and details=jsonb_build_object('revision',1,'dueOn',(select expected_delete_on from retention_fixture where label='scheduled due'))) <> 1
    or not exists (select 1 from private.sweep_host_collection_answers as answer
      join retention_fixture as fixture on fixture.tenant_id=answer.tenant_id and fixture.reference=answer.campaign_id
      where fixture.label='other tenant active') then
    raise exception 'Recovery did not preserve the original audit, isolate tenants, or record minimal repair evidence';
  end if;
end;
$$;

set local role sweep_survey_intake;
do $$
begin
  if private.sweep_write_host_collection_answer(
    current_setting('sweep.test_retention_reference')::uuid,null,null,null,null,null) is distinct from 'campaign_unavailable' then
    raise exception 'The intake role could submit after retention deletion';
  end if;
end;
$$;

rollback;
