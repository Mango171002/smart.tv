-- Manual commercial workflow (owner decisions 01/12/2026): 100 % manual payment and 100 % manual IPTV activation,
-- customer contact on WhatsApp, internal tracking in Telegram.
--
--   Orders (kind launch_waitlist): new → contacted → paid (« Payment confirmed ») → validated
--   Trials (kind trial_request):   new → contacted → trial_active → trial_done → converted (needs a confirmed payment)
--
-- Additive and non-destructive: one nullable column, one new append-only table, one new trigger, wider CHECK
-- constraints (every existing row stays valid) and replaced service_role-only functions. No row is updated or deleted.
-- Rollback: supabase/rollback/20261201120000_manual_orders_payments.rollback.sql

-- ---------------------------------------------------------------- 0. prerequisites (stop before any change)
do $$
begin
  if to_regclass('private.ops_cards') is null or to_regclass('private.ops_events') is null then
    raise exception 'prerequisite missing: operations bot tables (20261114200000_ops_bot)';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'contact_requests' and column_name = 'anonymised_at') then
    raise exception 'prerequisite missing: 20261124130000_retention_purge (column contact_requests.anonymised_at)';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'contact_requests' and column_name = 'trial_followup_sent_at') then
    raise exception 'prerequisite missing: 20261116220000_trial_followups (column contact_requests.trial_followup_sent_at)';
  end if;
end $$;

-- ---------------------------------------------------------------- 1. payment method chosen by the customer
alter table public.contact_requests
  add column if not exists payment_method text
    check (payment_method is null or payment_method in ('binance_usdt', 'paypal', 'card', 'bank_transfer'));
comment on column public.contact_requests.payment_method is
  'Payment method chosen on the order form. Manual payment: no card or bank data is ever collected by the website.';
grant insert (payment_method) on public.contact_requests to anon, authenticated;

-- ---------------------------------------------------------------- 2. one free trial per customer
-- Refused when a trial request already exists for the same e-mail or the same WhatsApp number (rows erased by the
-- 12-month retention purge no longer count). PT409 makes PostgREST answer HTTP 409.
create or replace function private.contact_requests_trial_once() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'trial_request' then
    perform pg_advisory_xact_lock(hashtext('sygma_trial:' || lower(new.email)));
    if exists (
      select 1 from public.contact_requests c
       where c.kind = 'trial_request' and c.anonymised_at is null
         and (lower(c.email) = lower(new.email) or (new.phone is not null and c.phone = new.phone))
    ) then
      raise exception 'free trial already used' using errcode = 'PT409';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.contact_requests_trial_once() from public, anon, authenticated;
drop trigger if exists contact_requests_trial_once on public.contact_requests;
create trigger contact_requests_trial_once
  before insert on public.contact_requests
  for each row execute function private.contact_requests_trial_once();

-- ---------------------------------------------------------------- 3. new statuses and journal actions
alter table private.ops_cards drop constraint if exists ops_cards_status_valid;
alter table private.ops_cards add constraint ops_cards_status_valid check (
  (flow = 'lead' and status in ('new', 'contacted', 'paid', 'validated', 'trial_active', 'trial_done', 'converted', 'lost'))
  or (flow = 'support' and status in ('open', 'answered', 'closed'))
);

alter table private.ops_events drop constraint if exists ops_events_action_check;
alter table private.ops_events add constraint ops_events_action_check check (action in (
  'create', 'contact', 'convert', 'lose', 'reopen', 'answer', 'close', 'undo',
  'confirm_payment', 'validate', 'start_trial', 'end_trial'));

