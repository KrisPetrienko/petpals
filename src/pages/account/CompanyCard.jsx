/* My profile → "Business & taxes": company / sole trader or private person, Y-tunnus (checked as it is typed:
   format + check digit) and VAT. A company needs a valid Y-tunnus before payouts (Earnings says so). lib/company.js */
import { useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { companyOf, normYTunnus, saveCompany, validYTunnus } from '../../lib/company.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';

export default function CompanyCard({ onSaved }) {
  const { t } = useFmt();
  const d = useDash();
  const id = d.me?.id;
  const [base, setBase] = useState(() => companyOf(id));
  const [c, setC] = useState(base);
  const [touched, setTouched] = useState(false);
  if (!id) return null;
  const dirty = JSON.stringify({ ...c, ytunnus: normYTunnus(c.ytunnus) }) !== JSON.stringify(base);
  const company = c.entity === 'company';
  const typed = c.ytunnus.trim();
  const ok = validYTunnus(typed);
  // a company / toiminimi always has a Y-tunnus, so it is required; without one the right choice is "Private person".
  // The error shows once the field is left or on save (not on every keystroke while typing)
  const bad = company && !ok && touched;

  function save(e) {
    e.preventDefault();
    if (company && !ok) { setTouched(true); document.getElementById('bizY')?.focus(); return; }
    const v = { ...c, ytunnus: company ? normYTunnus(typed) : '' };
    saveCompany(id, v);
    setBase(v); setC(v);
    onSaved?.(v);
    d.toast(t('biz.saved'));
  }

  return (
    <form className="card card--line dash-form" noValidate onSubmit={save}>
      <div>
        <h3><Icon name="building-2" size="sm" /> <span>{t('biz.title')}</span></h3>
        <p className="muted" style={{ fontSize: '.82rem', marginTop: '-.25rem' }}>{t('biz.lead')}</p>
        <div className="biz-seg" role="radiogroup" aria-label={t('biz.title')}>
          {['company', 'private'].map((k) => (
            <button key={k} type="button" role="radio" aria-checked={c.entity === k} className="biz-opt" onClick={() => setC((x) => ({ ...x, entity: k }))}>
              <Icon name={k === 'company' ? 'store' : 'user-round'} size="sm" />
              <b>{t('biz.entity.' + k)}</b><small>{t('biz.entity.' + k + '.d')}</small>
            </button>
          ))}
        </div>
        {company ? (
          <>
            <div className="dash-grid-2" style={{ marginTop: '.85rem' }}>
              <div className={`field${bad ? ' is-error' : ''}`}><Icon name="badge-check" /><div className="field__body">
                <label htmlFor="bizY">{t('biz.ytunnus')} *</label>
                <input id="bizY" inputMode="numeric" maxLength={10} placeholder="1234567-1" value={c.ytunnus} aria-invalid={bad || undefined}
                  onChange={(e) => setC((x) => ({ ...x, ytunnus: e.target.value.replace(/[^\d\s-]/g, '') }))} onBlur={() => { setTouched(true); if (validYTunnus(c.ytunnus)) setC((x) => ({ ...x, ytunnus: normYTunnus(x.ytunnus) })); }} />
              </div>
              {typed && ok && <span className="biz-ok"><Icon name="check" size="xs" /></span>}
              </div>
              <label className="biz-alv">
                <input type="checkbox" checked={c.alv} onChange={(e) => setC((x) => ({ ...x, alv: e.target.checked }))} />
                <span><b>{t('biz.alv')}</b><small>{t('biz.alvD')}</small></span>
              </label>
            </div>
            {bad && <p className="hint is-shown" style={{ marginTop: '.4rem' }}><Icon name="alert-circle" size="xs" /> {t(typed ? 'biz.bad' : 'biz.req')}</p>}
            <p className={`biz-note${ok ? ' is-ok' : ''}`}>
              <Icon name={ok ? 'shield-check' : 'info'} size="xs" /> {t(ok ? 'biz.okNote' : 'biz.needNote')}
            </p>
          </>
        ) : (
          <p className="biz-note"><Icon name="info" size="xs" /> {t('biz.privateNote')}</p>
        )}
      </div>
      <div className="dash-form__foot">
        <button type="button" className="btn btn--line btn--sm" disabled={!dirty} onClick={() => { setC(base); setTouched(false); }}>{t('dash.cancel')}</button>
        <button type="submit" className="btn btn--primary btn--sm" disabled={!dirty}><Icon name="check" size="sm" /> <span>{t('dash.save')}</span></button>
      </div>
    </form>
  );
}
