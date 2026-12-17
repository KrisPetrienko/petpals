/* PetPals "marketplace" — the shared state between the owner dashboard, the provider / groomer / trainer
   panels and the home page job board. No backend yet, so it lives in localStorage ('petpals:market')
   and every page re-reads it on change (same tab: custom event, other tabs: 'storage' event).

   Every offer / chat carries `market` (lib/markets.js) — the country whose rules and currency apply.
   offers:  [{ id, market, jobId, reqId (owner request id), ownerId (owner's account), owner, ownerImg, pet, petImg, svc,
               from, to, time, where, budget, pro: { id (provider's account), role, name, img, rating }, price, status, ts,
               services?, size?, flags? (grooming: requested services, pet size S–XL, coat / behaviour flags) }]
            status: pending | accepted | declined | cancelled  (direct job offers add invited | expired, see lib/invites.js)
                    | refused (the provider said no to the request / withdrew their offer: refuseReason, refuseNote, refusedFrom)
                    | void (a refusal the provider took back — ignored everywhere)
   threads: { [offerId]: [{ who: 'owner' | 'pro', text, day, time, img? }] }
   read:    { 'owner:<offerId>' | 'pro:<offerId>': number of messages already seen }
   checklists: { [reqId]: { items: [{ id, text, time }], done: { [YYYY-MM-DD]: { [itemId]: 'HH:MM' } } } }
            the owner writes the daily care checklist of a boarding / sitting request (and may edit it later);
            the provider whose offer was accepted ticks items off, per day — the owner sees when each was done
   payments: { [offerId]: payment } — escrow for accepted offers, see lib/payments.js
   dms:     { [chatId]: { id, ownerId, owner, ownerImg, pro, ts, reqId? } } — a chat an owner started with a provider from their
            profile (no request yet); its messages are threads[chatId] like any offer's */
import { slotPatch, toSlotJson } from './slots.js';
import { useEffect, useState } from 'react';
import { toEur } from './utils.js';
import { marketCodeOf } from './markets.js';

const KEY = 'petpals:market';
const EVT = 'petpals:market';
const empty = () => ({ offers: [], threads: {}, read: {}, checklists: {}, payments: {}, dms: {} });
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function readMarket() {
  try { return { ...empty(), ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (_) { return empty(); }
}
function save(m) {
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) { /* storage full or unavailable */ }
  window.dispatchEvent(new Event(EVT));
}
function update(fn) { const m = readMarket(); const out = fn(m); save(m); return out; }
/** Read-modify-write of the shared store (used by lib/payments.js) */
export const updateMarket = update;

/** Live marketplace state for a component */
export function useMarket() {
  const [m, setM] = useState(readMarket);
  useEffect(() => {
    const refresh = () => setM(readMarket());
    const onStorage = (e) => { if (e.key === KEY) refresh(); };
    window.addEventListener(EVT, refresh);
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(EVT, refresh); window.removeEventListener('storage', onStorage); };
  }, []);
  return m;
}

const msg = (who, text, img) => { const d = new Date(); return { who, text, day: ymd(d), time: hhmm(d), ts: d.getTime(), ...(img ? { img } : {}) }; };
// Offers are matched by the provider's account id (renaming the profile keeps them)
export const sameProvider = (a, b) => !!(a && b && (a.id && b.id ? a.id === b.id : a.role === b.role));
export const isOwnJob = (jobId) => String(jobId).startsWith('own-');

/** When a request / job starts (its first day + the first time, "08:00–09:00, 18:00–19:00" → 08:00) */
export const jobStart = (j) => new Date(`${j.from}T${String(j.time || '').split(/[–-]/)[0].trim().slice(0, 5) || '23:59'}`); // no time (grooming, any time): the whole day
/** Still open for providers: it hasn't started yet (requests that started without anyone chosen leave the board) */
export const jobOpen = (j, now = Date.now()) => jobStart(j).getTime() > now;

/** Number of messages from the other side that `who` hasn't seen yet */
export function unreadOf(m, offerId, who) {
  const list = m.threads[offerId] || [];
  return list.slice(m.read[`${who}:${offerId}`] || 0).filter((x) => x.who !== who).length;
}

