/* Change password — every cabinet (owner + providers). Passwords change rarely, so normally it is one line
   ("Password · changed 14 Oct" + "Change password"); the button opens the form in place: current + new password,
   each with an eye (that replaces the "repeat" field), a strength meter and the rules lighting up as you type.
   Save stays off until the rules are met. Chosen 2026-12-14 (mockup password_card_1.html, variant A «Строка»).
   The avatar menu's "Change password" calls openPasswordCard() after going to the profile page: the form opens,
   scrolls into view and focuses the current password (a field focused some other way opens it too). */
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { DEMO_PASSWORD, passScore } from '../../lib/account.js';
import { flagError } from '../../lib/utils.js';
import { useDash, useFmt } from '../dashboard/shared.jsx';

const METER_COLORS = ['var(--destructive)', 'oklch(0.75 0.16 70)', 'oklch(0.8 0.15 110)', 'var(--primary)'];
const EMPTY = { cur: '', next: '' };
// what a new password needs — shown as chips that light up
const RULES = [
  ['len', 'acc.pw.rLen', (p) => p.length >= 8],
  ['mix', 'acc.pw.rMix', (p) => /\p{L}/u.test(p) && /\d/.test(p)],
  ['diff', 'acc.pw.rDiff', (p, cur) => p.length > 0 && p !== cur],
];

const OPEN_EVENT = 'petpals:open-password';
/** Open the password form on the page now (or as soon as it mounts — the profile page may still be loading) */
export function openPasswordCard() {
  let n = 0;
  const tryOpen = () => {
    if (document.getElementById('password')) window.dispatchEvent(new Event(OPEN_EVENT));
    else if (n++ < 20) setTimeout(tryOpen, 100);
  };
  setTimeout(tryOpen, 60);
}

export default function PasswordCard() {
  const f = useFmt();
  const { t } = f;
  const d = useDash();
  const acc = d.account;
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(EMPTY);
  const [show, setShow] = useState({ cur: false, next: false });
  const [err, setErr] = useState(null); // the current password's error key
  const [done, setDone] = useState(false); // a short highlight after saving
  const curRef = useRef(null);
  const score = passScore(v.next);
  const rulesOk = RULES.every(([, , ok]) => ok(v.next, v.cur));
  const ready = rulesOk && !!v.cur;
  const formRef = useRef(null);
  useEffect(() => {
    const on = () => {
      setOpen(true);
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(() => curRef.current?.querySelector('input')?.focus({ preventScroll: true }), 300);
    };
    window.addEventListener(OPEN_EVENT, on);
    return () => window.removeEventListener(OPEN_EVENT, on);
  }, []);

  const set = (k) => (e) => { setV((x) => ({ ...x, [k]: e.target.value })); if (k === 'cur') setErr(null); };
  const close = () => { setOpen(false); setV(EMPTY); setShow({ cur: false, next: false }); setErr(null); };

  function onSubmit(e) {
    e.preventDefault();
    if (!ready) return;
    if (!acc.checkPassword(v.cur)) {
      setErr('acc.pw.errWrong');
      flagError(curRef.current);
      curRef.current?.querySelector('input')?.focus();
      return;
    }
    acc.setPassword(v.next);
    close();
    setDone(true);
    setTimeout(() => setDone(false), 1400);
    d.toast(t('acc.pw.saved'));
  }

  const status = acc.changed ? t('acc.pw.changed', { when: f.shortDate(acc.changed.slice(0, 10)) }) : acc.hasPass ? t('acc.pw.fromSignup') : t('acc.pw.demo', { p: DEMO_PASSWORD });

  const field = (k, label, icon, auto) => (
    <div>
      <div className={`field${k === 'cur' && err ? ' is-error' : ''}`} ref={k === 'cur' ? curRef : undefined}>
        <Icon name={icon} />
        <div className="field__body">
          <label htmlFor={'pw-' + k}>{t(label)}</label>
          <input id={'pw-' + k} type={show[k] ? 'text' : 'password'} autoComplete={auto} value={v[k]} onChange={set(k)} tabIndex={open ? undefined : -1}
            aria-invalid={(k === 'cur' && !!err) || undefined} aria-describedby={k === 'cur' && err ? 'pw-cur-err' : k === 'next' ? 'pw-rules' : undefined} />
        </div>
        <button type="button" className="icon-btn icon-btn--plain pw-eye" tabIndex={open ? undefined : -1} aria-pressed={show[k]}
          aria-label={t(show[k] ? 'acc.pw.hideOne' : 'acc.pw.showOne')} onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}>
          <Icon name={show[k] ? 'eye-off' : 'eye'} size="sm" />
        </button>
      </div>
      {k === 'cur' && err && <p className="field-err" id="pw-cur-err">{t(err)}</p>}
    </div>
  );

  return (
    <form id="password" ref={formRef} className={`card card--line dash-form acc-pass pw${open ? ' is-open' : ''}${done ? ' is-done' : ''}`} noValidate onSubmit={onSubmit}
      onFocus={(e) => { if (!open && e.target.tagName === 'INPUT') setOpen(true); }}>
      <div className="pw__row">
        <span className="pw__ic" aria-hidden="true"><Icon name="shield-check" /></span>
        <div className="pw__tx">
          <h3>{t('acc.pw.title')}</h3>
          <p className="muted">{status}</p>
        </div>
        {!open && <button type="button" className="btn btn--line btn--sm" onClick={() => { setOpen(true); setTimeout(() => curRef.current?.querySelector('input')?.focus(), 250); }}>
          <Icon name="key-round" size="sm" /> <span>{t('acc.password')}</span>
        </button>}
      </div>

      <div className="pw__drawer" aria-hidden={!open}>
        <div>
          <div className="pw__body">
            {field('cur', 'acc.pw.current', 'lock', 'current-password')}
            <div>
              {field('next', 'acc.pw.new', 'key-round', 'new-password')}
              <div className="meter pw__meter" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => <span key={i} style={{ background: i < score ? METER_COLORS[score - 1] : undefined }} />)}
              </div>
              <div className="pw__rules" id="pw-rules" aria-live="polite">
                {RULES.map(([k, label, ok]) => {
                  const on = ok(v.next, v.cur);
                  return <span key={k} className={`pw__rule${on ? ' is-ok' : ''}`}><Icon name={on ? 'check' : 'circle'} size="xs" /> {t(label)}</span>;
                })}
              </div>
              <p className="muted pw__hint">{t('acc.pw.noRepeat')}</p>
            </div>
          </div>
          <div className="dash-form__foot">
            <button type="button" className="btn btn--line btn--sm" onClick={close}>{t('dash.cancel')}</button>
            <button type="submit" className="btn btn--primary btn--sm" disabled={!ready}><Icon name="check" size="sm" /> <span>{t('dash.save')}</span></button>
          </div>
        </div>
      </div>
    </form>
  );
}
