import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Private tester mode (owner request 02/12/2026): a signed, expiring, revocable link opens the forms of the live site
 * for invited colleagues only. Without a valid signed cookie, nothing changes for anyone.
 */
const ORIGIN = 'http://shop.test';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.doUnmock('@/lib/supabase/server');
  vi.doUnmock('@/lib/email/send');
  vi.doUnmock('@/lib/telegram/ops');
  vi.doUnmock('@/lib/telegram/api');
  vi.doUnmock('next/server');
  vi.resetModules();
});

function mockDb(epoch = 0, extra: (fn: string, args?: Record<string, unknown>) => unknown = () => null) {
  const rpc = vi.fn(async (fn: string, args?: Record<string, unknown>) => {
    if (fn === 'ops_get_settings') return { data: { chat_id: -100123, tester_epoch: epoch }, error: null };
    const v = extra(fn, args);
    return { data: v ?? null, error: null };
  });
  const insert = vi.fn(async () => ({ error: null }));
  vi.doMock('@/lib/supabase/server', () => ({ getServiceSupabase: () => ({ rpc }), getPublicSupabase: () => ({ from: () => ({ insert }) }) }));
  return { rpc, insert };
}

describe('signed tester token', () => {
  it('valid only when well signed, not expired, within 72 h and of the current epoch', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '123:test-token');
    const { signTesterToken, verifyTesterToken } = await import('@/lib/tester');
    const now = 1_800_000_000;
    const t = (await signTesterToken(now + 3600, 0))!;
    expect(await verifyTesterToken(t, 0, now)).toBe(true);
    expect(await verifyTesterToken(t, 1, now)).toBe(false); // revoked by /fintest
    expect(await verifyTesterToken(t, 0, now + 3601)).toBe(false); // expired
    expect(await verifyTesterToken(t.replace(/.$/, (c) => (c === '0' ? '1' : '0')), 0, now)).toBe(false); // tampered
    expect(await verifyTesterToken((await signTesterToken(now + 10 * 86400, 0))!, 0, now)).toBe(false); // too long
    expect(await verifyTesterToken('garbage', 0, now)).toBe(false);
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '999:other');
    expect(await verifyTesterToken(t, 0, now)).toBe(false); // another key
  });

  it('no bot token = no tester mode', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
    const { signTesterToken } = await import('@/lib/tester');
    expect(await signTesterToken(1_800_000_000, 0)).toBeNull();
  });
});

describe('/api/tester', () => {
  it('a valid link sets the HttpOnly signed cookie and the readable UI cookie; an invalid one clears them', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '123:test-token');
    mockDb(0);
    const { signTesterToken } = await import('@/lib/tester');
    const { GET } = await import('@/app/api/tester/route');
    const token = (await signTesterToken(Math.floor(Date.now() / 1000) + 3600, 0))!;
    const ok = await GET(new Request(`https://sygmatv.com/api/tester?t=${token}`));
    expect(ok.status).toBe(303);
    const set = ok.headers.getSetCookie().join('\n');
    expect(set).toMatch(new RegExp(`sygma_tester=${token.replace(/\./g, '\\.')};[^\\n]*HttpOnly`, 'i'));
    expect(set).toMatch(/sygma_tester_ui=1;/);
    expect(set).toMatch(/Secure/);
    const bad = await GET(new Request('https://sygmatv.com/api/tester?t=1800000000.0.' + 'a'.repeat(64)));
    expect(bad.headers.getSetCookie().join('\n')).toMatch(/sygma_tester=;[^\n]*Max-Age=0/);
    const off = await GET(new Request('https://sygmatv.com/api/tester?off=1'));
    expect(off.headers.getSetCookie().join('\n')).toMatch(/sygma_tester_ui=;[^\n]*Max-Age=0/);
  });
});

