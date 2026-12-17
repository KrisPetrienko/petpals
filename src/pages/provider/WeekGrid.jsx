/* Week × hours grid shared by the groomer and trainer schedules.
   items: [{ id, start, end, status, title, sub, cls }] · click an empty slot → onEmpty(iso, 'HH:MM'), a block → onSelect(id).
   Days off come from d.blocked and are toggled with d.toggleDay. */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { ymd } from '../../lib/utils.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { hhmm, weekStart } from './shared.jsx';

const HOUR_PX = 56;

export const weekRange = (offset) => {
  const start = weekStart(); start.setDate(start.getDate() + offset * 7);
  const end = new Date(start); end.setDate(end.getDate() + 7);
  return { start, end };
};

/* Phones: one day at a time (7 columns of 40 px can't be read), picked in a strip of the week's days */
function useNarrow(q = '(max-width: 640px)') {
  const [m, setM] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(q);
    if (!mq) return undefined;
    const on = () => setM(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [q]);
  return m;
}

const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/* hours (optional): { [jsDay]: { on, from, to } } — weekly days off, greyed non-working time, clicks only within hours */
export default function WeekGrid({ items, selectedId, onSelect, onEmpty, weekOffset, setWeekOffset, dayLabel, hours }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const { start, end } = weekRange(weekOffset);
  const week = Array.from({ length: 7 }, (_, i) => { const x = new Date(start); x.setDate(x.getDate() + i); return x; });
  const narrow = useNarrow();
  const todayIdx = week.findIndex((x) => ymd(x) === ymd(new Date()));
  const [dayIdx, setDayIdx] = useState(todayIdx >= 0 ? todayIdx : 0);
  useEffect(() => { setDayIdx(todayIdx >= 0 ? todayIdx : 0); }, [weekOffset]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = narrow ? [week[dayIdx]] : week;
  const inWeek = items.filter((a) => a.start >= start && a.start < end);
  const hoursOf = (x) => (hours ? hours[x.getDay()] : null);
  const weekOff = (x) => !!hours && !hoursOf(x)?.on;
  // Grid spans the week's working hours (08–21 without a schedule), stretched to fit anything outside them
  const openDays = hours ? days.filter((x) => !weekOff(x)) : [];
  const baseFrom = openDays.length ? Math.floor(Math.min(...openDays.map((x) => toMin(hoursOf(x).from))) / 60) : 8;
  const baseTo = openDays.length ? Math.ceil(Math.max(...openDays.map((x) => toMin(hoursOf(x).to))) / 60) : 21;
  const fromH = Math.min(baseFrom, ...inWeek.map((a) => a.start.getHours()));
  const toH = Math.max(baseTo, fromH + 1, ...inWeek.map((a) => a.end.getHours() + (a.end.getMinutes() ? 1 : 0)));
  const hourRows = Array.from({ length: toH - fromH }, (_, i) => fromH + i);
  const today = ymd(new Date());
  const wrapRef = useRef(null);
  const sel = items.find((a) => a.id === selectedId);
  // hover «cursor» (same as the clinic schedule): a ghost "+ 10:30" in the free half hour under the mouse,
  // a guide line across the week and the time on the hour axis
  const [hover, setHover] = useState(null); // { iso, min, ok } | null
  const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  // Scroll to "now" (or the selected item) when opened
  useEffect(() => {
    const target = sel ? sel.start : new Date();
    wrapRef.current?.scrollTo?.({ top: Math.max(0, (target.getHours() - fromH - 1) * HOUR_PX) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pos = (date) => ((date.getHours() - fromH) * 60 + date.getMinutes()) / 60 * HOUR_PX;
  const posMin = (mins) => (mins - fromH * 60) / 60 * HOUR_PX;

  const minAt = (e) => Math.max(0, Math.floor(((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR_PX) * 60 / 30) * 30) + fromH * 60;
  const canBook = (day, mins) => {
    const iso = ymd(day);
    if (d.blocked.includes(iso) || weekOff(day)) return false;
    const h = hoursOf(day);
    if (h && (mins < toMin(h.from) || mins >= toMin(h.to))) return false;
    const s0 = new Date(day); s0.setHours(0, mins, 0, 0); const s1 = new Date(s0.getTime() + 30 * 60e3);
    return !inWeek.some((a) => ymd(a.start) === iso && a.start < s1 && a.end > s0 && !['noShow', 'cancelled', 'lateCancel'].includes(a.status));
  };
  function onColMove(e, day) {
    if (e.target.closest('.gr-block')) { setHover(null); return; }
    const min = minAt(e);
    setHover((h) => (h && h.iso === ymd(day) && h.min === min ? h : { iso: ymd(day), min, ok: canBook(day, min) }));
  }

  function onColClick(e, day) {
    if (e.target.closest('.gr-block')) return;
    const iso = ymd(day);
    if (d.blocked.includes(iso) || weekOff(day)) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const mins = Math.max(0, Math.floor((y / HOUR_PX) * 60 / 30) * 30) + fromH * 60;
    const h = hoursOf(day);
    if (h && (mins < toMin(h.from) || mins >= toMin(h.to))) return; // outside working hours
    onEmpty(iso, `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`);
  }

  return (
    <>
      <div className="pro-cal-nav" style={{ marginBottom: '1rem' }}>
        <button type="button" className="icon-btn" aria-label={t('gr.cal.prev')} onClick={() => setWeekOffset(weekOffset - 1)}><Icon name="chevron-left" /></button>
        <h2>{f.shortDate(ymd(week[0]))} – {f.shortDate(ymd(week[6]))}</h2>
        {weekOffset !== 0 && <button type="button" className="btn btn--soft btn--xs" onClick={() => setWeekOffset(0)}>{t('gr.cal.thisWeek')}</button>}
        <button type="button" className="icon-btn" aria-label={t('gr.cal.next')} onClick={() => setWeekOffset(weekOffset + 1)}><Icon name="chevron-right" /></button>
      </div>

      {narrow && (
        <div className="gr-daypick" role="tablist">
          {week.map((x, i) => {
            const n = inWeek.filter((a) => ymd(a.start) === ymd(x)).length;
            return (
              <button key={ymd(x)} type="button" role="tab" aria-selected={i === dayIdx} className={ymd(x) === today ? 'is-today' : ''} onClick={() => setDayIdx(i)}>
                <small>{new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(x)}</small><b>{x.getDate()}</b>
                <i>{n ? '•'.repeat(Math.min(n, 3)) : ''}</i>
              </button>
            );
          })}
        </div>
      )}
      <div className="gr-week-wrap" ref={wrapRef} style={{ maxHeight: '70vh', overflowY: 'auto' }}>
        <div className={`gr-week${narrow ? ' gr-week--day' : ''}`} style={{ '--hour': HOUR_PX + 'px' }}>
          <div className="gr-week__corner" />
          {days.map((x) => {
            const iso = ymd(x);
            const off = d.blocked.includes(iso);
            const wOff = weekOff(x);
            return (
              <div key={iso} className={`gr-week__head${iso === today ? ' is-today' : ''}`}>
                <span><b>{new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(x)} {x.getDate()}</b>
                  <small>{wOff ? t('gr.cal.weekOff') : off ? t('gr.cal.closed') : dayLabel(iso, inWeek.filter((a) => ymd(a.start) === iso))}</small></span>
                {/* a weekly day off is changed in the working hours, not per date */}
                {!wOff && (
                  <button type="button" className="icon-btn icon-btn--plain" style={{ width: '1.9rem', height: '1.9rem' }}
                    title={t(off ? 'gr.cal.openDay' : 'gr.cal.closeDay')} aria-label={t(off ? 'gr.cal.openDay' : 'gr.cal.closeDay')}
                    onClick={() => d.toggleDay(iso, f.longDate(iso))}>
                    <Icon name={off ? 'calendar-check' : 'calendar-x'} size="xs" />
                  </button>
                )}
              </div>
            );
          })}

          <div className="gr-week__hours" style={{ height: hourRows.length * HOUR_PX }}>
            {hourRows.map((h, i) => i > 0 && <span key={h} style={{ top: i * HOUR_PX }}>{String(h).padStart(2, '0')}:00</span>)}
            {hover && <b className="gr-week__hlbl" style={{ top: posMin(hover.min) }}>{hm(hover.min)}</b>}
          </div>
          {days.map((x) => {
            const iso = ymd(x);
            const wOff = weekOff(x);
            const off = wOff || d.blocked.includes(iso);
            const h = hoursOf(x);
            return (
              <div key={iso} className={`gr-week__col${off ? ' is-off' : ''}`} data-closed={t(wOff ? 'gr.cal.weekOff' : 'gr.cal.closed')} style={{ height: hourRows.length * HOUR_PX }}
                onClick={(e) => onColClick(e, x)} onMouseMove={(e) => onColMove(e, x)} onMouseLeave={() => setHover(null)}>
                {hover && <span className="gr-week__guide" style={{ top: posMin(hover.min) }} />}
                {hover?.iso === iso && hover.ok && <span className="gr-week__ghost" style={{ top: posMin(hover.min) + 1, height: HOUR_PX / 2 - 2 }}>＋ {hm(hover.min)}</span>}
                {/* greyed time before opening / after closing */}
                {h && !off && posMin(toMin(h.from)) > 0 && <span className="gr-week__shade" style={{ top: 0, height: posMin(toMin(h.from)) }} />}
                {h && !off && posMin(toMin(h.to)) < hourRows.length * HOUR_PX && <span className="gr-week__shade" style={{ top: posMin(toMin(h.to)), bottom: 0 }} />}
                {/* the now line only inside the shown hours (after closing time it would hang under the grid) */}
                {iso === today && new Date().getHours() >= fromH && new Date().getHours() < toH && <span className="gr-week__now" style={{ top: pos(new Date()) }} />}
                {inWeek.filter((a) => ymd(a.start) === iso).map((a) => {
                  const h = Math.max(24, pos(a.end) - pos(a.start) - 2);
                  // a short visit (15–30 min) gets one line "Coco 10:00" — the name alone hid the time
                  const short = h < 46;
                  return (
                    <button key={a.id} type="button" className={`gr-block gr-block--${a.status}${short ? ' gr-block--short' : ''} ${a.cls || ''}`} aria-pressed={selectedId === a.id}
                      style={{ top: pos(a.start), height: h }} title={`${a.title} · ${hhmm(a.start)}–${hhmm(a.end)}${a.sub ? ' · ' + a.sub : ''}`}
                      onClick={() => onSelect(a.id)}>
                      {short ? <><b>{a.title}</b> {hhmm(a.start)}</> : <><b>{a.title}</b>{hhmm(a.start)}–{hhmm(a.end)}{a.sub && <span className="gr-block__sub">{a.sub}</span>}</>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
