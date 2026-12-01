import { describe, expect, it } from 'vitest';
import {
  availableActions,
  confirmKeyboard,
  decodeCallback,
  encodeCallback,
  needsConfirmation,
  renderCard,
  undoableEvent,
  type CardData,
} from '@/lib/telegram/cards';

const ID = '2a6f0c1e-3b4d-4e5f-8a9b-0c1d2e3f4a5b';
const base = (status: string, events: CardData['events'] = []): CardData => ({
  request: {
    id: ID, kind: 'trial_request', name: 'Alex <b>Martin</b>', email: 'alex@example.test', phone: '+14155550123',
    market: 'US', subject: null, message: null, tier: null, term: null, streams: null, device: null, marketing: false,
    created_at: '2026-11-14T18:00:00Z',
  },
  card: { flow: 'lead', status, version: 3, chat_id: -100123, thread_id: 7, message_id: 42 },
  events,
});
const ev = (id: number, action: CardData['events'][number]['action'], from: string | null, to: string, minutesAgo: number, undone = false) => ({
  id, action, from_status: from, to_status: to, actor_name: 'Sara', reason: null, undoes: null,
  created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(), undone,
});

describe('callback data', () => {
  it('round-trips and stays within Telegram’s 64-byte limit', () => {
    for (const action of ['convert', 'confirm_payment', 'start_trial', 'end_trial', 'validate'] as const) {
      const raw = encodeCallback({ op: 'a', requestId: ID, version: 123456, action, ts: 1_800_000_000 });
      expect(raw.length, action).toBeLessThanOrEqual(64);
      expect(decodeCallback(raw)).toEqual({ op: 'a', requestId: ID, version: 123456, action, ts: 1_800_000_000 });
    }
  });
  it('rejects forged or malformed data', () => {
    expect(decodeCallback('a:xyz:1:contact')).toBeNull();
    expect(decodeCallback(`a:${ID.replace(/-/g, '')}:1:delete_everything`)).toBeNull();
    expect(decodeCallback(`z:${ID.replace(/-/g, '')}:1:contact`)).toBeNull();
  });
});

describe('state machine on the card', () => {
  it('offers the right buttons per status — trials: New → Contacted → Trial in progress → Trial completed → Converted', () => {
    expect(availableActions(base('new'))).toEqual(['contact', 'start_trial', 'lose']);
    expect(availableActions(base('contacted', [ev(2, 'contact', 'new', 'contacted', 1)]))).toEqual(['start_trial', 'lose', 'undo']);
    expect(availableActions(base('trial_active'))).toEqual(['end_trial', 'convert', 'lose']);
    expect(availableActions(base('trial_done'))).toEqual(['convert', 'lose']);
    expect(availableActions(base('converted'))).toEqual([]);
    expect(availableActions(base('lost'))).toEqual(['reopen']);
  });
  it('orders: New → Contacted → Payment confirmed → Validated; never validated before the payment', () => {
    const order = (status: string) => {
      const d = base(status);
      d.request = { ...d.request, kind: 'launch_waitlist' };
      return d;
    };
    expect(availableActions(order('new'))).toEqual(['contact', 'confirm_payment', 'lose']);
    expect(availableActions(order('contacted'))).toEqual(['confirm_payment', 'lose']);
    expect(availableActions(order('paid'))).toEqual(['validate']);
    expect(availableActions(order('validated'))).toEqual([]);
    for (const st of ['new', 'contacted']) expect(availableActions(order(st))).not.toContain('validate');
  });
  it('only the latest, not-yet-undone action can be undone', () => {
    expect(undoableEvent(base('contacted', [ev(2, 'contact', 'new', 'contacted', 1)]))?.id).toBe(2);
    expect(undoableEvent(base('new', [ev(2, 'contact', 'new', 'contacted', 2, true), ev(3, 'undo', 'contacted', 'new', 1)]))).toBeNull();
  });
  it('asks for confirmation on heavy actions and late undos only', () => {
    const now = Date.now();
    expect(needsConfirmation('contact', null, now)).toBe(false);
    expect(needsConfirmation('lose', null, now)).toBe(true);
    expect(needsConfirmation('validate', null, now)).toBe(true);
    expect(needsConfirmation('undo', now - 60_000, now)).toBe(false);
    expect(needsConfirmation('undo', now - 11 * 60_000, now)).toBe(true);
  });
});

