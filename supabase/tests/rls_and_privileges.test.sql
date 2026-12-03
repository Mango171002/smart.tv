-- =============================================================================
-- Security & integrity tests for the Smart TV schema.
-- Pure SQL (no psql meta-commands) so it can run locally AND on the remote
-- development project. Everything runs inside a transaction that is ROLLED BACK:
-- no data is left behind. Any failed assertion raises and aborts.
-- =============================================================================
begin;

create temporary table _t (name text primary key, ok boolean not null);
grant all on _t to anon, authenticated, service_role;

create or replace function pg_temp.expect_error(sql text, expected_state text, label text)
returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if sqlstate = expected_state or expected_state is null then
      insert into _t values (label, true);
      return;
    end if;
    raise exception 'TEST FAILED [%]: expected SQLSTATE %, got % (%)', label, expected_state, sqlstate, sqlerrm;
  end;
  raise exception 'TEST FAILED [%]: statement succeeded but should have failed', label;
end $$;

create or replace function pg_temp.check(cond boolean, label text)
returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then
    raise exception 'TEST FAILED [%]', label;
  end if;
  insert into _t values (label, true);
end $$;
grant execute on function pg_temp.expect_error(text, text, text), pg_temp.check(boolean, text)
  to anon, authenticated, service_role;

