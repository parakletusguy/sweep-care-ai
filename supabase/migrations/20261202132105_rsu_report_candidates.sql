-- Fixed aggregate candidates awaiting institutional disclosure review.
create function private.sweep_rsu_report_code(p_value jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p_value) = 'string'
    and (p_value #>> '{}') ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$', false)
$$;

create function private.sweep_rsu_report_count(p_value jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_value) = 'number' and p_value::text ~ '^[0-9]{1,16}$'
    then p_value::text::numeric between 15 and 9007199254740991
    else false end
$$;

create function private.sweep_rsu_report_cells(p_cells jsonb, p_category_count integer)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  v_cell jsonb;
  v_value jsonb;
  v_count jsonb;
  v_scope jsonb;
  v_seen jsonb := '[]'::jsonb;
  v_fields text[];
  v_count_field text := case when p_category_count = 0 then 'validSubmissions' else 'counts' end;
begin
  if jsonb_typeof(p_cells) is distinct from 'array' or (p_cells -> 0 ->> 'scope') is distinct from 'rsu' then
    return false;
  end if;
  for v_cell in select value from jsonb_array_elements(p_cells) loop
    if jsonb_typeof(v_cell) is distinct from 'object' then return false; end if;
    case v_cell ->> 'scope'
      when 'rsu' then v_fields := array['scope'];
      when 'faculty' then
        if not private.sweep_rsu_report_code(v_cell -> 'facultyCode') then return false; end if;
        v_fields := array['scope', 'facultyCode'];
      when 'department' then
        if not private.sweep_rsu_report_code(v_cell -> 'facultyCode')
          or not private.sweep_rsu_report_code(v_cell -> 'departmentCode') then return false; end if;
        v_fields := array['scope', 'facultyCode', 'departmentCode'];
      when 'staff-category' then
        if coalesce(v_cell ->> 'staffCategory', '') not in ('academic', 'non-academic') then return false; end if;
        v_fields := array['scope', 'staffCategory'];
      else return false;
    end case;
    v_value := v_cell -> v_count_field;
    if v_value is null or v_cell - (v_fields || array[v_count_field]) <> '{}'::jsonb then return false; end if;
    v_scope := jsonb_build_array(v_cell - v_count_field);
    if v_seen @> v_scope then return false; end if;
    v_seen := v_seen || v_scope;
    if v_value = 'null'::jsonb then continue; end if;

    if p_category_count = 0 then
      if not private.sweep_rsu_report_count(v_value) then return false; end if;
    else
      if jsonb_typeof(v_value) is distinct from 'array' then return false; end if;
      if jsonb_array_length(v_value) <> p_category_count then return false; end if;
      for v_count in select value from jsonb_array_elements(v_value) loop
        if not private.sweep_rsu_report_count(v_count) then return false; end if;
      end loop;
    end if;
  end loop;
  return true;
end;
$$;

-- Compare already validated tables without reopening small or hidden bases.
create function private.sweep_rsu_report_bases(p_cells jsonb, p_parent jsonb, p_distribution boolean)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  v_index integer;
  v_cell jsonb;
  v_parent jsonb;
  v_value jsonb;
  v_parent_count jsonb;
  v_count_field text := case when p_distribution then 'counts' else 'validSubmissions' end;
begin
  if jsonb_array_length(p_cells) <> jsonb_array_length(p_parent) then return false; end if;
  for v_index in 0..jsonb_array_length(p_cells) - 1 loop
    v_cell := p_cells -> v_index;
    v_parent := p_parent -> v_index;
    if v_cell - v_count_field <> v_parent - 'validSubmissions' then return false; end if;
    v_value := v_cell -> v_count_field;
    v_parent_count := v_parent -> 'validSubmissions';
    if v_value = 'null'::jsonb then continue; end if;
    if v_parent_count = 'null'::jsonb then return false; end if;
    if p_distribution then
      if (select sum(value::numeric) from jsonb_array_elements_text(v_value)) <> v_parent_count::text::numeric then
        return false;
      end if;
    elsif v_value::text::numeric > v_parent_count::text::numeric then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create function private.sweep_rsu_report_candidate_body(p_body jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  v_metric jsonb;
  v_category jsonb;
  v_code text;
  v_metrics jsonb := '{}'::jsonb;
  v_distributions text[] := '{}';
  v_categories jsonb;
begin
  if jsonb_typeof(p_body) is distinct from 'object'
    or p_body - array['submissionCounts', 'metricCounts', 'metricDistributions'] <> '{}'::jsonb
    or not private.sweep_rsu_report_cells(p_body -> 'submissionCounts', 0)
    or jsonb_typeof(p_body -> 'metricCounts') is distinct from 'array'
    or jsonb_typeof(p_body -> 'metricDistributions') is distinct from 'array' then return false; end if;

  for v_metric in select value from jsonb_array_elements(p_body -> 'metricCounts') loop
    if jsonb_typeof(v_metric) is distinct from 'object' then return false; end if;
    v_code := v_metric ->> 'metricCode';
    if v_metric - array['metricCode', 'cells'] <> '{}'::jsonb
      or not private.sweep_rsu_report_code(v_metric -> 'metricCode')
      or v_metrics ? v_code
      or not private.sweep_rsu_report_cells(v_metric -> 'cells', 0) then return false; end if;
    if not private.sweep_rsu_report_bases(v_metric -> 'cells', p_body -> 'submissionCounts', false) then return false; end if;
    v_metrics := v_metrics || jsonb_build_object(v_code, v_metric -> 'cells');
  end loop;

  for v_metric in select value from jsonb_array_elements(p_body -> 'metricDistributions') loop
    if jsonb_typeof(v_metric) is distinct from 'object' then return false; end if;
    v_code := v_metric ->> 'metricCode';
    if v_metric - array['metricCode', 'categoryCodes', 'cells'] <> '{}'::jsonb
      or not private.sweep_rsu_report_code(v_metric -> 'metricCode')
      or not (v_metrics ? v_code) or v_code = any(v_distributions)
      or jsonb_typeof(v_metric -> 'categoryCodes') is distinct from 'array' then return false; end if;
    v_categories := '[]'::jsonb;
    for v_category in select value from jsonb_array_elements(v_metric -> 'categoryCodes') loop
      if not private.sweep_rsu_report_code(v_category) or v_categories @> jsonb_build_array(v_category) then
        return false;
      end if;
      v_categories := v_categories || jsonb_build_array(v_category);
    end loop;
    if jsonb_array_length(v_categories) < 2
      or not private.sweep_rsu_report_cells(v_metric -> 'cells', jsonb_array_length(v_categories)) then return false; end if;
    if not private.sweep_rsu_report_bases(v_metric -> 'cells', v_metrics -> v_code, true) then return false; end if;
    v_distributions := array_append(v_distributions, v_code);
  end loop;
  return true;
end;
$$;

create table private.sweep_rsu_report_candidates (
  tenant_id uuid not null,
  id uuid not null default gen_random_uuid(),
  review_revision integer not null,
  campaign_id uuid not null,
  notice_version text not null check (private.sweep_rsu_report_code(to_jsonb(notice_version))),
  questionnaire_version text not null check (private.sweep_rsu_report_code(to_jsonb(questionnaire_version))),
  policy_version text not null check (private.sweep_rsu_report_code(to_jsonb(policy_version))),
  body jsonb not null check (private.sweep_rsu_report_candidate_body(body)),
  created_at timestamptz not null default now(),
  primary key (tenant_id, id),
  foreign key (tenant_id, review_revision) references public.sweep_rsu_pilot_review_copies (tenant_id, revision)
);

create index sweep_rsu_report_candidates_revision_idx on private.sweep_rsu_report_candidates (tenant_id, review_revision);
create table private.sweep_rsu_report_reviewers (
  tenant_id uuid not null,
  user_id uuid not null,
  primary key (tenant_id, user_id),
  foreign key (tenant_id, user_id) references public.sweep_memberships (tenant_id, user_id) on delete cascade
);

alter table private.sweep_rsu_report_candidates enable row level security;
alter table private.sweep_rsu_report_candidates force row level security;
alter table private.sweep_rsu_report_reviewers enable row level security;
alter table private.sweep_rsu_report_reviewers force row level security;
revoke all on private.sweep_rsu_report_candidates, private.sweep_rsu_report_reviewers
  from public, anon, authenticated, service_role;

-- A correction has a new snapshot ID. Authorized retention can remove rows.
create trigger sweep_rsu_report_candidate_immutable before update on private.sweep_rsu_report_candidates
  for each row execute function private.sweep_reject_immutable_row();

-- The isolated aggregate job will use a separate writer grant after review.
create function private.sweep_save_rsu_report_candidate(
  p_tenant uuid, p_snapshot uuid, p_review_revision integer, p_campaign uuid,
  p_notice_version text, p_questionnaire_version text, p_policy_version text, p_body jsonb
)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  insert into private.sweep_rsu_report_candidates (
    tenant_id, id, review_revision, campaign_id, notice_version, questionnaire_version, policy_version, body
  ) values (
    p_tenant, p_snapshot, p_review_revision, p_campaign, p_notice_version, p_questionnaire_version, p_policy_version, p_body
  ) on conflict (tenant_id, id) do nothing;
  if found then return 'saved'; end if;

  if exists (
    select 1 from private.sweep_rsu_report_candidates
    where tenant_id = p_tenant and id = p_snapshot and review_revision = p_review_revision
      and campaign_id = p_campaign and notice_version = p_notice_version
      and questionnaire_version = p_questionnaire_version and policy_version = p_policy_version and body = p_body
  ) then return 'already_saved'; end if;
  return 'conflict';
end;
$$;

create function private.sweep_read_rsu_report_candidate(p_tenant uuid, p_snapshot uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_candidate private.sweep_rsu_report_candidates%rowtype;
begin
  if v_actor is null then return null; end if;
  select candidate.* into v_candidate from private.sweep_rsu_report_candidates as candidate
    where candidate.tenant_id = p_tenant and candidate.id = p_snapshot and exists (
      select 1 from private.sweep_rsu_report_reviewers as reviewer
      join public.sweep_memberships as membership using (tenant_id, user_id)
      where reviewer.tenant_id = candidate.tenant_id and reviewer.user_id = v_actor and membership.is_active
    );
  if not found then return null; end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (p_tenant, v_actor, 'RSU_REPORT_CANDIDATE_READ', 'CLASS_B_ORGANIZATIONAL', 'rsu_report_candidate', p_snapshot::text);

  return jsonb_build_object(
    'status', 'REQUIRES_DISCLOSURE_REVIEW', 'snapshotId', v_candidate.id,
    'reviewRevision', v_candidate.review_revision, 'campaignId', v_candidate.campaign_id,
    'noticeVersion', v_candidate.notice_version, 'questionnaireVersion', v_candidate.questionnaire_version,
    'policyVersion', v_candidate.policy_version, 'createdAt', v_candidate.created_at, 'body', v_candidate.body
  );
end;
$$;

create function public.sweep_read_rsu_report_candidate(p_tenant uuid, p_snapshot uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.sweep_read_rsu_report_candidate(p_tenant, p_snapshot)
$$;

revoke all on function private.sweep_rsu_report_code(jsonb), private.sweep_rsu_report_count(jsonb),
  private.sweep_rsu_report_cells(jsonb,integer), private.sweep_rsu_report_bases(jsonb,jsonb,boolean),
  private.sweep_rsu_report_candidate_body(jsonb)
  from public, anon, authenticated, service_role;
revoke all on function private.sweep_read_rsu_report_candidate(uuid,uuid), public.sweep_read_rsu_report_candidate(uuid,uuid)
  from public, anon, authenticated, service_role;
revoke all on function private.sweep_save_rsu_report_candidate(uuid,uuid,integer,uuid,text,text,text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function private.sweep_read_rsu_report_candidate(uuid,uuid), public.sweep_read_rsu_report_candidate(uuid,uuid)
  to authenticated;
