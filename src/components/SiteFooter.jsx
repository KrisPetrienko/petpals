/* Home page footer: a trail of paw prints walking along a dashed line, the logo, the main links in one row and the
   country the service runs in (the default market, lib/markets.js) as a pill with its flag, then © + the legal links.
   The language is switched in the top bar. */
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { marketOf } from '../lib/markets.js';
import { countryName } from '../lib/places.js';
import Icon from './Icon.jsx';

const PAWS = 16; // prints along the line, alternating up / down like real steps

export default function SiteFooter() {
  const { t, locale } = useI18n();
  const country = marketOf().country;
  return (
    <footer className="footer">
      <div className="footer__trail" aria-hidden="true">
        {Array.from({ length: PAWS }, (_, i) => (
          <span key={i} style={{ left: `${3 + i * (94 / PAWS)}%`, top: i % 2 ? '1.6rem' : '.7rem', animationDelay: `${(i * 7) / PAWS / 1.6}s`,
            '--s': i % 2 ? 0.85 : 0.95 }}>
            <Icon name="paw-print" />
          </span>
        ))}
      </div>
      <div className="container">
        <div className="footer__row">
          <a href="#" className="logo"><span className="logo__mark"><Icon name="paw-print" size="sm" /></span><span className="logo__text">PetPals</span></a>
          <nav className="footer__links" aria-label="PetPals">
            <a href="#nearby">{t('footer.findSitter')}</a>
            <a href="#services">{t('footer.vets')}</a>
            <a href="#jobs">{t('footer.openRequests')}</a>
            <Link to="/signup?role=provider" className="footer__strong">{t('nav.join')}</Link>
            <a href="#">{t('footer.about')}</a>
            <a href="#">{t('footer.help')}</a>
          </nav>
          <span className="footer__country"><i className={`flag flag--${country.toLowerCase()}`} aria-hidden="true" />{countryName(country, locale)}</span>
        </div>
        <div className="footer__bar">
          <span>© {new Date().getFullYear()} PetPals. {t('footer.rights')}</span>
          <nav className="footer__legal">
            <a href="#">{t('footer.safety')}</a>
            <a href="#">{t('footer.payouts')}</a>
            <a href="#">{t('footer.terms')}</a>
            <a href="#">{t('footer.privacy')}</a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
