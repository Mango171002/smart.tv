/**
 * Private tester mode, browser side: the readable cookie set by /api/tester only switches the forms open and turns
 * measurement off in this browser. The server never trusts it: /api/contact checks the signed HttpOnly cookie.
 * Plain module (no 'use client') so that analytics.ts can use it on both sides; false on the server.
 */
export function isTesterBrowser(): boolean {
  if (typeof document === 'undefined') return false;
  return /(?:^|;\s*)sygma_tester_ui=1(?:;|$)/.test(document.cookie);
}
