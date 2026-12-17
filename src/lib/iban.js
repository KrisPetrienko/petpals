/* IBAN / BIC helpers for the provider payout account.
   Checks the format, the country's IBAN length and the ISO 13616 mod-97 checksum — it catches typos,
   but does not prove the account exists (that is the bank's / payment provider's job). */

/* IBAN length per country (SEPA + a few neighbours) */
const LEN = {
  AD: 24, AT: 20, BE: 16, BG: 22, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FO: 18,
  FR: 27, GB: 22, GI: 23, GL: 18, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20,
  LV: 21, MC: 27, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19, SK: 24, SM: 27, UA: 29,
  VA: 22,
};

/** Upper-case, without spaces or dashes */
export const cleanIban = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** "FI2112345600000785" → "FI21 1234 5600 0007 85" */
export const formatIban = (s) => cleanIban(s).replace(/(.{4})(?=.)/g, '$1 ');

export function isIban(s) {
  const v = cleanIban(s);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v)) return false;
  if (LEN[v.slice(0, 2)] && LEN[v.slice(0, 2)] !== v.length) return false;
  // move the first 4 chars to the end, letters → numbers (A=10 … Z=35), the result mod 97 must be 1
  const digits = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (let i = 0; i < digits.length; i += 7) rest = Number(String(rest) + digits.slice(i, i + 7)) % 97;
  return rest === 1;
}

/** BIC / SWIFT: 4 letters bank, 2 letters country, 2 location, optional 3 branch */
export const isBic = (s) => /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(String(s || '').toUpperCase().replace(/\s/g, ''));

export const ibanLast4 = (s) => cleanIban(s).slice(-4);
