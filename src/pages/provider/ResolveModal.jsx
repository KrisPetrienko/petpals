/* The owner reported a problem with a finished job (payment 'disputed', the money frozen). The provider settles it:
   give everything back, or a part (the rest is paid to them), with a word to the owner. The owner can also withdraw
   the complaint from their side (dashboard). If they can't agree, PetPals support decides (payments.resolve by
   'support' — a backend tool). offerId: the job (ProShell modal { resolve: offerId }). */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { market } from '../../lib/market.js';
import { paymentOf, payments } from '../../lib/payments.js';
import { flagError } from '../../lib/utils.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';

export default function ResolveModal({ offerId }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const live = offerId != null ? paymentOf(d.mk, offerId) : null;
  const last = useRef(null);
  if (live) last.current = live;
  const p = last.current;
  const [mode, setMode] = useState('full'); // full | part
  const [part, setPart] = useState('');
  const [note, setNote] = useState('');
  const partRef = useRef(null);
  useEffect(() => { setMode('full'); setPart(''); setNote(''); }, [offerId]);
  if (!p) return <Modal open={false} onClose={d.closeModal}>{null}</Modal>;

  const open = !!live && live.status === 'disputed';
  const refund = mode === 'full' ? p.amount : Math.round((Number(part) || 0) * 100) / 100;
  function submit() {
    if (mode === 'part' && !(refund > 0 && refund < p.amount)) { flagError(partRef.current); return; }
    if (!payments.resolve(p.offerId, { refund, by: 'pro' })) return;
    market.post(p.offerId, 'pro', [t(mode === 'full' ? 'dsp.msg.full' : 'dsp.msg.part', { amount: f.money2(refund) }), note.trim()].filter(Boolean).join('\n'));
    d.toast(t('dsp.toast.resolved', { name: p.owner }));
    d.closeModal();
  }

  return (
    <Modal open={open} onClose={d.closeModal} labelledBy="dspTitle" panelClass="dash-modal__panel--sm">
      <div className="dash-modal__head">
        <h2 id="dspTitle">{t('dsp.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body dsp">
        <div className="dash-summary">
          <Icon name="alert-triangle" />
          <div><b>{f.svcName(p.svc)} · {p.pet}</b><small>{p.owner} · {f.dateRange(p.from, p.to)} · {f.money2(p.amount)}</small></div>
        </div>
        <div className="dsp__complaint"><small>{t('dsp.ownerSays', { name: p.owner })}</small><q>{p.dispute?.text}</q></div>

        <div role="radiogroup" aria-label={t('dsp.title')} className="dsp__opts">
          <label className={`dsp__opt${mode === 'full' ? ' is-on' : ''}`}>
            <input type="radio" name="dsp" checked={mode === 'full'} onChange={() => setMode('full')} />
            <span><b>{t('dsp.optFull', { amount: f.money2(p.amount) })}</b><small>{t('dsp.optFullD')}</small></span>
          </label>
          <label className={`dsp__opt${mode === 'part' ? ' is-on' : ''}`}>
            <input type="radio" name="dsp" checked={mode === 'part'} onChange={() => setMode('part')} />
            <span><b>{t('dsp.optPart')}</b><small>{t('dsp.optPartD')}</small></span>
          </label>
          {mode === 'part' && (
            <div className="field" ref={partRef}><Icon name="banknote" /><div className="field__body">
              <label htmlFor="dspPart">{t('dsp.partLabel', { max: f.money2(p.amount) })}</label>
              <input id="dspPart" type="number" min="1" step="any" value={part} onChange={(e) => { setPart(e.target.value); partRef.current?.classList.remove('is-error'); }} />
            </div></div>
          )}
        </div>
        <p className="dsp__split">{t('dsp.split', { back: f.money2(refund || 0), you: f.money2(Math.max(0, p.amount - (refund || 0))) })}</p>

        <div className="field field--top"><Icon name="message-circle" /><div className="field__body">
          <label htmlFor="dspNote">{t('dsp.note')}</label>
          <textarea id="dspNote" rows="2" value={note} onChange={(e) => setNote(e.target.value)} />
        </div></div>
        <p className="muted dsp__help"><Icon name="headset" size="xs" /> {t('dsp.support')}</p>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="button" className="btn btn--primary btn--sm" onClick={submit}><Icon name="check" size="sm" /> {t('dsp.send')}</button>
      </div>
    </Modal>
  );
}
