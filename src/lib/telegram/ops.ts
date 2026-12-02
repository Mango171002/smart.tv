import 'server-only';
import { sendCustomerEmail, type SendResult } from '@/lib/email/send';
import { areCustomerEmailsEnabled } from '@/lib/features';
import { siteConfig } from '@/config/site';
import { emailPlans } from '@/lib/email/plans';
import type { InvoiceData } from '@/lib/email/templates';
import { getPriceTable } from '@/lib/price-source';
import { computeQuote, isStreamCount, isTerm, isTier } from '@/lib/pricing';
import { getServiceSupabase } from '@/lib/supabase/server';
import { tg } from './api';
import { signTesterToken, TESTER_TTL_S } from '@/lib/tester';
import { PAYMENT_METHODS, PAYMENT_METHOD_OPS_LABEL, type PaymentMethod } from '@/config/payments';
import {
  confirmKeyboard,
  CONFIRM_TTL_S,
  decodeCallback,
  escapeHtml,
  formatAmount,
  isInternalTestRecord,
  PAYMENT_ACTIONS,
  renderCard,
  RESULT_TOAST,
  shortRef,
  STATUS_LABEL,
  statusLabel,
  type CardData,
} from './cards';

/**
 * SYGMA Operations Bot — server side. The database (RPC functions callable only with the
 * service key) is the source of truth; Telegram only displays cards and forwards clicks.
 */

type Settings = Record<string, unknown>;
// The ops_* RPC functions are not in the generated types: call them untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: any; error: { message: string } | null }> };

function db(): Db | null {
  return getServiceSupabase() as unknown as Db | null;
}

/** Set when the last database call failed (missing or wrong service key, network…). */
let dbDown = false;

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const client = db();
  if (!client) {
    dbDown = true;
    return null;
  }
  const { data, error } = await client.rpc(fn, args);
  if (error) {
    dbDown = true;
    console.warn('[ops]', fn, error.message);
    return null;
  }
  dbDown = false;
  return data as T;
}

const DB_DOWN = '⚠️ Le bot n’arrive pas à joindre la base de données (clé Supabase manquante ou invalide).';

/** Prelaunch (A6 / B11): answer to an action that e-mails the customer while online requests are closed (≤ 200 chars). */
export const PRELAUNCH_REFUSED =
  '⛔ Prélancement : « Essai en cours », « Converti » et « Valider » sont désactivés, aucun e-mail client n’est envoyé. Rien n’a changé (procédure A6).';

/**
 * The action would send an e-mail to the customer: « Valider » (order: subscription active), « Converti » (trial
 * converted after payment) and « Essai en cours » (trial started).
 */
export function actionSendsCustomerEmail(action: string, kind: string | null | undefined): boolean {
  if (kind === 'support') return false;
  return action === 'validate' || action === 'convert' || (action === 'start_trial' && kind === 'trial_request');
}

/** Internal test records (/test): their e-mails go to the team mailbox only, so the prelaunch guard does not apply. */
export { isInternalTestRecord };
const recipientOf = (r: { name: string | null; email: string; internal_test?: boolean }) => (isInternalTestRecord(r) ? TEST_EMAIL_TO : r.email);

/** Actions that may e-mail the customer (checked against the prelaunch guard before anything changes). */
const EMAIL_ACTIONS = ['validate', 'convert', 'start_trial'];

/** Words accepted for the payment method in /paiement. */
const METHOD_ALIASES: Record<string, PaymentMethod> = {
  binance: 'binance_usdt', usdt: 'binance_usdt', binance_usdt: 'binance_usdt', crypto: 'binance_usdt',
  paypal: 'paypal',
  carte: 'card', card: 'card', cb: 'card',
  virement: 'bank_transfer', banque: 'bank_transfer', bank: 'bank_transfer', bank_transfer: 'bank_transfer',
};

/** « 49 », « 49.9 », « 49,90 », « 1 049,00 » → minor units; null when malformed. */
export function parseAmountMinor(raw: string): number | null {
  const t = raw.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null;
  const minor = Math.round(Number(t) * 100);
  return minor >= 1 ? minor : null;
}

export interface PaymentCommand {
  ref: string;
  amountMinor: number;
  currency: string;
  method: PaymentMethod;
  reference: string;
}

