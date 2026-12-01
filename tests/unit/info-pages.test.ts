import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ABOUT, HELP_HUB, HELP_TOPICS } from '@/content/en/info';
import { siteConfig } from '@/config/site';

const pages = [ABOUT, ...HELP_TOPICS];
const allText = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(allText) : v && typeof v === 'object' ? Object.values(v).flatMap(allText) : []);

describe('About us + Help center content (phase 5C, not published)', () => {
  it('titles ≤ 60 characters with the brand suffix, descriptions ≤ 155, all unique', () => {
    const titles = [...pages.map((p) => p.metaTitle), HELP_HUB.metaTitle].map((t) => `${t} | ${siteConfig.brandName}`);
    const descs = [...pages.map((p) => p.description), HELP_HUB.description];
    for (const t of titles) expect(t.length, t).toBeLessThanOrEqual(60);
    for (const d of descs) { expect(d.length, d).toBeLessThanOrEqual(155); expect(d.length, d).toBeGreaterThanOrEqual(90); }
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descs).size).toBe(descs.length);
  });

  it('7 help topics, unique slugs, each with at least 2 sections', () => {
    expect(HELP_TOPICS.map((t) => t.slug)).toEqual(['getting-started', 'devices', 'free-trial', 'ordering-payment', 'troubleshooting', 'contact-support', 'refunds']);
    for (const t of HELP_TOPICS) expect(t.sections.length, t.slug).toBeGreaterThanOrEqual(2);
  });

  it('no unverified commercial claim (catalogue, channels, sports, quality, superlatives, IPTV)', () => {
    const text = allText([ABOUT, HELP_HUB, HELP_TOPICS]).join('\n');
    const forbidden = [/\d{1,3},\d{3}/, /\d+\s*\+/, /\bbest\b/i, /\bultimate\b/i, /\biptv\b/i, /\bvip\b/i, /premium/i, /replay/i, /\b4k\b/i, /\bhdr\b/i, /\bchannels?\b/i, /\bsports?\b/i, /catalog/i, /servers?/i, /help centre/i, /step-by-step guide/i,
      // Owner information not published until proven (M6 PDF invoice, M7 app names, M8 market list) and no guarantee wording.
      /\bpdf\b/i, /invoice/i, /smarters/i, /ibo player/i, /\b(france|belgium|switzerland|germany|spain|italy|netherlands|united kingdom)\b/i, /guarantee(d)? (reply|response|activation)/i, /\binstant(ly)? activ/i];
    for (const re of forbidden) expect(text, String(re)).not.toMatch(re);
  });

  it('declared times are always « usually », never a promise', () => {
    const text = allText([ABOUT, HELP_HUB, HELP_TOPICS]).join('\n');
    for (const m of text.matchAll(/[^.]*(within an hour|under an hour)[^.]*\./g)) expect(m[0], m[0]).toMatch(/usually|usual/i);
  });

  it('every payment method is presented as arranged by our team, before activation, not charged on the site (owner, 01/12/2026)', () => {
    const pay = HELP_TOPICS.find((t) => t.slug === 'ordering-payment')!.sections.find((x) => x.id === 'pay')!;
    expect(JSON.stringify(pay)).toMatch(/arranged manually with our team/);
    expect(JSON.stringify(pay)).toMatch(/No payment and no card details are requested here/);
    expect(JSON.stringify(pay)).toMatch(/You pay before activation/);
    expect(JSON.stringify(pay)).not.toMatch(/Western Union|MoneyGram/);
  });

  it('real ordering flow: form → WhatsApp → payment → payment confirmed → activation (owner, 01/12/2026)', () => {
    const steps = (page: typeof ABOUT, id: string) =>
      (page.sections.find((x) => x.id === id)!.body.find((b) => 'steps' in b) as { steps: Array<{ title: string; text: string }> }).steps.map((x) => `${x.title}: ${x.text}`);
    for (const list of [steps(ABOUT, 'how'), steps(HELP_TOPICS.find((t) => t.slug === 'ordering-payment')!, 'order')]) {
      const at = (re: RegExp) => list.findIndex((x) => re.test(x));
      expect(list).toHaveLength(6);
      expect(at(/order form/i)).toBeLessThan(at(/contacts you on WhatsApp/));
      expect(at(/contacts you on WhatsApp/)).toBeLessThan(at(/^You pay/));
      expect(at(/^You pay/)).toBeLessThan(at(/^Payment confirmed/));
      expect(at(/^Payment confirmed/)).toBeLessThan(at(/activate your subscription/));
    }
    const text = allText([ABOUT, HELP_HUB, HELP_TOPICS]).join('\n');
    // The old order (activation, then payment) is gone; the website never charges and never asks for card data.
    for (const re of [/you pay after (your )?(access|subscription) (has been |is )?activated/i, /pay once your access is active/i, /activation, then payment/i, /\bcheckout\b/i, /Western Union|MoneyGram/])
      expect(text, String(re)).not.toMatch(re);
  });

  it('company facts come from the verified configuration', () => {
    const facts = ABOUT.sections.find((s) => s.id === 'company')!.body[0] as { facts: Array<[string, string | null]> };
    expect(Object.fromEntries(facts.facts)).toMatchObject({ Company: siteConfig.legalEntity, EIN: siteConfig.companyNumber, 'Registered address': siteConfig.legalAddress });
  });
});

describe('sitemap and the content-pages switch', () => {
  // Production build (.env.production: indexing allowed). A non-indexable build lists no URL (sitemap-staging.test.ts).
  beforeEach(() => { vi.stubEnv('NEXT_PUBLIC_ALLOW_INDEXING', 'true'); vi.resetModules(); });
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it('off (production today): the 6 current URLs only', async () => {
    vi.stubEnv('NEXT_PUBLIC_CONTENT_PAGES', '');
    const { default: sitemap } = await import('@/app/sitemap');
    expect(sitemap().map((e) => new URL(e.url).pathname)).toEqual(['/', '/legal/terms', '/legal/privacy', '/legal/cookies', '/legal/refunds', '/legal/imprint']);
  });

  it('preview: still not in the sitemap', async () => {
    vi.stubEnv('NEXT_PUBLIC_CONTENT_PAGES', 'preview');
    vi.resetModules();
    const { default: sitemap } = await import('@/app/sitemap');
    expect(sitemap()).toHaveLength(6);
  });

  it('live: About + Help center + 7 topics, with the « Last reviewed » date', async () => {
    vi.stubEnv('NEXT_PUBLIC_CONTENT_PAGES', 'live');
    vi.resetModules();
    const { default: sitemap } = await import('@/app/sitemap');
    const entries = sitemap();
    expect(entries).toHaveLength(15);
    const about = entries.find((e) => e.url.endsWith('/about'))!;
    expect(about.lastModified).toBe('2026-11-20');
    expect(entries.filter((e) => e.url.includes('/help/'))).toHaveLength(7);
  });
});
