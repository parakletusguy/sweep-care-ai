-- A plan registers the exact proposed recipient list. The reviewed copy keeps
-- a content hash and source links without duplicating an aggregate payload.
create table private.sweep_rsu_programme_summary_plans (
  tenant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  action_id uuid not null,
  audience text not null check (audience in ('LEADERSHIP','DONOR','IMPLEMENTATION','PARTICIPANT')),
  recipients uuid[] not null check (cardinality(recipients) between 1 and 100 and array_position(recipients,null) is null),
  comparison_id uuid,
  expires_at timestamptz not null check (isfinite(expires_at)),
  primary key (tenant_id,id),
  foreign key (tenant_id,action_id) references private.sweep_rsu_action_programmes(tenant_id,action_id),
  foreign key (tenant_id,comparison_id) references private.sweep_rsu_action_comparisons(tenant_id,id),
  check (comparison_id is null or audience in ('LEADERSHIP','DONOR'))
);
create index sweep_rsu_programme_summary_plans_action_idx on private.sweep_rsu_programme_summary_plans(tenant_id,action_id);
create index sweep_rsu_programme_summary_plans_comparison_idx on private.sweep_rsu_programme_summary_plans(tenant_id,comparison_id) where comparison_id is not null;

create table private.sweep_rsu_programme_summary_copies (
  tenant_id uuid not null,
  id uuid not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  prepared_by uuid not null references auth.users(id),
  prepared_at timestamptz not null default now(),
  primary key (tenant_id,id),
  foreign key (tenant_id,id) references private.sweep_rsu_programme_summary_plans(tenant_id,id)
);
create table private.sweep_rsu_programme_summary_reviews (
  tenant_id uuid not null,
  id uuid not null,
  role text not null check (role in ('PRIVACY_LEAD','METHODS_REVIEWER')),
  reviewer_id uuid not null references auth.users(id),
  decision text not null check (decision in ('APPROVE','REQUEST_CHANGES')),
  decided_at timestamptz not null default now(),
  primary key (tenant_id,id,role),
  unique (tenant_id,id,reviewer_id),
  foreign key (tenant_id,id) references private.sweep_rsu_programme_summary_copies(tenant_id,id)
);
create table private.sweep_rsu_programme_summary_releases (
  tenant_id uuid not null,
  id uuid not null,
  released_by uuid not null references auth.users(id),
  released_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  primary key (tenant_id,id),
  foreign key (tenant_id,id) references private.sweep_rsu_programme_summary_copies(tenant_id,id)
);

do $$
declare table_name text;
begin
  foreach table_name in array array['sweep_rsu_programme_summary_plans','sweep_rsu_programme_summary_copies',
    'sweep_rsu_programme_summary_reviews','sweep_rsu_programme_summary_releases'] loop
    execute format('alter table private.%I enable row level security', table_name);
    execute format('alter table private.%I force row level security', table_name);
    execute format('revoke all on private.%I from public, anon, authenticated, service_role', table_name);
    if table_name <> 'sweep_rsu_programme_summary_releases' then
      execute format('create trigger sweep_summary_immutable before update on private.%I for each row execute function private.sweep_reject_immutable_row()', table_name);
    end if;
  end loop;
end;
$$;

create function private.sweep_rsu_programme_summary_context(p_tenant uuid, p_action uuid)
returns table (role text, can_prepare boolean, snapshot_id uuid)
language sql stable set search_path = '' as $$
  select reviewer.review_role, (plan.owner_id = member.user_id or (plan.created_by = member.user_id and audience.can_plan_actions)), plan.snapshot_id
  from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_action_programmes as programme on programme.tenant_id=plan.tenant_id and programme.action_id=plan.id
  join private.sweep_rsu_report_release_audience as audience on audience.tenant_id=plan.tenant_id and audience.snapshot_id=plan.snapshot_id
    and audience.user_id=(select auth.uid())
  join public.sweep_memberships as member on member.tenant_id=audience.tenant_id and member.user_id=audience.user_id and member.is_active
  join public.sweep_tenants as tenant on tenant.id=plan.tenant_id and tenant.is_active
  left join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id=plan.tenant_id and reviewer.user_id=member.user_id
  where plan.tenant_id=p_tenant and plan.id=p_action and (plan.owner_id=member.user_id
    or (plan.created_by=member.user_id and audience.can_plan_actions) or reviewer.review_role in ('PRIVACY_LEAD','METHODS_REVIEWER','VICE_CHANCELLOR'))
$$;

