/* PetPals — places on the map: addresses → coordinates, distances, "where am I".
   Geocoding uses OpenStreetMap's free Nominatim service (only the address text is sent), one request per second
   as its usage policy asks, cached in localStorage (`petpals:geo`) so every address is looked up once.
   The demo accounts' addresses are built in (PRESET), so the demo works offline too.
   No backend yet: providers' coordinates are saved in their account (profile.geo) in this browser. */
import { ls } from './utils.js';

const CACHE = 'petpals:geo';
const MISS_TTL = 6 * 3600e3; // an address not found is looked up again after 6 hours (or when it is edited)
const norm = (q) => String(q || '').toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();

/* Built-in coordinates: the demo accounts' addresses (Vantaa, Finland) and the default search place */
const PRESET = {
  vantaa: [60.2930, 25.0437],
  'kielotie 7': [60.2897, 25.0362],
  'asematie 3': [60.2930, 25.0420],
  'lummetie 2': [60.2951, 25.0437],
  'ratatie 11': [60.2919, 25.0433],
  'tikkurilantie 10': [60.2902, 25.0725],
  'tikkurilantie 44': [60.2891, 25.0371],
  'peltolantie 2': [60.2933, 25.0313],
  'vernissakatu 1': [60.2908, 25.0461],
  'valkoisenlähteentie 51': [60.2995, 25.0518],
};

const readCache = () => { const c = ls.get(CACHE, {}); return c && typeof c === 'object' ? c : {}; };
const toGeo = (v) => (Array.isArray(v) ? { lat: v[0], lng: v[1] } : v && typeof v.lat === 'number' ? v : null);

/** The query for a profile's address: "street, zip city, country" */
export const addressOf = (p = {}) => [p.addr, [p.zip, p.city].filter(Boolean).join(' '), p.country].map((s) => String(s || '').trim()).filter(Boolean).join(', ');

/** Coordinates we already know for a query (built-in or looked up before), without asking the network */
export function knownGeo(q) {
  const n = norm(q);
  if (!n) return null;
  const c = readCache()[n];
  if (c && typeof c.lat === 'number') return toGeo(c);
  // looked up, nothing found: don't ask again for a while (an old `null` entry or an expired miss → ask again)
  if (c && c.miss && Date.now() - c.miss < MISS_TTL) return null;
  if (PRESET[n]) return { ...toGeo(PRESET[n]), precision: n === 'vantaa' ? 'area' : 'house' };
  // the demo streets are in Vantaa: "Kielotie 7, 01300 Vantaa, FI", "Tikkurilantie 44 B 12, …" (the same street elsewhere is looked up)
  const street = /\bvantaa\b/.test(n) && Object.keys(PRESET).find((k) => k !== 'vantaa' && n.startsWith(k + ' '));
  return street ? { ...toGeo(PRESET[street]), precision: 'house' } : undefined; // undefined = unknown yet
}

/* Nominatim: one request at a time, ≥1.1 s apart */
let queue = Promise.resolve();
let last = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* From exact to rough: "Tikkurilantie 10 A 5, 01300 Vantaa, FI" → "Tikkurilantie 10, 01300 Vantaa, FI"
   → "01300 Vantaa, FI" → "FI" is not tried (a whole country is no place) */
function candidates(q) {
  const parts = String(q).split(',').map((s) => s.trim()).filter(Boolean);
  const out = [parts.join(', ')];
  const street = parts[0]?.match(/^(.*?\d+)\b/)?.[1]; // the street + house number, without staircase / flat
  if (street && street !== parts[0]) out.push([street, ...parts.slice(1)].join(', '));
  for (let i = 1; i < parts.length; i++) if (parts.slice(i).join(' ').replace(/[^\p{L}]/gu, '').length > 2) out.push(parts.slice(i).join(', '));
  return [...new Set(out)].filter((s) => !/^[A-Z]{2}$/.test(s));
}

/** One Nominatim request: { lat, lng }, null (nothing found) or throws (offline / service error) */
async function lookup(q) {
  await wait(Math.max(0, last + 1100 - Date.now()));
  last = Date.now();
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('geocoder ' + res.status);
  const [hit] = await res.json();
  return hit ? { lat: +hit.lat, lng: +hit.lon } : null;
}

/** Address / place → { lat, lng, precision } or null (not found / offline). An address the map doesn't know exactly
    falls back to its street without the flat, then its postcode / city (precision 'area': approximate, the user is
    asked to set the pin on the map) */
