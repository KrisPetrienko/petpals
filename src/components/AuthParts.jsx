/* Pieces shared by the log-in and sign-up pages. */
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider.jsx';
import Icon from './Icon.jsx';
import LangSwitcher from './LangSwitcher.jsx';
import CurrencySwitcher from './CurrencySwitcher.jsx';

export const GoogleIcon = () => (
  <svg className="icon icon--sm" viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z" /></svg>
);
export const AppleIcon = () => (
  <svg className="icon icon--sm" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1zM13.9 5c.7-.9 1.2-2.1 1.1-3.3-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.2 1.1.1 2.3-.6 3-1.5z" /></svg>
);

export function SocialButtons({ onClick }) {
  return (
    <div className="social">
      <button type="button" className="btn btn--social" onClick={() => onClick('Google')}><GoogleIcon /> Google</button>
      <button type="button" className="btn btn--social" onClick={() => onClick('Apple')}><AppleIcon /> Apple</button>
    </div>
  );
}

export function AuthTop() {
  const { t } = useI18n();
  return (
    <div className="auth__top">
      <Link to="/" className="logo" aria-label={t('nav.home')}>
        <span className="logo__mark"><Icon name="paw-print" /></span>
        <span className="logo__text">PetPals</span>
      </Link>
      <div className="auth__top-actions">
        <LangSwitcher />
        <CurrencySwitcher />
        <Link to="/" className="auth__back"><Icon name="arrow-left" size="sm" /> <span className="auth__back-text">{t('auth.back')}</span></Link>
      </div>
    </div>
  );
}

export function AuthFoot() {
  const { t } = useI18n();
  return (
    <p className="auth__foot">© {new Date().getFullYear()} PetPals · <a href="#">{t('auth.terms')}</a> · <a href="#">{t('auth.privacy')}</a></p>
  );
}

/* Show / hide password eye button */
export function PassToggle({ visible, onToggle }) {
  const { t } = useI18n();
  return (
    <button type="button" className="icon-btn" aria-label={t(visible ? 'auth.hidePass' : 'auth.showPass')} aria-pressed={visible} onClick={onToggle}>
      <Icon name={visible ? 'eye-off' : 'eye'} size="sm" />
    </button>
  );
}
