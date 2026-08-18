-- ============================================================================
-- Shiloh Connect — Supabase schema
--
-- Run this ONCE in your Supabase project's SQL editor (Dashboard → SQL Editor
-- → New query → paste this whole file → Run). Safe to re-run; every
-- statement is idempotent (create-if-not-exists / on-conflict-do-nothing).
--
-- See ../SUPABASE_SETUP.md for the full setup walkthrough.
-- ============================================================================

create extension if not exists pgcrypto;

-- ============================================================================
-- CONTACTS
-- ============================================================================

create table if not exists public.contacts (
  id                 uuid primary key default gen_random_uuid(),
  first_name         text not null,
  last_name          text not null,
  email              text,
  phone              text,
  -- Normalized copies used only for duplicate-matching (case/whitespace/format
  -- insensitive), so "Jane@X.com" and " jane@x.com " match, and
  -- "(570) 555-1234" matches "570-555-1234".
  email_normalized   text generated always as (nullif(lower(trim(email)), '')) stored,
  phone_normalized   text generated always as (nullif(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), '')) stored,
  email_opt_in       boolean not null default false,
  sms_opt_in         boolean not null default false,
  email_consent_at   timestamptz,
  sms_consent_at     timestamptz,
  date_added         timestamptz not null default now(),
  source             text not null default 'Shiloh Connect QR',
  status             text not null default 'Active' check (status in ('Active', 'Unsubscribed')),
  notes              text,
  unsubscribe_token  uuid not null default gen_random_uuid() unique,
  updated_at         timestamptz not null default now(),
  constraint contacts_email_or_phone check (email is not null or phone is not null)
);

create unique index if not exists contacts_email_normalized_idx
  on public.contacts (email_normalized) where email_normalized is not null;
create unique index if not exists contacts_phone_normalized_idx
  on public.contacts (phone_normalized) where phone_normalized is not null;
create index if not exists contacts_date_added_idx on public.contacts (date_added desc);

-- ============================================================================
-- GROUPS  (a contact can belong to many groups)
-- ============================================================================

create table if not exists public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  description text,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);

insert into public.groups (name, is_default) values
  ('Members', true),
  ('Visitors', true),
  ('Leadership', true),
  ('Choir', true),
  ('Ushers', true),
  ('Men''s Ministry', true),
  ('Women''s Ministry', true),
  ('Youth', true),
  ('Bible Study', true),
  ('Volunteers', true)
on conflict (name) do nothing;

create table if not exists public.contact_groups (
  contact_id uuid not null references public.contacts(id) on delete cascade,
  group_id   uuid not null references public.groups(id) on delete cascade,
  added_at   timestamptz not null default now(),
  primary key (contact_id, group_id)
);

-- ============================================================================
-- MESSAGES  (Communication Center log — drafts today, sends once an email/SMS
-- provider is connected)
-- ============================================================================

create table if not exists public.messages (
  id                   uuid primary key default gen_random_uuid(),
  channel              text not null check (channel in ('email', 'sms', 'both')),
  audience_type        text not null check (audience_type in ('everyone', 'email_subscribers', 'sms_subscribers', 'specific', 'custom_group')),
  audience_group_id    uuid references public.groups(id) on delete set null,
  audience_contact_ids uuid[],
  subject              text,
  body                 text not null,
  status               text not null default 'not_sent' check (status in ('not_sent', 'queued', 'sent', 'failed')),
  recipient_count      integer,
  created_at           timestamptz not null default now(),
  created_by           uuid references auth.users(id)
);

-- ============================================================================
-- SETTINGS  (single-row-per-key app configuration: church info, logo, etc.)
-- ============================================================================

create table if not exists public.settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.settings (key, value) values
  ('church_info', jsonb_build_object(
    'name', 'Shiloh Baptist Church of Scranton',
    'pastor', 'Pastor Shawn Walker',
    'website_url', 'https://revshawnwalker-code.github.io/shilohs-calendar/',
    'signup_url', 'https://revshawnwalker-code.github.io/shilohs-calendar/connect/',
    'logo_url', null
  ))
on conflict (key) do nothing;

-- ============================================================================
-- ROW LEVEL SECURITY
--
-- Nobody gets direct table access except signed-in admins. The public signup
-- page and preferences page never touch these tables directly — they call the
-- two SECURITY DEFINER functions below, which do exactly one narrow thing
-- each and nothing more.
-- ============================================================================

alter table public.contacts enable row level security;
alter table public.groups enable row level security;
alter table public.contact_groups enable row level security;
alter table public.messages enable row level security;
alter table public.settings enable row level security;

drop policy if exists "Admins full access to contacts" on public.contacts;
create policy "Admins full access to contacts" on public.contacts
  for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access to groups" on public.groups;
create policy "Admins full access to groups" on public.groups
  for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access to contact_groups" on public.contact_groups;
create policy "Admins full access to contact_groups" on public.contact_groups
  for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access to messages" on public.messages;
create policy "Admins full access to messages" on public.messages
  for all to authenticated using (true) with check (true);

drop policy if exists "Admins full access to settings" on public.settings;
create policy "Admins full access to settings" on public.settings
  for all to authenticated using (true) with check (true);

-- Branding (church name, logo) needs to be readable on the public signup
-- page, so anon gets read-only access to this one table.
drop policy if exists "Public read settings" on public.settings;
create policy "Public read settings" on public.settings
  for select to anon using (true);

