/* Salon week: hour grid with appointment blocks; click an empty slot to book, a block to see details. */
import Icon from '../../../components/Icon.jsx';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import WeekGrid from '../../provider/WeekGrid.jsx';
import { ymd } from '../../../lib/utils.js';
import { hhmm } from '../../provider/shared.jsx';
import { ACTIVE_ST, ApptPanel } from '../shared.jsx';

export default function Calendar() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const items = d.appts.map((a) => ({
    id: a.id, start: a.start, end: a.end, status: a.status,
    title: d.clients[a.client]?.pet, sub: a.services.map(d.grSvc).join(', '),
  }));
  const sel = d.appts.find((a) => a.id === d.selAppt);
  // nothing picked: the next visits instead of an empty box
  const now = new Date();
  const upcoming = d.appts.filter((a) => a.end > now && ACTIVE_ST.includes(a.status) && a.status !== 'paid').sort((a, b) => a.start - b.start).slice(0, 6);
  const when = (a) => (ymd(a.start) === ymd(now) ? hhmm(a.start) : `${f.shortDate(ymd(a.start))}, ${hhmm(a.start)}`);

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('gr.nav.calendar')}</h1><p className="dash-lead">{t('gr.cal.lead')}</p></div>
        <div className="pro-head-actions">
          <button type="button" className="btn btn--soft btn--lg" onClick={d.openHours}><Icon name="clock" size="sm" /> {t('gr.hours.title')}</button>
          <button type="button" className="btn btn--soft btn--lg" onClick={d.openClose}><Icon name="calendar-x" size="sm" /> {t('pro.closeDates')}</button>
          <button type="button" className="btn btn--primary btn--lg" onClick={() => d.openAppt({ preset: {} })}><Icon name="plus" size="sm" /> {t('gr.newAppt')}</button>
        </div>
      </div>

      <div className="gr-cal-layout">
        <div className="card card--line pro-panel">
          <WeekGrid
            items={items} selectedId={d.selAppt} onSelect={d.setSelAppt}
            onEmpty={(date, time) => d.openAppt({ preset: { date, time } })}
            weekOffset={d.weekOffset} setWeekOffset={d.setWeekOffset} hours={d.hours}
            dayLabel={(iso, list) => t('gr.min', { n: list.filter((a) => a.status !== 'noShow').reduce((s, a) => s + (a.end - a.start) / 60e3, 0) })}
          />
        </div>
        <div className={`card card--line pro-panel${sel ? ' pro-panel--vp' : ''}`} style={{ alignSelf: 'start' }}>
          {sel ? <ApptPanel key={sel.id} a={sel} /> : (
            <div className="gr-up">
              <p className="gr-up__h">{t('gr.cal.upcoming')}</p>
              {upcoming.map((a) => {
                const c = d.clients[a.client];
                if (!c) return null;
                return (
                  <button key={a.id} type="button" onClick={() => d.setSelAppt(a.id)}>
                    <img src={c.img} alt="" />
                    <span style={{ minWidth: 0 }}><b>{c.pet}</b><small>{a.services.map(d.grSvc).join(' + ')}</small></span>
                    <time>{when(a)}</time>
                  </button>
                );
              })}
              {!upcoming.length && <p className="pro-empty">{t('gr.cal.noneAhead')}</p>}
              <p className="muted" style={{ fontSize: '.75rem', marginTop: '.35rem' }}>{t('gr.cal.pick')}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
