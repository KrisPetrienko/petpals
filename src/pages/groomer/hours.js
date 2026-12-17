/* Salon working hours per weekday. hours: { [jsDay 0=Sun … 6=Sat]: { on, from: 'HH:MM', to: 'HH:MM' } }
   Free slots, the week grid, new appointments and offers on owners' requests all follow this schedule. */
import { ymd } from '../../lib/utils.js';

/* Monday-first order of JS weekdays */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

export const DEFAULT_HOURS = {
  1: { on: true, from: '09:00', to: '20:00' }, 2: { on: true, from: '09:00', to: '20:00' }, 3: { on: true, from: '09:00', to: '20:00' },
  4: { on: true, from: '09:00', to: '20:00' }, 5: { on: true, from: '09:00', to: '20:00' },
  6: { on: true, from: '10:00', to: '18:00' }, 0: { on: false, from: '10:00', to: '16:00' },
};

/* Dog trainers start with Mon–Sat 08:00–21:00 (evening classes) and a short Sunday; Schedule → "Working hours" */
export const TRAINER_DEFAULT_HOURS = {
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((k) => [k, { on: true, from: '08:00', to: '21:00' }])),
  0: { on: true, from: '10:00', to: '16:00' },
};

/* Vet clinics (provider accounts offering vet visits) start with Mon–Fri 08:00–20:00, Sat 09:00–17:00, Sun 10:00–16:00 */
export const VET_DEFAULT_HOURS = {
  ...Object.fromEntries([1, 2, 3, 4, 5].map((k) => [k, { on: true, from: '08:00', to: '20:00' }])),
  6: { on: true, from: '09:00', to: '17:00' }, 0: { on: true, from: '10:00', to: '16:00' },
};

export const toMin = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/** Hours of the weekday of a date (Date or 'YYYY-MM-DD') */
export const dayHours = (hours, date) => hours[(typeof date === 'string' ? new Date(date + 'T00:00') : date).getDay()];

/** Opening / closing Date of a day, or null on a weekly day off */
export function workRange(hours, dateIso) {
  const h = dayHours(hours, dateIso);
  if (!h?.on) return null;
  const base = new Date(dateIso + 'T00:00');
  return { open: new Date(base.getTime() + toMin(h.from) * 60e3), close: new Date(base.getTime() + toMin(h.to) * 60e3) };
}

/**
 * Why [start, end) can't be booked by schedule, or null:
 * 'closed' (a date closed in the calendar) · 'dayOff' (weekly day off) · 'hours' (outside the day's hours)
 */
export function scheduleProblem(hours, blocked, start, end) {
  const iso = ymd(start);
  if (blocked.includes(iso)) return 'closed';
  const r = workRange(hours, iso);
  if (!r) return 'dayOff';
  if (start < r.open || end > r.close) return 'hours';
  return null;
}

/** Validation of an edited schedule: weekdays (jsDay) whose closing time isn't after opening */
export const badDays = (hours) => WEEK.filter((k) => hours[k].on && toMin(hours[k].to) <= toMin(hours[k].from));
