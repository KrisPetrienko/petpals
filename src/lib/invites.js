/* PetPals — direct job offers ("invites"): the owner offers a job to one chosen provider instead of publishing
   it for everyone. Built on the marketplace offers (lib/market.js) so an accepted invite is an ordinary accepted
   offer: it shows in the provider's schedule, the chats and the escrow exactly like one the owner picked.

   offer fields added for an invite:  invite: true, status 'invited' (waiting for the provider),
     method (owner's card label, held when the provider accepts), expiresAt (ms)
     price: by the provider's rates; accepting with a discount lowers it (listPrice = before, discount = EUR off)
     declineReason ('busy' | 'far' | 'pet' | 'price' | 'other') + declineNote when the provider says no
   status flow: invited → accepted (payment held) | declined | expired (no answer in time) | cancelled (owner)

   Every function below is meant to become one backend endpoint (expiry: a scheduled job). */
import { market, readMarket, updateMarket } from './market.js';
import { payments, startOf } from './payments.js';
import { marketCodeOf, marketOf, rulesOf } from './markets.js';

/* The provider's time to answer is the market's inviteHours (or until the job starts, whichever is sooner) */
export const DECLINE_REASONS = ['busy', 'far', 'pet', 'price', 'other'];
const r2 = (n) => Math.round(n * 100) / 100;

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const msg = (who, text) => { const d = new Date(); return { who, text, day: ymd(d), time: hhmm(d), ts: d.getTime() }; };

/** When an invite sent now for this job runs out */
export const inviteExpiry = (job, now = Date.now()) => Math.min(now + rulesOf(job).inviteHours * 3600e3, startOf(job).getTime());
/** Whole hours left to answer (at least 1 while it is still open) */
export const hoursLeft = (o, now = Date.now()) => Math.max(1, Math.ceil((o.expiresAt - now) / 3600e3));

export const invites = {
  /** Owner → one provider. job: the request in offer shape; pro: marketplace identity; price in the market currency */
  send(job, pro, { price, method, text }) {
    return updateMarket((m) => {
      const now = Date.now();
      const code = marketCodeOf(job);
      const o = {
        id: 'i' + now.toString(36) + Math.random().toString(36).slice(2, 6), jobId: job.id, reqId: job.reqId, ownerId: job.ownerId || null, demo: false, invite: true,
        market: code, owner: job.owner, ownerImg: job.ownerImg, pet: job.pet, petImg: job.petImg, species: job.species, svc: job.svc,
        from: job.from, to: job.to, time: job.time, where: job.where, budget: job.budget, notes: job.notes || '',
        pro, price, amount: price, cur: marketOf(code).currency, method, status: 'invited', ts: now, expiresAt: inviteExpiry(job, now),
        ...(job.services ? { services: job.services, size: job.size, flags: job.flags || [], ...(job.svcNames ? { svcNames: job.svcNames } : {}) } : {}),
      };
      m.offers.push(o);
      // the first message always carries the offer: the provider opens it from the chat ("Open the request")
      m.threads[o.id] = [{ ...msg('owner', text || ''), invite: o.id }];
      m.read[`owner:${o.id}`] = m.threads[o.id].length;
      return o.id;
    });
  },
  /** The owner's direct request was for a taken time: they picked one of the salon's free times — the offer moves to it
      (then the salon accepts it as usual) */
  retime(offerId, patch) {
    updateMarket((m) => { const x = m.offers.find((y) => y.id === offerId); if (x) { Object.assign(x, patch); delete x.pick; delete x.slots; delete x.askPick; } });
  },
  /** The time asked for doesn't work for the salon: the owner gets a message with "Choose a time" — a calendar of the
      salon's free days and times (dashboard/modals/PickTimeModal.jsx); their pick comes back for the salon to confirm */
  askPick(offerId, text, len = null) {
    updateMarket((m) => {
      const x = m.offers.find((y) => y.id === offerId);
      if (!x || !['invited', 'pending'].includes(x.status)) return; // a direct request, or my answer to an open one
      x.askPick = true; delete x.pick; delete x.slots;
      if (len) x.len = len;
      m.threads[x.id] = [...(m.threads[x.id] || []), { ...msg('pro', text), reschedule: x.id }];
      m.read[`pro:${x.id}`] = m.threads[x.id].length;
    });
  },
  /** Provider accepts, optionally with a discount (market currency, less than the price): the final price is frozen on the
      owner's card (same escrow as an accepted offer) */
  accept(offerId, text, discount = 0) {
    const o = readMarket().offers.find((x) => x.id === offerId);
    if (!o || o.status !== 'invited') return false;
    const off = Math.min(Math.max(0, r2(Number(discount) || 0)), r2(o.price - 1));
    const price = r2(o.price - off);
    updateMarket((m) => {
      const x = m.offers.find((y) => y.id === offerId);
      if (x) Object.assign(x, { status: 'accepted', ...(off > 0 ? { listPrice: o.price, discount: off, price, amount: price } : {}) });
    });
    payments.authorize({ ...o, price }, { amount: price, method: o.method });
    if (text) market.post(offerId, 'pro', text);
    return true;
  },
  /** Provider declines with a reason (the owner sees it and can publish the request for everyone) */
  decline(offerId, text, reason = 'other', note = '') {
    const o = readMarket().offers.find((x) => x.id === offerId);
    if (!o || o.status !== 'invited') return false;
    updateMarket((m) => { const x = m.offers.find((y) => y.id === offerId); if (x) Object.assign(x, { status: 'declined', declineReason: reason, declineNote: note }); });
    if (text) market.post(offerId, 'pro', text);
    return true;
  },
  /** Scheduled job: invites nobody answered in time expire */
  expireDue(now = Date.now()) {
    const due = readMarket().offers.filter((o) => o.invite && o.status === 'invited' && o.expiresAt <= now);
    if (!due.length) return 0;
    updateMarket((m) => { m.offers.forEach((o) => { if (o.invite && o.status === 'invited' && o.expiresAt <= now) o.status = 'expired'; }); });
    return due.length;
  },
};
