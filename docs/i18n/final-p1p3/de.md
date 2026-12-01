# German (de) — final AI linguistic review, P1–P3

Rows reviewed: 235 (P1 71, P2 127, P3 37). I checked the current text in `src/i18n/dictionaries/de.ts` and `src/content/de/info.ts` against the English source of truth. None of the 235 CSV rows were stale.

Overall: the German is accurate, natural and consistent. It uses « Sie », „…“ quotes, « 20 % » and « 59 USD ». The prelaunch messages say that orders are not open and that nothing is sold. Prices, durations, the 7-day and 14-day refund terms, and the qualifiers « je nach Verfügbarkeit » and « automatischer Assistent 24/7 » match the English. All placeholders and `**` pairs are intact.

## Fixed (confirmed defects)

| ID | key | old | new | reason |
|---|---|---|---|---|
| DE-P1-041 | `faq.items[1].q` | Welche Länder sind verfügbar? | In welchen Ländern ist der Dienst verfügbar? | Calque: a country is not « verfügbar ». The new wording is natural German with the same meaning. It also appears in the FAQ JSON-LD when orders open. |

## Typo-only fixes in legal/contractual rows

None. No unambiguous spelling or grammar typo was found in the legal, contractual, privacy or claims rows.

## Not changed — needs native or legal decision

| ID | key | issue | suggestion |
|---|---|---|---|
| DE-P1-022, DE-P1-027 | `prelaunch.home.trialGuarantee`, `prelaunch.home.howNote` (legal) | These rows use « kostenloser Test ». The site term is « kostenloser Testzugang ». | « Kostenloser Testzugang in Kürze … » (legal OK needed) |
| DE-P1-014 | `prelaunch.metaDescription` (150/155) | This row uses « 24-Stunden-Test » instead of « Testzugang ». « 24-Stunden-Testzugang » would make it 156 characters, over the 155 limit. | Native: accept « Test » here or shorten another part |
| DE-P1-022, DE-P1-027, DE-P3-029 | `7 Tage Geld-zurück-Garantie` (legal) | Duden hyphenation for the compound would be « 7-Tage-Geld-zurück-Garantie ». The open form is common in advertising. | Native/legal to choose one form and apply it everywhere |
| DE-P2-076/086/096 | `plans.tiers.*.features[3]` (contractual, ≤ 22) | « Endet automatisch » (« ends automatically ») is a positive reformulation of « No automatic renewal ». | « Keine Verlängerung » (18) if legal prefers the literal meaning |
| DE-P2-082 | `plans.tiers.plus.tagline` | « Ideal » is stronger than « Great value » (Phase 12 L-017). | « Günstig für die meisten Haushalte » (33/34), owner decision |
| DE-P1-019, DE-P1-071 | `prelaunch.home.supportBenefitText`, `info:ui.prelaunch.availability` (claims) | « Team-Hilfe per E-Mail » is understandable but unusual for « Human help ». | « Persönliche Hilfe per E-Mail » |
| DE-P1-030 et al. | `Smart-TVs` vs `Smart TV` | Running text uses the Duden spelling « Smart-TVs ». The meta and hero texts use « Smart TV ». | Native to choose one spelling for running text |
| DE-P1-062 | `info:topics[3].prelaunch.description` (144/155) | Leaves out « Payment methods explained. » for length. Adding it gives about 167 characters, over the 155 limit. | Native: shorten another part, or accept the omission |
| DE-P1-056 | `info:topics[0].prelaunch.description` | Leaves out « from choosing a plan to watching » for length. The meaning still holds. | Accept the omission, or shorten another part |
| DE-P2-059 | `plans.trust[0].title` | « Begleitete Einrichtung » sounds a little stiff. | « Hilfe bei der Einrichtung » (26 characters; no length limit is set for this row) |
| DE-P1-045 | `faq.items[3].q` (legal) | « Was kostet das? » is informal but acceptable. | « Was kostet das Abo? » |
| DE-P3-011 | `consent.analyticsText` (consent) | « Reichweitenmessung » is a technical term, but correct. | Legal: keep it, or use « Besuchermessung » |

## Status

This is an AI review (Claude), not native-speaker approval and not legal advice. **German remains PENDING native sign-off.** The legal, contractual and consent rows also remain PENDING legal sign-off. No row in this review is marked as approved.
