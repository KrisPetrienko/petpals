/* Groomer "Today": stats, today's appointments with the status flow, next client, free slots, requests, reviews. */
import { useEffect, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { placeLabel } from '../../../lib/places.js';
import { ymd } from '../../../lib/utils.js';
import { useDash, useFmt } from '../../dashboard/shared.jsx';
import { AvailCard, JobCard, SPECIES_EMOJI, capFirst, hhmm, nearJobs, nextFriday, ownerOf } from '../../provider/shared.jsx';
import { LatestReviews } from '../../provider/views/Reviews.jsx';
import { ApptCard, freeSlots, useSvcLabel } from '../shared.jsx';
import { dayHours } from '../hours.js';

export default function Today() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const now = new Date();
  const today = ymd(now);
  const part = now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening';
  const todays = d.appts.filter((a) => ymd(a.start) === today).sort((a, b) => a.start - b.start);
  const done = todays.filter((a) => a.status === 'done' || a.status === 'paid').length;
  const slots = freeSlots(today, d.appts, d.blocked, d.hours);
  const todayHours = dayHours(d.hours, today);
  const near = nearJobs(d); // the same list as Requests → Nearby (within my distance)
  // who is in front of me now: in the chair › came in › expected (late or later today) › the next booking on another day
  const upcoming = d.appts.filter((a) => a.status === 'booked' && (ymd(a.start) === today || a.start > now)).sort((a, b) => a.start - b.start);
  const current = todays.find((a) => a.status === 'inProgress') || todays.find((a) => a.status === 'arrived');
  const next = current || upcoming[0];
  const after = upcoming.find((a) => a !== next && ymd(a.start) === today); // the one after it, today
  // Greet the company ("Salon / business name" in My profile); without one — the person's first name
  const company = String(d.account.profile.business || '').trim();
  const greetName = company || d.pro.first;
  const where = placeLabel(d.account.profile, f.locale); // city, country from My profile

  return (
    <section className="dash-view">
      <div className="dash-head">
        <div>
          <p className="muted" style={{ fontSize: '.875rem' }}>{capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now))}{where && ` · ${where}`}</p>
          <h1 className="dash-h1">{t('pro.greet.' + part, { name: greetName })} ✂️</h1>
          {/* the day at a glance: bookings today, free times left (click → book one), done so far */}
          <div className="pro-sum">
            <button type="button" className="pro-sum__item" onClick={() => { d.setWeekOffset(0); d.go('calendar'); }}>
              <span className="pro-sum__ic"><Icon name="scissors" size="sm" /></span><b>{todays.length}</b><span>{t('gr.sum.appts', { n: todays.length })}</span>
            </button>
            <button type="button" className="pro-sum__item pro-sum__item--care" onClick={() => (slots[0] ? d.openAppt({ preset: { date: today, time: hhmm(slots[0]) } }) : d.go('calendar'))}>
              <span className="pro-sum__ic"><Icon name="clock" size="sm" /></span><b>{slots.length}</b><span>{slots.length || (todayHours?.on && !d.blocked.includes(today)) ? t('gr.sum.free', { n: slots.length }) : t('gr.hours.offToday')}</span>
            </button>
            {done > 0 && (
              <button type="button" className="pro-sum__item" onClick={() => d.go('calendar')}>
                <span className="pro-sum__ic"><Icon name="check-check" size="sm" /></span><b>{done}</b><span>{t('gr.sum.done')}</span>
              </button>
            )}
          </div>
        </div>
        <div className="pro-head-actions pro-head-actions--calm">
          <button type="button" className="btn btn--soft" onClick={d.openClose}><Icon name="calendar-x" size="sm" /> {t('pro.closeDates')}</button>
          <button type="button" className="btn btn--primary" onClick={() => d.openAppt({ preset: slots[0] ? { date: today, time: hhmm(slots[0]) } : {} })}>
            <Icon name="plus" size="sm" /> {t('gr.newAppt')}
          </button>
        </div>
      </div>

      <AvailCard mobile />
      <PicksWaiting />

      <div className="pro-grid">
        <div className="pro-col">
          <section className="card card--line pro-panel">
            <div className="dash-row">
              <h2 className="dash-h2">{t('gr.schedule')}</h2>
              <button type="button" className="link-btn" onClick={() => { d.setWeekOffset(0); d.go('calendar'); }}>{t('gr.nav.calendar')} <Icon name="arrow-right" size="xs" /></button>
            </div>
            <div className="pro-tl">
              {todays.map((a) => (
                <div key={a.id} className="pro-slot">
                  <span className={`pro-slot__time${['arrived', 'inProgress'].includes(a.status) ? ' is-now' : ''}`}>{hhmm(a.start)}</span>
                  <span className={`pro-dot ${a.status === 'paid' || a.status === 'noShow' ? 'pro-dot--done' : 'pro-dot--sit'}${a.status === 'inProgress' ? ' pro-dot--now' : ''}`} />
                  <ApptCard a={a} />
                </div>
              ))}
              {!todays.length && <p className="pro-empty">{t('gr.noAppts')}</p>}
            </div>
          </section>

          <section className="card card--line pro-panel">
            <div className="dash-row">
              <h2 className="dash-h2">{t('gr.req.nearby')} <span className="muted" style={{ fontWeight: 500, fontSize: '.9rem' }}>· {near.length}</span></h2>
              <button type="button" className="link-btn" onClick={() => { d.setReqTab('near'); d.go('requests'); }}>{t('pro.req.all')} <Icon name="arrow-right" size="xs" /></button>
            </div>
            <div className="pro-reqs">
              {near.slice(0, 2).map((j) => <JobCard key={j.id} j={j} state="new" onOffer={d.openOffer} onDecline={d.openRefuse} />)}
              {!near.length && <p className="pro-empty">{t(d.newJobs.length ? 'gr.req.noneNear' : 'pro.req.empty.new')}</p>}
            </div>
          </section>
        </div>

        <div className="pro-col">
          <NextClient a={next} after={after} />
          <section className="card card--line pro-panel">
            <div className="dash-row" style={{ marginBottom: '.35rem' }}>
              <h2 className="dash-h2">{t('gr.freeSlots')}</h2>
              <button type="button" className="link-btn" style={{ fontSize: '.8rem' }} onClick={d.openHours}>
                <Icon name="clock" size="xs" /> {todayHours?.on && !d.blocked.includes(today) ? `${todayHours.from}–${todayHours.to}` : t('gr.hours.offToday')}
              </button>
            </div>
            <p className="muted" style={{ fontSize: '.8rem', marginBottom: '.75rem' }}>{slots.length ? t('gr.freeSlots.hint') : t('gr.freeSlots.none')}</p>
            <div className="gr-slots">
              {slots.slice(0, 12).map((s) => (
                <button key={s.getTime()} type="button" className="gr-slot" onClick={() => d.openAppt({ preset: { date: today, time: hhmm(s) } })}>{hhmm(s)}</button>
              ))}
            </div>
            <div className="pro-payout">
              <span className="tile tile--accent"><Icon name="banknote" /></span>
              <div style={{ flex: 1 }}><small>{t('pro.payout.next', { date: f.shortDate(ymd(nextFriday())) })}</small><b>{f.money2(d.pending)}</b></div>
              <button type="button" className="btn btn--soft btn--xs" onClick={() => d.go('earnings')}>{t('pro.details')}</button>
            </div>
          </section>
        </div>
      </div>

      <LatestReviews />
    </section>
  );
}

