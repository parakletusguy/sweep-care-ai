-- Add the review metadata required to retrieve only current, audience-approved
-- guide entries. Existing rows remain available to administrators for review,
-- but stay out of participant retrieval until a reviewed replacement is added.
alter table public.sweep_knowledge_resources
  add column query_variants text[] not null default '{}',
  add column audience text[] not null default '{}',
  add column language_code text,
  add column jurisdiction_code text,
  add column review_due_on date,
  add column referral_instructions text;

alter table public.sweep_knowledge_resources
  add constraint sweep_resources_query_variants_count_check
    check (cardinality(query_variants) <= 40),
  add constraint sweep_resources_audience_count_check
    check (cardinality(audience) <= 12),
  add constraint sweep_resources_language_code_check
    check (language_code is null or language_code ~ '^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
  add constraint sweep_resources_jurisdiction_code_check
    check (jurisdiction_code is null or jurisdiction_code = 'GLOBAL' or jurisdiction_code ~ '^[A-Z]{2}$'),
  add constraint sweep_resources_review_due_check
    check (review_due_on is null or review_due_on >= approved_at::date),
  add constraint sweep_resources_referral_instructions_length_check
    check (referral_instructions is null or length(referral_instructions) <= 2000);

-- Review provenance is retained for authorization/audit but reviewer UUIDs
-- are not needed in ordinary participant/admin resource reads.
revoke select on public.sweep_knowledge_resources from authenticated;
grant select (
  id, tenant_id, title, url, excerpt, tags, approved_at, query_variants,
  audience, language_code, jurisdiction_code, review_due_on, referral_instructions
) on public.sweep_knowledge_resources to authenticated;

create index sweep_resources_tenant_review_due_idx
  on public.sweep_knowledge_resources (tenant_id, review_due_on)
  where review_due_on is not null;

create index sweep_resources_audience_gin_idx
  on public.sweep_knowledge_resources using gin (audience);

create function private.sweep_validate_knowledge_resource()
returns trigger language plpgsql set search_path = '' as $$
begin
  if cardinality(new.audience) = 0 or new.language_code is null
    or new.jurisdiction_code is null or new.review_due_on is null then
    raise exception 'Audience, language, jurisdiction and review due date are required' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(new.audience) as audience_items(value) where length(trim(value)) = 0)
    or exists (select 1 from unnest(new.query_variants) as query_items(value) where length(trim(value)) = 0) then
    raise exception 'Audience and query variants must not contain blank values' using errcode = '23514';
  end if;
  if new.review_due_on < current_date then
    raise exception 'Review due date must not be in the past' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.sweep_validate_knowledge_resource() from public, anon, authenticated;

create trigger sweep_resources_validate_review_metadata
  before insert on public.sweep_knowledge_resources
  for each row execute function private.sweep_validate_knowledge_resource();
