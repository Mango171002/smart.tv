import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CardData } from '@/lib/telegram/cards';

/**
 * Controlled operational test of the SYGMA Operations Bot (owner request 02/12/2026).
 *
 * Runs the REAL bot code (src/lib/telegram/ops.ts, cards.ts) and the REAL order / trial endpoint
 * (src/app/api/contact/route.ts) against the REAL database functions — every migration of supabase/migrations applied
 * to a throw-away local PostgreSQL database (`npm run test:ops`, needs a local PostgreSQL like `npm run db:test`).
 *
 * Nothing leaves the machine: Telegram Bot API calls and customer e-mails are captured, never sent; every record is
 * an internal test record (TEST names, @example.test addresses, +1 555 numbers). No real payment, no real subscriber
 * access. The launch gate and the authorized payment methods are opened ONLY inside this test (module mocks), never in
 * the product configuration.
 */

const DB = process.env.OPS_IT_DB ?? 'sygma_ops_it';
const ROOT = new URL('../../supabase/', import.meta.url).pathname;
const asPostgres = process.getuid?.() === 0;

function psql(sql: string): string {
  const cmd = `psql -X -q -t -A -v ON_ERROR_STOP=1 -d ${DB}`;
  const input = `\\set VERBOSITY verbose\n${sql}\n`;
  return asPostgres
    ? execFileSync('su', ['postgres', '-c', cmd], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
    : execFileSync('bash', ['-c', cmd], { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}
function sh(cmd: string) {
  return asPostgres ? execFileSync('su', ['postgres', '-c', cmd], { stdio: 'pipe' }) : execFileSync('bash', ['-c', cmd], { stdio: 'pipe' });
}
const lit = (v: unknown): string =>
  v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v)
    : typeof v === 'object' ? `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb` : `'${String(v).replace(/'/g, "''")}'`;
const sqlError = (e: unknown) => {
  const msg = String((e as { stderr?: string }).stderr ?? e);
  return { code: /ERROR:\s+([0-9A-Z]{5}):/.exec(msg)?.[1] ?? 'XX000', message: msg.split('\n')[0] ?? msg };
};

const VOID_FNS = new Set(['ops_card_attach', 'ops_trial_followup_release', 'ops_review_release']);
/** PostgREST-like client for the service role: rpc(fn, args) → select public.fn(named args). */
const serviceClient = {
  rpc: async (fn: string, args: Record<string, unknown> = {}) => {
    const call = `public.${fn}(${Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(', ')})`;
    try {
      if (VOID_FNS.has(fn)) {
        psql(`set role service_role; select ${call};`);
        return { data: null, error: null };
      }
      const out = psql(`set role service_role; select coalesce(to_jsonb(${call}), 'null'::jsonb);`).trim();
      return { data: JSON.parse(out), error: null };
    } catch (e) {
      return { data: null, error: sqlError(e) };
    }
  },
};
/** PostgREST-like client for the publishable key (role anon): insert only, like the website. */
const publicClient = {
  from: (table: string) => ({
    insert: async (row: Record<string, unknown>) => {
      const cols = Object.keys(row);
      try {
        psql(`set role anon; insert into public.${table} (${cols.join(', ')}) values (${cols.map((c) => lit(row[c])).join(', ')});`);
        return { error: null };
      } catch (e) {
        return { error: sqlError(e) };
      }
    },
    // Price table: not served by this harness → the site falls back to its static table (same values).
    select: () => ({ eq: () => ({ abortSignal: async () => ({ data: null, error: { message: 'harness: no select' } }) }) }),
  }),
};

// ------------------------------------------------------------------ captured outside world
type TgCall = { method: string; body: Record<string, unknown> };
const tgCalls: TgCall[] = [];
let nextMessageId = 100;
const emails: Array<{ kind: string; to: string; data: Record<string, unknown> }> = [];
const pendingAfter: Promise<unknown>[] = [];

vi.mock('@/lib/telegram/api', () => ({
  tg: async (method: string, body: Record<string, unknown>) => {
    tgCalls.push({ method, body });
    return method === 'sendMessage' ? { message_id: nextMessageId++ } : true;
  },
  botToken: () => 'test-token',
  webhookSecret: async () => 'test',
  safeEqual: (a: string, b: string) => a === b,
}));
vi.mock('@/lib/email/send', () => ({
  TEAM_MAILBOX: 'support@sygmatv.com',
  sendCustomerEmail: async (kind: string, to: string, data: Record<string, unknown>) => {
    emails.push({ kind, to, data });
    return 'sent';
  },
}));
vi.mock('@/lib/supabase/server', () => ({ getServiceSupabase: () => serviceClient, getPublicSupabase: () => publicClient }));
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: (fn: () => unknown) => {
    pendingAfter.push(Promise.resolve().then(fn));
  },
}));
// Test-only commercial configuration (never in the product): gate open, all four methods, FR licensed.
vi.mock('@/config/launch-gate', () => ({ getLaunchBlockers: () => [] }));
vi.mock('@/config/payments', async (orig) => {
  const mod = await orig<typeof import('@/config/payments')>();
  return { ...mod, authorizedPaymentMethods: () => [...mod.PAYMENT_METHODS] };
});
vi.mock('@/config/site', async (orig) => {
  const mod = await orig<typeof import('@/config/site')>();
  return { ...mod, siteConfig: { ...mod.siteConfig, licensedTerritories: ['FR'] } };
});

