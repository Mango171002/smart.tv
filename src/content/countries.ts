/**
 * Country pages (owner request, 08/12/2026). English for every country; French as well for Morocco and Côte d'Ivoire.
 *
 * Same rule as the About / Help pages (src/content/en/info.ts): only facts already published on the site, plus
 * public, sourced market figures (DataReportal « Digital 2026 », Ookla medians; cable.co.uk 2023 for mobile data
 * prices — see docs/market/). Every page says plainly that SYGMA TV+ is NOT yet available to order in the country:
 * distribution rights are not verified for any territory. No channel, sport, catalogue, coverage or quality claim; no
 * superlative; no app name; no local price, tax or payment promise.
 */
import type { InfoSection } from '@/content/en/info';
import { OWNER_FACTS } from '@/content/en/info';

export const COUNTRY_REVIEWED = { en: '8 December 2026', fr: '8 décembre 2026', ar: '8 ديسمبر 2026' } as const;

export type CountryLocale = 'en' | 'fr' | 'ar';
export const COUNTRY_LOCALES: readonly CountryLocale[] = ['en', 'fr', 'ar'];
export const isCountryLocale = (l: string): l is CountryLocale => (COUNTRY_LOCALES as readonly string[]).includes(l);

export type Region = 'gulf' | 'africa' | 'oceania';

export interface CountryMeta {
  slug: string;
  /** ISO 3166-1 alpha-2. */
  code: string;
  region: Region;
  /** Languages in which the page exists (English always). */
  locales: readonly CountryLocale[];
}

/** Order = hub order. Slugs are the same under every language prefix (site convention). */
export const COUNTRIES: readonly CountryMeta[] = [
  { slug: 'united-arab-emirates', code: 'AE', region: 'gulf', locales: ['en', 'ar'] },
  { slug: 'saudi-arabia', code: 'SA', region: 'gulf', locales: ['en', 'ar'] },
  { slug: 'south-africa', code: 'ZA', region: 'africa', locales: ['en'] },
  { slug: 'morocco', code: 'MA', region: 'africa', locales: ['en', 'fr', 'ar'] },
  { slug: 'cote-d-ivoire', code: 'CI', region: 'africa', locales: ['en', 'fr'] },
  { slug: 'australia', code: 'AU', region: 'oceania', locales: ['en'] },
  { slug: 'new-zealand', code: 'NZ', region: 'oceania', locales: ['en'] },
];
export const COUNTRY_SLUGS = COUNTRIES.map((c) => c.slug);
export const countryMeta = (slug: string) => COUNTRIES.find((c) => c.slug === slug);
/** Path of the hub and of a country page (without language prefix). */
export const COUNTRIES_HUB = '/countries';
export const countryPath = (slug: string) => `${COUNTRIES_HUB}/${slug}`;

/** One price line per plan (12 months, 1 device), already formatted by the page. */
export interface PriceLine { name: string; price: string }

interface CountryCopy {
  /** Country name as used in running text (« the United Arab Emirates »). */
  inText: string;
  /** Short name (breadcrumb, hub card, H1). */
  name: string;
  metaTitle: string;
  description: string;
  intro: string;
  /** Country-specific internet facts (sourced). */
  internet: string[];
  /** Country-specific practical note. */
  local: { title: string; text: string };
  /** Support languages that matter most here (subset of OWNER_FACTS.languages). */
  languages: readonly string[];
}

const SOURCE_EN = 'Sources: DataReportal, « Digital 2026 » country reports (internet use; median speeds measured by Ookla).';
const SOURCE_FR = 'Sources : DataReportal, rapports pays « Digital 2026 » (usage d’internet ; débits médians mesurés par Ookla).';
const DATA_EN = 'cable.co.uk, average price of 1 GB of mobile data (2023)';
const DATA_FR = 'cable.co.uk, prix moyen d’1 Go de données mobiles (2023)';

