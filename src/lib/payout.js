/* Provider payout method: where earnings are sent.
   { type: 'bank', holder, iban, bic } | { type: 'card', holder, brand, last4 } |
   { type: 'paypal', email } | { type: 'mobilepay', phone }
   Only the last 4 digits of a card are kept — the full number must go to the payment provider, never to storage. */
import { ibanLast4 } from './iban.js';

/** Accounts saved before the method choice existed kept `bank: { holder, iban, bic }` */
export const readPayout = (s = {}) => s.payout || (s.bank ? { type: 'bank', ...s.bank } : null);

export const cardBrand = (n) => (/^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^3[47]/.test(n) ? 'Amex' : null);

/** Luhn checksum — catches a mistyped digit or two swapped neighbours */
export function isCardNumber(s) {
  const n = String(s || '').replace(/\D/g, '');
  if (n.length < 13 || n.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < n.length; i++) {
    let x = Number(n[n.length - 1 - i]);
    if (i % 2) { x *= 2; if (x > 9) x -= 9; }
    sum += x;
  }
  return sum % 10 === 0;
}

/** One line for cards and dialogs: "Bank account •• 0785", "Visa •• 4242", "PayPal · anna@…" */
export function payoutLabel(m, t) {
  if (!m) return '';
  if (m.type === 'bank') return t('pro.earn.bank', { last4: ibanLast4(m.iban) });
  if (m.type === 'card') return `${m.brand || t('pro.pm.card')} •• ${m.last4}`;
  if (m.type === 'paypal') return `PayPal · ${m.email}`;
  return `MobilePay · ${m.phone}`;
}

export const payoutIcon = (m) => ({ bank: 'landmark', card: 'credit-card', paypal: 'wallet', mobilepay: 'smartphone' }[m?.type] || 'landmark');
