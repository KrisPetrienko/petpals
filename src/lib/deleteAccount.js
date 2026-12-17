/* PetPals — deleting one's own account (2026-12-14, user: «удаление … вы уверены? введите данный код»).
   Not possible while something is unfinished: a booked order not settled (money frozen, done but not confirmed, a dispute),
   a vet visit booked / under way / with a bill waiting, or (providers) earnings not paid out and nowhere to send them.
   Deleted for good: the account (login, profile, photo, password), pets, cards, requests, listing, prices, clinic profile —
   every 'petpals:…' key of this account. Open offers / requests / questions are withdrawn.
   Kept, without the name (GDPR erasure + the chat rule "history is kept for disputes" + bookkeeping): chat messages,
   reviews, past orders and payments — the person shows as `gone` ("Deleted user"), their photo as "?". */
import { readAccount } from './account.js';
import { readMarket, updateMarket } from './market.js';
import { payments } from './payments.js';
import { readPayout } from './payout.js';
import { initialsAvatar, ls } from './utils.js';
import { readUsers, signOut, userById } from './users.js';

const VET = 'petpals:vet';
const SETTLED = ['captured', 'refunded'];
const OPEN = ['pending', 'invited', 'offered', 'new'];

const isMe = (uid) => (o) => o.ownerId === uid || o.pro?.id === uid;

/** What stops the deletion now: [{ key, n, amount? }] (empty = can delete) + money that will be paid out */
export function deleteBlockers(uid) {
  const u = userById(uid);
  if (!u) return { blockers: [], payout: 0 };
  const m = readMarket();
  const pay = m.payments || {};
  const mine = isMe(uid);
  const out = [];
  // booked orders not settled yet (accepted; money frozen, done, disputed)
  const orders = (m.offers || []).filter((o) => mine(o) && o.status === 'accepted' && !SETTLED.includes(pay[o.id]?.status));
  const disputes = orders.filter((o) => pay[o.id]?.status === 'disputed');
  if (disputes.length) out.push({ key: 'dispute', n: disputes.length });
  if (orders.length - disputes.length) out.push({ key: 'orders', n: orders.length - disputes.length });
  // vet visits (owner or clinic): booked / at the clinic / a bill waiting for the owner's OK
  const v = ls.get(VET, { cases: [] }) || { cases: [] };
  const visits = (v.cases || []).filter((c) => (c.ownerId === uid || c.clinicId === uid)
    && (['booked', 'now'].includes(c.status) || (c.status === 'closed' && c.settle?.need && !c.settle?.confirmedAt)));
  if (visits.length) out.push({ key: 'visits', n: visits.length });
  // providers: earnings not paid out — paid out on deletion if there is a payout account, otherwise add one first
  let payoutSum = 0;
  if (u.role !== 'owner') {
    const unpaid = Object.values(pay).filter((p) => p.pro?.id === uid && p.status === 'captured' && !p.paidOutAt);
    payoutSum = Math.round(unpaid.reduce((s, p) => s + (Number(p.net) || 0), 0) * 100) / 100;
    if (payoutSum > 0 && !readPayout(readAccount(uid))) out.push({ key: 'payout', n: unpaid.length, amount: payoutSum });
  }
  return { blockers: out, payout: payoutSum };
}

const SKIP = ['petpals:market', 'petpals:vet', 'petpals:users'];
/* Remove the entries whose key matches `gone(id)` from every 'petpals:…' value shaped { [userId]: … } */
function dropFromMaps(gone) {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('petpals:') && !SKIP.includes(k)).forEach((k) => {
      const v = ls.get(k, null);
      if (!v || typeof v !== 'object' || Array.isArray(v)) return;
      const bad = Object.keys(v).filter(gone);
      if (!bad.length) return;
      bad.forEach((id) => delete v[id]);
      ls.set(k, v);
    });
  } catch (_) { /* storage unavailable */ }
}

