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
