import { siteConfig } from './site';

/**
 * Manual payment methods approved by the owner (01/12/2026). Western Union and MoneyGram were removed.
 * The website never collects card numbers, CVV codes or bank credentials: after the order, the team sends the
 * payment instructions (or an authorized payment link) on WhatsApp and confirms the payment by hand.
 */
export const PAYMENT_METHODS = ['binance_usdt', 'paypal', 'card', 'bank_transfer'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function isPaymentMethod(v: unknown): v is PaymentMethod {
  return typeof v === 'string' && (PAYMENT_METHODS as readonly string[]).includes(v);
}

/** Methods whose use is documented as authorized for this business (siteConfig.paymentMethods), in catalogue order. */
export function authorizedPaymentMethods(list: readonly string[] = siteConfig.paymentMethods): PaymentMethod[] {
  return PAYMENT_METHODS.filter((m) => list.includes(m));
}

/** Short names used in the Telegram cards (internal, French like the rest of the bot). */
export const PAYMENT_METHOD_OPS_LABEL: Record<PaymentMethod, string> = {
  binance_usdt: 'Binance Pay / USDT',
  paypal: 'PayPal',
  card: 'Carte (lien de paiement)',
  bank_transfer: 'Virement bancaire',
};
