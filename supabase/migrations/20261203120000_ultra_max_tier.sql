-- Fourth plan « Ultra Max » (owner decision 03/12/2026): 129 USD per year for 1 device, same rules as the other plans
-- (devices +10 / +18 / +25 per year, 24 months -20 %, 36 months -30 %, .99 rounding). Prices stay « illustrative »
-- (never chargeable) like every other price until approved for sale. 8K and 14-day replay are NOT recorded:
-- max_quality stays 'uhd' until the supplier confirms them in writing.
-- Additive: wider CHECK constraints (every existing row stays valid) and new rows only; nothing is updated or deleted.
-- Rollback: supabase/rollback/20261203120000_ultra_max_tier.rollback.sql

alter table public.plan_tiers drop constraint if exists plan_tiers_code_check;
alter table public.plan_tiers add constraint plan_tiers_code_check check (code in ('starter', 'plus', 'ultra', 'max'));

alter table public.contact_requests drop constraint if exists contact_requests_interest_tier_check;
alter table public.contact_requests add constraint contact_requests_interest_tier_check
  check (interest_tier in ('starter', 'plus', 'ultra', 'max')) not valid;
alter table public.contact_requests validate constraint contact_requests_interest_tier_check;

insert into public.plan_tiers (code, sort_order, max_quality) values ('max', 4, 'uhd')
on conflict (code) do nothing;

insert into public.plans (tier_code, term, duration_months, streams)
select 'max', v.term, v.duration_months, v.streams
from (values
  ('12m', 12, 1), ('12m', 12, 2), ('12m', 12, 3), ('12m', 12, 4),
  ('24m', 24, 1), ('24m', 24, 2), ('24m', 24, 3), ('24m', 24, 4),
  ('36m', 36, 1), ('36m', 36, 2), ('36m', 36, 3), ('36m', 36, 4),
  ('lifetime', null, 1), ('lifetime', null, 2), ('lifetime', null, 3), ('lifetime', null, 4)
) as v (term, duration_months, streams)
on conflict (tier_code, term, streams) where tier_code is not null do nothing;

insert into public.prices (market_code, plan_id, currency, amount_minor, status, valid_from)
select 'US', p.id, 'USD', v.amount_minor, 'illustrative', now()
from (values
  ('max', '12m', 1, 12900),
  ('max', '12m', 2, 13900),
  ('max', '12m', 3, 14700),
  ('max', '12m', 4, 15400),
  ('max', '24m', 1, 20599),
  ('max', '24m', 2, 22199),
  ('max', '24m', 3, 23499),
  ('max', '24m', 4, 24599),
  ('max', '36m', 1, 26999),
  ('max', '36m', 2, 29099),
  ('max', '36m', 3, 30799),
  ('max', '36m', 4, 32299),
  ('max', 'lifetime', 1, 30899),
  ('max', 'lifetime', 2, 33299),
  ('max', 'lifetime', 3, 35199),
  ('max', 'lifetime', 4, 36899)
) as v (tier_code, term, streams, amount_minor)
join public.plans p on p.tier_code = v.tier_code and p.term = v.term and p.streams = v.streams
where not exists (
  select 1 from public.prices x
   where x.market_code = 'US' and x.plan_id = p.id and x.valid_to is null and x.status <> 'retired'
);
