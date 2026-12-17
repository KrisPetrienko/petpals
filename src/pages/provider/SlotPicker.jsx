/* A salon's free times for the next days (from a date on): the request's day first, then the next working days that
   have free time, PER_DAY times each, as long as the services take. All of them are ticked to start with — the salon
   can untick any. Free = inside working hours, not a closed date, nothing else there (d.checkSlot; this job's own
   pick doesn't count). Used by the offer dialog and "Offer other times" in the chat. */
import { useMemo } from 'react';
import Icon from '../../components/Icon.jsx';
import { ymd } from '../../lib/utils.js';
import { MAX_SLOTS, PER_DAY } from '../../lib/slots.js';
import { workRange } from '../groomer/hours.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';

const hm = (x) => `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;

/** [{ iso, off, times: Date[] }] — up to `days` days that have free time (the first day always) */
export function useFreeDays(fromIso, mins, jobId, days = 3) {
  const d = useDash();
  return useMemo(() => {
    if (!fromIso || !d.checkSlot) return [];
    const out = [];
    const todayIso = ymd(new Date());
    const first = new Date(`${fromIso < todayIso ? todayIso : fromIso}T00:00`);
    for (let i = 0; i < 21 && out.length < days; i++) {
      const x = new Date(first); x.setDate(x.getDate() + i);
      const iso = ymd(x);
      const r = workRange(d.hours, iso);
      const off = !r || d.blocked.includes(iso);
      const times = [];
      if (!off) {
        for (let st = r.open; st.getTime() + mins * 60e3 <= r.close.getTime() && times.length < PER_DAY; st = new Date(st.getTime() + 30 * 60e3)) {
          if (st > new Date() && !d.checkSlot(st, new Date(st.getTime() + mins * 60e3), { jobId, context: 'offer' })) times.push(st);
        }
      }
      if (i === 0 || times.length) out.push({ iso, off, times });
    }
    return out;
  }, [fromIso, mins, jobId, days, d.checkSlot, d.hours, d.blocked]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** picked: ISO starts · setPicked · mins: length of one visit · mark: a Date to tag as "asked for" */
export default function SlotPicker({ days, picked, setPicked, mins, mark = null }) {
  const f = useFmt();
  const { t } = f;
  const toggle = (iso) => setPicked((x) => (x.includes(iso) ? x.filter((y) => y !== iso) : x.length >= MAX_SLOTS ? x : [...x, iso]));
  return (
    <>
      {days.map((day) => (
        <div key={day.iso} className="slot-pick__day">
          <span className="slot-pick__date">{f.shortDate(day.iso)}<small>{new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(new Date(day.iso + 'T12:00'))}</small></span>
          <div className="slot-pick__times">
            {day.times.map((st) => {
              const iso = st.toISOString();
              return (
                <button key={iso} type="button" className="slot-chip" aria-pressed={picked.includes(iso)} onClick={() => toggle(iso)}>
                  {hm(st)}{mark && +st === +mark && <em>{t('slot.theirs')}</em>}
                </button>
              );
            })}
            {!day.times.length && <span className="muted" style={{ fontSize: '.78rem' }}>{day.off ? t('slot.dayOff') : t('slot.none')}</span>}
          </div>
        </div>
      ))}
      <p className="muted slot-hold"><Icon name="info" size="xs" /> {t('slot.pickN', { n: picked.length, min: mins })}</p>
    </>
  );
}

/** Every free time of the days, ticked */
export const allTimes = (days) => days.flatMap((x) => x.times.map((st) => st.toISOString()));
