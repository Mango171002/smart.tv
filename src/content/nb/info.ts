/**
 * « Om oss » + Hjelpesenter in Norwegian Bokmål (phase 8 — PREVIEW ONLY, not published).
 *
 * Faithful translation of src/content/en/info.ts (owner-validated facts, 20/11/2026): same facts, same order of
 * the ordering flow (bestilling → kontakt på WhatsApp → aktivering → betaling → bekreftelse av betalingen), same
 * « usually » wording for times (« vanligvis », never a contractual guarantee). No claim added. Informal « du ».
 * Links: Norwegian pages under /nb (same English slugs); legal documents stay in English (/legal/*).
 * To be reviewed by a native speaker before publication (docs/i18n/phase8-translation-brief.md).
 */
import type { InfoContentSet, InfoPage, InfoUi } from '@/content/en/info';
import { siteConfig } from '@/config/site';

const EMAIL = siteConfig.supportEmail ?? '';
const PHONE = siteConfig.supportPhone ?? '';
/** « 24 hours » → « 24 timer » (« en gratis prøveperiode på 24 timer »). */
const TRIAL = (siteConfig.trialDuration ?? '24 hours').replace(/^(\d+) hours?$/, (_, n: string) => `${n} timer`);

export const OWNER_FACTS = {
  established: '2026',
  supportHours: '24/7',
  basedIn: 'USA',
  usualReply: 'under en time',
  usualActivation: 'innen en time',
  languages: ['Engelsk', 'Fransk', 'Arabisk', 'Tysk', 'Spansk', 'Italiensk'],
  /** Arranged by our team on WhatsApp once the subscription is active — none of them is charged on this website. */
  paymentMethods: ['Visa-/Mastercard-kort', 'PayPal', 'Kryptovaluta (USDT via Binance)', 'Bankoverføring'],
} as const;

const F = OWNER_FACTS;

/** The six steps of an order, in the real order: activation first, payment after, then the confirmation email. */
const ORDER_STEPS = [
  { title: 'Velg abonnement', text: 'Velg abonnement, varighet og antall enheter på nettstedet vårt. Prisen vises med en gang.' },
  { title: 'Send bestillingen', text: 'Fyll ut det korte bestillingsskjemaet: e-postadresse, land, WhatsApp-nummer og foretrukket betalingsmåte. Du blir ikke belastet på dette nettstedet. Du får en e-post som bekrefter at vi har mottatt bestillingen din.' },
  { title: 'Vi kontakter deg på WhatsApp', text: 'En person fra teamet vårt kontakter deg på WhatsApp for å bekrefte bestillingen og sender deg betalingsinstruksjonene for betalingsmåten du valgte.' },
  { title: 'Du betaler', text: 'Du betaler etter disse instruksjonene (med kort: via en betalingslenke). Send aldri kortnumre, sikkerhetskoder eller bankpassord i en melding.' },
  { title: 'Betalingen er bekreftet', text: 'Teamet vårt kontrollerer at betalingen din er mottatt, og bekrefter den.' },
  { title: 'Vi aktiverer abonnementet ditt', text: `Vi sender deg innloggingsopplysninger og oppsettsinstruksjoner på WhatsApp, vanligvis ${F.usualActivation}, etter at betalingen din er bekreftet. Du får en e-post som bekrefter at abonnementet ditt er aktivt, med ordrenummeret ditt.` },
];
const CONFIRMATION_EMAIL = 'Når betalingen din er bekreftet og tilgangen din aktivert, får du en e-post som bekrefter at abonnementet ditt er aktivt, med ordrenummeret og detaljene om abonnementet ditt.';
const LANGS = `${F.languages.slice(0, -1).map((l) => l.toLowerCase()).join(', ')} eller ${F.languages[F.languages.length - 1]!.toLowerCase()}`;

