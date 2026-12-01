alter table public.sweep_knowledge_resources
  add column is_active boolean not null default true;

grant select (is_active), update (is_active)
  on public.sweep_knowledge_resources to authenticated;

alter policy sweep_resources_read on public.sweep_knowledge_resources
  using (
    private.sweep_has_role(tenant_id, array['ORG_ADMIN', 'WELLBEING_PROFESSIONAL'])
    or (
      is_active
      and audience @> array['PARTICIPANT']
      and language_code is not null
      and jurisdiction_code is not null
      and review_due_on >= current_date
      and private.sweep_has_role(tenant_id, array[
        'PARTICIPANT', 'TRAINER_FACILITATOR', 'SAFEGUARDING_OFFICER', 'HR_MANAGER'
      ])
    )
  );

alter policy sweep_resources_approve on public.sweep_knowledge_resources
  with check (
    is_active
    and approved_by = (select auth.uid())
    and private.sweep_has_role(tenant_id, array['ORG_ADMIN', 'WELLBEING_PROFESSIONAL'])
  );

create policy sweep_resources_withdraw on public.sweep_knowledge_resources
  for update to authenticated
  using (
    is_active
    and private.sweep_has_role(tenant_id, array['ORG_ADMIN', 'WELLBEING_PROFESSIONAL'])
  )
  with check (
    not is_active
    and private.sweep_has_role(tenant_id, array['ORG_ADMIN', 'WELLBEING_PROFESSIONAL'])
  );

-- The private trigger can append an audit event where Data API callers cannot.
-- The change and its audit event succeed or roll back together.
create function private.sweep_audit_guide_resource_withdrawal()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not old.is_active or new.is_active
    or (to_jsonb(new) - 'is_active') is distinct from (to_jsonb(old) - 'is_active') then
    raise exception 'Guide entries can only be withdrawn' using errcode = '55000';
  end if;

  if auth.uid() is null
    or not private.sweep_has_role(old.tenant_id, array['ORG_ADMIN', 'WELLBEING_PROFESSIONAL']) then
    raise exception 'A guide reviewer is required' using errcode = '42501';
  end if;

  insert into public.sweep_audit_events (tenant_id, actor_id, action, classification, resource_type, resource_id)
  values (old.tenant_id, auth.uid(), 'GUIDE_RESOURCE_WITHDRAWN', 'CLASS_B_ORGANIZATIONAL', 'knowledge_resource', old.id::text);
  return new;
end;
$$;

revoke all on function private.sweep_audit_guide_resource_withdrawal() from public, anon, authenticated;

create trigger sweep_resources_record_withdrawal
  before update on public.sweep_knowledge_resources
  for each row execute function private.sweep_audit_guide_resource_withdrawal();
