-- =============================================================================
-- ROLLBACK of 20261201120000_manual_orders_payments.sql — back to the workflow of 877de61.
-- Run as the database owner, in ONE transaction. Close the order form first (FEATURE_CONTACT_FORM=false).
--
-- The payment ledger private.ops_payments is DROPPED: export it first, it is accounting evidence:
--   copy (select * from private.ops_payments order by id) to stdout with csv header;
-- Cards already in a new status (paid, validated, trial_active, trial_done) or journal rows with a new action
-- make the old CHECK constraints impossible: the rollback then stops (see the guard) — resolve them by hand.
-- =============================================================================
begin;

do $$
begin
  if exists (select 1 from private.ops_cards where status in ('paid', 'validated', 'trial_active', 'trial_done'))
     or exists (select 1 from private.ops_events where action in ('confirm_payment', 'validate', 'start_trial', 'end_trial')) then
    raise exception 'rollback blocked: cards or journal rows use the manual-payment statuses';
  end if;
end $$;

drop function if exists public.ops_confirm_payment(uuid, bigint, text, integer, text, text, text);
drop function if exists public.ops_find_by_ref(text);
drop function if exists public.ops_test_request(bigint, text);

-- previous versions (20261114230000, 20261114200000, 20261114210000, 20261115130000, 20261116220000)
create or replace function private.ops_card_json(p_request uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'request', jsonb_build_object(
      'id', r.id, 'kind', r.kind, 'name', r.name, 'email', r.email, 'phone', r.phone,
      'market', r.market_code, 'country', r.country_code, 'subject', r.subject, 'message', r.message,
      'tier', r.interest_tier, 'term', r.interest_term, 'streams', r.interest_streams,
      'device', r.preferred_device, 'device_detail', r.device_detail,
      'marketing', r.marketing_opt_in, 'created_at', r.created_at),
    'card', jsonb_build_object(
      'flow', c.flow, 'status', c.status, 'version', c.version,
      'chat_id', c.chat_id, 'thread_id', c.thread_id, 'message_id', c.message_id),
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

create or replace function public.ops_apply(
  p_request uuid, p_version integer, p_action text, p_actor bigint, p_actor_name text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.ops_role(p_actor);
  c private.ops_cards%rowtype;
  v_to text;
  v_last private.ops_events%rowtype;
  v_undoes bigint;
begin
  if v_role is null then return jsonb_build_object('ok', false, 'code', 'forbidden'); end if;
  select * into c from private.ops_cards where request_id = p_request for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if c.version <> p_version then
    return jsonb_build_object('ok', false, 'code', 'stale', 'card', private.ops_card_json(p_request));
  end if;

  if p_action = 'undo' then
    select e.* into v_last from private.ops_events e
     where e.request_id = p_request and e.action not in ('create', 'undo')
       and not exists (select 1 from private.ops_events u where u.undoes = e.id)
     order by e.id desc limit 1;
    if not found or v_last.to_status <> c.status then
      return jsonb_build_object('ok', false, 'code', 'nothing_to_undo', 'card', private.ops_card_json(p_request));
    end if;
    if v_last.created_at < now() - interval '10 minutes' and v_role <> 'admin' then
      return jsonb_build_object('ok', false, 'code', 'admin_only');
    end if;
    v_to := v_last.from_status; v_undoes := v_last.id;
  else
    v_to := case
      when c.flow = 'lead' and p_action = 'contact' and c.status = 'new' then 'contacted'
      when c.flow = 'lead' and p_action = 'convert' and c.status in ('new', 'contacted') then 'converted'
      when c.flow = 'lead' and p_action = 'lose' and c.status in ('new', 'contacted') then 'lost'
      when c.flow = 'lead' and p_action = 'reopen' and c.status = 'lost' then 'new'
      when c.flow = 'lead' and p_action = 'reopen' and c.status = 'converted' and v_role = 'admin' then 'contacted'
      when c.flow = 'support' and p_action = 'answer' and c.status = 'open' then 'answered'
      when c.flow = 'support' and p_action = 'close' and c.status in ('open', 'answered') then 'closed'
      when c.flow = 'support' and p_action = 'reopen' and c.status = 'closed' then 'open'
      else null end;
    if v_to is null then
      return jsonb_build_object('ok', false, 'code', 'not_allowed', 'card', private.ops_card_json(p_request));
    end if;
  end if;

  update private.ops_cards set status = v_to, version = version + 1, updated_at = now() where request_id = p_request;
  insert into private.ops_events (request_id, action, from_status, to_status, actor_id, actor_name, reason, undoes)
  values (p_request, p_action, c.status, v_to, p_actor, left(coalesce(p_actor_name, '?'), 80), left(p_reason, 300), v_undoes);
  return jsonb_build_object('ok', true, 'card', private.ops_card_json(p_request));
end $$;

create or replace function public.ops_pending(p_limit integer default 20) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select r.id, r.kind, r.name, r.email, c.status, c.created_at, c.chat_id, c.message_id
      from private.ops_cards c join public.contact_requests r on r.id = c.request_id
     where c.status in ('new', 'contacted', 'open')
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
    'converted', (select count(*) from private.ops_events e where e.action = 'convert' and e.created_at >= p_since
                    and not exists (select 1 from private.ops_events u where u.undoes = e.id)),
    'pending', (select count(*) from private.ops_cards where status in ('new', 'contacted', 'open'))
  )
$$;

create or replace function public.ops_review_claim_due(p_after interval default interval '3 days', p_limit integer default 25)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  with due as (
    select r.id
      from public.contact_requests r
      join private.ops_cards c on c.request_id = r.id
     where c.status = 'converted'
       and r.review_invite_sent_at is null
       and r.kind <> 'support'
       and exists (
         select 1 from private.ops_events e
          where e.request_id = r.id and e.action = 'convert'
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
       and c.status = 'contacted'
       and r.trial_followup_sent_at is null
       and exists (
         select 1 from private.ops_events e
          where e.request_id = r.id and e.action = 'contact'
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

drop function if exists private.ops_active_payment(uuid);
drop table if exists private.ops_payments;
drop function if exists private.ops_payments_append_only();

alter table private.ops_events drop constraint if exists ops_events_action_check;
alter table private.ops_events add constraint ops_events_action_check
  check (action in ('create', 'contact', 'convert', 'lose', 'reopen', 'answer', 'close', 'undo'));
alter table private.ops_cards drop constraint if exists ops_cards_status_valid;
alter table private.ops_cards add constraint ops_cards_status_valid check (
  (flow = 'lead' and status in ('new', 'contacted', 'converted', 'lost'))
  or (flow = 'support' and status in ('open', 'answered', 'closed')));

drop trigger if exists contact_requests_trial_once on public.contact_requests;
drop function if exists private.contact_requests_trial_once();

revoke insert (payment_method) on public.contact_requests from anon, authenticated;
alter table public.contact_requests drop column if exists payment_method;

revoke all on function private.ops_card_json(uuid) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['public.ops_apply(uuid, integer, text, bigint, text, text)', 'public.ops_pending(integer)',
    'public.ops_stats(timestamptz)', 'public.ops_review_claim_due(interval, integer)', 'public.ops_trial_followup_claim_due(interval, integer)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

commit;
