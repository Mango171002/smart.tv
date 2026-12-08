import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { InfoContent } from '@/components/InfoContent';
import { JsonLd } from '@/components/JsonLd';
import { PrelaunchBanner } from '@/components/PrelaunchBanner';
import { countryPagesEnabled, countryPagesIndexable } from '@/config/country-pages';
import { COUNTRIES_HUB, COUNTRY_REVIEWED, COUNTRY_UI, countriesIn, countryName, countryPath, isCountryLocale, type Region } from '@/content/countries';
import type { InfoSection } from '@/content/en/info';
import { infoFor } from '@/content/info';
import { LOCALES, isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { isContactFormEnabled } from '@/lib/features';
import { webPageLd } from '@/lib/info-pages';
import { localizedPath } from '@/lib/routes';
import { buildMetadata } from '@/lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
  return countryPagesEnabled() ? LOCALES.filter(isCountryLocale).map((locale) => ({ locale })) : [];
}

type Params = Promise<{ locale: string }>;
const REGION_ICON: Record<Region, InfoSection['icon']> = { gulf: 'globe', africa: 'globe', oceania: 'globe' };

export async function generateMetadata({ params }: { params: Params }) {
  const { locale } = await params;
  if (!countryPagesEnabled() || !isLocale(locale) || !isCountryLocale(locale)) return {};
  const cui = COUNTRY_UI[locale];
  return buildMetadata({ locale, path: COUNTRIES_HUB, title: cui.hubMetaTitle, description: cui.hubDescription, noindex: !countryPagesIndexable() });
}

export default async function CountriesHub({ params }: { params: Params }) {
  const { locale } = await params;
  if (!countryPagesEnabled() || !isLocale(locale) || !isCountryLocale(locale)) notFound();
  const ordersOpen = isContactFormEnabled();
  const { ui } = infoFor(locale, ordersOpen);
  const cui = COUNTRY_UI[locale];
  const prelaunch = getDictionary(locale).prelaunch;
  const path = localizedPath(locale, COUNTRIES_HUB);
  const list = countriesIn(locale);
  const regions = (['gulf', 'africa', 'oceania'] as const).filter((r) => list.some((c) => c.region === r));
  const sections: InfoSection[] = regions.map((r) => ({
    id: r, icon: REGION_ICON[r], title: cui.regions[r],
    body: [{ links: list.filter((c) => c.region === r).map((c) => ({ href: localizedPath(locale, countryPath(c.slug)), label: countryName(locale, c.slug), text: cui.cardText })) }],
  }));
  return (
    <div className="wrap page-head" style={{ paddingBottom: 60 }}>
      <Breadcrumbs label={ui.breadcrumb} items={[{ name: ui.home, path: localizedPath(locale) }, { name: cui.hubName, path }]} />
      {!ordersOpen && <PrelaunchBanner title={prelaunch.pagesTitle} text={prelaunch.pagesText} plans={{ label: ui.actions.plans, href: ui.actions.plansHref }} />}
      <div className="eyebrow">{cui.hubName}</div>
      <h1 className="page-title">{cui.hubTitle}</h1>
      <p className="sub">{cui.hubIntro}</p>
      <InfoContent lang={locale} phone={ordersOpen} sections={sections} reviewed={COUNTRY_REVIEWED[locale]} labels={ui.content} contactIntro={cui.hubContact} />
      <JsonLd data={webPageLd('CollectionPage', path, cui.hubTitle, cui.hubDescription, {}, locale)} />
    </div>
  );
}
