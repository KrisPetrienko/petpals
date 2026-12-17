/* "Fill in your profile first" — one dialog for the whole site (mounted in App.jsx).
   requireReady() is called where an order or a request starts (owners: post a request, offer a job, choose an offer, ask /
   book a clinic; providers: respond to a request, take a job offer). Not ready → this dialog lists what is missing
   and leads to the page where it is filled in; the action does not happen. Rule and fields: lib/ready.js */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Modal from './Modal.jsx';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { readiness } from '../lib/ready.js';
import { currentUser, HOME_OF } from '../lib/users.js';

const EVT = 'petpals:notready';

/** true when the signed-in user may order / respond; otherwise opens the dialog and returns false */
export function requireReady() {
  const u = currentUser();
  if (!u) return true; // guests are sent to sign in by the page itself
  const r = readiness(u);
  if (r.ok) return true;
  window.dispatchEvent(new CustomEvent(EVT, { detail: { ...r, role: u.role } }));
  return false;
}

export default function ReadyGate() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [r, setR] = useState(null);
  useEffect(() => {
    const on = (e) => setR(e.detail);
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  const owner = r?.role === 'owner';
  const home = r ? HOME_OF[r.role] || '/dashboard' : '/dashboard';
  // a clinic keeps its address in «Профиль клиники»
  const profilePath = r?.role === 'vet' ? '/vet/clinic' : home + '/profile';
  const go = (path) => { setR(null); navigate(path); };
  const list = (keys, pre) => keys.map((k) => t(pre + k)).join(', ');

  return (
    <Modal open={!!r} onClose={() => setR(null)} base="pp-modal" labelledBy="readyTitle" panelClass="pp-modal__panel--center ready-gate">
      <button type="button" className="icon-btn icon-btn--plain pp-modal__x" data-close aria-label={t('jobs.close')}><Icon name="x" /></button>
      <span className="tile tile--accent" style={{ margin: '0 auto 1rem' }}><Icon name="user-round" size="lg" /></span>
      <h2 id="readyTitle">{t('ready.t')}</h2>
      <p className="text-muted">{t(owner ? 'ready.dOwner' : 'ready.dPro')}</p>
      {r && (
        <ul className="ready-gate__list">
          {r.profile.length > 0 && <li><Icon name="user-round" size="sm" /><span><b>{t('ready.profile')}</b><small>{list(r.profile, 'ready.f.')}</small></span></li>}
          {r.noPets && <li><Icon name="paw-print" size="sm" /><span><b>{t('ready.noPets')}</b><small>{t('ready.noPetsD')}</small></span></li>}
          {r.pets.map((p) => <li key={p.index}><Icon name="paw-print" size="sm" /><span><b>{p.name}</b><small>{list(p.missing, 'ready.p.')}</small></span></li>)}
        </ul>
      )}
      <div className="gate-actions">
        {r?.profile.length > 0 && <button type="button" className="btn btn--primary" onClick={() => go(profilePath)}><Icon name="user-round" size="sm" /> <span>{t('ready.toProfile')}</span></button>}
        {owner && (r.noPets || r.pets.length > 0) && <button type="button" className={`btn ${r.profile.length ? 'btn--line' : 'btn--primary'}`} onClick={() => go('/dashboard/pets')}><Icon name="paw-print" size="sm" /> <span>{t('ready.toPets')}</span></button>}
      </div>
    </Modal>
  );
}