/** /paiement <réf> <montant> <devise> <moyen> <référence de transaction…> — null when malformed. */
export function parsePaymentCommand(args: string[]): PaymentCommand | null {
  const [rawRef, rawAmount, rawCurrency, rawMethod, ...rest] = args;
  const ref = (rawRef ?? '').replace(/^#/, '').toLowerCase();
  const amountMinor = parseAmountMinor(rawAmount ?? '');
  const currency = (rawCurrency ?? '').toUpperCase();
  const method = METHOD_ALIASES[(rawMethod ?? '').toLowerCase()];
  const reference = rest.join(' ').trim();
  if (!/^[0-9a-f]{6,32}$/.test(ref) || !amountMinor || !/^[A-Z]{3,4}$/.test(currency) || !method) return null;
  if (reference.length < 3 || reference.length > 120) return null;
  // The placeholders of the bot's prompt are never a transaction reference.
  if (/^(REFERENCE|RÉFÉRENCE|REF)$/i.test(reference)) return null;
  return { ref, amountMinor, currency, method, reference };
}

const PAYMENT_USAGE =
  'Utilisation : <code>/paiement A1B2C3 49.00 USD paypal 5TY12345AB</code>\n' +
  'Référence de la fiche, montant reçu, devise (USD, EUR, USDT…), moyen (binance, paypal, carte, virement), référence de la transaction.\n' +
  'Vérifiez d’abord la réception réelle du paiement. Ne notez jamais un numéro de carte ou un code.';

const PAYMENT_ERROR: Record<string, string> = {
  forbidden: '⛔ Réservé aux admins.',
  invalid_payment: '⚠️ Montant, devise, moyen ou référence invalide.',
  duplicate_reference: '⚠️ Cette référence de transaction est déjà enregistrée sur une autre commande.',
  already_confirmed: 'ℹ️ Paiement déjà confirmé pour cette fiche — rien n’a changé.',
  not_allowed: '⚠️ Impossible dans l’état actuel de la fiche.',
  not_found: '⚠️ Fiche introuvable (ou déjà terminée).',
  ambiguous: '⚠️ Référence ambiguë : donnez plus de caractères (ex. 8).',
  bad_ref: '⚠️ Référence de fiche invalide.',
};

const ACTION_JOURNAL: Record<string, string> = {
  contact: 'contacté', confirm_payment: 'paiement confirmé', validate: 'validée', start_trial: 'essai en cours',
  end_trial: 'essai terminé', convert: 'converti', lose: 'sans suite', reopen: 'rouverte', answer: 'répondu', close: 'clôturé',
  undo: '↩️ annulation',
};

function mailSuffix(sent: SendResult, ok: string): string {
  if (sent === 'sent') return ok;
  if (sent === 'failed') return ' · ⚠️ e-mail non envoyé';
  if (sent === 'prelaunch_blocked') return ' · ⛔ e-mail non envoyé (prélancement)';
  return ' · (e-mail pas encore configuré)';
}

const TOPICS = ['commandes', 'paiements', 'livraisons', 'support', 'alertes'] as const;
type Topic = (typeof TOPICS)[number];

function tz(s: Settings): string {
  return typeof s.timezone === 'string' ? s.timezone : 'Europe/London';
}

// ---------------------------------------------------------------- new request → live card
export interface NotifyOptions {
  /** The same e-mail pre-registered again (the website keeps a single row per e-mail). */
  repeat?: boolean;
  /** Plan chosen this time, shown on the repeat notice. */
  planLabel?: string | null;
}

export async function notifyNewRequest(
  kind: 'launch_waitlist' | 'trial_request' | 'support',
  email: string,
  opts: NotifyOptions = {},
): Promise<void> {
  const settings = await call<Settings>('ops_get_settings');
  if (!settings || typeof settings.chat_id !== 'number') return; // bot not configured yet
  const requestId = await call<string>(opts.repeat ? 'ops_find_request_any' : 'ops_find_request', { p_kind: kind, p_email: email });
  if (!requestId) return;
  const data = await call<CardData>('ops_card_open', { p_request: requestId });
  if (!data) return;
  const topic: Topic = kind === 'support' ? 'support' : 'commandes';
  const thread = typeof settings[`thread_${topic}`] === 'number' ? (settings[`thread_${topic}`] as number) : undefined;
  const notice = opts.repeat
    ? `🔁 <b>Nouvelle commande de la même personne</b>${opts.planLabel ? ` · ${escapeHtml(opts.planLabel)}` : ''}`
    : null;

  if (data.card.message_id && data.card.chat_id) {
    // Card already in the group: answer it so the team sees the new attempt in context.
    if (notice) {
      await tg('sendMessage', {
        chat_id: data.card.chat_id,
        message_thread_id: data.card.thread_id ?? undefined,
        text: notice,
        parse_mode: 'HTML',
        reply_parameters: { message_id: data.card.message_id, allow_sending_without_reply: true },
      });
    }
    return;
  }
  const view = renderCard(data, tz(settings));
  const sent = await tg<{ message_id: number }>('sendMessage', {
    chat_id: settings.chat_id,
    message_thread_id: thread,
    text: notice ? `${notice}\n\n${view.text}` : view.text,
    parse_mode: 'HTML',
    reply_markup: view.reply_markup,
    link_preview_options: { is_disabled: true },
  });
  if (sent) await call('ops_card_attach', { p_request: requestId, p_chat: settings.chat_id, p_thread: thread ?? null, p_message: sent.message_id });
}

// ---------------------------------------------------------------- webhook updates
interface TgUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}
interface TgMessage {
  message_id: number;
  message_thread_id?: number;
  is_topic_message?: boolean;
  chat: { id: number; type: string };
  from?: TgUser;
  text?: string;
}
interface TgCallback {
  id: string;
  from: TgUser;
  data?: string;
  message?: TgMessage;
}
export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: TgCallback;
}

