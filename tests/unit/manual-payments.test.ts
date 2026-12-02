import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardData } from '@/lib/telegram/cards';

/**
 * Manual payment workflow (owner decisions 01/12/2026): the payment of an order is confirmed by an administrator
 * in Telegram with /paiement — amount actually received, currency, method and transaction reference. Never from a
 * button alone, never by a seller, never from the price table. These tests use mocks only: they verify the bot's
 * logic, not a real payment or a real activation.
 */

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.doUnmock('@/lib/supabase/server');
  vi.doUnmock('@/lib/telegram/api');
  vi.doUnmock('@/lib/email/send');
  vi.resetModules();
});

describe('/paiement parsing', () => {
  it('accepts the documented forms and normalises them', async () => {
    const { parsePaymentCommand, parseAmountMinor } = await import('@/lib/telegram/ops');
    expect(parsePaymentCommand(['#A1B2C3', '49.00', 'usd', 'PayPal', '5TY12345AB'])).toEqual({
      ref: 'a1b2c3', amountMinor: 4900, currency: 'USD', method: 'paypal', reference: '5TY12345AB',
    });
    expect(parsePaymentCommand(['a1b2c3', '129,5', 'USDT', 'binance', 'tx', 'hash', '0xabc'])).toMatchObject({
      amountMinor: 12950, currency: 'USDT', method: 'binance_usdt', reference: 'tx hash 0xabc',
    });
    expect(parsePaymentCommand(['a1b2c3', '99', 'EUR', 'virement', 'SEPA-REF-1'])?.method).toBe('bank_transfer');
    expect(parsePaymentCommand(['a1b2c3', '99', 'EUR', 'carte', 'LINK-42'])?.method).toBe('card');
    expect(parseAmountMinor('1 049,00')).toBe(104900);
  });

  it('refuses malformed or removed methods, zero amounts and missing references', async () => {
    const { parsePaymentCommand } = await import('@/lib/telegram/ops');
    expect(parsePaymentCommand(['a1b2c3', '49', 'USD', 'westernunion', 'REF1'])).toBeNull();
    expect(parsePaymentCommand(['a1b2c3', '49', 'USD', 'moneygram', 'REF1'])).toBeNull();
    expect(parsePaymentCommand(['a1b2c3', '0', 'USD', 'paypal', 'REF1'])).toBeNull();
    expect(parsePaymentCommand(['a1b2c3', '-5', 'USD', 'paypal', 'REF1'])).toBeNull();
    expect(parsePaymentCommand(['a1b2c3', '49', 'US', 'paypal', 'REF1'])).toBeNull();
    expect(parsePaymentCommand(['a1b2c3', '49', 'USD', 'paypal'])).toBeNull();
    expect(parsePaymentCommand(['zz', '49', 'USD', 'paypal', 'REF1'])).toBeNull();
  });
});

const RID = '2a6f0c1e-3b4d-4e5f-8a9b-0c1d2e3f4a5b';
const orderCard = (status: string): CardData => ({
  request: {
    id: RID, kind: 'launch_waitlist', name: 'Alex', email: 'alex@example.test', phone: '+14155550123', market: 'US', subject: null,
    message: null, tier: 'plus', term: '12m', streams: 1, device: null, marketing: false, payment_method: 'paypal', created_at: '2026-12-01T10:00:00Z',
  },
  card: { flow: 'lead', status, version: 4, chat_id: -100123, thread_id: 7, message_id: 42 },
  events: [],
});

