/* «Удалить аккаунт» — the last card of «Мой профиль» / «Аккаунт» in every cabinet (owner, sitter, groomer, trainer, clinic).
   The dialog first checks what still blocks it (lib/deleteAccount.js), then says what goes and what stays,
   and asks to type back a 6-character code: the button works only when the code matches. Then: signed out → home page. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useI18n } from '../../i18n/I18nProvider.jsx';
import { deleteAccount, deleteBlockers, deleteCode } from '../../lib/deleteAccount.js';
import { currentUser } from '../../lib/users.js';

const clean = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export default function DeleteAccountCard() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null); // { blockers, payout, code }
  const [typed, setTyped] = useState('');
  const me = currentUser();
  if (!me) return null;
  const owner = me.role === 'owner';
  const money = (n) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(n);

  const start = () => { setState({ ...deleteBlockers(me.id), code: deleteCode() }); setTyped(''); setOpen(true); };
  const blocked = state?.blockers.length > 0;
  const ok = !!state && !blocked && clean(typed) === state.code;

  function onSubmit(e) {
    e.preventDefault();
    if (!ok) return;
    if (!deleteAccount(me.id, t('del.gone'))) { start(); return; } // something changed meanwhile: show what blocks it
    setOpen(false);
    toast(t('del.done'));
    navigate('/', { replace: true });
  }

  return (
    <>
      <div className="card card--line dash-form acc-del">
        <div className="pw__row">
          <span className="pw__ic acc-del__ic" aria-hidden="true"><Icon name="trash-2" /></span>
          <div className="pw__tx">
            <h3>{t('del.title')}</h3>
            <p className="muted">{t(owner ? 'del.leadOwner' : 'del.leadPro')}</p>
          </div>
          <button type="button" className="btn btn--line btn--sm acc-del__btn" onClick={start}>
            <Icon name="trash-2" size="sm" /> <span>{t('del.open')}</span>
          </button>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} labelledBy="delAccTitle" panelAs="form" panelClass="dash-modal__panel--sm acc-del__dlg" panelProps={{ noValidate: true, onSubmit }}>
        <div className="dash-modal__head">
          <h2 id="delAccTitle">{t(blocked ? 'del.blockedTitle' : 'del.sure')}</h2>
          <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
        </div>
        {state && (
          <div className="dash-modal__body">
            {blocked ? (
              <>
                <p className="muted">{t('del.blockedLead')}</p>
                <ul className="ready-gate__list">
                  {state.blockers.map((b) => (
                    <li key={b.key}><Icon name={b.key === 'payout' ? 'wallet' : b.key === 'visits' ? 'stethoscope' : 'calendar-clock'} size="sm" />
                      <span><b>{t('del.b.' + b.key, { n: b.n, amount: b.amount != null ? money(b.amount) : '' })}</b><small>{t('del.b.' + b.key + 'D')}</small></span></li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <div className="dash-policy dash-policy--warn">
                  <Icon name="alert-triangle" size="sm" />
                  <span><b>{t('del.forever')}</b>{t(owner ? 'del.goneOwner' : 'del.gonePro')}</span>
                </div>
                <p className="muted acc-del__kept"><Icon name="archive" size="xs" /> {t('del.kept')}</p>
                {state.payout > 0 && <p className="muted acc-del__kept"><Icon name="wallet" size="xs" /> {t('del.payout', { amount: money(state.payout) })}</p>}
                <label className="acc-del__label" htmlFor="delCode">{t('del.typeCode')}</label>
                <div className="acc-del__code" aria-label={t('del.codeAria')}>{state.code.split('').map((c, i) => <span key={i}>{c}</span>)}</div>
                <div className={`field${typed && !ok ? ' is-error' : ''}`}>
                  <Icon name="key-round" />
                  <div className="field__body">
                    <label htmlFor="delCode">{t('del.code')}</label>
                    <input id="delCode" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck="false" maxLength={12} />
                  </div>
                </div>
              </>
            )}
          </div>
        )}
        <div className="dash-modal__foot">
          <button type="button" className="btn btn--line btn--sm" data-close>{t(blocked ? 'del.ok' : 'dash.cancel')}</button>
          {!blocked && <button type="submit" className="btn btn--danger btn--sm" disabled={!ok}><Icon name="trash-2" size="sm" /> {t('del.confirm')}</button>}
        </div>
      </Modal>
    </>
  );
}
