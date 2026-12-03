-- ROLLBACK of 20261203120000_ultra_max_tier.sql — removes the « Ultra Max » plan rows.
-- Stops by itself if a request already names the plan (interest_tier = 'max'): such rows are customer data.
begin;
do $$
begin
  if exists (select 1 from public.contact_requests where interest_tier = 'max') then
    raise exception 'rollback blocked: requests already name the Ultra Max plan';
  end if;
end $$;
delete from public.prices where plan_id in (select id from public.plans where tier_code = 'max');
delete from public.plans where tier_code = 'max';
delete from public.plan_tiers where code = 'max';
alter table public.contact_requests drop constraint if exists contact_requests_interest_tier_check;
alter table public.contact_requests add constraint contact_requests_interest_tier_check
  check (interest_tier in ('starter', 'plus', 'ultra'));
alter table public.plan_tiers drop constraint if exists plan_tiers_code_check;
alter table public.plan_tiers add constraint plan_tiers_code_check check (code in ('starter', 'plus', 'ultra'));
commit;
