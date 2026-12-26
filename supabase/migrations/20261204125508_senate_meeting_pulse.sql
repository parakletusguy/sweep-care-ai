-- Senate meeting feedback is an independent, structured instrument. It never
-- writes staff survey answers or collects attendance, votes or respondent IDs.
create function private.sweep_senate_definition_valid(p_items jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare v_item jsonb; v_option jsonb; v_index integer := 0;
  v_codes text[] := array['agenda','breaks','contribute','accessibility','change'];
begin
  if jsonb_typeof(p_items) is distinct from 'array' then return false; end if;
  if jsonb_array_length(p_items) <> 5 then return false; end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_index := v_index + 1;
    if jsonb_typeof(v_item) is distinct from 'object' or v_item - array['code','prompt','options'] <> '{}'::jsonb
      or v_item ->> 'code' is distinct from v_codes[v_index]
      or jsonb_typeof(v_item -> 'prompt') is distinct from 'string' or length(btrim(v_item ->> 'prompt')) not between 5 and 300
      or jsonb_typeof(v_item -> 'options') is distinct from 'array' then return false; end if;
    if jsonb_array_length(v_item -> 'options') not between 2 and 8 or jsonb_array_length(v_item -> 'options') <> (
      select count(distinct option.value ->> 'code') from jsonb_array_elements(v_item -> 'options') as option(value)
    ) then return false; end if;
    for v_option in select value from jsonb_array_elements(v_item -> 'options') loop
      if jsonb_typeof(v_option) is distinct from 'object' or v_option - array['code','label'] <> '{}'::jsonb
        or jsonb_typeof(v_option -> 'code') is distinct from 'string' or (v_option ->> 'code') !~ '^[a-z][a-z0-9-]{0,39}$'
        or jsonb_typeof(v_option -> 'label') is distinct from 'string' or length(btrim(v_option ->> 'label')) not between 1 and 150 then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

create table private.sweep_senate_roles (
  tenant_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('SPONSOR','SECRETARIAT','DISCLOSURE')),
  primary key (tenant_id, user_id),
  foreign key (tenant_id, user_id) references public.sweep_memberships(tenant_id, user_id) on delete cascade
);

-- A trusted institutional operator registers the exact approved edition and
-- its publication clearance. The prototype ships with no sitting or clearance.
create table private.sweep_senate_sittings (
  tenant_id uuid not null references public.sweep_tenants(id),
  id uuid not null default gen_random_uuid(),
  reference uuid not null unique default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 5 and 150),
  edition text not null check (edition ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$'),
  language text not null check (language in ('en','fr','es')),
  notice text not null check (length(btrim(notice)) between 25 and 2400),
  accessible_alternative text not null check (length(btrim(accessible_alternative)) between 10 and 500),
  items jsonb not null check (private.sweep_senate_definition_valid(items)),
  opens_at timestamptz not null,
  closes_at timestamptz not null check (isfinite(opens_at) and isfinite(closes_at) and closes_at > opens_at),
  deletion_at timestamptz not null check (isfinite(deletion_at) and deletion_at > closes_at),
  minimum integer not null check (minimum between 5 and 10000),
  cleared_by uuid not null references auth.users(id),
  clearance_reference text not null check (length(btrim(clearance_reference)) between 8 and 180),
  cleared_at timestamptz not null default now(),
  primary key (tenant_id, id)
);

create table private.sweep_senate_publications (
  tenant_id uuid not null,
  sitting_id uuid not null,
  published_by uuid not null references auth.users(id),
  published_at timestamptz not null default now(),
  purged_at timestamptz,
  primary key (tenant_id, sitting_id),
  foreign key (tenant_id, sitting_id) references private.sweep_senate_sittings(tenant_id,id)
);

create table private.sweep_senate_pulse_receipts (
  tenant_id uuid not null,
  sitting_id uuid not null,
  locator bytea not null check (octet_length(locator) = 32),
  comparison bytea not null check (octet_length(comparison) = 32),
  primary key (tenant_id, sitting_id, locator),
  foreign key (tenant_id, sitting_id) references private.sweep_senate_publications(tenant_id,sitting_id)
);
create table private.sweep_senate_pulse_tallies (
  tenant_id uuid not null,
  sitting_id uuid not null,
  item_code text not null,
  option_code text not null,
  selections bigint not null check (selections > 0),
  primary key (tenant_id, sitting_id, item_code, option_code),
  foreign key (tenant_id, sitting_id) references private.sweep_senate_publications(tenant_id,sitting_id)
);