-- ---------------------------------------------------------------- 4. payments actually received (append-only)
-- One row per payment confirmed by an administrator. A mistaken confirmation is never edited: it is voided by a
-- second row (kind 'void') written by the undo of the confirmation. Amounts come from the administrator who checked
-- the receipt, never from the price table.
create table if not exists private.ops_payments (
  id               bigint generated always as identity primary key,
  request_id       uuid not null references public.contact_requests (id) on delete restrict,
  kind             text not null default 'payment' check (kind in ('payment', 'void')),
  amount_minor     integer check (amount_minor between 1 and 100000000),
  currency         text check (currency ~ '^[A-Z]{3,4}$'),
  method           text check (method in ('binance_usdt', 'paypal', 'card', 'bank_transfer')),
  reference        text check (char_length(reference) between 3 and 120),
  voids            bigint references private.ops_payments (id),
  event_id         bigint references private.ops_events (id),
  recorded_by_id   bigint not null,
  recorded_by_name text not null check (char_length(recorded_by_name) between 1 and 80),
  created_at       timestamptz not null default now(),
  constraint ops_payments_shape check (
    (kind = 'payment' and amount_minor is not null and currency is not null and method is not null
       and reference is not null and voids is null)
    or (kind = 'void' and voids is not null and amount_minor is null and currency is null and method is null and reference is null))
);
create index if not exists ops_payments_request_idx on private.ops_payments (request_id, id desc);
create unique index if not exists ops_payments_void_once on private.ops_payments (voids) where voids is not null;

create or replace function private.ops_payments_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'ops_payments is append-only' using errcode = '42501';
end $$;
revoke all on function private.ops_payments_append_only() from public, anon, authenticated;
drop trigger if exists ops_payments_no_update on private.ops_payments;
create trigger ops_payments_no_update before update or delete on private.ops_payments
  for each row execute function private.ops_payments_append_only();

alter table private.ops_payments enable row level security;
revoke all on private.ops_payments from public, anon, authenticated;

-- The confirmed payment of a request that was not voided (at most one: the state machine guarantees it).
create or replace function private.ops_active_payment(p_request uuid) returns private.ops_payments
language sql stable security definer set search_path = '' as $$
  select p.* from private.ops_payments p
   where p.request_id = p_request and p.kind = 'payment'
     and not exists (select 1 from private.ops_payments v where v.voids = p.id)
   order by p.id desc limit 1
