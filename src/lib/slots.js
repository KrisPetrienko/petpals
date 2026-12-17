/* Agreeing on a time in the chat (grooming salons):
   1. The salon answers a request with its free times for the next days — a chat message with time buttons
      (offer.slots, and the message carries the same slots).
   2. The owner taps a time: it is checked against the salon's live schedule, the price is frozen on the card and the
      choice goes to the salon (offer.pick, a chat message with the pick). Only the picked time is held.
   3. The salon sees it checked again (free / taken now) and confirms → the offer is accepted at that time and the
      appointment appears in its calendar. Taken meanwhile → the salon sends new times, the owner picks again
      (the frozen money stays frozen; a cancel before the confirmation gives everything back). */
import { ymd } from './utils.js';

export const MAX_SLOTS = 18; // 3 days × up to 6 times
export const PER_DAY = 6;

const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const asSlot = (s) => ({ start: new Date(s.start), end: new Date(s.end) });

/** Proposed slots as Dates */
export const slotsOf = (o) => (o?.slots || []).map(asSlot);
/** The owner's pick waiting for the salon, as Dates (or null) */
export const pickOf = (o) => (o?.pick && ['pending', 'invited'].includes(o.status) ? asSlot(o.pick) : null); // invited: a direct offer whose time was taken
/** "13:00–14:00" */
export const slotTime = (s) => `${hm(s.start)}–${hm(s.end)}`;
/** The chosen slot as the offer's / request's date and time */
export const slotPatch = (s) => ({ from: ymd(s.start), to: ymd(s.start), time: slotTime(s) });
export const toSlotJson = (s) => ({ start: new Date(s.start).toISOString(), end: new Date(s.end).toISOString() });
export const sameStart = (a, b) => !!a && !!b && +new Date(a.start) === +new Date(b.start);
/** Slots grouped by day: [{ iso, times: [slot] }] */
export const byDay = (list) => {
  const out = [];
  list.forEach((s) => { const iso = ymd(s.start); const g = out.find((x) => x.iso === iso) || (out.push({ iso, times: [] }), out[out.length - 1]); g.times.push(s); });
  return out;
};