create table private.sweep_senate_pulse_releases (
  tenant_id uuid not null,
  sitting_id uuid not null,
  reviewed_by uuid not null references auth.users(id),
  reviewed_at timestamptz not null default now(),
  reviewed_hash text not null check (reviewed_hash ~ '^[0-9a-f]{64}$'),
  primary key (tenant_id, sitting_id),
  foreign key (tenant_id, sitting_id) references private.sweep_senate_publications(tenant_id,sitting_id)
);
create table private.sweep_senate_follow_up (
  tenant_id uuid not null,
  sitting_id uuid not null,
  change_code text not null check (change_code in ('papers-earlier','protected-breaks','prioritise-items','written-updates','improve-access')),
  due_on date not null check (isfinite(due_on)),
  assigned_by uuid not null references auth.users(id),
  completed_at timestamptz,
  primary key (tenant_id, sitting_id),
  foreign key (tenant_id, sitting_id) references private.sweep_senate_pulse_releases(tenant_id,sitting_id)
);

do $$
declare table_name text;
begin
  foreach table_name in array array['sweep_senate_roles','sweep_senate_sittings','sweep_senate_publications',
    'sweep_senate_pulse_receipts','sweep_senate_pulse_tallies','sweep_senate_pulse_releases','sweep_senate_follow_up'] loop
    execute format('alter table private.%I enable row level security', table_name);
    execute format('alter table private.%I force row level security', table_name);
    execute format('revoke all on private.%I from public, anon, authenticated, service_role', table_name);
  end loop;
end;
$$;

create trigger sweep_senate_sitting_immutable before update on private.sweep_senate_sittings
  for each row execute function private.sweep_reject_immutable_row();

create function private.sweep_senate_role(p_tenant uuid)
returns text language sql stable set search_path = '' as $$
  select assignment.role from private.sweep_senate_roles as assignment
  join public.sweep_memberships as member using (tenant_id,user_id)
  join public.sweep_tenants as tenant on tenant.id = assignment.tenant_id and tenant.is_active
  where assignment.tenant_id = p_tenant and assignment.user_id = (select auth.uid()) and member.is_active
$$;

create function private.sweep_senate_public_pulse(p_reference uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', sitting.title, 'edition', sitting.edition, 'language', sitting.language, 'notice', sitting.notice,
    'alternative', sitting.accessible_alternative, 'items', sitting.items)
  from private.sweep_senate_sittings as sitting join private.sweep_senate_publications as publication
    on publication.tenant_id = sitting.tenant_id and publication.sitting_id = sitting.id
  join public.sweep_tenants as tenant on tenant.id = sitting.tenant_id and tenant.is_active
  where sitting.reference = p_reference and statement_timestamp() >= sitting.opens_at and statement_timestamp() < sitting.closes_at
$$;

