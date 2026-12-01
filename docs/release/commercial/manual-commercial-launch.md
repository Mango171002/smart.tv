# SYGMA TV+ — Manual commercial operating model and launch readiness

Status: **technical candidate prepared. Commercial functions stay OFF.** Nothing in this document records a real
payment, a real activation, a legal approval or a native-speaker review. Every workflow below was verified with
automated tests (mocked Telegram, mocked e-mail, and a throw-away local PostgreSQL), not with real customers.

## 1. Owner decisions (01/12/2026)

| Topic | Decision |
|---|---|
| Version, design, languages | Version A, approved design, 8 languages (en, fr, de, es, it, nl, sv, nb). AI-reviewed translations accepted; native sign-offs deferred (not completed). |
| Legal seller | **Mushtarik LLC** (brand SYGMA TV+), 1209 Mountain Road Pl NE, Ste H, Albuquerque, NM 87110, United States; New Mexico registration no. 4748042 — owner-provided 02/12/2026, **pending documentary verification**. The EIN is deliberately not published. |
| Prices | Matrix of section 9 approved by the owner (02/12/2026), subject to tax compliance. **The displayed price is the final price**: no checkout fee, no tax surcharge; any applicable tax is included in it (extracted, never added: `src/config/tax.ts`). No rate is assumed (not even 0 %): the owner's 0 % US income-tax situation says nothing about VAT / sales tax. |
| Payment | **100 % manual.** Methods: Binance Pay / USDT, PayPal, credit / debit card (payment link sent by the team), bank transfer. Western Union and MoneyGram removed. No payment-provider API. |
| Activation | **100 % manual** through the reseller panel. No activation API. Credentials are never generated or simulated by the system. |
| Communication | Customers: WhatsApp. Internal operations: Telegram (SYGMA Operations Bot). |

## 2. Order workflow (sales)

1. The customer chooses plan, duration and number of devices, then a payment method, on the website.
2. The customer submits the order (e-mail, country, WhatsApp number, payment method, consent). Nothing is charged and
   **no card, CVV or banking credential is ever collected** (website, WhatsApp or Telegram).
3. The order is stored in `public.contact_requests` (kind `launch_waitlist`, column `payment_method`).
4. Telegram receives a live card in « commandes »: plan, price, country, device, chosen payment method, and a
   **💬 Écrire sur WhatsApp** button (click-to-chat link, nothing is sent automatically).
5. An administrator or seller contacts the customer on WhatsApp → **📞 Contacté** (status *Contacted*).
6. The team sends the payment instructions for the chosen method (Binance Pay ID / USDT address, PayPal request,
   card payment link from an authorized provider, bank details).
7. An **administrator** checks that the money has really arrived (wallet, PayPal, card provider or bank statement).
8. The administrator presses **💳 Paiement reçu**. The bot answers with a pre-filled command; the administrator
   corrects it and sends: `/paiement A1B2C3 49.00 USD paypal 5TY12345AB`
   (card reference, amount actually received, currency, method, transaction reference).
   → status *Payment confirmed* (`paid`). Recorded: administrator (Telegram id and name), timestamp, amount, currency,
   method, transaction reference. The bot warns when the amount differs from the site price.
9. The administrator creates the subscriber access **in the reseller panel by hand** and sends it to the customer
   on WhatsApp.
10. The administrator presses **✅ Valider (accès livré)** (confirmation required) → status *Validated*. The customer
    receives the « subscription active » e-mail with the order number and the **amount paid** from the payment record.

Rules enforced by the database (not only by the buttons):

- An order cannot be validated before its payment is confirmed (`payment_not_confirmed`).
- Only administrators can confirm a payment, validate an order, or undo either (`forbidden` / `admin_only`).
- A second confirmation or validation changes nothing (`already_confirmed` / `already_validated`); stale buttons
  (double click, two people) change nothing (`stale`, optimistic lock on the card version).
- A transaction reference cannot be recorded twice on different orders (`duplicate_reference`).
- The payment ledger `private.ops_payments` is append-only; a mistaken confirmation is undone by an administrator,
  which **voids** the payment with a second row (the original row is kept).
- The journal `private.ops_events` keeps who did what and when; a one-line log is posted in the « alertes » topic.

## 3. Free-trial workflow (24 hours)

New request → **📞 Contacté** → **🎁 Essai en cours** (*Trial in progress*: access created by hand in the reseller
panel and sent on WhatsApp; the « trial started » e-mail is sent) → **⏱ Essai terminé** (*Trial completed*) →
**🎉 Converti** (*Converted*) only through `/paiement` by an administrator, i.e. with a real, recorded payment.

- One free trial per customer: a second request with the same e-mail **or** the same WhatsApp number is refused by
  the database (HTTP 409, message shown in all 8 languages). Rows anonymised by the 12-month retention purge no
  longer count.
- No payment for a trial; no automatic conversion; the 24-hour follow-up e-mail is sent 24 h after
  « Essai en cours » while the trial is in progress or completed.
- Trials remain refused outside `siteConfig.licensedTerritories` (empty today → every trial is refused).

## 4. Manual activation model

The reseller panel is operated by administrators only. The system stores **no subscriber credential** and never
generates one. Access details are sent to the customer on WhatsApp by a person. The Telegram card records that the
order was validated, by whom and when — not the credentials themselves.

## 5. Launch gate (what keeps sales closed today)

`getLaunchBlockers()` with the candidate configuration:

