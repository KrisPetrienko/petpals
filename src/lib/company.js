/* A provider's business details (My profile → "Business & taxes"): do they work as a company / sole trader (toiminimi)
   or as a private person, the Finnish business ID (Y-tunnus) and VAT (ALV) registration.
   Needed before the first payout for companies (Stripe Connect business verification, receipts, the yearly DAC7
   report of the platform's sellers to the tax office); private sitters can skip it.
   Saved per account: petpals:u:<id>:company = { entity: 'company' | 'private', ytunnus: '1234567-1', alv: bool } */
import { ls } from './utils.js';
import { userById, userKey } from './users.js';
import { readAccount } from './account.js';

/** "12345671" / "1234567 1" → "1234567-1"; old 6-digit IDs get their leading zero ("123456-7" → "0123456-7").
    Anything else is returned trimmed, for the error message */
export function normYTunnus(s) {
  const raw = String(s || '').trim();
  const old = /^(\d{6})-(\d)$/.exec(raw);
  if (old) return `0${old[1]}-${old[2]}`;
  const d = raw.replace(/[\s-]/g, '');
  return /^\d{8}$/.test(d) ? `${d.slice(0, 7)}-${d[7]}` : raw;
}

/** Y-tunnus: 7 digits, a dash and a check digit (weights 7 9 10 5 8 4 2, mod 11; remainder 1 is never issued) */
export function validYTunnus(s) {
  const v = normYTunnus(s);
  if (!/^\d{7}-\d$/.test(v)) return false;
  const w = [7, 9, 10, 5, 8, 4, 2];
  const sum = w.reduce((a, k, i) => a + k * Number(v[i]), 0);
  const r = sum % 11;
  if (r === 1) return false;
  return Number(v[8]) === (r === 0 ? 0 : 11 - r);
}

/** Salons are companies by default; sitters and trainers private until they say otherwise */
export const defaultEntity = (role) => (role === 'groomer' ? 'company' : 'private');

/* Sign-up saves the choice (individual / business + Y-tunnus) here too. Accounts made before that have only the Y-tunnus
   in their profile: whoever typed one signed up as a business */
export function companyOf(id) {
  const u = userById(id);
  const v = ls.get(userKey(id, 'company'), null) || {};
  const signupY = readAccount(id).profile?.ytunnus || '';
  return { entity: v.entity || (signupY ? 'company' : defaultEntity(u?.role)), ytunnus: v.ytunnus || (v.entity ? '' : signupY), alv: !!v.alv };
}
export const saveCompany = (id, v) => ls.set(userKey(id, 'company'), { entity: v.entity, ytunnus: normYTunnus(v.ytunnus), alv: !!v.alv });

/** Can money be paid out? A company needs a valid Y-tunnus first; a private person nothing more here */
export const payoutReady = (c) => c.entity !== 'company' || validYTunnus(c.ytunnus);