create function private.sweep_senate_submit(p_reference uuid, p_edition text, p_locator bytea, p_comparison bytea, p_choices jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare v_sitting private.sweep_senate_sittings%rowtype; v_comparison bytea;
begin
  select sitting.* into v_sitting from private.sweep_senate_sittings as sitting
  join private.sweep_senate_publications as publication on publication.tenant_id = sitting.tenant_id and publication.sitting_id = sitting.id
  join public.sweep_tenants as tenant on tenant.id = sitting.tenant_id and tenant.is_active
  where sitting.reference = p_reference for share of tenant, publication;
  if not found or clock_timestamp() < v_sitting.opens_at or clock_timestamp() >= v_sitting.closes_at then return 'closed'; end if;
  if p_edition is distinct from v_sitting.edition or p_locator is null or octet_length(p_locator) <> 32
    or p_comparison is null or octet_length(p_comparison) <> 32 or jsonb_typeof(p_choices) is distinct from 'object'
    or p_choices = '{}'::jsonb then return 'invalid'; end if;
  if exists (select 1 from jsonb_each(p_choices) as choice(item_code, option_code)
    where not exists (select 1 from jsonb_array_elements(v_sitting.items) as item(value)
      cross join lateral jsonb_array_elements(item.value -> 'options') as option(value)
      where item.value ->> 'code' = choice.item_code and option.value -> 'code' = choice.option_code)) then return 'invalid'; end if;

  insert into private.sweep_senate_pulse_receipts(tenant_id,sitting_id,locator,comparison)
  values(v_sitting.tenant_id,v_sitting.id,p_locator,p_comparison) on conflict do nothing;
  if not found then
    select comparison into strict v_comparison from private.sweep_senate_pulse_receipts
    where tenant_id=v_sitting.tenant_id and sitting_id=v_sitting.id and locator=p_locator;
    if v_comparison = p_comparison then return 'replayed'; end if;
    return 'conflict';
  end if;

  insert into private.sweep_senate_pulse_tallies(tenant_id,sitting_id,item_code,option_code,selections)
  select v_sitting.tenant_id,v_sitting.id,choice.item_code,choice.option_code,1
  from jsonb_each_text(p_choices) as choice(item_code,option_code) order by choice.item_code,choice.option_code
  on conflict (tenant_id,sitting_id,item_code,option_code) do update
    set selections = sweep_senate_pulse_tallies.selections + 1;
  return 'accepted';
end;
$$;

-- Hold the entire question when a category or its complement is small, or
-- when all answers chose one option. Never return a base for a hidden question.
create function private.sweep_senate_protected_summary(p_sitting private.sweep_senate_sittings)
returns jsonb language sql stable set search_path = '' as $$
  select case when (select count(*) from private.sweep_senate_pulse_receipts where tenant_id = p_sitting.tenant_id
      and sitting_id = p_sitting.id) >= p_sitting.minimum then jsonb_agg(jsonb_build_object('code',item.value ->> 'code',
      'prompt',item.value ->> 'prompt','counts', protected.counts) order by item.position) end
  from jsonb_array_elements(p_sitting.items) with ordinality as item(value,position)
  cross join lateral (
    select case when count(*) filter (where tally.selections >= p_sitting.minimum) >= 2
      and coalesce(min(tally.selections), 0) >= p_sitting.minimum
      then jsonb_agg(jsonb_build_object('label',option.value ->> 'label','count',coalesce(tally.selections,0)) order by option.position) end as counts
    from jsonb_array_elements(item.value -> 'options') with ordinality as option(value,position)
    left join private.sweep_senate_pulse_tallies as tally on tally.tenant_id = p_sitting.tenant_id and tally.sitting_id = p_sitting.id
      and tally.item_code = item.value ->> 'code' and tally.option_code = option.value ->> 'code'
  ) as protected
$$;

create function private.sweep_senate_workspace(p_tenant uuid, p_sitting uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_role text := private.sweep_senate_role(p_tenant); v_now timestamptz := statement_timestamp();
  v_sitting private.sweep_senate_sittings%rowtype; v_published boolean; v_released boolean; v_summary jsonb; v_action jsonb;
begin
  if v_role is null then return null; end if;
  if p_sitting is null then
    return jsonb_build_object('role',v_role,'sittings', (select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title) order by opens_at desc,id),'[]'::jsonb)
      from (select id,title,opens_at from private.sweep_senate_sittings where tenant_id=p_tenant order by opens_at desc,id limit 30) as listed));
  end if;
  select * into v_sitting from private.sweep_senate_sittings where tenant_id=p_tenant and id=p_sitting;
  if not found then return null; end if;
  select exists (select 1 from private.sweep_senate_publications where tenant_id=p_tenant and sitting_id=p_sitting),
    exists (select 1 from private.sweep_senate_pulse_releases where tenant_id=p_tenant and sitting_id=p_sitting) into v_published,v_released;
  if v_published and v_now >= v_sitting.closes_at and v_now < v_sitting.deletion_at and (v_released or v_role='DISCLOSURE') then
    v_summary := private.sweep_senate_protected_summary(v_sitting);
  end if;
  if v_released then
    select jsonb_build_object('change',change_code,'dueOn',due_on,'completedAt',completed_at) into v_action
    from private.sweep_senate_follow_up where tenant_id=p_tenant and sitting_id=p_sitting;
  end if;
  return jsonb_build_object('role',v_role,'title',v_sitting.title,'edition',v_sitting.edition,'language',v_sitting.language,
    'items',v_sitting.items,'alternative',v_sitting.accessible_alternative,'notice',v_sitting.notice,
    'opensAt',v_sitting.opens_at,'closesAt',v_sitting.closes_at,'minimum',v_sitting.minimum,'published',v_published,
    'closed',v_now >= v_sitting.closes_at,'expired',v_now >= v_sitting.deletion_at,'released',v_released,
    'reference',case when v_published and v_now < v_sitting.closes_at then v_sitting.reference end,'summary',v_summary,
    'reviewHash',case when v_role='DISCLOSURE' and not v_released and v_summary is not null
      then encode(sha256(convert_to(v_summary::text,'UTF8')),'hex') end,'action',v_action);
