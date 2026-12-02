-- ROLLBACK of 20261202130000_ops_exclude_test_records.sql — back to the functions of 20261201120000.
-- No data is touched. Run as the database owner, in one transaction.
begin;
drop trigger if exists contact_requests_reserved_test_marker on public.contact_requests;
drop function if exists private.contact_requests_reserved_test_marker();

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

drop function if exists private.is_internal_test(uuid);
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
commit;
