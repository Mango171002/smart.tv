import countries from '@/config/countries.json';
import { PAYMENT_METHOD_OPS_LABEL, isPaymentMethod } from '@/config/payments';

/**
 * Live "cards" of the SYGMA Operations Bot: one Telegram message per request, edited in place.
 * Pure functions (no I/O) so they can be unit-tested.
 */

export type Flow = 'lead' | 'support';
export type Action =
  | 'contact' | 'convert' | 'lose' | 'reopen' | 'answer' | 'close' | 'undo'
  | 'confirm_payment' | 'validate' | 'start_trial' | 'end_trial';

export interface CardEvent {
  id: number;
  action: 'create' | Action;
  from_status: string | null;
  to_status: string;
  actor_name: string | null;
  reason: string | null;
  undoes: number | null;
  created_at: string;
  undone: boolean;
}

export interface CardData {
  request: {
    id: string;
    kind: 'launch_waitlist' | 'trial_request' | 'support';
    name: string | null;
    email: string;
    phone: string | null;
    market: string | null;
    country?: string | null;
    subject: string | null;
    message: string | null;
    tier: string | null;
    term: string | null;
    streams: number | null;
    device: string | null;
    device_detail?: string | null;
    /** Payment method chosen on the order form (manual payment). */
    payment_method?: string | null;
    /** Internal test record (bot /test or a colleague in tester mode) — set by the database. */
    internal_test?: boolean;
    marketing: boolean | null;
    created_at: string;
  };
  card: { flow: Flow; status: string; version: number; chat_id: number | null; thread_id: number | null; message_id: number | null };
  /** Payment confirmed by an administrator and not voided (manual payment record). */
  payment?: { amount_minor: number; currency: string; method: string; reference: string; recorded_by: string; at: string } | null;
  events: CardEvent[];
}

export type InlineButton = { text: string; callback_data: string } | { text: string; url: string };

/** Undo without confirmation during this window (the database enforces the same rule). */
export const UNDO_WINDOW_MS = 10 * 60_000;
/** A confirmation button expires after this delay. */
export const CONFIRM_TTL_S = 60;

export const STATUS_LABEL: Record<string, string> = {
  new: '🟡 Nouvelle',
  contacted: '🔵 Contacté',
  paid: '💳 Paiement confirmé',
  validated: '🟢 Validée',
  trial_active: '🎁 Essai en cours',
  trial_done: '⏱ Essai terminé',
  converted: '🟢 Converti',
  lost: '⚪ Sans suite',
  open: '🟡 Ouvert',
  answered: '🔵 Répondu',
  closed: '🟢 Clôturé',
};

const ACTION_LABEL: Record<CardEvent['action'], string> = {
  create: 'Créée depuis le site',
  contact: 'Contacté',
  convert: 'Converti',
  lose: 'Sans suite',
  reopen: 'Rouverte',
  answer: 'Répondu',
  close: 'Clôturé',
  undo: 'Annulation',
  confirm_payment: 'Paiement confirmé',
  validate: 'Validée (accès livré)',
  start_trial: 'Essai démarré',
  end_trial: 'Essai terminé',
};

const BUTTON_LABEL: Record<Action, string> = {
  contact: '📞 Contacté',
  convert: '🎉 Converti (paiement reçu)',
  lose: '✖️ Sans suite',
  reopen: '🔁 Rouvrir',
  answer: '💬 Répondu',
  close: '✅ Clôturer',
  undo: '↩️ Annuler la dernière action',
  confirm_payment: '💳 Paiement reçu',
  validate: '✅ Valider (accès livré)',
  start_trial: '🎁 Essai en cours',
  end_trial: '⏱ Essai terminé',
};

/** Actions that need the payment details (amount, currency, method, reference): the bot asks for /paiement. */
export const PAYMENT_ACTIONS: readonly Action[] = ['confirm_payment', 'convert'];

/**
 * Internal test record created by /test (name « TEST INTERNE », undeliverable ops-test-…@example.test address).
 * Same definition as private.is_internal_test() in the database (which also checks the reserved consent version).
 */
