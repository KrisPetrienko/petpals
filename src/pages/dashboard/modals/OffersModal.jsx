/* Offers from providers (sitters, groomers, trainers) on one of my published requests: accept, decline or chat. */
import { useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { offerEur } from '../../../lib/market.js';
import { useDash, useFmt } from '../shared.jsx';
import { proById } from '../../../lib/pros.js';
import { slotsOf, slotTime } from '../../../lib/slots.js';
import { ymd } from '../../../lib/utils.js';

const ROLE_ICON = { sitter: 'footprints', groomer: 'scissors', trainer: 'graduation-cap', vet: 'stethoscope' };
const ST_PILL = { refused: 'pill--muted',  pending: 'pill--amber', accepted: 'pill--accent', declined: 'pill--muted', cancelled: 'pill--red' };

export default function OffersModal({ reqId }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const last = useRef(null);
  if (reqId != null) last.current = reqId;
  const id = last.current;
  const r = d.requests.find((x) => x.id === id);
  const offers = id != null ? d.offersFor(id).filter((o) => o.status !== 'void').slice().sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1) || a.price - b.price) : [];
  const [planOpen, setPlanOpen] = useState(null);
  const open = (o) => { d.closeModal(); d.go('messages'); setTimeout(() => d.openConv('m-' + o.id), 0); };

  return (
    <Modal open={reqId != null} onClose={d.closeModal} labelledBy="offersTitle" panelClass="dash-modal__panel--sm">
      <div className="dash-modal__head">
        <h2 id="offersTitle">{t('dash.offers.title', { pet: r?.pet || '' })}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body" style={{ display: 'flex', flexDirection: 'column', gap: '.75rem' }}>
        {r && (r.svc === 'training'
          ? <p className="muted" style={{ fontSize: '.85rem' }}>{f.svcName(r.svc)} · {t('ask.startFrom', { date: f.shortDate(r.from) })}{r.reach ? ` · ${t('vet.o.km', { km: r.reach })}` : ''}</p>
          : <p className="muted" style={{ fontSize: '.85rem' }}>{[f.svcName(r.svc), f.dateRange(r.from, r.to), r.time, f.budget(r.budget, r.budgetKind)].filter(Boolean).join(' · ')}</p>)}
        {r?.svc === 'training' && r.notes && <p className="vt-say">{r.notes}</p>}
        {offers.map((o) => {
          const first = d.convs.find((c) => c.id === 'm-' + o.id)?.msgs.find((m) => m[0] === 'them')?.[1];
          return (
            <div key={o.id} className="pro-req" style={{ gridTemplateColumns: 'auto minmax(0, 1fr)' }}>
              <div className="pro-req__pet"><img src={o.pro.img} alt="" style={{ borderRadius: '50%' }} /></div>
              <div style={{ minWidth: 0 }}>
                <div className="pro-req__row">
                  <div>
                    <p className="pro-req__title">{o.pro.name}</p>
                    <p className="pro-meta"><span><Icon name={ROLE_ICON[o.pro.role] || 'user-round'} size="xs" />{t('dash.role.' + (o.pro.role || 'sitter'))}</span><span>★ {f.rating(proById(o.pro.id)?.rating ?? o.pro.rating)}</span></p>
                  </div>
                  {o.status !== 'refused' && <p className="pro-req__price">{f.money(offerEur(o))}{o.plan && <small className="offer-plan__per">{t('ask.perCourse', { n: o.plan.sessions.length })}</small>}</p>}
                </div>
                {o.status === 'refused'
                  ? <p className="pro-req__note pro-req__note--cancel"><b>{t('dash.offers.refusedWhy')}:</b> {t('pro.inv.r.' + o.refuseReason)}{o.refuseNote ? <> — <q>{o.refuseNote}</q></> : null}</p>
                  : first && <p className="pro-req__note">“{first.split('\n\n')[0]}”</p>}
                {/* a trainer's plan: the course, its sessions and the first one (= the booking's date and time) */}
                {o.plan && o.status !== 'refused' && (
                  <div className="offer-plan">
                    <p className="slot-line"><Icon name="graduation-cap" size="xs" /> <b>{o.plan.title}</b> · {t('ask.sessions', { n: o.plan.sessions.length })} · {t('ask.firstAt', { when: `${f.shortDate(o.from)} ${String(o.time || '').slice(0, 5)}` })}</p>
                    <button type="button" className="link-btn offer-plan__toggle" aria-expanded={planOpen === o.id} onClick={() => setPlanOpen((x) => (x === o.id ? null : o.id))}>{t(planOpen === o.id ? 'ask.planHide' : 'ask.planShow')}</button>
                    {planOpen === o.id && <ol className="offer-plan__list">{o.plan.sessions.map((x, i) => <li key={i}><span>{x.topic}</span><small>{t('ask.min', { n: x.min })}</small></li>)}</ol>}
                  </div>
                )}
                {/* the salon answered with times to choose from */}
                {o.status === 'pending' && o.pick && <p className="slot-line"><Icon name="hourglass" size="xs" /> {t('slot.waitSalon')}</p>}
                {o.status === 'pending' && !o.pick && o.askPick && <p className="slot-line"><Icon name="calendar-days" size="xs" /> {t('slot.calOwner')}</p>}
                {o.status === 'pending' && !o.pick && o.slots?.length > 0 && (
                  <p className="slot-line"><Icon name="clock" size="xs" /> {t('slot.offers')} {slotsOf(o).map((x) => <b key={+x.start}>{f.shortDate(ymd(x.start))} {slotTime(x).slice(0, 5)}</b>)}
                    {o.svc === 'grooming' && <button type="button" className="link-btn" style={{ fontSize: '.75rem' }} onClick={() => d.openModal({ pickTime: o.id })}><Icon name="calendar-days" size="xs" /> {t('slot.openCal')}</button>}</p>
                )}
              </div>
              <div className="pro-req__actions">
                <span className={`pill ${ST_PILL[o.status]}`}>{t('dash.offers.' + o.status)}</span>
                <span className="spacer" />
                <button type="button" className="btn btn--soft btn--xs" onClick={() => open(o)}><Icon name="message-circle" size="xs" /> {t('dash.offers.message')}</button>
                {o.status === 'pending' && !o.pick && (
                  <>
                    <button type="button" className="btn btn--ghost btn--xs" onClick={() => d.declineOffer(o)}><Icon name="x" size="xs" /> {t('dash.offers.decline')}</button>
                    {o.askPick ? <button type="button" className="btn btn--primary btn--xs" onClick={() => d.openModal({ pickTime: o.id })}><Icon name="calendar-days" size="xs" /> {t('slot.pickBtn')}</button> : <button type="button" className="btn btn--primary btn--xs" onClick={() => d.openModal({ payConfirm: o.id }) /* booking = paying: the owner confirms amount, card and terms first (ConfirmPayModal) */}><Icon name={o.slots?.length ? 'clock' : 'check'} size="xs" /> {t(o.slots?.length ? 'slot.acceptPick' : 'dash.offers.accept')}</button>}
                  </>
                )}
              </div>
            </div>
          );
        })}
        {!offers.length && <p className="pro-empty">{t('dash.offers.empty')}</p>}
      </div>
    </Modal>
  );
}