-- ============================================================================
-- PUBLIC RPC #1 — sign up (or update an existing record) from the QR page.
--
-- Finds an existing contact by normalized email OR normalized phone and
-- updates it in place instead of creating a duplicate, per the "prevent
-- obvious duplicate records" requirement. Consent timestamps are only ever
-- set the moment a checkbox newly turns on — never backdated, never set for
-- a box that isn't checked.
-- ============================================================================

create or replace function public.submit_shiloh_connect_signup(
  p_first_name   text,
  p_last_name    text,
  p_email        text default null,
  p_phone        text default null,
  p_email_opt_in boolean default false,
  p_sms_opt_in   boolean default false
) returns table (contact_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email      text := nullif(lower(trim(p_email)), '');
  v_phone_norm text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_id         uuid;
  v_now        timestamptz := now();
begin
  if v_email is null and v_phone_norm is null then
    raise exception 'An email address or mobile phone number is required.';
  end if;
  if p_first_name is null or trim(p_first_name) = '' or p_last_name is null or trim(p_last_name) = '' then
    raise exception 'First and last name are required.';
  end if;

  select c.id into v_id
  from public.contacts c
  where (v_email is not null and c.email_normalized = v_email)
     or (v_phone_norm is not null and c.phone_normalized = v_phone_norm)
  limit 1;

  if v_id is null then
    insert into public.contacts (
      first_name, last_name, email, phone,
      email_opt_in, sms_opt_in, email_consent_at, sms_consent_at, status
    ) values (
      trim(p_first_name), trim(p_last_name), p_email, p_phone,
      coalesce(p_email_opt_in, false), coalesce(p_sms_opt_in, false),
      case when p_email_opt_in then v_now end,
      case when p_sms_opt_in then v_now end,
      'Active'
    ) returning id into v_id;
  else
    update public.contacts c set
      first_name       = trim(p_first_name),
      last_name        = trim(p_last_name),
      email             = coalesce(p_email, c.email),
      phone             = coalesce(p_phone, c.phone),
      email_opt_in      = coalesce(p_email_opt_in, c.email_opt_in),
      sms_opt_in        = coalesce(p_sms_opt_in, c.sms_opt_in),
      email_consent_at  = case when p_email_opt_in and not coalesce(c.email_opt_in, false) then v_now else c.email_consent_at end,
      sms_consent_at    = case when p_sms_opt_in and not coalesce(c.sms_opt_in, false) then v_now else c.sms_consent_at end,
      status            = 'Active',
      updated_at        = v_now
    where c.id = v_id;
  end if;

  return query select v_id;
end;
$$;

revoke all on function public.submit_shiloh_connect_signup(text, text, text, text, boolean, boolean) from public;
grant execute on function public.submit_shiloh_connect_signup(text, text, text, text, boolean, boolean) to anon, authenticated;

-- ============================================================================
-- PUBLIC RPC #2 — self-service communication preferences / unsubscribe.
--
-- Looked up by unsubscribe token (future: included in outgoing message
-- footers) or, for someone managing prefs directly, by email/phone. Always
-- returns void — it never reveals whether a matching contact exists, so the
-- preferences page can't be used to check who's in the database.
-- ============================================================================

create or replace function public.update_shiloh_connect_preferences(
  p_token             uuid default null,
  p_email             text default null,
  p_phone             text default null,
  p_email_opt_in      boolean default null,
  p_sms_opt_in        boolean default null,
  p_unsubscribe_all   boolean default false
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email      text := nullif(lower(trim(p_email)), '');
  v_phone_norm text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_now        timestamptz := now();
begin
  update public.contacts c set
    email_opt_in     = case when p_unsubscribe_all then false
                             when p_email_opt_in is not null then p_email_opt_in
                             else c.email_opt_in end,
    sms_opt_in       = case when p_unsubscribe_all then false
                             when p_sms_opt_in is not null then p_sms_opt_in
                             else c.sms_opt_in end,
    email_consent_at = case when not p_unsubscribe_all and p_email_opt_in and not coalesce(c.email_opt_in, false) then v_now else c.email_consent_at end,
    sms_consent_at   = case when not p_unsubscribe_all and p_sms_opt_in and not coalesce(c.sms_opt_in, false) then v_now else c.sms_consent_at end,
    status           = case when p_unsubscribe_all then 'Unsubscribed' else c.status end,
    updated_at       = v_now
  where (p_token is not null and c.unsubscribe_token = p_token)
     or (p_token is null and (
           (v_email is not null and c.email_normalized = v_email)
        or (v_phone_norm is not null and c.phone_normalized = v_phone_norm)
        ));
end;
$$;

revoke all on function public.update_shiloh_connect_preferences(uuid, text, text, boolean, boolean, boolean) from public;
grant execute on function public.update_shiloh_connect_preferences(uuid, text, text, boolean, boolean, boolean) to anon, authenticated;

-- ============================================================================
-- STORAGE — a public "branding" bucket for the church logo (Settings page)
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('branding', 'branding', true)
on conflict (id) do nothing;

drop policy if exists "Public read branding assets" on storage.objects;
create policy "Public read branding assets" on storage.objects
  for select to public using (bucket_id = 'branding');

drop policy if exists "Admins manage branding assets" on storage.objects;
create policy "Admins manage branding assets" on storage.objects
  for all to authenticated using (bucket_id = 'branding') with check (bucket_id = 'branding');