export function geocode(q) {
  const known = knownGeo(q);
  if (known !== undefined) return Promise.resolve(known);
  const n = norm(q);
  const job = queue.then(async () => {
    const again = knownGeo(q); // another call may have looked it up meanwhile
    if (again !== undefined) return again;
    try {
      for (const c of candidates(q)) {
        const found = knownGeo(c) || await lookup(c);
        if (!found) continue;
        // a house number in the part that was found = the building; else only the postcode / town
        const precision = /^\D*\p{L}\D*\d/u.test(c.split(',')[0]) ? 'house' : 'area'; // "Kielotie 7" yes, "01300 Vantaa" no
        const geo = { lat: found.lat, lng: found.lng, precision };
        ls.set(CACHE, { ...readCache(), [n]: geo });
        return geo;
      }
      ls.set(CACHE, { ...readCache(), [n]: { miss: Date.now() } });
      return null;
    } catch (_) { return null; } // offline / service error: not cached, so it is retried later
  });
  queue = job.catch(() => null);
  return job;
}

/** A profile's coordinates: saved with the profile, else from its address if we know it (no network) */
export function profileGeo(p = {}) {
  const a = addressOf(p);
  const g = toGeo(p.geo);
  if (g && (!p.geoOf || p.geoOf === a)) return g; // saved for this address (an edited address is looked up again)
  return (a && knownGeo(a)) || null;
}

/** Distance in km between two points */
export function distKm(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Offset of b from a in km: { x: east, y: north } */
export function offsetKm(a, b) {
  const rad = Math.PI / 180;
  return { x: (b.lng - a.lng) * 111.32 * Math.cos(a.lat * rad), y: (b.lat - a.lat) * 110.57 };
}

/** The browser's position → { lat, lng } (rejects if refused / unavailable) */
export const myPosition = () => new Promise((resolve, reject) => {
  if (!navigator.geolocation) { reject(new Error('no geolocation')); return; }
  navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), reject, { timeout: 8000 });
});

/* ---------- Exact addresses: suggestions while typing, the browser's position, privacy ----------
   Suggestions come from Photon (komoot's OpenStreetMap search, made for type-ahead; Nominatim's policy forbids it).
   A picked suggestion carries its coordinates, so nothing is guessed later. Each address keeps how exact it is:
     'house' — found to the building   'pin' — the user moved the map to their door   'gps' — the device's position
     'street' — only the street        'area' — only the postcode / town                 (none) — not on the map yet */
export const EXACT = ['house', 'pin', 'gps'];
export const isExact = (p) => EXACT.includes(p);

/** "Tikkurilantie 44 B 12" → { addr: 'Tikkurilantie 44', unit: 'B 12' } (staircase / flat are not part of the map address) */
export function splitUnit(addr = '') {
  const m = String(addr).trim().match(/^(\D*?\d+[a-z]?)(?:\s*,?\s+)((?:[a-z]{1,3}\.?\s*)?\d+.*|[a-z](?:\s.*)?)$/i);
  return m ? { addr: m[1].trim(), unit: m[2].trim() } : { addr: String(addr).trim(), unit: '' };
}

const PHOTON = 'https://photon.komoot.io';
const placeOf = (f) => {
  const p = f.properties || {};
  const [lng, lat] = f.geometry?.coordinates || [];
  const street = p.street || (p.type === 'street' ? p.name : '');
  const house = p.housenumber || '';
  const addr = [street, house].filter(Boolean).join(' ') || p.name || '';
  const city = p.city || p.town || p.village || p.locality || p.county || '';
  return {
    addr, zip: p.postcode || '', city, country: p.countrycode || '', district: p.district || p.locality || '',
    geo: { lat, lng }, precision: house ? 'house' : street ? 'street' : 'area',
    label: addr, sub: [p.postcode, city, p.district && p.district !== city ? p.district : ''].filter(Boolean).join(' '),
  };
};

/* Nominatim's answer in the same shape (the fallback when Photon is busy / down) */
const placeOfOsm = (h) => {
  const a = h.address || {};
  const street = a.road || a.pedestrian || a.footway || '';
  const house = a.house_number || '';
  const city = a.city || a.town || a.village || a.municipality || '';
  const district = a.suburb || a.city_district || a.neighbourhood || '';
  const addr = [street, house].filter(Boolean).join(' ') || h.name || '';
  return {
    addr, zip: a.postcode || '', city, country: String(a.country_code || '').toUpperCase(), district,
    geo: { lat: +h.lat, lng: +h.lon }, precision: house ? 'house' : street ? 'street' : 'area',
    label: addr, sub: [a.postcode, city, district && district !== city ? district : ''].filter(Boolean).join(' '),
  };
};

