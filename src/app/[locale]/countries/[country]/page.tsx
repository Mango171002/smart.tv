import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { HelpActions } from '@/components/HelpActions';
import { InfoContent } from '@/components/InfoContent';
import { JsonLd } from '@/components/JsonLd';
import { PrelaunchBanner } from '@/components/PrelaunchBanner';
import { countryPagesEnabled, countryPagesIndexable } from '@/config/country-pages';
import { COUNTRIES, COUNTRIES_HUB, COUNTRY_REVIEWED, COUNTRY_UI, countryPage, countryPath, isCountryLocale } from '@/content/countries';
import { infoFor } from '@/content/info';
import { LOCALES, isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionaries';
import { isContactFormEnabled } from '@/lib/features';
import { abs, webPageLd } from '@/lib/info-pages';
import { localizedPath } from '@/lib/routes';
import { buildMetadata } from '@/lib/seo';
import { yearlyPrices } from '../prices';

export const dynamicParams = false;

export function generateStaticParams() {
  if (!countryPagesEnabled()) return [];
  return LOCALES.flatMap((locale) => COUNTRIES.filter((c) => (c.locales as readonly string[]).includes(locale)).map((c) => ({ locale, country: c.slug })));
}

type Params = Promise<{ locale: string; country: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, country } = await params;
  if (!countryPagesEnabled() || !isLocale(locale)) return {};
  const page = countryPage(locale, country, yearlyPrices(locale));
  if (!page) return {};
  return buildMetadata({ locale, path: countryPath(country), title: page.metaTitle, description: page.description, noindex: !countryPagesIndexable() });
}

export default async function CountryPage({ params }: { params: Params }) {
  const { locale, country } = await params;
  if (!countryPagesEnabled() || !isLocale(locale) || !isCountryLocale(locale)) notFound();
  const page = countryPage(locale, country, yearlyPrices(locale));
  if (!page) notFound();
  const ordersOpen = isContactFormEnabled();
  const { ui } = infoFor(locale, ordersOpen);
  const cui = COUNTRY_UI[locale];
  const prelaunch = getDictionary(locale).prelaunch;
  const hubPath = localizedPath(locale, COUNTRIES_HUB);
  const path = localizedPath(locale, countryPath(country));
  return (
    <div className="wrap page-head" style={{ paddingBottom: 60 }}>
      <Breadcrumbs label={ui.breadcrumb} items={[{ name: ui.home, path: localizedPath(locale) }, { name: cui.hubName, path: hubPath }, { name: page.name, path }]} />
      {!ordersOpen && <PrelaunchBanner title={prelaunch.pagesTitle} text={prelaunch.pagesText} plans={{ label: ui.actions.plans, href: ui.actions.plansHref }} />}
      <div className="eyebrow">{cui.hubName}</div>
      <h1 className="page-title">{page.title}</h1>
      <p className="sub">{page.intro}</p>
      <InfoContent lang={locale} phone={ordersOpen} sections={page.sections} reviewed={COUNTRY_REVIEWED[locale]} labels={ui.content} toc contactIntro={cui.pageContact} related={[{ href: hubPath, label: cui.allCountries }]}>
        <HelpActions trial={false} labels={ui.actions} />
      </InfoContent>
      <JsonLd data={webPageLd('WebPage', path, page.title, page.description, { isPartOf: { '@id': `${abs(hubPath)}#webpage` }, about: { '@type': 'Country', name: page.name } }, locale)} />
    </div>
  );
}