const EN: Record<string, CountryCopy> = {
  'united-arab-emirates': {
    inText: 'the United Arab Emirates', name: 'United Arab Emirates',
    metaTitle: 'SYGMA TV+ in the UAE: availability, devices and plans',
    description: 'Is SYGMA TV+ available in the United Arab Emirates? Where we stand, the devices you can use, internet in the UAE, the planned prices in USD and support in English and Arabic.',
    intro: 'Many residents of the United Arab Emirates — a large share of them from abroad — look for live TV and entertainment from home and from the rest of the world. Here is where SYGMA TV+ stands in the UAE today.',
    internet: [
      'About 99% of the population is online.',
      'The median fixed broadband speed is around 328 Mbps.',
    ],
    local: { title: 'Living in the UAE, from abroad', text: 'Around 88% of UAE residents come from other countries. The channel line-up for the UAE will be published only once the distribution rights for the UAE are confirmed, never before.' },
    languages: ['English', 'Arabic'],
  },
  'saudi-arabia': {
    inText: 'Saudi Arabia', name: 'Saudi Arabia',
    metaTitle: 'SYGMA TV+ in Saudi Arabia: availability, devices and plans',
    description: 'Is SYGMA TV+ available in Saudi Arabia? Where we stand, the devices you can use, internet in Saudi Arabia, the planned prices in USD and support in Arabic and English.',
    intro: 'Saudi Arabia is the largest market in the Gulf, with a large international community. Here is where SYGMA TV+ stands in Saudi Arabia today.',
    internet: [
      'About 99% of the population is online.',
      'The median fixed broadband speed is around 126 Mbps.',
    ],
    local: { title: 'Rules for streaming services', text: 'Video services offered in Saudi Arabia must meet local registration and licensing rules. SYGMA TV+ will open there only once its distribution rights and the local requirements are confirmed.' },
    languages: ['Arabic', 'English'],
  },
  'south-africa': {
    inText: 'South Africa', name: 'South Africa',
    metaTitle: 'SYGMA TV+ in South Africa: availability, devices and plans',
    description: 'Is SYGMA TV+ available in South Africa? Where we stand, the devices you can use, internet and mobile data in South Africa, and the planned prices in USD.',
    intro: 'Streaming is growing fast in South Africa, but mobile data is still expensive for many households. Here is where SYGMA TV+ stands in South Africa today.',
    internet: [
      'About 80% of the population is online (51.7 million people).',
      'Median speeds are around 66 Mbps on mobile and 48 Mbps on fixed broadband.',
      `Mobile data costs about US$1.81 per GB (${DATA_EN}).`,
    ],
    local: { title: 'Save your mobile data', text: 'Streaming video uses a lot of data. In South Africa, watching on a home fibre or Wi-Fi connection is usually far cheaper than using mobile data.' },
    languages: ['English'],
  },
  morocco: {
    inText: 'Morocco', name: 'Morocco',
    metaTitle: 'SYGMA TV+ in Morocco: availability, devices and plans',
    description: 'Is SYGMA TV+ available in Morocco? Where we stand, the devices you can use, internet in Morocco, the planned prices in USD and support in French, Arabic and English.',
    intro: 'Morocco is one of the most connected countries in Africa. Here is where SYGMA TV+ stands in Morocco today.',
    internet: [
      'About 92% of the population is online (35.5 million people).',
      'Median speeds are around 60 Mbps on mobile and 56 Mbps on fixed broadband.',
    ],
    local: { title: 'Paying from Morocco', text: 'Online payments to companies abroad are subject to Moroccan foreign-exchange rules and annual limits. How to pay from Morocco will be explained only once the service opens there.' },
    languages: ['French', 'Arabic', 'English'],
  },
  'cote-d-ivoire': {
    inText: 'Côte d’Ivoire', name: 'Côte d’Ivoire',
    metaTitle: 'SYGMA TV+ in Côte d’Ivoire: availability, devices and plans',
    description: 'Is SYGMA TV+ available in Côte d’Ivoire? Where we stand, the devices you can use, internet and mobile data in Côte d’Ivoire, and the planned prices in USD.',
    intro: 'Home broadband is growing quickly in Côte d’Ivoire. Here is where SYGMA TV+ stands in Côte d’Ivoire today.',
    internet: [
      'About 41% of the population is online (13.4 million people).',
      'The median fixed broadband speed is around 60 Mbps.',
      `Mobile data costs about US$1.18 per GB (${DATA_EN}).`,
    ],
    local: { title: 'Save your mobile data', text: 'Streaming video uses a lot of data. Watching on a home internet box or Wi-Fi connection is usually far cheaper than using mobile data.' },
    languages: ['French', 'English'],
  },
  australia: {
    inText: 'Australia', name: 'Australia',
    metaTitle: 'SYGMA TV+ in Australia: availability, devices and plans',
    description: 'Is SYGMA TV+ available in Australia? Where we stand, the devices you can use on your NBN connection, and the planned prices in USD.',
    intro: 'Australia has one of the largest communities of people born overseas, and many of them look for TV from home. Here is where SYGMA TV+ stands in Australia today.',
    internet: [
      'Most homes connect through the National Broadband Network (NBN). The speed tier of your NBN plan matters more for streaming than the technology behind it.',
    ],
    local: { title: 'Prices in US dollars', text: 'Our planned prices are in US dollars. When you pay in another currency, your bank or card issuer may add a foreign transaction fee: check with them before you order, once orders open.' },
    languages: ['English'],
  },
  'new-zealand': {
    inText: 'New Zealand', name: 'New Zealand',
    metaTitle: 'SYGMA TV+ in New Zealand: availability, devices and plans',
    description: 'Is SYGMA TV+ available in New Zealand? Where we stand, the devices you can use on fibre or wireless broadband, and the planned prices in USD.',
    intro: 'Many New Zealanders were born overseas or follow events from around the world. Here is where SYGMA TV+ stands in New Zealand today.',
    internet: [
      'Most homes can connect to fibre through the Ultra-Fast Broadband (UFB) programme; fixed wireless and mobile broadband cover many other areas.',
    ],
    local: { title: 'Prices in US dollars', text: 'Our planned prices are in US dollars. When you pay in another currency, your bank or card issuer may add a foreign transaction fee: check with them before you order, once orders open.' },
    languages: ['English'],
  },
};

