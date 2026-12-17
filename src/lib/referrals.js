/* PetPals — "invite a friend" bonuses for owners.

   Every owner has a personal link /r/<CODE>. A friend who signs up through it as an owner gets the market's
   `referralBonus` at once (welcome); the owner who invited them gets the same amount when that friend's first booking
   is paid (the escrow captures it, lib/payments.js). Bonuses pay part of the next bookings automatically: only the
   rest is held on the card. PetPals covers the bonus — the provider always gets the full price.
   A cancelled booking gives the used bonus back.

   No backend yet: the ledger lives in localStorage (`petpals:bonus`: { [userId]: entry[] }), like the rest of the
   marketplace. Each function below is meant to become one backend endpoint.
     entry: { id, type: 'welcome' | 'referral' | 'spent' | 'returned', amount (+ credit / − spent), at, name?, offerId? } */
import { ls } from './utils.js';
import { marketOf, rulesOf } from './markets.js';
import { readAccount } from './account.js';

const LEDGER = 'petpals:bonus';
const PENDING = 'petpals:ref'; // the code of the link someone came through, until they sign up
const EVT = 'petpals:bonus';
const r2 = (n) => Math.round(n * 100) / 100;
// the accounts list of lib/users.js, read here directly (importing users.js would make an import cycle via payments.js)
const USERS = 'petpals:users';
const users = () => { const v = ls.get(USERS, []); return Array.isArray(v) ? v : []; };
const setUser = (id, patch) => ls.set(USERS, users().map((u) => (u.id === id ? { ...u, ...patch } : u)));
/** 'Anna K.' of an account */
export const shortName = (id) => { const p = readAccount(id)?.profile || {}; return `${p.first || ''} ${p.last ? p.last.charAt(0) + '.' : ''}`.trim(); };

const readLedger = () => { const v = ls.get(LEDGER, {}); return v && typeof v === 'object' ? v : {}; };
const add = (uid, entry) => {
  const all = readLedger();
  all[uid] = [{ id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), ...entry, amount: r2(entry.amount) }, ...(all[uid] || [])];
  ls.set(LEDGER, all);
  try { window.dispatchEvent(new Event(EVT)); } catch (_) { /* no window (tests) */ }
};

/** A user's bonus entries, newest first */
export const bonusEntries = (uid) => (uid ? readLedger()[uid] || [] : []);
/** What a user can still spend */
export const bonusBalance = (uid) => r2(bonusEntries(uid).reduce((s, e) => s + e.amount, 0));

/** An owner's invite code: from their account id, so it never changes ("PP-4K9Q2X") */
export const refCode = (uid) => 'PP-' + String(uid || '').replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase();
export const refLink = (uid) => `${window.location.origin}/r/${refCode(uid)}`;
/** Whose code it is (owners only), or null */
export const inviterByCode = (code) => {
  const c = String(code || '').trim().toUpperCase();
  return c ? users().find((u) => u.role === 'owner' && refCode(u.id) === c) || null : null;
};

/** Someone opened an invite link: remember the code until they sign up */
export const rememberRef = (code) => ls.set(PENDING, String(code || '').toUpperCase());
export const pendingRef = () => ls.get(PENDING, null);
export const clearRef = () => ls.del(PENDING);

/** A new owner signed up through a link: their welcome bonus */
export function welcome(user, inviterName) {
  const amount = marketOf(user.market).referralBonus || 0;
  if (amount > 0 && !bonusEntries(user.id).some((e) => e.type === 'welcome')) add(user.id, { type: 'welcome', amount, name: inviterName || '' });
}

/** A payment was captured: if it is the first paid booking of an invited owner, the inviter gets the bonus (once) */
export function rewardInviter(payment) {
  const friend = payment?.ownerId && users().find((u) => u.id === payment.ownerId);
  if (!friend?.refBy || friend.refRewarded) return false;
  const amount = rulesOf(payment).referralBonus || 0;
  setUser(friend.id, { refRewarded: Date.now() });
  if (amount > 0) add(friend.refBy, { type: 'referral', amount, name: shortName(friend.id) });
  return true;
}

/** How much bonus pays for a booking of `amount` (all of the balance, up to the whole price) */
export const bonusFor = (uid, amount) => r2(Math.max(0, Math.min(bonusBalance(uid), amount)));
/** Spend bonus on a booking */
export const spend = (uid, amount, offerId) => { if (uid && amount > 0) add(uid, { type: 'spent', amount: -amount, offerId }); };
/** Give bonus back (a cancelled booking) */
export const giveBack = (uid, amount, offerId) => { if (uid && amount > 0) add(uid, { type: 'returned', amount, offerId }); };

/** The people I invited: [{ id, name, at, rewarded }] */
export const myInvited = (uid) => users().filter((u) => uid && u.refBy === uid)
  .map((u) => ({ id: u.id, name: shortName(u.id), at: u.createdAt, rewarded: !!u.refRewarded }))
  .sort((a, b) => b.at - a.at);

/** Re-render when the ledger changes (this tab or another one) */
export function onBonusChange(fn) {
  const h = (e) => { if (!e.key || e.key === LEDGER || e.type === EVT) fn(); };
  window.addEventListener(EVT, h);
  window.addEventListener('storage', h);
  return () => { window.removeEventListener(EVT, h); window.removeEventListener('storage', h); };
}
