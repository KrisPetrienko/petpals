/* A grooming salon's listing ("Salon listing", groomer/views/Listing.jsx) — what owners see in its profile besides
   the price list: who it grooms (species, sizes, what it is good at), where (in the salon / home visits), about,
   photos of the salon, the works gallery (before / after photos from the visit history) and how clients are
   reminded. Saved per account: petpals:u:<id>:salon. The visits come from petpals:u:<id>:clients. */
import { ls } from './utils.js';
import { userKey } from './users.js';

export const SALON_PETS = ['dog', 'cat'];
export const SALON_SIZES = ['S', 'M', 'L', 'XL'];
export const SALON_SKILLS = ['anxious', 'puppy', 'senior', 'handScissor', 'breedCuts', 'matted'];
export const SALON_PLACES = ['salon', 'mobile', 'both'];
export const MAX_SALON_PHOTOS = 6;
export const MAX_WORKS = 8;

export const defaultSalon = () => ({
  pets: [...SALON_PETS], sizes: [...SALON_SIZES], skills: [], place: 'salon', mobileKm: 10,
  years: 0, about: '', photos: [],
  showWorks: true, hiddenWorks: [], autoRemind: true, rebookWeeks: 6, remindText: '', // '' = the standard text
});

/** The saved listing, filled up with defaults (older saves miss newer fields) */
export function salonOf(id) {
  const v = ls.get(userKey(id, 'salon'), null);
  const base = defaultSalon();
  if (!v) return base;
  const s = { ...base, ...v };
  return { ...s, pets: s.pets?.length ? s.pets : base.pets, sizes: s.sizes?.length ? s.sizes : base.sizes };
}
export const saveSalon = (id, s) => ls.set(userKey(id, 'salon'), s);

/** Before / after photos from the salon's visit history, newest first: [{ key, pet, date, services, before, after }] */
export function worksOf(id, clients = ls.get(userKey(id, 'clients'), {})) {
  const out = [];
  Object.entries(clients || {}).forEach(([cid, c]) => (c.history || []).forEach((h) => {
    if (h.after) out.push({ key: `${cid}:${h.date}`, pet: c.pet, date: h.date, services: h.services || [], before: h.before || null, after: h.after });
  }));
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** The works shown in the public profile (none when the gallery is switched off) */
export const shownWorks = (s, works) => {
  if (!s.showWorks) return [];
  // the same photo twice (two visits, one shot) is shown once
  const seen = new Set();
  const id = (url) => String(url).split('?')[0]; // the same picture in another size is the same photo
  return works.filter((w) => !s.hiddenWorks.includes(w.key) && !seen.has(id(w.after)) && seen.add(id(w.after))).slice(0, MAX_WORKS);
};

/* The reminder text: the salon's own (with {pet} {date} {time} {salon}) or the standard one */
export const REMIND_VARS = ['pet', 'date', 'time', 'salon'];
export const fillRemind = (text, vars) => String(text).replace(/\{(pet|date|time|salon)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
