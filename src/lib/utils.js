/* Small shared helpers (formatting, dates, storage, images). */

export const unsplash = (id, w = 400) => `https://images.unsplash.com/${id}?w=${w}&q=80&auto=format&fit=crop`;

export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const toDate = (iso) => new Date(iso + 'T00:00');
export const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
/** A default time for a form: on today's date it is never earlier than now — moved up to the next step (30 min);
 *  other days, or a time still ahead, stay as they are. HH:MM in, HH:MM out. */
export const notPast = (date, time, step = 30) => {
  if (!date || date !== ymd(new Date()) || !/^\d\d:\d\d/.test(time || '')) return time;
  const now = new Date(); const cur = now.getHours() * 60 + now.getMinutes();
  const [h, m] = time.split(':').map(Number);
  if (h * 60 + m > cur) return time;
  const n = Math.min(23 * 60 + 45, Math.ceil((cur + 1) / step) * step);
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
};
/** Same for a start–end pair: the start moves up and the end keeps its length after it. */
export const notPastPair = (date, t1, t2, step = 30) => {
  const s = notPast(date, t1, step); if (s === t1) return [t1, t2];
  const len = Math.max(step, (+t2.slice(0, 2) * 60 + +t2.slice(3, 5)) - (+t1.slice(0, 2) * 60 + +t1.slice(3, 5)));
  const e = Math.min(23 * 60 + 59, +s.slice(0, 2) * 60 + +s.slice(3, 5) + len);
  return [s, String(Math.floor(e / 60)).padStart(2, '0') + ':' + String(e % 60).padStart(2, '0')];
};

/* ---------- Form checks (one place for every form) ---------- */
/** name@domain.tld: one @, no spaces, no ".." , a domain with a dot and a 2+ letter ending */
export const isEmail = (v) => /^(?!.*\.\.)[^\s@.][^\s@]*@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(String(v ?? '').trim());
/** A phone number: only digits, spaces, ( ) - and one leading +; 7–15 digits (the international maximum),
    at least 9 with a country code (+358 9 123 4567 is the shortest real Finnish one) */
export const isPhone = (v) => {
  const s = String(v ?? '').trim();
  const n = s.replace(/\D/g, '').length;
  return /^\+?[\d\s()-]+$/.test(s) && n >= (s.startsWith('+') ? 9 : 7) && n <= 15;
};
/** While typing a phone: drop letters and other symbols, keep a + only at the start */
export const phoneInput = (v) => String(v ?? '').replace(/[^\d+\s()-]/g, '').replace(/(?!^)\+/g, '');
/** Optional fields: empty is fine, anything typed must be valid */
export const optional = (check) => (v) => !String(v ?? '').trim() || check(v);
/** Finnish postal code: 5 digits */
export const isZipFI = (v) => /^\d{5}$/.test(String(v ?? '').trim());
/** A date of birth (YYYY-MM-DD from a date input): a real day, not in the future, not before 1900 */
export const isBirthDate = (v) => {
  const s = String(v ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00');
  return !Number.isNaN(d.getTime()) && ymd(d) === s && d <= new Date() && d.getFullYear() >= 1900;
};

/* ---------- Currency ----------
   Amounts are kept in EUR for maths (totals, earnings, payouts). Prices a provider types are kept exactly as typed
   together with their currency ({ amount, cur }) and turned into EUR with the current world exchange rate.
   Everything is shown in the currency the viewer picked (EUR / USD / UAH).
   Rates: live world rates (loaded by the I18nProvider, cached), with a built-in fallback when offline.
   The I18nProvider calls setCurrency() / setRates() before rendering, so all formatters below follow them. */
export const CURRENCIES = { EUR: { symbol: '€' }, USD: { symbol: '$' }, UAH: { symbol: '₴' } };
export const FALLBACK_RATES = { EUR: 1, USD: 1.08, UAH: 45 };
let RATES = { ...FALLBACK_RATES };
let RATES_INFO = { ts: null, live: false };
export const setRates = (rates, info) => { RATES = { ...RATES, ...rates, EUR: 1 }; RATES_INFO = info || RATES_INFO; };
export const ratesInfo = () => ({ ...RATES_INFO, rates: { ...RATES } });
const rate = (c) => RATES[c] || 1;

let CUR = 'EUR';
export const setCurrency = (c) => { if (CURRENCIES[c]) CUR = c; };
export const curSymbol = (c = CUR) => CURRENCIES[c]?.symbol || c;
/** Hryvnia amounts are shown in whole units; EUR / USD to the cent */
const tidy = (v, c) => (c === 'UAH' ? Math.round(v) : Math.round(v * 100) / 100);

/** amount in `from` → amount in `to` at the current rate */
export const convert = (amount, from, to) => (Number(amount) / rate(from)) * rate(to);
/** amount typed in currency `cur` → EUR */
export const toEur = (amount, cur = 'EUR') => convert(amount, cur, 'EUR');
/** A price someone typed: more than 0 and at most 5 000 € in any currency (catches a typo like an extra zero) */
export const MAX_EUR = 5000;
export const okPrice = (v, cur = 'EUR') => Number(v) > 0 && toEur(Number(v), cur) <= MAX_EUR;
/** EUR → amount in currency `cur` (tidied for display / pre-filling inputs) */
export const eurTo = (eur, cur) => tidy(convert(eur, 'EUR', cur), cur);
/* A typed price shown in the bar currency: exactly what was typed when it's the same currency,
   otherwise converted ONCE from the typed original (never from an already converted value) */
export const priceIn = (amount, from, to) => (amount === '' || amount == null ? '' : (from || 'EUR') === to ? Number(amount) : tidy(convert(amount, from || 'EUR', to), to));
/** EUR → the viewer's currency */
export const toCur = (eur) => eurTo(eur, CUR);

// narrowSymbol → "$" / "€" / "₴" in every locale (some locales would otherwise print "USD")
const fmt = (locale, v, digits, c = CUR) => new Intl.NumberFormat(locale, { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
/** EUR amount shown in the viewer's currency (cents only when there are any) */
export const money = (locale, eur) => { const v = toCur(eur); return fmt(locale, v, v % 1 ? 2 : 0); };
/** EUR amount with cents (payments, payouts) */
export const money2 = (locale, eur) => fmt(locale, convert(eur, 'EUR', CUR), CUR === 'UAH' ? 0 : 2);
/** An amount exactly as typed, in its own currency (e.g. "600 ₴") */
export const moneyAs = (locale, amount, c) => { const v = tidy(Number(amount) || 0, c); return fmt(locale, v, v % 1 ? 2 : 0, c); };
export const num = (locale, n, digits) => new Intl.NumberFormat(locale, digits == null ? { maximumFractionDigits: 1 } : { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);

/* JSON localStorage that never throws (private mode, blocked storage…) */
export const ls = {
  get(k, fallback) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fallback; } catch (_) { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* storage unavailable */ } },
  getRaw(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  setRaw(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* storage unavailable */ } },
  del(k) { try { localStorage.removeItem(k); } catch (_) { /* storage unavailable */ } },
};

/* Read picked image files as data URLs, scaled down to maxSide px (JPEG) — keeps localStorage small and lets a
   profile photo (maxSide 320) be shared with other accounts. Falls back to the original if it can't be decoded. */
const shrink = (dataUrl, maxSide) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    if (k === 1 && dataUrl.length < 400000) { resolve(dataUrl); return; }
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    resolve(c.toDataURL('image/jpeg', 0.85));
  };
  img.onerror = () => resolve(dataUrl);
  img.src = dataUrl;
});
export const readImages = (files, max, maxSide = 1280) => Promise.all(
  Array.from(files || []).filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, max))
    .map((f) => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(f); })
      .then((url) => shrink(url, maxSide))),
);