describe('/api/contact in tester mode', () => {
  async function route(cookie: string | null) {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '123:test-token');
    vi.stubEnv('FEATURE_CONTACT_FORM', 'false');
    vi.stubEnv('SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    const db = mockDb(0);
    const send = vi.fn(async () => 'sent');
    const pending: Promise<unknown>[] = [];
    vi.doMock('@/lib/email/send', async (orig) => ({ ...(await orig<typeof import('@/lib/email/send')>()), sendCustomerEmail: send }));
    vi.doMock('@/lib/telegram/ops', () => ({ notifyNewRequest: vi.fn(async () => undefined) }));
    vi.doMock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (fn: () => unknown) => { pending.push(Promise.resolve().then(fn)); } }));
    const { POST } = await import('@/app/api/contact/route');
    const post = async (body: Record<string, unknown>) => {
      const res = await POST(new Request(`${ORIGIN}/api/contact`, {
        method: 'POST',
        headers: { host: 'shop.test', origin: ORIGIN, 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.7', ...(cookie ? { cookie } : {}) },
        body: JSON.stringify(body),
      }));
      await Promise.all(pending.splice(0));
      return res;
    };
    return { ...db, send, post };
  }
  const order = { kind: 'launch_waitlist', name: 'Colleague', email: 'colleague@example.com', phone: '+33612345678', country: 'FR', locale: 'en', consent: true, tier: 'plus', term: '12m', streams: 1, paymentMethod: 'paypal' };

  it('without a valid tester cookie: unchanged, the forms stay closed (503)', async () => {
    const h = await route('sygma_tester_ui=1; sygma_tester=1800000000.0.' + 'b'.repeat(64));
    expect((await h.post(order)).status).toBe(503);
    expect(h.rpc).not.toHaveBeenCalledWith('ops_tester_insert', expect.anything());
    expect(h.insert).not.toHaveBeenCalled();
  });

  it('with a valid cookie: stored as a test record (server function), e-mail to the team mailbox only, labelled', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '123:test-token');
    const { signTesterToken } = await import('@/lib/tester');
    const token = (await signTesterToken(Math.floor(Date.now() / 1000) + 3600, 0))!;
    vi.resetModules();
    const h = await route(`sygma_tester=${token}; sygma_tester_ui=1`);
    const res = await h.post(order);
    expect(res.status).toBe(201);
    expect(h.insert).not.toHaveBeenCalled();
    expect(h.rpc).toHaveBeenCalledWith('ops_tester_insert', { p: expect.objectContaining({ kind: 'launch_waitlist', email: 'colleague@example.com', payment_method: 'paypal' }) });
    expect(h.send).toHaveBeenCalledWith('preregistration_received', 'support@sygmatv.com', expect.objectContaining({ internalTest: true }));
    expect(h.send).not.toHaveBeenCalledWith(expect.anything(), 'colleague@example.com', expect.anything());
  });
});

describe('/lientest and /fintest in Telegram', () => {
  async function bot(role: 'admin' | 'seller') {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '123:test-token');
    const tg = vi.fn(async () => ({ message_id: 1 }));
    const { rpc } = mockDb(3, (fn) => {
      if (fn === 'ops_actor_role') return role;
      if (fn === 'ops_tester_revoke') return { ok: true, epoch: 4 };
      return null;
    });
    vi.doMock('@/lib/telegram/api', async (orig) => ({ ...(await orig<typeof import('@/lib/telegram/api')>()), tg }));
    vi.doMock('@/lib/email/send', () => ({ sendCustomerEmail: vi.fn() }));
    const { handleUpdate } = await import('@/lib/telegram/ops');
    const say = async (text: string) => {
      tg.mockClear();
      await handleUpdate({ update_id: 1, message: { message_id: 1, chat: { id: -100123, type: 'supergroup' }, from: { id: 222, first_name: 'Omar' }, text } });
      return ((tg.mock.calls[0] as unknown[] | undefined)?.[1] as { text: string } | undefined)?.text ?? '';
    };
    return { rpc, say };
  }

  it('admins get a 72 h link of the current epoch; /fintest revokes all links; sellers are refused', async () => {
    const a = await bot('admin');
    const text = await a.say('/lientest');
    const token = /\/api\/tester\?t=(\d+\.3\.[0-9a-f]{64})/.exec(text)?.[1];
    expect(token).toBeTruthy();
    const { verifyTesterToken } = await import('@/lib/tester');
    expect(await verifyTesterToken(token, 3)).toBe(true);
    expect(await a.say('/fintest')).toContain('tous les liens testeurs sont désactivés');
    expect(a.rpc).toHaveBeenCalledWith('ops_tester_revoke', { p_actor: 222 });
    vi.resetModules();
    const s = await bot('seller');
    expect(await s.say('/lientest')).toContain('Réservé aux admins');
  });
});

describe('browser side', () => {
  it('the readable cookie only exists in tester browsers; measurement is off there', async () => {
    const { isTesterBrowser } = await import('@/lib/tester-browser');
    expect(isTesterBrowser()).toBe(false); // server / node: never
    vi.stubGlobal('document', { cookie: 'a=1; sygma_tester_ui=1' });
    expect(isTesterBrowser()).toBe(true);
    vi.stubGlobal('document', { cookie: 'sygma_tester_ui=0' });
    expect(isTesterBrowser()).toBe(false);
  });
});