const timeout = (signal, ms) => (AbortSignal.any && AbortSignal.timeout ? AbortSignal.any([signal, AbortSignal.timeout(ms)].filter(Boolean)) : signal);
const uniq = (list, country) => {
  const seen = new Set();
  return list
    .filter((x) => x.addr && Number.isFinite(x.geo.lat) && (!country || x.country === country))
    .filter((x) => { const k = norm(`${x.addr} ${x.zip} ${x.city}`); if (seen.has(k)) return false; seen.add(k); return true; }) // a shop and a café in the same house = one address
    .slice(0, 6);
};

/* Digitransit (Finland's official address data, key in .env.local: VITE_DIGITRANSIT_KEY). Finland only.
   The key goes as a URL parameter: a custom header would need a CORS preflight */
const DT_KEY = import.meta.env?.VITE_DIGITRANSIT_KEY || '';
const DT = 'https://api.digitransit.fi/geocoding/v1';
const useDT = (country) => !!DT_KEY && (!country || country === 'FI');
const placeOfDt = (f) => {
  const p = f.properties || {};
  const [lng, lat] = f.geometry?.coordinates || [];
  const house = p.housenumber || '';
  const street = p.street || (p.layer === 'street' ? p.name : '');
  const addr = [street, house].filter(Boolean).join(' ') || p.name || '';
  const city = p.locality || p.localadmin || '';
  const district = p.neighbourhood || '';
  return {
    addr, zip: p.postalcode || '', city, country: 'FI', district,
    geo: { lat, lng }, precision: house ? 'house' : street ? 'street' : 'area',
    label: addr, sub: [p.postalcode, city, district && district !== city ? district : ''].filter(Boolean).join(' '),
  };
};
async function dtFetch(path, params, signal) {
  const u = new URL(DT + path);
  Object.entries({ ...params, lang: 'fi', 'digitransit-subscription-key': DT_KEY }).forEach(([k, v]) => u.searchParams.set(k, v));
  const res = await fetch(u, { signal: timeout(signal, 4000) });
  if (!res.ok) throw new Error('digitransit ' + res.status);
  return (await res.json()).features || [];
}

/** Addresses matching what is typed, nearest first around `near`, only in `country` (ISO code) if given.
    Finland: Digitransit; elsewhere / no answer: Photon; if that doesn't answer in 4 s, one Nominatim search */
