/* Month calendar with bookings, boarding stays and days off; day panel with details. */
import { useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { toDate, ymd } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { capFirst, hhmm, kindOf, mapsUrl, ownerOf, weekStart } from '../shared.jsx';
import { OrderLine } from './Today.jsx';
import { stayIncludes } from './Care.jsx';

/* Colour kinds booked on a day (max 3 cells), used by the month grid and the week strip */
export function dayKinds(iso, d) {
  const kinds = d.bookings.filter((b) => ymd(b.start) === iso || (b.svc === 'boarding' && toDate(iso) >= toDate(ymd(b.start)) && toDate(iso) <= toDate(ymd(b.end))))
    .map((b) => kindOf(b.svc));
  if (d.guests.some((g) => stayIncludes(g, iso))) kinds.push('board');
  // vet clinic: its visits from the board (lib/vet.js), coloured by state
  (d.vetVisits || []).filter((v) => ymd(v.start) === iso).forEach((v) => kinds.push('vt-' + v.status));
  return [...new Set(kinds)].slice(0, 3);
}

export function Legend() {
  const { t } = useFmt();
  const d = useDash();
  if (d.vetVisits) return (
    <div className="pro-legend">
      {['booked', 'now', 'closed'].map((st) => <span key={st}><i style={{ background: `var(--vt-${st})` }} />{t('vet.col.' + st)}</span>)}
      <span><i className="pro-cell--off" style={{ border: '1px solid var(--border)' }} />{t('pro.legend.off')}</span>
    </div>
  );
  return (
    <div className="pro-legend">
      <span><i style={{ background: 'var(--walk)' }} />{t('pro.legend.walk')}</span>
      <span><i style={{ background: 'var(--sit)' }} />{t('pro.legend.sit')}</span>
      <span><i style={{ background: 'var(--board)' }} />{t('pro.legend.board')}</span>
      <span><i style={{ background: 'var(--muted)' }} />{t('pro.legend.free')}</span>
      <span><i className="pro-cell--off" style={{ border: '1px solid var(--border)' }} />{t('pro.legend.off')}</span>
    </div>
  );
}

export default function Calendar() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const sel = toDate(d.calDay);
  const [month, setMonth] = useState(new Date(sel.getFullYear(), sel.getMonth(), 1));
  const today = ymd(new Date());

  const gridStart = weekStart(month);
  const cells = Array.from({ length: 42 }, (_, i) => { const x = new Date(gridStart); x.setDate(x.getDate() + i); return x; });
  const weekdays = cells.slice(0, 7).map((x) => new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(x));
  const shift = (n) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));


  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('pro.nav.calendar')}</h1><p className="dash-lead">{t(d.vetVisits ? 'vet.cal.lead' : 'pro.cal.lead')}</p></div>
        <div className="pro-head-actions">
          <button type="button" className="btn btn--soft btn--lg" onClick={() => { setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); d.setCalDay(today); }}>
            <Icon name="calendar-check" size="sm" /> {t('pro.cal.today')}
          </button>
          {d.openHours && <button type="button" className="btn btn--soft btn--lg" onClick={d.openHours}><Icon name="clock" size="sm" /> {t('gr.hours.title')}</button>}
          <button type="button" className="btn btn--primary btn--lg" onClick={d.openClose}><Icon name="calendar-x" size="sm" /> {t('pro.closeDates')}</button>
        </div>
      </div>

      <div className="pro-cal-layout">
        <div className="card card--line pro-panel">
          <div className="pro-cal-nav">
            <button type="button" className="icon-btn" aria-label={t('pro.cal.prev')} onClick={() => shift(-1)}><Icon name="chevron-left" /></button>
            <h2>{new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric' }).format(month)}</h2>
            <button type="button" className="icon-btn" aria-label={t('pro.cal.next')} onClick={() => shift(1)}><Icon name="chevron-right" /></button>
          </div>
          <div className="pro-cal">
            {weekdays.map((w) => <span key={w} className="pro-cal__wd">{w}</span>)}
            {cells.map((x) => {
              const iso = ymd(x);
              const kinds = dayKinds(iso, d);
              const cls = ['pro-cal__day', x.getMonth() !== month.getMonth() && 'is-out', iso === today && 'is-today', d.blocked.includes(iso) && 'is-off'].filter(Boolean).join(' ');
              return (
                <button key={iso} type="button" className={cls} aria-pressed={iso === d.calDay} aria-label={f.longDate(iso)} onClick={() => d.setCalDay(iso)}>
                  <span className="pro-cal__n">{x.getDate()}</span>
                  <span className="pro-cal__dots">{kinds.map((k) => <i key={k} style={{ background: `var(--${k})` }} />)}</span>
                </button>
              );
            })}
          </div>
          <Legend />
        </div>

        <DayCard month={month} setMonth={setMonth} />
      </div>
    </section>
  );
}

