/* PetPals — directory of providers an owner can find, favourite and offer a job to directly.

   Every provider is a real account (lib/users.js): sitters / walkers / vets (provider cabinet), groomers, trainers.
   Each has a stable public slug (personal link /s/<slug>) and a short code (e.g. JAKE-825) they can give to clients
   they know in person; the owner types the code into the dashboard search.
   What a provider does comes from their own cabinet: "Services & prices" (sitter), price list (groomer),
   courses (trainer) — saved per account in this browser.
   p.offers: { [svc]: { amount (EUR), kind, min?, durs? } } — only these services can be offered to them, at these rates;
             min = length of one walk / visit / session the price is for; durs = sitters' walks / visits:
             [[30, EUR], [60, EUR]] — the lengths they offer, each with its own price
   p.pets:   species they take (null = any)
   p.geo:    { lat, lng } of their address, null until it is looked up (lib/geo.js)
   No backend yet: everything lives in this browser's localStorage. */
import { canTake, readUsers, userById, userKey, proName, PRO_ROLES } from './users.js';
import { readAccount } from './account.js';
import { initialsAvatar, ls, toEur } from './utils.js';
import { marketOf } from './markets.js';
import { liveRating } from './reviews.js';
import { addressOf, fuzzGeo, profileGeo } from './geo.js';
import { initialServices } from '../pages/provider/data.js';
import { durPrices, normSettings, TIMED } from './sitterProfile.js';
import { initialPrices } from '../pages/groomer/data.js';
import { salonOf, shownWorks, worksOf } from './salonProfile.js';
import { companyOf, validYTunnus } from './company.js';
import { initialPrograms } from '../pages/trainer/data.js';
import { clinicOf } from './vet.js';

/* Price label kinds (t('price.<kind>')) of a sitter's services */
const SITTER_KIND = { walking: 'walk', sitting: 'sitVisit', boarding: 'night', vetVisit: 'visit', taxi: 'trip' };
const r2 = (n) => Math.round(n * 100) / 100;

/** A sitter's saved listing ("My listing", lib/sitterProfile.js) */
export const sitterSettings = (id) => normSettings(ls.get(userKey(id, 'services'), null) || initialServices());

