# Swedish (sv): AI linguistic review, P1–P3

Rows reviewed: 241 (P1 71, P2 132, P3 38)

Source checked against the current `src/i18n/dictionaries/sv.ts` and `src/content/sv/info.ts`. All 241 rows are present. SV-P1-055 and SV-P1-067 differ from the CSV only because the source uses `${F.supportHours}`, which renders as 24/7. Typography checked: U+00A0 before `%` and `USD` in all customer-facing strings, ” ” quotes, lowercase « tv ». Terminology checked: paket, abonnemang, enhet, gratis provperiod, beställning and support are used consistently in the reviewed rows. Syntax check (`tsc --isolatedModules --ignoreConfig`) found no syntax errors. One TS7006 implicit-any error was already present and is unrelated to these edits.

## Fixed (confirmed defects)

| ID | Key | Old | New | Reason |
|---|---|---|---|---|
| SV-P2-105 | plans.tiers.ultra.note | Mest kompletta paketet · 4K/HDR, tv-guide i mån av tillgång. | Vårt mest kompletta paket · 4K/HDR och tv-guide i mån av tillgång. | The determiner was missing (« mest kompletta paketet » needs « det » or « vårt »), and « Our » from the English was dropped. Now matches the Plus note (« Vårt rekommenderade paket · 4K och tv-guide… »). 66/70 characters. Qualifier kept. |
| SV-P1-056 | info:topics[0].prelaunch.description | …öppnar: välj paket, beställningsformulär, kontakt och aktivering på WhatsApp, betalning. | …öppnar: paketval, beställningsformulär, kontakt och aktivering på WhatsApp, betalning. | The list mixed an imperative (« välj paket ») with nouns. Now all items are nouns. Meaning unchanged, no claim added. 153/155 characters. |

## Typo-only fixes in legal/contractual rows

None. No spelling or grammar typo was found in the legal, contractual, privacy/consent or claims rows.

## Not changed — needs native or legal decision

| ID | Key | Issue | Suggestion |
|---|---|---|---|
| SV-P1-069 | info:topics[6].prelaunch.description (legal) | Uses « EU och UK », while the FAQ and Help pages use « Storbritannien ». The open-orders variant (line 318) and refunds.metaDescription (« EU/UK ») have the same mix. The 155-character limit blocks the full form. | Legal or native reviewer decides whether « UK » is acceptable in meta descriptions or the text is shortened elsewhere. |
| SV-P2-111 | plans.simulatorPoints[2] (legal) | « Inga bankuppgifter behövs » means « not needed », but the English says « not requested ». The meaning is slightly stronger. | Consider « Vi ber inte om några bankuppgifter. » (legal sign-off) |
| SV-P1-016 | prelaunch.home.orderBenefitTitle | « Beställningar snart » has no verb. The natural form « Beställningar öppnar snart » is 26 characters, over the 20 limit. | Native reviewer: accept as is, or raise the limit and use « Beställningar öppnar snart ». |
| SV-P2-059/060 | plans.devicesBar.items[1–2] (claims) | « Tv-box » and « Tv-sticka » here, but the FAQ and Help use « streamingboxar och -stickor ». Both terms are understood, but they are not consistent. | Native reviewer picks one device-category term. |
| SV-P2-081/091/101 | tiers.*.features[3] (legal, L-019) | « Ingen autoförnyelse » is understandable but rare. « Förnyas inte automatiskt » (24 characters) exceeds the 22 limit. | Legal or native decision, already in the register (L-019). |
| SV-P1-053 | info:about.prelaunch…who.body[1].p | « med 1 enhet som ingår och möjlighet till upp till 4 » is correct but heavy. | Optional: « 1 enhet ingår och du kan ha upp till 4 ». |
| SV-P1-004 | prelaunch.trialTitleA | The heading « Gratis provperiod kommer snart » uses the singular, while the body text and the other variants use « Gratis provperioder öppnar snart ». Not an error. | Native reviewer may align them. |

## Status

This is an AI review (Claude), not a native-speaker approval and not legal advice. The legal, contractual and privacy/consent rows (P3 and the flagged P1/P2 rows) were not changed and still need legal sign-off. Swedish remains PENDING native sign-off.

## Owner decisions applied (01/12/2026)

| code | ID/key | old | new | note |
|---|---|---|---|---|
| L1 | SV-P1-069 · info:topics[6].prelaunch.description (+ open-orders description, refunds.metaDescription) | « … 14 dagars ångerrätt i EU och UK … » / « … i EU/UK … » | not changed | « EU och Storbritannien » adds 12 characters; the prelaunch description is already 155/155 (open-orders 153, metaDescription 154). No shortening elsewhere was possible without losing meaning, so kept as is. Draft — counsel approval pending. |
| L2 | SV-P2-081/091/101 · plans.tiers.{essential,plus,premium}.features[3].text (L-019) | Ingen autoförnyelse | Förnyas inte automatiskt | 24 characters, within the new 31 limit. Same meaning. Draft — counsel approval pending. |
| L4 | SV-P2-111 · plans.simulatorPoints[2] | Inga bankuppgifter behövs. | Vi ber inte om några bankuppgifter. | Matches the English « not requested ». Final period kept, like the sibling points. Draft — counsel approval pending. |
| C2 | plans.tiers.plus.tagline | Prisvärt för de flesta hushåll | Mycket för pengarna | English is now « Great value ». The « most households » claim is removed. 19 characters (limit 34). |
| C4 | SV-P2-059/060 · plans.devicesBar.items[1–2] | Tv-box / Tv-sticka | Streamingbox / Streamingsticka | Matches « streamingboxar och -stickor » in the FAQ and Help. |
| N2 | SV-P1-004 · prelaunch.trialTitleA (+ trialTitleHl « snart ») | Gratis provperiod kommer | Gratis provperioder öppnar | The full heading now reads « Gratis provperioder öppnar snart », the same as the body text. |
| N5 | SV-P1-053 · info:about prelaunch who.body[1].p (+ the same sentence in the open-orders variant) | … med 1 enhet som ingår och möjlighet till upp till 4. | … 1 enhet ingår och du kan ha upp till 4. | Same meaning. Applied to both variants so they stay consistent. |
| N1 | SV-P1-016 · prelaunch.home.orderBenefitTitle | Beställningar snart | not changed | Kept as decided by the owner (20-character limit). |

Owner editorial decisions; not native sign-off (A5 pending) and not legal approval.
