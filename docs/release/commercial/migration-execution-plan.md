# Migration 20261201120000 — execution plan (production project `gsxgfefpkosrlflggdxv`)

Status: **prepared, NOT applied.** Requires the owner's explicit approval before step 3.

| | |
|---|---|
| Project | Smart TV — `gsxgfefpkosrlflggdxv` — eu-central-1 (Frankfurt), organization Mushtarik LLC. Matches `wrangler.jsonc`, `.env.production` and `.github/workflows/monitor.yml` (`SUPABASE_URL`). |
| Migration | `supabase/migrations/20261201120000_manual_orders_payments.sql` |
| Rollback | `supabase/rollback/20261201120000_manual_orders_payments.rollback.sql` |
| Tested | Throw-away PostgreSQL 16 + Supabase role shim: full history + seeds (`npm run db:test`, 156 assertions), operational test of the bot against it (`npm run test:ops`), rollback then re-apply, double apply (idempotent), and the prerequisite guard (stops with no change when a prerequisite is missing). |
| Effect | Additive: column `contact_requests.payment_method`, table `private.ops_payments` (append-only), trigger « one trial per customer », wider status/action CHECKs, replaced service_role-only functions, new functions `ops_confirm_payment`, `ops_find_by_ref`. No existing row is changed or deleted. |
| Order of release | Migration first, then the application version that uses it (the bot calls `ops_confirm_payment`). The current production code keeps running after the migration (same function signatures); its « Converti » button is then refused by the database (payment record required) until the new code is deployed. |

## 0. Read-only checks (no change) — SQL editor of the project

```sql
-- Applied migrations: the three prerequisites must be listed.
select version, name from supabase_migrations.schema_migrations order by version;
-- Prerequisites the migration checks itself (all must be true).
select to_regclass('private.ops_cards') is not null  as ops_bot,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'contact_requests' and column_name = 'anonymised_at') as retention_purge,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'contact_requests' and column_name = 'trial_followup_sent_at') as trial_followups;
-- Objects the migration creates must not exist yet.
select to_regclass('private.ops_payments') as payments_table,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'contact_requests' and column_name = 'payment_method') as payment_method_column;
-- Rows a stricter rule could affect (information only; the trigger checks only NEW inserts).
select lower(email), count(*) from public.contact_requests where kind = 'trial_request' group by 1 having count(*) > 1;
select status, count(*) from private.ops_cards group by 1;
```

If `retention_purge` is false, migration `20261124130000_retention_purge.sql` must be reviewed and applied first
(separate approval). The new migration refuses to run without it.

## 1. Backup (before any change)

1. Dashboard → Project Settings → Billing / Add-ons: note whether daily backups (Pro plan) or Point-in-Time Recovery
   are active; Dashboard → Database → Backups: confirm a backup from today exists and note its time.
2. Logical export of what the migration touches (from the owner's computer, with the database connection string from
   Dashboard → Connect; the password is never pasted in a chat):
   ```bash
   pg_dump "$SUPABASE_DB_URL" --schema=private --schema=public --schema-only -f sygma-schema-before-20261201.sql
   pg_dump "$SUPABASE_DB_URL" --data-only -t public.contact_requests -t 'private.ops_*' -f sygma-data-before-20261201.sql
   ```
   Keep both files offline (they contain personal data: encrypted storage, deleted after the retention period).

## 2. Approval

Owner's written « apply 20261201120000 » after reading the migration file.

## 3. Apply (one transaction)

SQL editor → paste `begin;` + the full content of the migration file + `commit;` → Run. Any error rolls everything
back (nothing is half-applied). With the Supabase CLI instead: `supabase db push` from the repository.

## 4. Verify (read-only)

```sql
select to_regclass('private.ops_payments') is not null as payments_table;
select has_function_privilege('anon', 'public.ops_confirm_payment(uuid, bigint, text, integer, text, text, text)', 'execute') as anon_can_confirm; -- must be false
select has_function_privilege('service_role', 'public.ops_confirm_payment(uuid, bigint, text, integer, text, text, text)', 'execute') as server_can_confirm; -- must be true
select tgname from pg_trigger where tgrelid = 'public.contact_requests'::regclass and not tgisinternal; -- includes contact_requests_trial_once
```
Then Dashboard → Advisors (security and performance): no new warning. Then deploy the application (staging first).

## 5. Rollback

- Before any new-status row exists: run the rollback file (one transaction, it stops by itself if paid / validated /
  trial statuses are already in use). Export `private.ops_payments` first — it is accounting evidence:
  `copy (select * from private.ops_payments order by id) to stdout with csv header;`
- Application: redeploy the previous production version (`533326bc-f697-48c0-a7ad-7ef76723b4a5`) first if the new
  code is already live, then roll the database back.
- Full restore (last resort, loses later writes): Dashboard → Database → Backups → restore the backup of step 1, or
  PITR to the minute before step 3.