-- ---------- Structure: RLS enabled everywhere, no automatic exposure ----------
select pg_temp.check(
  (select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'), 'rls enabled on every public table');

select pg_temp.check(
  not exists (select 1 from information_schema.role_table_grants
               where table_schema = 'public' and grantee in ('anon', 'authenticated')
                 and privilege_type in ('DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')),
  'no delete/truncate/references/trigger for API roles');

select pg_temp.check(
  not exists (select 1 from information_schema.role_table_grants
               where table_schema = 'public' and grantee = 'anon'
                 and table_name in ('customers', 'orders', 'order_events', 'payment_webhook_events')),
  'anon has no privilege on customer/order/webhook tables');

select pg_temp.check(
  not has_schema_privilege('anon', 'private', 'USAGE')
  and not has_schema_privilege('authenticated', 'private', 'USAGE'),
  'private schema not usable by API roles');

-- A table created after the baseline is NOT exposed automatically.
create table public._exposure_probe (id int);
select pg_temp.check(
  not has_table_privilege('anon', 'public._exposure_probe', 'SELECT')
  and not has_table_privilege('authenticated', 'public._exposure_probe', 'SELECT')
  and not has_table_privilege('service_role', 'public._exposure_probe', 'SELECT'),
  'new tables are not auto-exposed');
drop table public._exposure_probe;

-- ---------- Seed sanity ----------
select pg_temp.check((select count(*) = 3 from public.markets), 'three markets seeded');
select pg_temp.check((select count(*) = 4 from public.plan_tiers), 'four tiers seeded (Ultra Max added 03/12/2026)');
select pg_temp.check((select count(*) = 64 from public.plans where tier_code is not null and is_active), '64 tier/term/stream plans active');
select pg_temp.check((select count(*) = 16 from public.plans where tier_code is null and not is_active), 'legacy plans kept but inactive');
select pg_temp.check((select count(*) = 64 from public.prices where status = 'illustrative' and valid_to is null), '64 current planned prices');
select pg_temp.check((select count(*) = 48 from public.prices where status = 'retired' and valid_to is not null), 'legacy prices retired, not deleted');
select pg_temp.check((select bool_and(duration_months is null) from public.plans where term = 'lifetime'), 'lifetime plans have no duration');
select pg_temp.expect_error($$insert into public.plans (tier_code, term, duration_months, streams) values ('plus', '12m', 12, 2)$$,
  '23505', 'one plan per tier, term and streams');
select pg_temp.expect_error($$insert into public.plans (tier_code, term, duration_months, streams) values ('plus', 'lifetime', 12, 2)$$,
  '23514', 'lifetime plan cannot have a duration');
select pg_temp.check(not exists (select 1 from public.markets where licensed or sales_enabled), 'no market licensed or selling');
select pg_temp.check(not exists (select 1 from public.prices where status = 'approved'), 'no approved prices');
select pg_temp.check(
  (select amount_minor from public.prices pr join public.plans p on p.id = pr.plan_id
    where pr.market_code = 'US' and p.tier_code = 'starter' and p.term = '12m' and p.streams = 1 and pr.valid_to is null) = 5900,
  'Starter 12 months, 1 screen = 59.00 USD');
select pg_temp.check(
  (select amount_minor from public.prices pr join public.plans p on p.id = pr.plan_id
    where pr.market_code = 'US' and p.tier_code = 'ultra' and p.term = 'lifetime' and p.streams = 1 and pr.valid_to is null) = 23699,
  'Ultra lifetime, 1 screen = 236.99 USD');
select pg_temp.check(
  (select amount_minor from public.prices pr join public.plans p on p.id = pr.plan_id
    where pr.market_code = 'US' and p.tier_code = 'ultra' and p.term = 'lifetime' and p.streams = 4 and pr.valid_to is null) = 29699,
  'Ultra lifetime, 4 screens = 296.99 USD');

-- ---------- Integrity constraints ----------
select pg_temp.expect_error($$update public.markets set sales_enabled = true where code = 'US'$$,
  '23514', 'sales cannot be enabled on unlicensed market');
select pg_temp.expect_error(
  $$insert into public.prices (market_code, plan_id, currency, amount_minor)
    select 'EU', id, 'USD', 100 from public.plans limit 1$$, '23514', 'price currency must match market');

-- ---------- Fixtures (as postgres) ----------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'alice@example.test'),
  ('00000000-0000-4000-8000-000000000002', 'bob@example.test');
select pg_temp.check((select count(*) = 2 from public.customers
  where id in ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')),
  'auth signup creates customer rows');

-- ---------- service_role: orders lifecycle ----------
set local role service_role;

insert into public.orders (id, customer_id, email, market_code, plan_id, price_id, currency, subtotal_minor, idempotency_key)
select '10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'alice@example.test',
       pr.market_code, pr.plan_id, pr.id, pr.currency, pr.amount_minor, 'test-idempotency-key-0001'
  from public.prices pr join public.plans p on p.id = pr.plan_id
 where pr.market_code = 'US' and p.tier_code = 'starter' and p.term = '12m' and p.streams = 1 and pr.valid_to is null;

select pg_temp.check((select total_minor = 5900 from public.orders where id = '10000000-0000-4000-8000-000000000001'),
  'order total computed by database');
select pg_temp.check((select count(*) = 1 from public.order_events where order_id = '10000000-0000-4000-8000-000000000001'),
  'order creation audited');

select pg_temp.expect_error(
  $$insert into public.orders (customer_id, email, market_code, plan_id, price_id, currency, subtotal_minor, idempotency_key)
    select null, 'x@example.test', pr.market_code, pr.plan_id, pr.id, pr.currency, 1, 'test-idempotency-key-0002'
      from public.prices pr where pr.market_code = 'US' limit 1$$,
  '23514', 'tampered subtotal rejected');

select pg_temp.expect_error(
  $$insert into public.orders (email, market_code, plan_id, price_id, currency, subtotal_minor, idempotency_key)
    select 'x@example.test', 'CA', pr.plan_id, pr.id, pr.currency, pr.amount_minor, 'test-idempotency-key-0003'
      from public.prices pr where pr.market_code = 'US' limit 1$$,
  '23514', 'price from another market rejected');

select pg_temp.expect_error(
  $$insert into public.orders (email, market_code, plan_id, price_id, currency, subtotal_minor, idempotency_key)
    select 'alice@example.test', market_code, plan_id, price_id, currency, subtotal_minor, idempotency_key
      from public.orders where id = '10000000-0000-4000-8000-000000000001'$$,
  '23505', 'duplicate idempotency key rejected');

select pg_temp.expect_error(
  $$update public.orders set status = 'paid' where id = '10000000-0000-4000-8000-000000000001'$$,
  '23514', 'invalid transition draft -> paid rejected');

select pg_temp.expect_error(
  $$update public.orders set status = 'pending_payment', terms_version = 'v0', terms_accepted_at = now()
     where id = '10000000-0000-4000-8000-000000000001'$$,
  '23514', 'launch gate blocks payment on unlicensed market');

update public.orders set status = 'cancelled' where id = '10000000-0000-4000-8000-000000000001';
select pg_temp.check((select count(*) = 2 from public.order_events where order_id = '10000000-0000-4000-8000-000000000001'),
  'status change audited');
select pg_temp.expect_error(
  $$update public.orders set status = 'draft' where id = '10000000-0000-4000-8000-000000000001'$$,
  '23514', 'cancelled is terminal');

select pg_temp.expect_error($$delete from public.orders$$, '42501', 'service_role cannot delete orders');

insert into public.payment_webhook_events (provider, provider_event_id, event_type, payload)
values ('test', 'evt_1', 'payment.succeeded', '{}'::jsonb);
select pg_temp.expect_error(
  $$insert into public.payment_webhook_events (provider, provider_event_id, event_type, payload)
    values ('test', 'evt_1', 'payment.succeeded', '{}'::jsonb)$$, '23505', 'webhook replay rejected');
reset role;

-- ---------- anon ----------
set local role anon;
select pg_temp.check((select count(*) = 3 from public.markets), 'anon reads markets');
select pg_temp.check((select count(*) = 64 from public.prices), 'anon reads only current prices');
select pg_temp.check((select count(*) = 64 from public.plans), 'anon reads only active plans');
select pg_temp.check((select count(*) = 4 from public.plan_tiers), 'anon reads tiers');
select pg_temp.expect_error($$update public.plan_tiers set max_quality = 'hd'$$, '42501', 'anon cannot change tiers');
select pg_temp.expect_error($$select * from public.orders$$, '42501', 'anon cannot read orders');
select pg_temp.expect_error($$select * from public.customers$$, '42501', 'anon cannot read customers');
select pg_temp.expect_error($$select * from public.payment_webhook_events$$, '42501', 'anon cannot read webhooks');
select pg_temp.expect_error($$select * from public.contact_requests$$, '42501', 'anon cannot read contact requests');
select pg_temp.expect_error($$update public.prices set amount_minor = 1$$, '42501', 'anon cannot change prices');
select pg_temp.expect_error($$insert into public.markets (code, name, currency) values ('XX', 'Test', 'USD')$$,
  '42501', 'anon cannot create markets');

insert into public.contact_requests (kind, name, email, locale, market_code, subject, message, consent_given, consent_text_version)
values ('support', 'Alice', 'alice@example.test', 'en', 'US', 'Device help', 'How do I set up my TV?', true, 'v0-draft');
select pg_temp.check(true, 'anon can submit support request');

-- Trial requests (name + E.164 phone required, insert-only)
insert into public.contact_requests (kind, name, email, phone, locale, market_code, consent_given, consent_text_version)
  values ('trial_request', 'Alex', 'trial@example.test', '+14155550123', 'en', 'US', true, 'v-test');
select pg_temp.check(true, 'anon can submit a trial request with a phone number');
insert into public.contact_requests (kind, email, market_code, marketing_opt_in, consent_given, consent_text_version)
  values ('launch_waitlist', 'optin@example.test', 'US', true, true, 'v-test');
select pg_temp.check(true, 'anon can pre-register with the optional marketing consent');
select pg_temp.expect_error($$select marketing_opt_in from public.contact_requests$$, '42501', 'anon cannot read marketing consent');
insert into public.contact_requests (kind, email, market_code, country_code, preferred_device, device_detail, consent_given, consent_text_version)
  values ('launch_waitlist', 'country@example.test', null, 'MA', 'streaming_device', 'fire_tv', true, 'v-test');
select pg_temp.check(true, 'anon can pre-register with an exact country and a precise device');
insert into public.contact_requests (kind, email, phone, interest_tier, consent_given, consent_text_version)
  values ('launch_waitlist', 'country@example.test', '+212600000000', 'plus', true, 'v-test');
select pg_temp.check(true, 'the same customer can place a second pre-registration (with a WhatsApp number)');
select pg_temp.expect_error($$select invoice_number from public.contact_requests$$, '42501', 'anon cannot read invoice numbers');
select pg_temp.expect_error($$update public.contact_requests set invoice_number = 'X'$$, '42501', 'anon cannot set invoice numbers');
select pg_temp.expect_error($$select country_code from public.contact_requests$$, '42501', 'anon cannot read the country');
select pg_temp.expect_error(
  $$insert into public.contact_requests (kind, email, country_code, consent_given, consent_text_version) values ('launch_waitlist', 'c2@example.test', 'Morocco', true, 'v-test')$$,
  '23514', 'country must be a 2-letter code');
select pg_temp.expect_error(
  $$insert into public.contact_requests (kind, email, device_detail, consent_given, consent_text_version) values ('launch_waitlist', 'c3@example.test', 'toaster', true, 'v-test')$$,
  '23514', 'device detail must be a known value');
select pg_temp.expect_error(
  $$insert into public.contact_requests (kind, name, email, consent_given, consent_text_version) values ('trial_request', 'Alex', 'trial2@example.test', true, 'v-test')$$,
  '23514', 'trial request without phone is rejected');
select pg_temp.expect_error(
  $$insert into public.contact_requests (kind, name, email, phone, consent_given, consent_text_version) values ('trial_request', 'Alex', 'trial3@example.test', '0612', true, 'v-test')$$,
  '23514', 'phone must be in international format');
select pg_temp.expect_error($$select phone from public.contact_requests$$, '42501', 'anon cannot read phone numbers');


select pg_temp.expect_error(
  $$insert into public.contact_requests (kind, email, consent_given, consent_text_version)
    values ('launch_waitlist', 'nobody@example.test', false, 'v0-draft')$$, '42501', 'consent is mandatory (RLS)');
select pg_temp.expect_error(
  $$insert into public.contact_requests (kind, email, consent_given, consent_text_version, status)
    values ('launch_waitlist', 'nobody@example.test', true, 'v0-draft', 'closed')$$, '42501', 'anon cannot set status');
select pg_temp.expect_error(
  $$insert into public.contact_requests (kind, email, subject, consent_given, consent_text_version)
    values ('support', 'nobody@example.test', 'x', true, 'v0-draft')$$, '23514', 'support requires a message');

insert into public.contact_requests (kind, email, market_code, interest_duration_months, interest_streams, preferred_device, consent_given, consent_text_version)
values ('launch_waitlist', 'prereg@example.test', 'EU', 12, 2, 'smart_tv', true, 'v0-draft');
insert into public.contact_requests (kind, email, market_code, interest_tier, interest_term, preferred_device, consent_given, consent_text_version)
values ('launch_waitlist', 'prereg-tier@example.test', 'CA', 'ultra', 'lifetime', 'mobile', true, 'v0-draft');
select pg_temp.check(true, 'anon can pre-register with tier and term');
select pg_temp.check(true, 'anon can pre-register with plan interest');
select pg_temp.expect_error(
  $$insert into public.contact_requests (kind, email, preferred_device, consent_given, consent_text_version)
    values ('launch_waitlist', 'bad-device@example.test', 'toaster', true, 'v0-draft')$$, '23514', 'unknown device rejected');
do $$ begin
  for i in 1..5 loop
    insert into public.contact_requests (kind, email, subject, message, consent_given, consent_text_version)
    values ('support', 'flood@example.test', 'Flood', 'Message number ' || i, true, 'v0-draft');
  end loop;
end $$;
select pg_temp.expect_error(
  $$insert into public.contact_requests (kind, email, subject, message, consent_given, consent_text_version)
    values ('support', 'FLOOD@example.test', 'Flood', 'One message too many', true, 'v0-draft')$$,
  'PT429', 'per-email throttle (case-insensitive)');
reset role;

-- ---------- authenticated (Alice) ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select pg_temp.check((select count(*) = 1 from public.customers), 'alice sees only her customer row');
select pg_temp.check((select count(*) = 1 from public.orders), 'alice sees her order');
select pg_temp.check((select count(*) = 2 from public.order_events), 'alice sees her order events');
update public.customers set full_name = 'Alice A.', marketing_consent = true where id = '00000000-0000-4000-8000-000000000001';
select pg_temp.check((select marketing_consent_at is not null from public.customers), 'consent timestamp recorded');
select pg_temp.expect_error($$update public.customers set email = 'evil@example.test'$$, '42501', 'alice cannot change email');
select pg_temp.expect_error($$update public.orders set status = 'paid'$$, '42501', 'alice cannot update orders');
select pg_temp.expect_error(
  $$insert into public.orders (email, market_code, plan_id, price_id, currency, subtotal_minor, idempotency_key)
    select 'a@example.test', market_code, plan_id, id, currency, amount_minor, 'test-idempotency-key-0009' from public.prices limit 1$$,
  '42501', 'alice cannot create orders directly');

-- ---------- authenticated (Bob) ----------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select pg_temp.check((select count(*) = 0 from public.orders), 'bob cannot see alice orders');
select pg_temp.check((select count(*) = 0 from public.order_events), 'bob cannot see alice order events');
update public.customers set full_name = 'Hacked' where id = '00000000-0000-4000-8000-000000000001';
reset role;
select pg_temp.check((select full_name = 'Alice A.' from public.customers where id = '00000000-0000-4000-8000-000000000001'),
  'bob cannot update alice profile');


-- ---------------------------------------------------------------- Operations bot (Telegram)
reset role;
insert into private.ops_admins (telegram_id, name, role) values (111, 'Sara', 'seller'), (222, 'Omar', 'admin');
insert into public.contact_requests (id, kind, name, email, phone, locale, consent_given, consent_text_version)
values ('20000000-0000-4000-8000-000000000001', 'trial_request', 'Lead L.', 'lead@example.test', '+14155550124', 'en', true, 'test');

set role anon;
select pg_temp.expect_error($$select public.ops_get_settings()$$, '42501', 'anon cannot call ops functions');
select pg_temp.expect_error($$select * from private.ops_cards$$, '42501', 'anon cannot read ops cards');
reset role;
set role authenticated;
select pg_temp.expect_error($$select public.ops_apply('20000000-0000-4000-8000-000000000001', 1, 'contact', 222, 'x')$$, '42501',
  'authenticated users cannot drive the bot');
reset role;

set role service_role;
select pg_temp.check((public.ops_card_open('20000000-0000-4000-8000-000000000001') -> 'card' ->> 'status') = 'new', 'card opens as new');
select pg_temp.check((public.ops_card_open('20000000-0000-4000-8000-000000000001') -> 'card' ->> 'version') = '1', 'opening twice is idempotent');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000001', 1, 'contact', 999, 'Intruder') ->> 'code') = 'forbidden',
  'unknown Telegram user is refused');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000001', 1, 'contact', 111, 'Sara') -> 'card' -> 'card' ->> 'status') = 'contacted',
  'seller marks the lead as contacted');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000001', 1, 'convert', 111, 'Sara') ->> 'code') = 'stale',
  'a stale button (double click) changes nothing');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000001', 2, 'answer', 111, 'Sara') ->> 'code') = 'not_allowed',
  'transitions outside the state machine are refused');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000001', 2, 'undo', 111, 'Sara') -> 'card' -> 'card' ->> 'status') = 'new',
  'a recent action can be undone');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000001', 3, 'undo', 111, 'Sara') ->> 'code') = 'nothing_to_undo',
  'an undo cannot be undone into a loop');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000001', 3, 'convert', 222, 'Omar') ->> 'code') = 'payment_details_required',
  'a trial cannot be converted without a recorded payment');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000001', 3, 'start_trial', 111, 'Sara') -> 'card' -> 'card' ->> 'status') = 'trial_active',
  'seller starts the trial (Trial in progress)');
