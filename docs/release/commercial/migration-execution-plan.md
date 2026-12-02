# Pending migrations — execution plan (production project `gsxgfefpkosrlflggdxv`)

## Live inspection (read-only, 02/12/2026)

- Access verified: project « Smart TV », organization Mushtarik LLC (plan Pro: daily backups), eu-central-1,
  Postgres 17, status healthy. `the-rise-dev` untouched.
- Applied live: the 22 migrations up to `trial_followups`. **Not applied: `20261124120000_locales_8_languages`,
  `20261124130000_retention_purge`, `20261201120000_manual_orders_payments`.**
- Consequence (launch-critical): the live check still accepts only `en` / `fr` for a request's language — with the
  forms open, every request from the de / es / it / nl / sv / nb pages would be refused. Applying
  `20261124120000` fixes it.
- Schema drift: none. Functions (30), columns (128), constraints (86), table and column grants are identical to a
  database built from the repository at the same level (hash comparison).
- Data: 19 requests (11 orders, 8 trials, all `en`), 18 cards (12 new, 3 contacted, 3 converted), 1 active admin,
  Telegram settings present. Every trial has a name and a phone (required by `20261124130000`); one e-mail / one
  phone appears on two trials (kept; the new « one trial per customer » rule applies to new requests only).
- Rehearsal: the three migrations applied in order, one transaction each, on that identical copy with rows mirroring
  the live data (legacy « converted » card, duplicate trial): all OK; legacy card readable; German request accepted;
  rollback of `20261201120000` OK. Production Monitor (02/12 00:18 UTC): database, e-mails and Telegram webhook healthy.
- `20261124130000` installs the retention functions only; no purge runs (the scheduled route stays disabled while
  `RETENTION_PURGE_ENABLED` is unset).

## Execution (02/12/2026) — DONE

- Owner approval received; Supabase daily physical backup of 02/12/2026 04:23:44 UTC confirmed by the owner.
- Pre-migration export: in-database copy of every touched table in schema `backup_20261202` (contact_requests 19,
  ops_cards 18, ops_events 35, ops_settings 5, ops_admins 1, markets 3, customers 0; invoice sequence 3). The
  schema is closed to anon / authenticated / service_role (no API access, RLS on). Personal data: drop it after
  validation (`drop schema backup_20261202 cascade;`, owner decision).
- Final rehearsal of the exact files (SHA-256 below) on a live-identical copy, then the full rollback chain: OK.
- Applied in order (recorded live as 20261202120204 locales_8_languages, 20261202120514 retention_purge,
  20261202120644 manual_orders_payments).
- Verified after: every existing row identical to the copy (requests, cards, journal, settings, admins: 0 differences),
  invoice sequence unchanged, 0 anonymised rows, 0 retention runs, 0 payments; anon cannot confirm payments, run the
  purge, create test records or read payment data; locale check accepts the 8 languages; triggers throttle +
  one-trial-per-customer; Supabase security advisor: INFO only (RLS without policy on server-only tables).
- Production (8797d7c, English-only) unchanged and healthy; forms closed (503). Automatic deletion: not scheduled
  anywhere (no pg_cron, the deployed code has no retention route; the new code needs RETENTION_PURGE_ENABLED).

| File | SHA-256 |
|---|---|
| 20261124120000_locales_8_languages.sql | 8c6945f124ae6dc0f366633c5d3d731d26f644df7ac8c0928682079538462522 |
| 20261124130000_retention_purge.sql | 60101577b0be446650ed13f106449822222d2f9818605eae6bf1c519e16dfaad |
| 20261201120000_manual_orders_payments.sql | 3642ef1d4db1e5c032ee7308af1e023c0836a859b44536e20d9df2ad1ae3b3e1 |

## Approval requested (historical)

« Apply 20261124120000, 20261124130000 and 20261201120000 to gsxgfefpkosrlflggdxv » — in that order, after the
backup of step 1. Rollbacks: `supabase/rollback/` (one file per migration, reverse order).

# Migration 20261201120000 — details

Status: **prepared, NOT applied.** Requires the owner's explicit approval before step 3.

| | |
|---|---|
| Project | Smart TV — `gsxgfefpkosrlflggdxv` — eu-central-1 (Frankfurt), organization Mushtarik LLC. Matches `wrangler.jsonc`, `.env.production` and `.github/workflows/monitor.yml` (`SUPABASE_URL`). |
| Migration | `supabase/migrations/20261201120000_manual_orders_payments.sql` |
| Rollback | `supabase/rollback/20261201120000_manual_orders_payments.rollback.sql` |
| Tested | Throw-away PostgreSQL 16 + Supabase role shim: full history + seeds (`npm run db:test`, 156 assertions), operational test of the bot against it (`npm run test:ops`), rollback then re-apply, double apply (idempotent), and the prerequisite guard (stops with no change when a prerequisite is missing). |
| Effect | Additive: column `contact_requests.payment_method`, table `private.ops_payments` (append-only), trigger « one trial per customer », wider status/action CHECKs, replaced service_role-only functions, new functions `ops_confirm_payment`, `ops_find_by_ref`, `ops_test_request` (admin-only internal test records). No existing row is changed or deleted. |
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