/* "Right now" card: its title follows the moment — in work, came in, late, next (today or another day) — and it
   re-renders every minute so "in 40 min" / "late by 10 min" stay true */
function useNow(ms = 60e3) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), ms); return () => clearInterval(id); }, [ms]);
  return now;
}

function NextClient({ a, after }) {
  const f = useFmt();
  const d = useDash();
  const svcLabel = useSvcLabel();
  const { t } = f;
  const now = useNow();
  if (!a) {
    return <section className="card card--line pro-panel"><h2 className="dash-h2">{t('gr.next')}</h2><p className="pro-empty">{t('gr.next.none')}</p></section>;
  }
  const dur = (ms) => { const m = Math.max(1, Math.round(Math.abs(ms) / 60e3)); return m < 60 ? t('gr.min', { n: m }) : t('gr.dur.hm', { h: Math.floor(m / 60), m: m % 60 }); };
  const isToday = ymd(a.start) === ymd(now);
  const late = a.status === 'booked' && a.start < now;
  // in work: counted from the moment work started (the timer), not from the booked time — the same length as booked
  const workStart = a.status === 'inProgress' && a.startedAt ? new Date(a.startedAt) : a.start;
  const workEnd = new Date(workStart.getTime() + (a.end - a.start));
  const { title, pill, tone } =
    a.status === 'inProgress' ? { title: t('gr.now.work'), tone: now > workEnd ? 'amber' : 'accent', pill: `${hhmm(workStart)}–${hhmm(workEnd)} · ${now > workEnd ? t('gr.now.over', { t: dur(now - workEnd) }) : t('gr.now.left', { t: dur(workEnd - now) })}` }
    : a.status === 'arrived' ? { title: t('gr.now.arrived'), tone: 'accent', pill: t('gr.now.booked', { time: hhmm(a.start) }) }
    // the whole booked time is over and nobody came: ask whether they came at all
    : late && now > a.end ? { title: t('gr.now.missed'), tone: 'amber', pill: t('gr.now.booked', { time: hhmm(a.start) }) }
    : late ? { title: t('gr.now.waiting'), tone: 'amber', pill: `${hhmm(a.start)} · ${t('gr.now.late', { t: dur(now - a.start) })}` }
    : isToday ? { title: t('gr.next'), tone: 'accent', pill: `${hhmm(a.start)} · ${t('gr.now.in', { t: dur(a.start - now) })}` }
    : { title: t('gr.next'), tone: 'muted', pill: `${capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(a.start))}, ${hhmm(a.start)}` };
  // the one step that fits the moment (the same as on the appointment card)
  const step = a.status === 'booked' ? isToday && ['arrived', 'log-in', 'gr.act.arrived'] : a.status === 'arrived' ? ['inProgress', 'play', 'gr.act.start'] : a.status === 'inProgress' ? ['done', 'check', 'gr.act.finish'] : null;
  const c = d.clients[a.client];
  const owner = ownerOf(c.owner);
  return (
    <section className="card card--line pro-panel gr-next">
      <div className="dash-row" style={{ margin: 0 }}>
        <h2 className="dash-h2">{a.status === 'inProgress' && <span className="gr-now__live" aria-hidden="true" />}{title}</h2>
        <span className={`gr-next__when gr-next__when--${tone}`}><Icon name={tone === 'muted' ? 'calendar-days' : tone === 'amber' ? 'alert-triangle' : 'clock'} size="xs" /> {pill}</span>
      </div>
      <div className="gr-next__top">
        <img src={c.img} alt="" />
        <div style={{ minWidth: 0 }}>
          <p className="pro-guest__name">{c.pet} {SPECIES_EMOJI[c.species] || ''}</p>
          <p className="pro-guest__owner">{c.breed} · {t('gr.size.' + c.size)}</p>
          <p className="pro-guest__owner">{owner.name} · {c.phone}</p>
        </div>
      </div>
      <p className="gr-next__svc"><Icon name="scissors" size="xs" /> <span>{svcLabel(a.services)}</span> <b>{f.money(a.price)}</b></p>
      {/* compact lines instead of tiles: an allergy only when there is one, the memo, the last visit */}
      <ul className="gr-next__info">
        {c.allergies && <li className="is-alert"><Icon name="alert-triangle" size="xs" /><span><small>{t('gr.allergies')}</small>{c.allergies}</span></li>}
        {c.memo && <li><Icon name="pen-line" size="xs" /><span><small>{t('gr.cl.memo')}</small>{c.memo}</span></li>}
        <li><Icon name="history" size="xs" /><span><small>{t('gr.cl.history')}</small>{c.history.length ? t('gr.cl.last', { date: f.shortDate(c.history[0].date) }) : t('gr.cl.never')}</span></li>
      </ul>
      <div className="gr-next__acts">
        {step && <button type="button" className="btn btn--primary btn--xs gr-next__wide" onClick={() => d.setStatus(a, step[0])}><Icon name={step[1]} size="xs" /> {t(step[2])}</button>}
        {late && <button type="button" className="btn btn--soft btn--xs gr-next__wide" onClick={() => d.setStatus(a, 'noShow')}><Icon name="x-circle" size="xs" /> {t('gr.act.noShow')}</button>}
        <button type="button" className="btn btn--xs gr-next__cl" onClick={() => { d.setSelClient(a.client); d.go('clients'); }}><Icon name="paw-print" size="xs" /> {t('gr.nav.clients')}</button>
        {d.isOffline(c.owner)
          ? c.phone && <a className="btn btn--xs gr-next__msg" href={`tel:${c.phone.replace(/\s/g, '')}`}><Icon name="phone" size="xs" /> {t('gr.act.call')}</a>
          : <button type="button" className="btn btn--xs gr-next__msg" onClick={() => d.messageOwner(c.owner, a.id)}><Icon name="message-circle" size="xs" /> {t('gr.act.message')}</button>}
      </div>
      {after && a.status !== 'booked' && (
        <p className="gr-now__then"><Icon name="arrow-right" size="xs" /> {t('gr.now.then')}: <b>{d.clients[after.client]?.pet}</b> · {hhmm(after.start)}{after.start > now ? ` (${t('gr.now.in', { t: dur(after.start - now) })})` : ''}</p>
      )}
    </section>
  );
}

