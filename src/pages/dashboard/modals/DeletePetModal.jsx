/* Confirm removing a pet. A pet with active requests/bookings can't be removed until they are cancelled;
   past requests keep the pet's name in the history. */
import { useRef } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { tabOf } from '../data.js';
import { useDash, useFmt } from '../shared.jsx';
import { speciesName } from '../../../lib/utils.js';

export default function DeletePetModal({ index }) {
  const { t } = useFmt();
  const d = useDash();
  // Keep the last pet visible while the dialog animates closed
  const last = useRef(null);
  const live = index != null ? d.pets[index] : null;
  if (live) last.current = live;
  const p = last.current;

  const active = p ? d.requests.filter((r) => r.pet === p.name && tabOf(r) === 'active').length : 0;
  const blocked = active > 0;

  function onSubmit(e) {
    e.preventDefault();
    if (!live || blocked) return;
    d.removePet(index);
    d.closeModal();
    d.toast(t('dash.toast.petRemoved', { name: live.name }));
  }

  function toRequests() {
    d.closeModal();
    d.setReqTab('active');
    d.go('requests');
  }

  return (
    <Modal open={index != null} onClose={d.closeModal} labelledBy="delPetTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="delPetTitle">{t('dash.delPet.title')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {p && (
          <div className="dash-summary">
            <img src={p.photos[0]} alt="" />
            <div><b>{p.name}</b><small>{speciesName(t, p)} · {p.breed || '—'}</small></div>
          </div>
        )}
        <div className="dash-policy dash-policy--warn">
          <Icon name="alert-triangle" size="sm" />
          <span>
            <b>{t(blocked ? 'dash.delPet.blockedTitle' : 'dash.delPet.warnTitle')}</b>
            {blocked ? t('dash.delPet.blocked', { name: p?.name, n: active }) : t('dash.delPet.warn', { name: p?.name })}
          </span>
        </div>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        {blocked
          ? <button type="button" className="btn btn--primary btn--sm" onClick={toRequests}><Icon name="clipboard-list" size="sm" /> {t('dash.delPet.toRequests')}</button>
          : <button type="submit" className="btn btn--danger btn--sm"><Icon name="trash-2" size="sm" /> {t('dash.delPet.confirm')}</button>}
      </div>
    </Modal>
  );
}
