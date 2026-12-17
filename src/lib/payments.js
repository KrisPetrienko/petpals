/* PetPals payments — escrow between owner, platform and provider.

   No backend yet: payments live in the shared marketplace store (localStorage, lib/market.js), so both cabinets
   see the same state. Every exported action below is meant to become ONE backend endpoint (with the payment
   provider — e.g. Stripe Connect — doing the real card hold / capture / refund / payout). The UI only calls these
   functions and reads `payment` objects, so swapping the storage for API calls stays inside this file.

   Flow:  owner accepts an offer  → authorize()  status 'held'      (amount frozen on the owner's card)
          provider finishes work  → markDone()   status 'done'      (owner has confirmHours to confirm or object)
          owner confirms / timeout→ confirm() / settleDue()  'captured'  (fee to PetPals, the rest → provider balance)
          owner objects           → dispute()    status 'disputed'  (money stays frozen until it is resolved)
          dispute settled         → resolve()    'captured' minus a refund, or 'refunded' (the provider gives money
                                                  back, the owner withdraws the complaint, or support decides)
          owner cancels           → cancel()     'refunded' (≥ freeCancelHours before start) or 'captured' for
                                                  lateCancelShare of the amount (the provider's compensation)
          provider withdraws      → payout()     captured payments get paidOutAt
   The fee, hours and shares are the rules of the payment's market (lib/markets.js).

   payment: { id (= offerId), offerId, reqId, market, cur, svc, pet, owner (name), pro: { role, name },
              amount (agreed price, in the market currency `cur`), method (owner's card label), from, to, time,
              status: 'held' | 'done' | 'disputed' | 'captured' | 'refunded',
              charged, refunded, fee, net,                       // set when money moves (market currency)
              bonus, bonusBack,                                  // PetPals bonus that paid part of it / came back on cancel
              heldAt, doneAt, capturedAt, cancelledAt, paidOutAt, payoutId, dispute: { text, at } } */
import { readMarket, updateMarket } from './market.js';
import { marketCodeOf, marketOf, rulesOf } from './markets.js';
import { bonusFor, giveBack, rewardInviter, spend } from './referrals.js';

const r2 = (n) => Math.round(n * 100) / 100;
/** PetPals fee / provider's net of an amount, by the rules of a market (default market when not given) */
export const feeOf = (amount, rules = marketOf()) => r2(amount * rules.fee);
export const netOf = (amount, rules = marketOf()) => r2(amount - feeOf(amount, rules));

/** Start of the booked service ('HH:MM' or 'HH:MM–HH:MM' time) */
export function startOf(p) {
  const t1 = String(p.time || '').split(/[–-]/)[0].trim().slice(0, 5) || '23:59'; // no time: the whole day
  return new Date(`${p.from}T${t1}`);
}

/** What a booking is paid for, by start time: every walk / visit of a series (days × times of the day), every night
    of a stay; anything else is one unit starting at startOf(p). p: { svc, from, to, time } (a payment or a request) */
export function unitStarts(p) {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const days = [];
  for (let d = new Date(p.from + 'T00:00'); d <= new Date((p.to || p.from) + 'T00:00') && days.length < 62; d.setDate(d.getDate() + 1)) days.push(new Date(d));
  if (p.svc === 'boarding' && days.length > 1) {
    const t1 = String(p.time || '').split(/[–-]/)[0].trim().slice(0, 5) || '12:00';
    return days.slice(0, -1).map((d) => new Date(`${iso(d)}T${t1}`)); // one per night
  }
  if (['walking', 'sitting'].includes(p.svc)) {
    const times = String(p.time || '').split(',').map((x) => x.trim().slice(0, 5)).filter((x) => /^\d{2}:\d{2}$/.test(x));
    if (times.length && days.length) return days.flatMap((d) => times.map((t) => new Date(`${iso(d)}T${t}`)));
  }
  return [startOf(p)];
}

/** Cancellation terms for an accepted booking: what goes back to the owner and what is charged.
    starts: one start, or the starts of its units (unitStarts) — then each unit counts on its own: one already begun
    is paid in full, one beginning within freeCancelHours pays lateCancelShare, later ones are refunded in full. */