// ---------------------------------------------------------------- Om oss
const WHO_BRAND = { p: `SYGMA TV+ – «One World. Endless Entertainment.» – er et merke fra ${siteConfig.legalEntity}, et selskap etablert i ${F.established} og registrert i delstaten New Mexico i USA.` };
/** Useful links of the About page; `contact` describes the Contact support page (e-mail only while requests are closed). */
const aboutLinks = (contact: string) => ({ links: [
  { href: '/nb/help', label: 'Hjelpesenter', text: 'Prøveperiode, bestilling, enheter, refusjon' },
  { href: '/nb/help/contact-support', label: 'Kontakt kundestøtte', text: contact },
  { href: '/nb#plans', label: 'Abonnementer', text: 'Velg abonnement og se prisen' },
  { href: '/legal/refunds', label: 'Refusjon og oppsigelse (på engelsk)', text: '7 dagers pengene-tilbake-garanti' },
  { href: '/legal/terms', label: 'Brukervilkår (på engelsk)', text: 'Reglene, forklart enkelt' },
  { href: '/legal/imprint', label: 'Juridisk informasjon (på engelsk)', text: 'Selskapsopplysninger' },
] });
const ABOUT: InfoPage = {
  slug: 'about',
  name: 'Om oss',
  title: 'Om SYGMA TV+',
  metaTitle: 'Om oss: selskap, kundestøtte og forpliktelser',
  description: 'SYGMA TV+ er et merke for digital underholdning fra Mushtarik LLC, etablert i USA i 2026. Les om tjenesten, forpliktelsene våre og kundestøtten.',
  intro: `SYGMA TV+ er et internasjonalt merke for digital underholdning, etablert i ${F.basedIn} i ${F.established}. Vi tilbyr strømmeabonnementer for TV, mobil og datamaskin, med en automatisk assistent som er tilgjengelig ${F.supportHours}, og personlig hjelp ved behov.`,
  icon: 'info',
  sections: [
    {
      id: 'who', icon: 'info', title: 'Hvem vi er',
      body: [
        WHO_BRAND,
        { p: 'Abonnementene tegnes for hele år (12, 24 eller 36 måneder), med 1 enhet inkludert og opptil 4. Før du kjøper, kan du teste tjenesten på din egen enhet med en gratis prøveperiode.' },
      ],
    },
    {
      id: 'company', icon: 'building', title: 'Selskapsinformasjon',
      body: [
        { facts: [
          ['Selskap', siteConfig.legalEntity],
          ['Etablert', F.established],
          ['Registrert adresse', siteConfig.legalAddress],
          ['Registrert i', 'USA (New Mexico)'],
          ['Registreringsnummer', siteConfig.registrationNumber],
          ['EIN', siteConfig.companyNumber],
          ['E-post', siteConfig.supportEmail],
          ['Telefon / WhatsApp', siteConfig.supportPhone],
        ] },
      ],
    },
    {
      id: 'how', icon: 'rocket', title: 'Slik fungerer tjenesten',
      body: [
        { p: 'Du bestiller med et kort skjema, og et ekte menneske fra teamet vårt følger opp på WhatsApp. Du betaler først med betalingsmåten du valgte, og deretter aktiverer vi tilgangen din når betalingen din er bekreftet.' },
        { steps: ORDER_STEPS },
        { p: `Fortsatt usikker? Be om en gratis prøveperiode på ${TRIAL} først: ingenting å betale og ingenting å si opp.` },
      ],
    },
    {
      id: 'commitments', icon: 'shield', title: 'Våre forpliktelser',
      body: [
        { list: [
          'Tydelige priser: prisen vises på nettstedet vårt før du bestiller, og abonnementet ditt aktiveres når betalingen din er bekreftet.',
          'Ingen automatisk fornyelse: du bestemmer selv om du vil fornye.',
          '7 dagers pengene-tilbake-garanti etter aktivering; kunder i EU og Storbritannia har i tillegg 14 dagers angrerett.',
          'Dataene dine brukes bare til å behandle henvendelsen og abonnementet ditt. Vi selger dem aldri.',
          'Ingen falske anmeldelser.',
        ] },
      ],
    },
    {
      id: 'support', icon: 'users', title: 'Flerspråklig kundestøtte',
      body: [
        { p: `Den automatiske assistenten vår er tilgjengelig ${F.supportHours}, med personlig hjelp ved behov. Vi svarer vanligvis på ${F.usualReply}. Dette er den vanlige svartiden vår, ikke en avtalefestet garanti.` },
        { chips: [...F.languages], label: 'Språk for kundestøtte' },
        { note: 'Kundestøtteteamet vårt snakker disse seks språkene, så personlig hjelp får du på engelsk. De juridiske dokumentene våre er også på engelsk.' },
      ],
    },
    {
      id: 'payment', icon: 'card', title: 'Aktivering, betaling og bekreftelse',
      body: [
        { p: `Du blir ikke belastet på dette nettstedet. Du betaler først, med en av disse betalingsmåtene; når betalingen din er bekreftet, aktiverer vi abonnementet ditt — vanligvis ${F.usualActivation}:` },
        { chips: [...F.paymentMethods], label: 'Betalingsmåter' },
        { note: 'Hver betaling avtales manuelt med teamet vårt på WhatsApp — ingen betaling trekkes automatisk på dette nettstedet. Teamet vårt forteller deg hvilke betalingsmåter som er tilgjengelige for bestillingen din.' },
        { p: CONFIRMATION_EMAIL },
      ],
    },
    {
      id: 'links', icon: 'info', title: 'Nyttige lenker',
      body: [aboutLinks(`E-post eller WhatsApp · automatisk assistent ${F.supportHours}`)],
    },
  ],
  prelaunch: {
    sections: {
      who: { body: [
        WHO_BRAND,
        { p: 'Abonnementene tegnes for hele år (12, 24 eller 36 måneder), med 1 enhet inkludert og opptil 4. Gratis prøveperioder åpner snart: da kan du teste tjenesten på din egen enhet før du kjøper.' },
      ] },
      how: { body: [
        { p: 'Du bestiller med et kort skjema, og et ekte menneske fra teamet vårt følger opp på WhatsApp. Du betaler først med betalingsmåten du valgte, og deretter aktiverer vi tilgangen din når betalingen din er bekreftet.' },
        { steps: ORDER_STEPS },
        { p: `Gratis prøveperioder åpner snart: da kan du teste tjenesten i ${TRIAL} før du kjøper.` },
      ] },
      // WhatsApp and the phone are not offered as a way to reach us while requests are closed (e-mail only).
      links: { body: [aboutLinks(`På e-post · automatisk assistent ${F.supportHours}`)] },
    },
  },
};

