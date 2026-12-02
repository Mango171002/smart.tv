import 'server-only';
import { botToken } from '@/lib/telegram/api';
import { getServiceSupabase } from '@/lib/supabase/server';

/**
 * Private tester mode (owner request 02/12/2026): an administrator gets a signed link with /lientest in Telegram and
 * sends it to colleagues. The link sets two cookies; with them the order, trial and contact forms work on the live
 * site for those browsers only. Their requests are internal test records (never sales). /fintest revokes every link.
 *
 * Token: "<expiry unix seconds>.<epoch>.<HMAC-SHA256 hex>" — the key is derived from the bot token (a server secret,
 * as for the Telegram webhook secret), the epoch comes from the database (ops_settings.tester_epoch, raised by /fintest).
 */
export const TESTER_COOKIE = 'sygma_tester';
/** Readable by the page: only switches the forms open in the browser; the server always checks TESTER_COOKIE. */
export const TESTER_UI_COOKIE = 'sygma_tester_ui';
export const TESTER_TTL_S = 72 * 3600;

async function hmacHex(message: string): Promise<string | null> {
  const token = botToken();
  if (!token) return null;
  const enc = new TextEncoder();
  const keyBytes = await crypto.subtle.digest('SHA-256', enc.encode(`${token}:sygma-tester`));
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signTesterToken(expiresAt: number, epoch: number): Promise<string | null> {
  const sig = await hmacHex(`${expiresAt}.${epoch}`);
  return sig ? `${expiresAt}.${epoch}.${sig}` : null;
}

/** Valid = well formed, not expired, current epoch, correct signature. */
export async function verifyTesterToken(token: string | null | undefined, currentEpoch: number, nowS = Math.floor(Date.now() / 1000)): Promise<boolean> {
  const m = /^(\d{10})\.(\d{1,6})\.([0-9a-f]{64})$/.exec(token ?? '');
  if (!m) return false;
  const expiresAt = Number(m[1]);
  const epoch = Number(m[2]);
  if (expiresAt <= nowS || expiresAt > nowS + TESTER_TTL_S + 60 || epoch !== currentEpoch) return false;
  const expected = await hmacHex(`${expiresAt}.${epoch}`);
  return expected !== null && safeEqual(expected, m[3]!);
}

/** Current revocation epoch (0 until the first /fintest); null when the database cannot be reached. */
export async function currentTesterEpoch(): Promise<number | null> {
  const db = getServiceSupabase() as unknown as { rpc: (fn: string) => PromiseLike<{ data: unknown; error: unknown }> } | null;
  if (!db) return null;
  const { data, error } = await db.rpc('ops_get_settings');
  if (error || !data || typeof data !== 'object') return null;
  const v = (data as Record<string, unknown>).tester_epoch;
  return typeof v === 'number' ? v : 0;
}

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

/** True only for a browser holding a valid tester cookie. */
export async function isTesterRequest(req: Request): Promise<boolean> {
  const token = readCookie(req, TESTER_COOKIE);
  if (!token) return false;
  const epoch = await currentTesterEpoch();
  return epoch !== null && verifyTesterToken(token, epoch);
}