/* The chosen day beside the month: a date header (with ‹ › to step a day), what the day holds as coloured counts,
   the day as a timeline (time · colour rail · pet card; a boarding stay is "all day"), and a day-off switch at the bottom. */
function DayCard({ month, setMonth }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const today = ymd(new Date());
  const day = toDate(d.calDay);
  const dayBookings = d.bookings.filter((b) => ymd(b.start) === d.calDay).sort((a, b) => a.start - b.start);
  const dayGuests = d.guests.filter((g) => stayIncludes(g, d.calDay));
  const dayVisits = (d.vetVisits || []).filter((v) => ymd(v.start) === d.calDay).sort((a, b) => a.start - b.start);
  // the board shows closed visits for a week only
  const onBoard = (v) => v.status !== 'closed' || Date.now() - (v.closedAt || v.start.getTime()) < 7 * 864e5;
  const isOff = d.blocked.includes(d.calDay);
  const past = d.calDay < today;
  const step = (n) => {
    const x = new Date(day); x.setDate(x.getDate() + n);
    d.setCalDay(ymd(x));
    if (x.getMonth() !== month.getMonth() || x.getFullYear() !== month.getFullYear()) setMonth(new Date(x.getFullYear(), x.getMonth(), 1));
  };
  // what the day holds, by kind: "● Walk 2  ● Boarding 1"
  const counts = {};
  dayBookings.forEach((b) => { const k = kindOf(b.svc); counts[k] = (counts[k] || 0) + 1; });
  if (dayGuests.length) counts.board = (counts.board || 0) + dayGuests.length;
  const KIND_LABEL = { walk: 'pro.legend.walk', sit: 'pro.legend.sit', board: 'pro.legend.board' };
  const empty = !dayBookings.length && !dayGuests.length && !dayVisits.length;

  return (
    <div className={`card card--line pro-panel pro-day${isOff ? ' is-off' : ''}`}>
      <div className="pro-day__head">
        <div className="pro-day__date">
          <b>{day.getDate()}</b>
          <span>
            <em>{capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'long' }).format(day))}</em>
            <small>{capFirst(new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric' }).format(day))}</small>
          </span>
          {d.calDay === today && <i className="pro-day__today">{t('pro.cal.today')}</i>}
        </div>
        <div className="pro-day__nav">
          <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" aria-label={t('pro.cal.prevDay')} onClick={() => step(-1)}><Icon name="chevron-left" size="sm" /></button>
          <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" aria-label={t('pro.cal.nextDay')} onClick={() => step(1)}><Icon name="chevron-right" size="sm" /></button>
        </div>
      </div>
      {(Object.keys(counts).length > 0 || dayVisits.length > 0) && (
        <div className="pro-day__kinds">
          {Object.entries(counts).map(([k, n]) => <span key={k}><i style={{ background: `var(--${k})` }} />{t(KIND_LABEL[k] || 'pro.legend.walk')} <b>{n}</b></span>)}
          {[...new Set(dayVisits.map((v) => v.status))].map((st) => <span key={st}><i style={{ background: `var(--vt-${st})` }} />{t('vet.col.' + st)} <b>{dayVisits.filter((v) => v.status === st).length}</b></span>)}
        </div>
      )}
      {isOff && !empty && <div className="pro-day__off"><Icon name="calendar-x" size="sm" /><span>{t('pro.cal.isOff')}</span></div>}

      <div className="pro-day__list">
        {dayVisits.map((v) => (
          <div key={'vt' + v.id} className={`pro-ev${v.status === 'closed' ? ' is-done' : ''}`} style={{ '--ev': `var(--vt-${v.status})` }}>
            <span className="pro-ev__time">{hhmm(v.start)}</span>
            <div className="pro-ev__card">
              <div className="pro-ev__top">
                <img src={v.pet?.img} alt="" />
                <div className="pro-ev__txt">
                  {onBoard(v) ? <button type="button" className="pro-ev__title" onClick={() => d.openVetCase(v.id)}>{v.pet?.name}</button> : <b className="pro-ev__title">{v.pet?.name}</b>}
                  <small>{v.owner?.name} · {t('vet.col.' + v.status)}</small>
                </div>
              </div>
              {v.text && <p className="pro-ev__note">{v.text.length > 90 ? v.text.slice(0, 90) + '…' : v.text}</p>}
              {onBoard(v) && <div className="pro-ev__acts"><button type="button" className="btn btn--soft btn--xs" onClick={() => d.openVetCase(v.id)}><Icon name="kanban" size="xs" /> {t('vet.cal.open')}</button></div>}
            </div>
          </div>
        ))}
        {dayBookings.map((b) => (
          <div key={b.id} className={`pro-ev${b.status === 'done' ? ' is-done' : ''}`} style={{ '--ev': `var(--${kindOf(b.svc)})` }}>
            <span className="pro-ev__time">{hhmm(b.start)}</span>
            <div className="pro-ev__card">
              <div className="pro-ev__top">
                {d.openVisit
                  ? <button type="button" className="pro-ev__pic" onClick={() => d.openVisit(b.id)} aria-label={t('cab.visit.details')}><img src={b.petImg} alt="" /></button>
                  : <img src={b.petImg} alt="" />}
                <div className="pro-ev__txt">
                  {d.openVisit ? <button type="button" className="pro-ev__title" onClick={() => d.openVisit(b.id)}>{b.pet} · {f.svcName(b.svc)}</button> : <b className="pro-ev__title">{b.pet} · {f.svcName(b.svc)}</b>}
                  <small>{ownerOf(b.owner).name} · {b.visitOf ? t(b.svc === 'walking' ? 'cab.visit.walkN' : 'cab.visit.visitN', { n: b.visitN, total: b.visitOf }) : f.money(b.price)}</small>
                </div>
              </div>
              {b.visitOf && <OrderLine b={b} />}
              <div className="pro-ev__acts">
                {d.openVisit && <button type="button" className="btn btn--soft btn--xs" onClick={() => d.openVisit(b.id)}><Icon name="notebook-pen" size="xs" /> {t('cab.visit.details')}</button>}
                <button type="button" className="btn btn--soft btn--xs" onClick={() => d.messageOwner(b.owner, b.id)}><Icon name="message-circle" size="xs" /> {t('cab.write')}</button>
                <a className="btn btn--soft btn--xs" href={mapsUrl(b.address, b.geo)} target="_blank" rel="noreferrer"><Icon name="navigation" size="xs" /> {t('pro.route')}</a>
                {/* a future booking through PetPals, nothing of it done yet: cancel ahead (the owner gets everything back) */}
                {d.openCancelBooking && b.offerId && b.status === 'upcoming' && !d.bookings.some((y) => y.offerId === b.offerId && y.status !== 'upcoming') && (
                  <button type="button" className="btn btn--soft btn--ghost-danger btn--xs" onClick={() => d.openCancelBooking(b.offerId)}><Icon name="calendar-x" size="xs" /> {t('pro.bc.act')}</button>
                )}
              </div>
            </div>
          </div>
        ))}
        {dayGuests.map((g) => (
          <div key={g.id} className="pro-ev pro-ev--stay" style={{ '--ev': 'var(--board)' }}>
            <span className="pro-ev__time pro-ev__time--all">{t('pro.cal.allDay')}</span>
            <div className="pro-ev__card">
              <div className="pro-ev__top">
                <img src={g.img} alt="" />
                <div className="pro-ev__txt">
                  <b className="pro-ev__title">{g.pet} · {t('pro.boarding')}</b>
                  <small>{ownerOf(g.owner).name} · {f.dateRange(g.from, g.to)}</small>
                </div>
              </div>
              <div className="pro-ev__acts">
                <button type="button" className="btn btn--soft btn--xs" onClick={() => d.go('care')}><Icon name="bed-double" size="xs" /> {t('pro.nav.care')}</button>
                <button type="button" className="btn btn--soft btn--xs" onClick={() => d.messageOwner(g.owner, null)}><Icon name="message-circle" size="xs" /> {t('cab.write')}</button>
                {d.openCancelBooking && g.offerId && g.upcoming && (
                  <button type="button" className="btn btn--soft btn--ghost-danger btn--xs" onClick={() => d.openCancelBooking(g.offerId)}><Icon name="calendar-x" size="xs" /> {t('pro.bc.act')}</button>
                )}
              </div>
            </div>
          </div>
        ))}
        {empty && (
          <div className="pro-day__empty">
            <span><Icon name={isOff ? 'calendar-x' : 'sun'} /></span>
            <p>{t(isOff ? 'pro.cal.offEmpty' : 'pro.cal.nothing')}</p>
          </div>
        )}
      </div>

      {/* day off: a switch like «Accepting orders» (a past day can't be closed or opened) */}
      {!past && (
        <div className="pro-day__foot">
          <span className="pro-day__footic"><Icon name="calendar-x" size="sm" /></span>
          <span className="pro-day__foottxt"><b>{t('pro.cal.offSwitch')}</b><small>{t(isOff ? 'pro.cal.offOn' : 'pro.cal.offHint')}</small></span>
          <button type="button" className="dash-switch" role="switch" aria-checked={isOff} aria-label={t('pro.cal.offSwitch')}
            onClick={() => d.toggleDay(d.calDay, f.longDate(d.calDay))} />
        </div>
      )}
    </div>
  );
}
