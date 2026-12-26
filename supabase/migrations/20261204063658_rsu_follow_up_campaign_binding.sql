create table private.sweep_rsu_follow_up_campaigns (
  tenant_id uuid not null,
  draft_id uuid not null,
  host_revision integer not null,
  action_id uuid not null,
  window_revision integer not null,
  policy jsonb not null,
  population_version text not null,
  published_campaign_id uuid,
  primary key (tenant_id,draft_id,host_revision),
  foreign key (tenant_id,draft_id,host_revision) references public.sweep_host_campaign_review_copies(tenant_id,draft_id,revision),
  foreign key (tenant_id,action_id,window_revision) references private.sweep_rsu_follow_up_window_decisions(tenant_id,action_id,revision),
  foreign key (tenant_id,published_campaign_id) references private.sweep_host_collections(tenant_id,reference),
  unique (tenant_id,published_campaign_id)
);

create index sweep_rsu_follow_up_campaign_decision_idx on private.sweep_rsu_follow_up_campaigns(tenant_id,action_id,window_revision);
create unique index sweep_rsu_follow_up_one_publication_idx on private.sweep_rsu_follow_up_campaigns(tenant_id,action_id,window_revision)
  where published_campaign_id is not null;
alter table private.sweep_rsu_follow_up_campaigns enable row level security;
alter table private.sweep_rsu_follow_up_campaigns force row level security;
revoke all on private.sweep_rsu_follow_up_campaigns from public, anon, authenticated, service_role;

create function private.sweep_lock_rsu_follow_up_campaign_record()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.published_campaign_id is not null or new.published_campaign_id is null
    or (to_jsonb(old)-'published_campaign_id') is distinct from (to_jsonb(new)-'published_campaign_id') then
    raise exception 'The saved follow-up link is immutable' using errcode='55000';
  end if;
  return new;
end;
$$;
create trigger sweep_rsu_follow_up_campaign_immutable before update on private.sweep_rsu_follow_up_campaigns
  for each row execute function private.sweep_lock_rsu_follow_up_campaign_record();

-- The exact dates and instrument must match. The policy and population come
-- from the closed-wave registry for the released baseline.
create function private.sweep_matching_rsu_follow_up_windows(p_tenant uuid,p_draft uuid,p_revision integer)
returns table(action_id uuid, window_revision integer, title text, opens_on date, closes_on date, policy jsonb, population_version text)
language sql stable security invoker set search_path = '' as $$
  select plan.id, approved.revision, plan.proposed_change, approved.opens_on, approved.closes_on,
    source.policy, source.population_version
  from public.sweep_host_campaign_review_copies as copy
  join private.sweep_rsu_action_plans as plan on plan.tenant_id=copy.tenant_id
  join private.sweep_rsu_release_waves as baseline on baseline.tenant_id=plan.tenant_id and baseline.snapshot_id=plan.snapshot_id
  join private.sweep_rsu_report_candidates as report on report.tenant_id=baseline.tenant_id and report.id=baseline.snapshot_id
  join private.sweep_rsu_closed_wave_sources as source on source.tenant_id=baseline.tenant_id and source.snapshot_id=baseline.snapshot_id
  cross join lateral private.sweep_rsu_latest_follow_up_window(plan.tenant_id,plan.id) as approved
  where copy.tenant_id=p_tenant and copy.draft_id=p_draft and copy.revision=p_revision and copy.privacy_mode='anonymous'
    and approved.decision='APPROVE' and approved.current_decision
    and approved.opens_on=copy.opens_on and approved.closes_on=copy.closes_on
    and source.campaign_id=report.campaign_id and source.population_version=baseline.population_version
    and source.policy ->> 'version'=report.policy_version
    and private.sweep_host_collection_questionnaire(copy.tenant_id,copy.draft_id,copy.revision) ->> 'questionnaireVersion'=report.questionnaire_version
    and private.sweep_rsu_distribution_is_current(plan.tenant_id,plan.snapshot_id)
$$;