const ADMIN = { id: 9001, first_name: 'TEST', last_name: 'Admin' };
const SELLER = { id: 9002, first_name: 'TEST', last_name: 'Seller' };
const CHAT = -1009999;
const ORIGIN = 'http://shop.test';
let ip = 1;

async function post(body: Record<string, unknown>, cookie?: string) {
  const { POST } = await import('@/app/api/contact/route');
  const res = await POST(new Request(`${ORIGIN}/api/contact`, {
    method: 'POST',
    headers: { host: 'shop.test', origin: ORIGIN, 'content-type': 'application/json', 'x-forwarded-for': `198.51.100.${ip++}`, 'cf-ipcountry': 'FR', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  }));
  await Promise.all(pendingAfter.splice(0));
  return res;
}
async function card(id: string): Promise<CardData> {
  return (await serviceClient.rpc('ops_card_get', { p_request: id })).data as CardData;
}
async function click(user: typeof ADMIN, id: string, action: string, opts: { version?: number; confirm?: boolean } = {}) {
  const { handleUpdate } = await import('@/lib/telegram/ops');
  const { encodeCallback } = await import('@/lib/telegram/cards');
  const c = await card(id);
  const version = opts.version ?? c.card.version;
  const data = encodeCallback({ op: 'a', requestId: id, version, action: action as never, ...(opts.confirm ? { ts: Math.floor(Date.now() / 1000) } : {}) });
  const before = tgCalls.length;
  await handleUpdate({ update_id: 1, callback_query: { id: `cb${before}`, from: user, data, message: { message_id: c.card.message_id ?? 1, chat: { id: CHAT, type: 'supergroup' } } } });
  return tgCalls.slice(before);
}
async function command(user: typeof ADMIN, text: string) {
  const { handleUpdate } = await import('@/lib/telegram/ops');
  const before = tgCalls.length;
  await handleUpdate({ update_id: 1, message: { message_id: 1, chat: { id: CHAT, type: 'supergroup' }, from: user, text } });
  return tgCalls.slice(before);
}
const toast = (calls: TgCall[]) => calls.find((c) => c.method === 'answerCallbackQuery')?.body.text as string | undefined;
const replies = (calls: TgCall[]) => calls.filter((c) => c.method === 'sendMessage').map((c) => c.body.text as string).join('\n');
const requestId = (email: string) => psql(`select id from public.contact_requests where email = ${lit(email)} order by created_at desc limit 1;`).trim();
const ref = (id: string) => id.replace(/-/g, '').slice(0, 6).toUpperCase();

let available = true;
beforeAll(() => {
  try {
    sh(`dropdb --if-exists ${DB}`);
    sh(`createdb ${DB}`);
    const files = execFileSync('bash', ['-c', `ls ${ROOT}migrations/*.sql`], { encoding: 'utf8' }).trim().split('\n');
    const sql = [`${ROOT}tests/local-supabase-shim.sql`, ...files, `${ROOT}seed.sql`].map((f) => execFileSync('cat', [f], { encoding: 'utf8' })).join('\n');
    psql(sql);
    psql(`insert into private.ops_admins (telegram_id, name, role) values (9001, 'TEST Admin', 'admin'), (9002, 'TEST Seller', 'seller');
          insert into private.ops_settings (key, value) values ('chat_id', '${CHAT}'), ('thread_commandes', '11'), ('thread_alertes', '12');`);
  } catch (e) {
    available = false;
    console.warn('[ops-flow] local PostgreSQL unavailable, test skipped:', (e as Error).message.split('\n')[0]);
  }
  vi.stubEnv('FEATURE_CONTACT_FORM', 'true');
  vi.stubEnv('SUPABASE_URL', 'https://local.test');
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
});
afterAll(() => {
  vi.unstubAllEnvs();
  if (available) sh(`dropdb --if-exists ${DB}`);
});

describe('controlled operational test — order: New → Contacted → Payment confirmed → Validated', () => {
  const email = 'test.order.ops@example.test';
  let id = '';

  it('the website order is stored and Telegram receives a card with the plan, the method and a WhatsApp link', async () => {
    if (!available) return;
    const res = await post({ kind: 'launch_waitlist', name: 'TEST Order', email, phone: '+15555550101', country: 'FR', locale: 'en', consent: true, tier: 'plus', term: '12m', streams: 1, paymentMethod: 'paypal' });
    expect(res.status).toBe(201);
    id = requestId(email);
    const sent = tgCalls.find((c) => c.method === 'sendMessage' && String(c.body.text).includes(`#${ref(id)}`))!;
    expect(sent.body.chat_id).toBe(CHAT);
    expect(sent.body.message_thread_id).toBe(11);
    expect(String(sent.body.text)).toContain('🛒 Nouvelle commande');
    expect(String(sent.body.text)).toContain('💳 Moyen de paiement choisi : PayPal');
    const buttons = (sent.body.reply_markup as { inline_keyboard: Array<Array<{ text: string; url?: string }>> }).inline_keyboard.flat();
    expect(buttons).toContainEqual({ text: '💬 Écrire sur WhatsApp', url: 'https://wa.me/15555550101' });
    expect((await card(id)).card.status).toBe('new');
    expect(emails.find((e) => e.to === email)?.kind).toBe('preregistration_received');
  });

  it('a seller marks it Contacted; neither a seller nor a forged button can confirm or validate', async () => {
    if (!available) return;
    expect(toast(await click(SELLER, id, 'contact'))).toMatch(/^✅ Fait/);
    expect((await card(id)).card.status).toBe('contacted');
    expect(toast(await click(SELLER, id, 'confirm_payment'))).toBe('⛔ Réservé aux admins');
    expect(replies(await command(SELLER, `/paiement ${ref(id)} 69.00 USD paypal TEST-PP-0001`))).toContain('Réservé aux admins');
    expect(toast(await click(ADMIN, id, 'validate', { confirm: true }))).toBe('Paiement pas encore confirmé');
    expect((await card(id)).card.status).toBe('contacted');
  });

  it('the admin button only asks for /paiement; the admin command records the payment once', async () => {
    if (!available) return;
    const ask = await click(ADMIN, id, 'confirm_payment');
    expect(replies(ask)).toContain(`/paiement ${ref(id)} 69.00 USD paypal REFERENCE`);
    expect((await card(id)).card.status).toBe('contacted');
    const ok = replies(await command(ADMIN, `/paiement ${ref(id)} 69.00 USD paypal TEST-PP-0001`));
    expect(ok).toContain('paiement de <b>69,00 USD</b> (PayPal) confirmé');
    const c = await card(id);
    expect(c.card.status).toBe('paid');
    expect(c.payment).toMatchObject({ amount_minor: 6900, currency: 'USD', method: 'paypal', reference: 'TEST-PP-0001', recorded_by: 'TEST Admin' });
    expect(replies(await command(ADMIN, `/paiement ${ref(id)} 69.00 USD paypal TEST-PP-0002`))).toContain('déjà confirmé');
    expect(psql(`select count(*) from private.ops_payments where request_id = ${lit(id)};`).trim()).toBe('1');
  });

  it('a stale button changes nothing; the admin validates after the manual activation and the e-mail shows the amount paid', async () => {
    if (!available) return;
    const v = (await card(id)).card.version;
    expect(toast(await click(ADMIN, id, 'validate', { version: v - 1, confirm: true }))).toBe('Déjà traité — fiche mise à jour');
    expect(toast(await click(SELLER, id, 'validate', { confirm: true }))).toBe('⛔ Réservé aux admins');
    emails.length = 0;
    expect(toast(await click(ADMIN, id, 'validate', { confirm: true }))).toMatch(/^✅ Fait · 📧 confirmation SYG-\d{4}-\d{4,} envoyée au client/);
    expect((await card(id)).card.status).toBe('validated');
    const mail = emails.find((e) => e.kind === 'request_confirmed')!;
    expect(mail.to).toBe(email);
    expect(mail.data.invoice).toMatchObject({ amountMinor: 6900, currency: 'USD', amountIsPaid: true });
    // A second validation (double click) sends nothing more.
    expect(toast(await click(ADMIN, id, 'validate', { confirm: true }))).toBe('Commande déjà validée');
    expect(emails.filter((e) => e.kind === 'request_confirmed')).toHaveLength(1);
    // Silent journal in the « alertes » topic.
    expect(tgCalls.some((c) => c.body.message_thread_id === 12 && String(c.body.text).includes('validée'))).toBe(true);
  });
});

describe('controlled operational test — free trial: New → Contacted → Trial in progress → Trial completed → Converted', () => {
  const email = 'test.trial.ops@example.test';
  let id = '';

  it('the trial request is stored and carded; a second trial for the same customer is refused (409)', async () => {
    if (!available) return;
    const body = { kind: 'trial_request', name: 'TEST Trial', email, phone: '+15555550202', country: 'FR', locale: 'en', consent: true };
    expect((await post(body)).status).toBe(201);
    id = requestId(email);
    expect((await card(id)).card.status).toBe('new');
    const again = await post({ ...body, email: 'other.test.trial@example.test' });
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ ok: false, error: 'trial_already_used' });
  });

  it('contacted → trial in progress (e-mail « trial started ») → trial completed', async () => {
    if (!available) return;
    await click(SELLER, id, 'contact');
    emails.length = 0;
    expect(toast(await click(SELLER, id, 'start_trial'))).toContain('e-mail « essai activé » envoyé');
    expect((await card(id)).card.status).toBe('trial_active');
    expect(emails.map((e) => e.kind)).toEqual(['trial_started']);
    await click(SELLER, id, 'end_trial');
    expect((await card(id)).card.status).toBe('trial_done');
  });

  it('conversion only with a payment recorded by an admin — never automatic', async () => {
    if (!available) return;
    expect(toast(await click(SELLER, id, 'convert'))).toBe('⛔ Réservé aux admins');
    expect((await card(id)).card.status).toBe('trial_done');
    // The PayPal transaction reference already used for the order is refused.
    expect(replies(await command(ADMIN, `/paiement ${ref(id)} 69 USD paypal TEST-PP-0001`))).toContain('déjà enregistrée');
    emails.length = 0;
    const ok = replies(await command(ADMIN, `/paiement ${ref(id)} 69 USDT binance TEST-BN-0001`));
    expect(ok).toContain('confirmé');
    const c = await card(id);
    expect(c.card.status).toBe('converted');
    expect(c.payment).toMatchObject({ amount_minor: 6900, currency: 'USDT', method: 'binance_usdt', recorded_by: 'TEST Admin' });
    expect(emails.map((e) => e.kind)).toEqual(['request_confirmed']);
  });
});

