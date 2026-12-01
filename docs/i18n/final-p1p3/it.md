# Italian (it): AI linguistic review of the P1–P3 rows

Rows reviewed: 235 (P1 71, P2 126, P3 38)

I checked the current text in `src/i18n/dictionaries/it.ts` and `src/content/it/info.ts`, which I flattened with the workbook's `flat.mjs`. The CSV matched the source for all 235 rows, so none was stale. I compared each row with the English in `en.ts` and `content/en/info.ts`, and read the Phase 13 AI notes in `docs/i18n/phase13/review-it.md`.

Overall the quality is high:
- **Placeholders and markup:** every `{n}`, `{price}`, `{pct}`, `{plan}`, `{entity}` and `{brand}` placeholder and every `**bold**` pair is kept.
- **Prices and durations:** prices (59/69/99 USD), durations (24 h, 7 days, 14 days, 12/24/36 months) and discounts (20%/30%) all match the English.
- **Prelaunch meaning:** all prelaunch and closed-order texts keep the meaning that nothing can be ordered yet ("non ancora aperti", "in arrivo", "per ora non è possibile…").
- **Typography:** a script scan found no straight apostrophes, double spaces or spaces before punctuation in these strings.

## Fixed (confirmed defects)

| ID | key | old | new | reason |
|---|---|---|---|---|
| IT-P1-019 | `prelaunch.home.supportBenefitText` | Aiuto umano via email | Assistenza umana via email | **Inconsistent term.** The same English "Human help by email" is "Assistenza umana via email" in `info:ui.prelaunch.availability` (IT-P1-071), and every other "human help/support" string in the language uses "assistenza umana". "Aiuto umano" is a calque. The meaning and qualifier are unchanged (claims row), and the length is 26 against a limit of 35. |

The edit is in `src/i18n/dictionaries/it.ts`, line 430, and is the only change.

**Syntax check:** `tsc --isolatedModules --ignoreConfig` on both files reports no syntax errors. It shows only the existing implicit-`any` warning in `info.ts:17`, which comes from running without the tsconfig and is not something I introduced.

## Typo-only fixes in legal/contractual rows

| ID | key | old | new | reason |
|---|---|---|---|---|
| — | — | — | — | none needed |

## Not changed — needs native or legal decision

| ID | key | issue | suggestion |
|---|---|---|---|
| IT-P2-063 | `plans.trust[2].title` | "Sempre al tuo fianco" next to "Assistente 24/7" can suggest constant human help (Phase 12 L-035, claims). | "Siamo qui per aiutarti" (owner/native) |
| IT-P1-062 | `info:topics[3].prelaunch.description` | Meta description leaves out the English "Payment methods explained." It is now 146/155, so adding the sentence would exceed the limit. | Native to decide. Example: shorten "Come funzionerà l’ordine di SYGMA TV+" and add "Metodi di pagamento." |
| IT-P1-048 | `faq.items[4].a` (legal) | "I clienti di UE e Regno Unito" leaves out the articles, which is telegraphic. | "I clienti dell’UE e del Regno Unito" (legal/native) |
| IT-P2-082 | `plans.tiers.plus.tagline` | "Ideale per quasi tutte le famiglie" does not render "Great value" (Phase 12 L-017). | "Ottimo rapporto qualità-prezzo" (30/34) (owner/native) |
| IT-P1-069 | `info:topics[6].prelaunch.description` (legal) | "prove gratuite a breve" is elliptical. Everywhere else the language uses "in arrivo" or "apriranno a breve". | "prove gratuite in arrivo" (151 → 153/155) (legal/native) |
| IT-P1-066 | `info:topics[5].prelaunch.description` | "Cosa indicare." leaves out "for a faster answer". The open-orders variant has the same wording. | Optional: "Cosa indicare per una risposta più rapida." Check the 155-character limit. |
| IT-P1-025 | `prelaunch.home.orderStepText` | "A breve" here, but "In arrivo" in IT-P1-018 for the same English "Opening soon". Both are correct. | Align on "In arrivo" if the native agrees. |
| IT-P1-057 | `info:topics[0].prelaunch.intro` | "Ecco come funzionerà l’avvio." is understandable but slightly stiff for "how getting started will work". | "Ecco come funzionerà." or "Ecco come si inizierà." (native) |
| IT-P1-031 | `faq.eyebrow` | "Togliti ogni dubbio" is idiomatic but freer than "Answers first". Brand-tone question (Phase 10). | native/owner |
| IT-P1-003 | `prelaunch.orderText` (legal) | "non viene inviato nulla e non viene addebitato nulla" is correct but heavy. | "nulla viene inviato né addebitato" (legal/native) |
| IT-P4-036 (outside P1–P3) | `benefits[4].text` | Open-orders text still says "Aiuto umano via email e WhatsApp", so it is now inconsistent with the IT-P1-019 fix. It is not visible while orders are closed. | "Assistenza umana via email e WhatsApp" (33/35) in the P4 pass |

## Status

This is an AI review (Claude), not a native-speaker approval and not legal advice. Italian remains **PENDING native sign-off**. All rows with legal sign-off, contractual, privacy/consent or claims flags (including all 38 P3 rows) remain **PENDING legal/native approval** and are not marked approved.

## Follow-up (01/12/2026)
IT-P4-036 `plans.trust[2].text` « Aiuto umano via email e WhatsApp »: aligning to « Assistenza umana … » makes it 37
characters, over the 35 limit of the plan-card label (unit test). Left unchanged — native reviewer to choose a short form
(e.g. « Assistenza umana: email e WhatsApp », 34). Italian remains PENDING native sign-off.

## Owner decisions applied (01/12/2026)

| code | ID/key | old | new | note |
|---|---|---|---|---|
| L1 | IT-P1-048 `faq.items[4].a` | « I clienti di UE e Regno Unito » | « I clienti dell’UE e del Regno Unito » | Articles only; refund/withdrawal meaning unchanged. draft — counsel approval pending |
| L3 | IT-P1-069 `info:topics[6].prelaunch.description` | « prove gratuite a breve » | « prove gratuite in arrivo » | 152/155; meaning unchanged. draft — counsel approval pending |
| L7 | IT-P1-003 `prelaunch.orderText` | « non viene inviato nulla e non viene addebitato nulla » | « nulla viene inviato né addebitato » | Same meaning. draft — counsel approval pending |
| C1 | IT-P2-063 `plans.trust[2].title` | « Sempre al tuo fianco » | « Siamo qui per aiutarti » | Neutral assistance title; text unchanged |
| C2 | IT-P2-082 `plans.tiers.plus.tagline` | « Ideale per quasi tutte le famiglie » | « Ottimo rapporto qualità-prezzo » | 30/34; EN now « Great value »; no « most households » claim |
| N2 | IT-P1-025 `prelaunch.home.orderStepText` | « A breve » | « In arrivo » | Aligned with IT-P1-018 |
| N5 | IT-P1-057 `info:topics[0].prelaunch.intro` | « Ecco come funzionerà l’avvio. » | « Ecco come si inizierà. » | « Togliti ogni dubbio » (IT-P1-031) kept |

Not changed: IT-P4-036 (open-orders text mentioning email & WhatsApp) — WhatsApp support not confirmed by owner; left for the reopening review. IT-P1-062 and IT-P1-066 remain open for the native reviewer.

Owner editorial decisions; not native sign-off (A5 pending) and not legal approval.