describe('rendering', () => {
  it('escapes customer input and shows the history', () => {
    const view = renderCard(base('contacted', [ev(1, 'create', null, 'new', 5), ev(2, 'contact', 'new', 'contacted', 1)]), 'Europe/London');
    expect(view.text).toContain('Alex &lt;b&gt;Martin&lt;/b&gt;');
    expect(view.text).not.toContain('<b>Martin</b>');
    expect(view.text).toContain('Contacté — Sara');
    expect(view.reply_markup.inline_keyboard.flat().map((b) => b.text)).toContain('↩️ Annuler la dernière action');
  });
  it('shows the exact country (flag + name) and the precise device', () => {
    const d = base('new');
    d.request = { ...d.request, kind: 'launch_waitlist', market: null, country: 'MA', device: 'streaming_device', device_detail: 'fire_tv' };
    const { text } = renderCard(d, 'Africa/Casablanca');
    expect(text).toContain('🌍 Pays : 🇲🇦 Morocco');
    expect(text).toContain('📺 Appareil : Fire TV');
    expect(text).not.toContain('Région');
  });
  it('mentions marketing consent only when the customer opted in', () => {
    expect(renderCard(base('new'), 'UTC').text).not.toContain('📣');
    const d = base('new');
    d.request = { ...d.request, kind: 'launch_waitlist', marketing: true };
    expect(renderCard(d, 'UTC').text).toContain('📣 Accepte de recevoir nos offres');
  });
  it('trial requests: « Contacté » then « Essai en cours » (button, status, history)', () => {
    const fresh = renderCard(base('new'), 'UTC');
    const labels = fresh.reply_markup.inline_keyboard.flat().map((b) => b.text);
    expect(labels).toContain('📞 Contacté');
    expect(labels).toContain('🎁 Essai en cours');
    const started = renderCard(base('trial_active', [ev(1, 'start_trial', 'contacted', 'trial_active', 1)]), 'UTC');
    expect(started.text).toContain('Statut : <b>🎁 Essai en cours</b>');
    expect(started.text).toContain('Essai démarré — Sara');
  });
  it('shows the chosen payment method, the recorded payment and a WhatsApp link (never card data)', () => {
    const d = base('paid');
    d.request = { ...d.request, kind: 'launch_waitlist', payment_method: 'binance_usdt' };
    d.payment = { amount_minor: 4900, currency: 'USDT', method: 'binance_usdt', reference: 'BN<1>', recorded_by: 'Omar', at: '2026-12-01T10:00:00Z' };
    const view = renderCard(d, 'UTC');
    expect(view.text).toContain('💳 Moyen de paiement choisi : Binance Pay / USDT');
    expect(view.text).toContain('✅ Paiement reçu : <b>49,00 USDT</b> · Binance Pay / USDT · réf. <code>BN&lt;1&gt;</code> · Omar');
    expect(view.text).toContain('Statut : <b>💳 Paiement confirmé</b>');
    const buttons = view.reply_markup.inline_keyboard.flat();
    expect(buttons).toContainEqual({ text: '💬 Écrire sur WhatsApp', url: 'https://wa.me/14155550123' });
    expect(buttons.map((b) => b.text)).toContain('✅ Valider (accès livré)');
  });
  it('confirmation keyboard carries a timestamp and a cancel button', () => {
    const k = confirmKeyboard({ op: 'q', requestId: ID, version: 3, action: 'lose' }, 1_800_000_000);
    const [yes, no] = k.inline_keyboard[0]!;
    expect(decodeCallback((yes as { callback_data: string }).callback_data)).toMatchObject({ op: 'a', ts: 1_800_000_000, action: 'lose' });
    expect(decodeCallback((no as { callback_data: string }).callback_data)).toMatchObject({ op: 'x' });
  });
});
