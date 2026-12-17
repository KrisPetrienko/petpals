/* PetPals — home page: search, categories, nearby providers + map, job board, how it works, join. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { openPasswordCard } from './account/PasswordCard.jsx';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import UserMenu from '../components/UserMenu.jsx';
import { HOME_OF, PRO_ROLES, proName, signOut, userKey, useSession } from '../lib/users.js';
import { isAccepting, proList, setAfterAuth } from '../lib/pros.js';
import { readAccount, writeAccount } from '../lib/account.js';
import { distKm, geocode, knownGeo, myPosition, offsetKm, profileGeo, reverseAddress } from '../lib/geo.js';
import '../styles/account-menu.css';
import { useI18n, useMeta } from '../i18n/I18nProvider.jsx';
import { useToast } from '../components/Toast.jsx';
import Icon from '../components/Icon.jsx';
import LangSwitcher from '../components/LangSwitcher.jsx';
import CurrencySwitcher from '../components/CurrencySwitcher.jsx';
import JobBoard from '../components/JobBoard.jsx';
import { SuggestList } from '../components/AddressPicker.jsx';
import HowItWorks from '../components/HowItWorks.jsx';
import NearRadar from '../components/NearRadar.jsx';
import JoinProvider from '../components/JoinProvider.jsx';
import SiteFooter from '../components/SiteFooter.jsx';
import Modal from '../components/Modal.jsx';
import ListingSections, { salonLabels, takesLabels } from '../components/ListingSections.jsx';
import { readMarket } from '../lib/market.js';
import { liveRating, ownerRating, reviewsFor } from '../lib/reviews.js';
import useReveal from '../hooks/useReveal.js';
import { services } from '../data/home.js';
import { eurTo, ls, money, moneyAs, num, toEur, unsplash, ymd, initialsAvatar } from '../lib/utils.js';
import { freeTimes, hasFreeTimes } from './groomer/availability.js';

/* Search = the services the cabinets actually handle (sitters: walks / sitting / boarding, groomers, trainers, vet clinics).
   The "when" fields: one day, one day + time (grooming, vet), or a date range (sitting, boarding). */
const TABS = [['all', 'layout-grid'], ['walking', 'footprints'], ['sitting', 'home'], ['boarding', 'bed-double'],
  ['grooming', 'scissors'], ['training', 'graduation-cap'], ['vetVisit', 'stethoscope']];
const tabLabel = (id) => 'svc.' + (id === 'vetVisit' ? 'vet' : id); // the home texts call the vet tab "vet"
const WHEN = { all: 'range', walking: 'day', sitting: 'range', boarding: 'range', grooming: 'dayTime', training: 'dayTime', vetVisit: 'dayTime' }; // walks / sitting: dates only
const DOGS_ONLY = ['walking', 'training'];
const MAIN_PETS = ['dog', 'cat'];
/* Does a provider take this species? 'other' (a guest's "other animal") = any species besides dogs and cats */
const takesSpecies = (p, sp) => !sp || !p.pets || (sp === 'other' ? p.pets.some((x) => !MAIN_PETS.includes(x))
  : p.pets.includes(sp) || (!MAIN_PETS.includes(sp) && p.pets.includes('other'))); // an owner's rabbit fits "other animals" too
/* Top of the budget slider per service, EUR (a usual highest price; the slider goes higher when someone asks more) */
const BUDGET_CAP = { walking: 40, sitting: 80, boarding: 120, grooming: 150, training: 120, vetVisit: 200 };
const BENTO = ['sitting', 'walking', 'boarding', 'grooming', 'vet', 'training']; // home categories: the first is the big photo card
const SIZES = ['S', 'M', 'L', 'XL'];
const QUICK = [['verified', 'badge-check'], ['top', 'star']];
const PANEL_KEY = { sitter: 'pro', vet: 'pro', groomer: 'gr', trainer: 'tr' }; // where each cabinet keeps its closed days
const SORTERS = {
  closest: (a, b) => (a.dist ?? Infinity) - (b.dist ?? Infinity),
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.reviews - a.reviews,
  price: (a, b) => a.price.amount - b.price.amount,
  soonest: (a, b) => a.nextIn - b.nextIn,
};
const DEFAULT_PLACE = 'Vantaa'; // where the demo providers are (Vantaa, Finland): only the "show the demo area" button uses it
const HERE_KEY = 'petpals:here'; // this visit's position { label, geo } (sessionStorage)
const HERE_ASKED = 'petpals:hereAsked'; // asked for the position in this visit already
/* Scale of the providers' x / y positions around the search point (50 / 50): the search radius in % of width / height.
   The radar (components/NearRadar.jsx) reads only the direction from them; the distance comes from p.dist */
