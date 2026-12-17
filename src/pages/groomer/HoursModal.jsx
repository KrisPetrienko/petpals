/* Working hours: on/off + from–to per weekday (groomer salon; dog trainer). Free slots, the week grid, bookings, offers and
   the home page search follow it (hours.js, availability.js). Trainers pass their sessions (items / labelOf / leadKey). */
import { useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { ymd } from '../../lib/utils.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { WEEK, badDays, scheduleProblem } from './hours.js';

export default function HoursModal({ open, items, labelOf, leadKey = 'gr.hours.lead' }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [h, setH] = useState(d.hours);

  useEffect(() => { if (open) setH(d.hours); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (day, patch) => setH((x) => ({ ...x, [day]: { ...x[day], ...patch } }));
  const bad = badDays(h);
  // a Monday-to-Sunday reference week for weekday names
  const ref = new Date(2024, 0, 1); // Monday
  const dayName = (jsDay) => new Intl.DateTimeFormat(f.locale, { weekday: 'long' }).format(new Date(ref.getTime() + ((jsDay + 6) % 7) * 864e5));
  // booked appointments from now on that the new schedule would leave outside working hours
  const outside = (items || d.appts).filter((a) => a.status === 'booked' && a.start > new Date() && ['dayOff', 'hours'].includes(scheduleProblem(h, [], a.start, a.end)));
  const dirty = JSON.stringify(h) !== JSON.stringify(d.hours);

  function copyWeekdays() {
    setH((x) => ({ ...x, ...Object.fromEntries([2, 3, 4, 5].map((k) => [k, { ...x[1] }])) }));
  }

  function onSubmit(e) {
    e.preventDefault();
    if (bad.length) return;
    d.saveHours(h);
    d.closeModal();
  }

  return (
    <Modal open={open} onClose={d.closeModal} labelledBy="hoursTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="hoursTitle">{t('gr.hours.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        <p className="muted" style={{ fontSize: '.85rem' }}>{t(leadKey)}</p>
        <ul className="gr-hours">
          {WEEK.map((k) => (
            <li key={k} className={`gr-hours__row${h[k].on ? '' : ' is-off'}${bad.includes(k) ? ' is-bad' : ''}`}>
              <button type="button" className="dash-switch" role="switch" aria-checked={h[k].on} aria-label={dayName(k)}
                onClick={() => set(k, { on: !h[k].on })} />
              <span className="gr-hours__day">{dayName(k)}</span>
              {h[k].on ? (
                <span className="gr-hours__time">
                  <input type="time" step="900" value={h[k].from} aria-label={`${dayName(k)} · ${t('gr.hours.from')}`} onChange={(e) => set(k, { from: e.target.value })} />
                  <span aria-hidden="true">–</span>
                  <input type="time" step="900" value={h[k].to} aria-label={`${dayName(k)} · ${t('gr.hours.to')}`} onChange={(e) => set(k, { to: e.target.value })} />
                </span>
              ) : <span className="gr-hours__off">{t('gr.hours.off')}</span>}
            </li>
          ))}
        </ul>
        <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', fontSize: '.8rem' }} onClick={copyWeekdays}>
          <Icon name="check-check" size="xs" /> {t('gr.hours.copy', { day: dayName(1) })}
        </button>
        {bad.length > 0 && (
          <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" /><span>{t('gr.hours.bad', { days: bad.map(dayName).join(', ') })}</span></div>
        )}
        {!bad.length && outside.length > 0 && (
          <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" />
            <span>{t('gr.hours.outsideAppts', { n: outside.length })} {outside.slice(0, 3).map((a) => `${labelOf ? labelOf(a) : d.clients[a.client]?.pet} · ${f.shortDate(ymd(a.start))}`).join(', ')}</span>
          </div>
        )}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!!bad.length || !dirty}><Icon name="check" size="sm" /> {t('dash.save')}</button>
      </div>
    </Modal>
  );
}
