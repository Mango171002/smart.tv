/**
 * Central business configuration.
 *
 * Every value set to `null` / `[]` is an UNRESOLVED BUSINESS DECISION. Nothing here
 * is a verified fact. Replace values only with confirmed, documented information.
 * See docs/DECISIONS.md for the list of pending decisions.
 */

/** Brand chosen by the owner (Sygma TV+, domain sygmatv.com). Trademark search/registration still to do. */
export const BRAND_NAME = 'SYGMA TV+';

const envBrand = process.env.NEXT_PUBLIC_BRAND_NAME?.trim();

export const siteConfig = {
  brandName: envBrand || BRAND_NAME,
  brandIsPlaceholder: false as boolean,
  /** Public base URL (used for canonical URLs, sitemap, hreflang). */
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  /** Production domain (owner-confirmed, A11). */
  domain: 'sygmatv.com' as string | null,
  supportEmail: 'support@sygmatv.com' as string | null,
  /** Official support line (owner, 14/11/2026). */
  /** Length of the free trial given on WhatsApp (shown in the « trial started » e-mail). */
  trialDuration: '24 hours' as string | null,
  supportPhone: '+44 7412 857594' as string | null,
  /** WhatsApp support number in international format without '+' or spaces (e.g. '33612345678'). Null = the floating support button opens the contact form. */
  supportWhatsApp: '447412857594' as string | null,
  /** Official social accounts (full URLs). An icon is shown in the footer only once its URL is set. */
  social: {
    facebook: 'https://www.facebook.com/share/14unqXhVYRr/' as string | null,
    instagram: 'https://www.instagram.com/sygmatv' as string | null,
    youtube: 'https://www.youtube.com/@SYGMATV' as string | null,
    tiktok: 'https://www.tiktok.com/@sygma.tv' as string | null,
    telegram: 'https://t.me/+2ee4Cu9x-nw1ZWVk' as string | null,
    whatsapp: 'https://whatsapp.com/channel/0029Vb96DpII1rchcsE0tC0V' as string | null,
  },
  supportHours: null as string | null,
  /** Operator shown in the Legal notice / Privacy policy (company only — never a personal name). */
  /**
   * Legal seller (owner-provided 02/12/2026, pending documentary verification): Mushtarik LLC, New Mexico, United States,
   * brand SYGMA TV+. Address and New Mexico registration number below are owner-provided.
   */
  legalEntity: 'Mushtarik LLC' as string | null,
  legalAddress: '1209 Mountain Road Pl NE, Ste H, Albuquerque, NM 87110, United States' as string | null,
  legalCountry: 'United States (New Mexico)' as string | null,
  /**
   * U.S. Employer Identification Number of the seller. Deliberately NOT published (owner, 02/12/2026: available
   * privately on request). Null = no EIN line anywhere. Never put the EIN of another company here.
   */
  companyNumber: null as string | null,
  /**
   * Seller identity elements (C5, L-07) — to be provided by the owner/counsel — never invent.
   * While null nothing is rendered anywhere (legal pages, e-mails).
   */
  /** State filing / registration number of the company. To be provided by the owner/counsel — never invent. */
  registrationNumber: '4748042' as string | null,
  /** State (register) where that number was issued. To be provided by the owner/counsel — never invent. */
  stateOfRegistration: 'New Mexico' as string | null,
  /** VAT / tax registration number(s) where registered (e.g. EU OSS, UK). To be provided by the owner/counsel — never invent. */
  vatId: null as string | null,
  /** Representative in the EU/UK (GDPR art. 27 or trader representative), name and address. To be provided by the owner/counsel — never invent. */
  representativeEU: null as string | null,
  /**
   * True only once counsel has confirmed in writing the mandatory seller disclosures and consumer-protection
   * requirements (documentary verification of the owner-provided company details, EU/UK representative where
   * required, terms / withdrawal / refund wording). Never set without that evidence.
   */
  legalDisclosuresVerified: false as boolean,
  /** ISO market codes with VERIFIED written redistribution rights. None yet. */
  licensedTerritories: [] as string[],
  /** Licensed catalogue source. None yet: categories shown are illustrative. */
  contentCatalog: null as null,
  /** Technically verified device/app list. None yet: categories are illustrative. */
  supportedDevices: null as null,
  taxRules: null as null,
  /**
   * Manual payment methods AUTHORIZED for this business (subset of PAYMENT_METHODS in src/config/payments.ts:
   * binance_usdt, paypal, card, bank_transfer). Empty until the owner documents that each method may be used for
   * this activity (account terms of Binance, PayPal, the card-payment-link provider and the bank). While empty the
   * order form offers no method and the launch gate keeps `payment_methods_not_authorized`.
   */
  paymentMethods: [] as string[],
  /** Owner decision 01/12/2026: 100 % manual payment (instructions or a secure link sent on WhatsApp). No provider API. */
  paymentProvider: 'manual' as string | null,
  /** Owner decision 16/11/2026: full refund within 7 days of activation (see /legal/refunds). */
  refundPolicy: 'satisfied-or-refunded-7-days' as string | null,
  /** Owner decision 01/12/2026: 100 % manual activation through the reseller panel. No activation API. */
  activationProvider: 'manual-reseller-panel' as string | null,
  /** Must stay false until launch: every page is served with noindex,nofollow. */
  allowIndexing: process.env.NEXT_PUBLIC_ALLOW_INDEXING === 'true',
  /** Version of the consent text shown next to the contact forms. */
  consentTextVersion: 'v1-2026-11-17',
} as const;

export type SiteConfig = typeof siteConfig;
