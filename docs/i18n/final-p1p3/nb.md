# nb (Norwegian Bokmål): AI linguistic review, P1–P3

Source checked: `src/i18n/dictionaries/nb.ts` and `src/content/nb/info.ts` in the l10n worktree, compared with `en.ts` / `en/info.ts`. Workbook: `docs/i18n/review-workbooks/review-nb.csv`. Earlier notes: `docs/i18n/phase13/review-nb.md`. The workbook's "Current translation" column matches the source for every reviewed row (nothing stale).

Rows reviewed: 242 (P1 71, P2 133, P3 38)

## Fixed (confirmed defects)

None. I found no grammar, spelling, agreement, placeholder or meaning errors in the P1–P3 rows. The terms are consistent: abonnement, enhet, gratis prøveperiode, bestilling, kundestøtte, pengene-tilbake-garanti. Typography follows the house rules: « 20 % » and « 59 USD » with a no-break space, «…» quotes, and « −{pct} % ». The prelaunch meaning is kept everywhere: orders and trials are not open, nothing is sent and nothing is charged. `prelaunch.contactNote` keeps the approved sentence saying staff help in English (Phase 11 owner decision, L-007). That sentence was not added by the translator.

| ID | key | old | new | reason |
|---|---|---|---|---|
| – | – | – | – | – |

## Typo-only fixes in legal/contractual rows

None.

| ID | key | old | new | reason |
|---|---|---|---|---|
| – | – | – | – | – |

## Not changed — needs native or legal decision

| ID | key | issue | suggestion |
|---|---|---|---|
| NB-P1-048 (+ NB-P1-069) | `faq.items[4].a`, `info:topics[6].prelaunch.description` | Norway is in the EEA, not the EU. The text says « Kunder i EU og Storbritannia har i tillegg 14 dagers angrerett », so Norwegian readers may think the statutory withdrawal right does not apply to them (register nb 1). | Legal: consider « Kunder i EØS (inkludert Norge) og Storbritannia … ». Not applied: contractual. |
| NB-P1-069 | `info:topics[6].prelaunch.description` | « gratis test snart » uses a different term from the rest of the site (« gratis prøveperiode ») and is terse. « gratis prøveperiode snart » makes the description 163 characters, over the 155 limit. | Native/legal: e.g. « prøveperiode snart » with another part shortened. Legal row: meaning not touched. |
| NB-P2-082 / -092 / -102 | `plans.tiers.*.features[3].text` | « Ingen autofornyelse » is a non-standard compound (L-019). | Owner/legal: « Fornyes ikke automatisk » (23 characters, 1 over the limit of 22; layout check needed). |
| NB-P3-001/003/014 | `consent.title`, `consent.policy`, `consent.settings` | The cookie texts mix « informasjonskapsler » and « cookies » (L-039). | Owner/legal: choose one term. |
| NB-P3-012/013 | `consent.marketingTitle/Text` | The banner asks for Marketing consent, but the English cookie policy lists no advertising cookie (L-010). This is a content question, not a translation one. | Owner/legal. |
| NB-P3-027…038 | legal link labels « (på engelsk) » | The legal documents exist only in English (L-011). Legal must confirm whether Norwegian terms are required. | Legal. |
| NB-P2-088 | `plans.tiers.plus.tagline` | « God verdi for de fleste hjem » reads as a calque of "great value". | Native: « Mye for pengene for de fleste hjem » or similar (≤ 34). |
| NB-P2-069 | `plans.trust[2].title` | « Her for å hjelpe » has no subject and reads as an anglicism. | Native: « Vi hjelper deg » / « Hjelp når du trenger det ». |
| NB-P1-016 | `prelaunch.home.orderBenefitTitle` | « Bestilling snart » is elliptical. « Bestilling åpner snart » is 22 characters, over the limit of 20. | Native: accept, or e.g. « Bestill snart » (check meaning). |
| NB-P1-062 | `info:topics[3].prelaunch.description` | Drops "Payment methods explained." from the English. The meta description is still accurate. | Native: optional; check the length (≤ 155). |
| NB-P1-014 | `prelaunch.metaDescription` | « Smart TV » in running text, while the house rule uses « smart-TV » in running text. It matches `meta.homeDescription`. | Native: keep it consistent with meta.homeDescription, or change both. |

## Status

