import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import Icon from './Icon.jsx';

export default function LangSwitcher({ className = '' }) {
  const { t, lang, setLang, langs } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const btnRef = useRef(null);
  const current = langs.find((l) => l.code === lang) || langs[0];

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} className={`lang${open ? ' is-open' : ''} ${className}`.trim()}>
      <button ref={btnRef} type="button" className="lang__btn" aria-haspopup="true" aria-expanded={open}
        aria-label={`${t('lang.label')}: ${current.name}`} onClick={() => setOpen((o) => !o)}>
        <Icon name="globe" size="sm" /><span className="lang__code">{current.short}</span><Icon name="chevron-down" size="xs" className="lang__chev" />
      </button>
      <div className="lang__menu" role="menu">
        {langs.map((l) => (
          <button key={l.code} type="button" className="lang__opt" role="menuitemradio" lang={l.code} aria-checked={l.code === lang}
            onClick={() => { setLang(l.code); setOpen(false); btnRef.current?.focus(); }}>
            <span>{l.name}</span><small>{l.short}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
