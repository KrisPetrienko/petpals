/* PetPals — accounts and sign-in.

   No backend yet: the "server" is this browser's localStorage, so every account created here can interact with every
   other one (requests, offers, direct job offers, chats, payments) — open two tabs and sign in as two people.
   The signed-in account is remembered per tab (sessionStorage), so each tab can be a different person;
   a new tab starts as the last account signed in.

   users:   'petpals:users' → [{ id, email, pass (demo hash), role: owner | sitter | groomer | trainer | vet, slug, code,
                                 card: { roleKey, cat, rating, reviews, dist, verified } (directory info), demo, createdAt }]
   account: 'petpals:account:<id>' → { profile, avatar, notif, payout, pass } (see lib/account.js)
   per-user data: 'petpals:u:<id>:<what>' (pets, cards, requests, favourites, services, prices, courses, …)

   Every function here is meant to become one API call (sign-up, sign-in, sign-out, me, users directory). */
import { useEffect, useState } from 'react';
import { inDays, ls, unsplash, initialsAvatar } from './utils.js';
import { passHash, readAccount, writeAccount } from './account.js';
import { DEFAULT_MARKET, MARKETS } from './markets.js';
import { createUusimaaDemo } from './demoUusimaa.js';
import { buildDemoWorld } from './demoWorld.js';
import { demoIsRu, russifyStored } from './demoRu.js';
import { welcome as referralWelcome, shortName } from './referrals.js';
import { initialServices, PRO } from '../pages/provider/data.js';
import { GR } from '../pages/groomer/data.js';
import { TR } from '../pages/trainer/data.js';
import { initialPayMethods, initialPets, initialProfile, DEFAULT_AVATAR } from '../pages/dashboard/data.js';

const USERS = 'petpals:users';
const SESSION = 'petpals:uid';
const SEED_VERSION = 'petpals:seed';
const SEED = 12; // bump to rebuild this browser's demo world (everything saved for PetPals is cleared)
const EVT = 'petpals:session';

/* Which cabinet each role uses */
export const HOME_OF = { owner: '/dashboard', sitter: '/sitter', groomer: '/groomer', trainer: '/trainer', vet: '/vet' };
export const PRO_ROLES = ['sitter', 'groomer', 'trainer', 'vet'];
/* Password of every demo account */
export const DEMO_PASSWORD = 'petpals2026';

/* ---------- storage helpers ---------- */
export const userKey = (id, what) => `petpals:u:${id}:${what}`;
export const readUsers = () => { const v = ls.get(USERS, []); return Array.isArray(v) ? v : []; };
const writeUsers = (list) => ls.set(USERS, list);
export const userById = (id) => readUsers().find((u) => u.id === id) || null;
const norm = (e) => String(e || '').trim().toLowerCase();