const FR: Record<string, CountryCopy> = {
  morocco: {
    inText: 'au Maroc', name: 'Maroc',
    metaTitle: 'SYGMA TV+ au Maroc : disponibilité, appareils et formules',
    description: 'SYGMA TV+ est-il disponible au Maroc ? Où nous en sommes, les appareils compatibles, internet au Maroc, les prix prévus en USD et le support en français, en arabe et en anglais.',
    intro: 'Le Maroc est l’un des pays les plus connectés d’Afrique. Voici où en est SYGMA TV+ au Maroc aujourd’hui.',
    internet: [
      'Environ 92 % de la population utilise internet (35,5 millions de personnes).',
      'Les débits médians sont d’environ 60 Mbps sur mobile et 56 Mbps en fixe.',
    ],
    local: { title: 'Payer depuis le Maroc', text: 'Les paiements en ligne vers des sociétés étrangères sont soumis à la réglementation marocaine des changes et à des plafonds annuels. La façon de payer depuis le Maroc sera expliquée seulement à l’ouverture du service dans le pays.' },
    languages: ['français', 'arabe', 'anglais'],
  },
  'cote-d-ivoire': {
    inText: 'en Côte d’Ivoire', name: 'Côte d’Ivoire',
    metaTitle: 'SYGMA TV+ en Côte d’Ivoire : disponibilité, appareils et formules',
    description: 'SYGMA TV+ est-il disponible en Côte d’Ivoire ? Où nous en sommes, les appareils compatibles, internet et données mobiles en Côte d’Ivoire, et les prix prévus en USD.',
    intro: 'L’internet fixe progresse vite en Côte d’Ivoire. Voici où en est SYGMA TV+ en Côte d’Ivoire aujourd’hui.',
    internet: [
      'Environ 41 % de la population utilise internet (13,4 millions de personnes).',
      'Le débit fixe médian est d’environ 60 Mbps.',
      `Les données mobiles coûtent environ 1,18 $ US le Go (${DATA_FR}).`,
    ],
    local: { title: 'Économiser ses données mobiles', text: 'Le streaming vidéo consomme beaucoup de données. Regarder sur une box internet ou en Wi-Fi à la maison revient en général bien moins cher que sur les données mobiles.' },
    languages: ['français', 'anglais'],
  },
};