select pg_temp.check((public.ops_confirm_payment('20000000-0000-4000-8000-000000000001', 111, 'Sara', 9900, 'USD', 'paypal', 'PP-TRIAL-1') ->> 'code') = 'forbidden',
  'a seller cannot confirm a payment');
select pg_temp.check((public.ops_confirm_payment('20000000-0000-4000-8000-000000000001', 222, 'Omar', 9900, 'USD', 'paypal', 'PP-TRIAL-1') -> 'card' -> 'card' ->> 'status') = 'converted',
  'trial converted by an admin with a recorded payment');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000001', 5, 'reopen', 111, 'Sara') ->> 'code') = 'not_allowed',
  'a seller cannot reopen a converted trial');
reset role;
update private.ops_events set created_at = now() where false; -- no-op: journal stays untouched
select pg_temp.expect_error($$update private.ops_events set reason = 'x'$$, '42501', 'the journal is append-only');
select pg_temp.expect_error($$delete from private.ops_events$$, '42501', 'the journal cannot be deleted');
select pg_temp.check((select proconfig @> array['search_path=""'] from pg_proc where oid = 'private.ops_events_append_only()'::regprocedure), 'journal trigger function has a fixed search_path');
set role service_role;
select pg_temp.check((public.ops_set_topic(111, 'support', -100123, 7) ->> 'code') = 'forbidden', 'only admins configure topics');
select pg_temp.check((public.ops_set_topic(222, 'support', -100123, 7) ->> 'ok') = 'true', 'admin configures a topic');
select pg_temp.check((public.ops_get_settings() ->> 'thread_support') = '7', 'topic thread id is stored');
select pg_temp.check((select count(*) = 5 from jsonb_array_elements(public.ops_card_get('20000000-0000-4000-8000-000000000001') -> 'events')),
  'every action is in the journal');
