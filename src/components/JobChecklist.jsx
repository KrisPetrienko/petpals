/* The owner's daily checklist on a request card, so a sitter sees what the job involves before responding. */
import { useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import Icon from './Icon.jsx';

const SHOW = 4;

export default function JobChecklist({ items }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  if (!items?.length) return null;
  const shown = all ? items : items.slice(0, SHOW);
  return (
    <div className="job-cl">
      <p className="job-cl__head"><Icon name="clipboard-check" size="xs" /> {t('jobs.checklist', { n: items.length })}</p>
      <ul>
        {shown.map((it) => <li key={it.id}>{it.time && <b>{it.time}</b>}<span>{it.text}</span></li>)}
      </ul>
      {items.length > SHOW && (
        <button type="button" className="link-btn job-cl__more" onClick={() => setAll(!all)}>
          {all ? t('jobs.checklistLess') : t('jobs.checklistMore', { n: items.length - SHOW })}
        </button>
      )}
    </div>
  );
}
