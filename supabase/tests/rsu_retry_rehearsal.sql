-- Synthetic transaction rehearsal for the isolated Supabase test stack.
begin;
create schema sweep_rsu_retry_rehearsal;
revoke all on schema sweep_rsu_retry_rehearsal from public, anon, authenticated;

create table sweep_rsu_retry_rehearsal.campaigns (
  id uuid primary key,
  tenant_id uuid not null,
  accepts_submissions boolean not null,
  notice_version text not null,
  questionnaire_version text not null,
  unique (tenant_id, id)
);

create table sweep_rsu_retry_rehearsal.receipts (
  tenant_id uuid not null,
  campaign_id uuid not null,
  locator bytea not null,
  comparison bytea not null,
  primary key (tenant_id, campaign_id, locator),
  foreign key (tenant_id, campaign_id) references sweep_rsu_retry_rehearsal.campaigns(tenant_id, id)
);

create table sweep_rsu_retry_rehearsal.answers (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  campaign_id uuid not null,
  notice_version text not null,
  questionnaire_version text not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'array'),
  foreign key (tenant_id, campaign_id) references sweep_rsu_retry_rehearsal.campaigns(tenant_id, id)
);

alter table sweep_rsu_retry_rehearsal.campaigns enable row level security;
alter table sweep_rsu_retry_rehearsal.campaigns force row level security;
alter table sweep_rsu_retry_rehearsal.receipts enable row level security;
alter table sweep_rsu_retry_rehearsal.receipts force row level security;
alter table sweep_rsu_retry_rehearsal.answers enable row level security;
alter table sweep_rsu_retry_rehearsal.answers force row level security;
revoke all on all tables in schema sweep_rsu_retry_rehearsal from public, anon, authenticated;

create function sweep_rsu_retry_rehearsal.accept_submission(
  p_campaign_id uuid,
  p_notice_version text,
  p_questionnaire_version text,
  p_locator bytea,
  p_comparison bytea,
  p_payload jsonb
)
returns text
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  campaign sweep_rsu_retry_rehearsal.campaigns%rowtype;
  accepted_comparison bytea;
begin
  select * into campaign
  from sweep_rsu_retry_rehearsal.campaigns
  where id = p_campaign_id
  for share;

  if not found or not campaign.accepts_submissions then
    return 'campaign_unavailable';
  end if;
  if campaign.notice_version is distinct from p_notice_version
    or campaign.questionnaire_version is distinct from p_questionnaire_version then
    return 'version_mismatch';
  end if;

  insert into sweep_rsu_retry_rehearsal.receipts (tenant_id, campaign_id, locator, comparison)
  values (campaign.tenant_id, campaign.id, p_locator, p_comparison)
  on conflict (tenant_id, campaign_id, locator) do nothing;

  if found then
    insert into sweep_rsu_retry_rehearsal.answers (
      tenant_id, campaign_id, notice_version, questionnaire_version, payload
    ) values (campaign.tenant_id, campaign.id, p_notice_version, p_questionnaire_version, p_payload);
    return 'accepted';
  end if;

  -- At Read Committed, use a new statement to see the winning receipt.
  select comparison into strict accepted_comparison
  from sweep_rsu_retry_rehearsal.receipts
  where tenant_id = campaign.tenant_id and campaign_id = campaign.id and locator = p_locator;

  if accepted_comparison = p_comparison then
    return 'replayed';
  end if;
  return 'attempt_conflict';
end;
$$;

revoke all on function sweep_rsu_retry_rehearsal.accept_submission(uuid,text,text,bytea,bytea,jsonb)
  from public, anon, authenticated;
commit;