export const market = {
  /** A chat between an owner and a provider (owner: { id, name, img }, pro: identity): the general one, or about one
      request (reqId) — e.g. a question from the job board. Returns the chat id */
  dm(owner, pro, reqId = null) {
    return update((m) => {
      m.dms = m.dms || {};
      // one chat per topic: a question about a request has its own, the general one (no request) its own
      const id = `d${owner.id}_${pro.id}${reqId != null ? '_r' + reqId : ''}`;
      if (!m.dms[id]) m.dms[id] = { id, market: marketCodeOf(owner), ownerId: owner.id, owner: owner.name, ownerImg: owner.img, pro, ts: Date.now(), ...(reqId != null ? { reqId } : {}) };
      m.threads[id] = m.threads[id] || [];
      return id;
    });
  },
  /** A provider sends (or updates) an offer on an open request */
  /* amount + cur: exactly what the provider wants to receive; price: the same in EUR at offer time (fallback) */
  /* plan (a trainer's answer to an open training request): { course, title, sessions: [{ topic, min, place }], first: iso }
     — the first session sets the booking's date and time */
  /* askPick (a salon, the asked time doesn't work or there is none): no times in the offer — the owner gets the salon's
     calendar (free days and times, weeks ahead) and picks; len: how long the booking takes, minutes */
  offer(job, pro, { price, amount, cur, msg: text, slots = null, plan = null, askPick = false, len = null }) {
    return update((m) => {
      let o = m.offers.find((x) => x.jobId === job.id && sameProvider(x.pro, pro) && !['cancelled', 'void'].includes(x.status));
      if (o) {
        Object.assign(o, { price, amount, cur, status: 'pending', ts: Date.now() });
        delete o.slots; delete o.pick;
      } else {
        o = {
          id: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), jobId: job.id,
          reqId: isOwnJob(job.id) ? Number(String(job.id).slice(4)) : null, demo: !isOwnJob(job.id),
          market: marketCodeOf(job), ownerId: job.ownerId || null, owner: job.owner, ownerImg: job.ownerImg, pet: job.pet, petImg: job.petImg, svc: job.svc, species: job.species,
          from: job.from, to: job.to, time: job.time, where: job.where, budget: job.budget, pro, price, amount, cur, status: 'pending', ts: Date.now(),
          ...(job.services ? { services: job.services, size: job.size, flags: job.flags || [], ...(job.svcNames ? { svcNames: job.svcNames } : {}) } : {}), // grooming details
        };
        m.offers.push(o);
        m.threads[o.id] = [];
      }
      // times the salon proposes (lib/slots.js): on the offer and as buttons in the chat message
      if (slots?.length) o.slots = slots;
      if (askPick) { o.askPick = true; o.len = len || 60; delete o.slots; delete o.pick; } else delete o.askPick;
      if (plan) {
        o.plan = plan;
        if (plan.first) {
          const st = new Date(plan.first), en = new Date(st.getTime() + (plan.sessions?.[0]?.min || 60) * 60e3);
          const hm = (x) => `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
          const day = `${st.getFullYear()}-${String(st.getMonth() + 1).padStart(2, '0')}-${String(st.getDate()).padStart(2, '0')}`;
          Object.assign(o, { from: day, to: day, time: `${hm(st)}–${hm(en)}` });
        }
      } else delete o.plan;
      m.threads[o.id].push(askPick ? { ...msg('pro', text), reschedule: o.id } : slots?.length ? { ...msg('pro', text), slots } : msg('pro', text));
      m.read[`pro:${o.id}`] = m.threads[o.id].length;
      return o.id;
    });
  },
  /** Provider says no to a request (new: no offer yet, or withdraws a pending offer) with a reason and a comment;
      the owner gets the comment in the chat and sees the refusal on the request */
  refuse(job, pro, { reason, note, text }) {
    return update((m) => {
      let o = m.offers.find((x) => x.jobId === job.id && sameProvider(x.pro, pro) && !['cancelled', 'void'].includes(x.status));
      if (o && o.status !== 'pending') return null; // accepted / declined / already refused: nothing to refuse
      if (!o) {
        o = {
          id: 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), jobId: job.id,
          reqId: isOwnJob(job.id) ? Number(String(job.id).slice(4)) : null, demo: !isOwnJob(job.id),
          market: marketCodeOf(job), ownerId: job.ownerId || null, owner: job.owner, ownerImg: job.ownerImg, pet: job.pet, petImg: job.petImg, svc: job.svc, species: job.species,
          from: job.from, to: job.to, time: job.time, where: job.where, budget: job.budget, pro, price: null,
        };
        m.offers.push(o);
        m.threads[o.id] = [];
      }
      Object.assign(o, { refusedFrom: o.status || 'new', status: 'refused', refuseReason: reason, refuseNote: note, ts: Date.now() });
      if (text) { m.threads[o.id] = [...(m.threads[o.id] || []), msg('pro', text)]; m.read[`pro:${o.id}`] = m.threads[o.id].length; }
      return o.id;
    });
  },
  /** The provider cancels a booking (an accepted offer, or a picked time not confirmed yet): the owner gets the reason in
      the chat; the request opens again and the offers the owner turned down for this one come back (cancelledBy: 'pro') */
  proCancel(offerId, { reason, note, text }) {
    return update((m) => {
      const o = m.offers.find((x) => x.id === offerId);
      if (!o || !['accepted', 'pending'].includes(o.status)) return null;
      Object.assign(o, { cancelledFrom: o.status, status: 'cancelled', cancelledBy: 'pro', cancelReason: reason, cancelNote: note, cancelledAt: Date.now(), ts: Date.now() });
      delete o.pick;
      m.offers.forEach((x) => { if (x.jobId === o.jobId && x.id !== o.id && x.status === 'declined' && x.chosenOther) { x.status = 'pending'; delete x.chosenOther; } });
      if (text) { m.threads[o.id] = [...(m.threads[o.id] || []), msg('pro', text)]; m.read[`pro:${o.id}`] = m.threads[o.id].length; }
      return o.id;
    });
  },
  /** The provider takes a refusal back (the request is new for them again) */
  unrefuse(offerId) { update((m) => { const o = m.offers.find((x) => x.id === offerId); if (o?.status === 'refused') o.status = 'void'; }); },
  /** Owner accepts one offer: the others on the same request are declined */
  accept(offerId, note, slot = null) {
    update((m) => {
      const o = m.offers.find((x) => x.id === offerId);
      if (!o) return;
      // the owner picked one of the proposed (or now free) times: it becomes the booking's date and time
      if (slot) { Object.assign(o, slotPatch(slot), { chosenSlot: true }); delete o.pick; }
      m.offers.forEach((x) => {
        if (x.jobId === o.jobId && x.id !== o.id && x.status === 'pending') Object.assign(x, { status: 'declined', chosenOther: true });
      });
      o.status = 'accepted';
      if (note) { m.threads[o.id] = [...(m.threads[o.id] || []), msg('owner', note)]; m.read[`owner:${o.id}`] = m.threads[o.id].length; }
    });
  },
  /** The salon sends (new) free times in the chat: buttons the owner taps; a previous pick is dropped */
  proposeTimes(offerId, text, slots) {
    update((m) => {
      const o = m.offers.find((x) => x.id === offerId);
      if (!o || !['pending', 'invited'].includes(o.status)) return; // invited: the time asked for directly is taken
      o.slots = slots.map(toSlotJson);
      delete o.pick;
      m.threads[o.id] = [...(m.threads[o.id] || []), { ...msg('pro', text), slots: o.slots }];
      m.read[`pro:${o.id}`] = m.threads[o.id].length;
    });
  },
  /** The owner picked one of the times (paid = frozen): it waits for the salon's confirmation */
  pick(offerId, slot, text) {
    update((m) => {
      const o = m.offers.find((x) => x.id === offerId);
      if (!o || !['pending', 'invited'].includes(o.status)) return;
      o.pick = toSlotJson(slot);
      m.threads[o.id] = [...(m.threads[o.id] || []), { ...msg('owner', text), pick: o.pick }];
      m.read[`owner:${o.id}`] = m.threads[o.id].length;
    });
  },
  /** The provider renamed themselves / changed photo in My profile → owners see the new name on their offers */
  renamePro(pro) {
    const m = readMarket();
    const mine = (o) => sameProvider(o.pro, pro);
    if (!m.offers.some((o) => mine(o) && (o.pro.name !== pro.name || o.pro.img !== pro.img))) return;
    update((x) => {
      x.offers.forEach((o) => { if (mine(o)) o.pro = { ...o.pro, name: pro.name, img: pro.img }; });
      Object.values(x.dms || {}).forEach((c) => { if (sameProvider(c.pro, pro)) c.pro = { ...c.pro, name: pro.name, img: pro.img }; });
      Object.values(x.payments || {}).forEach((p) => { if (sameProvider(p.pro, pro)) p.pro = { ...p.pro, name: pro.name }; });
    });
  },
  /** The owner renamed themselves / changed photo in My profile → providers see the new name in offers, chats, payments */
  renameOwner({ id, name, img }) {
    const m = readMarket();
    const stale = m.offers.some((o) => o.ownerId === id && (o.owner !== name || o.ownerImg !== img))
      || Object.values(m.dms || {}).some((c) => c.ownerId === id && (c.owner !== name || c.ownerImg !== img));
    if (!stale) return;
    update((x) => {
      x.offers.forEach((o) => { if (o.ownerId === id) Object.assign(o, { owner: name, ownerImg: img }); });
      Object.values(x.dms || {}).forEach((c) => { if (c.ownerId === id) Object.assign(c, { owner: name, ownerImg: img }); });
      Object.values(x.payments || {}).forEach((p) => { if (p.ownerId === id) p.owner = name; });
    });
  },
  decline(offerId) { update((m) => { const o = m.offers.find((x) => x.id === offerId); if (o) o.status = 'declined'; }); },
  /** Owner cancelled the request: every offer on it is cancelled, providers get a message and see the reason
      (cancelReason: key of the owner's CANCEL_REASONS, cancelNote: their comment, cancelledAt) */
  cancelRequest(reqId, note, { reason = null, comment = '' } = {}) {
    update((m) => {
      m.offers.filter((o) => o.reqId === reqId && ['pending', 'accepted', 'invited'].includes(o.status)).forEach((o) => {
        Object.assign(o, { cancelledFrom: o.status, status: 'cancelled', cancelReason: reason, cancelNote: comment, cancelledAt: Date.now() });
        if (note) m.threads[o.id] = [...(m.threads[o.id] || []), msg('owner', note)];
      });
    });
  },
  /** The sitter confirmed the pet has arrived for the stay: from now on the owner can't cancel the booking */
  checkIn(offerId, at = Date.now()) {
    update((m) => { const o = m.offers.find((x) => x.id === offerId); if (o) o.checkedInAt = at; });
  },
  post(offerId, who, text, img) {
    update((m) => {
      m.threads[offerId] = [...(m.threads[offerId] || []), msg(who, text, img)];
      m.read[`${who}:${offerId}`] = m.threads[offerId].length;
    });
  },
  markRead(offerId, who) {
    const m = readMarket();
    if ((m.read[`${who}:${offerId}`] || 0) === (m.threads[offerId] || []).length) return;
    update((x) => { x.read[`${who}:${offerId}`] = (x.threads[offerId] || []).length; });
  },
  /** Owner creates / edits the checklist of a request; ticks of items that still exist are kept */
  setChecklist(reqId, items) {
    update((m) => {
      const ids = new Set(items.map((it) => it.id));
      const done = Object.fromEntries(Object.entries(m.checklists[reqId]?.done || {})
        .map(([day, marks]) => [day, Object.fromEntries(Object.entries(marks).filter(([id]) => ids.has(id)))]));
      m.checklists[reqId] = { items, done };
    });
  },
  /** Provider ticks / unticks an item for a day (the time it was ticked is kept for the owner) */
  toggleCheck(reqId, itemId, day) {
    update((m) => {
      const cl = m.checklists[reqId];
      if (!cl) return;
      const marks = { ...(cl.done[day] || {}) };
      if (marks[itemId]) delete marks[itemId]; else marks[itemId] = hhmm(new Date());
      cl.done = { ...cl.done, [day]: marks };
    });
  },
};

/** A declined offer on a published request: true = the owner chose another provider, false = the owner just declined it.
    Older data has no flag: someone else's offer on the same request was accepted */
export const choseOther = (m, x) => !!(x.chosenOther || m.offers.some((o) => o.jobId === x.jobId && o.id !== x.id && o.status === 'accepted'));
/** i18n suffix of the owner's answer to my offer: accepted | declined (chose another) | declinedByOwner | cancelled … */
export const offerStatusKey = (m, x) => (x.status === 'cancelled' && x.cancelledBy === 'pro' ? 'cancelledByMe'
  : x.status === 'declined' && !x.invite && !choseOther(m, x) ? 'declinedByOwner' : x.status);

/** Checklist of a request: { items, done } or null */
export const checklistOf = (m, reqId) => (reqId != null && m.checklists?.[reqId]?.items?.length ? m.checklists[reqId] : null);

/** New checklist item id */
export const checkId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** An offer's amount in EUR at today's world rate (it was typed in the provider's currency) */
export const offerEur = (o) => (o && o.amount != null && o.cur ? toEur(o.amount, o.cur) : o?.price || 0);

/** Chat-shaped message tuple [who, text, day, time, img] from a thread entry, seen by `me` */
// [who, text, day, time, img, ts, extra] — extra: { slots } time buttons / { pick } a chosen time (lib/slots.js) /
// { invite } the direct job offer this message came with (a card that opens it in the provider's Requests)
export const toMsg = (x, me) => [x.who === me ? 'me' : 'them', x.text, x.day, x.time, x.img, x.ts,
  x.slots || x.pick || x.invite || x.reschedule ? { slots: x.slots || null, pick: x.pick || null, invite: x.invite || null, reschedule: x.reschedule || null } : null];
