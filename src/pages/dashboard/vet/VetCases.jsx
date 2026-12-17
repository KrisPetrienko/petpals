/* Owner overview — my vet visits as a tracker (Asked → Estimate → Booked → Bill) with what to do at each step,
   and "My clinic" (the clinic I have a plan with: its phone, the night number out of hours). */
import { requireReady } from '../../../components/ReadyGate.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { useDash, useFmt } from '../shared.jsx';
import { BILL_CONFIRM_H, VET_FREE_CANCEL_H, billAutoAt, clinicLateFee, book, cancelCase, cancelTerms, chooseAnswer, clinicName, clinicOf, confirmBill, distOf, followUpOf, insuredPet, isOpen, myClinic, ownerTodo, rangeOf, rateCase, seeCase, stepOf, useVet } from '../../../lib/vet.js';
import { freeAlternatives, slotLen } from '../../groomer/availability.js';
import { hoursOf } from '../../groomer/availability.js';
import { workRange } from '../../groomer/hours.js';
import { ymd } from '../../../lib/utils.js';
import { proById } from '../../../lib/pros.js';
import { hhmm } from '../../provider/shared.jsx';
import { readVet as readVetSafe } from '../../../lib/vet.js';

const KEEP = 7 * 864e5; // closed, cancelled or declined cases stay on the overview for a week
const tel = (p) => 'tel:' + String(p || '').replace(/[^\d+]/g, '');

/** The number to call now: the clinic's, or its night number when it is closed */
export function clinicPhone(c) {
  if (!c) return null;
  const r = workRange(hoursOf(c.id, 'vet'), ymd(new Date()));
  const open = !!r && new Date() >= r.open && new Date() < r.close;
  return { open, phone: open || !c.night ? c.phone : c.night };
}

export function useSlotText() {
  const f = useFmt();
  return (iso) => {
    const d = new Date(iso);
    const day = ymd(d) === f.TODAY ? f.t('dash.today') : new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
    return `${day} ${hhmm(d)}`;
  };
}

