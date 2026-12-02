'use client';

import { useTesterMode } from '@/lib/tester-client';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import type { Locale } from '@/i18n/config';
import type { Dictionary } from '@/i18n/dictionaries';
import type { RequestMode } from './RequestDialog';

const RequestDialog = dynamic(() => import('./RequestDialog').then((m) => m.RequestDialog), { ssr: false });

/** Opens the trial / support request window from anywhere: window.dispatchEvent(new CustomEvent('open-request', { detail: 'trial' })). */
export function openRequest(mode: RequestMode) {
  window.dispatchEvent(new CustomEvent<RequestMode>('open-request', { detail: mode }));
}

const shown = (el: Element | null | undefined): el is HTMLElement =>
  el instanceof HTMLElement && el !== document.body && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

/**
 * Focus back where the window was opened (WCAG 2.4.3). The opener may be gone or hidden by then — e.g. « Free trial » in the
 * phone / collapsed menu, which closes as the window opens: the menu button then gets the focus, else the main content.
 */
function returnFocus(opener: HTMLElement | null) {
  const target = [opener, document.querySelector('.mobile-menu'), document.getElementById('main')].find(shown);
  target?.focus();
}

export function RequestHost({ locale, dict, ordersOpen: ordersOpenProp = true }: { locale: Locale; dict: Pick<Dictionary, 'request' | 'forms' | 'common' | 'prelaunch'>; ordersOpen?: boolean }) {
  // Private tester mode: the forms open for invited colleagues only (the server re-checks the signed cookie).
  const tester = useTesterMode();
  const ordersOpen = ordersOpenProp || tester;
  const [mode, setMode] = useState<RequestMode | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onOpen = (e: Event) => {
      opener.current = document.activeElement as HTMLElement | null;
      setMode((e as CustomEvent<RequestMode>).detail);
    };
    window.addEventListener('open-request', onOpen);
    return () => window.removeEventListener('open-request', onOpen);
  }, []);

  // Visible only to invited testers (internal, French like the operations bot).
  const testerBanner = tester ? (
    <div
      role="status"
      data-testid="tester-banner"
      style={{ position: 'fixed', left: 12, bottom: 12, zIndex: 60, maxWidth: 'calc(100vw - 96px)', padding: '8px 12px', borderRadius: 10, background: '#facc15', color: '#111', fontSize: 13, fontWeight: 600, boxShadow: '0 4px 14px rgba(0,0,0,.35)' }}
    >
      🧪 Mode test équipe — vos demandes ne sont pas de vraies commandes.{' '}
      {/* An API route (sets cookies, then redirects), not a page: a plain link on purpose. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/api/tester?off=1" style={{ color: '#111', textDecoration: 'underline' }}>Quitter</a>
    </div>
  ) : null;

  if (!mode) return testerBanner;
  return (
    <>
    {testerBanner}
    <RequestDialog
      mode={mode}
      locale={locale}
      dict={dict}
      ordersOpen={ordersOpen}
      onClose={() => {
        setMode(null);
        requestAnimationFrame(() => returnFocus(opener.current));
      }}
    />
    </>
  );
}
