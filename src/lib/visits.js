/* PetPals — when the provider actually started and finished each walk / visit of a booking (their "Start" / "Finish"
   in the schedule). Shared through the marketplace store, so the owner sees it live in their dashboard, and the
   provider's schedule comes back with it after a reload.

   m.visitLog: { [offerId]: { [visitN]: { startedAt, endedAt? } } }   visitN = 1 for a single-visit booking
   Backend: one row per visit (offer id, n, started, ended) — the same thing as Time To Pet's check-in / check-out. */
import { readMarket, updateMarket } from './market.js';

export const visits = {
  start(offerId, n = 1, at = Date.now()) {
    if (offerId == null) return;
    updateMarket((m) => {
      m.visitLog = m.visitLog || {};
      const log = (m.visitLog[offerId] = m.visitLog[offerId] || {});
      log[n] = { ...(log[n] || {}), startedAt: log[n]?.startedAt || at };
    });
  },
  finish(offerId, n = 1, at = Date.now()) {
    if (offerId == null) return;
    updateMarket((m) => {
      m.visitLog = m.visitLog || {};
      const log = (m.visitLog[offerId] = m.visitLog[offerId] || {});
      log[n] = { startedAt: log[n]?.startedAt || at, endedAt: at };
    });
  },
};

/** The log of one booking: [{ n, startedAt, endedAt? }] in visit order (empty when nothing was started yet) */
export const visitLogOf = (m, offerId) => Object.entries((m || readMarket()).visitLog?.[offerId] || {})
  .map(([n, v]) => ({ n: Number(n), ...v })).sort((a, b) => a.n - b.n);
/** One visit of a booking: { startedAt, endedAt? } or null */
export const visitOf = (m, offerId, n = 1) => (m || readMarket()).visitLog?.[offerId]?.[n] || null;