/** Arabic (Modern Standard Arabic): Gulf countries and Morocco. To be reviewed by a native speaker before release. */
const AR: Record<string, CountryCopy> = {
  'united-arab-emirates': {
    inText: 'في الإمارات العربية المتحدة', name: 'الإمارات العربية المتحدة',
    metaTitle: 'SYGMA TV+ في الإمارات: التوفر والأجهزة والباقات',
    description: 'هل SYGMA TV+ متوفر في الإمارات العربية المتحدة؟ أين وصلنا، والأجهزة المتوافقة، والإنترنت في الإمارات، والأسعار المقررة بالدولار الأمريكي، والدعم بالعربية والإنجليزية.',
    intro: 'يبحث كثير من سكان الإمارات العربية المتحدة — وأغلبهم من خارجها — عن البث التلفزيوني المباشر والترفيه من بلدانهم ومن أنحاء العالم. إليك أين يقف SYGMA TV+ في الإمارات اليوم.',
    internet: [
      'نحو 99% من السكان يستخدمون الإنترنت.',
      'تبلغ السرعة الوسيطة للإنترنت الثابت نحو 328 ميغابت في الثانية.',
    ],
    local: { title: 'مقيمون من أنحاء العالم', text: 'نحو 88% من سكان الإمارات قدموا من بلدان أخرى. لن تُنشر قائمة القنوات الخاصة بالإمارات إلا بعد تأكيد حقوق البث فيها، وليس قبل ذلك أبدًا.' },
    languages: ['العربية', 'الإنجليزية'],
  },
  'saudi-arabia': {
    inText: 'في المملكة العربية السعودية', name: 'المملكة العربية السعودية',
    metaTitle: 'SYGMA TV+ في السعودية: التوفر والأجهزة والباقات',
    description: 'هل SYGMA TV+ متوفر في المملكة العربية السعودية؟ أين وصلنا، والأجهزة المتوافقة، والإنترنت في السعودية، والأسعار المقررة بالدولار الأمريكي، والدعم بالعربية والإنجليزية.',
    intro: 'المملكة العربية السعودية أكبر سوق في الخليج، وتضم جالية دولية كبيرة. إليك أين يقف SYGMA TV+ في السعودية اليوم.',
    internet: [
      'نحو 99% من السكان يستخدمون الإنترنت.',
      'تبلغ السرعة الوسيطة للإنترنت الثابت نحو 126 ميغابت في الثانية.',
    ],
    local: { title: 'قواعد خدمات البث', text: 'يجب أن تستوفي خدمات الفيديو المقدَّمة في المملكة العربية السعودية متطلبات التسجيل والترخيص المحلية. لن يُفتح SYGMA TV+ فيها إلا بعد تأكيد حقوق البث والمتطلبات المحلية.' },
    languages: ['العربية', 'الإنجليزية'],
  },
  morocco: {
    inText: 'في المغرب', name: 'المغرب',
    metaTitle: 'SYGMA TV+ في المغرب: التوفر والأجهزة والباقات',
    description: 'هل SYGMA TV+ متوفر في المغرب؟ أين وصلنا، والأجهزة المتوافقة، والإنترنت في المغرب، والأسعار المقررة بالدولار الأمريكي، والدعم بالعربية والفرنسية والإنجليزية.',
    intro: 'المغرب من أكثر بلدان أفريقيا اتصالًا بالإنترنت. إليك أين يقف SYGMA TV+ في المغرب اليوم.',
    internet: [
      'نحو 92% من السكان يستخدمون الإنترنت (35.5 مليون شخص).',
      'تبلغ السرعات الوسيطة نحو 60 ميغابت في الثانية على شبكة الهاتف المحمول و56 ميغابت في الثانية على الإنترنت الثابت.',
    ],
    local: { title: 'الدفع من المغرب', text: 'تخضع المدفوعات الإلكترونية لشركات في الخارج لقواعد الصرف المغربية ولسقوف سنوية. لن نشرح طريقة الدفع من المغرب إلا عند افتتاح الخدمة فيه.' },
    languages: ['العربية', 'الفرنسية', 'الإنجليزية'],
  },
};