reset role;
set role anon;
select pg_temp.expect_error($$select public.ops_invoice('20000000-0000-4000-8000-000000000001')$$, '42501', 'anon cannot issue invoices');
reset role;
set role service_role;
select pg_temp.check((public.ops_invoice('20000000-0000-4000-8000-000000000001') ->> 'new') = 'true', 'first convert issues an invoice number');
select pg_temp.check((public.ops_invoice('20000000-0000-4000-8000-000000000001') ->> 'new') = 'false', 'the invoice number is given once');
select pg_temp.check((public.ops_invoice('20000000-0000-4000-8000-000000000001') ->> 'number') ~ '^SYG-[0-9]{4}-[0-9]{4,}$', 'invoice number format SYG-YYYY-NNNN');
select pg_temp.check((public.ops_invoice('00000000-0000-4000-8000-000000000000') ->> 'code') = 'not_found', 'unknown request has no invoice');
reset role;
set role anon;
select pg_temp.expect_error($$select public.ops_review_claim_due()$$, '42501', 'anon cannot claim review invitations');
select pg_temp.expect_error($$select review_invite_sent_at from public.contact_requests$$, '42501', 'anon cannot read review invitation dates');
reset role;
set role service_role;
-- the card 2000…0001 was converted just now: not due yet with a 3-day delay, due with no delay
select pg_temp.check(jsonb_array_length(public.ops_review_claim_due(interval '3 days')) = 0, 'no review invitation before 3 days');
select pg_temp.check(public.ops_review_claim_due(interval '0 seconds') @> '[{"id": "20000000-0000-4000-8000-000000000001"}]', 'converted request is invited once due');
select pg_temp.check(jsonb_array_length(public.ops_review_claim_due(interval '0 seconds')) = 0, 'a request is invited only once');
select public.ops_review_release('20000000-0000-4000-8000-000000000001');
select pg_temp.check(jsonb_array_length(public.ops_review_claim_due(interval '0 seconds')) = 1, 'a failed send is retried');
reset role;