| Blocker | Why | Who resolves it |
|---|---|---|
| `no_licensed_territory` | No written distribution licence per territory. A reseller panel with credits is **not** a distribution licence. | Owner + rights holder + media/IP counsel |
| `legal_disclosures_unverified` | Seller details are owner-provided, not yet verified on documents; consumer-protection review of terms / withdrawal / refunds; EU/UK representative where required. | Owner + counsel |
| `payment_methods_not_authorized` | The four solutions are available (owner, 02/12/2026), but no evidence yet that each may be used for this activity: `siteConfig.paymentMethods` stays empty. | Owner (account terms / written approval) |
| `tax_rules_missing` | No written tax position per market (US states incl. New Mexico GRT, EU OSS, UK, NO VOEC, CH, CA). | Owner + tax adviser |
| `sales_flag_off` | `SALES_ENABLED=false` (explicit switch, last step). | Owner |

`payment_provider_missing` and `activation_provider_missing` are resolved by the manual decisions
(`paymentProvider: 'manual'`, `activationProvider: 'manual-reseller-panel'`). The server refuses every order while
any blocker remains (`403 sales_disabled`) and any payment method not listed as authorized
(`403 payment_method_unavailable`), independently of the website buttons.

## 6. Database change (prepared, NOT applied to the live database)

- Migration: `supabase/migrations/20261201120000_manual_orders_payments.sql`
- Rollback: `supabase/rollback/20261201120000_manual_orders_payments.rollback.sql`
- Tested: full migration history + seeds on a throw-away PostgreSQL 16 with the Supabase role shim
  (`npm run db:test`: 156 assertions, including the new order, payment, trial and privilege checks), rollback then re-apply, and a second apply (idempotent).
- Execution plan with backup, checks and rollback: `docs/release/commercial/migration-execution-plan.md`.
- Additive only: one nullable column, one append-only table, one trigger, wider CHECK constraints, replaced
  service_role-only functions. No existing row is updated or deleted.

Apply procedure (owner approval required): export a backup → apply the migration in the Supabase SQL editor (or
`apply_migration`) → run `supabase/tests/rls_and_privileges.test.sql` against a development branch, never against
production data → deploy the application version that uses it. The application must not be deployed before the
migration (the bot calls `ops_confirm_payment`).

## 7. Go-live sequence (only after every blocker is resolved)

1. Owner provides the documents of section 8; the values are recorded in `src/config/site.ts`
   (`licensedTerritories`, `legalAddress`, `companyNumber`, `paymentMethods`, `taxRules`, seller identifiers).
2. Apply the migration (section 6) after approval.
3. Mark the price rows of the licensed markets as `approved` (today `illustrative`) — live data change, owner approval.
4. Set `FEATURE_CONTACT_FORM=true` and `SALES_ENABLED=true` in `.env.production` and `wrangler.jsonc`.
5. CI → staging → production approval (environment `production`, required reviewer).
6. First real order processed end to end by the team and checked in Telegram, the ledger and the e-mail.

## 8. Documents and information still required from the owner

1. Written distribution licence(s) per territory and content type (live, sports, VOD), with term, territory and
   permitted platforms, reviewed by counsel — or written confirmation that none exists (then sales stay closed).
2. Mushtarik LLC: a document proving the owner-provided details (articles of organization / certificate of good
   standing showing name, address, NM no. 4748042); EU/UK representative if selling there. The EIN stays private.
3. Written confirmation that each payment method may be used for this business (Binance Pay merchant terms, PayPal
   business account terms, the card-payment-link provider and its account approval, the receiving bank).
4. Tax adviser's written position per launch market, registration numbers (VAT/OSS, VOEC, GST/HST, state sales
   tax) and the price-display rule (tax-inclusive or not, currency).
5. Approval to apply the migration of section 6 to the live database.
6. Approval to mark the price rows `approved` in the database (live data change) once tax rules exist.
7. Consumer-counsel review of the updated ordering wording (payment before activation) and of the terms.

## 9. Price matrix (USD, final prices, any applicable tax included — approved by the owner 02/12/2026, database status still `illustrative`)

| Plan | Duration | 1 device | 2 devices | 3 devices | 4 devices | Saving vs yearly (1 device) |
|---|---|---|---|---|---|---|
| Starter (HD) | 12 months | 59.00 | 69.00 | 77.00 | 84.00 | — |
| Starter (HD) | 24 months | 93.99 | 109.99 | 122.99 | 133.99 | 20 % |
| Starter (HD) | 36 months | 122.99 | 143.99 | 160.99 | 175.99 | 30 % |
| Plus (UHD) | 12 months | 69.00 | 79.00 | 87.00 | 94.00 | — |
| Plus (UHD) | 24 months | 109.99 | 125.99 | 138.99 | 149.99 | 20 % |
| Plus (UHD) | 36 months | 143.99 | 164.99 | 181.99 | 196.99 | 30 % |
| Ultra+ (UHD) | 12 months | 99.00 | 109.00 | 117.00 | 124.00 | — |
| Ultra+ (UHD) | 24 months | 157.99 | 173.99 | 186.99 | 197.99 | 20 % |
| Ultra+ (UHD) | 36 months | 206.99 | 227.99 | 244.99 | 259.99 | 30 % |

`lifetime` exists in the table but is not offered (every API refuses it). Source: `src/config/price-tables.json`
and migration `20261114160000_prices_owner_2026_11_14.sql` (same values).