This is an AI review (Claude), not a native-speaker approval and not legal advice. No text was changed. Norwegian Bokmål stays **PENDING native sign-off**. Legal/contractual rows stay pending owner or legal sign-off, including the EEA/EU withdrawal wording.

## Owner decisions applied (01/12/2026)

| code | ID/key | old | new | note |
|---|---|---|---|---|
| L1 | NB-P1-048 (+ NB-P1-069) `faq.items[4].a`, `info:topics[6].description` / `.prelaunch.description`, refund `withdrawal` section | « Kunder i EU og Storbritannia har i tillegg 14 dagers angrerett » | unchanged | Not applied: EU/EØS withdrawal-right scope is a substantive legal question. Draft — counsel approval pending. |
| L2 | NB-P2-082/-092/-102 `plans.tiers.{start,plus,premium}.features[3].text` | Ingen autofornyelse | Fornyes ikke automatisk | 23 chars, within the 31 limit for this feature. Meaning unchanged. Draft — counsel approval pending. |
| L3 | NB-P1-069 `info:topics[6].prelaunch.description` | Refusjon hos SYGMA TV+: gratis test snart, 100 % refusjon … | SYGMA TV+: gratis prøveperiode snart, 100 % refusjon … | 143 chars (≤ 155). « Refusjon hos » dropped to fit; « 100 % refusjon » keeps the topic. Refund and withdrawal wording unchanged. Draft — counsel approval pending. |
| L5 | NB-P3-001 `consent.text` | … under «Cookie-innstillinger». | … under «Innstillinger for informasjonskapsler». | Matches `consent.settings`. Categories and what they collect unchanged (Marketing stays, pending A4). The one gloss « informasjonskapsler (cookies) » is kept as a definition. Draft — counsel approval pending. |
| L5 | NB-P3-003 `consent.policy` | Retningslinjer for cookies | Retningslinjer for informasjonskapsler | Draft — counsel approval pending. |
| L5 | NB-P3-014 `consent.settings` | Cookie-innstillinger | Innstillinger for informasjonskapsler | Footer/banner label; wraps safely. Draft — counsel approval pending. |
| L5 | `legal.pages.cookies.title` | Retningslinjer for cookies | Retningslinjer for informasjonskapsler | Sibling of `consent.policy` (same link target). Draft — counsel approval pending. |
| L5 | `legal.pages.cookies.metaDescription` | Cookies hos SYGMA TV+: … Valgfrie cookies settes bare … | Informasjonskapsler hos SYGMA TV+: … Valgfrie settes bare … | 151 chars (≤ 155). Meaning unchanged. Draft — counsel approval pending. |
| L5 | `footer.legalLinks.cookies` | Cookies | Informasjonskapsler | Sibling label. Draft — counsel approval pending. |
| L6 | NB-P3-027…038 `info:aboutLinks` (refunds, terms, imprint) | « (på engelsk) » after the descriptive text | « (på engelsk) » right after the link label | Labels only. Whether English-only legal documents are acceptable stays pending counsel. Draft — counsel approval pending. |
| C1 | NB-P2-069 `plans.trust[2].title` | Her for å hjelpe | Vi hjelper deg | Owner decision. |
| C2 | NB-P2-088 `plans.tiers.plus.tagline` | God verdi for de fleste hjem | Mye for pengene | English is now « Great value »; no « most households » claim. |
| N4 | NB-P1-014 `prelaunch.metaDescription` | … på Smart TV, mobil og PC … | … på smart-TV, mobil og PC … | Running-text house rule; 151 chars. |
| N4 | `meta.homeDescription` | … på Smart TV, mobil og PC … | … på smart-TV, mobil og PC … | Kept consistent with `prelaunch.metaDescription`; 153 chars. |
| N1 | NB-P1-016 `prelaunch.home.orderBenefitTitle` | Bestilling snart | unchanged | Owner keeps « Bestilling snart » (≤ 20). |

Not touched: NB-P3-012/013 (Marketing consent category, pending A4) and NB-P1-062 (optional; no owner decision). No WhatsApp mention added; prelaunch support texts unchanged.

Owner editorial decisions; not native sign-off (A5 pending) and not legal approval.


Correction (01/12/2026): NB-P1-069 reverted to « Refusjon hos SYGMA TV+: gratis test snart, … »: « gratis prøveperiode snart » does not fit 155 without changing the shared legal part of the text (test S13-003). Left to the native/legal reviewer.
