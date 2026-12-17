/* Cancel a request (free) or a confirmed booking (full refund >24 h before start, 50 % after). */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { CANCEL_REASONS } from '../data.js';
import { cancelTerms, unitStarts } from '../../../lib/payments.js';
import { rulesOf } from '../../../lib/markets.js';
import { ChipGroup, proKey, sitterOf, useDash, useFmt } from '../shared.jsx';

export default function CancelModal({ id }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const [reason, setReason] = useState('plans');
  const [note, setNote] = useState('');
  // Keep the last request visible while the dialog animates closed
  const last = useRef(null);
  const live = id != null ? d.requests.find((r) => r.id === id) : null;
  if (live) last.current = live;
  const r = last.current;

  useEffect(() => { if (id != null) { setReason('plans'); setNote(''); } }, [id]);

  let policy = '', ok = true, refund = 0;
  const isBooking = r?.status === 'confirmed';
  if (r) {
    if (!isBooking) {
      policy = t('dash.policy.free');
    } else {
      // the same terms the escrow applies (lib/payments.js)
      const terms = cancelTerms(r.payment?.amount ?? r.price, unitStarts(r.payment || r), Date.now(), rulesOf(r.payment || r));
      refund = terms.refund;
      if (terms.charge) {
        ok = false;
        policy = terms.units > 1 // a series / a stay: what is done or within 24 h is paid, the rest comes back
          ? t('dash.policy.part', { amount: f.money2(terms.refund), fee: f.money2(terms.charge) })
          : t(proKey('dash.policy.half', r), { amount: f.money2(terms.refund), fee: f.money2(terms.charge) });
      } else {
        policy = t('dash.policy.full', { amount: f.money2(terms.refund) });
      }
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    if (!live) return;
    d.cancelRequest(live, { reason, note: note.trim(), refund });
    d.closeModal();
    d.toast(isBooking
      ? (refund ? t('dash.toast.cancelledRefund', { amount: f.money2(refund) }) : t('dash.toast.cancelled'))
      : t('dash.toast.reqCancelled'));
  }

  const sitter = sitterOf(r);
  const pet = r && d.pets.find((p) => p.name === r.pet);

  return (
    <Modal open={id != null} onClose={d.closeModal} labelledBy="cancelTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="cancelTitle">{t(isBooking ? 'dash.cancel.title' : 'dash.cancel.titleReq')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {r && (
          <div className="dash-summary">
            <img src={pet ? pet.photos[0] : (sitter?.img || '')} alt="" />
            <div><b>{f.svcName(r.svc)} · {r.pet}</b><small>{f.dateRange(r.from, r.to)} · {r.time}{sitter ? ' · ' + sitter.name : ''}</small></div>
          </div>
        )}
        <div className={`dash-policy ${ok ? 'dash-policy--ok' : 'dash-policy--warn'}`}>
          <Icon name={ok ? 'shield-check' : 'alert-triangle'} size="sm" /><span><b>{t('dash.policy.title')}</b>{policy}</span>
        </div>
        <div>
          <p className="dash-label">{t('dash.cancel.reason')}</p>
          <ChipGroup value={reason} onChange={setReason} options={CANCEL_REASONS.map((v) => ({ v, label: t('dash.cr.' + v) }))} />
        </div>
        <div className="field field--top"><Icon name="message-square-text" /><div className="field__body"><label htmlFor="cancelNote">{t(proKey('dash.cancel.comment', r))}</label>
          <textarea id="cancelNote" rows="2" placeholder={t('dash.cancel.commentPh')} value={note} onChange={(e) => setNote(e.target.value)} /></div></div>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel.keep')}</button>
        <button type="submit" className="btn btn--danger btn--sm">{t(isBooking ? 'dash.cancel.confirm' : 'dash.cancel.confirmReq')}</button>
      </div>
    </Modal>
  );
}
