/* "Today": three numbers (earned this week, jobs today, requests nearby), the live schedule (start / finish visits with
   a timer), guests in care (short: the full cards are in "In my care") and requests nearby.
   Rating, the week strip, the payout and the latest reviews live in their own sections only. */
import { useEffect, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { placeLabel } from '../../../lib/places.js';
import { readImages, ymd } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { AvailCard, JobCard, capFirst, hhmm, kindOf, mapsUrl, nearJobs, ownerOf, sameDay, useJobFmt } from '../shared.jsx';
import { GuestCard } from './Care.jsx';
import { MoreMenu, PhotoBtn } from '../../groomer/shared.jsx';

const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export default function Today() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const now = new Date();
  const part = now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening';
  const todays = d.bookings.filter((b) => sameDay(b.start, now)).sort((a, b) => a.start - b.start);
  const inCare = d.guests.filter((g) => !g.upcoming).sort((a, b) => !!a.inAt - !!b.inAt); // not arrived yet first: they need a tap
  const arriving = d.guests.filter((g) => !g.inAt && g.from <= ymd(now)).length; // arrived today or earlier, not confirmed yet
  const where = placeLabel(d.account.profile, f.locale); // city, country from "My profile"
  const near = nearJobs(d); // open requests within my distance — the same list as Requests → Nearby

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div>
          <p className="muted" style={{ fontSize: '.875rem' }}>{capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now))}{where && ` · ${where}`}</p>
          <h1 className="dash-h1">{t('pro.greet.' + part, { name: d.pro.first })} 👋</h1>
          {/* the day at a glance: big numbers you can click — today's jobs, pets staying with me, arrivals to confirm */}
          <div className="pro-sum">
            <button type="button" className="pro-sum__item" onClick={() => { d.setCalDay(ymd(now)); d.go('calendar'); }}>
              <span className="pro-sum__ic"><Icon name="calendar-days" size="sm" /></span><b>{todays.length}</b><span>{t('pro.sum.jobs', { n: todays.length })}</span>
            </button>
            {d.guests && (
              <button type="button" className="pro-sum__item pro-sum__item--care" onClick={() => d.go('care')}>
                <span className="pro-sum__ic"><Icon name="bed-double" size="sm" /></span><b>{inCare.filter((g) => g.inAt).length}</b><span>{t('pro.sum.care')}</span>
              </button>
            )}
            {arriving > 0 && (
              <button type="button" className="pro-sum__item pro-sum__item--warn" onClick={() => d.go('care')}>
                <span className="pro-sum__ic"><Icon name="door-open" size="sm" /></span><b>{arriving}</b><span>{t('pro.sum.arrive', { n: arriving })}</span>
              </button>
            )}
          </div>
        </div>
        <div className="pro-head-actions pro-head-actions--calm">
          <button type="button" className="btn btn--soft" onClick={d.openClose}><Icon name="calendar-x" size="sm" /> {t('pro.closeDates')}</button>
          <button type="button" className="btn btn--primary" onClick={() => { d.setCalDay(ymd(now)); d.go('calendar'); }}><Icon name="calendar-days" size="sm" /> {t('pro.openCalendar')}</button>
        </div>
      </div>

      <AvailCard mobile />

      <div className="pro-grid">
        <div className="pro-col">
          <Schedule todays={todays} />
          <section className="card card--line pro-panel">
            <div className="dash-row">
              <h2 className="dash-h2">{t('pro.req.nearby')} <span className="muted" style={{ fontWeight: 500, fontSize: '.9rem' }}>· {near.length}</span></h2>
              <button type="button" className="link-btn" onClick={() => { d.setReqTab('near'); d.go('requests'); }}>{t('pro.req.all')} <Icon name="arrow-right" size="xs" /></button>
            </div>
            <div className="pro-reqs">
              {near.slice(0, 3).map((j) => <JobCard key={j.id} j={j} state="new" onOffer={d.openOffer} onDecline={d.openRefuse} />)}
              {!near.length && <p className="pro-empty">{t('pro.req.empty.new')}</p>}
            </div>
          </section>
        </div>

        <div className="pro-col">
          <section className="card card--line pro-panel">
            <div className="dash-row">
              <h2 className="dash-h2">{t('pro.nav.care')}</h2>
              <button type="button" className="pill pill--amber" onClick={() => d.go('care')}><Icon name="bed-double" size="xs" /> {t('pro.care.guests', { n: inCare.length })}</button>
            </div>
            <div className="pro-guests">
              {inCare.map((g) => <GuestCard key={g.id} g={g} compact />)}
              {!inCare.length && <p className="pro-empty">{t('pro.care.empty')}</p>}
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}