create function private.sweep_rsu_follow_up_campaign_is_current(p_tenant uuid,p_draft uuid,p_revision integer)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from private.sweep_rsu_follow_up_campaigns as link
    join private.sweep_matching_rsu_follow_up_windows(p_tenant,p_draft,p_revision) as approved
      on approved.action_id=link.action_id and approved.window_revision=link.window_revision
    where link.tenant_id=p_tenant and link.draft_id=p_draft and link.host_revision=p_revision
      and link.policy=approved.policy and link.population_version=approved.population_version
  )
$$;

create function private.sweep_read_host_rsu_follow_up(p_tenant uuid,p_draft uuid,p_revision integer)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('linked', link.action_id is not null,
    'blocked', (link.action_id is not null or (collection.reference is null and exists (
      select 1 from private.sweep_rsu_follow_up_campaigns where tenant_id=p_tenant and draft_id=p_draft
    ))) and not (link.action_id is not null and private.sweep_rsu_follow_up_campaign_is_current(p_tenant,p_draft,p_revision)
      and (collection.reference is not null
        or (review.data #>> '{copy,opens_on}')::date >= (statement_timestamp() at time zone 'Africa/Lagos')::date)
      and not exists (
        select 1 from private.sweep_rsu_follow_up_campaigns as used
        where used.tenant_id=p_tenant and used.action_id=link.action_id and used.window_revision=link.window_revision
          and used.published_campaign_id is not null and used.published_campaign_id is distinct from collection.reference
      )),
    'choices', case when (review.data ->> 'canSubmit')::boolean and (review.data ->> 'currentRevision')::boolean
        and review.data ->> 'notice' is null and link.action_id is null
      then (
        select coalesce(jsonb_agg(jsonb_build_object('actionId',approved.action_id,'revision',approved.window_revision,
          'title',approved.title,'opensOn',approved.opens_on,'closesOn',approved.closes_on)
          order by approved.title,approved.action_id), '[]'::jsonb)
        from private.sweep_matching_rsu_follow_up_windows(p_tenant,p_draft,p_revision) as approved
        cross join lateral private.sweep_rsu_follow_up_window_scope(p_tenant,approved.action_id) as scope
        where (scope.may_propose or scope.may_decide) and approved.opens_on >= (statement_timestamp() at time zone 'Africa/Lagos')::date
          and not exists (
            select 1 from private.sweep_rsu_follow_up_campaigns as used
            where used.tenant_id=p_tenant and used.action_id=approved.action_id and used.window_revision=approved.window_revision
              and used.published_campaign_id is not null
          )
      ) else '[]'::jsonb end)
  from (select private.sweep_read_host_publication_review(p_tenant,p_draft,p_revision) as data) as review
  left join private.sweep_rsu_follow_up_campaigns as link on link.tenant_id=p_tenant and link.draft_id=p_draft and link.host_revision=p_revision
  left join private.sweep_host_collections as collection on collection.tenant_id=p_tenant and collection.draft_id=p_draft and collection.revision=p_revision
  where review.data is not null
$$;

create function private.sweep_bind_host_rsu_follow_up(p_tenant uuid,p_draft uuid,p_revision integer,p_action uuid,p_window integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_review jsonb;
  v_match record;
  v_existing private.sweep_rsu_follow_up_campaigns%rowtype;
begin
  if private.sweep_host_review_tool_scope(p_tenant,p_draft,p_revision) is null then return 'unavailable'; end if;
  perform 1 from public.sweep_host_campaign_drafts as draft
  join public.sweep_memberships as member on member.tenant_id=draft.tenant_id and member.user_id=(select auth.uid()) and member.is_active
  where draft.tenant_id=p_tenant and draft.id=p_draft and draft.revision=p_revision
  for no key update of draft for share of member;
  if not found or not private.sweep_lock_rsu_follow_up_window(p_tenant,p_action)
    or not exists (select 1 from private.sweep_rsu_follow_up_window_scope(p_tenant,p_action) where may_propose or may_decide) then return 'unavailable'; end if;
  v_review := private.sweep_read_host_publication_review(p_tenant,p_draft,p_revision);
  if v_review -> 'canSubmit' is distinct from 'true'::jsonb then return 'unavailable'; end if;
  select * into v_existing from private.sweep_rsu_follow_up_campaigns where tenant_id=p_tenant and draft_id=p_draft and host_revision=p_revision;
  if found then
    if v_existing.action_id=p_action and v_existing.window_revision=p_window then return 'already_bound'; end if;
    return 'conflict';
  end if;
  if v_review ->> 'notice' is not null then return 'conflict'; end if;
  if exists (select 1 from private.sweep_rsu_follow_up_campaigns where tenant_id=p_tenant and draft_id=p_draft and action_id<>p_action)
    then return 'conflict'; end if;
  select * into v_match from private.sweep_matching_rsu_follow_up_windows(p_tenant,p_draft,p_revision)
  where action_id=p_action and window_revision=p_window;
  if not found or v_match.opens_on < (clock_timestamp() at time zone 'Africa/Lagos')::date or exists (
    select 1 from private.sweep_rsu_follow_up_campaigns
    where tenant_id=p_tenant and action_id=p_action and window_revision=p_window and published_campaign_id is not null
  ) then return 'not_ready'; end if;

  insert into private.sweep_rsu_follow_up_campaigns(tenant_id,draft_id,host_revision,action_id,window_revision,policy,population_version)
  values(p_tenant,p_draft,p_revision,p_action,p_window,v_match.policy,v_match.population_version);
  insert into public.sweep_audit_events(tenant_id,actor_id,action,classification,resource_type,resource_id,details)
  values(p_tenant,auth.uid(),'RSU_FOLLOW_UP_CAMPAIGN_BOUND','CLASS_B_ORGANIZATIONAL','host_campaign_draft',p_draft::text,
    jsonb_build_object('revision',p_revision,'actionId',p_action,'windowRevision',p_window));
  return 'bound';
end;
$$;

create function private.sweep_guard_rsu_follow_up_review()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(to_jsonb(new) ->> 'decision','approved')='approved' and exists (
    select 1 from private.sweep_rsu_follow_up_campaigns
    where tenant_id=new.tenant_id and draft_id=new.draft_id
  ) and not private.sweep_rsu_follow_up_campaign_is_current(new.tenant_id,new.draft_id,new.revision) then
    raise exception 'Campaign review requires a current follow-up window' using errcode='23514';
  end if;
  return new;
end;
$$;
create trigger sweep_rsu_follow_up_review_guard before insert on private.sweep_host_publication_decisions
  for each row execute function private.sweep_guard_rsu_follow_up_review();
create trigger sweep_rsu_follow_up_submission_guard before insert on private.sweep_host_publication_submissions
  for each row execute function private.sweep_guard_rsu_follow_up_review();

-- Protect the original publication operation and grant without changing its
-- callers. Ordinary campaigns have no follow-up link and keep their own flow.
create function private.sweep_confirm_rsu_follow_up_publication()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_link private.sweep_rsu_follow_up_campaigns%rowtype;
begin
  select * into v_link from private.sweep_rsu_follow_up_campaigns
  where tenant_id=new.tenant_id and draft_id=new.draft_id and host_revision=new.revision;
  if not found then
    if exists (select 1 from private.sweep_rsu_follow_up_campaigns where tenant_id=new.tenant_id and draft_id=new.draft_id) then
      raise exception 'This revision needs its own approved follow-up link' using errcode='23514';
    end if;
    return new;
  end if;
  perform 1 from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_report_distributions as distribution on distribution.tenant_id=plan.tenant_id and distribution.snapshot_id=plan.snapshot_id
  join private.sweep_rsu_follow_up_window_decisions as decision on decision.tenant_id=plan.tenant_id
    and decision.action_id=plan.id and decision.revision=v_link.window_revision
  join private.sweep_rsu_report_reviewers as reviewer on reviewer.tenant_id=decision.tenant_id and reviewer.user_id=decision.decided_by
  join public.sweep_memberships as member on member.tenant_id=reviewer.tenant_id and member.user_id=reviewer.user_id
  where plan.tenant_id=new.tenant_id and plan.id=v_link.action_id
  for share of plan, distribution, reviewer, member;
  if not found or not private.sweep_rsu_follow_up_campaign_is_current(new.tenant_id,new.draft_id,new.revision)
    or exists (select 1 from public.sweep_host_campaign_review_copies as copy
      where copy.tenant_id=new.tenant_id and copy.draft_id=new.draft_id and copy.revision=new.revision
        and copy.opens_on < (clock_timestamp() at time zone 'Africa/Lagos')::date) then
    raise exception 'The approved follow-up window is unavailable' using errcode='23514';
  end if;

  update private.sweep_rsu_follow_up_campaigns set published_campaign_id=new.reference
  where tenant_id=new.tenant_id and draft_id=new.draft_id and host_revision=new.revision;
  return new;
end;
$$;
create trigger sweep_rsu_follow_up_publication_guard after insert on private.sweep_host_collections
  for each row execute function private.sweep_confirm_rsu_follow_up_publication();

create or replace function private.sweep_load_open_host_collection(p_reference uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', collection.reference, 'title', copy.title, 'notice', submission.privacy_notice,
    'supportDirectoryId', evidence.material -> 'supportDirectoryId',
    'definition', private.sweep_host_collection_questionnaire(copy.tenant_id, copy.draft_id, copy.revision),
    'presentation', private.sweep_host_collection_presentation(copy.tenant_id, copy.draft_id, copy.revision))
  from private.sweep_host_collections as collection
  join public.sweep_tenants as tenant on tenant.id = collection.tenant_id and tenant.is_active
  join public.sweep_host_campaign_review_copies as copy using (tenant_id, draft_id, revision)
  join private.sweep_host_publication_submissions as submission using (tenant_id, draft_id, revision)
  left join private.sweep_rsu_follow_up_campaigns as follow_up on follow_up.tenant_id=collection.tenant_id and follow_up.published_campaign_id=collection.reference
  cross join lateral (select private.sweep_host_publication_material(copy.tenant_id, copy.draft_id, copy.revision) as material) as evidence
  where collection.reference = p_reference and collection.closed_at is null and copy.privacy_mode = 'anonymous'
    and (statement_timestamp() at time zone 'Africa/Lagos')::date between copy.opens_on and copy.closes_on
    and evidence.material #> '{tool,current}' = 'true'::jsonb and evidence.material ->> 'supportDirectoryId' is not null
    and (follow_up.action_id is null or private.sweep_rsu_follow_up_campaign_is_current(copy.tenant_id,copy.draft_id,copy.revision))
$$;

create function private.sweep_validate_rsu_follow_up_report_source()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.sweep_rsu_follow_up_campaigns as linked
    where linked.tenant_id=new.tenant_id and linked.published_campaign_id=new.campaign_id
      and (linked.population_version<>new.population_version or linked.policy<>new.policy)) then
    raise exception 'The follow-up reporting policy and population must match the baseline' using errcode='23514';
  end if;
  return new;
end;
$$;
create trigger sweep_rsu_follow_up_report_source_guard before insert on private.sweep_rsu_closed_wave_sources
  for each row execute function private.sweep_validate_rsu_follow_up_report_source();

-- A scheduled wave can be compared for its authorised action only.
create or replace function private.sweep_comparable_rsu_action_pair(
  p_tenant uuid, p_action uuid, p_follow_up_snapshot uuid, p_follow_up_finding text
)
returns table (baseline_snapshot_id uuid, baseline_finding_code text, outcome jsonb)
language sql stable security invoker set search_path = '' as $$
  select baseline.snapshot_id, baseline.finding_code, jsonb_build_object(
    'actionId', plan.id, 'measureCode', baseline.measure_code, 'measureVersion', baseline.measure_version,
    'unit', baseline.measure_unit, 'targetValue', plan.target_value, 'difference', comparison.difference,
    'baseline', jsonb_build_object(
      'reportReleaseId', baseline.snapshot_id, 'findingId', baseline.finding_code,
      'campaignId', baseline_report.campaign_id, 'value', baseline.baseline_value, 'validSubmissions', baseline.valid_submissions
    ),
    'followUp', jsonb_build_object(
      'reportReleaseId', follow_up.snapshot_id, 'findingId', follow_up.finding_code,
      'campaignId', follow_up_report.campaign_id, 'value', follow_up.baseline_value, 'validSubmissions', follow_up.valid_submissions
    ),
    'interpretation', 'Observed difference between survey waves. Staff participation and other circumstances may vary between waves.'
  )
  from private.sweep_rsu_action_plans as plan
  join private.sweep_rsu_action_delivery as delivery on delivery.tenant_id = plan.tenant_id and delivery.action_id = plan.id
  join private.sweep_rsu_released_findings as baseline on baseline.tenant_id = plan.tenant_id
    and baseline.snapshot_id = plan.snapshot_id and baseline.finding_code = plan.finding_code
  join private.sweep_rsu_release_waves as baseline_wave
    on baseline_wave.tenant_id = plan.tenant_id and baseline_wave.snapshot_id = baseline.snapshot_id
  join private.sweep_rsu_report_candidates as baseline_report
    on baseline_report.tenant_id = plan.tenant_id and baseline_report.id = baseline.snapshot_id
  join private.sweep_rsu_released_findings as follow_up
    on follow_up.tenant_id = plan.tenant_id and follow_up.snapshot_id = p_follow_up_snapshot and follow_up.finding_code = p_follow_up_finding
  join private.sweep_rsu_release_waves as follow_up_wave
    on follow_up_wave.tenant_id = plan.tenant_id and follow_up_wave.snapshot_id = follow_up.snapshot_id
  join private.sweep_rsu_report_candidates as follow_up_report
    on follow_up_report.tenant_id = plan.tenant_id and follow_up_report.id = follow_up.snapshot_id
  cross join lateral (select follow_up.baseline_value::numeric - baseline.baseline_value::numeric as difference) as comparison
  where plan.tenant_id = p_tenant and plan.id = p_action and delivery.completed_at is not null
    and baseline.snapshot_id <> follow_up.snapshot_id and baseline_report.campaign_id <> follow_up_report.campaign_id
    and baseline_wave.closed_on <= (delivery.started_at at time zone 'Africa/Lagos')::date
    and (delivery.completed_at at time zone 'Africa/Lagos')::date < follow_up_wave.opened_on
    and follow_up_wave.closed_on <= (statement_timestamp() at time zone 'Africa/Lagos')::date
    and baseline.population_code = follow_up.population_code and baseline_wave.population_version = follow_up_wave.population_version
    and baseline_report.questionnaire_version = follow_up_report.questionnaire_version
    and baseline_report.policy_version = follow_up_report.policy_version
    and (baseline.measure_code, baseline.measure_version, baseline.measure_unit) =
      (follow_up.measure_code, follow_up.measure_version, follow_up.measure_unit)
    and not exists (
      select 1 from private.sweep_rsu_follow_up_campaigns as link
      where link.tenant_id=plan.tenant_id and link.published_campaign_id=follow_up_report.campaign_id
        and link.action_id<>plan.id
    )
    and abs(comparison.difference) <= '1.7976931348623157e308'::numeric
$$;

create function public.sweep_read_host_rsu_follow_up(p_tenant uuid,p_draft uuid,p_revision integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.sweep_read_host_rsu_follow_up(p_tenant,p_draft,p_revision)
$$;
create function public.sweep_bind_host_rsu_follow_up(p_tenant uuid,p_draft uuid,p_revision integer,p_action uuid,p_window integer)
returns text language sql security invoker set search_path = '' as $$
  select private.sweep_bind_host_rsu_follow_up(p_tenant,p_draft,p_revision,p_action,p_window)
$$;
revoke all on function private.sweep_lock_rsu_follow_up_campaign_record(), private.sweep_matching_rsu_follow_up_windows(uuid,uuid,integer),
  private.sweep_rsu_follow_up_campaign_is_current(uuid,uuid,integer), private.sweep_confirm_rsu_follow_up_publication(),
  private.sweep_guard_rsu_follow_up_review(),
  private.sweep_validate_rsu_follow_up_report_source(), private.sweep_read_host_rsu_follow_up(uuid,uuid,integer),
  public.sweep_read_host_rsu_follow_up(uuid,uuid,integer), private.sweep_bind_host_rsu_follow_up(uuid,uuid,integer,uuid,integer),
  public.sweep_bind_host_rsu_follow_up(uuid,uuid,integer,uuid,integer) from public, anon, authenticated, service_role;
grant execute on function private.sweep_read_host_rsu_follow_up(uuid,uuid,integer), public.sweep_read_host_rsu_follow_up(uuid,uuid,integer),
  private.sweep_bind_host_rsu_follow_up(uuid,uuid,integer,uuid,integer), public.sweep_bind_host_rsu_follow_up(uuid,uuid,integer,uuid,integer)
  to authenticated;