-- Trial follow-up (24 h after « Essai envoyé »)
insert into public.contact_requests (id, kind, name, email, phone, locale, consent_given, consent_text_version)
values ('20000000-0000-4000-8000-000000000002', 'trial_request', 'Trial T.', 'trial2@example.test', '+14155550199', 'en', true, 'test');
set role anon;
select pg_temp.expect_error($$select public.ops_trial_followup_claim_due()$$, '42501', 'anon cannot claim trial follow-ups');
select pg_temp.expect_error($$select trial_followup_sent_at from public.contact_requests$$, '42501', 'anon cannot read trial follow-up dates');
reset role;
set role service_role;
select public.ops_card_open('20000000-0000-4000-8000-000000000002');
select pg_temp.check(jsonb_array_length(public.ops_trial_followup_claim_due(interval '0 seconds')) = 0, 'no follow-up before the trial is given');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000002', 1, 'contact', 111, 'Sara') -> 'card' -> 'card' ->> 'status') = 'contacted', 'trial request contacted');
select pg_temp.check(jsonb_array_length(public.ops_trial_followup_claim_due(interval '0 seconds')) = 0, 'no follow-up while the trial has not started');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000002', 2, 'start_trial', 111, 'Sara') -> 'card' -> 'card' ->> 'status') = 'trial_active', 'trial in progress');
select pg_temp.check(jsonb_array_length(public.ops_trial_followup_claim_due(interval '24 hours')) = 0, 'no follow-up before 24 h');
select pg_temp.check(public.ops_trial_followup_claim_due(interval '0 seconds') = '[{"id": "20000000-0000-4000-8000-000000000002", "name": "Trial T.", "email": "trial2@example.test"}]'::jsonb, 'follow-up due once the delay has passed — converted trials are excluded');
select pg_temp.check(jsonb_array_length(public.ops_trial_followup_claim_due(interval '0 seconds')) = 0, 'follow-up sent only once');
select public.ops_trial_followup_release('20000000-0000-4000-8000-000000000002');
select pg_temp.check(jsonb_array_length(public.ops_trial_followup_claim_due(interval '0 seconds')) = 1, 'a failed follow-up is retried');
reset role;

