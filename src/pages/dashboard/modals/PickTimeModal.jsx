/* "Choose a time" — the salon couldn't take the time of my direct request and asked me to choose another one.
   A month calendar of the salon's free days (from today, up to 8 weeks ahead; days without a free time are greyed out),
   then the free times of the chosen day for the length my services take. The pick goes to the salon, which checks it in
   its calendar and confirms (lib/invites.js askPick → market.pick → the salon's "Confirm booking"). */
import { useMemo, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { freeAlternatives } from '../../groomer/availability.js';
import { ymd } from '../../../lib/utils.js';
import { useDash, useFmt } from '../shared.jsx';

const WEEKS = 8;
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/* how long the booking takes: from the offer's "09:00–09:45", else an hour */
const lenOf = (o) => {
  if (o?.len) return o.len; // the salon said how long it takes
  // a salon's answer with times: as long as those times
  if (o?.slots?.length) { const m = Math.round((new Date(o.slots[0].end) - new Date(o.slots[0].start)) / 60e3); if (m > 0) return m; }
  const [a, b] = String(o?.time || '').split(/[–-]/).map((x) => x.trim().slice(0, 5));
  const m = (s) => (/^\d\d:\d\d$/.test(s || '') ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : null);
  return m(a) != null && m(b) > m(a) ? m(b) - m(a) : 60;
};

export default function PickTimeModal({ id }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const o = id ? d.marketOffer(id) : null;
  const len = lenOf(o);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const last = new Date(today); last.setDate(last.getDate() + WEEKS * 7);
  // free times of every day in the window (the salon's hours, closed dates and bookings), counted once per opening
  const free = useMemo(() => {
    if (!o) return {};
    const out = {};
    for (let x = new Date(today); x < last; x.setDate(x.getDate() + 1)) {
      const iso = ymd(x);
      const g = freeAlternatives(o.pro.id, o.pro.role, iso, len, o.id, { days: 1, look: 1, max: 40 })[0];
      if (g && g.iso === iso) out[iso] = g.times;
    }
    return out;
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // open on the day the owner asked for, if the provider is free then; else the first free day
  const firstFree = (o?.from && free[o.from] ? o.from : null) || Object.keys(free).sort()[0] || null;
  const [month, setMonth] = useState(null); // first day of the shown month
  const [day, setDay] = useState(null);
  const [time, setTime] = useState(null);
  const shownDay = day || firstFree;
  const m0 = month || new Date((shownDay ? new Date(shownDay + 'T00:00') : today).getFullYear(), (shownDay ? new Date(shownDay + 'T00:00') : today).getMonth(), 1);
  const cells = useMemo(() => {
    const first = new Date(m0); const lead = (first.getDay() + 6) % 7; // weeks start on Monday
    const n = new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => new Date(m0.getFullYear(), m0.getMonth(), i + 1))];
  }, [+m0]); // eslint-disable-line react-hooks/exhaustive-deps
  const canPrev = m0 > today;
  const canNext = new Date(m0.getFullYear(), m0.getMonth() + 1, 1) < last;
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(new Date(2024, 0, 1 + i)));
  const times = shownDay ? free[shownDay] || [] : [];
  const close = () => { setDay(null); setTime(null); setMonth(null); d.closeModal(); };
  // a direct request: the salon confirms my pick · an answer to my open request: I book that time (confirm & pay)
  const send = () => {
    if (!o || !time) return;
    const slot = time;
    close();
    if (o.status === 'invited') d.pickInviteTime(o, slot); else d.openModal({ payConfirm: o.id, slot });
  };

  return (
    <Modal open={!!o} onClose={close} labelledBy="ptTitle" panelClass="dash-modal__panel--sm">
      <div className="dash-modal__head">
        <h2 id="ptTitle">{t('pt.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      {o && (
        <div className="dash-modal__body pt">
          <div className="dash-summary"><img src={o.petImg} alt="" /><div><b>{o.pro.name}</b><small>{f.svcName(o.svc)} · {o.pet} · {t('gr.min', { n: len })}</small></div></div>
          {!firstFree ? <p className="pro-empty">{t('pt.none', { w: WEEKS })}</p> : (
            <>
              <div className="pt-cal">
                <div className="pt-cal__head">
                  <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" disabled={!canPrev} aria-label={t('pt.prev')} onClick={() => setMonth(new Date(m0.getFullYear(), m0.getMonth() - 1, 1))}><Icon name="chevron-left" size="sm" /></button>
                  <b>{((s) => s.charAt(0).toUpperCase() + s.slice(1))(new Intl.DateTimeFormat(f.locale, { month: 'long', year: 'numeric' }).format(m0))}</b>
                  <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" disabled={!canNext} aria-label={t('pt.next')} onClick={() => setMonth(new Date(m0.getFullYear(), m0.getMonth() + 1, 1))}><Icon name="chevron-right" size="sm" /></button>
                </div>
                <div className="pt-cal__grid">
                  {weekdays.map((w) => <span key={w} className="pt-cal__wd">{w}</span>)}
                  {cells.map((x, i) => {
                    if (!x) return <span key={'e' + i} />;
                    const iso = ymd(x);
                    const n = free[iso]?.length || 0;
                    return (
                      <button key={iso} type="button" className={`pt-day${iso === shownDay ? ' is-on' : ''}${n ? ' has-free' : ''}`} disabled={!n}
                        aria-pressed={iso === shownDay} onClick={() => { setDay(iso); setTime(null); }}>
                        {x.getDate()}{n > 0 && <i />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="dash-label">{t('pt.timesOn', { date: f.shortDate(shownDay) })}</p>
                <div className="pt-times">
                  {times.map((s) => (
                    <button key={+s.start} type="button" className={`slot-chip${time && +time.start === +s.start ? ' is-chosen' : ''}`} aria-pressed={!!time && +time.start === +s.start} onClick={() => setTime(s)}>{hm(s.start)}</button>
                  ))}
                </div>
              </div>
              <p className="muted" style={{ fontSize: '.78rem' }}><Icon name="info" size="xs" /> {t('pt.note')}</p>
            </>
          )}
        </div>
      )}
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="button" className="btn btn--primary btn--sm" disabled={!time} onClick={send}>
          <Icon name="send" size="sm" /> {time ? t('pt.send', { when: `${f.shortDate(ymd(time.start))}, ${hm(time.start)}` }) : t('pt.pick')}
        </button>
      </div>
    </Modal>
  );
}
