/* PetPals — i18n: locale dictionaries + React context.
   const { t, lang, setLang, locale } = useI18n();
   t('key', { var: 'value' }) replaces {var} placeholders; missing keys fall back to English. */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CURRENCIES, ratesInfo, setCurrency, setRates } from '../lib/utils.js';
import { marketOf } from '../lib/markets.js';
import en from './locales/en.js';
import fi from './locales/fi.js';
import ru from './locales/ru.js';
import uk from './locales/uk.js';
import sv from './locales/sv.js';
import dashEn from './locales/dash-en.js';
import dashFi from './locales/dash-fi.js';
import dashRu from './locales/dash-ru.js';
import dashUk from './locales/dash-uk.js';
import dashSv from './locales/dash-sv.js';
import proEn from './locales/pro-en.js';
import proFi from './locales/pro-fi.js';
import proRu from './locales/pro-ru.js';
import proUk from './locales/pro-uk.js';
import proSv from './locales/pro-sv.js';
import grEn from './locales/gr-en.js';
import grFi from './locales/gr-fi.js';
import grRu from './locales/gr-ru.js';
import grUk from './locales/gr-uk.js';
import grSv from './locales/gr-sv.js';
import trEn from './locales/tr-en.js';
import trFi from './locales/tr-fi.js';
import trRu from './locales/tr-ru.js';
import trUk from './locales/tr-uk.js';
import trSv from './locales/tr-sv.js';
import addr from './locales/addr.js';
import ref from './locales/ref.js';
import anketa from './locales/anketa.js';
import cab from './locales/cab.js';
import salon from './locales/salon.js';
import vet from './locales/vet.js';
import ask from './locales/ask.js';
import demo from './locales/demo.js';

const locales = {
  en: { ...en, ...dashEn, ...proEn, ...grEn, ...trEn, ...addr.en, ...ref.en, ...anketa.en, ...cab.en, ...salon.en, ...vet.en, ...ask.en, ...demo.en },
  fi: { ...fi, ...dashFi, ...proFi, ...grFi, ...trFi, ...addr.fi, ...ref.fi, ...anketa.fi, ...cab.fi, ...salon.fi, ...vet.fi, ...ask.fi, ...demo.fi },
  sv: { ...sv, ...dashSv, ...proSv, ...grSv, ...trSv, ...addr.sv, ...ref.sv, ...anketa.sv, ...cab.sv, ...salon.sv, ...vet.sv, ...ask.sv, ...demo.sv },
  ru: { ...ru, ...dashRu, ...proRu, ...grRu, ...trRu, ...addr.ru, ...ref.ru, ...anketa.ru, ...cab.ru, ...salon.ru, ...vet.ru, ...ask.ru, ...demo.ru },
  uk: { ...uk, ...dashUk, ...proUk, ...grUk, ...trUk, ...addr.uk, ...ref.uk, ...anketa.uk, ...cab.uk, ...salon.uk, ...vet.uk, ...ask.uk, ...demo.uk },
};

export const LANGS = [
  { code: 'en', name: 'English', short: 'EN', intl: 'en-US' },
  { code: 'fi', name: 'Suomi', short: 'FI', intl: 'fi-FI' },
  { code: 'sv', name: 'Svenska', short: 'SV', intl: 'sv-FI' },
  { code: 'ru', name: 'Русский', short: 'RU', intl: 'ru-RU' },
  { code: 'uk', name: 'Українська', short: 'UA', intl: 'uk-UA' },
];
const STORAGE_KEY = 'petpals:lang';

function detect() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && locales[saved]) return saved;
  } catch (_) { /* storage unavailable */ }
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
  for (const pref of prefs) {
    const code = String(pref).slice(0, 2).toLowerCase();
    if (locales[code]) return code;
  }
  return 'en';
}

const I18nContext = createContext(null);

const CUR_KEY = 'petpals:currency';
/* Currencies offered in the top bar: the market's display currencies (one market for now — lib/markets.js).
   A saved choice that is no longer offered (e.g. UAH while it's hidden) falls back to the first one. */
