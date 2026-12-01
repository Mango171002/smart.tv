'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Mail, MessageSquareText, Phone, ShieldCheck, UserRound, Zap, X } from 'lucide-react';
import { Brand } from './Brand';
import { PrelaunchNotice } from './PrelaunchNotice';
import countries from '@/config/countries.json';
import { CountryPicker } from './CountryPicker';
import type { Locale } from '@/i18n/config';
import type { Dictionary } from '@/i18n/dictionaries';
import { fill } from '@/i18n/format';

export type RequestMode = 'trial' | 'support';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const EU = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE']);

import { toE164 } from '@/lib/phone';
import { track } from '@/lib/analytics';
export { toE164 };

/** Keyboard-reachable controls of the window, in order: no tabindex="-1" (anti-spam field) and nothing hidden. */
function tabbables(root: HTMLElement | null | undefined): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden',
  );
}

function guessCountry(): string {
  if (typeof navigator === 'undefined') return 'US';
  const region = navigator.language?.split('-')[1]?.toUpperCase();
  return region && countries.some((c) => c.code === region) ? region : 'US';
}

export function RequestDialog({
  mode,
  locale,
  dict,
  ordersOpen = true,
  onClose,
}: {
  mode: RequestMode;
  locale: Locale;
  dict: Pick<Dictionary, 'request' | 'forms' | 'common' | 'prelaunch'>;
  /** false while online requests are closed (FEATURE_CONTACT_FORM=false): prelaunch message, no form. */
  ordersOpen?: boolean;
  onClose: () => void;
}) {
  const r = dict.request;
  const pl = dict.prelaunch;
  const [country, setCountry] = useState(guessCountry);
  const [errors, setErrors] = useState<Partial<Record<'name' | 'email' | 'phone' | 'message' | 'consent', string>>>({});
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [serverError, setServerError] = useState('');
  const [doneName, setDoneName] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const dial = useMemo(() => countries.find((c) => c.code === country)?.dial ?? '1', [country]);

  useEffect(() => {
    // Focus moves inside on open (WCAG 2.4.3): the first visible field (never the hidden anti-spam field), else — prelaunch
    // version, no form — the first focusable control (the Close button).
    const root = dialogRef.current;
    (root?.querySelector<HTMLElement>('input.input') ?? tabbables(root)[0])?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // After sending, keep the keyboard focus inside the window (on its Close button).
  useEffect(() => {
    if (state === 'done') dialogRef.current?.querySelector<HTMLElement>('.success .btn')?.focus();
  }, [state]);

  // Escape closes the window wherever the keyboard focus is (even before it has moved inside).
  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [onClose]);

  // Tab stays inside the window (as in the order window), also when the focus is somewhere outside it (e.g. on <body>).
  useEffect(() => {
    const onTab = (e: KeyboardEvent) => {
      const root = dialogRef.current;
      if (e.key !== 'Tab' || e.defaultPrevented || !root) return;
      const nodes = tabbables(root);
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (!root.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onTab);
    return () => document.removeEventListener('keydown', onTab);
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const phone = toE164(dial, String(data.get('phone') ?? ''));
    const message = String(data.get('message') ?? '').trim();
    const e: typeof errors = {};
    if (!name) e.name = r.errors.name;
    if (!EMAIL_RE.test(email)) e.email = r.errors.email;
    if (!phone) e.phone = r.errors.phone;
    if (mode === 'support' && message.length < 10) e.message = r.errors.message;
    if (data.get('consent') !== 'on') e.consent = r.errors.consent;
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setState('sending');
    setServerError('');
    const market = country === 'US' || country === 'CA' ? country : EU.has(country) ? 'EU' : undefined;
    const payload =
      mode === 'trial'
        ? { kind: 'trial_request', name, email, phone, locale, market, country, consent: true, website: data.get('website') || undefined }
        : { kind: 'support', name, email, phone, subject: r.supportSubject, message, locale, market, country, consent: true, website: data.get('website') || undefined };
    try {
      const res = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      if (res.ok) {
        // Trial request = lead; support question = custom event. No personal data in the events.
        if (mode === 'trial') track('generate_lead', { lead_type: 'trial' });
        else track('contact_support', { method: 'form' });
        setDoneName(name);
        setState('done');
        return;
      }
      setState('error');
      setServerError(res.status === 429 ? r.errors.rateLimited : res.status === 409 ? r.errors.trialUsed : r.errors.generic);
    } catch {
      setState('error');
      setServerError(r.errors.generic);
    }
  }

  const field = (name: keyof typeof errors) => ({
    id: `req-${name}`,
    name,
    'aria-invalid': errors[name] ? (true as const) : undefined,
    'aria-describedby': errors[name] ? `req-${name}-err` : undefined,
  });
  const err = (name: keyof typeof errors) =>
    errors[name] ? <span id={`req-${name}-err`} className="error">{errors[name]}</span> : null;
  const title = mode === 'trial' ? r.trialTitle : r.supportTitle;

  return createPortal(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialogRef} className="modal request-modal modal-neon" role="dialog" aria-modal="true" aria-labelledby="request-title" data-testid="request-dialog" data-clarity-mask="true">
        <div className="modalhead neon-head">
          <Brand className="modal-logo" />
          <button type="button" className="close" aria-label={dict.common.close} onClick={onClose}>
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        {!ordersOpen ? (
          <>
            <h2 id="request-title" className="neon-title">
              {mode === 'trial' ? <>{pl.trialTitleA} <span>{pl.trialTitleHl}</span></> : <>{pl.supportTitleA} <span>{pl.supportTitleHl}</span></>}
            </h2>
            <PrelaunchNotice text={mode === 'trial' ? pl.trialText : pl.supportText} dict={pl} action={pl.close} onAction={onClose} />
          </>
        ) : (
        <>
        <h2 id="request-title" className="neon-title" aria-label={state === 'done' ? r.successTitle : title}>
          {state === 'done' ? r.successTitle : mode === 'trial' ? <>{r.trialHeadA} <span>{r.trialHeadHl}</span></> : <>{r.supportHeadA} <span>{r.supportHeadHl}</span></>}
        </h2>

        {state === 'done' ? (
          <div className="success" role="status">
            <span className="checkmark"><CheckCircle2 size={44} strokeWidth={1.75} aria-hidden="true" /></span>
            <p>{fill(r.successText, { name: doneName })}</p>
            <button type="button" className="btn btn-lime" onClick={onClose}>{dict.common.close}</button>
          </div>
        ) : (
          <form className="form" noValidate onSubmit={onSubmit}>
            <p className="neon-sub">{mode === 'trial' ? r.trialIntro : r.supportIntro}</p>
            <div className="hp" aria-hidden="true">
              <label htmlFor="req-website">Website</label>
              <input id="req-website" name="website" tabIndex={-1} autoComplete="off" />
            </div>

            <div className="form-row">
              <div className="field">
                <label htmlFor="req-name">{r.nameLabel} <span className="req" aria-hidden="true">*</span></label>
                <div className="input-icon">
                  <UserRound size={20} strokeWidth={1.75} aria-hidden="true" />
                  <input className="input" autoComplete="name" maxLength={120} placeholder={r.namePlaceholder} {...field('name')} />
                </div>
                {err('name')}
              </div>
              <div className="field">
                <label htmlFor="req-email">{r.emailLabel} <span className="req" aria-hidden="true">*</span></label>
                <div className="input-icon">
                  <Mail size={20} strokeWidth={1.75} aria-hidden="true" />
                  <input className="input" type="email" autoComplete="email" maxLength={254} placeholder={r.emailPlaceholder} {...field('email')} />
                </div>
                {err('email')}
              </div>
            </div>

            <label htmlFor="req-phone">{r.phoneLabel} <span className="req" aria-hidden="true">*</span></label>
            <div className="phone-row">
              <CountryPicker
                value={country}
                onChange={setCountry}
                ariaLabel={r.countryLabel}
                withDial
                searchLabel={dict.common.countrySearch}
                noResult={dict.common.countryNoResult}
                listLabel={dict.common.countryList}
                locale={locale}
              />
              <div className="phone-input">
                <Phone className="phone-icon" size={18} strokeWidth={1.75} aria-hidden="true" />
                <span aria-hidden="true">+{dial}</span>
                <input className="input" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} placeholder={r.phonePlaceholder} {...field('phone')} />
              </div>
            </div>
            {err('phone')}

            {mode === 'support' && (
              <>
                <label htmlFor="req-message">{r.messageLabel}</label>
                <div className="input-icon textarea-icon">
                  <MessageSquareText size={20} strokeWidth={1.75} aria-hidden="true" />
                  <textarea className="input" maxLength={4000} rows={4} placeholder={r.messagePlaceholder} {...field('message')} />
                </div>
                {err('message')}
              </>
            )}

            <label className="consent neon-check" htmlFor="req-consent">
              <input type="checkbox" {...field('consent')} />
              <span>{dict.forms.consent}</span>
            </label>
            {err('consent')}

            <div aria-live="polite" role="status">{state === 'error' && serverError && <div className="alert err">{serverError}</div>}</div>

            <button type="submit" className="btn btn-lime block neon-cta" disabled={state === 'sending'}>
              {state === 'sending' ? r.sending : r.send}
            </button>
            <ul className="neon-trust">
              {r.trust.map((t, i) => {
                const Icon = [ShieldCheck, Mail, Zap][i] ?? ShieldCheck;
                return (
                  <li key={t}>
                    <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
                    <span>{t}</span>
                  </li>
                );
              })}
            </ul>
          </form>
        )}
        </>
        )}
      </div>
    </div>,
    document.body,
  );
}