// ---------------------------------------------------------------- Hjelpesenter
const HELP_HUB = {
  name: 'Hjelpesenter',
  title: 'Hjelpesenter',
  metaTitle: 'Hjelpesenter: prøveperiode, bestilling, refusjon',
  description: 'Få svar om SYGMA TV+: gratis prøveperiode, bestilling og betaling, støttede enheter, feilsøking, refusjon og hvordan du kontakter kundestøtten.',
  intro: `Tydelige svar om gratis prøveperiode, bestilling, betaling, enheter og refusjon. Står du fast? Den automatiske assistenten vår er tilgjengelig ${F.supportHours}, med personlig hjelp ved behov.`,
  popular: [
    { q: 'Når og hvordan betaler jeg?', href: '/nb/help/ordering-payment#pay' },
    { q: 'Hvor lang tid tar aktiveringen?', href: '/nb/help/ordering-payment#activation' },
    { q: 'Er prøveperioden virkelig gratis?', href: '/nb/help/free-trial#cost' },
    { q: 'Hvilke enheter kan jeg bruke?', href: '/nb/help/devices#categories' },
    { q: 'Hvor raskt svarer kundestøtten?', href: '/nb/help/contact-support#availability' },
    { q: 'Hvordan får jeg refusjon?', href: '/nb/help/refunds#how' },
  ],
};