/** What a provider offers right now, from their saved cabinet settings */
function offersOf(u) {
  if (u.role === 'sitter' || u.role === 'vet') {
    const st = sitterSettings(u.id);
    const eur = (amount, v) => r2(toEur(Number(amount) || 0, v.cur || st.priceCur || marketOf().currency));
    const offers = Object.fromEntries(Object.entries(st.services).filter(([, v]) => v.on).map(([k, v]) => {
      const kind = SITTER_KIND[k] || 'sitVisit';
      if (!TIMED.includes(k)) return [k, { amount: eur(v.price, v), kind }];
      // walks / home visits: 30 and / or 60 min, each with its own price; amount + min = the shortest one offered
      const durs = durPrices(v).map(([min, p]) => [min, eur(p, v)]);
      return [k, { amount: durs[0][1], kind, min: durs[0][0], durs }];
    }));
    const extra = st.extra.on ? eur(st.extra.v, { cur: st.priceCur }) : 0;
    const listing = {
      sizes: st.sizes, skills: st.skills, years: st.years, about: st.about.trim(), extra,
      home: st.services.boarding?.on ? st.home : null,
    };
    // a vet clinic: the price on the home page is its own first examination from «Профиль клиники → Быстрые строки»
    // (what it puts in estimates), not the sitter-style price field it never sees
    if (offers.vetVisit) {
      const q = clinicOf(u.id).quick || [];
      const exam = q.find((x) => x.key === 'exam') || q.find((x) => !x.maybe && Number(x.price) > 0);
      if (exam) offers.vetVisit = { amount: r2(Number(exam.price) || 0), kind: 'visit' };
    }
    return { offers, pets: st.pets?.length ? st.pets : null, listing };
  }
  if (u.role === 'groomer') {
    // the salon's price list (services that are on, price per size); "from" = cheapest main service (add-ons like nails don't count)
    const list = Object.fromEntries(Object.entries(ls.get(userKey(u.id, 'prices'), null) || initialPrices()).filter(([, v]) => v.on));
    const main = ['fullGroom', 'bath', 'haircut', 'deshed'].filter((k) => list[k]);
    const from = Object.keys(list).length ? Math.min(...(main.length ? main : Object.keys(list)).map((k) => list[k].price.S)) : 0;
    // the salon listing: who / where / about / photos, and the before-after gallery from its visit history
    const sal = salonOf(u.id);
    const savedClients = ls.get(userKey(u.id, 'clients'), null);
    const works = shownWorks(sal, worksOf(u.id, savedClients || {}));
    // the price list as owners read it: each service with its length and price range over the sizes taken (EUR)
    const cur = marketOf().currency;
    const menu = Object.entries(list).map(([k, v]) => {
      // price: EUR per size the salon takes (what an owner books and pays by)
      const price = Object.fromEntries(sal.sizes.map((z) => [z, r2(toEur(Number(v.price?.[z]) || 0, v.curs?.[z] || cur))]).filter(([, x]) => x > 0));
      const ps = Object.values(price);
      return { k, name: String(v.name || '').trim(), min: v.min, price, lo: ps.length ? Math.min(...ps) : 0, hi: ps.length ? Math.max(...ps) : 0 };
    });
    const listing = { salon: true, menu, sizes: sal.sizes, skills: sal.skills, years: sal.years, about: sal.about.trim(), place: sal.place, mobileKm: sal.mobileKm, photos: sal.photos, works };
    return { offers: Object.keys(list).length ? { grooming: { amount: from, kind: 'from', list } } : {}, pets: sal.pets, listing };
  }
  if (u.role === 'trainer') {
    // private sessions: the cheapest price per session of the private courses that are on
    const priv = Object.values(ls.get(userKey(u.id, 'programs'), null) || initialPrograms()).filter((v) => v.on && v.kind === 'private');
    // a booked lesson lasts as long as the first private course (the trainer's schedule books it so — trainer/Trainer.jsx)
    const lessonMin = priv[0]?.min || 60;
    const best = priv.slice().sort((a, b) => a.price / a.sessions - b.price / b.sessions)[0];
    return { offers: best ? { training: { amount: Math.round(best.price / best.sessions), kind: 'session', min: best.min || 60, lessonMin } } : {}, pets: ['dog'] };
  }
  return { offers: {}, pets: null };
}

/* Kind of provider shown under the name, for accounts that didn't come with one */
function roleKeyOf(u, offers) {
  // demo accounts come with a kind, unless their services say otherwise ("home boarding" that also takes visits = a pet sitter)
  if (u.card?.roleKey && u.demo && !(u.card.roleKey === 'homeBoarding' && Object.keys(offers).some((k) => k !== 'boarding'))) return u.card.roleKey;
  if (u.role === 'groomer') return 'groomingSalon';
  if (u.role === 'trainer') return 'dogTrainer';
  const s = Object.keys(offers);
  if (s.includes('vetVisit')) return 'vetClinic';
  if (s.includes('taxi')) return 'petTaxi';
  if (s.length === 1 && s[0] === 'walking') return 'dogWalker';
  if (s.length === 1 && s[0] === 'boarding') return 'homeBoarding';
  return 'petSitter';
}

