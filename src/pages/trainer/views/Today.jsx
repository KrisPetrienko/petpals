/* Trainer "Today" (reworked 2026-12-09): a slim head (date + actions, no greeting / stat tiles), today's sessions,
   the next session — today or the first one after today —, homework given (newest first), payouts (available + still held),
   requests nearby, latest reviews. */
import Icon from '../../../components/Icon.jsx';
import { placeLabel } from '../../../lib/places.js';
import { ymd } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { AvailCard, JobCard, capFirst, hhmm, nextFriday, ownerOf } from '../../provider/shared.jsx';
import { LatestReviews } from '../../provider/views/Reviews.jsx';
import { SessionCard } from '../shared.jsx';

export default function Today() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const now = new Date();
  const today = ymd(now);
  const todays = d.sessions.filter((s) => ymd(s.start) === today).sort((a, b) => a.start - b.start);
  const done = todays.filter((s) => s.status === 'done').length;
  // the next session: running now, else today's next booked one, else the first booked one after today
  const later = d.sessions.filter((s) => s.status === 'booked' && ymd(s.start) > today).sort((a, b) => a.start - b.start)[0];
  const next = todays.find((s) => s.status === 'inProgress') || todays.find((s) => s.status === 'booked') || later;
  const nextWhen = next && (ymd(next.start) === today
    ? `${hhmm(next.start)} · ${t('tr.st.' + next.status)}`
    : `${capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(next.start))}, ${hhmm(next.start)}`);
  // homework of active students, the most recently given first, with the day it was given
  const homework = Object.entries(d.activeStudents).filter(([, s]) => s.homework)
    .map(([id, s]) => [id, s, (s.history || []).find((h) => h.homework)?.date || ''])
    .sort((a, b) => (b[2] > a[2] ? 1 : b[2] < a[2] ? -1 : 0));
  // money owners already paid that is still held until the sessions are done / confirmed
  const waiting = d.transactions.filter((x) => ['held', 'awaiting'].includes(x[4])).reduce((s, x) => s + x[3], 0);
  const where = placeLabel(d.account.profile, f.locale); // city, country from "My profile"

  return (
    <section className="dash-view">
      <div className="trt-head">
        <p className="trt-head__date">
          <b>{capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now))}</b>
          {where && <span className="muted"> · {where}</span>}
        </p>
        <div className="pro-head-actions">
          <button type="button" className="btn btn--soft" onClick={d.openClose}><Icon name="calendar-x" size="sm" /> {t('pro.closeDates')}</button>
          <button type="button" className="btn btn--primary" onClick={() => d.openSession({ preset: { date: today } })}><Icon name="plus" size="sm" /> {t('tr.newSession')}</button>
        </div>
      </div>

      <AvailCard mobile />

      <div className="pro-grid">
        <div className="pro-col">
          <section className="card card--line pro-panel">
            <div className="dash-row">
              <h2 className="dash-h2">{t('tr.schedule')}{todays.length > 0 && <span className="pill pill--accent trt-count">{t('tr.today.done', { n: done, m: todays.length })}</span>}</h2>
              <button type="button" className="link-btn" onClick={() => { d.setWeekOffset(0); d.go('schedule'); }}>{t('tr.nav.schedule')} <Icon name="arrow-right" size="xs" /></button>
            </div>
            <div className="pro-tl">
              {todays.map((s) => (
                <div key={s.id} className="pro-slot">
                  <span className={`pro-slot__time${s.status === 'inProgress' ? ' is-now' : ''}`}>{hhmm(s.start)}</span>
                  <span className={`pro-dot ${s.status === 'done' ? 'pro-dot--done' : s.kind === 'group' ? 'pro-dot--board' : 'pro-dot--walk'}${s.status === 'inProgress' ? ' pro-dot--now' : ''}`} />
                  <SessionCard s={s} />
                </div>
              ))}
              {!todays.length && (
                <div className="trt-empty">
                  <p className="pro-empty">{t('tr.noSessions')}</p>
                  <button type="button" className="btn btn--line btn--sm" onClick={() => d.openSession({ preset: { date: today } })}><Icon name="plus" size="sm" /> {t('tr.newSession')}</button>
                </div>
              )}
            </div>
          </section>

          <section className="card card--line pro-panel">
            <div className="dash-row">
              <h2 className="dash-h2">{t('tr.req.nearby')} <span className="muted" style={{ fontWeight: 500, fontSize: '.9rem' }}>· {d.newJobs.length}</span></h2>
              <button type="button" className="link-btn" onClick={() => { d.setReqTab('near'); d.go('requests'); }}>{t('pro.req.all')} <Icon name="arrow-right" size="xs" /></button>
            </div>
            <div className="pro-reqs">
              {d.newJobs.slice(0, 2).map((j) => <JobCard key={j.id} j={j} state="new" onOffer={d.openOffer} onDecline={d.openRefuse} />)}
              {!d.newJobs.length && <p className="pro-empty">{t('pro.req.empty.new')}</p>}
            </div>
          </section>
        </div>

        <div className="pro-col">
          <section className="card card--line pro-panel gr-next">
            <div className="dash-row" style={{ margin: 0 }}>
              <h2 className="dash-h2">{t('tr.next')}</h2>
              {next && <span className={`pill ${ymd(next.start) === today ? 'pill--accent' : 'pill--muted'}`}>{nextWhen}</span>}
            </div>
            {next ? <SessionCard s={next} layout="panel" /> : <p className="pro-empty">{t('tr.next.nothing')}</p>}
          </section>

          <section className="card card--line pro-panel">
            <div className="dash-row">
              <h2 className="dash-h2">{t('tr.hw.title')}{homework.length > 0 && <span className="muted" style={{ fontWeight: 500, fontSize: '.9rem' }}> · {homework.length}</span>}</h2>
              {homework.length > 4 && <button type="button" className="link-btn" onClick={() => d.go('students')}>{t('tr.nav.students')} <Icon name="arrow-right" size="xs" /></button>}
            </div>
            <div className="pro-reqs">
              {homework.slice(0, 4).map(([id, s, date]) => (
                <button key={id} type="button" className="tr-hw" onClick={() => { d.setSelStudent(id); d.go('students'); }}>
                  <img src={s.img} alt="" />
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <b>{s.pet} · {ownerOf(s.owner).name}</b>
                    <small>{s.homework}</small>
                  </span>
                  {date && <small className="muted trt-hw-date">{t('tr.hw.given', { date: f.shortDate(date) })}</small>}
                </button>
              ))}
              {!homework.length && <p className="pro-empty">{t('tr.hw.none')}</p>}
            </div>
          </section>

          <section className="card card--line pro-panel">
            <div className="pro-payout" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
              <span className="tile tile--accent"><Icon name="banknote" /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <small>{t('pro.payout.next', { date: f.shortDate(ymd(nextFriday())) })}</small>
                <b>{f.money2(d.pending)}</b>
                {waiting > 0 && <small className="muted trt-wait">{t('tr.pay.waiting', { sum: f.money2(waiting) })}</small>}
              </div>
              <button type="button" className="btn btn--soft btn--xs" onClick={() => d.go('earnings')}>{t('pro.details')}</button>
            </div>
          </section>
        </div>
      </div>

      <LatestReviews />
    </section>
  );
}
