-- ROLLBACK of 20261203100000_tester_mode.sql — back to 20261202130000 / 20261201120000. No data is touched.
-- Tester requests already stored stay test records only through their consent version; after this rollback
-- private.is_internal_test() again requires the name « TEST INTERNE » (they would then count as real requests).
begin;
drop function if exists public.ops_tester_insert(jsonb);
drop function if exists public.ops_tester_revoke(bigint);
delete from private.ops_settings where key = 'tester_epoch';

create or replace function private.is_internal_test(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select r.name = 'TEST INTERNE' and r.consent_text_version = 'ops-test'
           and r.email ~ '^ops-test-[0-9]+@example\.test$'
      from public.contact_requests r where r.id = p_request), false)
$$;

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
revoke all on function private.is_internal_test(uuid), private.ops_card_json(uuid), private.contact_requests_trial_once() from public, anon, authenticated;
commit;
