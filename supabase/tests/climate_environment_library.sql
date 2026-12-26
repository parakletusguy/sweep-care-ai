begin;

do $$
declare
  v_tenant uuid := gen_random_uuid();
  v_other uuid := gen_random_uuid();
  v_reviewer uuid := gen_random_uuid();
  v_participant uuid := gen_random_uuid();
  v_other_reviewer uuid := gen_random_uuid();
begin
  perform set_config('sweep_test.climate_tenant', v_tenant::text, true);
  perform set_config('sweep_test.climate_reviewer', v_reviewer::text, true);
  perform set_config('sweep_test.climate_participant', v_participant::text, true);
  perform set_config('sweep_test.climate_other_reviewer', v_other_reviewer::text, true);
  insert into auth.users (id, email, email_confirmed_at)
    select id, id || '@example.invalid', now() from unnest(array[v_reviewer, v_participant, v_other_reviewer]) as users(id);
  insert into public.sweep_tenants (id, slug, name, sector) values
    (v_tenant, 'climate-' || v_tenant, 'Climate fixture', 'corporate'),
    (v_other, 'climate-' || v_other, 'Other fixture', 'corporate');
  insert into public.sweep_memberships (tenant_id, user_id, role) values
    (v_tenant, v_reviewer, 'ORG_ADMIN'), (v_tenant, v_participant, 'PARTICIPANT'), (v_other, v_other_reviewer, 'ORG_ADMIN');
end;
$$;

set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('sweep_test.climate_reviewer'), 'role', 'authenticated')::text, true);

do $$
declare
  v_tenant uuid := current_setting('sweep_test.climate_tenant')::uuid;
  v_entry uuid;
  v_attempt text;
begin
  insert into public.sweep_knowledge_resources (
    tenant_id, approved_by, approved_at, title, url, excerpt, tags, audience, language_code, jurisdiction_code, review_due_on,
    climate_views, source_publisher, source_region, source_rights, suggested_use, source_published_on, source_updated_on,
    source_verified_on, climate_template_contexts, climate_action_measure
  ) values (
    v_tenant, auth.uid(), now() - interval '90 days', 'Synthetic climate entry', 'https://example.invalid/climate',
    'Synthetic content for a review test.', 'adaptation', array['CLIMATE_LIBRARY'], 'en', 'GLOBAL', current_date + 30,
    array['community','field-teams'], 'Example publisher', 'Test region', 'Link to official edition', 'Review for field planning',
    current_date - 20, current_date - 1, current_date, array['recovery'], 'measure:one'
  ) returning id into v_entry;
  perform set_config('sweep_test.climate_entry', v_entry::text, true);
  if not exists (select 1 from public.sweep_knowledge_resources where id = v_entry and approved_at = now()) then
    raise exception 'Climate approval did not use the database review timestamp';
  end if;

  foreach v_attempt in array array['mixed audience','unchecked date','future verification','unknown view','unrecognized template','missing rights','past review'] loop
    begin
      insert into public.sweep_knowledge_resources (
        tenant_id, approved_by, title, url, excerpt, tags, audience, language_code, jurisdiction_code, review_due_on,
        climate_views, source_publisher, source_region, source_rights, suggested_use, source_published_on, source_verified_on,
        climate_template_contexts
      ) values (
        v_tenant, auth.uid(), 'Invalid fixture', 'https://example.invalid/invalid', 'Synthetic content for a review test.', 'adaptation',
        case when v_attempt = 'mixed audience' then array['CLIMATE_LIBRARY','PARTICIPANT'] else array['CLIMATE_LIBRARY'] end,
        'en', 'GLOBAL', current_date + case when v_attempt = 'past review' then -1 else 30 end,
        array[case when v_attempt = 'unknown view' then 'unknown' else 'community' end], 'Example', 'Test region',
        case when v_attempt = 'missing rights' then null else 'Official edition' end, 'Field planning',
        current_date + case when v_attempt = 'unchecked date' then 1 else -1 end,
        current_date + case when v_attempt = 'future verification' then 1 else 0 end,
        case when v_attempt = 'unrecognized template' then array['missing'] else '{}'::text[] end
      );
      raise exception 'Invalid climate resource accepted: %', v_attempt;
    exception when check_violation then null;
    end;
  end loop;
end;
$$;

select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('sweep_test.climate_participant'), 'role', 'authenticated')::text, true);
do $$
declare v_entry uuid := current_setting('sweep_test.climate_entry')::uuid;
begin
  if not exists (select 1 from public.sweep_knowledge_resources where id = v_entry and is_active
    and climate_views @> array['field-teams'] and climate_template_contexts @> array['recovery']
    and climate_action_measure = 'measure:one' and source_verified_on = current_date) then
    raise exception 'Current climate entry is unavailable to its tenant member';
  end if;
  if exists (select 1 from public.sweep_knowledge_resources where id = v_entry and audience @> array['PARTICIPANT']) then
    raise exception 'Climate entry matches participant Guide retrieval';
  end if;
  update public.sweep_knowledge_resources set is_active = false where id = v_entry;
  if found then raise exception 'A participant withdrew a climate entry'; end if;
end;
$$;

select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('sweep_test.climate_other_reviewer'), 'role', 'authenticated')::text, true);
do $$
begin
  if exists (select 1 from public.sweep_knowledge_resources where id = current_setting('sweep_test.climate_entry')::uuid) then
    raise exception 'Another tenant reviewer could read the climate entry';
  end if;
end;
$$;

select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('sweep_test.climate_reviewer'), 'role', 'authenticated')::text, true);
do $$
declare v_entry uuid := current_setting('sweep_test.climate_entry')::uuid;
begin
  begin
    update public.sweep_knowledge_resources set source_region = 'Changed' where id = v_entry;
    raise exception 'A reviewer edited approved climate metadata';
  exception when insufficient_privilege then null;
  end;
  update public.sweep_knowledge_resources set is_active = false where id = v_entry;
  if not found then raise exception 'A reviewer could not withdraw the entry'; end if;
  update public.sweep_knowledge_resources set is_active = true where id = v_entry;
  if found then raise exception 'A reviewer restored a withdrawn entry'; end if;
  if not exists (select 1 from public.sweep_knowledge_resources where id = v_entry and not is_active and source_region = 'Test region') then
    raise exception 'The original approval was lost after withdrawal';
  end if;
end;
$$;

select set_config('request.jwt.claims', jsonb_build_object('sub', current_setting('sweep_test.climate_participant'), 'role', 'authenticated')::text, true);
do $$
begin
  if exists (select 1 from public.sweep_knowledge_resources where id = current_setting('sweep_test.climate_entry')::uuid) then
    raise exception 'Withdrawn climate entry remained visible to a member';
  end if;
end;
$$;

reset role;
set local role anon;
do $$
begin
  begin
    perform id from public.sweep_knowledge_resources limit 1;
    raise exception 'Anonymous visitor has climate resource access';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;
