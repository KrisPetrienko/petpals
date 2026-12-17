/* Owner: the daily checklist of a request — today's progress from the sitter + editing the items. */
import { useEffect, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import ChecklistEditor, { ChecklistDay, cleanChecklist, stayDays } from '../ChecklistEditor.jsx';
import { useDash, useFmt } from '../shared.jsx';

export default function ChecklistModal({ reqId }) {
  const f = useFmt();
  const d = useDash();
  const { t } = f;
  const r = d.requests.find((x) => x.id === reqId);
  const cl = d.checklistOf(reqId);
  const [items, setItems] = useState([]);

  // start editing from the saved list each time the dialog opens
  useEffect(() => { if (reqId != null) setItems(cl?.items || []); }, [reqId]); // eslint-disable-line react-hooks/exhaustive-deps

  const inStay = r && r.from <= f.TODAY && f.TODAY <= r.to;
  const showProgress = cl && r?.status === 'confirmed';
  const dirty = JSON.stringify(cleanChecklist(items)) !== JSON.stringify(cl?.items || []);

  function onSubmit(e) {
    e.preventDefault();
    d.saveChecklist(reqId, cleanChecklist(items));
    d.closeModal();
  }

  return (
    <Modal open={reqId != null} onClose={d.closeModal} labelledBy="clTitle" panelAs="form" panelClass="dash-modal__panel--sm" panelProps={{ noValidate: true, onSubmit }}>
      <div className="dash-modal__head">
        <h2 id="clTitle">{t('dash.cl.title')}{r ? ` · ${r.pet}` : ''}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body">
        {showProgress && (
          <div>
            <p className="dash-label">{t('dash.cl.todayTitle')}</p>
            {inStay
              ? <ChecklistDay cl={cl} day={f.TODAY} />
              : <p className="muted" style={{ fontSize: '.85rem' }}>{t(f.TODAY < r.from ? 'dash.cl.notStarted' : 'dash.cl.ended')}</p>}
          </div>
        )}
        <div>
          {showProgress && <p className="dash-label">{t('dash.cl.editTitle')}</p>}
          <p className="muted" style={{ fontSize: '.8rem', marginBottom: '.6rem' }}>{t('dash.cl.lead')}</p>
          <ChecklistEditor items={items} onChange={setItems} days={r ? stayDays(r.from, r.to) : []} idPrefix="mCl" species={d.pets.find((p) => p.name === r?.pet)?.species} />
        </div>
      </div>
      <div className="dash-modal__foot">
        <button type="button" className="btn btn--line btn--sm" data-close>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!dirty}><Icon name="check" size="sm" /> {t('dash.cl.save')}</button>
      </div>
    </Modal>
  );
}