$$;
revoke all on function private.ops_active_payment(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 5. card data (adds payment method and payment)
create or replace function private.ops_card_json(p_request uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'request', jsonb_build_object(
      'id', r.id, 'kind', r.kind, 'name', r.name, 'email', r.email, 'phone', r.phone,
      'market', r.market_code, 'country', r.country_code, 'subject', r.subject, 'message', r.message,
      'tier', r.interest_tier, 'term', r.interest_term, 'streams', r.interest_streams,
      'device', r.preferred_device, 'device_detail', r.device_detail,
      'payment_method', r.payment_method,
      'marketing', r.marketing_opt_in, 'created_at', r.created_at),
    'card', jsonb_build_object(
      'flow', c.flow, 'status', c.status, 'version', c.version,
      'chat_id', c.chat_id, 'thread_id', c.thread_id, 'message_id', c.message_id),
    'payment', (
      select jsonb_build_object('amount_minor', p.amount_minor, 'currency', p.currency, 'method', p.method,
                                'reference', p.reference, 'recorded_by', p.recorded_by_name, 'at', p.created_at)
        from private.ops_active_payment(r.id) p where p.id is not null),
    'events', coalesce((
      select jsonb_agg(e order by e.id) from (
        select ev.id, ev.action, ev.from_status, ev.to_status, ev.actor_name, ev.reason, ev.undoes, ev.created_at,
               exists (select 1 from private.ops_events u where u.undoes = ev.id) as undone
          from private.ops_events ev where ev.request_id = r.id order by ev.id desc limit 8
      ) e), '[]'::jsonb)
  )
  from public.contact_requests r join private.ops_cards c on c.request_id = r.id
  where r.id = p_request
$$;
revoke all on function private.ops_card_json(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 6. state machine
-- Optimistic lock on `version` (a stale button changes nothing). Payment confirmation needs the amount, currency,
-- method and reference: it goes through ops_confirm_payment, never through this function. Undoing a payment
-- confirmation (or a trial conversion) voids the payment and is reserved to administrators.
create or replace function public.ops_apply(
  p_request uuid, p_version integer, p_action text, p_actor bigint, p_actor_name text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.ops_role(p_actor);
  c private.ops_cards%rowtype;
  v_kind text;
  v_to text;
  v_last private.ops_events%rowtype;
  v_undoes bigint;
  v_pay private.ops_payments%rowtype;
  v_event bigint;
begin
  if v_role is null then return jsonb_build_object('ok', false, 'code', 'forbidden'); end if;
  select * into c from private.ops_cards where request_id = p_request for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if c.version <> p_version then
    return jsonb_build_object('ok', false, 'code', 'stale', 'card', private.ops_card_json(p_request));
  end if;
  select kind::text into v_kind from public.contact_requests where id = p_request;

  if p_action in ('confirm_payment', 'convert') and c.flow = 'lead' then
    return jsonb_build_object('ok', false, 'code', 'payment_details_required', 'card', private.ops_card_json(p_request));
  end if;

  if p_action = 'undo' then
    select e.* into v_last from private.ops_events e
     where e.request_id = p_request and e.action not in ('create', 'undo')
       and not exists (select 1 from private.ops_events u where u.undoes = e.id)
     order by e.id desc limit 1;
    if not found or v_last.to_status <> c.status then
      return jsonb_build_object('ok', false, 'code', 'nothing_to_undo', 'card', private.ops_card_json(p_request));
    end if;
    if v_last.action in ('confirm_payment', 'convert', 'validate') and v_role <> 'admin' then
      return jsonb_build_object('ok', false, 'code', 'admin_only');
    end if;
    if v_last.created_at < now() - interval '10 minutes' and v_role <> 'admin' then
      return jsonb_build_object('ok', false, 'code', 'admin_only');
    end if;
    v_to := v_last.from_status; v_undoes := v_last.id;
  else
    v_to := case
      -- orders
      when v_kind = 'launch_waitlist' and p_action = 'contact' and c.status = 'new' then 'contacted'
      when v_kind = 'launch_waitlist' and p_action = 'validate' and c.status = 'paid' and v_role = 'admin' then 'validated'
      when v_kind = 'launch_waitlist' and p_action = 'lose' and c.status in ('new', 'contacted') then 'lost'
      -- trials
      when v_kind = 'trial_request' and p_action = 'contact' and c.status = 'new' then 'contacted'
      when v_kind = 'trial_request' and p_action = 'start_trial' and c.status in ('new', 'contacted') then 'trial_active'
      when v_kind = 'trial_request' and p_action = 'end_trial' and c.status = 'trial_active' then 'trial_done'
      when v_kind = 'trial_request' and p_action = 'lose' and c.status in ('new', 'contacted', 'trial_active', 'trial_done') then 'lost'
      -- both lead kinds
      when c.flow = 'lead' and p_action = 'reopen' and c.status = 'lost' then 'new'
      when c.flow = 'lead' and p_action = 'reopen' and c.status = 'converted' and v_role = 'admin' and v_kind = 'launch_waitlist' then 'contacted'
      -- support
      when c.flow = 'support' and p_action = 'answer' and c.status = 'open' then 'answered'
      when c.flow = 'support' and p_action = 'close' and c.status in ('open', 'answered') then 'closed'
      when c.flow = 'support' and p_action = 'reopen' and c.status = 'closed' then 'open'
      else null end;
    if v_to is null then
      if p_action = 'validate' and v_role <> 'admin' then return jsonb_build_object('ok', false, 'code', 'admin_only'); end if;
      return jsonb_build_object('ok', false, 'code', case when p_action <> 'validate' then 'not_allowed'
                                                  when c.status = 'validated' then 'already_validated'
                                                  else 'payment_not_confirmed' end,
                                'card', private.ops_card_json(p_request));
    end if;
  end if;

  update private.ops_cards set status = v_to, version = version + 1, updated_at = now() where request_id = p_request;
  insert into private.ops_events (request_id, action, from_status, to_status, actor_id, actor_name, reason, undoes)
  values (p_request, p_action, c.status, v_to, p_actor, left(coalesce(p_actor_name, '?'), 80), left(p_reason, 300), v_undoes)
  returning id into v_event;

  -- Undo of a payment confirmation: the payment is voided (kept in the ledger).
  if p_action = 'undo' and v_last.action in ('confirm_payment', 'convert') then
    v_pay := private.ops_active_payment(p_request);
    if v_pay.id is not null then
      insert into private.ops_payments (request_id, kind, voids, event_id, recorded_by_id, recorded_by_name)
      values (p_request, 'void', v_pay.id, v_event, p_actor, left(coalesce(p_actor_name, '?'), 80));
    end if;
  end if;
  return jsonb_build_object('ok', true, 'card', private.ops_card_json(p_request));
end $$;

-- Payment confirmation by an administrator after checking the actual receipt. Orders: new | contacted → paid.
-- Trials: contacted | trial_active | trial_done → converted. Atomic (card lock), idempotent (a second confirmation
-- answers already_confirmed) and a transaction reference cannot be used twice.
create or replace function public.ops_confirm_payment(
  p_request uuid, p_actor bigint, p_actor_name text,
  p_amount_minor integer, p_currency text, p_method text, p_reference text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c private.ops_cards%rowtype;
  v_kind text;
  v_to text;
  v_action text;
  v_ref text := btrim(p_reference);
  v_event bigint;
begin
  if private.ops_role(p_actor) is distinct from 'admin' then return jsonb_build_object('ok', false, 'code', 'forbidden'); end if;
  if p_amount_minor is null or p_amount_minor < 1 or p_amount_minor > 100000000
     or p_currency is null or p_currency !~ '^[A-Z]{3,4}$'
     or p_method is null or p_method not in ('binance_usdt', 'paypal', 'card', 'bank_transfer')
     or v_ref is null or char_length(v_ref) not between 3 and 120 or v_ref ~ '[[:cntrl:]]' then
    return jsonb_build_object('ok', false, 'code', 'invalid_payment');
  end if;

  select * into c from private.ops_cards where request_id = p_request for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  select kind::text into v_kind from public.contact_requests where id = p_request;

  if v_kind = 'launch_waitlist' and c.status in ('new', 'contacted') then v_to := 'paid'; v_action := 'confirm_payment';
  elsif v_kind = 'trial_request' and c.status in ('contacted', 'trial_active', 'trial_done') then v_to := 'converted'; v_action := 'convert';
  elsif c.status in ('paid', 'validated', 'converted') then
    return jsonb_build_object('ok', false, 'code', 'already_confirmed', 'card', private.ops_card_json(p_request));
  else
    return jsonb_build_object('ok', false, 'code', 'not_allowed', 'card', private.ops_card_json(p_request));
  end if;

  perform pg_advisory_xact_lock(hashtext('sygma_payment:' || p_method || ':' || lower(v_ref)));
  if exists (
    select 1 from private.ops_payments p
     where p.kind = 'payment' and p.method = p_method and lower(p.reference) = lower(v_ref)
       and not exists (select 1 from private.ops_payments v where v.voids = p.id)
  ) then
    return jsonb_build_object('ok', false, 'code', 'duplicate_reference', 'card', private.ops_card_json(p_request));
  end if;

  update private.ops_cards set status = v_to, version = version + 1, updated_at = now() where request_id = p_request;
  insert into private.ops_events (request_id, action, from_status, to_status, actor_id, actor_name)
  values (p_request, v_action, c.status, v_to, p_actor, left(coalesce(p_actor_name, '?'), 80))
  returning id into v_event;
  insert into private.ops_payments (request_id, kind, amount_minor, currency, method, reference, event_id, recorded_by_id, recorded_by_name)
  values (p_request, 'payment', p_amount_minor, p_currency, p_method, v_ref, v_event, p_actor, left(coalesce(p_actor_name, '?'), 80));
  return jsonb_build_object('ok', true, 'card', private.ops_card_json(p_request));
end $$;

-- Finds the request of a 6-character card reference (#A1B2C3) among cards still in progress.
create or replace function public.ops_find_by_ref(p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_ids uuid[];
begin
  if p_ref is null or p_ref !~* '^[0-9a-f]{6,32}$' then return jsonb_build_object('ok', false, 'code', 'bad_ref'); end if;
  select array_agg(c.request_id) into v_ids from (
    select request_id from private.ops_cards
     where replace(request_id::text, '-', '') like lower(p_ref) || '%'
       and status not in ('validated', 'converted', 'closed')
     limit 2) c;
  if v_ids is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if array_length(v_ids, 1) > 1 then return jsonb_build_object('ok', false, 'code', 'ambiguous'); end if;
  return jsonb_build_object('ok', true, 'id', v_ids[1]);
end $$;

-- ---------------------------------------------------------------- 7. lists, statistics, scheduled e-mails
create or replace function public.ops_pending(p_limit integer default 20) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select r.id, r.kind, r.name, r.email, c.status, c.created_at, c.chat_id, c.message_id
      from private.ops_cards c join public.contact_requests r on r.id = c.request_id
     where c.status in ('new', 'contacted', 'open', 'paid', 'trial_active', 'trial_done')
     order by c.created_at limit greatest(1, least(p_limit, 50))
  ) x
$$;

create or replace function public.ops_stats(p_since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'waitlist', (select count(*) from public.contact_requests where kind = 'launch_waitlist' and created_at >= p_since),
    'trials', (select count(*) from public.contact_requests where kind = 'trial_request' and created_at >= p_since),
    'support', (select count(*) from public.contact_requests where kind = 'support' and created_at >= p_since),
    'contacted', (select count(*) from private.ops_events e where e.action = 'contact' and e.created_at >= p_since
                    and not exists (select 1 from private.ops_events u where u.undoes = e.id)),
    'paid', (select count(*) from private.ops_events e where e.action = 'confirm_payment' and e.created_at >= p_since
                    and not exists (select 1 from private.ops_events u where u.undoes = e.id)),
    'validated', (select count(*) from private.ops_events e where e.action = 'validate' and e.created_at >= p_since
                    and not exists (select 1 from private.ops_events u where u.undoes = e.id)),
    'converted', (select count(*) from private.ops_events e where e.action = 'convert' and e.created_at >= p_since
                    and not exists (select 1 from private.ops_events u where u.undoes = e.id)),
    'pending', (select count(*) from private.ops_cards where status in ('new', 'contacted', 'open', 'paid', 'trial_active', 'trial_done'))
  )
$$;

-- Review invitation: 3 days after a validated order or a converted trial.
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

-- Trial follow-up: 24 h after « Trial in progress », while the trial is in progress or completed (not converted).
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

-- ---------------------------------------------------------------- 7b. internal test records (controlled bot test)
-- /test commande | /test essai (administrators only): creates a clearly identified internal record so the real bot can
-- be tested end to end without opening the public forms. Name « TEST INTERNE », an undeliverable @example.test address
-- and a fictitious +1 555 number. The bot never e-mails these addresses (the team mailbox receives the e-mails instead).
create or replace function public.ops_test_request(p_actor bigint, p_kind text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_tag text := to_char(now() at time zone 'UTC', 'YYYYMMDDHH24MISS') || lpad((floor(random() * 1000))::int::text, 3, '0');
begin
  if private.ops_role(p_actor) is distinct from 'admin' then return jsonb_build_object('ok', false, 'code', 'forbidden'); end if;
  if p_kind not in ('launch_waitlist', 'trial_request') then return jsonb_build_object('ok', false, 'code', 'bad_kind'); end if;
  insert into public.contact_requests (kind, name, email, phone, locale, country_code, interest_tier, interest_term, interest_streams,
                                       payment_method, consent_given, consent_text_version)
  values (p_kind::public.contact_kind, 'TEST INTERNE', 'ops-test-' || v_tag || '@example.test',
          '+1555' || lpad((floor(random() * 10000000))::int::text, 7, '0'), 'en', 'US',
          case when p_kind = 'launch_waitlist' then 'plus' end, case when p_kind = 'launch_waitlist' then '12m' end,
          case when p_kind = 'launch_waitlist' then 1 end, case when p_kind = 'launch_waitlist' then 'paypal' end,
          true, 'ops-test')
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ---------------------------------------------------------------- 8. least privilege
do $$
declare f text;
begin
  foreach f in array array[
    'public.ops_apply(uuid, integer, text, bigint, text, text)',
    'public.ops_confirm_payment(uuid, bigint, text, integer, text, text, text)',
    'public.ops_find_by_ref(text)', 'public.ops_test_request(bigint, text)',
    'public.ops_pending(integer)', 'public.ops_stats(timestamptz)',
    'public.ops_review_claim_due(interval, integer)', 'public.ops_trial_followup_claim_due(interval, integer)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
