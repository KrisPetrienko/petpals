/* What a grooming request asks for: services, pet size and coat / behaviour flags (owner request → groomer cards). */
import { useI18n } from '../i18n/I18nProvider.jsx';
import Icon from './Icon.jsx';

/* names: the salon's own names of its services ({ key: name }) — new services have no translation */
export default function GroomDetails({ services, size, flags = [], names = null, compact = false }) {
  const { t } = useI18n();
  if (!services?.length) return null;
  return (
    <div className={`groom-det${compact ? ' groom-det--compact' : ''}`}>
      <div className="groom-det__svcs">
        <Icon name="scissors" size="xs" />
        {services.map((k) => <span key={k} className="pill pill--muted">{names?.[k] || (t('gr.svc.' + k) !== 'gr.svc.' + k ? t('gr.svc.' + k) : k)}</span>)}
        {size && <span className="pill pill--secondary">{t('gr.size.' + size)}</span>}
      </div>
      {!compact && flags.length > 0 && (
        <p className="groom-det__flags"><Icon name="alert-circle" size="xs" /> {flags.map((k) => t('dash.req.groom.flag.' + k)).join(' · ')}</p>
      )}
    </div>
  );
}