async function harness(role: 'admin' | 'seller') {
  const rpc = vi.fn(async (fn: string, args?: Record<string, unknown>) => {
    if (fn === 'ops_actor_role') return { data: role, error: null };
    if (fn === 'ops_get_settings') return { data: { chat_id: -100123 }, error: null };
    if (fn === 'ops_find_by_ref') return { data: { ok: true, id: RID }, error: null };
    if (fn === 'ops_card_get') return { data: orderCard('contacted'), error: null };
    if (fn === 'ops_confirm_payment') {
      const paid = orderCard('paid');
      paid.payment = { amount_minor: args!.p_amount_minor as number, currency: args!.p_currency as string, method: args!.p_method as string, reference: args!.p_reference as string, recorded_by: 'Omar', at: '2026-12-01T11:00:00Z' };
      return { data: { ok: true, card: paid }, error: null };
    }
    return { data: null, error: null };
  });
  const tg = vi.fn(async () => ({ message_id: 1 }));
  const send = vi.fn(async () => 'sent');
  vi.doMock('@/lib/supabase/server', () => ({ getServiceSupabase: () => ({ rpc }), getPublicSupabase: () => null }));
  vi.doMock('@/lib/telegram/api', () => ({ tg }));
  vi.doMock('@/lib/email/send', () => ({ sendCustomerEmail: send }));
  const { handleUpdate } = await import('@/lib/telegram/ops');
  const command = (text: string) =>
    handleUpdate({ update_id: 1, message: { message_id: 9, chat: { id: -100123, type: 'supergroup' }, from: { id: 222, first_name: 'Omar' }, text } });
  const replies = () => tg.mock.calls.filter((c) => (c as unknown[])[0] === 'sendMessage').map((c) => ((c as unknown[])[1] as { text: string }).text);
  return { rpc, tg, send, command, replies };
}

describe('/paiement in Telegram', () => {
  it('a seller cannot confirm a payment', async () => {
    const h = await harness('seller');
    await h.command('/paiement 2a6f0c 49.00 USD paypal 5TY12345AB');
    expect(h.rpc).not.toHaveBeenCalledWith('ops_confirm_payment', expect.anything());
    expect(h.replies()[0]).toContain('Réservé aux admins');
  });

  it('an admin records amount, currency, method, reference and identity; the order becomes « Payment confirmed », no e-mail yet', async () => {
    const h = await harness('admin');
    await h.command('/paiement 2a6f0c 49.00 USD paypal 5TY12345AB');
    expect(h.rpc).toHaveBeenCalledWith('ops_confirm_payment', {
      p_request: RID, p_actor: 222, p_actor_name: 'Omar', p_amount_minor: 4900, p_currency: 'USD', p_method: 'paypal', p_reference: '5TY12345AB',
    });
    expect(h.send).not.toHaveBeenCalled();
    const text = h.replies().join('\n');
    expect(text).toContain('paiement de <b>49,00 USD</b> (PayPal) confirmé');
    expect(text).toContain('panel revendeur');
    // The card is redrawn in place with the recorded payment.
    expect(h.tg).toHaveBeenCalledWith('editMessageText', expect.objectContaining({ chat_id: -100123, message_id: 42 }));
  });

  it('a malformed command changes nothing and shows the usage', async () => {
    const h = await harness('admin');
    await h.command('/paiement 2a6f0c 49 USD moneygram REF');
    expect(h.rpc).not.toHaveBeenCalledWith('ops_confirm_payment', expect.anything());
    expect(h.replies()[0]).toContain('Utilisation');
  });
});

