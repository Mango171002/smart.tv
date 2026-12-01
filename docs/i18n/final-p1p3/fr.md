# French (fr) — AI linguistic review, P1–P3

Rows reviewed: 237 (P1 71, P2 129, P3 37)

Source checked: `src/i18n/dictionaries/fr.ts`, `src/content/fr/info.ts` (current text; 8 workbook rows differ only because the source interpolates `${F.supportHours}`, `${TRIAL}` and `${N}`; the rendered text matches). English reference: `en.ts` / `en/info.ts`.

Checks passed: typography (U+00A0 before « : ; ? ! », inside « », in « 20 % », « 59 $ US »; curly apostrophes), placeholders and `**` pairs intact, terminology consistent (formule / abonnement / appareil / essai gratuit / commande / assistance / e-mail; « forfait » only for a mobile data plan, which is correct), prelaunch meaning kept everywhere (orders and trials not open, nothing sent or charged).

## Fixed (confirmed defects)

| ID | key | old | new | reason |
|---|---|---|---|---|
| FR-P2-102 | plans.tiers.ultra.note | Notre formule la plus complète · 4K/HDR et guide TV selon disponibilité. | Formule la plus complète · 4K/HDR et guide TV selon disponibilité. | 72 characters, over the 70-character card guide. Now 66 and the same pattern as the Plus note (« Formule recommandée · … »). Qualifiers unchanged, no claim added. |

## Typo-only fixes in legal/contractual rows

| ID | key | old | new | reason |
|---|---|---|---|---|
| — | — | — | — | None needed: no spelling or grammar error found in the legal, contractual or consent rows. |

## Not changed — needs native or legal decision

| ID | key | issue | suggestion |
|---|---|---|---|
| FR-P2-078 / 088 / 098 | plans.tiers.*.features[3].text | « Sans reconduction » can read as « non-renewable », but the English says « no automatic renewal » (L-009, legal). | « Sans reconduction tacite » (24, over the 22-character guide) or « Sans renouvellement auto » — legal to decide. |
| FR-P1-016 | prelaunch.home.orderBenefitTitle | « Commandes bientôt » is telegraphic and has no verb. Natives may find it incomplete. | Max 20: « Ouverture prochaine » (19) or « Commandes : bientôt ». Native to choose. |
| FR-P1-054/058/059/060, FR-P1-015/028/029/030/053/057 | « Les essais gratuits ouvriront bientôt » | « Un essai ouvre » is a calque of « trials opening ». It is understandable, but « seront bientôt disponibles » is more idiomatic. The prelaunch family uses four formulas (« arrive bientôt », « ouvriront bientôt », « bientôt ouverts », « bientôt disponibles »). | Native to decide whether to align them, for example on « bientôt disponibles » for trials and « ouvriront bientôt » for orders. |
| FR-P2-084 | plans.tiers.plus.tagline | « Idéale pour la plupart des foyers » says « ideal », not « great value » (L-017). | « Un excellent rapport qualité-prix » (33/34). Owner or native to decide. |
| FR-P1-069 | info:topics[6].prelaunch.description | Legal row. « essais gratuits bientôt » is telegraphic, and « 100 % remboursé sous 7 jours après activation » is slightly redundant. | Legal or native: « … essais gratuits bientôt disponibles, remboursement à 100 % dans les 7 jours suivant l’activation … », within 155 characters. |
| FR-P3-008 / 009 | consent.necessaryTitle / necessaryText | Legal row. The title is plural (« Strictement nécessaires », cookies), but the text is singular (« Mémorise… Toujours actif »). | Legal or native: « Mémorisent votre choix… Toujours actifs, sans suivi. », or keep it as is (one cookie). |
| FR-P3-020/021/022/025 | consent / errors « d’être contacté » | Masculine generic in the consent wording. Convention to confirm. | Legal or native: keep it, or use « d’être recontacté(e) » / a neutral phrasing. |
| FR-P1-031 | faq.eyebrow | « Réponses rapides » repeats « Des réponses rapides » in faq.sub just below it. A matter of style. | « L’essentiel » or « Vos questions ». |
| FR-P1-001/002 | prelaunch.orderTitleA/Hl | « Les commandes ouvrent bientôt » is also used as the simulator button while orders are closed (29 characters). | « Commandes bientôt ouvertes » (26) if the button is too long. |

## Status

This is an AI review (Claude), not a native-speaker approval and not legal advice. French remains **PENDING native sign-off**, and every row flagged legal / contractual / privacy / claims remains **PENDING legal or owner sign-off**. No row is marked approved.

## Owner decisions applied (01/12/2026)

Typography kept: non-breaking space before « : » and in « 100 % »; placeholders `${N}` / `${TRIAL}` unchanged (rendered with 24 heures below).

