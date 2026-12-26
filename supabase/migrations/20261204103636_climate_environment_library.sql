-- Extend the existing approval and withdrawal workflow without adding climate
-- entries to the participant Guide's retrieval corpus.
alter table public.sweep_knowledge_resources
  add column climate_views text[] not null default '{}',
  add column source_publisher text,
  add column source_region text,
  add column source_rights text,
  add column suggested_use text,
  add column source_published_on date,
  add column source_updated_on date,
  add column source_verified_on date,
  add column climate_template_contexts text[] not null default '{}',
  add column climate_action_measure text,
  add constraint sweep_resources_climate_audience_check check (
    ((audience @> array['CLIMATE_LIBRARY']) = (cardinality(climate_views) > 0))
    and (
      case when cardinality(climate_views) > 0 then
        audience = array['CLIMATE_LIBRARY']
        and array_position(climate_views, null) is null
        and cardinality(climate_views) between 1 and 5
        and climate_views <@ array['community','field-teams','programme-design','policy','training']
        and source_publisher is not null and length(trim(source_publisher)) between 1 and 200
        and source_region is not null and length(trim(source_region)) between 1 and 120
        and source_rights is not null and length(trim(source_rights)) between 1 and 500
        and suggested_use is not null and length(trim(suggested_use)) between 1 and 1000
        and source_verified_on is not null
        and (source_published_on is null or source_published_on <= source_verified_on)
        and (source_updated_on is null or (
          source_updated_on <= source_verified_on
          and (source_published_on is null or source_updated_on >= source_published_on)
        ))
        and array_position(climate_template_contexts, null) is null
        and cardinality(climate_template_contexts) <= 4
        and climate_template_contexts <@ array['classroom','centre','training','recovery']
        and (climate_action_measure is null or climate_action_measure ~ '^[A-Za-z0-9_.:-]{1,100}$')
      else
        source_publisher is null and source_region is null and source_rights is null
        and suggested_use is null and source_published_on is null and source_updated_on is null
        and source_verified_on is null and cardinality(climate_template_contexts) = 0
        and climate_action_measure is null
      end
    )
  );

grant select (climate_views, source_publisher, source_region, source_rights, suggested_use,
  source_published_on, source_updated_on, source_verified_on, climate_template_contexts, climate_action_measure)
  on public.sweep_knowledge_resources to authenticated;

create index sweep_resources_climate_tenant_published_idx
  on public.sweep_knowledge_resources (tenant_id, source_published_on desc nulls last, id)
  where is_active and audience = array['CLIMATE_LIBRARY'];

alter policy sweep_resources_read on public.sweep_knowledge_resources
  using (
    private.sweep_has_role(tenant_id, array['ORG_ADMIN', 'WELLBEING_PROFESSIONAL'])
    or (
      is_active
      and (audience @> array['PARTICIPANT'] or audience = array['CLIMATE_LIBRARY'])
      and language_code is not null and jurisdiction_code is not null
      and review_due_on >= current_date
      and private.sweep_has_role(tenant_id, array['PARTICIPANT', 'TRAINER_FACILITATOR', 'SAFEGUARDING_OFFICER', 'HR_MANAGER'])
    )
  );

create function private.sweep_stamp_climate_resource_review()
returns trigger language plpgsql set search_path = '' as $$
begin
  if cardinality(new.climate_views) > 0 then
    if new.source_verified_on > current_date then
      raise exception 'Source verification cannot be in the future' using errcode = '23514';
    end if;
    new.approved_at := now();
  end if;
  return new;
end;
$$;

revoke all on function private.sweep_stamp_climate_resource_review() from public, anon, authenticated;

create trigger sweep_resources_stamp_climate_review
  before insert on public.sweep_knowledge_resources
  for each row execute function private.sweep_stamp_climate_resource_review();
