/* Currency picker, shown next to the language switcher on every page — the currencies the market offers
   (lib/markets.js → displayCurrencies); hidden when there is only one. The choice is stored in localStorage
   ('petpals:currency'). */
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { CURRENCIES } from '../lib/utils.js';
import Icon from './Icon.jsx';

export default function CurrencySwitcher({ className = '' }) {
  const { t, locale, currency, setCurrency, currencies, rates } = useI18n();
  const n = (v, d) => new Intl.NumberFormat(locale, { maximumFractionDigits: d }).format(v);
  const when = rates.ts ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(rates.ts) : '';
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const btnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (currencies.length < 2) return null; // nothing to choose
  return (
    <div ref={ref} className={`lang cur${open ? ' is-open' : ''} ${className}`.trim()}>
      <button ref={btnRef} type="button" className="lang__btn" aria-haspopup="true" aria-expanded={open}
        aria-label={`${t('cur.label')}: ${t('cur.' + currency)}`} title={t('cur.label')} onClick={() => setOpen((o) => !o)}>
        <span className="cur__sym" aria-hidden="true">{CURRENCIES[currency].symbol}</span><span className="lang__code">{currency}</span><Icon name="chevron-down" size="xs" className="lang__chev" />
      </button>
      <div className="lang__menu" role="menu">
        {currencies.map((c) => (
          <button key={c} type="button" className="lang__opt" role="menuitemradio" aria-checked={c === currency}
            onClick={() => { setCurrency(c); setOpen(false); btnRef.current?.focus(); }}>
            <span>{CURRENCIES[c].symbol} {t('cur.' + c)}</span><small>{c}</small>
          </button>
        ))}
        {/* Current world rate used for conversions */}
        <p className="cur__rate">
          <b>1 € = {n(rates.rates.USD, 3)} $ · {n(rates.rates.UAH, 2)} ₴</b>
          <small>{rates.live ? t('cur.updated', { when }) : t('cur.fallback')}</small>
        </p>
      </div>
    </div>
  );
}