describe('/test — internal test records for the real bot (owner request 02/12/2026)', () => {
  it('admin only; creates a TEST INTERNE record and posts its card in the current chat, never a customer', async () => {
    const rpc = vi.fn(async (fn: string) => {
      if (fn === 'ops_actor_role') return { data: 'admin', error: null };
      if (fn === 'ops_get_settings') return { data: { chat_id: -100123 }, error: null };
      if (fn === 'ops_test_request') return { data: { ok: true, id: RID }, error: null };
      if (fn === 'ops_card_open') {
        const c = orderCard('new');
        return { data: { ...c, request: { ...c.request, name: 'TEST INTERNE', email: 'ops-test-20261202120000001@example.test' }, card: { ...c.card, message_id: null, chat_id: null } }, error: null };
      }
      return { data: null, error: null };
    });
    const tg = vi.fn(async () => ({ message_id: 77 }));
    vi.doMock('@/lib/supabase/server', () => ({ getServiceSupabase: () => ({ rpc }), getPublicSupabase: () => null }));
    vi.doMock('@/lib/telegram/api', () => ({ tg }));
    vi.doMock('@/lib/email/send', () => ({ sendCustomerEmail: vi.fn() }));
    const { handleUpdate } = await import('@/lib/telegram/ops');
    await handleUpdate({ update_id: 1, message: { message_id: 9, message_thread_id: 5, is_topic_message: true, chat: { id: -100555, type: 'supergroup' }, from: { id: 222, first_name: 'Omar' }, text: '/test commande' } });
    expect(rpc).toHaveBeenCalledWith('ops_test_request', { p_actor: 222, p_kind: 'launch_waitlist' });
    const sent = tg.mock.calls.find((c) => (c as unknown[])[0] === 'sendMessage') as unknown[];
    expect(sent[1]).toMatchObject({ chat_id: -100555, message_thread_id: 5 });
    expect((sent[1] as { text: string }).text).toMatch(/^🧪 <b>TEST INTERNE<\/b>/);
    expect(rpc).toHaveBeenCalledWith('ops_card_attach', { p_request: RID, p_chat: -100555, p_thread: 5, p_message: 77 });
  });

  it('recognises only the records it creates, and the sender never e-mails the reserved test domain', async () => {
    const { isInternalTestRecord } = await import('@/lib/telegram/ops');
    expect(isInternalTestRecord({ name: 'TEST INTERNE', email: 'ops-test-20261202101500123@example.test' })).toBe(true);
    expect(isInternalTestRecord({ name: 'TEST INTERNE', email: 'real.customer@gmail.com' })).toBe(false);
    expect(isInternalTestRecord({ name: 'Alex', email: 'ops-test-1@example.test' })).toBe(false);
    vi.stubEnv('FEATURE_CONTACT_FORM', 'true');
    vi.stubEnv('SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'k');
    vi.stubEnv('BREVO_API_KEY', 'test');
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const { sendCustomerEmail } = await vi.importActual<typeof import('@/lib/email/send')>('@/lib/email/send');
    expect(await sendCustomerEmail('trial_started', 'ops-test-1@example.test', {})).toBe('not_configured');
    expect(f).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});


describe('final corrections (owner, 02/12/2026)', () => {
  const testCard = (status: string, kind: 'launch_waitlist' | 'trial_request' = 'launch_waitlist'): CardData => {
    const c = orderCard(status);
    return { ...c, request: { ...c.request, kind, name: 'TEST INTERNE', email: 'ops-test-20261202120000001@example.test', ...(kind === 'trial_request' ? { tier: null, term: null, streams: null, payment_method: null } : {}) } };
  };

  it('1. the TEST INTERNE banner stays on the card through every status', async () => {
    const { renderCard, TEST_BANNER } = await import('@/lib/telegram/cards');
    for (const st of ['new', 'contacted', 'paid', 'validated']) expect(renderCard(testCard(st), 'UTC').text.startsWith(TEST_BANNER), st).toBe(true);
    for (const st of ['contacted', 'trial_active', 'trial_done', 'converted']) expect(renderCard(testCard(st, 'trial_request'), 'UTC').text.startsWith(TEST_BANNER), st).toBe(true);
    expect(renderCard(orderCard('paid'), 'UTC').text).not.toContain('TEST INTERNE');
  });

  it('3. a multi-line /paiement records nothing; the prompt placeholders are refused', async () => {
    const h = await harness('admin');
    await h.command('/paiement 2a6f0c 69.00 USD paypal TEST-INTERNAL-0002\nCopier la commande');
    expect(h.rpc).not.toHaveBeenCalledWith('ops_confirm_payment', expect.anything());
    expect(h.replies()[0]).toContain('plusieurs lignes');
    const { parsePaymentCommand } = await import('@/lib/telegram/ops');
    expect(parsePaymentCommand(['2a6f0c', '69.00', 'USD', 'paypal', 'REFERENCE'])).toBeNull();
    expect(parsePaymentCommand(['2a6f0c', 'MONTANT', 'USD', 'paypal', 'TX-1'])).toBeNull();
  });

  it('4. a trial conversion prompt shows a MONTANT placeholder, never 0.00', async () => {
    const rpc = vi.fn(async (fn: string) => {
      if (fn === 'ops_actor_role') return { data: 'admin', error: null };
      if (fn === 'ops_get_settings') return { data: { chat_id: -100123 }, error: null };
      if (fn === 'ops_card_get') return { data: testCard('trial_done', 'trial_request'), error: null };
      return { data: null, error: null };
    });
    const tg = vi.fn(async () => ({ message_id: 1 }));
    vi.doMock('@/lib/supabase/server', () => ({ getServiceSupabase: () => ({ rpc }), getPublicSupabase: () => null }));
    vi.doMock('@/lib/telegram/api', () => ({ tg }));
    vi.doMock('@/lib/email/send', () => ({ sendCustomerEmail: vi.fn() }));
    const { handleUpdate } = await import('@/lib/telegram/ops');
    const { encodeCallback } = await import('@/lib/telegram/cards');
    await handleUpdate({ update_id: 1, callback_query: { id: 'cb', from: { id: 222, first_name: 'Omar' }, data: encodeCallback({ op: 'a', requestId: RID, version: 4, action: 'convert' }), message: { message_id: 42, chat: { id: -100123, type: 'supergroup' } } } });
    const text = (tg.mock.calls.find((c) => (c as unknown[])[0] === 'sendMessage') as unknown[])[1] as { text: string };
    expect(text.text).toContain('MONTANT');
    expect(text.text).not.toMatch(/\b0\.00\b/);
  });

  it('5. test e-mails are labelled [TEST INTERNAL] and reach only support@sygmatv.com', async () => {
    const { renderEmail } = await import('@/lib/email/templates');
    const m = renderEmail('request_confirmed', { internalTest: true, tier: 'plus', term: '12m', streams: 1 });
    expect(m.subject).toMatch(/^\[TEST INTERNAL\] /);
    expect(m.text).toContain('TEST INTERNAL — internal test e-mail');
    expect(m.html).toContain('TEST INTERNAL — internal test e-mail');
    expect(renderEmail('request_confirmed', {}).subject).not.toContain('TEST');
    vi.stubEnv('FEATURE_CONTACT_FORM', 'true');
    vi.stubEnv('SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'k');
    vi.stubEnv('BREVO_API_KEY', 'test');
    const f = vi.fn(async () => new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', f);
    const { sendCustomerEmail } = await vi.importActual<typeof import('@/lib/email/send')>('@/lib/email/send');
    expect(await sendCustomerEmail('request_confirmed', 'real.customer@gmail.com', { internalTest: true })).toBe('not_configured');
    expect(f).not.toHaveBeenCalled();
    expect(await sendCustomerEmail('request_confirmed', 'support@sygmatv.com', { internalTest: true })).toBe('sent');
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body).subject).toMatch(/^\[TEST INTERNAL\] /);
    vi.unstubAllGlobals();
  });

  it('6. /stats shows business figures without tests, payments = orders + converted trials, tests apart', async () => {
    const rpc = vi.fn(async (fn: string) => {
      if (fn === 'ops_actor_role') return { data: 'admin', error: null };
      if (fn === 'ops_get_settings') return { data: {}, error: null };
      if (fn === 'ops_stats') return { data: { waitlist: 0, trials: 0, support: 0, contacted: 0, paid: 0, validated: 0, converted: 0, payments: 0, pending: 15, tests: 2 }, error: null };
      return { data: null, error: null };
    });
    const tg = vi.fn(async () => ({ message_id: 1 }));
    vi.doMock('@/lib/supabase/server', () => ({ getServiceSupabase: () => ({ rpc }), getPublicSupabase: () => null }));
    vi.doMock('@/lib/telegram/api', () => ({ tg }));
    vi.doMock('@/lib/email/send', () => ({ sendCustomerEmail: vi.fn() }));
    const { handleUpdate } = await import('@/lib/telegram/ops');
    await handleUpdate({ update_id: 1, message: { message_id: 1, chat: { id: -100123, type: 'supergroup' }, from: { id: 222, first_name: 'Omar' }, text: '/stats' } });
    const text = ((tg.mock.calls[0] as unknown[])[1] as { text: string }).text;
    expect(text).toContain('(hors tests)');
    expect(text).toContain('💰 Paiements confirmés (commandes + essais) : 0');
    expect(text).toContain('🧪 Fiches de test (exclues) : 2');
  });
});