create function private.sweep_rsu_programme_summary_content(p_tenant uuid,p_summary uuid)
returns text language plpgsql stable set search_path = '' as $$
declare v_data record; v_outcome jsonb; v_milestones text; v_result text;
begin
  select summary.audience,summary.comparison_id,plan.id as action_id,plan.snapshot_id,plan.proposed_change,plan.review_on,
    plan.budget_currency,plan.budget_minor_units,plan.target_value,finding.measure_code,finding.measure_version,finding.measure_unit,
    finding.affected_group,finding.population_code,source.title,source.url,source.programme_responsible_role as responsible_role,
    source.programme_success_criterion as success_criterion,programme.partners,programme.delivery_plan,
    delivery.completed_at,delivery.spent_minor_units,baseline.opened_on,baseline.closed_on
  into v_data
  from private.sweep_rsu_programme_summary_plans as summary
  join private.sweep_rsu_action_plans as plan on plan.tenant_id=summary.tenant_id and plan.id=summary.action_id
  join private.sweep_rsu_action_programmes as programme on programme.tenant_id=plan.tenant_id and programme.action_id=plan.id
  join private.sweep_rsu_action_sponsor_decisions as approval on approval.tenant_id=plan.tenant_id and approval.action_id=plan.id and approval.decision='APPROVE'
  join private.sweep_rsu_released_findings as finding on finding.tenant_id=plan.tenant_id
    and finding.snapshot_id=plan.snapshot_id and finding.finding_code=plan.finding_code
  join private.sweep_rsu_release_waves as baseline on baseline.tenant_id=plan.tenant_id and baseline.snapshot_id=plan.snapshot_id
  join public.sweep_knowledge_resources as source on source.tenant_id=programme.tenant_id and source.id=programme.option_id
  left join private.sweep_rsu_action_delivery as delivery on delivery.tenant_id=plan.tenant_id and delivery.action_id=plan.id
  where summary.tenant_id=p_tenant and summary.id=p_summary and summary.expires_at>statement_timestamp()
    and source.is_active and source.review_due_on>=current_date and private.sweep_rsu_distribution_is_current(plan.tenant_id,plan.snapshot_id);
  if not found or (v_data.audience <> 'IMPLEMENTATION' and v_data.completed_at is null) then return null; end if;
  if v_data.audience in ('DONOR','PARTICIPANT') and v_data.population_code is distinct from
    encode(sha256(convert_to('{"scope":"rsu"}'::jsonb::text,'UTF8')),'hex') then return null; end if;

  if v_data.comparison_id is not null then
    select pair.outcome into v_outcome from private.sweep_rsu_action_comparisons as comparison
    cross join lateral private.sweep_comparable_rsu_action_pair(p_tenant,v_data.action_id,comparison.follow_up_snapshot_id,comparison.follow_up_finding_code) as pair
    where comparison.tenant_id=p_tenant and comparison.id=v_data.comparison_id and comparison.action_id=v_data.action_id
      and comparison.baseline_snapshot_id=v_data.snapshot_id and comparison.baseline_finding_code=pair.baseline_finding_code
      and private.sweep_rsu_distribution_is_current(p_tenant,comparison.follow_up_snapshot_id)
      and (select count(*)=2 from private.sweep_rsu_follow_up_decisions(p_tenant,comparison.id) where current_assignment and decision='APPROVE');
    if v_outcome is null then return null; end if;
  end if;

  if v_data.audience = 'IMPLEMENTATION' then
    select string_agg(format('%s  %s (%s)',position,title,to_char(due_on,'YYYY-MM-DD')), E'\n' order by position)
      into v_milestones from private.sweep_rsu_action_milestones where tenant_id=p_tenant and action_id=v_data.action_id;
    return concat_ws(E'\n\n','Programme implementation plan',v_data.title,
      E'Proposed change\n' || v_data.proposed_change, E'Affected group\n' || v_data.affected_group,
      E'Responsible role\n' || v_data.responsible_role, E'Delivery partners\n' || v_data.partners,
      E'Delivery arrangements\n' || v_data.delivery_plan, E'Milestones\n' || v_milestones,
      'Deadline ' || to_char(v_data.review_on,'YYYY-MM-DD'),
      format('Budget %s %s minor units',v_data.budget_currency,v_data.budget_minor_units),
      E'Follow-up measure\n' || v_data.measure_code || ' · ' || v_data.measure_version,
      format('Target %s %s',v_data.target_value,v_data.measure_unit), E'Success criterion\n' || v_data.success_criterion,
      E'Reviewed source\n' || v_data.url) || E'\n';
  end if;

  if v_data.audience = 'PARTICIPANT' then
    return concat_ws(E'\n\n','You said, we did',v_data.title,
      E'You said\nThe overall staff survey identified an issue for review in ' || replace(v_data.measure_code,'-',' ') || '.',
      E'We did\n' || v_data.proposed_change,
      'Delivery recorded on ' || to_char(v_data.completed_at at time zone 'Africa/Lagos','YYYY-MM-DD'),
      'We will review what changed using comparable group findings.') || E'\n';
  end if;

  select count(*)::text into v_milestones from private.sweep_rsu_action_milestone_completions where tenant_id=p_tenant and action_id=v_data.action_id;
  v_result := case when v_outcome is null then 'A comparable follow-up result is pending or unavailable for this brief.'
    else concat_ws(E'\n',format('Measure %s (%s)',v_outcome ->> 'measureCode',v_outcome ->> 'measureVersion'),
      format('Baseline %s %s, from %s valid submissions',v_outcome #>> '{baseline,value}',v_outcome ->> 'unit',v_outcome #>> '{baseline,validSubmissions}'),
      format('Follow-up %s %s, from %s valid submissions',v_outcome #>> '{followUp,value}',v_outcome ->> 'unit',v_outcome #>> '{followUp,validSubmissions}'),
      format('Observed difference %s %s',v_outcome ->> 'difference',case when v_outcome ->> 'unit'='percent' then 'percentage points' else v_outcome ->> 'unit' end),
      v_outcome ->> 'interpretation') end;
  return concat_ws(E'\n\n',case when v_data.audience='LEADERSHIP' then 'Leadership programme brief' else 'Donor programme brief' end,v_data.title,
    case when v_data.audience='LEADERSHIP' then E'Affected group\n' || v_data.affected_group end,
    format('Baseline survey window %s to %s (West Africa Time)',to_char(v_data.opened_on,'YYYY-MM-DD'),to_char(v_data.closed_on,'YYYY-MM-DD')),
    concat_ws(E'\n','Programme delivery',v_data.proposed_change,format('Recorded milestones completed %s',v_milestones),
      format('Budget %s %s minor units',v_data.budget_currency,v_data.budget_minor_units),
      format('Recorded spend %s %s minor units',v_data.budget_currency,v_data.spent_minor_units)),
    E'Wellbeing measurement\n' || v_result, E'Reviewed source\n' || v_data.url) || E'\n';
end;
$$;

create function private.sweep_rsu_programme_summary_reviews_current(p_tenant uuid,p_summary uuid,p_snapshot uuid)
returns boolean language sql stable set search_path = '' as $$
  select count(*)=2 from private.sweep_rsu_programme_summary_reviews as decision
  join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id=decision.tenant_id and reviewer.user_id=decision.reviewer_id and reviewer.review_role=decision.role
  join public.sweep_memberships as member on member.tenant_id=reviewer.tenant_id and member.user_id=reviewer.user_id and member.is_active
  join private.sweep_rsu_report_release_audience as audience on audience.tenant_id=decision.tenant_id and audience.snapshot_id=p_snapshot and audience.user_id=decision.reviewer_id
  where decision.tenant_id=p_tenant and decision.id=p_summary and decision.decision='APPROVE'
$$;

create function private.sweep_rsu_programme_summary_pair_access(p_tenant uuid,p_comparison uuid,p_actor uuid)
returns boolean language sql stable set search_path = '' as $$
  select p_comparison is null or exists (select 1 from private.sweep_rsu_action_comparisons as pair
    join private.sweep_rsu_report_release_audience as audience on audience.tenant_id=pair.tenant_id and audience.snapshot_id=pair.follow_up_snapshot_id
    where pair.tenant_id=p_tenant and pair.id=p_comparison and audience.user_id=p_actor)
$$;

create function private.sweep_rsu_programme_summary_deadline(p_plan private.sweep_rsu_programme_summary_plans,p_snapshot uuid)
returns timestamptz language sql stable set search_path = '' as $$
  select least(p_plan.expires_at, min(private.sweep_rsu_aggregate_deadline(distribution.released_at,manifest.expires_at)))
  from private.sweep_rsu_report_distributions as distribution
  join private.sweep_rsu_release_manifests as manifest on manifest.tenant_id=distribution.tenant_id
    and manifest.snapshot_id=distribution.snapshot_id and manifest.id=distribution.manifest_id
  where distribution.tenant_id=p_plan.tenant_id and distribution.snapshot_id in (p_snapshot,
    (select follow_up_snapshot_id from private.sweep_rsu_action_comparisons as pair where pair.tenant_id=p_plan.tenant_id and pair.id=p_plan.comparison_id))
$$;

create function private.sweep_rsu_programme_summary_recipient(
  p_plan private.sweep_rsu_programme_summary_plans,p_snapshot uuid,p_actor uuid
) returns boolean language sql stable set search_path = '' as $$
  select p_actor=any(p_plan.recipients) and (
    p_plan.audience in ('DONOR','PARTICIPANT') or (
      exists (select 1 from private.sweep_rsu_report_release_audience where tenant_id=p_plan.tenant_id and snapshot_id=p_snapshot and user_id=p_actor)
      and private.sweep_rsu_programme_summary_pair_access(p_plan.tenant_id,p_plan.comparison_id,p_actor)
    )
  )
$$;

create function private.sweep_rsu_programme_summary_list(p_tenant uuid,p_action uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id',plan.id,'audience',plan.audience,
      'expiresAt',private.sweep_rsu_programme_summary_deadline(plan,scope.snapshot_id),
      'prepared',copy.id is not null,'released',release.id is not null,'withdrawn',release.withdrawn_at is not null) order by plan.expires_at,plan.id)
      from private.sweep_rsu_programme_summary_plans as plan
      left join private.sweep_rsu_programme_summary_copies as copy using (tenant_id,id)
      left join private.sweep_rsu_programme_summary_releases as release using (tenant_id,id)
      where plan.tenant_id=p_tenant and plan.action_id=p_action
        and private.sweep_rsu_programme_summary_pair_access(plan.tenant_id,plan.comparison_id,(select auth.uid()))),'[]'::jsonb)
  from private.sweep_rsu_programme_summary_context(p_tenant,p_action) as scope
