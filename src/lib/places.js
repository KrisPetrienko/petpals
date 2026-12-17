/* Countries, their settlements and spoken languages for the profile.
   Settlements come from the free countriesnow.space API (only the country name is sent), cached 30 days
   in localStorage (`petpals:cities:<ISO>`); offline a short built-in list of big cities is used. */
import { useEffect, useState } from 'react';
import { ls } from './utils.js';

/* ISO code → country name the API expects */
export const COUNTRIES = {
  FI: 'Finland', UA: 'Ukraine', US: 'United States', PL: 'Poland', EE: 'Estonia', SE: 'Sweden',
  DE: 'Germany', GB: 'United Kingdom', ES: 'Spain', IT: 'Italy', FR: 'France', CZ: 'Czech Republic',
};
const FALLBACK = {
  FI: ['Helsinki', 'Espoo', 'Tampere', 'Vantaa', 'Oulu', 'Turku', 'Jyväskylä', 'Lahti', 'Kuopio', 'Pori', 'Kouvola', 'Joensuu', 'Lappeenranta', 'Hämeenlinna', 'Vaasa', 'Seinäjoki', 'Rovaniemi', 'Mikkeli', 'Kotka', 'Salo', 'Porvoo', 'Kerava'],
  UA: ['Kyiv', 'Kharkiv', 'Odesa', 'Dnipro', 'Donetsk', 'Zaporizhzhia', 'Lviv', 'Kryvyi Rih', 'Mykolaiv', 'Vinnytsia', 'Poltava', 'Chernihiv', 'Cherkasy', 'Khmelnytskyi', 'Zhytomyr', 'Sumy', 'Rivne', 'Ivano-Frankivsk', 'Ternopil', 'Lutsk', 'Uzhhorod', 'Chernivtsi', 'Kherson', 'Bila Tserkva'],
  US: ['New York', 'Brooklyn', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix', 'Philadelphia', 'San Antonio', 'San Diego', 'Dallas', 'San Jose', 'Austin', 'Seattle', 'Boston', 'Miami', 'Denver', 'Portland', 'Atlanta'],
  PL: ['Warsaw', 'Kraków', 'Łódź', 'Wrocław', 'Poznań', 'Gdańsk', 'Szczecin', 'Bydgoszcz', 'Lublin', 'Katowice'],
  EE: ['Tallinn', 'Tartu', 'Narva', 'Pärnu', 'Kohtla-Järve', 'Viljandi', 'Rakvere', 'Maardu'],
  SE: ['Stockholm', 'Gothenburg', 'Malmö', 'Uppsala', 'Västerås', 'Örebro', 'Linköping', 'Helsingborg'],
  DE: ['Berlin', 'Hamburg', 'Munich', 'Cologne', 'Frankfurt', 'Stuttgart', 'Düsseldorf', 'Leipzig', 'Dresden'],
  GB: ['London', 'Birmingham', 'Manchester', 'Leeds', 'Glasgow', 'Liverpool', 'Edinburgh', 'Bristol'],
  ES: ['Madrid', 'Barcelona', 'Valencia', 'Seville', 'Zaragoza', 'Málaga', 'Bilbao', 'Alicante'],
  IT: ['Rome', 'Milan', 'Naples', 'Turin', 'Palermo', 'Genoa', 'Bologna', 'Florence'],
  FR: ['Paris', 'Marseille', 'Lyon', 'Toulouse', 'Nice', 'Nantes', 'Strasbourg', 'Bordeaux'],
  CZ: ['Prague', 'Brno', 'Ostrava', 'Plzeň', 'Liberec', 'Olomouc'],
};
const TTL = 30 * 24 * 3600e3;
const memo = {};

async function fetchCities(iso) {
  const cached = ls.get('petpals:cities:' + iso, null);
  if (cached && Date.now() - cached.ts < TTL && cached.list?.length) return { list: cached.list, live: true };
  const res = await fetch(`https://countriesnow.space/api/v0.1/countries/cities/q?country=${encodeURIComponent(COUNTRIES[iso])}`);
  const j = await res.json();
  if (j.error || !Array.isArray(j.data) || !j.data.length) throw new Error('no cities');
  const list = [...new Set([...j.data, ...(FALLBACK[iso] || [])].map((s) => String(s).trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  ls.set('petpals:cities:' + iso, { ts: Date.now(), list });
  return { list, live: true };
}

/** Settlements of a country: { cities, loading, live } */
export function useCities(iso) {
  const fallback = () => ({ cities: [...(FALLBACK[iso] || [])].sort((a, b) => a.localeCompare(b)), loading: false, live: false });
  const [st, setSt] = useState(() => (memo[iso] ? { cities: memo[iso], loading: false, live: true } : { ...fallback(), loading: !!COUNTRIES[iso] }));
  useEffect(() => {
    if (!COUNTRIES[iso]) { setSt(fallback()); return undefined; }
    if (memo[iso]) { setSt({ cities: memo[iso], loading: false, live: true }); return undefined; }
    let alive = true;
    setSt({ ...fallback(), loading: true });
    fetchCities(iso)
      .then(({ list }) => { memo[iso] = list; if (alive) setSt({ cities: list, loading: false, live: true }); })
      .catch(() => { if (alive) setSt(fallback()); });
    return () => { alive = false; };
  }, [iso]); // eslint-disable-line react-hooks/exhaustive-deps
  return st;
}

const cap = (s) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);
export const langName = (code, locale) => { try { return cap(new Intl.DisplayNames([locale], { type: 'language' }).of(code)); } catch (_) { return code; } };
export const countryName = (iso, locale) => { try { return new Intl.DisplayNames([locale], { type: 'region' }).of(iso); } catch (_) { return COUNTRIES[iso] || iso; } };

/** Old profiles had "Brooklyn, NY" without a country → { country, city } (country '' = not known) */
export const parsePlace = (profile = {}) => {
  if (profile.country) return { country: profile.country, city: profile.city || '' };
  const raw = String(profile.city || '').trim();
  const city = raw.replace(/,\s*[A-Z]{2}$/, '').trim();
  return { country: city !== raw ? 'US' : '', city }; // "City, ST" is a US address
};

/** "Helsinki, Finland" (country name in the UI language) from a profile; '' if no city */
export const placeLabel = (profile, locale) => {
  const { city, country } = parsePlace(profile);
  return city ? [city, country && countryName(country, locale)].filter(Boolean).join(', ') : '';
};