const COPY: Record<CountryLocale, Record<string, CountryCopy>> = { en: EN, fr: FR, ar: AR };

/** Interface texts of the country pages. */
export const COUNTRY_UI = {
  en: {
    hubName: 'Countries',
    hubTitle: 'SYGMA TV+ around the world',
    hubMetaTitle: 'SYGMA TV+ by country: availability and plans',
    hubDescription: 'Where SYGMA TV+ stands in the United Arab Emirates, Saudi Arabia, South Africa, Morocco, Côte d’Ivoire, Australia and New Zealand: availability, devices, internet and planned prices.',
    hubIntro: 'SYGMA TV+ opens country by country, once the distribution rights for each country are confirmed in writing. Online orders and free trials are not open yet in any country. Choose a country to see where we stand.',
    regions: { gulf: 'Gulf', africa: 'Africa', oceania: 'Australia and New Zealand' } as Record<Region, string>,
    cardText: 'Availability, devices, internet and planned prices',
    hubContact: 'Questions about your country? Write to us: we answer every message.',
    pageContact: `Questions about SYGMA TV+ in your country? Our automated assistant is available ${OWNER_FACTS.supportHours}, with human support when needed.`,
    allCountries: 'All countries',
    title: (c: CountryCopy) => `SYGMA TV+ in ${c.inText}`,
    availabilityTitle: (c: CountryCopy) => `Is SYGMA TV+ available in ${c.inText}?`,
    availability: (c: CountryCopy) => [
      { p: `Not yet. SYGMA TV+ opens a country only once the distribution rights for that country are confirmed in writing. Online orders and free trials are not open yet, in ${c.inText} or anywhere else.` },
      { note: 'Nothing can be ordered, paid or tested today: not on this website, nor by e-mail, WhatsApp or in any other way.' },
    ],
    internetTitle: (c: CountryCopy) => `Internet in ${c.inText}`,
    quality: 'Picture quality depends on your plan, the content, your device and your internet connection. A stable connection — ideally a network cable, or a device close to your Wi-Fi router — makes the biggest difference.',
    source: SOURCE_EN,
    devicesTitle: 'Which devices?',
    devices: ['Smart TVs.', 'Streaming boxes and sticks.', 'Smartphones and tablets.', 'Computers.'],
    devicesNote: 'Every plan includes 1 device; you can add devices when you order, up to 4.',
    plansTitle: 'Planned prices',
    plansIntro: 'Four yearly plans are planned, for 1 device (prices in US dollars):',
    perYear: 'a year',
    plansNote: 'Prices are shown in USD. The price shown is the final price: any applicable taxes are included, with no additional fees. Prices for each country are confirmed when the service opens there.',
    supportTitle: 'Support',
    support: (c: CountryCopy) => `Our automated assistant is available ${OWNER_FACTS.supportHours}, with human support when needed. Support languages that matter most in ${c.inText}: ${c.languages.join(', ')}.`,
  },
  fr: {
    hubName: 'Pays',
    hubTitle: 'SYGMA TV+ dans le monde',
    hubMetaTitle: 'SYGMA TV+ par pays : disponibilité et formules',
    hubDescription: 'Où en est SYGMA TV+ au Maroc et en Côte d’Ivoire : disponibilité, appareils compatibles, internet et prix prévus.',
    hubIntro: 'SYGMA TV+ ouvre pays par pays, une fois les droits de diffusion de chaque pays confirmés par écrit. Les commandes en ligne et les essais gratuits ne sont encore ouverts dans aucun pays. Choisissez un pays pour voir où nous en sommes.',
    regions: { gulf: 'Golfe', africa: 'Afrique', oceania: 'Australie et Nouvelle-Zélande' } as Record<Region, string>,
    cardText: 'Disponibilité, appareils, internet et prix prévus',
    hubContact: 'Une question sur votre pays ? Écrivez-nous : nous répondons à chaque message.',
    pageContact: `Une question sur SYGMA TV+ dans votre pays ? Notre assistant automatique est disponible 24 h/24 et 7 j/7, avec un support humain si nécessaire.`,
    allCountries: 'Tous les pays',
    title: (c: CountryCopy) => `SYGMA TV+ ${c.inText}`,
    availabilityTitle: (c: CountryCopy) => `SYGMA TV+ est-il disponible ${c.inText} ?`,
    availability: (c: CountryCopy) => [
      { p: `Pas encore. SYGMA TV+ ouvre un pays seulement une fois les droits de diffusion de ce pays confirmés par écrit. Les commandes en ligne et les essais gratuits ne sont pas encore ouverts, ${c.inText} ni ailleurs.` },
      { note: 'Rien ne peut être commandé, payé ou testé aujourd’hui : ni sur ce site, ni par e-mail, par WhatsApp ou par un autre moyen.' },
    ],
    internetTitle: (c: CountryCopy) => `Internet ${c.inText}`,
    quality: 'La qualité d’image dépend de votre formule, du contenu, de votre appareil et de votre connexion internet. Une connexion stable — idéalement un câble réseau, ou un appareil proche de votre box Wi-Fi — fait la plus grande différence.',
    source: SOURCE_FR,
    devicesTitle: 'Quels appareils ?',
    devices: ['Smart TV.', 'Box et clés de streaming.', 'Smartphones et tablettes.', 'Ordinateurs.'],
    devicesNote: 'Chaque formule comprend 1 appareil ; vous pouvez en ajouter à la commande, jusqu’à 4.',
    plansTitle: 'Prix prévus',
    plansIntro: 'Quatre formules annuelles sont prévues, pour 1 appareil (prix en dollars américains) :',
    perYear: 'par an',
    plansNote: 'Les prix sont affichés en USD. Le prix affiché est le prix final : les taxes éventuelles sont incluses, sans frais supplémentaires. Les prix de chaque pays sont confirmés à l’ouverture du service dans ce pays.',
    supportTitle: 'Support',
    support: (c: CountryCopy) => `Notre assistant automatique est disponible 24 h/24 et 7 j/7, avec un support humain si nécessaire. Langues de support les plus utiles ${c.inText} : ${c.languages.join(', ')}.`,
  },
  ar: {
    hubName: 'الدول',
    hubTitle: 'SYGMA TV+ حول العالم',
    hubMetaTitle: 'SYGMA TV+ حسب الدولة: التوفر والباقات',
    hubDescription: 'أين يقف SYGMA TV+ في الإمارات العربية المتحدة والمملكة العربية السعودية والمغرب: التوفر والأجهزة المتوافقة والإنترنت والأسعار المقررة.',
    hubIntro: 'يُفتح SYGMA TV+ دولةً بعد دولة، بعد تأكيد حقوق البث في كل دولة كتابيًا. لم تُفتح بعد الطلبات عبر الإنترنت ولا التجارب المجانية في أي دولة. اختر دولة لمعرفة أين وصلنا.',
    regions: { gulf: 'الخليج', africa: 'أفريقيا', oceania: 'أستراليا ونيوزيلندا' } as Record<Region, string>,
    cardText: 'التوفر والأجهزة والإنترنت والأسعار المقررة',
    hubContact: 'لديك سؤال عن بلدك؟ راسلنا: نرد على كل رسالة.',
    pageContact: 'لديك سؤال عن SYGMA TV+ في بلدك؟ مساعدنا الآلي متاح على مدار الساعة طوال أيام الأسبوع، مع دعم بشري عند الحاجة.',
    allCountries: 'كل الدول',
    title: (c: CountryCopy) => `SYGMA TV+ ${c.inText}`,
    availabilityTitle: (c: CountryCopy) => `هل SYGMA TV+ متوفر ${c.inText}؟`,
    availability: (c: CountryCopy) => [
      { p: `ليس بعد. لا يُفتح SYGMA TV+ في أي دولة إلا بعد تأكيد حقوق البث فيها كتابيًا. لم تُفتح بعد الطلبات عبر الإنترنت ولا التجارب المجانية، لا ${c.inText} ولا في أي مكان آخر.` },
      { note: 'لا يمكن اليوم طلب أي شيء أو دفعه أو تجربته: لا عبر هذا الموقع، ولا عبر البريد الإلكتروني أو واتساب أو أي وسيلة أخرى.' },
    ],
    internetTitle: (c: CountryCopy) => `الإنترنت ${c.inText}`,
    quality: 'تعتمد جودة الصورة على باقتك والمحتوى وجهازك واتصالك بالإنترنت. الاتصال المستقر — ويُفضَّل عبر كابل شبكة، أو جهاز قريب من موجّه Wi-Fi — هو ما يُحدث الفرق الأكبر.',
    source: 'المصادر: DataReportal، تقارير الدول «Digital 2026» (استخدام الإنترنت؛ السرعات الوسيطة وفق قياسات Ookla).',
    devicesTitle: 'ما الأجهزة المتوافقة؟',
    devices: ['أجهزة التلفاز الذكية.', 'أجهزة وعصي البث.', 'الهواتف الذكية والأجهزة اللوحية.', 'أجهزة الكمبيوتر.'],
    devicesNote: 'تشمل كل باقة جهازًا واحدًا؛ ويمكنك إضافة أجهزة عند الطلب، حتى 4 أجهزة.',
    plansTitle: 'الأسعار المقررة',
    plansIntro: 'أربع باقات سنوية مقررة، لجهاز واحد (الأسعار بالدولار الأمريكي):',
    perYear: 'سنويًا',
    plansNote: 'تُعرض الأسعار بالدولار الأمريكي. السعر المعروض هو السعر النهائي: يشمل أي ضرائب مطبقة، دون رسوم إضافية. تُؤكَّد أسعار كل دولة عند افتتاح الخدمة فيها.',
    supportTitle: 'الدعم',
    support: (c: CountryCopy) => `مساعدنا الآلي متاح على مدار الساعة طوال أيام الأسبوع، مع دعم بشري عند الحاجة. لغات الدعم الأهم ${c.inText}: ${c.languages.join('، ')}.`,
  },
} as const;