-- ---------------------------------------------------------------- Manual orders and payments (20261201120000)
-- Order placed from the website (anon may insert the payment method, never read it back).
insert into public.contact_requests (id, kind, email, phone, locale, interest_tier, interest_term, interest_streams, payment_method, consent_given, consent_text_version)
values ('20000000-0000-4000-8000-000000000003', 'launch_waitlist', 'order@example.test', '+14155550111', 'en', 'plus', '12m', 1, 'binance_usdt', true, 'test');
set role anon;
insert into public.contact_requests (kind, email, phone, locale, interest_tier, interest_term, interest_streams, payment_method, consent_given, consent_text_version)
values ('launch_waitlist', 'order2@example.test', '+14155550112', 'en', 'plus', '12m', 1, 'paypal', true, 'test');
select pg_temp.check(true, 'the website may store the chosen payment method');
select pg_temp.expect_error($$insert into public.contact_requests (kind, email, locale, payment_method, consent_given, consent_text_version)
  values ('launch_waitlist', 'wu@example.test', 'en', 'western_union', true, 'test')$$, '23514', 'only the four approved payment methods are accepted');
select pg_temp.expect_error($$select payment_method from public.contact_requests$$, '42501', 'anon cannot read payment methods back');
select pg_temp.expect_error($$select * from private.ops_payments$$, '42501', 'anon cannot read the payment ledger');
select pg_temp.expect_error($$select public.ops_confirm_payment('20000000-0000-4000-8000-000000000003', 222, 'x', 100, 'USD', 'paypal', 'REF1')$$, '42501', 'anon cannot confirm payments');
-- One free trial per customer (same e-mail, or same WhatsApp number).
select pg_temp.expect_error($$insert into public.contact_requests (kind, name, email, phone, locale, consent_given, consent_text_version)
  values ('trial_request', 'Again', 'LEAD@example.test', '+14155550000', 'en', true, 'test')$$, 'PT409', 'a second trial with the same e-mail is refused');
select pg_temp.expect_error($$insert into public.contact_requests (kind, name, email, phone, locale, consent_given, consent_text_version)
  values ('trial_request', 'Again', 'other@example.test', '+14155550124', 'en', true, 'test')$$, 'PT409', 'a second trial with the same WhatsApp number is refused');
insert into public.contact_requests (kind, name, email, phone, locale, consent_given, consent_text_version)
values ('trial_request', 'New', 'fresh@example.test', '+14155550177', 'en', true, 'test');
select pg_temp.check(true, 'a first trial for a new customer is accepted');
reset role;

set role service_role;
select public.ops_card_open('20000000-0000-4000-8000-000000000003');
select pg_temp.check((public.ops_card_get('20000000-0000-4000-8000-000000000003') -> 'request' ->> 'payment_method') = 'binance_usdt', 'the card shows the chosen payment method');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000003', 1, 'validate', 222, 'Omar') ->> 'code') = 'payment_not_confirmed',
  'an order cannot be validated before its payment is confirmed');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000003', 1, 'confirm_payment', 222, 'Omar') ->> 'code') = 'payment_details_required',
  'a payment cannot be confirmed without amount, currency, method and reference');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000003', 1, 'contact', 111, 'Sara') -> 'card' -> 'card' ->> 'status') = 'contacted',
  'order contacted on WhatsApp');
select pg_temp.check((public.ops_confirm_payment('20000000-0000-4000-8000-000000000003', 222, 'Omar', 0, 'USD', 'paypal', 'REF-0') ->> 'code') = 'invalid_payment', 'a zero amount is refused');
select pg_temp.check((public.ops_confirm_payment('20000000-0000-4000-8000-000000000003', 222, 'Omar', 4900, 'usd', 'paypal', 'REF-0') ->> 'code') = 'invalid_payment', 'a malformed currency is refused');
select pg_temp.check((public.ops_confirm_payment('20000000-0000-4000-8000-000000000003', 222, 'Omar', 4900, 'USD', 'moneygram', 'REF-0') ->> 'code') = 'invalid_payment', 'a removed payment method is refused');
select pg_temp.check((public.ops_confirm_payment('20000000-0000-4000-8000-000000000003', 222, 'Omar', 4900, 'USD', 'paypal', 'PP-TRIAL-1') ->> 'code') = 'duplicate_reference',
  'a transaction reference cannot be used twice');
