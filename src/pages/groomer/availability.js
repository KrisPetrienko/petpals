/* Free time of a groomer's salon, a dog trainer or a vet clinic as owners see it on the home page search — the same rules as their
   own cabinet: working hours (hours.js), dates closed in the calendar, and taken times.
   Taken times = the cabinet's appointments / sessions + offers waiting for the owner's answer; the cabinet saves them
   as userKey(id, 'busy') whenever they change. A demo account whose cabinet was never opened uses its demo schedule;
   owners' accepted / pending offers the cabinet hasn't picked up yet are added from the marketplace.
   No backend yet: everything comes from this browser's localStorage. */
import { ls } from '../../lib/utils.js';
import { userById, userKey } from '../../lib/users.js';
import { readMarket } from '../../lib/market.js';
import { startOf } from '../../lib/payments.js';
import { DEFAULT_HOURS, TRAINER_DEFAULT_HOURS, VET_DEFAULT_HOURS, scheduleProblem } from './hours.js';
import { pickOf } from '../../lib/slots.js';
import { ymd } from '../../lib/utils.js';
import { ACTIVE_ST, freeSlots, overlaps } from './shared.jsx';
import { readVet } from '../../lib/vet.js';

export const busyKey = (id) => userKey(id, 'busy');

/* Per kind: default weekly hours, where its closed dates live (cabinet storage prefix), slot length (min).
   'vet' = a vet clinic (30-min appointments) */
const PANEL = {
  groomer: { hours: DEFAULT_HOURS, store: 'gr', len: 60 },
  trainer: { hours: TRAINER_DEFAULT_HOURS, store: 'tr', len: 60 },
  vet: { hours: VET_DEFAULT_HOURS, store: 'pro', len: 30 },
};
export const hasFreeTimes = (panel) => !!PANEL[panel];

/** The cabinet's weekly hours (saved over its default) */
export const hoursOf = (id, panel) => ({ ...PANEL[panel].hours, ...(ls.get(userKey(id, 'hours'), {}) || {}) });

/** Length of one appointment of this kind, minutes */
export const slotLen = (panel) => PANEL[panel]?.len || 60;

/** Times the account is taken: [{ start: Date, end: Date, status }] */
export function busyOf(id, panel) {
  const u = userById(id);
  if (!u || !PANEL[panel]) return [];
  const saved = ls.get(busyKey(id), null);
  // the cabinet hasn't saved its taken times yet (never opened since the demo was built): its stored appointments
  const appts = ls.get(userKey(id, 'appts'), null);
  const list = Array.isArray(saved)
    ? saved.map((s) => ({ start: new Date(s.start), end: new Date(s.end), status: 'booked', offerId: s.offerId || null }))
    : Array.isArray(appts) ? appts.filter((a) => ACTIVE_ST.includes(a.status) && a.start && a.end)
      .map((a) => ({ start: new Date(a.start), end: new Date(a.end), status: 'booked', offerId: a.offerId || null })) : [];
  const seen = new Set(list.map((x) => x.offerId).filter(Boolean));
  // a clinic: every visit booked on its board (owners' bookings and the ones it booked itself), as they are right now
  if (panel === 'vet') {
    readVet().cases.filter((c) => c.clinicId === id && ['booked', 'now'].includes(c.status) && c.booking?.slot && !seen.has('vet:' + c.id)).forEach((c) => {
      const start = new Date(c.booking.slot);
      list.push({ start, end: new Date(start.getTime() + slotLen(panel) * 60e3), status: 'booked', offerId: 'vet:' + c.id });
    });
  }
  readMarket().offers
    .filter((o) => o.pro?.id === id && ['accepted', 'pending'].includes(o.status) && !seen.has(o.id))
    .forEach((o) => {
      // proposed times are not held — only the one the owner picked, until the salon confirms it
      if (o.status === 'pending' && (o.slots?.length || o.askPick)) { const pk = pickOf(o); if (pk) list.push({ ...pk, status: 'held', offerId: o.id }); return; }
      const start = startOf(o);
      const t2 = String(o.time || '').split(/[–-]/)[1]?.trim().slice(0, 5);
      const end = t2 ? new Date(`${o.from}T${t2}`) : null;
      list.push({ start, end: end > start ? end : new Date(start.getTime() + slotLen(panel) * 60e3), status: 'booked', offerId: o.id });
    });
  return list;
}

/** Free start times on a date (every 30 min, slots of slotLen minutes, from now on) — Date[] */
export function freeTimes(id, dateIso, panel = 'groomer') {
  if (!PANEL[panel]) return [];
  const blocked = ls.get(`${userKey(id, PANEL[panel].store)}:blocked`, []);
  return freeSlots(dateIso, busyOf(id, panel), Array.isArray(blocked) ? blocked : [], hoursOf(id, panel), 30, slotLen(panel));
}

const blockedOf = (id, panel) => { const b = ls.get(`${userKey(id, PANEL[panel].store)}:blocked`, []); return Array.isArray(b) ? b : []; };

/** Is [start, end) bookable at this provider right now? Working hours, closed dates, nothing else there
    (the holds of offerId itself don't count — they are the owner's own). Checked again at the moment of booking. */
export function slotFree(id, panel, start, end, offerId = null) {
  if (!PANEL[panel] || !(start > new Date())) return false;
  if (scheduleProblem(hoursOf(id, panel), blockedOf(id, panel), start, end)) return false;
  return !busyOf(id, panel).some((b) => (!offerId || b.offerId !== offerId) && overlaps(b, { start, end }));
}

/** Free times of the given length from a date on (that day first, then the next days): [{ iso, times: [{ start, end }] }] */
export function freeAlternatives(id, panel, fromIso, lenMin, offerId = null, { days = 3, look = 14, max = 8 } = {}) {
  if (!PANEL[panel]) return [];
  const out = [];
  const first = new Date(`${fromIso < ymd(new Date()) ? ymd(new Date()) : fromIso}T00:00`);
  const busy = busyOf(id, panel).filter((b) => !offerId || b.offerId !== offerId);
  for (let i = 0; i < look && out.length < days; i++) {
    const x = new Date(first); x.setDate(x.getDate() + i);
    const iso = ymd(x);
    const starts = freeSlots(iso, busy, blockedOf(id, panel), hoursOf(id, panel), 30, lenMin);
    if (starts.length) out.push({ iso, times: starts.slice(0, max).map((st) => ({ start: st, end: new Date(st.getTime() + lenMin * 60e3) })) });
  }
  return out;
}