$$;

create function private.sweep_rsu_programme_summary_read(p_tenant uuid,p_summary uuid,p_download boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid(); v_plan private.sweep_rsu_programme_summary_plans%rowtype;
  v_context record; v_authorized boolean; v_copy private.sweep_rsu_programme_summary_copies%rowtype;
  v_release private.sweep_rsu_programme_summary_releases%rowtype; v_snapshot uuid; v_body text; v_hash text;
begin
  if v_actor is null or not exists (select 1 from public.sweep_memberships as member join public.sweep_tenants as tenant
    on tenant.id=member.tenant_id and tenant.is_active where member.tenant_id=p_tenant and member.user_id=v_actor and member.is_active) then return null; end if;
  select * into v_plan from private.sweep_rsu_programme_summary_plans where tenant_id=p_tenant and id=p_summary;
  if not found then return null; end if;
  select * into v_context from private.sweep_rsu_programme_summary_context(p_tenant,v_plan.action_id);
  v_authorized := found and private.sweep_rsu_programme_summary_pair_access(p_tenant,v_plan.comparison_id,v_actor);
  select snapshot_id into v_snapshot from private.sweep_rsu_action_plans where tenant_id=p_tenant and id=v_plan.action_id;
  select * into v_copy from private.sweep_rsu_programme_summary_copies where tenant_id=p_tenant and id=p_summary;
  select * into v_release from private.sweep_rsu_programme_summary_releases where tenant_id=p_tenant and id=p_summary;

  if not v_authorized or p_download is true then
    if not (private.sweep_rsu_programme_summary_recipient(v_plan,v_snapshot,v_actor) and v_release.id is not null and v_release.withdrawn_at is null
      and private.sweep_rsu_programme_summary_reviews_current(p_tenant,p_summary,v_snapshot)) then return null; end if;
  end if;
  if v_authorized or v_release.withdrawn_at is null then v_body := private.sweep_rsu_programme_summary_content(p_tenant,p_summary); end if;
  v_hash := encode(sha256(convert_to(v_body,'UTF8')),'hex');
  if (not v_authorized or p_download is true) and (v_body is null or v_hash is distinct from v_copy.content_hash) then return null; end if;

  if p_download is true then
    insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id)
    values(p_tenant,v_actor,'RSU_PROGRAMME_SUMMARY_DOWNLOADED','CLASS_B_ORGANIZATIONAL','rsu_programme_summary',p_summary::text);
    return jsonb_build_object('audience',v_plan.audience,'body',v_body);
  end if;
  if not v_authorized then return jsonb_build_object('audience',v_plan.audience,'body',v_body,'downloadable',true); end if;

  return jsonb_build_object('audience',v_plan.audience,'body',case when v_copy.id is null or v_hash=v_copy.content_hash then v_body end,
    'actionId',v_plan.action_id,'role',v_context.role,'canPrepare',v_context.can_prepare,
    'expiresAt',private.sweep_rsu_programme_summary_deadline(v_plan,v_snapshot),
    'prepared',v_copy.id is not null,'released',v_release.id is not null,'withdrawn',v_release.withdrawn_at is not null,
    'downloadable',private.sweep_rsu_programme_summary_recipient(v_plan,v_snapshot,v_actor) and v_release.id is not null and v_release.withdrawn_at is null
      and v_body is not null and v_hash=v_copy.content_hash and private.sweep_rsu_programme_summary_reviews_current(p_tenant,p_summary,v_snapshot),
    'hash',v_hash,'reviewsReady',private.sweep_rsu_programme_summary_reviews_current(p_tenant,p_summary,v_snapshot),
    'recipients',(select jsonb_agg(jsonb_build_object('id',entry.id,'name',profile.full_name,'active',coalesce(member.is_active,false)) order by entry.position)
      from unnest(v_plan.recipients) with ordinality as entry(id,position)
      left join public.sweep_memberships as member on member.tenant_id=p_tenant and member.user_id=entry.id
      left join public.sweep_profiles as profile on profile.id=member.user_id),
    'decisions',(select coalesce(jsonb_agg(jsonb_build_object('role',role,'decision',decision) order by role),'[]'::jsonb)
      from private.sweep_rsu_programme_summary_reviews where tenant_id=p_tenant and id=p_summary));