/* ---------- slug + code for personal links (/s/<slug>) and search (JAKE-482) ---------- */
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'pro';
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const translit = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[а-яёіїєґ]/gi, (c) => ({ а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye', ґ: 'g' }[c.toLowerCase()] ?? c));
function uniqueSlugCode(name, users) {
  const base = slugify(translit(name));
  let slug = base;
  for (let i = 2; users.some((u) => u.slug === slug); i++) slug = `${base}-${i}`;
  const word = (translit(name).toUpperCase().replace(/[^A-Z ]/g, '').split(' ')[0] || 'PRO').slice(0, 5);
  let n = hash(slug) % 900;
  let code = `${word}-${100 + n}`;
  while (users.some((u) => u.code === code)) { n = (n + 37) % 900; code = `${word}-${100 + n}`; }
  return { slug, code };
}

/* ---------- session (per tab) ---------- */
const getSid = () => { try { return sessionStorage.getItem(SESSION); } catch (_) { return null; } };
const setSid = (id) => { try { if (id) sessionStorage.setItem(SESSION, id); else sessionStorage.removeItem(SESSION); } catch (_) { /* unavailable */ } };
export function currentUser() {
  ensureDemo();
  let id = getSid();
  if (!id) { id = ls.get('petpals:lastUid', null); if (id) setSid(id); }
  return id ? userById(id) : null;
}
function setSession(id) {
  setSid(id);
  if (id) ls.set('petpals:lastUid', id); else ls.del('petpals:lastUid');
  window.dispatchEvent(new Event(EVT));
}
/** The signed-in user (re-renders on sign-in / sign-out) */
export function useSession() {
  const [u, setU] = useState(currentUser);
  useEffect(() => {
    const on = () => setU(currentUser());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return u;
}

/* ---------- auth ---------- */
export function signIn(email, password) {
  ensureDemo();
  const u = readUsers().find((x) => x.email === norm(email));
  if (!u || u.pass !== passHash(password)) return null;
  setSession(u.id);
  return u;
}
/* Logging out also forgets the e-mail "Remember me" saved, so the login form starts empty */
export function signOut() {
  setSession(null);
  try { localStorage.removeItem('petpals:lastEmail'); } catch (_) { /* storage unavailable */ }
}

/** Default "Services & prices" for a new sitter from the services they ticked at sign-up */
function sitterServices(picked = [], radius) {
  const base = initialServices();
  const on = (k) => picked.includes(k) || (picked.length === 0); // only what they ticked at sign-up
  const services = Object.fromEntries(Object.entries(base.services).map(([k, v]) => [k, { ...v, on: on(k) }]));
  // a vet clinic offers vet visits (fixed price per visit)
  if (picked.includes('vet')) services.vetVisit = { on: true, price: 45, unit: 'visit' };
  // pet taxi: a price per trip
  if (picked.includes('taxi')) services.taxi = { on: true, price: 25, unit: 'trip' };
  return { ...base, services, about: '', ...(radius ? { radius } : {}) };
}

/**
 * Create an account and sign in. data: { email, password, role, profile: { first, last, phone, city, business? },
 * services? (ticked at sign-up), radius? (km), pets? }  → user, or null when the e-mail is taken.
 */
export function signUp(data, { demo = false, signIn: doSignIn = true } = {}) {
  if (!demo) ensureDemo(); // first: preparing the demo data clears old accounts, so it must never run after a sign-up
  const users = readUsers();
  if (users.some((u) => u.email === norm(data.email))) return null;
  const id = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const name = [`${data.profile.first || ''} ${data.profile.last || ''}`.trim(), data.profile.business].filter(Boolean).join(' · ') || data.email;
  const pro = PRO_ROLES.includes(data.role);
  const { slug, code } = pro ? (data.slug ? { slug: data.slug, code: data.code } : uniqueSlugCode(data.profile.business || name, users)) : {};
  const roleKey = { sitter: 'petSitter', groomer: 'groomingSalon', trainer: 'dogTrainer', vet: 'vetClinic' }[data.role];
  const user = {
    id, email: norm(data.email), pass: passHash(data.password), role: data.role, demo,
    market: MARKETS[data.market] ? data.market : DEFAULT_MARKET, // the country whose rules apply (lib/markets.js)
    ...(pro ? { slug, code, card: { roleKey, cat: null, rating: null, reviews: 0, dist: null, verified: false, ...(data.card || {}) } } : {}),
    ...(data.role === 'owner' && data.refBy && users.some((u) => u.id === data.refBy) ? { refBy: data.refBy } : {}), // came through a friend's invite link
    createdAt: Date.now(),
  };
  writeUsers([...users, user]);
  writeAccount(id, { pass: user.pass, passChanged: null, profile: data.profile, ...(data.avatar ? { avatar: data.avatar } : {}) });
  if (data.role === 'sitter' || data.role === 'vet') ls.set(userKey(id, 'services'), data.settings || sitterServices(data.services, data.radius));
  else if (pro && data.radius) ls.set(userKey(id, 'radius'), data.radius); // groomers, trainers
  if (data.role === 'owner') {
    ls.set(userKey(id, 'pets'), data.pets || []);
    ls.set(userKey(id, 'cards'), data.cards || []);
  }
  if (user.refBy) referralWelcome(user, shortName(user.refBy)); // the invited friend's welcome bonus (lib/referrals.js)
  if (doSignIn) setSession(id);
  return user;
}

/** Directory card of a provider + the name owners see ("First Last · Salon") */
export function proName(u) {
  const p = readAccount(u.id).profile || {};
  return [`${p.first || ''} ${p.last || ''}`.trim(), p.business].filter(Boolean).join(' · ') || u.email;
}

/* ---------- demo accounts ----------
   The demo is one small world where every person is a real account (password DEMO_PASSWORD): owners with pets,
   cards and requests; sitters, walkers, salons, trainers and vet clinics with their settings. Everything between
   them — requests, offers, bookings for the coming week, finished jobs with payments and reviews, chats, vet cases —
   is made by lib/demoWorld.js through the same data the cabinets use. There is no made-up history any more: what a
   cabinet shows comes from those bookings. Dates are relative to the day the world is built (resetDemo). */
const svc = (on) => ({ ...initialServices(), services: on, about: '' });

/** The main accounts, shown on the login page as test accounts (all others: lib/demoUusimaa.js) */
export const DEMO_ACCOUNTS = [
  { email: 'anna.kim@petpals.test', role: 'owner', label: 'Anna Kim', note: 'annaKim', kind: 'owner' },
  { email: 'emily@petpals.test', role: 'owner', label: 'Emily Rhodes', note: 'emily', kind: 'owner' },
  { email: 'katja@petpals.test', role: 'sitter', label: 'Katja V.', note: 'katja', kind: 'sitter' },
  { email: 'jake@petpals.test', role: 'sitter', label: 'Jake R.', note: 'jake', kind: 'walker' },
  { email: 'sofia@petpals.test', role: 'sitter', label: 'Sofia L.', note: 'sofia', kind: 'sitter' },
  { email: 'mark@petpals.test', role: 'sitter', label: 'Mark T.', note: 'mark', kind: 'catSitter' },
  { email: 'greenpaw@petpals.test', role: 'vet', label: 'GreenPaw Vet Clinic', note: 'vet', kind: 'vet' },
  { email: 'mia@petpals.test', role: 'groomer', label: 'Mia T. · Fluff & Shine', note: 'mia', kind: 'groomer' },
  { email: 'lena@petpals.test', role: 'trainer', label: 'Lena P.', note: 'lena', kind: 'trainer' },
];

/* Where the main accounts live and work: Tikkurila, Vantaa (street, postcode, phone, point on the map) */
const DEMO_HOME = {
  'anna.kim@petpals.test': ['Tikkurilantie 44 B 12', '+358 40 214 7788', 60.2936, 25.0331],
  'emily@petpals.test': ['Peltolantie 2 A 5', '+358 40 318 2040', 60.2962, 25.0557],
  'katja@petpals.test': ['Kielotie 7', '+358 40 410 2211', 60.2921, 25.0382],
  'jake@petpals.test': ['Asematie 3', '+358 40 512 3301', 60.2926, 25.0431],
  'sofia@petpals.test': ['Lummetie 2', '+358 40 612 8820', 60.2904, 25.0396],
  'mark@petpals.test': ['Ratatie 11', '+358 40 713 4402', 60.2951, 25.0452],
  'greenpaw@petpals.test': ['Tikkurilantie 10', '+358 9 8765 4321', 60.2906, 25.0262],
  'mia@petpals.test': ['Vernissakatu 1', '+358 40 620 4410', 60.2931, 25.0409],
  'lena@petpals.test': ['Valkoisenlähteentie 51', '+358 40 730 9182', 60.2977, 25.0352],
};
const demoHome = (email) => {
  const [addr, phone, lat, lng] = DEMO_HOME[email];
  return { country: 'FI', city: 'Vantaa', zip: '01300', addr, phone, geo: { lat, lng }, precision: 'house', geoOf: `${addr}, 01300 Vantaa, FI` };
};

/** Demo accounts and their data are ready (cheap: one flag check once the world exists) */
function ensureDemo() {
  if (ls.get(SEED_VERSION, 0) !== SEED) resetDemo();
}

/** Build the demo world again from scratch: every account, its data and the bookings between them, dated from today.
    Everything this browser saved for PetPals is dropped (language and currency choices are kept). */
export function resetDemo() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('petpals:') && !['petpals:lang', 'petpals:currency', 'petpals:cur', 'petpals:rates'].includes(k))
      .forEach((k) => localStorage.removeItem(k));
  } catch (_) { /* unavailable */ }
  setSid(null);
  ls.set(USERS, []);
  ls.set(SEED_VERSION, SEED); // first: signUp below must not start another reset
  const P = DEMO_PASSWORD;
  const mk = (data) => signUp({ password: P, ...data }, { demo: true, signIn: false });
  const card = (roleKey) => ({ roleKey, verified: true });
  // owners
  mk({ email: 'anna.kim@petpals.test', role: 'owner', profile: { ...initialProfile, email: 'anna.kim@petpals.test', ...demoHome('anna.kim@petpals.test') }, avatar: DEFAULT_AVATAR, pets: initialPets(), cards: initialPayMethods() });
  mk({
    email: 'emily@petpals.test', role: 'owner', avatar: unsplash('photo-1517841905240-472988babdf9', 300),
    profile: { first: 'Emily', last: 'Rhodes', email: 'emily@petpals.test', birth: '1990-03-02', langs: 'English, Finnish', ...demoHome('emily@petpals.test'),
      access: 'Key in the lockbox by the door, code 1987.', emName: 'Tom Rhodes', emPhone: '+358 40 318 9090' },
    pets: [{ name: 'Luna', species: 'dog', breed: 'Golden Retriever', birth: `${new Date().getFullYear() - 4}-05-20`, weight: 27, sex: 'female', neut: 'yes',
      photos: [unsplash('photo-1552053831-71594a27632d'), unsplash('photo-1587300003388-59208cc962cb')], traits: ['energetic', 'kids', 'dogs'], healthTags: ['allergy'], feedTags: ['dry'], feedTimes: 2,
      health: 'Healthy, allergic to chicken.', care: 'Dry food 250 g twice a day (no chicken). Pulls a bit at first — use the harness. Treats in the blue bag.', vet: 'GreenPaw Vet Clinic', vacc: inDays(-210) }],
    cards: [{ type: 'Visa', last4: '1881', exp: '04/29', name: 'Emily Rhodes', style: 'lime', def: true }],
  });
  // providers (sitter cabinet)
  const prof = (first, last, email, extra = {}) => ({ first, last, email, langs: 'English, Finnish', ...extra, ...demoHome(email) });
  mk({ email: 'katja@petpals.test', role: 'sitter', slug: 'katja-v', code: 'KATJA-161', avatar: PRO.img, card: card('petSitter'),
    profile: prof(PRO.first, PRO.last, 'katja@petpals.test', { langs: 'Finnish, English, Swedish' }) });
  mk({ email: 'jake@petpals.test', role: 'sitter', slug: 'jake-r', code: 'JAKE-825', avatar: unsplash('photo-1507003211169-0a1dd7228f2d', 160), card: card('dogWalker'),
    profile: prof('Jake', 'R.', 'jake@petpals.test'),
    settings: { ...svc({ walking: { on: true, price: 12, unit: 'walk', min: 60 }, sitting: { on: true, price: 15, unit: 'hr' }, boarding: { on: false, price: 40, unit: 'day' } }), pets: ['dog'],
      about: 'Dog walker in Tikkurila. Front-clip harness, small groups, a photo and the route after every walk.' } });
  mk({ email: 'sofia@petpals.test', role: 'sitter', slug: 'sofia-l', code: 'SOFIA-946', avatar: unsplash('photo-1438761681033-6461ffad8d80', 160), card: card('petSitter'),
    profile: prof('Sofia', 'L.', 'sofia@petpals.test'),
    settings: { ...svc({ walking: { on: false, price: 15, unit: 'walk', min: 60 }, sitting: { on: true, price: 35, unit: 'visit', min: 60 }, boarding: { on: true, price: 40, unit: 'day' } }), pets: ['dog', 'cat'],
      about: 'Six years with shy cats and senior dogs, can give medication. A quiet house with a garden for boarding guests.' } });
  mk({ email: 'mark@petpals.test', role: 'sitter', slug: 'mark-t', code: 'MARK-483', avatar: unsplash('photo-1500648767791-00dcc994a43e', 160), card: card('catSitter'),
    profile: prof('Mark', 'T.', 'mark@petpals.test'),
    settings: { ...svc({ walking: { on: false, price: 15, unit: 'walk', min: 60 }, sitting: { on: true, price: 15, unit: 'hr' }, boarding: { on: false, price: 40, unit: 'day' } }), pets: ['cat'],
      about: 'Cat sitter: feeding, litter, play and a photo report after every visit.' } });
  mk({ email: 'greenpaw@petpals.test', role: 'vet', slug: 'greenpaw-vet-clinic', code: 'GREEN-635', avatar: unsplash('photo-1628009368231-7bb7cfcb0def', 160), card: card('vetClinic'),
    profile: prof('Aino', 'Laine', 'greenpaw@petpals.test', { business: 'GreenPaw Vet Clinic' }),
    settings: { ...svc({ vetVisit: { on: true, price: 45, unit: 'visit' } }), pets: null } });
  // groomer + trainer cabinets
  mk({ email: 'mia@petpals.test', role: 'groomer', slug: 'fluff-shine', code: 'FLUFF-390', avatar: GR.img, card: card('groomingSalon'),
    profile: prof(GR.first, GR.last, 'mia@petpals.test', { business: GR.salon, langs: 'English, Spanish, Finnish' }) });
  mk({ email: 'lena@petpals.test', role: 'trainer', slug: 'lena-p', code: 'LENA-738', avatar: TR.img, card: card('dogTrainer'),
    profile: prof(TR.first, TR.last, 'lena@petpals.test', { langs: 'English, German, Finnish' }) });
  // providers of every kind and owners all over Uusimaa (lib/demoUusimaa.js)
  createUusimaaDemo({ signUp: (data, o) => signUp(data, o), userKey, password: P });
  // the bookings, payments, reviews, chats and vet cases between all of them (lib/demoWorld.js)
  buildDemoWorld({ users: readUsers(), userKey, proName });
  if (demoIsRu()) russifyStored(); // the interface is Russian: the demo's own texts too (lib/demoRu.js)
  ls.set('petpals:demoBuiltAt', Date.now());
  window.dispatchEvent(new Event(EVT));
}
/** When the demo world was built (its bookings are dated from that day) */
export const demoBuiltAt = () => { ensureDemo(); return ls.get('petpals:demoBuiltAt', null); };

/** Cabinets used to start with a made-up history; every cabinet now shows only what really happened (lib/demoWorld.js) */

/** How an owner appears to providers (chats, requests, bookings): "First L." + their photo — read live from the account */
export function publicOwner(id) {
  const a = id ? readAccount(id) : null;
  if (!a?.profile) return null;
  const name = `${a.profile.first || ''} ${(a.profile.last || '').charAt(0)}${a.profile.last ? '.' : ''}`.trim();
  const img = a.avatar && (!a.avatar.startsWith('data:') || a.avatar.length < 150000) ? a.avatar : initialsAvatar(a.profile.first, a.profile.last);
  return name ? { name, img } : null;
}

/* Who may take which job — each kind of job by its own kind of provider:
   walks, pet sitting, boarding — sitters · grooming — groomers · training — dog trainers ·
   vet visits — vet clinics (accounts offering vet visits) · pet taxi — pet-taxi drivers (accounts offering pet taxi). */
export const SITTER_SVCS = ['walking', 'sitting', 'boarding'];
const offersService = (u, svc) => !!(ls.get(userKey(u.id, 'services'), null)?.services || {})[svc];
export function canTake(u, svc) {
  if (!u) return false;
  if (SITTER_SVCS.includes(svc)) return u.role === 'sitter'; // a vet clinic does not walk or sit pets
  if (svc === 'grooming') return u.role === 'groomer';
  if (svc === 'training') return u.role === 'trainer';
  if (svc === 'vetVisit' || svc === 'taxi') return u.role === 'vet' && offersService(u, svc);
  return false;
}
/** Who does this job: 'sitter' | 'groomer' | 'trainer' | 'vet' | 'taxi' (for "only for …" hints) */
export const takerOf = (svc) => (SITTER_SVCS.includes(svc) ? 'sitter' : svc === 'grooming' ? 'groomer' : svc === 'training' ? 'trainer' : svc === 'vetVisit' ? 'vet' : 'taxi');