export function cancelTerms(amount, starts, now = Date.now(), rules = marketOf()) {
  const list = (Array.isArray(starts) ? starts : [starts]).filter(Boolean);
  if (!list.length) return { refund: r2(amount), charge: 0, units: 0 };
  const per = amount / list.length;
  const charge = r2(list.reduce((sum, st) => {
    const h = (st - now) / 3600e3;
    return sum + (list.length > 1 && h <= 0 ? per : h >= rules.freeCancelHours ? 0 : per * rules.lateCancelShare);
  }, 0));
  return { refund: r2(amount - charge), charge, units: list.length };
}

/** Hours left for the owner to confirm a finished job (0 when due) */
export const confirmLeft = (p, now = Date.now()) => (p?.doneAt ? Math.max(0, Math.ceil(rulesOf(p).confirmHours - (now - p.doneAt) / 3600e3)) : null);
/** When a finished job is captured without the owner's answer */
const confirmDue = (p) => p.doneAt + rulesOf(p).confirmHours * 3600e3;

const capture = (p, charged, at) => Object.assign(p, {
  status: 'captured', charged: r2(charged), fee: feeOf(charged, rulesOf(p)), net: netOf(charged, rulesOf(p)), capturedAt: at,
});

export const payments = {
  /** Owner accepted an offer: their bonus pays what it can (lib/referrals.js), the rest is frozen on their card.
      The provider's price, fee and net stay on the full amount: PetPals covers the bonus. → the bonus used */
  authorize(offer, { amount, method }) {
    let used = 0;
    updateMarket((m) => {
      m.payments = m.payments || {};
      if (m.payments[offer.id]) return; // already held (idempotent, like a backend with an idempotency key)
      const code = marketCodeOf(offer);
      m.payments[offer.id] = {
        id: offer.id, offerId: offer.id, reqId: offer.reqId, market: code, cur: marketOf(code).currency, svc: offer.svc, pet: offer.pet, owner: offer.owner,
        ownerId: offer.ownerId || null, pro: { id: offer.pro.id, role: offer.pro.role, name: offer.pro.name }, amount: r2(amount), method,
        from: offer.from, to: offer.to, time: offer.time, status: 'held', heldAt: Date.now(),
      };
      used = offer.ownerId ? bonusFor(offer.ownerId, r2(amount)) : 0;
      if (used) m.payments[offer.id].bonus = used;
    });
    if (used) spend(offer.ownerId, used, offer.id);
    return used;
  },
  /** Provider finished the job — the owner now confirms (or the money is captured after the market's confirmHours) */
  markDone(offerId) {
    return updateMarket((m) => {
      const p = m.payments?.[offerId];
      if (!p || p.status !== 'held') return false;
      Object.assign(p, { status: 'done', doneAt: Date.now() });
      return true;
    });
  },
  /** Owner confirms the job was done: capture the full amount */
  confirm(offerId) {
    const paid = updateMarket((m) => {
      const p = m.payments?.[offerId];
      if (p && (p.status === 'done' || p.status === 'held')) { capture(p, p.amount, Date.now()); return { ...p }; }
      return null;
    });
    if (paid) rewardInviter(paid); // an invited owner's first paid booking → their friend's bonus
  },
  /** Owner reports a problem: the money stays frozen until support resolves it */
  dispute(offerId, text) {
    updateMarket((m) => {
      const p = m.payments?.[offerId];
      if (p && (p.status === 'done' || p.status === 'held')) Object.assign(p, { status: 'disputed', dispute: { text, at: Date.now() } });
    });
  },
  /** A dispute is settled: `refund` goes back to the owner (0 … amount), the rest is captured for the provider.
      by: 'pro' (the provider gave money back) | 'owner' (the owner withdrew the complaint) | 'support'.
      → { refund, charge } or null when the payment isn't disputed. Backend: a partial capture + release of the rest. */
  resolve(offerId, { refund = 0, by }) {
    const res = updateMarket((m) => {
      const p = m.payments?.[offerId];
      if (!p || p.status !== 'disputed') return null;
      const now = Date.now();
      const back = r2(Math.min(p.amount, Math.max(0, Number(refund) || 0)));
      if (back >= p.amount) p.status = 'refunded'; else capture(p, p.amount - back, now);
      const bonusBack = Math.min(p.bonus || 0, back); // the bonus comes back first, like on a cancel
      Object.assign(p, { resolvedAt: now, resolution: { refund: back, by, at: now }, ...(back ? { refunded: back } : {}), ...(bonusBack ? { bonusBack } : {}) });
      return { refund: back, charge: r2(p.amount - back), bonusBack, ownerId: p.ownerId };
    });
    if (res?.bonusBack) giveBack(res.ownerId, res.bonusBack, offerId);
    if (res && res.charge > 0) { const p = readMarket().payments?.[offerId]; if (p) rewardInviter(p); }
    return res;
  },
  /** Owner cancels an accepted booking: release the hold, or charge the late-cancel compensation */
  cancel(offerId, now = Date.now()) {
    const res = updateMarket((m) => {
      const p = m.payments?.[offerId];
      if (!p || p.status !== 'held') return null;
      const { refund, charge } = cancelTerms(p.amount, unitStarts(p), now, rulesOf(p));
      if (charge) capture(p, charge, now); else p.status = 'refunded';
      // the bonus comes back first (up to what is refunded), the card gets the rest
      const back = Math.min(p.bonus || 0, refund);
      Object.assign(p, { refunded: refund, cancelledAt: now, ...(back ? { bonusBack: back } : {}) });
      return { refund, charge, back, ownerId: p.ownerId };
    });
    if (res?.back) giveBack(res.ownerId, res.back, offerId);
    return res;
  },
  /** Not confirmed yet (the salon never confirmed the picked time): the whole amount goes back, no cancellation fee */
  release(offerId, now = Date.now()) {
    const res = updateMarket((m) => {
      const p = m.payments?.[offerId];
      if (!p || p.status !== 'held') return null;
      const back = p.bonus || 0;
      Object.assign(p, { status: 'refunded', refunded: p.amount, cancelledAt: now, ...(back ? { bonusBack: back } : {}) });
      return { refund: p.amount, charge: 0, back, ownerId: p.ownerId };
    });
    if (res?.back) giveBack(res.ownerId, res.back, offerId);
    return res;
  },
  /** The booking moved to another date / time (a picked slot): the escrow follows it */
  retime(offerId, patch) {
    updateMarket((m) => { const p = m.payments?.[offerId]; if (p) Object.assign(p, { from: patch.from, to: patch.to, time: patch.time }); });
  },
  /** Scheduled job on the backend: finished jobs the owner didn't answer within the market's confirmHours are captured */
  settleDue(now = Date.now()) {
    const due = Object.values(readMarket().payments || {}).filter((p) => p.status === 'done' && now >= confirmDue(p));
    if (!due.length) return 0;
    updateMarket((m) => { due.forEach((d) => { const p = m.payments[d.id]; if (p?.status === 'done') capture(p, p.amount, confirmDue(p)); }); });
    due.forEach((d) => rewardInviter(d));
    return due.length;
  },
  /** Provider withdraws their balance: every captured, not yet paid-out payment of this provider */
  /** pro: the provider's identity ({ id, role }) */
  payout(pro) {
    const mine = (p) => (p.pro.id && pro.id ? p.pro.id === pro.id : p.pro.role === pro.role);
    return updateMarket((m) => {
      const list = Object.values(m.payments || {}).filter((p) => mine(p) && p.status === 'captured' && !p.paidOutAt);
      const id = 'po' + Date.now().toString(36);
      list.forEach((p) => Object.assign(p, { paidOutAt: Date.now(), payoutId: id }));
      return { payoutId: id, count: list.length, net: r2(list.reduce((s, p) => s + p.net, 0)) };
    });
  },
};

/* What the owner's CARD carries (the bonus part is PetPals'): held, finally charged, refunded */
export const cardHeld = (p) => r2(p.amount - (p.bonus || 0));
export const cardCharged = (p) => r2(Math.max(0, (p.charged || 0) - ((p.bonus || 0) - (p.bonusBack || 0))));
export const cardRefund = (p) => r2(Math.max(0, (p.refunded || 0) - (p.bonusBack || 0)));

/** The payment of an offer (or null) */
export const paymentOf = (m, offerId) => (offerId != null ? m.payments?.[offerId] || null : null);
