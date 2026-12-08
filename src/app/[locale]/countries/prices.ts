import type { PriceLine } from '@/content/countries';
import { getDictionary } from '@/i18n/dictionaries';
import type { Locale } from '@/i18n/config';
import { TIERS, formatMoney, getStaticPriceTable, planKey } from '@/lib/pricing';

/** Planned yearly price of each plan for 1 device, from the same built-in price list as the home page. */
export function yearlyPrices(locale: Locale): PriceLine[] {
  const table = getStaticPriceTable();
  const tiers = getDictionary(locale).plans.tiers;
  return TIERS.flatMap((t) => {
    const amount = table.prices[planKey(t, '12m', 1)];
    return typeof amount === 'number' ? [{ name: tiers[t].name, price: formatMoney(amount, table.currency, locale) }] : [];
  });
}