export function isInternalTestRecord(r: { name: string | null; email: string; internal_test?: boolean }): boolean {
  return r.internal_test === true || (r.name === 'TEST INTERNE' && /^ops-test-[0-9]+@example\.test$/.test(r.email));
}

/** First line of every test card, kept through every status change. */
export const TEST_BANNER = '🧪 <b>TEST INTERNE</b> — aucun client réel, aucun paiement réel';

/** Status label of a card. */
export function statusLabel(status: string, kind?: string | null): string {
  if (kind === 'support' && status === 'new') return STATUS_LABEL.open!;
  return STATUS_LABEL[status] ?? status;
}

/** Amount in minor units, French formatting, with the currency code (USDT included). */
export function formatAmount(minor: number, currency: string): string {
  return `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100)} ${currency}`;
}

/** Click-to-chat link of a WhatsApp number in E.164 (+447…) — the team writes to the customer from its own phone. */
export function whatsappLink(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/[^\d]/g, '');
  return /^[1-9]\d{6,14}$/.test(digits) ? `https://wa.me/${digits}` : null;
}

const KIND_TITLE: Record<CardData['request']['kind'], string> = {
  launch_waitlist: '🛒 Nouvelle commande',
  trial_request: '🎁 Demande d’essai',
  support: '🛟 Ticket support',
};

const TIER_NAME: Record<string, string> = { starter: 'Starter', plus: 'Plus', ultra: 'Ultra+', max: 'Ultra Max' };
const TERM_NAME: Record<string, string> = { '12m': '12 mois', '24m': '24 mois', '36m': '36 mois', lifetime: 'à vie' };
const DEVICE_NAME: Record<string, string> = {
  smart_tv: 'Smart TV',
  streaming_device: 'Box / clé TV',
  mobile: 'Mobile / tablette',
  computer: 'Ordinateur',
  android_tv: 'Android TV / Google TV',
  fire_tv: 'Fire TV',
  apple_tv: 'Apple TV',
  tv_box: 'Autre box ou clé TV',
  android_mobile: 'Téléphone / tablette Android',
  ios_mobile: 'iPhone / iPad',
  browser: 'Navigateur web',
};

const COUNTRY_NAME = new Map(countries.map((c) => [c.code, c.name]));
const flag = (code: string) => String.fromCodePoint(...[...code].map((ch) => 0x1f1a5 + ch.charCodeAt(0)));

