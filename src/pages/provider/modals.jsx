/* Provider dialogs: send an offer to a request, close dates, instant payout, payout method. */
import SlotPicker, { allTimes, useFreeDays } from './SlotPicker.jsx';
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { cleanIban, formatIban, isBic, isIban } from '../../lib/iban.js';
import { cardBrand, isCardNumber, payoutIcon, payoutLabel } from '../../lib/payout.js';
import { curSymbol, eurTo, flagError, inDays, isEmail, isPhone, notPast, okPrice, phoneInput, priceIn, ymd } from '../../lib/utils.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';
import { useJobFmt } from './shared.jsx';
import { DECLINE_REASONS } from '../../lib/invites.js';

export function OfferModal({ job }) {
  const f = useFmt();
  const d = useDash();
  const jf = useJobFmt();
  const { t } = f;
  const last = useRef(null);
  if (job) last.current = job;
  const j = last.current;
  const [msg, setMsg] = useState('');
  // The offer amount as typed + the currency it was typed in (bar currency). Switching the bar shows it converted
  // from that original; switching back shows exactly the typed amount. It is sent exactly as typed.
  const cur = f.currency;
  const [typed, setTyped] = useState({ v: '', c: cur });
  const price = typed.v === '' ? '' : String(priceIn(typed.v, typed.c, cur));
  const setPrice = (v) => setTyped({ v, c: cur });
  const [agree, setAgree] = useState(false);
  const [errs, setErrs] = useState([]); // what is still missing, said in words above the Send button
  const msgRef = useRef(), priceRef = useRef(), agreeRef = useRef(), slotRef = useRef(), planRef = useRef();
  /* A trainer answers a training request with a plan: one of their courses as a template (or their own), the sessions,
     the price for the whole course and the first session (it becomes the booking's date and time) */
  const planned = !!d.programs && j?.svc === 'training';
  const courses = planned ? Object.entries(d.programs).filter(([, x]) => x.on) : [];
  const [plan, setPlan] = useState({ course: null, sessions: [], date: '', time: '18:00' });
  const pickCourse = (k) => {
    const x = d.programs[k];
    setPlan((pl) => ({ ...pl, course: k, sessions: Array.from({ length: x?.sessions || 4 }, (_, i) => ({ topic: pl.sessions[i]?.topic || '', min: x?.min || 60 })) }));
    if (x?.price) setPrice(String(eurTo(x.price, cur)));
    planRef.current?.classList.remove('is-error');
  };
  const setSes = (i, patch) => setPlan((pl) => ({ ...pl, sessions: pl.sessions.map((x, k) => (k === i ? { ...x, ...patch } : x)) }));
  /* A salon (d.proposeSlots): the owner's time free → a normal offer at that time. Taken (or no time given) → the
     offer carries the salon's free times for the next 3 days as buttons in the chat; the owner taps one, the salon
     confirms it (lib/slots.js). */
  const propose = !!d.proposeSlots && !!j;
  const [picked, setPicked] = useState([]); // ISO starts
  const slotMins = propose ? Math.max(15, d.slotMinutes?.(j) || 60) : 60;
  const reqT1 = j ? String(j.time || '').split(/[–-]/)[0].trim().slice(0, 5) : '';
  const reqStart = j && /^\d\d:\d\d$/.test(reqT1) ? new Date(`${j.from}T${reqT1}`) : null;
  const reqFree = propose && reqStart && reqStart > new Date() && !d.checkSlot(reqStart, new Date(reqStart.getTime() + slotMins * 60e3), { jobId: j.id, context: 'offer' });
  const withTimes = propose && !reqFree;
  const slotDays = useFreeDays(withTimes ? j.from : null, slotMins, j?.id); // only to say how many free days the owner will see
  // Panels with a fixed schedule (groomer) pass checkSlot: no offer outside working hours or for a taken time
  const busy = (() => {
    if (!j || !d.checkSlot || propose) return null; // a salon proposes other times instead of being blocked
    const [t1 = '10:00'] = String(j.time || '').split(/[–-]/);
    const start = new Date(`${j.from}T${t1.trim().slice(0, 5) || '10:00'}`);
    if (Number.isNaN(start.getTime())) return null;
    // duration of the services the owner asked for (groomer's price list), else a full groom
    const mins = (j.services || []).reduce((m, k) => m + (d.prices?.[k]?.min || 0), 0) || d.prices?.fullGroom?.min || 60;
    const end = new Date(start.getTime() + mins * 60e3);
    return d.checkSlot(start, end, { jobId: j.id, context: 'offer' });
  })();

  useEffect(() => {
    if (!job) return;
    const name = job.owner.split(' ')[0];
    setMsg(propose ? t(reqFree ? 'slot.tplFree' : reqStart ? 'slot.tplBusy' : 'slot.tplNoTime', { name, pet: job.pet, time: reqT1 }) : t('jobs.template', { name, pet: job.pet }));
    // negotiable / 'by your price list': a salon starts from its own prices for the asked services and size, else empty
    const listed = job.budget.amount == null && d.prices && job.services?.length
      ? job.services.reduce((n, k) => n + (d.prices[k] && d.prices[k].on !== false ? Number(d.prices[k].price?.[job.size || 'M']) || 0 : 0), 0) : 0;
    setPrice(job.budget.amount != null ? String(eurTo(job.budget.amount, cur)) : listed > 0 ? String(eurTo(Math.round(listed * 100) / 100, cur)) : '');
    setAgree(false);
    if (job.svc === 'training' && d.programs) {
      const first = Object.entries(d.programs).find(([, x]) => x.on && x.kind === 'private') || Object.entries(d.programs).find(([, x]) => x.on);
      const start = job.from > inDays(1) ? job.from : inDays(2);
      setPlan({ course: null, sessions: [], date: start, time: notPast(start, '18:00', 15) });
      if (first) setTimeout(() => pickCourse(first[0]), 0);
    }
    // 3 free times ticked to start with — on the day the owner asked for first; tick more or others if you like
    const free = allTimes(slotDays).slice().sort();
    setPicked([...free.filter((iso) => iso.startsWith(job.from) || new Date(iso).toDateString() === new Date(job.from + 'T00:00').toDateString()), ...free].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3));
    [msgRef, priceRef, agreeRef, slotRef].forEach((r) => r.current?.classList.remove('is-error'));
    setErrs([]);
  }, [job?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function onSubmit(e) {
    e.preventDefault();
    if (!job || busy) return;
    const bad = [];
    if (!msg.trim()) bad.push(msgRef);
    if (!okPrice(typed.v, typed.c)) bad.push(priceRef);
    if (!agree) bad.push(agreeRef);
    const firstAt = planned && plan.date && /^\d\d:\d\d$/.test(plan.time) ? new Date(`${plan.date}T${plan.time}`) : null;
    if (planned && (!plan.sessions.length || !firstAt || firstAt <= new Date())) bad.push(planRef);
    bad.forEach((r) => flagError(r.current));
    const ERR = new Map([[msgRef, 'msg'], [priceRef, 'price'], [agreeRef, 'agree'], [slotRef, 'slot'], [planRef, 'plan']]);
    setErrs(bad.map((r) => ERR.get(r)));
    if (bad.length) { bad[0].current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); }
    if (bad.length) { bad[0].current.querySelector?.('input, textarea')?.focus(); return; }
    // the times go into the chat message as buttons (Messages → ChatSlots)
    // no fitting time: the owner gets my calendar and picks a free time; I confirm it then
    const slots = null;
    const planOut = planned ? { course: plan.course === 'own' ? null : plan.course, title: plan.course && plan.course !== 'own' ? d.progName(plan.course) : t('tr.plan.own'),
      sessions: plan.sessions.map((x, i) => ({ topic: x.topic.trim() || t('tr.plan.sesN', { n: i + 1 }), min: Number(x.min) || 60 })), first: firstAt.toISOString() } : null;
    d.sendOffer(job, { msg: msg.trim(), amount: Number(typed.v), cur: typed.c, slots, plan: planOut, askPick: withTimes, len: slotMins });
    d.closeModal();
  }

  return (
    <Modal open={!!job} onClose={d.closeModal} labelledBy="offerTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="offerTitle">{t('jobs.offerTitle')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {j && (
          <div className="dash-summary">
            <img src={j.petImg} alt="" />
            <div><b>{jf.title(j)}</b><small>{[j.owner, jf.dates(j), j.time].filter(Boolean).join(" · ")}</small></div>
          </div>
        )}
        <div className="field field--top" ref={msgRef}><Icon name="message-circle" /><div className="field__body">
          <label htmlFor="offMsg">{t('jobs.yourMsg')}</label>
          <textarea id="offMsg" rows="4" value={msg} onChange={(e) => { setMsg(e.target.value); msgRef.current.classList.remove('is-error'); }} />
        </div></div>
        {planned && (
          <div className="tr-plan" ref={planRef}>
            <p className="dash-label">{t('tr.plan.title')}</p>
            <div className="dash-chips">
              {courses.map(([k, x]) => <button key={k} type="button" className="chip chip--sm" aria-pressed={plan.course === k} onClick={() => pickCourse(k)}>{d.progName(k)}{x.sessions ? ` · ${x.sessions}` : ''}</button>)}
              <button type="button" className="chip chip--sm" aria-pressed={plan.course === 'own'} onClick={() => setPlan((pl) => ({ ...pl, course: 'own', sessions: pl.sessions.length ? pl.sessions : [{ topic: '', min: 60 }] }))}>{t('tr.plan.own')}</button>
            </div>
            <ol className="tr-plan__list">
              {plan.sessions.map((x, i) => (
                <li key={i}>
                  <input value={x.topic} placeholder={t('tr.plan.topicPh', { n: i + 1 })} onChange={(e) => setSes(i, { topic: e.target.value })} />
                  <label><input type="number" min="15" step="15" value={x.min} onChange={(e) => setSes(i, { min: e.target.value })} /> {t('tr.plan.min')}</label>
                  <button type="button" className="icon-btn icon-btn--plain icon-btn--sm" aria-label={t('tr.plan.remove')} disabled={plan.sessions.length === 1} onClick={() => setPlan((pl) => ({ ...pl, sessions: pl.sessions.filter((_, k) => k !== i) }))}><Icon name="x" size="xs" /></button>
                </li>
              ))}
            </ol>
            {plan.sessions.length < 20 && <button type="button" className="btn btn--soft btn--xs" onClick={() => setPlan((pl) => ({ ...pl, sessions: [...pl.sessions, { topic: '', min: pl.sessions[pl.sessions.length - 1]?.min || 60 }] }))}><Icon name="plus" size="xs" /> {t('tr.plan.add')}</button>}
            <div className="dash-grid-2" style={{ marginTop: '.6rem' }}>
              <div className="field"><Icon name="calendar-days" /><div className="field__body"><label htmlFor="planDate">{t('tr.plan.first')}</label>
                <input id="planDate" type="date" min={inDays(0)} value={plan.date} onChange={(e) => setPlan((pl) => ({ ...pl, date: e.target.value }))} /></div></div>
              <div className="field"><Icon name="clock" /><div className="field__body"><label htmlFor="planTime">{t('tr.plan.time')}</label>
                <input id="planTime" type="time" step="900" value={plan.time} onChange={(e) => setPlan((pl) => ({ ...pl, time: e.target.value }))} /></div></div>
            </div>
            <p className="field-err">{t('tr.plan.err')}</p>
          </div>
        )}
        {propose && (
          <div className="slot-pick" ref={slotRef}>
            <p className="dash-label">{t('slot.title')}</p>
            <p className={`slot-pick__state${reqFree ? ' is-ok' : reqStart ? ' is-busy' : ''}`}>
              <Icon name={reqFree ? 'check' : reqStart ? 'alert-triangle' : 'clock'} size="xs" />
              {reqFree ? t('slot.reqFree', { time: reqT1 }) : reqStart ? t('slot.busy', { time: reqT1 }) : t('slot.noTime')}
            </p>
            {withTimes && (
              <div className="slot-cal-note">
                <span className="slot-cal-note__ic"><Icon name="calendar-days" /></span>
                <div>
                  <b>{t('slot.calSend')}</b>
                  <small>{t('slot.calSendD', { n: slotDays.length, min: slotMins })}</small>
                </div>
              </div>
            )}
          </div>
        )}
        <div className="field" ref={priceRef}><Icon name="wallet" /><div className="field__body">
          <label htmlFor="offPrice">{planned ? t('tr.plan.price', { n: plan.sessions.length }) : t('jobs.yourPrice')}, {curSymbol(cur)}</label>
          <input id="offPrice" type="number" min="1" step="any" inputMode="decimal" value={price} onChange={(e) => { setPrice(e.target.value); priceRef.current.classList.remove('is-error'); }} />
        </div>{j && !planned && <small className="muted" style={{ whiteSpace: 'nowrap', fontSize: '.75rem' }}>{t('jobs.priceHint', { p: ((s) => s.charAt(0).toLowerCase() + s.slice(1))(String(jf.budget(j.budget))) })}</small>}</div>
        <label className="dash-check" ref={agreeRef} style={{ margin: 0 }}>
          <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); agreeRef.current.classList.remove('is-error'); if (e.target.checked) setErrs((x) => x.filter((k) => k !== 'agree')); }} /> <span>{t('jobs.agree')}</span>
        </label>
        {errs.length > 0 && (
          <div className="dash-policy dash-policy--warn offer-errs" role="alert"><Icon name="alert-triangle" size="sm" />
            <span><b>{t('jobs.err.title')}</b> {errs.map((k) => t('jobs.err.' + k)).join(' · ')}</span>
          </div>
        )}
        {busy && (
          <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" />
            <span>{busy.msg}</span>
          </div>
        )}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('jobs.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!!busy}><Icon name="send" size="sm" /> {t('jobs.send')}</button>
      </div>
    </Modal>
  );
}