select pg_temp.check((public.ops_confirm_payment('20000000-0000-4000-8000-000000000003', 222, 'Omar', 4900, 'USDT', 'binance_usdt', 'BN-0001') -> 'card' -> 'card' ->> 'status') = 'paid',
  'admin confirms the payment actually received');
select pg_temp.check((public.ops_card_get('20000000-0000-4000-8000-000000000003') -> 'payment') @> '{"amount_minor": 4900, "currency": "USDT", "method": "binance_usdt", "reference": "BN-0001", "recorded_by": "Omar"}',
  'the payment records amount, currency, method, reference and administrator');
select pg_temp.check((public.ops_card_get('20000000-0000-4000-8000-000000000003') -> 'payment' ->> 'at') is not null, 'the payment records its timestamp');
select pg_temp.check((public.ops_confirm_payment('20000000-0000-4000-8000-000000000003', 222, 'Omar', 4900, 'USDT', 'binance_usdt', 'BN-0002') ->> 'code') = 'already_confirmed',
  'a second confirmation changes nothing');
reset role;
select pg_temp.check((select count(*) = 1 from private.ops_payments where request_id = '20000000-0000-4000-8000-000000000003'), 'one payment row per confirmation');
set role service_role;
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000003', 3, 'validate', 111, 'Sara') ->> 'code') = 'admin_only', 'a seller cannot validate an order');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000003', 3, 'undo', 111, 'Sara') ->> 'code') = 'admin_only', 'a seller cannot undo a payment confirmation');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000003', 3, 'undo', 222, 'Omar') -> 'card' -> 'card' ->> 'status') = 'contacted', 'admin undoes a mistaken confirmation');
select pg_temp.check((public.ops_card_get('20000000-0000-4000-8000-000000000003') -> 'payment') = 'null'::jsonb, 'the undone payment is voided');
reset role;
select pg_temp.check((select count(*) = 2 from private.ops_payments where request_id = '20000000-0000-4000-8000-000000000003'), 'the voided payment stays in the ledger');
set role service_role;
select pg_temp.check((public.ops_confirm_payment('20000000-0000-4000-8000-000000000003', 222, 'Omar', 4900, 'USDT', 'binance_usdt', 'BN-0001') -> 'card' -> 'card' ->> 'status') = 'paid',
  'a voided reference can be recorded again');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000003', 5, 'validate', 222, 'Omar') -> 'card' -> 'card' ->> 'status') = 'validated', 'admin validates after manual activation');
select pg_temp.check((public.ops_apply('20000000-0000-4000-8000-000000000003', 6, 'validate', 222, 'Omar') ->> 'code') = 'already_validated', 'an order is validated only once');
select pg_temp.check((public.ops_find_by_ref('20000000000040008000000000000003') ->> 'code') = 'not_found', 'finished cards are not found by reference');
select pg_temp.check((public.ops_find_by_ref('20000000000040008000000000000002') ->> 'id') = '20000000-0000-4000-8000-000000000002', 'a card in progress is found by reference');
reset role;
insert into public.contact_requests (id, kind, email, locale, consent_given, consent_text_version)
values ('20000000-0000-4000-8000-000000000004', 'launch_waitlist', 'order4@example.test', 'en', true, 'test');
set role service_role;
select public.ops_card_open('20000000-0000-4000-8000-000000000004');
select pg_temp.check((public.ops_find_by_ref('200000') ->> 'code') = 'ambiguous', 'an ambiguous short reference is refused');
select pg_temp.check((public.ops_find_by_ref('zz') ->> 'code') = 'bad_ref', 'malformed references are refused');
select pg_temp.check((public.ops_stats(now() - interval '1 hour') ->> 'validated') = '1', 'statistics count validated orders');
reset role;
select pg_temp.expect_error($$update private.ops_payments set amount_minor = 1$$, '42501', 'the payment ledger is append-only');
select pg_temp.expect_error($$delete from private.ops_payments$$, '42501', 'payments cannot be deleted');
select pg_temp.check((select proconfig @> array['search_path=""'] from pg_proc where oid = 'public.ops_confirm_payment(uuid, bigint, text, integer, text, text, text)'::regprocedure),
  'payment confirmation has a fixed search_path');

-- ---------------------------------------------------------------- Internal test records (/test)
set role anon;
select pg_temp.expect_error($$select public.ops_test_request(222, 'launch_waitlist')$$, '42501', 'anon cannot create internal test records');
reset role;
set role service_role;
select pg_temp.check((public.ops_test_request(111, 'launch_waitlist') ->> 'code') = 'forbidden', 'a seller cannot create internal test records');
select pg_temp.check((public.ops_test_request(222, 'support') ->> 'code') = 'bad_kind', 'only order and trial test records');
select pg_temp.check((public.ops_test_request(222, 'trial_request') ->> 'ok') = 'true', 'admin creates an internal test trial');
reset role;
select pg_temp.check((select bool_and(name = 'TEST INTERNE' and email ~ '^ops-test-[0-9]+@example\.test$' and phone ~ '^\+1555[0-9]{7}$')
  from public.contact_requests where consent_text_version = 'ops-test'), 'test records are clearly identified (name, reserved domain, 555 number)');