const HELP_TOPICS: InfoPage[] = [
  {
    slug: 'getting-started', name: 'Kom i gang', icon: 'rocket',
    title: 'Kom i gang med SYGMA TV+',
    metaTitle: 'Kom i gang med SYGMA TV+',
    description: 'Slik fungerer SYGMA TV+, fra du velger abonnement til du er i gang: gratis prøveperiode, skjema, betalingsinstruksjoner på WhatsApp, så aktivering.',
    summary: 'Fra valg av abonnement til første avspilling.',
    intro: 'Du kommer i gang med noen få steg. Du kan begynne med en gratis prøveperiode eller bestille direkte.',
    prelaunch: { description: 'Slik kommer SYGMA TV+ til å fungere når bestilling og prøveperioder åpner: velg abonnement, skjema, betalingsinstruksjoner på WhatsApp, aktivering.', intro: 'Bestilling på nett og gratis prøveperioder åpner snart. Slik vil det fungere å komme i gang.' },
    sections: [
      { id: 'steps', icon: 'rocket', title: 'Stegene', body: [{ steps: [
        { title: 'Velg abonnement', text: 'Under «Abonnementer» velger du abonnement, varighet (12, 24 eller 36 måneder) og antall enheter.' },
        { title: 'Prøveperiode eller bestilling', text: 'Be om en gratis prøveperiode, eller send bestillingen med det korte skjemaet: e-postadresse, land og WhatsApp-nummer.' },
        { title: 'Vi kontakter deg på WhatsApp', text: 'Teamet vårt kontakter deg på WhatsApp, sender deg innloggingsopplysningene og forteller deg hvilken app du skal installere.' },
        { title: 'Først betaling, så aktivering', text: `Ved bestilling betaler du først med betalingsmåten du valgte. Når betalingen din er bekreftet, aktiverer vi abonnementet ditt — vanligvis ${F.usualActivation}.` },
        { title: 'Begynn å se', text: 'Installer appen, skriv inn innloggingsopplysningene og start avspillingen.' },
      ] }] },
      { id: 'good-to-know', icon: 'info', title: 'Greit å vite', body: [{ list: [
        'Du blir ikke belastet på dette nettstedet.',
        'Du betaler før aktiveringen, med betalingsmåten du velger i bestillingsskjemaet; teamet vårt sender instruksjonene på WhatsApp.',
        'Én gratis prøveperiode per kunde.',
        'Alle abonnementer inkluderer 1 enhet; du kan legge til flere, opptil 4.',
        'Abonnementene fornyes aldri automatisk.',
      ] }] },
    ],
  },
  {
    slug: 'devices', name: 'Støttede enheter', icon: 'devices',
    title: 'Støttede enheter',
    metaTitle: 'Støttede enheter: TV, strømmeenheter og mobil',
    description: 'SYGMA TV+ brukes på smart-TV-er, strømmebokser og -pinner, mobiler, nettbrett og datamaskiner. Hvor mange enheter du kan bruke, og hvordan du sjekker din.',
    summary: 'TV, strømmeenheter, mobil og datamaskin.',
    intro: 'SYGMA TV+ brukes på TV-er, strømmeenheter, mobiler og datamaskiner. Med den gratis prøveperioden kan du sjekke din egen enhet og tilkobling før du kjøper.',
    prelaunch: {
      intro: 'SYGMA TV+ brukes på TV-er, strømmeenheter, mobiler og datamaskiner. Gratis prøveperioder åpner snart: da kan du sjekke din egen enhet og tilkobling før du kjøper.',
      sections: { check: { body: [{ p: `Gratis prøveperioder åpner snart: da kan du teste tjenesten i ${TRIAL} på din egen enhet og tilkobling før du kjøper.` }] } },
    },
    sections: [
      { id: 'categories', icon: 'devices', title: 'Hvilke enheter?', body: [{ list: [
        'Smart-TV-er.',
        'Strømmebokser og -pinner.',
        'Smarttelefoner og nettbrett.',
        'Datamaskiner.',
      ] }, { p: 'Sammen med innloggingsopplysningene forteller teamet vårt deg hvilken app du skal installere på enheten din, og hjelper deg med oppsettet.' }] },
      { id: 'how-many', icon: 'users', title: 'Hvor mange enheter samtidig?', body: [{ p: 'Alle abonnementer inkluderer 1 enhet. Du kan legge til enheter når du bestiller, opptil 4. Abonnementet er til personlig bruk i husstanden din: deling eller videresalg av tilgangen er ikke tillatt.' }] },
      { id: 'quality', icon: 'activity', title: 'Bildekvalitet', body: [{ p: 'Bildekvaliteten avhenger av abonnementet, innholdet, enheten og internettforbindelsen din. En stabil forbindelse – helst med nettverkskabel, eller med enheten nær Wi-Fi-ruteren – betyr mest.' }] },
      { id: 'check', icon: 'check', title: 'Sjekk enheten din først', body: [{ p: `Be om en gratis prøveperiode på ${TRIAL}, så kan du teste tjenesten på din egen enhet og tilkobling før du kjøper.` }] },
    ],
  },
  {
    slug: 'free-trial', name: 'Gratis prøveperiode', icon: 'calendar',
    title: 'Gratis prøveperiode',
    metaTitle: 'Gratis prøveperiode: slik tester du SYGMA TV+',
    description: `Test SYGMA TV+ gratis i ${TRIAL} på din egen enhet før du kjøper. Slik ber du om prøveperioden og hva som skjer etterpå – ingenting å betale eller si opp.`,
    summary: `${TRIAL[0]!.toUpperCase()}${TRIAL.slice(1)}, gratis, ingenting å si opp.`,
    intro: `Med den gratis prøveperioden kan du teste SYGMA TV+ i ${TRIAL} på din egen enhet og tilkobling før du bestemmer deg.`,
    prelaunch: { description: `Gratis prøveperioder åpner snart: da kan du teste SYGMA TV+ i ${TRIAL} på din egen enhet før du kjøper. Slik kommer prøveperioden til å fungere.`, sections: { request: { body: [{ p: 'Forespørsler om gratis prøveperiode åpner snart. Inntil da kan en prøveperiode ikke ordnes på e-post eller via andre kanaler.' }] } } },
    sections: [
      { id: 'request', icon: 'rocket', title: 'Hvordan ber jeg om den?', body: [{ steps: [
        { title: 'Åpne skjemaet', text: 'Velg «Prøv gratis» øverst på en hvilken som helst side.' },
        { title: 'Legg igjen opplysningene dine', text: 'Fullt navn, e-postadresse og telefonnummer med landskode, og godta å bli kontaktet.' },
        { title: 'Få tilgang', text: 'Teamet vårt kontakter deg på WhatsApp med innloggingsopplysningene og appen du skal installere.' },
      ] }] },
      { id: 'cost', icon: 'tag', title: 'Er den virkelig gratis?', body: [{ p: 'Ja. Det er gratis å be om en prøveperiode, og det forplikter deg ikke til noe. Prøveperioden avsluttes automatisk: det er ingenting å si opp. Én gratis prøveperiode per kunde.' }] },
      { id: 'check', icon: 'check', title: 'Hva bør jeg sjekke i prøveperioden?', body: [{ list: [
        'At appen fungerer på enheten din.',
        'At bildet går jevnt med internettforbindelsen din.',
        'Hvor mange enheter du kommer til å trenge.',
        'Hvordan du når oss hvis oppsettet ikke fungerer.',
      ] }] },
    ],
  },
  {
    slug: 'ordering-payment', name: 'Bestilling og betaling', icon: 'card',
    title: 'Bestilling og betaling',
    metaTitle: 'Bestilling og betaling: slik fungerer det',
    description: 'Slik bestiller du SYGMA TV+: send skjemaet, betal etter instruksjonene på WhatsApp, så aktiverer vi tilgangen din. Betalingsmåtene forklart.',
    summary: 'Bestillingsskjema, betaling, så aktivering.',
    intro: 'Du bestiller med et kort skjema. Teamet vårt sender deg betalingsinstruksjonene på WhatsApp og aktiverer tilgangen din når betalingen din er bekreftet. Du blir ikke belastet på dette nettstedet.',
    prelaunch: { description: 'Bestilling på nett åpner snart. Slik kommer bestillingen til å fungere: bestillingsskjema, betalingsinstruksjoner på WhatsApp, deretter aktivering.', sections: { order: { title: 'Slik vil bestillingen fungere', body: [
      { p: 'Bestilling på nett åpner snart. Du kan allerede nå sammenligne abonnementer, varigheter og priser under «Abonnementer».' },
      { steps: ORDER_STEPS },
    ] } } },
    sections: [
      { id: 'order', icon: 'rocket', title: 'Hvordan bestiller jeg?', body: [
        { p: 'Bestillingen skjer i seks steg, fra skjemaet på nettstedet vårt til bekreftelsen av betalingen din. Velg «Bestill nå» under «Abonnementer» for å begynne.' },
        { steps: ORDER_STEPS },
      ] },
      { id: 'pay', icon: 'card', title: 'Når og hvordan betaler jeg?', body: [
        { p: 'Du betaler før aktiveringen — aldri på dette nettstedet. Vi ber ikke om betaling eller kortopplysninger her: du velger en betalingsmåte i bestillingsskjemaet, og teamet vårt sender deg instruksjonene på WhatsApp (med kort: en betalingslenke). Vi tar imot:' },
        { chips: [...F.paymentMethods], label: 'Betalingsmåter' },
        { note: 'Alle betalinger avtales manuelt med teamet vårt; ingen betaling trekkes automatisk på dette nettstedet. Teamet vårt forteller deg hvilke betalingsmåter som er tilgjengelige for bestillingen din.' },
      ] },
      { id: 'activation', icon: 'clock', title: 'Hvor lang tid tar aktiveringen?', body: [{ p: `Når betalingen din er bekreftet, aktiverer teamet vårt vanligvis tilgangen din ${F.usualActivation} — en vanlig behandlingstid, ikke en garanti.` }] },
      { id: 'emails', icon: 'mail', title: 'Hvilke e-poster får jeg?', body: [{ list: [
        'Rett etter at du har sendt skjemaet: en e-post som bekrefter at vi har mottatt bestillingen din.',
        CONFIRMATION_EMAIL,
      ] }] },
      { id: 'prices', icon: 'tag', title: 'Priser og avgifter', body: [{ p: 'Prisene vises i amerikanske dollar (USD). Prisen som vises, er sluttprisen: eventuelle gjeldende avgifter er inkludert, uten ekstra gebyrer. Prisen på abonnementet ditt vises før du sender bestillingen. Lengre varighet koster mindre per år: se gjeldende priser under «Abonnementer».' }] },
      { id: 'contract', icon: 'scale', title: 'Når starter abonnementet mitt?', body: [{ p: 'Avtalen starter når teamet vårt bekrefter bestillingen din. Abonnementene fornyes aldri automatisk.' }] },
    ],
  },
  {
    slug: 'troubleshooting', name: 'Feilsøking', icon: 'activity',
    title: 'Feilsøking',
    metaTitle: 'Feilsøking: avspilling, innlogging og apper',
    description: 'Løs vanlige problemer med SYGMA TV+: hakkete bilde, innlogging som avvises, app som mangler i appbutikken, app som lukker seg, avspilling på mobildata.',
    summary: 'Problemer med bilde, innlogging og app.',
    intro: 'De fleste problemer skyldes tilkoblingen eller en skrivefeil i innloggingsopplysningene. Prøv disse stegene først.',
    sections: [
      { id: 'stutter', icon: 'activity', title: 'Bildet hakker eller fryser', body: [{ p: 'Start internettruteren og enheten din på nytt. Bruk nettverkskabel hvis du kan, eller flytt enheten nærmere Wi-Fi-ruteren, og prøv igjen.' }] },
      { id: 'login', icon: 'lock', title: 'Innloggingsopplysningene mine avvises', body: [{ p: 'Sjekk mellomrom og store/små bokstaver, eller kopier og lim inn opplysningene fra WhatsApp-meldingen vår. Hvis det fortsatt ikke fungerer, send oss et bilde av skjermen med feilmeldingen.' }] },
      { id: 'store', icon: 'tv', title: 'Jeg finner ikke appen i appbutikken', body: [{ p: 'Utvalget i appbutikkene avhenger av enhetsmodell og land. Send oss merke, modell og årsmodell for enheten din, så forteller vi deg hva som fungerer på den.' }] },
      { id: 'crash', icon: 'pause', title: 'Appen lukker seg av seg selv', body: [{ p: 'Start enheten på nytt, installer tilgjengelige system- og appoppdateringer, og prøv igjen.' }] },
      { id: 'mobile', icon: 'devices', title: 'Avspillingen stopper på mobildata', body: [{ p: 'Kvaliteten avhenger av mobilnettet og mobilabonnementet ditt. Bytt til Wi-Fi hvis du kan.' }] },
      { id: 'still', icon: 'mail', title: 'Fungerer det fortsatt ikke?', body: [{ p: `Kontakt oss med enhetsmodellen din og et bilde av eventuelle feilmeldinger. Den automatiske assistenten vår er tilgjengelig ${F.supportHours}, med personlig hjelp ved behov; vi svarer vanligvis på ${F.usualReply}.` }] },
    ],
  },
  {
    slug: 'contact-support', name: 'Kontakt kundestøtte', icon: 'mail',
    title: 'Kontakt kundestøtteteamet vårt',
    metaTitle: 'Kundestøtte: e-post og WhatsApp',
    description: `Kontakt kundestøtten til SYGMA TV+ på e-post, WhatsApp eller via kontaktskjemaet. Automatisk assistent ${F.supportHours}, personlig hjelp ved behov.`,
    summary: `E-post eller WhatsApp, automatisk assistent ${F.supportHours}.`,
    intro: `Kontakt oss på e-post eller WhatsApp. Den automatiske assistenten vår er tilgjengelig ${F.supportHours}, med personlig hjelp ved behov.`,
    // While online requests are closed, the contact form, WhatsApp and the phone are not offered as a way to reach us: e-mail only.
    prelaunch: {
      metaTitle: 'Kontakt kundestøtte på e-post',
      description: `Kontakt kundestøtten til SYGMA TV+ på e-post med generelle spørsmål. Automatisk assistent ${F.supportHours}, personlig hjelp ved behov. Dette bør du ta med.`,
      summary: `På e-post, automatisk assistent ${F.supportHours}.`,
      intro: `Kontakt oss på e-post. Den automatiske assistenten vår er tilgjengelig ${F.supportHours}, med personlig hjelp ved behov.`,
      sections: { reach: { body: [{ list: [`E-post: ${EMAIL}.`] }] } },
    },
    sections: [
      { id: 'reach', icon: 'mail', title: 'Slik når du oss', body: [{ list: [
        `E-post: ${EMAIL}.`,
        `WhatsApp eller telefon: ${PHONE}.`,
        'Kontaktskjemaet: velg «Kontakt» nederst på en hvilken som helst side.',
      ] }] },
      { id: 'availability', icon: 'clock', title: 'Når svarer dere?', body: [{ p: `Den automatiske assistenten vår er tilgjengelig ${F.supportHours}, med personlig hjelp ved behov. Medarbeiderne våre hjelper deg på engelsk. Vi svarer vanligvis på ${F.usualReply}. Dette er den vanlige svartiden vår, ikke en avtalefestet garanti.` }] },
      { id: 'languages', icon: 'globe', title: 'Hvilke språk?', body: [
        { p: `Du kan skrive til oss på ${LANGS}.` },
        { chips: [...F.languages], label: 'Språk for kundestøtte' },
        { note: 'Norsk er ikke blant dem: medarbeiderne våre hjelper deg gjerne på engelsk. De juridiske dokumentene våre er også på engelsk.' },
      ] },
      { id: 'include', icon: 'pencil', title: 'Hva du bør ta med', body: [{ list: [
        'Ordrereferansen din, hvis du har en.',
        'Enheten din, med merke og modell.',
        'Hva du gjorde da problemet oppsto, og et bilde av eventuelle feilmeldinger.',
      ] }] },
    ],
  },
  {
    slug: 'refunds', name: 'Refusjon', icon: 'refund',
    title: 'Refusjon og oppsigelse',
    metaTitle: 'Refusjon: pengene tilbake i 7 dager og angrerett',
    description: 'Refusjon hos SYGMA TV+: prøv gratis først, 100 % refusjon innen 7 dager etter aktivering, 14 dagers angrerett i EU og Storbritannia, og slik ber du om det.',
    // While free trials are closed, only the « free trial first » fragment changes (refund and withdrawal wording unchanged).
    prelaunch: { description: 'Refusjon hos SYGMA TV+: gratis test snart, 100 % refusjon innen 7 dager etter aktivering, 14 dagers angrerett i EU og Storbritannia, og slik ber du om det.' },
    summary: '7 dagers pengene-tilbake-garanti, slik ber du om det.',
    intro: 'Prøv først, og få full refusjon hvis du ikke er fornøyd innen 7 dager etter aktivering. De fullstendige retningslinjene finner du på refusjonssiden vår (på engelsk).',
    sections: [
      { id: 'guarantee', icon: 'refund', title: '7 dagers pengene-tilbake-garanti', body: [{ p: 'Ikke fornøyd? Be om refusjon innen 7 dager etter aktivering, så får du 100 % tilbake, uten at vi stiller spørsmål. Én refusjon per kunde; gjelder ikke kontoer som er suspendert på grunn av deling eller videresalg av tilgangen.' }] },
      { id: 'withdrawal', icon: 'scale', title: 'Kunder i EU og Storbritannia', body: [{ p: 'Du har i tillegg 14 dagers angrerett. Etter de første 7 dagene refunderer vi den ubrukte delen av abonnementet ditt.' }] },
      { id: 'how', icon: 'mail', title: 'Slik ber du om refusjon', body: [{ p: `Send ordrereferansen din til ${EMAIL} eller på WhatsApp. Du får pengene tilbake innen 14 dager, til betalingsmåten du brukte.` }] },
      { id: 'after', icon: 'pause', title: 'Etter disse fristene', body: [{ p: 'Abonnementer refunderes ikke etter disse fristene, med mindre loven krever det. De fornyes aldri automatisk.' }] },
    ],
  },
];