const MAP_R = { x: 38.5, y: 49 };
const hhmm = (x) => `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
/* A provider's next free time from their cabinet, within two weeks: { day: 0 today / 1 tomorrow / N, time, at (ms) } or null.
   Groomers / trainers / vet clinics: the first free appointment (working hours, closed dates, bookings);
   sitters and walkers book whole days: the first day not closed in their calendar */
function nextFreeOf(p, svcs, closed) {
  const kind = p.panel === 'groomer' || p.panel === 'trainer' ? p.panel : svcs.includes('vetVisit') ? 'vet' : null;
  const day0 = new Date(); day0.setHours(0, 0, 0, 0);
  for (let i = 0; i < 14; i++) {
    const d = new Date(day0); d.setDate(d.getDate() + i);
    const iso = ymd(d);
    if (kind) { const free = freeTimes(p.id, iso, kind); if (free.length) return { day: i, time: hhmm(free[0]), at: free[0].getTime() }; }
    else if (!closed.includes(iso)) return { day: i, time: '', at: i ? d.getTime() : Date.now() };
  }
  return null;
}
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00'); d.setDate(d.getDate() + n); return ymd(d); };

export default function Home() {
  const { t, locale, currency } = useI18n();
  useMeta('meta.home.title', 'meta.home.desc');
  const toast = useToast();
  useReveal();
  // the home page gets a soft ombré over the dark background (body.page-home in main.css)
  useEffect(() => {
    document.body.classList.add('page-home');
    return () => document.body.classList.remove('page-home');
  }, []);

  const today = new Date();
  const [menuOpen, setMenuOpen] = useState(false);
  // Signed in? The top bar shows who you are, with your cabinet, profile and "Log out"
  const user = useSession();
  const navigate = useNavigate();
  // links like /#jobs (e.g. from a cabinet) scroll to that section once the page is drawn
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return undefined;
    const id = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    return () => clearTimeout(id);
  }, [hash]);
  const me = user && (() => {
    const acc = readAccount(user.id);
    const name = PRO_ROLES.includes(user.role) ? proName(user) : `${acc.profile?.first || ''} ${acc.profile?.last || ''}`.trim() || user.email;
    const cabinet = HOME_OF[user.role];
    // the account button's second line: a pro's rating (+ "accepting orders" dot), an owner's rating from sitters
    // or simply "Pet owner" — so the button reads the same as in the cabinets
    const pro = PRO_ROLES.includes(user.role);
    const r = pro ? liveRating(null, { id: user.id, role: user.role }) : ownerRating(readMarket(), user.id);
    const sub = r.rating != null
      ? `★ ${num(locale, r.rating, 1)} · ${pro ? t('pro.reviewsCount', { n: r.count }) : t('cab.orv.fromPros', { n: r.count })}`
      : pro ? t('pro.newAccount') : t('own.role');
    const status = pro ? { on: isAccepting(user.id), label: t(isAccepting(user.id) ? 'pro.avail.title' : 'pro.avail.off') } : null;
    return { name, img: acc.avatar || initialsAvatar(acc.profile?.first, acc.profile?.last), cabinet, profile: cabinet + '/profile', sub, status };
  })();
  const toPassword = () => {
    navigate(me.profile);
    openPasswordCard();
  };
  const [service, setService] = useState('all');
  const [quick, setQuick] = useState([]);
  const [maxPrice, setMaxPrice] = useState(null); // null = no limit (the slider sits at the top)
  const [distance, setDistance] = useState(5);
  const [sort, setSort] = useState('closest');
  /* Where the search starts from: { label, geo }. A signed-in user starts at their own address ("My profile");
     anyone else is asked once per visit for the browser's position (HERE_KEY keeps the answer for the visit).
     Refused / unavailable → no place at all: nothing is guessed, the person types an address or taps locate. */
  const [origin, setOrigin] = useState(() => {
    const prof = user ? readAccount(user.id).profile || {} : null;
    const geo = prof && profileGeo(prof);
    if (geo) return { label: [prof.addr, prof.city].filter(Boolean).join(', '), geo };
    try { const here = JSON.parse(sessionStorage.getItem(HERE_KEY) || 'null'); if (here?.geo) return here; } catch (_) { /* nothing saved */ }
    return { label: '', geo: null };
  });
  const place = origin.label;
  const [locInput, setLocInput] = useState(origin.label);
  const [locating, setLocating] = useState(false);
  // bumped when a provider's address has been looked up → the directory is read again
  const [geoTick, setGeoTick] = useState(0);
  /* What the "Nearby" heat map shows: 'search' = the providers that pass every search filter (the search at the top),
     'all' = everyone who offers the chosen service, no filters (a card in "All pet services") */
  const [nearMode, setNearMode] = useState('search');
  const [d1, setD1] = useState(ymd(today));
  const [d2, setD2] = useState(addDays(ymd(today), 1));
  const [t1, setT1] = useState('09:00'); // vet visit time
  // Grooming / training: a time is optional — '' = any time (cards then list the free times that day)
  const [groomTime, setGroomTime] = useState('');
  const SLOT_SVC = { grooming: 'groomer', training: 'trainer', vetVisit: 'vet' }; // services whose providers have free times
  const slotPanel = SLOT_SVC[service];
  // which free-time kind a provider has for the chosen service
  const slotKindOf = (p) => (p.panel === slotPanel ? slotPanel : null);
  const GROOM_TIMES = useMemo(() => Array.from({ length: 27 }, (_, i) => { const m = 8 * 60 + i * 30; return `${String(m / 60 | 0).padStart(2, '0')}:${m % 60 ? '30' : '00'}`; }), []); // 08:00–21:00
  const [size, setSize] = useState('M'); // grooming: pet size, groomers price by it
  const [filtersOpen, setFiltersOpen] = useState(false);
  const when = WHEN[service];
  // Sliding pill of the service switcher: follows the chosen button (re-measured on resize / language change)
  const segmRef = useRef(null);
  const [pill, setPill] = useState({ opacity: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const b = segmRef.current?.querySelector('[aria-selected="true"]');
      if (b) setPill({ left: b.offsetLeft, width: b.offsetWidth, opacity: 1 });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [service, t]);
  const oneDay = when === 'day' || when === 'dayTime';
  const dateTo = oneDay ? d1 : d2;

  /* Who the search is for: a signed-in owner picks one of their pets, a guest picks a species */
  const ownerPets = useMemo(() => (user?.role === 'owner' ? ls.get(userKey(user.id, 'pets'), []) : []), [user]);
  const [pet, setPet] = useState('any'); // 'any' | species (guest) | pet name (owner)
  const petObj = ownerPets.find((p) => p.name === pet);
  const species = petObj ? petObj.species : DOGS_ONLY.includes(service) ? 'dog' : pet === 'any' ? null : pet; // walks / training: always a dog
  const canPickPet = (sp) => !DOGS_ONLY.includes(service) || sp === 'dog';
  const ownerDogs = ownerPets.filter((p) => p.species === 'dog');
  const autoDog = useRef(false); // the pet was set to a dog by picking a dogs-only service
  // dogs-only service and nothing to choose between (a guest, or an owner with at most one dog): the field just says it
  const petFixed = DOGS_ONLY.includes(service) && ownerDogs.length <= 1;

  /* Real providers (lib/pros.js: accounts and what they set up in their cabinets): their address on the map, their
     calendar's next free day / time; pet taxi is off for now */
  const dir = useMemo(() => proList().filter((p) => isAccepting(p.id)).map((p) => { // paused providers are hidden
    const svcs = p.svcs.filter((s) => s !== 'taxi');
    if (!svcs.length) return null;
    const closed = ls.get(`${userKey(p.id, PANEL_KEY[p.panel] || 'pro')}:blocked`, []); // dates closed in the provider's calendar
    const next = nextFreeOf(p, svcs, Array.isArray(closed) ? closed : []);
    return {
      id: p.id, slug: p.slug, panel: p.panel, name: p.name, photo: p.img || DEFAULT_AVATAR, role: p.roleKey,
      rating: p.rating, reviews: p.reviews, verified: p.verified, geo: p.geo, address: p.address,
      offers: p.offers, svcs, pets: p.pets, listing: p.listing, ytunnus: p.ytunnus, next, nextIn: next ? next.at - Date.now() : Infinity, closed,
    };
  }).filter(Boolean), [geoTick]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Addresses nobody has looked up yet (new providers, changed addresses): find them one by one in the background,
     save the coordinates in the provider's account and show them on the map */
  useEffect(() => {
    let alive = true;
    dir.filter((p) => !p.geo && p.address).forEach((p) => geocode(p.address).then((geo) => {
      if (!alive || !geo) return;
      writeAccount(p.id, { profile: { geo: { lat: geo.lat, lng: geo.lng }, geoOf: p.address, precision: geo.precision || null } });
      setGeoTick((n) => n + 1);
    }));
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /* Distance from the search place and the direction to it (x / y around the search point at 50 / 50); mapKm = the
     radar's radius: the search radius, or — showing all profiles — far enough for the furthest one */
  const { located, mapKm } = useMemo(() => {
    const withDist = dir.map((p) => (p.geo && origin.geo ? { ...p, dist: distKm(origin.geo, p.geo) } : { ...p, dist: null }));
    const far = Math.max(0, ...withDist.filter((p) => p.dist != null && (service === 'all' || p.svcs.includes(service))).map((p) => p.dist));
    const scale = nearMode === 'all' ? Math.max(distance, Math.ceil(far)) : distance;
    return {
      mapKm: scale,
      located: withDist.map((p) => {
        if (p.dist == null) return p;
        const o = offsetKm(origin.geo, p.geo);
        return { ...p, x: 50 + (o.x / scale) * MAP_R.x, y: 50 - (o.y / scale) * MAP_R.y };
      }),
    };
  }, [dir, origin, distance, nearMode, service]);
  // species anyone takes (sitters choose theirs in "Services & prices"; groomers: dogs & cats; trainers: dogs)
  // a guest picks dog / cat / "other animal" (rabbits, birds, reptiles… — anything a provider takes besides dogs and cats)
  const speciesList = useMemo(() => {
    const all = new Set(dir.flatMap((p) => p.pets || ['dog', 'cat']));
    return [...['dog', 'cat'].filter((sp) => all.has(sp)), ...([...all].some((sp) => !MAIN_PETS.includes(sp)) ? ['other'] : [])];
  }, [dir]);
  const priceOf = (p) => (service !== 'all' && p.offers[service]) || p.offers[p.svcs[0]] || { amount: 0, kind: 'from' };
  /* Category cards: cheapest offer ("from €15/hr"), how many providers offer it, their average rating */
  const catStats = useMemo(() => Object.fromEntries(BENTO.map((id) => {
    const svc = id === 'vet' ? 'vetVisit' : id;
    // "N nearby" = within the search radius of the search place
    const pros = located.filter((p) => p.dist != null && p.svcs.includes(svc) && p.offers[svc]?.amount > 0);
    if (!pros.length) return [id, null];
    const best = pros.map((p) => p.offers[svc]).reduce((a, b) => (b.amount < a.amount ? b : a));
    const p = money(locale, best.amount);
    const label = ['from', 'visit'].includes(best.kind) ? t('price.from', { p }) : t('price.from', { p: t('price.' + best.kind, { p }) });
    const rated = pros.filter((x) => x.rating != null);
    const rating = rated.length ? rated.reduce((a, x) => a + x.rating, 0) / rated.length : null;
    return [id, { label, count: pros.length, rating }];
  })), [located, distance, locale, currency, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const [liked, setLiked] = useState([]);
  const [hl, setHl] = useState(null);
  const [profileOf, setProfileOf] = useState(null); // the provider whose profile is open (photo / name click)
  // /?profile=<slug> opens that profile (a sitter's "Open my profile on the site" in their cabinet)
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get('profile');
    const p = slug && located.find((x) => x.slug === slug);
    if (p) setProfileOf(p);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [jobsCount, setJobsCount] = useState(0);
  const nearbyRef = useRef(null);

  const priceLabel = (p) => t('price.' + p.price.kind, { p: money(locale, p.price.amount) });
  function nextLabel(p) {
    const n = p.next;
    if (!n) return null; // nothing free in the next two weeks → "ask about dates"
    if (n.day === 0) return n.time ? t('next.today', { time: n.time }) : t('next.todayDay');
    if (n.day === 1) return n.time ? t('next.tomorrow', { time: n.time }) : t('next.tomorrowDay');
    const d = new Date();
    d.setDate(d.getDate() + n.day);
    return new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
  }

  // Price slider: from the prices of the chosen service (in EUR, shown in the bar currency)
  /* Budget slider — only for one service (prices are per walk / night / session…, "All" would mix them). It runs in the
     display currency from the cheapest to the dearest price of that service, in round steps; maxPrice is kept in EUR
     (null = no limit: the thumb at the right end). */
  const budget = useMemo(() => {
    if (service === 'all') return null;
    const eur = dir.filter((p) => p.svcs.includes(service)).map((p) => priceOf(p).amount).filter((v) => v > 0);
    if (!eur.length) return null;
    // the scale: from 0 to a usual top price of the service (higher if someone asks more), ~40 steps in round amounts
    const hi = eurTo(Math.max(BUDGET_CAP[service] || 100, Math.max(...eur) * 1.2), currency);
    const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((x) => x >= hi / 40) || 5000;
    return { min: step, max: Math.ceil(hi / step) * step, step, prices: eur.map((v) => eurTo(v, currency)) };
  }, [dir, service, currency]); // eslint-disable-line react-hooks/exhaustive-deps
  const fmtCur = (v) => moneyAs(locale, v, currency); // an amount already in the display currency ("700 ₴")
  const budgetValue = !budget ? 0 : maxPrice == null ? budget.max : Math.min(budget.max, Math.max(budget.min, Math.round(eurTo(maxPrice, currency) / budget.step) * budget.step));
  /* Free on the searched days? None of them may be a date the provider closed in their calendar ("Close dates") */
  const searchDays = useMemo(() => { const out = []; for (let x = d1; x && x <= dateTo && out.length < 62; x = addDays(x, 1)) out.push(x); return out; }, [d1, dateTo]);
  const worksThen = (p) => !searchDays.some((x) => p.closed.includes(x));
  const matches = useMemo(() => located.filter((p) =>
    (service === 'all' || p.svcs.includes(service)) &&
    takesSpecies(p, species) &&
    (!quick.includes('verified') || p.verified) &&
    (!quick.includes('top') || (p.rating != null && p.rating >= 4.5)) &&
    p.dist != null && p.dist <= distance && (maxPrice == null || priceOf(p).amount <= maxPrice + 0.005),
  ), [located, service, species, quick, distance, maxPrice]); // eslint-disable-line react-hooks/exhaustive-deps
  // only those who work at the searched dates / time; the others are counted ("N more don't work then")
  /* Grooming / training / vet: free times on the date from the salon's / trainer's / clinic's cabinet (working hours,
     closed dates, appointments) — with a time picked it must be free then, without one any free time that day */
  const hhmmOf = (x) => `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;
  const withSlots = (p) => {
    const kind = slotPanel && slotKindOf(p);
    if (!kind || !hasFreeTimes(kind)) return p;
    const free = freeTimes(p.id, d1, kind).map(hhmmOf);
    return { ...p, free, ok: groomTime ? free.includes(groomTime) : free.length > 0 };
  };
  const list = useMemo(() => matches.filter(worksThen).map(withSlots).filter((p) => p.ok !== false).map((p) => ({ ...p, price: priceOf(p) })).sort(SORTERS[sort]),
    [matches, sort, searchDays, service, d1, groomTime]); // eslint-disable-line react-hooks/exhaustive-deps
  const offSchedule = matches.length - list.length;
  // "all" mode: everyone with the service on the map (no dates / pet / budget / radius / quick filters)
  const allOfService = useMemo(() => located.filter((p) => p.dist != null && (service === 'all' || p.svcs.includes(service)))
    // shown regardless of dates, but a day closed in their calendar inside the searched dates = busy (not "free")
    .map(withSlots).map((p) => ({ ...p, price: priceOf(p), busy: !worksThen(p) })).sort(SORTERS[sort]),
  [located, service, sort, d1, searchDays]); // eslint-disable-line react-hooks/exhaustive-deps
  const nearList = nearMode === 'all' ? allOfService : list;
  const shown = nearList;
  const freeToday = (p) => !p.busy && (p.next?.day === 0 || !!p.free?.length);
  /* Nobody within the radius (e.g. a city with no providers yet): the nearest one of the chosen service, to offer a wider radius */
  const nearest = useMemo(() => (list.length ? null : located
    .filter((p) => p.dist != null && (service === 'all' || p.svcs.includes(service)))
    .sort((a, b) => a.dist - b.dist)[0] || null), [list, located, service]);
  const widerKm = nearest && [10, 25].find((v) => v > distance && nearest.dist <= v);

  const scrollToNearby = () => nearbyRef.current?.scrollIntoView({ behavior: 'smooth' });
  const toggleQuick = (q) => setQuick((s) => (s.includes(q) ? s.filter((x) => x !== q) : [...s, q]));
  function pickService(id) {
    setService(id);
    setMaxPrice(null); // prices are per walk / night / session… — a new service starts without a limit
    if (DOGS_ONLY.includes(id)) {
      // walks and training are for dogs: the pet is a dog, no choice (the owner's own dog, else "dog")
      if (!(petObj && petObj.species === 'dog')) { setPet(ownerDogs[0]?.name || 'dog'); autoDog.current = true; }
    } else if (autoDog.current) {
      // back to a service for any pet: the dog we put in goes back to "any pet"
      setPet('any');
      autoDog.current = false;
    }
  }

  /* "Post a request": the owner's request form, filled in from the search (guests sign up as owners first) */
  /* "Offer a job" on a provider: owners go straight to the job-offer form in their cabinet; guests sign in (or up)
     first and land there; providers can't book (a toast says so) */
  function offerJob(slug) {
    const path = '/dashboard/overview?invite=' + encodeURIComponent(slug);
    if (user?.role === 'owner') { navigate(path); return; }
    if (user) { toast(t('search.ownersOnly')); return; }
    setAfterAuth(path);
    navigate('/login?from=link');
  }

  function postRequest() {
    const q = new URLSearchParams({ svc: service === 'all' ? 'sitting' : service, from: d1, to: dateTo });
    if (slotPanel) { if (groomTime) q.set('t1', groomTime); } else if (when === 'dayTime') q.set('t1', t1);
    if (petObj) q.set('pet', petObj.name);
    if (service === 'grooming') q.set('size', size);
    const path = '/dashboard/requests?' + q.toString();
    if (user?.role === 'owner') { navigate(path); return; }
    if (user) { toast(t('search.ownersOnly')); return; }
    setAfterAuth(path);
    navigate('/signup?role=owner');
  }

  /* The browser's position becomes the search place, named by its street / town (refused / unavailable → the place
     stays as it was). auto: the question asked on arrival — no toast either way */
  function locateMe(auto = false) {
    setLocating(true);
    myPosition().then(async (geo) => {
      const at = await reverseAddress(geo).catch(() => null);
      const label = [at?.addr, at?.city].filter(Boolean).join(', ') || t('loc.current');
      const here = { label, geo };
      setOrigin(here);
      setLocInput(label);
      try { sessionStorage.setItem(HERE_KEY, JSON.stringify(here)); } catch (_) { /* private mode */ }
      if (!auto) toast(t('toast.location', { place: label }));
    }, () => { if (!auto) toast(t('loc.denied')); }).finally(() => setLocating(false));
  }
  // first visit without a known place: ask for the position once (the browser shows its own question)
  useEffect(() => {
    if (origin.geo || sessionStorage.getItem(HERE_ASKED)) return;
    sessionStorage.setItem(HERE_ASKED, '1');
    locateMe(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* Search: the typed address is looked up first (lib/geo.js); unknown address → the old place stays and we say so */
  const [searching, setSearching] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const pendingFound = useRef(null);
  async function onSearch(e) {
    e.preventDefault();
    const q = locInput.trim();
    if (q && q !== origin.label) {
      setSearching(true);
      const geo = await geocode(q);
      setSearching(false);
      if (!geo) { toast(t('loc.notFound', { place: q })); return; }
      setOrigin({ label: q, geo });
      pendingFound.current = q; // the count is told once the list is recalculated for the new place
    } else toast(t('toast.found', { n: list.length, place }));
    scrollToNearby();
  }
  useEffect(() => {
    if (pendingFound.current == null) return;
    toast(t('toast.found', { n: list.length, place: pendingFound.current }));
    pendingFound.current = null;
  }, [origin]); // eslint-disable-line react-hooks/exhaustive-deps

  // in the order of the sections on the page (the link of the section on screen lights up)
  const navLinks = [
    ['#services', 'nav.services', 'layout-grid'], ['#nearby', 'nav.nearMe', 'map-pin'], ['#join', 'nav.join', 'sparkles'],
    ['#jobs', 'nav.jobs', 'megaphone'],
  ];
  // the section on screen lights up its link in the top bar
  const [onScreen, setOnScreen] = useState(null);
  useEffect(() => {
    const els = navLinks.map(([h]) => document.getElementById(h.slice(1))).filter(Boolean);
    const seen = new Map();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target.id, e.isIntersecting));
      setOnScreen(els.find((el) => seen.get(el.id))?.id || null);
    }, { rootMargin: '-45% 0px -50% 0px' }); // a thin band across the middle of the screen
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {/* ============ NAV ============ */}
      <nav className="nav" aria-label={t('nav.main')}>
        <div className="container nav__inner">
          <a href="#" className="logo" aria-label={t('nav.home')}>
            <span className="logo__mark"><Icon name="paw-print" /></span>
            <span className="logo__text">PetPals</span>
          </a>
          <ul className="nav__links">
            {navLinks.map(([href, key, icon]) => (
              <li key={href}>
                <a href={href} className={`nav__link${onScreen === href.slice(1) ? ' is-here' : ''}`} aria-current={onScreen === href.slice(1) ? 'location' : undefined}>
                  <Icon name={icon} size="sm" className="nav__icon" /><span>{t(key)}</span>
                  {href === '#jobs' && <span className="nav__count">{jobsCount || ''}</span>}
                </a>
              </li>
            ))}
          </ul>
          <div className="nav__actions">
            <LangSwitcher />
            <CurrencySwitcher />
            {me ? (
              <UserMenu img={me.img} name={me.name} sub={me.sub} status={me.status} onCabinet={() => navigate(me.cabinet)} onProfile={() => navigate(me.profile)}
                onPassword={toPassword} onLogout={() => { setMenuOpen(false); toast(t('acc.loggedOut')); }} />
            ) : (
              <>
                <Link to="/login" className="btn btn--ghost btn--sm nav__desktop-only">{t('nav.login')}</Link>
                <Link to="/signup" className="btn btn--primary btn--sm">{t('nav.signup')}</Link>
              </>
            )}
            <button type="button" className="nav__menu-btn" aria-label={t('nav.menu')} aria-expanded={menuOpen} aria-controls="mobileMenu" onClick={() => setMenuOpen((o) => !o)}>
              <Icon name="menu" size="lg" />
            </button>
          </div>
        </div>
        <div id="mobileMenu" className="mobile-menu" hidden={!menuOpen} onClick={(e) => { if (e.target.closest('a')) setMenuOpen(false); }}>
          <div className="card mobile-menu__panel">
            {navLinks.map(([href, key]) => <a key={href} href={href}>{t(key)}</a>)}
            {me ? (
              <>
                <Link to={me.cabinet}>{t('acc.cabinet')}</Link>
                <Link to={me.profile}>{t('acc.profile')}</Link>
                <button type="button" className="mobile-menu__out" onClick={() => { signOut(); setMenuOpen(false); toast(t('acc.loggedOut')); }}>{t('acc.logout')}</button>
              </>
            ) : <Link to="/login">{t('nav.login')}</Link>}
          </div>
        </div>
      </nav>

      <main>
        {/* ============ HERO + SEARCH ============ */}
        <header className="hero">
          <img className="hero__pet hero__pet--1" src="https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=300&q=80&auto=format&fit=crop" alt="" />
          <img className="hero__pet hero__pet--2" src="https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=300&q=80&auto=format&fit=crop" alt="" />
          <img className="hero__pet hero__pet--3" src="https://images.unsplash.com/photo-1517849845537-4d257902454a?w=300&q=80&auto=format&fit=crop" alt="" />

          <div className="hero__inner">
            <span className="hero__live"><span className="hero__live-dot" /> <span>{t('hero.live')}</span></span>
            <h1 className="hero__title"><span>{t('hero.title1')}</span><br /> <span className="text-primary">{t('hero.title2')}</span></h1>
            <p className="hero__lead">{t('hero.lead')}</p>

            <div className="search" onClickCapture={() => setNearMode('search')} onChangeCapture={() => setNearMode('search')}>
              {/* Services: a segmented switcher — the green pill slides to the chosen one */}
              <div className="segm" role="tablist" aria-label={t('search.tabs')} ref={segmRef}>
                <span className="segm__pill" aria-hidden="true" style={pill} />
                {TABS.map(([id, icon]) => (
                  <button key={id} type="button" role="tab" className="segm__btn" aria-selected={id === service} onClick={(e) => { pickService(id); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }}>
                    <Icon name={icon} /><span>{t(tabLabel(id))}</span>
                  </button>
                ))}
              </div>

              {/* Where · when · pet · [size] · search — one capsule in a mother-of-pearl frame */}
              <div className="search__ring">
              <form className={`search__form${service === 'grooming' ? ' has-size' : ''}`} onSubmit={onSearch}>
                <div className="field field--wide adr-anchor">
                  <Icon name="map-pin" />
                  <div className="field__body">
                    <label htmlFor="loc">{t('search.location')}</label>
                    <input id="loc" type="text" placeholder={t('search.locationPh')} autoComplete="off" value={locInput}
                      onChange={(e) => { setLocInput(e.target.value); setLocOpen(true); }} onFocus={() => setLocOpen(true)} onBlur={() => setTimeout(() => setLocOpen(false), 150)} />
                  </div>
                  {/* addresses as you type (components/AddressPicker.jsx): a picked one is an exact point, no lookup needed */}
                  <SuggestList q={locInput !== origin.label ? locInput : null} open={locOpen} near={origin.geo}
                    onPick={(p) => { const label = [p.addr, p.city].filter(Boolean).join(', '); setLocOpen(false); setLocInput(label); setOrigin({ label, geo: p.geo }); pendingFound.current = label; scrollToNearby(); }} />
                  <button type="button" className={`icon-btn${locating ? ' is-locating' : ''}`} title={t('search.useLocation')} aria-label={t('search.useLocation')} onClick={() => locateMe()}>
                    <Icon name="locate-fixed" size="sm" />
                  </button>
                </div>

                {/* When: depends on the service, like the owner's request form (key → the fields fade in on change) */}
                <div key={when} className="field search__when">
                  <Icon name="calendar-days" />
                  <div className="field__dates">
                    <div><label htmlFor="d1">{oneDay ? t('search.date') : t('search.from')}</label>
                      <input id="d1" type="date" min={ymd(today)} value={d1} onChange={(e) => { const v = e.target.value; setD1(v); if (v && d2 <= v) setD2(addDays(v, 1)); }} /></div>
                    {!oneDay && (
                      <div><label htmlFor="d2">{t('search.to')}</label>
                        <input id="d2" type="date" min={addDays(d1 || ymd(today), service === 'boarding' ? 1 : 0)} value={d2} onChange={(e) => setD2(e.target.value)} /></div>
                    )}
                    {slotPanel ? (
                      // optional: any time → each salon shows its free times that day
                      <div><label htmlFor="t1">{t('search.time')}</label>
                        <select id="t1" value={groomTime} onChange={(e) => setGroomTime(e.target.value)}>
                          <option value="">{t('search.anyTime')}</option>
                          {GROOM_TIMES.map((x) => <option key={x} value={x}>{x}</option>)}
                        </select></div>
                    ) : when === 'dayTime' && (
                      <div><label htmlFor="t1">{t('search.time')}</label>
                        <input id="t1" type="time" step="900" value={t1} onChange={(e) => setT1(e.target.value)} /></div>
                    )}
                  </div>
                </div>

                <div className="field field--compact">
                  <Icon name="paw-print" />
                  <div className="field__body">
                    {/* walks / training are for dogs only: no "Pet · dogs only", just "Dog" (an owner's own dog under that label) */}
                    {!(petFixed && !ownerDogs[0]) && <label htmlFor="pet">{DOGS_ONLY.includes(service) ? t('pet.dog') : t('search.pet')}</label>}
                    {petFixed ? (
                      <output id="pet" className="search__fixed">{ownerDogs[0]?.name || t('pet.dog')}</output>
                    ) : (
                      <select id="pet" value={pet} onChange={(e) => { setPet(e.target.value); autoDog.current = false; }}>
                        {!DOGS_ONLY.includes(service) && <option value="any">{t('pet.any')}</option>}
                        {ownerPets.length
                          ? ownerPets.filter((p) => canPickPet(p.species)).map((p) => <option key={p.name} value={p.name}>{p.name}</option>)
                          : speciesList.map((sp) => <option key={sp} value={sp} disabled={!canPickPet(sp)}>{t('pet.' + sp)}</option>)}
                      </select>
                    )}
                  </div>
                  {petObj?.photos?.[0] && <img className="search__petimg" src={petObj.photos[0]} alt="" />}
                </div>

                {service === 'grooming' && (
                  <div className="field field--compact search__when">
                    <Icon name="ruler" />
                    <div className="field__body">
                      <label htmlFor="size">{t('search.size')}</label>
                      <select id="size" value={size} onChange={(e) => setSize(e.target.value)}>
                        {SIZES.map((s) => <option key={s} value={s}>{t('gr.size.' + s)}</option>)}
                      </select>
                    </div>
                  </div>
                )}

                <button type="submit" className="search__go" aria-label={t('search.submit')} disabled={searching} aria-busy={searching || undefined}><Icon name="search" /><span>{t('search.submit')}</span></button>
              </form>
              </div>

              <div className="search__bar">
                <div className="chips">
                  {QUICK.map(([q, ic]) => (
                    <button key={q} type="button" className="chip" aria-pressed={quick.includes(q)} onClick={() => toggleQuick(q)}>
                      <Icon name={ic} size="xs" /> <span>{t('chip.' + q)}</span>
                    </button>
                  ))}
                </div>
                <button type="button" className="filter-toggle" aria-expanded={filtersOpen} aria-controls="filters" onClick={() => setFiltersOpen((o) => !o)}>
                  <Icon name="sliders-horizontal" size="sm" /> <span>{t('filters.more')}</span>
                  <span className="count-badge">{quick.length + (maxPrice != null ? 1 : 0) + (distance !== 5 ? 1 : 0)}</span>
                </button>
              </div>

              <div id="filters" className={`filters${filtersOpen ? ' is-open' : ''}`}><div>
                <div className="filters__grid filters__grid--2">
                  <div>
                    {/* Budget: the chosen limit big on the right, the providers' prices as bars over the scale
                        (green = fits the budget), a filled track, the scale's ends and middle, "N of M fit" */}
                    <div className="budget__head">
                      <label htmlFor="price" className="filters__title">{t('filters.budget')}</label>
                      {budget && <b className="budget__val">{maxPrice == null ? t('filters.noLimit') : `${t('filters.upTo')} ${fmtCur(budgetValue)}`}</b>}
                    </div>
                    {!budget ? (
                      <p className="filters__note">{t(service === 'all' ? 'filters.pickService' : 'filters.noPrices')}</p>
                    ) : (() => {
                      const span = budget.max - budget.min, pct = ((budgetValue - budget.min) / span) * 100;
                      const fits = (v) => maxPrice == null || v <= budgetValue + 1e-6;
                      const bins = Array.from({ length: 16 }, (_, i) => budget.prices.filter((v) => Math.max(0, Math.min(15, Math.floor(((v - budget.min) / span) * 16))) === i).length);
                      const top = Math.max(1, ...bins);
                      return (
                        <div className="budget">
                          <div className="budget__hist" aria-hidden="true">
                            {bins.map((n, i) => <i key={i} className={n && fits(budget.min + (span * i) / 16) ? 'is-in' : ''} style={{ height: n ? `${25 + (n / top) * 75}%` : '3px' }} />)}
                          </div>
                          <input id="price" className="budget__range" type="range" min={budget.min} max={budget.max} step={budget.step} value={budgetValue}
                            style={{ '--pct': `${pct}%` }}
                            aria-valuetext={maxPrice == null ? t('filters.noLimit') : `${t('filters.upTo')} ${fmtCur(budgetValue)}`}
                            onChange={(e) => { const v = Number(e.target.value); setMaxPrice(v >= budget.max ? null : toEur(v, currency)); }} />
                          <div className="budget__ticks">
                            <span>{fmtCur(budget.min)}</span>
                            <span>{fmtCur(Math.round((budget.min + span / 2) / budget.step) * budget.step)}</span>
                            <span>{fmtCur(budget.max)}+</span>
                          </div>
                          <p className="filters__note">{t('filters.fit', { n: budget.prices.filter(fits).length, total: budget.prices.length })} · {t('filters.priceUnit.' + service)}</p>
                        </div>
                      );
                    })()}
                  </div>
                  <div>
                    <p className="filters__title">{t('filters.distance')}</p>
                    <div className="chips">
                      {[1, 5, 10, 25].map((v) => <button key={v} type="button" className="chip chip--sm" aria-pressed={distance === v} onClick={() => setDistance(v)}>{v} km</button>)}
                    </div>
                  </div>
                </div>
              </div></div>

              <div className="search__post">
                <span>{t('search.postLead')}</span>
                <button type="button" className="link-arrow search__post-btn" onClick={postRequest}>
                  <Icon name="megaphone" size="sm" /> <span>{t('search.post')}</span> <Icon name="arrow-right" size="sm" />
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* ============ SERVICE CATEGORIES ============ */}
        <section id="services" className="section section--services">
          <div className="container">
            <div className="section__head reveal">
              <div><p className="eyebrow">{t('services.eyebrow')}</p><h2 className="section__title">{t('services.title')}</h2></div>
            </div>
            {/* Bento: the featured service big with a photo, the rest as tiles; prices / counts from the real providers */}
            <div className="bento">
              {BENTO.map((id, i) => {
                const s = services.find((x) => x.id === id);
                const st = catStats[id];
                const big = i === 0, wide = i === BENTO.length - 1;
                const price = st && <span className="bx__price">{st.label}</span>;
                return (
                  <button key={id} type="button" className={`card bx reveal${big ? ' bx--big' : ''}${wide ? ' bx--wide' : ''}`}
                    data-delay={big ? 0 : i * 60 + (wide ? 60 : 0)}
                    onClick={() => { pickService(id === 'vet' ? 'vetVisit' : id); setNearMode('all'); scrollToNearby(); }}>
                    {big ? (
                      <>
                        <img className="bx__photo" src={unsplash('photo-1548199973-03cce0bbc87b', 1200)} alt="" loading="lazy" />
                        <span className="bx__badge"><Icon name="flame" size="xs" /> {t('cat.popular')}</span>
                        <h3>{t('svc.' + id)}</h3>
                        <p className="bx__sub">
                          {t('svc.' + id + '.desc')}
                          {st && <> · {t('cat.near', { n: st.count })}</>}
                          {st?.rating != null && <> · ★ {num(locale, st.rating, 1)}</>}
                        </p>
                        <div className="bx__row">{price}<span className="bx__cta">{t('cat.find.' + id)} <Icon name="arrow-right" size="sm" /></span></div>
                      </>
                    ) : (
                      <>
                        <span className={`tile ${i % 2 ? 'tile--accent' : 'tile--secondary'}`}><Icon name={s.icon} size="lg" /></span>
                        <div className="bx__row">
                          <div>
                            <h3>{t('svc.' + id)}</h3>
                            {wide && <p className="bx__sub">{t('svc.' + id + '.desc')}{DOGS_ONLY.includes(id) && <> · {t('search.dogsOnly')}</>}</p>}
                            {price}
                          </div>
                          <span className="bx__go"><Icon name="arrow-right" size="sm" /></span>
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============ NEARBY: LIST + MAP ============ */}
        <section id="nearby" className="section section--glow section--panel section--nearby" ref={nearbyRef}>
          <div className="container">
            <div className="section__head reveal">
              <div>
                <h2 className="section__title">{t('nearby.title')}</h2>
              </div>
              <div className="near-mode" role="group" aria-label={t('near.mode')}>
                {['search', 'all'].map((m) => (
                  <button key={m} type="button" aria-pressed={nearMode === m} onClick={() => setNearMode(m)}>
                    <Icon name={m === 'search' ? 'sliders-horizontal' : 'layout-grid'} size="xs" /> {t('near.mode.' + m)}
                  </button>
                ))}
              </div>
              <div className="sort">
                <label htmlFor="sortSelect" className="text-muted">{t('nearby.sort')}</label>
                <select id="sortSelect" value={sort} onChange={(e) => setSort(e.target.value)}>
                  {['closest', 'rating', 'price', 'soonest'].map((v) => <option key={v} value={v}>{t('sort.' + v)}</option>)}
                </select>
              </div>
            </div>

            {/* Radar (you in the centre, providers in their direction and distance; photos for the first ones in the
                list's order, dots for the rest) + the list. Scales to many profiles: dots never clutter, the list scrolls. */}
            <div className="nearby__grid">
              <div className="card nearby__radar reveal" role="region" aria-label={t('map.label')}>
                <NearRadar people={shown} km={mapKm} mapR={MAP_R} hl={hl} onHover={setHl} onOpen={setProfileOf}
                  isFree={freeToday} priceOf={(p) => p.price} />
              </div>

              <div className="card area" aria-live="polite">
                <div className="area__head">
                  <div className="area__title">
                    <h3>{nearMode === 'all' ? (service === 'all' ? t('area.allAny') : t('area.allSvc', { svc: t(tabLabel(service)) })) : t('area.all', { km: distance })}</h3>
                  </div>
                  <p className="area__sub">{[...new Set(shown.flatMap((p) => p.svcs))].map((s) => t(tabLabel(s))).join(' · ') || '—'}</p>
                  <div className="area__stats">
                    <div><b>{num(locale, shown.length)}</b>{t('area.stat.count')}</div>
                    <div><b>{shown.some((p) => p.rating != null) ? num(locale, Math.max(...shown.filter((p) => p.rating != null).map((p) => p.rating)), 1) : '—'}</b>{t('area.stat.best')}</div>
                    <div><b>{num(locale, shown.filter(freeToday).length)}</b>{t('area.stat.today')}</div>
                  </div>
                </div>
                <div className="area__list">
                  {nearMode === 'search' && offSchedule > 0 && (
                    <p className="results__note"><Icon name="clock" size="xs" /> {slotPanel
                      ? t(groomTime ? 'results.noSlotAt' : 'results.noSlotDay', { n: offSchedule, time: groomTime })
                      : t('results.offSchedule', { n: offSchedule })}</p>
                  )}
                  {shown.length ? shown.map((p, i) => (
                    <ProviderRow key={p.id} p={p} i={i} hot={hl === p.id} liked={liked.includes(p.id)}
                      onHover={setHl} onOpen={() => setProfileOf(p)}
                      onLike={() => setLiked((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))}
                      onBook={() => offerJob(p.slug)} /* owners: the job-offer form in their cabinet; guests sign in first */
                      priceLabel={priceLabel(p)} nextLabel={nextLabel(p)} busyLabel={p.busy ? t('card.busyDates') : null}
                      slots={p.free ? { list: p.free, picked: groomTime, day: new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(d1 + 'T00:00')), onPick: setGroomTime } : null} />
                  )) : (
                    <div className="results__empty">
                      <Icon name={origin.geo ? 'search-x' : 'map-pin'} />
                      {!origin.geo ? (
                        <>
                          <b>{t('near.noPlace')}</b>
                          <p>{t('near.noPlaceD')}</p>
                          <div className="results__actions">
                            <button type="button" className="btn btn--primary btn--sm" onClick={() => locateMe()} disabled={locating}><Icon name="locate-fixed" size="sm" /> {t('search.useLocation')}</button>
                            <button type="button" className="btn btn--line btn--sm" onClick={() => { document.getElementById('loc')?.focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{t('near.typePlace')}</button>
                          </div>
                        </>
                      ) : nearest && nearest.dist > distance ? (
                        <>
                          <b>{t('near.none', { km: distance })}</b>
                          <p>{t('near.nearest', { name: nearest.name, km: num(locale, Math.round(nearest.dist)) })}</p>
                          <div className="results__actions">
                            {widerKm
                              ? <button type="button" className="btn btn--primary btn--sm" onClick={() => setDistance(widerKm)}>{t('near.widen', { km: widerKm })}</button>
                              : <button type="button" className="btn btn--primary btn--sm" onClick={() => { setOrigin({ label: DEFAULT_PLACE, geo: knownGeo(DEFAULT_PLACE) }); setLocInput(DEFAULT_PLACE); }}>{t('near.demo', { place: DEFAULT_PLACE })}</button>}
                            <Link to="/signup?role=sitter" className="btn btn--line btn--sm">{t('near.join')}</Link>
                          </div>
                        </>
                      ) : t('results.empty')}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ HOW IT WORKS ============ */}
        <HowItWorks />

        {/* ============ BECOME A PROVIDER ============ */}
        <JoinProvider openRequests={jobsCount} />

        {/* ============ OPEN REQUESTS (JOB BOARD) — last: right after the invitation to become a provider ============ */}
        <JobBoard onCount={setJobsCount} from={origin.geo} />

      </main>

      <ProProfile p={profileOf} onClose={() => setProfileOf(null)} place={origin.label}
        priceOf={(o) => (['from', 'visit'].includes(o.kind) ? t('price.from', { p: money(locale, o.amount) }) : t('price.' + o.kind, { p: money(locale, o.amount) }))}
        nextLabel={profileOf ? nextLabel(profileOf) : null}
        liked={!!profileOf && liked.includes(profileOf.id)}
        onLike={() => profileOf && setLiked((s) => (s.includes(profileOf.id) ? s.filter((x) => x !== profileOf.id) : [...s, profileOf.id]))}
        onBook={() => { const slug = profileOf.slug; setProfileOf(null); offerJob(slug); }} />
      <ToTop label={t('nav.toTop')} />

      {/* ============ FOOTER ============ */}
      <SiteFooter />
    </>
  );
}

/* A provider's public profile on the home page (photo / name click): a cover with the photo, the quick facts (rating,
   distance + town, next free time, price from), services with their prices, the pets they take, languages, "about",
   the latest reviews, and a sticky bar with the price, "save" and "Offer a job" (guests sign in first).
   The street address stays private: only the town and the distance are shown. */
const SVC_ICON = Object.fromEntries(TABS);
function ProProfile({ p, onClose, place, priceOf, nextLabel, onBook, liked, onLike }) {
  const { t, locale } = useI18n();
  const last = useRef(null);
  if (p) last.current = p; // keep showing it while the dialog animates closed
  const q = last.current;
  if (!q) return <Modal open={false} onClose={onClose} base="pp-modal">{null}</Modal>;
  const prof = readAccount(q.id).profile || {};
  const lst = q.listing; // sitters: their "My listing" (lib/pros.js); others have none
  const about = lst ? lst.about : String(ls.get(userKey(q.id, 'services'), null)?.about || '').trim();
  const langs = String(prof.langs || '').split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  // sitters' walks / visits / nights: per-length prices + unit; anything else: the usual price label
  const UNIT = { walk: 'anq.unit.walk', sitVisit: 'anq.unit.visit', night: 'anq.unit.night' };
  const fmtM = (a) => money(locale, a);
  const grName = (m) => m.name || t('gr.svc.' + m.k);
  // a salon: every service of its price list — length and the price over the sizes it takes
  const svcRows = lst?.salon && lst.menu?.length ? lst.menu.map((m) => ({
    k: m.k, icon: 'scissors', name: grName(m), sub: t('gr.min', { n: m.min }),
    priceText: m.lo === m.hi ? fmtM(m.lo) : `${fmtM(m.lo)}–${fmtM(m.hi)}`,
  })) : q.svcs.map((s) => {
    const o = q.offers[s];
    const base = { k: s, icon: SVC_ICON[s] || 'paw-print', name: t(tabLabel(s)) };
    return lst && UNIT[o.kind] ? { ...base, rows: o.durs || [[null, o.amount]], unit: t(UNIT[o.kind]) } : { ...base, priceText: priceOf(o) };
  });
  const revs = reviewsFor(readMarket(), { id: q.id, role: q.panel }).filter((r) => r.text).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 3);
  const cheapest = q.svcs.map((s) => q.offers[s]).filter(Boolean).reduce((a, b) => (!a || b.amount < a.amount ? b : a), null);
  const when = (d) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(d + 'T12:00'));
  return (
    <Modal open={!!p} onClose={onClose} base="pp-modal" labelledBy="proProfileTitle" panelClass="prof">
      <div className="prof__cover" aria-hidden="true" />
      <button type="button" className="prof__x" data-close aria-label={t('jobs.close')}><Icon name="x" /></button>
      <div className="prof__head">
        <img className="prof__photo" src={q.photo} alt="" />
        <div className="prof__who">
          <h2 id="proProfileTitle">{q.name}</h2>
          <p className="prof__role">{t('prole.' + q.role)}{prof.city ? ` · ${prof.city}` : ''}{lst?.years ? ` · ${t('anq.expN', { n: lst.years })}` : ''}</p>
          <div className="prof__badges">
            {q.verified && <span className="pill pill--accent"><Icon name="badge-check" size="xs" />{t('card.verified')}</span>}
            {q.ytunnus && <span className="pill pill--muted" title={t('biz.pubT')}><Icon name="building-2" size="xs" />{t('biz.ytunnus')} {q.ytunnus}</span>}
            {q.rating != null
              ? <span className="pill pill--star">★ {num(locale, q.rating, 1)} · {t('prof.reviewsN', { n: q.reviews })}</span>
              : <span className="pill pill--muted">★ {t('dash.pro.newRating')}</span>}
          </div>
        </div>
      </div>

      <div className="prof__facts">
        <div><Icon name="map-pin" size="sm" /><b>{q.dist != null ? t('unit.km', { km: num(locale, Math.round(q.dist * 10) / 10) }) : '—'}</b><span>{t('prof.from', { place })}</span></div>
        <div><Icon name="calendar-check" size="sm" /><b>{nextLabel || t('card.askDates')}</b><span>{t('prof.next')}</span></div>
        <div><Icon name="wallet" size="sm" /><b>{cheapest ? priceOf(cheapest) : '—'}</b><span>{t('prof.priceFrom')}</span></div>
      </div>

      <div className="prof__body">
        {/* the same sections the sitter sees in the "How owners see you" preview of their cabinet */}
        <ListingSections svcs={svcRows} fmt={fmtM} extra={lst?.extra || 0}
          {...(lst?.salon ? salonLabels(t, { pets: q.pets, sizes: lst.sizes, skills: lst.skills, place: lst.place, mobileKm: lst.mobileKm })
            : takesLabels(t, lst ? { pets: q.pets, otherPets: lst.otherPets, sizes: lst.sizes, skills: lst.skills } : { pets: q.pets }))}
          langs={langs} about={about} home={lst?.home || null}
          salon={lst?.salon ? { photos: lst.photos, works: lst.works.map((w) => ({ ...w, caption: w.services.map((k) => grName(lst.menu?.find((m) => m.k === k) || { k })).join(' + ') })) } : null} />

        <section>
          <h3 className="prof__h">{t('prof.reviews')}{q.reviews > 0 && <span className="prof__h-n">{q.reviews}</span>}</h3>
          {revs.length ? (
            <ul className="prof__revs">{revs.map((r) => (
              <li key={r.id}>
                <div className="prof__rev-head">
                  {r.ownerImg ? <img src={r.ownerImg} alt="" /> : <span className="prof__rev-ava">{String(r.owner || '?').charAt(0)}</span>}
                  <div><b>{r.owner}</b>{r.date && <small>{when(r.date)}</small>}</div>
                  <span className="prof__stars" aria-label={`${r.rating}/5`}>{'★'.repeat(Math.round(r.rating || 0))}<i>{'★'.repeat(5 - Math.round(r.rating || 0))}</i></span>
                </div>
                <p>{r.text}</p>
                {/* the provider's public answer, under the review it answers */}
                {r.reply && <div className="prof__reply"><b><Icon name="reply" size="xs" /> {t('rev.replyOf', { name: q.name })}</b><p>{r.reply}</p></div>}
              </li>
            ))}</ul>
          ) : <p className="prof__empty"><Icon name="message-circle" size="sm" /> {t('prof.noReviews')}</p>}
        </section>
      </div>

      <div className="prof__bar">
        <div className="prof__bar-price">{cheapest && <><small>{t('prof.priceFrom')}</small><b>{priceOf(cheapest)}</b></>}</div>
        <button type="button" className="heart prof__heart" aria-pressed={liked} aria-label={t('card.save', { name: q.name })} onClick={onLike}><Icon name="heart" /></button>
        <button type="button" className="btn btn--primary" onClick={onBook}>{t(p.offers?.vetVisit ? 'card.askVet' : 'card.offer')} <Icon name="arrow-right" size="sm" /></button>
      </div>
    </Modal>
  );
}

/* One provider in the district panel: a compact row (photo, name, role, rating, distance, next slot / free times, price) */
function ProviderRow({ p, i, hot, liked, onLike, onBook, onHover, onOpen, priceLabel, nextLabel, busyLabel, slots }) {
  const { t, locale } = useI18n();
  return (
    <article className={`prow${hot ? ' is-hot' : ''}`} style={{ animationDelay: `${Math.min(i, 8) * 30}ms` }}
      onMouseEnter={() => onHover(p.id)} onMouseLeave={() => onHover(null)}>
      <button type="button" className="prow__open" onClick={onOpen} aria-label={t('prof.open', { name: p.name })}>
        <img className="prow__photo" src={p.photo} alt="" loading="lazy" width="48" height="48" />
      </button>
      <div className="prow__main">
        <h3 className="prow__name"><button type="button" className="prow__namebtn" onClick={onOpen}><span>{p.name}</span></button>{p.verified && <Icon name="badge-check" size="xs" aria-label={t('card.verified')} />}</h3>
        <div className="prow__line">
        {/* the distance first: if the line is too long, the role is what gets shortened */}
        <p className="prow__meta" title={`${t('unit.km', { km: num(locale, p.dist) })} · ${t('prole.' + p.role)}`}>
          {t('unit.km', { km: num(locale, p.dist) })} · {t('prole.' + p.role)} · {p.rating != null
            ? <span>★ <b>{num(locale, p.rating, 1)}</b> ({num(locale, p.reviews)})</span>
            : <span>★ {t('dash.pro.newRating')}</span>}
        </p>
        {busyLabel ? <span className="pill pill--muted"><Icon name="calendar-x" size="xs" />{busyLabel}</span> : slots ? (
          // grooming: the salon's free times on the searched date (pick one → the search uses it)
          slots.picked
            ? <span className="pill pill--accent"><Icon name="clock" size="xs" />{t('card.freeAt', { day: slots.day, time: slots.picked })}</span>
            : <div className="prow__slots">
              {slots.list.slice(0, 5).map((x) => <button key={x} type="button" className="chip chip--sm" onClick={() => slots.onPick(x)}>{x}</button>)}
              {slots.list.length > 5 && <span className="provider__slot-more">+{slots.list.length - 5}</span>}
            </div>
        ) : nextLabel
          ? <span className="pill pill--accent"><Icon name="calendar-check" size="xs" />{nextLabel}</span>
          : <span className="pill pill--muted"><Icon name="calendar-days" size="xs" />{t('card.askDates')}</span>}
        </div>
      </div>
      <div className="prow__side">
        <div className="prow__top">
          <button type="button" className="heart" aria-pressed={liked} aria-label={t('card.save', { name: p.name })} onClick={onLike}><Icon name="heart" size="sm" /></button>
          <p className="prow__price">{priceLabel}</p>
        </div>
        <a href="#" className="btn btn--primary btn--sm" onClick={(e) => { e.preventDefault(); onBook(); }}>{t(p.offers?.vetVisit ? 'card.askVet' : 'card.offer')}</a>
      </div>
    </article>
  );
}

/* Round "back to top" arrow, bottom right: shows up once the page is scrolled past the first screen */
function ToTop({ label }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > window.innerHeight * 0.8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <button type="button" className={`to-top${shown ? ' is-shown' : ''}`} aria-label={label} title={label} tabIndex={shown ? 0 : -1}
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
      <Icon name="arrow-up" />
    </button>
  );
}
