/* Long histories (payments, earnings, bonuses, clinic money) show the latest few rows;
   the rest open with "Show N more" and fold back with "Show less".
   const more = useShowMore(rows, 6); more.rows → what to render; <ShowMore more={more} /> under the list */
import { useState } from 'react';
import Icon from './Icon.jsx';
import { useI18n } from '../i18n/I18nProvider.jsx';

export function useShowMore(list, n = 6) {
  const [all, setAll] = useState(false);
  const items = list || [];
  // one or two more rows are simply shown: hiding them saves nothing
  const hidden = items.length > n + 2 ? items.length - n : 0;
  return { rows: all || !hidden ? items : items.slice(0, n), all, setAll, hidden, total: items.length };
}

export default function ShowMore({ more, className = 'dash-table__more' }) {
  const { t } = useI18n();
  if (!more.hidden) return null;
  return (
    <button type="button" className={className} aria-expanded={more.all} onClick={() => more.setAll((v) => !v)}>
      {more.all ? t('more.less') : t('more.show', { n: more.hidden, total: more.total })}
      <Icon name={more.all ? 'chevron-up' : 'chevron-down'} size="sm" />
    </button>
  );
}
