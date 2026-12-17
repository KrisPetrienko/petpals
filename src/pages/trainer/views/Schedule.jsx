/* Trainer week schedule: private and group sessions on the shared week grid. */
import Icon from '../../../components/Icon.jsx';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import WeekGrid from '../../provider/WeekGrid.jsx';
import { SessionPanel } from '../shared.jsx';
import { ymd } from '../../../lib/utils.js';
import { hhmm } from '../../provider/shared.jsx';

export default function Schedule() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const items = d.sessions.map((s) => ({
    id: s.id, start: s.start, end: s.end, status: s.status, cls: [s.kind === 'group' ? 'tr-group' : '', s.status === 'done' ? 'tr-held' : ''].filter(Boolean).join(' '),
    // the grid column is narrow: the dog (or the group course) as the title, the course / dogs below — the full name is in the side panel
    title: s.kind === 'group' ? d.progName(s.program) : d.students[s.students[0]]?.pet || d.progName(s.program),
    sub: s.kind === 'group' ? s.students.map((x) => d.students[x]?.pet).join(', ') : d.progName(s.program),
  }));
  const sel = d.sessions.find((s) => s.id === d.selSession);
  // nothing picked: the next sessions instead of an empty box
  const now = new Date();
  const upcoming = d.sessions.filter((s) => s.end > now && ['booked', 'inProgress'].includes(s.status)).sort((a, b) => a.start - b.start).slice(0, 6);
  const when = (s) => (ymd(s.start) === ymd(now) ? hhmm(s.start) : `${f.shortDate(ymd(s.start))}, ${hhmm(s.start)}`);

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div><h1 className="dash-h1">{t('tr.nav.schedule')}</h1><p className="dash-lead">{t('tr.cal.lead')}</p></div>
        <div className="pro-head-actions">
          <button type="button" className="btn btn--soft btn--lg" onClick={d.openHours}><Icon name="clock" size="sm" /> {t('gr.hours.title')}</button>
          <button type="button" className="btn btn--soft btn--lg" onClick={d.openClose}><Icon name="calendar-x" size="sm" /> {t('pro.closeDates')}</button>
          <button type="button" className="btn btn--primary btn--lg" onClick={() => d.openSession({ preset: {} })}><Icon name="plus" size="sm" /> {t('tr.newSession')}</button>
        </div>
      </div>
      <div className="gr-cal-layout">
        <div className="card card--line pro-panel">
          <WeekGrid
            items={items} selectedId={d.selSession} onSelect={d.setSelSession}
            onEmpty={(date, time) => d.openSession({ preset: { date, time } })}
            weekOffset={d.weekOffset} setWeekOffset={d.setWeekOffset} hours={d.hours}
            dayLabel={(iso, list) => (list.length ? t('tr.cal.count', { n: list.length }) : '')}
          />
          <div className="pro-legend">
            <span><i style={{ background: 'color-mix(in oklch, var(--secondary) 45%, var(--card))' }} />{t('tr.kind.private')}</span>
            <span><i style={{ background: 'oklch(0.7 0.11 70)' }} />{t('tr.kind.group')}</span>
          </div>
        </div>
        <div className={`card card--line pro-panel${sel ? ' pro-panel--vp' : ''}`} style={{ alignSelf: 'start' }}>
          {sel ? <SessionPanel key={sel.id} s={sel} /> : (
            <div className="gr-up">
              <p className="gr-up__h">{t('vp.upLessons')}</p>
              {upcoming.map((s) => {
                const dog = d.students[s.students[0]];
                return (
                  <button key={s.id} type="button" onClick={() => d.setSelSession(s.id)}>
                    <img src={dog?.img} alt="" />
                    <span style={{ minWidth: 0 }}><b>{s.kind === 'group' ? d.progName(s.program) : dog?.pet}</b><small>{s.kind === 'group' ? t('tr.spots', { n: s.students.length, max: d.programs[s.program]?.capacity || s.students.length }) : d.progName(s.program)}</small></span>
                    <time>{when(s)}</time>
                  </button>
                );
              })}
              {!upcoming.length && <p className="pro-empty">{t('vp.noLessons')}</p>}
              <p className="muted" style={{ fontSize: '.75rem', marginTop: '.35rem' }}>{t('tr.cal.pick')}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
