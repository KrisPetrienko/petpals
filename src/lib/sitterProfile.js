/* PetPals — a sitter's public listing ("My listing" in the provider cabinet), saved per account under
   userKey(id, 'services'). One place that knows its shape, so the cabinet, the directory (lib/pros.js), the owner's
   job offer (InviteModal) and the profile on the home page read it the same way.

   settings = {
     services: {
       walking / sitting: { on, o30, o60, price (30 min), p60 (60 min), cur }   ← walks and home visits come in 30 / 60 min
       boarding:          { on, price (per night), cur }
       vetVisit / taxi:   { on, price, cur }                                     ← fixed price per visit / trip
     },
     priceCur,                      the currency prices are typed in (the market's, lib/markets.js)
     extra: { on, v },              surcharge for every further pet (in priceCur)
     pets: ['dog', 'cat', …],       species taken; sizes: ['S', 'M', 'L'] dog sizes taken (L = large and giant)
     skills: ['pills', …],          what they can do
     years,                         years of experience (null = not said)
     about,                         free text
     home: { type, flags: [], photos: [] }   only shown with boarding
     radius,                        km — the "For me" filter of the job board (not shown in the listing any more)
   }
   Older saves (one price + a free unit: per walk / visit / hour / day / trip, with a length) are converted on read. */

export const TIMED = ['walking', 'sitting'];
export const DURS = [30, 60];
export const PETS = ['dog', 'cat', 'bird', 'other'];
export const SIZES = ['S', 'M', 'L'];
export const SKILLS = ['pills', 'puppy', 'senior'];
export const HOME_TYPES = ['flat', 'house', 'row'];
export const HOME_FLAGS = ['yard', 'nosmoke', 'ownPets', 'kids'];
/* Languages offered as chips: written in their own language, so they need no translation */
export const LANGS = ['Suomi', 'Svenska', 'English', 'Русский', 'Українська', 'Eesti'];
export const MAX_PHOTOS = 4;
/* 60 min suggested from the 30-min price when a sitter ticks it for the first time */
export const suggest60 = (p30) => Math.max(1, Math.round((Number(p30) || 0) * 1.5));

/** One service, in the current shape */
export function normSvc(k, v) {
  if (!v) return v;
  const base = { on: !!v.on, ...(v.cur ? { cur: v.cur } : {}) };
  if (TIMED.includes(k)) {
    if ('o30' in v || 'o60' in v) {
      const o30 = !!v.o30, o60 = !!v.o60 || !v.o30; // at least one length
      const price = Number(v.price) || 0;
      return { ...base, o30, o60, price, p60: Number(v.p60) || suggest60(price) };
    }
    // old shape: one price for a walk / visit of `min` minutes, or per hour / day
    const p = Number(v.price) || 0;
    const long = ['hr', 'day'].includes(v.unit) || (Number(v.min) || 60) >= 60;
    return long
      ? { ...base, o30: false, o60: true, price: Math.max(1, Math.round(p / 1.5)), p60: p }
      : { ...base, o30: true, o60: false, price: p, p60: suggest60(p) };
  }
  return { ...base, price: Number(v.price) || 0 };
}

/** The whole listing, in the current shape (missing parts get their defaults) */
export function normSettings(st = {}) {
  const services = Object.fromEntries(Object.entries(st.services || {}).map(([k, v]) => [k, normSvc(k, v)]));
  const home = st.home || {};
  return {
    ...st,
    services,
    pets: Array.isArray(st.pets) && st.pets.length ? st.pets : PETS,
    sizes: Array.isArray(st.sizes) ? st.sizes.filter((s) => SIZES.includes(s)) : [...SIZES],
    skills: Array.isArray(st.skills) ? st.skills : [],
    years: st.years == null || st.years === '' ? null : Math.max(0, Number(st.years) || 0),
    about: st.about || '',
    extra: { on: !!st.extra?.on, v: Number(st.extra?.v) || 10 },
    home: { type: HOME_TYPES.includes(home.type) ? home.type : 'flat', flags: Array.isArray(home.flags) ? home.flags : [], photos: Array.isArray(home.photos) ? home.photos : [] },
  };
}

/** Offered lengths of a timed service: [[30, price], [60, price]] (only the ticked ones) */
export const durPrices = (v) => [v.o30 && [30, v.price], v.o60 && [60, v.p60]].filter(Boolean);

/** Dog size class of a pet (from its weight); a giant dog counts as large */
export function sizeOfPet(p) {
  const w = Number(p?.weight);
  if (!w) return 'M';
  return w < 10 ? 'S' : w < 25 ? 'M' : 'L';
}

/** Languages: the profile keeps them as one line ("Suomi, English") → list, and back */
export const parseLangList = (s) => String(s || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean);
export const joinLangs = (list) => list.join(', ');