-- ---------------------------------------------------------------- Test records excluded from business figures (20261202130000)
set role anon;
select pg_temp.expect_error($$insert into public.contact_requests (kind, email, locale, payment_method, consent_given, consent_text_version)
  values ('launch_waitlist', 'spoof@example.test', 'en', 'paypal', true, 'ops-test')$$, '42501', 'the website cannot use the reserved test marker');
reset role;
set role service_role;
select pg_temp.check((public.ops_stats(now() - interval '1 hour') ->> 'tests')::int >= 1, 'test records are counted separately');
select pg_temp.check((select count(*) from public.contact_requests where consent_text_version = 'ops-test')::int
  = (public.ops_stats(now() - interval '1 hour') ->> 'tests')::int, 'every test record is identified as a test');
reset role;
-- A test order taken to « paid »: not in the business figures, and never selected for customer e-mails.
set role service_role;
select pg_temp.check((public.ops_stats(now() - interval '1 hour') ->> 'payments')::int = 2, 'confirmed payments = order 003 + converted trial 001 (voided one excluded)');
select public.ops_card_open((public.ops_test_request(222, 'launch_waitlist') ->> 'id')::uuid);
reset role;
select set_config('test.tid', (select id::text from public.contact_requests where consent_text_version = 'ops-test' and kind = 'launch_waitlist' order by created_at desc limit 1), false);
set role service_role;
select pg_temp.check((public.ops_confirm_payment(current_setting('test.tid')::uuid, 222, 'Omar', 6900, 'USD', 'paypal', 'TEST-INTERNAL-9') -> 'card' -> 'card' ->> 'status') = 'paid', 'test order paid');
select pg_temp.check((public.ops_stats(now() - interval '1 hour') ->> 'payments')::int = 2, 'a test payment is not a business payment');
select pg_temp.check((public.ops_stats(now() - interval '1 hour') ->> 'paid')::int = 1, 'a test payment confirmation is not counted');
select pg_temp.check(public.ops_review_claim_due(interval '0 seconds') @> '[]'::jsonb and not (public.ops_review_claim_due(interval '0 seconds')::text like '%ops-test%'), 'test records never get a review invitation');
reset role;

-- ---------------------------------------------------------------- Private tester mode (20261203100000)
set role anon;
select pg_temp.expect_error($$select public.ops_tester_insert('{"kind":"trial_request","name":"X","email":"x@example.test","phone":"+15555550999"}')$$, '42501', 'the website cannot store tester requests directly');
select pg_temp.expect_error($$select public.ops_tester_revoke(222)$$, '42501', 'anon cannot revoke tester links');
reset role;
set role service_role;
select set_config('test.tester1', public.ops_tester_insert('{"kind":"trial_request","name":"Colleague One","email":"colleague@example.test","phone":"+15555550998","locale":"fr","country_code":"FR"}')::text, false);
select pg_temp.check(public.ops_card_open(current_setting('test.tester1')::uuid) -> 'request' ->> 'internal_test' = 'true', 'a tester request is an internal test record (card flag)');
select pg_temp.check(public.ops_tester_insert('{"kind":"trial_request","name":"Colleague One","email":"colleague@example.test","phone":"+15555550998"}') is not null,
  'a colleague may test the trial several times');
select pg_temp.check((public.ops_stats(now() - interval '1 hour') ->> 'trials')::int
  = (select count(*) from public.contact_requests where kind = 'trial_request' and created_at >= now() - interval '1 hour' and consent_text_version <> 'ops-test')::int,
  'tester trials are not counted as real trials');
select pg_temp.check((public.ops_tester_revoke(111) ->> 'code') = 'forbidden', 'a seller cannot revoke tester links');
select pg_temp.check((public.ops_tester_revoke(222) ->> 'epoch')::int = 1, 'first revocation sets epoch 1');
select pg_temp.check((public.ops_tester_revoke(222) ->> 'epoch')::int = 2, 'each revocation invalidates the previous links');
select pg_temp.check((public.ops_get_settings() ->> 'tester_epoch')::int = 2, 'the epoch is readable by the server');
reset role;
set role anon;
insert into public.contact_requests (kind, name, email, phone, locale, consent_given, consent_text_version)
values ('trial_request', 'Real', 'colleague@example.test', '+15555550998', 'en', true, 'test');
select pg_temp.check(true, 'a test trial never blocks a real trial with the same e-mail or number');
reset role;

-- Ultra Max (20261203120000): price of the new plan, quality not raised to 8K without proof.
select pg_temp.check((select pr.amount_minor from public.prices pr join public.plans p on p.id = pr.plan_id
  where p.tier_code = 'max' and p.term = '12m' and p.streams = 1 and pr.valid_to is null) = 12900, 'Ultra Max 12 months 1 device = 129 USD');
select pg_temp.check((select max_quality from public.plan_tiers where code = 'max') = 'uhd', 'Ultra Max quality not recorded as 8K without proof');

select 'PASSED: ' || count(*) || ' assertions' as result from _t;
rollback;
