# Spanish (es) — AI linguistic review, P1–P3

Rows reviewed: 236 (P1 71, P2 128, P3 37)

Each row was checked against the current source (`src/i18n/dictionaries/es.ts`, `src/content/es/info.ts`) and the current English reference. The CSV matched the source for every row. The checks were: meaning against the English, natural wording, grammar and spelling, opening ¿/¡, quotes « », non-breaking space before % and USD, placeholders and `**` markup, max length, and consistent terms. No mechanical defects were found: no placeholder mismatches, no length overruns, no spacing or punctuation errors, and no straight quotes.

## Fixed (confirmed defects)

| ID | key | old | new | reason |
|---|---|---|---|---|
| — | — | — | — | No confirmed linguistic defect in P1–P3. No edits were made. |

## Typo-only fixes in legal/contractual rows

| ID | key | old | new | reason |
|---|---|---|---|---|
| — | — | — | — | None. |

## Not changed — needs native or legal decision

| ID | key | issue | suggestion |
|---|---|---|---|
| ES-P1-048 | `faq.items[4].a` (legal register es 1, also in FAQPage JSON-LD) | « Pídelo en los 7 días… » has no antecedent. The sentence before it is about renewal, so « lo » does not clearly mean the refund. This is a grammar and clarity problem in contractual text, so legal must approve the wording. | « Si nos lo pides en los 7 días siguientes a la activación, te devolvemos el 100 % » or « Solicita el reembolso en los 7 días… » (register proposal) |
| ES-P2-065 | `plans.trust[2].title` (open item L-035) | « Siempre a tu lado » adds an "always" claim that the English « Here to help » does not make. Next to « 24/7 », it can suggest that humans are always available. | « Aquí para ayudarte » / « Estamos para ayudarte » (owner and native to decide) |
| ES-P3-029 / P3-031 / P3-033 | `info:about.sections[6]…links[3–5].text` | Adding « (en inglés) » after descriptive text reads oddly. For example, « Garantía de reembolso de 7 días (en inglés) » sounds as if the guarantee is in English. | Keep the language marker on the link label only, or use « (documento en inglés) ». Legal to decide. |
| ES-P1-001 | `prelaunch.orderTitleA` | « Los pedidos abren muy pronto »: « abrir » used intransitively for orders is a slight calque. It is acceptable but not ideal. | « Pedidos en línea muy pronto » (native to confirm) |
| ES-P2-096 | `plans.tiers.ultra.features[1].text` (L-018) | « Nuestra **mayor** oferta »: « oferta » can be read as "special offer/deal" instead of "selection". | Native to confirm. Alternatives within 22 characters are limited. |
| ES-P3-020 vs P3-021 | `request.errors.consent` / `forms.consent` (register es 6) | The subject of « contactar » changes between strings: « te contactemos » (we) and « me contacten » (impersonal). The meaning is the same, but the wording is inconsistent. | Optionally align on « que nos pongamos en contacto contigo » / « que se pongan en contacto conmigo », or keep as is. Legal to decide. |
| ES-P1-062 / P1-066 | `info:topics[3/5].prelaunch.description` | The meta descriptions leave out the final English sentence (« Payment methods explained. » / « What to include for a faster answer. »), probably because of the 155-character limit. Nothing is mistranslated, but the summary is shorter than the English. | Accept as an SEO length trade-off, or shorten another part. |
| ES-P2-078/088/098 | `…features[3].text` (contractual) | « No se renueva solo » is correct but colloquial. « Sin renovación automática » (25 characters) exceeds the 22-character limit. | Native and legal to accept the wording. |

## Status

This is an AI review, not native-speaker approval. Spanish remains **PENDING native sign-off**. The legal, contractual and privacy/consent rows (registers es 1, es 2 and es 6, plus the rows marked « legal sign-off ») also remain **PENDING legal approval**. No human review is recorded as approved.

## Owner decisions applied (01/12/2026)

| code | ID/key | old | new | note |
|---|---|---|---|---|
| L1 | ES-P1-048 · `faq.items[4].a` (also FAQPage JSON-LD) | « Pídelo en los 7 días siguientes a la activación y te devolvemos el 100 %. » | « Solicita el reembolso en los 7 días siguientes a la activación y te devolvemos el 100 %. » | Clarity only: explicit object; same 7 days, 100 %, activation trigger; nothing added. Draft — counsel approval pending |
| L2 | ES-P2-078/088/098 · `plans.tiers.{starter,plus,ultra}.features[3].text` | « No se renueva solo » | « Sin renovación automática » (25 ≤ 31) | Standard wording; meaning unchanged. Draft — counsel approval pending |
| L6 | ES-P3-029/031/033 · `info:about.sections[6]…links[3–5].text` | « … (en inglés) » | « … (documento en inglés) » | Marker now clearly refers to the document; label/href unchanged. English-only documents acceptability: draft — counsel approval pending |
| C1 | ES-P2-065 · `plans.trust[2].title` | « Siempre a tu lado » | « Aquí para ayudarte » | Removes the "always" claim; matches EN « Here to help » |
| C2 | `plans.tiers.plus.tagline` | « Ideal para la mayoría de hogares » | « Excelente relación calidad-precio » (33 ≤ 34) | EN now « Great value »; no "most households" claim |
| N2 | ES-P1-001 · `prelaunch.orderTitleA` | « Los pedidos abren » (+ « muy pronto ») | « Pedidos en línea » (+ « muy pronto ») | Joined label / simulator button reads « Pedidos en línea muy pronto » |
| N | ES-P2-096 · `plans.tiers.ultra.features[1].text` | « Nuestra mayor oferta » | unchanged | Kept per owner |
| L5 | ES-P3-020/021 · `request.errors.consent` / `forms.consent` | — | unchanged | Consent wording and configuration kept (remarketing disabled). Counsel approval pending |
| N3 | ES-P1-062/066 · `info:topics[3/5].prelaunch.description` | — | unchanged | No change (SEO length trade-off) |

No WhatsApp support mention was added; prelaunch human help stays email-only.

Owner editorial decisions; not native sign-off (A5 pending) and not legal approval.