end;
$$;

create function private.sweep_rsu_programme_summary_transition(p_tenant uuid,p_summary uuid,p_command text,p_expected text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := auth.uid(); v_plan private.sweep_rsu_programme_summary_plans%rowtype; v_context record;
  v_copy private.sweep_rsu_programme_summary_copies%rowtype; v_hash text; v_recipient_count integer;
begin
  if v_actor is null or p_command is null or p_command not in ('PREPARE','APPROVE','REQUEST_CHANGES','RELEASE','WITHDRAW') then return 'unavailable'; end if;
  select * into v_plan from private.sweep_rsu_programme_summary_plans where tenant_id=p_tenant and id=p_summary for no key update;
  if not found then return 'unavailable'; end if;
  select * into v_context from private.sweep_rsu_programme_summary_context(p_tenant,v_plan.action_id);
  if not found then return 'unavailable'; end if;

  if p_command='WITHDRAW' then
    if coalesce(v_context.role,'') not in ('PRIVACY_LEAD','VICE_CHANCELLOR') then return 'unavailable'; end if;
    update private.sweep_rsu_programme_summary_releases set withdrawn_at=clock_timestamp()
    where tenant_id=p_tenant and id=p_summary and withdrawn_at is null;
    if not found then
      if exists (select 1 from private.sweep_rsu_programme_summary_releases where tenant_id=p_tenant and id=p_summary and withdrawn_at is not null) then return 'already_recorded'; end if;
      return 'unavailable';
    end if;
  else
    if not private.sweep_rsu_programme_summary_pair_access(p_tenant,v_plan.comparison_id,v_actor) then return 'unavailable'; end if;
    -- Hold the exact report releases in a consistent order through the decision.
    perform 1 from private.sweep_rsu_report_distributions as distribution where distribution.tenant_id=p_tenant
      and distribution.snapshot_id in (v_context.snapshot_id,(select follow_up_snapshot_id from private.sweep_rsu_action_comparisons
        where tenant_id=p_tenant and id=v_plan.comparison_id)) order by distribution.snapshot_id for share;
    v_hash := encode(sha256(convert_to(private.sweep_rsu_programme_summary_content(p_tenant,p_summary),'UTF8')),'hex');
    if v_hash is null then return 'unavailable'; end if;
    if v_hash is distinct from p_expected then return 'conflict'; end if;
    select * into v_copy from private.sweep_rsu_programme_summary_copies where tenant_id=p_tenant and id=p_summary;
    if p_command <> 'PREPARE' and (v_copy.id is null or v_hash is distinct from v_copy.content_hash) then return 'conflict'; end if;
    if p_command in ('PREPARE','RELEASE') then
      perform 1 from public.sweep_memberships where tenant_id=p_tenant and user_id=any(v_plan.recipients) and is_active
      order by user_id for share;
      get diagnostics v_recipient_count = row_count;
      if v_recipient_count <> cardinality(v_plan.recipients) then return 'recipient_unavailable'; end if;
      if exists (select 1 from unnest(v_plan.recipients) as proposed(id)
        where not private.sweep_rsu_programme_summary_recipient(v_plan,v_context.snapshot_id,proposed.id)) then return 'recipient_unavailable'; end if;
    end if;
    case p_command
      when 'PREPARE' then
        if not v_context.can_prepare then return 'unavailable'; end if;
        if v_copy.id is not null and v_copy.content_hash is distinct from v_hash then return 'conflict'; end if;
        insert into private.sweep_rsu_programme_summary_copies(tenant_id,id,content_hash,prepared_by) values(p_tenant,p_summary,v_hash,v_actor)
        on conflict do nothing;
      when 'APPROVE','REQUEST_CHANGES' then
        if coalesce(v_context.role,'') not in ('PRIVACY_LEAD','METHODS_REVIEWER') or v_copy.prepared_by=v_actor then return 'unavailable'; end if;
        if exists (select 1 from private.sweep_rsu_programme_summary_reviews where tenant_id=p_tenant and id=p_summary
          and (role=v_context.role or reviewer_id=v_actor) and (reviewer_id<>v_actor or role<>v_context.role or decision<>p_command)) then return 'conflict'; end if;
        insert into private.sweep_rsu_programme_summary_reviews(tenant_id,id,role,reviewer_id,decision)
        values(p_tenant,p_summary,v_context.role,v_actor,p_command) on conflict do nothing;
      when 'RELEASE' then
        if v_context.role is distinct from 'VICE_CHANCELLOR' or not private.sweep_rsu_programme_summary_reviews_current(p_tenant,p_summary,v_context.snapshot_id) then return 'unavailable'; end if;
        insert into private.sweep_rsu_programme_summary_releases(tenant_id,id,released_by) values(p_tenant,p_summary,v_actor) on conflict do nothing;
    end case;
    if not found then return 'already_recorded'; end if;
  end if;
  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id)
  values(p_tenant,v_actor,'RSU_PROGRAMME_SUMMARY_' || p_command,'CLASS_B_ORGANIZATIONAL','rsu_programme_summary',p_summary::text);
  return 'recorded';