export interface CountryPageContent {
  meta: CountryMeta;
  name: string;
  title: string;
  metaTitle: string;
  description: string;
  intro: string;
  sections: InfoSection[];
}

/** Content of a country page in a language, or null when the page does not exist in that language. */
export function countryPage(locale: string, slug: string, prices: readonly PriceLine[]): CountryPageContent | null {
  const meta = countryMeta(slug);
  if (!meta || !isCountryLocale(locale) || !meta.locales.includes(locale)) return null;
  const c = COPY[locale][slug];
  if (!c) return null;
  const ui = COUNTRY_UI[locale];
  const sections: InfoSection[] = [
    { id: 'availability', icon: 'rocket', title: ui.availabilityTitle(c), body: ui.availability(c) },
    { id: 'internet', icon: 'globe', title: ui.internetTitle(c), body: [{ list: c.internet }, { p: ui.quality }, { note: ui.source }] },
    { id: 'local', icon: 'info', title: c.local.title, body: [{ p: c.local.text }] },
    { id: 'devices', icon: 'devices', title: ui.devicesTitle, body: [{ list: [...ui.devices] }, { p: ui.devicesNote }] },
    { id: 'plans', icon: 'tag', title: ui.plansTitle, body: [{ p: ui.plansIntro }, { list: prices.map((l) => `${l.name}${locale === 'fr' ? ' :' : ':'} ${l.price} ${ui.perYear}`) }, { note: ui.plansNote }] },
    { id: 'support', icon: 'users', title: ui.supportTitle, body: [{ p: ui.support(c) }] },
  ];
  return { meta, name: c.name, title: ui.title(c), metaTitle: c.metaTitle, description: c.description, intro: c.intro, sections };
}

/** Countries whose page exists in a language (hub list). */
export const countriesIn = (locale: string) => (isCountryLocale(locale) ? COUNTRIES.filter((c) => c.locales.includes(locale)) : []);
/** Display name of a country in a language (hub cards). */
export const countryName = (locale: CountryLocale, slug: string) => COPY[locale][slug]?.name ?? slug;