/* Restart the CSS shake on an .is-error field */
export function flagError(el) {
  if (!el) return;
  el.classList.remove('is-error');
  void el.offsetWidth;
  el.classList.add('is-error');
}

/** Full years and months since a birth date (YYYY-MM-DD), or null */
export function ageOf(birth, now = new Date()) {
  if (!birth) return null;
  const b = new Date(birth + 'T00:00');
  if (Number.isNaN(b.getTime()) || b > now) return null;
  let months = (now.getFullYear() - b.getFullYear()) * 12 + (now.getMonth() - b.getMonth());
  if (now.getDate() < b.getDate()) months -= 1;
  return { years: Math.floor(months / 12), months: months % 12 };
}
/** A birth date N years ago (pets saved with only an age get one, so their age keeps counting) */
export const birthFromAge = (years, now = new Date()) => {
  const d = new Date(now);
  d.setMonth(d.getMonth() - Math.round(Number(years) * 12));
  return ymd(d);
};

/* What animal it is, for people: "Dog", or for "other animal" the owner's own word ("Rabbit") when they gave one */
export const speciesName = (t, p) => {
  const sp = p?.species || 'other';
  const k = sp === 'other' ? String(p?.kind || '').trim() : '';
  return k ? k.charAt(0).toUpperCase() + k.slice(1) : t('pet.' + sp);
};

/* A person without a photo gets their initials in a green circle (an SVG data URL, small enough to share in chats),
   never a stock photo of someone else */
export function initialsAvatar(first, last) {
  const ini = (String(first || '').trim().charAt(0) + String(last || '').trim().charAt(0)).toUpperCase() || '?';
  const esc = ini.replace(/[&<>"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#1f3d2b"/><text x="60" y="60" dy=".35em" text-anchor="middle" font-family="DM Sans,Arial,sans-serif" font-size="48" font-weight="700" fill="#7ee2a0">${esc}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/** Does a phone number match what was typed? Only digits count (spaces, dashes, + ignored); at least 3 digits.
    Finnish local form works too: «040 612» finds +358 40 612 8820 (a leading 0 = after the country code). */
export function phoneHit(phone, q) {
  const qd = String(q || '').replace(/\D/g, '');
  if (qd.length < 3 || !phone) return false;
  const pd = String(phone).replace(/\D/g, '');
  return pd.includes(qd) || (qd.startsWith('0') && pd.includes(qd.slice(1)));
}
