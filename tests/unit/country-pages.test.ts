import { describe, expect, it } from 'vitest';
import { COUNTRIES, COUNTRY_LOCALES, countriesIn, countryPage, countryPath } from '@/content/countries';
import { PAGE_AVAILABILITY } from '@/lib/seo';
import { translatedPath } from '@/i18n/switcher';
import { readFileSync } from 'node:fs';

const PRICES = [{ name: 'Starter', price: '$59' }, { name: 'Plus', price: '$69' }, { name: 'Ultra+', price: '$99' }, { name: 'Ultra Max', price: '$129' }];

describe('country pages (owner request 08/12/2026)', () => {
  it('covers the owner-chosen countries: top Gulf, top Africa, Australia, New Zealand', () => {
    expect(COUNTRIES.map((c) => c.code)).toEqual(['AE', 'SA', 'ZA', 'MA', 'CI', 'AU', 'NZ']);
    expect(new Set(COUNTRIES.map((c) => c.slug)).size).toBe(COUNTRIES.length);
    for (const c of COUNTRIES) expect(c.slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });

  it('exists in English for every country, in French only for Morocco and Côte d’Ivoire', () => {
    for (const c of COUNTRIES) expect(countryPage('en', c.slug, PRICES)).not.toBeNull();
    expect(countriesIn('fr').map((c) => c.code)).toEqual(['MA', 'CI']);
    expect(countriesIn('ar').map((c) => c.code)).toEqual(['AE', 'SA', 'MA']);
    expect(countryPage('fr', 'australia', PRICES)).toBeNull();
    expect(countryPage('de', 'morocco', PRICES)).toBeNull();
    expect(countryPage('en', 'qatar', PRICES)).toBeNull();
  });

  it('every page says the service is not available yet, and makes no channel, sport or coverage claim', () => {
    for (const l of COUNTRY_LOCALES) for (const c of countriesIn(l)) {
      const p = countryPage(l, c.slug, PRICES)!;
      const text = JSON.stringify(p);
      expect(p.sections[0]!.id).toBe('availability');
      expect(JSON.stringify(p.sections[0])).toMatch({ en: /Not yet\./, fr: /Pas encore\./, ar: /ليس بعد\./ }[l]);
      expect(text).not.toMatch(/beIN|SuperSport|Canal\+|DStv|IPTV|Premier League|UEFA|channels? (?:included|available)|available now|disponible dès maintenant|best|meilleur|guarantee/i);
      // Unique title and description (no duplicate / doorway pages).
      expect(p.metaTitle.length).toBeLessThanOrEqual(70);
      expect(p.description.length).toBeLessThanOrEqual(200);
    }
    const titles = COUNTRIES.map((c) => countryPage('en', c.slug, PRICES)!.metaTitle);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('shows the four planned yearly prices', () => {
    const plans = countryPage('en', 'australia', PRICES)!.sections.find((s) => s.id === 'plans')!;
    expect(JSON.stringify(plans)).toContain('Ultra Max: $129 a year');
  });

  it('hreflang links only the languages where the page exists', () => {
    expect(PAGE_AVAILABILITY[countryPath('morocco')]).toEqual(['en', 'fr', 'ar']);
    expect(PAGE_AVAILABILITY[countryPath('australia')]).toEqual(['en']);
    expect(PAGE_AVAILABILITY['/countries']).toEqual(['en', 'fr', 'ar']);
  });

  it('the language switcher keeps a country page only where it exists', () => {
    expect(translatedPath('/countries/morocco', 'fr', false, true)).toBe('/countries/morocco');
    expect(translatedPath('/countries/australia', 'fr', false, true)).toBeNull();
    expect(translatedPath('/countries', 'de', false, true)).toBeNull();
    expect(translatedPath('/countries/morocco', 'fr', false, false)).toBeNull();
  });

  it('is published in production (owner go, 08/12/2026: contract signed)', () => {
    expect(readFileSync('.env.production', 'utf8')).toMatch(/^NEXT_PUBLIC_COUNTRY_PAGES=live$/m);
  });
});