export async function searchAddress(q, { near, country, city, signal } = {}) {
  const text = String(q || '').trim();
  if (text.length < 3) return [];
  if (useDT(country)) {
    try {
      const params = { text, size: '10', layers: 'address,street,neighbourhood,locality' };
      if (near?.lat != null) { params['focus.point.lat'] = near.lat.toFixed(4); params['focus.point.lon'] = near.lng.toFixed(4); }
      const found = (await dtFetch('/autocomplete', params, signal)).map(placeOfDt);
      // exactly what was typed comes first, the nearest of those first ("Mannerheimintie 1" in Helsinki before Hamina)
      const same = (x) => norm(x.addr) === norm(text.split(',')[0]);
      const far = (x) => (near?.lat != null && x.geo.lat != null ? distKm(near, x.geo) : 0);
      return uniq(found.map((x, i) => ({ x, i })).sort((a, b) => (same(b.x) - same(a.x)) || (same(a.x) && same(b.x) ? far(a.x) - far(b.x) : a.i - b.i)).map((o) => o.x), country);
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  // Photon / Nominatim: the profile's town helps them (Digitransit has the focus point instead, a town there would exclude
  // streets of the next town), unless a town is typed after a comma
  const full = city && !text.includes(',') ? `${text}, ${city}` : text;
  try {
    const u = new URL(PHOTON + '/api/');
    u.searchParams.set('q', full);
    u.searchParams.set('limit', '12');
    u.searchParams.set('lang', 'default');
    ['house', 'street', 'city', 'district', 'locality'].forEach((l) => u.searchParams.append('layer', l));
    if (near?.lat != null) { u.searchParams.set('lat', near.lat.toFixed(4)); u.searchParams.set('lon', near.lng.toFixed(4)); }
    const res = await fetch(u, { signal: timeout(signal, 4000) });
    if (!res.ok) throw new Error('photon ' + res.status);
    return uniq(((await res.json()).features || []).map(placeOf), country);
  } catch (e) {
    if (signal?.aborted) throw e;
  }
  // fallback: Nominatim, one request per second (shared queue with geocode)
  const job = queue.then(async () => {
    await wait(Math.max(0, last + 1100 - Date.now()));
    if (signal?.aborted) return [];
    last = Date.now();
    const u = new URL('https://nominatim.openstreetmap.org/search');
    u.searchParams.set('format', 'jsonv2');
    u.searchParams.set('addressdetails', '1');
    u.searchParams.set('limit', '8');
    u.searchParams.set('q', full);
    if (country) u.searchParams.set('countrycodes', country.toLowerCase());
    // town names as the country writes them (Vantaa, not Вантаа), so they match the profile's town list
    u.searchParams.set('accept-language', { FI: 'fi', SE: 'sv', EE: 'et', DE: 'de', FR: 'fr', ES: 'es', IT: 'it', PL: 'pl', UA: 'uk', CZ: 'cs' }[country] || 'en');
    if (near?.lat != null) u.searchParams.set('viewbox', [near.lng - 0.6, near.lat + 0.3, near.lng + 0.6, near.lat - 0.3].map((v) => v.toFixed(3)).join(','));
    const res = await fetch(u, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('nominatim ' + res.status);
    return uniq((await res.json()).map(placeOfOsm), country);
  });
  queue = job.catch(() => null);
  return job;
}

/** The nearest address to a point (for "my location") or null; throws when no service answers */
export async function reverseAddress(geo) {
  if (DT_KEY) {
    const [f] = await dtFetch('/reverse', { 'point.lat': geo.lat, 'point.lon': geo.lng, size: '1', layers: 'address' }).catch(() => []);
    if (f) return placeOfDt(f); // nothing found (abroad) → the services below
  }
  const res = await fetch(`${PHOTON}/reverse?lat=${geo.lat}&lon=${geo.lng}&lang=default`, { signal: timeout(null, 4000) }).catch(() => null);
  if (res?.ok) { const [f] = (await res.json()).features || []; if (f) return placeOf(f); }
  const job = queue.then(async () => {
    await wait(Math.max(0, last + 1100 - Date.now()));
    last = Date.now();
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&accept-language=fi,sv,en&lat=${geo.lat}&lon=${geo.lng}`, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('nominatim ' + r.status);
    const h = await r.json();
    return h && h.lat ? placeOfOsm(h) : null;
  });
  queue = job.catch(() => null);
  return job;
}

/** Remember coordinates for an address (picked from the list / set on the map), so every page finds it without asking */
export function rememberGeo(q, geo) {
  const n = norm(q);
  if (n && geo) ls.set(CACHE, { ...readCache(), [n]: { lat: geo.lat, lng: geo.lng, precision: geo.precision } });
}

/** Privacy: someone's home shown to strangers — snapped to a ~300 m grid (the area and the distance stay right) */
export const fuzzGeo = (g) => (g ? { lat: +(Math.round(g.lat / 0.003) * 0.003).toFixed(4), lng: +(Math.round(g.lng / 0.006) * 0.006).toFixed(4) } : null);

/** Route in the phone's maps app: to the exact point when we have it, else to the address text */
export const routeUrl = (address, geo) => (geo?.lat != null
  ? `https://www.google.com/maps/dir/?api=1&destination=${geo.lat},${geo.lng}`
  : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address || '')}`);

/** A saved profile / form split for the picker: the flat moved out of the street ("Kielotie 7 B 12" → "Kielotie 7" + "B 12") */
export const withUnit = (p = {}) => (p.unit != null ? p : { ...p, ...splitUnit(p.addr || '') });

/** Put a profile's address on the map when it is saved: the point picked / pinned in the form is kept as is,
    a typed address is looked up. → { geo, geoOf, precision } or null (not found / offline) */
export async function placeOnMap(p) {
  const where = addressOf(p);
  if (!where) return null;
  if (p.geo?.lat != null) {
    const geo = { lat: p.geo.lat, lng: p.geo.lng };
    rememberGeo(where, { ...geo, precision: p.precision });
    return { geo, geoOf: where, precision: p.precision || null };
  }
  const g = await geocode(where);
  return g ? { geo: { lat: g.lat, lng: g.lng }, geoOf: where, precision: g.precision || null } : null;
}

/** A profile as the address form starts it: the flat apart, and the point we already know for the address */
export function formPlace(p = {}) {
  const g = profileGeo(p);
  return { ...withUnit(p), geo: g ? { lat: g.lat, lng: g.lng } : null, precision: (g && (p.precision || g.precision)) || null };
}
