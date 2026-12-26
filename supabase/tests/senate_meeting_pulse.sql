begin;

grant sweep_senate_pulse_intake, sweep_rsu_aggregate_retention to current_user with set true;

do $$
declare
  v_tenant uuid := gen_random_uuid(); v_other uuid := gen_random_uuid();
  v_sponsor uuid := gen_random_uuid(); v_secretariat uuid := gen_random_uuid(); v_disclosure uuid := gen_random_uuid(); v_other_user uuid := gen_random_uuid();
  v_open uuid := gen_random_uuid(); v_closed uuid := gen_random_uuid(); v_small uuid := gen_random_uuid(); v_expired uuid := gen_random_uuid();
  v_reference uuid := gen_random_uuid(); v_user uuid; v_items jsonb; v_step jsonb;
  v_now timestamptz := statement_timestamp(); v_hash text;
  v_locator bytea := sha256(convert_to('test-attempt','UTF8'));
  v_comparison bytea := sha256(convert_to('test-answer','UTF8'));
begin
  if has_function_privilege('anon','private.sweep_senate_submit(uuid,text,bytea,bytea,jsonb)','execute')
    or has_function_privilege('sweep_survey_intake','private.sweep_senate_submit(uuid,text,bytea,bytea,jsonb)','execute')
    or has_function_privilege('sweep_senate_pulse_intake','private.sweep_write_host_collection_answer(uuid,text,text,bytea,bytea,jsonb)','execute')
    or has_function_privilege('sweep_senate_pulse_intake','public.sweep_senate_workspace(uuid,uuid)','execute')
    or has_table_privilege('authenticated','private.sweep_senate_pulse_tallies','select')
    or has_table_privilege('sweep_senate_pulse_intake','private.sweep_senate_pulse_receipts','select') then
    raise exception 'Senate intake crossed the staff or reviewer permission boundaries';
  end if;

  select jsonb_agg(jsonb_build_object('code',fixture.code,'prompt',fixture.prompt,'options',
    '[{"code":"one","label":"Synthetic option one"},{"code":"two","label":"Synthetic option two"}]'::jsonb) order by fixture.position)
  into v_items from (values (1,'agenda','How manageable was the agenda?'),(2,'breaks','How adequate were the breaks?'),
    (3,'contribute','How comfortable did you feel contributing?'),(4,'accessibility','Did you face any access barrier?'),
    (5,'change','Which practical change would most help at the next sitting?')) as fixture(position,code,prompt);

  foreach v_user in array array[v_sponsor,v_secretariat,v_disclosure,v_other_user] loop
    insert into auth.users(id,email,email_confirmed_at) values(v_user,v_user || '@example.invalid',now());
  end loop;
  insert into public.sweep_tenants(id,slug,name,sector) values
    (v_tenant,'senate-' || v_tenant,'Synthetic university','school'),(v_other,'senate-' || v_other,'Other university','school');
  insert into public.sweep_memberships(tenant_id,user_id,role) values
    (v_tenant,v_sponsor,'ORG_ADMIN'),(v_tenant,v_secretariat,'HR_MANAGER'),(v_tenant,v_disclosure,'WELLBEING_PROFESSIONAL'),(v_other,v_other_user,'ORG_ADMIN');
  insert into private.sweep_senate_roles(tenant_id,user_id,role) values
    (v_tenant,v_sponsor,'SPONSOR'),(v_tenant,v_secretariat,'SECRETARIAT'),(v_tenant,v_disclosure,'DISCLOSURE'),(v_other,v_other_user,'SPONSOR');

  insert into private.sweep_senate_sittings(tenant_id,id,reference,title,edition,language,notice,accessible_alternative,items,
    opens_at,closes_at,deletion_at,minimum,cleared_by,clearance_reference)
  select v_tenant,sitting,ref,'Synthetic Senate sitting','senate-fixture','en','This is a voluntary test of the meeting pulse.',
    'Use the direct link if scanning is unavailable.',v_items,opening,closing,deletion,5,v_disclosure,'synthetic-clearance'
  from (values (v_open,v_reference,v_now-interval '1 hour',v_now+interval '1 hour',v_now+interval '2 days'),
    (v_closed,gen_random_uuid(),v_now-interval '2 days',v_now-interval '1 day',v_now+interval '2 days'),
    (v_small,gen_random_uuid(),v_now-interval '2 days',v_now-interval '1 day',v_now+interval '2 days'),
    (v_expired,gen_random_uuid(),v_now-interval '5 days',v_now-interval '4 days',v_now-interval '3 days')) as fixture(sitting,ref,opening,closing,deletion);
  insert into private.sweep_senate_publications(tenant_id,sitting_id,published_by)
  select v_tenant,id,v_sponsor from unnest(array[v_closed,v_small,v_expired]) as item(id);
  insert into private.sweep_senate_pulse_receipts(tenant_id,sitting_id,locator,comparison)
  select v_tenant,v_closed,sha256(convert_to(i::text,'UTF8')),sha256(convert_to('closed','UTF8')) from generate_series(1,10) as fixture(i);
  insert into private.sweep_senate_pulse_receipts(tenant_id,sitting_id,locator,comparison)
  select v_tenant,sitting,sha256(convert_to(i::text,'UTF8')),sha256(convert_to('small','UTF8'))
  from generate_series(1,4) as fixture(i) cross join unnest(array[v_small,v_expired]) as group_key(sitting);
  insert into private.sweep_senate_pulse_tallies(tenant_id,sitting_id,item_code,option_code,selections) values
    (v_tenant,v_closed,'agenda','one',5),(v_tenant,v_closed,'agenda','two',5),
    (v_tenant,v_closed,'breaks','one',9),(v_tenant,v_closed,'breaks','two',1),
    (v_tenant,v_small,'agenda','one',2),(v_tenant,v_small,'agenda','two',2),
    (v_tenant,v_expired,'agenda','one',2),(v_tenant,v_expired,'agenda','two',2);

  perform set_config('request.jwt.claims', jsonb_build_object('sub',v_other_user)::text, true);
  if public.sweep_senate_workspace(v_tenant,v_open) is not null
    or public.sweep_senate_transition(v_tenant,v_open,'PUBLISH',null,null,null) is distinct from 'unavailable' then
    raise exception 'A Senate role crossed an organisation boundary';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',v_disclosure)::text, true);
  if public.sweep_senate_transition(v_tenant,v_open,'PUBLISH',null,null,null) is distinct from 'unavailable'
    or private.sweep_senate_public_pulse(v_reference) is not null then
    raise exception 'A review clearance activated a public link without sponsor or Secretariat action';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',v_sponsor)::text, true);
  execute 'set local role authenticated';
  if public.sweep_senate_transition(v_tenant,v_open,'PUBLISH',null,null,null) is distinct from 'recorded'
    or public.sweep_senate_transition(v_tenant,v_open,'PUBLISH',null,null,null) is distinct from 'already_recorded'
    or public.sweep_senate_workspace(v_tenant,v_closed) -> 'summary' is distinct from 'null'::jsonb then
    raise exception 'The authorized publication or protected preview did not enforce its state';
  end if;
  execute 'reset role';
  execute 'set local role sweep_senate_pulse_intake';
  if private.sweep_senate_public_pulse(v_reference) ->> 'edition' is distinct from 'senate-fixture'
    or private.sweep_senate_submit(v_reference,'wrong-edition',v_locator,v_comparison,'{"agenda":"one"}') is distinct from 'invalid'
    or private.sweep_senate_submit(v_reference,'senate-fixture',v_locator,v_comparison,'{"department":"one"}') is distinct from 'invalid'
    or private.sweep_senate_submit(v_reference,'senate-fixture',v_locator,v_comparison,'{"agenda":"unspecified"}') is distinct from 'invalid'
    or private.sweep_senate_submit(v_reference,'senate-fixture',v_locator,v_comparison,'{"agenda":"one"}') is distinct from 'accepted'
    or private.sweep_senate_submit(v_reference,'senate-fixture',v_locator,v_comparison,'{"agenda":"one"}') is distinct from 'replayed'
    or private.sweep_senate_submit(v_reference,'senate-fixture',v_locator,sha256(convert_to('changed','UTF8')),'{"agenda":"two"}') is distinct from 'conflict' then
    raise exception 'Senate intake accepted an invalid item, combined data, edition or retry';
  end if;
  execute 'reset role';
  if (select selections from private.sweep_senate_pulse_tallies where tenant_id=v_tenant and sitting_id=v_open and item_code='agenda' and option_code='one') is distinct from 1::bigint
    or (select count(*) from private.sweep_senate_pulse_receipts where tenant_id=v_tenant and sitting_id=v_open) <> 1 then
    raise exception 'A repeated submission changed the counts';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',v_disclosure)::text, true);
  v_step := public.sweep_senate_workspace(v_tenant,v_closed);
  v_hash := v_step ->> 'reviewHash';
  if v_step #>> '{summary,0,counts,0,count}' is distinct from '5'
    or v_step #> '{summary,1,counts}' is distinct from 'null'::jsonb
    or public.sweep_senate_workspace(v_tenant,v_open) -> 'summary' is distinct from 'null'::jsonb
    or public.sweep_senate_workspace(v_tenant,v_small) -> 'summary' is distinct from 'null'::jsonb
    or public.sweep_senate_transition(v_tenant,v_open,'RELEASE',null,null,null) is distinct from 'unavailable'
    or public.sweep_senate_transition(v_tenant,v_small,'RELEASE',null,null,null) is distinct from 'withheld'
    or public.sweep_senate_transition(v_tenant,v_closed,'RELEASE',null,null,repeat('a',64)) is distinct from 'conflict'
    or public.sweep_senate_transition(v_tenant,v_closed,'RELEASE',null,null,v_hash) is distinct from 'recorded'
    or public.sweep_senate_transition(v_tenant,v_closed,'RELEASE',null,null,v_hash) is distinct from 'already_recorded' then
    raise exception 'Summary release failed its window, suppression, or exact review checks';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',v_secretariat)::text, true);
  v_step := public.sweep_senate_workspace(v_tenant,v_closed);
  if v_step #>> '{summary,0,counts,0,count}' is distinct from '5'
    or v_step #> '{summary,1,counts}' is distinct from 'null'::jsonb
    or public.sweep_senate_transition(v_tenant,v_small,'ASSIGN','protected-breaks',current_date+4,null) is distinct from 'unavailable'
    or public.sweep_senate_transition(v_tenant,v_closed,'ASSIGN','protected-breaks',current_date+4,null) is distinct from 'recorded'
    or public.sweep_senate_transition(v_tenant,v_closed,'ASSIGN','written-updates',current_date+4,null) is distinct from 'conflict'
    or public.sweep_senate_transition(v_tenant,v_closed,'COMPLETE',null,null,null) is distinct from 'recorded' then
    raise exception 'Secretariat follow-up did not bind to the disclosed sitting';
  end if;
  v_step := public.sweep_senate_workspace(v_tenant,v_closed);
  if v_step #>> '{action,change}' is distinct from 'protected-breaks' or v_step #>> '{action,completedAt}' is null then
    raise exception 'The Secretariat follow-up result did not persist';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',v_sponsor)::text, true);
  if public.sweep_senate_transition(v_tenant,v_closed,'COMPLETE',null,null,null) is distinct from 'unavailable' then
    raise exception 'Sponsor access granted Secretariat follow-up controls';
  end if;
  insert into private.sweep_rsu_aggregate_retention_workers (worker_login,tenant_id) values(session_user,v_tenant);
  execute 'set local role sweep_rsu_aggregate_retention';
  if private.sweep_run_senate_retention() is distinct from 1 or private.sweep_run_senate_retention() is distinct from 0 then
    raise exception 'Senate retention was not due-only and replay-safe';
  end if;
  execute 'reset role';
  if exists (select 1 from private.sweep_senate_pulse_receipts where tenant_id=v_tenant and sitting_id=v_expired)
    or exists (select 1 from private.sweep_senate_pulse_tallies where tenant_id=v_tenant and sitting_id=v_expired)
    or not exists (select 1 from private.sweep_senate_pulse_releases where tenant_id=v_tenant and sitting_id=v_closed and reviewed_hash=v_hash) then
    raise exception 'Senate retention failed to clear due stores or removed an active review';
  end if;
end;
$$;

rollback;
