/**
 * Tax-inclusive pricing (owner decision 02/12/2026): the displayed price is the final amount paid by the customer.
 * No checkout fee, no tax surcharge: any applicable tax is INCLUDED in the displayed price and is accounted for by
 * extracting it from that price — the approved price never changes.
 *
 * No rate is assumed here (not even 0 %). Rules are added only from a written tax position (adviser / authority),
 * one per country (and region where needed). While a licensed market has no approved rule, the launch gate keeps
 * `tax_rules_missing` and nothing is sold there.
 */
export interface TaxRule {
  /** ISO 3166-1 alpha-2 country code. */
  country: string;
  /** Sub-national region where the rule differs (e.g. a US state or Canadian province), ISO 3166-2 code. */
  region?: string;
  /** Rate in basis points (2000 = 20 %). 0 only when the written position says no tax is due. */
  rateBps: number;
  /** Document the rate comes from (adviser opinion, registration, authority page) — required. */
  source: string;
  validFrom: string;
  validTo?: string;
}

/** Approved rules. Empty until the owner provides the written tax positions — never filled with assumptions. */
export const TAX_RULES: readonly TaxRule[] = [];

/** The rule applying to a country / region on a date, or null when none is approved (= not sellable there). */
export function taxRuleFor(country: string, region: string | null = null, at = new Date(), rules: readonly TaxRule[] = TAX_RULES): TaxRule | null {
  const day = at.toISOString().slice(0, 10);
  const valid = rules.filter((r) => r.country === country && r.validFrom <= day && (!r.validTo || day < r.validTo));
  return valid.find((r) => region && r.region === region) ?? valid.find((r) => !r.region) ?? null;
}

/**
 * Splits a tax-inclusive price into net and tax (integer minor units; the tax is rounded half up and the net is
 * the remainder, so net + tax always equals the displayed price).
 */
export function splitInclusivePrice(grossMinor: number, rateBps: number): { netMinor: number; taxMinor: number } {
  if (!Number.isInteger(grossMinor) || grossMinor < 0) throw new RangeError('gross must be a non-negative integer');
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10_000) throw new RangeError('rate out of range');
  const taxMinor = Math.round((grossMinor * rateBps) / (10_000 + rateBps));
  return { netMinor: grossMinor - taxMinor, taxMinor };
}

/** True only when every licensed market has an approved rule (the launch gate's tax condition). */
export function taxRulesCover(licensed: readonly string[], rules: readonly TaxRule[] = TAX_RULES, at = new Date()): boolean {
  return licensed.length > 0 && licensed.every((c) => taxRuleFor(c, null, at, rules) !== null);
}
