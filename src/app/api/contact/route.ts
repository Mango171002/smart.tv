import { after, NextResponse } from 'next/server';
import { siteConfig } from '@/config/site';
import { getLaunchBlockers } from '@/config/launch-gate';
import { authorizedPaymentMethods } from '@/config/payments';
import { checkSameOrigin, clientIp, jsonError, readJson } from '@/lib/http';
import { isContactFormEnabled } from '@/lib/features';
import { createRateLimiter } from '@/lib/rate-limit';
import { getPublicSupabase, getServiceSupabase } from '@/lib/supabase/server';
import { contactSchema, DEVICE_DETAILS, isOrderTerritoryAllowed } from '@/lib/validation';
import { getPriceTable } from '@/lib/price-source';
import { computeQuote } from '@/lib/pricing';
import { notifyNewRequest } from '@/lib/telegram/ops';
import { sendCustomerEmail, TEAM_MAILBOX } from '@/lib/email/send';
import { isTesterRequest } from '@/lib/tester';

const limiter = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 });

/**
 * Stores a support request / pre-registration (launch waitlist) in Supabase using the
 * publishable key: the `anon` role may only INSERT specific columns, cannot read
 * anything back, and is throttled again inside the database.
 */
export async function POST(req: Request) {
  if (!checkSameOrigin(req)) return jsonError(403, 'forbidden_origin');
  // Private tester mode (signed link from /lientest): the forms work for invited colleagues only; their requests are
  // stored as internal test records — never sales — and every e-mail goes to the team mailbox.
  const tester = await isTesterRequest(req);
  if (!tester && !isContactFormEnabled()) return jsonError(503, 'contact_unavailable');
  const rl = limiter.check(`contact:${clientIp(req)}`);
  if (!rl.allowed) return jsonError(429, 'rate_limited', {}, { 'Retry-After': String(rl.retryAfterSeconds) });

  let body: unknown;
  try {
    body = await readJson(req, 8192);
  } catch {
    return jsonError(400, 'invalid_json');
  }
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, 'invalid_input', { fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))] });
  }
  const input = parsed.data;
  // Honeypot filled: pretend success, store nothing.
  if (input.website) return NextResponse.json({ ok: true });
  // B9 territory gate (after the FEATURE_CONTACT_FORM gate): orders and free trials only from licensed territories —
  // the form's country and Cloudflare's visitor country must both be licensed. Empty list = every order / trial refused.
  if (!tester && input.kind !== 'support' && !isOrderTerritoryAllowed(siteConfig.licensedTerritories, input.country, req.headers.get('cf-ipcountry'))) {
    return jsonError(403, 'territory_not_licensed');
  }
  // Orders are sales: refused while any launch blocker remains (rights, seller identity, authorized payment methods,
  // tax rules, SALES_ENABLED) and for a payment method that is not authorized for this business.
  if (!tester && input.kind === 'launch_waitlist') {
    const blockers = getLaunchBlockers();
    if (blockers.length > 0) return jsonError(403, 'sales_disabled');
    if (!authorizedPaymentMethods().includes(input.paymentMethod)) return jsonError(403, 'payment_method_unavailable');
  }

  const row = {
    kind: input.kind,
    email: input.email,
    name: input.name ?? null,
    phone: input.phone ?? null,
    locale: input.locale,
    market_code: input.market ?? null,
    country_code: input.country ?? null,
    subject: input.kind === 'support' ? input.subject : null,
    message: input.kind === 'support' ? input.message : null,
    interest_tier: input.kind === 'launch_waitlist' ? (input.tier ?? null) : null,
    interest_term: input.kind === 'launch_waitlist' ? (input.term ?? null) : null,
    interest_streams: input.kind === 'launch_waitlist' ? (input.streams ?? null) : null,
    // The category always follows the precise device when one is given.
    preferred_device: input.kind === 'launch_waitlist' ? (input.deviceDetail ? DEVICE_DETAILS[input.deviceDetail] : (input.device ?? null)) : null,
    device_detail: input.kind === 'launch_waitlist' ? (input.deviceDetail ?? null) : null,
    payment_method: input.kind === 'launch_waitlist' ? input.paymentMethod : null,
    marketing_opt_in: input.marketing === true,
    consent_given: true,
    consent_text_version: siteConfig.consentTextVersion,
  };
  let error: { code?: string } | null = null;
  if (tester) {
    const service = getServiceSupabase() as unknown as { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ error: { code?: string } | null }> } | null;
    if (!service) return jsonError(503, 'contact_unavailable');
    ({ error } = await service.rpc('ops_tester_insert', { p: row }));
  } else {
    const supabase = getPublicSupabase();
    if (!supabase) return jsonError(503, 'contact_unavailable');
    ({ error } = await supabase.from('contact_requests').insert(row));
  }
  if (error) {
    // Duplicate waitlist entry: answer success to avoid revealing who is registered.
    if (error.code === '23505') {
      // Still tell the team: the card of the existing pre-registration gets a "repeat" notice.
      const planLabel = input.kind === 'launch_waitlist' ? [input.tier, input.term, input.streams ? `${input.streams} device(s)` : null].filter(Boolean).join(' · ') : null;
      after(() => notifyNewRequest(input.kind, input.email, { repeat: true, planLabel }).catch((e) => console.warn('[contact] telegram', (e as Error).message)));
      return NextResponse.json({ ok: true });
    }
    if (error.code === 'PT429') return jsonError(429, 'rate_limited');
    // One free trial per customer (same e-mail or WhatsApp number), enforced by the database.
    if (error.code === 'PT409') return jsonError(409, 'trial_already_used');
    console.error('[contact] insert failed', error.code);
    return jsonError(502, 'storage_failed');
  }
  // Operations bot: post a live card in the team's Telegram group, after the response is sent.
  after(() => notifyNewRequest(input.kind, input.email).catch((e) => console.warn('[contact] telegram', (e as Error).message)));
  // Acknowledgement e-mail to the customer (trial request / pre-registration; support answers come from the team).
  if (input.kind === 'trial_request') {
    after(() => sendCustomerEmail('trial_received', tester ? TEAM_MAILBOX : input.email, { name: input.name, phone: input.phone, internalTest: tester }).then(() => undefined));
  } else if (input.kind === 'launch_waitlist') {
    const { tier, term, streams } = input;
    after(async () => {
      // Plan price as quoted by the server (the site's price table), shown in the confirmation; no tax amount.
      let quote: { amountMinor: number; currency: string } | null = null;
      if (tier && term && streams) {
        try {
          const q = computeQuote((await getPriceTable()).table, { tier, term, streams });
          quote = { amountMinor: q.amountMinor, currency: q.currency };
        } catch {
          // No price for this plan: the e-mail is sent without it.
        }
      }
      await sendCustomerEmail('preregistration_received', tester ? TEAM_MAILBOX : input.email, { name: input.name, tier, term, streams, quote, internalTest: tester });
    });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