/** My vet cases worth showing: open ones, and closed / cancelled ones for a week (a bill to confirm stays) */
export function useMyVetCases() {
  const d = useDash();
  const v = useVet();
  return v.cases.filter((c) => c.ownerId === d.uid && (['new', 'est', 'booked', 'now'].includes(c.status)
    || (c.status === 'closed' && (Date.now() - c.final.at < KEEP || (c.settle?.need && !c.settle?.confirmedAt)))
    || (['cancelled', 'declined'].includes(c.status) && Date.now() - (c.declinedAt || c.cancelledAt || 0) < KEEP && (c.cancelledBy !== 'owner' || c.cancelFee > 0 || c.refund > 0))))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/* Short title of a case for its one-line row */
export function useCaseTitle() {
  const { t } = useFmt();
  const slotText = useSlotText();
  return (c) => ({
    new: isOpen(c) ? t('vet.o.h.newOpen') : t('vet.o.h.new', { name: c.clinic }), est: isOpen(c) ? t('vet.o.h.estOpen', { n: (c.answers || []).length }) : t('vet.o.h.est'), booked: t('vet.o.h.booked', { when: c.booking ? slotText(c.booking.slot) : '' }),
    now: t('vet.o.h.now'), closed: c.settle?.need && !c.settle?.confirmedAt ? t('vet.o.h.confirm') : t('vet.o.h.closed'),
    declined: t('vet.o.h.declined', { name: c.clinic }), cancelled: c.noShow ? t('vet.nc.hNoShow') : c.cancelledBy === 'owner' ? t('vet.nc.hOwn') : t('vet.o.h.cancelled', { name: c.clinic || t('vet.o.nearby') }),
  }[c.status]);
}

/* Which case leads the card: one waiting for me first, then the visit happening now, the nearest booked one, the newest */
const RANK = { est: 0, closed: 1, now: 2, booked: 3, new: 4, declined: 5, cancelled: 6 };
const byUrgency = (a, b) => (!!ownerTodo(b) - !!ownerTodo(a)) || (RANK[a.status] - RANK[b.status])
  || (a.status === 'booked' ? new Date(a.booking.slot) - new Date(b.booking.slot) : b.createdAt - a.createdAt);

/** The lead case, big: what's going on, two facts and the one thing to do; the whole block opens the case */
function VetHero({ c }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const slotText = useSlotText();
  const need = ownerTodo(c);
  const bill = c.status === 'closed';
  const open = isOpen(c);
  // an open request answered by several clinics: the cheapest sure part … the dearest top
  const rs = open ? (c.answers || []).map((a) => rangeOf(a.lines)) : [];
  const range = c.estimate ? rangeOf(c.estimate.lines) : rs.length ? { lo: Math.min(...rs.map((r) => r.lo)), hi: Math.max(...rs.map((r) => r.hi)) } : null;
  const free = (c.estimate?.slots || []).filter((s) => new Date(s) > new Date()).sort();
  const money = (r) => (r.hi > r.lo ? `${f.money(r.lo)}–${f.money(r.hi)}` : f.money(r.lo));
  // only the current status is computed: a case without a booking has no time to format
  const facts = ({
    est: () => (open ? [range ? [t('vet.o.sd.range'), money(range)] : null, [t('vet.o.sd.radius'), t('vet.o.km', { km: c.reach || 25 })]]
      : [[t('vet.o.sd.range'), money(range)], c.estimate?.slotMode === 'free3' ? [t('vet.o.sd.free'), t('vet.o.free3Short')] : free.length ? [t('vet.o.sd.free'), slotText(free[0])] : null]),
    new: () => (open ? [[t('vet.o.sd.radius'), t('vet.o.km', { km: c.reach || 25 })]] : []),
    booked: () => [[t('vet.o.sd.when'), slotText(c.booking?.slot)], [t('vet.o.pay'), t(c.booking?.pay === 'online' ? 'vet.pay.online' : 'vet.pay.clinic')]],
    now: () => [[t('vet.o.sd.when'), slotText(c.booking?.slot)], range ? [t('vet.o.sd.range'), money(range)] : null],
    closed: () => [[t('vet.o.sd.total'), c.final ? f.money(c.final.total) : '']],
  }[c.status] || (() => []))();
  const cta = c.status === 'est' ? (open ? 'vet.o.sd.ctaCompare' : 'vet.o.sd.ctaEst') : bill && need ? 'vet.o.sd.ctaBill' : 'vet.o.sd.ctaOpen';
  return (
    <button type="button" className={`vt-hero${need ? ' is-need' : ''}`} onClick={() => d.openModal({ vetCase: c.id })}>
      <span className="vt-hero__top">
        <img src={c.pet.img} alt="" />
        <span><b>{c.pet.name}</b><small className={`vt-hero__st vt-hero__st--${c.status}`}><i />{open && c.status === 'est' ? t('vet.o.sd.estOpen', { n: rs.length }) : t('vet.o.sd.' + (bill && need ? 'bill' : open && c.status === 'new' ? 'newOpen' : c.status))}</small></span>
      </span>
      {facts.filter(Boolean).map(([k, val]) => <span key={k} className="vt-hero__fact"><span>{k}</span><b>{val}</b></span>)}
      <span className={`vt-hero__cta${need ? ' is-need' : ''}`}>{t(cta)} <Icon name="arrow-right" size="xs" /></span>
    </button>
  );
}

/** The lead case big + the others folded into short rows ("2 more visits") */
export function VetNext({ list }) {
  const { t } = useFmt();
  const [open, setOpen] = useState(false);
  const [lead, ...rest] = list.slice().sort(byUrgency);
  const boxRef = useRef(null);
  // unfolded: bring the whole card (down to the call button) into view — in the sidebar it may sit below the fold
  useEffect(() => {
    if (!open) return;
    const card = boxRef.current?.closest('.vt-side, .vt-own-list') || boxRef.current;
    setTimeout(() => card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
  }, [open]);
  const restNeed = rest.some(ownerTodo);
  return (
    <div className="vt-next" ref={boxRef}>
      <VetHero c={lead} />
      {rest.length > 0 && <>
        <button type="button" className="vt-more" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span>{t('vet.o.sd.more', { n: rest.length })}{restNeed && !open && <span className="vt-rowc__dot" aria-hidden="true" />}</span><Icon name="chevron-right" size="xs" />
        </button>
        {open && <VetRows list={rest} />}
      </>}
    </div>
  );
}

/** Short rows (pet · what's going on); a row opens the case in a window */
export function VetRows({ list }) {
  const d = useDash();
  const title = useCaseTitle();
  return (
    <div className="vt-rows">
      {list.map((c) => {
        const need = ownerTodo(c);
        return (
          <button key={c.id} type="button" className={`vt-rowc vt-rowc--${c.status}${need ? ' is-need' : ''}`} onClick={() => d.openModal({ vetCase: c.id })}>
            <img src={c.pet.img} alt="" />
            <span><b>{c.pet.name}</b><small>{title(c)}</small></span>
            {need ? <span className="vt-rowc__dot" aria-hidden="true" /> : <Icon name="chevron-right" size="xs" />}
          </button>
        );
      })}
    </div>
  );
}

/** Sidebar card (desktop): the lead vet case, the others folded, my clinic's call button */
export function VetSide() {
  const d = useDash();
  const { t } = useFmt();
  const v = useVet();
  const mine = useMyVetCases();
  const clinic = myClinic(d.uid, v);
  return (
    <div className="card card--line dash-help vt-side">
      <div className="vt-side__h"><b>{mine.length ? t('vet.o.title') : t('dash.help.t')}</b>
        {mine.length > 0 && <button type="button" className="icon-btn icon-btn--plain vt-side__add" aria-label={t('vet.o.describe')} title={t('vet.o.describe')} onClick={d.requestVet}><Icon name="plus" size="xs" /></button>}</div>
      {mine.length > 0 ? <VetNext list={mine} /> : <p>{clinic ? t('vet.o.helpMine', { name: clinic.name }) : t('dash.help.d')}</p>}
      {clinic ? (
        <a className="btn btn--primary btn--xs btn--block" href={tel(clinicPhone(clinic).phone)}>
          <Icon name="phone" size="xs" /> <span>{t('vet.o.call', { name: clinic.name })}</span>
        </a>
      ) : (
        <button type="button" className="btn btn--primary btn--xs btn--block" onClick={() => d.toast(t('dash.toast.vet'))}>
          <Icon name="phone" size="xs" /> <span>{t('dash.help.cta')}</span>
        </button>
      )}
    </div>
  );
}

/** A vet case opened from a row: the full card (estimate → booking → bill) */
export function VetCaseModal({ id }) {
  const d = useDash();
  const { t } = useFmt();
  const v = useVet();
  const live = id ? v.cases.find((c) => c.id === id) : null;
  const keep = useRef(null);
  if (live) keep.current = live; // keep the content while the window closes
  const c = live || keep.current;
  return (
    <Modal open={!!live} onClose={d.closeModal} labelledBy="vtCaseT">
      <div className="dash-modal__head">
        <div><h2 id="vtCaseT">{t('vet.o.title')}</h2>{c && <p className="muted" style={{ fontSize: '.85rem' }}>{c.clinic}</p>}</div>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">{c && <CaseCard key={c.id} c={c} />}</div>
    </Modal>
  );
}

/** Overview on phones and tablets (no sidebar there): the call button and the same card as the sidebar */
export default function VetCases() {
  const d = useDash();
  const { t } = useFmt();
  const v = useVet();
  const mine = useMyVetCases();
  const clinic = myClinic(d.uid, v);
  if (!mine.length && !clinic) return null;
  return (
    <div className="vt-own-list vt-own-list--mobile">
      <div className="vt-row vt-row--between"><h2 className="dash-h2">{t('vet.o.title')}</h2></div>
      {clinic && <MyClinic c={clinic} compact />}
      {mine.length > 0 && <VetNext list={mine} />}
    </div>
  );
}

export function MyClinic({ c, compact = false }) {
  const { t } = useFmt();
  const ph = clinicPhone(c);
  return (
    <a className={`vt-call${compact ? ' vt-call--sm' : ''}`} href={tel(ph.phone)}>
      <span className="vt-call__ic"><Icon name="phone" /></span>
      <span><b>{t('vet.o.call', { name: c.name })}</b><small>{ph.open ? t('vet.o.myClinic') : t('vet.o.night')} · {ph.phone}</small></span>
    </a>
  );
}

/** «Написать» — the same chat with the clinic as with any provider (Messages, both sides; lib/market.js dms) */
function WriteClinic({ c }) {
  const d = useDash();
  const { t } = useFmt();
  const p = c.clinicId ? proById(c.clinicId) : null;
  if (!p) return null;
  return <button type="button" className="btn btn--soft btn--xs" onClick={() => { d.closeModal(); d.messagePro(p); }}><Icon name="message-circle" size="xs" /> {t('vet.chat.clinic')}</button>;
}

function CaseCard({ c }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const slotText = useSlotText();
  const step = stepOf(c);
  const [askCancel, setAskCancel] = useState(false); // «Отменить визит» first shows what it costs
  const [force, setForce] = useState(false); // sudden illness / accident: no fee (Finnish consumer law)
  useEffect(() => { if (c.status === 'est' && !c.seen?.owner) seeCase(c.id); }, [c.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const range = c.estimate ? rangeOf(c.estimate.lines) : null;
  const clinic = clinicOf(c.clinicId);
  const STEPS = ['asked', 'est', 'book', 'bill'];
  const title = {
    new: isOpen(c) ? t('vet.o.h.newOpen') : t('vet.o.h.new', { name: c.clinic }), est: isOpen(c) ? t('vet.o.h.estOpen', { n: (c.answers || []).length }) : t('vet.o.h.est'), booked: t('vet.o.h.booked', { when: c.booking ? slotText(c.booking.slot) : '' }),
    now: t('vet.o.h.now'), closed: c.settle?.need && !c.settle?.confirmedAt ? t('vet.o.h.confirm') : t('vet.o.h.closed'),
    declined: t('vet.o.h.declined', { name: c.clinic }), cancelled: c.noShow ? t('vet.nc.hNoShow') : c.cancelledBy === 'owner' ? t('vet.nc.hOwn') : t('vet.o.h.cancelled', { name: c.clinic || t('vet.o.nearby') }),
  }[c.status];


  return (
    <div className={`card card--line vt-oc${c.status === 'est' || (c.status === 'closed' && c.settle?.need && !c.settle?.confirmedAt) ? ' is-need' : ''}`}>
      <div className="vt-oc__hero">
        <img src={c.pet.img} alt="" />
        <div>
          <small>{c.pet.name} · {c.clinic || t('vet.o.nearbyR', { km: c.reach || 25 })}</small>
          <h3>{title}</h3>
        </div>
      </div>
      {!['declined', 'cancelled'].includes(c.status) && (
        <div className="vt-track">{STEPS.map((s, i) => <div key={s} className={i < step || (i === step && c.status === 'closed') ? 'is-on' : i === step ? 'is-now' : ''}><i />{t('vet.o.s.' + s)}</div>)}</div>
      )}

      {c.status === 'new' && <>
        <p className="vt-say">{c.text}</p>
        <div className="vt-row vt-row--between"><span className="muted" style={{ fontSize: '.8rem' }}>{isOpen(c) ? t('vet.o.waitOpen', { km: c.reach || 25 }) : t('vet.o.waitHint')}</span>
          <button type="button" className="btn btn--line btn--xs" onClick={() => { cancelCase(c.id, 'owner'); d.toast(t('vet.o.withdrawn')); }}>{t('vet.o.withdraw')}</button></div>
      </>}

      {c.status === 'est' && !isOpen(c) && <>
        <div className="vt-range"><b>{range.hi > range.lo ? `${f.money(range.lo)}–${f.money(range.hi)}` : f.money(range.lo)}</b><span>{t('vet.o.exactAfter')}</span></div>
        <div className="vt-lines">{c.estimate.lines.map((l, i) => <div key={i} className={l.maybe ? 'is-maybe' : ''}><span>{l.name}{l.maybe && <em> · {t('vet.e.ifNeeded')}</em>}</span><b>{f.money(l.price)}</b></div>)}</div>
        {c.estimate.note && <p className="vt-say">{c.estimate.note}</p>}
        <BookBox est={c.estimate} clinicId={c.clinicId} onBook={(x) => book(c.id, x)} onNo={() => { cancelCase(c.id, 'owner'); d.toast(t('vet.o.withdrawn')); }} />
        <div className="vt-row"><WriteClinic c={c} /></div>
      </>}
      {c.status === 'est' && isOpen(c) && <Answers c={c} />}

      {(c.status === 'booked' || c.status === 'now') && <>
        {c.followUp && <p className="vt-note vt-note--box"><Icon name="rotate-ccw" size="sm" /> <span>{t('vet.fu.ownerNote', { clinic: c.clinic, date: c.followUp.at ? f.longDate(ymd(new Date(c.followUp.at))) : '' })}</span></p>}
        <p className="vt-note"><Icon name={c.booking.pay === 'online' ? 'credit-card' : 'store'} size="sm" />
          {c.booking.pay === 'online' ? t('vet.o.held', { amount: f.money(c.booking.reserve), card: c.booking.card || '' }) : t('vet.o.atClinic')}</p>
        <div className="vt-row">
          {clinic.profile.phone && <a className="btn btn--soft btn--xs" href={tel(clinic.profile.phone)}><Icon name="phone" size="xs" /> {t('vet.o.callShort')}</a>}
          <WriteClinic c={c} />
          {c.status === 'booked' && !askCancel && <button type="button" className="btn btn--line btn--xs" onClick={() => setAskCancel(true)}>{t('vet.o.cancelVisit')}</button>}
        </div>
        {c.status === 'booked' && !askCancel && (() => { const k = cancelTerms(c); return <p className="vt-note"><Icon name="calendar-x" size="sm" /> {k.late ? t(k.fee ? 'vet.nc.lateFee' : 'vet.nc.lateClinic', { fee: f.money(k.fee) }) + ' ' + t('vet.nc.forceShort') : t('vet.nc.freeUntil', { when: slotText(new Date(k.freeUntil).toISOString()) })}</p>; })()}
        {c.status === 'booked' && askCancel && (() => { const k = cancelTerms(c, Date.now(), force); const late = cancelTerms(c).late; return (
          <div className="vt-note vt-note--box is-warn"><Icon name="alert-circle" size="sm" />
            <span>{!late ? t(k.online ? 'vet.nc.qFreeOnline' : 'vet.nc.qFree', { amount: f.money(k.hold) }) : force ? t(k.online ? 'vet.nc.qForce' : 'vet.nc.qFree', { amount: f.money(k.hold) }) : k.fee ? t('vet.nc.qLate', { fee: f.money(k.fee), refund: f.money(k.refund) }) : t('vet.nc.qLateClinic')}
              {late && <label className="vt-force"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /> {t('vet.nc.force')}</label>}</span>
            <span className="vt-row">
              <button type="button" className="btn btn--line btn--xs" onClick={() => setAskCancel(false)}>{t('vet.nc.keep')}</button>
              <button type="button" className="btn btn--primary btn--xs" onClick={() => { cancelCase(c.id, 'owner', { force }); setAskCancel(false); d.toast(t('vet.o.cancelled')); }}>{t('vet.nc.yes')}</button>
            </span>
          </div>); })()}
      </>}

      {c.status === 'closed' && <Bill c={c} />}
      {c.status === 'closed' && <div className="vt-row"><WriteClinic c={c} /></div>}
      {c.status === 'declined' && c.declineNote && <p className="vt-say">{c.declineNote}</p>}
      {c.status === 'cancelled' && c.booking && (c.noShow || c.refund > 0) && <p className="vt-note vt-note--box"><Icon name={c.noShow ? 'user-x' : 'rotate-ccw'} size="sm" />
        <span>{c.noShow ? (c.cancelFee ? t('vet.nc.ownerNoShow', { fee: f.money(c.cancelFee), refund: f.money(c.refund || 0) }) : t('vet.nc.ownerNoShowClinic')) : c.cancelFee > 0 ? t('vet.nc.refundPart', { fee: f.money(c.cancelFee), refund: f.money(c.refund) }) : t('vet.nc.refundFull', { amount: f.money(c.refund) })}</span></p>}
    </div>
  );
}

/** Times the owner can book from a clinic's answer: the ones it picked, or its free times over its next 3 working days */
function useBookable(est, clinicId) {
  return useMemo(() => {
    if (!est) return [];
    if (est.slotMode === 'free3') return freeAlternatives(clinicId, 'vet', ymd(new Date()), slotLen('vet'), null, { days: 3, look: 21, max: 40 }).map((x) => [x.iso, x.times.map((y) => y.start.toISOString())]);
    const by = {};
    (est.slots || []).filter((x) => new Date(x) > new Date()).sort().forEach((x) => { const k = ymd(new Date(x)); (by[k] = by[k] || []).push(x); });
    return Object.entries(by);
  }, [est, clinicId]);
}

/** Pick a time + how to pay, then book (a clinic's own case, or one answer of an open request) */
function BookBox({ est, clinicId, onBook, onNo, noLabel }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const slotText = useSlotText();
  const days = useBookable(est, clinicId);
  const all = days.flatMap(([, xs]) => xs);
  const [slot, setSlot] = useState(() => all[0] || null);
  const [day, setDay] = useState(null); // the day whose times are shown (the chosen time's day at first)
  const [pay, setPay] = useState('online');
  const curDay = day || (slot ? ymd(new Date(slot)) : days[0]?.[0]);
  const times = (days.find(([iso]) => iso === curDay) || days[0] || [null, []])[1];
  const dayBtn = (iso) => { const x = new Date(`${iso}T12:00`); return { wd: iso === f.TODAY ? t('dash.today') : new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(x), n: x.getDate(), mon: new Intl.DateTimeFormat(f.locale, { month: 'short' }).format(x) }; };
  const card = d.payMethods?.find((x) => x.def) || d.payMethods?.[0];
  const range = rangeOf(est.lines);
  function go() {
    if (!slot) return;
    if (!requireReady()) return;
    if (pay === 'online' && !card) { d.toast(t('vet.o.noCard')); return; }
    onBook({ slot, pay, card: card?.last4 });
    d.toast(t('vet.o.booked', { when: slotText(slot) }));
  }
  return (
    <div className="vt-stack">
      <p className="dash-label">{t('vet.o.time')}{est.slotMode === 'free3' && <small className="muted"> · {t('vet.o.free3')}</small>}</p>
      {days.length ? <>
        {days.length > 1 && (
          <div className="vt-bk-days" role="radiogroup" aria-label={t('vet.o.time')}>
            {days.map(([iso, xs]) => { const b = dayBtn(iso); const on = iso === curDay; return (
              <button key={iso} type="button" role="radio" aria-checked={on} className={xs.includes(slot) ? 'has-pick' : ''} onClick={() => setDay(iso)}>
                <small>{b.wd}</small><b>{b.n}</b><i>{b.mon}</i>
              </button>
            ); })}
          </div>
        )}
        {days.length === 1 && <small className="vt-bk-one">{(() => { const b = dayBtn(days[0][0]); return `${b.wd}, ${b.n} ${b.mon}`; })()}</small>}
        <div className="vt-bk-times">{times.map((x) => <button key={x} type="button" className="chip chip--sm" aria-pressed={slot === x} onClick={() => setSlot(x)}>{hhmm(new Date(x))}</button>)}</div>
      </> : <p className="vt-note"><Icon name="calendar-x" size="sm" /> {t('vet.o.timesGone')}</p>}
      <p className="dash-label">{t('vet.o.pay')}</p>
      <div className="vt-pay">
        <button type="button" aria-pressed={pay === 'online'} onClick={() => setPay('online')}><b><Icon name="credit-card" size="sm" /> {t('vet.pay.online')}</b><span>{t('vet.o.payOnlineD', { amount: f.money(range.hi) })}</span></button>
        <button type="button" aria-pressed={pay === 'clinic'} onClick={() => setPay('clinic')}><b><Icon name="store" size="sm" /> {t('vet.pay.clinic')}</b><span>{t('vet.o.payClinicD')}</span></button>
      </div>
      <p className="vt-note vt-terms"><Icon name="calendar-x" size="sm" /> <span>{pay === 'online'
        ? t('vet.nc.termsOnline', { h: VET_FREE_CANCEL_H, fee: f.money(clinicLateFee(clinicId)) })
        : t('vet.nc.termsClinic', { h: VET_FREE_CANCEL_H })}</span></p>
      <div className="vt-row vt-row--between">
        {onNo ? <button type="button" className="btn btn--line btn--sm" onClick={onNo}>{noLabel || t('vet.o.no')}</button> : <span />}
        <button type="button" className="btn btn--primary btn--sm" disabled={!slot} onClick={go}><Icon name="calendar-check" size="sm" /> {t('vet.o.book')}</button>
      </div>
    </div>
  );
}

/** An open request answered by several clinics: compare them, open one, book it */
function Answers({ c }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const [sort, setSort] = useState('price');
  const [openId, setOpenId] = useState(null);
  const my = myClinic(d.uid);
  const list = (c.answers || []).map((a) => ({ ...a, r: rangeOf(a.lines), km: (() => { const k = distOf(c, a.clinicId); return k == null ? null : Math.round(k * 10) / 10; })(), mine: my?.id === a.clinicId, rating: clinicRating(a.clinicId) }))
    .sort((a, b) => (b.mine - a.mine) || (sort === 'price' ? a.r.lo - b.r.lo : sort === 'near' ? (a.km ?? 999) - (b.km ?? 999) : (firstTime(a) - firstTime(b))));
  return (
    <div className="vt-stack">
      <p className="vt-say">{c.text}</p>
      <div className="vt-row vt-row--between">
        <span className="dash-label" style={{ margin: 0 }}>{t('vet.o.answers', { n: list.length })}</span>
        <span className="vt-row">{['price', 'near', 'soon'].map((k) => <button key={k} type="button" className="chip chip--sm" aria-pressed={sort === k} onClick={() => setSort(k)}>{t('vet.o.sort.' + k)}</button>)}</span>
      </div>
      {list.map((a) => (
        <div key={a.clinicId} className={`vt-ans${openId === a.clinicId ? ' is-open' : ''}`}>
          <button type="button" className="vt-ans__h" onClick={() => setOpenId((x) => (x === a.clinicId ? null : a.clinicId))} aria-expanded={openId === a.clinicId}>
            <span className="vt-ans__ic"><Icon name="stethoscope" size="sm" /></span>
            <span className="vt-ans__who"><b>{a.clinic || clinicName(a.clinicId)}</b>
              <small>{[a.mine && t('vet.o.myClinic'), a.rating && `★ ${f.num(a.rating)}`, a.km != null && t('vet.o.km', { km: f.num(a.km) })].filter(Boolean).join(' · ')}</small></span>
            <span className="vt-ans__price"><b>{a.r.hi > a.r.lo ? `${f.money(a.r.lo)}–${f.money(a.r.hi)}` : f.money(a.r.lo)}</b><small>{a.slotMode === 'free3' ? t('vet.o.free3Short') : a.slots?.length ? slotShort(f, a.slots[0]) : ''}</small></span>
          </button>
          {a.note && <p className="vt-ans__note">«{a.note}»</p>}
          {openId === a.clinicId && (
            <div className="vt-ans__body">
              <div className="vt-lines">{a.lines.map((l, i) => <div key={i} className={l.maybe ? 'is-maybe' : ''}><span>{l.name}{l.maybe && <em> · {t('vet.e.ifNeeded')}</em>}</span><b>{f.money(l.price)}</b></div>)}</div>
              <BookBox est={a} clinicId={a.clinicId} onBook={(x) => chooseAnswer(c.id, a.clinicId, x)} />
            </div>
          )}
          {openId !== a.clinicId && <button type="button" className="btn btn--soft btn--xs vt-ans__go" onClick={() => setOpenId(a.clinicId)}>{t('vet.o.chooseTime')} <Icon name="arrow-right" size="xs" /></button>}
        </div>
      ))}
      <div className="vt-row vt-row--between"><span className="muted" style={{ fontSize: '.78rem' }}>{t('vet.o.moreMayCome')}</span>
        <button type="button" className="btn btn--line btn--xs" onClick={() => { cancelCase(c.id, 'owner'); d.toast(t('vet.o.withdrawn')); }}>{t('vet.o.withdraw')}</button></div>
    </div>
  );
}
const firstTime = (a) => (a.slotMode === 'free3' ? Date.now() + 864e5 : new Date((a.slots || []).slice().sort()[0] || 8.64e15).getTime());
const slotShort = (f, iso) => new Intl.DateTimeFormat(f.locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
/* clinic's rating from owners' ratings of closed visits */
function clinicRating(id) {
  const rs = readVetSafe().cases.filter((x) => x.clinicId === id && x.rating).map((x) => x.rating);
  return rs.length ? Math.round((rs.reduce((s, x) => s + x, 0) / rs.length) * 10) / 10 : null;
}

function Bill({ c }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const online = c.booking?.pay === 'online';
  const need = c.settle?.need && !c.settle?.confirmedAt;
  const est = c.estimate.lines.filter((l) => !c.final.lines.some((x) => x.name === l.name));
  const nextDay = c.final.next ? new Date(c.final.at + c.final.next * 864e5) : null;
  const vstore = useVet();
  const fu = followUpOf(c, vstore); // the follow-up already booked
  const slotText = useSlotText();
  const ins = clinicOf(c.clinicId).insurance;
  const insured = insuredPet(d.uid, c.pet.name);
  return (
    <div className="vt-stack">
      <div className="vt-rcpt">
        <div className="vt-rcpt__h">
          <b>{f.money(c.final.total)}</b>
          {online && c.settle.refund > 0 && <span className="pill pill--accent"><Icon name="rotate-ccw" size="xs" /> {t('vet.o.refund', { amount: f.money(c.settle.refund) })}</span>}
        </div>
        <div className="vt-lines">
          {c.final.lines.map((l, i) => <div key={i}><span>{l.name}</span><b>{f.money(l.price)}</b></div>)}
          {est.map((l, i) => <div key={'x' + i} className="is-gone"><span>{l.name} — {t('vet.o.notNeeded')}</span><b>{f.money(l.price)}</b></div>)}
        </div>
        {online && <small className="muted">{t('vet.o.charged', { held: f.money(c.booking.reserve), charged: f.money(c.settle.charged), card: c.booking.card || '' })}</small>}
      </div>
      {c.final.note && <div><p className="dash-label">{t('vet.o.conclusion')}</p><p className="vt-say">{c.final.note}</p></div>}
      {need && (
        <div className="vt-note vt-note--box is-warn"><Icon name="alert-circle" size="sm" />
          <span>{online ? t('vet.o.extraQ', { amount: f.money(c.settle.extra) }) : t('vet.o.clinicQ', { amount: f.money(c.final.total) })}</span>
          <button type="button" className="btn btn--primary btn--xs" onClick={() => { confirmBill(c.id); d.toast(t('vet.o.confirmed')); }}>{t(online ? 'vet.o.payExtra' : 'vet.o.confirm')}</button>
        </div>
      )}
      {need && <p className="vt-note"><Icon name="hourglass" size="sm" /> {t(online ? 'vet.nc.autoOnline' : 'vet.nc.autoClinic', { h: BILL_CONFIRM_H, when: f.shortDate(ymd(new Date(billAutoAt(c)))) })}</p>}
      {c.settle?.auto && <p className="vt-note"><Icon name="check" size="sm" /> {c.settle.extraDue ? t('vet.nc.autoDoneExtra', { amount: f.money(c.settle.extraDue) }) : t('vet.nc.autoDone')}</p>}
      {nextDay && (
        <div className="vt-remind"><span className="vt-remind__d">{nextDay.getDate()}<small>{new Intl.DateTimeFormat(f.locale, { month: 'short' }).format(nextDay)}</small></span>
          {fu ? <>
            <span><b>{t('vet.fu.booked')}</b><small>{slotText(fu.booking.slot)}</small></span>
            <button type="button" className="btn btn--line btn--xs" onClick={() => d.openModal({ vetCase: fu.id })}>{t('vet.fu.open')}</button>
          </> : <>
            <span><b>{t('vet.o.followUp')}</b><small>{t('vet.fu.dueD')}</small></span>
            <button type="button" className="btn btn--primary btn--xs" onClick={() => d.openModal({ vetFollow: c.id })}><Icon name="calendar-plus" size="xs" /> {t('vet.fu.btn', { date: `${nextDay.getDate()} ${new Intl.DateTimeFormat(f.locale, { month: 'short' }).format(nextDay)}` })}</button>
          </>}</div>
      )}
      <div className="vt-row vt-row--between">
        <span className="dash-label" style={{ margin: 0 }}>{t('vet.o.rate')}</span>
        <span className="vt-rate">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={String(n)} className={n <= (c.rating || 0) ? 'is-on' : ''} onClick={() => { rateCase(c.id, n); d.toast(t('vet.o.thanks')); }}>★</button>)}</span>
      </div>
      {ins.on && ins.afterVisit && !insured && (
        <div className="vt-insure"><Icon name="shield-plus" size="sm" />
          <span><b>{t('vet.o.notInsured', { pet: c.pet.name })}</b><small>{t('vet.o.insHint')}</small></span>
          <button type="button" className="btn btn--line btn--xs" onClick={() => d.openModal({ vetIns: { clinicId: c.clinicId, pet: c.pet.name } })}>{t('vet.o.insSee')}</button></div>
      )}
    </div>
  );
}

/* "Your requests" (Requests page): my vet cases are kept in the vet store, not with the other requests,
   so they get their own card in the same list. Tab: active while it runs (or the bill waits for me), past when closed. */
export const vetTabOf = (c) => (['new', 'est', 'booked', 'now'].includes(c.status) || (c.status === 'closed' && c.settle?.need && !c.settle?.confirmedAt) ? 'active'
  : c.status === 'closed' ? 'past' : 'cancelled');
export function useVetRequests() {
  const d = useDash();
  const v = useVet();
  return v.cases.filter((c) => c.ownerId === d.uid).sort((a, b) => b.createdAt - a.createdAt);
}
export function VetReqCard({ c }) {
  const d = useDash();
  const f = useFmt();
  const { t } = f;
  const title = useCaseTitle();
  const slotText = useSlotText();
  const open = isOpen(c);
  const need = ownerTodo(c);
  const rs = open ? (c.answers || []).map((a) => rangeOf(a.lines)) : [];
  const range = c.estimate ? rangeOf(c.estimate.lines) : rs.length ? { lo: Math.min(...rs.map((r) => r.lo)), hi: Math.max(...rs.map((r) => r.hi)) } : null;
  const pill = { new: 'pill--amber', est: 'pill--amber', booked: 'pill--accent', now: 'pill--accent', closed: need ? 'pill--amber' : 'pill--muted' }[c.status] || 'pill--muted';
  const cta = c.status === 'est' ? (open ? 'vet.o.sd.ctaCompare' : 'vet.o.sd.ctaEst') : c.status === 'closed' && need ? 'vet.o.sd.ctaBill' : 'vet.o.sd.ctaOpen';
  return (
    <article className={`card card--line card--hover dash-req${['cancelled', 'declined'].includes(c.status) ? ' dash-req--muted' : ''}`}>
      <span className="tile tile--accent"><Icon name="stethoscope" /></span>
      <div className="dash-req__body">
        <div className="dash-req__title"><h3>{f.svcName('vetVisit')}</h3><span className="muted" style={{ fontSize: '.875rem' }}>· {c.pet.name}</span></div>
        <p className="dash-req__st" style={{ margin: '.3rem 0 .1rem' }}><span className={`pill ${pill}`}>{title(c)}</span></p>
        <p className="dash-req__meta">
          <span data-l={t(c.booking?.slot ? 'rqa.l.when' : 'rqa.l.sent')}><Icon name="calendar" size="xs" />{c.booking?.slot ? slotText(c.booking.slot) : f.shortDate(ymd(new Date(c.createdAt)))}</span>
          <span data-l={t(c.clinic ? 'rqa.l.clinic' : 'rqa.l.where')}><Icon name={open ? 'radar' : 'stethoscope'} size="xs" />{c.clinic || t('vet.o.nearbyR', { km: c.reach || 25 })}</span>
          {c.final ? <span data-l={t('rqa.l.total')}><Icon name="wallet" size="xs" />{f.money(c.final.total)}</span>
            : range && <span data-l={t('rqa.l.est')}><Icon name="wallet" size="xs" />{range.hi > range.lo ? `${f.money(range.lo)}–${f.money(range.hi)}` : f.money(range.lo)}</span>}
        </p>
        {c.text && <p className="dash-req__note" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>“{c.text}”</p>}
        <div className="dash-req__actions" style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '.5rem' }}>
          <button type="button" className={`btn btn--xs ${need || c.status === 'est' ? 'btn--primary' : 'btn--soft'}`} onClick={() => d.openModal({ vetCase: c.id })}>{t(cta)} <Icon name="arrow-right" size="xs" /></button>
        </div>
      </div>
    </article>
  );
}