/* "Order 5–7 Dec · 3 of 6 done · €120" under a walk / visit that is part of a longer order */
export function OrderLine({ b }) {
  const f = useFmt();
  const d = useDash();
  const done = d.bookings.filter((x) => x.offerId === b.offerId && x.status === 'done').length;
  return (
    <p className="pro-order">
      <Icon name="clipboard-list" size="xs" />
      <span>{f.t('cab.visit.order', { dates: f.dateRange(b.orderFrom, b.orderTo) })}</span>
      <span className="pro-order__bar"><i style={{ width: `${Math.round((done / b.visitOf) * 100)}%` }} /></span>
      <span>{f.t('cab.visit.doneOf', { n: done, total: b.visitOf })} · {f.money(b.orderTotal)}</span>
    </p>
  );
}

function Schedule({ todays }) {
  const f = useFmt();
  const d = useDash();
  const jf = useJobFmt();
  const { t } = f;
  const [tick, setTick] = useState(Date.now());
  const active = todays.find((b) => b.status === 'active');
  const anyActive = todays.some((b) => b.status === 'active');
  // The "current" job (highlighted): the one in progress, else the next one that isn't done.
  // Every job that isn't done has its own Start / Finish — the schedule just follows the time.
  const current = active || todays.find((b) => b.status === 'upcoming');
  const left = todays.some((b) => b.status !== 'done');
  // nothing left today: the next job after today, so the empty panel still says what comes next
  const endOfDay = new Date(); endOfDay.setHours(23, 59, 59, 999);
  const nextJob = left ? null : d.bookings.filter((b) => b.status === 'upcoming' && b.start > endOfDay).sort((a, b) => a.start - b.start)[0];

  useEffect(() => {
    if (!anyActive) return undefined;
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [anyActive]);

  const onPhoto = (b) => (e) => {
    readImages(e.target.files, 1).then(([url]) => { if (url) d.sendPhoto(b, url); });
    e.target.value = '';
  };

  return (
    <section className="card card--line pro-panel">
      <div className="dash-row">
        <h2 className="dash-h2">{t('pro.schedule')}</h2>
        <button type="button" className="link-btn" onClick={() => { d.setCalDay(ymd(new Date())); d.go('calendar'); }}>{t('pro.fullCalendar')} <Icon name="arrow-right" size="xs" /></button>
      </div>
      {todays.length > 0 && <div className="pro-tl pro-tl--today">
        {todays.map((b) => {
          const isCur = current?.id === b.id;
          const isDone = b.status === 'done';
          const live = b.status === 'active';
          const nowish = live || (isCur && b.start - Date.now() < 30 * 60e3);
          const kind = kindOf(b.svc);
          const owner = ownerOf(b.owner);
          const mins = Math.round((b.end - b.start) / 60e3);
          const boarding = b.svc === 'boarding';
          return (
            <div key={b.id} className="pro-slot">
              <span className={`pro-slot__time${nowish ? ' is-now' : ''}`}>{hhmm(b.start)}</span>
              <span className={`pro-dot pro-dot--${isDone ? 'done' : kind}${nowish ? ' pro-dot--now' : ''}`} />
              <div className={`pro-job${isDone ? ' pro-job--done' : ''}${isCur && !boarding ? ' pro-job--now' : ''}`}>
                {/* photo / title → everything about the job: notes, feeding, meds, code, checklist (ClientModals.jsx) */}
                <button type="button" className="pro-job__pic" onClick={() => d.openVisit(b.id)} aria-label={t('cab.visit.details')}><img src={b.petImg} alt="" /></button>
                <div className="pro-job__body">
                  <p className="pro-job__title">
                    <button type="button" className="pro-job__open" onClick={() => d.openVisit(b.id)}>{f.svcName(b.svc)} · {b.pet}</button>
                    {b.visitOf && <span className="pill pill--muted" style={{ fontSize: '.65rem' }}>{t(b.svc === 'walking' ? 'cab.visit.walkN' : 'cab.visit.visitN', { n: b.visitN, total: b.visitOf })}</span>}
                    {live && <span className="pill pill--accent" style={{ fontSize: '.65rem' }}>● {t('pro.inProgress')}</span>}
                    {!live && nowish && !boarding && <span className="pill pill--accent" style={{ fontSize: '.65rem' }}>● {t('pro.now')}</span>}
                  </p>
                  <p className="pro-meta">
                    <span><Icon name={boarding ? 'bed-double' : 'clock'} size="xs" />{boarding ? t('pro.nights', { n: Math.max(1, Math.round((b.end - b.start) / 864e5)) }) : t('pro.min', { n: mins })}</span>
                    <span><Icon name="home" size="xs" />{t(b.where === 'owner' ? 'pro.atOwner' : 'pro.atMine')}</span>
                    {b.meds && <span><Icon name="pill" size="xs" />{b.meds}</span>}
                    {b.code && <span><Icon name="key-round" size="xs" />{t('pro.code', { code: b.code })}</span>}
                    <span><Icon name="user-round" size="xs" />{owner.name}</span>
                  </p>
                  {/* one walk / visit of a longer order: the order and how far it has got */}
                  {b.visitOf && <OrderLine b={b} />}
                </div>
                {live && <span className="pro-timer">{mmss(tick - b.startedAt)}</span>}
                {isDone && <span className="pill pill--muted"><Icon name="check" size="xs" />{b.startedAt && b.endedAt ? `${hhmm(new Date(b.startedAt))}–${hhmm(new Date(b.endedAt))}` : t('pro.done')}</span>}
                {!isDone && !isCur && !boarding && <span className="pill pill--muted">{jf.rel(b.start)}</span>}
                {!isDone && boarding && !isCur && <span className="pill pill--amber">{t('pro.boarding')}</span>}

                {!isDone && (
                  <div className="pro-job__actions">
                    {boarding ? (
                      (() => {
                        // the same arrival as "Pet has arrived" in Boarding: once confirmed there or here, it's done everywhere
                        const g = b.offerId ? d.guests?.find((x) => x.offerId === b.offerId) : null;
                        if (g?.inAt) return <span className="pill pill--accent"><Icon name="check" size="xs" /> {t('pro.stay.inDone')}</span>;
                        return <button type="button" className="btn btn--primary btn--xs" onClick={() => (g ? d.checkIn(g, f.shortDate(g.to)) : d.checkInBooking(b))}><Icon name="log-in" size="xs" /> {t('pro.stay.arrived')}</button>;
                      })()
                    ) : live ? (
                      <button type="button" className="btn btn--primary btn--xs" onClick={() => {
                        // the owner reads the length in minutes; finishing far earlier than planned asks first
                        const took = Math.max(1, Math.round((Date.now() - b.startedAt) / 60e3));
                        const planned = Math.round((b.end - b.start) / 60e3);
                        if (planned > 0 && took < planned / 2 && !window.confirm(t('pro.finishEarlyQ', { n: took, of: planned }))) return;
                        d.finishJob(b, t('pro.min', { n: took }));
                      }}><Icon name="square" size="xs" /> {t('pro.finish')}</button>
                    ) : (
                      <button type="button" className="btn btn--primary btn--xs" onClick={() => d.startJob(b)}><Icon name="play" size="xs" /> {t(b.svc === 'walking' ? 'pro.startWalk' : 'pro.start')}</button>
                    )}
                    {/* one main action + "Message"; the rest in "⋯" — fits one line in every language */}
                    <button type="button" className="btn btn--soft btn--xs" onClick={() => d.messageOwner(b.owner, b.id)} title={owner.name}><Icon name="message-circle" size="xs" /> {t('cab.write')}</button>
                    <MoreMenu label={t('gr.act.more')}>
                      <button type="button" onClick={() => d.openVisit(b.id)}><Icon name="notebook-pen" size="xs" /> {t('cab.visit.details')}</button>
                      <PhotoBtn plain label={t('pro.photo')} onChange={onPhoto(b)} />
                      <a href={mapsUrl(b.address, b.geo)} target="_blank" rel="noreferrer"><Icon name="navigation" size="xs" /> {t('pro.route')}</a>
                      {/* booked through PetPals and not started yet: cancel with a reason, the owner gets everything back */}
                      {b.offerId && b.status === 'upcoming' && !d.bookings.some((y) => y.offerId === b.offerId && y.status !== 'upcoming') && (
                        <button type="button" className="gr-more__danger" onClick={() => d.openCancelBooking(b.offerId)}><Icon name="calendar-x" size="xs" /> {t('pro.bc.act')}</button>
                      )}
                    </MoreMenu>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>}
      {!left && (
        <div className={`pro-tl-empty${todays.length ? ' pro-tl-empty--after' : ''}`}>
          <span className="pro-tl-empty__ic"><Icon name="coffee" size="sm" /></span>
          <p>{t('pro.noJobs')}</p>
          {nextJob && (
            <button type="button" className="pro-tl-empty__next" onClick={() => { d.setCalDay(ymd(nextJob.start)); d.go('calendar'); }}>
              <small>{t('pro.nextJob')}</small>
              <b>{capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(nextJob.start))}, {hhmm(nextJob.start)} · {f.svcName(nextJob.svc)} · {nextJob.pet}</b>
              <Icon name="arrow-right" size="xs" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