describe('controlled operational test — prelaunch guard', () => {
  it('with online requests closed, an action that would e-mail a customer changes nothing', async () => {
    if (!available) return;
    psql(`insert into public.contact_requests (kind, name, email, phone, locale, consent_given, consent_text_version)
          values ('trial_request', 'TEST Guard', 'test.guard.ops@example.test', '+15555550303', 'en', true, 'test');`);
    const id = requestId('test.guard.ops@example.test');
    await serviceClient.rpc('ops_card_open', { p_request: id });
    vi.stubEnv('FEATURE_CONTACT_FORM', 'false');
    emails.length = 0;
    expect(toast(await click(SELLER, id, 'start_trial'))).toMatch(/^⛔ Prélancement/);
    expect((await card(id)).card.status).toBe('new');
    expect(emails).toHaveLength(0);
    vi.stubEnv('FEATURE_CONTACT_FORM', 'true');
  });
});

describe('controlled operational test — /test record with the public forms closed (real-bot procedure)', () => {
  it('an internal test order goes New → Contacted → Payment confirmed → Validated; its e-mail reaches only the team mailbox', async () => {
    if (!available) return;
    vi.stubEnv('FEATURE_CONTACT_FORM', 'false');
    expect(replies(await command(SELLER, '/test commande'))).toContain('Réservé aux admins');
    const before = tgCalls.length;
    await command(ADMIN, '/test commande');
    const posted = tgCalls.slice(before).find((c) => c.method === 'sendMessage')!;
    expect(String(posted.body.text)).toMatch(/^🧪 <b>TEST INTERNE<\/b>/);
    const id = psql(`select id from public.contact_requests where name = 'TEST INTERNE' and kind = 'launch_waitlist' order by created_at desc limit 1;`).trim();
    await click(SELLER, id, 'contact');
    await command(ADMIN, `/paiement ${ref(id)} 69.00 USD paypal TEST-INTERNAL-0001`);
    emails.length = 0;
    expect(toast(await click(ADMIN, id, 'validate', { confirm: true }))).toMatch(/^✅ Fait/);
    expect((await card(id)).card.status).toBe('validated');
    expect(emails.map((e) => [e.kind, e.to])).toEqual([['request_confirmed', 'support@sygmatv.com']]);
    expect(emails[0]!.data.internalTest).toBe(true);
    // The banner survives every edit of the card.
    const edits = tgCalls.filter((c) => c.method === 'editMessageText' && String(c.body.text).includes(`#${ref(id)}`));
    expect(edits.length).toBeGreaterThan(0);
    for (const e of edits) expect(String(e.body.text)).toMatch(/^🧪 <b>TEST INTERNE<\/b>/);
    // Business figures ignore the test order and its payment; it is counted apart.
    const stats = (await serviceClient.rpc('ops_stats', { p_since: new Date(Date.now() - 3_600_000).toISOString() })).data as Record<string, number>;
    expect(stats.tests).toBe(1);
    expect(stats.payments).toBe(2); // the real-flow order of this file + its converted trial
    vi.stubEnv('FEATURE_CONTACT_FORM', 'true');
  });
});


