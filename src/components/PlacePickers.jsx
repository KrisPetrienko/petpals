/* Profile pickers: country → settlement (searchable list of that country's places),
   plus <PlaceLangs> that shows the city and spoken languages on a person's card. */
import { useId, useMemo, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider.jsx';
import { COUNTRIES, countryName, langName, useCities } from '../lib/places.js';
import Icon from './Icon.jsx';

export function CountrySelect({ value, onChange, id, error, fieldRef }) {
  const { t, locale } = useI18n();
  const opts = useMemo(() => Object.keys(COUNTRIES).map((c) => [c, countryName(c, locale)]).sort((a, b) => a[1].localeCompare(b[1], locale)), [locale]);
  return (
    <div className={`field${error ? ' is-error' : ''}`} ref={fieldRef}><Icon name="globe" /><div className="field__body">
      <label htmlFor={id}>{t('acc.country')}</label>
      <select id={id} value={value || ''} aria-invalid={error || undefined} onChange={(e) => onChange(e.target.value)}>
        {!value && <option value="" disabled>—</option>}
        {opts.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
      </select>
    </div></div>
  );
}

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Combobox: type to search the country's settlements, pick one from the list */
export function CityPicker({ country, value, onChange, error, fieldRef, id }) {
  const { t, locale } = useI18n();
  const { cities, loading } = useCities(country);
  const [q, setQ] = useState(null); // text while typing (null = show the chosen value)
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const listRef = useRef(null);
  const text = q ?? value;
  const matches = useMemo(() => {
    const n = norm(text || '');
    if (!n) return cities.slice(0, 60);
    const starts = [], has = [];
    for (const c of cities) { const x = norm(c); if (x.startsWith(n)) starts.push(c); else if (x.includes(n)) has.push(c); if (starts.length >= 60) break; }
    return [...starts, ...has].slice(0, 60);
  }, [cities, text]);

  const pick = (c) => { onChange(c); setQ(null); setOpen(false); };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(matches.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && open && matches[active]) { e.preventDefault(); pick(matches[active]); }
    else if (e.key === 'Escape') { setOpen(false); setQ(null); }
    requestAnimationFrame(() => listRef.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }));
  };
  const onBlur = () => setTimeout(() => {
    setOpen(false);
    if (q == null) return;
    // exact name typed (any case / accents) → take it from the list; otherwise keep the text, saving will ask to pick from the list
    const exact = cities.find((c) => norm(c) === norm(q));
    if (exact) pick(exact); else { onChange(q.trim()); setQ(null); }
  }, 120);

  return (
    <div className="city-pick">
      <div className={`field${error ? ' is-error' : ''}`} ref={fieldRef}><Icon name="map-pin" /><div className="field__body">
        <label htmlFor={id}>{t('acc.city')}</label>
        <input id={id} type="text" role="combobox" autoComplete="off" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined} aria-invalid={error || undefined}
          placeholder={loading ? t('acc.citiesLoading') : t('acc.cityPh', { n: cities.length.toLocaleString(locale) })}
          value={text} onFocus={() => setOpen(true)} onBlur={onBlur} onKeyDown={onKey}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }} />
      </div>{loading && <span className="city-pick__spin" aria-hidden="true" />}</div>
      {open && (
        <ul className="card card--line city-pick__list" id={listId} role="listbox" ref={listRef}>
          {matches.length ? matches.map((c, i) => (
            <li key={c} id={`${listId}-${i}`} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(c); }} onMouseEnter={() => setActive(i)}>{c}</li>
          )) : <li className="city-pick__none" aria-disabled="true">{loading ? t('acc.citiesLoading') : t('acc.cityNone', { country: countryName(country, locale) })}</li>}
        </ul>
      )}
      {error && <p className="field-err">{t('acc.cityErr')}</p>}
    </div>
  );
}

/** "📍 City, Country · Speaks …" on a person's card */
export function PlaceLangs({ city, country, langs = [], compact = false }) {
  const { t, locale } = useI18n();
  if (!city && !langs.length) return null;
  return (
    <div className={`place-langs${compact ? ' place-langs--compact' : ''}`}>
      {city && <span className="place-langs__city"><Icon name="map-pin" size="xs" /> {city}{country ? `, ${countryName(country, locale)}` : ''}</span>}
      {langs.length > 0 && (
        <span className="place-langs__langs"><Icon name="languages" size="xs" /> {t('acc.speaks')}
          {langs.map((c) => <span key={c} className="pill pill--muted">{langName(c, locale)}</span>)}
        </span>
      )}
    </div>
  );
}
