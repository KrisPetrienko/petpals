import { useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import Modal from '../../../components/Modal.jsx';
import { AppleIcon, GoogleIcon } from '../../../components/AuthParts.jsx';
import { flagError } from '../../../lib/utils.js';
import { isCardNumber } from '../../../lib/payout.js';
import { useDash, useFmt } from '../shared.jsx';

const brandOf = (n) => (/^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^3[47]/.test(n) ? 'Amex' : null);
const EMPTY = { num: '', name: '', exp: '', cvc: '', def: true };

export default function PayModal({ open }) {
  const { t } = useFmt();
  const d = useDash();
  const [c, setC] = useState(EMPTY);
  const refs = { num: useRef(), name: useRef(), exp: useRef(), cvc: useRef() };

  const digits = c.num.replace(/\D/g, '');
  const clearErr = (k) => refs[k].current?.classList.remove('is-error');
  const setField = (k, v) => { setC((x) => ({ ...x, [k]: v })); clearErr(k); };

  function addWallet(w) {
    if (d.payMethods.some((m) => m.type === w)) { d.toast(t('dash.toast.walletExists', { w })); return; }
    d.setPayMethods((ms) => [...ms, { type: w, wallet: true, style: w === 'Apple Pay' ? 'dark' : 'lilac', def: !ms.length }]);
    (d.afterCard || d.closeModal)();
    d.toast(t('dash.toast.walletOk', { w }));
  }

  function onSubmit(e) {
    e.preventDefault();
    const [mm, yy] = c.exp.split('/').map(Number);
    const now = new Date();
    const yearNow = now.getFullYear() % 100, monthNow = now.getMonth() + 1;
    const expOk = mm >= 1 && mm <= 12 && (yy > yearNow || (yy === yearNow && mm >= monthNow));
    // card number with its check digit (Luhn — catches a typo), CVC of the brand's length (Amex 4, the others 3)
    const cvcLen = brandOf(digits) === 'Amex' ? 4 : 3;
    const checks = [['num', isCardNumber(digits)], ['name', c.name.trim().length > 1], ['exp', expOk], ['cvc', c.cvc.length === cvcLen]];
    const bad = checks.filter(([, ok]) => !ok).map(([k]) => k);
    bad.forEach((k) => flagError(refs[k].current));
    if (bad.length) { refs[bad[0]].current.querySelector('input').focus(); return; }

    d.setPayMethods((ms) => {
      const makeDefault = c.def || !ms.length;
      const base = makeDefault ? ms.map((m) => ({ ...m, def: false })) : ms;
      return [...base, { type: brandOf(digits) || t('dash.pay.card'), last4: digits.slice(-4), exp: c.exp, name: c.name.trim(), style: 'dark', def: makeDefault }];
    });
    (d.afterCard || d.closeModal)(); // opened from the booking confirmation → back to it
    d.toast(t('dash.toast.cardSaved', { last4: digits.slice(-4) }));
    setC(EMPTY);
  }

  return (
    <Modal open={open} onClose={d.afterCard || d.closeModal} labelledBy="payModalTitle" panelClass="dash-modal__panel--sm">
      <div className="dash-modal__head">
        <h2 id="payModalTitle">{t('dash.pay.add')}</h2>
        <button type="button" className="icon-btn icon-btn--plain" data-close aria-label={t('dash.close')}><Icon name="x" /></button>
      </div>
      <div className="dash-modal__body" style={{ display: 'block' }}>
        <div className="dash-wallets">
          <button type="button" className="btn btn--apple" onClick={() => addWallet('Apple Pay')}><AppleIcon /> Pay</button>
          <button type="button" className="btn btn--line" onClick={() => addWallet('Google Pay')}><GoogleIcon /> Pay</button>
          <button type="button" className="btn btn--line" onClick={() => addWallet('MobilePay')}><span style={{ width: '1rem', height: '1rem', borderRadius: '.25rem', background: '#5a78ff' }} /> MobilePay</button>
          <button type="button" className="btn btn--line" onClick={() => addWallet('PayPal')}><b style={{ color: '#4aa3ff', fontStyle: 'italic' }}>P</b> PayPal</button>
        </div>
        <p className="dash-or">{t('dash.pay.orCard')}</p>

        <div className="paycard paycard--lime paycard--preview" aria-hidden="true">
          <div className="paycard__row"><span className="paycard__chip" /><span className="paycard__brand">{(brandOf(digits) || t('dash.pay.card')).toUpperCase()}</span></div>
          <p className="paycard__num">{(digits + '•'.repeat(Math.max(0, 16 - digits.length))).replace(/(.{4})/g, '$1 ').trim()}</p>
          <div className="paycard__foot">
            <span><small>{t('dash.pay.holder')}</small><b>{c.name.trim().toUpperCase() || t('dash.pay.yourName')}</b></span>
            <span style={{ textAlign: 'right' }}><small>{t('dash.pay.expires')}</small><b>{c.exp || 'MM/YY'}</b></span>
          </div>
        </div>

        <form className="dash-card-form" noValidate onSubmit={onSubmit}>
          <div className="field" ref={refs.num}><Icon name="credit-card" /><div className="field__body"><label htmlFor="ccNum">{t('dash.pay.number')}</label>
            <input id="ccNum" inputMode="numeric" autoComplete="cc-number" placeholder="1234 5678 9012 3456" maxLength={19} value={c.num}
              onChange={(e) => setField('num', e.target.value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim())} /></div></div>
          <div className="field" ref={refs.name}><Icon name="user" /><div className="field__body"><label htmlFor="ccName">{t('dash.pay.nameOnCard')}</label>
            <input id="ccName" autoComplete="cc-name" placeholder="Anna Kim" value={c.name} onChange={(e) => setField('name', e.target.value)} /></div></div>
          <div className="dash-grid-2" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
            <div className="field" ref={refs.exp}><Icon name="calendar" /><div className="field__body"><label htmlFor="ccExp">{t('dash.pay.expiry')}</label>
              <input id="ccExp" inputMode="numeric" autoComplete="cc-exp" placeholder="MM/YY" maxLength={5} value={c.exp}
                onChange={(e) => { let v = e.target.value.replace(/\D/g, '').slice(0, 4); if (v.length >= 3) v = v.slice(0, 2) + '/' + v.slice(2); setField('exp', v); }} /></div></div>
            <div className="field" ref={refs.cvc}><Icon name="lock" /><div className="field__body"><label htmlFor="ccCvc">{t('dash.pay.cvc')}</label>
              <input id="ccCvc" type="password" inputMode="numeric" autoComplete="cc-csc" placeholder="123" maxLength={4} value={c.cvc}
                onChange={(e) => setField('cvc', e.target.value.replace(/\D/g, ''))} /></div></div>
          </div>
          <label className="dash-check" style={{ marginTop: '.25rem' }}><input type="checkbox" checked={c.def} onChange={(e) => setC((x) => ({ ...x, def: e.target.checked }))} /> <span>{t('dash.pay.setDefault')}</span></label>
          <button type="submit" className="btn btn--primary btn--block btn--lg"><Icon name="lock" size="sm" /> <span>{t('dash.pay.saveCard')}</span></button>
          <p className="dash-secure"><Icon name="shield-check" size="xs" /> <span>{t('dash.pay.secure')}</span></p>
        </form>
      </div>
    </Modal>
  );
}