describe('controlled operational test — private tester mode on the live site (forms closed to the public)', () => {
  it('a colleague with a valid link places an order: TEST INTERNE card, e-mail to the team mailbox, excluded from figures', async () => {
    if (!available) return;
    vi.stubEnv('FEATURE_CONTACT_FORM', 'false');
    const order = { kind: 'launch_waitlist', name: 'Colleague Tester', email: 'colleague.tester@example.com', phone: '+15555550404', country: 'DE', locale: 'en', consent: true, tier: 'ultra', term: '24m', streams: 2, paymentMethod: 'bank_transfer' };
    expect((await post(order)).status).toBe(503); // the public: closed
    const { signTesterToken } = await import('@/lib/tester');
    const token = await signTesterToken(Math.floor(Date.now() / 1000) + 3600, 0);
    emails.length = 0;
    const before = tgCalls.length;
    expect((await post(order, `sygma_tester=${token}`)).status).toBe(201);
    const id = requestId('colleague.tester@example.com');
    const c = await card(id);
    expect(c.request.internal_test).toBe(true);
    const posted = tgCalls.slice(before).find((x) => x.method === 'sendMessage')!;
    expect(String(posted.body.text)).toMatch(/^🧪 <b>TEST INTERNE<\/b>/);
    expect(emails.map((e) => [e.kind, e.to])).toEqual([['preregistration_received', 'support@sygmatv.com']]);
    const stats = (await serviceClient.rpc('ops_stats', { p_since: new Date(Date.now() - 3_600_000).toISOString() })).data as Record<string, number>;
    expect(stats.tests).toBe(2);
    vi.stubEnv('FEATURE_CONTACT_FORM', 'true');
  });
});
