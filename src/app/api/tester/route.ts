import { NextResponse } from 'next/server';
import { currentTesterEpoch, TESTER_COOKIE, TESTER_UI_COOKIE, verifyTesterToken } from '@/lib/tester';

export const dynamic = 'force-dynamic';

/**
 * Private tester mode: GET /api/tester?t=<token> (link given by /lientest in Telegram) switches the browser into
 * tester mode until the link expires; GET /api/tester?off=1 leaves it. An invalid or revoked link changes nothing.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const home = new URL('/', url);
  const res = NextResponse.redirect(home, 303);
  res.headers.set('cache-control', 'no-store');
  res.headers.set('x-robots-tag', 'noindex');
  const secure = url.protocol === 'https:';
  const clear = (name: string, httpOnly: boolean) =>
    res.cookies.set({ name, value: '', path: '/', maxAge: 0, httpOnly, secure, sameSite: 'lax' });

  if (url.searchParams.get('off') === '1') {
    clear(TESTER_COOKIE, true);
    clear(TESTER_UI_COOKIE, false);
    return res;
  }
  const token = url.searchParams.get('t');
  const epoch = await currentTesterEpoch();
  if (epoch === null || !(await verifyTesterToken(token, epoch))) {
    clear(TESTER_COOKIE, true);
    clear(TESTER_UI_COOKIE, false);
    return res;
  }
  const maxAge = Number(token!.split('.')[0]) - Math.floor(Date.now() / 1000);
  res.cookies.set({ name: TESTER_COOKIE, value: token!, path: '/', maxAge, httpOnly: true, secure, sameSite: 'lax' });
  res.cookies.set({ name: TESTER_UI_COOKIE, value: '1', path: '/', maxAge, httpOnly: false, secure, sameSite: 'lax' });
  return res;
}