function displayName(u: TgUser): string {
  return [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || String(u.id);
}

async function reply(m: TgMessage, text: string) {
  await tg('sendMessage', {
    chat_id: m.chat.id,
    message_thread_id: m.is_topic_message ? m.message_thread_id : undefined,
    text,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
  });
}

function messageLink(chatId: number, messageId: number): string {
  return `https://t.me/c/${String(chatId).replace(/^-100/, '')}/${messageId}`;
}

const HELP = [
  '<b>SYGMA Operations Bot</b>',
  '/id — votre identifiant Telegram',
  '/setup &lt;sujet&gt; — à écrire dans chaque sujet (commandes, paiements, livraisons, support, alertes)',
  '/attente — demandes en attente',
  '/paiement &lt;réf&gt; &lt;montant&gt; &lt;devise&gt; &lt;moyen&gt; &lt;référence&gt; — confirmer un paiement reçu (admin)',
  '/test &lt;commande|essai&gt; — fiche de TEST INTERNE dans cette discussion (admin, e-mails vers support@sygmatv.com)',
  '/lientest — lien privé (72 h) qui ouvre les formulaires du site à des collègues testeurs (admin)',
  '/fintest — désactive tous les liens testeurs (admin)',
  '/stats — activité des dernières 24 h',
  '/addadmin &lt;id&gt; &lt;admin|vendeur&gt; &lt;nom&gt; — ajouter un membre (admin)',
  '/removeadmin &lt;id&gt; — retirer un membre (admin)',
  '/actualiser — redessiner les fiches en cours (nouveaux boutons) (admin)',
  '/testemail &lt;essai|essai-actif|suivi|commande|actif|avis|tous&gt; — e-mail de test vers support@sygmatv.com (admin)',
].join('\n');

/** Test e-mails (sample data) — always sent to the team's own mailbox, never to a customer. */
const TEST_EMAIL_TO = 'support@sygmatv.com';
const SAMPLE = { name: 'Test SYGMA', email: TEST_EMAIL_TO, phone: '+447412857594', tier: 'ultra', term: '12m', streams: 1, internalTest: true };
const TEST_EMAILS = [
  { key: 'essai', label: 'Demande d’essai reçue', kind: 'trial_received', data: SAMPLE },
  { key: 'commande', label: 'Commande reçue', kind: 'preregistration_received', data: SAMPLE },
  { key: 'actif', label: 'Abonnement actif (Converti)', kind: 'request_confirmed', data: { ...SAMPLE, invoice: { number: 'SYG-TEST-0000', issuedAt: new Date(0).toISOString(), amountMinor: 9900, currency: 'USD' } } },
  { key: 'avis', label: 'Invitation avis Trustpilot', kind: 'review_invite', data: SAMPLE },
  { key: 'essai-actif', label: 'Essai activé', kind: 'trial_started', data: { ...SAMPLE, trialDuration: '24 hours' } },
  { key: 'suivi', label: 'Suivi 24 h après l’essai (3 offres)', kind: 'trial_followup', data: SAMPLE },
] as const;

async function handleCommand(m: TgMessage) {
  const text = (m.text ?? '').trim();
  const [rawCmd, ...args] = text.split(/\s+/);
  const cmd = (rawCmd ?? '').toLowerCase().replace(/@.*$/, '');
  const from = m.from;
  if (!from) return;

  if (cmd === '/id' || cmd === '/start') {
    await reply(m, `Votre identifiant Telegram : <code>${from.id}</code>\nGroupe : <code>${m.chat.id}</code>${m.message_thread_id ? `\nSujet : <code>${m.message_thread_id}</code>` : ''}`);
    return;
  }
  if (cmd === '/aide' || cmd === '/help') {
    await reply(m, HELP);
    return;
  }

  const role = await call<string | null>('ops_actor_role', { p_actor: from.id });
  if (!role) {
    await reply(m, dbDown ? DB_DOWN : '⛔ Non autorisé.');
    return;
  }
  const settings = (await call<Settings>('ops_get_settings')) ?? {};

  if (cmd === '/setup') {
    const topic = (args[0] ?? '').toLowerCase() as Topic;
    if (!TOPICS.includes(topic) || m.chat.type === 'private') {
      await reply(m, `Utilisation : <code>/setup commandes</code> dans le sujet concerné (${TOPICS.join(', ')}).`);
      return;
    }
    const res = await call<{ ok: boolean; code?: string }>('ops_set_topic', {
      p_actor: from.id,
      p_topic: topic,
      p_chat: m.chat.id,
      p_thread: m.message_thread_id ?? null,
    });
    const inTopic = Boolean(m.is_topic_message && m.message_thread_id);
    await reply(
      m,
      res?.ok
        ? inTopic
          ? `✅ Sujet « ${topic} » enregistré : les fiches « ${topic} » arriveront ici.`
          : `✅ « ${topic} » enregistré dans la discussion générale du groupe.\nPour un sujet séparé : activez les « Sujets » du groupe (Paramètres → Sujets), créez le sujet, puis écrivez <code>/setup ${topic}</code> à l’intérieur.`
        : res?.code === 'forbidden'
          ? '⛔ Réservé aux admins.'
          : dbDown
            ? DB_DOWN
            : '⚠️ Échec, réessayez.',
    );
    return;
  }
  if (cmd === '/attente') {
    const list = (await call<Array<{ id: string; kind: string; name: string | null; email: string; status: string; chat_id: number | null; message_id: number | null }>>('ops_pending', { p_limit: 20 })) ?? [];
    if (!list.length) {
      await reply(m, '✅ Rien en attente.');
      return;
    }
    const rows = list.map((x) => {
      const label = `#${shortRef(x.id)} · ${escapeHtml(x.name ?? x.email)} · ${statusLabel(x.status, x.kind)}`;
      return x.chat_id && x.message_id ? `• <a href="${messageLink(x.chat_id, x.message_id)}">${label}</a>` : `• ${label}`;
    });
    await reply(m, `<b>En attente (${list.length})</b>\n${rows.join('\n')}`);
    return;
  }
  if (cmd === '/stats') {
    const s = await call<Record<string, number>>('ops_stats', { p_since: new Date(Date.now() - 86_400_000).toISOString() });
    if (!s) return;
    await reply(
      m,
      `<b>Dernières 24 h</b> (hors tests)\n🛒 Commandes : ${s.waitlist}\n🎁 Demandes d’essai : ${s.trials}\n🛟 Tickets support : ${s.support}\n📞 Contactés : ${s.contacted}\n💳 Paiements de commandes confirmés : ${s.paid ?? 0}\n✅ Commandes validées : ${s.validated ?? 0}\n🎉 Essais convertis : ${s.converted}\n💰 Paiements confirmés (commandes + essais) : ${s.payments ?? (s.paid ?? 0) + (s.converted ?? 0)}\n⏳ En attente (total) : ${s.pending}` +
        (s.tests ? `\n🧪 Fiches de test (exclues) : ${s.tests}` : ''),
    );
    return;
  }
  if (cmd === '/lientest' || cmd === '/fintest') {
    if (role !== 'admin') {
      await reply(m, '⛔ Réservé aux admins.');
      return;
    }
    if (cmd === '/fintest') {
      const res = await call<{ ok: boolean; epoch?: number }>('ops_tester_revoke', { p_actor: from.id });
      await reply(m, res?.ok ? '🔒 Mode testeur fermé : tous les liens testeurs sont désactivés.' : dbDown ? DB_DOWN : '⚠️ Échec, réessayez.');
      return;
    }
    const epoch = typeof settings.tester_epoch === 'number' ? settings.tester_epoch : 0;
    const expiresAt = Math.floor(Date.now() / 1000) + TESTER_TTL_S;
    const token = await signTesterToken(expiresAt, epoch);
    if (!token) {
      await reply(m, '⚠️ Lien impossible à créer (jeton du bot absent).');
      return;
    }
    const link = `${siteConfig.siteUrl}/api/tester?t=${token}`;
    const until = new Intl.DateTimeFormat('fr-FR', { timeZone: tz(settings), day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(expiresAt * 1000));
    await reply(
      m,
      `🧪 <b>Lien testeur</b> (valable jusqu’au ${until}) — à envoyer uniquement aux collègues testeurs :\n${escapeHtml(link)}\n\n` +
        'Avec ce lien, commandes, essais et contact fonctionnent sur le site pour eux seuls. Leurs demandes arrivent ici comme fiches TEST INTERNE (jamais des ventes) et les e-mails partent vers support@sygmatv.com. ' +
        'Ne créez pas de vrais accès dans le panel. Pour tout fermer : /fintest',
    );
    return;
  }
  if (cmd === '/test') {
    if (role !== 'admin') {
      await reply(m, '⛔ Réservé aux admins.');
      return;
    }
    const kind = ({ commande: 'launch_waitlist', essai: 'trial_request' } as const)[(args[0] ?? '').toLowerCase() as 'commande' | 'essai'];
    if (!kind) {
      await reply(m, 'Utilisation : <code>/test commande</code> ou <code>/test essai</code> — crée une fiche TEST INTERNE ici (aucun client, e-mails vers support@sygmatv.com).');
      return;
    }
    const made = await call<{ ok: boolean; code?: string; id?: string }>('ops_test_request', { p_actor: from.id, p_kind: kind });
    if (!made?.ok || !made.id) {
      await reply(m, made?.code === 'forbidden' ? '⛔ Réservé aux admins.' : dbDown ? DB_DOWN : '⚠️ Échec, réessayez.');
      return;
    }
    const data = await call<CardData>('ops_card_open', { p_request: made.id });
    if (!data) return;
    const thread = m.is_topic_message ? m.message_thread_id : undefined;
    const view = renderCard(data, tz(settings));
    const sent = await tg<{ message_id: number }>('sendMessage', {
      chat_id: m.chat.id,
      message_thread_id: thread,
      text: view.text,
      parse_mode: 'HTML',
      reply_markup: view.reply_markup,
      link_preview_options: { is_disabled: true },
    });
    if (sent) await call('ops_card_attach', { p_request: made.id, p_chat: m.chat.id, p_thread: thread ?? null, p_message: sent.message_id });
    return;
  }
  if (cmd === '/paiement') {
    if (role !== 'admin') {
      await reply(m, '⛔ Réservé aux admins.');
      return;
    }
    // One line only: a pasted second line (e.g. « Copier la commande ») must never become part of the reference.
    if (/[\r\n]/.test((m.text ?? '').trim())) {
      await reply(m, `⚠️ Commande sur plusieurs lignes : rien n’a été enregistré. Envoyez <code>/paiement</code> sur une seule ligne.\n\n${PAYMENT_USAGE}`);
      return;
    }
    const pc = parsePaymentCommand(args);
    if (!pc) {
      await reply(m, PAYMENT_USAGE);
      return;
    }
    const found = await call<{ ok: boolean; code?: string; id?: string }>('ops_find_by_ref', { p_ref: pc.ref });
    if (!found?.ok || !found.id) {
      await reply(m, found ? (PAYMENT_ERROR[found.code ?? ''] ?? '⚠️ Échec.') : DB_DOWN);
      return;
    }
    const before = await call<CardData>('ops_card_get', { p_request: found.id });
    // Prelaunch guard: converting a trial e-mails the customer (internal test records e-mail the team mailbox only).
    if (before && !areCustomerEmailsEnabled() && !isInternalTestRecord(before.request) && before.request.kind === 'trial_request') {
      await reply(m, PRELAUNCH_REFUSED);
      return;
    }
    const res = await call<{ ok: boolean; code?: string; card?: CardData }>('ops_confirm_payment', {
      p_request: found.id,
      p_actor: from.id,
      p_actor_name: displayName(from),
      p_amount_minor: pc.amountMinor,
      p_currency: pc.currency,
      p_method: pc.method,
      p_reference: pc.reference,
    });
    if (!res) {
      await reply(m, dbDown ? DB_DOWN : '⚠️ Échec, réessayez.');
      return;
    }
    if (res.card?.card.chat_id && res.card.card.message_id) await editCard(res.card.card.chat_id, res.card.card.message_id, res.card, settings);
    if (!res.ok || !res.card) {
      await reply(m, PAYMENT_ERROR[res.code ?? ''] ?? '⚠️ Échec.');
      return;
    }
    const r = res.card.request;
    let mail = '';
    if (r.kind === 'trial_request') mail = await sendConversionEmail(res.card);
    const expected = await expectedPrice(res.card);
    const warn = expected && (expected.currency !== pc.currency || expected.amountMinor !== pc.amountMinor)
      ? `\n⚠️ Différent du prix du site (${escapeHtml(formatAmount(expected.amountMinor, expected.currency))}) — vérifiez.`
      : '';
    await reply(
      m,
      `✅ #${shortRef(r.id)} · paiement de <b>${escapeHtml(formatAmount(pc.amountMinor, pc.currency))}</b> (${escapeHtml(PAYMENT_METHOD_OPS_LABEL[pc.method])}) confirmé → <b>${statusLabel(res.card.card.status, r.kind)}</b>${escapeHtml(mail)}${warn}` +
        (r.kind === 'launch_waitlist' ? '\nÉtape suivante : créez l’accès dans le panel revendeur, envoyez-le sur WhatsApp, puis « ✅ Valider ».' : ''),
    );
    await journal(settings, r.id, displayName(from), r.kind === 'trial_request' ? 'convert' : 'confirm_payment', res.card);
    return;
  }
  if (cmd === '/testemail') {
    if (role !== 'admin') {
      await reply(m, '⛔ Réservé aux admins.');
      return;
    }
    const which = (args[0] ?? '').toLowerCase();
    const kinds = TEST_EMAILS.filter((t) => which === 'tous' || t.key === which);
    if (!kinds.length) {
      await reply(m, `Utilisation : <code>/testemail avis</code> (${TEST_EMAILS.map((t) => t.key).join(', ')}, tous). Envoi vers ${TEST_EMAIL_TO} uniquement.`);
      return;
    }
    const results: string[] = [];
    for (const t of kinds) {
      // The follow-up e-mail shows the three plans with the site's current prices.
      const data = t.kind === 'trial_followup' ? { ...t.data, plans: await emailPlans() } : t.data;
      const r = await sendCustomerEmail(t.kind, TEST_EMAIL_TO, data);
      results.push(`${r === 'sent' ? '✅' : r === 'failed' ? '⚠️' : r === 'prelaunch_blocked' ? '⛔' : '⏸'} ${t.label}`);
    }
    await reply(m, `<b>E-mails de test → ${TEST_EMAIL_TO}</b>\n${results.join('\n')}`);
    return;
  }
  if (cmd === '/actualiser') {
    // Re-draws the cards still in progress (new buttons and wording) — admin only.
    if (role !== 'admin') {
      await reply(m, '⛔ Réservé aux admins.');
      return;
    }
    const list = (await call<Array<{ id: string; chat_id: number | null; message_id: number | null }>>('ops_pending', { p_limit: 50 })) ?? [];
    let done = 0;
    for (const x of list) {
      if (!x.chat_id || !x.message_id) continue;
      const data = await call<CardData>('ops_card_get', { p_request: x.id });
      if (!data) continue;
      await editCard(x.chat_id, x.message_id, data, settings);
      done++;
    }
    await reply(m, `🔄 ${done} fiche(s) en cours actualisée(s).`);
    return;
  }
  if (cmd === '/addadmin') {
    const [id, roleArg, ...nameParts] = args;
    const roleMap: Record<string, string> = { admin: 'admin', vendeur: 'seller', seller: 'seller' };
    if (!id || !/^\d{3,15}$/.test(id) || !roleArg || !roleMap[roleArg.toLowerCase()] || !nameParts.length) {
      await reply(m, 'Utilisation : <code>/addadmin 123456789 vendeur Sara</code>');
      return;
    }
    const res = await call<{ ok: boolean; code?: string }>('ops_add_admin', {
      p_actor: from.id,
      p_id: Number(id),
      p_role: roleMap[roleArg.toLowerCase()],
      p_name: nameParts.join(' '),
    });
    await reply(m, res?.ok ? `✅ ${escapeHtml(nameParts.join(' '))} ajouté (${roleArg}).` : '⛔ Réservé aux admins.');
    return;
  }
  if (cmd === '/removeadmin') {
    const id = args[0];
    if (!id || !/^\d{3,15}$/.test(id)) {
      await reply(m, 'Utilisation : <code>/removeadmin 123456789</code>');
      return;
    }
    const res = await call<{ ok: boolean; code?: string }>('ops_remove_admin', { p_actor: from.id, p_id: Number(id) });
    await reply(m, res?.ok ? '✅ Membre retiré.' : res?.code === 'cannot_remove_self' ? 'Vous ne pouvez pas vous retirer vous-même.' : '⛔ Réservé aux admins.');
    return;
  }
  void settings;
}

async function editCard(chatId: number, messageId: number, data: CardData, settings: Settings) {
  const view = renderCard(data, tz(settings));
  await tg('editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text: view.text,
    parse_mode: 'HTML',
    reply_markup: view.reply_markup,
    link_preview_options: { is_disabled: true },
  });
}

async function handleCallback(q: TgCallback) {
  const answer = async (text: string, alert = false): Promise<void> => {
    await tg('answerCallbackQuery', { callback_query_id: q.id, text, show_alert: alert });
  };
  const c = q.data ? decodeCallback(q.data) : null;
  const msg = q.message;
  if (!c || !msg) return answer('Bouton invalide');

  const role = await call<string | null>('ops_actor_role', { p_actor: q.from.id });
  if (!role) return answer(dbDown ? DB_DOWN : '⛔ Non autorisé', true);
  const settings = (await call<Settings>('ops_get_settings')) ?? {};
  const nowS = Math.floor(Date.now() / 1000);

  if (c.op === 'q') {
    await tg('editMessageReplyMarkup', { chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: confirmKeyboard(c, nowS) });
    return answer(`Confirmez dans les ${CONFIRM_TTL_S} secondes`);
  }
  if (c.op === 'x') {
    const data = await call<CardData>('ops_card_get', { p_request: c.requestId });
    if (data) await editCard(msg.chat.id, msg.message_id, data, settings);
    return answer('Annulé, rien n’a changé');
  }
  if (c.ts !== undefined && nowS - c.ts > CONFIRM_TTL_S) {
    const data = await call<CardData>('ops_card_get', { p_request: c.requestId });
    if (data) await editCard(msg.chat.id, msg.message_id, data, settings);
    return answer('Confirmation expirée, recommencez', true);
  }
  // Payment confirmation needs the amount actually received: the bot asks an administrator for /paiement.
  if (PAYMENT_ACTIONS.includes(c.action)) {
    if (role !== 'admin') return answer('⛔ Réservé aux admins', true);
    const current = await call<CardData>('ops_card_get', { p_request: c.requestId });
    if (!current) return answer(dbDown ? DB_DOWN : 'Demande introuvable', true);
    const r = current.request;
    const expected = await expectedPrice(current);
    const method = (r.payment_method && (PAYMENT_METHODS as readonly string[]).includes(r.payment_method) ? r.payment_method : 'paypal') as PaymentMethod;
    // Without a site price (e.g. a trial), a placeholder the bot refuses until it is replaced by the amount received.
    const amount = expected ? (expected.amountMinor / 100).toFixed(2) : 'MONTANT';
    await tg('sendMessage', {
      chat_id: msg.chat.id,
      message_thread_id: msg.message_thread_id,
      text:
        `💳 <b>Confirmer le paiement de #${shortRef(r.id)}</b>\n` +
        'Vérifiez d’abord que le paiement est réellement reçu (compte, wallet ou banque), puis envoyez, en corrigeant le montant et la référence :\n' +
        `<code>/paiement ${shortRef(r.id)} ${amount} ${expected?.currency ?? 'USD'} ${method} REFERENCE</code>` +
        (expected
          ? `\nPrix du site : ${escapeHtml(formatAmount(expected.amountMinor, expected.currency))}`
          : '\nRemplacez MONTANT par le montant reçu (positif, ex. 69.00).') +
        '\nRemplacez REFERENCE par la référence de la transaction. Une seule ligne.',
      parse_mode: 'HTML',
      reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
    });
    return answer('Envoyez la commande /paiement (admin)');
  }
  // Prelaunch guard (A6 / B11): an action that would e-mail the customer is refused before any change.
  if (!areCustomerEmailsEnabled() && EMAIL_ACTIONS.includes(c.action)) {
    const current = await call<CardData>('ops_card_get', { p_request: c.requestId });
    if (!current || (actionSendsCustomerEmail(c.action, current.request.kind) && !isInternalTestRecord(current.request))) {
      if (current) await editCard(msg.chat.id, msg.message_id, current, settings);
      return answer(current ? PRELAUNCH_REFUSED : dbDown ? DB_DOWN : PRELAUNCH_REFUSED, true);
    }
  }
  const res = await call<{ ok: boolean; code?: string; card?: CardData }>('ops_apply', {
    p_request: c.requestId,
    p_version: c.version,
    p_action: c.action,
    p_actor: q.from.id,
    p_actor_name: displayName(q.from),
    p_reason: null,
  });
  if (!res) return answer('Erreur, réessayez', true);
  if (res.card) await editCard(msg.chat.id, msg.message_id, res.card, settings);
  // « Valider » (order paid and activated by hand) sends the « subscription active » e-mail with the amount paid.
  let mail = '';
  if (res.ok && res.card && c.action === 'validate' && res.card.request.kind === 'launch_waitlist') {
    mail = await sendConversionEmail(res.card);
  }
  // « Essai en cours » (trial requests) sends the « trial started » e-mail — once per request.
  if (res.ok && res.card && c.action === 'start_trial' && res.card.request.kind === 'trial_request') {
    mail = await sendTrialStartedEmail(res.card);
  }
  const code = res.code === 'admin_only' && c.action !== 'undo' ? 'forbidden_admin' : (res.code ?? '');
  const toast = res.ok ? `✅ Fait${mail}` : (RESULT_TOAST[code] ?? 'Action impossible');
  await answer(toast, !res.ok && res.code !== 'stale');

  if (res.ok && res.card) await journal(settings, res.card.request.id, displayName(q.from), c.action, res.card);
}

/** Silent one-line journal in the "alertes" topic for every successful action. */
async function journal(settings: Settings, requestId: string, actor: string, action: string, card: CardData): Promise<void> {
  if (typeof settings.chat_id !== 'number' || typeof settings.thread_alertes !== 'number') return;
  await tg('sendMessage', {
    chat_id: settings.chat_id,
    message_thread_id: settings.thread_alertes,
    text: `#${shortRef(requestId)} · ${escapeHtml(actor)} · ${ACTION_JOURNAL[action] ?? action} → <b>${statusLabel(card.card.status, card.request.kind)}</b>`,
    parse_mode: 'HTML',
    disable_notification: true,
  });
}

/** Price of the order's plan in the site's price table (for comparison only — never recorded as paid). */
async function expectedPrice(card: CardData): Promise<{ amountMinor: number; currency: string } | null> {
  const r = card.request;
  if (!isTier(r.tier) || !isTerm(r.term) || !isStreamCount(r.streams)) return null;
  try {
    const q = computeQuote((await getPriceTable()).table, { tier: r.tier, term: r.term, streams: r.streams });
    return { amountMinor: q.amountMinor, currency: q.currency };
  } catch {
    return null;
  }
}

/**
 * « Converti » = payment received and subscription activated: e-mail « Your subscription is now active »
 * with an order number given once per request (an undo + new « Converti » does not send it again)
 * and the amount when the plan is known. Returns the suffix of the toast.
 */
async function sendTrialStartedEmail(card: CardData): Promise<string> {
  // Not again if the trial was already started before (undo + new click).
  if (card.events.filter((e) => e.action === 'start_trial').length > 1) return ' · e-mail « essai activé » déjà envoyé';
  const r = card.request;
  const sent = await sendCustomerEmail('trial_started', recipientOf(r), { name: r.name, phone: r.phone, trialDuration: siteConfig.trialDuration, internalTest: isInternalTestRecord(r) });
  return mailSuffix(sent, ' · 📧 e-mail « essai activé » envoyé');
}

async function sendConversionEmail(card: CardData): Promise<string> {
  const r = card.request;
  const inv = await call<{ ok: boolean; number?: string; issued_at?: string; new?: boolean }>('ops_invoice', { p_request: r.id });
  if (!inv?.ok || !inv.number || !inv.issued_at) return ' · ⚠️ n° de commande non créé, e-mail non envoyé';
  if (!inv.new) return ` · confirmation ${inv.number} déjà envoyée`;
  const invoice: InvoiceData = { number: inv.number, issuedAt: inv.issued_at };
  if (card.payment) {
    // Manual payment record confirmed by an administrator: the amount actually received (C3).
    invoice.amountMinor = card.payment.amount_minor;
    invoice.currency = card.payment.currency;
    invoice.amountIsPaid = true;
  } else if (isTier(r.tier) && isTerm(r.term) && isStreamCount(r.streams)) {
    try {
      const { table } = await getPriceTable();
      const q = computeQuote(table, { tier: r.tier, term: r.term, streams: r.streams });
      invoice.amountMinor = q.amountMinor;
      invoice.currency = q.currency;
    } catch {
      // Price not found: the e-mail is sent without the amount.
    }
  }
  const sent = await sendCustomerEmail('request_confirmed', recipientOf(r), {
    name: r.name, email: r.email, phone: r.phone, tier: r.tier, term: r.term, streams: r.streams, invoice,
    internalTest: isInternalTestRecord(r),
  });
  return mailSuffix(sent, ` · 📧 confirmation ${inv.number} envoyée au client`);
}

export async function handleUpdate(update: TgUpdate): Promise<void> {
  if (update.callback_query) {
    await handleCallback(update.callback_query);
    return;
  }
  const m = update.message;
  if (m?.text?.startsWith('/')) await handleCommand(m);
}