/** Requests (and bonuses) left behind by accounts that no longer exist — e.g. deleted before this cleanup existed.
    Run once when the app starts: the home page and the providers' feeds never show a request of a deleted account. */
export function purgeOrphans() {
  const users = readUsers();
  if (!users.length) return; // demo world not built yet
  const ids = new Set(users.map((u) => u.id));
  ['petpals:openRequests', 'petpals:ownerRequests', 'petpals:bonus'].forEach((k) => {
    const v = ls.get(k, null);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return;
    const bad = Object.keys(v).filter((id) => !ids.has(id));
    if (!bad.length) return;
    bad.forEach((id) => delete v[id]);
    ls.set(k, v);
  });
}

/** A code to type back: 6 letters / digits without look-alikes (0/O, 1/I/L) */
export function deleteCode() {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join('');
}

/** Delete the account `uid`. `gone` = the localized "Deleted user". Returns false when something still blocks it. */
export function deleteAccount(uid, gone) {
  const u = userById(uid);
  if (!u || deleteBlockers(uid).blockers.length) return false;
  const img = initialsAvatar('?', '');
  // 1. earnings go to the saved payout account
  if (u.role !== 'owner') payments.payout({ id: uid, role: u.role });
  // 2. the market: open things withdrawn, the name and photo taken off everything that stays
  updateMarket((m) => {
    const mine = isMe(uid);
    (m.offers || []).forEach((o) => {
      if (!mine(o)) return;
      if (OPEN.includes(o.status)) o.status = 'void';
      if (o.ownerId === uid) Object.assign(o, { owner: gone, ownerImg: img, addr: '', phone: '' });
      if (o.pro?.id === uid) o.pro = { ...o.pro, name: gone, img, slug: null };
    });
    Object.values(m.dms || {}).forEach((c) => {
      if (c.ownerId === uid) Object.assign(c, { owner: gone, ownerImg: img });
      if (c.pro?.id === uid) c.pro = { ...c.pro, name: gone, img, slug: null };
    });
    (m.reviews || []).forEach((r) => {
      if (r.ownerId === uid) Object.assign(r, { owner: gone, ownerImg: img });
      if (r.pro?.id === uid) r.pro = { ...r.pro, name: gone };
    });
    Object.values(m.payments || {}).forEach((p) => {
      if (p.pro?.id === uid) p.pro = { ...p.pro, name: gone };
      if ((m.offers || []).some((o) => o.id === p.offerId && o.ownerId === uid)) Object.assign(p, { owner: gone, method: '' });
    });
  });
  // 3. vet: open questions cancelled, names off the rest
  const v = ls.get(VET, null);
  if (v?.cases) {
    v.cases.forEach((c) => {
      if (c.ownerId !== uid && c.clinicId !== uid) return;
      if (['new', 'est'].includes(c.status)) Object.assign(c, { status: 'cancelled', cancelledBy: c.ownerId === uid ? 'owner' : 'clinic', cancelledAt: Date.now() });
      if (c.ownerId === uid) c.owner = { ...(c.owner || {}), name: gone, img, phone: '' };
      if (c.clinicId === uid) c.clinic = gone;
    });
    ls.set(VET, v);
  }
  // 4. shared maps keyed by account id ({ [userId]: … }: published requests on the home page 'petpals:openRequests',
  //    'petpals:ownerRequests', the bonus ledger 'petpals:bonus', any future one): this account's entry goes
  dropFromMaps((id) => id === uid);
  // 5. everything kept under this account's id, then the account itself
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('petpals:') && k.includes(uid)).forEach((k) => localStorage.removeItem(k));
    if (ls.get('petpals:lastUid', null) === uid) localStorage.removeItem('petpals:lastUid');
  } catch (_) { /* storage unavailable */ }
  ls.set('petpals:users', readUsers().filter((x) => x.id !== uid));
  signOut();
  try { window.dispatchEvent(new Event('petpals:market')); window.dispatchEvent(new Event('petpals:vet')); } catch (_) { /* no window */ }
  return true;
}
