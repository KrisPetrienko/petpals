/* Confirm removing a provider from "My providers". Only the list changes: chats, bookings and reviews stay.
   The provider comes back when they are added to favourites or booked again. */
import { useRef } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { useDash, useFmt } from '../shared.jsx';

export default function RemoveProModal({ slug }) {
  const { t } = useFmt();
  const d = useDash();
  // Keep the last provider visible while the dialog animates closed
  const last = useRef(null);
  const live = slug != null ? d.myPros.find((x) => x.slug === slug) : null;
  if (live) last.current = live;
  const p = last.current;

  function onSubmit(e) {
    e.preventDefault();
    if (!live) return;
    d.removePro(live);
    d.closeModal();
  }

  return (
    <Modal open={slug != null} onClose={d.closeModal} labelledBy="delProTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="delProTitle">{t('dash.delPro.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {p && (
          <div className="dash-summary">
            <img src={p.img} alt="" />
            <div><b>{p.name}</b><small>{t('prole.' + p.roleKey)}</small></div>
          </div>
        )}
        <div className="dash-policy dash-policy--ok">
          <Icon name="shield-check" size="sm" />
          <span><b>{t('dash.delPro.keepTitle')}</b>{t('dash.delPro.keep')}</span>
        </div>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--danger btn--sm"><Icon name="trash-2" size="sm" /> {t('dash.delPro.confirm')}</button>
      </div>
    </Modal>
  );
}