end;
$$;

create function public.sweep_rsu_programme_summary_list(p_tenant uuid,p_action uuid)
returns jsonb language sql security invoker set search_path = '' as $$ select private.sweep_rsu_programme_summary_list(p_tenant,p_action) $$;
create function public.sweep_rsu_programme_summary_read(p_tenant uuid,p_summary uuid,p_download boolean)
returns jsonb language sql security invoker set search_path = '' as $$ select private.sweep_rsu_programme_summary_read(p_tenant,p_summary,p_download) $$;
create function public.sweep_rsu_programme_summary_transition(p_tenant uuid,p_summary uuid,p_command text,p_expected text)
returns text language sql security invoker set search_path = '' as $$ select private.sweep_rsu_programme_summary_transition(p_tenant,p_summary,p_command,p_expected) $$;

revoke all on function private.sweep_rsu_programme_summary_context(uuid,uuid),private.sweep_rsu_programme_summary_content(uuid,uuid),
  private.sweep_rsu_programme_summary_pair_access(uuid,uuid,uuid),
  private.sweep_rsu_programme_summary_deadline(private.sweep_rsu_programme_summary_plans,uuid),
  private.sweep_rsu_programme_summary_recipient(private.sweep_rsu_programme_summary_plans,uuid,uuid),
  private.sweep_rsu_programme_summary_reviews_current(uuid,uuid,uuid),private.sweep_rsu_programme_summary_list(uuid,uuid),
  private.sweep_rsu_programme_summary_read(uuid,uuid,boolean),private.sweep_rsu_programme_summary_transition(uuid,uuid,text,text),
  public.sweep_rsu_programme_summary_list(uuid,uuid),public.sweep_rsu_programme_summary_read(uuid,uuid,boolean),
  public.sweep_rsu_programme_summary_transition(uuid,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function private.sweep_rsu_programme_summary_list(uuid,uuid),private.sweep_rsu_programme_summary_read(uuid,uuid,boolean),
  private.sweep_rsu_programme_summary_transition(uuid,uuid,text,text),public.sweep_rsu_programme_summary_list(uuid,uuid),
  public.sweep_rsu_programme_summary_read(uuid,uuid,boolean), public.sweep_rsu_programme_summary_transition(uuid,uuid,text,text) to authenticated;