const REASONS = ['vacation', 'sick', 'personal'];

export function CloseDatesModal({ open }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [from, setFrom] = useState(inDays(7));
  const [to, setTo] = useState(inDays(9));
  const [reason, setReason] = useState('vacation');

  useEffect(() => { if (open) { setFrom(inDays(7)); setTo(inDays(9)); setReason('vacation'); } }, [open]);

  const days = [];
  if (from && to && to >= from) {
    for (let x = new Date(from + 'T00:00'); ymd(x) <= to && days.length < 366; x.setDate(x.getDate() + 1)) days.push(ymd(x));
  }
  const conflicts = days.filter((iso) => d.bookings.some((b) => b.status !== 'done' && ymd(b.start) === iso)).length;

  function onSubmit(e) {
    e.preventDefault();
    if (!days.length) return;
    d.closeDates(days);
    d.closeModal();
  }

  return (
    <Modal open={open} onClose={d.closeModal} labelledBy="closeTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="closeTitle">{t('pro.close.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        <p className="muted" style={{ fontSize: '.9rem' }}>{t('pro.close.lead')}</p>
        <div className="dash-grid-2" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
          <div className="field"><Icon name="calendar-days" /><div className="field__body"><label htmlFor="cdFrom">{t('search.from')}</label>
            <input id="cdFrom" type="date" min={ymd(new Date())} value={from} onChange={(e) => { const v = e.target.value; setFrom(v); if (to < v) setTo(v); }} /></div></div>
          <div className="field"><Icon name="calendar-check" /><div className="field__body"><label htmlFor="cdTo">{t('search.to')}</label>
            <input id="cdTo" type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></div></div>
        </div>
        <div>
          <p className="dash-label">{t('pro.close.reason')}</p>
          <div className="dash-chips">{REASONS.map((r) => <button key={r} type="button" className="chip" aria-pressed={reason === r} onClick={() => setReason(r)}>{t('pro.close.' + r)}</button>)}</div>
        </div>
        {conflicts > 0 && <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" /><span>{t('pro.close.conflict', { n: conflicts })}</span></div>}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!days.length}><Icon name="calendar-x" size="sm" /> {t('pro.close.save', { n: days.length })}</button>
      </div>
    </Modal>
  );
}

export function PayoutModal({ open }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const fee = Math.round(d.pending * 0.01 * 100) / 100;
  const net = Math.round((d.pending - fee) * 100) / 100;
  const pm = d.account.payout;

  return (
    <Modal open={open} onClose={d.closeModal} labelledBy="payoutTitle" panelClass="dash-modal__panel--sm">
      <div className="dash-modal__head">
        <h2 id="payoutTitle">{t('pro.payout.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body" style={{ display: 'block' }}>
        {pm ? (
          <div className="pro-bank" style={{ marginBottom: '1rem' }}>
            <span className="tile tile--muted"><Icon name={payoutIcon(pm)} /></span>
            <div style={{ flex: 1, minWidth: 0 }}><b>{payoutLabel(pm, t)}</b>{pm.holder && <p className="muted" style={{ fontSize: '.8rem' }}>{pm.holder}</p>}</div>
          </div>
        ) : (
          <div className="dash-policy dash-policy--warn" style={{ marginBottom: '1rem' }}>
            <Icon name="alert-triangle" size="sm" /><span>{t('pro.bank.needed')}</span>
          </div>
        )}
        {d.pending > 0 ? (
          <div className="pro-sum">
            <div><span>{t('pro.payout.amount')}</span><span>{f.money2(d.pending)}</span></div>
            <div><span className="muted">{t('pro.payout.fee')}</span><span className="muted">−{f.money2(fee)}</span></div>
            <div><span>{t('pro.payout.get')}</span><span>{f.money2(net)}</span></div>
          </div>
        ) : <p className="pro-empty">{t('pro.payout.empty')}</p>}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        {pm ? (
          <button type="button" className="btn btn--primary btn--sm" disabled={!d.pending} onClick={() => { d.withdraw(); d.closeModal(); }}>
            <Icon name="zap" size="sm" /> {t('pro.payout.confirm', { amount: f.money2(net) })}
          </button>
        ) : (
          <button type="button" className="btn btn--primary btn--sm" onClick={d.openBank}>
            <Icon name="landmark" size="sm" /> {t('pro.bank.add')}
          </button>
        )}
      </div>
    </Modal>
  );
}

/* Which fields each payout method asks for (BIC is the only optional one) */
const PM_FIELDS = { bank: ['holder', 'iban', 'bic'], card: ['holder', 'card'], paypal: ['email'], mobilepay: ['phone'] };

/** Payout method: bank account (IBAN), card, PayPal or MobilePay */
export function PayoutMethodModal({ open }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const acc = d.account;
  const cur = acc.payout;
  const blank = () => ({
    type: cur?.type || 'bank',
    holder: cur?.holder || `${acc.profile.first || ''} ${acc.profile.last || ''}`.trim(),
    iban: formatIban(cur?.iban || ''),
    bic: cur?.bic || '',
    card: '', // never prefilled: only the last 4 digits of a saved card are kept
    email: cur?.email || acc.profile.email || '',
    phone: cur?.phone || acc.profile.phone || '',
  });
  const [p, setP] = useState(blank);
  const [errors, setErrors] = useState({});
  const refs = { holder: useRef(), iban: useRef(), bic: useRef(), card: useRef(), email: useRef(), phone: useRef() };
  const keepCard = cur?.type === 'card' && p.type === 'card'; // empty number = keep the saved card
  const cardDigits = p.card.replace(/\D/g, '');

  useEffect(() => { if (open) { setP(blank()); setErrors({}); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const setField = (k, v) => { setP((x) => ({ ...x, [k]: v })); setErrors((x) => ({ ...x, [k]: false })); };

  function onSubmit(e) {
    e.preventDefault();
    const bic = p.bic.toUpperCase().replace(/\s/g, '');
    const check = {
      holder: p.holder.trim().length >= 2,
      iban: isIban(p.iban),
      bic: !bic || isBic(bic),
      card: (keepCard && !cardDigits) || isCardNumber(cardDigits),
      email: isEmail(p.email.trim()),
      phone: isPhone(p.phone),
    };
    const bad = PM_FIELDS[p.type].filter((k) => !check[k]);
    setErrors(Object.fromEntries(bad.map((k) => [k, true])));
    bad.forEach((k) => flagError(refs[k].current));
    if (bad.length) { refs[bad[0]].current.querySelector('input').focus(); return; }

    const m = p.type === 'bank' ? { type: 'bank', holder: p.holder.trim(), iban: cleanIban(p.iban), bic }
      : p.type === 'card' ? { type: 'card', holder: p.holder.trim(), ...(cardDigits ? { brand: cardBrand(cardDigits), last4: cardDigits.slice(-4) } : { brand: cur.brand, last4: cur.last4 }) }
      : p.type === 'paypal' ? { type: 'paypal', email: p.email.trim() }
      : { type: 'mobilepay', phone: p.phone.trim() };
    acc.setPayout(m);
    d.closeModal();
    d.toast(t('pro.toast.pmSaved', { m: payoutLabel(m, t) }));
  }

  const input = (k, label, { icon, err, hint, ...props }) => (
    <div key={k}>
      <div className={`field${errors[k] ? ' is-error' : ''}`} ref={refs[k]}><Icon name={icon} /><div className="field__body">
        <label htmlFor={'pm-' + k}>{label}{hint && <span style={{ textTransform: 'none', letterSpacing: 0, opacity: .75 }}> · {hint}</span>}</label>
        <input id={'pm-' + k} value={p[k]} aria-invalid={errors[k] || undefined} {...props} />
      </div></div>
      {errors[k] && <p className="field-err">{err}</p>}
    </div>
  );

  const fields = {
    holder: () => input('holder', t('pro.bank.holder'), { icon: 'user', autoComplete: 'name', err: t('pro.bank.holderErr'), onChange: (e) => setField('holder', e.target.value) }),
    iban: () => input('iban', 'IBAN', { icon: 'landmark', autoComplete: 'off', spellCheck: false, placeholder: 'FI21 1234 5600 0007 85', maxLength: 42,
      err: t('pro.bank.ibanErr'), onChange: (e) => setField('iban', formatIban(e.target.value)) }),
    bic: () => input('bic', 'BIC / SWIFT', { icon: 'building-2', hint: t('pro.bank.optional'), autoComplete: 'off', spellCheck: false, placeholder: 'NDEAFIHH', maxLength: 11,
      err: t('pro.bank.bicErr'), onChange: (e) => setField('bic', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')) }),
    card: () => input('card', t('pro.pm.cardNum'), { icon: 'credit-card', inputMode: 'numeric', autoComplete: 'cc-number', maxLength: 23,
      placeholder: keepCard ? `•••• •••• •••• ${cur.last4}` : '1234 5678 9012 3456', hint: keepCard ? t('pro.pm.cardKeep') : null,
      err: t('pro.pm.cardErr'), onChange: (e) => setField('card', e.target.value.replace(/\D/g, '').slice(0, 19).replace(/(.{4})(?=.)/g, '$1 ')) }),
    email: () => input('email', t('pro.pm.email'), { icon: 'mail', type: 'email', autoComplete: 'email', placeholder: 'name@example.com',
      err: t('pro.pm.emailErr'), onChange: (e) => setField('email', e.target.value) }),
    phone: () => input('phone', t('pro.pm.phone'), { icon: 'phone', type: 'tel', autoComplete: 'tel', placeholder: '+358 40 123 4567',
      inputMode: 'tel', err: t('pro.pm.phoneErr'), onChange: (e) => setField('phone', phoneInput(e.target.value)) }),
  };

  return (
    <Modal open={open} onClose={d.closeModal} labelledBy="pmTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="pmTitle">{t('pro.earn.account')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        <div>
          <p className="dash-label" id="pmTypeLabel">{t('pro.pm.choose')}</p>
          <div className="pm-types" role="radiogroup" aria-labelledby="pmTypeLabel">
            {d.rules.payouts.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={p.type === k} className="pm-type"
                onClick={() => { setP((x) => ({ ...x, type: k })); setErrors({}); }}>
                <Icon name={payoutIcon({ type: k })} /><span>{k === 'paypal' ? 'PayPal' : k === 'mobilepay' ? 'MobilePay' : t('pro.pm.' + k)}</span>
              </button>
            ))}
          </div>
        </div>
        <p className="muted" style={{ fontSize: '.85rem' }}>{t('pro.pm.lead.' + p.type)}</p>
        {PM_FIELDS[p.type].map((k) => fields[k]())}
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm"><Icon name="check" size="sm" /> {t('pro.bank.save')}</button>
      </div>
    </Modal>
  );
}

/* Decline a request (or cancel my pending offer on it): a reason + a comment for the owner (required) */
export function RefuseModal({ job }) {
  const f = useFmt();
  const d = useDash();
  const jf = useJobFmt();
  const { t } = f;
  const last = useRef(null);
  if (job) last.current = job;
  const j = last.current;
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { if (job) { setReason(null); setNote(''); setErr(''); } }, [job?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const withdraw = j && d.offerOf(j)?.status === 'pending';

  function onSubmit(e) {
    e.preventDefault();
    if (!job) return;
    if (!reason) { setErr(t('pro.inv.reasonErr')); return; }
    if (!note.trim()) { setErr(t('pro.refuse.noteErr')); document.getElementById('refNote')?.focus(); return; }
    if (d.refuseJob(job, { reason, note: note.trim() })) d.closeModal();
  }

  return (
    <Modal open={!!job} onClose={d.closeModal} labelledBy="refTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="refTitle">{t(withdraw ? 'pro.refuse.titleWithdraw' : 'pro.refuse.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {j && (
          <div className="dash-summary">
            <img src={j.petImg} alt="" />
            <div><b>{jf.title(j)}</b><small>{[j.owner, jf.dates(j), j.time].filter(Boolean).join(" · ")}</small></div>
          </div>
        )}
        <div>
          <p className="dash-label">{t('pro.inv.reason')}</p>
          <div className="dash-chips">
            {DECLINE_REASONS.map((k) => (
              <button key={k} type="button" className="chip chip--sm" aria-pressed={reason === k} onClick={() => { setReason(k); setErr(''); }}>{t('pro.inv.r.' + k)}</button>
            ))}
          </div>
        </div>
        <div className="field field--top"><Icon name="message-square-text" /><div className="field__body">
          <label htmlFor="refNote">{t('pro.refuse.note')}</label>
          <textarea id="refNote" rows="3" value={note} placeholder={t('pro.refuse.notePh')} onChange={(e) => { setNote(e.target.value); setErr(''); }} />
        </div></div>
        {err && <p className="field-err" role="alert">{err}</p>}
        <p className="muted" style={{ fontSize: '.8rem' }}><Icon name="message-circle" size="xs" /> {t('pro.refuse.hint', { name: j?.owner || '' })}</p>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--danger btn--sm">{t(withdraw ? 'pro.refuse.btnWithdraw' : 'pro.refuse.btn')}</button>
      </div>
    </Modal>
  );
}

/* "Offer other times" from the chat: the salon's free times from the request's day on, all ticked; sent as buttons */
export function ProposeModal({ offerId }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const live = offerId ? d.myOffers.find((x) => x.id === offerId) : null;
  const last = useRef(null);
  if (live) last.current = live;
  const o = last.current;
  const mins = o ? Math.max(15, d.slotMinutes?.(o) || 60) : 60;
  const today = ymd(new Date());
  const days = useFreeDays(o ? (o.from < today ? today : o.from) : null, mins, o?.jobId);
  const [picked, setPicked] = useState([]);
  const [text, setText] = useState('');
  useEffect(() => { if (!live) return; setPicked(allTimes(days).slice().sort().slice(0, 3)); setText(t(live.status === 'invited' ? 'slot.msgBusy' : 'slot.msgPropose')); }, [offerId]); // eslint-disable-line react-hooks/exhaustive-deps
  function onSubmit(e) {
    e.preventDefault();
    if (!o || !picked.length) return;
    const slots = picked.slice().sort().map((iso) => { const st = new Date(iso); return { start: st, end: new Date(st.getTime() + mins * 60e3) }; });
    d.proposeTimes(o, text.trim() || t('slot.msgPropose'), slots);
    d.closeModal();
  }
  return (
    <Modal open={!!live} onClose={d.closeModal} labelledBy="propTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="propTitle">{t('slot.proposeTitle')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {o && <div className="dash-summary"><img src={o.petImg} alt="" /><div><b>{o.pet} · {o.owner}</b><small>{f.svcName(o.svc)} · {t('gr.min', { n: mins })}</small></div></div>}
        <div className="field field--top"><Icon name="message-circle" /><div className="field__body">
          <label htmlFor="propMsg">{t('jobs.yourMsg')}</label>
          <textarea id="propMsg" rows="2" value={text} onChange={(e) => setText(e.target.value)} />
        </div></div>
        <div className="slot-pick"><SlotPicker days={days} picked={picked} setPicked={setPicked} mins={mins} /></div>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!picked.length}><Icon name="send" size="sm" /> {t('slot.proposeSend')}</button>
      </div>
    </Modal>
  );
}

/* I cancel a booking (or a time the owner picked, not confirmed yet): a reason + a comment for the owner (required).
   The owner gets the whole amount back and their request opens again (market.proCancel) */
const BOOKING_CANCEL_REASONS = ['sick', 'emergency', 'double', 'other'];
export function CancelBookingModal({ offerId }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const last = useRef(null);
  const x = offerId ? d.myOffers.find((o) => o.id === offerId) : null;
  if (x) last.current = x;
  const o = last.current;
  const [reason, setReason] = useState(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { if (offerId) { setReason(null); setNote(''); setErr(''); } }, [offerId]);

  function onSubmit(e) {
    e.preventDefault();
    if (!offerId) return;
    if (!reason) { setErr(t('pro.inv.reasonErr')); return; }
    if (!note.trim()) { setErr(t('pro.refuse.noteErr')); document.getElementById('bcNote')?.focus(); return; }
    if (d.cancelBooking(offerId, { reason, note: note.trim() })) d.closeModal();
  }

  return (
    <Modal open={!!x} onClose={d.closeModal} labelledBy="bcTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="bcTitle">{t('pro.bc.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {o && (
          <div className="dash-summary">
            <img src={o.petImg} alt="" />
            <div><b>{f.svcName(o.svc)} · {o.pet}</b><small>{o.owner} · {f.dateRange(o.from, o.to)}{o.time ? ' · ' + o.time : ''}</small></div>
          </div>
        )}
        <div>
          <p className="dash-label">{t('pro.inv.reason')}</p>
          <div className="dash-chips">
            {BOOKING_CANCEL_REASONS.map((k) => (
              <button key={k} type="button" className="chip chip--sm" aria-pressed={reason === k} onClick={() => { setReason(k); setErr(''); }}>{t('pro.bc.r.' + k)}</button>
            ))}
          </div>
        </div>
        <div className="field field--top"><Icon name="message-square-text" /><div className="field__body">
          <label htmlFor="bcNote">{t('pro.refuse.note')}</label>
          <textarea id="bcNote" rows="3" value={note} placeholder={t('pro.bc.notePh')} onChange={(e) => { setNote(e.target.value); setErr(''); }} />
        </div></div>
        {err && <p className="field-err" role="alert">{err}</p>}
        <p className="muted" style={{ fontSize: '.8rem' }}><Icon name="info" size="xs" /> {t('pro.bc.hint', { name: o?.owner || '' })}</p>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('pro.bc.keep')}</button>
        <button type="submit" className="btn btn--danger btn--sm">{t('pro.bc.btn')}</button>
      </div>
    </Modal>
  );
}
