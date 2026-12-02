-- Private tester mode on the live site (owner request 02/12/2026): colleagues invited with a signed link test the
-- order, trial and contact forms on www.sygmatv.com while the public site stays closed. Their requests are internal
-- test records — never sales, excluded from figures, e-mails to the team mailbox only.
--
-- Changes (no row is updated or deleted):
--   1. A test record is now any request carrying the reserved consent version « ops-test » (only server functions
--      can set it: the website roles are refused by contact_requests_reserved_test_marker since 20261202130000).
--   2. Card data exposes `internal_test` so the bot labels the card and routes e-mails to the team mailbox.
--   3. One free trial per customer ignores test records (a colleague's test never blocks a future real trial).
--   4. public.ops_tester_insert(): stores a tester's request as a test record (service_role only).
--   5. public.ops_tester_revoke(): an administrator invalidates every tester link at once (/fintest).
-- Rollback: supabase/rollback/20261203100000_tester_mode.rollback.sql

do $$
begin
  if to_regprocedure('private.is_internal_test(uuid)') is null then
    raise exception 'prerequisite missing: 20261202130000_ops_exclude_test_records';
  end if;
end $$;

-- 1. Definition -------------------------------------------------------------------------
create or replace function private.is_internal_test(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select r.consent_text_version = 'ops-test' from public.contact_requests r where r.id = p_request), false)
$$;
revoke all on function private.is_internal_test(uuid) from public, anon, authenticated;

-- 2. Card data with the test flag -------------------------------------------------------------
create or replace function private.ops_card_json(p_request uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'request', jsonb_build_object(
      'id', r.id, 'kind', r.kind, 'name', r.name, 'email', r.email, 'phone', r.phone,
      'market', r.market_code, 'country', r.country_code, 'subject', r.subject, 'message', r.message,
      'tier', r.interest_tier, 'term', r.interest_term, 'streams', r.interest_streams,
      'device', r.preferred_device, 'device_detail', r.device_detail,
      'payment_method', r.payment_method,
      'internal_test', r.consent_text_version = 'ops-test',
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

-- 3. One free trial per customer: test records neither count nor are checked ------------------
create or replace function private.contact_requests_trial_once() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'trial_request' and new.consent_text_version is distinct from 'ops-test' then
    perform pg_advisory_xact_lock(hashtext('sygma_trial:' || lower(new.email)));
    if exists (
      select 1 from public.contact_requests c
       where c.kind = 'trial_request' and c.anonymised_at is null
         and c.consent_text_version is distinct from 'ops-test'
         and (lower(c.email) = lower(new.email) or (new.phone is not null and c.phone = new.phone))
    ) then
      raise exception 'free trial already used' using errcode = 'PT409';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.contact_requests_trial_once() from public, anon, authenticated;

-- 4. A tester's request, stored as a test record ---------------------------------------------
create or replace function public.ops_tester_insert(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.contact_requests (kind, name, email, phone, locale, market_code, country_code, subject, message,
                                       interest_tier, interest_term, interest_streams, preferred_device, device_detail,
                                       payment_method, marketing_opt_in, consent_given, consent_text_version)
  values ((p ->> 'kind')::public.contact_kind, p ->> 'name', p ->> 'email', p ->> 'phone', coalesce(p ->> 'locale', 'en'),
          p ->> 'market_code', p ->> 'country_code', p ->> 'subject', p ->> 'message',
          p ->> 'interest_tier', p ->> 'interest_term', (p ->> 'interest_streams')::integer,
          p ->> 'preferred_device', p ->> 'device_detail', p ->> 'payment_method',
          false, true, 'ops-test')
  returning id into v_id;
  return v_id;
end $$;

-- 5. Revoke every tester link (/fintest, administrators only) ----------------------------------
create or replace function public.ops_tester_revoke(p_actor bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_epoch integer;
begin
  if private.ops_role(p_actor) is distinct from 'admin' then return jsonb_build_object('ok', false, 'code', 'forbidden'); end if;
  insert into private.ops_settings as s (key, value) values ('tester_epoch', '1'::jsonb)
    on conflict (key) do update set value = to_jsonb(coalesce((s.value)::text::integer, 0) + 1), updated_at = now()
  returning (s.value)::text::integer into v_epoch;
  return jsonb_build_object('ok', true, 'epoch', v_epoch);
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.ops_tester_insert(jsonb)', 'public.ops_tester_revoke(bigint)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