/** Directory entry of a provider account */
function entryOf(u) {
  const { offers: all, pets, listing = null } = offersOf(u);
  const offers = Object.fromEntries(Object.entries(all).filter(([svc]) => canTake(u, svc))); // a vet clinic can't take walks
  const acc = readAccount(u.id);
  const first = Object.values(offers)[0];
  return {
    id: u.id, slug: u.slug, code: u.code, panel: u.role, name: proName(u), img: acc.avatar || initialsAvatar(acc.profile?.first, acc.profile?.last),
    ...(() => { const r = liveRating(null, { id: u.id, role: u.role }); return { rating: r.rating, reviews: r.count }; })(), // only reviews that exist
    roleKey: roleKeyOf(u, offers),
    // where they work: their home / salon address from "My profile"; distances are counted from the owner's search place.
    // A salon / clinic is on the map exactly; a sitter's home only to ~300 m (the area and the distance, not the door)
    geo: acc.profile?.business ? profileGeo(acc.profile) : fuzzGeo(profileGeo(acc.profile)), address: addressOf(acc.profile || {}),
    area: [acc.profile?.zip, acc.profile?.city].map((x) => String(x || '').trim()).filter(Boolean).join(' '), // postcode area: where a sitter lives, without the street (shown before a booking)
    verified: !!u.card?.verified, price: first ? { amount: first.amount, kind: first.kind } : { amount: 0, kind: 'from' },
    city: acc.profile?.city || '', offers, pets, svcs: Object.keys(offers), isNew: !u.demo,
    listing, // sitters: dog sizes, skills, experience, about, home (lib/sitterProfile.js)
    // a registered business: its Y-tunnus is shown in the profile (owners can look it up in YTJ)
    ytunnus: (() => { const c = companyOf(u.id); return c.entity === 'company' && validYTunnus(c.ytunnus) ? c.ytunnus : null; })(),
  };
}

/** All providers (svcs: the services an owner can offer them) */
/* "Accepting orders" switch in the provider's cabinet: off = hidden from the home search and no direct job offers */
export const isAccepting = (id) => ls.get(userKey(id, 'accepting'), true) !== false;
export const setAccepting = (id, on) => ls.set(userKey(id, 'accepting'), !!on);
export const proList = () => readUsers().filter((u) => PRO_ROLES.includes(u.role)).map(entryOf);
export const proById = (id) => { const u = id && userById(id); return u && PRO_ROLES.includes(u.role) ? entryOf(u) : null; };
export const proBySlug = (slug) => proList().find((p) => p.slug === slug) || null;
const normCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Exact code match, with or without the dash and in any case ("jake825", "JAKE-825") */
export const proByCode = (q) => { const c = normCode(q); return c.length >= 4 ? proList().find((p) => normCode(p.code) === c) || null : null; };
/** By the name shown in chats / bookings ("GreenPaw Vet" matches "GreenPaw Vet Clinic") */
export function proByName(name) {
  if (!name) return null;
  const n = name.toLowerCase();
  const list = proList();
  return list.find((p) => p.name.toLowerCase() === n) || list.find((p) => p.name.toLowerCase().startsWith(n + ' ')) || null;
}
/** Marketplace identity of a provider (signs offers; matched by id) */
export const proIdentity = (p) => ({ id: p.id, role: p.panel, name: p.name, img: p.img, rating: p.rating });
/** The directory entry behind a marketplace identity */
export const proOfIdentity = (pro) => (!pro ? null : proById(pro.id) || proByName(pro.name));

/** Personal link to a provider's profile */
export const proLink = (slug) => `${window.location.origin}/s/${slug}`;

/* ---------- Owner favourites (per account) ---------- */
export const readFavs = (uid) => { const v = ls.get(userKey(uid, 'favs'), []); return Array.isArray(v) ? v : []; };
export const writeFavs = (uid, list) => ls.set(userKey(uid, 'favs'), list);

/* ---------- Providers the owner removed from "My providers" (slugs, per account) ---------- */
export const readHiddenPros = (uid) => { const v = ls.get(userKey(uid, 'hiddenPros'), []); return Array.isArray(v) ? v : []; };
export const writeHiddenPros = (uid, list) => ls.set(userKey(uid, 'hiddenPros'), list);

/* ---------- Where to go after signing in (personal link opened while signed out) ---------- */
const AFTER_KEY = 'petpals:afterAuth';
export const setAfterAuth = (path) => ls.set(AFTER_KEY, path);
export const peekAfterAuth = () => { const p = ls.get(AFTER_KEY, null); return typeof p === 'string' && p.startsWith('/dashboard') ? p : null; };
export const clearAfterAuth = () => ls.del(AFTER_KEY);
/** Path saved by a personal link (once), only for owners */
export function takeAfterAuth() {
  const p = ls.get(AFTER_KEY, null);
  ls.del(AFTER_KEY);
  return typeof p === 'string' && p.startsWith('/dashboard') ? p : null;
}
