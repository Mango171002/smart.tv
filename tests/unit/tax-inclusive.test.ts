import { describe, expect, it } from 'vitest';
import { splitInclusivePrice, taxRuleFor, taxRulesCover, TAX_RULES, type TaxRule } from '@/config/tax';
import { getLaunchBlockers } from '@/config/launch-gate';
import { siteConfig } from '@/config/site';
import { computeQuote, getStaticPriceTable } from '@/lib/pricing';

describe('tax-inclusive pricing architecture (owner decision 02/12/2026)', () => {
  it('no rate is assumed: the rule table is empty and the tax gate stays closed', () => {
    expect(TAX_RULES).toEqual([]);
    expect(siteConfig.taxRules).toBeNull();
    expect(getLaunchBlockers(siteConfig, 'true')).toContain('tax_rules_missing');
    expect(taxRuleFor('US')).toBeNull();
    expect(taxRulesCover(['US'])).toBe(false);
  });

  it('tax is extracted from the displayed price, never added: net + tax = price', () => {
    for (const [gross, bps] of [[5900, 2000], [9999, 2500], [12299, 825], [6900, 0], [1, 2000]] as const) {
      const { netMinor, taxMinor } = splitInclusivePrice(gross, bps);
      expect(netMinor + taxMinor).toBe(gross);
      expect(taxMinor).toBeGreaterThanOrEqual(0);
    }
    expect(splitInclusivePrice(12000, 2000)).toEqual({ netMinor: 10000, taxMinor: 2000 });
    expect(() => splitInclusivePrice(100, -1)).toThrow();
  });

  it('the approved prices are unchanged by the tax architecture (example: Ultra+ 36 months, 4 devices)', () => {
    expect(computeQuote(getStaticPriceTable(), { tier: 'ultra', term: '36m', streams: 4 }).amountMinor).toBe(25999);
    expect(computeQuote(getStaticPriceTable(), { tier: 'starter', term: '12m', streams: 1 }).amountMinor).toBe(5900);
  });

  it('rules apply per country / region and date, and coverage requires every licensed market', () => {
    const rules: TaxRule[] = [
      { country: 'FR', rateBps: 2000, source: 'TEST', validFrom: '2026-01-01' },
      { country: 'US', region: 'US-NM', rateBps: 500, source: 'TEST', validFrom: '2026-01-01', validTo: '2027-01-01' },
    ];
    const at = new Date('2026-12-02T00:00:00Z');
    expect(taxRuleFor('FR', null, at, rules)?.rateBps).toBe(2000);
    expect(taxRuleFor('US', 'US-NM', at, rules)?.rateBps).toBe(500);
    expect(taxRuleFor('US', null, at, rules)).toBeNull();
    expect(taxRuleFor('FR', null, new Date('2025-06-01T00:00:00Z'), rules)).toBeNull();
    expect(taxRulesCover(['FR'], rules, at)).toBe(true);
    expect(taxRulesCover(['FR', 'DE'], rules, at)).toBe(false);
    expect(taxRulesCover([], rules, at)).toBe(false);
  });
});