## 6. Real-bot test procedure (after the migrations and the technical deployment, public forms still closed)

In a private Telegram topic of the operations group (or a private chat with the bot), as an administrator:

1. `/test commande` → a card « 🧪 TEST INTERNE » appears here (plan Plus 12 months, PayPal, 555 number).
2. Check the **💬 Écrire sur WhatsApp** button opens WhatsApp on the test number (do not send anything).
3. As a seller account: press **📞 Contacté**; try **💳 Paiement reçu** → refused (admins only).
4. As admin: **💳 Paiement reçu** → the bot proposes `/paiement …`; send it with reference `TEST-INTERNAL-0001`.
   Send it again → « déjà confirmé ». Double-click any button → « Déjà traité ».
5. **✅ Valider** → status Validée; the « subscription active » e-mail arrives in **support@sygmatv.com only**.
6. `/test essai` → **📞 Contacté** → **🎁 Essai en cours** (e-mail to support@sygmatv.com) → **⏱ Essai terminé** →
   **🎉 Converti** → `/paiement … TEST-INTERNAL-0002` → Converti (e-mail to support@sygmatv.com).
7. `/attente` and `/stats` show the test records; the « alertes » topic shows one line per action.

Test records stay in the database (journal and payment ledger are append-only), clearly identified by the name
« TEST INTERNE », the `ops-test-…@example.test` address and the consent version `ops-test`; they consume order
numbers (SYG-…), which the tax adviser should know if gap-free numbering is required.

## Correction patch (02/12/2026, after the live bot tests) — pending approval

Migration `20261202130000_ops_exclude_test_records.sql` (SHA-256
a5cfb81455ac8d88dc7c2df3889b1229d63c897df7e7472c11034cacb35d21f8), rollback
`supabase/rollback/20261202130000_ops_exclude_test_records.rollback.sql`. No row is changed or deleted.

- `private.is_internal_test()`: one definition of a test record (name « TEST INTERNE », consent version `ops-test`,
  `ops-test-…@example.test`); the website roles can no longer insert the reserved `ops-test` marker.
- `/stats`: business figures exclude test records; new `payments` (confirmed, not voided: orders + converted trials)
  and `tests` (counted apart).
- Review invitations and trial follow-ups never select test records.
- Rehearsed on a copy at the live level: apply, rollback, re-apply, double apply — all without error.

Live test data (owner tests of 02/12): 2 test records (order « validated », trial « converted »), 2 test payments
(69.00 USD PayPal each; the second reference reads « TEST-INTERNAL-0002 Copier la commande » — a pasted second line,
now refused by the bot; the ledger is append-only so the row stays, marked as test), order numbers SYG-2026-0004 and
0005 used by the tests. Both Telegram accounts are active administrators; nothing changes them.

Recovery readiness for removing `backup_20261202`: the Supabase daily backup of 02/12 04:23 UTC (before the
migrations), every migration has a tested rollback, and the post-migration comparison showed 0 differences with the
copy. Removal command, after approval: `drop schema backup_20261202 cascade;`

## Technical closure (02/12/2026)

- Migration `20261202130000_ops_exclude_test_records` applied after owner approval (recorded live as
  20261202142940); original rows, journal and settings: 0 differences with the copy; 2 active administrators.
- Production: commit `3c339f2`, Cloudflare version `7164baad-87c9-4e59-8b42-2c571962b2da` (owner-approved GitHub
  environment). Deploy, Telegram webhook and smoke test successful; the Lighthouse step failed with the tool error
  NO_NAVSTART (manual run on the live site: mobile 91 / 100 / 100 / 100, desktop 99 / 100 / 100 / 100).
- Verified live: health, 8 languages, forms closed (contact 503, checkout 403 with the 5 commercial blockers),
  unsigned webhooks refused, security headers, consent before tags, Monitor healthy (database, e-mails, Telegram),
  statistics exclude the 2 test records.
- `backup_20261202` deleted after owner approval (recovery: Supabase backup 02/12 04:23 UTC + tested rollbacks).
- Previous production version for rollback: `7e568ea3-2627-4d0e-b85d-d5ec3c1ba683` (commit b516de0).