end;
$$;

create function private.sweep_senate_transition(p_tenant uuid,p_sitting uuid,p_command text,p_change text,p_due date,p_review_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_role text; v_sitting private.sweep_senate_sittings%rowtype;
  v_summary jsonb; v_now timestamptz;
begin
  select assignment.role into v_role from private.sweep_senate_roles as assignment
  join public.sweep_memberships as member using (tenant_id,user_id)
  join public.sweep_tenants as tenant on tenant.id=assignment.tenant_id and tenant.is_active
  where assignment.tenant_id=p_tenant and assignment.user_id=auth.uid() and member.is_active
  for share of assignment,member,tenant;
  if not found then return 'unavailable'; end if;
  select * into v_sitting from private.sweep_senate_sittings where tenant_id=p_tenant and id=p_sitting for no key update;
  if not found then return 'unavailable'; end if;
  v_now := clock_timestamp();
  case p_command
    when 'PUBLISH' then
      if v_role not in ('SPONSOR','SECRETARIAT') or v_sitting.cleared_at > v_now or v_sitting.closes_at <= v_now
        or not exists (select 1 from private.sweep_senate_roles as assignment join public.sweep_memberships as member using (tenant_id,user_id)
          where assignment.tenant_id=p_tenant and assignment.user_id=v_sitting.cleared_by and assignment.role='DISCLOSURE' and member.is_active) then return 'unavailable'; end if;
      insert into private.sweep_senate_publications(tenant_id,sitting_id,published_by) values(p_tenant,p_sitting,auth.uid()) on conflict do nothing;
    when 'RELEASE' then
      if v_role <> 'DISCLOSURE' or v_now < v_sitting.closes_at or v_now >= v_sitting.deletion_at then return 'unavailable'; end if;
      perform 1 from private.sweep_senate_publications where tenant_id=p_tenant and sitting_id=p_sitting for update;
      if not found then return 'unavailable'; end if;
      v_summary := private.sweep_senate_protected_summary(v_sitting);
      if not exists (select 1 from jsonb_array_elements(v_summary) as question(value) where jsonb_typeof(question.value -> 'counts')='array') then return 'withheld'; end if;
      if exists (select 1 from private.sweep_senate_pulse_releases where tenant_id=p_tenant and sitting_id=p_sitting and reviewed_hash=p_review_hash) then return 'already_recorded'; end if;
      if p_review_hash is distinct from encode(sha256(convert_to(v_summary::text,'UTF8')),'hex') then return 'conflict'; end if;
      insert into private.sweep_senate_pulse_releases(tenant_id,sitting_id,reviewed_by,reviewed_hash)
      values(p_tenant,p_sitting,auth.uid(),p_review_hash) on conflict do nothing;
    when 'ASSIGN' then
      if v_role <> 'SECRETARIAT' or p_due is null or not isfinite(p_due) or p_due < (v_now at time zone 'Africa/Lagos')::date
        or coalesce(p_change,'') not in ('papers-earlier','protected-breaks','prioritise-items','written-updates','improve-access')
        or not exists (select 1 from private.sweep_senate_pulse_releases where tenant_id=p_tenant and sitting_id=p_sitting) then return 'unavailable'; end if;
      insert into private.sweep_senate_follow_up(tenant_id,sitting_id,change_code,due_on,assigned_by) values(p_tenant,p_sitting,p_change,p_due,auth.uid()) on conflict do nothing;
      if not found and not exists (select 1 from private.sweep_senate_follow_up where tenant_id=p_tenant and sitting_id=p_sitting
        and change_code=p_change and due_on=p_due) then return 'conflict'; end if;
    when 'COMPLETE' then
      if v_role <> 'SECRETARIAT' then return 'unavailable'; end if;
      update private.sweep_senate_follow_up set completed_at=v_now where tenant_id=p_tenant and sitting_id=p_sitting and completed_at is null;
      if not found and not exists (select 1 from private.sweep_senate_follow_up where tenant_id=p_tenant and sitting_id=p_sitting) then return 'unavailable'; end if;
    else return 'unavailable';
  end case;
  if not found then return 'already_recorded'; end if;
  insert into public.sweep_audit_events(tenant_id,actor_id,classification,action,resource_type,resource_id)
  values(p_tenant,auth.uid(),'CLASS_B_ORGANIZATIONAL','SENATE_PULSE_' || p_command,'senate_sitting',p_sitting::text);
  return 'recorded';
end;
$$;

create function public.sweep_senate_workspace(p_tenant uuid,p_sitting uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_senate_workspace(p_tenant,p_sitting)
$$;
create function public.sweep_senate_transition(p_tenant uuid,p_sitting uuid,p_command text,p_change text,p_due date,p_review_hash text)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_senate_transition(p_tenant,p_sitting,p_command,p_change,p_due,p_review_hash)
$$;

create function private.sweep_run_senate_retention()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_sitting record; v_processed integer := 0;
begin
  for v_sitting in
    select publication.tenant_id, publication.sitting_id, sitting.deletion_at
    from private.sweep_senate_publications as publication
    join private.sweep_senate_sittings as sitting on sitting.tenant_id=publication.tenant_id and sitting.id=publication.sitting_id
    join private.sweep_rsu_aggregate_retention_workers as worker on worker.tenant_id=publication.tenant_id
    where worker.worker_login=session_user and sitting.deletion_at <= statement_timestamp() and publication.purged_at is null
    order by sitting.deletion_at,publication.tenant_id,publication.sitting_id limit 50 for update of publication skip locked for share of worker
  loop
    delete from private.sweep_senate_pulse_receipts where tenant_id=v_sitting.tenant_id and sitting_id=v_sitting.sitting_id;
    delete from private.sweep_senate_pulse_tallies where tenant_id=v_sitting.tenant_id and sitting_id=v_sitting.sitting_id;
    update private.sweep_senate_publications set purged_at=clock_timestamp() where tenant_id=v_sitting.tenant_id and sitting_id=v_sitting.sitting_id;
    insert into public.sweep_audit_events(tenant_id,actor_id,classification,action,resource_type,resource_id,details)
    values(v_sitting.tenant_id,null,'CLASS_B_ORGANIZATIONAL','SENATE_PULSE_DATA_DELETED','senate_sitting',v_sitting.sitting_id::text,
      jsonb_build_object('dueAt',v_sitting.deletion_at));
    v_processed := v_processed+1;
  end loop;
  return v_processed;
end;
$$;

create role sweep_senate_pulse_intake nologin;
grant usage on schema private to sweep_senate_pulse_intake;
revoke all on function private.sweep_senate_definition_valid(jsonb), private.sweep_senate_role(uuid),
  private.sweep_senate_public_pulse(uuid),private.sweep_senate_submit(uuid,text,bytea,bytea,jsonb),
  private.sweep_senate_protected_summary(private.sweep_senate_sittings),
  private.sweep_senate_workspace(uuid,uuid),public.sweep_senate_workspace(uuid,uuid),private.sweep_run_senate_retention(),
  private.sweep_senate_transition(uuid,uuid,text,text,date,text),public.sweep_senate_transition(uuid,uuid,text,text,date,text)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_senate_public_pulse(uuid), private.sweep_senate_submit(uuid,text,bytea,bytea,jsonb) to sweep_senate_pulse_intake;
grant execute on function private.sweep_senate_workspace(uuid,uuid),public.sweep_senate_workspace(uuid,uuid),
  private.sweep_senate_transition(uuid,uuid,text,text,date,text),public.sweep_senate_transition(uuid,uuid,text,text,date,text) to authenticated;
grant execute on function private.sweep_run_senate_retention() to sweep_rsu_aggregate_retention;
