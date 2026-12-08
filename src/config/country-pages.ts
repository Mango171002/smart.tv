/**
 * Country pages (owner request, 08/12/2026: SEO for the top Gulf and African markets, Australia and New Zealand).
 *
 * NEXT_PUBLIC_COUNTRY_PAGES (read at build time), same switch as NEXT_PUBLIC_CONTENT_PAGES:
 * - unset (production today): the pages do not exist (404), nothing in the sitemap, no link: the site is unchanged.
 * - 'preview': pages rendered for review with `noindex`, never in the sitemap.
 * - 'live': published — indexable, in the sitemap, linked from the footer. Owner approval required.
 *
 * Every page says the service is NOT yet available to order in that country: distribution rights are not verified
 * for any territory (src/config/markets.ts, licensed: false). No channel, sport or coverage claim.
 */
const mode = process.env.NEXT_PUBLIC_COUNTRY_PAGES;
export const COUNTRY_PAGES: 'off' | 'preview' | 'live' = mode === 'live' ? 'live' : mode === 'preview' ? 'preview' : 'off';
export const countryPagesEnabled = () => COUNTRY_PAGES !== 'off';
export const countryPagesIndexable = () => COUNTRY_PAGES === 'live';
