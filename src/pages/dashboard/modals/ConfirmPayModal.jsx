/* Booking = paying: before an offer is accepted the owner sees exactly what happens to their money — who, what, when,
   the amount, the bonus that pays part of it, which card it is frozen on (they can pick another or add one), and the
   terms (held until the job is done; free cancel ≥ freeCancelHours before; later lateCancelShare goes to the provider).
   "Freeze X and book" → Dashboard.acceptOffer(offer, card). With a payment API this is where the card is authorized
   (3-D Secure if the bank asks). target: the offer id (Dashboard modal { payConfirm: offerId }). */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { offerEur } from '../../../lib/market.js';
import { rulesOf } from '../../../lib/markets.js';
import { bonusFor } from '../../../lib/referrals.js';
import { useDash, useFmt } from '../shared.jsx';
import { byDay, sameStart, slotsOf, slotTime } from '../../../lib/slots.js';
import { freeAlternatives, slotFree } from '../../groomer/availability.js';
import { ymd } from '../../../lib/utils.js';
import { offerSpan } from '../../../components/ChatOffer.jsx';

const cardLabel = (m) => (m.wallet ? m.type : `${m.type} •• ${m.last4}`);

export default function ConfirmPayModal({ offerId, preset = null }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const live = offerId != null ? d.offersAll.find((o) => o.id === offerId) : null;
  const last = useRef(null);
  if (live) last.current = live; // keep showing it while the dialog animates closed
  const o = last.current;
  const [cardIdx, setCardIdx] = useState(0);
  /* The salon proposed times (lib/slots.js): the owner picks one. Each is checked against the salon's live schedule —
     when the dialog opens and again on "book"; a taken one is crossed out and the times free right now are offered. */
  const proposed = live ? slotsOf(live) : [];
  const withSlots = proposed.length > 0 && live?.status === 'pending';
  // the salon sent its calendar (askPick): the time was already picked there (PickTimeModal) and comes in as preset
  const keptPick = useRef(null);
  if (live?.askPick && preset?.start) keptPick.current = { start: new Date(preset.start), end: new Date(preset.end) };
  const calPick = o?.askPick ? keptPick.current : null;
  const [slot, setSlot] = useState(null);
  const [gone, setGone] = useState([]); // starts (ms) found taken
  const [alts, setAlts] = useState([]); // [{ iso, times }]
  const [lost, setLost] = useState(false); // the picked time was taken right at booking
  const freeNow = (x) => slotFree(live.pro.id, live.pro.role, x.start, x.end, live.id);
  const loadAlts = (from) => {
    const len = Math.round((proposed[0].end - proposed[0].start) / 60e3);
    setAlts(freeAlternatives(live.pro.id, live.pro.role, from, len, live.id)
      .map((day) => ({ ...day, times: day.times.filter((x) => !proposed.some((p) => sameStart(p, x))) }))
      .filter((day) => day.times.length));
  };
  useEffect(() => {
    if (!live) return;
    const i = d.payMethods.findIndex((m) => m.def);
    setCardIdx(i >= 0 ? i : 0);
    setLost(false); setAlts([]);
    if (withSlots) {
      const taken = proposed.filter((x) => !freeNow(x)).map((x) => +x.start);
      setGone(taken);
      const wanted = preset && proposed.find((x) => sameStart(x, preset));
      const firstFree = (wanted && !taken.includes(+wanted.start) ? wanted : null) || (!preset && proposed.find((x) => !taken.includes(+x.start))) || null;
      if (wanted && taken.includes(+wanted.start)) setLost(true);
      setSlot(firstFree);
      if (!firstFree) loadAlts(ymd((wanted || proposed[0]).start)); // that time is gone: show what is free now
    } else { setSlot(null); setGone([]); }
  }, [offerId]); // eslint-disable-line react-hooks/exhaustive-deps

  function book(card) {
    const res = d.acceptOffer(o, card, withSlots ? slot : calPick);
    // a calendar time taken meanwhile: back to the salon's calendar to pick another
    if (res === 'taken' && calPick) { d.openModal({ pickTime: o.id }); return; }
    if (res === 'taken') {
      // somebody booked it while the owner was deciding: cross it out, offer the times free right now
      setGone((g) => [...g, +slot.start]);
      setLost(true);
      setSlot(null);
      loadAlts(ymd(slot.start));
      return;
    }
    if (res !== false) d.closeModal();
  }
  const whenLabel = (x) => `${f.shortDate(ymd(x.start))}, ${slotTime(x)}`;

  if (!o) return <Modal open={false} onClose={d.closeModal}>{null}</Modal>;
  const amount = offerEur(o);
  const bonus = bonusFor(d.uid, amount);
  const onCard = Math.round((amount - bonus) * 100) / 100;
  const rules = rulesOf(o);
  const card = d.payMethods[cardIdx];
  const req = d.requests.find((r) => r.id === o.reqId);
  // who gets the money: a salon / trainer is not a sitter
  const term = (k) => (['groomer', 'trainer'].includes(o.pro?.role) ? `${k}.${o.pro.role}` : k);

  return (
    <Modal open={!!live} onClose={d.closeModal} labelledBy="cpTitle" panelClass="dash-modal__panel--sm">
      <div className="dash-modal__head">
        <h2 id="cpTitle">{t('pay.c.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body cp">
        <div className="dash-summary">
          <img src={o.pro.img} alt="" style={{ borderRadius: '50%' }} />
          <div><b>{o.pro.name}</b><small>{f.svcName(o.svc)} · {o.pet} · {calPick ? whenLabel(calPick) : withSlots ? (slot ? whenLabel(slot) : t('slot.choose')) : `${f.dateRange(o.from, o.to)}${(['groomer', 'trainer'].includes(o.pro?.role) && offerSpan(o)) || req?.time ? ` · ${(['groomer', 'trainer'].includes(o.pro?.role) && offerSpan(o)) || req.time}` : ''}`}</small></div>
        </div>

        {withSlots && (
          <div className="slot-own">
            {slot && <p className="slot-own__picked"><Icon name="calendar-check" size="sm" /> <b>{whenLabel(slot)}</b> <span>{t('slot.salonConfirms')}</span></p>}
            <p className="dash-label">{t('slot.choose')}</p>
            {lost && <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" /><span>{t('slot.gone')}</span></div>}
            {!lost && gone.length === proposed.length && <div className="dash-policy dash-policy--warn"><Icon name="alert-triangle" size="sm" /><span>{t('slot.allGone')}</span></div>}
            {byDay(proposed).map((g) => (
              <div key={g.iso} className="slot-pick__day">
                <span className="slot-pick__date">{f.shortDate(g.iso)}<small>{new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(new Date(g.iso + 'T12:00'))}</small></span>
                <div className="slot-pick__times">
                  {g.times.map((x) => {
                    const taken = gone.includes(+x.start);
                    return (
                      <button key={+x.start} type="button" className={`slot-chip${taken ? ' is-gone' : ''}`} aria-pressed={sameStart(slot, x)} disabled={taken || x.start <= new Date()}
                        title={taken ? t('slot.taken') : undefined} onClick={() => { setSlot(x); setLost(false); }}>{slotTime(x).slice(0, 5)}</button>
                    );
                  })}
                </div>
              </div>
            ))}
            {alts.length > 0 && (
              <div className="slot-own__alts">
                <p className="muted" style={{ fontSize: '.78rem' }}>{t('slot.freeNow')}</p>
                {alts.map((day) => (
                  <div key={day.iso} className="slot-pick__day">
                    <span className="slot-pick__date">{f.shortDate(day.iso)}<small>{new Intl.DateTimeFormat(f.locale, { weekday: 'short' }).format(new Date(day.iso + 'T12:00'))}</small></span>
                    <div className="slot-pick__times">
                      {day.times.map((x) => (
                        <button key={+x.start} type="button" className="slot-chip" aria-pressed={sameStart(slot, x)} onClick={() => { setSlot(x); setLost(false); }}>{slotTime(x).slice(0, 5)}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="cp__sum">
          <div><span>{t('pay.c.price')}</span><b>{f.money2(amount)}</b></div>
          {bonus > 0 && <div className="cp__bonus"><span><Icon name="sparkles" size="xs" /> {t('pay.c.bonus')}</span><b>−{f.money2(bonus)}</b></div>}
          <div className="cp__total"><span>{t('pay.c.frozen')}</span><b>{f.money2(onCard)}</b></div>
        </div>

        <div>
          <p className="dash-label">{t('pay.c.card')}</p>
          <div className="cp__cards" role="radiogroup" aria-label={t('pay.c.card')}>
            {d.payMethods.map((m, i) => (
              <button key={i} type="button" role="radio" aria-checked={i === cardIdx} className="cp__card" onClick={() => setCardIdx(i)}>
                <Icon name="credit-card" size="sm" /><span>{cardLabel(m)}{m.exp ? <small> · {m.exp}</small> : null}</span><i className="cp__dot" />
              </button>
            ))}
            <button type="button" className="cp__card cp__card--add" onClick={() => d.openModal({ pay: true, back: { payConfirm: o.id } })}><Icon name="plus" size="sm" /><span>{t('pay.c.addCard')}</span></button>
          </div>
        </div>

        <ul className="cp__terms">
          <li><Icon name="lock" size="xs" /> {t('pay.c.t1', { amount: f.money2(onCard) })}</li>
          <li><Icon name="check-check" size="xs" /> {t(o.plan?.sessions?.length > 1 ? 'pay.c.t2.course' : term('pay.c.t2'), { h: rules.confirmHours, n: String(o.plan?.sessions?.length || 1) })}</li>
          <li><Icon name="calendar-x" size="xs" /> {t(term('pay.c.t3'), { h: rules.freeCancelHours, pct: Math.round(rules.lateCancelShare * 100) })}</li>
        </ul>
      </div>
      <div className="dash-modal__foot cp__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="button" className="btn btn--primary btn--sm" disabled={!card || (withSlots && !slot) || (!!o?.askPick && !calPick)}
          onClick={() => book(card)}>
          <Icon name="lock" size="sm" /> {withSlots || calPick ? t('slot.goPay', { amount: f.money2(onCard) }) : onCard > 0 ? t('pay.c.go', { amount: f.money2(onCard) }) : t('pay.c.goBonus')}
        </button>
      </div>
    </Modal>
  );
}