/** Actions that ask for a confirmation first (heavy or hard to explain to a customer). */
export function needsConfirmation(action: Action, lastEventAt: number | null, now: number): boolean {
  if (action === 'lose' || action === 'reopen' || action === 'validate') return true;
  if (action === 'undo') return lastEventAt !== null && now - lastEventAt > UNDO_WINDOW_MS;
  return false;
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function shortRef(id: string): string {
  return id.replace(/-/g, '').slice(0, 6).toUpperCase();
}

/** The latest action that can still be undone (it produced the current status and was not undone). */
export function undoableEvent(data: CardData): CardEvent | null {
  const candidates = [...data.events].sort((a, b) => b.id - a.id).filter((e) => e.action !== 'create' && e.action !== 'undo' && !e.undone);
  const last = candidates[0];
  return last && last.to_status === data.card.status ? last : null;
}

const ORDER_ACTIONS: Record<string, Action[]> = {
  new: ['contact', 'confirm_payment', 'lose'],
  contacted: ['confirm_payment', 'lose'],
  paid: ['validate'],
  lost: ['reopen'],
  converted: ['reopen'],
};
const TRIAL_ACTIONS: Record<string, Action[]> = {
  new: ['contact', 'start_trial', 'lose'],
  contacted: ['start_trial', 'lose'],
  trial_active: ['end_trial', 'convert', 'lose'],
  trial_done: ['convert', 'lose'],
  lost: ['reopen'],
};
const SUPPORT_ACTIONS: Record<string, Action[]> = { open: ['answer', 'close'], answered: ['close'], closed: ['reopen'] };

/**
 * Buttons of a card. Orders: New → Contacted → Payment confirmed → Validated. Trials: New → Contacted → Trial in
 * progress → Trial completed → Converted (with a confirmed payment). The database enforces the same rules and roles.
 */
export function availableActions(data: CardData): Action[] {
  const { flow, status } = data.card;
  const table = flow === 'support' ? SUPPORT_ACTIONS : data.request.kind === 'trial_request' ? TRIAL_ACTIONS : ORDER_ACTIONS;
  const list: Action[] = [...(table[status] ?? [])];
  if (undoableEvent(data)) list.push('undo');
  return list;
}

// Callback data (≤ 64 bytes): "<op>:<id32>:<version>:<action>[:<ts36>]"
//   op = a (apply), q (ask for confirmation), x (cancel the confirmation)
export interface Callback {
  op: 'a' | 'q' | 'x';
  requestId: string;
  version: number;
  action: Action;
  ts?: number;
}

const ACTIONS: Action[] = ['contact', 'convert', 'lose', 'reopen', 'answer', 'close', 'undo', 'confirm_payment', 'validate', 'start_trial', 'end_trial'];

export function encodeCallback(c: Callback): string {
  const id = c.requestId.replace(/-/g, '');
  return [c.op, id, c.version, c.action, c.ts !== undefined ? c.ts.toString(36) : ''].filter((p) => p !== '').join(':');
}

export function decodeCallback(raw: string): Callback | null {
  const parts = raw.split(':');
  if (parts.length < 4 || parts.length > 5) return null;
  const [op, id, ver, action, ts] = parts;
  if (op !== 'a' && op !== 'q' && op !== 'x') return null;
  if (!id || !/^[0-9a-f]{32}$/.test(id)) return null;
  if (!ver || !/^\d{1,6}$/.test(ver)) return null;
  if (!ACTIONS.includes(action as Action)) return null;
  const requestId = `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
  const parsedTs = ts ? parseInt(ts, 36) : undefined;
  if (ts && !Number.isFinite(parsedTs)) return null;
  return { op, requestId, version: Number(ver), action: action as Action, ts: parsedTs };
}

function time(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: tz, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function renderCard(data: CardData, tz: string, now = Date.now()): { text: string; reply_markup: { inline_keyboard: InlineButton[][] } } {
  const r = data.request;
  const lines: string[] = [];
  if (isInternalTestRecord(r)) lines.push(TEST_BANNER, '');
  lines.push(`<b>${KIND_TITLE[r.kind]}</b> · <code>#${shortRef(r.id)}</code>`);
  lines.push(`Statut : <b>${statusLabel(data.card.status, r.kind)}</b>`);
  lines.push('');
  if (r.name) lines.push(`👤 ${escapeHtml(r.name)}`);
  lines.push(`✉️ ${escapeHtml(r.email)}`);
  if (r.phone) lines.push(`📞 ${escapeHtml(r.phone)}`);
  if (r.country) lines.push(`🌍 Pays : ${flag(r.country)} ${escapeHtml(COUNTRY_NAME.get(r.country) ?? r.country)}${r.market ? ` (${escapeHtml(r.market)})` : ''}`);
  else if (r.market) lines.push(`🌍 Région : ${escapeHtml(r.market)}`);
  if (r.tier) {
    const plan = [TIER_NAME[r.tier] ?? r.tier, r.term ? (TERM_NAME[r.term] ?? r.term) : null, r.streams ? `${r.streams} appareil${r.streams > 1 ? 's' : ''}` : null]
      .filter(Boolean)
      .join(' · ');
    lines.push(`📦 Plan : ${escapeHtml(plan)}`);
  }
  const device = r.device_detail ?? r.device;
  if (device) lines.push(`📺 Appareil : ${escapeHtml(DEVICE_NAME[device] ?? device)}`);
  if (r.payment_method) lines.push(`💳 Moyen de paiement choisi : ${escapeHtml(isPaymentMethod(r.payment_method) ? PAYMENT_METHOD_OPS_LABEL[r.payment_method] : r.payment_method)}`);
  const pay = data.payment;
  if (pay) {
    const method = isPaymentMethod(pay.method) ? PAYMENT_METHOD_OPS_LABEL[pay.method] : pay.method;
    lines.push(`✅ Paiement reçu : <b>${escapeHtml(formatAmount(pay.amount_minor, pay.currency))}</b> · ${escapeHtml(method)} · réf. <code>${escapeHtml(pay.reference)}</code> · ${escapeHtml(pay.recorded_by)} · ${time(pay.at, tz)}`);
  }
  // Only shown when the customer opted in (owner request: no « non » line).
  if (r.marketing) lines.push('📣 Accepte de recevoir nos offres');
  if (r.subject) lines.push(`🏷 ${escapeHtml(r.subject)}`);
  if (r.message) {
    const msg = r.message.length > 700 ? `${r.message.slice(0, 700)}…` : r.message;
    lines.push(`💬 ${escapeHtml(msg)}`);
  }

  const history = [...data.events].sort((a, b) => a.id - b.id).slice(-6);
  if (history.length) {
    lines.push('', '<b>Historique</b>');
    for (const e of history) {
      const who = e.actor_name && e.action !== 'create' ? ` — ${escapeHtml(e.actor_name)}` : '';
      const label =
        e.action === 'undo'
          ? `↩️ Annulé (retour à ${statusLabel(e.to_status, r.kind).replace(/^\S+\s/, '')})`
          : ACTION_LABEL[e.action] ?? e.action;
      const reason = e.reason ? ` · <i>${escapeHtml(e.reason)}</i>` : '';
      const struck = e.undone ? `<s>${label}</s>` : label;
      lines.push(`${time(e.created_at, tz)} · ${struck}${who}${reason}`);
    }
  }

  const actions = availableActions(data);
  const undoEvent = undoableEvent(data);
  const lastAt = undoEvent ? Date.parse(undoEvent.created_at) : null;
  const button = (a: Action): InlineButton => ({
    text: BUTTON_LABEL[a],
    callback_data: encodeCallback({
      op: needsConfirmation(a, lastAt, now) ? 'q' : 'a',
      requestId: r.id,
      version: data.card.version,
      action: a,
    }),
  });
  const main = actions.filter((a) => a !== 'undo').map(button);
  const rows: InlineButton[][] = [];
  for (let i = 0; i < main.length; i += 2) rows.push(main.slice(i, i + 2));
  if (actions.includes('undo')) rows.push([button('undo')]);
  const wa = flowIsCustomer(r.kind) ? whatsappLink(r.phone) : null;
  if (wa) rows.push([{ text: '💬 Écrire sur WhatsApp', url: wa }]);
  return { text: lines.join('\n'), reply_markup: { inline_keyboard: rows } };
}

function flowIsCustomer(kind: string): boolean {
  return kind === 'launch_waitlist' || kind === 'trial_request' || kind === 'support';
}

/** Keyboard shown while an action waits for confirmation. */
export function confirmKeyboard(c: Callback, nowSeconds: number): { inline_keyboard: InlineButton[][] } {
  return {
    inline_keyboard: [
      [
        { text: `⚠️ Confirmer : ${BUTTON_LABEL[c.action]}`, callback_data: encodeCallback({ ...c, op: 'a', ts: nowSeconds }) },
        { text: 'Non', callback_data: encodeCallback({ ...c, op: 'x' }) },
      ],
    ],
  };
}

export const RESULT_TOAST: Record<string, string> = {
  ok: '✅ Fait',
  forbidden: '⛔ Non autorisé',
  forbidden_admin: '⛔ Réservé aux admins',
  stale: 'Déjà traité — fiche mise à jour',
  not_allowed: 'Action impossible dans cet état',
  nothing_to_undo: 'Rien à annuler',
  admin_only: 'Après 10 min, seul un admin peut annuler',
  expired: 'Confirmation expirée, recommencez',
  not_found: 'Demande introuvable',
  payment_details_required: 'Envoyez /paiement avec le montant reçu',
  payment_not_confirmed: 'Paiement pas encore confirmé',
  already_validated: 'Commande déjà validée',
  already_confirmed: 'Paiement déjà confirmé',
};
