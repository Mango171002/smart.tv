-- Internal test records (/test, owner tests of 02/12/2026) are excluded from business figures (owner request 02/12/2026).
-- A test record is: name « TEST INTERNE », consent version « ops-test », e-mail ops-test-<digits>@example.test —
-- only public.ops_test_request() (administrators) can create one; the website (anon / authenticated) cannot.
--
-- Changes (no row is updated or deleted):
--   1. private.is_internal_test(request): the single definition of a test record.
--   2. Trigger: the website roles cannot insert the reserved « ops-test » marker (no hiding of real requests).
--   3. ops_stats: real figures only, plus `payments` (confirmed, not voided: orders + converted trials) and `tests`.
--   4. Review invitations and trial follow-ups never select test records.
-- Rollback: supabase/rollback/20261202130000_ops_exclude_test_records.rollback.sql

do $$
begin
  if to_regclass('private.ops_payments') is null then
    raise exception 'prerequisite missing: 20261201120000_manual_orders_payments';
  end if;
end $$;

-- 1. Definition --------------------------------------------------------------------
create or replace function private.is_internal_test(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select r.name = 'TEST INTERNE' and r.consent_text_version = 'ops-test'
           and r.email ~ '^ops-test-[0-9]+@example\.test$'
      from public.contact_requests r where r.id = p_request), false)
$$;
revoke all on function private.is_internal_test(uuid) from public, anon, authenticated;

-- 2. Reserved marker (SECURITY INVOKER on purpose: current_user is the caller's role) -----
create or replace function private.contact_requests_reserved_test_marker() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.consent_text_version = 'ops-test' and current_user in ('anon', 'authenticated') then
    raise exception 'reserved consent version' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.contact_requests_reserved_test_marker() from public, anon, authenticated;
drop trigger if exists contact_requests_reserved_test_marker on public.contact_requests;
create trigger contact_requests_reserved_test_marker
  before insert on public.contact_requests
  for each row execute function private.contact_requests_reserved_test_marker();

-- 3. Statistics: real records only ------------------------------------------------------
create or replace function public.ops_stats(p_since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with real_events as (
    select e.* from private.ops_events e
     where e.created_at >= p_since and not private.is_internal_test(e.request_id)
       and not exists (select 1 from private.ops_events u where u.undoes = e.id)
  )
  select jsonb_build_object(
    'waitlist', (select count(*) from public.contact_requests r where r.kind = 'launch_waitlist' and r.created_at >= p_since and not private.is_internal_test(r.id)),
    'trials', (select count(*) from public.contact_requests r where r.kind = 'trial_request' and r.created_at >= p_since and not private.is_internal_test(r.id)),
    'support', (select count(*) from public.contact_requests r where r.kind = 'support' and r.created_at >= p_since),
    'contacted', (select count(*) from real_events where action = 'contact'),
    'paid', (select count(*) from real_events where action = 'confirm_payment'),
    'validated', (select count(*) from real_events where action = 'validate'),
    'converted', (select count(*) from real_events where action = 'convert'),
    -- Confirmed payments still valid (orders + converted trials), voided ones excluded.
    'payments', (select count(*) from private.ops_payments p
                  where p.kind = 'payment' and p.created_at >= p_since and not private.is_internal_test(p.request_id)
                    and not exists (select 1 from private.ops_payments v where v.voids = p.id)),
    'pending', (select count(*) from private.ops_cards c
                 where c.status in ('new', 'contacted', 'open', 'paid', 'trial_active', 'trial_done') and not private.is_internal_test(c.request_id)),
    'tests', (select count(*) from public.contact_requests r where r.created_at >= p_since and private.is_internal_test(r.id))
  )
$$;

-- 4. Scheduled e-mails never select test records -----------------------------------------
create or replace function public.ops_review_claim_due(p_after interval default interval '3 days', p_limit integer default 25)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  with due as (
    select r.id
      from public.contact_requests r
      join private.ops_cards c on c.request_id = r.id
     where c.status in ('converted', 'validated')
       and r.review_invite_sent_at is null
       and r.kind <> 'support'
       and not private.is_internal_test(r.id)
       and exists (
         select 1 from private.ops_events e
          where e.request_id = r.id and e.action in ('convert', 'validate')
            and e.created_at <= now() - p_after
            and e.created_at > now() - interval '30 days'
            and not exists (select 1 from private.ops_events u where u.undoes = e.id))
     order by r.created_at
     limit greatest(1, least(p_limit, 100))
     for update of r skip locked
  ), claimed as (
    update public.contact_requests r set review_invite_sent_at = now()
      from due where r.id = due.id
    returning r.id, r.email, r.name
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email, 'name', name)), '[]'::jsonb) into v from claimed;
  return v;
end;
$$;

create or replace function public.ops_trial_followup_claim_due(p_after interval default interval '24 hours', p_limit integer default 25)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  with due as (
    select r.id
      from public.contact_requests r
      join private.ops_cards c on c.request_id = r.id
     where r.kind = 'trial_request'
       and c.status in ('trial_active', 'trial_done')
       and r.trial_followup_sent_at is null
       and not private.is_internal_test(r.id)
       and exists (
         select 1 from private.ops_events e
          where e.request_id = r.id and e.action = 'start_trial'
            and e.created_at <= now() - p_after
            and e.created_at > now() - interval '7 days'
            and not exists (select 1 from private.ops_events u where u.undoes = e.id))
     order by r.created_at
     limit greatest(1, least(p_limit, 100))
     for update of r skip locked
  ), claimed as (
    update public.contact_requests r set trial_followup_sent_at = now()
      from due where r.id = due.id
    returning r.id, r.email, r.name
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email, 'name', name)), '[]'::jsonb) into v from claimed;
  return v;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['public.ops_stats(timestamptz)', 'public.ops_review_claim_due(interval, integer)',
                           'public.ops_trial_followup_claim_due(interval, integer)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