/** Interface labels of the About / Help pages. */
const INFO_UI: InfoUi = {
  home: 'Hjem',
  breadcrumb: 'Brødsmulesti',
  support: 'Kundestøtte',
  popular: 'Populære spørsmål',
  topics: 'Hjelpeemner',
  glance: 'Kundestøtte i korte trekk',
  helpFacts: [
    { k: 'Automatisk assistent', v: F.supportHours, small: 'Personlig hjelp på e-post og WhatsApp' },
    { k: 'Vanlig svartid', v: 'Under en time', small: 'Vanlig tid, ikke en garanti' },
    { k: 'Språk', v: String(F.languages.length), small: `${F.languages.join(' · ')}. Personlig hjelp får du på engelsk.` },
    { k: 'Aktivering', v: 'Vanligvis < 1 time', small: 'Etter at betalingen er bekreftet' },
  ],
  aboutFacts: [
    { k: 'Etablert', v: F.established, small: F.basedIn },
    { k: 'Selskap', v: siteConfig.legalEntity ?? '', small: 'New Mexico (USA)' },
    { k: 'Automatisk assistent', v: F.supportHours, small: 'Personlig hjelp ved behov' },
    { k: 'Språk for kundestøtte', v: String(F.languages.length), small: `${F.languages.join(' · ')}. Personlig hjelp får du på engelsk.` },
  ],
  aboutContact: `Spørsmål om SYGMA TV+? Den automatiske assistenten vår er tilgjengelig ${F.supportHours}, med personlig hjelp ved behov.`,
  hubContact: 'Finner du ikke svaret? Skriv til oss – oppgi enheten din og eventuelt ordrereferansen din.',
  topicContact: `Trenger du fortsatt hjelp? Kontakt oss på e-post eller WhatsApp. Den automatiske assistenten vår er tilgjengelig ${F.supportHours}, med personlig hjelp ved behov.`,
  hubRelated: [
    { href: '/nb/about', label: 'Om oss' },
    { href: '/nb#faq', label: 'FAQ' },
    { href: '/legal/refunds', label: 'Refusjon og oppsigelse (på engelsk)' },
    { href: '/legal/terms', label: 'Brukervilkår (på engelsk)' },
  ],
  refundPolicy: { href: '/legal/refunds', label: 'Fullstendige retningslinjer for refusjon (på engelsk)' },
  terms: { href: '/legal/terms', label: 'Brukervilkår (på engelsk)' },
  allTopics: 'Alle hjelpeemner',
  prevTopic: 'Forrige emne',
  nextTopic: 'Neste emne',
  content: {
    contactUs: 'Kontakt oss',
    email: 'E-post',
    phone: 'Telefon / WhatsApp',
    related: 'Relaterte sider',
    onThisPage: 'På denne siden',
    lastReviewed: 'Sist gjennomgått: ',
  },
  actions: { trial: 'Be om gratis prøveperiode', support: 'Kontakt kundestøtte', plans: 'Se abonnementene', plansHref: '/nb#plans' },
  prelaunch: {
    topicContact: `Trenger du fortsatt hjelp? Kontakt oss på e-post. Den automatiske assistenten vår er tilgjengelig ${F.supportHours}, med personlig hjelp ved behov.`,
    availability: 'Personlig hjelp på e-post',
  },
};

export const INFO: InfoContentSet = {
  about: ABOUT,
  hub: HELP_HUB,
  topics: HELP_TOPICS,
  reviewed: '20. november 2026',
  supportHours: '24/7',
  ui: INFO_UI,
};