const SHOWN_CURRENCIES = marketOf().displayCurrencies.filter((c) => CURRENCIES[c]);
const readCurrency = () => { try { const c = localStorage.getItem(CUR_KEY); return SHOWN_CURRENCIES.includes(c) ? c : SHOWN_CURRENCIES[0]; } catch (_) { return SHOWN_CURRENCIES[0]; } };
/* Exchange rates are needed only when prices can be shown in another currency */
const NEEDS_RATES = SHOWN_CURRENCIES.some((c) => c !== 'EUR');

/* World exchange rates (EUR base) from a free public API, cached for a few hours; built-in fallback when offline */
const RATES_KEY = 'petpals:rates';
const RATES_URL = 'https://open.er-api.com/v6/latest/EUR';
const RATES_TTL = 6 * 3600e3;
const readCachedRates = () => { try { const r = JSON.parse(localStorage.getItem(RATES_KEY)); return r?.rates?.USD && r?.rates?.UAH ? r : null; } catch (_) { return null; } };
const cachedAtStart = readCachedRates();
if (cachedAtStart) setRates(cachedAtStart.rates, { ts: cachedAtStart.ts, live: true });

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(detect);
  // Display currency (EUR by default). Set synchronously so every formatter rendered below uses it.
  const [currency, setCurrencyState] = useState(readCurrency);
  setCurrency(currency);
  const [ratesVersion, setRatesVersion] = useState(0);

  useEffect(() => {
    if (!NEEDS_RATES) return undefined;
    const cached = readCachedRates();
    if (cached && Date.now() - cached.fetchedAt < RATES_TTL) return undefined;
    let cancelled = false;
    fetch(RATES_URL)
      .then((r) => r.json())
      .then((j) => {
        if (cancelled || j?.result !== 'success' || !j.rates?.USD || !j.rates?.UAH) return;
        const entry = { rates: { USD: j.rates.USD, UAH: j.rates.UAH }, ts: (j.time_last_update_unix || Date.now() / 1000) * 1000, fetchedAt: Date.now() };
        try { localStorage.setItem(RATES_KEY, JSON.stringify(entry)); } catch (_) { /* storage unavailable */ }
        setRates(entry.rates, { ts: entry.ts, live: true });
        setRatesVersion((v) => v + 1);
      })
      .catch(() => { /* offline: keep cached / fallback rates */ });
    return () => { cancelled = true; };
  }, []);

  // `t` changes identity with the currency and the rates too, so memoized views that format money re-render
  const t = useCallback((key, vars) => {
    // a word that changes with the number (1 запись · 2 записи · 5 записей): key.one / .few / .many / .other, picked by vars.n
    if (typeof vars?.n === 'number') {
      const pr = new Intl.PluralRules(lang).select(vars.n);
      // en / fi / sv say 'other' where ru / uk say 'many': one set of keys (.one/.few/.many) serves every language
      const form = locales[lang]?.[key + '.' + pr] ?? (pr === 'other' ? locales[lang]?.[key + '.many'] : undefined);
      if (form != null) return form.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
    }
    let s = locales[lang]?.[key];
    if (s == null) s = locales.en[key];
    if (s == null) return key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
    return s;
  }, [lang, currency, ratesVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseCurrency = useCallback((c) => {
    if (!SHOWN_CURRENCIES.includes(c)) return;
    setCurrencyState(c);
    try { localStorage.setItem(CUR_KEY, c); } catch (_) { /* storage unavailable */ }
  }, []);

  const setLang = useCallback((code) => {
    if (!locales[code]) return;
    setLangState(code);
    try { localStorage.setItem(STORAGE_KEY, code); } catch (_) { /* storage unavailable */ }
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const value = useMemo(() => ({
    t, lang, setLang, langs: LANGS,
    locale: (LANGS.find((l) => l.code === lang) || LANGS[0]).intl,
    currency, setCurrency: chooseCurrency, currencies: SHOWN_CURRENCIES, rates: ratesInfo(), ratesVersion,
  }), [t, lang, setLang, currency, chooseCurrency, ratesVersion]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);

/** Sets document.title / meta description from translation keys (re-applied on language change). */
export function useMeta(titleKey, descKey) {
  const { t } = useI18n();
  useEffect(() => {
    document.title = t(titleKey);
    if (descKey) document.querySelector('meta[name="description"]')?.setAttribute('content', t(descKey));
  }, [t, titleKey, descKey]);
}