/* Owners picked one of my times in the chat (money frozen): confirm it here or in the chat. Checked against my
   schedule right now — a time taken meanwhile can't be confirmed, I offer other times instead. */
function PicksWaiting() {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const list = d.myOffers.filter((o) => o.status === 'pending' && o.pick);
  if (!list.length) return null;
  return (
    <section className="card card--line pro-panel gr-picks">
      <h2 className="dash-h2"><Icon name="hourglass" size="sm" /> {t('slot.waitingT')} <span className="muted" style={{ fontWeight: 500, fontSize: '.9rem' }}>· {list.length}</span></h2>
      {list.map((o) => {
        const s = { start: new Date(o.pick.start), end: new Date(o.pick.end) };
        const problem = d.checkSlot(s.start, s.end, { jobId: o.jobId });
        return (
          <div key={o.id} className="gr-picks__row">
            <img src={o.petImg} alt="" />
            <div style={{ minWidth: 0 }}>
              <b>{o.pet} · {o.owner}</b>
              <small>{capFirst(new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(s.start))}, {hhmm(s.start)}–{hhmm(s.end)}</small>
            </div>
            <span className={`chat-pick__st ${problem ? 'is-bad' : 'is-ok'}`}><Icon name={problem ? 'x-circle' : 'check'} size="xs" /> {problem ? t('slot.nowTaken') : t('slot.nowFree')}</span>
            <div className="gr-picks__acts">
              {problem
                ? <button type="button" className="btn btn--soft btn--xs" onClick={() => d.openPropose(o)}><Icon name="clock" size="xs" /> {t('slot.proposeAgain')}</button>
                : <button type="button" className="btn btn--primary btn--xs" onClick={() => d.confirmPick(o)}><Icon name="check" size="xs" /> {t('slot.confirm')}</button>}
              <button type="button" className="btn btn--ghost btn--xs" onClick={() => { d.go('messages'); d.openConv('m-' + o.id); }}><Icon name="message-circle" size="xs" /> {t('slot.toChat')}</button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
