# Dutch (nl) — AI linguistic review, P1–P3

Rows reviewed: 234 (P1 71, P2 126, P3 37). Current text checked in `src/i18n/dictionaries/nl.ts` and `src/content/nl/info.ts` against `en.ts` / `src/content/en/info.ts`; earlier notes in `docs/i18n/phase13/review-nl.md` reused.

Overall: accurate, natural, consistent (abonnement, apparaat, bestellen/bestelling, gratis proefperiode, klantenservice, geld-terug-garantie; prices « USD 59 », « 20% »). Prelaunch meaning (orders/trials not open, nothing charged) is correct everywhere. Approved additions « Onze medewerkers helpen je in het Engels. » (owner decision L-007) and « (in het Engels) » on legal links are intentional, not defects. `prelaunch.ui.legalBack` « Terug naar de Nederlandse website » is correct (each locale names its own site).

## Fixed (confirmed defects)

| ID | key | old | new | reason |
|---|---|---|---|---|
| NL-P1-056 | info:topics[0].prelaunch.description | « …contact en activering via WhatsApp, betalen. » | « …contact en activering via WhatsApp, daarna betalen. » | EN « then payment »: the sequence (pay after activation) was lost; now matches topics[3] wording. 145 chars (70–155). |

## Typo-only fixes in legal/contractual rows

| ID | key | old | new | reason |
|---|---|---|---|---|
| — | — | — | — | None needed. |

## Not changed — needs native or legal decision

| ID | key | issue | suggestion |
|---|---|---|---|
| NL-P1-048 | faq.items[4].a (legal) | « Vraag het binnen 7 dagen na activering aan » — « het » has no clear antecedent (refund not named). | « Vraag binnen 7 dagen na activering een terugbetaling aan en je krijgt 100% terug. » (legal sign-off) |
| NL-P1-062 | info:topics[3].prelaunch.description | Omits EN « Payment methods explained. » (length limit 155). | Accept omission, or shorten elsewhere to add « Uitleg over betaalmethoden. » |
| NL-P1-066 | info:topics[5].prelaunch.description | Omits EN « What to include for a faster answer. »; imperative « Bereik de klantenservice » is a slight calque. | « Neem per e-mail contact op met de klantenservice van SYGMA TV+ … » (claims row: keep qualifiers) |
| NL-P3-002 | consent.text (privacy) | « om ons bereik te meten … en onze advertentiecampagnes te meten » repeats « te meten »; quotes ‘…’ vs “…” on content pages. | « om ons bereik en onze advertentiecampagnes te meten »; pick one quote style (legal sign-off) |
| NL-P2-057/058 | plans.devicesBar.items[1–2] (claims) | « Tv-box / Tv-stick » vs « streamingboxen en -sticks » (FAQ) and « Tv-boxen en -sticks » (devices): mixed terms. | Native to choose one term (tv-box or streamingbox) |
| NL-P2-119 | plans.finalPrice | « Jouw prijs » while the site uses unstressed « je » (« Je keuze »). | Acceptable as stressed form; option « Je prijs » |
| NL-P1-016 | prelaunch.home.orderBenefitTitle | « Bestellen binnenkort » (20/20) is a headline fragment. | Native: keep, or « Binnenkort bestellen » |
| NL-P1-024 / P2-079 | compareSupport / tiers.*.features[6] | Word order varies: « assistent 24/7 » vs « **24/7** assistent ». | Both correct; harmonise if desired |

## Status

This is an AI review (Claude), not native-speaker approval and not legal advice. Dutch remains **PENDING native sign-off**; all legal / contractual / privacy rows remain **PENDING legal sign-off**. Nothing here is marked approved.

## Owner decisions applied (01/12/2026)

| code | ID/key | old | new | note |
|---|---|---|---|---|
| L1 | NL-P1-048 · faq.items[4].a | « Vraag het binnen 7 dagen na activering aan en je krijgt 100% terug. » | « Vraag binnen 7 dagen na activering een terugbetaling aan en je krijgt 100% terug. » | Object named only; same conditions and amount, no new promise. Draft — counsel approval pending |
| L5 | NL-P3-002 · consent.text | « om ons bereik te meten (Google Analytics, Microsoft Clarity) en onze advertentiecampagnes te meten (marketing) » | « om ons bereik (Google Analytics, Microsoft Clarity) en onze advertentiecampagnes (marketing) te meten » | Repetition removed; categories/tools unchanged, no consent configuration change (remarketing stays disabled). Quote style kept as ‘Cookie-instellingen’ (only style used in nl.ts). Draft — counsel approval pending |
| C2 | plans.tiers.plus.tagline | « Voordelig voor de meeste gezinnen » | « Veel waarde voor je geld » (24/34) | EN now « Great value »; « most households » claim removed |
| C4 | NL-P2-057/058 · plans.devicesBar.items[1–2] | « Tv-box » / « Tv-stick » | « Streamingbox » / « Streamingstick » | Aligned with FAQ « streamingboxen en -sticks » |
| N1 | NL-P1-016 · prelaunch.home.orderBenefitTitle | « Bestellen binnenkort » | « Binnenkort bestellen » (20/20) | Editorial |
| N4 | NL-P2-119 · plans.finalPrice | « Jouw prijs » | « Je prijs » | Editorial, unstressed « je » |
| N4 | NL-P1-024 / P2-079 · plans.tiers.{essential,plus,premium}.features[6] | « **24/7** assistent » | « Assistent **24/7** » | Word order harmonised with compareSupport, checks, trust and benefits (« assistent 24/7 »); bold kept on 24/7 |
| N5 | NL-P1-066 · info:topics[5].prelaunch.description | « Bereik de klantenservice van SYGMA TV+ per e-mail voor algemene vragen. … » | « Neem per e-mail contact op met de klantenservice van SYGMA TV+ voor algemene vragen. … » (149/155) | Calque removed; all qualifiers kept; email-only, no WhatsApp |
| N3 | NL-P1-062 · info:topics[3].prelaunch.description | — | unchanged | Omission accepted (length limit) |

Owner editorial decisions; not native sign-off (A5 pending) and not legal approval.