| code | ID/key | old | new | note |
|---|---|---|---|---|
| L2 | FR-P2-078 / 088 / 098 · plans.tiers.essential/plus/ultra.features[3].text | Sans reconduction | Sans renouvellement automatique | Owner wording, 31/31. Same meaning as « No automatic renewal ». Draft — counsel approval pending. |
| C2 | FR-P2-084 · plans.tiers.plus.tagline | Idéale pour la plupart des foyers | Un excellent rapport qualité-prix | EN now « Great value »; « most households » claim removed. 33/34. |
| N1 | FR-P1-016 · prelaunch.home.orderBenefitTitle | Commandes bientôt | Ouverture prochaine | 19/20. Editorial proposal. |
| N5 | FR-P1-031 · faq.eyebrow | Réponses rapides | L’essentiel | Avoids repeating faq.sub. Editorial proposal. |
| L3 | FR-P1-015 · prelaunch.home.heroLead | … Les commandes en ligne et les essais gratuits ouvriront bientôt. | … Les commandes en ligne ouvriront bientôt et les essais gratuits seront bientôt disponibles. | Alignment: « ouvriront bientôt » for orders, « bientôt disponibles » for trials. Draft — counsel approval pending. |
| L3 | FR-P1-029 · prelaunch.faqCountries | … Les commandes en ligne et les essais gratuits ouvriront bientôt. | … Les commandes en ligne ouvriront bientôt et les essais gratuits seront bientôt disponibles. | Same alignment. Draft — counsel approval pending. |
| L3 | FR-P1-030 · prelaunch.faqDevices | … Les essais gratuits ouvriront bientôt : vous pourrez vérifier… | … Les essais gratuits seront bientôt disponibles : vous pourrez vérifier… | Draft — counsel approval pending. |
| L3 | FR-P1-053 · info:about.prelaunch.sections.who.body[1].p | … Les essais gratuits ouvriront bientôt : vous pourrez tester… | … Les essais gratuits seront bientôt disponibles : vous pourrez tester… | Draft — counsel approval pending. |
| L3 | FR-P1-054 · info:about.prelaunch.sections.how.body[2].p | Les essais gratuits ouvriront bientôt : … | Les essais gratuits seront bientôt disponibles : … | Draft — counsel approval pending. |
| L3 | FR-P1-057 · info:topics[0].prelaunch.intro | Les commandes en ligne et les essais gratuits ouvriront bientôt. … | Les commandes en ligne ouvriront bientôt et les essais gratuits seront bientôt disponibles. … | Draft — counsel approval pending. |
| L3 | FR-P1-058 · info:topics[1].prelaunch.intro | … Les essais gratuits ouvriront bientôt : vous pourrez vérifier… | … Les essais gratuits seront bientôt disponibles : vous pourrez vérifier… | Draft — counsel approval pending. |
| L3 | FR-P1-059 · info:topics[1].prelaunch.sections.check.body[0].p | Les essais gratuits ouvriront bientôt : … | Les essais gratuits seront bientôt disponibles : … | Draft — counsel approval pending. |
| L3 | FR-P1-060 · info:topics[2].prelaunch.description | Les essais gratuits ouvriront bientôt : vous pourrez tester SYGMA TV+ pendant 24 heures sur votre appareil avant d’acheter. Comment se passera l’essai. | Essais gratuits bientôt disponibles : vous pourrez tester SYGMA TV+ pendant 24 heures sur votre appareil avant d’acheter. Comment se passera l’essai. | 149/155 (the full « Les essais gratuits seront bientôt disponibles » would be 160). Draft — counsel approval pending. |
| L3 | FR-P1-069 · info:topics[6].prelaunch.description | Remboursements SYGMA TV+ : essais gratuits bientôt, 100 % remboursé sous 7 jours après activation, rétractation de 14 jours (UE et Royaume-Uni). | Remboursement SYGMA TV+ : essais gratuits bientôt disponibles, 100 % remboursé sous 7 jours après activation, rétractation de 14 jours (UE et Royaume-Uni). | 155/155. Refund and withdrawal wording kept word for word; only the opening label is singular to fit. Draft — counsel approval pending. |

Not changed, by decision: FR-P1-028 prelaunch.faqSubscribe (orders only, keeps « ouvriront bientôt »); FR-P1-001/002 prelaunch.orderTitleA/Hl and the simulator button (kept); FR-P3-008/009 consent.necessaryTitle/Text (L5: kept as is); FR-P3-020/021/022/025 « d’être contacté » (kept). No WhatsApp support mention, refund, guarantee, withdrawal, price or availability promise added or changed; consent configuration untouched.

Owner editorial decisions; not native sign-off (A5 pending) and not legal approval.


Correction (01/12/2026): FR-P1-069 prelaunch refunds description set to « Remboursements SYGMA TV+ : essais gratuits à venir, … » so it differs from the open-orders text only in the trial fragment (test S13-003); 148/155.
