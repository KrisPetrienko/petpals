/* Owner: "Something went wrong" on a job the provider marked done — the payment stays frozen until support resolves it. */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { flagError } from '../../../lib/utils.js';
import { ChipGroup, useDash, useFmt } from '../shared.jsx';

const REASONS = ['notDone', 'partly', 'late', 'pet', 'other'];

export default function DisputeModal({ id }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const last = useRef(null);
  const live = id != null ? d.requests.find((r) => r.id === id) : null;
  if (live) last.current = live;
  const r = last.current;
  const [reason, setReason] = useState('notDone');
  const [text, setText] = useState('');
  const textRef = useRef(null);

  useEffect(() => { if (id != null) { setReason('notDone'); setText(''); } }, [id]);

  function onSubmit(e) {
    e.preventDefault();
    if (!live) return;
    if (reason === 'other' && !text.trim()) { flagError(textRef.current); textRef.current.querySelector('textarea').focus(); return; }
    d.disputeDone(live, [t('dash.dispute.r.' + reason), text.trim()].filter(Boolean).join(': '));
    d.closeModal();
  }

  return (
    <Modal open={id != null} onClose={d.closeModal} labelledBy="disputeTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="disputeTitle">{t('dash.dispute.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {r && (
          <div className="dash-policy dash-policy--ok"><Icon name="shield-check" size="sm" />
            <span>{t('dash.dispute.lead', { amount: f.money2(r.payment?.amount ?? r.price ?? 0), name: r.pro?.name || '' })}</span>
          </div>
        )}
        <div>
          <p className="dash-label">{t('dash.dispute.what')}</p>
          <ChipGroup value={reason} onChange={setReason} options={REASONS.map((v) => ({ v, label: t('dash.dispute.r.' + v) }))} />
        </div>
        <div className="field field--top" ref={textRef}><Icon name="message-square-text" /><div className="field__body">
          <label htmlFor="dispText">{t('dash.dispute.details')}</label>
          <textarea id="dispText" rows="3" placeholder={t('dash.dispute.ph')} value={text}
            onChange={(e) => { setText(e.target.value); textRef.current.classList.remove('is-error'); }} />
        </div></div>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--danger btn--sm"><Icon name="alert-triangle" size="sm" /> {t('dash.dispute.send')}</button>
      </div>
    </Modal>
  );
}
