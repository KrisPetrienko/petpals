/* Log in · forgot password · link sent · success.
   Accounts live in this browser (lib/users.js): sign in with any account created through sign-up or a demo account. */
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useI18n, useMeta } from '../i18n/I18nProvider.jsx';
import { useToast } from '../components/Toast.jsx';
import Icon from '../components/Icon.jsx';
import { AuthFoot, AuthTop, PassToggle, SocialButtons } from '../components/AuthParts.jsx';
import { flagError, isEmail, ls } from '../lib/utils.js';
import { takeAfterAuth } from '../lib/pros.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, HOME_OF, demoBuiltAt, readUsers, resetDemo, signIn } from '../lib/users.js';
import '../styles/login.css';

const REMEMBER_KEY = 'petpals:lastEmail';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* Test sign-ins shown on the page (portfolio): who orders, who provides — one of each kind */
const SHOWN = ['anna.kim@petpals.test', 'sofia@petpals.test', 'mia@petpals.test', 'lena@petpals.test', 'greenpaw@petpals.test'];
const KIND_ICON = { owner: 'paw-print', sitter: 'home', groomer: 'scissors', trainer: 'graduation-cap', vet: 'stethoscope' };

export default function Login() {
  const { t, locale } = useI18n();
  useMeta('meta.login.title', 'meta.login.desc');
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const fromLink = new URLSearchParams(location.search).get('from') === 'link';
  const [view, setView] = useState(location.hash === '#forgot' ? 'forgot' : 'login');
  const [email, setEmail] = useState(() => ls.getRaw(REMEMBER_KEY) || '');
  const [pass, setPass] = useState('');
  const [builtAt, setBuiltAt] = useState(demoBuiltAt);
  const [demoUsers, setDemoUsers] = useState(() => readUsers().filter((u) => !SHOWN.includes(u.email)));
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [email2, setEmail2] = useState('');
  const [sentTo, setSentTo] = useState('');

  const fEmail = useRef(), fPass = useRef(), fEmail2 = useRef();
  const emailRef = useRef(), passRef = useRef(), viewRef = useRef();

  // Focus the first control when the view changes (like the original page)
  useEffect(() => {
    if (view === 'ok') return;
    viewRef.current?.querySelector('input, button')?.focus({ preventScroll: true });
  }, [view]);

  const clearErr = (k) => setErrors((e) => ({ ...e, [k]: false }));

  async function onLogin(e) {
    e.preventDefault();
    const badEmail = !isEmail(email);
    const badPass = pass.length < 6;
    setErrors({ email: badEmail, pass: badPass });
    if (badEmail) flagError(fEmail.current);
    if (badPass) flagError(fPass.current);
    if (badEmail) return emailRef.current.focus();
    if (badPass) return passRef.current.focus();

    setLoading(true);
    await wait(500);
    const u = signIn(email, pass);
    if (!u) {
      setLoading(false);
      setErrors({ email: false, pass: true, wrong: true });
      flagError(fPass.current);
      toast(t('login.wrong'));
      return;
    }
    if (remember) ls.setRaw(REMEMBER_KEY, email.trim()); else ls.del(REMEMBER_KEY);
    setView('ok');
    // each account lands in its own cabinet; the page that sent you here (or a provider's personal link) first
    const next = new URLSearchParams(location.search).get('next');
    const own = HOME_OF[u.role];
    const home = (next && next.startsWith(own) && next) || (u.role === 'owner' && takeAfterAuth()) || own;
    setTimeout(() => navigate(home), 900);
  }

  function onForgot(e) {
    e.preventDefault();
    const bad = !isEmail(email2);
    setErrors((x) => ({ ...x, email2: bad }));
    if (bad) { flagError(fEmail2.current); return; }
    setSentTo(email2.trim());
    setView('sent');
  }

  const social = (p) => toast(t('login.soon', { p }));

  return (
    <div className="auth">
      <main className="auth__main">
        <AuthTop />

        <div className="auth__center" ref={viewRef}>
          {view === 'login' && (
            <section className="auth__view stagger" aria-labelledby="loginTitle">
              <h1 id="loginTitle" className="auth__title">{t('login.title')}</h1>
              <p className="auth__lead">{t('login.lead')}</p>
              {fromLink && <p className="auth__note"><Icon name="user-round" size="sm" /> {t('login.fromLink')}</p>}
              <SocialButtons onClick={social} />
              <div className="divider">{t('auth.orEmail')}</div>

              <form className="auth-form" noValidate onSubmit={onLogin}>
                <div>
                  <div className={`field${errors.email ? ' is-error' : ''}`} ref={fEmail}>
                    <Icon name="mail" />
                    <div className="field__body">
                      <label htmlFor="email">{t('auth.email')}</label>
                      <input id="email" ref={emailRef} type="email" placeholder="you@example.com" autoComplete="email" value={email}
                        aria-invalid={errors.email || undefined} aria-describedby="hEmail"
                        onChange={(e) => { setEmail(e.target.value); clearErr('email'); }} />
                    </div>
                  </div>
                  <p className={`hint${errors.email ? ' is-shown' : ''}`} id="hEmail"><Icon name="alert-circle" size="xs" /> <span>{t('auth.emailErr')}</span></p>
                </div>
                <div>
                  <div className={`field${errors.pass ? ' is-error' : ''}`} ref={fPass}>
                    <Icon name="lock" />
                    <div className="field__body">
                      <label htmlFor="pass">{t('auth.password')}</label>
                      <input id="pass" ref={passRef} type={showPass ? 'text' : 'password'} placeholder="••••••••" autoComplete="current-password" value={pass}
                        aria-invalid={errors.pass || undefined} aria-describedby="hPass"
                        onChange={(e) => { setPass(e.target.value); clearErr('pass'); }} />
                    </div>
                    <PassToggle visible={showPass} onToggle={() => setShowPass((v) => !v)} />
                  </div>
                  <p className={`hint${errors.pass ? ' is-shown' : ''}`} id="hPass"><Icon name="alert-circle" size="xs" /> <span>{t(errors.wrong ? 'login.wrong' : 'login.passErr')}</span></p>
                </div>

                <div className="auth-form__row">
                  <label className="auth-form__check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> <span>{t('login.remember')}</span></label>
                  <button type="button" className="link" onClick={() => { setEmail2(email.trim()); setView('forgot'); }}>{t('login.forgot')}</button>
                </div>

                <button type="submit" className="btn btn--primary auth-form__submit" disabled={loading}>
                  <span>{t(loading ? 'login.submitting' : 'login.submit')}</span>
                  <Icon name={loading ? 'loader-2' : 'arrow-right'} className={loading ? 'spin' : ''} />
                </button>
              </form>

              <p className="auth__alt"><span>{t('login.noAccount')}</span> <Link to="/signup" className="link">{t('login.signup')}</Link></p>

              {/* Test accounts: click to fill the form */}
              <details className="demo-accs" open>
                <summary><Icon name="users" size="sm" /> {t('login.demoTitle')}</summary>
                <p className="muted">{t('login.demoLead', { pass: DEMO_PASSWORD })}</p>
                <div className="demo-accs__list">
                  {SHOWN.map((mail) => DEMO_ACCOUNTS.find((a) => a.email === mail)).filter(Boolean).map((a) => (
                    <button key={a.email} type="button" className="demo-accs__item" onClick={() => { setEmail(a.email); setPass(DEMO_PASSWORD); setErrors({}); }}>
                      <span className="demo-accs__ic" aria-hidden="true"><Icon name={KIND_ICON[a.kind] || 'user-round'} /></span>
                      <span className="demo-accs__tx">
                        <span className="demo-accs__role">{t('login.kind.' + a.kind)}</span>
                        <b>{a.label}</b>
                      </span>
                    </button>
                  ))}
                </div>
                <div className="demo-accs__foot">
                  <small className="muted">{builtAt ? t('login.demoBuilt', { date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(builtAt) }) : ''}</small>
                  <button type="button" className="btn btn--line btn--xs" onClick={() => {
                    if (!window.confirm(t('login.demoResetQ'))) return;
                    resetDemo(); setBuiltAt(demoBuiltAt()); setDemoUsers(readUsers()); toast(t('login.demoDone'));
                  }}><Icon name="refresh-cw" size="xs" /> {t('login.demoReset')}</button>
                </div>
              </details>
            </section>
          )}

          {view === 'forgot' && (
            <section className="auth__view stagger" aria-labelledby="forgotTitle">
              <button type="button" className="auth__back" style={{ marginBottom: '1.5rem' }} onClick={() => setView('login')}><Icon name="arrow-left" size="sm" /> <span>{t('forgot.back')}</span></button>
              <span className="badge-icon"><Icon name="key-round" size="lg" /></span>
              <h1 id="forgotTitle" className="auth__title">{t('forgot.title')}</h1>
              <p className="auth__lead">{t('forgot.lead')}</p>
              <form className="auth-form" noValidate onSubmit={onForgot}>
                <div>
                  <div className={`field${errors.email2 ? ' is-error' : ''}`} ref={fEmail2}>
                    <Icon name="mail" />
                    <div className="field__body">
                      <label htmlFor="email2">{t('auth.email')}</label>
                      <input id="email2" type="email" placeholder="you@example.com" autoComplete="email" value={email2}
                        aria-invalid={errors.email2 || undefined} aria-describedby="hEmail2"
                        onChange={(e) => { setEmail2(e.target.value); clearErr('email2'); }} />
                    </div>
                  </div>
                  <p className={`hint${errors.email2 ? ' is-shown' : ''}`} id="hEmail2"><Icon name="alert-circle" size="xs" /> <span>{t('auth.emailErr')}</span></p>
                </div>
                <button type="submit" className="btn btn--primary auth-form__submit"><span>{t('forgot.submit')}</span> <Icon name="send" size="sm" /></button>
              </form>
            </section>
          )}

          {view === 'sent' && (
            <section className="auth__view auth__view--center stagger">
              <span className="done-icon"><Icon name="mail-check" /></span>
              <h1 className="auth__title">{t('sent.title')}</h1>
              <p className="auth__lead"><span>{t('sent.lead1')}</span><b style={{ color: 'var(--foreground)' }}>{sentTo}</b><span>{t('sent.lead2')}</span></p>
              <button type="button" className="btn btn--primary auth-form__submit" onClick={() => setView('login')}>{t('sent.back')}</button>
              <p className="auth__alt" style={{ marginTop: '1.25rem' }}><span>{t('sent.noGet')}</span> <button type="button" className="link" onClick={() => toast(t('sent.resent'))}>{t('sent.resend')}</button></p>
            </section>
          )}

          {view === 'ok' && (
            <section className="auth__view auth__view--center stagger" role="status">
              <span className="done-icon"><Icon name="check" /></span>
              <h1 className="auth__title">{t('ok.title')}</h1>
              <p className="auth__lead">{t('ok.lead')}</p>
            </section>
          )}
        </div>

        <AuthFoot />
      </main>

      <aside className="auth__aside" aria-hidden="true">
        <div className="showcase">
          <span className="showcase__live glass"><span className="hero__live-dot" /> <span>{t('sc.online')}</span></span>
          <div className="showcase__pets">
            <img className="showcase__pet showcase__pet--1" src="https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=400&q=80&auto=format&fit=crop" alt="" />
            <img className="showcase__pet showcase__pet--2" src="https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=400&q=80&auto=format&fit=crop" alt="" />
            <img className="showcase__pet showcase__pet--3" src="https://images.unsplash.com/photo-1517849845537-4d257902454a?w=300&q=80&auto=format&fit=crop" alt="" />
            <span className="showcase__paw"><Icon name="paw-print" size="lg" /></span>
          </div>
          <div className="showcase__bottom">
            <figure className="quote glass">
              <div className="quote__stars">{[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" size="sm" />)}</div>
              <blockquote>{t('sc.quote')}</blockquote>
              <figcaption>
                <img src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&q=80&auto=format&fit=crop" alt="" />
                <div><b>Emily R.</b><span>{t('sc.quoteRole')}</span></div>
              </figcaption>
            </figure>
            <div className="stats">
              <div className="stat"><b>3,180</b><span>{t('sc.providersNearby')}</span></div>
              <div className="stat"><Icon name="shield-check" /><span>{t('sc.securePayments')}</span></div>
              <div className="stat"><b>24/7</b><span>{t('sc.support')}</span></div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
